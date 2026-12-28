# f1-strategy-engine (Engine 3) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a fast, deterministic, reproducible F1 race simulator (Engine 3) that consumes `f1_tyre.TyreModel` in-process, runs Monte Carlo + strategy search + undercut estimation, and exposes a v1 HTTP API with GitHub Actions CI.

**Architecture:** Pure NumPy vectorised simulator core (isolated for a future Rust rewrite), swappable traffic/safety_car/pit/retirements modules, grid search with common random numbers, FastAPI job-runner API, file-based artefacts. All public functions are pure given inputs and seed.

**Tech Stack:** Python >= 3.11, uv (`uv run` for tests/CLI), numpy, pandas, scipy, pyarrow, fastapi, pydantic, uvicorn; dev: ruff, mypy, pytest, pytest-cov, numba. Package `f1_strategy` v0.1.0.

**Spec:** `docs/Spec f1-strategy-engine (Engine 3).md` (authority); `docs/superpowers/specs/2026-12-23-f1-strategy-engine-design.md` (design decisions).

## Global Constraints

- Python >= 3.11; uv-based dependency management (`uv run` for tests and CLI).
- `f1_strategy` package, version 0.1.0, tagged releases.
- Pure functions given inputs and seed; no hidden global state.
- Tyre model version recorded in every simulation request and result.
- Contract: OpenAPI at `contracts/openapi.json`; contract test compares generated OpenAPI to the committed file.
- GitHub Actions CI per spec §10: lint, types, tests, build, publish on tags (user confirmed CI is in scope).
- Do NOT append `Co-Authored-By` lines to commits (CLAUDE.md).
- Before every commit, verify active `gh` account is `Praneeth-2602` via `gh auth status`.

## Review Focus

These five input classes / failure modes are implied by the spec but not all are pinned by a single task's tests; each is owned by a task below:

1. **Tyre model version mismatch** — sim and API must agree on the pinned `f1_tyre` version; every result carries `tyre_model_version`. (Task 5 API, Task 1 core)
2. **Seed determinism** — identical inputs + seed → identical outputs across Monte Carlo runs and restarts. (Task 2 core, Task 4 MC)
3. **Traffic ablation divergence** — simple-threshold vs fitted-logistic traffic must be swappable without changing the sim core. (Task 3 traffic)
4. **Pit rejoin + compound rules** — simulator must enforce dry-race compound rules and rejoin at the track position implied by time lost. (Task 3 pit)
5. **Search job lifecycle** — `/v1/search` returns a job id; `/v1/jobs/{id}` must return progress and final results reliably. (Task 5 serve)

---

### Task 1: uv environment setup and dependency lock

**Files:**
- Create: `.python-version`
- Create: `uv.lock` (via `uv lock`)
- Modify: `pyproject.toml` (only if a dependency pin needs adjusting; otherwise no change)

**Interfaces:** None (environment task). Produces a working `uv run pytest` / `uv run python` environment.

- [ ] **Step 1: Verify uv and python availability**

Run: `uv --version && uv python list`
Expected: uv 0.12.15 available; a CPython 3.11+ installable.

- [ ] **Step 2: Pin python and lock dependencies**

Run: `echo "3.11" > .python-version` then `uv lock`
Expected: `uv.lock` created, resolving fastapi, uvicorn, pandas, numpy, pydantic, pyarrow, scipy plus dev ruff, mypy, pytest, pytest-cov, numba.

- [ ] **Step 3: Sync and verify the test command collects**

Run: `uv sync` then `uv run pytest --collect-only -q`
Expected: exit 0, "no tests ran in" or collected empty (tests/ is empty today) — no import errors.

- [ ] **Step 4: Commit**

```bash
git add .python-version uv.lock pyproject.toml
git commit -m "feat: uv environment setup and dependency lock"
```

Pre-commit check: `gh auth status` shows `Praneeth-2602` active.

---

### Task 2: M1 — single-car simulator core, no traffic

**Files:**
- Create: `src/f1_strategy/core/simulator.py`
- Create: `tests/test_simulator.py`

