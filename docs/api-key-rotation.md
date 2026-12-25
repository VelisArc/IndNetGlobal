# API key rotation

Workspace and platform key managers can rotate an active key immediately or allow
the previous secret to remain valid for up to 3,600 seconds. The default is immediate
invalidation. POST to the key’s /rotate endpoint with overlap_seconds to opt in.
The overlap is capped by the key expiry. A subsequent rotation replaces the previous
secret, and disabling or revoking the key invalidates both secrets immediately.
The new secret is returned once. Store it securely before switching clients.
Both secrets retain the same permissions, subject to the owner’s current role.

Apply the ApiKeyRotationOverlap20261226200000 migration before deploying the API.
The previous secret is stored only as a SHA-256 hash.
