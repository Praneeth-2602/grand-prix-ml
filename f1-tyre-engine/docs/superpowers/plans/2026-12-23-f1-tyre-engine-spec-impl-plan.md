# f1-tyre-engine spec gap implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Bring f1-tyre-engine into full compliance with `docs/Spec f1-tyre-engine (Engine 2).md` by closing the gaps between the existing M1–M6 implementation and the spec text: fuel effect estimated from data, training CLI entry point, `make train`, regression test, protected older races, gold data snapshot, staging-stage registry support, and filtering-rule verification.

**Architecture:** Keep the existing M1–M6 foundation (TyreModel package, LightGBM with monotonic constraints + quantile intervals, evaluation harness, Pandera validation, file-based run tracking, FastAPI API, OpenAPI contract). Add fuel-effect estimation module, staging support in file-based registry, `train/__main__.py` CLI, Makefile, regression test, protected-race evaluation, committed gold snapshot, and filtering tests. No MLflow (replaced by file-based tracking per user instruction). No GitHub Actions CI (hobby project, skipped per user).

**Tech Stack:** Python 3.11+, uv, lightgbm, fastapi, pydantic, pandera, pytest, ruff, mypy.

**Spec:** docs/Spec f1-tyre-engine (Engine 2).md

## Global Constraints

- Python >= 3.11 (spec §9 / pyproject).
- No mlflow — SQLite backend caused readonly-database errors and interpreter segfaults; file-based tracking is the replacement.
- uv-based dependency management; `uv run` for tests and CLI.
- TyreModel kept small and semantically versioned (spec §13).
- Deterministic seeded runs (spec §7).
- Hobby project: demo-ready and production-ready enough; no GitHub Actions CI.

## Review Focus

The spec is a vision document; these input classes / failure modes are most likely to bite a person using this software:

1. **Fuel effect estimation from data (§5, §82)** — current `fuel_effect_per_lap = 0.0` is hardcoded. Expected: estimated from lap-time vs fuel-load data, stored with model.
2. **Regression test (§10)** — no stored reference; a new candidate could silently regress MAE and pass.
3. **Protected set of older races (§6)** — no protected races held out; forgetting on retraining goes undetected.
4. **Fresh clone reproduction from gold snapshot (§12)** — no committed gold snapshot; fresh clone cannot reproduce registered model from known data version.
5. **Filtering rules (§4.2)** — spec lists lap 1 / in/out laps / SC-VSC-red flag / wet / traffic / outlier rules; `features/filtering.py` should cover each and be tested.

## Tasks

### Task 1: Fuel effect estimation from data (§5, §82)

**Files:**
- Create: `src/f1_tyre/features/fuel.py`
- Modify: `src/f1_tyre/model.py` (store fuel_effect_per_lap on TyreModel)
- Test: `tests/test_features_fuel.py`

**Interfaces:**
- Consumes: pandas DataFrame with columns `lap_time`, `tyre_age`, `laps_remaining`, `compound`, `circuit`.
- Produces: `estimate_fuel_effect(df) -> float` (seconds per lap), stored as `TyreModel.fuel_effect_per_lap`.

- [ ] **Step 1: Write the failing test**

```python
def test_fuel_effect_estimated_from_data():
    from f1_tyre.features.fuel import estimate_fuel_effect
    import pandas as pd
    df = pd.DataFrame({
        "lap_time": [90.0, 89.7, 89.4, 89.1, 88.8],
        "tyre_age": [1, 2, 3, 4, 5],
        "laps_remaining": [50, 49, 48, 47, 46],
        "compound": ["SOFT"] * 5,
        "circuit": ["Abu Dhabi"] * 5,
    })
    effect = estimate_fuel_effect(df)
    assert isinstance(effect, float)
    assert effect > 0  # cars get faster as fuel burns off
```

- [ ] **Step 2: Run test to verify it fails**

Run: `uv run pytest tests/test_features_fuel.py::test_fuel_effect_estimated_from_data -v`
Expected: FAIL with "estimate_fuel_effect not defined" or similar import error.

- [ ] **Step 3: Implement `estimate_fuel_effect(df: pd.DataFrame) -> float` in `src/f1_tyre/features/fuel.py`**

