# f1-tyre-engine — training entry point + prediction API.
# Build:  docker build -t f1-tyre-engine .
# Train:  docker run -v <gold-data-dir>:/app/data f1-tyre-engine python -m f1_tyre.train --config configs/<name>.yaml
FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1

WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends build-essential && rm -rf /var/lib/apt/lists/*

COPY pyproject.toml README.md ./
COPY src ./src
RUN pip install uv
RUN uv pip install --system -e .

COPY contracts ./contracts
COPY configs ./configs
COPY artifacts ./artifacts

EXPOSE 8000
ENTRYPOINT ["uvicorn", "f1_tyre.serve.app:create_app", "--factory", "--host", "0.0.0.0", "--port", "8000"]
