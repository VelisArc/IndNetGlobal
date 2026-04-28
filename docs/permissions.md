# Role & Permission Matrix

The platform relies on a strict enterprise-grade Role-Based Access Control (RBAC) system. Permissions are scoped to the Organization level (for users) and the Global level (for super admins).

## Platform-Level Roles

| Role | Scope | Key Capabilities |
| :--- | :--- | :--- |
| **Super Admin** | Global | Full system access, taxonomy management, moderation, user management. |
| **Verification Team** | Global | Review KYC/KYB docs, approve/reject verified badges. |
| **Moderator** | Global | Handle disputes, review flagged content/listings. |

## Organization-Level Roles (Private Workspace)

These roles govern what a user can do *within their own company's workspace*.

| Role | Key Capabilities |
| :--- | :--- |
| **Org Owner / Admin** | Full access to org settings, billing, team management, and all below capabilities. |
| **Procurement Manager** | Manage BOMs, map suppliers, issue RFQs, approve Purchase Orders (up to limit), view all costs. |
| **Product Designer** | Create product blueprints, edit BOM structure (specs/quantities), but *cannot* finalize supplier contracts or view final PO financial terms. |
| **Finance / Accounting** | View POs, manage invoices, download financial documents, approve budget thresholds. |
| **Logistics / Warehouse** | View shipments, update delivery statuses, access packing lists (cannot view upstream BOM costs). |

## Permission Isolation Rules

1. **Strict Tenancy:** A user in `Org A` cannot query the private `BOMItem`, `SupplierProductMatch`, or internal `Conversation` data of `Org B` under any circumstances.
2. **Public vs. Private:** Suppliers can list public `Products`. Buyers can copy these into their private `BOMItems`. The connection between the buyer's BOM and the supplier's product is strictly private.
3. **Chat Privacy:** Chat rooms are strictly scoped to the participants (e.g., Buyer Procurement Manager + Supplier Sales Rep).

## Example Matrix (Action vs Role within an Org)

| Action | Org Admin | Procurement | Designer | Finance |
| :--- | :---: | :---: | :---: | :---: |
| Invite Team Member | ✅ | ❌ | ❌ | ❌ |
| Create BOM Blueprint | ✅ | ✅ | ✅ | ❌ |
| Send RFQ | ✅ | ✅ | ❌ | ❌ |
| Approve PO (>$10k) | ✅ | ❌ | ❌ | ✅ |
| View Invoices | ✅ | ✅ | ❌ | ✅ |
