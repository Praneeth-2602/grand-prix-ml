"""Backtest harness: replay strategies against actual race results (spec section 7).

``replay_race`` simulates each candidate strategy over ``n`` Monte Carlo runs,
derives a consensus simulated finishing order, and compares it to the actual
order from the race state. Returns a :class:`BacktestResult` carrying
rank correlation, mean position error, and full run metadata (simulator version,
tyre model version, data version, seed, config).
"""

from __future__ import annotations

from collections.abc import Sequence
from dataclasses import dataclass, field
from typing import Any

from ..api_types import RaceState, SimConfig, SimulationResult, Strategy
from ..core.simulator import simulate
from .metrics import mean_position_error, rank_correlation


@dataclass
class BacktestResult:
    """Outcome of replaying strategies against an actual race result."""

    session_key: int
    strategies: list[Strategy]
    results: list[SimulationResult] = field(default_factory=list)
    rank_correlation: float = 0.0
    mean_position_error: float = 0.0
    simulator_version: str = "0.1.0"
    tyre_model_version: str | None = None
    data_version: str | None = None
    seed: int = 42
    config: SimConfig = field(default_factory=SimConfig)


def replay_race(
    state: RaceState,
    strategies: Sequence[Strategy],
    n: int = 50,
    seed: int = 3,
    config: SimConfig | None = None,
    tyre: Any = None,
) -> BacktestResult:
    """Replay ``strategies`` against ``state`` and score vs the actual order.

    Each strategy is simulated independently. The consensus simulated position
    per driver is the mean expected position across strategies. That consensus
    is ranked (lower expected position = better rank) and compared to the
    actual positions from ``state.positions`` via Spearman rank correlation
    and mean absolute position error.
    """
    if config is None:
        config = SimConfig()
    if not strategies:
        raise ValueError("strategies must be non-empty")

    drivers = list(state.drivers)
    if not drivers:
        raise ValueError("state must list at least one driver")

    actual_positions = [
        int(state.positions.get(d, i + 1)) for i, d in enumerate(drivers)
    ]

    per_driver_expected: dict[str, list[float]] = {d: [] for d in drivers}
    results: list[SimulationResult] = []
    for strat in strategies:
        result = simulate(state, [strat], n=n, seed=seed, config=config, tyre=tyre)
        results.append(result)
        for d in drivers:
            per_driver_expected[d].append(float(result.expected_position[d]))

    # Consensus simulated position = mean expected position across strategies.
    consensus = {d: sum(vals) / len(vals) for d, vals in per_driver_expected.items()}

    # Simulated rank (1 = best / lowest expected position).
    sim_order = sorted(drivers, key=lambda d: consensus[d])
    simulated_ranks = [sim_order.index(d) + 1 for d in drivers]

    rc = rank_correlation([consensus[d] for d in drivers], actual_positions)
    mpe = mean_position_error(simulated_ranks, actual_positions)

    best = results[0]
    return BacktestResult(
        session_key=int(state.session_key),
        strategies=list(strategies),
        results=results,
        rank_correlation=float(rc),
        mean_position_error=float(mpe),
        simulator_version=best.simulator_version,
        tyre_model_version=best.tyre_model_version,
        data_version=best.data_version,
        seed=int(seed),
        config=config,
    )
