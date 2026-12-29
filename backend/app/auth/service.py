"""Auth business logic: register, login, Google sign-in, refresh (with rotation), logout."""

import asyncio
import uuid
from datetime import UTC, datetime

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import google, security
from app.auth.models import RefreshToken, User
from app.auth.schemas import GoogleAuthRequest, LoginRequest, RegisterRequest, TokenPair


class PhoneTakenError(Exception):
    pass


class InvalidCredentialsError(Exception):
    pass


def _token_pair(row: RefreshToken) -> TokenPair:
    return TokenPair(
        access_token=security.create_access_token(row.user_id),
        refresh_token=security.create_refresh_token(row.user_id, row.id, row.expires_at),
        expires_in=int(security.access_token_ttl().total_seconds()),
    )


async def _issue_tokens(
    session: AsyncSession, user_id: uuid.UUID, token_id: uuid.UUID | None = None
) -> TokenPair:
    """Create a new access token and a new stored refresh token, then commit."""
    expires_at = datetime.now(UTC) + security.refresh_token_ttl()
    row = RefreshToken(id=token_id or uuid.uuid4(), user_id=user_id, expires_at=expires_at)
    session.add(row)
    tokens = _token_pair(row)
    await session.commit()
    return tokens


async def register(session: AsyncSession, data: RegisterRequest) -> TokenPair:
    user = User(
        id=uuid.uuid4(),
        name=data.name,
        phone=data.phone,
        password_hash=security.hash_password(data.password),
        lang=data.lang,
    )
    session.add(user)
    try:
        await session.flush()  # sends INSERT now, so a duplicate phone fails here
    except IntegrityError as exc:
        await session.rollback()
        raise PhoneTakenError from exc
    return await _issue_tokens(session, user.id)


async def login(session: AsyncSession, data: LoginRequest) -> TokenPair:
    user = await session.scalar(select(User).where(User.phone == data.phone))
    if user is None or user.password_hash is None:
        security.verify_password(data.password, security.DUMMY_PASSWORD_HASH)  # same timing
        raise InvalidCredentialsError
    if not security.verify_password(data.password, user.password_hash):
        raise InvalidCredentialsError
    return await _issue_tokens(session, user.id)


async def google_sign_in(session: AsyncSession, data: GoogleAuthRequest) -> tuple[TokenPair, bool]:
    """Returns (tokens, created). Creates the user on first sign-in with this Google account."""
    # Verification may download Google's public keys: run it off the event loop.
    identity = await asyncio.to_thread(google.verify_id_token, data.id_token)

    user = await session.scalar(select(User).where(User.google_sub == identity.sub))
    if user is not None:
        return await _issue_tokens(session, user.id), False

    user = User(id=uuid.uuid4(), name=identity.name, google_sub=identity.sub, lang=data.lang)
    session.add(user)
    try:
        await session.flush()
    except IntegrityError:
        # Two parallel first sign-ins: the other request created the user first.
        await session.rollback()
        existing = await session.scalar(select(User).where(User.google_sub == identity.sub))
        if existing is None:
            raise
        return await _issue_tokens(session, existing.id), False
    return await _issue_tokens(session, user.id), True


def _successor_id(token_id: uuid.UUID) -> uuid.UUID:
    """Id of the token that replaces this one. Computed, so no extra column links the two."""
    return uuid.uuid5(token_id, "successor")


async def _lock_refresh_token(session: AsyncSession, token_id: uuid.UUID) -> RefreshToken | None:
    # FOR UPDATE: parallel requests with the same token run one after another.
    return await session.scalar(
        select(RefreshToken).where(RefreshToken.id == token_id).with_for_update()
    )


async def _resolve_refresh_token(session: AsyncSession, token: str) -> tuple[RefreshToken, bool]:
    """Find the live DB row behind a refresh token. Returns (row, is_retry).

    A replaced token still leads to its successor until the successor is used: the client
    may have lost our answer on a bad connection (is_retry=True). Any other revoked token,
    e.g. after logout, has no live successor and is rejected.
    """
    claims = security.decode_token(token, "refresh")
    try:
        jti = uuid.UUID(claims["jti"])
    except (KeyError, ValueError) as exc:
        raise security.InvalidTokenError("bad jti") from exc

    row = await _lock_refresh_token(session, jti)
    is_retry = row is not None and row.revoked_at is not None
    if is_retry:
        row = await _lock_refresh_token(session, _successor_id(jti))
    if row is None or row.revoked_at is not None or row.expires_at <= datetime.now(UTC):
        raise security.InvalidTokenError("refresh token revoked or unknown")
    if str(row.user_id) != claims["sub"]:
        raise security.InvalidTokenError("subject mismatch")
    return row, is_retry


async def refresh(session: AsyncSession, token: str) -> TokenPair:
    row, is_retry = await _resolve_refresh_token(session, token)
    if is_retry:
        await session.commit()  # nothing to change, just release the row locks
        return _token_pair(row)
    row.revoked_at = datetime.now(UTC)  # rotation: replaced by the successor
    return await _issue_tokens(session, row.user_id, _successor_id(row.id))


async def logout(session: AsyncSession, token: str) -> None:
    row, _ = await _resolve_refresh_token(session, token)
    row.revoked_at = datetime.now(UTC)
    await session.commit()
