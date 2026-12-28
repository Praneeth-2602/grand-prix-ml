# f1-strategy-engine (Engine 3) Design

## Intent and why

Engine 3 owns race simulation, Monte Carlo, strategy search, and undercut analysis. It consumes `f1_tyre.TyreModel` from Engine 2 in-process and race state from Engine 1's `f1_data` package / gold snapshot, producing a fast, deterministic, reproducible simulator whose assumptions are explicit and inspectable. Results are consumed by `f1-platform` and `f1-webapp` through an HTTP API.

## Goals

- Lap-by-lap full-field race simulation from any starting lap.
- Monte Carlo with fixed seeds (N=1,000 per strategy) yielding distributions, expected position, podium/points probability, and 10th/90th percentiles.
- Strategy search over pit laps and compound sequences using common random numbers so strategy comparisons are fair and low-noise.
- Undercut/overcut estimator for a chaser/target car pair over a set of wait laps.
- Backtesting and calibration against real races, with per-run stored artefacts (simulator version, tyre model version, data version, seeds, config).
- HTTP API (v1): `/v1/simulate`, `/v1/search` + `/v1/jobs/{id}`, `/v1/undercut`, `/v1/backtests` + `/v1/backtests/{run_id}`, `/v1/assumptions`, `/v1/health`, `/v1/version`.
- Deterministic: identical inputs + seed → identical outputs; no hidden global state.
- Core isolated so it can be rewritten in Rust later without changing the public interface.
- Throughput: at least 1,000 full-race single-driver simulations per second.

## Non-goals

- Training tyre models (Engine 2 owns this); Engine 3 only consumes `TyreModel`.
- Data ingest and storage (Engine 1 owns this); Engine 3 consumes race state via `f1_data` / gold snapshot.
- Streaming, monitoring, automated promotion (`f1-platform` owns this; Engine 3 exposes hooks).
- Wet weather, mechanical failures, team radio (possible later flags).

## Anti-goals

- Non-deterministic results or hidden global state.
- Tight coupling to `TyreModel` internals that breaks on upgrade (pin versions and rerun benchmark scenarios).
- Skipping CI — spec §10 requires GitHub Actions (lint, types, tests, build, publish on tags); user explicitly confirmed CI is in scope for this engine.

## Constraints

- Python >= 3.11; uv-based dependency management (`uv run` for tests/CLI).
- `f1_strategy` package, versioned 0.1.0, tagged releases.
- Pure functions given inputs and seed.
- Tyre model version recorded in every simulation request and result.
- Contract: OpenAPI at `contracts/openapi.json`; contract test compares generated OpenAPI to the committed file.

## Approaches (approved)

| Decision | Chosen approach | Why |
|---|---|---|
| Sim core | Pure NumPy vectorised | Portable, no JIT compile/dep, easy to test, isolatable for later Rust rewrite; meets the 1,000 sims/sec target |
| Traffic module | Simple threshold + fitted logistic | Spec requires at least two implementations for ablation |
| Safety car | Constant hazard + refined hazard | "Constant hazard first, refine later" per spec §4.3 |
| Search | Grid search + common random numbers | Spec: "start with grid search"; CRN makes cross-strategy comparison fair |
| Tyre coupling | Consume `f1_tyre.TyreModel` in-process, pin version | §3.1 consumed interface; version part of every result |
| Execution | Native (this session) | Matches Engine 2; cheapest/fastest; tasks share interfaces |
| CI | GitHub Actions per spec §10 | User confirmed CI is in scope (unlike Engine 2) |

## The how — parts and interfaces

File layout follows spec §9:

```
src/f1_strategy/
  api_types.py       RaceState, Strategy, SimConfig, SimulationResult, RankedStrategy, UndercutResult (exist; add RankedStrategy/UndercutResult)
  state.py           build_race_state(session_key, lap) from f1_data / gold snapshot (stub exists)
  core/              vectorised sim loop (isolated, optimisable)
    __init__.py
    simulator.py     lap-by-lap full-field lap_time = base_pace + tyre_effect + fuel_effect + traffic + noise
  modules/           swappable modules
    __init__.py
    traffic.py       simple threshold + fitted logistic (ablation)
    safety_car.py    constant hazard + refined hazard
    pit.py           pit loss = circuit pit lane time + stop duration from historical distribution
    retirements.py   off by default; optional per-lap retirement probability
  strategy/          Strategy, StrategySpace, search algorithms
    __init__.py
    space.py         pit laps in a window around baseline, up to two stops, compound sequences
    search.py        grid search with common random numbers
  undercut.py        simulate chaser pitting now vs waiting k laps; return probability + drivers (stub exists)
  backtest/          harness, metrics, calibration
    __init__.py
    harness.py       replay real strategies; rank correlation + mean position error
    metrics.py       calibration (predicted vs observed top-three frequency)
  serve/             FastAPI app + job runner
    __init__.py
    app.py           endpoints + job persistence
    jobs.py          in-memory job store for /v1/search async results
contracts/
  openapi.json       expand from placeholder to all v1 endpoints
configs/
  default SimConfig per circuit
tests/
  no-noise mode, property tests, unit tests, benchmark regression, contract test
```

Public interface (§3.3), pure and deterministic:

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

`SimulationResult` already carries `simulator_version`, `tyre_model_version`, `data_version`, `seed` — extend to `RankedStrategy` and `UndercutResult` similarly.

## Milestones (spec §11)

1. M1: single-car simulator, no traffic, checked by hand.
2. M2: full field with traffic and pit logic.
3. M3: safety car module and Monte Carlo summaries.
4. M4: search with common random numbers and the API with jobs.
5. M5: backtest harness, calibration and ablation reports.
6. M6: undercut estimator and performance pass.

## What's left to the builder

- Exact lap-time physics constants (base_pace estimation from recent clean laps, residual noise distribution).
- Traffic logistic model fit on historical overtaking history.
- Search space boundaries (pit-lap window, compound sequences).
- Job runner persistence choice (in-memory acceptable for v1; hook for platform).
- Backtest data source wiring to Engine 1's `f1_data` / gold snapshot.

## Review focus (input classes most likely to bite)

1. **Tyre model version mismatch** — sim and API must agree on the pinned `f1_tyre` version; result metadata must carry it.
2. **Seed determinism** — identical inputs + seed must reproduce exactly across Monte Carlo runs and restarts.
3. **Traffic ablation divergence** — simple threshold vs fitted logistic must be swappable without changing the sim core.
4. **Pit rejoin + compound rules** — simulator must enforce dry-race compound rules and rejoin at track position implied by time lost.
5. **Search job lifecycle** — `/v1/search` returns a job id; `/v1/jobs/{id}` must return progress and final results reliably.

---

## Approval requested

Please confirm this design doc is approved. Once approved, I will:
1. Commit the design doc.
2. Invoke `superpowers:writing-plans` to produce a task-by-task plan.
3. Execute via TDD with phase-wise commits (gh auth `Praneeth-2602` already verified active; CI included per spec).
