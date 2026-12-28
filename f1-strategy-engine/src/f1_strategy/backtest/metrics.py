"""Backtest metrics: rank correlation, mean position error, calibration error.

All functions are pure given their inputs. Used by the backtest harness to
compare simulated finishing orders against the actual race result.
"""

from __future__ import annotations

from collections.abc import Sequence


def _rank(values: Sequence[float]) -> list[float]:
    """Average ranks (1 = best / smallest), ascending order."""
    n = len(values)
    order = sorted(range(n), key=lambda i: values[i])
    ranks = [0.0] * n
    i = 0
    while i < n:
        j = i
        while j + 1 < n and values[order[j + 1]] == values[order[i]]:
            j += 1
        avg = (i + j) / 2.0 + 1.0
        for k in range(i, j + 1):
            ranks[order[k]] = avg
        i = j + 1
    return ranks


def _pearson(x: Sequence[float], y: Sequence[float]) -> float:
    n = len(x)
    if n < 2:
        return 1.0 if n == 1 else 0.0
    mx = sum(x) / n
    my = sum(y) / n
    num = sum((a - mx) * (b - my) for a, b in zip(x, y))
    dx = sum((a - mx) ** 2 for a in x)
    dy = sum((b - my) ** 2 for b in y)
    if dx == 0.0 or dy == 0.0:
        return 0.0
    return num / ((dx * dy) ** 0.5)


def rank_correlation(simulated: Sequence[float], actual: Sequence[float]) -> float:
    """Spearman rank correlation between simulated and actual values.

    Returns +1 for identical ordering, -1 for reversed ordering.
    Both sequences are ranked internally (average ranks for ties).
    """
    if len(simulated) != len(actual):
        raise ValueError("simulated and actual must have the same length")
    return _pearson(_rank(list(simulated)), _rank(list(actual)))


def mean_position_error(simulated: Sequence[float], actual: Sequence[float]) -> float:
    """Mean absolute difference between simulated and actual positions."""
    if len(simulated) != len(actual):
        raise ValueError("simulated and actual must have the same length")
    if not simulated:
        return 0.0
    return sum(abs(a - b) for a, b in zip(simulated, actual)) / len(simulated)


def calibration_error(predicted: Sequence[float], observed: Sequence[int]) -> float:
    """Brier score: mean squared error between predicted probabilities and
    observed binary outcomes. 0 = perfect calibration, 1 = worst."""
    if len(predicted) != len(observed):
        raise ValueError("predicted and observed must have the same length")
    if not predicted:
        return 0.0
    return sum((p - o) ** 2 for p, o in zip(predicted, observed)) / len(predicted)
