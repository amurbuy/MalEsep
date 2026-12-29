"""FR-1 (farm account), FR-2 (invites), ownership rules."""

from datetime import UTC, datetime, timedelta

import pytest
from httpx import AsyncClient
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.farms.models import Invite, Membership
from tests.conftest import AuthedUser, UserFactory


async def create_farm(client: AsyncClient, owner: AuthedUser, name: str = "Ферма Асана") -> str:
    response = await client.post("/api/v1/farms", json={"name": name}, headers=owner.headers)
    assert response.status_code == 201, response.text
    farm_id: str = response.json()["id"]
    return farm_id


async def invite(client: AsyncClient, farm_id: str, by: AuthedUser, role: str = "member") -> str:
    response = await client.post(
        f"/api/v1/farms/{farm_id}/invites", json={"role": role}, headers=by.headers
    )
    assert response.status_code == 201, response.text
    code: str = response.json()["code"]
    return code


# --- FR-1 -------------------------------------------------------------------


async def test_create_farm_makes_caller_owner(client: AsyncClient, make_user: UserFactory) -> None:
    owner = await make_user("Асан")
    response = await client.post(
        "/api/v1/farms",
        json={"name": "  Ферма Асана  ", "region": "Алматинская"},
        headers=owner.headers,
    )
    assert response.status_code == 201
    body = response.json()
    assert body["name"] == "Ферма Асана"
    assert body["timezone"] == "Asia/Almaty"
    assert body["my_role"] == "owner"

    me = (await client.get("/api/v1/me", headers=owner.headers)).json()
    assert me["memberships"] == [
        {"farm_id": body["id"], "farm_name": "Ферма Асана", "role": "owner"}
    ]


async def test_user_can_belong_to_several_farms(
    client: AsyncClient, make_user: UserFactory
) -> None:
    asan, bolat = await make_user("Асан"), await make_user("Болат")
    own_farm = await create_farm(client, asan, "Своя")
    bolat_farm = await create_farm(client, bolat, "Болата")
    code = await invite(client, bolat_farm, bolat)
    assert (
        await client.post(f"/api/v1/invites/{code}/accept", headers=asan.headers)
    ).status_code == 201

    memberships = (await client.get("/api/v1/me", headers=asan.headers)).json()["memberships"]
    assert {(m["farm_id"], m["role"]) for m in memberships} == {
        (own_farm, "owner"),
        (bolat_farm, "member"),
    }


async def test_create_farm_validation(client: AsyncClient, make_user: UserFactory) -> None:
    user = await make_user("A")
    bad_tz = await client.post(
        "/api/v1/farms", json={"name": "F", "timezone": "Mars/Base"}, headers=user.headers
    )
    blank = await client.post("/api/v1/farms", json={"name": "   "}, headers=user.headers)
    anonymous = await client.post("/api/v1/farms", json={"name": "F"})
    assert bad_tz.status_code == blank.status_code == 422
    assert anonymous.status_code == 401


# --- FR-2 invites -----------------------------------------------------------


async def test_invite_flow(client: AsyncClient, make_user: UserFactory) -> None:
    owner, guest = await make_user("Owner"), await make_user("Guest")
    farm_id = await create_farm(client, owner)

    response = await client.post(
        f"/api/v1/farms/{farm_id}/invites", json={"role": "admin"}, headers=owner.headers
    )
    body = response.json()
    assert len(body["code"]) == 8
    assert body["link"] == f"http://localhost:5173/invite/{body['code']}"
    expires = datetime.fromisoformat(body["expires_at"])
    assert timedelta(days=6, hours=23) < expires - datetime.now(UTC) <= timedelta(days=7)

    # Code typed by hand: lowercase, with a dash.
    typed = f"{body['code'][:4].lower()}-{body['code'][4:].lower()}"
    accepted = await client.post(f"/api/v1/invites/{typed}/accept", headers=guest.headers)
    assert accepted.status_code == 201
    assert accepted.json() == {"farm_id": farm_id, "farm_name": "Ферма Асана", "role": "admin"}

    members = (await client.get(f"/api/v1/farms/{farm_id}/members", headers=guest.headers)).json()
    assert [(m["name"], m["role"]) for m in members] == [("Owner", "owner"), ("Guest", "admin")]


