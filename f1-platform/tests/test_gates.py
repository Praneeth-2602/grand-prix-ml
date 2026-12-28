"""Gate tests: bad candidate rejected, good candidate promoted (M5 Task 17)."""

from pipelines.retraining_dag import evaluate_candidate


def test_gate_rejects_bad_candidate():
    """A candidate with worse MAE than production is rejected."""
    candidate = {"mae": 2.5, "protected_set_mae": 3.0}
    production = {"mae": 1.0, "protected_set_mae": 1.1}
    assert evaluate_candidate(candidate, production) is False


def test_gate_promotes_good_candidate():
    """A candidate with better MAE than production and no protected-set regression is promoted."""
    candidate = {"mae": 0.8, "protected_set_mae": 0.9}
    production = {"mae": 1.0, "protected_set_mae": 1.1}
    assert evaluate_candidate(candidate, production) is True


def test_gate_rejects_protected_set_regression():
    """A candidate that regresses on the protected set is rejected even with better holdout MAE."""
    candidate = {"mae": 0.9, "protected_set_mae": 2.0}
    production = {"mae": 1.0, "protected_set_mae": 1.1}
    assert evaluate_candidate(candidate, production) is False
