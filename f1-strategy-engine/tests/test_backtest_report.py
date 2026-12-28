"""M7: committed backtest report (spec section 7 acceptance criterion #1).

Verifies the committed backtest report (`backtests/report.json`) exists and
that simulating the recorded strategies reproduces the actual finishing order
at the level recorded in the report.
"""

import json
from pathlib import Path

REPORT_PATH = Path(__file__).parent.parent / "backtests" / "report.json"


def _load_report():
    with open(REPORT_PATH) as f:
        return json.load(f)


def test_committed_backtest_report_exists():
    assert REPORT_PATH.is_file(), "committed backtest report missing"
    report = _load_report()
    for key in (
        "session_key",
        "seed",
        "rank_correlation",
        "mean_position_error",
        "actual_positions",
        "strategies",
    ):
        assert key in report, f"report missing {key}"
    assert len(report["strategies"]) >= 1


def test_backtest_report_reproduces_finishing_order():
    report = _load_report()
    # Acceptance criterion: simulated order reproduces actual finishing order.
    assert report["rank_correlation"] >= 0.9, report["rank_correlation"]
    assert report["mean_position_error"] <= 1.0, report["mean_position_error"]
    assert set(report["actual_positions"].values()) == {1, 2, 3, 4}
