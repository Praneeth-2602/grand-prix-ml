# f1-data-engine M1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ingest one F1 race from OpenF1 into raw JSON and silver Parquet, with a per-session quality report — the M1 milestone of f1-data-engine.

**Architecture:** Two-stage pipeline: ingest fetches untouched OpenF1 JSON per endpoint into `data/raw/<session_key>/<endpoint>.json`; silver reads raw, deduplicates, aligns all timestamps to one UTC session clock, and writes typed Parquet. Schemas (Pydantic/Pandera) live in `f1_data.schemas`; quality checks (missing drivers, location/telemetry gaps, `gap_flag`) produce a per-session report. CLI entry `f1data ingest --year --meeting --session` orchestrates. Everything idempotent and re-runnable from raw.

**Tech Stack:** Python 3.11+, FastAPI, DuckDB, Parquet (pyarrow), Pandera, Pydantic, httpx, pytest

**Spec:** `f1-data-engine/docs/superpowers/specs/2026-12-22-f1-data-engine-design.md` (and `Spec f1-data-engine (Engine 1).md` at repo root)

## Global Constraints
- OpenF1 only — no FastF1/F1 TV
- Fetch each session only once; respect OpenF1 rate limits
- Idempotent and re-runnable from raw
- One session clock — all timestamps converted to a common UTC basis
- `gap_flag` stored instead of silent interpolation across long gaps
- `manifest.json` with `schema_version`, `data_version`, row counts, checksums
- Python >=3.11
- CLI: `f1data ingest --year <Y> --meeting <name> --session Race`

## Review Focus
1. Missing drivers per session → quality report flags them (Task 4)
2. Location gaps across endpoints → `gap_flag` stored, no silent interpolation (Task 4)
3. Telemetry gaps → `gap_flag` stored (Task 4)
4. Rate limits / fetch once → caching + backoff, idempotent re-run (Task 2)
5. Final classification / pit counts vs official results → reconciliation logged (Task 4)

## File Structure

Create:
- `src/f1_data/schemas/raw.py` — Pydantic models for raw OpenF1 endpoints
- `src/f1_data/schemas/silver.py` — Pandera schemas for silver tables
- `src/f1_data/ingest/client.py` — OpenF1 HTTP client with rate limiting + backoff
- `src/f1_data/ingest/writer.py` — raw JSON writer to `data/raw/<session_key>/<endpoint>.json`
- `src/f1_data/silver/normalise.py` — normalisation: dedup, UTC session clock, Parquet output
- `src/f1_data/quality/checks.py` — missing drivers, location/telemetry gap detection, `gap_flag`
- `src/f1_data/quality/report.py` — per-session quality report + classification/pit-count reconciliation
- `src/f1_data/publish.py` — manifest.json writer

Modify:
- `src/f1_data/cli.py:1-` — implement `f1data ingest` command orchestrating the pipeline

Tests:
- `tests/test_schemas.py`
- `tests/test_ingest_client.py`
- `tests/test_silver_normalise.py`
- `tests/test_quality_checks.py`
- `tests/test_cli_ingest.py`
- `tests/fixtures/2025_abu_dhabi_race/` — golden-file fixture for end-to-end test

---

### Task 1: Schemas (raw Pydantic + silver Pandera)

**Files:**
- Create: `src/f1_data/schemas/raw.py`
- Create: `src/f1_data/schemas/silver.py`
- Test: `tests/test_schemas.py`

**Interfaces:**
- Consumes: nothing (pure schema definitions)
- Produces: `RawSession`, `RawDriver`, `RawLap` Pydantic models; `SilverSessionsSchema`, `SilverLapsSchema` Pandera schemas

- [ ] **Step 1: Write the failing test**

```python
from f1_data.schemas.raw import RawSession

def test_raw_session_validates():
    s = RawSession(session_key=123, year=2025, meeting_name="Abu Dhabi Grand Prix", session_name="Race")
    assert s.session_key == 123

def test_raw_session_rejects_bad_year():
    try:
        RawSession(session_key=1, year=1900, meeting_name="x", session_name="Race")
        assert False, "should have raised"
    except Exception:
        pass
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pytest tests/test_schemas.py -v`
Expected: FAIL — `RawSession` / `SilverLapsSchema` not defined

- [ ] **Step 3: Implement `RawSession`, `RawDriver`, `RawLap` in `src/f1_data/schemas/raw.py` and `SilverSessionsSchema`, `SilverLapsSchema` in `src/f1_data/schemas/silver.py`**

Pydantic models mirroring OpenF1 response fields; Pandera schemas with required columns and types for silver tables.

- [ ] **Step 4: Run test to verify it passes**

Run: `pytest tests/test_schemas.py -v`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/f1_data/schemas/raw.py src/f1_data/schemas/silver.py tests/test_schemas.py
git commit -m "feat: add raw and silver schemas"
```

---

### Task 2: OpenF1 client with rate limiting + raw writer

**Files:**
- Create: `src/f1_data/ingest/client.py`
- Create: `src/f1_data/ingest/writer.py`
- Test: `tests/test_ingest_client.py`

**Interfaces:**
- Consumes: nothing external (constructs httpx client)
- Produces: `OpenF1Client.fetch(endpoint: str, params: dict) -> dict`; `write_raw(session_key: int, endpoint: str, data: dict) -> Path`

- [ ] **Step 1: Write the failing test**

```python
from f1_data.ingest.writer import write_raw
import json

