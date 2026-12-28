"""Command line interface for the f1-data-engine.

Example:
    f1data ingest --year 2025 --meeting "Abu Dhabi" --session Race
"""

from __future__ import annotations

import click

import hashlib

from f1_data.ingest.client import OpenF1Client
from f1_data.ingest.writer import write_raw
from f1_data.silver import normalise
from f1_data.silver.normalise import normalise_endpoint, write_silver
from f1_data.quality.report import generate_quality_report
from f1_data.publish import write_manifest

ENDPOINTS = ("sessions", "drivers", "laps")
SCHEMA_VERSION = "1.0.0"


@click.group()
def cli():
    """f1data — F1 data engine CLI."""


@cli.command(name="ingest")
@click.option(
    "--year",
    required=True,
    type=int,
    help="Season year (OpenF1 historical data is free from 2023 onward).",
)
@click.option(
    "--meeting",
    required=True,
    help="Country name (OpenF1 `country_name` param), e.g. 'Abu Dhabi'.",
)
@click.option(
    "--session",
    required=True,
    help="Session name, e.g. Race, Qualifying, Sprint.",
)
def ingest(year: int, meeting: str, session: str) -> None:
    """Ingest one meeting/session from OpenF1: raw -> silver -> quality report -> manifest.

    Idempotent and re-runnable from raw: every step overwrites its own outputs.
    """
    client = OpenF1Client()
    with client:
        sessions = client.fetch(
            "sessions", {"year": year, "country_name": meeting, "session_name": session}
        )
        if isinstance(sessions, dict):
            sessions = [sessions]
        # Exact session_name match: OpenF1 may return sibling sessions (Practice,
        # Qualifying, Race) for the same meeting; pick the one asked for.
        matches = [s for s in sessions if s.get("session_name") == session]
        if not matches:
            raise click.ClickException(
                f"No OpenF1 session found for year={year} meeting={meeting!r} "
                f"session={session!r}"
            )
        session_key = matches[0]["session_key"]
        click.echo(f"Ingesting session {session_key} ({meeting} / {session}) ...")

        for endpoint in ENDPOINTS:
            data = client.fetch(endpoint, {"session_key": session_key})
            write_raw(session_key, endpoint, data)
            df = normalise_endpoint(session_key, endpoint)
            write_silver(df, session_key, endpoint)
            click.echo(f"  {endpoint}: {len(df)} rows -> silver")

        report = generate_quality_report(session_key)
        checksums: dict[str, str] = {}
        for endpoint in ENDPOINTS:
            parquet_path = normalise.SILVER_DIR / str(session_key) / f"{endpoint}.parquet"
            checksums[endpoint] = hashlib.md5(parquet_path.read_bytes()).hexdigest()
        write_manifest(
            session_key,
            schema_version=SCHEMA_VERSION,
            data_version=str(year),
            row_counts=report["row_counts"],
            checksums=checksums,
        )
        click.echo(f"Ingest complete for session {session_key}")


def main() -> None:
    cli()


if __name__ == "__main__":
    main()
