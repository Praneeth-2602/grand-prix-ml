"""Regression test (§10): a new candidate must not regress vs stored reference.

Trains a LightGBMModel on a fixed eval set and asserts its MAE is not worse
than the stored reference by more than the tolerance. If the model or training
pipeline changes and MAE degrades beyond tolerance, this test fails and CI
should reject the candidate.
"""

from __future__ import annotations

import json
from pathlib import Path

import numpy as np
import pandas as pd

from f1_tyre.api_types import LapContext
from f1_tyre.models.lightgbm import LightGBMModel

REFERENCE = json.loads(
    Path(__file__).resolve().parent.joinpath("fixtures", "reference_metrics.json").read_text()
)


def _make_eval_df() -> pd.DataFrame:
    """Fixed eval set — same data used to compute reference metrics."""
    rng = np.random.default_rng(42)
    rows = []
    for year in (2024, 2025):
        for circuit in ("Abu Dhabi", "Monaco"):
            for driver, offset in (("VER", 0.0), ("HAM", 0.3)):
                for age in range(1, 17):
                    lap_time = 90.0 + 0.1 * age**2 + offset + float(rng.normal(0.0, 0.05))
                    rows.append(
                        {
                            "lap_time": lap_time,
                            "tyre_age": age,
                            "compound": "SOFT",
                            "lap_number": age,
                            "laps_remaining": 60 - age,
                            "track_temp": 35.0,
                            "air_temp": 25.0,
                            "humidity": 40.0,
                            "circuit": circuit,
                            "year": year,
                            "team": "R",
                            "driver": driver,
                            "gap_ahead": 2.0,
                            "in_traffic": False,
                            "track_status": "Green",
                        }
                    )
    return pd.DataFrame(rows)


def test_regression_against_reference():
    df = _make_eval_df()
    model = LightGBMModel()
    model.fit(df, seed=42)

    y_pred = np.array(
        [
            model.predict(
                LapContext(circuit=r.circuit, year=int(r.year), driver=r.driver),
                int(r.tyre_age),
                str(r.compound),
            )
            for r in df.itertuples(index=False)
        ]
    )
    y_true = df["lap_time"].astype(float).to_numpy()

    mae = float(np.abs(y_true - y_pred).mean())
    rmse = float(np.sqrt(np.mean((y_true - y_pred) ** 2)))

    assert mae <= REFERENCE["mae"] * (1.0 + REFERENCE["tolerance"]), (
        f"MAE regressed: {mae:.4f} > {REFERENCE['mae'] * (1.0 + REFERENCE['tolerance']):.4f}"
    )
    assert rmse <= REFERENCE["rmse"] * (1.0 + REFERENCE["tolerance"]), (
        f"RMSE regressed: {rmse:.4f} > {REFERENCE['rmse'] * (1.0 + REFERENCE['tolerance']):.4f}"
    )
