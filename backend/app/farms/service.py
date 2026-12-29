"""Business logic for farms, members and invites. Knows nothing about HTTP."""

import re
import secrets
import uuid
from datetime import UTC, datetime, timedelta

from sqlalchemy import case, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth.models import User
from app.farms.models import Farm, Invite, Membership
from app.farms.permissions import Action, InviteRole, Role, can
from app.farms.schemas import FarmCreate, FarmUpdate

INVITE_TTL = timedelta(days=7)
# No look-alike characters (0/O, 1/I/L), so a code is easy to read out over the phone.
INVITE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"
INVITE_CODE_LENGTH = 8


class ForbiddenError(Exception):
    pass


class ConfirmNameMismatchError(Exception):
    pass


class MemberNotFoundError(Exception):
    pass


class CannotRemoveOwnerError(Exception):
    pass


class OwnerCannotLeaveError(Exception):
    pass


class InvalidRoleChangeError(Exception):
    pass


class InviteNotFoundError(Exception):
    pass


class InviteExpiredError(Exception):
    """Expired or already used."""


class AlreadyMemberError(Exception):
    pass


# --- farms ------------------------------------------------------------------


async def create_farm(session: AsyncSession, owner_id: uuid.UUID, data: FarmCreate) -> Farm:
    farm = Farm(id=uuid.uuid4(), name=data.name, region=data.region, timezone=data.timezone)
    session.add(farm)
    session.add(Membership(user_id=owner_id, farm_id=farm.id, role="owner"))
    await session.commit()  # farm and owner membership are saved together or not at all
    await session.refresh(farm)
    return farm


async def get_farm(session: AsyncSession, farm_id: uuid.UUID) -> Farm:
    farm = await session.get(Farm, farm_id)
    assert farm is not None  # callers already checked membership, so the farm exists
    return farm


async def update_farm(session: AsyncSession, farm_id: uuid.UUID, data: FarmUpdate) -> Farm:
    farm = await get_farm(session, farm_id)
    for field, value in data.model_dump(exclude_unset=True).items():
        if field in ("name", "timezone") and value is None:
            continue  # required columns: null means "don't change"
        setattr(farm, field, value)
    await session.commit()
    return farm


async def delete_farm(session: AsyncSession, farm_id: uuid.UUID, confirm_name: str) -> None:
    farm = await get_farm(session, farm_id)
    if confirm_name != farm.name:
        raise ConfirmNameMismatchError
    await session.delete(farm)  # memberships, invites (and later all farm data) cascade in DB
    await session.commit()


async def list_user_memberships(
    session: AsyncSession, user_id: uuid.UUID
) -> list[tuple[Membership, Farm]]:
    rows = await session.execute(
        select(Membership, Farm)
        .join(Farm, Farm.id == Membership.farm_id)
        .where(Membership.user_id == user_id)
        .order_by(Membership.created_at)
    )
    return [(m, f) for m, f in rows]


# --- members ----------------------------------------------------------------

_ROLE_ORDER = case({"owner": 0, "admin": 1, "member": 2}, value=Membership.role)


async def list_members(session: AsyncSession, farm_id: uuid.UUID) -> list[tuple[Membership, User]]:
    rows = await session.execute(
        select(Membership, User)
        .join(User, User.id == Membership.user_id)
        .where(Membership.farm_id == farm_id)
        .order_by(_ROLE_ORDER, Membership.created_at)
    )
    return [(m, u) for m, u in rows]


async def _get_member(session: AsyncSession, farm_id: uuid.UUID, user_id: uuid.UUID) -> Membership:
    member = await session.get(Membership, (user_id, farm_id))
    if member is None:
        raise MemberNotFoundError
    return member


async def change_role(
    session: AsyncSession, actor: Membership, target_user_id: uuid.UUID, new_role: Role
) -> Membership:
    """Only the owner gets here (Action.CHANGE_ROLE). role="owner" = transfer ownership."""
    if target_user_id == actor.user_id:
        raise InvalidRoleChangeError  # the owner changes own role only by transferring
    target = await _get_member(session, actor.farm_id, target_user_id)

    if new_role == "owner":
        # Order matters: demote first, so there is never a moment with two owners
        # (the unique index would reject it). Both changes commit atomically.
        actor.role = "admin"
        await session.flush()
        target.role = "owner"
    else:
        target.role = new_role
    await session.commit()
    return target


async def remove_member(
    session: AsyncSession, actor: Membership, target_user_id: uuid.UUID
) -> None:
    if target_user_id == actor.user_id:  # leaving the farm
        if actor.role == "owner":
            raise OwnerCannotLeaveError  # transfer ownership first
        await session.delete(actor)
        await session.commit()
        return

    target = await _get_member(session, actor.farm_id, target_user_id)
    if target.role == "owner":
        raise CannotRemoveOwnerError
    action = Action.REMOVE_ADMIN if target.role == "admin" else Action.REMOVE_MEMBER
    if not can(actor.role, action):
        raise ForbiddenError
    await session.delete(target)
    await session.commit()


# --- invites ----------------------------------------------------------------


def normalize_invite_code(raw: str) -> str:
    """'k7mq-3xpa' / 'K7MQ 3XPA' -> 'K7MQ3XPA'."""
    return re.sub(r"[^A-Za-z0-9]", "", raw).upper()


def _new_invite_code() -> str:
    return "".join(secrets.choice(INVITE_ALPHABET) for _ in range(INVITE_CODE_LENGTH))


async def create_invite(session: AsyncSession, actor: Membership, role: InviteRole) -> Invite:
    action = Action.INVITE_ADMIN if role == "admin" else Action.INVITE_MEMBER
    if not can(actor.role, action):
        raise ForbiddenError

    for _ in range(3):  # a code collision is astronomically unlikely; retry anyway
        invite = Invite(
            code=_new_invite_code(),
            farm_id=actor.farm_id,
            role=role,
            created_by=actor.user_id,
            expires_at=datetime.now(UTC) + INVITE_TTL,
        )
        session.add(invite)
        try:
            await session.commit()
            return invite
        except IntegrityError:
            await session.rollback()
    raise RuntimeError("could not generate a unique invite code")


async def _find_open_invite(
    session: AsyncSession, user_id: uuid.UUID, raw_code: str, *, lock: bool = False
) -> Invite:
    query = select(Invite).where(Invite.code == normalize_invite_code(raw_code))
    if lock:
        # FOR UPDATE: two people can't use the same single-use code at the same time.
        query = query.with_for_update()
    invite = await session.scalar(query)
    if invite is None:
        raise InviteNotFoundError
    if await session.get(Membership, (user_id, invite.farm_id)) is not None:
        raise AlreadyMemberError
    if invite.used_at is not None or invite.expires_at <= datetime.now(UTC):
        raise InviteExpiredError
    return invite


async def preview_invite(
    session: AsyncSession, user_id: uuid.UUID, raw_code: str
) -> tuple[Invite, Farm]:
    """What the code leads to. The code itself is the permission to see the farm name."""
    invite = await _find_open_invite(session, user_id, raw_code)
    return invite, await get_farm(session, invite.farm_id)


async def accept_invite(
    session: AsyncSession, user_id: uuid.UUID, raw_code: str
) -> tuple[Membership, Farm]:
    invite = await _find_open_invite(session, user_id, raw_code, lock=True)
    membership = Membership(user_id=user_id, farm_id=invite.farm_id, role=invite.role)
    session.add(membership)
    invite.used_by = user_id
    invite.used_at = datetime.now(UTC)
    await session.commit()
    await session.refresh(membership)
    return membership, await get_farm(session, invite.farm_id)
