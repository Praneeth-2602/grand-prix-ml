# f1-data-engine Design Doc

**Date:** 2026-12-22  
**Repo:** f1-data-engine (Engine 1), repo 1 of 5  
**Status:** Approved — proceed to plan

## Intent and why
Build the single trusted source of F1 race data for the entire F1 system. Every other repo (tyre engine, strategy engine, platform, webapp) consumes data through this repo. No other repo talks to OpenF1 directly. The engine ingests raw OpenF1 data, versions it into documented tables, serves it via a read-only FastAPI v1 API, and can replay a race as an ordered event stream for the platform.

## Goals
- Ingest OpenF1 sessions into untouched raw JSON (`data/raw/<session_key>/<endpoint>.json`) with fetch timestamps
- Normalise raw → silver: typed Parquet per endpoint, deduplicated, one session clock (all timestamps on a common UTC basis)
- Derive gold tables: sessions, drivers, laps, stints, pit_stops, positions_timeline, gaps_timeline, track_samples, car_telemetry, weather, race_events
- Validate with Pandera schema + range checks; cross-check final classification / pit counts vs official results
- Publish `manifest.json` with `schema_version`, `data_version`, row counts, checksums
- Serve read-only FastAPI v1 API: sessions, laps, stints, pits, gaps, positions, weather, events, telemetry, track, replay, health, version
- Deterministic replay producer: event-time ordered events (`lap.completed`, `position.update`, `weather.update`, `race_control`, `pit`), seed-controlled, fault-injection flags, sinks Kafka / JSONL / stdout
- Everything idempotent and re-runnable from raw

## Non-goals
- Modelling, prediction, strategy logic (belongs to tyre / strategy engines)
- UI (webapp owns it)
- Kafka infrastructure (platform owns it; this repo ships only the producer client)
- FastF1 / F1 TV (requires login; OpenF1 free from 2023 onward)

## Anti-goals
- Silently interpolating across long gaps (store `gap_flag` instead)
- Fetching a session more than once
- Depending on real-time paid OpenF1 access

## Constraints
- OpenF1 historical data is free from 2023; respect rate limits; one OpenF1 client behind one interface with caching and backoff
- Stack prescribed by spec: FastAPI, DuckDB, Parquet, Pandera, Pydantic, httpx, Python >=3.11
- CLI: `f1data ingest --year <Y> --meeting <name> --session Race`
- Gold schemas versioned via `schema_version`; semantic versioning on `f1_data` package
- All steps re-runnable from raw

## Approaches considered
1. **Spec-prescribed stack (chosen):** FastAPI + DuckDB + Parquet + Pandera + Pydantic + httpx. Matches the spec exactly; downstream repos (tyre / strategy) consume `f1_data` from this same stack.
2. requests + SQLAlchemy + Alembic: more general but not what the spec calls for; adds ORM / migration complexity unnecessary for a read-only analytical API.
3. Polars instead of DuckDB / Pandas: fast but the spec names DuckDB / Parquet / Pandas; changing would diverge from the committed contract.

The spec is prescriptive enough that there is one sensible implementation path; alternatives were ruled out because they contradict the spec.

## Parts of how (implementation scope — M1 first)
**M1 (this plan):** ingest one race into raw + silver, with quality report.
- `src/f1_data/ingest/` — OpenF1 client, rate limiting, raw writer
- `src/f1_data/silver/` — normalisation to typed Parquet, deduplication, session clock
- `src/f1_data/schemas/` — Pydantic / Pandera models (public package API)
- `src/f1_data/quality/` — checks (missing drivers, location / telemetry gaps, `gap_flag`) + per-session quality report
- `src/f1_data/cli.py` — `f1data ingest` command
- `contracts/openapi.json` — v1 API contract
- `tests/` — unit tests for normalisation; golden-file fixture test

**Deferred (M2–M6):** gold derivations, full API endpoints, replay producer, Kafka sink, full-season ingest, perf pass, CI.

## What's left to the builder
Implement M1 per the plan below, then iterate M2–M6 in subsequent work. Tests (unit, golden-file, contract) and CI (ruff, mypy, pytest, build / publish on tags) per spec section 8.
