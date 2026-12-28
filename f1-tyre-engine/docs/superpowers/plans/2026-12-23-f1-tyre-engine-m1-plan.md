# f1-tyre-engine M1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Complete f1-tyre-engine M1: dataset builder and filtering report from f1_data (feature builders for tyre_age, dataset builder reading f1_data output, tests, commits).

**Architecture:** `src/f1_tyre/features/features.py` (feature builders: `compute_tyre_age`, `build_training_row`) + `src/f1_tyre/features/dataset.py` (dataset builder `build_dataset` reading f1_data gold parquet/fixtures, applying filtering, returning DataFrame + FilterReport). Tests use TDD. f1_data has no real silver/gold output on disk yet, so tests use synthetic fixtures; real f1_data integration flagged for later.

**Tech Stack:** Python 3.11, pandas, numpy, pytest, pyarrow.

**Spec:** docs/Spec f1-tyre-engine (Engine 2).md

## Global Constraints
- Python >=3.11
- TDD: write failing test first, watch it fail, implement minimal code, watch it pass, commit
- Conventional commits (`feat:`), no `Co-Authored-By` lines
- gh auth Praneeth-2602 active before every commit
- f1_data integration not yet available — use synthetic fixtures for M1
- Each lap removed at most once, for first matching rule (already implemented in filtering.py)

## Review Focus
1. tyre_age computation correctness across stint boundaries (pit stops reset age)
2. Dataset builder reading from f1_data path with data_version pinning
3. Filtering integration: each lap removed at most once, counts logged per rule
4. Synthetic fixture realism: training row columns match spec section 4.1

---

### Task 1: Feature builders — tyre_age computation

**Files:**
- Create: `src/f1_tyre/features/features.py`
- Test: `tests/test_features_features.py`

**Interfaces:**
- Consumes: DataFrame with lap_number, driver, stint_start_lap (or pit lap info)
- Produces: DataFrame with `tyre_age` column added

- [ ] **Step 1: Write the failing test**

```python
def test_compute_tyre_age_resets_at_stint_start():
    df = pd.DataFrame([
        {"driver": "VER", "lap_number": 1, "stint_start_lap": 1},
        {"driver": "VER", "lap_number": 2, "stint_start_lap": 1},
        {"driver": "VER", "lap_number": 10, "stint_start_lap": 1},
        {"driver": "VER", "lap_number": 11, "stint_start_lap": 11},
        {"driver": "VER", "lap_number": 12, "stint_start_lap": 11},
    ])
    result = compute_tyre_age(df)
    assert result["tyre_age"].tolist() == [1, 2, 10, 1, 2]
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pytest tests/test_features_features.py -v`
Expected: FAIL with "compute_tyre_age not defined"

- [ ] **Step 3: Implement `compute_tyre_age(df: pd.DataFrame) -> pd.DataFrame` in `src/f1_tyre/features/features.py`**

tyre_age = lap_number - stint_start_lap + 1, computed per driver group.

- [ ] **Step 4: Run test to verify it passes**

Run: `pytest tests/test_features_features.py -v`
Expected: PASS

- [ ] **Step 5: Run full suite**

Run: `pytest -v`
Expected: all tests pass

- [ ] **Step 6: Commit**

```bash
git add src/f1_tyre/features/features.py tests/test_features_features.py
git commit -m "feat: add tyre_age feature builder"
```

---

### Task 2: Dataset builder — build_dataset from f1_data output

**Files:**
- Create: `src/f1_tyre/features/dataset.py`
- Test: `tests/test_features_dataset.py`

**Interfaces:**
- Consumes: session_key, data_version, path to f1_data gold parquet (or synthetic fixture)
- Produces: `(pd.DataFrame, FilterReport)` — training rows with all spec columns, filtered

- [ ] **Step 1: Write the failing test**

```python
def test_build_dataset_returns_filtered_training_rows():
    df, report = build_dataset(session_key=123, data_version="2025", data_path=FIXTURE_PATH)
    assert set(df.columns) >= {"lap_time", "tyre_age", "compound", "lap_number", "driver", "circuit", "year"}
    assert report.kept + sum(report.removed.values()) == len(original)
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pytest tests/test_features_dataset.py -v`
Expected: FAIL with "build_dataset not defined"

- [ ] **Step 3: Implement `build_dataset(...)` in `src/f1_tyre/features/dataset.py`**

Reads f1_data lap parquet (or synthetic fixture), builds training rows per spec 4.1, computes tyre_age via compute_tyre_age, applies filter_laps, returns (DataFrame, FilterReport).

- [ ] **Step 4: Run test to verify it passes**

Run: `pytest tests/test_features_dataset.py -v`
Expected: PASS

- [ ] **Step 5: Run full suite**

Run: `pytest -v`
Expected: all tests pass

- [ ] **Step 6: Commit filtering module + feature builders + dataset builder**

```bash
git add -A
git commit -m "feat: complete f1-tyre-engine M1 dataset builder and filtering report"
```
