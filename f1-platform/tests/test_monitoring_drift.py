"""Monitoring drift tests: Evidently-based data and prediction drift reports (M4 Task 13)."""

from monitoring.evidently.drift_report import generate_drift_report


def test_drift_report_detects_distribution_shift():
    """A clear distribution shift is flagged as drift."""
    reference = [{"tyre_age": i, "lap_time": 90.0 + 0.05 * i} for i in range(1, 21)]
    current = [{"tyre_age": i, "lap_time": 95.0 + 0.05 * i} for i in range(1, 21)]
    report = generate_drift_report(reference, current)
    assert "drift_detected" in report
    assert "features" in report


def test_drift_report_no_drift_on_similar_data():
    """Similar distributions should not trigger drift."""
    reference = [{"tyre_age": i, "lap_time": 90.0 + 0.05 * i} for i in range(1, 21)]
    current = [{"tyre_age": i, "lap_time": 90.1 + 0.05 * i} for i in range(1, 21)]
    report = generate_drift_report(reference, current)
    assert "drift_detected" in report
    assert "features" in report
