# Known weaknesses (spec sections 12, 13)

This document lists the known weaknesses and limitations of the f1-strategy-engine
(Engine 3) simulator. They are tracked here so they can be revisited and
prioritised, and so consumers of the API (`/v1/assumptions`, backtest reports)
can interpret results with the right caveats.

## Traffic and overtaking dominate error (§13 Traffic)

The simple-threshold traffic model (`traffic_penalty_simple`) holds up any car
within `TRAFFIC_ZONE` of a faster leader unless the follower is faster by a
fixed margin. It does not model:

- DRS / slipstreaming
- defending lines or dirty air
- varying overtaking difficulty by corner type

A fitted logistic model (`traffic_penalty_logistic`) exists for ablation but is
not wired into the default simulator path. Real-race error is dominated by this
module; ablations (§7) should be re-run whenever it changes.

## Retirements are per-lap and independent (§4.4)

Each car draws an independent per-lap retirement probability
(`SimConfig.retirement_probability`, default 0.0). There is no:

- mechanical-failure correlation between teammates
- damage accumulation
- race-stopping events (red flag)

Retired cars are placed behind all finishers, ordered by retirement lap (later
retirement = better position). Ties on the same lap keep input order.

## Safety car is lap-based (§4.3)

Safety-car events are sampled from a per-lap hazard and expanded into a
4-lap window around each event. There is no:

- virtual safety car (VSC) distinct from full SC
- SC bunching modelled beyond a lap-time factor and halved pit loss
- lapped-car unlapping

## Tyre model coupling (§13 Tyre model coupling)

The simulator consumes `f1_tyre.TyreModel` in-process and records
`tyre_model_version` on every result. Any change to the tyre model shifts
simulation results. Versions are pinned and benchmark scenarios (§10) are
re-run on every upgrade, but there is no automatic re-fit of simulator
parameters to new tyre data.

## No wet weather, mechanical failures, or team radio (§2 Out of scope)

These are explicitly out of scope for this engine and are flagged as possible
later additions. Do not use this simulator for wet-weather strategy.

## Single strategy applied to the whole field

`simulate(state, strategies, ...)` applies `strategies[0]` to every car.
Per-car strategies (different pit windows per driver) are not supported. This
limits backtesting of real races where each driver follows their own strategy
(§7 Counterfactual caution).

## Backtesting uses synthetic state (§7)

`state.py.build_race_state` raises `NotImplementedError`; `f1-data-engine` and
gold Parquet snapshots are out of scope (§2). Committed backtest reports
(`backtests/report.json`) are therefore computed from synthetic race states,
not real F1 data. Reproduce against real data once `f1_data` is available.

## Benchmark scenarios are snapshots, not targets (§10)

Stored benchmark scenarios (`tests/benchmark_scenarios.json`) are compared
across releases; changes beyond tolerance must be explained in the changelog.
They are regression guards, not accuracy targets.

## No changelog enforcement (§10)

The spec requires that benchmark changes be explained in a changelog before a
new baseline is committed. This is a process requirement, not enforced by CI.

## API coverage

`POST /v1/undercut` is implemented and returns probability plus drivers.
`GET /v1/backtests` and `/v1/backtests/{run_id}` return empty / 404 until a
backtest store is wired in (M5 harness populates results in-memory only).
