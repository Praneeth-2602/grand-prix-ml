# Spec: f1-platform (MLOps layer)

*Repo 4 of 5 in the F1 system. Owns the runtime: streaming, serving glue, monitoring, retraining, promotion, CI/CD and the 2026 drift study.*

## 1. Purpose

Run the three engines as a production-style system. Historical races are replayed through Kafka as if live, models score events in real time, monitoring detects data, prediction and performance drift, and an automated pipeline retrains and promotes models through gated stages with rollback. This repo contains no modelling logic. It orchestrates the engines.

## 2. Scope

**In scope**

- Docker Compose stack: Kafka (KRaft), schema registry, Postgres, MLflow, Prometheus, Grafana, orchestrator, and all engine services.
- Stream processor and prediction service that consume Kafka events and call the engines.
- Monitoring: data quality, drift, prediction drift, rolling model performance, system health, alerting.
- Retraining pipeline, evaluation gates, shadow and canary deployment, promotion and rollback.
- Platform API that serves live predictions, monitoring results and registry state to the webapp.
- Cross-repo CI: integration and end-to-end tests, image builds and release pinning.
- The 2026 regulation drift study and report.

**Out of scope**

- Training and model code (`f1-tyre-engine`), simulation code (`f1-strategy-engine`), ingest code (`f1-data-engine`). They are used through pinned packages, images and registry entries.
- UI. The MLOps Console lives in `f1-webapp`.
- Cloud scale. Single-machine Compose is the target, with a written note on how each part maps to Kubernetes or managed services.

## 3. System context

```
f1-data-engine (replay producer) -> Kafka -> stream processor -> prediction service (f1_tyre)
                                                   |-> strategy refresh (f1_strategy)
                                                   |-> predictions topics -> Postgres -> platform API -> f1-webapp
monitoring job (Evidently) <- predictions + actuals -> Prometheus -> Grafana, alerts
orchestrator -> f1-tyre-engine train -> MLflow registry -> deployment controller (shadow, canary, production)
```

## 4. Interfaces

### 4.1 Consumed

| Repo | What | How |
| --- | --- | --- |
| `f1-data-engine` | Replay producer, event schemas, gold snapshots | Container image and pinned `f1_data` package |
| `f1-tyre-engine` | `TyreModel`, training entry point with pass or fail verdict, registry client | Pinned package, image and MLflow registry |
| `f1-strategy-engine` | Strategy simulation for periodic refresh, backtest metrics | Pinned package or HTTP API |

### 4.2 Provided

| Interface | Consumers | Form |
| --- | --- | --- |
| Platform API | `f1-webapp` | HTTP, OpenAPI at `contracts/openapi.json` |
| Compose stack and release manifest | developers, CI | `compose.yaml`, `releases.lock` (exact versions of all repos) |
| Dashboards and alert rules | operators | Grafana JSON and Prometheus rules in the repo |

## 5. Kafka design

### 5.1 Topics

| Topic | Key | Contents |
| --- | --- | --- |
| `f1.lap.completed` | `session:driver` | Lap time, sectors, compound, tyre age, pit flags |
| `f1.position` | `session:driver` | Position and gap updates |
| `f1.weather` | `session` | Track and air temperature, rain |
| `f1.race_control` | `session` | Flags, safety car, virtual safety car |
| `f1.pit` | `session:driver` | Pit in and out events |
| `f1.predictions.tyre` | `session:driver` | Expected lap time, degradation, model version, latency |
| `f1.predictions.strategy` | `session:driver` | Recommendations and probabilities, versions and seed |
| `f1.monitoring.events` | `session` | Drift flags, alerts, promotion events |
| `f1.dlq` | any | Malformed or failed events with reason |

### 5.2 Rules

- Event schemas are owned by `f1-data-engine` (`contracts/events/`) and pulled in at a pinned version. Prediction and monitoring schemas are owned here. Compatibility mode is backward in the schema registry.
- Partition by session and driver to preserve per-driver order.
- Consumers are idempotent with committed offsets, so restarts do not duplicate predictions.
- Event time is the race clock. Only the producer applies the speed multiplier.

## 6. Streaming and serving

- **Stream processor:** keeps per-driver race state (current stint, tyre age, recent clean laps, gap, traffic) and emits scoring requests. Features come from the shared `f1_tyre.features` code, so there is no training and serving skew.
- **Prediction service:** loads the production model from MLflow, scores each completed lap, publishes predictions with model version and latency, and supports running a shadow model on the same events.
- **Strategy refresh:** calls the strategy engine every few laps or on key events (pit, safety car) and publishes recommendations.
- **Service levels:** tyre prediction p95 under 200 ms, strategy refresh within a few seconds at replay speed up to 10x.

## 7. Monitoring

| Layer | Signals |
| --- | --- |
| Data quality | Missing fields, out-of-range values, event lag, duplicates, DLQ rate |
| Data drift | Feature distribution shift against the training reference (PSI, Kolmogorov-Smirnov) |
| Prediction drift | Shift in predicted lap time and degradation distributions |
| Model performance | Rolling MAE of predicted versus actual lap time as actuals arrive each lap |
| Strategy layer | After each race, compare recommended versus realised outcomes and backtest metrics |
| System health | Consumer lag, throughput, errors, p95 latency, resource use |

