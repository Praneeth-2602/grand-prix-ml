# Spec: f1-tyre-engine (Engine 2)

*Repo 2 of 5 in the F1 system. Owns tyre degradation modelling: features, training, evaluation, registry and prediction.*

## 1. Purpose

Predict how lap time changes as tyres age, separated from fuel burn, track evolution and traffic. The engine produces a clean-air expected lap time function with uncertainty, which the strategy engine calls millions of times and the webapp visualises as degradation curves.

## 2. Scope

**In scope**

- Feature engineering and filtering rules for dry-compound racing laps.
- Baselines, a mixed-effects model and a gradient boosted model with constraints.
- Fuel effect estimation, cliff detection and uncertainty intervals.
- Training pipeline with experiment tracking, data validation and a model registry.
- Python package `f1_tyre` (in-process use) and a thin HTTP service.

**Out of scope**

- Pit decisions and race simulation (`f1-strategy-engine`).
- Data ingest (`f1-data-engine`).
- Streaming, drift monitoring and automated promotion (`f1-platform`). This repo exposes the hooks those need.
- Wet and intermediate tyres in v1.

## 3. Interfaces

### 3.1 Consumed

| Source | What | How |
| --- | --- | --- |
| `f1-data-engine` | `laps`, `stints`, `pit_stops`, `weather`, `race_events`, `gaps_timeline` | Pinned `f1_data` package and a gold Parquet snapshot path with `data_version` |

### 3.2 Provided

| Interface | Consumers | Form |
| --- | --- | --- |
| `f1_tyre.TyreModel` | `f1-strategy-engine` | Python package, tagged releases |
| Prediction API | `f1-webapp`, `f1-platform` | HTTP, OpenAPI contract at `contracts/openapi.json` |
| Registered models | `f1-platform` | MLflow registry, with metrics and dataset version in run metadata |
| Training entry point | `f1-platform` | `python -m f1_tyre.train --config ...` returns a run id and a pass or fail evaluation result |

### 3.3 Core Python interface

```python
class TyreModel:
    version: str
    def expected_lap_time(self, ctx: LapContext, tyre_age: int, compound: str) -> Prediction: ...
    def degradation_curve(self, ctx: LapContext, compound: str, ages: Sequence[int]) -> Curve: ...
    fuel_effect_per_lap: float
    def cliff_age(self, ctx: LapContext, compound: str) -> int | None: ...
```

`Prediction` carries the mean, lower and upper bounds, and the model version. Batch and vectorised variants must exist because the simulator calls this in tight loops.

## 4. Problem and data

**Core question:** for this car, compound, circuit and conditions, what is expected clean-air lap time at tyre age *a*, relative to a fresh set?

**Confounders to handle explicitly:** fuel burn makes cars faster, track rubbering makes the surface faster, traffic and safety cars distort laps, compound names differ in meaning per circuit, and teams choose stint lengths based on how the race is going.

### 4.1 Training row (one per racing lap per driver)

`lap_time` (target), `tyre_age`, `compound` (relative and absolute code if available), `lap_number`, `laps_remaining`, `track_temp`, `air_temp`, `humidity`, `circuit`, `year`, `team`, `driver`, `gap_ahead`, `in_traffic`, `track_status`.

### 4.2 Filtering

Exclude or flag lap 1, in-laps and out-laps, safety car, virtual safety car and red flag laps, wet laps, laps in traffic (or keep with a flag), and statistical outliers within a stint. Log the count removed per rule per dataset build.

### 4.3 Splits

Never split randomly by lap. Use leave-one-race-out cross validation plus a temporal test (train on earlier seasons, test on the latest).

## 5. Models

1. **Baseline A:** per-race mean lap time.
2. **Baseline B:** per driver and stint linear fit on fuel-corrected lap time versus tyre age.
3. **Model C:** mixed-effects regression with random effects for driver, team and race. Interpretable slopes with uncertainty.
4. **Model D:** LightGBM with monotonic constraints on tyre age after fuel correction.
5. **Model E (optional):** quantile regression or a small neural net for prediction intervals.

