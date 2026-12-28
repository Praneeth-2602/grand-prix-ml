"""M4: strategy search with common random numbers (spec sections 5, 10)."""

from types import SimpleNamespace

from f1_strategy.api_types import RaceState, SimConfig, StrategySpace
from f1_strategy.strategy.search import search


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


def _state(total_laps=30):
    return RaceState(
        session_key=1,
        lap=1,
        total_laps=total_laps,
        drivers=["VER"],
        positions={"VER": 1},
        gaps={"VER": 0.0},
        compounds={"VER": "SOFT"},
        tyre_age={"VER": 1},
        stint_start_lap={"VER": 1},
    )


def test_search_common_random_numbers_fair_comparison():
    state = _state()
    # Two candidate strategies: pit at lap 10 vs pit at lap 20.
    space = StrategySpace(pit_laps=[10, 20], compounds=[("SOFT", "HARD")])
    tyre = FakeTyre()
    ranked = search(
        state,
        "VER",
        space,
        n=50,
        seed=5,
        config=SimConfig(seed=5, n_simulations=50, noise_scale=0.0),
        tyre=tyre,
    )
    assert len(ranked) == 2
    # CRN: every candidate is evaluated with the same seed.
    assert all(r.seed == 5 for r in ranked)
    # Best expected position first.
    assert ranked[0].expected_position <= ranked[1].expected_position
