"""Configuration safety regressions."""

from __future__ import annotations

import os
import unittest
from unittest.mock import patch
from unittest.mock import MagicMock

from backend.app.core.config import (
    auth_configuration,
    configured_cors_origins,
    ensure_runtime_directories,
    validate_public_demo_profile,
)


class ConfigurationTests(unittest.TestCase):
    def test_production_cors_requires_exact_https_non_local_origins(self) -> None:
        for value in ("", "http://app.example.test", "https://localhost:3000"):
            with self.subTest(value=value), patch.dict(
                os.environ,
                {"APP_ENV": "production", "CORS_ORIGINS": value},
                clear=False,
            ):
                with self.assertRaises(RuntimeError):
                    configured_cors_origins()

    def test_postgres_runtime_does_not_touch_sqlite_directory(self) -> None:
        with self.subTest("postgres"), patch(
            "backend.app.core.config.DATABASE_URL", "postgresql+psycopg://db/analysis"
        ), patch("backend.app.core.config.DATABASE_DIR", MagicMock()) as database_dir:
            with patch("backend.app.core.config.SESSION_STORAGE_DIR") as storage_root:
                storage_root.mkdir.return_value = None
                storage_root.chmod.return_value = None
                ensure_runtime_directories()
        database_dir.mkdir.assert_not_called()

    def test_production_cors_accepts_explicit_https_origins(self) -> None:
        with patch.dict(
            os.environ,
            {"APP_ENV": "production", "CORS_ORIGINS": "https://review.example.test"},
            clear=False,
        ):
            self.assertEqual(configured_cors_origins(), ("https://review.example.test",))


    def test_demo_requires_https_cors_allowlist(self) -> None:
        for value in (None, "http://demo.example.test", "https://127.0.0.1:3000"):
            env = {"APP_ENV": "demo"}
            if value is not None:
                env["CORS_ORIGINS"] = value
            with self.subTest(value=value), patch.dict(os.environ, env, clear=False):
                if value is None:
                    os.environ.pop("CORS_ORIGINS", None)
                with self.assertRaises(RuntimeError):
                    configured_cors_origins()

    def test_demo_requires_local_accounts(self) -> None:
        base = {"APP_ENV": "demo", "CORS_ORIGINS": "https://demo.example.test"}
        with patch.dict(os.environ, {**base, "AUTH_MODE": "local-accounts"}, clear=False):
            self.assertEqual(auth_configuration()[0], "local-accounts")
        for mode in ("local", "cloudflare"):
            with self.subTest(mode=mode), patch.dict(
                os.environ, {**base, "AUTH_MODE": mode}, clear=False
            ):
                with self.assertRaises(RuntimeError):
                    auth_configuration()

    def test_demo_profile_allows_only_synthetic_workflows(self) -> None:
        safe = {
            "APP_ENV": "demo",
            "MODEL_RUNTIME": "stub",
            "MDS01_LOCAL_RESEARCH_PROFILE": "false",
            "VIDEO_DETECTION_ENABLED": "false",
            "MDS01_CLINICAL_VIDEO_REVIEW_ENABLED": "false",
        }
        with patch.dict(os.environ, safe, clear=False):
            validate_public_demo_profile()
        unsafe = [
            {"MODEL_RUNTIME": "h5"},
            {"MDS01_LOCAL_RESEARCH_PROFILE": "true"},
            {"VIDEO_DETECTION_ENABLED": "true"},
            {"MDS01_CLINICAL_VIDEO_REVIEW_ENABLED": "true"},
        ]
        for override in unsafe:
            with self.subTest(override=override), patch.dict(
                os.environ, {**safe, **override}, clear=False
            ):
                with self.assertRaises(RuntimeError):
                    validate_public_demo_profile()

    def test_non_demo_environments_skip_demo_profile(self) -> None:
        with patch.dict(
            os.environ,
            {"APP_ENV": "development", "MODEL_RUNTIME": "h5", "VIDEO_DETECTION_ENABLED": "true"},
            clear=False,
        ):
            validate_public_demo_profile()


if __name__ == "__main__":
    unittest.main()
