# Hosted readiness and real EEG requirements

Updated 10 December 2026. This records what the current public demo has proved
and what it has not proved. The hosted service is a synthetic workflow demo,
not a patient-data service or real EEG analysis deployment.

## Verified with synthetic data

- The synthetic browser/API workflow below was run against commit
  `b116c0522b6a4746533c66baf06d3887581b75c6` before the latest storage PR.
  On 10 December, Render logs confirmed deployment of `b3113eb53601aaaf14e0ac74cc7b5dfc7d852a6b`,
  migration `038_prepared_waveforms`, and successful application startup. The
  full browser workflow has not yet been repeated against that deployment.
- The Vercel UI and API proxy both responded. A synthetic 120-second, 18-channel,
  256 Hz EDF archive completed the upload and preparation workflow.
- The browser result page loaded, displayed the development-stub warning and
  waveform, and seeking worked in two runs (0:18 to 0:30, then 0:02 to 0:03).
  The development stub returned flagged windows; these are synthetic scores,
  not model findings.
- Earlier hosted API checks read four waveform ranges, confirmed a second
  account received `404` for the first account's case/session/recording/source
  data, and confirmed deletion removed the tested case and its source reads.
- Hosted waveform requests took 1.26–2.07 seconds end to end in the earlier
  API run; FastAPI `Server-Timing` reported 461–677 ms. In the browser run,
  `/api/auth/session` took about 21.5 seconds on the cold start, while its
  reported application time was about 5 ms. Once awake, the case page loaded in
  473 ms; case and patient-profile API reads took 320 ms and 380 ms. Result
  overview took 747 ms for a 351.71 kB JSON response. Two 12-second waveform
  reads took 1.77 and 1.60 seconds and returned about 756–758 kB of JSON each.
- A later warm desktop Chrome run used a 43,409-byte synthetic patient folder
  containing a 120-second EDF and a synthetic DOCX. Login form readiness took
  1.21 seconds; registration 1.12 seconds; folder selection to review 1.34
  seconds; draft upload 438 ms (56 ms server time); and finalization 398 ms
  (23 ms server time). Upload start through completed processing took 6.31
  seconds. Opening the result and waiting for its waveform canvas took 4.02
  seconds. The overview took 613 ms (59 kB transferred, 915 kB decoded); one
  12-second waveform response took 1.00 second (255 kB transferred, 618 kB
  decoded). The slider's `aria-valuetext` changed 31 ms after a one-second
  arrow-key move. That measures cursor feedback only; it does not include an
  uncached waveform request or the updated canvas render, so full seek latency
  remains unmeasured. Deleting the synthetic case returned `204`, and a
  subsequent session read returned `404`.
- That browser run exposed one expected-policy `403`: the hosted upload UI
  tried `POST /api/patient-report` for the DOCX, while that endpoint is
  intentionally restricted to loopback development. PR #9 merged a frontend
  fix that skips the request and explains that the report is retained encrypted
  but its text is not extracted. Its local production build made zero requests
  to the report endpoint. Recheck this on the hosted deployment before marking
  the live upload flow complete.

These are synthetic, single-browser measurements, not a repeatable performance
benchmark or a clinical validation. Render's sleep/wake delay dominates the
cold session check. The waveform view currently transfers full source samples
for its visible 12-second page; any future reduction should use a tested
min/max display envelope so spikes and gaps remain visible.

## Current deployment limits

- Render is configured with `APP_ENV=demo` and `MODEL_RUNTIME=stub`. Scores
  are development data by design. The demo startup guard prevents enabling the
  local H5 model or video analysis on this service.
- On 9 December, the local ignored H5 artifact matched its reviewed contract
  hash and passed an isolated Docker smoke check with one all-zero synthetic
  input window. The model returned one finite score marked
  `uncalibrated_probability`. This verifies loading and inference plumbing only;
  it does not validate performance on any EEG dataset. The artifact is not in
  Git and is not included in the Render service.
- The live deployment still uses local SQLite/filesystem storage; the opt-in
  PostgreSQL/S3 support in this PR is not deployed or configured. Its container
  files and generated encryption key are temporary, so accounts, uploads,
  results, and encryption keys do not survive restart or redeploy. Do not
  upload real EEG, patient reports, identifying details, or clinical video.
