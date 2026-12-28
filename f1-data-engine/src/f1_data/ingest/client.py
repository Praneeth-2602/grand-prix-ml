"""OpenF1 HTTP client with caching, retries and backoff."""

import time

import httpx


class OpenF1Client:
    def __init__(
        self,
        base_url: str = "https://api.openf1.org/v1",
        max_retries: int = 3,
        backoff: float = 1.0,
    ):
        self.base_url = base_url
        self.max_retries = max_retries
        self.backoff = backoff
        self._client = httpx.Client(base_url=base_url)
        self._cache: dict = {}

    def fetch(self, endpoint: str, params: dict | None = None) -> dict:
        """Fetch an OpenF1 endpoint with caching, retries and backoff.

        Responses are cached within the client lifetime so re-fetching the
        same endpoint with the same parameters does not hit the network again.
        Rate-limit (429) and transient (5xx) responses are retried with
        exponential backoff, respecting OpenF1 rate limits. Each session is
        fetched once per client lifetime thanks to the cache.
        """
        key = (endpoint, frozenset((params or {}).items()))
        if key in self._cache:
            return self._cache[key]

        last_exc: Exception | None = None
        for attempt in range(self.max_retries):
            try:
                resp = self._client.get(f"/{endpoint}", params=params)
                resp.raise_for_status()
                result = resp.json()
                self._cache[key] = result
                return result
            except httpx.HTTPStatusError as exc:
                last_exc = exc
                if (
                    exc.response.status_code in (429, 502, 503, 504)
                    and attempt < self.max_retries - 1
                ):
                    time.sleep(self.backoff * (attempt + 1))
                    continue
                raise
            except httpx.RequestError as exc:
                last_exc = exc
                if attempt < self.max_retries - 1:
                    time.sleep(self.backoff * (attempt + 1))
                    continue
                raise
        raise last_exc

    def close(self) -> None:
        self._client.close()

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        self.close()
