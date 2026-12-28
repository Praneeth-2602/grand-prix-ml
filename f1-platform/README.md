# f1-platform (MLOps layer)

Repo 4 of 5 in the F1 system. Owns the runtime: streaming, serving glue, monitoring, retraining, promotion, CI/CD and the 2026 drift study.

## Purpose

Run the three engines as a production-style system. Historical races are replayed through Kafka as if live, models score events in real time, monitoring detects data, prediction and performance drift, and an automated pipeline retrains and promotes models through gated stages with rollback. This repo contains no modelling logic — it orchestrates the engines through pinned packages, images and registry entries.

## Layout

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

## Milestones

1. **M1:** Compose stack with Kafka, registry and replay from `f1-data-engine`.
2. **M2:** stream processor, state handling and skew test.
3. **M3:** prediction service with registry loading and platform API.
4. **M4:** monitoring, dashboards and alert rules.
5. **M5:** retraining DAG, gates and shadow deployment.
6. **M6:** canary, rollback, audit trail, drift study and report.

## Acceptance criteria

- One command starts the whole stack, and a replayed race produces live predictions visible through the platform API.
- Killing and restarting any consumer mid-race corrupts no state and duplicates no predictions.
- Drift on real or injected data triggers an alert, a candidate is trained, and the gates decide correctly (bad rejected, good promoted).
- Rollback works and is recorded in the audit trail.
- The drift study report states results, sample sizes and limits clearly.

See `Spec f1-platform (MLOps layer).md` at the repo root for the full spec.