def test_write_raw_creates_file_with_timestamp(tmp_path):
    # monkeypatch DATA_DIR to tmp_path
    ...
    path = write_raw(123, "sessions", {"session_key": 123})
    assert path.exists()
    payload = json.loads(path.read_text())
    assert payload["session_key"] == 123
    assert "fetched_at" in payload
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pytest tests/test_ingest_client.py -v`
Expected: FAIL — `write_raw` / `OpenF1Client` not defined

- [ ] **Step 3: Implement `OpenF1Client.fetch` in `client.py` and `write_raw` in `writer.py`**

`fetch` uses httpx with caching + backoff, respects OpenF1 rate limits, fetches each session once. `write_raw` writes untouched JSON plus `fetched_at` timestamp to `data/raw/<session_key>/<endpoint>.json`.

- [ ] **Step 4: Run test to verify it passes**

Run: `pytest tests/test_ingest_client.py -v`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/f1_data/ingest/client.py src/f1_data/ingest/writer.py tests/test_ingest_client.py
git commit -m "feat: add OpenF1 client and raw writer"
```

---

### Task 3: Silver normalisation (dedup + UTC session clock + Parquet)

**Files:**
- Create: `src/f1_data/silver/normalise.py`
- Test: `tests/test_silver_normalise.py`

**Interfaces:**
- Consumes: raw JSON written by Task 2 (`write_raw` output)
- Produces: `normalise_endpoint(session_key: int, endpoint: str) -> pd.DataFrame`; `write_silver(df, session_key, endpoint) -> Path`; `align_to_session_clock(df) -> pd.DataFrame`

- [ ] **Step 1: Write the failing test**

```python
import pandas as pd
from f1_data.silver.normalise import normalise_endpoint, write_silver

def test_normalise_endpoint_returns_utc_timestamps():
    df = normalise_endpoint(123, "sessions")
    assert pd.api.types.is_datetime64_any_dtype(df["date_start"])
    assert df["date_start"].dt.tz is not None  # UTC

def test_write_silver_writes_parquet(tmp_path):
    ...
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pytest tests/test_silver_normalise.py -v`
Expected: FAIL — `normalise_endpoint` / `write_silver` not defined

- [ ] **Step 3: Implement `normalise_endpoint`, `write_silver`, `align_to_session_clock` in `src/f1_data/silver/normalise.py`**

Reads raw JSON per endpoint, deduplicates, aligns all timestamps to a common UTC session clock, writes typed Parquet to `data/silver/<session_key>/<endpoint>.parquet`.

- [ ] **Step 4: Run test to verify it passes**

Run: `pytest tests/test_silver_normalise.py -v`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/f1_data/silver/normalise.py tests/test_silver_normalise.py
git commit -m "feat: add silver normalisation with UTC session clock"
```

---

### Task 4: Quality checks + per-session report

**Files:**
- Create: `src/f1_data/quality/checks.py`
- Create: `src/f1_data/quality/report.py`
- Test: `tests/test_quality_checks.py`

**Interfaces:**
- Consumes: silver Parquet output from Task 3
- Produces: `check_missing_drivers(...) -> list[str]`; `detect_gaps(df) -> pd.DataFrame` (adds `gap_flag`); `generate_quality_report(session_key: int) -> dict`

- [ ] **Step 1: Write the failing test**

```python
from f1_data.quality.report import generate_quality_report

def test_quality_report_flags_missing_drivers():
    report = generate_quality_report(123)
    assert "missing_drivers" in report
    assert isinstance(report["missing_drivers"], list)

def test_quality_report_records_gaps():
    report = generate_quality_report(123)
    assert "gap_flags" in report
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pytest tests/test_quality_checks.py -v`
Expected: FAIL — `generate_quality_report` not defined

- [ ] **Step 3: Implement `check_missing_drivers`, `detect_gaps`, `generate_quality_report`**

Flags missing drivers per session; stores `gap_flag` instead of silent interpolation across long gaps; reconciles final classification / pit counts vs official results; logs differences.

- [ ] **Step 4: Run test to verify it passes**

Run: `pytest tests/test_quality_checks.py -v`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/f1_data/quality/checks.py src/f1_data/quality/report.py tests/test_quality_checks.py
git commit -m "feat: add quality checks and per-session report"
```

---

### Task 5: manifest.json publication

**Files:**
- Create: `src/f1_data/publish.py`
- Test: `tests/test_publish.py` (or include in test_cli_ingest)

**Interfaces:**
- Consumes: row counts and checksums from Tasks 2–4
- Produces: `write_manifest(session_key, schema_version, data_version, row_counts, checksums) -> Path`

- [ ] **Step 1: Write the failing test**

