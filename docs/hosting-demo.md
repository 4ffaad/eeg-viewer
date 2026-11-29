# Free public demo hosting

The public demo runs on free tiers with **synthetic data only**:

```text
browser → https://<app>.vercel.app          (Next.js landing page + workspace)
            └─ /api/* rewrite ─→ https://<service>.onrender.com   (FastAPI, APP_ENV=demo)
```

Vercel forwards `/api/*` to the backend, so the browser sees one origin and the
`SameSite=Lax` session cookie stays first-party.

## What `APP_ENV=demo` enforces

The backend refuses to start unless all of these hold:

- `AUTH_MODE=local-accounts` with open sign-up
- `MODEL_RUNTIME=stub`, so scores are labelled development scores and are not
  probabilities
- the local H5 research profile, video detection and clinical video review are
  all off
- `CORS_ORIGINS` is an explicit HTTPS, non-local origin

Video uploads return `503`. Storage is ephemeral: a restart or redeploy clears
every account and upload. Never use the demo for real patient data.

The demo also bounds what an open sign-up can cost. Every value below can be
changed with the environment variable named:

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

The container generates a fresh `MDS01_STORAGE_KEY` each boot, which is fine
because storage does not persist.

## 3. Connect them

In Vercel add `DEMO_API_ORIGIN=https://<service>.onrender.com` (Production) and
redeploy. Open the Vercel URL, choose **Try the demo**, create an account and
upload a small EDF ZIP.

### Lock the backend to the site (recommended)

The Render URL can be called directly, which bypasses the site and lets a
caller choose the address the backend rate-limits by. To close that:

1. Generate one secret of at least 32 characters, for example with
   `openssl rand -hex 32`.
2. Add it as `EDGE_SHARED_SECRET` in **both** Vercel (Production) and the
   Render service, then redeploy both.

`frontend/src/proxy.ts` then adds the secret and Vercel's client address to
every `/api` request. The backend answers `403` to any other request except
`/health`, and rate-limits by the address Vercel reported. If the secret is set
on only one side, the site stops working with `403`; set it on both or neither.

## Free-tier limits

- Render free services sleep after about 15 minutes idle; the first request
  after that takes 30–60 seconds while it wakes.
- The service has 512 MB RAM. Idle use is about 135 MB; keep demo EEG files
  small.
- The demo caps uploads at 100 MB (`MAX_UPLOAD_BYTES`). Uploads pass through
  Vercel's proxy, which may impose its own request limits.
- Vercel Hobby is for non-commercial use.
