"""Role x action matrix (SPEC FR-3). The single source of truth for "who may do what".

Endpoints never compare roles directly; they ask `can(role, Action.X)`.
"""

from enum import StrEnum
from typing import Literal

Role = Literal["owner", "admin", "member"]
InviteRole = Literal["admin", "member"]

ROLES: tuple[Role, ...] = ("owner", "admin", "member")


class Action(StrEnum):
    # Farm
    VIEW_FARM = "view_farm"
    UPDATE_FARM = "update_farm"
    DELETE_FARM = "delete_farm"
    # Members
    VIEW_MEMBERS = "view_members"
    INVITE_MEMBER = "invite_member"
    INVITE_ADMIN = "invite_admin"
    CHANGE_ROLE = "change_role"  # grant/revoke admin, transfer ownership
    REMOVE_MEMBER = "remove_member"  # target has role "member"
    REMOVE_ADMIN = "remove_admin"  # target has role "admin"
    # Herd and audit (used by later tasks)
    CREATE_EVENT = "create_event"
    CREATE_COUNT = "create_count"
    DELETE_HERD_ITEMS = "delete_herd_items"  # delete animals / groups
    VIEW_AUDIT = "view_audit"


_ALL: frozenset[Role] = frozenset({"owner", "admin", "member"})
_OWNER_ADMIN: frozenset[Role] = frozenset({"owner", "admin"})
_OWNER: frozenset[Role] = frozenset({"owner"})

PERMISSIONS: dict[Action, frozenset[Role]] = {
    Action.VIEW_FARM: _ALL,
    Action.UPDATE_FARM: _OWNER_ADMIN,
    Action.DELETE_FARM: _OWNER,
    Action.VIEW_MEMBERS: _ALL,
    Action.INVITE_MEMBER: _OWNER_ADMIN,
    Action.INVITE_ADMIN: _OWNER,
    Action.CHANGE_ROLE: _OWNER,
    Action.REMOVE_MEMBER: _OWNER_ADMIN,
    Action.REMOVE_ADMIN: _OWNER,
    Action.CREATE_EVENT: _ALL,
    Action.CREATE_COUNT: _ALL,
    Action.DELETE_HERD_ITEMS: _OWNER_ADMIN,
    Action.VIEW_AUDIT: _OWNER_ADMIN,
}


def can(role: Role, action: Action) -> bool:
    return role in PERMISSIONS[action]
