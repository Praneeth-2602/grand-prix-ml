"""M1: single-car simulator core, no traffic (spec section 11).

Hand-checkable scenarios: identical seed => identical result, and a
zero-noise run reproduces a manually computed lap-time total.
"""

from types import SimpleNamespace

from pytest import approx

from f1_strategy.api_types import RaceState, SimConfig, Strategy
from f1_strategy.core.simulator import simulate


class FakeTyre:
    """Stand-in for ``f1_tyre.TyreModel``: mean lap time + fuel effect per lap."""

    fuel_effect_per_lap = 0.05
    model_version = "fake-tyre-v1"

    def expected_lap_time(self, ctx, age, compound):
        return SimpleNamespace(
            mean=90.0 + 0.1 * age,
            lower=90.0,
            upper=90.0,
            model_version=self.model_version,
        )


def _state(total_laps: int = 3) -> RaceState:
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


def test_single_car_identical_seed_gives_identical_result():
    state = _state()
    strat = Strategy(pit_laps=[5], compounds=("SOFT", "HARD"))
    tyre = FakeTyre()
    cfg = SimConfig(seed=7, n_simulations=1, noise_scale=0.0)
    r1 = simulate(state, [strat], n=1, seed=7, config=cfg, tyre=tyre)
    r2 = simulate(state, [strat], n=1, seed=7, config=cfg, tyre=tyre)
    assert r1.expected_position == r2.expected_position
    assert r1.seed == 7
    assert r1.simulator_version == "0.1.0"
    assert r1.tyre_model_version == "fake-tyre-v1"


def test_single_car_no_noise_hand_checkable():
    state = _state(total_laps=3)
    strat = Strategy(pit_laps=[], compounds=("SOFT",))
    tyre = FakeTyre()
    cfg = SimConfig(seed=1, n_simulations=1, noise_scale=0.0)
    result = simulate(state, [strat], n=1, seed=1, config=cfg, tyre=tyre)
    # 3 laps, ages 1,2,3 -> base 90.1, 90.2, 90.3 ; fuel 0.05 * laps_remaining (3,2,1)
    # lap times: 90.25, 90.30, 90.35 -> total 270.9 ; single car -> position 1
    expected = 90.25 + 90.30 + 90.35
    assert abs(result.time_breakdown["VER"]["tyre"] - expected) < 1e-6
    assert abs(result.expected_position["VER"] - 1.0) < 1e-9


def test_full_field_deterministic_and_valid_positions():
    state = RaceState(
        session_key=1,
        lap=1,
        total_laps=6,
        drivers=["A", "B", "C"],
        positions={"A": 1, "B": 2, "C": 3},
        gaps={"A": 0.0, "B": 0.8, "C": 0.5},
        compounds={"A": "SOFT", "B": "SOFT", "C": "SOFT"},
        tyre_age={"A": 1, "B": 1, "C": 1},
        stint_start_lap={"A": 1, "B": 1, "C": 1},
    )
    strat = Strategy(pit_laps=[3], compounds=("SOFT", "HARD"))
    tyre = FakeTyre()
    cfg = SimConfig(seed=5, n_simulations=1, noise_scale=0.0)
    r1 = simulate(state, [strat], n=1, seed=5, config=cfg, tyre=tyre)
    r2 = simulate(state, [strat], n=1, seed=5, config=cfg, tyre=tyre)
    assert r1.expected_position == r2.expected_position
    assert set(r1.expected_position.values()) == {1.0, 2.0, 3.0}
    assert set(r1.finishing_distribution.keys()) == {"A", "B", "C"}


def test_safety_car_and_monte_carlo_summaries():
    state = RaceState(
        session_key=1,
        lap=1,
        total_laps=6,
        drivers=["A", "B", "C"],
        positions={"A": 1, "B": 2, "C": 3},
        gaps={"A": 0.0, "B": 0.5, "C": 0.5},
        compounds={"A": "SOFT", "B": "SOFT", "C": "SOFT"},
        tyre_age={"A": 1, "B": 1, "C": 1},
        stint_start_lap={"A": 1, "B": 1, "C": 1},
    )
    strat = Strategy(pit_laps=[], compounds=("SOFT",))
    tyre = FakeTyre()
    cfg = SimConfig(seed=11, n_simulations=100, noise_scale=0.3, safety_car_hazard=0.3)
    result = simulate(state, [strat], n=100, seed=11, config=cfg, tyre=tyre)
    result2 = simulate(state, [strat], n=100, seed=11, config=cfg, tyre=tyre)
    assert result.expected_position == result2.expected_position  # deterministic
    for d in ("A", "B", "C"):
        assert 0.0 <= result.podium_probability[d] <= 1.0 + 1e-9
        assert abs(sum(result.finishing_distribution[d].values()) - 1.0) < 1e-6
        assert "p10" in result.percentiles[d] and "p90" in result.percentiles[d]
        assert result.percentiles[d]["p10"] <= result.percentiles[d]["p90"]


