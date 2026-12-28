"""serve — FastAPI app, model loader.

Endpoints: /v1/predict/lap, /v1/predict/curve, /v1/predict/batch,
/v1/model/info, /v1/model/card, /v1/health, /v1/version.
Loads the model by registry stage (default `production`) and supports
pinning a version for shadow deployments.
"""

from .app import create_app, load_tyre_model

__all__ = ["create_app", "load_tyre_model"]
