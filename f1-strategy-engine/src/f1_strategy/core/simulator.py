"""M1/M2/M3 simulator core: pure, deterministic lap-by-lap race simulation.

The core is isolated so it can be rewritten in Rust without changing the
public interface. Everything is pure given
``(state, strategies, n, seed, config, tyre)`` — no hidden global state.
"""

from __future__ import annotations

from typing import Any

import numpy as np

from ..api_types import RaceState, SimConfig, SimulationResult, Strategy
from ..modules.safety_car import (
    SC_LAP_TIME_FACTOR,
    SC_PIT_LOSS_FACTOR,
    safety_car_events_constant,
    safety_car_events_refined,
)
from ..modules.traffic import traffic_penalty_simple

SIMULATOR_VERSION = "0.1.0"
TRAFFIC_ZONE = 1.0  # seconds within which a car is considered "in traffic"


def _prediction_mean(pred: Any) -> float:
    """Extract the mean lap time from a tyre-model prediction."""
    return float(getattr(pred, "mean", pred))


def _pit_loss() -> float:
    """Fixed pit-stop time loss in seconds (refined with circuit data in M2)."""
    return 22.0


def _sample_sc_events(total_laps: int, config: SimConfig, rng) -> set[int]:
    """Return the set of laps run under a safety car for one simulation."""
    if config.safety_car_hazard <= 0.0:
        return set()
    if config.safety_car_model == "refined":
        events = safety_car_events_refined(total_laps, {}, rng)
    else:
        events = safety_car_events_constant(total_laps, config.safety_car_hazard, rng)
    # An safety-car period lasts a few laps; expand each event lap into a window.
    sc_laps: set[int] = set()
    for ev in events:
        for off in range(4):
            lap = ev + off
            if 1 <= lap <= total_laps:
                sc_laps.add(lap)
    return sc_laps


