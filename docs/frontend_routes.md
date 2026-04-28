# Frontend Route Map

The frontend is built with Next.js, splitting traffic between the public discoverability marketplace and the private operational dashboard.

## 1. Public Side (Discoverability & Marketplace)

These pages are SEO-optimized using Server-Side Rendering (SSR) or Static Site Generation (SSG).

* `/` - Landing page (Search bar, top categories, trusted suppliers).
* `/login` & `/signup` - Authentication flows.
* `/search` - Main search results page (Filters for products, suppliers).
* `/categories/[slug]` - Category specific browsing.
* `/product/[id]` - Public product details, specs, MOQ, RFQ button.
* `/supplier/[id]` - Public supplier profile, verified badges, catalogs.
* `/geo` - Geo-Commerce landing.
* `/geo/[region]/[parcel_id]` - Map-based land listing, boundary details, lead capture form.
* `/trust` - Explanation of verification and platform trust mechanics.

## 2. Private Side (Company Dashboard / Operational Intelligence)

These pages act as a Single Page Application (SPA) behind authentication. Routes are prefixed with `/dashboard` or `/workspace`.

### General Workspace

* `/workspace` - Overview: Pending tasks, recent RFQs, quick stats.
* `/workspace/team` - User management, role assignments.
* `/workspace/settings` - Company profile, tax info, notification preferences.

### Procurement & BOM Workflow (The Core Wedge)

* `/workspace/products` - List of internal company product blueprints.
* `/workspace/products/[id]/bom` - **The BOM Builder UI:** Tree view of components, drag-and-drop hierarchy, target cost vs. actual quoted cost.
* `/workspace/products/[id]/sourcing` - **Supplier Mapping UI:** Assigning primary/fallback suppliers to specific BOM items.

### Supply Chain & Transactions

* `/workspace/suppliers` - Private directory of connected/shortlisted suppliers.
* `/workspace/rfqs` - List of active and past RFQs.
* `/workspace/rfqs/[id]/compare` - **Quote Comparison UI:** Side-by-side view of received quotes for a specific RFQ.
* `/workspace/orders` - Purchase Orders tracking and status.

### Communication & Compliance

* `/workspace/messages` - Central hub for all chats (Internal team, Supplier direct, RFQ threads).
* `/workspace/documents` - Central vault for NDAs, Invoices, Compliance certificates.
* `/workspace/approvals` - Queue for managers to approve POs, budgets, or new supplier onboarding.

## 3. Super Admin Side (Platform Management)

Restricted to platform operators.

* `/admin` - Platform health dashboard.
* `/admin/verification` - Queue for reviewing KYC/KYB and GST documents.
* `/admin/moderation` - Flagged listings, dispute handling, spam control.
* `/admin/taxonomy` - Category and attribute management.
* `/admin/users` - Global user and organization support.
