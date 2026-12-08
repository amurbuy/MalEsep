"""Google Sign-In: verify the ID token that the client got from Google.

The ID token is a JWT signed by Google (RS256). We check:
- signature, with Google's public keys (fetched from JWKS_URL and cached);
- `aud` == our GOOGLE_CLIENT_ID (the token was issued for OUR app, not another one);
- `iss` is Google, `exp` is in the future.
"""

from dataclasses import dataclass
from functools import lru_cache
from typing import Any, Protocol

import jwt

from app.config import get_settings

JWKS_URL = "https://www.googleapis.com/oauth2/v3/certs"
ISSUERS = {"accounts.google.com", "https://accounts.google.com"}


class GoogleNotConfiguredError(Exception):
    pass


class InvalidGoogleTokenError(Exception):
    pass


@dataclass(frozen=True)
class GoogleIdentity:
    sub: str  # stable Google account id; never changes, unlike email
    name: str


class SigningKeySource(Protocol):
    def get_signing_key_from_jwt(self, token: str) -> Any: ...


@lru_cache
def _jwks_client() -> SigningKeySource:
    return jwt.PyJWKClient(JWKS_URL, cache_keys=True)


def verify_id_token(id_token: str) -> GoogleIdentity:
    """Blocking (may download Google keys): call it via asyncio.to_thread."""
    client_id = get_settings().google_client_id
    if not client_id:
        raise GoogleNotConfiguredError

    try:
        signing_key = _jwks_client().get_signing_key_from_jwt(id_token)
        claims: dict[str, Any] = jwt.decode(
            id_token,
            signing_key.key,
            algorithms=["RS256"],
            audience=client_id,
            options={"require": ["sub", "iss", "aud", "exp", "iat"]},
        )
    except jwt.PyJWTError as exc:
        raise InvalidGoogleTokenError(str(exc)) from exc

    if claims["iss"] not in ISSUERS:
        raise InvalidGoogleTokenError("wrong issuer")

    name = str(claims.get("name") or claims.get("given_name") or "Google").strip()[:100]
    return GoogleIdentity(sub=str(claims["sub"]), name=name or "Google")
