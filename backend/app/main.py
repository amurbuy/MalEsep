"""FastAPI app factory."""

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import APIRouter, FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app import health
from app.auth.router import router as auth_router
from app.config import get_settings
from app.db import engine
from app.farms.router import router as farms_router
from app.herd.router import router as herd_router


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    yield
    await engine.dispose()  # close DB connections on shutdown


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(title="MalEsep API", version="0.1.0", lifespan=lifespan)

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    app.include_router(health.router)

    api_v1 = APIRouter(prefix="/api/v1")
    api_v1.include_router(auth_router)
    api_v1.include_router(farms_router)
    api_v1.include_router(herd_router)
    # Next feature routers (breeding, reminders, ...) are included here.
    app.include_router(api_v1)

    return app


app = create_app()
