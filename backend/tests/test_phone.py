import pytest

from app.auth.schemas import normalize_phone


@pytest.mark.parametrize(
    "raw",
    ["+77011234567", "87011234567", "8 701 123 45 67", "+7 (701) 123-45-67", "7011234567"],
)
def test_normalize_phone_formats(raw: str) -> None:
    assert normalize_phone(raw) == "+77011234567"


@pytest.mark.parametrize("raw", ["", "12345", "+1 202 555 0100 99", "abc"])
def test_normalize_phone_rejects_invalid(raw: str) -> None:
    with pytest.raises(ValueError):
        normalize_phone(raw)
