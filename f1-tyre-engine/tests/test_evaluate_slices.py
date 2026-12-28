"""Tests for slice reports (M4 Task 2).

Per-spec section 6: evaluation metrics sliced by compound, circuit,
tyre age bucket, and team. Each slice reports MAE, RMSE and lap count.
"""

from __future__ import annotations

import pandas as pd

from f1_tyre.api_types import LapContext
from f1_tyre.models.baselines import BaselineA
from f1_tyre.evaluate.slices import slice_report


def _make_df():
    return pd.DataFrame(
        [
            {"lap_time": 90.0, "compound": "SOFT", "circuit": "Abu Dhabi", "year": 2025, "driver": "VER", "tyre_age": 1, "team": "Red Bull"},
            {"lap_time": 90.5, "compound": "SOFT", "circuit": "Abu Dhabi", "year": 2025, "driver": "VER", "tyre_age": 2, "team": "Red Bull"},
            {"lap_time": 91.0, "compound": "SOFT", "circuit": "Abu Dhabi", "year": 2025, "driver": "VER", "tyre_age": 3, "team": "Red Bull"},
            {"lap_time": 94.0, "compound": "HARD", "circuit": "Abu Dhabi", "year": 2025, "driver": "VER", "tyre_age": 1, "team": "Red Bull"},
            {"lap_time": 95.0, "compound": "HARD", "circuit": "Abu Dhabi", "year": 2025, "driver": "VER", "tyre_age": 2, "team": "Red Bull"},
            {"lap_time": 96.0, "compound": "HARD", "circuit": "Abu Dhabi", "year": 2025, "driver": "VER", "tyre_age": 3, "team": "Red Bull"},
            {"lap_time": 100.0, "compound": "SOFT", "circuit": "Monaco", "year": 2025, "driver": "NOR", "tyre_age": 1, "team": "McLaren"},
            {"lap_time": 102.0, "compound": "SOFT", "circuit": "Monaco", "year": 2025, "driver": "NOR", "tyre_age": 2, "team": "McLaren"},
        ]
    )


def test_slice_report_by_compound():
    df = _make_df()
    model = BaselineA()
    model.fit(df)
    report = slice_report(model, df, by="compound")
    assert set(report) == {"SOFT", "HARD"}
    assert report["SOFT"]["n"] == 5
    assert report["HARD"]["n"] == 3
    # Baseline A predicts the per-race mean; Abu Dhabi mean = 91.5, Monaco = 101.0
    assert report["SOFT"]["mae"] > 0 and report["HARD"]["mae"] > 0
    assert report["SOFT"]["rmse"] >= 0 and report["HARD"]["rmse"] >= 0
    assert all(isinstance(v["mae"], float) and isinstance(v["rmse"], float) for v in report.values())


def test_slice_report_by_circuit():
    df = _make_df()
    model = BaselineA()
    model.fit(df)
    report = slice_report(model, df, by="circuit")
    assert set(report) == {"Abu Dhabi", "Monaco"}
    assert report["Abu Dhabi"]["n"] == 6
    assert report["Monaco"]["n"] == 2


def test_slice_report_by_tyre_age_bucket():
    df = _make_df()
    df["tyre_age_bucket"] = pd.cut(df["tyre_age"], bins=[0, 1, 2, 10], labels=["new", "mid", "old"])
    model = BaselineA()
    model.fit(df)
    report = slice_report(model, df, by="tyre_age_bucket")
    assert set(report) == {"new", "mid", "old"}
    assert report["new"]["n"] == 3
    assert report["mid"]["n"] == 3
    assert report["old"]["n"] == 2


def test_slice_report_by_team():
    df = _make_df()
    model = BaselineA()
    model.fit(df)
    report = slice_report(model, df, by="team")
    assert set(report) == {"Red Bull", "McLaren"}
    assert all(v["n"] >= 1 for v in report.values())
