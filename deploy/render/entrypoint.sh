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
# cookies are issued with the Secure flag.
exec python -m uvicorn backend.app.main:app \
  --host 0.0.0.0 \
  --port "${PORT}" \
  --proxy-headers \
  --forwarded-allow-ips "*"
