"""Evaluation harness for tyre degradation models (M2).

MAE/RMSE metrics, leave-one-race-out cross validation, and temporal train/test split.
Per spec section 6 (evaluation) and section 4.3 (splits).
"""

from __future__ import annotations

import numpy as np
import pandas as pd

from ..api_types import LapContext


def mae(y_true: pd.Series, y_pred: pd.Series) -> float:
    """Mean absolute error."""
    return float(np.abs(y_true - y_pred).mean())


def rmse(y_true: pd.Series, y_pred: pd.Series) -> float:
    """Root mean squared error."""
    return float(np.sqrt(np.mean((y_true - y_pred) ** 2)))


def evaluate(model, df: pd.DataFrame) -> dict:
    """Fit `model` on `df`, predict on `df`, return {mae, rmse}.

    In-sample evaluation: useful for quick model comparison before CV.
    """
    model.fit(df)
    y_pred = [model.predict(LapContext(circuit=r["circuit"], year=int(r["year"]), driver=r["driver"]), int(r["tyre_age"]), str(r.get("compound", "SOFT"))) for _, r in df.iterrows()]
    y_true = df["lap_time"].astype(float)
    y_pred_series = pd.Series(y_pred, index=y_true.index)
    return {"mae": mae(y_true, y_pred_series), "rmse": rmse(y_true, y_pred_series)}


def leave_one_race_out_cv(model, df: pd.DataFrame) -> list[dict]:
    """Leave-one-race-out cross validation.

    For each unique (circuit, year) race, train on all other races and test
    on the held-out race. Returns per-race {race, mae, rmse}.
    """
    results = []
    races = df[["circuit", "year"]].drop_duplicates()
    for _, race in races.iterrows():
        circuit = race["circuit"]
        year = race["year"]
        test_mask = (df["circuit"] == circuit) & (df["year"] == year)
        train_df = df[~test_mask]
        test_df = df[test_mask]
        m = type(model)()
        m.fit(train_df)
        y_pred = [m.predict(LapContext(circuit=r["circuit"], year=int(r["year"]), driver=r["driver"]), int(r["tyre_age"]), str(r.get("compound", "SOFT"))) for _, r in test_df.iterrows()]
        y_true = test_df["lap_time"].astype(float)
        y_pred_series = pd.Series(y_pred, index=y_true.index)
        results.append({
            "race": (circuit, int(year)),
            "mae": mae(y_true, y_pred_series),
            "rmse": rmse(y_true, y_pred_series),
        })
    return results


def temporal_split(df: pd.DataFrame) -> tuple[pd.DataFrame, pd.DataFrame]:
    """Temporal train/test split: train on earlier years, test on the latest year.

    Per spec section 4.3: never split randomly by lap; use temporal test.
    """
    latest_year = int(df["year"].max())
    train = df[df["year"] < latest_year].copy()
    test = df[df["year"] == latest_year].copy()
    return train, test
