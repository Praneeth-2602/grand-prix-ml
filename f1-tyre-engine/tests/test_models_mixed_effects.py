"""Tests for MixedEffectsModel (M3).

Mixed-effects regression with random intercepts for driver, fixed effects
for tyre_age (degradation slope), compound, and circuit. Built on
statsmodels MixedLM.
"""

import pandas as pd

from f1_tyre.api_types import LapContext, Curve
from f1_tyre.models.mixed_effects import MixedEffectsModel


def test_mixed_effects_fit_and_predict():
    df = pd.DataFrame(
        [
            {"lap_time": 90.0, "tyre_age": 1, "compound": "SOFT", "circuit": "Abu Dhabi", "driver": "VER", "team": "Red Bull", "year": 2025},
            {"lap_time": 90.5, "tyre_age": 2, "compound": "SOFT", "circuit": "Abu Dhabi", "driver": "VER", "team": "Red Bull", "year": 2025},
            {"lap_time": 91.0, "tyre_age": 3, "compound": "SOFT", "circuit": "Abu Dhabi", "driver": "VER", "team": "Red Bull", "year": 2025},
            {"lap_time": 100.0, "tyre_age": 1, "compound": "SOFT", "circuit": "Abu Dhabi", "driver": "NOR", "team": "McLaren", "year": 2025},
            {"lap_time": 100.5, "tyre_age": 2, "compound": "SOFT", "circuit": "Abu Dhabi", "driver": "NOR", "team": "McLaren", "year": 2025},
        ]
    )
    model = MixedEffectsModel()
    model.fit(df)
    ctx = LapContext(circuit="Abu Dhabi", year=2025, driver="VER", team="Red Bull")
    pred = model.predict(ctx, tyre_age=5, compound="SOFT")
    assert isinstance(pred, float)
    assert pred > 0


def test_degradation_curve_returns_curve():
    df = pd.DataFrame(
        [
            {"lap_time": 90.0, "tyre_age": 1, "compound": "SOFT", "circuit": "Abu Dhabi", "driver": "VER", "team": "Red Bull", "year": 2025},
            {"lap_time": 90.5, "tyre_age": 2, "compound": "SOFT", "circuit": "Abu Dhabi", "driver": "VER", "team": "Red Bull", "year": 2025},
            {"lap_time": 91.0, "tyre_age": 3, "compound": "SOFT", "circuit": "Abu Dhabi", "driver": "VER", "team": "Red Bull", "year": 2025},
            {"lap_time": 100.0, "tyre_age": 1, "compound": "SOFT", "circuit": "Abu Dhabi", "driver": "NOR", "team": "McLaren", "year": 2025},
            {"lap_time": 100.5, "tyre_age": 2, "compound": "SOFT", "circuit": "Abu Dhabi", "driver": "NOR", "team": "McLaren", "year": 2025},
        ]
    )
    model = MixedEffectsModel()
    model.fit(df)
    ctx = LapContext(circuit="Abu Dhabi", year=2025, driver="VER", team="Red Bull")
    curve = model.degradation_curve(ctx, "SOFT", [1, 2, 3, 4, 5])
    assert curve.compound == "SOFT"
    assert curve.ages == [1, 2, 3, 4, 5]
    assert len(curve.mean) == len(curve.ages)
    assert len(curve.lower) == len(curve.ages)
    assert len(curve.upper) == len(curve.ages)
    assert all(l < m < u for l, m, u in zip(curve.lower, curve.mean, curve.upper))
