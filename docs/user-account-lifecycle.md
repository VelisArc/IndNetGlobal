# Workspace account lifecycle

Workspace administrators can suspend, deactivate or reactivate members from Team & Accountability. Removing a member through the IAM endpoint deactivates the account and preserves historical references. Reactivation retains the account and its original email.

A status or role change increments the account credential version and revokes active sessions and all owned API keys in the same transaction as the audit entry. Reactivation requires a fresh sign-in and new API keys. Existing credentials cannot become valid again after a later reactivation. The last active workspace owner cannot be removed through the workspace IAM endpoint. Administrators cannot change their own role or status there.

The access-change dialog records a reason in the audit metadata. Older API clients may omit it. The platform administration and account anonymization paths also revoke credentials.

Apply migration `20261227160000-UserCredentialVersion` before deploying the backend. Complete the rollout to every backend instance before relying on version enforcement. Legacy tokens without a credential version are treated as version 1 and cease working after the first lifecycle change.
