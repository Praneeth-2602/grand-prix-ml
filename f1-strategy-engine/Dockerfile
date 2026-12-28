# f1-strategy-engine — simulation core + strategy API.
# Build from the f1 project root (so the f1-tyre path dependency resolves):
#   docker build -f f1-strategy-engine/Dockerfile .
# Run:    docker run -p 8000:8000 f1-strategy-engine
FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1

WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends build-essential && rm -rf /var/lib/apt/lists/*

COPY f1-strategy-engine/pyproject.toml f1-strategy-engine/README.md ./
COPY f1-strategy-engine/src ./src
# f1-tyre is a path dependency of f1-strategy (pyproject.toml [tool.uv.sources]);
# expose it at /f1-tyre-engine so `uv pip install -e .` resolves it inside the container.
COPY f1-tyre-engine /f1-tyre-engine
RUN pip install uv
RUN uv pip install --system -e .

COPY f1-strategy-engine/contracts ./contracts
COPY f1-strategy-engine/configs ./configs

EXPOSE 8000
ENTRYPOINT ["uvicorn", "f1_strategy.serve.app:create_app", "--factory", "--host", "0.0.0.0", "--port", "8000"]
