"""Response models for the herd feature. Names are codes, the client translates them."""

from pydantic import BaseModel

from app.herd.categories import AgeCategory, Species


class SpeciesOut(BaseModel):
    species: Species
    gestation_min_days: int
    gestation_max_days: int
    weaning_age_months: int
    categories: list[AgeCategory]