async def test_invite_is_single_use(client: AsyncClient, make_user: UserFactory) -> None:
    owner, first, second = await make_user("O"), await make_user("A"), await make_user("B")
    farm_id = await create_farm(client, owner)
    code = await invite(client, farm_id, owner)

    assert (
        await client.post(f"/api/v1/invites/{code}/accept", headers=first.headers)
    ).status_code == 201
    again = await client.post(f"/api/v1/invites/{code}/accept", headers=second.headers)
    assert again.status_code == 410
    assert again.json() == {"detail": "invite_expired"}


async def test_expired_unknown_and_already_member(
    client: AsyncClient, session: AsyncSession, make_user: UserFactory
) -> None:
    owner, guest = await make_user("O"), await make_user("G")
    farm_id = await create_farm(client, owner)

    code = await invite(client, farm_id, owner)
    invite_row = await session.get(Invite, code)
    assert invite_row is not None
    invite_row.expires_at = datetime.now(UTC) - timedelta(seconds=1)
    await session.flush()
    expired = await client.post(f"/api/v1/invites/{code}/accept", headers=guest.headers)
    assert expired.status_code == 410

    unknown = await client.post("/api/v1/invites/ZZZZZZZZ/accept", headers=guest.headers)
    assert unknown.status_code == 404

    own_code = await invite(client, farm_id, owner)
    already = await client.post(f"/api/v1/invites/{own_code}/accept", headers=owner.headers)
    assert already.status_code == 409


async def test_accept_is_rate_limited(client: AsyncClient, make_user: UserFactory) -> None:
    guest = await make_user("G")
    for _ in range(10):
        await client.post("/api/v1/invites/WRONGCODE/accept", headers=guest.headers)
    blocked = await client.post("/api/v1/invites/WRONGCODE/accept", headers=guest.headers)
    assert blocked.status_code == 429


# --- ownership --------------------------------------------------------------


async def count_owners(session: AsyncSession, farm_id: str) -> int:
    return (
        await session.scalar(
            select(func.count()).where(Membership.farm_id == farm_id, Membership.role == "owner")
        )
        or 0
    )


async def test_transfer_ownership_keeps_exactly_one_owner(
    client: AsyncClient, session: AsyncSession, make_user: UserFactory
) -> None:
    owner, heir = await make_user("Old"), await make_user("Heir")
    farm_id = await create_farm(client, owner)
    code = await invite(client, farm_id, owner)
    await client.post(f"/api/v1/invites/{code}/accept", headers=heir.headers)

    response = await client.patch(
        f"/api/v1/farms/{farm_id}/members/{heir.id}", json={"role": "owner"}, headers=owner.headers
    )
    assert response.status_code == 200
    assert response.json()["role"] == "owner"
    assert await count_owners(session, farm_id) == 1

    old_view = (await client.get(f"/api/v1/farms/{farm_id}", headers=owner.headers)).json()
    assert old_view["my_role"] == "admin"
    # The old owner lost owner-only rights.
    denied = await client.request(
        "DELETE",
        f"/api/v1/farms/{farm_id}",
        json={"confirm_name": "Ферма Асана"},
        headers=owner.headers,
    )
    assert denied.status_code == 403


async def test_database_rejects_second_owner(
    client: AsyncClient, session: AsyncSession, make_user: UserFactory
) -> None:
    owner, intruder = await make_user("O"), await make_user("I")
    farm_id = await create_farm(client, owner)
    session.add(Membership(user_id=intruder.id, farm_id=farm_id, role="owner"))
    with pytest.raises(IntegrityError):
        await session.flush()


async def test_owner_cannot_change_own_role_or_leave(
    client: AsyncClient, make_user: UserFactory
) -> None:
    owner = await make_user("O")
    farm_id = await create_farm(client, owner)
    own_role = await client.patch(
        f"/api/v1/farms/{farm_id}/members/{owner.id}",
        json={"role": "member"},
        headers=owner.headers,
    )
    leave = await client.delete(
        f"/api/v1/farms/{farm_id}/members/{owner.id}", headers=owner.headers
    )
    assert own_role.status_code == 400
    assert leave.status_code == 409
    assert leave.json() == {"detail": "owner_cannot_leave"}


