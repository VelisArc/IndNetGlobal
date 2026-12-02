#!/usr/bin/env node

/**
 * API Coverage Validation Script
 * Validates that all documented API routes have corresponding backend implementations
 * Part of the Massive Ecosystem Expansion Cycle 2026-12
 */

const fs = require('fs');
const path = require('path');

// Documented API routes from reports
const DOCUMENTED_ROUTES = [
  // Warehouse Management
  'GET /api/v1/private/warehouse-management/warehouses/:warehouseId/analytics',
  'GET /api/v1/private/warehouse-management/warehouses/:warehouseId/inventory/summary',
  'GET /api/v1/private/warehouse-management/warehouses/:warehouseId/movements/summary',
  'POST /api/v1/private/warehouse-management/inventory/cycle-count',
  'POST /api/v1/private/warehouse-management/inventory/pick-optimize',
  'GET /api/v1/private/warehouse-management/warehouses/:warehouseId/replenishment-needs',
  'POST /api/v1/private/warehouse-management/waves/auto-schedule',
  'GET /api/v1/private/warehouse-management/warehouses/:warehouseId/digital-twin',
  'POST /api/v1/private/warehouse-management/inventory/safety-stock',
  'GET /api/v1/private/warehouse-management/warehouses/:warehouseId/equipment/utilization',
  'POST /api/v1/private/warehouse-management/inventory/barcode-scan',
  'POST /api/v1/private/warehouse-management/putaway/optimize',
  'GET /api/v1/private/warehouse-management/warehouses/:warehouseId/inventory/valuation',
  'POST /api/v1/private/warehouse-management/waves/:id/execute',
  'POST /api/v1/private/warehouse-management/waves/:id/complete',
  'POST /api/v1/private/warehouse-management/waves/:id/cancel',
  'GET /api/v1/private/warehouse-management/warehouses/:warehouseId/labor/productivity',
  'POST /api/v1/private/warehouse-management/warehouses/:warehouseId/equipment/:equipmentId/maintenance',
  'GET /api/v1/private/warehouse-management/warehouses/:warehouseId/equipment/maintenance-alerts',
  'POST /api/v1/private/warehouse-management/warehouses/:warehouseId/digital-twin/simulate',

  // Auto Replenishment
  'GET /api/v1/private/auto-replenishment/reorder-points',
  'GET /api/v1/private/auto-replenishment/reorder-points/:id',
  'POST /api/v1/private/auto-replenishment/reorder-points',
  'PATCH /api/v1/private/auto-replenishment/reorder-points/:id',
  'DELETE /api/v1/private/auto-replenishment/reorder-points/:id',
  'POST /api/v1/private/auto-replenishment/reorder-points/bulk',
  'POST /api/v1/private/auto-replenishment/reorder-points/bulk-update',
  'GET /api/v1/private/auto-replenishment/auto-purchase-orders',
  'GET /api/v1/private/auto-replenishment/auto-purchase-orders/:id',
  'POST /api/v1/private/auto-replenishment/auto-purchase-orders',
  'POST /api/v1/private/auto-replenishment/auto-purchase-orders/:id/approve',
  'POST /api/v1/private/auto-replenishment/auto-purchase-orders/:id/reject',
  'POST /api/v1/private/auto-replenishment/auto-purchase-orders/:id/cancel',
  'GET /api/v1/private/auto-replenishment/supplier-rankings',
  'GET /api/v1/private/auto-replenishment/supplier-rankings/:supplierId',
  'POST /api/v1/private/auto-replenishment/supplier-rankings',
  'DELETE /api/v1/private/auto-replenishment/supplier-rankings/:supplierId',
  'POST /api/v1/private/auto-replenishment/demand-forecast',
  'POST /api/v1/private/auto-replenishment/demand-forecasts/bulk',
  'GET /api/v1/private/auto-replenishment/dashboard',
  'GET /api/v1/private/auto-replenishment/policy',
  'PATCH /api/v1/private/auto-replenishment/policy',
  'POST /api/v1/private/auto-replenishment/run',
  'GET /api/v1/private/auto-replenishment/history',
  'POST /api/v1/private/auto-replenishment/reorder-points/bulk-update',
  'GET /api/v1/private/auto-replenishment/supplier-risks',
  'GET /api/v1/private/auto-replenishment/demand-supply-gap',
  'GET /api/v1/private/auto-replenishment/procurement-intelligence',
  'GET /api/v1/private/auto-replenishment/replenishment-analysis/:itemId',

  // Forecasting
  'GET /api/v1/private/forecasting/summary',
  'GET /api/v1/private/forecasting/policy',
  'PUT /api/v1/private/forecasting/policy',
  'POST /api/v1/private/forecasting/sweep',
  'POST /api/v1/private/forecasting/items/:itemId/forecast',
  'GET /api/v1/private/forecasting/forecasts',
  'GET /api/v1/private/forecasting/forecasts/:forecastId',
  'GET /api/v1/private/forecasting/recommendations',
  'POST /api/v1/private/forecasting/recommendations/:id/decision',
  'GET /api/v1/private/forecasting/accuracy/:itemId',
  'GET /api/v1/private/forecasting/bias/:itemId',
  'GET /api/v1/private/forecasting/seasonality/:itemId',
  'POST /api/v1/private/forecasting/items/:itemId/simulate',
  'POST /api/v1/private/forecasting/batch-forecast',
  'GET /api/v1/private/forecasting/inventory-optimization',
  'POST /api/v1/private/forecasting/inventory-optimization',
  'POST /api/v1/private/forecasting/items/:itemId/optimize-reorder',
  'GET /api/v1/private/forecasting/supply-demand-gap',
  'GET /api/v1/private/forecasting/what-if-analysis',
  'POST /api/v1/private/forecasting/model-training',
  'GET /api/v1/private/forecasting/model-performance/:modelId',
  'POST /api/v1/private/forecasting/feature-importance/:itemId',
  'GET /api/v1/private/forecasting/confidence-intervals/:itemId',

  // Advanced Analytics Dashboard
  'GET /api/v1/private/analytics-dashboard/templates',
  'POST /api/v1/private/analytics-dashboard/templates',
  'GET /api/v1/private/analytics-dashboard/templates/:id',
  'PUT /api/v1/private/analytics-dashboard/templates/:id',
  'DELETE /api/v1/private/analytics-dashboard/templates/:id',
  'POST /api/v1/private/analytics-dashboard/templates/:id/duplicate',
  'GET /api/v1/private/analytics-dashboard/dashboards',
  'POST /api/v1/private/analytics-dashboard/dashboards',
  'GET /api/v1/private/analytics-dashboard/dashboards/:id',
  'PUT /api/v1/private/analytics-dashboard/dashboards/:id',
  'DELETE /api/v1/private/analytics-dashboard/dashboards/:id',
  'POST /api/v1/private/analytics-dashboard/dashboards/:id/duplicate',
  'POST /api/v1/private/analytics-dashboard/dashboards/:id/share',
  'GET /api/v1/private/analytics-dashboard/dashboards/:id/shared-with',
  'DELETE /api/v1/private/analytics-dashboard/dashboards/:id/share/:userId',
  'POST /api/v1/private/analytics-dashboard/widgets',
  'GET /api/v1/private/analytics-dashboard/widgets/:id',
  'PUT /api/v1/private/analytics-dashboard/widgets/:id',
  'DELETE /api/v1/private/analytics-dashboard/widgets/:id',
  'PATCH /api/v1/private/analytics-dashboard/widgets/:id/position',
  'GET /api/v1/private/analytics-dashboard/data-sources',
  'POST /api/v1/private/analytics-dashboard/data-sources',
  'PUT /api/v1/private/analytics-dashboard/data-sources/:id',
  'DELETE /api/v1/private/analytics-dashboard/data-sources/:id',
  'POST /api/v1/private/analytics-dashboard/data-sources/:id/test-connection',
  'GET /api/v1/private/analytics-dashboard/scheduled-reports',
  'POST /api/v1/private/analytics-dashboard/scheduled-reports',
  'PUT /api/v1/private/analytics-dashboard/scheduled-reports/:id/status',
  'DELETE /api/v1/private/analytics-dashboard/scheduled-reports/:id',
  'POST /api/v1/private/analytics-dashboard/scheduled-reports/:id/run-now',
  'GET /api/v1/private/analytics-dashboard/alerts',
  'POST /api/v1/private/analytics-dashboard/alerts',
  'PUT /api/v1/private/analytics-dashboard/alerts/:id/acknowledge',
  'PUT /api/v1/private/analytics-dashboard/alerts/:id/resolve',
  'DELETE /api/v1/private/analytics-dashboard/alerts/:id',
  'POST /api/v1/private/analytics-dashboard/snapshots',
  'GET /api/v1/private/analytics-dashboard/snapshots',
  'GET /api/v1/private/analytics-dashboard/snapshots/:id',
  'DELETE /api/v1/private/analytics-dashboard/snapshots/:id',

  // API Governance
  'GET /api/v1/private/api-governance/apis',
  'GET /api/v1/private/api-governance/apis/:id',
  'POST /api/v1/private/api-governance/apis',
  'PUT /api/v1/private/api-governance/apis/:id',
  'DELETE /api/v1/private/api-governance/apis/:id',
  'POST /api/v1/private/api-governance/apis/:id/publish',
  'POST /api/v1/private/api-governance/apis/:id/deprecate',
  'GET /api/v1/private/api-governance/apis/:id/versions',
  'POST /api/v1/private/api-governance/apis/:id/versions',
  'POST /api/v1/private/api-governance/apis/:id/versions/:versionId/deprecate',
  'GET /api/v1/private/api-governance/apis/:id/contracts',
  'POST /api/v1/private/api-governance/apis/:id/contracts',
  'GET /api/v1/private/api-governance/policies',
  'POST /api/v1/private/api-governance/policies',
  'PUT /api/v1/private/api-governance/policies/:id',
  'DELETE /api/v1/private/api-governance/policies/:id',
  'GET /api/v1/private/api-governance/analytics',
  'GET /api/v1/private/api-governance/analytics/top-endpoints',
  'GET /api/v1/private/api-governance/analytics/errors',
  'GET /api/v1/private/api-governance/analytics/latency',
  'GET /api/v1/private/api-governance/analytics/tps',
  'POST /api/v1/private/api-governance/validate-api',
  'GET /api/v1/private/api-governance/health-checks',
  'POST /api/v1/private/api-governance/health-checks/:apiId/test',
  'GET /api/v1/private/api-governance/docs',
  'GET /api/v1/private/api-governance/docs/:apiId/openapi.json',
  'GET /api/v1/private/api-governance/discovery',
  'GET /api/v1/private/api-governance/search',

  // Risk Radar
  'GET /api/v1/private/risk-radar/early-warnings',
  'POST /api/v1/private/risk-radar/watchlist',
  'GET /api/v1/private/risk-radar/watchlists',
  'GET /api/v1/private/risk-radar/watchlists/:id',
  'PUT /api/v1/private/risk-radar/watchlists/:id',
  'POST /api/v1/private/risk-radar/watchlists/:id/items',
  'DELETE /api/v1/private/risk-radar/watchlists/:id/items/:itemId',
  'DELETE /api/v1/private/risk-radar/watchlists/:id',
  'POST /api/v1/private/risk-radar/watchlists/:id/run-assessment',
  'GET /api/v1/private/risk-radar/portfolio/exposures',
  'GET /api/v1/private/risk-radar/portfolio/risk-concentration',
  'POST /api/v1/private/risk-radar/risks/:id/actions',
  'GET /api/v1/private/risk-radar/risks/:id/actions',
  'PUT /api/v1/private/risk-radar/actions/:actionId/complete',
  'GET /api/v1/private/risk-radar/reports/registers',
  'GET /api/v1/private/risk-radar/reports/kri-dashboard',
  'POST /api/v1/private/risk-radar/reports/generate',
];