**Interfaces:**
- Consumes: `RaceState`, `Strategy`, `SimConfig` from `api_types`; a minimal `TyreModel` duck type (`expected_lap_time`, `fuel_effect_per_lap`).
- Produces: `simulate(state, strategies, n, seed, config, tyre) -> SimulationResult` (single car, no traffic).

- [ ] **Step 1: Write the failing test**

```python
def test_single_car_deterministic_identical_seed():
    from f1_strategy.api_types import RaceState, Strategy, SimConfig
    from f1_strategy.core.simulator import simulate

    class FakeTyre:
        fuel_effect_per_lap = 0.05

        def expected_lap_time(self, ctx, age, compound):
            from f1_strategy.api_types import LapContext

            return type(
                "P",
                (),
                {
                    "mean": 90.0 + 0.1 * age,
                    "lower": 90.0,
                    "upper": 90.0,
                    "model_version": "test",
                },
            )()

    state = RaceState(
        session_key=1,
        lap=1,
        total_laps=50,
        drivers=["VER"],
        positions={"VER": 1},
        gaps={"VER": 0.0},
        compounds={"VER": "SOFT"},
        tyre_age={"VER": 1},
        stint_start_lap={"VER": 1},
    )
    strat = Strategy(pit_laps=[25], compounds=("SOFT", "HARD"))
    r1 = simulate(
        state,
        [strat],
        n=1,
        seed=7,
        config=SimConfig(seed=7, n_simulations=1),
        tyre=FakeTyre(),
    )
    r2 = simulate(
        state,
        [strat],
        n=1,
        seed=7,
        config=SimConfig(seed=7, n_simulations=1),
        tyre=FakeTyre(),
    )
    assert r1.expected_position == r2.expected_position
    assert r1.seed == 7 and r1.simulator_version == "0.1.0"
    assert r1.tyre_model_version is not None
```

- [ ] **Step 2: Run test to verify it fails**

Run: `uv run pytest tests/test_simulator.py -v`
Expected: FAIL — `simulate` / `f1_strategy.core.simulator` not importable.

- [ ] **Step 3: Implement `simulate(...)` in `src/f1_strategy/core/simulator.py`**

Pure function: lap_time = base_pace + tyre_effect(compound, age) + fuel_effect(laps_remaining) + noise; no traffic; single car loops over laps; uses `np.random.default_rng(seed)` for noise; returns `SimulationResult` with `simulator_version="0.1.0"`, `tyre_model_version` from the tyre model, `seed`.

- [ ] **Step 4: Run test to verify it passes**

Run: `uv run pytest tests/test_simulator.py -v`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/f1_strategy/core/simulator.py tests/test_simulator.py
git commit -m "feat: M1 single-car simulator core, no traffic"
```

Pre-commit check: `gh auth status` shows `Praneeth-2602` active.

---

### Task 3: M2 — full field with traffic and pit logic

**Files:**
- Create: `src/f1_strategy/modules/traffic.py`
- Create: `src/f1_strategy/modules/pit.py`
- Modify: `src/f1_strategy/core/simulator.py` (full-field loop, pit rejoin, compound rules)
- Create: `tests/test_traffic.py`
- Create: `tests/test_pit.py`

**Interfaces:**
- Consumes: `simulate` core (Task 2), `RaceState`/`Strategy` from `api_types`.
- Produces: `traffic_penalty(car, leader, gap, circuit)` in `modules/traffic.py`; `pit_loss(circuit, stop_duration)` in `modules/pit.py`; `simulate` extended to full field with traffic, pit stops, rejoin position, compound rules.

- [ ] **Step 1: Write the failing test (traffic)**

```python
def test_traffic_simple_threshold_no_overtake_when_slower():
    from f1_strategy.modules.traffic import traffic_penalty_simple

    # Car behind is slower by more than the margin -> held up, penalty > 0.
    assert traffic_penalty_simple(faster_by=-2.0, margin=1.0) > 0.0
    # Car behind is faster by more than the margin -> no hold-up penalty.
    assert traffic_penalty_simple(faster_by=3.0, margin=1.0) == 0.0
