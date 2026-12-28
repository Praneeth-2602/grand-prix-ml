"""Tests for the evaluation harness (M2).

MAE/RMSE metrics, leave-one-race-out cross validation, and temporal train/test split.
"""

import pandas as pd

from f1_tyre.api_types import LapContext
from f1_tyre.evaluate.harness import mae, rmse, evaluate, leave_one_race_out_cv, temporal_split
from f1_tyre.models.baselines import BaselineA


def test_mae_rmse():
    y_true = pd.Series([90.0, 92.0, 94.0])
    y_pred = pd.Series([91.0, 91.0, 91.0])
    assert mae(y_true, y_pred) == (1.0 + 1.0 + 3.0) / 3.0  # 5/3
    import numpy as np
    expected_rmse = float(np.sqrt((1.0 + 1.0 + 9.0) / 3.0))  # sqrt(11/3)
    assert abs(rmse(y_true, y_pred) - expected_rmse) < 1e-9


def test_evaluate_returns_mae_and_rmse():
    df = pd.DataFrame(
        [
            {"lap_time": 90.0, "circuit": "Abu Dhabi", "year": 2025, "driver": "VER", "tyre_age": 1},
            {"lap_time": 92.0, "circuit": "Abu Dhabi", "year": 2025, "driver": "VER", "tyre_age": 2},
            {"lap_time": 91.0, "circuit": "Abu Dhabi", "year": 2025, "driver": "NOR", "tyre_age": 1},
        ]
    )
    model = BaselineA()
    metrics = evaluate(model, df)
    assert "mae" in metrics and "rmse" in metrics
    assert metrics["mae"] >= 0
    assert metrics["rmse"] >= 0


def test_leave_one_race_out_cv_returns_per_race_results():
    df = pd.DataFrame(
        [
            {"lap_time": 90.0, "circuit": "Abu Dhabi", "year": 2025, "driver": "VER", "tyre_age": 1},
            {"lap_time": 91.0, "circuit": "Abu Dhabi", "year": 2025, "driver": "NOR", "tyre_age": 1},
            {"lap_time": 80.0, "circuit": "Monaco", "year": 2025, "driver": "VER", "tyre_age": 1},
            {"lap_time": 82.0, "circuit": "Monaco", "year": 2025, "driver": "NOR", "tyre_age": 1},
        ]
    )
    model = BaselineA()
    results = leave_one_race_out_cv(model, df)
    assert len(results) == 2  # two unique races
    for r in results:
        assert "race" in r and "mae" in r and "rmse" in r
        assert r["mae"] >= 0 and r["rmse"] >= 0


def test_temporal_split_trains_on_earlier_years():
    df = pd.DataFrame(
        [
            {"lap_time": 90.0, "year": 2023, "driver": "VER", "tyre_age": 1},
            {"lap_time": 91.0, "year": 2023, "driver": "NOR", "tyre_age": 1},
            {"lap_time": 80.0, "year": 2024, "driver": "VER", "tyre_age": 1},
            {"lap_time": 82.0, "year": 2024, "driver": "NOR", "tyre_age": 1},
            {"lap_time": 75.0, "year": 2025, "driver": "VER", "tyre_age": 1},
        ]
    )
    train, test = temporal_split(df)
    assert train["year"].max() < test["year"].min()
    assert set(test["year"]) == {2025}
    assert set(train["year"]) == {2023, 2024}
