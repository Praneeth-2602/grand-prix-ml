# F1 Demo System — Operations Playbook

This playbook covers how to run, verify, and operate the unified F1 demo across all five repos:
`f1-data-engine`, `f1-tyre-engine`, `f1-strategy-engine`, `f1-platform`, and `f1-webapp`.

---

## 1. System overview

| # | Repo | Role | Port |
|---|------|------|------|
| 1 | `f1-data-engine` | OpenF1 ingest → raw/silver/gold, query API, replay producer | — (batch job) |
| 2 | `f1-tyre-engine` | Tyre degradation modelling, training, prediction API | 8001 |
| 3 | `f1-strategy-engine` | Race simulation, Monte Carlo, strategy search, undercut | 8002 |
| 4 | `f1-platform` | Kafka, MLflow, Postgres, stream processor, prediction service, platform API, Grafana | 8000 / 5000 / 9092 / 3001 |
| 5 | `f1-webapp` | Next.js showcase — Replay Studio, Tyre Lab, Strategy Lab, MLOps Console | 3000 |

Build order: data → tyre → strategy → platform → webapp. Each later area unlocks as its engine matures.

All engines are complete per their specs (see `status.md` and each repo's `docs/Spec <engine>.md`).

---

## 2. Prerequisites

- **Docker** and **Docker Compose** (v2)
- **Ports free**: 3000, 3001, 5000, 8000, 8001, 8002, 9090, 9092, 5432, 8081
- **gh** authenticated as `Praneeth-2602` (only needed for commits)

---

## 3. Run the full stack

From the f1 project root:

```bash
cd /Users/praneethpalugula/P-drive/Projects/ml/f1
docker compose -f docker-compose.yml up --build -d
```

The `--build` flag is required the first time (and after dependency changes) so that `uvicorn`, `kafka-python`, and the new service entrypoints are installed.

Watch containers come up:

```bash
docker compose -f docker-compose.yml ps
docker compose -f docker-compose.yml logs -f  # stream logs
```

---

## 4. Verify health endpoints

Once all containers are running/healthy, verify each backend:

```bash
curl http://localhost:8000/v1/health    # platform API
curl http://localhost:8001/v1/health    # tyre API
curl http://localhost:8002/v1/health    # strategy API
curl http://localhost:3000              # webapp
curl http://localhost:3001              # grafana
```

Expected: each API returns `{"status":"ok"}`. The webapp should load in **live mode** (no fixture banner) because `NEXT_PUBLIC_FIXTURE_MODE=false` is set in compose.

---

## 5. Using the webapp

Open `http://localhost:3000` in your browser. The left nav lets you jump between areas:

| Page | What it does | Backend needed? |
|------|-------------|-----------------|
| **Home** | Entry point with links to all areas | No |
| **Replay Studio** (`/replay`) | Animated track map, playhead, leaderboard, gap/position/stint charts, commentary, undercut & drift theaters | No (fixture mode) |
| **Tyre Lab** (`/tyre`) | Degradation curves by compound, model card, model comparison, **live lap-time inference** | Optional (live curves + lap prediction if tyre API up) |
| **Strategy Lab** (`/strategy`) | Build pit strategies, **live Monte Carlo simulation**, undercut probability widget, strategy comparison, shareable `?strategy=...` URLs | Optional (live assumptions/undercut/simulation if strategy API up) |
| **Inference Demo** (`/inference`) | Side-by-side live inference: tyre lap-time prediction (`POST /v1/predict/lap`) + strategy Monte Carlo (`POST /v1/simulate`) | Optional (live if tyre + strategy APIs up) |
| **MLOps Console** (`/mlops`) | Model registry, drift timeline, performance charts, pipeline runs, system health, **live session state** | Yes (live data if platform API up) |
| **Guided Tour** (`/tour`) | Scripted path through all four areas | No |

**Fixture mode**: The webapp defaults to fixture mode (`NEXT_PUBLIC_FIXTURE_MODE=true`) when no backend is running. When the platform API is up, compose sets `NEXT_PUBLIC_FIXTURE_MODE=false` and the app switches to live mode, fetching real data from `http://localhost:8000`.

---

## 6. MLOps Console — dashboard data

The MLOps Console (`/mlops`) has six tabs:

| Tab | Data source | What you see |
|-----|-------------|--------------|
| **Live mode** | Platform API + fixture fallback | Replay speed, strategy recommendation, event log |
| **Registry** | `GET /v1/models` | Model versions, stages, MAE, dataset, promotion date |
| **Drift timeline** | `GET /v1/monitoring/drift` | Line chart of drift per race with alert threshold (0.15), alert summary |
| **Performance** | `GET /v1/monitoring/performance` | Line chart: Production vs Shadow MAE over retraining runs |
| **Pipeline** | `GET /v1/pipeline/runs` | Retraining runs, status, gate, date |
| **System health** | `GET /v1/monitoring/health` | Component lag, latency, error counts |

The dashboard refreshes every 10 seconds. If the platform API is unreachable, it shows fixture data and a "Fixture mode" badge.

A "2026 Drift Study" report is available at `/mlops/drift-study` with interactive bar charts (MAE by race, drift by compound).

---

## 7. Data engine, mlflow, and sqlite — Q&A

**Q: Didn't we change the dependencies of data engine because mlflow and sqlite was failing?**

**A: No.** `f1-data-engine` has never had `mlflow` or `sqlite` in its dependencies. Its `pyproject.toml` depends on `fastapi, uvicorn, duckdb, pandas, pydantic, pandera, httpx, pyarrow, click`. Storage is DuckDB + Parquet (per `docs/Spec f1-data-engine (Engine 1).md` §2). `git log -- pyproject.toml` shows only the initial commit touched it.

`mlflow` + `sqlite` live in **`f1-platform/compose.yaml`** — the `mlflow` service uses `--backend-store-uri sqlite:///mlflow.db`. That's platform infra, not data-engine.

If mlflow/sqlite was failing, the fix belongs in f1-platform. We already fixed one related issue: the `prediction_service` healthcheck was incorrectly probing `http://mlflow:5000` (a dependency) instead of itself. It now probes `http://localhost:8000/health` (`f1-platform` commit `5587dab`).

---

## 8. Committing changes

Per `projects/CLAUDE.md`, before every commit verify the active `gh` account:

```bash
gh auth status
```

Confirm `Active account: true` appears under the `Praneeth-2602` block. If a different account is active, run `gh auth switch` first.

**Do not append `Co-Authored-By` lines** to commit messages (per `CLAUDE.md` / `RTK.md`).

Each repo is its own git repo. Commit within the repo you changed:

```bash
cd f1-platform          # or f1-webapp, etc.
git add <files>
git commit -m "descriptive message"
```

---

## 9. Troubleshooting

| Symptom | Likely cause | Fix |
|---------|-------------|-----|
| Port 5000 already in use | Another process bound to 5000 (mlflow) | Free port 5000, then re-run `docker compose up` |
| `prediction_service` unhealthy | Healthcheck pointing at mlflow instead of itself | Already fixed in `5587dab`; rebuild with `--build` |
| Webapp shows fixture banner | Backend not reachable or `NEXT_PUBLIC_FIXTURE_MODE=true` | Check platform API health at `:8000/v1/health` |
| Tyre API 503 on `/v1/predict/lap` | `artifacts/` not copied into tyre-engine Docker image, or no model trained | Rebuild with `--build` (Dockerfile now copies `artifacts/`); fallback model ensures API always responds |
| Strategy API 500 on `/v1/simulate` | `ValueError` when strategy has pit stops but only 1 compound | Rebuild strategy-engine image (`b9c3e73` relaxes the check); downstream logic handles single-compound stints |
| Webapp build fails | Tailwind/postcss config missing | `tailwind.config.js`, `postcss.config.js`, `app/globals.css` must exist (added in `e3b2e82`) |
| `gh auth status` shows wrong account | Not authenticated as Praneeth-2602 | `gh auth switch` |

---

## 10. Stopping and cleaning up

```bash
docker compose -f docker-compose.yml down
# To also remove named volumes:
docker compose -f docker-compose.yml down -v
```

---

## Recent commits

| Repo | Commit | Summary |
|------|--------|---------|
| `f1-platform` | `5587dab` | Service entrypoints (stream_processor Kafka consumer, prediction/ platform uvicorn `__main__`), `uvicorn` + `kafka-python` deps, fixed prediction healthcheck |
| `f1-webapp` | `e3b2e82` | Tailwind design system, shared UI components, echarts charts, live platform API data, refactored all pages |
| `f1-webapp` | `43b921e` | Live inference: lap-time prediction in Tyre Lab, Monte Carlo simulation in Strategy Lab, `/inference` demo page, live session state in MLOps Console |
| `f1-tyre-engine` | `29059d4` | Fix predict/lap 503: copy `artifacts/` into Docker image + add fallback deterministic tyre model |
| `f1-strategy-engine` | `c5f8e26` | Dockerfile entrypoint: uvicorn factory instead of nonexistent `python -m f1_strategy.cli` |
| `f1-strategy-engine` | `b9c3e73` | Fix simulate 500: allow single-compound strategies with pit stops (downstream logic handles them gracefully) |

`f1-data-engine` had no changes to commit.
