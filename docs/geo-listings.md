# Geo listings and enquiries

The public Geo Commerce page searches active listings in active locations. A
visitor can submit an enquiry without an account. The workspace Geo page lets
authorized members create and edit listings, publish or archive them, review
enquiries, and assign them to active members of the listing workspace.

## API

All paths are relative to `/api/v1`.

| Method | Path | Access |
| --- | --- | --- |
| GET | `/geo/hierarchy`, `/geo/path/:id` | Public location navigation |
| GET | `/geo/listings`, `/geo/listings/:id` | Public active listings |
| POST | `/geo/listings/radius` | Public, subject to the geo route optimization feature flag |
| POST | `/geo/listings/:id/leads` | Public enquiry submission |
| GET | `/geo/my/listings`, `/geo/my/members` | Authorized workspace listing management and assignment |
| POST, PUT, DELETE | `/geo/listings`, `/geo/listings/:id` | Authorized listing management |
| GET | `/geo/listings/:id/leads` | Authorized workspace or platform moderation |
| POST | `/geo/leads/:id/qualify`, `/geo/leads/:id/assign` | Authorized review and assignment |
| GET | `/geo/my/leads` | Workspace inbox with status, mine and due filters |
| GET, PUT | `/geo/leads/:id/workflow` | Workspace activity history and versioned status updates |

The inbox supports new, contacted, follow-up and closed enquiries. A follow-up
requires a timestamp with a timezone. Due follow-ups appear in Operations
Center for triage. Updates require the current workflow version and append an
activity record in the same transaction. Closed enquiries can be reopened to
new. History currently returns the latest 100 events.

Public responses include the contact details explicitly entered on a listing.
Internal moderation notes, workspace IDs and enquiry counts are excluded.
Enquiries accept an optional UUID `client_request_id`. Repeating the same ID
and payload returns the original enquiry; changing the payload returns a
conflict. The browser retains the ID across retries.

## Deployment

Apply the additive `GeoLeadRequestId20261226130000` and
`GeoLeadWorkflow20261226150000` migrations before serving
the new API. Existing enquiries may have a null request ID. The unique index
allows multiple nulls. Verify public listing visibility, enquiry submission,
and workspace assignment after deployment. The focused geo integration check
supports disposable SQLite and the CI PostgreSQL schema.

Apply `GeoCoordinatePrecision20261227000000` to PostgreSQL before accepting
fractional coordinates. It widens the legacy integer columns without changing
existing values. Its rollback refuses to discard fractional coordinates.