Tooling: Evidently reports per window (race or N laps), Prometheus metrics, Grafana dashboards. Every prediction is logged with inputs and model version, and later joined with the actual outcome for offline analysis.

Alert rules start simple (rolling MAE above baseline by a margin for consecutive laps, drift in more than a share of monitored features, sustained consumer lag) and are tuned with data. Every alert has a documented action to avoid alert fatigue.

## 8. Retraining, gates and promotion

- **Orchestration:** Prefect or Airflow DAG: ingest check, data validation, dataset build, train (call into `f1-tyre-engine`), evaluate, register.
- **Triggers:** after each race weekend, on drift alert, or manual.
- **Gates:** the candidate must pass the tyre engine’s own verdict, beat the production model on a recent holdout, and not regress on the protected set of older races.
- **Stages:** shadow (scores live events, output only logged), canary (small share of sessions or drivers), production. Promotion needs shadow and canary metrics at least as good as the incumbent.
- **Rollback:** a single command or API call restores the previous production version and logs the event.
- **Audit:** every promotion, rejection and rollback is stored with versions, metrics and reason, and shown in the MLOps Console.

## 9. 2026 regulation drift study

The headline experiment of the whole project.

1. Train `model_v1` on 2023 to 2025 races and freeze it.
2. Replay 2026 races in calendar order through the live pipeline.
3. Record when detectors fire, how performance degrades and how many races pass before the alarm.
4. Compare retraining strategies: never retrain, retrain after every race, retrain on drift trigger, and retrain with weights favouring the new season.
5. Report accuracy versus retraining cost versus risk of promoting a bad model.

Use only the 2026 races actually available in the data source, state the number used, and use bootstrap intervals. As a complement, run synthetic shift experiments on older data to test the detectors where real 2026 data is thin.

## 10. Platform API

- `GET /v1/live/{session}/state` current race state and latest predictions
- `GET /v1/live/{session}/events` SSE or WebSocket stream of predictions and alerts
- `GET /v1/models` registry versions, stages, metrics, dataset versions
- `POST /v1/models/{version}/rollback` and `POST /v1/models/{version}/promote` (guarded, audited)
- `GET /v1/monitoring/drift`, `/performance`, `/health` timelines for the console
- `GET /v1/pipeline/runs` retraining runs and gate results
- `POST /v1/replay` start, pause, change speed or stop a replay session

## 11. Repository layout

```
f1-platform/
  compose.yaml
  releases.lock           # pinned versions of all repos
  services/
    stream_processor/
    prediction_service/
    strategy_refresher/
    platform_api/
    deployment_controller/
  pipelines/              # Prefect or Airflow DAGs
  monitoring/             # Evidently jobs, Prometheus rules, Grafana dashboards
  schemas/                # prediction and monitoring event schemas
  studies/drift_2026/     # notebooks, configs, report
  contracts/openapi.json
  tests/
    integration/  e2e/  chaos/
  docs/                   # runbooks, architecture, Kubernetes mapping
  .github/workflows/
```

## 12. Testing and CI

- **Contract tests:** event schemas and topic compatibility.
- **Replay determinism:** the same seed gives identical predictions.
- **Chaos tests:** duplicate, late, out-of-order and malformed events, and a consumer restart mid-race.
- **Skew test:** online features equal offline features for the same laps.
- **Gate tests:** a deliberately bad candidate must be rejected, and a good one promoted through shadow and canary.
- **End-to-end:** a short replay yields predictions, metrics and a platform API update within time limits.
- **Cross-repo CI:** on every engine release, build `releases.lock` candidates and run the full integration suite before bumping versions here. GitHub Actions also builds images, runs secret scanning and publishes versions on tags.

## 13. Milestones

1. **M1:** Compose stack with Kafka, registry and replay from `f1-data-engine`.
2. **M2:** stream processor, state handling and skew test.
3. **M3:** prediction service with registry loading and platform API.
4. **M4:** monitoring, dashboards and alert rules.
5. **M5:** retraining DAG, gates and shadow deployment.
6. **M6:** canary, rollback, audit trail, drift study and report.

## 14. Acceptance criteria

- One command starts the whole stack, and a replayed race produces live predictions visible through the platform API.
- Killing and restarting any consumer mid-race corrupts no state and duplicates no predictions.
- Drift on real or injected data triggers an alert, a candidate is trained, and the gates decide correctly (bad rejected, good promoted).
- Rollback works and is recorded in the audit trail.
- The drift study report states results, sample sizes and limits clearly.

## 15. Risks

- **Over-engineering.** Keep a minimal path working end to end first (one topic, one model, one dashboard), then add parts.
- **Few 2026 races** weaken statistical conclusions. Use intervals and synthetic shift tests, and state limits.
- **Cross-repo version drift.** `releases.lock` and integration CI are the control, and nothing deploys from unpinned versions.
- **Source changes** in F1 data access. Handled in `f1-data-engine`, which this repo treats as a black box.
- **Resource limits** on a laptop. Provide a lightweight profile (single broker, minimal observability) and a full profile.
