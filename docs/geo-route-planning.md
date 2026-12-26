# Geo route planning

Workspace owners, organization administrators and procurement managers can plan
visits from the Geo workspace. Platform administrators and super administrators
can use the same controls within their workspace. The `geo_route_optimization`
flag controls the planner API.

The planner accepts an origin and 2–12 distinct active listings owned by the
current workspace. Each listing must have an active location with valid
coordinates. It uses haversine distances, a nearest-neighbor candidate and
bounded 2-opt improvements. Results are straight-line estimates in kilometers.
They do not account for roads, traffic, travel time or access restrictions.
The algorithm retains the input order if it would otherwise increase distance.

Saved routes retain the coordinates and listing labels used at save time.
Editing and saving recalculates against current listing locations. Archived
routes remain available for review and cannot be edited. Changes require the
current version, and each create, update and archive records an event.
Creation retries use a client request UUID to prevent duplicate plans.

## API

All endpoints are under `/api/v1/geo/route-plans` and require an authenticated
workspace and an allowed role.

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/stops?page=1&q=` | Search eligible listings, 50 per page |
| POST | `/preview` | Calculate a route without saving |
| GET | `/?status=active&page=1` | List active or archived plans |
| POST | `/` | Create a plan |
| GET | `/:id` | Read a plan and its latest history |
| PUT | `/:id` | Update an active plan using its version |
| POST | `/:id/archive` | Archive an active plan using its version |

Preview, create and update accept `origin` with numeric `lat` and `lng`,
`listing_ids` and a boolean `return_to_origin`. Create and update also require
`name`. Create requires `client_request_id`, a UUID. Update and archive require
`version`. A stale version returns a conflict and the client must reload.

Apply `GeoRoutePlans20270104110000` before deploying the API. The migration is
additive and refuses rollback while saved plans exist. The integration test
covers workspace isolation, invalid stops, route ordering, idempotency, version
conflicts and archival on SQLite and PostgreSQL in CI.