- Public registration requires the Render-only
  `DEMO_REGISTRATION_INVITE_CODE`. If it is missing, sign-up fails closed.
  The Blueprint now declares this as an unsynchronized secret so a new service
  setup prompts its owner to configure it. The current Render value still needs
  confirmation in the dashboard.
  The code is shared and reusable, and does not verify email ownership. Existing
  accounts can still sign in. Rotate the code after a leak; use a verified
  identity provider for real access control.
- `.github/workflows/hosted-demo-health.yml` checks `/health`, the public home
  page, and the unauthenticated auth-session API through Vercel hourly, with
  retries for Render wake-up. It also confirms that the direct backend rejects
  the same API request without the edge secret. These probes cover the public
  proxy and configured edge gate; they do not test database durability, model
  assets, or upload processing. They do not confirm alert delivery. Enable
  GitHub failed-workflow email notifications in the account's notification
  settings if email alerts are wanted. To use an external uptime monitor,
  create a monitor for the public `/health` endpoint in that provider's
  dashboard and set its notification contact there. Render deployment-failure
  notifications remain a separate control.
- `render.yaml` explicitly targets `main` and requests auto-deploy after CI
  checks pass. The live service still needs a Blueprint sync after merge. A
  **Deploy a specific commit** action disables auto-deploy, which may explain
  why the 9 December deployment was manual; the exact cause is unverified.
  After syncing the Blueprint, confirm the dashboard shows branch `main` and
  **After CI Checks Pass**, then verify that a later `main` commit appears in
  Render's deploy history automatically.

## What it takes to analyze a real VEEG dataset

“Accept any VEEG and analyze it” needs a defined validation target. A file
reader can accept bytes without the model understanding the recording. The
current reviewed EEG model contract requires 256 Hz, the exact configured 18
bipolar channels in the recorded order, four-second windows with a two-second
stride, and `float32` inputs of shape `(N, 1024, 18)`. The frontend can display
some source waveforms that do not satisfy this model contract; that does not
mean they were analyzed by a valid model.

To support each new acquisition dataset safely:

1. Inventory its real file variants, sampling rates, units, channel labels and
   montage, missing-channel patterns, acquisition gaps, and available expert
   annotations. Use de-identified representative files and preserve the
   original sources.
2. Add or extend a parser only for formats confirmed in that inventory. Test
   units, timestamps, gaps, channel identity, archive limits, and malformed
   files against representative examples. Never guess a missing electrode or
   undocumented unit.
3. Define the study task and its labels with the dataset owners. Confirm data
   rights, a held-out patient-level evaluation split, and leakage controls.
   A parsing test does not establish seizure-detection performance.
4. Train or obtain an appropriate model for that target dataset. Review its
   preprocessing, class balance, event timing, calibration, sensitivity,
   specificity, false alerts per recording-hour, and subgroup performance with
   qualified domain experts on held-out data.
5. Add a separately versioned, hashed model contract and regression fixtures.
   Make startup fail unless the model artifact, preprocessing, and contract
   match. Report unsupported montages or unusable data as “not analyzed”; do
   not silently substitute channels or return stub scores as clinical output.
6. Validate the full hosted workflow and privacy, retention, access, recovery,
   monitoring, and incident process before handling real data.

The local H5 research profile has one reviewed model contract; it cannot be
generalized to all hospitals, VEEG vendors, montages, or event types without
new evidence and validation. Use the [dataset intake checklist](dataset-intake.md)
to gather the first dataset's technical requirements without sharing patient
files in the public demo or source control.

## Persistence and monitoring decision

The free Render deployment is appropriate only for synthetic testing: its
filesystem is ephemeral, and its free Postgres plan also has time and storage
limits. Durable files require storage with persistent, private access and
separate key management; a database alone must not contain EEG binaries. The
storage/database choice needs an explicit budget and privacy review before any
real patient data is uploaded. Do not treat a free tier as a durability or
healthcare-compliance guarantee.

Import the repo's Postman collection from `docs/postman/epoch-hosted-demo.json`
to inspect the public API through the Vercel proxy. Use only synthetic data,
and keep invite codes, passwords, and session cookies out of shared collections.
