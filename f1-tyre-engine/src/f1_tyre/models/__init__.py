"""models — baselines, mixed effects, lightgbm, intervals.

Baseline A: per-race mean lap time.
Baseline B: per driver and stint linear fit on fuel-corrected lap time versus tyre age.
Model C: mixed-effects regression with random effects for driver, team and race.
Model D: LightGBM with monotonic constraints on tyre age after fuel correction.
Model E (optional): quantile regression or a small neural net for prediction intervals.
"""
