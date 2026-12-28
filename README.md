# Grand Prix ML

F1 ML platform monorepo: a unified Docker Compose stack combining the Formula 1 data-ingest, tyre, strategy, platform, and webapp services into a single public repository.

## Repository layout

| Directory | Service | Published port |
|---|---|---|
| `f1-data-engine/` | Data-ingest batch job | — |
| `f1-tyre-engine/` | Tyre API | 8001 |
| `f1-strategy-engine/` | Strategy API | 8002 |
| `f1-platform/` | Kafka, MLflow, stream processor, prediction service, platform API, Prometheus, Grafana | 8000 / 3001 |
| `f1-webapp/` | Web app (live mode; reads the tyre / strategy / platform APIs) | 3000 |
| `design-system/` | Shared design-system assets (not a deployable service) | — |

## Prerequisites

- Docker and Docker Compose
- Git

## Quick start

From the monorepo root, build and run every service together:

```bash
docker compose -f docker-compose.yml up --build
```

The root `docker-compose.yml` includes `f1-platform/compose.yaml` and brings up the full stack:
- `tyre-api` → published 8001 → 8000
- `strategy-api` → published 8002 → 8000
- `platform-api` → 8000
- `prometheus` / `grafana` → Grafana on 3001
- `webapp` → 3000

## Per-service overview

### `f1-data-engine`
Batch data-ingest job. Run it as a one-off Compose service.

### `f1-tyre-engine`
Tyre API service. Exposes tyre data on port 8001.

### `f1-strategy-engine`
Strategy API service. Exposes race-strategy computations on port 8002.

### `f1-platform`
The platform backbone: Kafka, MLflow, stream processor, prediction service, platform API, Prometheus, and Grafana. Defined in `f1-platform/compose.yaml` and included from the root `docker-compose.yml`.

### `f1-webapp`
Next.js web application running in live mode; reads the tyre, strategy, and platform APIs. Served on port 3000.

### `design-system`
Shared design-system assets. Not a deployable service.

## Environment variables

Each service may ship its own `.env.example`. Copy it to `.env` and adjust as needed, or set variables per service in `docker-compose.yml`.

## Testing

Each service keeps its own test suite under its `tests/` directory. Run per service, e.g.:

```bash
cd f1-tyre-engine && pytest
```

## Contributing

1. Create a branch from `main`.
2. Make changes in the relevant service directory.
3. Commit with local git config (`Praneeth-2602` / `praneeth.palugula@gmail.com`). No AI attribution lines are appended to commit messages.
4. Open a pull request against `main`.

## License

Private / internal.
