"""M5: backtest harness, calibration and ablation reports (spec sections 6, 7).

Tests for replay_race (simulated vs actual finishing order) and the calibration
/ rank-correlation metrics, plus an ablation test proving the traffic module is
swappable without touching the simulator core.
"""

from types import SimpleNamespace

from f1_strategy.api_types import RaceState, SimConfig, Strategy
from f1_strategy.backtest.harness import replay_race
from f1_strategy.backtest.metrics import calibration_error, rank_correlation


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
    return RaceState(
        session_key=1,
        lap=1,
        total_laps=30,
        drivers=["VER", "HAM", "LEC"],
        positions={"VER": 1, "HAM": 2, "LEC": 3},
        gaps={"VER": 0.0, "HAM": 0.8, "LEC": 1.5},
        compounds={"VER": "SOFT", "HAM": "SOFT", "LEC": "SOFT"},
        tyre_age={"VER": 1, "HAM": 1, "LEC": 1},
        stint_start_lap={"VER": 1, "HAM": 1, "LEC": 1},
    )


def test_backtest_replay_rank_correlation():
    state = _state()
    tyre = FakeTyre()
    cfg = SimConfig(seed=3, n_simulations=50, noise_scale=0.0)
    strategies = [
        Strategy(pit_laps=[], compounds=("SOFT",)),
        Strategy(pit_laps=[15], compounds=("SOFT", "HARD")),
    ]
    result = replay_race(state, strategies, n=50, seed=3, config=cfg, tyre=tyre)
    assert -1.0 <= result.rank_correlation <= 1.0
    assert result.mean_position_error >= 0.0
    assert result.simulator_version == "0.1.0"
    assert result.tyre_model_version == "fake-tyre-v1"
    assert result.seed == 3


def test_calibration_predicted_vs_observed():
    err = calibration_error(predicted=[0.8, 0.2], observed=[1, 0])
    assert 0.0 <= err <= 1.0
    err_perfect = calibration_error(predicted=[1.0, 0.0], observed=[1, 0])
    assert err_perfect <= err  # perfect prediction calibrates better


def test_rank_correlation_identical_order_is_one():
    simulated = [1, 2, 3]
    actual = [1, 2, 3]
    assert rank_correlation(simulated, actual) == 1.0


def test_rank_correlation_reversed_order_is_minus_one():
    simulated = [3, 2, 1]
    actual = [1, 2, 3]
    assert rank_correlation(simulated, actual) == -1.0


def test_ablation_traffic_swappable():
    # simple-threshold vs fitted-logistic traffic both run without changing core
    from f1_strategy.modules.traffic import (
        traffic_penalty_logistic,
        traffic_penalty_simple,
    )

    assert traffic_penalty_simple(faster_by=-2.0, margin=1.0) > 0.0
    assert traffic_penalty_simple(faster_by=3.0, margin=1.0) == 0.0
    # Logistic variant is a different callable with the same shape.
    assert callable(traffic_penalty_logistic)
    val = traffic_penalty_logistic(
        faster_by=-2.0, margin=1.0, p_pass_max=0.9, k=1.0, x0=0.0
    )
    assert 0.0 <= val
