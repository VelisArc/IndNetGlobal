# Audit evidence and checkpoints

Workspace audit summaries and reports aggregate the full filtered range in the database.
CSV export streams stable pages through the response and escapes spreadsheet formulas.
The time range is inclusive. Export defaults its end to the request time.
Large exports consume database and network capacity for the duration of the request.

Create the first version 2 checkpoint explicitly using the checkpoint endpoint. Version 2 hashes
all stored audit fields, including deletion state, in ID order using bounded pages.
GET /api/v1/private/audit/verify-immutability verifies the latest checkpoint.
POST /api/v1/private/audit/checkpoints creates a new checkpoint after verifying the
previous one. Optional start_date and end_date select its range. A checkpoint covers
only its recorded range. Existing version 1 checkpoints retain their original limited
field coverage and 100,000-row limit. The verification response identifies this limitation.
An authorized administrator can create a version 2 checkpoint after legacy verification.
Checksums are stored in the same database and do not protect against an attacker able
to rewrite both logs and checkpoints. Export evidence to separately controlled storage.

Apply AuditChecksumVersion20261226210000 before deployment.

GET /api/v1/private/audit/checkpoints lists the workspace checkpoint history.
GET /api/v1/private/audit/checkpoints/:id/verify recomputes the selected checkpoint,
including older ranges after a narrower checkpoint has been created. Only workspace
administrators can access these endpoints. Verification preserves the checksum version
and coverage limitations of the original checkpoint.
