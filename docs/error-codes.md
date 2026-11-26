# Error codes

How MDS01 reports failures, from HTTP status down to the per-job codes stored
on video and EEG work. Messages are written for the account owner: they never
contain filenames, paths, or patient metadata.

There are three layers:

1. **HTTP status** — returned immediately by an API request.
2. **Job / session status** — the state of background work you poll.
3. **Video `error_code`** — a stable machine code on a failed video job.

## 1. HTTP status codes

| Status | Meaning in MDS01 | Typical cause | What to do |
| --- | --- | --- | --- |
| `400` | Request is malformed | Bad idempotency key, unreadable video, invalid archive structure, bad request size | Fix the request or file and resend |
| `401` | Not signed in | Missing or expired session cookie | Sign in again. The frontend fires `mds01:auth-expired` and sends you to `/login` |
| `403` | Origin not allowed | The browser `Origin` is not in `CORS_ORIGINS` | Add the frontend origin to `CORS_ORIGINS` on the backend |
| `404` | Not found **or not yours** | Wrong ID, or a resource owned by another account | Owner-scoped routes deliberately return 404 instead of 403, so they never confirm another account's data exists |
| `409` | Conflict with current state | Result not ready yet, review video still being prepared, idempotency key reused for a different request, reviewed profile would be overwritten, case still has an active job on delete | Wait for processing to finish, then retry |
| `413` | Too large | Upload over `MAX_UPLOAD_BYTES` / video limit, oversized profile or report | Use a smaller file or raise the limit |
| `415` | Unsupported format | Not a ZIP/EDF/Nicolet archive, not a PDF report, unsupported video container | Convert to a supported format |
| `422` | Valid shape, invalid content | Weak password, duplicate registration, signal range too large, invalid annotation | Correct the input as the message says |
| `429` | Rate limited | Too many login or registration attempts | Wait for the `Retry-After` header (60 s) |
| `503` | Temporarily unavailable | Analysis capacity full, encrypted storage or key unavailable, video runtime not installed, video turned off in the public demo | Retry later. For video, install and verify the VSViG assets (not possible in the demo) |

The frontend retries automatically only on network failure (`0`), `408`,
`429`, and `5xx` (`shouldRetryRequest` in `frontend/src/lib/api.ts`). Upload
errors get a friendlier sentence from `uploadErrorMessage`.

## 2. EEG session and recording states

EEG work runs in the background. Poll `GET /api/sessions/{id}/status`.

**Session (`AnalysisStatus`):**
`queued → validating → deidentifying → preprocessing → inference → explaining`
then one of:

| Final state | Meaning |
| --- | --- |
| `completed` | Every recording processed |
| `completed_with_errors` | At least one recording failed, others succeeded. Check each recording |
| `failed` | Nothing usable was produced |

**Recording (`RecordingStatus`):**
`uploaded → validating → deidentified → processing → processed → inferred`, or
`failed`.

Stage history (`validation`, `deidentification`, `preprocessing`, `inference`,
`explainability`) is exposed as stage, status, and timing only — never error
details or filenames — so a failure tells you *where* it stopped, not the
private reason.

Common causes of an EEG failure: channels that don't map to the 18 reviewed
bipolar montage channels, a recording too short for one four-second window, or
a corrupt EDF/Nicolet file.

## 3. Video `error_code` values

Defined in `ERRORS` in `backend/app/services/video_detection_service.py`. A
failed job returns the matching message in its `error` field.

**Setup / model assets** (operator problem, not the clip):

| Code | Meaning |
| --- | --- |
| `assets_missing` | VSViG model assets are not installed |
| `contract_unreviewed` | Model contract not approved or manifest hash missing |
| `contract_invalid` | Model contract incomplete or incompatible |
| `asset_mismatch` | A pinned asset failed its integrity (hash) check |
| `runtime_incompatible` | The runtime cannot load both checkpoints |

**Input clip:**

| Code | Meaning |
| --- | --- |
| `video_incompatible` | Not a readable AVI/MP4/MOV/WebM of at least 5 s with stable timing |
| `video_resolution_mismatch` | Not native 1920×1080 (letterboxing is off by default) |
| `truncated_video` | The file could not be fully decoded |
| `no_usable_windows` | Too short for one complete model window |
| `invalid_blur_strength` | New analyses need 0% blur model input |
| `sync_metadata_invalid` | VEEG sync headers are malformed |

**Pose gate** (OpenPose must see the 15 landmarks VSViG uses):

| Code | Meaning |
| --- | --- |
| `pose_readiness_person_count` | No person tracked in every frame of the opening 5 s |
| `pose_readiness_landmarks` | No track had all 15 required landmarks in the opening 5 s |
| `pose_readiness_unavailable` | The pose check could not run safely |
| `ambiguous_or_missing_pose` | No stable 15-landmark track for a full model window |
| `incomplete_pose` | A sampled frame was missing a required landmark |

**Processing:**

| Code | Meaning |
| --- | --- |
| `invalid_patch` | Could not build valid model input patches |
| `invalid_model_output` | The model returned invalid scores; nothing published |
| `visualization_failed` | Review video could not be produced; nothing published |
| `privacy_transform_failed` | Legacy blur step failed; nothing published |
| `playback_conversion_failed` | Browser playback copy failed; encrypted original still downloadable |
| `processing_failed` | Catch-all for an unexpected failure |
| `interrupted` | Server restarted mid-job; resubmit |

**Warning (not a failure):** `source_frame_count_mismatch` — the source and
review copy disagree on frame count. Playback uses the review-copy clock; EEG
alignment still uses the original clock anchors.

## Public demo

With `APP_ENV=demo`, video endpoints return `503` ("Video upload is disabled
in the public demo"), and EEG results are labelled development scores. They
are not probabilities.
