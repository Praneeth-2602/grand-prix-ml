"""M2: traffic module tests (spec sections 4.1, 10)."""

from f1_strategy.modules.traffic import traffic_penalty_simple


def test_traffic_simple_threshold_holds_up_slower_car():
    # Chaser is slower than the leader -> held up, penalty > 0.
    assert traffic_penalty_simple(faster_by=-2.0, margin=1.0) > 0.0


def test_traffic_simple_threshold_no_penalty_when_faster_enough():
    # Chaser is faster by more than the margin -> passes, no penalty.
    assert traffic_penalty_simple(faster_by=3.0, margin=1.0) == 0.0


def test_traffic_simple_threshold_margin_boundary():
    # Exactly at the margin -> borderline pass, no penalty.
    assert traffic_penalty_simple(faster_by=1.0, margin=1.0) == 0.0
