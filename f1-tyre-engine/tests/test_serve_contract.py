"""OpenAPI contract test for the serve layer (M6).

Compares the FastAPI-generated OpenAPI document against the committed
contracts/openapi.json so the API contract stays stable and documented.
"""

from __future__ import annotations

import json
from pathlib import Path

from f1_tyre.serve import create_app

CONTRACT = Path(__file__).resolve().parents[1] / "contracts" / "openapi.json"


def test_generated_openapi_matches_committed_contract():
    app = create_app()
    generated = app.openapi()
    committed = json.loads(CONTRACT.read_text())

    # The committed contract must describe every endpoint the app exposes.
    assert set(committed["paths"]) == set(generated["paths"])
    expected_paths = {
        "/v1/health",
        "/v1/version",
        "/v1/model/info",
        "/v1/model/card",
        "/v1/predict/lap",
        "/v1/predict/curve",
        "/v1/predict/batch",
    }
    assert expected_paths.issubset(set(committed["paths"]))

    # Every successful response includes model_version.
    for path_ops in committed["paths"].values():
        for op in path_ops.values():
            responses = op.get("responses", {})
            for status, resp in responses.items():
                if not status.startswith("2"):
                    continue  # skip request bodies and error responses
                content = resp.get("content", {})
                for media in content.values():
                    schema = media.get("schema", {})
                    assert "model_version" in _schema_properties(
                        schema, generated
                    ), op


def _resolve(schema: dict, generated: dict) -> dict:
    if "$ref" in schema:
        node = generated
        for part in schema["$ref"].lstrip("#/").split("/"):
            node = node[part]
        return node
    return schema


def _schema_properties(schema: dict, generated: dict) -> set:
    schema = _resolve(schema, generated)
    props = set(schema.get("properties", {}))
    for key in ("allOf", "anyOf", "oneOf"):
        for sub in schema.get(key, []):
            props |= _schema_properties(sub, generated)
    return props
