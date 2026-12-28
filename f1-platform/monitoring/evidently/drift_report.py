"""Evidently-based drift reports for data and prediction drift (M4 Task 13).

Generates a drift report comparing a reference dataset against a current
dataset. Falls back to a simple statistical comparison when Evidently is not
available.
"""

from __future__ import annotations

from typing import Any


def _ks_statistic(ref: list[float], cur: list[float]) -> float:
    """Two-sample Kolmogorov-Smirnov statistic (simplified)."""
    if not ref or not cur:
        return 0.0
    ref_sorted = sorted(ref)
    cur_sorted = sorted(cur)
    n_ref = len(ref_sorted)
    n_cur = len(cur_sorted)
    all_vals = sorted(set(ref_sorted + cur_sorted))
    max_diff = 0.0
    for val in all_vals:
        f_ref = sum(1 for x in ref_sorted if x <= val) / n_ref
        f_cur = sum(1 for x in cur_sorted if x <= val) / n_cur
        max_diff = max(max_diff, abs(f_ref - f_cur))
    return max_diff


def generate_drift_report(
    reference: list[dict[str, Any]],
    current: list[dict[str, Any]],
) -> dict[str, Any]:
    """Compare reference vs current and return a drift report.

    Returns {"drift_detected": bool, "features": {name: {"drift": bool, ...}}}.
    Uses Evidently when available; otherwise falls back to a KS-test-based
    comparison per numeric feature.
    """
    try:
        from evidently.report import Report
        from evidently.metric_preset import DataDriftPreset

        import pandas as pd

        ref_df = pd.DataFrame(reference)
        cur_df = pd.DataFrame(current)
        report = Report(metrics=[DataDriftPreset()])
        report.run(reference_data=ref_df, current_data=cur_df)
        result = report.as_dict()
        drift_detected = bool(result.get("metrics", [{}])[0].get("result", {}).get("dataset_drift", False))
        return {"drift_detected": drift_detected, "features": {}, "source": "evidently"}
    except Exception:
        pass

    # Fallback: simple per-feature KS test.
    if not reference or not current:
        return {"drift_detected": False, "features": {}, "source": "fallback-empty"}

    feature_names = list(reference[0].keys())
    features: dict[str, Any] = {}
    any_drift = False

    for name in feature_names:
        ref_vals = [r.get(name) for r in reference if isinstance(r.get(name), (int, float))]
        cur_vals = [c.get(name) for c in current if isinstance(c.get(name), (int, float))]
        if not ref_vals or not cur_vals:
            continue
        ks = _ks_statistic(ref_vals, cur_vals)
        # Drift threshold: KS statistic > 0.2 indicates meaningful shift.
        drift = ks > 0.2
        if drift:
            any_drift = True
        features[name] = {"drift": drift, "ks_statistic": round(ks, 4)}

    return {"drift_detected": any_drift, "features": features, "source": "fallback"}
