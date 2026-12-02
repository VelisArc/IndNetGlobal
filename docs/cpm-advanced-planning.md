# CPM Advanced Planning Module Documentation

## Overview

The CPM Advanced Planning module provides comprehensive Materials Requirements Planning (MRP), production scheduling, capacity planning, and demand planning capabilities for the IndNetGlobal ecosystem.

## Module Features

### 1. Materials Requirements Planning (MRP) Engine

The MRP engine calculates material requirements based on:
- Sales forecasts and demand plans
- Current inventory positions
- Lead times and supply constraints
- Capacity constraints

#### Key Entities

| Entity | Description |
|--------|-------------|
| `cpm_mrp_plans` | Master planning runs with status tracking |
| `cpm_production_schedules` | Detailed production scheduling |
| `cpm_capacity_plans` | Resource capacity utilization |
| `cpm_demand_plans` | Demand commitments and forecasts |
| `cpm_bom_lines` | Bill of Materials structure |

#### API Endpoints

##### CREATE MRP PLAN
```
POST /api/v1/private/cpm-advanced-planning/mrp-plans
```

Request Body:
```json
{
  "plan_type": "material_requirements",
  "horizon_months": 6,
  "constraints": {
    "max_batches": 10,
    "min_fill_rate": 95
  }
}
```

##### RUN MRP PLAN
```
POST /api/v1/private/cpm-advanced-planning/mrp-plans/:id/run
```

##### LIST MRP PLANS
```
GET /api/v1/private/cpm-advanced-planning/mrp-plans?status=completed&limit=50
```

### 2. Production Scheduling

#### Create Schedule
```
POST /api/v1/private/cpm-advanced-planning/schedules
```

Request Body:
```json
{
  "item_id": "uuid",
  "planned_quantity": 1000,
  "scheduled_start": "2026-12-15T08:00:00",
  "scheduled_end": "2026-12-15T16:00:00",
  "priority": "high",
  "constraints": {
    "no_override": true
  }
}
```

#### List Schedules
```
GET /api/v1/private/cpm-advanced-planning/schedules?status=scheduled&priority=high&from=2026-12-01&to=2026-12-31
```

#### Update Schedule Status
```
PUT /api/v1/private/cpm-advanced-planning/schedules/:id/status
```

Request Body:
```json
{
  "status": "completed",
  "actual_start": "2026-12-15T08:00:00",
  "actual_end": "2026-12-15T15:30:00",
  "produced_quantity": 985,
  "actual_cost": 4500.00
}
```

### 3. Capacity Planning

#### List Capacity Plans
```
GET /api/v1/private/cpm-advanced-planning/capacities?type=machine&from=2026-12-01&to=2026-12-31
```

#### Get Bottlenecks
```
GET /api/v1/private/cpm-advanced-planning/capacities?bottleneck=true
```

### 4. Demand Planning

#### Create Demand Plan
```
POST /api/v1/private/cpm-advanced-planning/demands
```

Request Body:
```json
{
  "sku": "WIDGET-A-001",
  "promised_date": "2026-12-20T00:00:00",
  "quantity": 500,
  "source": "sales_order",
  "source_reference_id": "SO-2026-001",
  "confidence": 98,
  "customer_id": "customer-123"
}
```

### 5. Supply Chain Analysis

#### Supply Chain Impact Analysis
```
GET /api/v1/private/cpm-advanced-planning/supply-chain-impact/:itemId
```

Returns:
```json
{
  "impactedItems": [
    {
      "item_id": "uuid",
      "sku": "COMPOUND-B",
      "name": "Compound B",
      "dependency_depth": 1,
      "lead_time_impact": 7
    }
  ],
  "totalExposure": 10000
}
```

### 6. Planning Analytics

#### Get Planning Analytics
```
GET /api/v1/private/cpm-advanced-planning/analytics?months=3
```

Returns comprehensive metrics including:
- Schedule counts by period
- Capacity utilization by machine
- Bottleneck identification
- Forecast accuracy metrics

## Database Schema

### cpm_mrp_plans
Stores master MRP plan runs with full audit trail.

### cpm_production_schedules
Detailed production scheduling with:
- Start/end times
- Quantity commitments
- Resource assignments
- Progress tracking

### cpm_capacity_plans
Resource capacity planning with:
- Utilization rates
- Maintenance scheduling
- Cost tracking

### cpm_demand_plans
Demand tracking from multiple sources:
- Forecasts
- Sales orders
- RFQs
- Campaigns

### cpm_bom_lines
Bill of Materials structure with:
- Component quantities
- Lead times
- Substitutions
- Routing operations

## Integration Points

### With Procurement Module
- Auto-generates purchase orders from reorder recommendations
- Creates procurement requisitions for capacity constraints

### With Inventory Module
- Pulls current stock levels
- Updates inventory movements
- Calculates available-to-promise (ATP)

### With Forecasting Module
- Consumes demand forecasts
- Validates forecast accuracy
- Generates confidence scores

### With Chat Module
- Sends notifications for:
  - Critical reordering needs
  - Schedule changes
  - Capacity constraints

### With Audit Module
- Logs all planning activities
- Tracks user decisions
- Maintains change history

## Frontend Integration

### Workspace Page
Located at: `/workspace/cpm-advanced-planning`

The page provides:
1. MRP Plan dashboard
2. Production schedule calendar view
3. Capacity heatmap
4. Demand plan list
5. Supply chain impact analysis

### Client Library
```typescript
import { CPMAdvancedPlanningClient } from '@/lib/cpm-advanced-planning';

// Create an MRP plan
const plan = await CPMAdvancedPlanningClient.createMRPPlan({
  plan_type: 'material_requirements',
  horizon_months: 6,
});

// Run the plan
const result = await CPMAdvancedPlanningClient.runMRPPlan(plan.id);
```

## Performance Considerations

- MRP sweeps are batched and processed asynchronously
- Capacity calculations consider all resource types
- Demand planning supports multi-source validation
- BOM explosion supports multi-level calculations

## Security & Permissions

### Role-Based Access Control

| Role | Read | Write | Admin |
|------|------|-------|-------|
| Owner | ✓ | ✓ | ✓ |
| Workspace Owner | ✓ | ✓ | ✓ |
| Super Admin | ✓ | ✓ | ✓ |
| Org Admin | ✓ | ✓ | ✓ |
| Procurement Manager | ✓ | ✓ | ✓ |
| Planner | ✓ | ✓ | ✓ |
| Viewer | ✓ | ✗ | ✗ |

## Error Handling

All endpoints return proper HTTP status codes:
- 200: Success
- 201: Created
- 400: Bad Request
- 401: Unauthorized
- 403: Forbidden
- 404: Not Found
- 500: Server Error

## Rate Limiting

Standard API rate limits apply. MRP operations are queued for optimal performance.

## Known Limitations

1. Multi-location capacity planning requires custom configuration
2. Complex constraint scenarios may need additional rule definitions
3. Historical data beyond forecast horizon requires manual entry

## Future Enhancements

1. Machine learning-based scheduling optimization
2. Real-time capacity adjustments based on IoT data
3. Advanced simulation for "what-if" scenario planning
4. Integration with external MES systems
5. Predictive maintenance scheduling

## Changelog

### 2027-01-03 - Initial Release
- MRP plan creation and execution
- Production scheduling with resource leveling
- Capacity planning with bottleneck identification
- Demand planning from multiple sources
- Supply chain ripple impact analysis
- Comprehensive planning analytics