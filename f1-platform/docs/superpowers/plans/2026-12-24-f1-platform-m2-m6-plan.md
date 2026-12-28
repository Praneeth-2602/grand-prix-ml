# f1-platform M2–M6 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Complete f1-platform (Engine 4) M2–M6: stream processor state handling with skew test, prediction service with MLflow registry loading and shadow deployment, monitoring with Evidently/Prometheus/Grafana, retraining DAG with gates, canary/rollback/audit trail, and the 2026 drift study report — so the full MLOps layer runs end to end per spec sections 6–9, 12–14.

**Architecture:** Python services (uv-based like sibling repos) in Docker Compose. Stream processor consumes Kafka events and tracks per-driver state; prediction service loads models from MLflow and scores laps (live + shadow); platform API serves health, live state/events, models, monitoring, pipeline, and replay endpoints. Monitoring runs Evidently jobs and Prometheus/Grafana. Retraining DAG calls f1-tyre-engine train, evaluates, gates, and promotes through shadow/canary/production with rollback and audit trail.

**Tech Stack:** Python 3.11+, uv, FastAPI, Pydantic, confluent-kafka, MLflow client, Pandera, Evidently, Prometheus client, Docker Compose, Kafka (KRaft), schema registry, Postgres, MLflow, Prometheus, Grafana, Prefect/Airflow DAG.

**Spec:** `docs/Spec f1-platform (MLOps layer).md` — sections 5 (Kafka), 6 (Streaming and serving), 7 (Monitoring), 8 (Retraining/gates/promotion), 9 (2026 drift study), 10 (Platform API), 12 (Testing and CI), 13 (Milestones M2–M6), 14 (Acceptance criteria).

## Global Constraints

- Python >= 3.11 (from sibling repos)
- uv-based dependency management (`uv run` for tests/CLI)
- No modelling logic — orchestrates engines through pinned packages, images and registry entries
- Event schemas owned by f1-data-engine (`contracts/events/`); prediction and monitoring schemas owned here
- Partition by session and driver; consumers idempotent with committed offsets
- Event time is the race clock; only the producer applies speed multiplier
- Service levels: tyre prediction p95 under 200 ms, strategy refresh within a few seconds at 10x replay speed
- Do NOT append Co-Authored-By lines to git commits (CLAUDE.md + project CLAUDE.md)
- Before every commit, verify `gh auth status` shows `Praneeth-2602` as active

## Review Focus

- Kafka consumer idempotency under duplicate/late/out-of-order events (chaos tests)
- Schema backward compatibility (older events validate against newer schemas)
- p95 latency under 200 ms for tyre predictions (shadow model must not slow live path)
- Gate tests: deliberately bad candidate rejected, good one promoted through shadow/canary
- Rollback restores previous production version and logs the event in audit trail
- Drift study report states results, sample sizes, and limits clearly

---

### Task 8: Skew test — online features equal offline features (M2)

**Files:**
- Create: `tests/test_skew.py` (skew test comparing online vs offline features for same laps)
- Test: `tests/test_skew.py`

**Interfaces:**
- Consumes: `services.stream_processor.main.RaceState`, `process_event` (Task 2)
- Produces: `compute_offline_features(events) -> dict` reference function; skew test asserts online == offline for identical inputs

- [ ] **Step 1: Write the failing test**

```python
def test_online_features_match_offline_reference():
    from services.stream_processor.main import RaceState, process_event
    events = [
        {"session_key": 202601, "driver": "VER", "lap": 1, "lap_time": 92.5,
         "sectors": [28.1, 31.2, 33.2], "compound": "SOFT", "tyre_age": 1,
         "pit_in": False, "pit_out": False},
        {"session_key": 202601, "driver": "VER", "lap": 2, "lap_time": 92.8,
         "sectors": [28.3, 31.4, 33.1], "compound": "SOFT", "tyre_age": 2,
         "pit_in": False, "pit_out": False},
    ]
    state = RaceState()
    for ev in events:
        process_event(state, ev)
    # Offline reference: same computation applied to the same event list
    offline = compute_offline_features(events)
    assert state.driver_state["VER"]["tyre_age"] == offline["VER"]["tyre_age"]
    assert state.driver_state["VER"]["compound"] == offline["VER"]["compound"]
```

