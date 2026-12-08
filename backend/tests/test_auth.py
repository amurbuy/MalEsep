import uuid
from datetime import UTC, datetime, timedelta
from typing import Any

import jwt
from httpx import AsyncClient

from app.config import get_settings

PHONE = "+77011234567"
PASSWORD = "secret-pass-1"


async def register(client: AsyncClient, phone: str = PHONE, **extra: Any) -> dict[str, Any]:
    body = {"name": "Асан", "phone": phone, "password": PASSWORD, **extra}
    response = await client.post("/api/v1/auth/register", json=body)
    assert response.status_code == 201, response.text
    data: dict[str, Any] = response.json()
    return data


def bearer(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


# --- register ---------------------------------------------------------------


async def test_register_returns_tokens_and_me_works(client: AsyncClient) -> None:
    tokens = await register(client, lang="ru")
    assert tokens["token_type"] == "bearer"
    assert tokens["expires_in"] == 30 * 60

    me = await client.get("/api/v1/me", headers=bearer(tokens["access_token"]))
    assert me.status_code == 200
    body = me.json()
    assert body["name"] == "Асан"
    assert body["phone"] == PHONE
    assert body["lang"] == "ru"
    assert body["memberships"] == []
    assert "password_hash" not in body


async def test_register_same_phone_in_other_format_conflicts(client: AsyncClient) -> None:
    await register(client)
    response = await client.post(
        "/api/v1/auth/register",
        json={"name": "Другой", "phone": "8 701 123 45 67", "password": PASSWORD},
    )
    assert response.status_code == 409
    assert response.json() == {"detail": "phone_taken"}


async def test_register_validation(client: AsyncClient) -> None:
    short = await client.post(
        "/api/v1/auth/register", json={"name": "A", "phone": PHONE, "password": "123"}
    )
    bad_phone = await client.post(
        "/api/v1/auth/register", json={"name": "A", "phone": "12345", "password": PASSWORD}
    )
    blank_name = await client.post(
        "/api/v1/auth/register", json={"name": "   ", "phone": PHONE, "password": PASSWORD}
    )
    assert short.status_code == bad_phone.status_code == blank_name.status_code == 422


# --- login ------------------------------------------------------------------


async def test_login_ok_with_any_phone_format(client: AsyncClient) -> None:
    await register(client)
    response = await client.post(
        "/api/v1/auth/login", json={"phone": "8 (701) 123-45-67", "password": PASSWORD}
    )
    assert response.status_code == 200
    assert response.json()["access_token"]


async def test_login_wrong_password_and_unknown_phone_look_the_same(client: AsyncClient) -> None:
    await register(client)
    wrong_password = await client.post(
        "/api/v1/auth/login", json={"phone": PHONE, "password": "wrong-password"}
    )
    unknown_phone = await client.post(
        "/api/v1/auth/login", json={"phone": "+77770000000", "password": PASSWORD}
    )
    assert wrong_password.status_code == unknown_phone.status_code == 401
    assert wrong_password.json() == unknown_phone.json() == {"detail": "invalid_credentials"}


# --- refresh / logout -------------------------------------------------------


async def test_refresh_rotates_tokens(client: AsyncClient) -> None:
    tokens = await register(client)

    first = await client.post(
        "/api/v1/auth/refresh", json={"refresh_token": tokens["refresh_token"]}
    )
    assert first.status_code == 200
    new_tokens = first.json()
    assert new_tokens["refresh_token"] != tokens["refresh_token"]

    me = await client.get("/api/v1/me", headers=bearer(new_tokens["access_token"]))
    assert me.status_code == 200

    # The old refresh token was revoked by rotation.
    reuse = await client.post(
        "/api/v1/auth/refresh", json={"refresh_token": tokens["refresh_token"]}
    )
    assert reuse.status_code == 401
    assert reuse.json() == {"detail": "invalid_token"}


async def test_logout_revokes_refresh_token(client: AsyncClient) -> None:
    tokens = await register(client)

    logout = await client.post(
        "/api/v1/auth/logout", json={"refresh_token": tokens["refresh_token"]}
    )
    assert logout.status_code == 204

    after = await client.post(
        "/api/v1/auth/refresh", json={"refresh_token": tokens["refresh_token"]}
    )
    assert after.status_code == 401


async def test_access_token_cannot_be_used_as_refresh(client: AsyncClient) -> None:
    tokens = await register(client)
    response = await client.post(
        "/api/v1/auth/refresh", json={"refresh_token": tokens["access_token"]}
    )
    assert response.status_code == 401


# --- /me protection ---------------------------------------------------------


async def test_me_requires_token(client: AsyncClient) -> None:
    response = await client.get("/api/v1/me")
    assert response.status_code == 401
    assert response.headers["www-authenticate"] == "Bearer"


async def test_me_rejects_expired_forged_and_refresh_tokens(client: AsyncClient) -> None:
    tokens = await register(client)
    user_id = (await client.get("/api/v1/me", headers=bearer(tokens["access_token"]))).json()["id"]
    secret = get_settings().jwt_secret
    past = datetime.now(UTC) - timedelta(minutes=1)

    expired = jwt.encode({"sub": user_id, "type": "access", "exp": past}, secret, "HS256")
    forged = jwt.encode(
        {"sub": user_id, "type": "access", "exp": datetime.now(UTC) + timedelta(hours=1)},
        "attacker-does-not-know-the-real-secret-key",
        "HS256",
    )
    unknown_user = jwt.encode(
        {"sub": str(uuid.uuid4()), "type": "access", "exp": datetime.now(UTC) + timedelta(hours=1)},
        secret,
        "HS256",
    )

    for token in (expired, forged, unknown_user, tokens["refresh_token"], "not-a-jwt"):
        response = await client.get("/api/v1/me", headers=bearer(token))
        assert response.status_code == 401, token


# --- rate limit -------------------------------------------------------------


async def test_login_rate_limited_after_5_attempts(client: AsyncClient) -> None:
    body = {"phone": PHONE, "password": "wrong-password"}
    for _ in range(5):
        assert (await client.post("/api/v1/auth/login", json=body)).status_code == 401

    blocked = await client.post("/api/v1/auth/login", json=body)
    assert blocked.status_code == 429
    assert blocked.json() == {"detail": "too_many_requests"}
    assert blocked.headers["retry-after"] == "60"
