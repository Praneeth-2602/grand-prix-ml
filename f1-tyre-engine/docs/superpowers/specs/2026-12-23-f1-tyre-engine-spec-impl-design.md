# f1-tyre-engine spec implementation design

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Bring f1-tyre-engine (Repo 2 of 5) into full compliance with `docs/Spec f1-tyre-engine (Engine 2).md` by closing the gaps between the existing M1–M6 implementation and the spec text: fuel effect estimated from data, a `python -m f1_tyre.train --config ...` entry point, `make train`, a regression test, a protected set of older races, a gold data snapshot for fresh-clone reproduction, staging-stage support in the file-based registry, and verification of the §4.2 filtering rules.

**Architecture:** Keep the existing M1–M6 foundation (TyreModel package, LightGBM with monotonic constraints + quantile intervals, evaluation harness, Pandera validation, file-based run tracking, FastAPI API, OpenAPI contract). Add file-based registry staging support, a training CLI entry point, a Makefile, fuel-effect estimation from data, protected-race evaluation, a regression test, a committed gold snapshot, and filtering tests. No MLflow (replaced by file-based tracking per user instruction — SQLite backend caused segfaults). No GitHub Actions CI (hobby project, skipped per user).

**Tech Stack:** Python 3.11+, uv, lightgbm, fastapi, pydantic, pandera, pytest, ruff, mypy.

**Spec:** docs/Spec f1-tyre-engine (Engine 2).md

## Global Constraints

- Python >= 3.11 (spec §9 / pyproject).
- No mlflow — SQLite backend caused readonly-database errors and interpreter segfaults; file-based tracking is the replacement (user confirmed option A).
- uv-based dependency management; `uv run` for tests and CLI.
- TyreModel kept small and semantically versioned (spec §13).
- Deterministic seeded runs (spec §7).
- Hobby project: demo-ready and production-ready enough; no GitHub Actions CI (user instruction).

## Review Focus

The spec is a vision document; these are the input classes / failure modes no single task's tests fully exercise, most likely to bite a person using this software:

1. **Fuel effect estimation from data (§5, §82)** — current `fuel_effect_per_lap = 0.0` is hardcoded. A person expects it to be estimated from lap-time vs fuel-load data and stored with the model.
2. **Regression test (§10)** — no stored reference exists; a new candidate could silently regress MAE and pass CI.
3. **Protected set of older races (§6)** — no protected races are held out; forgetting on retraining goes undetected.
4. **Fresh clone reproduction from gold snapshot (§12)** — no committed gold snapshot; a fresh clone cannot reproduce the registered model from a known data version.
5. **Filtering rules (§4.2)** — spec lists lap 1 / in/out laps / SC-VSC-red flag / wet / traffic / outlier rules; `features/filtering.py` should be verified to cover each and tested.

Each line above gets its test added to the owning task below.

## Approaches considered

**Fuel effect estimation (§5, §82):**
- Option A: Linear regression of `lap_time` on `laps_remaining` (fuel-burn proxy), controlling for `tyre_age`, `compound`, `circuit`. Coefficient on `laps_remaining` → `fuel_effect_per_lap`, stored with the model. Matches "estimated from data."
- Option B: Fixed constant from F1 technical regulations. Does not match "estimated from data."
- **Decision: Option A.** One sensible way given the constraint that the value must come from data.

**Tracking / registry (§3.2, §7):**
- Spec says MLflow tracking + registry with stages. MLflow caused segfaults; user confirmed keep file-based tracking.
- Enhance file-based registry to support `staging` stage alongside `production` (`_staging_` copies next to `_latest_`), satisfying "stages (staging, production)."

**Training entry point (§3.2):**
- Add `src/f1_tyre/train/__main__.py` with argparse `--config`, calling the pipeline, returning run id + pass/fail verdict.

**`make train` (§7, §10):**
- Add `Makefile` with `train` target: `uv run python -m f1_tyre.train --config configs/train.yaml`.

**Regression test (§10):**
- Commit reference metrics from a fixed eval set; CI/test fails if new candidate MAE is worse than reference beyond tolerance.

**Protected set of older races (§6):**
- Hold out the oldest N races from training; evaluate every candidate on them to detect forgetting.

**Gold snapshot (§12):**
- Commit a small gold data snapshot (parquet/csv fixture) so a fresh clone can reproduce training from a pinned `data_version`.

**Filtering rules (§4.2):**
- Verify `features/filtering.py` covers lap 1 / in/out laps / SC-VSC-red flag / wet / traffic / outlier rules; add unit tests for any gaps.

**Skipped per user:** GitHub Actions CI (hobby project).

## Parts of the how decided

- Fuel effect: `src/f1_tyre/features/fuel.py` (new) — regression estimation + sensitivity report, result stored on `TyreModel.fuel_effect_per_lap`.
- File-based registry staging: `src/f1_tyre/serve/app.py` `_registry_path` already resolves `v<version>`; add `_staging_` variant support in `tracking.py` + `load_tyre_model`.
- `__main__.py`: `src/f1_tyre/train/__main__.py`, argparse `--config`, calls `pipeline.train` and prints run id + verdict.
- `Makefile`: `train` target runs `uv run python -m f1_tyre.train --config configs/train.yaml`.
- Regression test: `tests/test_regression.py` — loads stored reference metrics, runs eval on fixed set, asserts within tolerance.
- Protected races: `train/pipeline.py` already supports leave-one-race-out; add protected-race set (oldest races) evaluated in the gate.
- Gold snapshot: `tests/fixtures/gold_snapshot.parquet` (small committed fixture).
- Filtering: tests in `tests/test_features_filtering.py` extended for each §4.2 rule.

## What's left to the builder

- Exact regression coefficients and sensitivity-analysis output format.
- Reference metric values (computed once from the gold snapshot, then pinned).
- Test case bodies for filtering rules (using existing fixture patterns).
- `__main__.py` argument parsing details (config path, optional overrides).

---

**Approval needed:** This design doc covers the approach for every spec gap. No product code will be written until you approve it. Say "approved" or list changes, and I'll proceed to the implementation plan.
