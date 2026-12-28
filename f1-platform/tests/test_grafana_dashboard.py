"""Grafana dashboard tests: panel structure validation (M4 Task 15)."""

import json


def test_grafana_dashboard_has_required_panels():
    """Dashboard has panels for prediction latency, drift status, model versions."""
    with open("monitoring/grafana/dashboards/platform.json") as f:
        dashboard = json.load(f)
    panel_titles = {p.get("title") for p in dashboard.get("panels", [])}
    assert "Prediction Latency" in panel_titles
    assert "Drift Status" in panel_titles
    assert "Model Versions" in panel_titles
