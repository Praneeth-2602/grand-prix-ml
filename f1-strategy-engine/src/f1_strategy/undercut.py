"""Undercut estimator (spec section 6).

For a chaser/target car pair, simulates the chaser pitting *now* versus waiting
*k* laps (the target's timing) and reports the probability the chaser emerges
ahead once both have stopped, plus the fresh-tyre advantage, pit loss and
per-lap gain on new tyres.
"""

from __future__ import annotations

from typing import Any

from .api_types import RaceState, SimConfig, Strategy, UndercutResult
from .core.simulator import simulate
from .modules.pit import pit_loss

PIT_STOP_DURATION = 2.5  # seconds, stationary stop time


def undercut(
    state: RaceState,
    chaser: str,
    target: str,
    wait_laps: list[int],
    n: int,
    seed: int,
    config: SimConfig,
    tyre: Any,
) -> UndercutResult:
    """Estimate the undercut probability for ``chaser`` vs ``target``.

    For each wait lap ``k`` in ``wait_laps``, simulates the race twice with
    common random numbers: once where all cars pit at lap 1 (chaser undercuts
    early) and once where all cars pit at lap ``1 + k`` (target's timing). The
    chaser is counted as ahead when pitting early yields a better expected
    position than pitting late.

    Returns an :class:`UndercutResult` with the probability the chaser emerges
    ahead, the fresh-tyre advantage per lap, the pit loss, the per-lap gain,
    and the seed used.
    """
    if not wait_laps:
        raise ValueError("wait_laps must be non-empty")

    circuit = getattr(state, "circuit", None) or "default"
    pit_loss_val = pit_loss(circuit, stop_duration=PIT_STOP_DURATION)

    # Fresh-tyre advantage: how many seconds per lap fresher tyres gain.
    chaser_age = int(state.tyre_age.get(chaser, 1))
    chaser_comp = state.compounds.get(chaser, "SOFT")
    pred_new = tyre.expected_lap_time(None, 1, chaser_comp)
    pred_old = tyre.expected_lap_time(None, max(chaser_age, 1), chaser_comp)
    fresh_tyre_advantage = max(
        0.0,
        float(
            getattr(pred_old, "mean", pred_old) - getattr(pred_new, "mean", pred_new)
        ),
    )
    per_lap_gain = fresh_tyre_advantage

    chaser_ahead_count = 0
    for k in wait_laps:
        # Chaser undercuts: everyone pits at lap 1 (fresh tyres now).
        early_strat = Strategy(pit_laps=[1], compounds=("SOFT", "HARD"))
        result_early = simulate(
            state, [early_strat], n=n, seed=seed + int(k), config=config, tyre=tyre
        )

        # No undercut: everyone pits at lap 1 + k (target's timing).
        late_strat = Strategy(pit_laps=[1 + int(k)], compounds=("SOFT", "HARD"))
        result_late = simulate(
            state, [late_strat], n=n, seed=seed + int(k), config=config, tyre=tyre
        )

        chaser_early = float(result_early.expected_position[chaser])
        chaser_late = float(result_late.expected_position[chaser])
        if chaser_early < chaser_late:
            chaser_ahead_count += 1

    probability_chaser_ahead = chaser_ahead_count / len(wait_laps)

    return UndercutResult(
        chaser=chaser,
        target=target,
        probability_chaser_ahead=float(probability_chaser_ahead),
        fresh_tyre_advantage=float(fresh_tyre_advantage),
        pit_loss=float(pit_loss_val),
        per_lap_gain=float(per_lap_gain),
        wait_laps=[int(k) for k in wait_laps],
        seed=int(seed),
    )
