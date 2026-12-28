"""Tests for Baselines A and B (M2).

Baseline A: per-race mean lap time.
Baseline B: per-driver linear fit of lap time versus tyre age.
"""

import pandas as pd

from f1_tyre.api_types import LapContext
from f1_tyre.models.baselines import BaselineA, BaselineB


def test_baseline_a_predicts_race_mean():
    df = pd.DataFrame(
        [
            {"lap_time": 90.0, "circuit": "Abu Dhabi", "year": 2025},
            {"lap_time": 92.0, "circuit": "Abu Dhabi", "year": 2025},
            {"lap_time": 80.0, "circuit": "Monaco", "year": 2025},
        ]
    )
    model = BaselineA()
    model.fit(df)
    ctx = LapContext(circuit="Abu Dhabi", year=2025, driver="VER")
    assert model.predict(ctx, tyre_age=5, compound="SOFT") == 91.0
    ctx2 = LapContext(circuit="Monaco", year=2025, driver="VER")
    assert model.predict(ctx2, tyre_age=5, compound="SOFT") == 80.0


def test_baseline_a_falls_back_to_global_mean_for_unseen_race():
    df = pd.DataFrame(
        [
            {"lap_time": 90.0, "circuit": "Abu Dhabi", "year": 2025},
            {"lap_time": 94.0, "circuit": "Abu Dhabi", "year": 2025},
        ]
    )
    model = BaselineA()
    model.fit(df)
    ctx = LapContext(circuit="Monaco", year=2025, driver="VER")  # unseen race
    assert model.predict(ctx, tyre_age=5, compound="SOFT") == 92.0


def test_baseline_b_predicts_linear_fit():
    # lap_time = 90 + 0.5 * tyre_age exactly
    df = pd.DataFrame(
        [
            {"lap_time": 90.5, "driver": "VER", "tyre_age": 1},
            {"lap_time": 91.0, "driver": "VER", "tyre_age": 2},
            {"lap_time": 91.5, "driver": "VER", "tyre_age": 3},
            {"lap_time": 100.0, "driver": "NOR", "tyre_age": 1},
            {"lap_time": 101.0, "driver": "NOR", "tyre_age": 2},
        ]
    )
    model = BaselineB()
    model.fit(df)
    ctx = LapContext(circuit="Abu Dhabi", year=2025, driver="VER")
    # Predicted: 90 + 0.5 * 5 = 92.5
    pred = model.predict(ctx, tyre_age=5, compound="SOFT")
    assert abs(pred - 92.5) < 0.01


def test_baseline_b_falls_back_to_driver_mean_for_single_lap():
    df = pd.DataFrame(
        [
            {"lap_time": 90.0, "driver": "VER", "tyre_age": 1},
            {"lap_time": 100.0, "driver": "NOR", "tyre_age": 1},
            {"lap_time": 102.0, "driver": "NOR", "tyre_age": 2},
        ]
    )
    model = BaselineB()
    model.fit(df)
    # VER has only 1 lap -> fallback to mean = 90.0
    ctx = LapContext(circuit="Abu Dhabi", year=2025, driver="VER")
    assert model.predict(ctx, tyre_age=5, compound="SOFT") == 90.0
