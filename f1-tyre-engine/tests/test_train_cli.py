"""Tests for the `python -m f1_tyre.train` CLI entry point (§3.2)."""


def test_train_cli_entry_point():
    import subprocess, sys

    result = subprocess.run(
        [sys.executable, "-m", "f1_tyre.train", "--help"],
        capture_output=True,
        text=True,
    )
    assert result.returncode == 0
    assert "--config" in result.stdout
