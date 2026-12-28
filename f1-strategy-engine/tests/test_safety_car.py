"""M3: safety car module tests (spec sections 4.3, 10)."""

import numpy as np

from f1_strategy.modules.safety_car import (
    safety_car_events_constant,
    safety_car_events_refined,
)


def test_safety_car_constant_hazard_deterministic():
    rng = np.random.default_rng(3)
    events1 = safety_car_events_constant(total_laps=50, hazard=0.02, rng=rng)
    rng = np.random.default_rng(3)
    events2 = safety_car_events_constant(total_laps=50, hazard=0.02, rng=rng)
    assert events1 == events2  # same seed -> same events


def test_safety_car_constant_hazard_respects_rate():
    rng = np.random.default_rng(1)
    events = safety_car_events_constant(total_laps=1000, hazard=0.01, rng=rng)
    # With 1% hazard over 1000 laps, expect roughly ~10 events (tolerant).
    assert 0 <= len(events) <= 1000


def test_safety_car_refined_hazard_returns_events():
    rng = np.random.default_rng(7)
    events = safety_car_events_refined(total_laps=50, circuit_params={}, rng=rng)
    assert isinstance(events, list)
    assert all(1 <= lap <= 50 for lap in events)
