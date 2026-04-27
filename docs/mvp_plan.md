# MVP Implementation Plan

Following the "Master Execution Principle", we will not build everything at once. The MVP (Phase 1) will strictly focus on the highest value wedge: **Private Procurement + Supplier Network + BOM Workflow**.

*Public marketplace discovery and Geo-commerce are deferred to later phases.*

## MVP Focus: The Private Operational Graph

### Target Audience

Mid-to-large manufacturing companies or hardware startups (e.g., a new mobile phone brand) who struggle with tracking components across hundreds of suppliers via spreadsheets and email.

### Core Features for MVP

1. **Authentication & Org Management:**
    * Secure sign-up, role assignment (Admin, Procurement, Designer).
    * Strict tenant isolation.

2. **Private Product Blueprint (BOM Builder):**
    * UI to create a hierarchical tree of components (The Bill of Materials).
    * Ability to define target costs and specifications for each node.

3. **Private Supplier Directory:**
    * Ability for the Buyer Org to manually invite and onboard their existing suppliers onto the platform.
    * Suppliers get a basic profile and can upload their catalog privately for that specific buyer.

4. **The Sourcing Graph Mapping:**
    * The core UI where a Procurement Manager drags a "Supplier X" onto "BOM Node Y".
    * Support for marking Primary vs. Alternate suppliers.

5. **RFQ & Quote Comparison:**
    * Generate an RFQ directly from a BOM node.
    * Send RFQ to the mapped suppliers.
    * Suppliers submit quotes via the platform.
    * Side-by-side comparison UI.

6. **Basic Document Vault:**
    * Secure storage for NDAs, spec sheets, and submitted quote PDFs linked to the BOM.

### Out of Scope for MVP

* Public Search Engine / IndiaMART style discoverability.
* Geo / Land listings.
* Complex AI (except perhaps basic PDF parsing for quotes if time permits).
* Payment gateways.
* Full ERP integrations.