async def test_member_can_leave_and_nobody_removes_owner(
    client: AsyncClient, make_user: UserFactory
) -> None:
    owner, admin, member = await make_user("O"), await make_user("A"), await make_user("M")
    farm_id = await create_farm(client, owner)
    for user, role in ((admin, "admin"), (member, "member")):
        code = await invite(client, farm_id, owner, role)
        await client.post(f"/api/v1/invites/{code}/accept", headers=user.headers)

    kick_owner = await client.delete(
        f"/api/v1/farms/{farm_id}/members/{owner.id}", headers=admin.headers
    )
    assert kick_owner.status_code == 403
    assert kick_owner.json() == {"detail": "cannot_remove_owner"}

    leave = await client.delete(
        f"/api/v1/farms/{farm_id}/members/{member.id}", headers=member.headers
    )
    assert leave.status_code == 204
    gone = await client.get(f"/api/v1/farms/{farm_id}", headers=member.headers)
    assert gone.status_code == 404


async def test_delete_farm_requires_exact_name_and_cascades(
    client: AsyncClient, session: AsyncSession, make_user: UserFactory
) -> None:
    owner = await make_user("O")
    farm_id = await create_farm(client, owner)
    await invite(client, farm_id, owner)

    wrong = await client.request(
        "DELETE",
        f"/api/v1/farms/{farm_id}",
        json={"confirm_name": "ферма асана"},
        headers=owner.headers,
    )
    assert wrong.status_code == 400

    ok = await client.request(
        "DELETE",
        f"/api/v1/farms/{farm_id}",
        json={"confirm_name": "Ферма Асана"},
        headers=owner.headers,
    )
    assert ok.status_code == 204
    assert (await client.get(f"/api/v1/farms/{farm_id}", headers=owner.headers)).status_code == 404
    leftovers = await session.scalar(
        select(func.count()).select_from(Invite).where(Invite.farm_id == farm_id)
    )
    assert leftovers == 0
    assert (await client.get("/api/v1/me", headers=owner.headers)).json()["memberships"] == []


# --- invite preview ---------------------------------------------------------


async def test_invite_preview_shows_farm_without_joining(
    client: AsyncClient, make_user: UserFactory
) -> None:
    owner, guest = await make_user("O"), await make_user("G")
    farm_id = await create_farm(client, owner)
    code = await invite(client, farm_id, owner)

    for _ in range(2):  # looking does not use up the code
        preview = await client.get(f"/api/v1/invites/{code}", headers=guest.headers)
        assert preview.status_code == 200
        assert preview.json() == {"farm_name": "Ферма Асана", "role": "member"}
    not_joined = await client.get(f"/api/v1/farms/{farm_id}", headers=guest.headers)
    assert not_joined.status_code == 404
    assert (await client.get(f"/api/v1/invites/{code}")).status_code == 401


async def test_invite_preview_errors(
    client: AsyncClient, session: AsyncSession, make_user: UserFactory
) -> None:
    owner, guest, late = await make_user("O"), await make_user("G"), await make_user("L")
    farm_id = await create_farm(client, owner)
    code = await invite(client, farm_id, owner)

    async def preview(who: AuthedUser, code: str) -> tuple[int, str]:
        response = await client.get(f"/api/v1/invites/{code}", headers=who.headers)
        return response.status_code, response.json()["detail"]

    assert await preview(guest, "AAAAAAAA") == (404, "invite_not_found")
    assert await preview(owner, code) == (409, "already_member")
    await client.post(f"/api/v1/invites/{code}/accept", headers=guest.headers)
    # The same link again: a member is told so, a stranger sees a used invite.
    assert await preview(guest, code) == (409, "already_member")
    assert await preview(late, code) == (410, "invite_expired")

    second = await invite(client, farm_id, owner)
    row = await session.get(Invite, second)
    assert row is not None
    row.expires_at = datetime.now(UTC) - timedelta(seconds=1)
    await session.flush()
    assert await preview(late, second) == (410, "invite_expired")


@pytest.mark.parametrize(("method", "suffix"), [("GET", ""), ("POST", "/accept")])
async def test_guessing_different_invite_codes_is_limited(
    client: AsyncClient, make_user: UserFactory, method: str, suffix: str
) -> None:
    user = await make_user("Bot")
    statuses = [
        (
            await client.request(
                method, f"/api/v1/invites/GUESS{n:03}{suffix}", headers=user.headers
            )
        ).status_code
        for n in range(11)
    ]
    assert statuses == [404] * 10 + [429]
