"""TyreModel — expected clean-air lap time as a function of tyre age."""

from __future__ import annotations

from typing import Sequence

import numpy as np
import pandas as pd

from .api_types import Curve, LapContext, Prediction
from .models.lightgbm import CATEGORICAL_COLUMNS, FEATURE_COLUMNS, LightGBMModel


class TyreModel:
    """Clean-air expected lap time with uncertainty at tyre age `a` for a
    circuit, compound and conditions.

    Wraps a fitted LightGBMModel (mean plus 0.1/0.9 quantile boosters) and
    exposes the small, semantically-versioned interface consumed by
    ``f1-strategy-engine``. Batch and vectorised variants exist because the
    simulator calls this in tight loops.

    ``fuel_effect_per_lap`` is kept as a class attribute so consumers can
    adjust for fuel burn; ``expected_lap_time`` itself returns clean-air
    (no fuel, no traffic) predictions.
    """

    version: str = "0.1.0"
    fuel_effect_per_lap: float = 0.0

    def __init__(
        self,
        boosters: dict,
        cat_categories: dict[str, list[str]],
        model_version: str | None = None,
        feature_columns: list[str] | None = None,
        fuel_effect_per_lap: float = 0.0,
    ) -> None:
        self._boosters = boosters  # {"mean": Booster, "lower": Booster, "upper": Booster}
        self._cat_categories = dict(cat_categories)
        self.model_version = model_version or self.version
        self._feature_columns = list(feature_columns or FEATURE_COLUMNS)
        self.fuel_effect_per_lap = fuel_effect_per_lap

    @classmethod
    def from_lightgbm(
        cls,
        model: LightGBMModel,
        model_version: str | None = None,
        fuel_effect_per_lap: float = 0.0,
    ) -> "TyreModel":
        """Build a TyreModel from a fitted LightGBMModel."""
        if not getattr(model, "_fitted", False):
            raise ValueError("LightGBMModel must be fitted before wrapping.")
        return cls(
            boosters={
                "mean": model.model_.booster_,
                "lower": model.lower_model_.booster_,
                "upper": model.upper_model_.booster_,
            },
            cat_categories=model._cat_categories_,
            model_version=model_version,
            feature_columns=FEATURE_COLUMNS,
            fuel_effect_per_lap=fuel_effect_per_lap,
        )

    def _row_dict(self, ctx: LapContext, tyre_age: int, compound: str) -> dict:
        """Build one feature row as a dict for a prediction request."""
        return {
            "tyre_age": tyre_age,
            "compound": compound,
            "circuit": ctx.circuit,
            "track_temp": ctx.track_temp if ctx.track_temp is not None else 35.0,
            "air_temp": ctx.air_temp if ctx.air_temp is not None else 25.0,
            "humidity": ctx.humidity if ctx.humidity is not None else 40.0,
            "laps_remaining": (
                ctx.laps_remaining if ctx.laps_remaining is not None else 50
            ),
            "gap_ahead": ctx.gap_ahead if ctx.gap_ahead is not None else 2.0,
        }

    def _prepare(self, rows: list[tuple[LapContext, int, str]]) -> pd.DataFrame:
        """Build a single feature frame (training column order) for prediction."""
        X = pd.DataFrame([self._row_dict(ctx, age, compound) for ctx, age, compound in rows])
        X = X[self._feature_columns]
        for c in CATEGORICAL_COLUMNS:
            cats = self._cat_categories.get(c)
            X[c] = pd.Categorical(X[c], categories=cats) if cats is not None else X[c].astype("category")
        return X

    def _predict_row(self, ctx: LapContext, tyre_age: int, compound: str) -> tuple[float, float, float]:
        rows = [(ctx, tyre_age, compound)]
        X = self._prepare(rows)
        mean = float(self._boosters["mean"].predict(X)[0])
        lower = float(self._boosters["lower"].predict(X)[0])
        upper = float(self._boosters["upper"].predict(X)[0])
        return mean, lower, upper

    def expected_lap_time(
        self, ctx: LapContext, tyre_age: int, compound: str
    ) -> Prediction:
        """Expected clean-air lap time at tyre age with lower/upper bounds."""
        mean, lower, upper = self._predict_row(ctx, tyre_age, compound)
        return Prediction(
            mean=mean,
            lower=lower,
            upper=upper,
            model_version=self.model_version,
        )

    def expected_lap_times(
        self, batch: Sequence[tuple[LapContext, int, str]]
    ) -> list[Prediction]:
        """Vectorised batch prediction for many (context, tyre_age, compound).

        One LightGBM predict call per booster over a single feature frame, so
        throughput is high enough for simulator tight loops.
        """
        rows = list(batch)
        if not rows:
            return []
        X = self._prepare(rows)
        means = self._boosters["mean"].predict(X)
        lowers = self._boosters["lower"].predict(X)
        uppers = self._boosters["upper"].predict(X)
        return [
            Prediction(mean=float(m), lower=float(l), upper=float(u), model_version=self.model_version)
            for m, l, u in zip(means, lowers, uppers)
        ]

    def degradation_curve(
        self, ctx: LapContext, compound: str, ages: Sequence[int]
    ) -> Curve:
        """Degradation curve over a range of ages (mean + quantile bounds)."""
        ages = list(ages)
        rows = [(ctx, age, compound) for age in ages]
        X = self._prepare(rows)
        mean = self._boosters["mean"].predict(X)
        lower = self._boosters["lower"].predict(X)
        upper = self._boosters["upper"].predict(X)
        return Curve(
            compound=compound,
            ages=ages,
            mean=[float(v) for v in mean],
            lower=[float(v) for v in lower],
            upper=[float(v) for v in upper],
        )

    def cliff_age(self, ctx: LapContext, compound: str, max_age: int = 50) -> int | None:
        """Tyre age at which degradation accelerates, if detectable.

        Returns the age where the second difference of the mean curve is
        maximally positive, or ``None`` when there is no detectable cliff
        (not enough data, or no positive acceleration).
        """
        ages = list(range(1, max_age + 1))
        curve = self.degradation_curve(ctx, compound, ages)
        if len(curve.mean) < 4:
            return None
        mean = np.asarray(curve.mean, dtype=float)
        deg = np.diff(mean)       # degradation per lap
        accel = np.diff(deg)      # change in degradation per lap
        if accel.size == 0:
            return None
        idx = int(np.argmax(accel))
        if accel[idx] <= 0.0:
            return None           # no acceleration: no cliff
        return int(ages[min(idx + 2, len(ages) - 1)])