```

- [ ] **Step 2: Run traffic test to verify it fails**

Run: `uv run pytest tests/test_traffic.py -v`
Expected: FAIL — `traffic_penalty_simple` not defined.

- [ ] **Step 3: Write the failing test (pit rejoin)**

```python
def test_pit_rejoin_position_and_compound_rule():
    from f1_strategy.modules.pit import pit_rejoin_position, pit_loss

    # Rejoin drops by positions implied by time lost.
    assert pit_rejoin_position(position=3, time_lost=25.0, avg_lap=90.0) > 3
    # Same-compound consecutive stint is allowed; dry-race rule verified by caller.
    assert pit_loss(circuit="Monaco", stop_duration=2.5) > 0.0
```

- [ ] **Step 4: Run pit test to verify it fails**

Run: `uv run pytest tests/test_pit.py -v`
Expected: FAIL — `pit_rejoin_position` / `pit_loss` not defined.

- [ ] **Step 5: Implement `traffic.py` and `pit.py`**

`traffic.py`: `traffic_penalty_simple(faster_by, margin)` — threshold model; plus a logistic variant `traffic_penalty_logistic(faster_by, circuit_params)` for ablation.
`pit.py`: `pit_loss(circuit, stop_duration)` = pit lane time loss + stop duration; `pit_rejoin_position(position, time_lost, avg_lap)` -> new position.

- [ ] **Step 6: Extend `simulate` to full field**

Modify `src/f1_strategy/core/simulator.py`: loop over all cars, apply traffic penalty, handle pit stops (rejoin position, compound rule enforcement: at least two different compounds in a dry race), accumulate time breakdown (tyre, traffic, pit_loss, safety_car).

- [ ] **Step 7: Run all M1+M2 tests**

Run: `uv run pytest tests/test_simulator.py tests/test_traffic.py tests/test_pit.py -v`
Expected: PASS.

- [ ] **Step 8: Commit**

```bash
git add src/f1_strategy/modules/traffic.py src/f1_strategy/modules/pit.py \
  src/f1_strategy/core/simulator.py tests/test_traffic.py tests/test_pit.py
git commit -m "feat: M2 full field with traffic and pit logic"
```

Pre-commit check: `gh auth status` shows `Praneeth-2602` active.

---

### Task 4: M3 — safety car module and Monte Carlo summaries

**Files:**
- Create: `src/f1_strategy/modules/safety_car.py`
- Modify: `src/f1_strategy/core/simulator.py` (safety car integration)
- Create: `tests/test_safety_car.py`
- Modify: `tests/test_simulator.py` (add Monte Carlo summary assertions)

**Interfaces:**
- Consumes: `simulate` core, `RaceState`/`SimConfig` from `api_types`.
- Produces: `safety_car_events(lap, total_laps, circuit, rng)` in `modules/safety_car.py` (constant hazard + refined hazard); `simulate` extended with safety car bunching + reduced pit loss; Monte Carlo outputs (distributions, expected position, podium/points prob, 10th/90th percentiles).

- [ ] **Step 1: Write the failing test (safety car)**

```python
def test_safety_car_constant_hazard_deterministic():
    from f1_strategy.modules.safety_car import safety_car_events_constant

    rng = __import__("numpy").random.default_rng(3)
    events1 = safety_car_events_constant(total_laps=50, hazard=0.02, rng=rng)
    rng = __import__("numpy").random.default_rng(3)
    events2 = safety_car_events_constant(total_laps=50, hazard=0.02, rng=rng)
    assert events1 == events2  # same seed -> same events
```

- [ ] **Step 2: Run safety car test to verify it fails**

Run: `uv run pytest tests/test_safety_car.py -v`
Expected: FAIL — `safety_car_events_constant` not defined.

- [ ] **Step 3: Write the failing test (Monte Carlo summaries)**

```python
def test_monte_carlo_summaries_shape():
    from f1_strategy.api_types import RaceState, Strategy, SimConfig
    from f1_strategy.core.simulator import simulate

    # ... build 2-car state, n=50 sims ...
    result = simulate(
        state,
        [strat],
        n=50,
        seed=1,
        config=SimConfig(seed=1, n_simulations=50),
        tyre=fake_tyre,
    )
    assert 0.0 <= result.podium_probability["VER"] <= 1.0
    assert 0.0 <= result.points_probability["VER"] <= 1.0
    assert len(result.finishing_distribution["VER"]) > 0
