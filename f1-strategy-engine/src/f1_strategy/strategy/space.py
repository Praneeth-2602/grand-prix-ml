"""strategy — StrategySpace and search helpers.

``StrategySpace`` (pit laps + compound sequences) is defined in
:mod:`f1_strategy.api_types` because it is part of the public
:func:`f1_strategy.search` interface. This module re-exports it and provides
space-building helpers.
"""

from __future__ import annotations

from ..api_types import Strategy, StrategySpace

__all__ = ["StrategySpace", "build_strategies"]


def build_strategies(space: StrategySpace) -> list[Strategy]:
    """Expand a :class:`StrategySpace` into the concrete candidate strategies."""
    strategies: list[Strategy] = []
    for pit_lap in space.pit_laps:
        for compounds in space.compounds:
            strategies.append(
                Strategy(pit_laps=[int(pit_lap)], compounds=tuple(compounds))
            )
    return strategies
