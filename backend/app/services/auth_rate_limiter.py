"""Small in-process admission control for local authentication endpoints."""

from __future__ import annotations

from collections import deque
import os
from threading import RLock
from time import monotonic


def _env_limit(name: str, default: int) -> int:
    raw = os.getenv(name, "").strip()
    if not raw:
        return default
    try:
        value = int(raw)
    except ValueError as exc:
        raise ValueError(f"{name} must be a positive integer.") from exc
    if value <= 0:
        raise ValueError(f"{name} must be a positive integer.")
    return value


class AuthRateLimiter:
    """Limit authentication attempts by client address, identifier, and in total.

    The per-address bucket relies on the client address the ASGI server
    reports, which a forged ``X-Forwarded-For`` can change when proxy headers
    are trusted broadly. The global buckets do not depend on any client-supplied
    value, so they bound registration spam and password spraying regardless of
    how the deployment's proxies report addresses.
    """

    def __init__(
        self,
        *,
        window_seconds: float = 60.0,
        max_attempts: int = 30,
        max_registrations: int = 10,
        max_buckets: int = 10_000,
        max_global_attempts: int | None = None,
        max_global_registrations: int | None = None,
    ) -> None:
        if max_global_attempts is None:
            max_global_attempts = _env_limit("AUTH_GLOBAL_LOGIN_LIMIT_PER_MINUTE", 600)
        if max_global_registrations is None:
            max_global_registrations = _env_limit("AUTH_GLOBAL_REGISTER_LIMIT_PER_MINUTE", 60)
        if (
            window_seconds <= 0
            or max_attempts <= 0
            or max_registrations <= 0
            or max_buckets <= 0
            or max_global_attempts <= 0
            or max_global_registrations <= 0
        ):
            raise ValueError("Authentication rate-limit settings must be positive.")
        self.window_seconds = window_seconds
        self.max_attempts = max_attempts
        self.max_registrations = max_registrations
        self.max_buckets = max_buckets
        self.max_global_attempts = max_global_attempts
        self.max_global_registrations = max_global_registrations
        self._events: dict[tuple[str, str], deque[float]] = {}
        # Kept apart from _events so bucket trimming can never evict them.
        self._global: dict[str, deque[float]] = {"login": deque(), "register": deque()}
        self._lock = RLock()
        self._clock = monotonic

    def allow(self, kind: str, client_host: str, identity: str) -> bool:
        """Record one attempt and return whether both buckets remain available."""

        if kind not in {"login", "register"}:
            raise ValueError("Unknown authentication rate-limit bucket.")
        if os.getenv("APP_ENV", "development").strip().lower() == "test":
            return True
        now = self._clock()
        limit = self.max_registrations if kind == "register" else self.max_attempts
        identity_key = identity.strip().casefold()[:320]
        keys = ((kind, f"ip:{client_host}"), (kind, f"identity:{identity_key}"))
        global_limit = self.max_global_registrations if kind == "register" else self.max_global_attempts
        with self._lock:
            global_queue = self._global[kind]
            cutoff = now - self.window_seconds
            while global_queue and global_queue[0] <= cutoff:
                global_queue.popleft()
            if len(global_queue) >= global_limit:
                return False
            queues = []
            for key in keys:
                queue = self._events.get(key)
                if queue is not None:
                    cutoff = now - self.window_seconds
                    while queue and queue[0] <= cutoff:
                        queue.popleft()
                    if len(queue) >= limit:
                        self._trim_buckets()
                        return False
                queues.append(queue)
            for key, queue in zip(keys, queues):
                if queue is None:
                    queue = self._events.setdefault(key, deque())
                queue.append(now)
            global_queue.append(now)
            self._trim_buckets()
            return True

    def clear(self) -> None:
        """Clear recorded attempts, primarily for isolated test processes."""

        with self._lock:
            self._events.clear()
            for queue in self._global.values():
                queue.clear()

    def _trim_buckets(self) -> None:
        if len(self._events) <= self.max_buckets:
            return
        empty = [key for key, queue in self._events.items() if not queue]
        for key in empty:
            self._events.pop(key, None)
        while len(self._events) > self.max_buckets:
            oldest_key = min(self._events, key=lambda key: self._events[key][0])
            self._events.pop(oldest_key, None)
