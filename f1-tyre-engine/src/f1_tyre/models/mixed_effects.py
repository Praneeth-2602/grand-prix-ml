"""Mixed-effects model for tyre degradation (M3).

Mixed-effects regression with random intercepts for driver, fixed effects
for tyre_age (degradation slope), compound, and circuit. Built on
statsmodels MixedLM.
"""

from __future__ import annotations

import pandas as pd

import statsmodels.formula.api as smf

from ..api_types import LapContext


class MixedEffectsModel:
    """Mixed-effects regression for tyre degradation.

    Random intercept per driver (baseline pace differences), fixed effects
    for tyre_age (degradation slope), compound, and circuit.
    """

    def __init__(self) -> None:
        self.result_ = None
        self._fitted = False

    def fit(self, df: pd.DataFrame) -> "MixedEffectsModel":
        """Fit mixed-effects model: lap_time ~ tyre_age + compound + circuit,
        with a random intercept per driver."""
        model = smf.mixedlm(
            "lap_time ~ tyre_age + compound + circuit",
            data=df,
            groups=df["driver"],
        )
        self.result_ = model.fit()
        self._fitted = True
        return self

    def predict(self, ctx: LapContext, tyre_age: int, compound: str) -> float:
        """Predict lap time at tyre age for the given context and compound.

        Unseen drivers fall back to the population average (no random
        intercept adjustment). Unseen circuits/compounds fall back to the
        fixed-effects-only prediction.
        """
        if not self._fitted:
            raise ValueError("Model must be fitted before prediction.")
        new_data = pd.DataFrame(
            [{"tyre_age": tyre_age, "compound": compound, "circuit": ctx.circuit}]
        )
        try:
            pred = self.result_.predict(new_data)
            return float(pred.iloc[0])
        except Exception:
            # Fall back to fixed-effects-only prediction (population average).
            intercept = float(self.result_.fe_params["Intercept"])
            tyre_coef = float(self.result_.fe_params.get("tyre_age", 0.0))
            return intercept + tyre_coef * tyre_age

    def degradation_curve(
        self, ctx: LapContext, compound: str, ages: list[int]
    ):
        """Return a degradation curve over a range of tyre ages.

        mean: predicted lap time at each age.
        lower/upper: mean +/- 1.96 * residual standard error.
        """
        from ..api_types import Curve

        means = []
        lowers = []
        uppers = []
        for age in ages:
            mean = self.predict(ctx, age, compound)
            means.append(mean)
            se = float(getattr(self.result_, "scale", 1.0) ** 0.5)
            lowers.append(mean - 1.96 * se)
            uppers.append(mean + 1.96 * se)
        return Curve(
            compound=compound,
            ages=list(ages),
            mean=means,
            lower=lowers,
            upper=uppers,
        )
