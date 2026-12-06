"""Numeric server timing remains available on successful and rejected API calls."""
import os
import asyncio
import unittest
from unittest.mock import AsyncMock, patch

from fastapi import Request
from fastapi.responses import JSONResponse
from fastapi.testclient import TestClient

from backend.app.database.db import get_session
from backend.app.main import app, add_security_headers


class RequestTimingTests(unittest.TestCase):
    def setUp(self):
        env = patch.dict(os.environ, {
            "APP_ENV": "test", "AUTH_MODE": "local-accounts", "EDGE_SHARED_SECRET": "",
        })
        env.start()
        self.addCleanup(env.stop)
        previous = app.dependency_overrides.copy()
        app.dependency_overrides[get_session] = lambda: None
        def restore():
            app.dependency_overrides.clear()
            app.dependency_overrides.update(previous)
        self.addCleanup(restore)
        self.client = TestClient(app)
        self.addCleanup(self.client.close)

    def test_success_reports_milliseconds_and_preserves_private_headers(self):
        with patch("backend.app.main.perf_counter", side_effect=[10.0, 10.0125]):
            response = self.client.get("/api/auth/session")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.headers["Server-Timing"], "app;dur=12.50")
        self.assertEqual(response.headers["Cache-Control"], "no-store, private")
        self.assertEqual(response.headers["X-Content-Type-Options"], "nosniff")
        self.assertIn("Cookie", response.headers["Vary"])

    def test_edge_rejection_reports_only_numeric_timing(self):
        secret = "private-test-secret-do-not-expose-123456"
        with patch.dict(os.environ, {"EDGE_SHARED_SECRET": secret}):
            response = self.client.get("/api/auth/session")
        self.assertEqual(response.status_code, 403)
        self.assertRegex(response.headers["Server-Timing"], r"^app;dur=\d+\.\d{2}$")
        self.assertNotIn(secret, response.text + str(response.headers))

    def test_non_api_health_does_not_claim_application_api_timing(self):
        response = self.client.get("/health")
        self.assertEqual(response.status_code, 200)
        self.assertNotIn("Server-Timing", response.headers)

    def test_existing_downstream_timings_are_preserved(self):
        request = Request({"type": "http", "method": "GET", "path": "/api/example", "headers": []})
        response = JSONResponse({}, headers={"Server-Timing": "db;dur=3"})
        with patch("backend.app.main.perf_counter", side_effect=[5.0, 5.01]):
            result = asyncio.run(add_security_headers(request, AsyncMock(return_value=response)))
        self.assertEqual(result.headers["Server-Timing"], "db;dur=3, app;dur=10.00")
