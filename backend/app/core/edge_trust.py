"""Optional trust boundary between the hosted frontend proxy and the backend.

The public demo reaches the backend through the frontend's ``/api/*`` rewrite,
but the backend origin is also reachable directly. When ``EDGE_SHARED_SECRET``
is set, every request except ``/health`` must carry that secret in
``X-MDS01-Edge-Secret``. The frontend proxy adds it, strips any copy a browser
sent, and adds ``X-MDS01-Client-IP`` from the hosting edge's own client
address. Only requests carrying the secret may supply that address, so the
per-IP auth limit no longer depends on a client-controlled
``X-Forwarded-For``. Unset (the default), behaviour is unchanged.
"""

from __future__ import annotations

import hmac
import ipaddress
import os

from fastapi import Request


EDGE_SECRET_HEADER = "x-mds01-edge-secret"
CLIENT_IP_HEADER = "x-mds01-client-ip"
MIN_EDGE_SECRET_LENGTH = 32
_EXEMPT_PATHS = frozenset({"/health"})


def edge_shared_secret() -> str | None:
    """Return the configured edge secret, or ``None`` when the check is off."""

    value = os.getenv("EDGE_SHARED_SECRET", "").strip()
    return value or None


def validate_edge_secret_configuration() -> None:
    """Fail closed on a secret too short to resist guessing."""

    secret = edge_shared_secret()
    if secret is not None and len(secret) < MIN_EDGE_SECRET_LENGTH:
        raise RuntimeError(f"EDGE_SHARED_SECRET must be at least {MIN_EDGE_SECRET_LENGTH} characters.")


def edge_request_allowed(request: Request) -> bool:
    """Return whether a request may reach the API under the edge-secret policy."""

    secret = edge_shared_secret()
    if secret is None or request.url.path in _EXEMPT_PATHS or request.method == "OPTIONS":
        return True
    supplied = request.headers.get(EDGE_SECRET_HEADER, "")
    return hmac.compare_digest(supplied.encode("utf-8"), secret.encode("utf-8"))


def client_address(request: Request) -> str:
    """Return the client address used for per-IP rate limiting.

    The edge-supplied address is used only when the edge secret is configured
    and verified; otherwise the ASGI server's address is used as before.
    """

    fallback = request.client.host if request.client is not None else "unknown"
    secret = edge_shared_secret()
    if secret is None:
        return fallback
    supplied = request.headers.get(EDGE_SECRET_HEADER, "")
    if not hmac.compare_digest(supplied.encode("utf-8"), secret.encode("utf-8")):
        return fallback
    candidate = request.headers.get(CLIENT_IP_HEADER, "").strip()
    try:
        return str(ipaddress.ip_address(candidate))
    except ValueError:
        return fallback
