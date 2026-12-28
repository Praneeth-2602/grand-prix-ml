"""M2: pit stop module tests (spec sections 4.2, 10)."""

from f1_strategy.modules.pit import pit_loss, pit_rejoin_position


def test_pit_loss_is_positive():
    assert pit_loss(circuit="Monaco", stop_duration=2.5) > 0.0


def test_pit_rejoin_drops_back():
    # Time lost implies rejoining behind the original position.
    assert pit_rejoin_position(position=3, time_lost=25.0, avg_lap=90.0) > 3


def test_pit_rejoin_no_loss_keeps_position():
    assert pit_rejoin_position(position=3, time_lost=0.0, avg_lap=90.0) == 3
