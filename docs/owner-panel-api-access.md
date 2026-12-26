# Owner Panel API access

The Owner Panel's API coverage page lists registered Nest handlers and their declared
role permissions. The overview's Action Center links to queues available to the
signed-in role. Queue counts show unavailable when the underlying query fails.

Run the following checks from the repository root after changing a panel workflow.

    node scripts/audit-owner-panel.cjs
    node scripts/audit-panel-routes.cjs
    node scripts/audit-panel-links.cjs
    node scripts/audit-admin-role-access.cjs

From `backend`, run the owner capability contract and API scope tests.

    node node_modules/jest/bin/jest.js --runInBand owner-capabilities.contract.spec.ts jwt-api-scope.spec.ts

Platform API keys require both a scope on the key and a scope allowed for the
issuing user's current role. Dispute and geo operations use `disputes:read/write`
and `geo:read/write` respectively. Existing keys do not automatically acquire
new scopes. Update the key's scopes through the panel if the integration needs
these operations. Platform key management itself requires a signed-in session
to prevent integration keys from issuing or rotating credentials.

Route metadata and automated tests do not establish production provider health,
tenant data access, or successful business transactions. Verify those separately
with authorized test accounts and a staging environment.

For an authorized read-only API smoke check, configure `QA_PLATFORM_TOKEN` or
`QA_PLATFORM_API_KEY` in the environment or untracked `.qa.env`, then run
`node scripts/smoke-owner-panel.mjs`. The script checks overview queues and,
for an owner or platform administrator, registered static GET routes permitted
by the role. When running with `QA_PLATFORM_API_KEY`, routes marked
`session_only` in the capability register (such as `/private/admin/api-keys`)
are explicitly skipped with `SKIP`. It prints statuses without response bodies
or credentials.
