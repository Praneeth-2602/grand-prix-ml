"""Platform API: serves live predictions, monitoring results and registry state.

Endpoints per Spec f1-platform section 10:
- GET /v1/health — health check
- GET /v1/version — version info
- GET /v1/live/{session}/state — current race state and latest predictions
- GET /v1/live/{session}/events — SSE stream of predictions and alerts
- GET /v1/models — registry versions, stages, metrics, dataset versions
- POST /v1/models/{version}/rollback — guarded rollback
- POST /v1/models/{version}/promote — guarded promotion
- GET /v1/monitoring/drift — drift timeline
- GET /v1/monitoring/performance — performance timeline
- GET /v1/monitoring/health — system health
- GET /v1/pipeline/runs — retraining runs and gate results
- POST /v1/replay — start, pause, change speed or stop a replay
- GET /v1/audit — audit trail of promotions, rejections, rollbacks
- POST /v1/models/{version}/canary — set canary traffic share
- POST /v1/models/{version}/canary/promote — metric-gated canary promotion
"""

from __future__ import annotations

import uuid
from datetime import datetime, timezone

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel


class CanaryRequest(BaseModel):
    share: float

app = FastAPI(title="F1 Platform API", version="0.1.0")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])

# In-memory model registry: list of {version, stage, metrics, dataset_version}
_model_registry: list[dict] = [
    {"version": "v1.0", "stage": "Production", "metrics": {"mae": 1.2}, "dataset_version": "ds-2026"},
    {"version": "v1.1", "stage": "Staging", "metrics": {"mae": 1.1}, "dataset_version": "ds-2026"},
]

# Audit trail: list of {audit_id, action, version, stage, metrics, reason, timestamp}
_audit_trail: list[dict] = []

# Canary state: {version: {"share": float, "metrics": dict | None}}
_canary_state: dict[str, dict] = {}


def _audit(action: str, version: str, stage: str | None = None, reason: str = "") -> str:
    audit_id = str(uuid.uuid4())
    event = {
        "audit_id": audit_id,
        "action": action,
        "version": version,
        "stage": stage,
        "reason": reason,
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }
    _audit_trail.append(event)
    return audit_id


@app.get("/v1/health")
def health():
    return {"status": "ok"}


@app.get("/v1/version")
def version():
    return {"version": "0.1.0"}


@app.get("/v1/live/{session}/state")
def live_state(session: str):
    return {
        "session": session,
        "drivers": [],
        "predictions": [],
    }


@app.get("/v1/live/{session}/events")
def live_events(session: str):
    return {"session": session, "events": []}


@app.get("/v1/models")
def models():
    return {"models": list(_model_registry)}


@app.post("/v1/models/{version}/rollback")
def rollback(version: str):
    target = next((m for m in _model_registry if m["version"] == version), None)
    status = "accepted"
    if target is None:
        status = "not_found"
    else:
        # Demote current production version(s).
        for m in _model_registry:
            if m["stage"] == "Production":
                m["stage"] = "Archived"
        # Restore the previous production version (archived before target).
        previous = next(
            (m for m in _model_registry if m["version"] != version and m["stage"] == "Archived"),
            None,
        )
        if previous:
            previous["stage"] = "Production"
        else:
            target["stage"] = "Production"
    audit_id = _audit("rollback", version, "Production" if target else None, "rollback via API")
    return {
        "version": version,
        "action": "rollback",
        "status": status,
        "audit_id": audit_id,
    }


@app.post("/v1/models/{version}/promote")
def promote(version: str):
    target = next((m for m in _model_registry if m["version"] == version), None)
    if target is None:
        audit_id = _audit("promote", version, None, "version not found")
        return {
            "version": version,
            "action": "promote",
            "status": "not_found",
            "audit_id": audit_id,
        }

    # Guard: promote only from Staging or Shadow to Production.
    if target["stage"] not in ("Staging", "Shadow"):
        audit_id = _audit("promote", version, None, f"cannot promote from {target['stage']}")
        return {
            "version": version,
            "action": "promote",
            "status": "rejected",
            "reason": f"cannot promote from {target['stage']}",
            "audit_id": audit_id,
        }

    for m in _model_registry:
        if m["stage"] == "Production":
            m["stage"] = "Archived"
    target["stage"] = "Production"
    audit_id = _audit("promote", version, "Production", "promoted via API")
    return {
        "version": version,
        "action": "promote",
        "status": "accepted",
        "audit_id": audit_id,
    }


@app.get("/v1/monitoring/drift")
def monitoring_drift():
    return {"drift": []}


@app.get("/v1/monitoring/performance")
def monitoring_performance():
    return {"performance": []}


@app.get("/v1/monitoring/health")
def monitoring_health():
    return {"status": "ok"}


@app.get("/v1/pipeline/runs")
def pipeline_runs():
    return {"runs": []}


@app.post("/v1/replay")
def replay():
    return {"status": "accepted"}


@app.get("/v1/audit")
def audit():
    return {"events": list(_audit_trail)}


@app.post("/v1/models/{version}/canary")
def canary(version: str, request: CanaryRequest):
    share = request.share
    if not 0.0 <= share <= 1.0:
        return {"version": version, "action": "canary", "status": "rejected", "reason": "share must be between 0 and 1"}
    _canary_state[version] = {"share": share, "metrics": None}
    audit_id = _audit("canary", version, None, f"canary share set to {share}")
    return {"version": version, "action": "canary", "status": "accepted", "canary_share": share, "audit_id": audit_id}


@app.post("/v1/models/{version}/canary/promote")
def canary_promote(version: str):
    canary = _canary_state.get(version)
    if canary is None or canary["metrics"] is None:
        raise HTTPException(status_code=400, detail="no canary metrics yet")
    target = next((m for m in _model_registry if m["version"] == version), None)
    if target is None:
        return {"version": version, "action": "canary_promote", "status": "not_found"}
    for m in _model_registry:
        if m["stage"] == "Production":
            m["stage"] = "Archived"
    target["stage"] = "Production"
    audit_id = _audit("canary_promote", version, "Production", "promoted via canary")
    return {"version": version, "action": "canary_promote", "status": "accepted", "audit_id": audit_id}


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(app, host="0.0.0.0", port=8000)
