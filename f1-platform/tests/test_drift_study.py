"""2026 drift study tests: report structure and retraining strategy configs (M6 Task 20)."""

import yaml


def test_drift_study_report_has_required_sections():
    """Drift study report covers Results, Sample sizes, Limits, Retraining strategies."""
    with open("studies/drift_2026/report/drift_study.md") as f:
        report = f.read()
    for section in ("Results", "Sample sizes", "Limits", "Retraining strategies"):
        assert section.lower() in report.lower()


def test_drift_study_config_has_retraining_strategies():
    """Drift study config defines never, every_race, on_drift, weighted strategies."""
    with open("studies/drift_2026/configs/drift_study.yaml") as f:
        config = yaml.safe_load(f)
    strategies = config.get("retraining_strategies", [])
    assert len(strategies) >= 4
    strategy_names = {s["name"] for s in strategies}
    assert {"never", "every_race", "on_drift", "weighted"}.issubset(strategy_names)
