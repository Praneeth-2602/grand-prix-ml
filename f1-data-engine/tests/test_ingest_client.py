from f1_data.ingest.writer import write_raw
from f1_data.ingest.client import OpenF1Client
import json
import httpx


def test_write_raw_creates_file_with_timestamp(tmp_path, monkeypatch):
    monkeypatch.setattr("f1_data.ingest.writer.DATA_DIR", tmp_path)
    path = write_raw(123, "sessions", {"session_key": 123})
    assert path.exists()
    payload = json.loads(path.read_text())
    assert payload["session_key"] == 123
    assert "fetched_at" in payload


def test_write_raw_uses_session_subdirectory(tmp_path, monkeypatch):
    monkeypatch.setattr("f1_data.ingest.writer.DATA_DIR", tmp_path)
    path = write_raw(123, "sessions", {"session_key": 123})
    assert path.parent.name == "123"


def test_openf1_client_fetch_returns_dict():
    def handler(request):
        return httpx.Response(200, json={"session_key": 123, "year": 2025})
    transport = httpx.MockTransport(handler)
    client = OpenF1Client()
    client._client = httpx.Client(
        base_url="https://api.openf1.org/v1", transport=transport
    )
    result = client.fetch("sessions", {})
    assert isinstance(result, dict)
    assert result["session_key"] == 123


def test_write_raw_handles_list_of_records(tmp_path, monkeypatch):
    """OpenF1 endpoints return lists; write_raw must accept them without crashing."""
    monkeypatch.setattr("f1_data.ingest.writer.DATA_DIR", tmp_path)
    records = [
        {"session_key": 123, "driver": "VER", "lap_number": 1},
        {"session_key": 123, "driver": "NOR", "lap_number": 1},
    ]
    path = write_raw(123, "laps", records)
    payload = json.loads(path.read_text())
    assert payload["laps"] == records
    assert "fetched_at" in payload


def test_fetch_retries_on_rate_limit_then_succeeds(monkeypatch):
    """429 responses are retried with backoff instead of failing immediately."""
    monkeypatch.setattr("f1_data.ingest.client.time.sleep", lambda s: None)
    calls = {"n": 0}

    def handler(request):
        calls["n"] += 1
        if calls["n"] < 3:
            return httpx.Response(429)
        return httpx.Response(200, json={"session_key": 1})

    transport = httpx.MockTransport(handler)
    client = OpenF1Client()
    client._client = httpx.Client(
        base_url="https://api.openf1.org/v1", transport=transport
    )
    result = client.fetch("sessions", {})
    assert result == {"session_key": 1}
    assert calls["n"] == 3


def test_fetch_caches_repeated_call():
    """The same endpoint+params is fetched from the network only once."""
    calls = {"n": 0}

    def handler(request):
        calls["n"] += 1
        return httpx.Response(200, json={"session_key": 1})

    transport = httpx.MockTransport(handler)
    client = OpenF1Client()
    client._client = httpx.Client(
        base_url="https://api.openf1.org/v1", transport=transport
    )
    assert client.fetch("sessions", {}) == {"session_key": 1}
    assert client.fetch("sessions", {}) == {"session_key": 1}
    assert calls["n"] == 1


def test_client_close_and_context_manager():
    client = OpenF1Client()
    client.close()
    assert client._client.is_closed
    with OpenF1Client() as managed:
        assert not managed._client.is_closed
    assert managed._client.is_closed
