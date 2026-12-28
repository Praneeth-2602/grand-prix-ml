"""M10: stored benchmark scenarios compared across releases (spec section 10).

Stored benchmark scenarios whose outputs are re-run and compared against the
committed baselines. Any change beyond the tolerance must be explained in the
changelog before the new baseline is committed.
"""

import json
from pathlib import Path
from types import SimpleNamespace

from f1_strategy.api_types import RaceState, SimConfig, Strategy
from f1_strategy.core.simulator import simulate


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


SCENARIOS_PATH = Path(__file__).with_name("benchmark_scenarios.json")


def _load_scenarios():
    with open(SCENARIOS_PATH) as f:
        data = json.load(f)
    return data["scenarios"], float(data.get("tolerance", 0.01))


def _state_from_dict(d: dict) -> RaceState:
    return RaceState(
        session_key=d["session_key"],
        lap=d["lap"],
        total_laps=d["total_laps"],
        drivers=list(d["drivers"]),
        positions={k: int(v) for k, v in d["positions"].items()},
        gaps={k: float(v) for k, v in d["gaps"].items()},
        compounds={k: str(v) for k, v in d["compounds"].items()},
        tyre_age={k: int(v) for k, v in d["tyre_age"].items()},
        stint_start_lap={k: int(v) for k, v in d["stint_start_lap"].items()},
    )


def test_benchmark_scenarios_match_stored_baselines():
    scenarios, tolerance = _load_scenarios()
    assert scenarios, "no benchmark scenarios stored"
    tyre = FakeTyre()
    for scen in scenarios:
        state = _state_from_dict(scen["state"])
        strategy = Strategy(
            pit_laps=list(scen["strategy"]["pit_laps"]),
            compounds=tuple(scen["strategy"]["compounds"]),
        )
        config = SimConfig(**scen["config"])
        result = simulate(
            state,
            [strategy],
            n=int(scen["n"]),
            seed=int(scen["seed"]),
            config=config,
            tyre=tyre,
        )
        expected = scen["expected"]
        for driver, expected_pos in expected["expected_position"].items():
            actual = result.expected_position[driver]
            assert abs(actual - expected_pos) <= tolerance, (
                f"{scen['name']}: {driver} expected_position "
                f"{actual} != {expected_pos} (tolerance {tolerance})"
            )
        for driver, expected_podium in expected["podium_probability"].items():
            actual = result.podium_probability[driver]
            assert abs(actual - expected_podium) <= tolerance, (
                f"{scen['name']}: {driver} podium_probability "
                f"{actual} != {expected_podium} (tolerance {tolerance})"
            )
