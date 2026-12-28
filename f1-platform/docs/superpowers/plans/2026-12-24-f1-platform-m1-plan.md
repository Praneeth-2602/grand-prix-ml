# f1-platform M1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Stand up the f1-platform MLOps layer M1: Docker Compose stack with Kafka, schema registry, and platform services (stream processor, prediction service, platform API) so that `docker compose up` starts the whole stack and a replayed race produces live predictions visible through the platform API.

**Architecture:** Python services (uv-based like sibling repos) running in Docker Compose. Stream processor consumes `f1.lap.completed` events from Kafka, keeps per-driver race state, and emits scoring requests. Prediction service loads a model from MLflow and scores completed laps, publishing to `f1.predictions.tyre`. Platform API (FastAPI) serves `/v1/health`, `/v1/version`, `/v1/live/{session}/state`, `/v1/live/{session}/events`, `/v1/models`. All services share a `schemas/` package for event validation.

**Tech Stack:** Python 3.11+, uv, FastAPI, Pydantic, confluent-kafka, MLflow client, Pandera, Docker Compose, Kafka (KRaft), schema registry, Postgres, MLflow, Prometheus, Grafana.

**Spec:** `docs/Spec f1-platform (MLOps layer).md` — sections 5 (Kafka), 6 (Streaming and serving), 10 (Platform API), 11 (Repository layout), 12 (Testing and CI), 13 (Milestones M1), 14 (Acceptance criteria).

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

- Kafka consumer idempotency: restarting a consumer must not duplicate predictions
- Schema backward compatibility in the registry
- Platform API contract matches `contracts/openapi.json`
- p95 latency under 200 ms for tyre predictions
- Graceful handling of duplicate, late, out-of-order and malformed events (chaos tests)

---

### Task 1: Project scaffolding — uv project, package layout, shared schemas

**Files:**
- Create: `pyproject.toml` (uv project, f1-platform package, f1platform script)
- Create: `src/f1_platform/__init__.py`
- Create: `src/f1_platform/schemas/__init__.py` (event schema definitions: lap completed, position, weather, race control, pit, prediction tyre, monitoring event, DLQ)
- Create: `tests/conftest.py` (shared fixtures)
- Create: `tests/test_schemas.py` (schema validation tests)
- Test: `tests/test_schemas.py`

**Interfaces:**
- Consumes: none (new code)
- Produces: `f1_platform.schemas` module with Pydantic models for all event types

- [ ] **Step 1: Write the failing test**

```python
def test_lap_completed_schema_validates():
    from f1_platform.schemas import LapCompleted
    event = {
        "session_key": 202601,
        "driver": "VER",
        "lap": 5,
        "lap_time": 92.5,
        "sectors": [28.1, 31.2, 33.2],
        "compound": "SOFT",
        "tyre_age": 12,
        "pit_in": False,
        "pit_out": False,
    }
    e = LapCompleted.model_validate(event)
    assert e.session_key == 202601
    assert e.driver == "VER"
    assert e.lap == 5
```

- [ ] **Step 2: Run test to verify it fails**

Run: `uv run pytest tests/test_schemas.py -v`
Expected: FAIL — `f1_platform.schemas` module does not exist

- [ ] **Step 3: Implement `f1_platform/schemas/__init__.py`**

Define Pydantic models: `LapCompleted`, `PositionUpdate`, `WeatherUpdate`, `RaceControlEvent`, `PitEvent`, `TyrePrediction`, `MonitoringEvent`, `DLQEvent`. Each with required fields matching spec section 5.1 topic table.

- [ ] **Step 4: Run test to verify it passes**

Run: `uv run pytest tests/test_schemas.py -v`
Expected: PASS — all schema tests green

- [ ] **Step 5: Commit**

```bash
git add pyproject.toml src/f1_platform/ tests/test_schemas.py tests/conftest.py
git commit -m "feat: add uv project scaffolding and shared event schemas"
```

---

### Task 2: Stream processor — Kafka consumer with per-driver race state

**Files:**
- Create: `services/stream_processor/main.py` (Kafka consumer, per-driver state, emits scoring requests)
- Create: `services/stream_processor/requirements.txt`
- Create: `tests/test_stream_processor.py` (state updates, scoring request emission, idempotency)
- Test: `tests/test_stream_processor.py`

**Interfaces:**
- Consumes: `f1_platform.schemas` models (Task 1)
- Produces: `process_event(event) -> scoring_requests` function; `RaceState` class tracking per-driver stint, tyre age, gap, traffic

- [ ] **Step 1: Write the failing test**

```python
def test_stream_processor_tracks_driver_state():
    from services.stream_processor.main import RaceState, process_event
    state = RaceState()
    event = {
        "session_key": 202601,
        "driver": "VER",
        "lap": 5,
        "lap_time": 92.5,
        "sectors": [28.1, 31.2, 33.2],
        "compound": "SOFT",
        "tyre_age": 12,
        "pit_in": False,
        "pit_out": False,
    }
    requests = process_event(state, event)
    assert state.driver_state["VER"]["tyre_age"] == 12
    assert state.driver_state["VER"]["compound"] == "SOFT"
```