- [ ] **Step 2: Run test to verify it fails**

Run: `uv run pytest tests/test_skew.py -v`
Expected: FAIL — `compute_offline_features` does not exist

- [ ] **Step 3: Implement `compute_offline_features`**

Create `services/stream_processor/offline.py` with `compute_offline_features(events)` that replays events through the same logic as `RaceState.process_event` and returns per-driver feature dicts. The skew test asserts online (RaceState) equals offline (reference) for identical event sequences.

- [ ] **Step 4: Run test to verify it passes**

Run: `uv run pytest tests/test_skew.py -v`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add services/stream_processor/offline.py tests/test_skew.py
git commit -m "feat: skew test — online features match offline reference"
```

---

### Task 9: Stream processor state handling — traffic, gap, stint tracking (M2)

**Files:**
- Modify: `services/stream_processor/main.py` (add gap, traffic, stint transition logic)
- Create: `tests/test_stream_processor_state.py` (gap updates, traffic detection, stint transitions on pit out)
- Test: `tests/test_stream_processor_state.py`

**Interfaces:**
- Consumes: `services.stream_processor.main.RaceState`, `process_event` (Task 2)
- Produces: enhanced `RaceState` with gap tracking, traffic detection, stint transition on pit_out

- [ ] **Step 1: Write the failing test**

```python
def test_stint_transition_on_pit_out():
    from services.stream_processor.main import RaceState, process_event
    state = RaceState()
    pit_in = {"session_key": 202601, "driver": "VER", "lap": 10, "lap_time": 95.0,
              "sectors": [29.0, 32.0, 34.0], "compound": "SOFT", "tyre_age": 20,
              "pit_in": True, "pit_out": False}
    pit_out = {"session_key": 202601, "driver": "VER", "lap": 11, "lap_time": 90.0,
               "sectors": [27.5, 30.8, 31.7], "compound": "HARD", "tyre_age": 1,
               "pit_in": False, "pit_out": True}
    process_event(state, pit_in)
    process_event(state, pit_out)
    assert state.driver_state["VER"]["stint"] == 2
    assert state.driver_state["VER"]["compound"] == "HARD"
    assert state.driver_state["VER"]["tyre_age"] == 1

def test_traffic_detection_when_gap_below_zone():
    from services.stream_processor.main import RaceState, process_event
    state = RaceState()
    # Leader first
    process_event(state, {"session_key": 202601, "driver": "VER", "lap": 5, "lap_time": 92.5,
                          "sectors": [28.1, 31.2, 33.2], "compound": "SOFT", "tyre_age": 5,
                          "pit_in": False, "pit_out": False, "gap": 0.0})
    # Follower within traffic zone
    process_event(state, {"session_key": 202601, "driver": "HAM", "lap": 5, "lap_time": 93.0,
                          "sectors": [28.5, 31.5, 33.0], "compound": "SOFT", "tyre_age": 5,
                          "pit_in": False, "pit_out": False, "gap": 0.5})
    assert state.driver_state["HAM"]["traffic"] is True
```

- [ ] **Step 2: Run test to verify it fails**

Run: `uv run pytest tests/test_stream_processor_state.py -v`
Expected: FAIL — stint/traffic logic not implemented

- [ ] **Step 3: Implement state handling in `services/stream_processor/main.py`**

Add gap tracking (from event gap field), traffic detection (gap < TRAFFIC_ZONE constant), stint transition on pit_out (increment stint, reset tyre_age to 1). Add TRAFFIC_ZONE = 1.0 constant.

- [ ] **Step 4: Run test to verify it passes**

Run: `uv run pytest tests/test_stream_processor_state.py -v`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add services/stream_processor/main.py tests/test_stream_processor_state.py
git commit -m "feat: stream processor state handling — gap, traffic, stint transitions"
```

---

### Task 10: MLflow registry loading — real model loading from MLflow (M3)

