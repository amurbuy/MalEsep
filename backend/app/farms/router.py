"""HTTP endpoints: /farms/*, /farms/{farm_id}/members/*, invites."""

import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth.deps import CurrentUser
from app.auth.models import User
from app.auth.schemas import MembershipOut
from app.config import get_settings
from app.db import get_session
from app.farms import service
from app.farms.deps import FarmMember, require
from app.farms.models import Farm, Membership
from app.farms.permissions import Action
from app.farms.schemas import (
    FarmCreate,
    FarmDelete,
    FarmOut,
    FarmUpdate,
    InviteCreate,
    InviteOut,
    InvitePreview,
    MemberOut,
    RoleChange,
)
from app.rate_limit import invite_limiter

router = APIRouter(tags=["farms"])

Session = Annotated[AsyncSession, Depends(get_session)]


def _farm_out(farm: Farm, membership: Membership) -> FarmOut:
    return FarmOut(
        id=farm.id,
        name=farm.name,
        region=farm.region,
        timezone=farm.timezone,
        created_at=farm.created_at,
        my_role=membership.role,
    )


def _error(code: int, detail: str) -> HTTPException:
    return HTTPException(code, detail=detail)


# --- farms ------------------------------------------------------------------


@router.post("/farms", status_code=status.HTTP_201_CREATED)
async def create_farm(data: FarmCreate, user: CurrentUser, session: Session) -> FarmOut:
    farm = await service.create_farm(session, user.id, data)
    return FarmOut(
        id=farm.id,
        name=farm.name,
        region=farm.region,
        timezone=farm.timezone,
        created_at=farm.created_at,
        my_role="owner",
    )


@router.get("/farms/{farm_id}")
async def get_farm(
    member: Annotated[Membership, Depends(require(Action.VIEW_FARM))], session: Session
) -> FarmOut:
    return _farm_out(await service.get_farm(session, member.farm_id), member)


@router.patch("/farms/{farm_id}")
async def update_farm(
    data: FarmUpdate,
    member: Annotated[Membership, Depends(require(Action.UPDATE_FARM))],
    session: Session,
) -> FarmOut:
    return _farm_out(await service.update_farm(session, member.farm_id, data), member)


@router.delete("/farms/{farm_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_farm(
    data: FarmDelete,
    member: Annotated[Membership, Depends(require(Action.DELETE_FARM))],
    session: Session,
) -> None:
    try:
        await service.delete_farm(session, member.farm_id, data.confirm_name)
    except service.ConfirmNameMismatchError as exc:
        raise _error(status.HTTP_400_BAD_REQUEST, "confirm_name_mismatch") from exc


# --- members ----------------------------------------------------------------


@router.get("/farms/{farm_id}/members")
async def list_members(
    member: Annotated[Membership, Depends(require(Action.VIEW_MEMBERS))], session: Session
) -> list[MemberOut]:
    rows = await service.list_members(session, member.farm_id)
    return [
        MemberOut(user_id=u.id, name=u.name, role=m.role, joined_at=m.created_at) for m, u in rows
    ]


@router.patch("/farms/{farm_id}/members/{user_id}")
async def change_member_role(
    user_id: uuid.UUID,
    data: RoleChange,
    member: Annotated[Membership, Depends(require(Action.CHANGE_ROLE))],
    session: Session,
) -> MemberOut:
    try:
        target = await service.change_role(session, member, user_id, data.role)
    except service.InvalidRoleChangeError as exc:
        raise _error(status.HTTP_400_BAD_REQUEST, "invalid_role_change") from exc
    except service.MemberNotFoundError as exc:
        raise _error(status.HTTP_404_NOT_FOUND, "member_not_found") from exc
    user = await session.get(User, target.user_id)
    assert user is not None
    return MemberOut(user_id=user.id, name=user.name, role=target.role, joined_at=target.created_at)


@router.delete("/farms/{farm_id}/members/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
async def remove_member(user_id: uuid.UUID, member: FarmMember, session: Session) -> None:
    """Remove someone (owner/admin rules), or yourself = leave the farm."""
    try:
        await service.remove_member(session, member, user_id)
    except service.OwnerCannotLeaveError as exc:
        raise _error(status.HTTP_409_CONFLICT, "owner_cannot_leave") from exc
    except service.CannotRemoveOwnerError as exc:
        raise _error(status.HTTP_403_FORBIDDEN, "cannot_remove_owner") from exc
    except service.ForbiddenError as exc:
        raise _error(status.HTTP_403_FORBIDDEN, "forbidden") from exc
    except service.MemberNotFoundError as exc:
        raise _error(status.HTTP_404_NOT_FOUND, "member_not_found") from exc


# --- invites ----------------------------------------------------------------


@router.post("/farms/{farm_id}/invites", status_code=status.HTTP_201_CREATED)
async def create_invite(data: InviteCreate, member: FarmMember, session: Session) -> InviteOut:
    try:
        invite = await service.create_invite(session, member, data.role)
    except service.ForbiddenError as exc:
        raise _error(status.HTTP_403_FORBIDDEN, "forbidden") from exc
    base = get_settings().public_web_url.rstrip("/")
    return InviteOut(
        code=invite.code,
        link=f"{base}/invite/{invite.code}",
        role=invite.role,
        expires_at=invite.expires_at,
    )


_INVITE_ERRORS: dict[type[Exception], tuple[int, str]] = {
    service.InviteNotFoundError: (status.HTTP_404_NOT_FOUND, "invite_not_found"),
    service.InviteExpiredError: (status.HTTP_410_GONE, "invite_expired"),
    service.AlreadyMemberError: (status.HTTP_409_CONFLICT, "already_member"),
}


@router.get("/invites/{code}", dependencies=[Depends(invite_limiter)])
async def preview_invite(code: str, user: CurrentUser, session: Session) -> InvitePreview:
    try:
        invite, farm = await service.preview_invite(session, user.id, code)
    except tuple(_INVITE_ERRORS) as exc:
        raise _error(*_INVITE_ERRORS[type(exc)]) from exc
    return InvitePreview(farm_name=farm.name, role=invite.role)


@router.post(
    "/invites/{code}/accept",
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(invite_limiter)],
)
async def accept_invite(code: str, user: CurrentUser, session: Session) -> MembershipOut:
    try:
        membership, farm = await service.accept_invite(session, user.id, code)
    except tuple(_INVITE_ERRORS) as exc:
        raise _error(*_INVITE_ERRORS[type(exc)]) from exc
    return MembershipOut(farm_id=farm.id, farm_name=farm.name, role=membership.role)
