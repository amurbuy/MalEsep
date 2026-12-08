"""Background worker process: `python -m app.worker`.

Stage 0 stub: only logs a heartbeat. The `jobs` queue loop is added in Stage 3.
"""

import asyncio
import contextlib
import logging
import signal

log = logging.getLogger("app.worker")

HEARTBEAT_SECONDS = 30


async def run() -> None:
    stop = asyncio.Event()
    loop = asyncio.get_running_loop()
    # `docker compose stop` sends SIGTERM; exit cleanly instead of being killed.
    for sig in (signal.SIGTERM, signal.SIGINT):
        loop.add_signal_handler(sig, stop.set)

    log.info("worker started")
    while not stop.is_set():
        log.info("worker alive")
        with contextlib.suppress(TimeoutError):
            await asyncio.wait_for(stop.wait(), timeout=HEARTBEAT_SECONDS)
    log.info("worker stopped")


def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")
    asyncio.run(run())


if __name__ == "__main__":
    main()
