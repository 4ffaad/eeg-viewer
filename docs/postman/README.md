# Test the synthetic hosted API in Postman

1. Import [`epoch-hosted-demo.json`](epoch-hosted-demo.json) as a collection.
2. Create a private Postman Environment with `email`, `password`, and
   `inviteCode`. Set `baseUrl` to the Vercel site. Keep the environment local;
   do not share the invite code, password, or cookie jar.
3. Run **Render backend liveness**. It may take up to a minute to wake and only
   checks the `/health` endpoint.
4. For a new disposable test account, run **Register with owner invitation**.
   For an existing account, run **Log in**. Postman keeps the session cookie in
   its cookie jar for later requests.
5. Select **Upload synthetic EDF ZIP**, choose a ZIP with synthetic EDF data
   using Postman's binary file picker, and send it as raw bytes. Do not choose
   `form-data`; the API requires `application/octet-stream`. The response is
   `202 Accepted`, meaning processing was queued rather than finished.
6. Run **Session status** until it reports `completed` or `failed`, then run
   **Session recordings**. The collection saves the first recording ID into
   your selected Environment.
7. Run **Prepared waveform overview** and **Read 12 seconds of waveform**. To
   seek, change `waveStartSeconds` in your private Environment and send again.
8. Before **Delete my case**, check that `caseId` is from your disposable
   synthetic run. Deletion removes the case and its linked data.

The collection calls the Vercel proxy for authentication and owner-scoped API
routes. It calls Render directly only for the public health check. It does not
verify real model performance or persistence.
