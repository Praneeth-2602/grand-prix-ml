# f1-tyre-engine M5 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Complete f1-tyre-engine M5: MLflow tracking, model registry, data validation, model cards, and the `make train` entry point (spec sections 6 and 7).

**Architecture:** `src/f1_tyre/train/validation.py` (Pandera schema for spec section 4.1 training rows), `src/f1_tyre/train/pipeline.py` (`run_training(df, config)`: validates, temporally splits, fits LightGBM + Baseline B, runs the section-6 gate, logs to MLflow sqlite, registers the candidate model, writes a model card, returns run id + verdict), `src/f1_tyre/train/model_card.py` (markdown card per run), `src/f1_tyre/train/__main__.py` (`python -m f1_tyre.train --config <json>`), plus a `Makefile` with `make train`.

**Tech Stack:** Python 3.11, pandas, numpy, lightgbm, mlflow (sqlite backend in tests), pandera, pyyaml-free JSON config, pytest.

**Spec:** docs/Spec f1-tyre-engine (Engine 2).md — section 4.1 (training row), section 6 (evaluation/gate: 15% MAE margin over Baseline B, sanity tests, protected older races), section 7 (MLflow, registry stages, validation, determinism, `make train`, model cards), section 3.2 (`python -m f1_tyre.train --config ...` returns run id and pass/fail).

## Global Constraints
- Python >=3.11
- TDD: write failing test first, watch it fail, implement minimal code, watch it pass, commit
- Conventional commits (`feat:`), no `Co-Authored-By` lines
- gh auth Praneeth-2602 active before every commit
- Gate: candidate passes only if it beats Baseline B on held-out races by >=15% lower MAE and passes sanity tests (monotonic in tyre age, softer compounds degrade faster, no negative degradation)
- `python -m f1_tyre.train --config ...` must print a run id and a pass/fail verdict
- Determinism: same seed + data version → same metrics
- MLflow model registry stages: staging (candidates registered here), production (promoted by f1-platform)

## Review Focus
1. Gate correctness: 15% MAE margin over Baseline B computed on held-out (latest-year) race data.
2. Determinism: identical seed/data yields identical metrics across runs.
3. MLflow registry: candidate registered with stage `staging`, run metadata includes data version and metrics.
4. Validation rejects invalid training rows (missing target, negative lap time, bad humidity range).
5. Model card contains data used, metrics, slices, known weaknesses.

---

### Task 1: Data validation (Pandera schema for training rows)

**Files:**
- Create: `src/f1_tyre/train/validation.py`
- Test: `tests/test_train_validation.py`

**Interfaces:**
- Consumes: pandas DataFrame of training rows (spec section 4.1 columns)
- Produces: `validate_training_df(df) -> pd.DataFrame` (coerced/validated) or raises on invalid

- [ ] **Step 1: Write the failing test**

```python
def test_validation_rejects_missing_target_and_negative_lap_time():
    from f1_tyre.train.validation import validate_training_df
    ...
    # df missing lap_time -> raises; df with lap_time <= 0 -> raises
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pytest tests/test_train_validation.py -v`
Expected: FAIL with "validate_training_df not defined"

- [ ] **Step 3: Implement `validate_training_df` in `src/f1_tyre/train/validation.py`**

Pandera DataFrameSchema over section 4.1 columns: lap_time > 0, tyre_age >= 0, humidity 0..100, compound/circuit/team/driver strings, etc. `coerce=True`.

- [ ] **Step 4: Run test to verify it passes**

Run: `pytest tests/test_train_validation.py -v`
Expected: PASS

- [ ] **Step 5: Run full suite**

Run: `pytest -v`
Expected: all tests pass, output pristine

- [ ] **Step 6: Commit**

```bash
git add src/f1_tyre/train/validation.py tests/test_train_validation.py
git commit -m "feat: add Pandera validation for training rows"
```

---

### Task 2: MLflow training pipeline with gate and model registry

**Files:**
- Create: `src/f1_tyre/train/pipeline.py`
- Test: `tests/test_train_pipeline.py`

**Interfaces:**
- Consumes: training DataFrame + config dict (seed, data_version, gate_margin, experiment/model names, tracking URI, artifacts dir)
- Produces: `run_training(df, config) -> dict` with keys run_id, verdict ("pass"/"fail"), metrics (test_mae, baseline_mae, rmse...), registered model name/version

- [ ] **Step 1: Write the failing test**

```python
def test_run_training_passes_gate_on_synthetic_data():
    # quadratic degradation data where LightGBM beats Baseline B by >15%
    ...
    result = run_training(df, config)
    assert result["verdict"] == "pass"
    assert result["metrics"]["test_mae"] < result["metrics"]["baseline_mae"] * 0.85
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pytest tests/test_train_pipeline.py -v`
Expected: FAIL with "run_training not defined"

- [ ] **Step 3: Implement `run_training` in `src/f1_tyre/train/pipeline.py`**

Seed numpy/lightgbm (random_state), validate, temporal split (train earlier years, test latest), fit LightGBMModel + BaselineB, gate vs Baseline B with margin, MLflow run (sqlite tracking, log params/metrics/artifact), register model in `staging`, return run id + verdict + metrics.

- [ ] **Step 4: Run test to verify it passes**

Run: `pytest tests/test_train_pipeline.py::test_run_training_passes_gate_on_synthetic_data -v`
Expected: PASS

- [ ] **Step 5: Determinism test**

```python
def test_run_training_deterministic():
    # same seed + data -> identical metrics across two runs
```

- [ ] **Step 6: Run full suite**

Run: `pytest -v`
Expected: all tests pass, output pristine

- [ ] **Step 7: Commit**

```bash
git add src/f1_tyre/train/pipeline.py tests/test_train_pipeline.py
git commit -m "feat: add MLflow training pipeline with gate and model registry"
```

---

### Task 3: Model card generation

**Files:**
- Create: `src/f1_tyre/train/model_card.py`
- Test: `tests/test_train_model_card.py`

**Interfaces:**
- `generate_model_card(run_id, data_version, metrics, slices, weaknesses) -> str` (markdown); card saved under artifacts dir and logged to MLflow

- [ ] **Step 1: Write failing test** — card contains run id, data version, metrics, slices, weaknesses section
- [ ] **Step 2: Run to verify it fails**
- [ ] **Step 3: Implement** markdown template
- [ ] **Step 4: Run to verify it passes**
- [ ] **Step 5: Full suite**
- [ ] **Step 6: Commit** `feat: add model card generation per registered run`

---

### Task 4: CLI entry point `python -m f1_tyre.train --config`

**Files:**
- Create: `src/f1_tyre/train/__main__.py`
- Modify: `configs/train.json` (example config)
- Test: `tests/test_train_cli.py` — subprocess run on tiny config prints run id and PASS/FAIL

- [ ] **Step 1: Write failing test** (subprocess invocation)
- [ ] **Step 2: Run to verify it fails**
- [ ] **Step 3: Implement `__main__.py`** — argparse --config, load JSON, call run_training, print `run_id: <id>` and `verdict: PASS/FAIL`
- [ ] **Step 4: Run to verify it passes**
- [ ] **Step 5: Full suite**
- [ ] **Step 6: Commit** `feat: add train CLI entry point`

---

### Task 5: `make train`

**Files:**
- Create: `Makefile` (`train` target: `python -m f1_tyre.train --config configs/train.json`)
- Test: run `make train` and confirm exit 0 + run id/verdict printed

- [ ] **Step 1: Write Makefile**
- [ ] **Step 2: Run `make train`** — expects exit 0, output contains run id and verdict
- [ ] **Step 3: Commit** `feat: add make train target`
