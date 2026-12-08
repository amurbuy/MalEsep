"""FR-3 acceptance: every role x action pair returns the expected status.

Each case starts from a fresh farm with: owner, admin, admin2, member, member2,
plus an outsider (not a member).
"""

from collections.abc import Awaitable, Callable
from dataclasses import dataclass
from typing import Any

import pytest
from httpx import AsyncClient, Response
from sqlalchemy.ext.asyncio import AsyncSession

from app.farms.models import Membership
from app.farms.permissions import PERMISSIONS, ROLES, Action
from tests.conftest import AuthedUser, UserFactory


@dataclass
class Farm:
    id: str
    owner: AuthedUser
    admin: AuthedUser
    admin2: AuthedUser
    member: AuthedUser
    member2: AuthedUser
    outsider: AuthedUser

    def as_role(self, role: str) -> AuthedUser:
        return {
            "owner": self.owner,
            "admin": self.admin,
            "member": self.member,
            "outsider": self.outsider,
        }[role]


@pytest.fixture
async def farm(client: AsyncClient, session: AsyncSession, make_user: UserFactory) -> Farm:
    owner = await make_user("Owner")
    created = await client.post("/api/v1/farms", json={"name": "Ферма"}, headers=owner.headers)
    assert created.status_code == 201
    farm_id = created.json()["id"]

    people = {}
    for name, role in [
        ("admin", "admin"),
        ("admin2", "admin"),
        ("member", "member"),
        ("member2", "member"),
    ]:
        people[name] = await make_user(name)
        session.add(Membership(user_id=people[name].id, farm_id=farm_id, role=role))
    await session.flush()
    return Farm(id=farm_id, owner=owner, outsider=await make_user("Outsider"), **people)


Call = Callable[[AsyncClient, Farm, AuthedUser], Awaitable[Response]]


def _req(method: str, path: str, body: dict[str, Any] | None = None) -> Call:
    async def call(client: AsyncClient, f: Farm, actor: AuthedUser) -> Response:
        url = path.format(farm=f.id, member=f.member2.id, admin=f.admin2.id)
        return await client.request(method, url, json=body, headers=actor.headers)

    return call


# (action name, request, expected status for owner, admin, member, outsider)
CASES: list[tuple[str, Call, tuple[int, int, int, int]]] = [
    ("view farm", _req("GET", "/api/v1/farms/{farm}"), (200, 200, 200, 404)),
    ("update farm", _req("PATCH", "/api/v1/farms/{farm}", {"name": "X"}), (200, 200, 403, 404)),
    ("view members", _req("GET", "/api/v1/farms/{farm}/members"), (200, 200, 200, 404)),
    (
        "invite member",
        _req("POST", "/api/v1/farms/{farm}/invites", {"role": "member"}),
        (201, 201, 403, 404),
    ),
    (
        "invite admin",
        _req("POST", "/api/v1/farms/{farm}/invites", {"role": "admin"}),
        (201, 403, 403, 404),
    ),
    (
        "grant admin",
        _req("PATCH", "/api/v1/farms/{farm}/members/{member}", {"role": "admin"}),
        (200, 403, 403, 404),
    ),
    (
        "revoke admin",
        _req("PATCH", "/api/v1/farms/{farm}/members/{admin}", {"role": "member"}),
        (200, 403, 403, 404),
    ),
    (
        "transfer ownership",
        _req("PATCH", "/api/v1/farms/{farm}/members/{admin}", {"role": "owner"}),
        (200, 403, 403, 404),
    ),
    (
        "remove member",
        _req("DELETE", "/api/v1/farms/{farm}/members/{member}"),
        (204, 204, 403, 404),
    ),
    (
        "remove admin",
        _req("DELETE", "/api/v1/farms/{farm}/members/{admin}"),
        (204, 403, 403, 404),
    ),
    (
        "delete farm",
        _req("DELETE", "/api/v1/farms/{farm}", {"confirm_name": "Ферма"}),
        (204, 403, 403, 404),
    ),
]

ROLE_COLUMNS = ("owner", "admin", "member", "outsider")


@pytest.mark.parametrize(
    ("call", "role", "expected"),
    [
        pytest.param(call, role, statuses[i], id=f"{name}-{role}")
        for name, call, statuses in CASES
        for i, role in enumerate(ROLE_COLUMNS)
    ],
)
async def test_role_action_matrix(
    client: AsyncClient, farm: Farm, call: Call, role: str, expected: int
) -> None:
    response = await call(client, farm, farm.as_role(role))
    assert response.status_code == expected, response.text


def test_permission_table_covers_every_action_and_matches_fr3() -> None:
    assert set(PERMISSIONS) == set(Action)
    assert all(roles <= set(ROLES) for roles in PERMISSIONS.values())
    # FR-3 spot checks: member may create events/counts, may not delete herd items.
    assert "member" in PERMISSIONS[Action.CREATE_EVENT]
    assert "member" in PERMISSIONS[Action.CREATE_COUNT]
    assert "member" not in PERMISSIONS[Action.DELETE_HERD_ITEMS]
    assert PERMISSIONS[Action.DELETE_FARM] == {"owner"}
    assert PERMISSIONS[Action.CHANGE_ROLE] == {"owner"}