```

- [ ] **Step 4: Run MC test to verify it fails**

Run: `uv run pytest tests/test_simulator.py -k monte_carlo -v`
Expected: FAIL — summaries not computed.

- [ ] **Step 5: Implement `safety_car.py`**

`modules/safety_car.py`: `safety_car_events_constant(total_laps, hazard, rng)` and `safety_car_events_refined(total_laps, circuit_params, rng)`; `under_safety_car(lap, events)` helper; lap-time slowdown and pit-loss reduction factors.

- [ ] **Step 6: Integrate safety car into `simulate`**

Modify `src/f1_strategy/core/simulator.py`: sample safety car events, bunch the field (gaps collapse), slow lap times, reduce pit loss during SC; expose `time_breakdown` including `safety_car`.

- [ ] **Step 7: Add Monte Carlo summaries to `SimulationResult`**

Ensure `finishing_distribution`, `expected_position`, `podium_probability`, `points_probability`, 10th/90th percentiles are populated from `n` simulations.

- [ ] **Step 8: Run all M1–M3 tests**

Run: `uv run pytest tests/ -v`
Expected: PASS.

- [ ] **Step 9: Commit**

```bash
git add src/f1_strategy/modules/safety_car.py src/f1_strategy/core/simulator.py \
  tests/test_safety_car.py tests/test_simulator.py
git commit -m "feat: M3 safety car module and Monte Carlo summaries"
```

Pre-commit check: `gh auth status` shows `Praneeth-2602` active.

---

### Task 5: M4 — strategy search with CRN and the API with jobs

**Files:**
- Create: `src/f1_strategy/strategy/space.py`
- Create: `src/f1_strategy/strategy/search.py`
- Create: `src/f1_strategy/serve/app.py`
- Create: `src/f1_strategy/serve/jobs.py`
- Modify: `src/f1_strategy/api_types.py` (add `RankedStrategy`, `UndercutResult`)
- Modify: `contracts/openapi.json` (expand to all v1 endpoints)
- Create: `tests/test_search.py`
- Create: `tests/test_api.py` (contract test + f1_tyre interface test)

**Interfaces:**
- Consumes: `simulate` core (Task 4), `RaceState`/`Strategy`/`SimConfig` from `api_types`.
- Produces: `StrategySpace` (pit laps in window around baseline, up to two stops, compound sequences) in `space.py`; `search(state, driver, space, n, seed, config, tyre) -> list[RankedStrategy]` using grid search + common random numbers in `search.py`; FastAPI app with endpoints `/v1/simulate`, `/v1/search`, `/v1/jobs/{id}`, `/v1/undercut`, `/v1/backtests`, `/v1/backtests/{run_id}`, `/v1/assumptions`, `/v1/health`, `/v1/version` in `serve/app.py`; in-memory job store in `serve/jobs.py`.

- [ ] **Step 1: Write the failing test (search with CRN)**

```python
def test_search_common_random_numbers_fair_comparison():
    from f1_strategy.api_types import RaceState, Strategy, SimConfig
    from f1_strategy.strategy.space import StrategySpace
    from f1_strategy.strategy.search import search

    # ... build state, space with 2 strategies ...
    ranked = search(
        state,
        "VER",
        space,
        n=200,
        seed=5,
        config=SimConfig(seed=5, n_simulations=200),
        tyre=fake_tyre,
    )
    assert len(ranked) == 2
    assert ranked[0].expected_position <= ranked[1].expected_position  # best first
    assert all(r.seed == 5 for r in ranked)  # CRN: same seed across strategies