**Files:**
- Modify: `services/prediction_service/main.py` (real MLflow client integration, fallback to stub)
- Create: `tests/test_prediction_service_registry.py` (model loading from MLflow, fallback behavior)
- Test: `tests/test_prediction_service_registry.py`

**Interfaces:**
- Consumes: `services.prediction_service.main.PredictionService` (Task 3)
- Produces: `PredictionService.load_model_from_registry(model_name, stage)` — loads model from MLflow tracking URI; falls back to deterministic stub if MLflow unavailable

- [ ] **Step 1: Write the failing test**

```python
def test_prediction_service_loads_model_from_registry():
    from services.prediction_service.main import PredictionService
    svc = PredictionService(model_name="f1_tyre_production", stage="Production")
    assert svc.model_name == "f1_tyre_production"
    assert svc.stage == "Production"
    pred = svc.score_lap({"tyre_age": 10, "compound": "SOFT", "lap_time": 92.5})
    assert pred["model_version"] is not None

def test_prediction_service_falls_back_to_stub_when_mlflow_unavailable():
    from services.prediction_service.main import PredictionService
    svc = PredictionService(model_name="nonexistent", stage="Production")
    pred = svc.score_lap({"tyre_age": 5, "compound": "MEDIUM", "lap_time": 91.0})
    assert "expected_lap_time" in pred
```

- [ ] **Step 2: Run test to verify it fails**

Run: `uv run pytest tests/test_prediction_service_registry.py -v`
Expected: FAIL — MLflow registry loading not implemented

- [ ] **Step 3: Implement MLflow loading in `services/prediction_service/main.py`**

Add `mlflow` client import, `load_model_from_registry(model_name, stage)` method that connects to MLflow tracking URI, loads the model version at the given stage, and falls back to the deterministic stub if MLflow is unavailable or model not found. Add `model_name` and `stage` constructor params.

- [ ] **Step 4: Run test to verify it passes**

Run: `uv run pytest tests/test_prediction_service_registry.py -v`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add services/prediction_service/main.py tests/test_prediction_service_registry.py
git commit -m "feat: MLflow registry loading with stub fallback"
```

---

### Task 11: Shadow model deployment (M3)

**Files:**
- Modify: `services/prediction_service/main.py` (shadow model scoring, latency tracking)
- Create: `tests/test_prediction_service_shadow.py` (shadow scoring, shadow doesn't affect live output)
- Test: `tests/test_prediction_service_shadow.py`

**Interfaces:**
- Consumes: `services.prediction_service.main.PredictionService` (Task 10)
- Produces: `score_shadow(features)` — scores with shadow model, returns prediction with shadow model version; live path unchanged

- [ ] **Step 1: Write the failing test**

```python
def test_shadow_model_scores_independently():
    from services.prediction_service.main import PredictionService
    svc = PredictionService(model_name="prod", stage="Production", shadow_name="candidate", shadow_stage="Staging")
    features = {"tyre_age": 10, "compound": "SOFT", "lap_time": 92.5}
    live = svc.score_lap(features)
    shadow = svc.score_shadow(features)
    assert live["model_version"] != shadow["model_version"]
    assert "latency_ms" in live and "latency_ms" in shadow

def test_shadow_does_not_affect_live_path():
    from services.prediction_service.main import PredictionService
    svc = PredictionService(model_name="prod", stage="Production", shadow_name="candidate", shadow_stage="Staging")
    features = {"tyre_age": 10, "compound": "SOFT", "lap_time": 92.5}
    live_before = svc.score_lap(features)
    svc.score_shadow(features)
    live_after = svc.score_lap(features)
    assert live_before == live_after
```

- [ ] **Step 2: Run test to verify it fails**

Run: `uv run pytest tests/test_prediction_service_shadow.py -v`
Expected: FAIL — shadow model not implemented

- [ ] **Step 3: Implement shadow model in `services/prediction_service/main.py`**

Add `shadow_name`, `shadow_stage` constructor params. `score_shadow(features)` loads shadow model and scores independently. Live path (`score_lap`) unaffected by shadow calls.

- [ ] **Step 4: Run test to verify it passes**

Run: `uv run pytest tests/test_prediction_service_shadow.py -v`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add services/prediction_service/main.py tests/test_prediction_service_shadow.py
git commit -m "feat: shadow model deployment for candidate evaluation"
```

