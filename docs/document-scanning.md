# Document scanning

Document managers can scan one document or process the workspace in batches
from Documents. Each batch reports verified clean, quarantined, unscanned and
failed counts. Use **Scan next batch** to continue. A failed item can be retried
from its document row.

The API accepts `POST /api/v1/private/documents/scan-all?limit=10&cursor=...`.
The cursor is the previous response's `next_cursor`. Limits range from 1 to 20.
The server checks up to four documents concurrently and continues after failures.

Configure `VIRUS_SCAN_SERVICE_URL` and optionally `VIRUS_SCAN_SERVICE_TOKEN`
for a scanner accepting `{url,name}` and returning `{clean,threats?}`.
Without a provider, the filename heuristic is reported as unscanned and cannot
release a quarantine. A clean provider verdict can release a quarantined
document. Threats quarantine the current revision, clear OCR and cancel pending
signatures. Results for a revision or status that changed during scanning are
discarded. Manager scans are recorded in the workspace audit trail.