Linear regression of `lap_time` on `laps_remaining` (fuel-burn proxy), controlling for `tyre_age`. Coefficient on `laps_remaining` negated → `fuel_effect_per_lap` (seconds per lap improvement as fuel burns).

- [ ] **Step 4: Run test to verify it passes**

Run: `uv run pytest tests/test_features_fuel.py::test_fuel_effect_estimated_from_data -v`
Expected: PASS.

- [ ] **Step 5: Wire fuel_effect_per_lap into TyreModel/model.py**

Store the estimated value on `TyreModel.fuel_effect_per_lap` (class attr overridden at fit/pipeline time) and expose it via `ModelInfoResponse.fuel_effect_per_lap` (already exists in serve/app.py).

- [ ] **Step 6: Run full test suite**

Run: `uv run pytest -q`
Expected: all tests pass, output pristine.

- [ ] **Step 7: Commit**

```bash
git add src/f1_tyre/features/fuel.py src/f1_tyre/model.py tests/test_features_fuel.py
git commit -m "feat: estimate fuel effect from data and store on TyreModel"
```

### Task 2: File-based registry staging stage (§3.2, §7)

**Files:**
- Modify: `src/f1_tyre/train/tracking.py` (add staging save for `_staging_` copies)
- Modify: `src/f1_tyre/serve/app.py` (add staging support to `load_tyre_model` and `_registry_path`)
- Test: `tests/test_serve_staging.py`

**Interfaces:**
- Consumes: model name + stage (`"production"` or `"staging"`).
- Produces: `TyreModel` loaded from `_latest_*` (production) or `_staging_*` (staging) artifacts.

- [ ] **Step 1: Write the failing test**

```python
def test_load_tyre_model_staging_stage():
    from f1_tyre.serve import load_tyre_model
    model = load_tyre_model(artifacts_dir="artifacts", model_name="test-model", stage="staging")
    assert model is not None
```

- [ ] **Step 2: Run test to verify it fails**

Run: `uv run pytest tests/test_serve_staging.py::test_load_tyre_model_staging_stage -v`
Expected: FAIL — staging artifacts don't exist yet, or stage resolution not implemented.

- [ ] **Step 3: Implement staging save in tracking.py**

Add `log_model_staging(run_id, model, model_name)` that saves `_staging_mean/lower/upper.txt` + `_staging.meta.json` alongside `_latest_*` copies.

- [ ] **Step 4: Implement staging load in app.py**

Extend `_registry_path` / `load_tyre_model` to resolve `stage="staging"` to `_staging_*` files.

- [ ] **Step 5: Run test to verify it passes**

Run: `uv run pytest tests/test_serve_staging.py::test_load_tyre_model_staging_stage -v`
Expected: PASS.

- [ ] **Step 6: Run full test suite**

Run: `uv run pytest -q`
Expected: all tests pass.

- [ ] **Step 7: Commit**

```bash
git add src/f1_tyre/train/tracking.py src/f1_tyre/serve/app.py tests/test_serve_staging.py
git commit -m "feat: add staging stage to file-based model registry"
```

### Task 3: Training CLI entry point (§3.2)

**Files:**
- Create: `src/f1_tyre/train/__main__.py`
- Test: verify `--config` flag works via `python -m f1_tyre.train --config ...`

**Interfaces:**
- Consumes: `--config <path>` (optional), runs `pipeline.train`.
- Produces: prints run id and pass/fail verdict to stdout.

- [ ] **Step 1: Write the failing test**

```python
def test_train_cli_entry_point():
    import subprocess, sys
    result = subprocess.run(
        [sys.executable, "-m", "f1_tyre.train", "--help"],
        capture_output=True, text=True,
    )
    assert result.returncode == 0
    assert "--config" in result.stdout
```

- [ ] **Step 2: Run test to verify it fails**

Run: `uv run pytest tests/test_train_cli.py::test_train_cli_entry_point -v`
Expected: FAIL — `f1_tyre.train.__main__` does not exist.

- [ ] **Step 3: Implement `src/f1_tyre/train/__main__.py`**

argparse with `--config` (optional path to yaml), calls `pipeline.train(...)`, prints `run_id` and `verdict`.

- [ ] **Step 4: Run test to verify it passes**

