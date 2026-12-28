"""M6: undercut estimator (spec section 6).

Tests that ``undercut`` compares pitting the chaser now versus waiting *k* laps,
returns the probability the chaser emerges ahead, plus fresh-tyre advantage,
pit loss and per-lap gain.
"""

from types import SimpleNamespace

from f1_strategy.api_types import RaceState, SimConfig
from f1_strategy.undercut import undercut


class FakeTyre:
    fuel_effect_per_lap = 0.05
    model_version = "fake-tyre-v1"

    def expected_lap_time(self, ctx, age, compound):
        return SimpleNamespace(
            mean=90.0 + 0.1 * age,
            lower=90.0,
            upper=90.0,
            model_version=self.model_version,
        )


def _state():
    # Two-car race: VER behind HAM by 0.5s, both on SOFT age 10 (old tyres).
    return RaceState(
        session_key=1,
        lap=1,
        total_laps=30,
        drivers=["VER", "HAM"],
        positions={"VER": 2, "HAM": 1},
        gaps={"VER": 0.5, "HAM": 0.0},
        compounds={"VER": "SOFT", "HAM": "SOFT"},
        tyre_age={"VER": 10, "HAM": 10},
        stint_start_lap={"VER": 1, "HAM": 1},
    )


def test_undercut_returns_probability_and_drivers():
    state = _state()
    tyre = FakeTyre()
    result = undercut(
        state,
        "VER",
        "HAM",
        wait_laps=[2, 4, 6],
        n=200,
        seed=9,
        config=SimConfig(seed=9, n_simulations=200),
        tyre=tyre,
    )
    assert result.chaser == "VER"
    assert result.target == "HAM"
    assert 0.0 <= result.probability_chaser_ahead <= 1.0
    assert result.fresh_tyre_advantage >= 0.0
    assert result.pit_loss >= 0.0
    assert result.per_lap_gain >= 0.0
    assert result.seed == 9
    assert result.wait_laps == [2, 4, 6]
