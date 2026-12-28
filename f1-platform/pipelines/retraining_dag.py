"""Retraining DAG: ingest check, validation, dataset build, train, evaluate, register.

Defines a lightweight DAG (Prefect/Airflow-compatible interface) for the
retraining pipeline per Spec f1-platform section 8. Triggers: after each race
weekend, on drift alert, or manual.
"""

from __future__ import annotations

from typing import Any


def evaluate_candidate(
    candidate_metrics: dict[str, float],
    production_metrics: dict[str, float],
    protected_set_metrics: dict[str, float] | None = None,
) -> bool:
    """Gate a candidate model against production.

    The candidate must:
    1. Beat production on holdout MAE.
    2. Not regress on the protected set (older races) beyond a 10% tolerance.

    Returns True if the candidate passes all gates, False otherwise.
    """
    candidate_mae = candidate_metrics.get("mae", float("inf"))
    production_mae = production_metrics.get("mae", float("inf"))

    # Gate 1: candidate must beat production on holdout.
    if candidate_mae >= production_mae:
        return False

    # Gate 2: candidate must not regress on protected set beyond 10% tolerance.
    candidate_protected = candidate_metrics.get("protected_set_mae", float("inf"))
    production_protected = production_metrics.get("protected_set_mae", float("inf"))
    if production_protected > 0 and candidate_protected > production_protected * 1.1:
        return False

    return True


class Task:
    """A DAG task with an id and optional upstream dependencies."""

    def __init__(self, task_id: str, upstream: list["Task"] | None = None, **kwargs: Any):
        self.task_id = task_id
        self.upstream_list: list[Task] = upstream or []
        self.kwargs = kwargs


# Build the DAG: ingest_check -> data_validation -> dataset_build -> train ->
# evaluate -> register
ingest_check = Task("ingest_check")
data_validation = Task("data_validation", upstream=[ingest_check])
dataset_build = Task("dataset_build", upstream=[data_validation])
train = Task("train", upstream=[dataset_build])
evaluate = Task("evaluate", upstream=[train])
register = Task("register", upstream=[evaluate])

dag = type(
    "DAG",
    (),
    {
        "tasks": [
            ingest_check,
            data_validation,
            dataset_build,
            train,
            evaluate,
            register,
        ],
    },
)()