Run: `uv run pytest tests/test_train_cli.py::test_train_cli_entry_point -v`
Expected: PASS.

- [ ] **Step 5: Run full test suite**

Run: `uv run pytest -q`
Expected: all tests pass.

- [ ] **Step 6: Commit**

```bash
git add src/f1_tyre/train/__main__.py tests/test_train_cli.py
git commit -m "feat: add python -m f1_tyre.train CLI entry point"
```

### Task 4: `make train` (§7, §10)

**Files:**
- Create: `Makefile`

**Interfaces:**
- Target `make train` runs `uv run python -m f1_tyre.train --config configs/train.yaml`.

- [ ] **Step 1: Write Makefile**

```makefile
.PHONY: train
train:
	uv run python -m f1_tyre.train --config configs/train.yaml
```

- [ ] **Step 2: Run `make train`**

Expected: pipeline runs end to end, prints run id + verdict.

- [ ] **Step 3: Commit**

```bash
git add Makefile
git commit -m "feat: add make train target"
```

### Task 5: Regression test (§10)

**Files:**
- Create: `tests/test_regression.py`
- Create: `tests/fixtures/reference_metrics.json`

**Interfaces:**
- Consumes: stored reference metrics (MAE/RMSE) from fixed eval set.
- Produces: FAIL if new candidate MAE worse than reference beyond tolerance.

- [ ] **Step 1: Compute reference metrics from gold snapshot**

Run training/eval on the gold snapshot (Task 7 fixture), record MAE/RMSE.

- [ ] **Step 2: Write `tests/fixtures/reference_metrics.json`**

```json
{"mae": <value>, "rmse": <value>, "tolerance": 0.15}
```

- [ ] **Step 3: Write the failing test**

```python
def test_regression_against_reference():
    import json
    from f1_tyre.train.pipeline import evaluate
    ref = json.loads(Path("tests/fixtures/reference_metrics.json").read_text())
    metrics = evaluate(fixed_eval_set)
    assert metrics["mae"] <= ref["mae"] * (1 + ref["tolerance"])
```

- [ ] **Step 4: Run test to verify it passes**

Run: `uv run pytest tests/test_regression.py -v`
Expected: PASS (candidate matches reference).

- [ ] **Step 5: Commit**

```bash
git add tests/test_regression.py tests/fixtures/reference_metrics.json
git commit -m "feat: add regression test against stored reference metrics"
```

### Task 6: Protected set of older races (§6)

**Files:**
- Modify: `src/f1_tyre/train/pipeline.py` (hold out oldest races, evaluate candidate on them)
- Test: extend `tests/test_train_pipeline.py` or new test

**Interfaces:**
- Consumes: full dataset, protected-race set (oldest N races).
- Produces: gate result includes protected-race evaluation metrics; forgetting detected if degradation beyond tolerance.

- [ ] **Step 1: Write the failing test**

```python
def test_protected_races_evaluated_for_forgetting():
    # Train on recent races, evaluate on oldest protected races
    # Assert forgetting metric within tolerance
    ...
```

- [ ] **Step 2: Run test to verify it fails**

Expected: FAIL — protected races not held out/evaluated.

- [ ] **Step 3: Modify pipeline to hold out oldest races and evaluate on them**

In `pipeline.train`, split off oldest races as protected set; run candidate eval on them; include in gate verdict.

- [ ] **Step 4: Run test to verify it passes**

Expected: PASS.

- [ ] **Step 5: Run full test suite**

Run: `uv run pytest -q`
Expected: all tests pass.

- [ ] **Step 6: Commit**

```bash
git add src/f1_tyre/train/pipeline.py tests/test_train_pipeline.py
git commit -m "feat: evaluate protected older races for forgetting detection"
```

### Task 7: Gold data snapshot (§12)

**Files:**
- Create: `tests/fixtures/gold_snapshot.parquet`
- Test: verify training from snapshot reproduces registered model

**Interfaces:**
- Consumes: committed gold snapshot (small parquet fixture).
- Produces: fresh-clone training from snapshot yields same metrics within tolerance.

- [ ] **Step 1: Create gold snapshot fixture**