```python
from f1_data.publish import write_manifest
import json

def test_write_manifest_contains_required_fields():
    path = write_manifest(123, "1.0.0", "20250101", {"sessions": 5}, {"sessions": "abc123"})
    manifest = json.loads(path.read_text())
    assert manifest["schema_version"] == "1.0.0"
    assert manifest["data_version"] == "20250101"
    assert "row_counts" in manifest
    assert "checksums" in manifest
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pytest tests/test_publish.py -v`
Expected: FAIL — `write_manifest` not defined

- [ ] **Step 3: Implement `write_manifest` in `src/f1_data/publish.py`**

Writes `manifest.json` with `schema_version`, `data_version`, row counts, checksums to the session's data directory.

- [ ] **Step 4: Run test to verify it passes**

Run: `pytest tests/test_publish.py -v`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/f1_data/publish.py tests/test_publish.py
git commit -m "feat: add manifest.json publication"
```

---

### Task 6: CLI ingest command orchestrating the pipeline

**Files:**
- Modify: `src/f1_data/cli.py`
- Test: `tests/test_cli_ingest.py`

**Interfaces:**
- Consumes: `OpenF1Client.fetch` (Task 2), `normalise_endpoint`/`write_silver` (Task 3), `generate_quality_report` (Task 4), `write_manifest` (Task 5)
- Produces: `f1data ingest --year <Y> --meeting <name> --session Race` end-to-end

- [ ] **Step 1: Write the failing test**

```python
from click.testing import CliRunner
from f1_data.cli import ingest

def test_ingest_runs_end_to_end():
    runner = CliRunner()
    result = runner.invoke(ingest, ["--year", "2025", "--meeting", "Abu Dhabi Grand Prix", "--session", "Race"])
    assert result.exit_code == 0
    assert "ingest" in result.output.lower() or "complete" in result.output.lower()
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pytest tests/test_cli_ingest.py -v`
Expected: FAIL — `ingest` command not implemented in `cli.py`

- [ ] **Step 3: Implement `ingest` command in `src/f1_data/cli.py`**

Orchestrates: fetch raw → write raw → normalise → write silver → quality report → manifest. Idempotent and re-runnable from raw.

- [ ] **Step 4: Run test to verify it passes**

Run: `pytest tests/test_cli_ingest.py -v`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/f1_data/cli.py tests/test_cli_ingest.py
git commit -m "feat: implement f1data ingest CLI command"
```

---

### Task 7: Golden-file end-to-end test + CI verification

**Files:**
- Create: `tests/fixtures/2025_abu_dhabi_race/` — recorded fixture session
- Create: `tests/test_e2e_golden_file.py`
- Modify: `tests/test_schemas.py` (no change — already created), ensure all tests run

**Interfaces:**
- Consumes: all of Tasks 1–6
- Produces: end-to-end golden-file test reproducing known row counts/checksums with no network

- [ ] **Step 1: Write the failing test**

```python
def test_golden_file_reproduces_known_row_counts():
    runner = CliRunner()
    result = runner.invoke(ingest, ["--year", "2025", "--meeting", "Abu Dhabi Grand Prix", "--session", "Race"])
    assert result.exit_code == 0
    # compare against committed fixture row counts / checksums
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pytest tests/test_e2e_golden_file.py -v`
Expected: FAIL — no fixture / test not implemented

- [ ] **Step 3: Create fixture and implement golden-file test**

Record a small fixture session (no network), then assert known row counts and checksums match.

- [ ] **Step 4: Run full test suite and lint/type checks**

Run: `pytest tests/ -v` then `ruff check src/ tests/` then `mypy src/`
Expected: all PASS

- [ ] **Step 5: Commit**

```bash
git add tests/fixtures/ tests/test_e2e_golden_file.py
git commit -m "feat: add golden-file end-to-end test and CI verification"
```

---

## Self-Review

**Spec coverage:** Every M1 requirement in the design doc maps to a task:
- Ingest raw JSON → Task 2
- Silver Parquet + session clock → Task 3
- Schemas → Task 1
- Quality checks + gap_flag → Task 4
- manifest.json → Task 5
- CLI `f1data ingest` → Task 6
- Tests + golden-file → Task 7
- CI (ruff, mypy, pytest) → Task 7 Step 4

**Step scan:** Each step is one action with a checkable result (test name + assertions, exact signature + file, run command + expected output). No TBD lines; no function bodies the signature and tests already determine.

**Type consistency:** `write_raw(session_key: int, endpoint: str, data: dict) -> Path` (Task 2) feeds `normalise_endpoint(session_key: int, endpoint: str) -> pd.DataFrame` (Task 3) feeds `generate_quality_report(session_key: int) -> dict` (Task 4) feeds `write_manifest(...)` (Task 5). `cli.py` `ingest` orchestrates all.

**Review Focus:** all five failure modes are pinned to tasks 2–4 as noted above.

**Proportion:** plan is concise relative to the spec; code blocks are signatures/test assertions only, not transcripts.

---

Plan complete and saved to `f1-data-engine/docs/superpowers/plans/2026-12-22-f1-data-engine-m1-plan.md`.

Please review the plan. Does it capture what you want for f1-data-engine M1?
