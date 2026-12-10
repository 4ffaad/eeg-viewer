# Free public demo hosting

The public demo runs on free tiers with **synthetic data only**:

```text
browser → https://<app>.vercel.app          (Next.js landing page + workspace)
            └─ /api/* rewrite ─→ https://<service>.onrender.com   (FastAPI, APP_ENV=demo)
```

Vercel forwards `/api/*` to the backend, so the browser sees one origin and the
`SameSite=Lax` session cookie stays first-party.

## What `APP_ENV=demo` enforces

The backend validates these conditions before serving requests:

- `AUTH_MODE=local-accounts`; sign-up requires `DEMO_REGISTRATION_INVITE_CODE`
  and the API rejects new accounts when that variable is missing
- `MODEL_RUNTIME=stub`, so scores are labelled development scores and are not
  probabilities
- the local H5 research profile, video detection and clinical video review are
  all off
- `CORS_ORIGINS` is an explicit HTTPS, non-local origin

Video uploads return `503`. The current Render Blueprint does not configure an
external database or object store, so a restart or redeploy can clear every
account and upload. Never use the demo for real patient data. See
[`durable-storage-migration.md`](durable-storage-migration.md) before enabling
external persistence; both providers and a stable encryption key are needed.

The demo also bounds account and storage use. Every value below can be changed
with the environment variable named:

| Limit | Default | Variable |
|---|---|---|
| Accounts that can sign in | 500 | `DEMO_MAX_ACCOUNTS` |
| Account lifetime (cases, drafts and the account are then deleted) | 24 hours | `DEMO_ACCOUNT_TTL_HOURS` |
| Stored bytes per account (sessions, drafts, reports) | 512 MiB | `DEMO_STORAGE_QUOTA_BYTES_PER_ACCOUNT` |
| Stored bytes for the whole service | 4 GiB | `DEMO_STORAGE_QUOTA_BYTES_TOTAL` |
| Login attempts / sign-ups per minute, all clients together | 600 / 60 | `AUTH_GLOBAL_LOGIN_LIMIT_PER_MINUTE`, `AUTH_GLOBAL_REGISTER_LIMIT_PER_MINUTE` |
| EEG samples per EDF, summed over channels | 8,388,608 | `MDS01_MAX_EDF_TOTAL_SAMPLES` |

Uploads over a storage quota get `413` with a message saying which quota is
full. Processing that would expand an archive past a quota fails with the same
message, and the uploaded archive is kept.

## 1. Deploy the frontend to Vercel (Hobby, free)

1. Import `4ffaad/eeg-viewer` at <https://vercel.com/new>.
2. Set **Root Directory** to `frontend`.
3. Add `NEXT_PUBLIC_DEMO_MODE=true` (Production) and deploy. Note the URL, for
   example `https://eeg-viewer-demo.vercel.app`.

## 2. Deploy the backend to Render (free web service)

1. Sign in at <https://dashboard.render.com> with GitHub.
2. **New → Blueprint**, pick `4ffaad/eeg-viewer`. Render reads `render.yaml`
   and builds `deploy/render/Dockerfile` (backend source only, no models,
   storage, databases or `.env`).
3. When asked for `CORS_ORIGINS`, enter the Vercel URL from step 1.
4. Wait for the deploy and note the URL, for example
   `https://mds01-demo-api.onrender.com`. `/health` should return `ok`.

In filesystem mode, the container generates a fresh `MDS01_STORAGE_KEY` each
boot; this matches the current ephemeral storage behavior. When using S3,
configure one stable key as described in the durability guide. Configure the
registration invite in the Render service environment to allow new demo
accounts:

1. Generate a random value of at least 32 characters locally, for example
   `openssl rand -hex 32`. Keep it private and do not paste it into GitHub.
2. In Render → `mds01-demo-api` → **Environment**, set
   `DEMO_REGISTRATION_INVITE_CODE` to that value and save. Render restarts the
   service.
3. Share the same code directly with each person you want to invite. They enter
   it only when creating an account; existing account sign-in is unchanged.

This is one reusable shared code, not a per-person or one-time invitation. It
does not verify that an account email belongs to the person who created it.
Rotate the code to stop future sign-ups with an old code. For real identity
checks, use a verified identity provider and an allowlist rather than this demo
gate. If the environment variable is unset, registration remains closed.

## 3. Connect them

In Vercel add `DEMO_API_ORIGIN=https://<service>.onrender.com` (Production) and
redeploy. Open the Vercel URL, choose **Try the demo**, enter the owner-provided
invite code when creating an account, then upload only synthetic EDF data.

### Lock the backend to the site (required for public deployment)

The Render URL can be called directly, which bypasses the site and lets a
caller choose the address the backend rate-limits by. Configure the shared
secret so the backend accepts API requests only through the Vercel proxy:

1. Generate one secret of at least 32 characters, for example with
   `openssl rand -hex 32`.
2. Add it as `EDGE_SHARED_SECRET` in Vercel (**Production**) and redeploy the
   latest frontend deployment.
3. Add the exact same value as `EDGE_SHARED_SECRET` in the Render service;
   Render restarts the backend after saving.

`frontend/src/proxy.ts` then adds the secret and Vercel's client address to
every `/api` request. The backend answers `403` to direct API requests and
continues to expose `/health` for liveness checks. If the secret values do not
match, the site API returns `403`; compare the two environment variables and
redeploy after changing either one.

## Free-tier limits

- Render free services sleep after about 15 minutes idle; the first request
  after that takes 30–60 seconds while it wakes.
- The service has 512 MB RAM. Idle use is about 135 MB; keep demo EEG files
  small.
- The demo caps uploads at 100 MB (`MAX_UPLOAD_BYTES`). Uploads pass through
  Vercel's proxy, which may impose its own request limits.
- Vercel Hobby is for non-commercial use.

See [hosted readiness](hosted-readiness.md) for the current browser/API
measurements, health check, and requirements for real EEG analysis.
