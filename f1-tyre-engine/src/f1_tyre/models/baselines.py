"""Baseline models for tyre degradation modelling (M2).

Baseline A: per-race mean lap time.
Baseline B: per-driver linear fit of lap time versus tyre age.
"""

from __future__ import annotations

import pandas as pd

from ..api_types import LapContext


class BaselineA:
    """Per-race mean lap time.

    Predicts the mean lap time for a given (circuit, year) combination.
    Falls back to the global mean for unseen races.
    """

    def __init__(self) -> None:
        self.means_: pd.Series | None = None
        self.global_mean_: float | None = None

    def fit(self, df: pd.DataFrame) -> "BaselineA":
        """Compute mean lap time per (circuit, year)."""
        self.means_ = df.groupby(["circuit", "year"])["lap_time"].mean()
        self.global_mean_ = float(df["lap_time"].mean())
        return self

    def predict(self, ctx: LapContext, tyre_age: int, compound: str) -> float:
        """Return the mean lap time for the race, or global mean if unseen."""
        key = (ctx.circuit, ctx.year)
        if self.means_ is not None and key in self.means_.index:
            return float(self.means_[key])
        return self.global_mean_ if self.global_mean_ is not None else 0.0


class BaselineB:
    """Per-driver linear fit of lap time versus tyre age.

    Fits lap_time = a + b * tyre_age per driver using least squares.
    Falls back to the driver's mean lap time for drivers with fewer than
    two laps.
    """

    def __init__(self) -> None:
        self.coefs_: dict[str, tuple[float, float]] = {}  # driver -> (intercept, slope)
        self.means_: dict[str, float] = {}  # driver -> mean lap time
        self.global_mean_: float | None = None

    def fit(self, df: pd.DataFrame) -> "BaselineB":
        """Fit linear regression of lap_time vs tyre_age per driver."""
        self.global_mean_ = float(df["lap_time"].mean())
        for driver, group in df.groupby("driver"):
            self.means_[driver] = float(group["lap_time"].mean())
            if len(group) >= 2:
                x = group["tyre_age"].astype(float).values
                y = group["lap_time"].astype(float).values
                # least squares: y = intercept + slope * x
                x_mean = x.mean()
                y_mean = y.mean()
                slope = ((x - x_mean) * (y - y_mean)).sum() / ((x - x_mean) ** 2).sum()
                intercept = y_mean - slope * x_mean
                self.coefs_[driver] = (intercept, slope)
        return self

    def predict(self, ctx: LapContext, tyre_age: int, compound: str) -> float:
        """Predict lap time at tyre age using the driver's linear fit."""
        driver = ctx.driver
        if driver in self.coefs_:
            intercept, slope = self.coefs_[driver]
            return float(intercept + slope * tyre_age)
        if driver in self.means_:
            return self.means_[driver]
        return self.global_mean_ if self.global_mean_ is not None else 0.0