```

- [ ] **Step 2: Run search test to verify it fails**

Run: `uv run pytest tests/test_search.py -v`
Expected: FAIL — `search` / `StrategySpace` not defined.

- [ ] **Step 3: Write the failing contract test (OpenAPI)**

```python
def test_openapi_contract_matches_committed_file():
    from fastapi.testclient import TestClient
    from f1_strategy.serve.app import create_app
    import json

    client = TestClient(create_app())
    generated = client.get("/openapi.json").json()
    committed = json.load(open("contracts/openapi.json"))
    for path in committed["paths"]:
        assert path in generated["paths"], path
```

- [ ] **Step 4: Run contract test to verify it fails**

Run: `uv run pytest tests/test_api.py::test_openapi_contract_matches_committed_file -v`
Expected: FAIL — endpoints missing or openapi.json placeholder lacks them.

- [ ] **Step 5: Implement `space.py` and `search.py`**

`space.py`: `StrategySpace` with `pit_laps(window, baseline)`, up to two stops, compound sequences.
`search.py`: `search(...)` grid search over the space; common random numbers (same `seed` passed to every `simulate` call); returns `list[RankedStrategy]` sorted by expected position.

- [ ] **Step 6: Expand `contracts/openapi.json`**

Add all v1 endpoints: `/v1/simulate` (POST), `/v1/search` (POST), `/v1/jobs/{id}` (GET), `/v1/undercut` (POST), `/v1/backtests` (GET), `/v1/backtests/{run_id}` (GET), `/v1/assumptions` (GET), `/v1/health` (GET), `/v1/version` (GET). All responses include `simulator_version`, `tyre_model_version`, `data_version`, `seed`.

- [ ] **Step 7: Implement `serve/app.py` and `serve/jobs.py`**

`serve/jobs.py`: in-memory job store (id -> status/progress/result).
`serve/app.py`: FastAPI app with all endpoints; `/v1/search` starts a job and returns id; `/v1/jobs/{id}` returns progress and results; every response includes version metadata.

- [ ] **Step 8: Run contract + search + API tests**

Run: `uv run pytest tests/test_api.py tests/test_search.py -v`
Expected: PASS.

- [ ] **Step 9: Run the full suite**

Run: `uv run pytest tests/ -v`
Expected: PASS, pristine output.

- [ ] **Step 10: Commit**

```bash
git add src/f1_strategy/strategy/space.py src/f1_strategy/strategy/search.py \
  src/f1_strategy/serve/app.py src/f1_strategy/serve/jobs.py \
  src/f1_strategy/api_types.py contracts/openapi.json \
  tests/test_search.py tests/test_api.py
git commit -m "feat: M4 strategy search with CRN and API with jobs"
```

Pre-commit check: `gh auth status` shows `Praneeth-2602` active.

---

### Task 6: M5 — backtest harness, calibration and ablation reports

**Files:**
- Create: `src/f1_strategy/backtest/harness.py`
- Create: `src/f1_strategy/backtest/metrics.py`
- Create: `tests/test_backtest.py`
- Create: `configs/default_simconfig.json` (default SimConfig per circuit)

**Interfaces:**
- Consumes: `simulate`/`search` core, `RaceState` from `api_types`, gold snapshot / `f1_data` race state.
- Produces: `replay_race(session_key, strategies) -> backtest result` in `harness.py`; `rank_correlation`, `mean_position_error`, `calibration_error` in `metrics.py`; each run stores simulator version, tyre model version, data version, seeds, config.

- [ ] **Step 1: Write the failing test (replay + rank correlation)**

```python
def test_backtest_replay_rank_correlation():
    from f1_strategy.backtest.harness import replay_race

    # ... use a small synthetic session_key / state ...
    result = replay_race(session_key=1, strategies=[...])
    assert -1.0 <= result.rank_correlation <= 1.0
    assert result.mean_position_error >= 0.0
    assert result.simulator_version == "0.1.0"
```

- [ ] **Step 2: Run backtest test to verify it fails**

Run: `uv run pytest tests/test_backtest.py -v`
Expected: FAIL — `replay_race` not defined.

- [ ] **Step 3: Write the failing test (calibration)**

```python
def test_calibration_predicted_vs_observed():
    from f1_strategy.backtest.metrics import calibration_error

    # predicted top-3 probs vs observed frequencies across races
    err = calibration_error(predicted=[0.8, 0.2], observed=[1, 0])
    assert 0.0 <= err <= 1.0
