"""backtest — harness, metrics, calibration.

Replay real strategies from lap 1 (and mid-race states), compare simulated and
actual order. Report rank correlation and mean position error per race;
calibration checks predicted probabilities against observed frequencies.
Each run stores simulator version, tyre model version, data version, seeds
and config for exact reproducibility.
"""
