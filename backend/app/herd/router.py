"""HTTP endpoints of the herd feature."""

from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth.deps import get_current_user
from app.db import get_session
from app.herd import service
from app.herd.categories import parse_categories
from app.herd.schemas import SpeciesOut

router = APIRouter(tags=["herd"])

Session = Annotated[AsyncSession, Depends(get_session)]


@router.get("/species", dependencies=[Depends(get_current_user)])
async def list_species(session: Session) -> list[SpeciesOut]:
    """Species with pregnancy length, weaning age and age categories. Same for every farm."""
    return [
        SpeciesOut(
            species=row.species,
            gestation_min_days=row.gestation_min_days,
            gestation_max_days=row.gestation_max_days,
            weaning_age_months=row.weaning_age_months,
            categories=parse_categories(row.categories),
        )
        for row in await service.list_species(session)
    ]
