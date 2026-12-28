"""strategy — Strategy, StrategySpace, search algorithms.

Search space: pit laps in a window around the baseline, up to two stops,
compound sequences. Start with grid search using common random numbers across
strategies; then Bayesian optimisation or a simple genetic search if the grid
is too large.
"""
