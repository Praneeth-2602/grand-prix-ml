# Spec: f1-strategy-engine (Engine 3)

*Repo 3 of 5 in the F1 system. Owns race simulation, Monte Carlo, strategy search and undercut analysis.*

## 1. Purpose

Given a race state and a strategy, estimate the distribution of outcomes. Compare strategies, search for good ones, and estimate whether an undercut works. The engine is a fast, deterministic, reproducible simulator whose assumptions are explicit and inspectable.

## 2. Scope

**In scope**

- Lap by lap full-field race simulation from any starting lap.
- Monte Carlo with fixed seeds, and result summaries (distributions, expected position, risk).
- Strategy search over pit laps and compound sequences.
- Undercut and overcut estimator for a pair of cars.
- Backtesting and calibration against real races.
- Python package `f1_strategy` and a thin HTTP service with background jobs.

**Out of scope**

- Training tyre models (`f1-tyre-engine`). The simulator only consumes `TyreModel`.
- Data ingest and storage (`f1-data-engine`).
- Streaming, monitoring and promotion (`f1-platform`).
- Wet weather, mechanical failures and team radio (possible later flags).

## 3. Interfaces

### 3.1 Consumed

| Source | What | How |
| --- | --- | --- |
| `f1-tyre-engine` | `TyreModel` with `expected_lap_time`, fuel effect, cliff age | Pinned `f1_tyre` package, called in-process |
| `f1-data-engine` | Race state at lap L, historical pit stop times, historical safety car events, overtaking history, pit lane loss | Pinned `f1_data` package and gold snapshot |

The tyre model version is part of every simulation request and result, so any number can be traced to a model.

### 3.2 Provided

| Interface | Consumers | Form |
| --- | --- | --- |
| `f1_strategy.simulate(...)` | internal, `f1-platform` | Python package, tagged releases |
| Strategy API | `f1-webapp`, `f1-platform` | HTTP, OpenAPI contract at `contracts/openapi.json` |
| Backtest reports | `f1-platform`, `f1-webapp` | Stored run artefacts with metrics, plus API access |

### 3.3 Core Python interface

```python
def simulate(
    state: RaceState,
    strategies: list[Strategy],
    n: int,
    seed: int,
    config: SimConfig,
    tyre: TyreModel,
) -> SimulationResult: ...


def search(
    state: RaceState,
    driver: str,
    space: StrategySpace,
    n: int,
    seed: int,
    config: SimConfig,
    tyre: TyreModel,
) -> list[RankedStrategy]: ...


def undercut(
    state: RaceState,
    chaser: str,
    target: str,
    wait_laps: list[int],
    n: int,
    seed: int,
    config: SimConfig,
    tyre: TyreModel,
) -> UndercutResult: ...
```

Everything is pure and deterministic given inputs and seed. No hidden global state.

## 4. Simulation model

Simulate lap by lap for all cars.

`lap_time = base_pace(driver, car) + tyre_effect(compound, age) + fuel_effect(laps_remaining) + traffic_penalty + noise`

- `tyre_effect` and `fuel_effect` come from the tyre model.
- `base_pace` is estimated from recent clean laps before the starting lap.
- `noise` is drawn from the residual distribution reported with the tyre model.

### 4.1 Traffic and overtaking (swappable module)

A car close behind a slower car is held up unless it is faster by a margin tied to circuit overtaking difficulty. When faster by more than the margin, it passes with a probability from a per-circuit logistic model fitted on history. This module is the largest source of error, so it has an interface and at least two implementations (simple threshold, fitted logistic) for ablation.

### 4.2 Pit stops

Pit loss equals circuit pit lane time loss plus a stop duration drawn from the historical distribution (including slow stops). After the stop the car rejoins at the track position implied by the time lost, then the traffic rules apply. The simulator enforces the compound rules for dry races (verify against the current regulations when building).

### 4.3 Safety car and virtual safety car (swappable module)

Sample events from a per-lap hazard fitted on historical races per circuit (constant hazard first, refine later). Under a safety car the field bunches, lap times slow, and pit loss is reduced. All hazard assumptions are exposed in the result metadata.

### 4.4 Retirements

Off by default, with a flag for a small per-lap probability.

