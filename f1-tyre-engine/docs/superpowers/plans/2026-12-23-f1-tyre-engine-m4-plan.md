# f1-tyre-engine M4 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Complete f1-tyre-engine M4: LightGBM with monotonic constraints, prediction intervals, and slice reports (spec section 5.4, Milestone 4).

**Architecture:** `src/f1_tyre/models/lightgbm.py` — `LightGBMModel` using lightgbm.LGBMRegressor with monotone_constraints on tyre_age, quantile regression for prediction intervals (alpha=0.1/0.9), and `degradation_curve()`. `src/f1_tyre/evaluate/slices.py` — slice report metrics by compound, circuit, tyre age bucket, team.

**Tech Stack:** Python 3.11, pandas, numpy, lightgbm (already installed), pytest.

**Spec:** docs/Spec f1-tyre-engine (Engine 2).md — section 5.4 (Model D LightGBM with constraints), section 6 (evaluation slices by compound/circuit/age/team), section 3.3 (degradation_curve interface).

## Global Constraints
- Python >=3.11
- TDD: write failing test first, watch it fail, implement minimal code, watch it pass, commit
- Conventional commits (`feat:`), no `Co-Authored-By` lines
- gh auth Praneeth-2602 active before every commit
- Models accept `LapContext` and return float/Curve
- LightGBM monotone_constraints enforce non-decreasing predictions in tyre_age

## Review Focus
1. Monotonicity: predictions never decrease as tyre_age increases
2. Intervals: lower < mean < upper at every tyre age
3. Categorical features (compound, circuit) handled correctly with unseen values
4. Slice reports return metrics per slice with correct grouping

---

### Task 1: LightGBMModel — fit, predict, degradation_curve with monotonic constraints + intervals

**Files:**
- Create: `src/f1_tyre/models/lightgbm.py`
- Test: `tests/test_models_lightgbm.py`

**Interfaces:**
- Consumes: DataFrame with lap_time, tyre_age, compound, circuit, track_temp, air_temp, humidity, laps_remaining, gap_ahead
- Produces: `LightGBMModel` with `fit(df)`, `predict(ctx, tyre_age, compound) -> float`, `degradation_curve(ctx, compound, ages) -> Curve`

- [ ] **Step 1: Write the failing test**

```python
def test_lightgbm_monotonic_in_tyre_age():
    np.random.seed(42)
    rows = []
    for compound in ["SOFT", "MEDIUM", "HARD"]:
        for circuit in ["Abu Dhabi", "Monaco"]:
            base = 90.0 if compound == "SOFT" else (92.0 if compound == "MEDIUM" else 94.0)
            adj = 0.0 if circuit == "Abu Dhabi" else 2.0
            for age in range(1, 11):
                rows.append({
                    "lap_time": base + adj + 0.5 * age,
                    "tyre_age": age,
                    "compound": compound,
                    "circuit": circuit,
                    "track_temp": 35.0, "air_temp": 25.0, "humidity": 40.0,
                    "laps_remaining": 50, "gap_ahead": 2.0,
                })
    df = pd.DataFrame(rows)
    model = LightGBMModel()
    model.fit(df)
    ctx = LapContext(circuit="Abu Dhabi", year=2025, driver="VER", team="Red Bull")
    preds = [model.predict(ctx, age, "SOFT") for age in range(1, 11)]
    assert all(preds[i] <= preds[i + 1] for i in range(len(preds) - 1))
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pytest tests/test_models_lightgbm.py::test_lightgbm_monotonic_in_tyre_age -v`
Expected: FAIL with "LightGBMModel not defined"

- [ ] **Step 3: Implement `LightGBMModel` in `src/f1_tyre/models/lightgbm.py`**

Use lightgbm.LGBMRegressor with monotone_constraints={0: 1} (tyre_age at index 0). Train main model (objective='regression'), lower quantile (alpha=0.1), upper quantile (alpha=0.9). Categorical features: compound, circuit.

- [ ] **Step 4: Run test to verify it passes**

Run: `pytest tests/test_models_lightgbm.py::test_lightgbm_monotonic_in_tyre_age -v`
Expected: PASS

- [ ] **Step 5: Run full suite**

Run: `pytest -v`
Expected: all tests pass

- [ ] **Step 6: Commit**

```bash
git add src/f1_tyre/models/lightgbm.py tests/test_models_lightgbm.py
git commit -m "feat: add LightGBM model with monotonic constraints and prediction intervals"
```

---

### Task 2: Slice reports — metrics by compound, circuit, tyre age bucket, team

**Files:**
- Create: `src/f1_tyre/evaluate/slices.py`
- Test: `tests/test_evaluate_slices.py`

**Interfaces:**
- Consumes: model (with predict), DataFrame
- Produces: slice report dict with metrics per slice group

- [ ] **Step 1: Write the failing test**

```python
def test_slice_report_by_compound():
    df = pd.DataFrame([
        {"lap_time": 90.0, "compound": "SOFT", "circuit": "Abu Dhabi", "tyre_age": 5, "team": "Red Bull"},
        {"lap_time": 91.0, "compound": "SOFT", "circuit": "Abu Dhabi", "tyre_age": 5, "team": "Red Bull"},
        {"lap_time": 95.0, "compound": "HARD", "circuit": "Abu Dhabi", "tyre_age": 5, "team": "Red Bull"},
    ])
    model = BaselineA()  # or any model with predict
    model.fit(df)
    report = slice_report(model, df, by="compound")
    assert "SOFT" in report and "HARD" in report
    assert report["SOFT"]["mae"] >= 0 and report["SOFT"]["rmse"] >= 0
    assert report["HARD"]["mae"] >= 0 and report["HARD"]["rmse"] >= 0
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pytest tests/test_evaluate_slices.py -v`
Expected: FAIL with "slice_report not defined"

- [ ] **Step 3: Implement `slice_report` in `src/f1_tyre/evaluate/slices.py`**

Group df by the specified column, compute MAE and RMSE per group using model.predict().

- [ ] **Step 4: Run test to verify it passes**

Run: `pytest tests/test_evaluate_slices.py -v`
Expected: PASS

- [ ] **Step 5: Run full suite**

Run: `pytest -v`
Expected: all tests pass

- [ ] **Step 6: Commit**

```bash
git add src/f1_tyre/evaluate/slices.py tests/test_evaluate_slices.py
git commit -m "feat: add slice reports by compound, circuit, age bucket, team"
```
