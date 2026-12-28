"""Slice reports for tyre degradation model evaluation (M4 Task 2).

Per spec section 6: evaluation metrics sliced by compound, circuit,
tyre age bucket, and team. Each slice reports MAE, RMSE, and lap count.
"""

from __future__ import annotations

import pandas as pd

from ..api_types import LapContext
from .harness import mae, rmse


def _row_ctx(row: pd.Series) -> LapContext:
    """Build a LapContext from one evaluation row."""
    return LapContext(
        circuit=str(row["circuit"]),
        year=int(row["year"]),
        driver=str(row["driver"]),
        team=row.get("team"),
        track_temp=row.get("track_temp"),
        air_temp=row.get("air_temp"),
        humidity=row.get("humidity"),
        laps_remaining=row.get("laps_remaining"),
        gap_ahead=row.get("gap_ahead"),
    )


def slice_report(model, df: pd.DataFrame, by: str = "compound") -> dict:
    """Compute per-slice MAE/RMSE using `model.predict`.

    Groups `df` by column `by` (e.g. "compound", "circuit", "team", or a
    precomputed "tyre_age_bucket" column) and returns
    {slice_value: {"mae": float, "rmse": float, "n": int}}.
    """
    report: dict[str, dict] = {}
    for key, group in df.groupby(by, sort=True, observed=False):
        y_true = group["lap_time"].astype(float)
        y_pred = [
            model.predict(_row_ctx(r), int(r["tyre_age"]), str(r.get("compound", "SOFT")))
            for _, r in group.iterrows()
        ]
        y_pred_series = pd.Series(y_pred, index=y_true.index)
        report[str(key)] = {
            "mae": mae(y_true, y_pred_series),
            "rmse": rmse(y_true, y_pred_series),
            "n": int(len(group)),
        }
    return report
