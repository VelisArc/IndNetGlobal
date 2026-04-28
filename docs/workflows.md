# Core Workflow Diagrams

These are the primary operational workflows that define the value of the platform.

## Workflow 1: Simple Product Sourcing (Marketplace)

*Use Case: Buying standard off-the-shelf items.*

1. **Buyer** searches for a product (e.g., "Industrial grade screws").
2. **Platform** returns search results with filters (Price, MOQ, Location, Verified Status).
3. **Buyer** selects a few suppliers and adds them to a shortlist.
4. **Buyer** initiates a multi-RFQ (Request for Quotation).
5. **Suppliers** receive the RFQ and submit Quotes (Price, Lead Time, Docs).
6. **Buyer** compares quotes side-by-side in the dashboard.
7. **Buyer** selects a winning quote and issues a Purchase Order (PO).
8. **Supplier** accepts PO and arranges logistics.

## Workflow 2: Private Product Build & Sourcing Graph (The Wedge)

*Use Case: Manufacturing a complex product (e.g., a Mobile Phone).*

1. **Product Designer (Buyer Org)** creates a new Product Blueprint (e.g., "Smartphone Model X").
2. **Designer** builds the Bill of Materials (BOM) tree (Display, PCB, Battery, Shell).
3. **Procurement Manager** takes over to map the supply chain.
4. For the "Display" component:
    * Finds "Supplier A" (Primary) and links them to the BOM node.
    * Finds "Supplier B" (Fallback/Region 2) and links them as alternate.
5. **Procurement** issues RFQs specifically linked to these private BOM nodes.
6. As quotes come in, the **Platform** automatically updates the Total Estimated Target Cost of the Blueprint.
7. **Finance** reviews the total BOM cost and approves the budget.
8. **Procurement** triggers bulk PO generation across multiple suppliers simultaneously based on the approved graph.

## Workflow 3: Land / Geo Commerce Listing

*Use Case: Acquiring land for a new factory.*

1. **Land Owner / Broker** navigates to the Geo Module.
2. **Owner** selects hierarchy: Country -> State -> District -> City.
3. **Owner** draws the MapBoundary polygon on the map UI.
4. **Owner** uploads land details, zoning docs, and images.
5. *Platform Verification* (Manual/AI) checks the documents.
6. **Land Buyer** searches the map view with filters (Industrial zoning, > 5 acres).
7. **Buyer** views the listing and clicks "Contact Lead".
8. **Platform** hands off the lead (No payment gateway used).
9. **Buyer & Seller** negotiate privately via the platform chat or offline.

## Workflow 4: Platform Onboarding & Verification

*Use Case: Ensuring trust in the B2B ecosystem.*

1. **Supplier** signs up and creates an Organization profile.
2. **Supplier** submits KYC/KYB documents (GST, PAN, Incorporation certs).
3. **AI Verification Agent** parses documents, checks for tampering, and cross-references government APIs (if available).
4. If green-lit by AI, flag as "Pre-Verified".
5. **Human Verification Team** does a final review and grants the "Verified Supplier" badge.
6. Only Verified Suppliers rank high in marketplace search results.
