# Security Policy

Last updated: December 26, 2026

## Supported Versions

Security updates are delivered on the current production release line only.

| Version | Supported |
| --- | --- |
| `2.0.x` | Supported |
| `< 2.0` | Unsupported |

## Reporting a Vulnerability

Please report suspected security vulnerabilities privately to `security@indnet.in`.
Include:

- A clear description of the issue and potential impact
- Steps to reproduce, affected endpoint/URL, and any `X-Request-Id` header
- Any proof-of-concept sanitized to avoid exposing real customer data

Do not post live credentials, API keys, personal data, or unpatched exploit details in public issues or pull requests.

We aim to acknowledge reports within 2 business days, provide an initial triage update within 5 business days, and coordinate remediation and disclosure once a fix is verified and deployed.

## Security Architecture Summary

- **Tenant isolation:** Private workspace resources are scoped by authenticated `organization_id`, role guards, and company-profile eligibility checks.
- **API keys:** Generated with 384 bits of server-side entropy, stored only as SHA-256 hashes, rechecked against the owner's current role on every request, and rotatable with optional overlap (`overlap_seconds` up to 3,600s).
- **Session-only sensitive controls:** API key management (`/api/v1/private/api-keys`, `/api/v1/private/admin/api-keys`) and document legal holds (`/api/v1/private/document-holds`) require an interactive bearer session rather than an API key.
- **Platform vs. workspace separation:** Platform administration, verification review, and payment-gateway configuration/order endpoints require a platform-scoped API key or authorized platform session.
- **Credential handling:** Never embed API keys, bearer tokens, GitHub tokens, or payment secrets in browser code, URLs, logs, or committed files. Rotate any credential immediately if exposed.
- **Auditability:** Security-sensitive operations, key lifecycle events, and workspace audit checkpoints are logged to the audit ledger.
- **Uploads and transport:** HTTPS is required for remote deployments; uploads are validated by type and size, and API responses carrying credentials or private data set `Cache-Control: private, no-store`.
