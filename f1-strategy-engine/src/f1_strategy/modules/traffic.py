"""Traffic / overtaking module (spec section 4.1).

Swappable: a simple threshold model and a fitted-logistic model, so ablation
can measure their contribution to error. The core simulator depends only on
the ``(faster_by, margin) -> penalty`` signature.
"""

from __future__ import annotations

import math


def traffic_penalty_simple(faster_by: float, margin: float = 1.0) -> float:
    """Threshold model: a penalty applies unless the chaser is faster by the
    margin (or more), in which case it passes cleanly."""
    return max(0.0, margin - faster_by)


def traffic_penalty_logistic(
    faster_by: float,
    margin: float = 1.0,
    p_pass_max: float = 0.9,
    k: float = 2.0,
    x0: float = 0.0,
) -> float:
    """Logistic model: expected penalty scaled by the probability of *not*
    passing. ``p_pass`` rises sigmoidally with how much faster the chaser is."""
    p_pass = p_pass_max / (1.0 + math.exp(-k * (faster_by - x0)))
    return margin * (1.0 - p_pass)