---

### Task 12: Platform API model registry endpoints (M3)

**Files:**
- Modify: `services/platform_api/main.py` (full /v1/models with stages, metrics; rollback/promote with audit)
- Create: `tests/test_platform_api_models.py` (models list, rollback, promote, audit)
- Test: `tests/test_platform_api_models.py`

**Interfaces:**
- Consumes: `services.platform_api.main.app` (Task 4)
- Produces: FastAPI endpoints `GET /v1/models` (registry versions/stages/metrics), `POST /v1/models/{version}/rollback`, `POST /v1/models/{version}/promote` (guarded, audited)

- [ ] **Step 1: Write the failing test**

```python
def test_models_endpoint_returns_registry_state():
    from fastapi.testclient import TestClient
    from services.platform_api.main import app
    client = TestClient(app)
    resp = client.get("/v1/models")
    assert resp.status_code == 200
    body = resp.json()
    assert "models" in body
    for m in body["models"]:
        assert "version" in m and "stage" in m

def test_rollback_and_promote_are_audited():
    from fastapi.testclient import TestClient
    from services.platform_api.main import app
    client = TestClient(app)
    resp = client.post("/v1/models/v1.2/rollback")
    assert resp.status_code == 200
    assert resp.json()["action"] == "rollback"
    assert "audit_id" in resp.json()
    resp = client.post("/v1/models/v1.3/promote")
    assert resp.status_code == 200
    assert resp.json()["action"] == "promote"
    assert "audit_id" in resp.json()
```

- [ ] **Step 2: Run test to verify it fails**

Run: `uv run pytest tests/test_platform_api_models.py -v`
Expected: FAIL — model registry endpoints not fully implemented

- [ ] **Step 3: Implement model endpoints in `services/platform_api/main.py`**

Add in-memory model registry with versions, stages, metrics. `GET /v1/models` returns list. `POST /v1/models/{version}/rollback` and `/promote` return audit_id and record the event in an audit log. Guard: promote only from Staging/Shadow to Production.

- [ ] **Step 4: Run test to verify it passes**

Run: `uv run pytest tests/test_platform_api_models.py -v`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add services/platform_api/main.py tests/test_platform_api_models.py
git commit -m "feat: platform API model registry with rollback/promote and audit"
```

---

### Task 13: Evidently monitoring jobs — data drift and prediction drift (M4)

**Files:**
- Create: `monitoring/evidently/drift_report.py` (Evidently report generation for data and prediction drift)
- Create: `tests/test_monitoring_drift.py` (drift detection, report generation)
- Test: `tests/test_monitoring_drift.py`

**Interfaces:**
- Consumes: `f1_platform.schemas` models (Task 1)
- Produces: `generate_drift_report(reference, current) -> dict` — Evidently-based drift report with drift flags per feature

- [ ] **Step 1: Write the failing test**

```python
def test_drift_report_detects_distribution_shift():
    from monitoring.evidently.drift_report import generate_drift_report
    reference = [{"tyre_age": i, "lap_time": 90.0 + 0.05 * i} for i in range(1, 21)]
    current = [{"tyre_age": i, "lap_time": 95.0 + 0.05 * i} for i in range(1, 21)]  # shifted
    report = generate_drift_report(reference, current)
    assert "drift_detected" in report
    assert "features" in report

def test_drift_report_no_drift_on_similar_data():
    from monitoring.evidently.drift_report import generate_drift_report
    reference = [{"tyre_age": i, "lap_time": 90.0 + 0.05 * i} for i in range(1, 21)]
    current = [{"tyre_age": i, "lap_time": 90.1 + 0.05 * i} for i in range(1, 21)]  # similar
    report = generate_drift_report(reference, current)
    assert "drift_detected" in report
