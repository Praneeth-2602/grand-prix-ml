# f1-data-engine (Engine 1)

Repo 1 of 5 in the F1 system. Owns all race data: ingest, storage, schemas, query API and the replay producer.

## Purpose

Provide one trusted source of F1 race data for every other repo. It ingests raw data from OpenF1, turns it into versioned, documented tables, serves it through an API, and can replay a race as a stream of events for the platform. No other repo talks to OpenF1.

## Layout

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
    cli.py         # `f1data ingest --year 2025 --meeting <name> --session Race`
  contracts/       # openapi.json, events/*.avsc
  tests/
  data/            # gitignored; raw, silver, gold
  docs/
  Dockerfile
  pyproject.toml
```

## Milestones

1. **M1:** ingest one race into raw and silver, with quality report.
2. **M2:** gold tables and `f1_data` schemas, manifest and validation.
3. **M3:** API with contract file, used by the webapp skeleton.
4. **M4:** replay producer with file sink and determinism tests.
5. **M5:** Kafka sink with event schemas and fault injection.
6. **M6:** ingest a full season, performance pass and docs.

## Acceptance criteria

- One command ingests a new race, and it appears in `/v1/sessions` with a quality report.
- Final classification and pit counts match official results, with any exceptions documented.
- The tyre and strategy repos can install `f1_data` and load training data without touching raw files.
- Replaying a race at max speed twice yields byte-identical event streams.
- `docker run` starts the API against a mounted data directory.

See `Spec f1-data-engine (Engine 1).md` at the repo root for the full spec.