// Function to extract routes from controller files
function extractRoutesFromController(controllerPath) {
  try {
    const content = fs.readFileSync(controllerPath, 'utf-8');
    const routes = [];
    
    const routePatterns = [
      /@Get\(['`]([^'"]+)['`]\)/,
      /@Post\(['`]([^'"]+)['`]\)/,
      /@Put\(['`]([^'"]+)['`]\)/,
      /@Patch\(['`]([^'"]+)['`]\)/,
      /@Delete\(['`]([^'"]+)['`]\)/,
    ];
    
    for (const pattern of routePatterns) {
      const matches = [...content.matchAll(pattern)];
      for (const match of matches) {
        routes.push(match[1]);
      }
    }
    
    return routes;
  } catch (error) {
    return [];
  }
}

// Function to find all controller files
function findControllers(dir) {
  const controllers = [];
  
  if (!fs.existsSync(dir)) return controllers;
  
  try {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    
    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      
      if (entry.isDirectory()) {
        controllers.push(...findControllers(fullPath));
      } else if (entry.name.endsWith('.controller.ts') || entry.name.endsWith('.controller.js')) {
        controllers.push(fullPath);
      }
    }
  } catch (error) {
    // Directory doesn't exist or not accessible
  }
  
  return controllers;
}

// Main validation function
function validateRoutes() {
  console.log('Validating API routes...\n');
  
  const backendDir = path.join(__dirname, '..', 'backend', 'src');
  const controllers = findControllers(backendDir);
  
  const implementedRoutes = new Set();
  let controllerCount = 0;
  
  for (const controller of controllers) {
    const routes = extractRoutesFromController(controller);
    routes.forEach(route => implementedRoutes.add(route));
    controllerCount++;
  }
  
  console.log(`Found ${controllerCount} controller files`);
  console.log(`Found ${implementedRoutes.size} unique route patterns\n`);
  
  let missingCount = 0;
  let foundCount = 0;
  
  // Parse documented routes and check implementation
  for (const route of DOCUMENTED_ROUTES) {
    const parts = route.split(' ');
    if (parts.length !== 2) continue;
    
    const [method, path] = parts;
    
    // Convert documented route to normalized path
    const normalizedPath = path.replace(/:[^/]+/g, ':id');
    
    // Check if route exists in implemented routes
    let found = false;
    for (const implemented of implementedRoutes) {
      if (implemented.includes(normalizedPath.split('/').pop()) || 
          implemented === normalizedPath.replace(/\/:id$/, '')) {
        found = true;
        break;
      }
    }
    
    // Check if the actual route exists (with specific parameters)
    const exactMatch = Array.from(implementedRoutes).some(r => 
      r === normalizedPath || 
      normalizedPath.replace(/:id/g, r.split('/').pop()) === r
    );
    
    if (found || exactMatch || implementedRoutes.has(normalizedPath)) {
      foundCount++;
      console.log(`✓ ${route}`);
    } else {
      missingCount++;
      console.log(`✗ ${route}`);
    }
  }
  
  console.log(`\n---`);
  console.log(`Found: ${foundCount}/${DOCUMENTED_ROUTES.length}`);
  console.log(`Missing: ${missingCount}`);
  
  return { found: foundCount, missing: missingCount, total: DOCUMENTED_ROUTES.length };
}

// Run validation
if (require.main === module) {
  const result = validateRoutes();
  process.exit(result.missing > 0 ? 1 : 0);
}

module.exports = { validateRoutes };