# Errors in Epoch

What each error means, where it comes from, and what the user should do. Pages
first, then the HTTP status codes the API returns.

## Error pages

| Page               | File                                | When it appears                                                                               | What it says / offers                                                                                 |
| ------------------ | ----------------------------------- | --------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| **404 Not found**  | `frontend/src/app/not-found.tsx`    | The URL matches no page, or a page asked for a case, session or recording that doesn't exist. | "There's nothing at this address." Back to your cases, or Epoch home. Signed-out visitors see it too. |
| **500 Page error** | `frontend/src/app/error.tsx`        | Code inside a page crashed while rendering. The header and sidebar still work.                | "This page stopped working." Try again (re-renders just that page) or go back to your cases.          |
| **500 App crash**  | `frontend/src/app/global-error.tsx` | The root layout itself failed, so not even the sidebar could load.                            | "Epoch couldn't start." Try again or reload the page.                                                 |

The error pages never show the raw error message or a stack trace; those can
carry private details. They only show Next.js's opaque **digest**, a short
number you can search for in the server logs to find the real error.

A case that belongs to **another account** returns 404, not 403, on purpose:
answering "forbidden" would confirm that the case exists.

## API status codes

The frontend turns these into messages in `frontend/src/lib/api.ts`
(`responseErrorMessage` and `uploadErrorMessage`).

| Code | Name                  | When the backend sends it                                                                                                                                                                    | What the user sees / should do                                                                                                            |
| ---- | --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| 400  | Bad request           | The request is malformed, e.g. a missing or invalid field the server can't use.                                                                                                              | The server's message. Fix the input and resend.                                                                                           |
| 401  | Unauthorized          | No valid sign-in session, or it expired.                                                                                                                                                     | The app sends them to the login page automatically.                                                                                       |
| 403  | Forbidden             | The request came from a website origin that isn't on the allowlist (CSRF protection in `backend/app/core/security.py`), or `EDGE_SHARED_SECRET` is set and the request did not come through the site's proxy (`core/edge_trust.py`).                                                                      | "The request origin is not allowed." Use the real site URL, not a copy or a different port.                                               |
| 404  | Not found             | The case, session, recording, job or file doesn't exist, was deleted, or belongs to someone else.                                                                                            | Lists show as empty; pages show the 404 page.                                                                                             |
| 409  | Conflict              | The action clashes with current state: deleting a case while it's still processing, a busy upload slot, a reused upload key, or a preview that isn't ready yet.                              | "The service is busy…" or the server's message. Wait for processing to finish, then retry.                                                |
| 413  | Too large             | The upload or source report is over the size limit (`backend/app/core/middleware.py`, `api/cases.py`). In the public demo it is also sent when an EEG upload, draft, finalize or source report would pass the per-account or whole-service storage quota (`services/demo_quota.py`). | "The upload exceeds the service size limit." For the demo quota the server says "This demo account has reached its storage limit…" or "The public demo is out of storage…"; delete a case or try later. |
| 415  | Unsupported format    | The file isn't a supported type: not an EDF/Nicolet archive, not a supported video, or a report that isn't a PDF.                                                                            | "This file format is not supported…" Convert or pick the right file.                                                                      |
| 416  | Range not satisfiable | The video player asked for a byte range outside the file (`services/video_storage_service.py`). Usually a browser seek glitch.                                                               | Normally invisible; reloading the video fixes it.                                                                                         |
| 422  | Validation failed     | FastAPI rejected the request shape: wrong field types, a missing file, or the frontend and backend disagreeing about the upload format.                                                      | "Upload rejected (422)…" Check the selected files; if it repeats, the frontend and backend versions don't match.                          |
| 429  | Too many requests     | Too many sign-in attempts (`api/auth.py`) or video submissions in a short time. Sends `Retry-After`.                                                                                         | Wait about a minute, then try again. The app retries some of these automatically.                                                         |
| 500  | Server error          | An unexpected bug on the server.                                                                                                                                                             | "The service could not complete this request…" Retry; if it repeats, check the backend logs.                                              |
| 503  | Service unavailable   | The backend is up but can't do this right now: the analysis queue is full, private storage is unavailable, video is turned off in the public demo, the public demo has reached `DEMO_MAX_ACCOUNTS` (sign-up only, with `Retry-After`), or the VSViG video model isn't installed. | A specific message for each case, e.g. "Video upload is turned off in the public demo." Retry later, or install the missing model assets. |

### Retries

`shouldRetryRequest` in `api.ts` retries automatically on network failure
(status 0), 408, 429 and any 5xx. It never retries 4xx codes other than those,
because sending the same bad request again would fail the same way.

### Processing status vs. HTTP errors

A recording can fail **after** a successful upload. That isn't an HTTP error.
The status endpoints report it as `failed` or `completed_with_errors`, and the
case page shows it on that recording. The stage history only carries safe
stage names and timings, never filenames or error details.
