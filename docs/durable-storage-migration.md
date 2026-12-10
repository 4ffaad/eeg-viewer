# Durable storage migration plan

## Current state

The hosted Render service uses local files and a local database unless those
services are configured externally. Render's free web filesystem is ephemeral.
The current storage implementation keeps encrypted EEG and video files outside
PostgreSQL, but its APIs and services still depend on local `Path` objects.
The source-report service has its own encrypted filesystem store and an existing
database tombstone for retrying report deletion.

This plan keeps filesystem storage as the default for local development and
migrates durable hosting in complete, independently verifiable slices. Enabling
S3-compatible storage is an explicit runtime choice; missing or incomplete
credentials must fail closed.

## Phase 1: encrypted case-source reports

This phase adds an optional S3-compatible object adapter and uses it for case
source reports only. The default remains the existing filesystem path. The
remote object key is derived only from the random artifact ID:
`<configured-prefix>/case-source-reports/<artifact-id>.enc`. The object holds
the existing AES-GCM ciphertext; PostgreSQL continues to hold the owner, case,
crypto version, and opaque artifact ID. Buckets must be private. The browser
never receives storage credentials or object URLs.

Report creation writes ciphertext before committing its pointer. Reads first
resolve the report through the owner-scoped database query, then fetch and
authenticate its ciphertext. When S3 is selected, a missing remote object is
an error; the service never falls back to a local file because it might be an
older copy of a replaced report. Filesystem fallback applies only while the
filesystem backend is selected. Existing report cleanup pointers remain the
durable delete tombstones: object-delete failure leaves a database pointer for
the retention loop to retry. Orphan cleanup checks database references before
removing aged objects. Quota accounting uses object metadata when S3 mode is
selected.

For Neon, create a Free PostgreSQL project, a private Object Storage bucket on
its production branch, and a branch credential with `storage:read` and
`storage:write`. In Render's backend environment, configure:

- `DATABASE_URL`: Neon PostgreSQL connection string.
- `MDS01_OBJECT_STORAGE_BACKEND=s3`.
- `MDS01_OBJECT_STORAGE_BUCKET`: the private bucket name.
- `MDS01_OBJECT_STORAGE_PREFIX=mds01` (optional; this is the default).
- `AWS_ENDPOINT_URL_S3`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, and
  `AWS_REGION`: the values from Neon Console **Connect → Storage**.
- `MDS01_STORAGE_KEY`: one stable Base64-encoded 32-byte encryption key,
  backed up separately from Neon and Render.

Do not add these secret values to `render.yaml`, Git, Vercel, or the browser.
The object-storage backend defaults to `filesystem`; switching to `s3`
without all credentials and the stable key makes startup fail closed.
This phase does not include an automatic migration command. Before enabling
S3 on an existing deployment, migrate and verify every local source report
while its original files and `MDS01_STORAGE_KEY` are still available. Until
then, keep the filesystem backend selected. Filesystem reports require both
their local files and original key; changing or losing the key, or redeploying
after ephemeral files disappear, makes them unrecoverable. Do not switch back
to filesystem mode after S3 writes without first synchronizing the remote
reports; stale local copies must never become authoritative again.

This phase makes **case-source reports only** durable. EEG archives,
recording sources, prepared waveform artifacts, and video/detection objects
remain on the local filesystem until their own phases are complete.

## Phase 2: EEG archive, source, and waveform storage

Replace EEG path persistence with stable opaque object references. Migrate
staged upload drafts, original ZIP archives, retained source recordings,
encrypted prepared waveform manifests and tiles, and generated review
artifacts together. Temporary plaintext remains local, private, and
short-lived. The S3 adapter must support atomic-enough streamed/multipart
uploads, verified restore to private temporary files, remote metadata, cleanup,
and exact authenticated byte-range reads for chunk-encrypted media.

Current media ciphertext authentication data includes a storage-relative local
path. Do not merely map the old absolute path to an S3 key. Define a stable
logical object identity and a versioned envelope; provide an explicit,
retryable decrypt-and-re-encrypt migration for ciphertext that is still
available. Database and object-store operations need recoverable staged writes,
orphan cleanup, and a deletion outbox so a database failure cannot lose files
that are still referenced. Preserve acquisition timing, gaps, annotations,
owner checks, retention policy, and source-download behavior.

## Phase 3: video and detection storage

Move combined VEEG originals, privacy outputs, playback copies, detection
visualizations, and any non-database prediction artifacts to the same
owner-private object layer. Preserve authenticated range streaming without
downloading entire chunk-encrypted videos for each seek. Keep temporary
decrypted media local and delete it after each processing or playback step.
Keep the documented private ten-minute plaintext cache only for the existing
legacy monolithic format, and ensure its recovery/cleanup remains retryable.

## Phase 4: deploy and verify

Provision PostgreSQL and a private S3-compatible bucket, set a stable
`MDS01_STORAGE_KEY` and provider credentials in Render's secret environment,
run migrations, and verify provider readiness before accepting uploads. Test
with synthetic data: upload, processing, waveform overview and random seeks,
source download, deletion, second-account denial, provider failure recovery,
and Render restart/redeploy recovery. Check that bucket objects contain only
ciphertext and opaque keys.

Neon Free can provide the PostgreSQL and S3-compatible object-storage services;
Cloudflare R2 is an alternative object backend. Free tiers have storage,
compute, traffic, restore, and service-availability limits. Add an independent
backup/restore procedure and monitoring before describing the hosted system as
durable. Keep real patient data disabled until the model, privacy, provider
terms, key recovery, backups, and dataset contract have been reviewed.
