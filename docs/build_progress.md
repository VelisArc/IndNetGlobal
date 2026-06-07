# Build Progress

## Completed
- IAM foundation entities: organization, team, user
- Public marketplace read APIs: catalog and category listing
- Supplier public profile + verification case entity
- Private procurement module:
  - Blueprint creation/list/detail
  - BOM item creation
  - Supplier mapping per BOM item
  - RFQ creation/list
  - Quote submission with line items
  - Approval request/decision flow
  - Purchase order generation from approved quotes
- Security and governance layer:
  - Auth module (`register`, `login`) with JWT
  - Role-based endpoint guards for private procurement
  - Org-scope enforcement guard
  - Audit log entity + write-path logging + secured audit retrieval API
- Workspace pages for products, suppliers, RFQs, quotes, approvals, purchase orders

## Next Mandatory Blocks
- Real authentication and org membership validation (replace header-only org routing)
- Role-permission matrix policy expansion to all future modules
- Document/compliance module with secure file access control
- Search indexing pipeline for supplier/component discovery
- AI extraction workers for quote PDF parsing and spec normalization
