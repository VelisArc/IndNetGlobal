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

Public responses include the contact details explicitly entered on a listing.
Internal moderation notes, workspace IDs and enquiry counts are excluded.
Enquiries accept an optional UUID `client_request_id`. Repeating the same ID
and payload returns the original enquiry; changing the payload returns a
conflict. The browser retains the ID across retries.

## Deployment

Apply the additive `GeoLeadRequestId20261226130000` migration before serving
the new API. Existing enquiries may have a null request ID. The unique index
allows multiple nulls. Verify public listing visibility, enquiry submission,
and workspace assignment after deployment. The focused geo integration check
supports disposable SQLite and the CI PostgreSQL schema.
