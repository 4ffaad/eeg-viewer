# Public demo backend for a free Render web service (render.yaml).
#
# Synthetic workflow only: APP_ENV=demo forces the labelled development stub,
# open local-account sign-up, and no video intake. Storage is ephemeral, so
# every restart or redeploy clears accounts, cases and uploads.
FROM python:3.12-slim

ENV PYTHONPATH=/app \
    PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    MPLCONFIGDIR=/tmp/matplotlib \
    XDG_CACHE_HOME=/tmp/xdg-cache \
    APP_ENV=demo \
    AUTH_MODE=local-accounts \
    MODEL_RUNTIME=stub \
    VIDEO_DETECTION_ENABLED=false \
    MDS01_CLINICAL_VIDEO_REVIEW_ENABLED=false \
    MDS01_LOCAL_RESEARCH_PROFILE=false \
    STORAGE_DIR=/app/backend/storage \
    MAX_UPLOAD_BYTES=104857600 \
    MAX_CONCURRENT_ANALYSES=1 \
    PORT=10000

RUN apt-get update \
    && apt-get install -y --no-install-recommends libgl1 libglib2.0-0 \
    && rm -rf /var/lib/apt/lists/*

COPY backend/requirements.txt /tmp/requirements.txt
RUN pip install --no-cache-dir -r /tmp/requirements.txt

# Run as an unprivileged user.
RUN useradd --uid 1000 --create-home --home-dir /home/user user
WORKDIR /app
COPY --chown=user:user backend /app/backend
COPY --chown=user:user deploy/render/entrypoint.sh /app/entrypoint.sh
RUN chmod 0755 /app/entrypoint.sh \
    && mkdir -p /app/backend/storage /app/backend/database /tmp/matplotlib /tmp/xdg-cache \
    && chown -R user:user /app/backend/storage /app/backend/database /tmp/matplotlib /tmp/xdg-cache

USER user
EXPOSE 10000
CMD ["/app/entrypoint.sh"]
