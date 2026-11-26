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

## Free-tier limits

- Render free services sleep after about 15 minutes idle; the first request
  after that takes 30–60 seconds while it wakes.
- The service has 512 MB RAM. Idle use is about 135 MB; keep demo EEG files
  small.
- The demo caps uploads at 100 MB (`MAX_UPLOAD_BYTES`). Uploads pass through
  Vercel's proxy, which may impose its own request limits.
- Vercel Hobby is for non-commercial use.