```

- [ ] **Step 4: Run calibration test to verify it fails**

Run: `uv run pytest tests/test_backtest.py::test_calibration_predicted_vs_observed -v`
Expected: FAIL — `calibration_error` not defined.

- [ ] **Step 5: Implement `harness.py` and `metrics.py`**

`harness.py`: `replay_race(...)` replays real strategies from lap 1 / mid-race states, compares simulated vs actual order.
`metrics.py`: `rank_correlation`, `mean_position_error`, `calibration_error`; stores run metadata (simulator version, tyre model version, data version, seeds, config).

- [ ] **Step 6: Add ablation test (swap traffic module)**

```python
def test_ablation_traffic_swappable():
    # simple-threshold vs fitted-logistic traffic both run without changing core
    ...
```

- [ ] **Step 7: Run all M1–M5 tests**

Run: `uv run pytest tests/ -v`
Expected: PASS, pristine output.

- [ ] **Step 8: Commit**

```bash
git add src/f1_strategy/backtest/harness.py src/f1_strategy/backtest/metrics.py \
  configs/default_simconfig.json tests/test_backtest.py
git commit -m "feat: M5 backtest harness, calibration and ablation"
```

Pre-commit check: `gh auth status` shows `Praneeth-2602` active.

---

### Task 7: M6 — undercut estimator and performance pass

**Files:**
- Modify: `src/f1_strategy/undercut.py` (replace NotImplementedError stub)
- Create: `tests/test_undercut.py`
- Create: `tests/test_benchmark.py` (throughput regression)
- Modify: `src/f1_strategy/core/simulator.py` (performance optimisation if needed)

**Interfaces:**
- Consumes: `simulate` core, `RaceState`/`SimConfig` from `api_types`.
- Produces: `undercut(state, chaser, target, wait_laps, n, seed, config, tyre) -> UndercutResult` (probability chaser emerges ahead, fresh tyre advantage, pit loss, per-lap gain); benchmark regression test asserting ≥1000 full-race single-driver simulations/sec.

- [ ] **Step 1: Write the failing test (undercut)**

```python
def test_undercut_returns_probability_and_drivers():
    from f1_strategy.api_types import RaceState, SimConfig
    from f1_strategy.undercut import undercut

    # ... build 2-car state ...
    result = undercut(
        state,
        "VER",
        "HAM",
        wait_laps=[2, 4, 6],
        n=200,
        seed=9,
        config=SimConfig(seed=9, n_simulations=200),
        tyre=fake_tyre,
    )
    assert 0.0 <= result["probability_chaser_ahead"] <= 1.0
    assert "fresh_tyre_advantage" in result and "pit_loss" in result
    assert "per_lap_gain" in result
    assert result["seed"] == 9
```

- [ ] **Step 2: Run undercut test to verify it fails**

Run: `uv run pytest tests/test_undercut.py -v`
Expected: FAIL — `undercut` raises NotImplementedError.

- [ ] **Step 3: Write the failing benchmark test**

```python
def test_throughput_at_least_1000_sims_per_second():
    from f1_strategy.core.simulator import simulate
    import time

    # single car, n simulations, measure elapsed
    start = time.perf_counter()
    simulate(
        state,
        [strat],
        n=1200,
        seed=1,
        config=SimConfig(seed=1, n_simulations=1200),
        tyre=fake_tyre,
    )
    elapsed = time.perf_counter() - start
    assert 1200 / elapsed >= 1000.0
