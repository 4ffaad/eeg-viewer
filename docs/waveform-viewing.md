# Prepared EEG viewing

The hosted demo and native runtime keep original recordings encrypted. New EEG
processing also prepares an encrypted overview and 12-second waveform sections.
This avoids decrypting the complete original on each seek. Preparation is derived
review data, independent of model success; it never changes model inputs or scores.

## Module responsibilities

- `waveform_service`: prepare native source samples, encrypted section/manifest
  publication, overview aggregation, bounded reads and incomplete-generation cleanup.
  Raw sections use float64 NumPy arrays without pickle; manifests and overviews are
  encrypted too. Reader adapters preserve EDF and Nicolet units, channels and gaps.
- `waveform_jobs`: historical preparation admission, owner-scoped scheduling,
  idempotency and capacity release. No inference is rerun.
- `submission_service`: the shared direct-upload/draft-finalization admission and
  BackgroundTasks handoff. Database creation and encrypted promotion remain in the
  existing intake implementation; HTTP routes decode input and map safe errors.
- EEG cleanup reconciliation: completion and recovery share deletion outcomes and
  database path updates. A held read lease is deferred cleanup, not successful removal.
- Demo quota accounting retains its existing guard/check/commit protocol; prepared
  artifacts count toward that budget. No generic transaction framework was added.

## Owner-protected HTTP interface

- `GET /api/recordings/{id}/signal`: existing bounded detail response, now served
  from prepared sections when ready. Unprepared recordings retain the original path.
  Corrupt prepared artifacts fail closed; they do not silently fall back.
- `GET /api/recordings/{id}/signal/overview`: `{state, overview}`. State is
  `not_prepared`, `preparing`, `ready` or `failed`; overview is null until ready.
  Ready overview contains duration, acquisition segments, bucket start/end positions
  and per-channel minimum/maximum values. Buckets spanning a gap are omitted.
- `POST /api/recordings/{id}/signal/prepare`: explicit, idempotent historical
  preparation; returns 202 and `{state, overview: null}`. Active analysis or exhausted
  processing capacity returns 409. The usual owner and Origin checks apply.

All responses remain private/no-store. No source paths or identifying filenames
are exposed. Migration `038_prepared_waveforms` adds preparation metadata only.

## Viewer behavior

The overview is explicitly coarse navigation, not the full-resolution trace. The
viewer fetches details around the selected time, aborts obsolete requests and
prefetches one subsequent page only for prepared recordings. An eight-page LRU
also applies a conservative 16 MiB numeric-payload accounting limit; this is not a
claim about total browser heap. Cache data exists only in viewer memory and is
cleared on recording change, unmount or authentication expiry.

Legacy recordings expose **Prepare faster viewing**. Polling runs only while
preparing, pauses in hidden tabs and stops at terminal states. New uploads show
**Preparing waveform** before analysis completion. Preparation failures preserve
source files and model results and remain explicitly retryable.

## Failure and rollout rules

Apply Alembic migrations before starting the backend. Deploy the compatible backend
before the frontend. Existing recordings are not bulk converted. Keep the original
reader fallback for unprepared recordings during rollback; retain prepared metadata
while any frontend may still request it.

Preparing records block case/session deletion. PostgreSQL uses owner row locks;
SQLite reserves a writer transaction before inspecting mutation state. Lock
contention can fail safely and be retried. Restart recovery marks interrupted
preparation failed and removes incomplete encrypted generations when no reader
holds a lease. No persistent plaintext cache is introduced.

Free Render cold starts are unchanged. Preparing once costs extra time and encrypted
storage. Validate with synthetic data; mocked format tests do not establish clinical
accuracy or arbitrary proprietary-format compatibility.

## Verification

Run the backend unittest suite and frontend format/lint/type/build checks. Browser
coverage for the real HTTP adapter uses synthetic responses:

```sh
cd frontend
NEXT_PUBLIC_USE_API_STUB=false NEXT_PUBLIC_AUTH_MODE=stub NEXT_PUBLIC_ENABLE_SIGNAL_PREVIEW=true npx playwright test tests/e2e/prepared-waveform.spec.ts --project=desktop
```

The default stub suite also covers viewer rendering and the cache budget. The
prepared-view suite checks overview navigation, prefetch, cached revisits, obsolete
request cancellation and explicit preparation polling.

## Synthetic benchmark — 2026-12-06

Reproduce from the repository root:

```sh
PYTHONPATH=. .venv/bin/python backend/scripts/benchmark_prepared_waveform.py
```

One local run used an 18-channel, 256 Hz, 30-minute synthetic EDF (16,799,120
bytes). Median reads across nine positions, compared with the original frozen
per-channel filter and full-source reader:

| Measurement | Result |
| --- | --- |
| Original source read | 28.80 ms |
| Prepared section read | 9.57 ms |
| Improved fallback source read | 20.43 ms |
| Prepared/original speedup | 3.01× |
| One-time preparation | 2.03 s |
| Peak benchmark process RSS | 255,295,488 bytes |
| Prepared encrypted artifacts | 73,486,510 bytes |
| Maximum sample difference | 0 volts |

These are warm local backend-function timings, not HTTP/browser or deployed
Render results. Native float64 sections cost more storage than the int16 source.
RSS includes synthetic fixture creation and imported runtime dependencies; it is
not a guarantee for every accepted recording or the full deployed process.

## Request timing

API responses include `Server-Timing: app;dur=<milliseconds>` on successful and
handled error responses. This measures time inside FastAPI until response headers
are available, including request validation and endpoint execution. It does not
include the browser's DNS/TLS/proxy/network delay, streaming-body transfer, browser
rendering, or background work after a 202 response. No identifiers or request values
are included, and existing private/no-store headers remain unchanged.

In browser developer tools, inspect the API request's **Timing** and **Response
Headers**, or inspect headers in Postman. Compare `app` duration with total request
time to distinguish backend work from transport delay. For uploads, a short 202
request does not mean analysis has finished; follow the job-status response.


## Active-case refresh

Dashboard and EEG review lists check every four seconds while processing remains
active. Requests are serial, hidden tabs abort in-flight requests and pause,
returning tabs resume, and terminal states stop polling. Transient failures use
the existing bounded retry delay. Initial responses taking eight seconds show
that the server may be starting; this is a hint, not a diagnosed cold start.

`npm run test:e2e:waveform` runs the prepared-view and active-refresh browser checks
against synthetic HTTP responses. CI runs this separately from the browser-stub
suite, so these real-adapter checks are not silently skipped.
