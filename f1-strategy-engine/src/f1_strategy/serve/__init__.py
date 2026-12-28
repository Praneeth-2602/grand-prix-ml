"""serve — FastAPI app, job runner.

Endpoints: POST /v1/simulate, POST /v1/search, GET /v1/jobs/{id},
POST /v1/undercut, GET /v1/backtests, GET /v1/backtests/{run_id},
GET /v1/assumptions, GET /v1/health, GET /v1/version.
All responses include simulator_version, tyre_model_version, data_version and seed.
"""
