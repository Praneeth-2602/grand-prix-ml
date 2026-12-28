# f1-strategy-engine (Engine 3)

Repo 3 of 5 in the F1 system. Owns race simulation, Monte Carlo, strategy search and undercut analysis.

## Purpose

Given a race state and a strategy, estimate the distribution of outcomes. Compare strategies, search for good ones, and estimate whether an undercut works. The engine is a fast, deterministic, reproducible simulator whose assumptions are explicit and inspectable.

## Layout

```
f1-strategy-engine/
  src/f1_strategy/
    core/          # vectorised sim loop (isolated, optimisable)
    modules/       # traffic.py, safety_car.py, pit.py, retirements.py
    strategy/      # Strategy, StrategySpace, search algorithms
    undercut.py
    backtest/      # harness, metrics, calibration
    state.py       # RaceState builders from f1_data
    serve/         # FastAPI app, job runner
    api_types.py
  contracts/       # openapi.json
  configs/         # default SimConfig per circuit
  tests/
  docs/            # assumptions, validation reports
  Dockerfile
  pyproject.toml
```

## Milestones

1. **M1:** single-car simulator, no traffic, checked by hand.
2. **M2:** full field with traffic and pit logic.
3. **M3:** safety car module and Monte Carlo summaries.
4. **M4:** search with common random numbers and the API with jobs.
5. **M5:** backtest harness, calibration and ablation reports.
6. **M6:** undercut estimator and performance pass.

## Acceptance criteria

- Simulating real race strategies reproduces finishing order at the level recorded in the committed backtest report.
- At least three strategies compare side by side in a few seconds for a single driver.
- Every result is reproducible from its recorded seed and versions.
- Assumptions are documented and returned by the API, and known weaknesses are listed.

See `Spec f1-strategy-engine (Engine 3).md` at the repo root for the full spec.
