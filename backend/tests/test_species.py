"""FR-8: species reference data and age categories."""

from datetime import date
from typing import Any

import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.herd import service
from app.herd.categories import (
    SEXES,
    SPECIES,
    Sex,
    Species,
    age_in_months,
    derive_category,
    parse_categories,
)
from tests.conftest import UserFactory

BORN = date(2024, 1, 15)


def after(months: int, days: int = 0) -> date:
    year, month = divmod(BORN.month - 1 + months, 12)
    return date(BORN.year + year, month + 1, BORN.day + days)


@pytest.mark.parametrize(
    ("born", "on", "months"),
    [
        (date(2024, 1, 15), date(2024, 1, 15), 0),
        (date(2024, 1, 15), date(2024, 2, 14), 0),
        (date(2024, 1, 15), date(2024, 2, 15), 1),
        (date(2023, 11, 20), date(2024, 3, 19), 3),  # across a year
        (date(2024, 10, 31), date(2025, 2, 27), 3),
        (date(2024, 10, 31), date(2025, 2, 28), 4),  # February has no 31st
        (date(2024, 2, 29), date(2025, 2, 28), 12),  # born on a leap day
    ],
)
def test_age_in_months(born: date, on: date, months: int) -> None:
    assert age_in_months(born, on) == months


def test_age_before_birth_is_an_error() -> None:
    with pytest.raises(ValueError, match="before birth_date"):
        age_in_months(date(2024, 1, 2), date(2024, 1, 1))


# (species, sex, stages): each stage is (first full month, category).
STAGES: list[tuple[Species, Sex, list[tuple[int, str]]]] = [
    ("sheep", "female", [(0, "lamb"), (4, "young_ewe"), (12, "ewe")]),
    ("sheep", "male", [(0, "lamb"), (4, "young_ram"), (12, "ram")]),
    ("sheep", "castrated", [(0, "lamb"), (4, "wether")]),
    ("goat", "female", [(0, "kid"), (4, "young_doe"), (12, "doe")]),
    ("goat", "male", [(0, "kid"), (4, "young_buck"), (12, "buck")]),
    ("goat", "castrated", [(0, "kid"), (4, "wether")]),
    ("cattle", "female", [(0, "calf"), (6, "heifer"), (24, "cow")]),
    ("cattle", "male", [(0, "calf"), (6, "young_bull"), (18, "bull")]),
    ("cattle", "castrated", [(0, "calf"), (6, "steer")]),
    ("horse", "female", [(0, "foal"), (12, "young_mare"), (36, "mare")]),
    ("horse", "male", [(0, "foal"), (12, "young_stallion"), (36, "stallion")]),
    ("horse", "castrated", [(0, "foal"), (12, "gelding")]),
    ("camel", "female", [(0, "camel_calf"), (12, "young_female"), (48, "female")]),
    ("camel", "male", [(0, "camel_calf"), (12, "young_male"), (48, "male")]),
    ("camel", "castrated", [(0, "camel_calf"), (12, "gelded")]),
]


def test_stages_cover_every_species_and_sex() -> None:
    assert {(species, sex) for species, sex, _ in STAGES} == {
        (species, sex) for species in SPECIES for sex in SEXES
    }


@pytest.mark.parametrize(("species", "sex", "stages"), STAGES)
async def test_category_changes_exactly_on_the_day(
    session: AsyncSession, species: Species, sex: Sex, stages: list[tuple[int, str]]
) -> None:
    rows = {row.species: row for row in await service.list_species(session)}
    categories = parse_categories(rows[species].categories)

    previous = None
    for month, code in stages:
        assert derive_category(categories, sex, BORN, after(month)) == code
        if previous:
            assert derive_category(categories, sex, BORN, after(month, days=-1)) == previous
        previous = code
    assert derive_category(categories, sex, BORN, after(300)) == previous  # very old


def stage(code: str, start: int, end: int | None, sexes: tuple[Sex, ...] = SEXES) -> dict[str, Any]:
    return {"code": code, "sexes": list(sexes), "from_months": start, "to_months": end}


@pytest.mark.parametrize(
    ("raw", "message"),
    [
        ([], "at least 1"),
        ([stage("a", 0, 4), stage("b", 5, None)], "gap or overlap"),
        ([stage("a", 0, 6), stage("b", 5, None)], "gap or overlap"),
        ([stage("a", 1, None)], "from birth"),
        ([stage("a", 0, 12)], "from birth"),
        ([stage("a", 0, None, ("female", "male"))], "castrated"),
        ([stage("a", 0, 4), stage("a", 4, None)], "duplicate"),
        ([stage("a", 4, 4)], "empty age range"),
    ],
)
def test_broken_categories_are_rejected(raw: list[dict[str, Any]], message: str) -> None:
    with pytest.raises(ValueError, match=message):
        parse_categories(raw)


async def test_species_endpoint(client: AsyncClient, make_user: UserFactory) -> None:
    assert (await client.get("/api/v1/species")).status_code == 401

    user = await make_user("A")
    response = await client.get("/api/v1/species", headers=user.headers)
    assert response.status_code == 200
    body = response.json()
    assert [
        (s["species"], s["gestation_min_days"], s["gestation_max_days"], s["weaning_age_months"])
        for s in body
    ] == [
        ("sheep", 145, 150, 4),
        ("goat", 145, 155, 4),
        ("cattle", 280, 285, 6),
        ("horse", 330, 345, 6),
        ("camel", 370, 400, 12),
    ]
    assert body[0]["categories"][0] == stage("lamb", 0, 4)
