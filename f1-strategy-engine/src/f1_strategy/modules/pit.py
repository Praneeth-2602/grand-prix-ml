"""Pit stop module (spec section 4.2).

Pit loss equals circuit pit-lane time loss plus stop duration. After the stop
the car rejoins at the track position implied by the time lost.
"""

from __future__ import annotations

# Approximate pit-lane time loss (seconds) per circuit; refined from data by
# the platform. Values are placeholders pending real telemetry.
_PIT_LANE_LOSS = {
    "Monaco": 24.0,
    "default": 20.0,
}


def pit_loss(circuit: str, stop_duration: float) -> float:
    """Total time lost by a pit stop: pit-lane loss + stop duration."""
    base = _PIT_LANE_LOSS.get(circuit, _PIT_LANE_LOSS["default"])
    return base + stop_duration


def pit_rejoin_position(position: int, time_lost: float, avg_lap: float) -> float:
    """Track position after rejoin, dropped by the laps worth of time lost."""
    if time_lost <= 0.0 or avg_lap <= 0.0:
        return float(position)
    return position + time_lost / avg_lap
