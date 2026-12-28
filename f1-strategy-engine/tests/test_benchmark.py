"""M6: throughput regression benchmark (spec section 6).

Asserts the simulator core sustains at least 1000 full-race single-driver
simulations per second so performance regressions are caught in CI.
"""

import time

from f1_strategy.api_types import RaceState, SimConfig, Strategy
from f1_strategy.core.simulator import simulate


class FakeTyre:
    fuel_effect_per_lap = 0.05
    model_version = "benchmark-tyre-v1"

    def expected_lap_time(self, ctx, age, compound):
        from types import SimpleNamespace

        return SimpleNamespace(
            mean=90.0 + 0.1 * age,
            lower=90.0,
            upper=90.0,
            model_version=self.model_version,
        )


def test_throughput_at_least_1000_sims_per_second():
    state = RaceState(
        session_key=1,
        lap=1,
        total_laps=30,
        drivers=["VER"],
        positions={"VER": 1},
        gaps={"VER": 0.0},
        compounds={"VER": "SOFT"},
        tyre_age={"VER": 1},
        stint_start_lap={"VER": 1},
    )
    strat = Strategy(pit_laps=[15], compounds=("SOFT", "HARD"))
    tyre = FakeTyre()
    cfg = SimConfig(seed=1, n_simulations=1200, noise_scale=0.0)

    start = time.perf_counter()
    simulate(state, [strat], n=1200, seed=1, config=cfg, tyre=tyre)
    elapsed = time.perf_counter() - start

    assert elapsed > 0
    assert 1200 / elapsed >= 1000.0, f"only {1200 / elapsed:,.0f} sims/sec"
