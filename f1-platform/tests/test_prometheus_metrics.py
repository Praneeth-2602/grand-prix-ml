"""Prometheus metrics and alert rules tests (M4 Task 14)."""

import yaml


def test_prometheus_rules_have_required_alerts():
    """Alert rules define HighPredictionLatency, DriftDetected, ConsumerLagHigh."""
    with open("monitoring/prometheus/rules.yml") as f:
        rules = yaml.safe_load(f)
    alert_names = {
        a["alert"]
        for g in rules["groups"]
        for a in g["rules"]
        if a.get("alert")
    }
    assert "HighPredictionLatency" in alert_names
    assert "DriftDetected" in alert_names
    assert "ConsumerLagHigh" in alert_names


def test_metrics_module_exposes_prediction_latency():
    """Prometheus metrics module exposes a PREDICTION_LATENCY histogram."""
    from monitoring.prometheus.metrics import PREDICTION_LATENCY

    assert PREDICTION_LATENCY is not None
