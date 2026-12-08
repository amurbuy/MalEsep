"""Test setup.

- Tests use a separate database `<name>_test`, recreated once per test run and
  migrated with Alembic (so migrations are tested too).
- Every test runs inside a transaction that is rolled back at the end, so tests
  never see each other's data.
"""

import asyncio
import os
import uuid
from collections.abc import AsyncIterator, Awaitable, Callable, Iterator
from dataclasses import dataclass

from sqlalchemy.engine import make_url

# Must happen before `app` is imported: settings and the engine read DATABASE_URL.
_main_url = make_url(os.environ["DATABASE_URL"])
_test_url = _main_url.set(database=f"{_main_url.database}_test")
os.environ["DATABASE_URL"] = _test_url.render_as_string(hide_password=False)

import pytest  # noqa: E402
from alembic import command  # noqa: E402
from alembic.config import Config  # noqa: E402
from httpx import ASGITransport, AsyncClient  # noqa: E402
from sqlalchemy import text  # noqa: E402
from sqlalchemy.ext.asyncio import AsyncSession, create_async_engine  # noqa: E402

from app.auth.models import User  # noqa: E402
from app.auth.security import create_access_token  # noqa: E402
from app.db import engine, get_session  # noqa: E402
from app.main import create_app  # noqa: E402
from app.rate_limit import ALL_LIMITERS  # noqa: E402


async def _recreate_test_database() -> None:
    admin = create_async_engine(_main_url, isolation_level="AUTOCOMMIT")
    async with admin.connect() as conn:
        await conn.execute(text(f'DROP DATABASE IF EXISTS "{_test_url.database}" WITH (FORCE)'))
        await conn.execute(text(f'CREATE DATABASE "{_test_url.database}"'))
    await admin.dispose()


@pytest.fixture(scope="session", autouse=True)
def _test_database() -> Iterator[None]:
    asyncio.run(_recreate_test_database())
    command.upgrade(Config("alembic.ini"), "head")
    yield


@pytest.fixture(autouse=True)
def _reset_rate_limits() -> None:
    for limiter in ALL_LIMITERS:
        limiter.reset()


@pytest.fixture
async def session() -> AsyncIterator[AsyncSession]:
    async with engine.connect() as conn:
        outer = await conn.begin()
        # Commits inside the app only release a SAVEPOINT; `outer` is rolled back below.
        test_session = AsyncSession(
            bind=conn, join_transaction_mode="create_savepoint", expire_on_commit=False
        )
        try:
            yield test_session
        finally:
            await test_session.close()
            await outer.rollback()


@pytest.fixture
async def client(session: AsyncSession) -> AsyncIterator[AsyncClient]:
    app = create_app()

    async def _override_session() -> AsyncIterator[AsyncSession]:
        yield session

    app.dependency_overrides[get_session] = _override_session
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        yield c


# --- helpers for tests that need users and farms ----------------------------


@dataclass
class AuthedUser:
    user: User
    headers: dict[str, str]  # Authorization header with a valid access token

    @property
    def id(self) -> uuid.UUID:
        return self.user.id


UserFactory = Callable[[str], Awaitable[AuthedUser]]


@pytest.fixture
def make_user(session: AsyncSession) -> UserFactory:
    """Create a user directly in the DB (fast: no HTTP, no password hashing)."""

    async def _make(name: str) -> AuthedUser:
        user = User(id=uuid.uuid4(), name=name, lang="ru")
        session.add(user)
        await session.flush()
        token = create_access_token(user.id)
        return AuthedUser(user=user, headers={"Authorization": f"Bearer {token}"})

    return _make
