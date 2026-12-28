"""Safety car / VSC module (spec section 4.3).

Swappable: constant hazard and refined hazard. Under a safety car the field
bunches, lap times slow, and pit loss is reduced. All hazard assumptions are
exposed so they can be reported in result metadata.
"""

from __future__ import annotations

# Multiplicative factors applied while a safety car is out.
SC_LAP_TIME_FACTOR = 1.25  # laps are ~25% slower under a safety car
SC_PIT_LOSS_FACTOR = 0.50  # pit loss is halved under a safety car


def safety_car_events_constant(total_laps: int, hazard: float, rng) -> list[int]:
    """Sample safety-car laps from a constant per-lap hazard."""
    events: list[int] = []
    for lap in range(1, total_laps + 1):
        if float(rng.random()) < hazard:
            events.append(lap)
    return events


def safety_car_events_refined(total_laps: int, circuit_params: dict, rng) -> list[int]:
    """Sample safety-car laps from a refined, lap-varying hazard.

    The hazard is modulated by circuit parameters (e.g. baseline rate and a
    circuit-specific safety-car propensity) and by where the lap falls in the
    race. Still pure given ``(total_laps, circuit_params, rng)``.
    """
    base_hazard = float(circuit_params.get("base_hazard", 0.02))
    sc_factor = float(circuit_params.get("sc_factor", 1.0))
    events: list[int] = []
    for lap in range(1, total_laps + 1):
        # Slightly elevated hazard toward the middle/end of the race.
        lap_factor = 1.0 + 0.5 * abs(lap - total_laps / 2) / max(total_laps / 2, 1.0)
        hazard = base_hazard * sc_factor * lap_factor
        if float(rng.random()) < hazard:
            events.append(lap)
    return events


def under_safety_car(lap: int, events: list[int]) -> bool:
    return lap in events


def lap_time_factor_under_sc() -> float:
    return SC_LAP_TIME_FACTOR


def pit_loss_factor_under_sc() -> float:
    return SC_PIT_LOSS_FACTOR
