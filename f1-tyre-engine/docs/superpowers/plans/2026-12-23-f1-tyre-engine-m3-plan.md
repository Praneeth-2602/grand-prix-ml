# f1-tyre-engine M3 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Complete f1-tyre-engine M3: mixed-effects model (Model C) and degradation curves (spec section 5.3, Milestone 3).

**Architecture:** `src/f1_tyre/models/mixed_effects.py` — `MixedEffectsModel` using statsmodels MixedLM with random intercept per driver, fixed effects for tyre_age (degradation slope), compound, and circuit. `degradation_curve()` returns a `Curve` with mean/lower/upper per tyre age. Adds `statsmodels` to pyproject.toml dependencies.

**Tech Stack:** Python 3.11, pandas, numpy, statsmodels (MixedLM), pytest.

**Spec:** docs/Spec f1-tyre-engine (Engine 2).md — section 5.3 (Model C mixed-effects), section 3.3 (degradation_curve interface), section 6 (evaluation sanity: monotonicity in tyre age).

## Global Constraints
- Python >=3.11
- TDD: write failing test first, watch it fail, implement minimal code, watch it pass, commit
- Conventional commits (`feat:`), no `Co-Authored-By` lines
- gh auth Praneeth-2602 active before every commit
- Models accept `LapContext` and return float/Prediction/Curve (compatible with spec section 3.3)
- statsmodels added to pyproject.toml dependencies

## Review Focus
1. Mixed-effects model handles unseen drivers (falls back to population average, no random intercept)
2. Degradation curve returns Curve with matching ages/mean/lower/upper lengths
3. Uncertainty intervals (lower < mean < upper) at each tyre age
4. Model converges on small synthetic datasets

---

### Task 1: MixedEffectsModel — fit and predict with statsmodels MixedLM

**Files:**
- Modify: `pyproject.toml` (add statsmodels dependency)
- Create: `src/f1_tyre/models/mixed_effects.py`
- Test: `tests/test_models_mixed_effects.py`

**Interfaces:**
- Consumes: DataFrame with lap_time, tyre_age, compound, circuit, driver columns
- Produces: `MixedEffectsModel` with `fit(df)` and `predict(ctx, tyre_age, compound) -> float`

- [ ] **Step 1: Write the failing test**

```python
def test_mixed_effects_fit_and_predict():
    df = pd.DataFrame([
        {"lap_time": 90.0, "tyre_age": 1, "compound": "SOFT", "circuit": "Abu Dhabi", "driver": "VER", "team": "Red Bull", "year": 2025},
        {"lap_time": 90.5, "tyre_age": 2, "compound": "SOFT", "circuit": "Abu Dhabi", "driver": "VER", "team": "Red Bull", "year": 2025},
        {"lap_time": 91.0, "tyre_age": 3, "compound": "SOFT", "circuit": "Abu Dhabi", "driver": "VER", "team": "Red Bull", "year": 2025},
        {"lap_time": 100.0, "tyre_age": 1, "compound": "SOFT", "circuit": "Abu Dhabi", "driver": "NOR", "team": "McLaren", "year": 2025},
        {"lap_time": 100.5, "tyre_age": 2, "compound": "SOFT", "circuit": "Abu Dhabi", "driver": "NOR", "team": "McLaren", "year": 2025},
    ])
    model = MixedEffectsModel()
    model.fit(df)
    ctx = LapContext(circuit="Abu Dhabi", year=2025, driver="VER", team="Red Bull")
    pred = model.predict(ctx, tyre_age=5, compound="SOFT")
    assert isinstance(pred, float)
    assert pred > 0
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pytest tests/test_models_mixed_effects.py::test_mixed_effects_fit_and_predict -v`
Expected: FAIL with "MixedEffectsModel not defined"

- [ ] **Step 3: Implement `MixedEffectsModel` in `src/f1_tyre/models/mixed_effects.py`**

Use statsmodels MixedLM: formula `lap_time ~ tyre_age + compound + circuit`, groups=driver. Store fitted result. Predict creates a single-row DataFrame and calls result.predict(). Unseen drivers use population average (no random intercept adjustment).

- [ ] **Step 4: Run test to verify it passes**

Run: `pytest tests/test_models_mixed_effects.py::test_mixed_effects_fit_and_predict -v`
Expected: PASS

- [ ] **Step 5: Run full suite**

Run: `pytest -v`
Expected: all tests pass

- [ ] **Step 6: Commit**

```bash
git add pyproject.toml src/f1_tyre/models/mixed_effects.py tests/test_models_mixed_effects.py
git commit -m "feat: add MixedEffectsModel with statsmodels MixedLM"
```

---

### Task 2: Degradation curve method

**Files:**
- Modify: `src/f1_tyre/models/mixed_effects.py` (add degradation_curve)
- Test: `tests/test_models_mixed_effects.py` (add degradation curve test)

**Interfaces:**
- Consumes: LapContext, compound, ages (list of ints)
- Produces: `Curve` with compound, ages, mean, lower, upper

- [ ] **Step 1: Write the failing test**

```python
def test_degradation_curve_returns_curve():
    df = pd.DataFrame([
        {"lap_time": 90.0, "tyre_age": 1, "compound": "SOFT", "circuit": "Abu Dhabi", "driver": "VER", "team": "Red Bull", "year": 2025},
        {"lap_time": 90.5, "tyre_age": 2, "compound": "SOFT", "circuit": "Abu Dhabi", "driver": "VER", "team": "Red Bull", "year": 2025},
        {"lap_time": 91.0, "tyre_age": 3, "compound": "SOFT", "circuit": "Abu Dhabi", "driver": "VER", "team": "Red Bull", "year": 2025},
        {"lap_time": 100.0, "tyre_age": 1, "compound": "SOFT", "circuit": "Abu Dhabi", "driver": "NOR", "team": "McLaren", "year": 2025},
        {"lap_time": 100.5, "tyre_age": 2, "compound": "SOFT", "circuit": "Abu Dhabi", "driver": "NOR", "team": "McLaren", "year": 2025},
    ])
    model = MixedEffectsModel()
    model.fit(df)
    ctx = LapContext(circuit="Abu Dhabi", year=2025, driver="VER", team="Red Bull")
    curve = model.degradation_curve(ctx, "SOFT", [1, 2, 3, 4, 5])
    assert curve.compound == "SOFT"
    assert curve.ages == [1, 2, 3, 4, 5]
    assert len(curve.mean) == len(curve.ages)
    assert len(curve.lower) == len(curve.ages)
    assert len(curve.upper) == len(curve.ages)
    assert all(l < m < u for l, m, u in zip(curve.lower, curve.mean, curve.upper))
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pytest tests/test_models_mixed_effects.py::test_degradation_curve_returns_curve -v`
Expected: FAIL with "degradation_curve not defined"

- [ ] **Step 3: Implement `degradation_curve` in `src/f1_tyre/models/mixed_effects.py`**

For each age, predict lap time. Compute uncertainty intervals from residual standard error (mean ± 1.96 * residual_se). Return Curve.

- [ ] **Step 4: Run test to verify it passes**

Run: `pytest tests/test_models_mixed_effects.py -v`
Expected: all mixed-effects tests pass

- [ ] **Step 5: Run full suite**

Run: `pytest -v`
Expected: all tests pass

- [ ] **Step 6: Commit**

```bash
git add src/f1_tyre/models/mixed_effects.py tests/test_models_mixed_effects.py
git commit -m "feat: add degradation_curve to MixedEffectsModel"
```