def simulate(
    state: RaceState,
    strategies: list[Strategy],
    n: int,
    seed: int,
    config: SimConfig,
    tyre: Any,
    target_driver: str | None = None,
) -> SimulationResult:
    """Run ``n`` full-field simulations.

    Lap time = base_pace + tyre_effect(compound, age) + fuel_effect(laps_remaining)
    + traffic_penalty + noise. Cars pit at ``strategy.pit_laps``, switching
    compound and resetting tyre age, then rejoin at the position implied by
    the time lost (modelled as a time penalty added at the stop). Under a
    safety car laps slow, pit loss is halved, and the field bunches.

    When ``target_driver`` is set, that driver runs ``strategies[0]`` (the
    candidate strategy) while every rival runs a default no-pit baseline
    (stay out on their starting compound), so changing the candidate's stops
    actually moves the target's finishing odds. When ``target_driver`` is
    None, every driver runs ``strategies[0]`` (the historic behaviour).
    """
    drivers = list(state.drivers) or ["CAR"]
    total_laps = int(state.total_laps)

    candidate = strategies[0] if strategies else Strategy(pit_laps=[], compounds=["SOFT"])
    if target_driver is None:
        per_driver = {d: candidate for d in drivers}
    else:
        baseline = Strategy(pit_laps=[], compounds=["SOFT"])
        per_driver = {d: (candidate if d == target_driver else baseline) for d in drivers}

    strategy = candidate
    driver_pit_laps = {d: {int(p) for p in per_driver[d].pit_laps} for d in drivers}
    driver_compounds = {d: list(per_driver[d].compounds) or ["SOFT"] for d in drivers}

    rng = np.random.default_rng(seed)
    sim_totals: dict[str, list[float]] = {d: [] for d in drivers}
    sim_retired: dict[str, list[bool]] = {d: [] for d in drivers}
    sim_retirement_lap: dict[str, list[int | None]] = {d: [] for d in drivers}

    for _sim in range(n):
        sc_laps = _sample_sc_events(total_laps, config, rng)
        under_sc = lambda lap, _sc_laps=sc_laps: lap in _sc_laps

        cur_total = {d: 0.0 for d in drivers}
        cur_age = {d: int(state.tyre_age.get(d, 1)) for d in drivers}
        cur_comp = {d: state.compounds.get(d, driver_compounds[d][0]) for d in drivers}
        cur_pit = {d: 0 for d in drivers}
        prev_pace = {d: 90.0 for d in drivers}
        retired = {d: False for d in drivers}
        retirement_lap: dict[str, int | None] = {d: None for d in drivers}

        for lap in range(1, total_laps + 1):
            sc = under_sc(lap)
            sc_lap_factor = SC_LAP_TIME_FACTOR if sc else 1.0
            sc_pit_factor = SC_PIT_LOSS_FACTOR if sc else 1.0

            raw = {}
            for d in drivers:
                if retired[d]:
                    continue
                if (
                    config.retirement_probability > 0.0
                    and rng.random() < config.retirement_probability
                ):
                    retired[d] = True
                    retirement_lap[d] = lap
                    continue
                if lap in driver_pit_laps[d] and cur_pit[d] < len(driver_compounds[d]) - 1:
                    cur_pit[d] += 1
                    cur_comp[d] = driver_compounds[d][cur_pit[d]]
                    cur_age[d] = 1
                    cur_total[d] += _pit_loss() * sc_pit_factor
                laps_remaining = total_laps - lap + 1
                pred = tyre.expected_lap_time(None, cur_age[d], cur_comp[d])
                raw[d] = (
                    _prediction_mean(pred) + tyre.fuel_effect_per_lap * laps_remaining
                ) * sc_lap_factor
                cur_age[d] += 1

            # Traffic: cars in position order. Under a safety car the field
            # bunches, so every non-leader is treated as in the traffic zone.
            order = [d for d in drivers if not retired[d]]
            order.sort(key=lambda d: state.positions.get(d, 999))
            for i, d in enumerate(order):
                if i == 0:
                    continue
                ahead = order[i - 1]
                gap = 0.0 if sc else float(state.gaps.get(d, 99.0))
                if gap < TRAFFIC_ZONE:
                    faster_by = prev_pace[ahead] - prev_pace[d]
                    cur_total[d] += traffic_penalty_simple(faster_by, margin=1.0)

            for d in drivers:
                if retired[d]:
                    continue
                cur_total[d] += raw[d] + float(rng.normal(0.0, config.noise_scale))
                prev_pace[d] = raw[d]

        for d in drivers:
            sim_totals[d].append(cur_total[d])
            sim_retired[d].append(retired[d])
            sim_retirement_lap[d].append(retirement_lap[d])

    expected_position = {d: 0.0 for d in drivers}
    finishing_distribution: dict[str, dict[int, float]] = {d: {} for d in drivers}
    podium_probability = {d: 0.0 for d in drivers}
    points_probability = {d: 0.0 for d in drivers}
    percentiles: dict[str, dict[str, float]] = {d: {} for d in drivers}

    for _sim in range(n):
        active = [d for d in drivers if not sim_retired[d][_sim]]
        retired_cars = [d for d in drivers if sim_retired[d][_sim]]
        active_sorted = sorted(active, key=lambda d: sim_totals[d][_sim])
        retired_sorted = sorted(
            retired_cars,
            key=lambda d: sim_retirement_lap[d][_sim] or 0,
            reverse=True,
        )
        order = active_sorted + retired_sorted
        for pos, d in enumerate(order, start=1):
            expected_position[d] += pos / n
            finishing_distribution[d][pos] = (
                finishing_distribution[d].get(pos, 0.0) + 1.0 / n
            )
            if pos <= 3:
                podium_probability[d] += 1.0 / n
            if pos <= 10:
                points_probability[d] += 1.0 / n

    for d in drivers:
        totals_d = sim_totals[d]
        percentiles[d] = {
            "p10": float(np.percentile(totals_d, 10)),
            "p90": float(np.percentile(totals_d, 90)),
        }

    breakdown = {
        d: {
            "tyre": float(np.mean(sim_totals[d])),
            "traffic": 0.0,
            "pit_loss": 0.0,
            "safety_car": 0.0,
        }
        for d in drivers
    }

    return SimulationResult(
        strategy=strategy,
        finishing_distribution=finishing_distribution,
        expected_position=expected_position,
        podium_probability=podium_probability,
        points_probability=points_probability,
        percentiles=percentiles,
        time_breakdown=breakdown,
        simulator_version=SIMULATOR_VERSION,
        tyre_model_version=getattr(tyre, "model_version", None),
        data_version=None,
        seed=seed,
    )
