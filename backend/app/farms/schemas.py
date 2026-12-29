"""Request/response models for farms, members and invites."""

import uuid
from datetime import datetime
from zoneinfo import available_timezones

from pydantic import BaseModel, Field, field_validator

from app.config import get_settings
from app.farms.permissions import InviteRole, Role


def _check_timezone(value: str) -> str:
    if value not in available_timezones():
        raise ValueError("invalid_timezone")
    return value


def _strip_required(value: str) -> str:
    value = value.strip()
    if not value:
        raise ValueError("required")
    return value


class FarmCreate(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    region: str | None = Field(None, max_length=100)
    timezone: str = Field(default_factory=lambda: get_settings().default_timezone)

    _name = field_validator("name")(_strip_required)
    _timezone = field_validator("timezone")(_check_timezone)


class FarmUpdate(BaseModel):
    """PATCH: only the fields that are sent are changed."""

    name: str | None = Field(None, min_length=1, max_length=100)
    region: str | None = Field(None, max_length=100)
    timezone: str | None = None

    @field_validator("name")
    @classmethod
    def _name(cls, value: str | None) -> str | None:
        return None if value is None else _strip_required(value)

    @field_validator("timezone")
    @classmethod
    def _timezone(cls, value: str | None) -> str | None:
        return None if value is None else _check_timezone(value)


class FarmDelete(BaseModel):
    confirm_name: str = Field(description="Must equal the farm name exactly")


class FarmOut(BaseModel):
    id: uuid.UUID
    name: str
    region: str | None
    timezone: str
    created_at: datetime
    my_role: Role


class MemberOut(BaseModel):
    user_id: uuid.UUID
    name: str
    role: Role
    joined_at: datetime


class RoleChange(BaseModel):
    role: Role = Field(description='"owner" transfers ownership; the current owner becomes admin')


class InviteCreate(BaseModel):
    role: InviteRole = "member"


class InviteOut(BaseModel):
    code: str
    link: str
    role: InviteRole
    expires_at: datetime


class InvitePreview(BaseModel):
    farm_name: str
    role: InviteRole
