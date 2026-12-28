"""Fuel-effect estimation from data (§5, §82).

Estimates seconds-per-lap improvement as fuel burns off by regressing
``lap_time`` on ``laps_remaining`` (fuel-burn proxy), controlling for
``tyre_age``. The coefficient on ``laps_remaining`` is the fuel effect:
each lap, one fewer lap of fuel remains, and lap time drops by this amount.
"""

from __future__ import annotations

import numpy as np
import pandas as pd


def estimate_fuel_effect(df: pd.DataFrame) -> float:
    """Estimate fuel effect (seconds per lap) from lap-time vs fuel load.

    Fits an OLS regression:

        lap_time ~ laps_remaining + tyre_age

    The coefficient on ``laps_remaining`` is the fuel effect per lap
    (seconds per lap improvement as one fewer lap of fuel remains).
    Returns 0.0 when there is insufficient data for a fit.
    """
    required = {"lap_time", "laps_remaining", "tyre_age"}
    missing = required - set(df.columns)
    if missing:
        raise ValueError(f"missing required columns: {sorted(missing)}")

    df = df.dropna(subset=["lap_time", "laps_remaining", "tyre_age"])
    if len(df) < 3:
        return 0.0

    X = np.column_stack(
        [
            np.ones(len(df)),
            df["laps_remaining"].to_numpy(dtype=float),
            df["tyre_age"].to_numpy(dtype=float),
        ]
    )
    y = df["lap_time"].to_numpy(dtype=float)

    try:
        coef, _, _, _ = np.linalg.lstsq(X, y, rcond=None)
    except np.linalg.LinAlgError:
        return 0.0

    # Coefficient on laps_remaining: seconds per lap of fuel remaining.
    # Positive value = more fuel (more laps remaining) = slower lap time.
    fuel_effect = float(coef[1])
    if not np.isfinite(fuel_effect):
        return 0.0
    return fuel_effect
