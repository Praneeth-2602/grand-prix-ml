# Spec: f1-data-engine (Engine 1)

*Repo 1 of 5 in the F1 system. Owns all race data: ingest, storage, schemas, query API and the replay producer.*

## 1. Purpose

Provide one trusted source of F1 race data for every other repo. It ingests raw data from OpenF1, turns it into versioned, documented tables, serves it through an API, and can replay a race as a stream of events for the platform. No other repo talks to OpenF1.

## 2. Scope

**In scope**

- Ingest from OpenF1 (and optionally Jolpica for cross-checking results).
- Raw, silver and gold storage as Parquet, queried through DuckDB.
- Data quality checks and a per-session quality report.
- Gold table schemas as a versioned Python package (`f1_data`).
- Read-only HTTP API for sessions, laps, stints, telemetry, positions and track samples.
- Replay producer that emits gold data as ordered events (to Kafka, or to stdout and files for local use).

**Out of scope**

- Any modelling, prediction or strategy logic.
- UI. The webapp only calls the API.
- Kafka infrastructure, which lives in `f1-platform`. This repo only contains the producer client.

**Source note:** the old FastF1 archive route now requires an F1 TV login, so do not depend on it. OpenF1 historical data is free from 2023 onward, while real-time access is paid and not used. Check the OpenF1 docs for rate limits and fetch each session only once.

## 3. Interfaces

### 3.1 Provided

| Interface | Consumers | Form |
| --- | --- | --- |
| Gold table schemas and loaders | `f1-tyre-engine`, `f1-strategy-engine` | Python package `f1_data` (tagged releases) |
| Query API | `f1-webapp` | HTTP, OpenAPI contract committed at `contracts/openapi.json` |
| Replay producer | `f1-platform` | CLI and Python class, event schemas in `contracts/events/` |
| Gold Parquet snapshots | engines (training) | Directory layout plus `data_version` manifest |

### 3.2 Consumed

- OpenF1 HTTP API (and optionally Jolpica).

## 4. Data pipeline

1. **Ingest:** `f1data ingest --year 2025 --meeting <name> --session Race` writes untouched JSON to `data/raw/<session_key>/<endpoint>.json` with fetch timestamps.
2. **Normalise (silver):** typed Parquet per endpoint, deduplicated, with one session clock (all timestamps converted to a common UTC basis).
3. **Derive (gold):** replay-friendly and ML-friendly tables, described below.
4. **Validate:** schema and range checks (Pandera), plus cross-checks against official results.
5. **Publish:** write a `manifest.json` with `schema_version`, `data_version`, row counts and checksums.

Every step is idempotent and re-runnable from raw.

### 4.1 Gold tables

- `sessions`, `drivers`
- `laps` (lap times, sectors, pit in and out flags, track status)
- `stints` (compound, start and end lap, tyre age at start)
- `pit_stops` (lap, pit lane duration)
- `positions_timeline`, `gaps_timeline`
- `track_samples` (resampled x, y per driver at a fixed rate)
- `car_telemetry` (distance-aligned speed, throttle, brake, gear)
- `weather`
- `race_events` (flags, safety car, virtual safety car, incidents)

Schemas are defined once as Pydantic or Pandera models in `f1_data.schemas` and exported to docs automatically.

### 4.2 Quality rules

- Report missing drivers, location gaps and telemetry gaps per session.
- Never interpolate across long gaps silently. Store a `gap_flag` instead.
- Reconcile final classification and pit counts against official results and log differences.
- Version everything. A change to a gold schema bumps `schema_version` and needs a migration note.

## 5. HTTP API (v1)

- `GET /v1/sessions` list ingested sessions with quality summary
- `GET /v1/sessions/{key}` meta: drivers, laps, circuit info, data version
- `GET /v1/sessions/{key}/track` circuit outline polyline
- `GET /v1/sessions/{key}/replay?from=&to=&hz=` chunked track samples
- `GET /v1/sessions/{key}/laps`, `/stints`, `/pits`, `/gaps`, `/positions`, `/weather`, `/events`
- `GET /v1/sessions/{key}/telemetry?driver=&lap=` distance-aligned telemetry
- `GET /v1/health`, `GET /v1/version`

Rules: column-oriented JSON for time series, ETag caching keyed on `data_version`, consistent error format, and pagination for large lists. Responses include `data_version`.

## 6. Replay producer

- Reads gold tables for a session and emits events in event-time order.
- Event types: `lap.completed`, `position.update`, `weather.update`, `race_control`, `pit`.
- Speed multiplier (1x, 10x, 60x, max) applied only by the producer. Event time stays the race clock.
- Deterministic with a seed. Fault injection flags: duplicates, late events, dropped events, corrupted values.
- Sinks: Kafka (Avro or Protobuf schemas in `contracts/events/`), JSONL file, stdout.

## 7. Repository layout

```
f1-data-engine/
  src/f1_data/
    ingest/        # OpenF1 client, rate limiting, raw writer
    silver/        # normalisation
    gold/          # derivations
    schemas/       # Pydantic/Pandera models (public package API)
    quality/       # checks and reports
    api/           # FastAPI app
    replay/        # producer, sinks, fault injection
    cli.py
  contracts/       # openapi.json, events/*.avsc
  tests/
  data/            # gitignored; raw, silver, gold
  docs/
  Dockerfile
  pyproject.toml
```

## 8. Quality and CI

- Unit tests for normalisation, lap boundaries, stint merging and gap calculation.
- Golden-file test: a small recorded fixture session produces known row counts and checksums, with no network.
- Contract test: generated OpenAPI must match the committed file, and CI fails on unreviewed changes.
- Replay tests: ordering, determinism and fault injection behaviour.
- GitHub Actions: lint (ruff), types (mypy), tests, build image, publish package and image on version tags.

## 9. Milestones

1. **M1:** ingest one race into raw and silver, with quality report.
2. **M2:** gold tables and `f1_data` schemas, manifest and validation.
3. **M3:** API with contract file, used by the webapp skeleton.
4. **M4:** replay producer with file sink and determinism tests.
5. **M5:** Kafka sink with event schemas and fault injection.
6. **M6:** ingest a full season, performance pass and docs.

## 10. Acceptance criteria

- One command ingests a new race, and it appears in `/v1/sessions` with a quality report.
- Final classification and pit counts match official results, with any exceptions documented.
- The tyre and strategy repos can install `f1_data` and load training data without touching raw files.
- Replaying a race at max speed twice yields byte-identical event streams.
- `docker run` starts the API against a mounted data directory.

## 11. Risks

- **Source changes or rate limits.** Keep the OpenF1 client behind one interface, cache raw responses, and back off on errors.
- **Clock alignment** across endpoints. Convert at ingest and test with known events.
- **Data gaps** for some sessions. Surface them in the report and API rather than hiding them.
- **Schema churn** breaking downstream repos. Semantic versioning on `f1_data`, and downstream repos pin versions.
