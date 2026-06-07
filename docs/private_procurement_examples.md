# Private Procurement API Examples

First, create token:

```bash
curl -X POST http://localhost:3001/api/v1/auth/register \
  -H "Content-Type: application/json" \
  -d '{
    "email":"owner@your-company.com",
    "password":"StrongPass123",
    "organization_name":"Your Registered Company",
    "organization_type":"Manufacturer",
    "role":"org_admin"
  }'
```

Then use:

```bash
-H "Authorization: Bearer <ACCESS_TOKEN>"
```

## 1. Create Blueprint

```bash
curl -X POST http://localhost:3001/api/v1/private/procurement/blueprints \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer ACCESS_TOKEN" \
  -d '{"name":"Internal Product Plan","description":"Private sourcing blueprint"}'
```

## 2. Add BOM Item

```bash
curl -X POST http://localhost:3001/api/v1/private/procurement/blueprints/BLUEPRINT_ID/bom-items \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer ACCESS_TOKEN" \
  -d '{"component_name":"Display Module","quantity":1000,"unit":"pcs","is_critical":true}'
```

## 3. Create RFQ

```bash
curl -X POST http://localhost:3001/api/v1/private/procurement/quote-requests \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer ACCESS_TOKEN" \
  -d '{"blueprint_id":"BLUEPRINT_ID","title":"Q3 Display RFQ"}'
```

## 4. Submit Quote

```bash
curl -X POST http://localhost:3001/api/v1/private/procurement/quotes \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer ACCESS_TOKEN" \
  -d '{
    "quote_request_id":"RFQ_ID",
    "supplier_profile_id":"SUPPLIER_PROFILE_ID",
    "currency":"INR",
    "line_items":[
      {"component_name":"Display Module","quantity":1000,"unit_price":1450}
    ]
  }'
```

## 5. Request + Approve

```bash
curl -X POST http://localhost:3001/api/v1/private/procurement/approvals \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer ACCESS_TOKEN" \
  -d '{"resource_type":"quote","resource_id":"QUOTE_ID"}'
```

```bash
curl -X POST http://localhost:3001/api/v1/private/procurement/approvals/APPROVAL_ID/decision \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer ACCESS_TOKEN" \
  -d '{"status":"approved"}'
```

## 6. Create Purchase Order from Approved Quote

```bash
curl -X POST http://localhost:3001/api/v1/private/procurement/purchase-orders/from-quote \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer ACCESS_TOKEN" \
  -d '{"quote_id":"QUOTE_ID","po_number":"PO-2026-001"}'
```
