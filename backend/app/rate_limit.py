"""Simple in-memory rate limiter (brute-force protection).

Usage as a FastAPI dependency: `dependencies=[Depends(auth_limiter)]`.

In-memory means: per process. Fine for one API process (stage 1). With several
API processes/servers this must move to a shared store (Postgres or Redis).
Behind Cloudflare Tunnel the client IP must come from the CF-Connecting-IP header.
"""

import time
from collections import defaultdict, deque

from fastapi import HTTPException, Request, status


class RateLimiter:
    """Allow at most `times` hits per `seconds` for each client IP + path (sliding window)."""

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

    async def __call__(self, request: Request) -> None:
        ip = request.client.host if request.client else "unknown"
        if not self.hit(f"{ip}:{request.url.path}"):
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="too_many_requests",
                headers={"Retry-After": str(int(self.seconds))},
            )


auth_limiter = RateLimiter(times=5, seconds=60)
invite_accept_limiter = RateLimiter(times=10, seconds=60)

ALL_LIMITERS = (auth_limiter, invite_accept_limiter)
