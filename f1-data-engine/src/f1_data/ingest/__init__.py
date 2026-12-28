"""ingest — OpenF1 client, rate limiting, raw writer.

Writes untouched JSON to data/raw/<session_key>/<endpoint>.json with fetch
timestamps. OpenF1 historical data is free from 2023 onward; fetch each
session only once and respect the OpenF1 rate limits.
"""
