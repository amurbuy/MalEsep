"""HTTP endpoints: /auth/* and /me. Thin layer: validate -> call service -> map errors."""

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import google, service
from app.auth.deps import CurrentUser
from app.auth.schemas import (
    GoogleAuthRequest,
    LoginRequest,
    MembershipOut,
    MeResponse,
    RefreshRequest,
    RegisterRequest,
    TokenPair,
)
from app.auth.security import InvalidTokenError
from app.db import get_session
from app.farms import service as farms_service
from app.rate_limit import auth_limiter

router = APIRouter(tags=["auth"])

Session = Annotated[AsyncSession, Depends(get_session)]


def _invalid_token() -> HTTPException:
    return HTTPException(status.HTTP_401_UNAUTHORIZED, detail="invalid_token")


@router.post(
    "/auth/register",
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(auth_limiter)],
)
async def register(data: RegisterRequest, session: Session) -> TokenPair:
    try:
        return await service.register(session, data)
    except service.PhoneTakenError as exc:
        raise HTTPException(status.HTTP_409_CONFLICT, detail="phone_taken") from exc


@router.post("/auth/login", dependencies=[Depends(auth_limiter)])
async def login(data: LoginRequest, session: Session) -> TokenPair:
    try:
        return await service.login(session, data)
    except service.InvalidCredentialsError as exc:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, detail="invalid_credentials") from exc


@router.post(
    "/auth/google",
    dependencies=[Depends(auth_limiter)],
    responses={201: {"description": "New user created"}},
)
async def google_sign_in(
    data: GoogleAuthRequest, session: Session, response: Response
) -> TokenPair:
    try:
        tokens, created = await service.google_sign_in(session, data)
    except google.GoogleNotConfiguredError as exc:
        raise HTTPException(
            status.HTTP_503_SERVICE_UNAVAILABLE, detail="google_sign_in_disabled"
        ) from exc
    except google.InvalidGoogleTokenError as exc:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, detail="invalid_google_token") from exc
    if created:
        response.status_code = status.HTTP_201_CREATED
    return tokens


@router.post("/auth/refresh")
async def refresh(data: RefreshRequest, session: Session) -> TokenPair:
    try:
        return await service.refresh(session, data.refresh_token)
    except InvalidTokenError as exc:
        raise _invalid_token() from exc


@router.post("/auth/logout", status_code=status.HTTP_204_NO_CONTENT)
async def logout(data: RefreshRequest, session: Session) -> None:
    try:
        await service.logout(session, data.refresh_token)
    except InvalidTokenError as exc:
        raise _invalid_token() from exc


@router.get("/me")
async def me(user: CurrentUser, session: Session) -> MeResponse:
    return MeResponse(
        id=user.id,
        name=user.name,
        phone=user.phone,
        lang=user.lang,
        memberships=[
            MembershipOut(farm_id=farm.id, farm_name=farm.name, role=membership.role)
            for membership, farm in await farms_service.list_user_memberships(session, user.id)
        ],
    )
