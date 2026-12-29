"""create species config

Revision ID: 50de9f8741f4
Revises: be3da182d578
Create Date: 2026-12-29 15:03:38.004112

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = "50de9f8741f4"
down_revision: str | Sequence[str] | None = "be3da182d578"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

ALL = ["female", "male", "castrated"]


def _stages(
    *,
    baby: str,
    baby_until: int,
    young_female: tuple[str, int],
    young_male: tuple[str, int],
    adults: tuple[str, str, str],
) -> list[dict[str, object]]:
    """Ages in full months. A castrated male goes from baby straight to its adult name."""
    young_f, female_adult_from = young_female
    young_m, male_adult_from = young_male
    female, male, castrated = adults

    def stage(code: str, sexes: list[str], start: int, end: int | None) -> dict[str, object]:
        return {"code": code, "sexes": sexes, "from_months": start, "to_months": end}

    return [
        stage(baby, ALL, 0, baby_until),
        stage(young_f, ["female"], baby_until, female_adult_from),
        stage(young_m, ["male"], baby_until, male_adult_from),
        stage(female, ["female"], female_adult_from, None),
        stage(male, ["male"], male_adult_from, None),
        stage(castrated, ["castrated"], baby_until, None),
    ]


# species, gestation min/max days, weaning age in months, categories.
# Approximate values, to be verified (SPEC §11). To change them write a new migration.
SPECIES = [
    (
        "sheep",
        145,
        150,
        4,
        _stages(
            baby="lamb",
            baby_until=4,
            young_female=("young_ewe", 12),
            young_male=("young_ram", 12),
            adults=("ewe", "ram", "wether"),
        ),
    ),
    (
        "goat",
        145,
        155,
        4,
        _stages(
            baby="kid",
            baby_until=4,
            young_female=("young_doe", 12),
            young_male=("young_buck", 12),
            adults=("doe", "buck", "wether"),
        ),
    ),
    (
        "cattle",
        280,
        285,
        6,
        _stages(
            baby="calf",
            baby_until=6,
            young_female=("heifer", 24),
            young_male=("young_bull", 18),
            adults=("cow", "bull", "steer"),
        ),
    ),
    (
        "horse",
        330,
        345,
        6,
        _stages(
            baby="foal",
            baby_until=12,
            young_female=("young_mare", 36),
            young_male=("young_stallion", 36),
            adults=("mare", "stallion", "gelding"),
        ),
    ),
    (
        "camel",
        370,
        400,
        12,
        _stages(
            baby="camel_calf",
            baby_until=12,
            young_female=("young_female", 48),
            young_male=("young_male", 48),
            adults=("female", "male", "gelded"),
        ),
    ),
]


def upgrade() -> None:
    """Upgrade schema."""
    table = op.create_table(
        "species_config",
        sa.Column("species", sa.String(length=16), nullable=False),
        sa.Column("gestation_min_days", sa.Integer(), nullable=False),
        sa.Column("gestation_max_days", sa.Integer(), nullable=False),
        sa.Column("weaning_age_months", sa.Integer(), nullable=False),
        sa.Column("categories", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.CheckConstraint(
            "gestation_min_days > 0 AND gestation_min_days <= gestation_max_days",
            name=op.f("ck_species_config_gestation_range"),
        ),
        sa.PrimaryKeyConstraint("species", name=op.f("pk_species_config")),
    )
    columns = (
        "species",
        "gestation_min_days",
        "gestation_max_days",
        "weaning_age_months",
        "categories",
    )
    op.bulk_insert(table, [dict(zip(columns, row, strict=True)) for row in SPECIES])


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_table("species_config")
