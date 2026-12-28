# Stream processor service Dockerfile
FROM python:3.11-slim

WORKDIR /app

RUN pip install uv

COPY . ./
RUN uv pip install --system -e .

ENV PYTHONUNBUFFERED=1
ENV KAFKA_BOOTSTRAP_SERVERS=kafka:9092

CMD ["python", "-m", "services.stream_processor.main"]
