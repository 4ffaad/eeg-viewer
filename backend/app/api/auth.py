"""Public account and login-session endpoints."""

from __future__ import annotations

import hmac
import os

from fastapi import APIRouter, Cookie, Depends, Header, HTTPException, Request, Response, status
from pydantic import BaseModel, Field
from sqlmodel import Session

from backend.app.core.config import auth_configuration
from backend.app.core.edge_trust import client_address
from backend.app.core.security import (
    AUTH_COOKIE_NAME,
    require_request_origin,
    resolve_optional_user,
)
from backend.app.database.db import get_session
from backend.app.services.auth_service import (
    InvalidCredentials,
    MAX_PASSWORD_LENGTH,
    RegistrationClosed,
    SESSION_TTL,
    authenticate_local_user,
    public_user,
    register_user,
    revoke_session,
)
from backend.app.services.auth_rate_limiter import AuthRateLimiter


router = APIRouter(prefix="/api/auth", tags=["auth"])
auth_rate_limiter = AuthRateLimiter()


class Credentials(BaseModel):
    """Email/password payload used by local account forms."""

    email: str = Field(min_length=3, max_length=320)
    password: str = Field(max_length=MAX_PASSWORD_LENGTH)
    invite_code: str | None = Field(default=None, max_length=256)


def _require_local_accounts() -> None:
    if auth_configuration()[0] != "local-accounts":
        raise HTTPException(status_code=404, detail="Local account authentication is not enabled.")


def _check_auth_attempt(request: Request, kind: str, email: str) -> None:
    """Apply local admission control before expensive password operations."""

    if not auth_rate_limiter.allow(kind, client_address(request), email):
        raise HTTPException(
            status_code=429,
            detail="Too many authentication attempts. Try again later.",
            headers={"Retry-After": "60"},
        )


def _require_demo_invite(invite_code: str | None) -> None:
    """Require the owner-managed invite secret for public-demo registrations."""

    if os.getenv("APP_ENV", "development").strip().lower() != "demo":
        return
    expected = os.getenv("DEMO_REGISTRATION_INVITE_CODE", "").strip()
    supplied = (invite_code or "").strip()
    if not expected or not supplied or not hmac.compare_digest(
        expected.encode("utf-8"), supplied.encode("utf-8")
    ):
        raise HTTPException(
            status_code=403,
            detail="Sign-up is closed or the invitation is invalid. Ask the workspace owner.",
        )


def _set_session_cookie(request: Request, response: Response, raw_token: str) -> None:
    response.set_cookie(
        AUTH_COOKIE_NAME,
        raw_token,
        max_age=int(SESSION_TTL.total_seconds()),
        httponly=True,
        secure=request.url.scheme == "https",
        samesite="lax",
        path="/",
    )


@router.get("/session")
def get_auth_session(
    assertion: str | None = Header(default=None, alias="Cf-Access-Jwt-Assertion"),
    session_token: str | None = Cookie(default=None, alias=AUTH_COOKIE_NAME),
    db: Session = Depends(get_session),
) -> dict:
    """Return the current authentication state without exposing patient data."""

    user = resolve_optional_user(assertion, session_token, db)
    mode = auth_configuration()[0]
    return {"authenticated": mode == "local" or user is not None, "mode": mode, "user": public_user(user)}


@router.post("/register", status_code=status.HTTP_201_CREATED)
def register(
    credentials: Credentials,
    request: Request,
    response: Response,
    db: Session = Depends(get_session),
) -> dict:
    """Register and sign in one local account."""

    _require_local_accounts()
    require_request_origin(request)
    _check_auth_attempt(request, "register", credentials.email)
    _require_demo_invite(credentials.invite_code)
    try:
        user = register_user(db, credentials.email, credentials.password)
    except RegistrationClosed as exc:
        raise HTTPException(status_code=503, detail=str(exc), headers={"Retry-After": "3600"}) from exc
    except ValueError as exc:
        if "already exists" in str(exc):
            raise HTTPException(status_code=422, detail="Unable to register with these credentials.") from exc
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    # Registering a user creates no separate, unverified email workflow.
    _, raw_token = authenticate_local_user(db, user.email, credentials.password)
    _set_session_cookie(request, response, raw_token)
    return {"authenticated": True, "mode": auth_configuration()[0], "user": public_user(user)}


@router.post("/login")
def login(
    credentials: Credentials,
    request: Request,
    response: Response,
    db: Session = Depends(get_session),
) -> dict:
    """Authenticate a local account and set its HttpOnly session cookie."""

    _require_local_accounts()
    require_request_origin(request)
    _check_auth_attempt(request, "login", credentials.email)
    try:
        user, raw_token = authenticate_local_user(db, credentials.email, credentials.password)
    except InvalidCredentials as exc:
        raise HTTPException(status_code=401, detail=str(exc), headers={"WWW-Authenticate": "Bearer"}) from exc
    _set_session_cookie(request, response, raw_token)
    return {"authenticated": True, "mode": auth_configuration()[0], "user": public_user(user)}


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout(
    request: Request,
    response: Response,
    session_token: str | None = Cookie(default=None, alias=AUTH_COOKIE_NAME),
    db: Session = Depends(get_session),
) -> Response:
    """Revoke the current session and remove its browser cookie."""

    _require_local_accounts()
    require_request_origin(request)
    revoke_session(db, session_token)
    response.delete_cookie(AUTH_COOKIE_NAME, path="/")
    response.status_code = status.HTTP_204_NO_CONTENT
    return response
