"""Database tables of the herd feature."""

from typing import Any

from sqlalchemy import CheckConstraint, String
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.db import Base
from app.herd.categories import Species


class SpeciesConfig(Base):
    """Reference data, the same for all farms. Filled and changed only by migrations."""

    __tablename__ = "species_config"
    __table_args__ = (
        CheckConstraint(
            "gestation_min_days > 0 AND gestation_min_days <= gestation_max_days",
            name="gestation_range",
        ),
    )

    species: Mapped[Species] = mapped_column(String(16), primary_key=True)
    gestation_min_days: Mapped[int]
    gestation_max_days: Mapped[int]
    weaning_age_months: Mapped[int]
    categories: Mapped[list[dict[str, Any]]] = mapped_column(JSONB)
