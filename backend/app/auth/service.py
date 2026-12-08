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


async def _issue_tokens(session: AsyncSession, user_id: uuid.UUID) -> TokenPair:
    """Create a new access token and a new stored refresh token, then commit."""
    expires_at = datetime.now(UTC) + security.refresh_token_ttl()
    row = RefreshToken(id=uuid.uuid4(), user_id=user_id, expires_at=expires_at)
    session.add(row)
    await session.commit()
    return TokenPair(
        access_token=security.create_access_token(user_id),
        refresh_token=security.create_refresh_token(user_id, row.id, expires_at),
        expires_in=int(security.access_token_ttl().total_seconds()),
    )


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


async def _load_active_refresh_token(session: AsyncSession, token: str) -> RefreshToken:
    """Decode the JWT and find its DB row; it must exist, be unrevoked and unexpired."""
    claims = security.decode_token(token, "refresh")
    try:
        jti = uuid.UUID(claims["jti"])
    except (KeyError, ValueError) as exc:
        raise security.InvalidTokenError("bad jti") from exc

    # FOR UPDATE: two parallel refreshes with the same token can't both succeed.
    row = await session.scalar(select(RefreshToken).where(RefreshToken.id == jti).with_for_update())
    if row is None or row.revoked_at is not None or row.expires_at <= datetime.now(UTC):
        raise security.InvalidTokenError("refresh token revoked or unknown")
    if str(row.user_id) != claims["sub"]:
        raise security.InvalidTokenError("subject mismatch")
    return row


async def refresh(session: AsyncSession, token: str) -> TokenPair:
    row = await _load_active_refresh_token(session, token)
    row.revoked_at = datetime.now(UTC)  # rotation: the old token can't be used again
    return await _issue_tokens(session, row.user_id)


async def logout(session: AsyncSession, token: str) -> None:
    row = await _load_active_refresh_token(session, token)
    row.revoked_at = datetime.now(UTC)
    await session.commit()
