# f1-tyre-engine M2 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Complete f1-tyre-engine M2: Baselines A and B plus evaluation harness (spec section 11, Milestone 2).

**Architecture:** `src/f1_tyre/models/baselines.py` (BaselineA: per-race mean lap time; BaselineB: per-driver linear fit of lap_time vs tyre_age) + `src/f1_tyre/evaluate/harness.py` (MAE/RMSE, leave-one-race-out CV, temporal split). Tests use TDD. Data comes from M1 dataset builder (synthetic fixtures since f1_data silver output isn't on disk yet).

**Tech Stack:** Python 3.11, pandas, numpy, scikit-learn (LinearRegression), pytest.

**Spec:** docs/Spec f1-tyre-engine (Engine 2).md — sections 5.1-5.2 (Baselines A/B), 6 (Evaluation), 10 (Testing/CI).

## Global Constraints
- Python >=3.11
- TDD: write failing test first, watch it fail, implement minimal code, watch it pass, commit
- Conventional commits (`feat:`), no `Co-Authored-By` lines
- gh auth Praneeth-2602 active before every commit
- Models must accept `LapContext` and return a float (compatible with `TyreModel` interface in spec section 3.3)

## Review Focus
1. Baseline A handles unseen (circuit, year) combinations gracefully (fallback to global mean)
2. Baseline B handles drivers with too few laps for a regression (fallback to driver mean)
3. Evaluation harness leave-one-race-out CV trains on all-but-one race, tests on the held-out race
4. Temporal split trains on earlier years, tests on the latest year
5. Sanity test: softer compounds degrade faster (negative slope for softer compounds)

---

### Task 1: Baseline A — per-race mean lap time

**Files:**
- Create: `src/f1_tyre/models/baselines.py`
- Test: `tests/test_models_baselines.py`

**Interfaces:**
- Consumes: DataFrame with lap_time, circuit, year columns
- Produces: `BaselineA` with `fit(df)` and `predict(ctx, tyre_age, compound) -> float`

- [ ] **Step 1: Write the failing test**

```python
def test_baseline_a_predicts_race_mean():
    df = pd.DataFrame([
        {"lap_time": 90.0, "circuit": "Abu Dhabi", "year": 2025},
        {"lap_time": 92.0, "circuit": "Abu Dhabi", "year": 2025},
        {"lap_time": 80.0, "circuit": "Monaco", "year": 2025},
    ])
    model = BaselineA()
    model.fit(df)
    ctx = LapContext(circuit="Abu Dhabi", year=2025)
    assert model.predict(ctx, tyre_age=5, compound="SOFT") == 91.0
    ctx2 = LapContext(circuit="Monaco", year=2025)
    assert model.predict(ctx2, tyre_age=5, compound="SOFT") == 80.0
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pytest tests/test_models_baselines.py::test_baseline_a_predicts_race_mean -v`
Expected: FAIL with "BaselineA not defined"

- [ ] **Step 3: Implement `BaselineA` in `src/f1_tyre/models/baselines.py`**

Per-race mean lap time: group by (circuit, year), store means; predict returns the mean for the race, falling back to global mean for unseen races.

- [ ] **Step 4: Run test to verify it passes**

Run: `pytest tests/test_models_baselines.py::test_baseline_a_predicts_race_mean -v`
Expected: PASS

- [ ] **Step 5: Run full suite**

Run: `pytest -v`
Expected: all tests pass

- [ ] **Step 6: Commit**

```bash
git add src/f1_tyre/models/baselines.py tests/test_models_baselines.py
git commit -m "feat: add Baseline A per-race mean lap time"
```

---

### Task 2: Baseline B — per-driver linear fit of lap time vs tyre age

**Files:**
- Modify: `src/f1_tyre/models/baselines.py` (add BaselineB)
- Test: `tests/test_models_baselines.py` (add test for BaselineB)

**Interfaces:**
- Consumes: DataFrame with lap_time, driver, tyre_age columns
- Produces: `BaselineB` with `fit(df)` and `predict(ctx, tyre_age, compound) -> float`

- [ ] **Step 1: Write the failing test**

```python
def test_baseline_b_predicts_linear_fit():
    # lap_time = 90 + 0.5 * tyre_age for VER
    df = pd.DataFrame([
        {"lap_time": 90.0, "driver": "VER", "tyre_age": 1},
        {"lap_time": 90.5, "driver": "VER", "tyre_age": 2},
        {"lap_time": 91.0, "driver": "VER", "tyre_age": 3},
        {"lap_time": 100.0, "driver": "NOR", "tyre_age": 1},
        {"lap_time": 101.0, "driver": "NOR", "tyre_age": 2},
    ])
    model = BaselineB()
    model.fit(df)
    ctx = LapContext(circuit="Abu Dhabi", year=2025, driver="VER")
    # Predicted: 90 + 0.5 * 5 = 92.5
    pred = model.predict(ctx, tyre_age=5, compound="SOFT")
    assert abs(pred - 92.5) < 0.01
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pytest tests/test_models_baselines.py::test_baseline_b_predicts_linear_fit -v`
Expected: FAIL with "BaselineB not defined"

- [ ] **Step 3: Implement `BaselineB` in `src/f1_tyre/models/baselines.py`**

Per-driver linear regression of lap_time vs tyre_age using scipy/numpy polyfit or scikit-learn LinearRegression. Fallback to driver mean for drivers with < 2 laps.

- [ ] **Step 4: Run test to verify it passes**

Run: `pytest tests/test_models_baselines.py -v`
Expected: all baseline tests pass

- [ ] **Step 5: Run full suite**

Run: `pytest -v`
Expected: all tests pass

- [ ] **Step 6: Commit**

```bash
git add src/f1_tyre/models/baselines.py tests/test_models_baselines.py
git commit -m "feat: add Baseline B per-driver linear fit on tyre age"
```

---

### Task 3: Evaluation harness — MAE/RMSE, leave-one-race-out CV, temporal split

**Files:**
- Create: `src/f1_tyre/evaluate/__init__.py`
- Create: `src/f1_tyre/evaluate/harness.py`
- Test: `tests/test_evaluate_harness.py`

**Interfaces:**
- Consumes: model (with fit/predict), DataFrame with lap_time, circuit, year, driver, tyre_age
- Produces: metrics dict (mae, rmse), CV results list, train/test split

- [ ] **Step 1: Write the failing test**

```python
def test_mae_rmse_and_temporal_split():
    df = pd.DataFrame([
        {"lap_time": 90.0, "circuit": "A", "year": 2023, "driver": "VER", "tyre_age": 1},
        {"lap_time": 91.0, "circuit": "A", "year": 2023, "driver": "VER", "tyre_age": 2},
        {"lap_time": 92.0, "circuit": "A", "year": 2024, "driver": "VER", "tyre_age": 1},
        {"lap_time": 93.0, "circuit": "A", "year": 2024, "driver": "VER", "tyre_age": 2},
    ])
    model = BaselineA()
    metrics = evaluate(model, df)
    assert "mae" in metrics and "rmse" in metrics
    train, test = temporal_split(df)
    assert train["year"].max() < test["year"].min()
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pytest tests/test_evaluate_harness.py -v`
Expected: FAIL with "evaluate not defined" or "temporal_split not defined"

- [ ] **Step 3: Implement evaluation harness in `src/f1_tyre/evaluate/harness.py`**

`mae(y_true, y_pred)`, `rmse(y_true, y_pred)`, `evaluate(model, df)`, `leave_one_race_out_cv(model, df)`, `temporal_split(df)`.

- [ ] **Step 4: Run test to verify it passes**

Run: `pytest tests/test_evaluate_harness.py -v`
Expected: PASS

- [ ] **Step 5: Run full suite**

Run: `pytest -v`
Expected: all tests pass

- [ ] **Step 6: Commit**

```bash
git add src/f1_tyre/evaluate/ tests/test_evaluate_harness.py
git commit -m "feat: add evaluation harness with MAE/RMSE, CV, temporal split"
```
