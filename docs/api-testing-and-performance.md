# Free API testing and performance plan

Postman sends requests to FastAPI and checks responses. It does not host the
backend, observe every visitor automatically, or prove the browser UI works.
Use Postman for API checks, browser tests for user journeys, and server metrics
for real traffic. This is a plan and starter collection, not a completed
production-readiness or performance audit.

![API testing, authentication and performance map](diagrams/api-testing-performance.png)

[Editable Draw.io source](diagrams/api-testing-performance.drawio) ·
[Graph specification](diagrams/api-testing-performance.json)

## Where authentication happens

For the `local-accounts` profile:

1. `POST /api/auth/login` checks the password through `auth_service.py`.
2. FastAPI sets the HttpOnly `mds01_session` cookie.
3. Postman or the browser sends that cookie on later requests.
4. `require_api_auth` in `backend/app/core/security.py` checks protected API
   requests. Repository queries then filter data to the signed-in owner.
5. `POST /api/auth/logout` revokes the session.

Authentication means “who are you?” Authorization means “can you access this
case?” Start testing login first, but preserve existing owner checks. The
explicit `local` mode bypasses the general authentication gate and cannot be
used to demonstrate working login protection. Cloudflare mode has a separate
Access assertion flow; this starter collection targets `local-accounts`.

## Start in Postman

1. Start the existing local-accounts backend using the repository setup guide.
2. Import `docs/postman/mds01-starter.postman_collection.json` into Postman.
3. Set `baseUrl` to `http://localhost:8000`, without a trailing slash. Set
   `uiOrigin` to an allowed UI origin, normally `http://localhost:3000`.
4. Set `email` and `password` locally for an existing disposable test account.
   Leave exported/shared copies blank. Keep the cookie jar enabled and use the
   same hostname for every request. The starter does not create accounts.
5. Run the **Local backend health** folder locally. It only proves that the
   HTTP process responds, not that the database or model is healthy.
6. Run **Account smoke flow** in order: login, verify session, list cases,
   list sessions, logout, verify signed-out state, confirm cases returns 401.
   This logs out that Postman session. It performs no uploads or deletion.

For the complete endpoint list, import the running backend's `/openapi.json`
as a collection. In the usual local setup that is
`http://localhost:8000/openapi.json`. Postman supports
[OpenAPI collection import](https://learning.postman.com/docs/design-apis/specifications/import-a-specification/)
and [cookie-based requests](https://learning.postman.com/docs/use/send-requests/response-data/cookies/).

For hosted tests, use the website origin as `baseUrl` when its `/api/*` proxy
is enabled. The current Next.js rewrite does not forward `/health` or
`/openapi.json`; skip the local health folder and import the schema locally.
Do not copy the server's edge shared secret into a public collection. A 403
can indicate a missing/incorrect `Origin` or a direct backend request rejected
by edge protection. An additional Cloudflare Access gate requires its own
approved authentication setup.

Use synthetic fixtures and disposable test accounts. Do not put patient
recordings, reports, identifiers, cookies, or credentials into shared examples
or cloud monitoring runs.

## What an API proxy does

An API reverse proxy forwards `website/api/...` to the backend so the browser
can use one site origin. This helps keep session cookies first-party. Your
hosted configuration already supports this in `frontend/next.config.mjs` and
`frontend/src/proxy.ts`; the latter adds trusted edge headers when configured.
The proxy does not replace FastAPI or the user's login. Postman's traffic
capture proxy is a different tool.

## Keep the starting setup free

Run FastAPI, the existing PostgreSQL Compose service, encrypted storage, and
Postman on hardware you already own. This avoids a new hosting subscription;
electricity, connectivity, uptime, and backups remain your responsibility.
You can also use the repository's native SQLite mode for local development.

Postman's [Free plan](https://www.postman.com/pricing/) includes the API client
and Collection Runner. Cloud monitoring and other features have plan limits;
do not assume unlimited free scheduled checks. A future local Python health
check scheduled by your OS can collect availability without cloud-monitor
fees, while Postman remains your interactive API testing tool.

Switching frameworks is unnecessary. Python scripts are useful for offline
profiling, model verification, maintenance, and scheduled smoke checks;
FastAPI is already Python and serves the live HTTP API.

Do not use an ephemeral free host for retained recordings. For example,
[Render Free](https://render.com/docs/free) sleeps when idle, loses local files
on restart/redeploy, has no persistent disks, and its free PostgreSQL expires
after 30 days. This does not meet this application's retention requirements.

## Measure before changing performance

| Question | Measure | Next step if slow |
| --- | --- | --- |
| Is the API responsive? | Request count, error rate, p50/p95 latency by route template | Profile the slow route and its database queries |
| Is analysis progressing? | Queue wait and safe stage durations | Profile preprocessing/inference while preserving the reviewed model contract |
| Is playback slow? | Range-request latency and bytes transferred | Verify chunk-range playback and on-demand conversion |
| Is the interface smooth? | Browser network trace, rendering and interaction timings | Investigate duplicate fetches, heavy rendering and oversized waveform payloads |

Record route templates, status and durations without request bodies, query
strings, patient values, filenames or raw case IDs. Postman times only its own
requests; it does not count all website traffic. Proposed server metrics are
not installed by this document.

The app already schedules EEG work through FastAPI BackgroundTasks and has
polling retry backoff. Check whether active screens can use the lightweight
status endpoint, stop polling at completion, and pause unnecessary polling
when hidden. These are candidates to inspect, not measured bottlenecks.
Keep private responses `no-store`; cache public static assets separately.
BackgroundTasks runs inside the API service, so it does not provide a durable
external queue or extra CPU capacity.

## Reduce AI tokens separately

Normal HTTP requests, Python execution and database queries do not inherently
consume LLM tokens. AI tools consume tokens when they process context or
generate output. A graph helps orientation but is not automatically cheaper
than concise text. Use this summary and targeted file reads instead of sending
the whole repository, verbose logs, or a large diagram on each AI request.
Keep the stable node IDs in the JSON graph for small future edits.

## What remains to verify

The starter collection must be run against your running service with a test
account. It does not test uploads, inference correctness, two-account owner
isolation, or browser rendering. Add synthetic upload → status → recordings →
results checks and run the existing auth/real-service Playwright suites before
claiming the whole app works. A successful health response or API smoke run
does not establish clinical performance.

Rebuild the editable graph offline:

```sh
python3 .agents/skills/drawio-mxgraph/scripts/drawio_tool.py build --spec docs/diagrams/api-testing-performance.json --output docs/diagrams/api-testing-performance.drawio --offline
python3 .agents/skills/drawio-mxgraph/scripts/drawio_tool.py validate docs/diagrams/api-testing-performance.drawio
```
