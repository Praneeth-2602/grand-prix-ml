"""Tests for LightGBMModel (M4).

LightGBM regression with monotone_constraints on tyre_age (predictions
non-decreasing as tyres age), quantile regression for prediction intervals,
and degradation curves.
"""

from __future__ import annotations

import numpy as np
import pandas as pd

from f1_tyre.api_types import LapContext, Curve
from f1_tyre.models.lightgbm import LightGBMModel


def _make_df():
    np.random.seed(42)
    rows = []
    for compound in ["SOFT", "MEDIUM", "HARD"]:
        for circuit in ["Abu Dhabi", "Monaco"]:
            base = 90.0 if compound == "SOFT" else (92.0 if compound == "MEDIUM" else 94.0)
            adj = 0.0 if circuit == "Abu Dhabi" else 2.0
            for age in range(1, 11):
                rows.append(
                    {
                        "lap_time": base + adj + 0.5 * age,
                        "tyre_age": age,
                        "compound": compound,
                        "circuit": circuit,
                        "track_temp": 35.0,
                        "air_temp": 25.0,
                        "humidity": 40.0,
                        "laps_remaining": 50,
                        "gap_ahead": 2.0,
                    }
                )
    return pd.DataFrame(rows)


def test_lightgbm_monotonic_in_tyre_age():
    df = _make_df()
    model = LightGBMModel()
    model.fit(df)
    ctx = LapContext(circuit="Abu Dhabi", year=2025, driver="VER", team="Red Bull")
    preds = [model.predict(ctx, age, "SOFT") for age in range(1, 11)]
    assert all(preds[i] <= preds[i + 1] for i in range(len(preds) - 1))


def test_lightgbm_degradation_curve():
    df = _make_df()
    model = LightGBMModel()
    model.fit(df)
    ctx = LapContext(circuit="Abu Dhabi", year=2025, driver="VER", team="Red Bull")
    curve = model.degradation_curve(ctx, "SOFT", [1, 3, 5, 7, 9])
    assert isinstance(curve, Curve)
    assert curve.compound == "SOFT"
    assert curve.ages == [1, 3, 5, 7, 9]
    assert len(curve.mean) == len(curve.ages)
    assert len(curve.lower) == len(curve.ages)
    assert len(curve.upper) == len(curve.ages)
    assert all(l < m < u for l, m, u in zip(curve.lower, curve.mean, curve.upper))