```

- [ ] **Step 2: Run test to verify it fails**

Run: `uv run pytest tests/test_monitoring_drift.py -v`
Expected: FAIL — `monitoring.evidently.drift_report` does not exist

- [ ] **Step 3: Implement `monitoring/evidently/drift_report.py`**

Use `evidently` library to generate data drift and prediction drift reports. `generate_drift_report(reference, current)` returns dict with `drift_detected` boolean and per-feature drift metrics. Falls back to simple statistical comparison if Evidently unavailable.

- [ ] **Step 4: Run test to verify it passes**

Run: `uv run pytest tests/test_monitoring_drift.py -v`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add monitoring/evidently/drift_report.py tests/test_monitoring_drift.py
git commit -m "feat: Evidently drift monitoring reports"
```

---

### Task 14: Prometheus metrics and alert rules (M4)

**Files:**
- Create: `monitoring/prometheus/rules.yml` (alert rules: rolling MAE, drift, consumer lag)
- Create: `monitoring/prometheus/metrics.py` (Prometheus metrics exposition)
- Create: `tests/test_prometheus_metrics.py` (metric definitions, alert rule structure)
- Test: `tests/test_prometheus_metrics.py`

**Interfaces:**
- Consumes: none (new code)
- Produces: Prometheus metrics (prediction latency, drift flags, consumer lag, MAE) and alert rules

- [ ] **Step 1: Write the failing test**

```python
def test_prometheus_rules_have_required_alerts():
    import yaml
    with open("monitoring/prometheus/rules.yml") as f:
        rules = yaml.safe_load(f)
    alert_names = {a["alert"] for g in rules["groups"] for a in g["rules"] if a.get("alert")}
    assert "HighPredictionLatency" in alert_names
    assert "DriftDetected" in alert_names
    assert "ConsumerLagHigh" in alert_names

def test_metrics_module_exposes_prediction_latency():
    from monitoring.prometheus.metrics import PREDICTION_LATENCY
    assert PREDICTION_LATENCY is not None
```

- [ ] **Step 2: Run test to verify it fails**

Run: `uv run pytest tests/test_prometheus_metrics.py -v`
Expected: FAIL — Prometheus rules/metrics not created

- [ ] **Step 3: Implement Prometheus metrics and rules**

Create `monitoring/prometheus/metrics.py` with Prometheus Counter/Gauge/Histogram for prediction latency, drift flags, consumer lag, MAE. Create `monitoring/prometheus/rules.yml` with alert rules for HighPredictionLatency (p95 > 200ms), DriftDetected, ConsumerLagHigh.

- [ ] **Step 4: Run test to verify it passes**

Run: `uv run pytest tests/test_prometheus_metrics.py -v`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add monitoring/prometheus/rules.yml monitoring/prometheus/metrics.py tests/test_prometheus_metrics.py
git commit -m "feat: Prometheus metrics and alert rules"
```

---

### Task 15: Grafana dashboards (M4)

**Files:**
- Create: `monitoring/grafana/dashboards/platform.json` (platform dashboard: predictions, drift, alerts)
- Create: `tests/test_grafana_dashboard.py` (dashboard structure validation)
- Test: `tests/test_grafana_dashboard.py`

**Interfaces:**
- Consumes: none (dashboard JSON)
- Produces: Grafana dashboard JSON with panels for prediction latency, drift flags, model versions, consumer lag

- [ ] **Step 1: Write the failing test**

```python
def test_grafana_dashboard_has_required_panels():
    import json
    with open("monitoring/grafana/dashboards/platform.json") as f:
        dashboard = json.load(f)
    panel_titles = {p.get("title") for p in dashboard.get("panels", [])}
    assert "Prediction Latency" in panel_titles
    assert "Drift Status" in panel_titles
    assert "Model Versions" in panel_titles
