# Durable storage for the hosted demo

## Current deployment state

The live demo has not enabled external persistence. Its current Render setup
uses a local SQLite database and the container filesystem. Both are temporary:
accounts and encrypted files can disappear on restart or redeploy. Keep using
synthetic data until external persistence is configured and restart-tested.

The backend now has an opt-in S3-compatible store for encrypted case reports,
upload drafts, EEG archives, retained EEG sources and prepared waveform
artifacts, video originals, playback copies, review outputs, and other retained
video artifacts. The filesystem remains the local default. S3 mode fails
closed if its provider credentials or stable encryption key are missing.
Chunk-encrypted video ranges are fetched directly from object storage; other
files are restored to private, owner-only temporary files before decryption.

PostgreSQL continues to store metadata and analysis results, not EEG binaries.
The database and object store are separate service layers, even when one
provider offers both.

## Free-tier provider example: Neon

Checked on 10 December 2026, Neon's Free plan lists 1 GB of PostgreSQL
storage, 100 compute-hours per project per month, and 5 GB of S3-compatible
object storage. Neon Object Storage supports the operations this backend uses:
`PutObject`, `GetObject` with range reads, `HeadObject`, `ListObjectsV2`,
`DeleteObject`, and `DeleteObjects`. Its S3 endpoint is branch-scoped and
requires path-style addressing; the backend's boto3 client is configured for
that style. This makes Neon a candidate for a single-provider free setup, but
it has not been live-tested with this app. Free limits can change; stay within
the published quotas.

To try it with synthetic data only:

1. Create a Neon project in a region where Object Storage is available, then
   create a **private** bucket on the project's main branch.
2. From that same branch, copy its PostgreSQL connection string, S3 endpoint,
   and region. Create a storage credential with read and write scope and copy
   its access key ID and secret.
3. Put those values in Render only: `DATABASE_URL`,
   `AWS_ENDPOINT_URL_S3`, `AWS_REGION`, `AWS_ACCESS_KEY_ID`, and
   `AWS_SECRET_ACCESS_KEY`. Also set the bucket name,
   `MDS01_OBJECT_STORAGE_BACKEND=s3`, and one backed-up `MDS01_STORAGE_KEY`
   as described below. Keep Neon credentials out of Vercel and Git.
4. Deploy and run the synthetic restart/recovery test below. This verifies
   the actual Neon connection and persistence path; compatibility claims and
   unit tests alone do not.

Neon currently documents Object Storage in AWS US East (Ohio), US East
(N. Virginia), Europe (Frankfurt), and Asia Pacific (Singapore). Review its
[current S3 compatibility](https://neon.com/docs/storage/s3-compatibility)
and [free plan limits](https://neon.com/blog/neon-free-plan-1-gb-per-project)
before creating the project. [Cloudflare R2](https://developers.cloudflare.com/r2/pricing/)
is another S3-compatible option with a separate Postgres provider; free
allowances and limits can change.

## Configure persistence

Create a PostgreSQL database and a private S3-compatible bucket first. Do not
put provider credentials or encryption keys in Git, Vercel, or the browser.
In Render → `mds01-demo-api` → **Environment**, set:

- `DATABASE_URL`: the PostgreSQL connection string. Render runs Alembic before
  Uvicorn, so the new database receives the current schema automatically. The
  demo and production startup guard rejects S3 mode with a SQLite URL so a
  missing database setting cannot silently lose accounts and job metadata.
- `MDS01_OBJECT_STORAGE_BACKEND=s3`.
- `MDS01_OBJECT_STORAGE_BUCKET`: the private bucket name.
- `MDS01_OBJECT_STORAGE_PREFIX=mds01` (optional; `mds01` is the default).
- `AWS_ENDPOINT_URL_S3`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, and
  `AWS_REGION`: the provider's S3 endpoint and credentials.
- `MDS01_STORAGE_KEY`: one stable Base64-encoded 32-byte key. Generate it once
  with `openssl rand -base64 32`; keep a separate backup of the exact value.

Configure the database and all object-storage values before deploying with
S3 mode enabled. Changing `DATABASE_URL` creates a new metadata store; there
is no automatic copy from Render's ephemeral SQLite database. Switching from
filesystem to S3 also has no automatic file-copy step. The hosted demo is
synthetic-only, so the simplest migration is to accept a clean database and
empty bucket, then register again and upload new synthetic data. If existing
files must be kept, do not switch the backend until an explicit migration and
verification plan has been run while the old files and key still exist.

Never rotate or lose `MDS01_STORAGE_KEY` without an explicit key migration.
The key is required to decrypt stored files. Back it up separately from both
providers, and rehearse a restore before calling the service durable.

## What the storage changes guarantee

- New retained files are encrypted before they are sent to object storage.
  Object keys use generated session/job identifiers and application-owned
  names; the browser never receives bucket credentials or object URLs.
- On reads, S3 is authoritative. Missing remote objects are errors; the
  backend does not fall back to an older local ciphertext copy. A local cache
  is refreshed from the remote object before whole-file decryption.
- Existing encrypted files are bound to their canonical path below
  `STORAGE_DIR`, and object keys are derived from that relative layout. Keep
  `STORAGE_DIR` and the stored filenames stable across deployments; do not
  rename or remap objects without a deliberate re-encryption migration.
- Chunk-encrypted video playback requests only the authenticated byte ranges
  needed for a seek. Legacy monolithic encrypted video may still use its
  private ten-minute plaintext playback cache.
- Case/session/job and staged-upload deletion commits a database-backed
  cleanup request with the row deletion. A periodic worker retries the remote
  deletion if the provider is unavailable. Startup and periodic sweeps also
  queue old object prefixes that have no matching session, job, or draft row.
- Temporary plaintext remains on the backend's private local work directory
  and follows the existing cleanup paths. PostgreSQL contains metadata and
  selected small encrypted results, never source EEG/video binaries.

## Verification before using it

After configuring both providers, deploy and run a synthetic-only test:

1. Register two test accounts with the invite code.
2. Upload a small synthetic EEG archive, wait for preparation, and read the
   overview and several distant waveform ranges.
3. Restart or redeploy Render. Confirm the account, case, source download,
   overview, and waveform ranges still work.
4. Confirm the second account receives `404` for the first account's case and
   source data.
5. Delete the test case, verify the API no longer serves it, and confirm its
   bucket objects and cleanup-outbox rows are eventually gone.
6. Repeat one video range read only if video review is enabled in a separate
   approved environment. The public demo currently disables video upload and
   analysis.

These checks establish persistence and owner isolation, not model validity.
The public Render service runs `MODEL_RUNTIME=stub`; its scores are synthetic
development output. The reviewed research EEG model accepts only its exact
18-channel, 256 Hz contract. No current model can validly analyze every VEEG
format or dataset. See [hosted readiness](hosted-readiness.md) and the
[dataset intake checklist](dataset-intake.md) before planning real-data use.