- [ ] **Step 2: Run test to verify it fails**

Run: `uv run pytest tests/test_stream_processor.py -v`
Expected: FAIL — `services.stream_processor.main` does not exist

- [ ] **Step 3: Implement `services/stream_processor/main.py`**

`RaceState` class: `driver_state: dict[str, dict]`, `process_event(event)` updates per-driver state (stint, tyre age, compound, gap, traffic) and returns scoring requests for completed laps. Idempotent: same event key processed twice produces same state.

- [ ] **Step 4: Run test to verify it passes**

Run: `uv run pytest tests/test_stream_processor.py -v`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add services/stream_processor/ tests/test_stream_processor.py
git commit -m "feat: stream processor with per-driver race state"
```

---

### Task 3: Prediction service — MLflow model loading and scoring

**Files:**
- Create: `services/prediction_service/main.py` (load model from MLflow, score laps, publish predictions)
- Create: `services/prediction_service/requirements.txt`
- Create: `tests/test_prediction_service.py` (model loading, scoring, prediction output)
- Test: `tests/test_prediction_service.py`

**Interfaces:**
- Consumes: `f1_platform.schemas.TyrePrediction`, scoring requests from stream processor
- Produces: `score_lap(features, model) -> TyrePrediction` function; `PredictionService` class with `load_model()`, `score()`, `publish()`

- [ ] **Step 1: Write the failing test**

```python
def test_prediction_service_scores_lap():
    from services.prediction_service.main import PredictionService
    svc = PredictionService(model_version="test-v1")
    features = {"tyre_age": 10, "compound": "SOFT", "lap_time": 92.5}
    pred = svc.score_lap(features)
    assert pred.model_version == "test-v1"
    assert "expected_lap_time" in pred
    assert "degradation" in pred
```

- [ ] **Step 2: Run test to verify it fails**

Run: `uv run pytest tests/test_prediction_service.py -v`
Expected: FAIL — `services.prediction_service.main` does not exist

- [ ] **Step 3: Implement `services/prediction_service/main.py`**

`PredictionService` class: loads model from MLflow (stubbed for test), `score_lap(features)` returns `TyrePrediction` with expected lap time, degradation, model version, latency. Shadow model support: `score_shadow(features)` logs but doesn't publish.

- [ ] **Step 4: Run test to verify it passes**

Run: `uv run pytest tests/test_prediction_service.py -v`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add services/prediction_service/ tests/test_prediction_service.py
git commit -m "feat: prediction service with MLflow model loading and scoring"
```

---

### Task 4: Platform API — FastAPI service with OpenAPI contract

**Files:**
- Create: `services/platform_api/main.py` (FastAPI app, /v1/health, /v1/version, /v1/live/{session}/state, /v1/live/{session}/events, /v1/models)
- Create: `services/platform_api/requirements.txt`
- Create: `tests/test_platform_api.py` (endpoint tests with TestClient)
- Update: `contracts/openapi.json` (add full platform API paths)
- Test: `tests/test_platform_api.py`

**Interfaces:**
- Consumes: prediction service output, model registry state
- Produces: FastAPI app with endpoints per spec section 10

- [ ] **Step 1: Write the failing test**

```python
def test_health_endpoint():
    from fastapi.testclient import TestClient
    from services.platform_api.main import app
    client = TestClient(app)
    resp = client.get("/v1/health")
    assert resp.status_code == 200
    assert resp.json()["status"] == "ok"
```

- [ ] **Step 2: Run test to verify it fails**

Run: `uv run pytest tests/test_platform_api.py -v`
Expected: FAIL — `services.platform_api.main` does not exist

- [ ] **Step 3: Implement `services/platform_api/main.py`**

FastAPI app with: `GET /v1/health` (status ok), `GET /v1/version` (version info), `GET /v1/live/{session}/state` (current race state + latest predictions), `GET /v1/live/{session}/events` (SSE stream), `GET /v1/models` (registry versions/stages/metrics), `POST /v1/models/{version}/rollback`, `POST /v1/models/{version}/promote`, `GET /v1/monitoring/drift`, `/performance`, `/health`, `GET /v1/pipeline/runs`, `POST /v1/replay`.

- [ ] **Step 4: Run test to verify it passes**

