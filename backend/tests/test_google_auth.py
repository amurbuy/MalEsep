"""Google sign-in tests. We play Google: our own RSA key pair signs the ID tokens,
and the JWKS client is replaced so the app verifies with our public key."""

from collections.abc import Callable, Iterator
from datetime import UTC, datetime, timedelta
from types import SimpleNamespace
from typing import Any

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import rsa
from httpx import AsyncClient

from app.auth import google
from app.config import get_settings

CLIENT_ID = "test-client-id.apps.googleusercontent.com"

_google_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
_attacker_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)


class FakeJwks:
    def get_signing_key_from_jwt(self, token: str) -> Any:
        return SimpleNamespace(key=_google_key.public_key())


@pytest.fixture(autouse=True)
def fake_google(monkeypatch: pytest.MonkeyPatch) -> Iterator[None]:
    monkeypatch.setattr(google, "_jwks_client", lambda: FakeJwks())
    monkeypatch.setattr(get_settings(), "google_client_id", CLIENT_ID)
    yield


def make_id_token(key: Any = None, **overrides: Any) -> str:
    now = datetime.now(UTC)
    claims = {
        "iss": "https://accounts.google.com",
        "aud": CLIENT_ID,
        "sub": "1234567890",
        "name": "Айгерим Сапарова",
        "iat": now,
        "exp": now + timedelta(hours=1),
        **overrides,
    }
    return jwt.encode(claims, key or _google_key, algorithm="RS256")


SignIn = Callable[..., Any]


@pytest.fixture
def sign_in(client: AsyncClient) -> SignIn:
    async def _sign_in(id_token: str, lang: str = "kk") -> Any:
        return await client.post("/api/v1/auth/google", json={"id_token": id_token, "lang": lang})

    return _sign_in


async def test_first_sign_in_creates_user_then_logs_in(
    client: AsyncClient, sign_in: SignIn
) -> None:
    first = await sign_in(make_id_token(), lang="ru")
    assert first.status_code == 201

    me = await client.get(
        "/api/v1/me", headers={"Authorization": f"Bearer {first.json()['access_token']}"}
    )
    assert me.json()["name"] == "Айгерим Сапарова"
    assert me.json()["phone"] is None
    assert me.json()["lang"] == "ru"

    second = await sign_in(make_id_token())
    assert second.status_code == 200
    me2 = await client.get(
        "/api/v1/me", headers={"Authorization": f"Bearer {second.json()['access_token']}"}
    )
    assert me2.json()["id"] == me.json()["id"]  # same account, not a new one


@pytest.mark.parametrize(
    "bad_token",
    [
        pytest.param(lambda: make_id_token(aud="another-app"), id="token-for-another-app"),
        pytest.param(
            lambda: make_id_token(exp=datetime.now(UTC) - timedelta(minutes=1)), id="expired"
        ),
        pytest.param(lambda: make_id_token(iss="https://evil.example"), id="wrong-issuer"),
        pytest.param(lambda: make_id_token(key=_attacker_key), id="forged-signature"),
        pytest.param(lambda: "not-a-jwt", id="garbage"),
    ],
)
async def test_invalid_tokens_rejected(sign_in: SignIn, bad_token: Callable[[], str]) -> None:
    response = await sign_in(bad_token())
    assert response.status_code == 401
    assert response.json() == {"detail": "invalid_google_token"}


async def test_disabled_when_client_id_not_configured(
    sign_in: SignIn, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(get_settings(), "google_client_id", "")
    response = await sign_in(make_id_token())
    assert response.status_code == 503
    assert response.json() == {"detail": "google_sign_in_disabled"}