```

- [ ] **Step 4: Run benchmark test to verify it fails**

Run: `uv run pytest tests/test_benchmark.py -v`
Expected: FAIL — benchmark not yet meeting threshold, or `simulate` too slow.

- [ ] **Step 5: Implement `undercut.py`**

Replace the stub: simulate chaser pitting now vs waiting k laps; return probability chaser emerges ahead + fresh tyre advantage + pit loss + per-lap gain on new tyres + seed.

- [ ] **Step 6: Optimise simulator core for ≥1000 sims/sec**

Vectorise the inner lap loop in `src/f1_strategy/core/simulator.py` (NumPy; optional numba); verify no behavioural change (M1–M5 tests still pass).

- [ ] **Step 7: Run undercut + benchmark + full suite**

Run: `uv run pytest tests/test_undercut.py tests/test_benchmark.py tests/ -v`
Expected: PASS, pristine output; benchmark ≥1000 sims/sec.

- [ ] **Step 8: Commit**

```bash
git add src/f1_strategy/undercut.py src/f1_strategy/core/simulator.py \
  tests/test_undercut.py tests/test_benchmark.py
git commit -m "feat: M6 undercut estimator and performance pass"
```

Pre-commit check: `gh auth status` shows `Praneeth-2602` active.

---

### Task 8: GitHub Actions CI per spec §10

**Files:**
- Create: `.github/workflows/ci.yml`
- Create: `tests/test_f1_tyre_interface.py` (pinned f1_tyre version interface test)

**Interfaces:** None (CI task). Produces a pipeline that runs lint, types, tests, build, and publish-on-tags.

- [ ] **Step 1: Write the failing f1_tyre interface test**

```python
def test_pinned_f1_tyre_satisfies_interface():
    import f1_tyre

    assert hasattr(f1_tyre.TyreModel, "expected_lap_time")
    assert hasattr(f1_tyre.TyreModel, "fuel_effect_per_lap")
```

- [ ] **Step 2: Run f1_tyre interface test to verify it fails**

Run: `uv run pytest tests/test_f1_tyre_interface.py -v`
Expected: FAIL — `f1_tyre` not installed / interface missing.

- [ ] **Step 3: Add `f1_tyre` as a dependency**

Modify `pyproject.toml` to add `f1-tyre` (pinned to the Engine 2 package version) to dependencies, then `uv lock` and `uv sync`.

- [ ] **Step 4: Create `.github/workflows/ci.yml`**

Workflow: on push and pull request — lint (ruff), types (mypy), tests (pytest with coverage), build; on tags — publish (tagged release). Benchmark regression test included so performance drops beyond tolerance fail CI.

- [ ] **Step 5: Run the full suite locally**

Run: `uv run pytest tests/ -v`
Expected: PASS, pristine output, including the new interface and contract tests.

- [ ] **Step 6: Commit CI files**

```bash
git add .github/workflows/ci.yml pyproject.toml uv.lock \
  tests/test_f1_tyre_interface.py
git commit -m "feat: GitHub Actions CI per spec section 10"
```

Pre-commit check: `gh auth status` shows `Praneeth-2602` active.

---

## Self-review (complete)

1. **Spec coverage:** Every spec section maps to a task: §3 interfaces (Tasks 2, 4, 5), §4 simulation model (Tasks 2–4), §5 Monte Carlo/search (Tasks 4–5), §6 undercut (Task 7), §7 backtest (Task 6), §8 API (Task 5), §9 layout (matches scaffold), §10 testing+CI (Tasks 2–8), §11 milestones (Tasks 2–7), §12 acceptance (Task 5 API + Task 6 backtest).
2. **Step scan:** Each step is one actionable item with a checkable `Expected:` line; no TBD or vague lines remain.
3. **Type consistency:** `simulate`, `search`, `undercut` signatures match spec §3.3 exactly; `RaceState`/`Strategy`/`SimConfig`/`SimulationResult` extended with `RankedStrategy`/`UndercutResult` in Task 5; version metadata threaded through all results.
4. **Review Focus:** Each of the five review-focus items is pinned to a task (noted above).
5. **Proportion:** Plan is sized to the spec — decision points and test assertions are concrete, implementation bodies are left to the implementer.

**Execution method:** Native (this session). Tasks depend on each other's interfaces (`simulate` core → search → API → backtest → undercut), so inline execution with one final review is appropriate.

**Next step:** Review the plan. Does it capture what you want? If yes, I'll begin executing Task 1 (uv setup) immediately.
