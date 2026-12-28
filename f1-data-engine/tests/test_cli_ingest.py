"""End-to-end test for the f1data ingest CLI (no network: fetch is stubbed)."""

import json

from click.testing import CliRunner

from f1_data.cli import ingest

SESSIONS_PAGE = [
    {
        "session_key": 123,
        "year": 2025,
        "country_name": "Abu Dhabi",
        "session_name": "Race",
        "date_start": "2025-12-07T13:00:00Z",
        "date_end": "2025-12-07T15:00:00Z",
    }
]

DRIVERS = [
    {"session_key": 123, "driver": "VER", "name": "Max Verstappen", "team": "Red Bull"},
    {"session_key": 123, "driver": "NOR", "name": "Lando Norris", "team": "McLaren"},
]

LAPS = [
    {
        "session_key": 123,
        "driver": "VER",
        "lap_number": 1,
        "lap_time": 90.5,
        "date_start": "2025-12-07T13:00:00Z",
    },
    {
        "session_key": 123,
        "driver": "NOR",
        "lap_number": 1,
        "lap_time": 91.2,
        "date_start": "2025-12-07T13:00:00Z",
    },
]


def _stub_fetch(self, endpoint: str, params: dict | None = None):
    if endpoint == "sessions":
        return SESSIONS_PAGE
    if endpoint == "drivers":
        return DRIVERS
    if endpoint == "laps":
        return LAPS
    return []


def test_ingest_runs_end_to_end(tmp_path, monkeypatch):
    monkeypatch.setattr("f1_data.cli.OpenF1Client.fetch", _stub_fetch)
    monkeypatch.setattr("f1_data.ingest.writer.DATA_DIR", tmp_path / "raw")
    monkeypatch.setattr("f1_data.silver.normalise.RAW_DIR", tmp_path / "raw")
    monkeypatch.setattr("f1_data.silver.normalise.SILVER_DIR", tmp_path / "silver")
    monkeypatch.setattr("f1_data.publish.DATA_DIR", tmp_path)

    runner = CliRunner()
    result = runner.invoke(
        ingest,
        ["--year", "2025", "--meeting", "Abu Dhabi Grand Prix", "--session", "Race"],
    )
    assert result.exit_code == 0, result.output
    assert "complete" in result.output.lower()

    # Raw JSON was written per endpoint.
    assert (tmp_path / "raw" / "123" / "sessions.json").exists()
    assert (tmp_path / "raw" / "123" / "drivers.json").exists()
    assert (tmp_path / "raw" / "123" / "laps.json").exists()

    # Silver Parquet was written per endpoint.
    assert (tmp_path / "silver" / "123" / "sessions.parquet").exists()
    assert (tmp_path / "silver" / "123" / "drivers.parquet").exists()
    assert (tmp_path / "silver" / "123" / "laps.parquet").exists()

    # Manifest seals the session.
    manifest = json.loads((tmp_path / "123" / "manifest.json").read_text())
    assert manifest["schema_version"] == "1.0.0"
    assert manifest["data_version"] == "2025"
    assert manifest["row_counts"] == {"sessions": 1, "drivers": 2, "laps": 2}
    assert "checksums" in manifest

    # Re-run is idempotent: same outputs, no crash.
    result = runner.invoke(
        ingest,
        ["--year", "2025", "--meeting", "Abu Dhabi Grand Prix", "--session", "Race"],
    )
    assert result.exit_code == 0, result.output


def test_ingest_selects_exact_session_name(tmp_path, monkeypatch):
    """Exact session_name match: requesting 'Race' must not fall back to 'Practice'."""
    sessions = [
        {"session_key": 111, "year": 2025, "country_name": "Abu Dhabi", "session_name": "Practice"},
        {"session_key": 123, "year": 2025, "country_name": "Abu Dhabi", "session_name": "Race"},
    ]

    def stub_fetch(self, endpoint: str, params: dict | None = None):
        if endpoint == "sessions":
            return sessions
        if endpoint == "drivers":
            return DRIVERS
        if endpoint == "laps":
            return LAPS
        return []

    monkeypatch.setattr("f1_data.cli.OpenF1Client.fetch", stub_fetch)
    monkeypatch.setattr("f1_data.ingest.writer.DATA_DIR", tmp_path / "raw")
    monkeypatch.setattr("f1_data.silver.normalise.RAW_DIR", tmp_path / "raw")
    monkeypatch.setattr("f1_data.silver.normalise.SILVER_DIR", tmp_path / "silver")
    monkeypatch.setattr("f1_data.publish.DATA_DIR", tmp_path)

    runner = CliRunner()
    result = runner.invoke(
        ingest,
        ["--year", "2025", "--meeting", "Abu Dhabi Grand Prix", "--session", "Race"],
    )
    assert result.exit_code == 0, result.output
    manifest = json.loads((tmp_path / "123" / "manifest.json").read_text())
    assert manifest["data_version"] == "2025"
