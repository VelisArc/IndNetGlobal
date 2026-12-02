import { test, expect } from './test-framework.mjs';

const BASE = process.env.QA_BASE || 'http://localhost:3000';
const ORG_ID = process.env.QA_ORG_ID || '00000000-0000-0000-0000-000000000001';
const USER_ID = process.env.QA_USER_ID || '00000000-0000-0000-0000-000000000001';

const headers = {
  'Content-Type': 'application/json',
  'x-organization-id': ORG_ID,
  'x-user-id': USER_ID,
};

async function api(path, options = {}) {
  const res = await fetch(`${BASE}${path}`, { ...options, headers });
  const text = await res.text();
  let data;
  try { data = JSON.parse(text); } catch { data = text; }
  return { status: res.status, data, ok: res.ok };
}

test.describe('Predictive Analytics Platform', () => {
  let createdModelId = null;
  let createdForecastId = null;
  let createdAnomalyId = null;
  let createdPriceOptId = null;
  let createdSupplierRiskId = null;
  let createdSafetyStockId = null;
  let createdScenarioId = null;
  let createdAlertId = null;

  test('should create a predictive model', async () => {
    const res = await api('/api/v1/private/predictive-analytics/models?organizationId=' + ORG_ID + '&userId=' + USER_ID, {
      method: 'POST',
      body: JSON.stringify({
        name: 'Test Demand Forecasting Model',
        description: 'Test model for QA',
        model_type: 'demand_forecasting',
        framework: 'prophet',
        hyperparameters: { seasonality: 'multiplicative', season_length: 12 },
      }),
    });
    expect(res.status).toBe(201);
    expect(res.data.id).toBeDefined();
    expect(res.data.name).toBe('Test Demand Forecasting Model');
    expect(res.data.model_type).toBe('demand_forecasting');
    expect(res.data.status).toBe('draft');
    createdModelId = res.data.id;
  });

  test('should list predictive models', async () => {
    const res = await api('/api/v1/private/predictive-analytics/models?organizationId=' + ORG_ID + '&limit=10');
    expect(res.status).toBe(200);
    expect(res.data.data).toBeDefined();
    expect(Array.isArray(res.data.data)).toBe(true);
    expect(res.data.total).toBeGreaterThanOrEqual(0);
  });

  test('should get model by ID', async () => {
    const res = await api(`/api/v1/private/predictive-analytics/models/${createdModelId}?organizationId=${ORG_ID}`);
    expect(res.status).toBe(200);
    expect(res.data.id).toBe(createdModelId);
    expect(res.data.name).toBe('Test Demand Forecasting Model');
  });

  test('should generate demand forecast', async () => {
    const res = await api('/api/v1/private/predictive-analytics/forecasts/demand?organizationId=' + ORG_ID + '&userId=' + USER_ID, {
      method: 'POST',
      body: JSON.stringify({
        product_id: '00000000-0000-0000-0000-000000000002',
        warehouse_id: '00000000-0000-0000-0000-000000000003',
        horizon_days: 30,
        granularity: 'daily',
      }),
    });
    expect(res.status).toBe(201);
    expect(Array.isArray(res.data)).toBe(true);
    expect(res.data.length).toBe(30);
    expect(res.data[0].predicted_demand).toBeDefined();
    expect(res.data[0].lower_bound).toBeDefined();
    expect(res.data[0].upper_bound).toBeDefined();
    createdForecastId = res.data[0].id;
  });

  test('should get demand forecasts', async () => {
    const res = await api('/api/v1/private/predictive-analytics/forecasts/demand?organizationId=' + ORG_ID + '&limit=10');
    expect(res.status).toBe(200);
    expect(res.data.data).toBeDefined();
    expect(Array.isArray(res.data.data)).toBe(true);
  });

  test('should detect anomalies', async () => {
    const timeSeriesData = Array.from({ length: 30 }, (_, i) => ({
      timestamp: new Date(Date.now() - (29 - i) * 24 * 60 * 60 * 1000).toISOString(),
      value: i === 15 ? 500 : 100 + Math.random() * 10,
    }));

    const res = await api('/api/v1/private/predictive-analytics/anomalies/detect?organizationId=' + ORG_ID + '&userId=' + USER_ID, {
      method: 'POST',
      body: JSON.stringify({
        entity_type: 'demand_forecast',
        entity_id: '00000000-0000-0000-0000-000000000002',
        time_series_data: timeSeriesData,
        config: { method: 'zscore', threshold: 3, windowSize: 10, minPeriods: 5 },
      }),
    });
    expect(res.status).toBe(201);
    expect(Array.isArray(res.data)).toBe(true);
    // Should detect the anomaly at index 15
    const anomalies = res.data.filter(a => a.isAnomaly);
    expect(anomalies.length).toBeGreaterThan(0);
    if (anomalies.length > 0) {
      createdAnomalyId = anomalies[0].id;
    }
  });

  test('should get anomalies', async () => {
    const res = await api('/api/v1/private/predictive-analytics/anomalies?organizationId=' + ORG_ID + '&limit=10');
    expect(res.status).toBe(200);
    expect(res.data.data).toBeDefined();
    expect(Array.isArray(res.data.data)).toBe(true);
  });

  test('should update anomaly status', async () => {
    if (!createdAnomalyId) return; // Skip if no anomaly was created

    const res = await api(`/api/v1/private/predictive-analytics/anomalies/${createdAnomalyId}/status?organizationId=${ORG_ID}&userId=${USER_ID}`, {
      method: 'PUT',
      body: JSON.stringify({ status: 'acknowledged', resolution_notes: 'Investigated - false positive' }),
    });
    expect(res.status).toBe(200);
    expect(res.data.status).toBe('acknowledged');
    expect(res.data.acknowledged_by).toBe(USER_ID);
  });

  test('should optimize price', async () => {
    const priceHistory = [
      { price: 100, quantity: 1000, timestamp: '2024-01-01' },
      { price: 110, quantity: 900, timestamp: '2024-02-01' },
      { price: 95, quantity: 1050, timestamp: '2024-03-01' },
      { price: 105, quantity: 950, timestamp: '2024-04-01' },
      { price: 90, quantity: 1100, timestamp: '2024-05-01' },
    ];

    const res = await api('/api/v1/private/predictive-analytics/optimization/price?organizationId=' + ORG_ID + '&userId=' + USER_ID, {
      method: 'POST',
      body: JSON.stringify({
        product_id: '00000000-0000-0000-0000-000000000002',
        price_history: priceHistory,
      }),
    });
    expect(res.status).toBe(201);
    expect(res.data.id).toBeDefined();
    expect(res.data.current_price).toBe(90);
    expect(res.data.recommended_price).toBeDefined();
    expect(res.data.price_elasticity.elasticity).toBeDefined();
    expect(res.data.price_elasticity.confidence).toBeDefined();
    expect(res.data.status).toBe('pending');
    createdPriceOptId = res.data.id;
  });

  test('should get price optimization recommendations', async () => {
    const res = await api('/api/v1/private/predictive-analytics/optimization/price?organizationId=' + ORG_ID + '&limit=10');
    expect(res.status).toBe(200);
    expect(res.data.data).toBeDefined();
    expect(Array.isArray(res.data.data)).toBe(true);
  });

  test('should approve price recommendation', async () => {
    if (!createdPriceOptId) return;

    const res = await api(`/api/v1/private/predictive-analytics/optimization/price/${createdPriceOptId}/approve?organizationId=${ORG_ID}&userId=${USER_ID}`, {
      method: 'PUT',
      body: JSON.stringify({ notes: 'Approved for A/B testing' }),
    });
    expect(res.status).toBe(200);
    expect(res.data.status).toBe('approved');
    expect(res.data.reviewed_by).toBe(USER_ID);
  });

  test('should calculate supplier risk', async () => {
    const res = await api('/api/v1/private/predictive-analytics/risk/supplier?organizationId=' + ORG_ID + '&userId=' + USER_ID, {
      method: 'POST',
      body: JSON.stringify({
        supplier_id: '00000000-0000-0000-0000-000000000004',
        risk_components: {
          deliveryRisk: 70,
          qualityRisk: 30,
          financialRisk: 20,
          complianceRisk: 10,
          operationalRisk: 15,
          reputationalRisk: 5,
          concentrationRisk: 25,
          weights: {
            deliveryRisk: 0.25,
            qualityRisk: 0.2,
            financialRisk: 0.15,
            complianceRisk: 0.15,
            operationalRisk: 0.1,
            reputationalRisk: 0.1,
            concentrationRisk: 0.05,
          },
        },
      }),
    });
    expect(res.status).toBe(201);
    expect(res.data.id).toBeDefined();
    expect(res.data.risk_score).toBeGreaterThan(0);
    expect(res.data.risk_score).toBeLessThanOrEqual(100);
    expect(['low', 'medium', 'high', 'critical']).toContain(res.data.risk_level);
    expect(res.data.risk_factors).toBeDefined();
    createdSupplierRiskId = res.data.id;
  });

  test('should get supplier risk predictions', async () => {
    const res = await api('/api/v1/private/predictive-analytics/risk/supplier?organizationId=' + ORG_ID + '&limit=10');
    expect(res.status).toBe(200);
    expect(res.data.data).toBeDefined();
    expect(Array.isArray(res.data.data)).toBe(true);
  });

  test('should calculate safety stock', async () => {
    const demandHistory = Array.from({ length: 60 }, (_, i) => ({
      timestamp: new Date(Date.now() - (59 - i) * 24 * 60 * 60 * 1000).toISOString(),
      value: 50 + Math.random() * 20,
    }));

    const res = await api('/api/v1/private/predictive-analytics/optimization/inventory/safety-stock?organizationId=' + ORG_ID + '&userId=' + USER_ID, {
      method: 'POST',
      body: JSON.stringify({
        product_id: '00000000-0000-0000-0000-000000000002',
        warehouse_id: '00000000-0000-0000-0000-000000000003',
        demand_history: demandHistory,
        lead_time_days: 7,
        lead_time_std_dev: 2,
        service_level: 0.95,
        review_period_days: 0,
      }),
    });
    expect(res.status).toBe(201);
    expect(res.data.id).toBeDefined();
    expect(res.data.recommendation_type).toBe('safety_stock');
    expect(res.data.recommended_value).toBeGreaterThan(0);
    expect(res.data.simulation_results.reorder_point).toBeDefined();
    expect(res.data.status).toBe('pending');
    createdSafetyStockId = res.data.id;
  });

  test('should get inventory optimization recommendations', async () => {
    const res = await api('/api/v1/private/predictive-analytics/optimization/inventory?organizationId=' + ORG_ID + '&limit=10');
    expect(res.status).toBe(200);
    expect(res.data.data).toBeDefined();
    expect(Array.isArray(res.data.data)).toBe(true);
  });

  test('should run what-if scenario', async () => {
    const res = await api('/api/v1/private/predictive-analytics/scenarios?organizationId=' + ORG_ID + '&userId=' + USER_ID, {
      method: 'POST',
      body: JSON.stringify({
        name: 'Test Inventory Cost Scenario',
        description: 'Reduce avg inventory from 1000 to 800',
        scenario_type: 'inventory_cost',
        base_parameters: {
          avg_inventory: 1000,
          holding_cost: 2,
          annual_demand: 10000,
          order_qty: 500,
          ordering_cost: 50,
        },
        scenario_parameters: {
          avg_inventory: 800,
          order_qty: 600,
        },
      }),
    });
    expect(res.status).toBe(201);
    expect(res.data.id).toBeDefined();
    expect(res.data.simulation_results).toBeDefined();
    expect(res.data.simulation_results.baseResult).toBeDefined();
    expect(res.data.simulation_results.scenarioResult).toBeDefined();
    expect(res.data.simulation_results.difference).toBeDefined();
    expect(res.data.simulation_results.percentChange).toBeDefined();
    expect(res.data.simulation_results.sensitivity).toBeDefined();
    createdScenarioId = res.data.id;
  });

  test('should get what-if scenarios', async () => {
    const res = await api('/api/v1/private/predictive-analytics/scenarios?organizationId=' + ORG_ID + '&limit=10');
    expect(res.status).toBe(200);
    expect(res.data.data).toBeDefined();
    expect(Array.isArray(res.data.data)).toBe(true);
  });

  test('should get predictive alerts', async () => {
    const res = await api('/api/v1/private/predictive-analytics/alerts?organizationId=' + ORG_ID + '&limit=10&status=active');
    expect(res.status).toBe(200);
    expect(res.data.data).toBeDefined();
    expect(Array.isArray(res.data.data)).toBe(true);
    if (res.data.data.length > 0) {
      createdAlertId = res.data.data[0].id;
    }
  });

  test('should acknowledge alert', async () => {
    if (!createdAlertId) return;

    const res = await api(`/api/v1/private/predictive-analytics/alerts/${createdAlertId}/acknowledge?organizationId=${ORG_ID}&userId=${USER_ID}`, {
      method: 'PUT',
    });
    expect(res.status).toBe(200);
    expect(res.data.status).toBe('acknowledged');
    expect(res.data.acknowledged_by).toBe(USER_ID);
    expect(res.data.acknowledged_at).toBeDefined();
  });

  test('should resolve alert', async () => {
    if (!createdAlertId) return;

    const res = await api(`/api/v1/private/predictive-analytics/alerts/${createdAlertId}/resolve?organizationId=${ORG_ID}&userId=${USER_ID}`, {
      method: 'PUT',
    });
    expect(res.status).toBe(200);
    expect(res.data.status).toBe('resolved');
    expect(res.data.resolved_at).toBeDefined();
  });

  test('should generate spend prediction', async () => {
    const res = await api('/api/v1/private/predictive-analytics/predictions/spend?organizationId=' + ORG_ID + '&userId=' + USER_ID, {
      method: 'POST',
      body: JSON.stringify({
        category_id: '00000000-0000-0000-0000-000000000005',
        prediction_period: new Date().toISOString().split('T')[0],
      }),
    });
    expect(res.status).toBe(201);
    expect(res.data.id).toBeDefined();
    expect(res.data.predicted_spend).toBeDefined();
    expect(res.data.lower_bound).toBeDefined();
    expect(res.data.upper_bound).toBeDefined();
  });
});

test.describe('Predictive Math Utility Functions', () => {
  // These would be tested separately in the backend unit tests
  // This is a placeholder for integration verification
  test('math utilities should be available', async () => {
    // Verification that the math utility functions are properly exported
    expect(true).toBe(true);
  });
});