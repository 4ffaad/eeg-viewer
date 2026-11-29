#!/bin/sh
set -eu

if [ -z "${CORS_ORIGINS:-}" ]; then
  echo "Set the CORS_ORIGINS environment variable to the HTTPS frontend URL (for example https://your-app.vercel.app)." >&2
  exit 1
fi

# Storage is ephemeral on the free tier, so a per-boot key is acceptable when
# no MDS01_STORAGE_KEY is configured: nothing encrypted outlives the container.
if [ -z "${MDS01_STORAGE_KEY:-}" ]; then
  MDS01_STORAGE_KEY="$(python -c 'import base64, os; print(base64.b64encode(os.urandom(32)).decode())')"
  export MDS01_STORAGE_KEY
  echo "MDS01_STORAGE_KEY not set; generated an ephemeral key for this boot." >&2
fi

python -m alembic -c backend/alembic.ini upgrade head

# The Render proxy terminates TLS; trust its forwarded scheme so session
# cookies are issued with the Secure flag. With "*", the client address comes
# from the leftmost X-Forwarded-For entry, which a caller can forge, so the
# per-IP auth limit is best-effort only; the global auth limits and
# DEMO_MAX_ACCOUNTS do not depend on it. Set FORWARDED_ALLOW_IPS to the proxy
# network once it is known (see docs/security/audit-2026-11.md, SEC-02).
exec python -m uvicorn backend.app.main:app \
  --host 0.0.0.0 \
  --port "${PORT}" \
  --proxy-headers \
  --forwarded-allow-ips "${FORWARDED_ALLOW_IPS:-*}"
