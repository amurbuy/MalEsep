"""Simple in-memory rate limiter for auth endpoints (brute-force protection).

In-memory means: per process. Fine for one API process (stage 1). With several
API processes/servers this must move to a shared store (Postgres or Redis).
"""

import time
from collections import defaultdict, deque

from fastapi import HTTPException, Request, status


class RateLimiter:
    """Allow at most `times` hits per `seconds` for each key (sliding window)."""

    def __init__(self, times: int, seconds: float) -> None:
        self.times = times
        self.seconds = seconds
        self._hits: defaultdict[str, deque[float]] = defaultdict(deque)

    def hit(self, key: str) -> bool:
        now = time.monotonic()
        window = self._hits[key]
        while window and window[0] <= now - self.seconds:
            window.popleft()
        if len(window) >= self.times:
            return False
        window.append(now)
        return True

    def reset(self) -> None:
        self._hits.clear()


auth_limiter = RateLimiter(times=5, seconds=60)


async def limit_auth_requests(request: Request) -> None:
    ip = request.client.host if request.client else "unknown"
    if not auth_limiter.hit(f"{ip}:{request.url.path}"):
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="too_many_requests",
            headers={"Retry-After": str(int(auth_limiter.seconds))},
        )
