# f1-tyre-engine (Engine 2)

Repo 2 of 5 in the F1 system. Owns tyre degradation modelling: features, training, evaluation, registry and prediction.

## Purpose

Predict how lap time changes as tyres age, separated from fuel burn, track evolution and traffic. The engine produces a clean-air expected lap time function with uncertainty, which the strategy engine calls millions of times and the webapp visualises as degradation curves.

## Layout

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

## Milestones

1. **M1:** dataset builder and filtering report from `f1_data`.
2. **M2:** Baselines A and B plus evaluation harness.
3. **M3:** mixed-effects model and degradation curves.
4. **M4:** LightGBM with constraints, intervals and slice reports.
5. **M5:** MLflow, registry, validation, model cards and `make train`.
6. **M6:** `TyreModel` package interface, API and performance pass.

## Acceptance criteria

- The gate in spec section 6 is met on held-out races, with the report committed.
- `TyreModel.expected_lap_time` works in-process and in batch, and the strategy repo can import it from a pinned tag.
- A fresh clone reproduces the registered model from a gold data snapshot.
- The API contract is stable and documented, and the model card states limitations clearly.

See `Spec f1-tyre-engine (Engine 2).md` at the repo root for the full spec.
