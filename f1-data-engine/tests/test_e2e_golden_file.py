"""Golden-file end-to-end test: ingest the 2025 Abu Dhabi Race fixture with no network,
and assert the manifest reproduces the committed row counts and checksums."""

import json
from pathlib import Path

from click.testing import CliRunner
import f1_data.cli as c

FIXTURE = Path("tests/fixtures/2025_abu_dhabi_race")
EXPECTED = json.loads((FIXTURE / "expected.json").read_text())


def _stub_fetch(self, endpoint: str, params: dict | None = None):
    return json.loads((FIXTURE / f"{endpoint}.json").read_text())[endpoint]


def test_golden_file_reproduces_known_row_counts_and_checksums(tmp_path, monkeypatch):
    monkeypatch.setattr("f1_data.ingest.writer.DATA_DIR", tmp_path / "raw")
    monkeypatch.setattr("f1_data.silver.normalise.RAW_DIR", tmp_path / "raw")
    monkeypatch.setattr("f1_data.silver.normalise.SILVER_DIR", tmp_path / "silver")
    monkeypatch.setattr("f1_data.silver.normalise.SILVER_DIR", tmp_path / "silver")
    monkeypatch.setattr("f1_data.publish.DATA_DIR", tmp_path)
    monkeypatch.setattr("f1_data.cli.OpenF1Client.fetch", _stub_fetch)

    runner = CliRunner()
    result = runner.invoke(
        c.ingest,
        ["--year", "2025", "--meeting", "Abu Dhabi Grand Prix", "--session", "Race"],
    )
    assert result.exit_code == 0, result.output

    manifest = json.loads((tmp_path / "123" / "manifest.json").read_text())
    assert manifest["schema_version"] == "1.0.0"
    assert manifest["data_version"] == "2025"
    assert manifest == EXPECTED
