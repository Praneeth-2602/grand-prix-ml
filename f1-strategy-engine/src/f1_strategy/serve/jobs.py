"""In-memory job store for async API jobs (spec section 8).

Thread-safe store mapping job id -> status / progress / result. Used by
``/v1/search`` (start a job, return id) and ``/v1/jobs/{id}`` (poll for
progress and final results).
"""

from __future__ import annotations

import threading
import uuid
from collections.abc import Callable
from dataclasses import dataclass, field
from typing import Any


@dataclass
class Job:
    id: str
    status: str = "queued"  # queued | running | completed | failed
    progress: float = 0.0
    result: Any = None
    error: str | None = None
    _lock: threading.Lock = field(default_factory=threading.Lock, repr=False)

    def update(
        self,
        *,
        status: str | None = None,
        progress: float | None = None,
        result: Any = None,
        error: str | None = None,
    ) -> None:
        with self._lock:
            if status is not None:
                self.status = status
            if progress is not None:
                self.progress = progress
            if result is not None:
                self.result = result
            if error is not None:
                self.error = error

    def snapshot(self) -> dict[str, Any]:
        with self._lock:
            return {
                "id": self.id,
                "status": self.status,
                "progress": self.progress,
                "result": self.result,
                "error": self.error,
            }


class JobStore:
    """Thread-safe in-memory job store."""

    def __init__(self) -> None:
        self._jobs: dict[str, Job] = {}
        self._lock = threading.Lock()

    def create(self) -> Job:
        job = Job(id=str(uuid.uuid4()))
        with self._lock:
            self._jobs[job.id] = job
        return job

    def get(self, job_id: str) -> Job | None:
        with self._lock:
            return self._jobs.get(job_id)

    def run(self, job_id: str, fn: Callable[[], Any]) -> None:
        job = self.get(job_id)
        if job is None:
            return

        def _run() -> None:
            job.update(status="running")
            try:
                result = fn()
                job.update(status="completed", progress=1.0, result=result)
            except Exception as exc:  # noqa: BLE001
                job.update(status="failed", error=str(exc))

        thread = threading.Thread(target=_run, daemon=True)
        thread.start()
