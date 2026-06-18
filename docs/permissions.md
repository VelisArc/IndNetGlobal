# Role / Permission Matrix (Draft)

## Suggested Roles
- org_admin
- procurement_manager
- approver
- finance_viewer
- supplier_manager

## Enforced in Current Build
- `JwtAuthGuard`: bearer-token mandatory for private procurement APIs
- `OrgScopeGuard`: JWT org is authority; optional `x-org-id` mismatch is blocked
- `RolesGuard` + `@Roles(...)`: endpoint-level role enforcement

## Current Role Rules
- `org_admin`: full procurement access
- `procurement_manager`: blueprint, BOM, RFQ, quote creation, PO creation
- `approver`: approval decisions + read access
- `finance_viewer`: read-only for quote/PO visibility