```

- [ ] **Step 2: Run test to verify it fails**

Run: `uv run pytest tests/test_grafana_dashboard.py -v`
Expected: FAIL — Grafana dashboard not created

- [ ] **Step 3: Implement Grafana dashboard**

Create `monitoring/grafana/dashboards/platform.json` with panels for prediction latency (graph), drift status (stat), model versions (table), consumer lag (graph). Use Prometheus data source.

- [ ] **Step 4: Run test to verify it passes**

Run: `uv run pytest tests/test_grafana_dashboard.py -v`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add monitoring/grafana/dashboards/platform.json tests/test_grafana_dashboard.py
git commit -m "feat: Grafana dashboards for platform monitoring"
```

---

### Task 16: Retraining DAG — ingest check, validation, train, evaluate, register (M5)

**Files:**
- Create: `pipelines/retraining_dag.py` (Prefect or Airflow DAG: ingest check → validate → build dataset → train → evaluate → register)
- Create: `tests/test_retraining_dag.py` (DAG structure, task dependencies)
- Test: `tests/test_retraining_dag.py`

**Interfaces:**
- Consumes: none (DAG definition)
- Produces: DAG with tasks: ingest_check, data_validation, dataset_build, train (calls f1-tyre-engine), evaluate, register

- [ ] **Step 1: Write the failing test**

```python
def test_retraining_dag_has_required_tasks():
    from pipelines.retraining_dag import dag
    task_ids = {t.task_id for t in dag.tasks}
    required = {"ingest_check", "data_validation", "dataset_build", "train", "evaluate", "register"}
    assert required.issubset(task_ids)

def test_retraining_dag_task_order():
    from pipelines.retraining_dag import dag
    train_task = next(t for t in dag.tasks if t.task_id == "train")
    upstream = {t.task_id for t in train_task.upstream_list}
    assert "dataset_build" in upstream
```

- [ ] **Step 2: Run test to verify it fails**

Run: `uv run pytest tests/test_retraining_dag.py -v`
Expected: FAIL — `pipelines.retraining_dag` does not exist

- [ ] **Step 3: Implement retraining DAG**

Create `pipelines/retraining_dag.py` using Prefect (or Airflow) with tasks: ingest_check, data_validation, dataset_build, train (calls f1-tyre-engine training entry point), evaluate (against holdout + protected set), register (MLflow registry). Triggers: after each race weekend, on drift alert, or manual.

- [ ] **Step 4: Run test to verify it passes**

Run: `uv run pytest tests/test_retraining_dag.py -v`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add pipelines/retraining_dag.py tests/test_retraining_dag.py
git commit -m "feat: retraining DAG with ingest, validation, train, evaluate, register"
```

---

### Task 17: Gate tests — bad candidate rejected, good candidate promoted (M5)

**Files:**
- Create: `tests/test_gates.py` (gate tests: bad candidate rejected, good candidate promoted)
- Test: `tests/test_gates.py`

**Interfaces:**
- Consumes: `pipelines.retraining_dag.evaluate` (Task 16)
- Produces: `evaluate_candidate(candidate_metrics, production_metrics, protected_set_metrics) -> bool` — gate decision function

- [ ] **Step 1: Write the failing test**

```python
def test_gate_rejects_bad_candidate():
    from pipelines.retraining_dag import evaluate_candidate
    candidate = {"mae": 2.5, "protected_set_mae": 3.0}
    production = {"mae": 1.0, "protected_set_mae": 1.1}
    assert evaluate_candidate(candidate, production) is False

def test_gate_promotes_good_candidate():
    from pipelines.retraining_dag import evaluate_candidate
    candidate = {"mae": 0.8, "protected_set_mae": 0.9}
    production = {"mae": 1.0, "protected_set_mae": 1.1}
    assert evaluate_candidate(candidate, production) is True
```

- [ ] **Step 2: Run test to verify it fails**

Run: `uv run pytest tests/test_gates.py -v`
Expected: FAIL — `evaluate_candidate` does not exist

- [ ] **Step 3: Implement gate evaluation in `pipelines/retraining_dag.py`**

Add `evaluate_candidate(candidate_metrics, production_metrics, protected_set_metrics=None)` function. Gates: candidate must beat production on holdout, not regress on protected set, pass tyre engine's own verdict. Returns True if promoted, False if rejected.

- [ ] **Step 4: Run test to verify it passes**

Run: `uv run pytest tests/test_gates.py -v`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add pipelines/retraining_dag.py tests/test_gates.py
git commit -m "feat: gate tests — bad candidate rejected, good candidate promoted"
```

