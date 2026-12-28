"""Reproducibility test from committed gold snapshot (§12).

Training from the committed gold snapshot must reproduce the pinned
reference metrics within tolerance, so a fresh clone can reproduce the
registered model from a known data version.
"""

from __future__ import annotations

import json
from pathlib import Path

import numpy as np
import pandas as pd

from f1_tyre.api_types import LapContext
from f1_tyre.models.lightgbm import LightGBMModel

FIXTURE = Path(__file__).resolve().parent.joinpath("fixtures", "gold_snapshot.parquet")
REFERENCE = json.loads(
    Path(__file__).resolve().parent.joinpath("fixtures", "gold_reference.json").read_text()
)


def test_fresh_clone_reproduces_from_gold_snapshot():
    df = pd.read_parquet(FIXTURE)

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
        f"MAE regressed: {mae:.6f} > {REFERENCE['mae'] * (1.0 + REFERENCE['tolerance']):.6f}"
    )
    assert rmse <= REFERENCE["rmse"] * (1.0 + REFERENCE["tolerance"]), (
        f"RMSE regressed: {rmse:.6f} > {REFERENCE['rmse'] * (1.0 + REFERENCE['tolerance']):.6f}"
    )