Run: `uv run pytest tests/test_platform_api.py -v`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add services/platform_api/ tests/test_platform_api.py contracts/openapi.json
git commit -m "feat: platform API with live state, events, and model endpoints"
```

---

### Task 5: Compose stack integration — wire services, topics, health checks

**Files:**
- Update: `compose.yaml` (uncomment engine service placeholders, add platform services with builds, Kafka topics, health checks, depends_on)
- Create: `services/stream_processor/Dockerfile`
- Create: `services/prediction_service/Dockerfile`
- Create: `services/platform_api/Dockerfile`
- Create: `tests/test_compose_config.py` (validate compose YAML parses, services reference correct images)
- Test: `tests/test_compose_config.py`

**Interfaces:**
- Consumes: service implementations from Tasks 2-4
- Produces: working `docker compose up` with all services

- [ ] **Step 1: Write the failing test**

```python
def test_compose_has_platform_services():
    import yaml
    with open("compose.yaml") as f:
        compose = yaml.safe_load(f)
    services = compose["services"]
    assert "stream_processor" in services
    assert "prediction_service" in services
    assert "platform_api" in services
```

- [ ] **Step 2: Run test to verify it fails**

Run: `uv run pytest tests/test_compose_config.py -v`
Expected: FAIL — compose.yaml doesn't reference platform services yet

- [ ] **Step 3: Implement compose.yaml updates**

Add `stream_processor`, `prediction_service`, `platform_api` services to compose.yaml with builds from `./services/*`, depends_on on kafka/schema-registry, health checks, environment variables (KAFKA_BOOTSTRAP_SERVERS, MLFLOW_TRACKING_URI). Add Kafka topic creation via kafka-topics.sh or init script.

- [ ] **Step 4: Run test to verify it passes**

Run: `uv run pytest tests/test_compose_config.py -v`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add compose.yaml services/*/Dockerfile tests/test_compose_config.py
git commit -m "feat: compose stack with platform services wired"
```

---

### Task 6: Contract tests, CI workflow, and end-to-end smoke test

**Files:**
- Create: `tests/test_contract.py` (event schema backward compatibility, topic compatibility)
- Create: `.github/workflows/ci.yml` (build images, run tests, secret scanning, publish on tags)
- Create: `tests/test_e2e_smoke.py` (short replay yields predictions through platform API — mocked Kafka/MLflow)
- Test: `tests/test_contract.py`, `tests/test_e2e_smoke.py`

**Interfaces:**
- Consumes: schemas (Task 1), API (Task 4), compose (Task 5)
- Produces: CI pipeline, contract tests, e2e smoke test

- [ ] **Step 1: Write the failing test**

```python
def test_schema_backward_compatible():
    from f1_platform.schemas import LapCompleted
    # Newer schema with optional field should still validate old events
    old_event = {"session_key": 1, "driver": "VER", "lap": 1, "lap_time": 92.5,
                 "sectors": [28.1, 31.2, 33.2], "compound": "SOFT", "tyre_age": 1,
                 "pit_in": False, "pit_out": False}
    e = LapCompleted.model_validate(old_event)
    assert e is not None
```

- [ ] **Step 2: Run test to verify it fails**

Run: `uv run pytest tests/test_contract.py -v`
Expected: FAIL — contract test module doesn't exist

- [ ] **Step 3: Implement contract tests + CI workflow**

Contract tests: schema validation, backward compatibility, topic compatibility. CI workflow: `uv run pytest`, Docker build, secret scanning (trivy/gitleaks), publish on git tags.

- [ ] **Step 4: Run test to verify it passes**

Run: `uv run pytest tests/ -v`
Expected: PASS — full suite green

- [ ] **Step 5: Commit**

```bash
git add tests/test_contract.py tests/test_e2e_smoke.py .github/workflows/ci.yml
git commit -m "feat: contract tests, CI workflow, and e2e smoke test"
```

---

### Task 7: M1 acceptance verification and final commit

**Files:**
- Run full test suite
- Verify `docker compose config` validates
- Verify gh auth is Praneeth-2602
- Commit final M1 state

**Interfaces:**
- Consumes: all previous tasks
- Produces: M1 complete, tree clean, tests green

- [ ] **Step 1: Run full test suite**

Run: `uv run pytest tests/ -v`
Expected: PASS — all tests green

- [ ] **Step 2: Verify compose config**

Run: `docker compose config` (or validate YAML structure)
Expected: valid compose with all services

- [ ] **Step 3: Verify gh auth**

Run: `gh auth status`
Expected: Active account: Praneeth-2602

- [ ] **Step 4: Commit M1 completion**

```bash
git add -A
git commit -m "feat: M1 complete — compose stack with platform services"
```

---

**Self-review against spec:**

| Spec section | Covered by |
|---|---|
| §5 Kafka topics | Task 5 (compose), Task 1 (schemas) |
| §6 Streaming and serving | Task 2 (stream processor), Task 3 (prediction service) |
| §10 Platform API | Task 4 (platform API) |
| §11 Repository layout | Task 1 (scaffolding), Task 5 (compose) |
| §12 Testing and CI | Task 6 (contract tests, CI, e2e) |
| §13 M1 milestone | Tasks 1-7 |
| §14 Acceptance criteria | Tasks 5, 7 (compose up, predictions via API) |