The fuel effect is estimated from data, reported with sensitivity analysis, and stored with the model. Cliff detection flags stints where degradation accelerates.

## 6. Evaluation and acceptance gates

- Metrics: MAE and RMSE on lap time, interval coverage, and error in estimated degradation slope on held-out races.
- Slices: by compound, circuit, tyre age bucket and team.
- Sanity tests: softer compounds degrade faster on average, predictions are monotonic in tyre age within constraints, no negative degradation beyond tolerance.
- Gate: a candidate is “passing” only if it beats Baseline B on held-out races by a pre-set margin (for example 15 percent lower MAE) and passes the sanity tests. The training entry point returns this verdict so the platform can automate decisions.
- A protected set of older races is always evaluated to detect forgetting when retraining on new data.

## 7. MLOps in this repo

- MLflow tracking for parameters, dataset version, code commit, metrics and plots on every run.
- Model registry with stages (staging, production). This repo registers candidates. Promotion is decided by the platform.
- Data validation (Pandera or Great Expectations) before training.
- Determinism: seeded runs and pinned dependencies, and `make train` rebuilds the dataset and trains.
- Model packaging: the saved artefact includes the exact feature pipeline, so serving cannot drift from training.
- Model card generated per registered model: data used, metrics, slices, known weaknesses.

## 8. HTTP API (v1)

- `POST /v1/predict/lap` returns expected lap time with interval for a context, age and compound.
- `POST /v1/predict/curve` returns a degradation curve over a range of ages.
- `POST /v1/predict/batch` for many contexts at once.
- `GET /v1/model/info` returns version, dataset version, metrics and fuel effect.
- `GET /v1/model/card` returns the model card.
- `GET /v1/health`, `GET /v1/version`.

Every response includes `model_version`. The service loads the model by registry stage (default `production`) and supports pinning a version for shadow deployments.

## 9. Repository layout

```
f1-tyre-engine/
  src/f1_tyre/
    features/      # filtering, fuel correction, feature builders (shared train and serve)
    models/        # baselines, mixed effects, lightgbm, intervals
    train/         # pipeline, evaluation, gates, registry client
    serve/         # FastAPI app, model loader
    api_types.py   # LapContext, Prediction, Curve
    model.py       # TyreModel
  contracts/       # openapi.json
  configs/
  notebooks/       # exploration only
  tests/
  docs/            # model cards, methodology
  Dockerfile
  pyproject.toml
```

## 10. Testing and CI

- Unit tests for filtering and fuel correction on small fixture data.
- Deterministic training test: same seed and dataset version gives the same metrics.
- Monotonicity and sanity tests run on every registered candidate.
- Contract test comparing generated OpenAPI with the committed file.
- Regression test: a new candidate fails CI if worse than the stored reference on a fixed evaluation set.
- Performance test: batch prediction throughput target (for example 100,000 predictions per second in-process).
- GitHub Actions: lint, types, tests, build and publish package and image on tags.

## 11. Milestones

1. **M1:** dataset builder and filtering report from `f1_data`.
2. **M2:** Baselines A and B plus evaluation harness.
3. **M3:** mixed-effects model and degradation curves.
4. **M4:** LightGBM with constraints, intervals and slice reports.
5. **M5:** MLflow, registry, validation, model cards and `make train`.
6. **M6:** `TyreModel` package interface, API and performance pass.

## 12. Acceptance criteria

- The gate in section 6 is met on held-out races, with the report committed.
- `TyreModel.expected_lap_time` works in-process and in batch, and the strategy repo can import it from a pinned tag.
- A fresh clone reproduces the registered model from a gold data snapshot.
- The API contract is stable and documented, and the model card states limitations clearly.

## 13. Risks

- **Confounding and selection bias** inflate or hide degradation at high tyre age. Report sample counts per age and widen intervals where data is thin.
- **Regulation change in 2026** may break transfer from earlier seasons. The platform repo studies this, and this repo must make retraining easy and fast.
- **Interface churn** breaking the simulator. Keep `TyreModel` small and semantically versioned.
- **Open question:** one global model versus per-circuit models. Start global with circuit features and compare.
