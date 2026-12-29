"""Age categories: which name an animal has at its age (lamb -> young ewe -> ewe)."""

from calendar import monthrange
from datetime import date
from itertools import pairwise
from typing import Annotated, Literal, Self, get_args

from pydantic import BaseModel, Field, TypeAdapter, model_validator

Species = Literal["sheep", "goat", "cattle", "horse", "camel"]
Sex = Literal["female", "male", "castrated"]

SPECIES: tuple[Species, ...] = get_args(Species)
SEXES: tuple[Sex, ...] = get_args(Sex)


class AgeCategory(BaseModel):
    """Age range in full months: from_months <= age < to_months (None = no upper limit)."""

    code: str = Field(pattern=r"^[a-z_]{1,32}$")
    sexes: list[Sex] = Field(min_length=1)
    from_months: int = Field(ge=0)
    to_months: int | None = Field(None, gt=0)

    @model_validator(mode="after")
    def _check_range(self) -> Self:
        if self.to_months is not None and self.to_months <= self.from_months:
            raise ValueError(f"{self.code}: empty age range")
        return self


def _check_complete(categories: list[AgeCategory]) -> list[AgeCategory]:
    """Every sex must have exactly one category at every age: no gaps, no overlaps."""
    codes = [category.code for category in categories]
    if len(codes) != len(set(codes)):
        raise ValueError("duplicate category code")
    for sex in SEXES:
        ranges = sorted((c for c in categories if sex in c.sexes), key=lambda c: c.from_months)
        if not ranges or ranges[0].from_months != 0 or ranges[-1].to_months is not None:
            raise ValueError(f"{sex}: categories must cover all ages from birth")
        if any(left.to_months != right.from_months for left, right in pairwise(ranges)):
            raise ValueError(f"{sex}: gap or overlap between categories")
    return categories


CategoryList = Annotated[list[AgeCategory], Field(min_length=1)]
_category_list: TypeAdapter[list[AgeCategory]] = TypeAdapter(CategoryList)


def parse_categories(raw: object) -> list[AgeCategory]:
    """Validate the JSON stored in species_config.categories."""
    return _check_complete(_category_list.validate_python(raw))


def age_in_months(birth_date: date, on_date: date) -> int:
    """Full months lived. Born on the 31st: a month is complete on the last day of a shorter one."""
    if on_date < birth_date:
        raise ValueError("on_date is before birth_date")
    months = (on_date.year - birth_date.year) * 12 + on_date.month - birth_date.month
    last_day = monthrange(on_date.year, on_date.month)[1]
    if on_date.day < min(birth_date.day, last_day):
        months -= 1
    return months


def derive_category(
    categories: list[AgeCategory], sex: Sex, birth_date: date, on_date: date
) -> str:
    age = age_in_months(birth_date, on_date)
    for category in categories:
        if sex not in category.sexes or age < category.from_months:
            continue
        if category.to_months is None or age < category.to_months:
            return category.code
    raise ValueError(f"no category for {sex} at {age} months")  # parse_categories prevents this
