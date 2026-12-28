"""Search algorithms: grid search with common random numbers (spec section 5).

Every candidate strategy is simulated with the same seed so comparisons are
fair and low-noise. Returns strategies ranked by expected position (best
first).
"""

from __future__ import annotations

from typing import Any

from ..api_types import RaceState, RankedStrategy, SimConfig, StrategySpace
from ..core.simulator import simulate
from .space import build_strategies


def search(
    state: RaceState,
    driver: str,
    space: StrategySpace,
    n: int,
    seed: int,
    config: SimConfig,
    tyre: Any,
) -> list[RankedStrategy]:
    """Grid search over ``space`` using common random numbers.

    Each candidate strategy is simulated with the identical ``seed`` so the
    only differences between strategies are the strategies themselves, not the
    random draws. Results are ranked by expected position (best first).
    """
    ranked: list[RankedStrategy] = []
    for strategy in build_strategies(space):
        result = simulate(state, [strategy], n=n, seed=seed, config=config, tyre=tyre)
        ranked.append(
            RankedStrategy(
                strategy=strategy,
                expected_position=result.expected_position[driver],
                podium_probability=result.podium_probability[driver],
                points_probability=result.points_probability[driver],
                seed=seed,
            )
        )
    ranked.sort(key=lambda r: r.expected_position)
    return ranked
