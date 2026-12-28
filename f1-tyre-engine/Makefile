# f1-tyre-engine Makefile

.PHONY: train test lint

train:
	uv run python -m f1_tyre.train --config configs/train.yaml

test:
	uv run pytest -q

lint:
	uv run ruff check src/f1_tyre tests
	uv run mypy src/f1_tyre
