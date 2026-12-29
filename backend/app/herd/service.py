"""Herd business logic."""

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.herd.categories import SPECIES
from app.herd.models import SpeciesConfig


async def list_species(session: AsyncSession) -> list[SpeciesConfig]:
    rows = await session.scalars(select(SpeciesConfig))
    return sorted(rows, key=lambda row: SPECIES.index(row.species))