## 5. Monte Carlo and search

- N simulations per strategy (start with 1,000), seeded and reproducible.
- Outputs per strategy: finishing position distribution, expected position, probability of podium and points, 10th and 90th percentiles, and a breakdown of time gained or lost (tyre, traffic, pit loss, safety car).
- Search space: pit laps in a window around the baseline, up to two stops, compound sequences. Start with grid search, then try Bayesian optimisation or a simple genetic search if the grid is too large. Use common random numbers across strategies so comparisons are fair and less noisy.
- Performance: vectorised NumPy or Numba core, target at least 1,000 full-race single-driver simulations per second. Keep the core isolated so it can be rewritten in Rust later without changing the public interface.

## 6. Undercut estimator

For a pair of cars, simulate pitting the chaser now against waiting *k* laps, and report the probability the chaser emerges ahead once both have stopped and traffic effects settle. Return the key drivers: fresh tyre advantage, pit loss and per-lap gain on new tyres.

## 7. Backtesting and validation

- **Replay test:** run real strategies from lap 1 (and from mid-race states) and compare simulated and actual order. Report rank correlation and mean position error per race.
- **Calibration:** across races, check whether predicted probabilities (for example top three) match observed frequencies.
- **Ablations:** swap traffic, safety car and tyre modules for simpler ones and measure the change in error.
- **Counterfactual caution:** real races cannot validate alternative strategies. Counterfactual outputs are labelled as model estimates.
- Targets are set before running (for example mean position error and calibration error thresholds), and results are recorded even when they miss.
- Each backtest run stores simulator version, tyre model version, data version, seeds and config for exact reproducibility.

## 8. HTTP API (v1)

- `POST /v1/simulate` returns distributions for one or more strategies.
- `POST /v1/search` starts a search job and returns a job id. `GET /v1/jobs/{id}` returns progress and results.
- `POST /v1/undercut` returns probabilities and drivers of the outcome.
- `GET /v1/backtests` and `GET /v1/backtests/{run_id}` return stored metrics and plots data.
- `GET /v1/assumptions` returns the current default config (safety car rates, pit loss, overtaking parameters) for display.
- `GET /v1/health`, `GET /v1/version`.

All responses include `simulator_version`, `tyre_model_version`, `data_version` and `seed`.

## 9. Repository layout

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

## 10. Testing and CI

- No-noise mode with hand-checkable scenarios.
- Property tests: total race distance is conserved, a stop on the same tyre never gains time, compound rules are enforced, results are identical for identical seeds.
- Unit tests for pit rejoin position, safety car bunching and traffic rules.
- Benchmark regression test for throughput, which fails CI if performance drops beyond a tolerance.
- Stored benchmark scenarios whose outputs are compared across releases (changes must be explained in the changelog).
- Contract test for OpenAPI, plus a test that the pinned `f1_tyre` version satisfies the expected interface.
- GitHub Actions: lint, types, tests, build and publish on tags.

## 11. Milestones

1. **M1:** single-car simulator, no traffic, checked by hand.
2. **M2:** full field with traffic and pit logic.
3. **M3:** safety car module and Monte Carlo summaries.
4. **M4:** search with common random numbers and the API with jobs.
5. **M5:** backtest harness, calibration and ablation reports.
6. **M6:** undercut estimator and performance pass.

## 12. Acceptance criteria

- Simulating real race strategies reproduces finishing order at the level recorded in the committed backtest report.
- At least three strategies compare side by side in a few seconds for a single driver.
- Every result is reproducible from its recorded seed and versions.
- Assumptions are documented and returned by the API, and known weaknesses are listed.

## 13. Risks

- **Traffic and overtaking** dominate error. Keep modules swappable and measure them with ablations.
- **Rare events** such as safety cars make results noisy. Show wide intervals and sensitivity to the hazard rate.
- **Tyre model coupling:** changes in `TyreModel` can shift simulation results. Pin versions and rerun benchmark scenarios on every upgrade.
- **Regulation changes** in 2026 may alter pit loss and overtaking. Parameters live in config and are refit from data by the platform.
- **Open question:** joint full-field simulation versus each car against recorded rivals. Start with joint simulation and fall back if too slow.
