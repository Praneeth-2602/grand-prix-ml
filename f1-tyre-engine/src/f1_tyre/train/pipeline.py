"""Training pipeline (M5 Task 2).

Validates training rows, fits LightGBM (Model D) and Baseline B, runs the
spec section 6 gate on held-out races, and logs everything to file-based
run tracking (a reliable replacement for mlflow/sqlite, which was
segfault-prone in-process).

`run_training(df, config)` returns {"run_id", "verdict", "metrics", ...}.
The CLI entry point (`python -m f1_tyre.train --config ...`) prints the run
id and a PASS/FAIL verdict.
"""

from __future__ import annotations

import logging
import os

import numpy as np
import pandas as pd

logger = logging.getLogger(__name__)

from ..api_types import LapContext
from ..evaluate.harness import mae, rmse, temporal_split
from ..features.fuel import estimate_fuel_effect
from ..models.baselines import BaselineB
from ..models.lightgbm import LightGBMModel
from .model_card import generate_model_card
from .tracking import RunTracker
from .validation import validate_training_df

GATE_MARGIN_DEFAULT = 0.15  # candidate must cut MAE by at least 15% vs Baseline B


def _predict_frame(model, frame: pd.DataFrame) -> np.ndarray:
    preds = []
    for r in frame.itertuples(index=False):
        ctx = LapContext(circuit=r.circuit, year=int(r.year), driver=r.driver)
        preds.append(model.predict(ctx, int(r.tyre_age), str(r.compound)))
    return np.array(preds, dtype=float)


def _sanity_tests(model: LightGBMModel, compounds: tuple[str, ...] = ("SOFT", "MEDIUM", "HARD")) -> bool:
    """Sanity tests from spec section 6.

    Monotonic in tyre age for every compound; no negative degradation
    beyond tolerance (oldest age not meaningfully faster than youngest).
    """
    ctx = LapContext(circuit="Abu Dhabi", year=2025, driver="VER", team="Red Bull")
    for compound in compounds:
        ages = list(range(1, 21))
        preds = [model.predict(ctx, age, compound) for age in ages]
        if any(preds[i] > preds[i + 1] + 1e-9 for i in range(len(preds) - 1)):
            return False
        if preds[-1] < preds[0] - 0.5:
            return False
    return True


def run_training(df: pd.DataFrame, config: dict) -> dict:
    """Run one training run: validate, split, fit, gate, log, register.

    Returns {"run_id", "verdict", "metrics", "model_name", "model_version"}.
    """
    seed = int(config.get("seed", 42))
    data_version = str(config.get("data_version", "v1"))
    gate_margin = float(config.get("gate_margin", GATE_MARGIN_DEFAULT))
    model_name = config.get("model_name", "f1-tyre-model")
    artifacts_dir = config.get("artifacts_dir", "artifacts")
    protected_races = int(config.get("protected_races", 0))

    np.random.seed(seed)
    df = validate_training_df(df.copy())

    train, test = temporal_split(df)
    if train.empty or test.empty:
        raise ValueError("temporal split produced an empty train or test set")

    # Protected set (§6): oldest races held out from training to detect
    # forgetting when retraining on new data.
    protected_eval = df.iloc[:0]
    if protected_races > 0:
        train_races = (
            train[["circuit", "year"]].drop_duplicates().sort_values("year")
        )
        if len(train_races) > protected_races:
            protected_race_set = train_races.head(protected_races)
            train = train.merge(
                protected_race_set.assign(_protected=1),
                on=["circuit", "year"],
                how="left",
            )
            train = train[train["_protected"].isna()].drop(columns="_protected")
            protected_eval = df.merge(
                protected_race_set, on=["circuit", "year"], how="inner"
            )

    if train.empty:
        raise ValueError("training set is empty after holding out protected races")

    lightgbm = LightGBMModel()
    lightgbm.fit(train, seed=seed)

    # Fuel effect estimated from data (§5, §82): seconds per lap improvement
    # as fuel burns off. Stored on the model and logged with the run.
    fuel_effect = estimate_fuel_effect(train)
    lightgbm.fuel_effect_per_lap = fuel_effect

    baseline = BaselineB()
    baseline.fit(train)

    y_true = test["lap_time"].astype(float).to_numpy(dtype=float)
    lgb_pred = _predict_frame(lightgbm, test)
    base_pred = _predict_frame(baseline, test)

    test_mae = float(mae(pd.Series(y_true), pd.Series(lgb_pred)))
    baseline_mae = float(mae(pd.Series(y_true), pd.Series(base_pred)))
    test_rmse = float(rmse(pd.Series(y_true), pd.Series(lgb_pred)))

    # Protected-set evaluation (§6): forgetting detection on older races.
    prot_mae = None
    prot_rmse = None
    if not protected_eval.empty:
        y_prot_true = protected_eval["lap_time"].astype(float).to_numpy(dtype=float)
        lgb_prot_pred = _predict_frame(lightgbm, protected_eval)
        base_prot_pred = _predict_frame(baseline, protected_eval)
        prot_mae = float(mae(pd.Series(y_prot_true), pd.Series(lgb_prot_pred)))
        prot_rmse = float(rmse(pd.Series(y_prot_true), pd.Series(lgb_prot_pred)))
        base_prot_mae = float(mae(pd.Series(y_prot_true), pd.Series(base_prot_pred)))

    sane = _sanity_tests(lightgbm)
    passed = sane and test_mae <= baseline_mae * (1.0 - gate_margin)
    if prot_mae is not None:
        # Forgetting check: candidate on protected races must not be much worse
        # than baseline on the same races (50% tolerance).
        passed = passed and prot_mae <= base_prot_mae * 1.5
    verdict = "pass" if passed else "fail"

    metrics = {
        "test_mae": test_mae,
        "baseline_mae": baseline_mae,
        "test_rmse": test_rmse,
        "mae_margin": baseline_mae - test_mae,
        "fuel_effect_per_lap": fuel_effect,
    }
    if prot_mae is not None:
        metrics["protected_mae"] = prot_mae
        metrics["protected_rmse"] = prot_rmse

    tracker = RunTracker(artifacts_dir)
    run_id = tracker.start_run(
        params={
            "seed": seed,
            "data_version": data_version,
            "gate_margin": gate_margin,
            "n_train": len(train),
            "n_test": len(test),
        }
    )
    tracker.log_metrics(run_id, metrics)
    model_version = tracker.log_model(run_id, lightgbm, model_name)
    tracker.finish_run(run_id)

    card = generate_model_card(
        run_id=run_id,
        model_name=model_name,
        model_version=model_version,
        data_version=data_version,
        metrics=metrics,
        verdict=verdict,
        gate_margin=gate_margin,
        n_train=len(train),
        n_test=len(test),
    )

    os.makedirs(artifacts_dir, exist_ok=True)
    card_path = os.path.join(artifacts_dir, "model_cards", f"{run_id}.md")
    os.makedirs(os.path.dirname(card_path), exist_ok=True)
    with open(card_path, "w") as f:
        f.write(card)

    return {
        "run_id": run_id,
        "verdict": verdict,
        "metrics": metrics,
        "model_name": model_name,
        "model_version": model_version,
        "card_path": card_path,
    }