Export a small synthetic dataset (same shape as `test_perf_batch.py` / `test_serve_api.py` fixtures) to `tests/fixtures/gold_snapshot.parquet`.

- [ ] **Step 2: Write reproducibility test**

```python
def test_fresh_clone_reproduces_from_gold_snapshot():
    # Train from gold snapshot, check metrics match pinned reference
    ...
```

- [ ] **Step 3: Run test to verify it passes**

Run: `uv run pytest tests/test_gold_snapshot.py -v`
Expected: PASS.

- [ ] **Step 4: Commit**

```bash
git add tests/fixtures/gold_snapshot.parquet tests/test_gold_snapshot.py
git commit -m "feat: add gold data snapshot for fresh-clone reproduction"
```

### Task 8: Filtering rules verification (§4.2)

**Files:**
- Modify: `tests/test_features_filtering.py` (add tests for each rule)
- Possibly modify: `src/f1_tyre/features/filtering.py` (fill gaps)

**Interfaces:**
- Consumes: raw lap DataFrame.
- Produces: filtered DataFrame + per-rule removal counts logged.

- [ ] **Step 1: Review `features/filtering.py` against §4.2 rules**

Check coverage of: lap 1, in-laps, out-laps, SC, VSC, red flag, wet laps, traffic flag, statistical outliers within stint.

- [ ] **Step 2: Write failing tests for any uncovered rules**

One test per rule: e.g., lap 1 excluded, SC laps excluded, wet laps excluded, outliers flagged, removal counts logged.

- [ ] **Step 3: Implement missing filtering logic in `filtering.py`**

Fill gaps so each §4.2 rule is implemented and removal counts are logged per rule per dataset build.

- [ ] **Step 4: Run tests to verify they pass**

Run: `uv run pytest tests/test_features_filtering.py -v`
Expected: all pass.

- [ ] **Step 5: Run full test suite**

Run: `uv run pytest -q`
Expected: all tests pass, output pristine.

- [ ] **Step 6: Commit**

```bash
git add src/f1_tyre/features/filtering.py tests/test_features_filtering.py
git commit -m "feat: implement and verify spec §4.2 filtering rules"
```

## Self-Review

**Spec coverage:** Every spec section with an implementation gap maps to a task:
- §4.2 filtering → Task 8
- §5/§82 fuel effect → Task 1
- §3.2 training entry point → Task 3
- §3.2/§7 registry staging → Task 2
- §6 protected races → Task 6
- §7 `make train` → Task 4
- §7 determinism → already covered (seeded runs)
- §10 regression test → Task 5
- §10 performance test → already covered (test_perf_batch.py)
- §12 gold snapshot → Task 7
- §12 model card → already covered (model_card.py)
- GitHub Actions CI → skipped per user

**Step scan:** Each step lets the implementer write exactly one reasonable thing (one test, one function body, one file). No step carries more than that.

**Type consistency:** `estimate_fuel_effect(df) -> float` feeds `TyreModel.fuel_effect_per_lap` (float, already in api_types/model.py). `load_tyre_model(..., stage="staging")` returns `TyreModel | None` (already typed). `__main__.py` calls `pipeline.train` returning `{run_id, verdict, ...}` (already returns dict).

**Review Focus:** All five review-focus lines get tests:
1. Fuel effect → tests/test_features_fuel.py
2. Regression → tests/test_regression.py
3. Protected races → tests/test_train_pipeline.py (extended)
4. Gold snapshot → tests/test_gold_snapshot.py
5. Filtering → tests/test_features_filtering.py (extended)

**Proportion:** Plan is ~8 tasks, roughly proportional to the 8 spec gaps being closed. Not a transcript of the program.

## Execution Handoff

Plan complete and saved to `docs/superpowers/plans/2026-12-23-f1-tyre-engine-spec-impl-plan.md`.

Please review the plan. Does it capture what you want? Since no execution method has been supplied yet, which approach would you prefer?

- **Native** — I implement every task myself in this session, then one fresh reviewer on the most capable model checks the whole branch at the end. Recommended here because the tasks share interfaces (fuel effect → TyreModel → serve API → pipeline) and I already have full codebase context.
- **Subagent-driven** — A fresh subagent implements each task and a fresh reviewer checks it before the next starts. More thorough but costs a fresh context per task.
