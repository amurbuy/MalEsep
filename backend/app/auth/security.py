"""Password hashing (argon2) and JWT creation/verification."""

import uuid
from datetime import UTC, datetime, timedelta
from typing import Any, Literal

import jwt
from pwdlib import PasswordHash

from app.config import get_settings

ALGORITHM = "HS256"
TokenType = Literal["access", "refresh"]

_hasher = PasswordHash.recommended()  # argon2id

# Used when the phone is unknown, so a failed login takes the same time
# whether or not the user exists (no "which phones are registered" leak).
DUMMY_PASSWORD_HASH = _hasher.hash("dummy-password-for-timing")


class InvalidTokenError(Exception):
    pass


def hash_password(password: str) -> str:
    return _hasher.hash(password)


def verify_password(password: str, password_hash: str) -> bool:
    return _hasher.verify(password, password_hash)


def access_token_ttl() -> timedelta:
    return timedelta(minutes=get_settings().jwt_access_ttl_min)


def refresh_token_ttl() -> timedelta:
    return timedelta(days=get_settings().jwt_refresh_ttl_days)


def _encode(claims: dict[str, Any]) -> str:
    return jwt.encode(claims, get_settings().jwt_secret, algorithm=ALGORITHM)


def create_access_token(user_id: uuid.UUID) -> str:
    now = datetime.now(UTC)
    return _encode(
        {"sub": str(user_id), "type": "access", "iat": now, "exp": now + access_token_ttl()}
    )


def create_refresh_token(user_id: uuid.UUID, jti: uuid.UUID, expires_at: datetime) -> str:
    now = datetime.now(UTC)
    return _encode(
        {"sub": str(user_id), "type": "refresh", "jti": str(jti), "iat": now, "exp": expires_at}
    )


def decode_token(token: str, expected_type: TokenType) -> dict[str, Any]:
    """Check signature, expiry and token type. Raises InvalidTokenError."""
    try:
        claims: dict[str, Any] = jwt.decode(
            token,
            get_settings().jwt_secret,
            algorithms=[ALGORITHM],
            options={"require": ["sub", "type", "exp"]},
        )
    except jwt.PyJWTError as exc:
        raise InvalidTokenError(str(exc)) from exc
    if claims["type"] != expected_type:
        raise InvalidTokenError("wrong token type")
    return claims
