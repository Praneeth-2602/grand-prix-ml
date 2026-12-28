# Prediction service Dockerfile
FROM python:3.11-slim

WORKDIR /app

RUN pip install uv

COPY . ./
RUN uv pip install --system -e .

ENV PYTHONUNBUFFERED=1
ENV MLFLOW_TRACKING_URI=http://mlflow:5000
ENV KAFKA_BOOTSTRAP_SERVERS=kafka:9092

CMD ["python", "-m", "services.prediction_service.main"]
