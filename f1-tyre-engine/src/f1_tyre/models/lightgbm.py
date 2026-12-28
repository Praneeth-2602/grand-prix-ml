"""LightGBM model for tyre degradation (M4).

LightGBM regression with monotone_constraints on tyre_age (predictions
non-decreasing as tyres age), quantile regression for prediction intervals
(alpha=0.1 lower, alpha=0.9 upper), and degradation curves.
"""

from __future__ import annotations

import pandas as pd
import lightgbm as lgb

from ..api_types import LapContext, Curve

FEATURE_COLUMNS = [
    "tyre_age",
    "compound",
    "circuit",
    "track_temp",
    "air_temp",
    "humidity",
    "laps_remaining",
    "gap_ahead",
]
CATEGORICAL_COLUMNS = ["compound", "circuit"]


class LightGBMModel:
    """LightGBM regression with monotonicity in tyre_age and quantile intervals.

    Fixed effects: tyre_age (monotone increasing = degradation), compound,
    circuit, track_temp, air_temp, humidity, laps_remaining, gap_ahead.
    Three models: mean (regression), lower (quantile alpha=0.1), upper
    (quantile alpha=0.9).
    """

    def __init__(self) -> None:
        self.model_ = None
        self.lower_model_ = None
        self.upper_model_ = None
        self._fitted = False
        self.fuel_effect_per_lap: float = 0.0

    def _prepare_features(self, df: pd.DataFrame):
        X = df[FEATURE_COLUMNS].copy()
        for c in CATEGORICAL_COLUMNS:
            X[c] = X[c].astype("category")
        y = df["lap_time"].astype(float).values
        return X, y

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

    def _make_row(self, ctx: LapContext, tyre_age: int, compound: str) -> pd.DataFrame:
        X = pd.DataFrame([self._row_dict(ctx, tyre_age, compound)])
        for c in CATEGORICAL_COLUMNS:
            cats = self._cat_categories_.get(c) if hasattr(self, "_cat_categories_") else None
            X[c] = pd.Categorical(X[c], categories=cats) if cats is not None else X[c].astype("category")
        return X

    def _prepare_batch(self, rows: list[tuple[LapContext, int, str]]) -> pd.DataFrame:
        """Build a single feature frame for many prediction requests.

        Casting categories once and predicting in a single LightGBM call is what
        makes batch throughput high enough for the simulator's tight loops.
        """
        X = pd.DataFrame([self._row_dict(ctx, age, compound) for ctx, age, compound in rows])
        for c in CATEGORICAL_COLUMNS:
            cats = self._cat_categories_.get(c) if hasattr(self, "_cat_categories_") else None
            X[c] = pd.Categorical(X[c], categories=cats) if cats is not None else X[c].astype("category")
        return X

    def predict_batch(
        self, rows: list[tuple[LapContext, int, str]]
    ) -> np.ndarray:
        """Predict mean lap time for many (context, tyre_age, compound) requests.

        One LightGBM predict call over a single feature frame, so it is far
        faster than calling :meth:`predict` in a Python loop.
        """
        if not self._fitted:
            raise ValueError("Model must be fitted before prediction.")
        X = self._prepare_batch(rows)
        return self.model_.predict(X)

    def fit(self, df: pd.DataFrame, seed: int | None = None) -> "LightGBMModel":
        """Fit LightGBM models with monotone constraint on tyre_age (index 0).

        `seed` fixes `random_state` on all three models so runs are
        deterministic given the same data (spec section 7).
        """
        X, y = self._prepare_features(df)
        cat_idx = [FEATURE_COLUMNS.index(c) for c in CATEGORICAL_COLUMNS]
        mono = "1," + ",".join("0" for _ in range(1, len(FEATURE_COLUMNS)))
        # tyre_age (index 0) monotonically increasing; all other features unconstrained

        common = dict(
            verbose=-1,
            n_estimators=200,
            learning_rate=0.05,
            monotone_constraints=mono,
        )
        if seed is not None:
            common["random_state"] = seed

        self.model_ = lgb.LGBMRegressor(objective="regression", **common)
        self.model_.fit(X, y, categorical_feature=cat_idx)

        quantile_common = {k: v for k, v in common.items() if k != "monotone_constraints"}
        self.lower_model_ = lgb.LGBMRegressor(objective="quantile", alpha=0.1, **quantile_common)
        self.lower_model_.fit(X, y, categorical_feature=cat_idx)

        self.upper_model_ = lgb.LGBMRegressor(objective="quantile", alpha=0.9, **quantile_common)
        self.upper_model_.fit(X, y, categorical_feature=cat_idx)

        # Remember training categories so prediction rows use identical
        # categorical metadata (LightGBM requires train/predict to match).
        self._cat_categories_ = {c: list(X[c].cat.categories) for c in CATEGORICAL_COLUMNS}

        self._fitted = True
        return self

    def _predict_with(self, model, ctx: LapContext, tyre_age: int, compound: str) -> float:
        X = self._make_row(ctx, tyre_age, compound)
        return float(model.predict(X)[0])

    def predict(self, ctx: LapContext, tyre_age: int, compound: str) -> float:
        """Predict lap time at tyre age for the given context and compound."""
        if not self._fitted:
            raise ValueError("Model must be fitted before prediction.")
        return self._predict_with(self.model_, ctx, tyre_age, compound)

    def degradation_curve(
        self, ctx: LapContext, compound: str, ages: list[int]
    ) -> Curve:
        """Return a degradation curve over a range of tyre ages.

        mean: predicted lap time at each age.
        lower/upper: quantile regression bounds (alpha=0.1 / 0.9).
        """
        means = []
        lowers = []
        uppers = []
        for age in ages:
            means.append(self._predict_with(self.model_, ctx, age, compound))
            lowers.append(self._predict_with(self.lower_model_, ctx, age, compound))
            uppers.append(self._predict_with(self.upper_model_, ctx, age, compound))
        return Curve(
            compound=compound,
            ages=list(ages),
            mean=means,
            lower=lowers,
            upper=uppers,
        )