---

### Task 18: Canary deployment (M6)

**Files:**
- Modify: `services/platform_api/main.py` (canary routing: small share of sessions/drivers to candidate)
- Create: `tests/test_canary.py` (canary routing, canary metrics comparison)
- Test: `tests/test_canary.py`

**Interfaces:**
- Consumes: `services.platform_api.main.app` (Task 12)
- Produces: canary deployment logic — route configurable share of traffic to candidate model, compare metrics with incumbent

- [ ] **Step 1: Write the failing test**

```python
def test_canary_routes_share_of_traffic():
    from fastapi.testclient import TestClient
    from services.platform_api.main import app
    client = TestClient(app)
    resp = client.post("/v1/models/candidate-v1/canary", json={"share": 0.1})
    assert resp.status_code == 200
    assert resp.json()["canary_share"] == 0.1

def test_canary_promotion_requires_metrics():
    from fastapi.testclient import TestClient
    from services.platform_api.main import app
    client = TestClient(app)
    resp = client.post("/v1/models/candidate-v1/canary/promote")
    assert resp.status_code == 400  # no canary metrics yet
```

- [ ] **Step 2: Run test to verify it fails**

Run: `uv run pytest tests/test_canary.py -v`
Expected: FAIL — canary deployment not implemented

- [ ] **Step 3: Implement canary deployment in `services/platform_api/main.py`**

Add canary routing: `POST /v1/models/{version}/canary` with share parameter. Track canary metrics separately. `POST /v1/models/{version}/canary/promote` only succeeds if canary metrics >= incumbent.

- [ ] **Step 4: Run test to verify it passes**

Run: `uv run pytest tests/test_canary.py -v`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add services/platform_api/main.py tests/test_canary.py
git commit -m "feat: canary deployment with metric-gated promotion"
```

---

### Task 19: Rollback mechanism and audit trail (M6)

**Files:**
- Modify: `services/platform_api/main.py` (rollback restores previous version, audit trail)
- Create: `tests/test_rollback_audit.py` (rollback restores version, audit trail records events)
- Test: `tests/test_rollback_audit.py`

**Interfaces:**
- Consumes: `services.platform_api.main.app` (Task 12)
- Produces: rollback restores previous production version; every promotion/rejection/rollback stored with versions, metrics, reason

- [ ] **Step 1: Write the failing test**

```python
def test_rollback_restores_previous_production():
    from fastapi.testclient import TestClient
    from services.platform_api.main import app
    client = TestClient(app)
    client.post("/v1/models/v1.0/promote")
    client.post("/v1/models/v1.1/promote")
    resp = client.post("/v1/models/v1.1/rollback")
    assert resp.status_code == 200
    resp = client.get("/v1/models")
    active = [m for m in resp.json()["models"] if m["stage"] == "Production"]
    assert any(m["version"] == "v1.0" for m in active)

def test_audit_trail_records_promotion():
    from fastapi.testclient import TestClient
    from services.platform_api.main import app
    client = TestClient(app)
    resp = client.post("/v1/models/v1.0/promote")
    assert "audit_id" in resp.json()
    resp = client.get("/v1/audit")
    assert resp.status_code == 200
    assert len(resp.json()["events"]) >= 1
```

- [ ] **Step 2: Run test to verify it fails**

Run: `uv run pytest tests/test_rollback_audit.py -v`
Expected: FAIL — rollback/audit not implemented

- [ ] **Step 3: Implement rollback and audit in `services/platform_api/main.py`**

Add `POST /v1/models/{version}/rollback` that restores the previous production version. Add `GET /v1/audit` endpoint returning all audit events (promotions, rejections, rollbacks) with versions, metrics, reason, timestamp.

- [ ] **Step 4: Run test to verify it passes**

Run: `uv run pytest tests/test_rollback_audit.py -v`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add services/platform_api/main.py tests/test_rollback_audit.py
git commit -m "feat: rollback mechanism and audit trail"
```

