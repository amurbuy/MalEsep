"""Farm-scoped authorization. EVERY endpoint under /farms/{farm_id} goes through here.

- `member: FarmMember` -> the caller's membership; 404 if not a member of this farm.
- `Depends(require(Action.X))` -> additionally 403 if the role may not do X.
"""

import uuid
from collections.abc import Awaitable, Callable
from typing import Annotated

from fastapi import Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth.deps import CurrentUser
from app.db import get_session
from app.farms.models import Membership
from app.farms.permissions import Action, can


async def get_membership(
    farm_id: uuid.UUID,
    user: CurrentUser,
    session: Annotated[AsyncSession, Depends(get_session)],
) -> Membership:
    membership = await session.get(Membership, (user.id, farm_id))
    if membership is None:
        # 404, not 403: outsiders must not learn that this farm id exists.
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail="farm_not_found")
    return membership


FarmMember = Annotated[Membership, Depends(get_membership)]


def require(action: Action) -> Callable[[Membership], Awaitable[Membership]]:
    async def check(membership: FarmMember) -> Membership:
        if not can(membership.role, action):
            raise HTTPException(status.HTTP_403_FORBIDDEN, detail="forbidden")
        return membership

    return check
