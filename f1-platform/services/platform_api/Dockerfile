# Platform API Dockerfile
FROM python:3.11-slim

WORKDIR /app

RUN pip install uv

COPY . ./
RUN uv pip install --system -e .

ENV PYTHONUNBUFFERED=1

CMD ["python", "-m", "services.platform_api.main"]
