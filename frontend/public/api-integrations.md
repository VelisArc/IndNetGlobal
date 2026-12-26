# IndNetGlobal API Integrations and Agent Policy

Last updated: December 26, 2026 · API version: `2.1.0`

This guide is public for developers and AI agents discovering the IndNetGlobal API.

## Discovery

- Website: https://indnet.in/ (global mirror: https://indnetglobal.com/)
- API integrations page: https://indnet.in/api-integrations
- Interactive OpenAPI reference: https://indnet.in/api/docs
- OpenAPI JSON: https://indnet.in/api/docs-json
- XML sitemap: https://indnet.in/sitemap.xml
- AI discovery index: https://indnet.in/llms.txt
- Primary API base URL: https://api.indnet.in/api/v1
- Alternate API base URL: https://api.indnetglobal.com/api/v1
- Same-origin proxy base URL: https://indnet.in/api/v1

## Authentication and access

Public endpoints are available without a credential. Private workspace endpoints require an authenticated user session or an authorized workspace API key (`indnet_workspace_<secret>`) sent in the `x-api-key` HTTP header over HTTPS. Platform administration, verification review, and payment-gateway configuration endpoints require a platform session or platform API key (`indnet_platform_<secret>`).

Create, edit, rotate, disable, and revoke API keys from an interactive browser session under **Workspace → API Keys** or **Admin → API Keys**. API key management and document legal holds require an interactive bearer session — integration keys cannot mint, rotate, or revoke credentials.

- Send **one** credential per request (never combine `Authorization: Bearer` with `x-api-key`).
- Keys downloaded as `.pem` files wrap the raw bearer credential in Base64; decode the payload as UTF-8 and send it in `x-api-key`. PEM Base64 encoding is not encryption.
- Keys can be rotated immediately or with an optional overlap window (`overlap_seconds`, up to `3600` seconds, capped by key expiry).
- The issuing owner's current role and company-profile eligibility are rechecked on every API request.

Never put API secrets in URLs, public web or mobile code, source control, prompts, or logs. Do not guess, request, or reuse credentials belonging to another person or organization. Stop on authentication or authorization errors and follow rate-limit instructions (`120` requests per `60s` default).

## Public catalog example

The public category endpoint does not require a key:

```sh
curl https://api.indnet.in/api/v1/public/catalog/categories
```

For a private operation, consult the OpenAPI reference for the route and its required scopes, then supply a key only from a workspace that authorized the integration:

```sh
curl -H "x-api-key: $INDNET_API_KEY" \
  "https://api.indnet.in/api/v1/<authorized-private-route>"
```

Keep `INDNET_API_KEY` in a server-side secret store. Never substitute a real secret into this public document or a shared prompt.

## AI agent instructions

Agents may read this page, `/llms.txt`, `/sitemap.xml`, and the public OpenAPI reference to discover supported features. Agents must use only credentials explicitly supplied by an authorized administrator, honor the key's granted scopes (52 workspace scopes / 32 platform scopes), avoid cross-organization access, and never create, reveal, or broaden credentials on the user's behalf without authorization.
