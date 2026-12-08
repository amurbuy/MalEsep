"""Request/response models (the API contract) for auth endpoints."""

import re
import uuid
from typing import Literal

from pydantic import BaseModel, Field, field_validator

from app.auth.models import Lang

Role = Literal["owner", "admin", "member"]


def normalize_phone(raw: str) -> str:
    """'8 701 123 45 67', '+7 (701) 123-45-67', '7011234567' -> '+77011234567'."""
    digits = re.sub(r"\D", "", raw)
    if len(digits) == 11 and digits[0] in "78":
        digits = "7" + digits[1:]
    elif len(digits) == 10:
        digits = "7" + digits
    else:
        raise ValueError("invalid_phone")
    return "+" + digits


class RegisterRequest(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    phone: str
    password: str = Field(min_length=8, max_length=128)
    lang: Lang = "kk"

    @field_validator("name")
    @classmethod
    def strip_name(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("name_required")
        return value

    @field_validator("phone")
    @classmethod
    def check_phone(cls, value: str) -> str:
        return normalize_phone(value)


class LoginRequest(BaseModel):
    phone: str
    password: str = Field(max_length=128)

    @field_validator("phone")
    @classmethod
    def check_phone(cls, value: str) -> str:
        return normalize_phone(value)


class GoogleAuthRequest(BaseModel):
    id_token: str = Field(min_length=1, description="ID token from Google Identity Services")
    lang: Lang = Field("kk", description="Used only when a new user is created")


class RefreshRequest(BaseModel):
    refresh_token: str


class TokenPair(BaseModel):
    access_token: str
    refresh_token: str
    token_type: Literal["bearer"] = "bearer"
    expires_in: int = Field(description="Access token lifetime in seconds")


class MembershipOut(BaseModel):
    """Filled in by the farms task; empty list until then."""

    farm_id: uuid.UUID
    farm_name: str
    role: Role


class MeResponse(BaseModel):
    id: uuid.UUID
    name: str
    phone: str | None
    lang: Lang
    memberships: list[MembershipOut]