---

### Task 20: 2026 regulation drift study and report (M6)

**Files:**
- Create: `studies/drift_2026/report/drift_study.md` (drift study report: results, sample sizes, limits)
- Create: `studies/drift_2026/configs/drift_study.yaml` (study configuration: retraining strategies)
- Create: `tests/test_drift_study.py` (study structure, report validation)
- Test: `tests/test_drift_study.py`

**Interfaces:**
- Consumes: none (study artifacts)
- Produces: drift study report with results, sample sizes, limits; comparison of retraining strategies (never, every race, on drift trigger, weighted)

- [ ] **Step 1: Write the failing test**

```python
def test_drift_study_report_has_required_sections():
    with open("studies/drift_2026/report/drift_study.md") as f:
        report = f.read()
    for section in ("Results", "Sample sizes", "Limits", "Retraining strategies"):
        assert section.lower() in report.lower()

def test_drift_study_config_has_retraining_strategies():
    import yaml
    with open("studies/drift_2026/configs/drift_study.yaml") as f:
        config = yaml.safe_load(f)
    strategies = config.get("retraining_strategies", [])
    assert len(strategies) >= 4
    strategy_names = {s["name"] for s in strategies}
    assert {"never", "every_race", "on_drift", "weighted"}.issubset(strategy_names)
```

- [ ] **Step 2: Run test to verify it fails**

Run: `uv run pytest tests/test_drift_study.py -v`
Expected: FAIL — drift study artifacts not created

- [ ] **Step 3: Implement drift study artifacts**

Create `studies/drift_2026/configs/drift_study.yaml` with retraining strategies (never, every_race, on_drift_trigger, weighted_new_season). Create `studies/drift_2026/report/drift_study.md` with results, sample sizes, limits, and strategy comparison per spec section 9.

- [ ] **Step 4: Run test to verify it passes**

Run: `uv run pytest tests/test_drift_study.py -v`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add studies/drift_2026/ tests/test_drift_study.py
git commit -m "feat: 2026 drift study report and retraining strategy comparison"
```

---

### Task 21: M2–M6 acceptance verification and final commit

**Files:**
- Run full test suite
- Verify compose config validates
- Verify gh auth is Praneeth-2602
- Commit final M2–M6 state

**Interfaces:**
- Consumes: all previous tasks
- Produces: M2–M6 complete, tree clean, tests green

- [ ] **Step 1: Run full test suite**

Run: `uv run pytest tests/ -v`
Expected: PASS — all tests green

- [ ] **Step 2: Verify compose config**

Run: validate compose.yaml structure
Expected: valid compose with all services

- [ ] **Step 3: Verify gh auth**

Run: `gh auth status`
Expected: Active account: Praneeth-2602

- [ ] **Step 4: Commit M2–M6 completion**

```bash
git add -A
git commit -m "feat: M2–M6 complete — monitoring, retraining, canary, rollback, drift study"
```

---

**Self-review against spec:**

| Spec section | Covered by |
|---|---|
| §5 Kafka topics | Task 8 (skew), Task 9 (state handling) |
| §6 Streaming and serving | Task 8–9 (stream processor), Task 10–11 (prediction service), Task 12 (platform API) |
| §7 Monitoring | Task 13 (Evidently), Task 14 (Prometheus), Task 15 (Grafana) |
| §8 Retraining/gates/promotion | Task 16 (DAG), Task 17 (gates), Task 18 (canary), Task 19 (rollback/audit) |
| §9 Drift study | Task 20 (drift study report) |
| §10 Platform API | Task 12 (models endpoints), Task 18 (canary), Task 19 (rollback/audit) |
| §12 Testing and CI | Task 8–20 (all task tests), CI from M1 |
| §13 Milestones M2–M6 | Tasks 8–21 |
| §14 Acceptance criteria | Tasks 13–20 (drift alert → retrain → gates, rollback, drift study report) |