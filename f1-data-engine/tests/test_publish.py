"""Tests for manifest.json publication."""

import json

from f1_data.publish import write_manifest


def test_write_manifest_contains_required_fields(tmp_path, monkeypatch):
    monkeypatch.setattr("f1_data.publish.DATA_DIR", tmp_path)
    path = write_manifest(
        123,
        "1.0.0",
        "20250101",
        {"sessions": 5, "laps": 67},
        {"sessions": "abc123", "laps": "def456"},
    )
    manifest = json.loads(path.read_text())
    assert manifest["schema_version"] == "1.0.0"
    assert manifest["data_version"] == "20250101"
    assert manifest["row_counts"] == {"sessions": 5, "laps": 67}
    assert manifest["checksums"] == {"sessions": "abc123", "laps": "def456"}
    assert path == tmp_path / "123" / "manifest.json"


def test_write_manifest_is_idempotent(tmp_path, monkeypatch):
    monkeypatch.setattr("f1_data.publish.DATA_DIR", tmp_path)
    write_manifest(123, "1.0.0", "20250101", {"sessions": 1}, {"sessions": "aaa"})
    first = (tmp_path / "123" / "manifest.json").read_text()
    write_manifest(123, "1.0.0", "20250101", {"sessions": 1}, {"sessions": "aaa"})
    assert (tmp_path / "123" / "manifest.json").read_text() == first
