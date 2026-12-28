# f1-data-engine — FastAPI query API + replay producer.
# Build:  docker build -t f1-data-engine .
# Run:    docker run -p 8000:8000 -v <host-data-dir>:/app/data f1-data-engine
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

# Mount race data at runtime: docker run -v /path/to/data:/app/data
EXPOSE 8000
ENTRYPOINT ["python", "-m", "f1_data.cli"]