def test_retirements_off_by_default():
    state = RaceState(
        session_key=1,
        lap=1,
        total_laps=6,
        drivers=["A", "B", "C"],
        positions={"A": 1, "B": 2, "C": 3},
        gaps={"A": 0.0, "B": 0.8, "C": 0.5},
        compounds={"A": "SOFT", "B": "SOFT", "C": "SOFT"},
        tyre_age={"A": 1, "B": 1, "C": 1},
        stint_start_lap={"A": 1, "B": 1, "C": 1},
    )
    strat = Strategy(pit_laps=[], compounds=("SOFT",))
    tyre = FakeTyre()
    cfg = SimConfig(seed=5, n_simulations=10, noise_scale=0.0)
    assert cfg.retirement_probability == 0.0
    result = simulate(state, [strat], n=10, seed=5, config=cfg, tyre=tyre)
    # No retirements: all cars finish, positions span 1..3
    assert set(result.expected_position.keys()) == {"A", "B", "C"}
    positions = sorted(result.expected_position.values())
    assert positions == [approx(1.0), approx(2.0), approx(3.0)]


def test_retirement_probability_retires_all_cars():
    state = RaceState(
        session_key=1,
        lap=1,
        total_laps=6,
        drivers=["A", "B", "C"],
        positions={"A": 1, "B": 2, "C": 3},
        gaps={"A": 0.0, "B": 0.8, "C": 0.5},
        compounds={"A": "SOFT", "B": "SOFT", "C": "SOFT"},
        tyre_age={"A": 1, "B": 1, "C": 1},
        stint_start_lap={"A": 1, "B": 1, "C": 1},
    )
    strat = Strategy(pit_laps=[], compounds=("SOFT",))
    tyre = FakeTyre()
    cfg = SimConfig(
        seed=1, n_simulations=5, noise_scale=0.0, retirement_probability=1.0
    )
    result = simulate(state, [strat], n=5, seed=1, config=cfg, tyre=tyre)
    # p=1.0: every car retires on lap 1; simulator completes without error
    assert set(result.expected_position.keys()) == {"A", "B", "C"}
    positions = sorted(result.expected_position.values())
    assert positions == [approx(1.0), approx(2.0), approx(3.0)]


def test_target_driver_runs_candidate_while_rivals_stay_on_baseline():
    state = RaceState(
        session_key=1,
        lap=1,
        total_laps=6,
        drivers=["A", "B", "C"],
        positions={"A": 1, "B": 2, "C": 3},
        gaps={"A": 0.0, "B": 0.8, "C": 0.5},
        compounds={"A": "SOFT", "B": "SOFT", "C": "SOFT"},
        tyre_age={"A": 1, "B": 1, "C": 1},
        stint_start_lap={"A": 1, "B": 1, "C": 1},
    )
    tyre = FakeTyre()
    cfg = SimConfig(seed=5, n_simulations=1, noise_scale=0.0)

    pit_strategy = Strategy(pit_laps=[3], compounds=("SOFT", "HARD"))
    no_pit_strategy = Strategy(pit_laps=[], compounds=("SOFT",))

    r_pit = simulate(
        state, [pit_strategy], n=1, seed=5, config=cfg, tyre=tyre, target_driver="A"
    )
    r_no_pit = simulate(
        state,
        [no_pit_strategy],
        n=1,
        seed=5,
        config=cfg,
        tyre=tyre,
        target_driver="A",
    )

    # The target driver's finishing odds move with its own candidate strategy.
    assert r_pit.expected_position["A"] != r_no_pit.expected_position["A"]
    # All drivers are still ranked 1..3 and every distribution sums to 1.
    for r in (r_pit, r_no_pit):
        assert sorted(r.expected_position.values()) == [approx(1.0), approx(2.0), approx(3.0)]
        for d in ("A", "B", "C"):
            assert abs(sum(r.finishing_distribution[d].values()) - 1.0) < 1e-6
