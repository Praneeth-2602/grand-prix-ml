"""Retraining DAG tests: task structure and dependencies (M5 Task 16)."""

from pipelines.retraining_dag import dag


def test_retraining_dag_has_required_tasks():
    """DAG has ingest_check, data_validation, dataset_build, train, evaluate, register."""
    task_ids = {t.task_id for t in dag.tasks}
    required = {"ingest_check", "data_validation", "dataset_build", "train", "evaluate", "register"}
    assert required.issubset(task_ids)


def test_retraining_dag_task_order():
    """Train depends on dataset_build; register depends on evaluate."""
    train_task = next(t for t in dag.tasks if t.task_id == "train")
    upstream = {t.task_id for t in train_task.upstream_list}
    assert "dataset_build" in upstream

    register_task = next(t for t in dag.tasks if t.task_id == "register")
    upstream = {t.task_id for t in register_task.upstream_list}
    assert "evaluate" in upstream
