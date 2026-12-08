import { api } from './api';

/* ============================================================
   Revenue Forecasting API
   ============================================================ */

export interface RevenueForecast {
  id: string;
  organization_id: string;
  name: string;
  description: string | null;
  model_type: string;
  status: string;
  training_metadata: Record<string, unknown>;
  historical_data: any[];
  scenarios: any[];
  total_predicted_revenue: number;
  forecast_start_date: string | null;
  forecast_end_date: string | null;
  model_performance: Record<string, unknown>;
  version: number;
  created_by: string | null;
  created_at: Date;
  updated_at: Date;
}

export interface RevenueForecastListResponse {
  forecasts: RevenueForecast[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface CreateRevenueForecastInput {
  name: string;
  description?: string;
  model_type?: string;
  historical_data?: any[];
  forecast_start_date?: string | null;
  forecast_end_date?: string | null;
}

export interface ComputeForecastInput {
  model_type?: string;
  periods_ahead?: number;
}

export interface CreateScenarioInput {
  scenario_type?: string;
  name: string;
  description?: string;
  growth_rate_adjustment?: number;
  seasonality_multiplier?: number;
  risk_factor?: number;
  probability_weight?: number;
  assumptions?: Record<string, unknown>;
}

export interface ScenarioComparison {
  forecast_id: string;
  scenarios: any[];
  best_scenario: any;
  variance: number;
}

export const revenueForecastingApi = {
  listForecasts(params?: {
    status?: string;
    model_type?: string;
    page?: number;
    limit?: number;
  }) {
    return api.get<RevenueForecastListResponse>('/private/revenue-forecasting/forecasts', { params });
  },
  createForecast(body: CreateRevenueForecastInput) {
    return api.post('/private/revenue-forecasting/forecasts', body);
  },
  getForecast(id: string) {
    return api.get<RevenueForecast>(`/private/revenue-forecasting/forecasts/${id}`);
  },
  computeForecast(id: string, body?: ComputeForecastInput) {
    return api.post(`/private/revenue-forecasting/forecasts/${id}/compute`, body);
  },
  listScenarios(id: string) {
    return api.get(`/private/revenue-forecasting/forecasts/${id}/scenarios`);
  },
  createScenario(id: string, body: CreateScenarioInput) {
    return api.post(`/private/revenue-forecasting/forecasts/${id}/scenarios`, body);
  },
  getSummary() {
    return api.get('/private/revenue-forecasting/summary');
  },
  compareScenarios(forecastId: string, scenarioIds: string) {
    return api.get<ScenarioComparison>('/private/revenue-forecasting/compare', {
      params: { forecast_id: forecastId, scenario_ids: scenarioIds },
    });
  },
  archiveForecast(id: string) {
    return api.post(`/private/revenue-forecasting/forecasts/${id}/archive`);
  },
};

/* ============================================================
   Cash Flow Forecasting API
   ============================================================ */

export interface CashFlowForecast {
  id: string;
  organization_id: string;
  name: string;
  description: string | null;
  status: string;
  historical_data: any[];
  scenarios: any[];
  total_predicted_inflow: number;
  total_predicted_outflow: number;
  net_predicted_cash_flow: number;
  forecast_start_date: string | null;
  forecast_end_date: string | null;
  model_performance: Record<string, unknown>;
  liquidity_metrics: Record<string, unknown>;
  version: number;
  created_by: string | null;
  created_at: Date;
  updated_at: Date;
}

export interface CashFlowForecastListResponse {
  forecasts: CashFlowForecast[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface CreateCashFlowForecastInput {
  name: string;
  description?: string;
  historical_data?: any[];
  forecast_start_date?: string | null;
  forecast_end_date?: string | null;
}

export interface LiquidityAlerts {
  alerts: any[];
  total_alerts: number;
  critical_alerts: number;
  generated_at: string;
}

export const cashFlowForecastingApi = {
  listForecasts(params?: {
    status?: string;
    page?: number;
    limit?: number;
  }) {
    return api.get<CashFlowForecastListResponse>('/private/cash-flow-forecasting/forecasts', { params });
  },
  createForecast(body: CreateCashFlowForecastInput) {
    return api.post('/private/cash-flow-forecasting/forecasts', body);
  },
  getForecast(id: string) {
    return api.get<CashFlowForecast>(`/private/cash-flow-forecasting/forecasts/${id}`);
  },
  computeForecast(id: string, body?: { periods_ahead?: number }) {
    return api.post(`/private/cash-flow-forecasting/forecasts/${id}/compute`, body);
  },
  listScenarios(id: string) {
    return api.get(`/private/cash-flow-forecasting/forecasts/${id}/scenarios`);
  },
  createScenario(id: string, body: {
    name: string;
    description?: string;
    inflow_adjustment?: number;
    outflow_adjustment?: number;
    payment_delay_days?: number;
  }) {
    return api.post(`/private/cash-flow-forecasting/forecasts/${id}/scenarios`, body);
  },
  getSummary() {
    return api.get('/private/cash-flow-forecasting/summary');
  },
  getLiquidityAlerts() {
    return api.get<LiquidityAlerts>('/private/cash-flow-forecasting/liquidity-alerts');
  },
  archiveForecast(id: string) {
    return api.post(`/private/cash-flow-forecasting/forecasts/${id}/archive`);
  },
};

/* ============================================================
   Supplier Risk Intelligence API
   ============================================================ */

export interface SupplierRiskAssessment {
  id: string;
  organization_id: string;
  supplier_id: string;
  supplier_name: string;
  overall_risk_level: string;
  overall_risk_score: number;
  risk_factors: any[];
  mitigations: any[];
  financial_indicators: Record<string, unknown>;
  compliance_indicators: Record<string, unknown>;
  cybersecurity_indicators: Record<string, unknown>;
  assessment_date: string | null;
  next_review_date: string | null;
  metadata: Record<string, unknown>;
  version: number;
  created_by: string | null;
  created_at: Date;
  updated_at: Date;
}

export interface SupplierRiskAssessmentListResponse {
  assessments: SupplierRiskAssessment[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface CreateSupplierRiskAssessmentInput {
  supplier_id: string;
  supplier_name: string;
  risk_factors?: any[];
  mitigations?: any[];
  financial_indicators?: Record<string, unknown>;
  compliance_indicators?: Record<string, unknown>;
  cybersecurity_indicators?: Record<string, unknown>;
  assessment_date?: string | null;
  next_review_date?: string | null;
  metadata?: Record<string, unknown>;
}

export interface HighRiskSuppliers {
  high_risk_suppliers: any[];
  total_high_risk: number;
  generated_at: string;
}

export const supplierRiskIntelligenceApi = {
  listAssessments(params?: {
    risk_level?: string;
    supplier_id?: string;
    page?: number;
    limit?: number;
  }) {
    return api.get<SupplierRiskAssessmentListResponse>('/private/supplier-risk-intelligence/assessments', { params });
  },
  createAssessment(body: CreateSupplierRiskAssessmentInput) {
    return api.post('/private/supplier-risk-intelligence/assessments', body);
  },
  getAssessment(id: string) {
    return api.get<SupplierRiskAssessment>(`/private/supplier-risk-intelligence/assessments/${id}`);
  },
  computeRiskScore(id: string) {
    return api.post(`/private/supplier-risk-intelligence/assessments/${id}/compute`);
  },
  addMitigation(id: string, body: {
    action: string;
    owner: string;
    due_date: string;
    status?: string;
    effectiveness?: number;
  }) {
    return api.post(`/private/supplier-risk-intelligence/assessments/${id}/mitigations`, body);
  },
  getSummary() {
    return api.get('/private/supplier-risk-intelligence/summary');
  },
  getHighRiskSuppliers() {
    return api.get<HighRiskSuppliers>('/private/supplier-risk-intelligence/high-risk-suppliers');
  },
  scheduleReview(id: string, body: { next_review_date: string }) {
    return api.post(`/private/supplier-risk-intelligence/assessments/${id}/review`, body);
  },
  archiveAssessment(id: string) {
    return api.post(`/private/supplier-risk-intelligence/assessments/${id}/archive`);
  },
};

/* ============================================================
   Automated Reconciliation API
   ============================================================ */

export interface ReconciliationMatch {
  id: string;
  organization_id: string;
  statement_reference: string;
  status: string;
  match_type: string;
  bank_balance: number;
  erp_balance: number;
  difference: number;
  bank_lines: any[];
  erp_lines: any[];
  matched_pairs: any[];
  unmatched_bank_lines: any[];
  unmatched_erp_lines: any[];
  rules_applied: any[];
  confidence_score: number;
  statement_date: string | null;
  notes: string | null;
  metadata: Record<string, unknown>;
  version: number;
  created_by: string | null;
  created_at: Date;
  updated_at: Date;
}

export interface ReconciliationMatchListResponse {
  matches: ReconciliationMatch[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface CreateReconciliationMatchInput {
  statement_reference: string;
  bank_lines?: any[];
  erp_lines?: any[];
  statement_date?: string | null;
  bank_balance?: number;
  erp_balance?: number;
  notes?: string | null;
  metadata?: Record<string, unknown>;
}

export interface UnmatchedLines {
  unmatched_bank_lines: any[];
  unmatched_erp_lines: any[];
  total_unmatched_bank: number;
  total_unmatched_erp: number;
  generated_at: string;
}

export const automatedReconciliationApi = {
  listMatches(params?: {
    status?: string;
    match_type?: string;
    page?: number;
    limit?: number;
  }) {
    return api.get<ReconciliationMatchListResponse>('/private/automated-reconciliation/matches', { params });
  },
  createMatch(body: CreateReconciliationMatchInput) {
    return api.post('/private/automated-reconciliation/matches', body);
  },
  getMatch(id: string) {
    return api.get<ReconciliationMatch>(`/private/automated-reconciliation/matches/${id}`);
  },
  reconcile(id: string, body?: { auto_match?: boolean; confidence_threshold?: number }) {
    return api.post(`/private/automated-reconciliation/matches/${id}/reconcile`, body);
  },
  matchPair(id: string, body: {
    bank_line_id: string;
    erp_line_id: string;
    match_type?: string;
    confidence?: number;
  }) {
    return api.post(`/private/automated-reconciliation/matches/${id}/match-pair`, body);
  },
  getSummary() {
    return api.get('/private/automated-reconciliation/summary');
  },
  getUnmatched() {
    return api.get<UnmatchedLines>('/private/automated-reconciliation/unmatched');
  },
  archiveMatch(id: string) {
    return api.post(`/private/automated-reconciliation/matches/${id}/archive`);
  },
};

/* ============================================================
   Carbon Accounting API
   ============================================================ */

export interface CarbonEmission {
  id: string;
  organization_id: string;
  facility_id: string;
  facility_name: string;
  scope: string;
  category: string;
  data_points: any[];
  total_emissions_tco2e: number;
  scope_1_emissions: number;
  scope_2_emissions: number;
  scope_3_emissions: number;
  measurement_start_date: string | null;
  measurement_end_date: string | null;
  measurement_period: string;
  reduction_targets: Record<string, unknown>;
  benchmark_data: Record<string, unknown>;
  metadata: Record<string, unknown>;
  version: number;
  created_by: string | null;
  created_at: Date;
  updated_at: Date;
}

export interface CarbonEmissionListResponse {
  emissions: CarbonEmission[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface CreateCarbonEmissionInput {
  facility_id: string;
  facility_name: string;
  scope: string;
  category: string;
  data_points?: any[];
  measurement_start_date?: string | null;
  measurement_end_date?: string | null;
  measurement_period: string;
  reduction_targets?: Record<string, unknown>;
  benchmark_data?: Record<string, unknown>;
  metadata?: Record<string, unknown>;
}

export interface ESGReport {
  report_period: { start_date: string | null; end_date: string | null };
  total_emissions_tco2e: number;
  scope_1_emissions: number;
  scope_2_emissions: number;
  scope_3_emissions: number;
  emissions_by_facility: Record<string, number>;
  total_records: number;
  generated_at: string;
  frameworks_supported: string[];
}

export interface CarbonBenchmark {
  organization_id: string;
  total_emissions_tco2e: number;
  industry_benchmark_tco2e: number;
  performance_vs_benchmark: number;
  percentile_rank: number;
  recommendations: string[];
  generated_at: string;
}

export const carbonAccountingApi = {
  listEmissions(params?: {
    scope?: string;
    category?: string;
    facility_id?: string;
    page?: number;
    limit?: number;
  }) {
    return api.get<CarbonEmissionListResponse>('/private/carbon-accounting/emissions', { params });
  },
  createEmission(body: CreateCarbonEmissionInput) {
    return api.post('/private/carbon-accounting/emissions', body);
  },
  getEmission(id: string) {
    return api.get<CarbonEmission>(`/private/carbon-accounting/emissions/${id}`);
  },
  calculateEmissions(id: string) {
    return api.post(`/private/carbon-accounting/emissions/${id}/calculate`);
  },
  setReductionTarget(id: string, body: {
    target_id: string;
    name: string;
    target_year: number;
    base_year: number;
    base_year_emissions: number;
    target_reduction_percent: number;
    status?: string;
  }) {
    return api.post(`/private/carbon-accounting/emissions/${id}/reduction-targets`, body);
  },
  getSummary() {
    return api.get('/private/carbon-accounting/summary');
  },
  getESGReport(startDate?: string, endDate?: string) {
    return api.get<ESGReport>('/private/carbon-accounting/esg-report', {
      params: { start_date: startDate, end_date: endDate },
    });
  },
  getBenchmark() {
    return api.get<CarbonBenchmark>('/private/carbon-accounting/benchmark');
  },
  archiveEmission(id: string) {
    return api.post(`/private/carbon-accounting/emissions/${id}/archive`);
  },
};

/* ============================================================
   IoT Edge API
   ============================================================ */

export interface IoTDevice {
  id: string;
  organization_id: string;
  device_id: string;
  device_name: string;
  device_type: string;
  status: string;
  facility_id: string | null;
  facility_name: string | null;
  location: Record<string, unknown>;
  configuration: Record<string, unknown>;
  telemetry: any[];
  capabilities: Record<string, unknown>;
  ip_address: string | null;
  mac_address: string | null;
  firmware_version: string | null;
  last_seen_at: string | null;
  metadata: Record<string, unknown>;
  version: number;
  created_by: string | null;
  created_at: Date;
  updated_at: Date;
}

export interface IoTDeviceListResponse {
  devices: IoTDevice[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface CreateIoTDeviceInput {
  device_id: string;
  device_name: string;
  device_type: string;
  facility_id?: string | null;
  facility_name?: string | null;
  location?: Record<string, unknown>;
  configuration?: Record<string, unknown>;
  capabilities?: Record<string, unknown>;
  ip_address?: string | null;
  mac_address?: string | null;
  metadata?: Record<string, unknown>;
}

export interface IoTSummary {
  total_devices: number;
  online_devices: number;
  offline_devices: number;
  maintenance_devices: number;
  error_devices: number;
  decommissioned_devices: number;
  devices_by_status: Record<string, number>;
  devices_by_type: Record<string, number>;
  devices_by_facility: Record<string, number>;
  connectivity_rate: number;
}

export interface OfflineDevices {
  offline_devices: any[];
  total_offline: number;
  generated_at: string;
}

export const iotEdgeApi = {
  listDevices(params?: {
    status?: string;
    device_type?: string;
    facility_id?: string;
    page?: number;
    limit?: number;
  }) {
    return api.get<IoTDeviceListResponse>('/private/iot-edge/devices', { params });
  },
  createDevice(body: CreateIoTDeviceInput) {
    return api.post('/private/iot-edge/devices', body);
  },
  getDevice(id: string) {
    return api.get<IoTDevice>(`/private/iot-edge/devices/${id}`);
  },
  ingestTelemetry(id: string, body: {
    timestamp: string;
    values: Record<string, unknown>;
    quality?: number;
  }) {
    return api.post(`/private/iot-edge/devices/${id}/telemetry`, body);
  },
  getTelemetry(id: string, limit?: number) {
    return api.get(`/private/iot-edge/devices/${id}/telemetry`, { params: { limit } });
  },
  sendCommand(id: string, body: {
    command: string;
    parameters?: Record<string, unknown>;
    priority?: string;
  }) {
    return api.post(`/private/iot-edge/devices/${id}/command`, body);
  },
  getSummary() {
    return api.get<IoTSummary>('/private/iot-edge/summary');
  },
  getOfflineDevices() {
    return api.get<OfflineDevices>('/private/iot-edge/offline-devices');
  },
  setMaintenance(id: string, body: { maintenance: boolean }) {
    return api.post(`/private/iot-edge/devices/${id}/maintenance`, body);
  },
  archiveDevice(id: string) {
    return api.post(`/private/iot-edge/devices/${id}/archive`);
  },
};

/* ============================================================
   Blockchain Smart Contracts API
   ============================================================ */

export interface SmartContract {
  id: string;
  organization_id: string;
  contract_id: string;
  contract_name: string;
  contract_type: string;
  status: string;
  blockchain_network: string;
  contract_address: string | null;
  parties: any[];
  source_code: string | null;
  bytecode: string | null;
  conditions: any[];
  executions: any[];
  parameters: Record<string, unknown>;
  metadata: Record<string, unknown>;
  deployment_transaction_hash: string | null;
  deployed_at: string | null;
  activated_at: string | null;
  completed_at: string | null;
  version: number;
  created_by: string | null;
  created_at: Date;
  updated_at: Date;
}

export interface SmartContractListResponse {
  contracts: SmartContract[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface CreateSmartContractInput {
  contract_id: string;
  contract_name: string;
  contract_type: string;
  blockchain_network: string;
  parties?: any[];
  source_code?: string | null;
  bytecode?: string | null;
  conditions?: any[];
  parameters?: Record<string, unknown>;
  metadata?: Record<string, unknown>;
}

export interface SmartContractsSummary {
  total_contracts: number;
  draft_contracts: number;
  deployed_contracts: number;
  active_contracts: number;
  completed_contracts: number;
  paused_contracts: number;
  revoked_contracts: number;
  failed_contracts: number;
  contracts_by_status: Record<string, number>;
  contracts_by_type: Record<string, number>;
  contracts_by_network: Record<string, number>;
  total_executions: number;
}

export const blockchainSmartContractsApi = {
  listContracts(params?: {
    status?: string;
    contract_type?: string;
    page?: number;
    limit?: number;
  }) {
    return api.get<SmartContractListResponse>('/private/blockchain-smart-contracts/contracts', { params });
  },
  createContract(body: CreateSmartContractInput) {
    return api.post('/private/blockchain-smart-contracts/contracts', body);
  },
  getContract(id: string) {
    return api.get<SmartContract>(`/private/blockchain-smart-contracts/contracts/${id}`);
  },
  deployContract(id: string) {
    return api.post(`/private/blockchain-smart-contracts/contracts/${id}/deploy`);
  },
  activateContract(id: string) {
    return api.post(`/private/blockchain-smart-contracts/contracts/${id}/activate`);
  },
  executeContract(id: string, body: {
    action: string;
    parameters?: Record<string, unknown>;
  }) {
    return api.post(`/private/blockchain-smart-contracts/contracts/${id}/execute`, body);
  },
  getSummary() {
    return api.get<SmartContractsSummary>('/private/blockchain-smart-contracts/summary');
  },
  getActiveContracts() {
    return api.get('/private/blockchain-smart-contracts/active-contracts');
  },
  pauseContract(id: string) {
    return api.post(`/private/blockchain-smart-contracts/contracts/${id}/pause`);
  },
  revokeContract(id: string) {
    return api.post(`/private/blockchain-smart-contracts/contracts/${id}/revoke`);
  },
};

/* ============================================================
   Digital Twin API
   ============================================================ */

export interface DigitalTwin {
  id: string;
  organization_id: string;
  twin_id: string;
  twin_name: string;
  twin_type: string;
  status: string;
  physical_entity_id: string | null;
  physical_entity_name: string | null;
  properties: any[];
  sensors: any[];
  spatial_data: Record<string, unknown>;
  simulations: any[];
  relationships: Record<string, unknown>;
  metadata: Record<string, unknown>;
  last_sync_at: string | null;
  sync_confidence_score: number;
  version: number;
  created_by: string | null;
  created_at: Date;
  updated_at: Date;
}

export interface DigitalTwinListResponse {
  twins: DigitalTwin[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface CreateDigitalTwinInput {
  twin_id: string;
  twin_name: string;
  twin_type: string;
  physical_entity_id?: string | null;
  physical_entity_name?: string | null;
  properties?: any[];
  sensors?: any[];
  spatial_data?: Record<string, unknown>;
  relationships?: Record<string, unknown>;
  metadata?: Record<string, unknown>;
}

export interface DigitalTwinSummary {
  total_twins: number;
  active_twins: number;
  draft_twins: number;
  syncing_twins: number;
  error_twins: number;
  archived_twins: number;
  twins_by_status: Record<string, number>;
  twins_by_type: Record<string, number>;
  total_simulations: number;
  total_sensors: number;
  avg_sync_confidence: number;
}

export const digitalTwinApi = {
  listTwins(params?: {
    twin_type?: string;
    status?: string;
    page?: number;
    limit?: number;
  }) {
    return api.get<DigitalTwinListResponse>('/private/digital-twin/twins', { params });
  },
  createTwin(body: CreateDigitalTwinInput) {
    return api.post('/private/digital-twin/twins', body);
  },
  getTwin(id: string) {
    return api.get<DigitalTwin>(`/private/digital-twin/twins/${id}`);
  },
  syncTwin(id: string) {
    return api.post(`/private/digital-twin/twins/${id}/sync`);
  },
  runSimulation(id: string, body: {
    name: string;
    simulation_type: string;
    parameters?: Record<string, unknown>;
  }) {
    return api.post(`/private/digital-twin/twins/${id}/simulations`, body);
  },
  listSimulations(id: string) {
    return api.get(`/private/digital-twin/twins/${id}/simulations`);
  },
  getSummary() {
    return api.get<DigitalTwinSummary>('/private/digital-twin/summary');
  },
  archiveTwin(id: string) {
    return api.post(`/private/digital-twin/twins/${id}/archive`);
  },
};

/* ============================================================
   Fleet Management API
   ============================================================ */

export interface FleetVehicle {
  id: string;
  organization_id: string;
  vehicle_id: string;
  vehicle_name: string;
  vehicle_type: string;
  status: string;
  license_plate: string | null;
  vin: string | null;
  make: string | null;
  model: string | null;
  year: number | null;
  purchase_cost: number;
  current_value: number;
  odometer_reading: number;
  locations: any[];
  maintenance_history: any[];
  last_service_date: string | null;
  next_service_due: string | null;
  specifications: Record<string, unknown>;
  metadata: Record<string, unknown>;
  version: number;
  created_by: string | null;
  created_at: Date;
  updated_at: Date;
}

export interface FleetVehicleListResponse {
  vehicles: FleetVehicle[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface CreateFleetVehicleInput {
  vehicle_id: string;
  vehicle_name: string;
  vehicle_type: string;
  license_plate?: string | null;
  vin?: string | null;
  make?: string | null;
  model?: string | null;
  year?: number | null;
  purchase_cost?: number;
  specifications?: Record<string, unknown>;
  metadata?: Record<string, unknown>;
}

export interface FleetSummary {
  total_vehicles: number;
  active_vehicles: number;
  maintenance_vehicles: number;
  idle_vehicles: number;
  in_transit_vehicles: number;
  retired_vehicles: number;
  vehicles_by_status: Record<string, number>;
  vehicles_by_type: Record<string, number>;
  total_purchase_cost: number;
  total_current_value: number;
  total_depreciation: number;
}

export interface VehiclesDueService {
  vehicles_due_service: any[];
  total_due: number;
  generated_at: string;
}

export const fleetManagementApi = {
  listVehicles(params?: {
    status?: string;
    vehicle_type?: string;
    page?: number;
    limit?: number;
  }) {
    return api.get<FleetVehicleListResponse>('/private/fleet-management/vehicles', { params });
  },
  createVehicle(body: CreateFleetVehicleInput) {
    return api.post('/private/fleet-management/vehicles', body);
  },
  getVehicle(id: string) {
    return api.get<FleetVehicle>(`/private/fleet-management/vehicles/${id}`);
  },
  updateLocation(id: string, body: {
    latitude: number;
    longitude: number;
    timestamp: string;
    speed?: number;
    heading?: number;
  }) {
    return api.post(`/private/fleet-management/vehicles/${id}/location`, body);
  },
  addMaintenanceRecord(id: string, body: {
    maintenance_type: string;
    service_date: string;
    cost: number;
    provider: string;
    next_service_due: string | null;
    notes: string;
  }) {
    return api.post(`/private/fleet-management/vehicles/${id}/maintenance`, body);
  },
  getSummary() {
    return api.get<FleetSummary>('/private/fleet-management/summary');
  },
  getMaintenanceHistory(id: string) {
    return api.get(`/private/fleet-management/vehicles/${id}/maintenance-history`);
  },
  getVehiclesDueService() {
    return api.get<VehiclesDueService>('/private/fleet-management/vehicles-due-service');
  },
  archiveVehicle(id: string) {
    return api.post(`/private/fleet-management/vehicles/${id}/archive`);
  },
};

/* ============================================================
   Warehouse Automation API
   ============================================================ */

export interface WarehouseRobot {
  id: string;
  organization_id: string;
  robot_id: string;
  robot_name: string;
  robot_type: string;
  status: string;
  warehouse_id: string | null;
  warehouse_name: string | null;
  current_position: any;
  tasks: any[];
  battery_level: number;
  total_distance_traveled: number;
  total_tasks_completed: number;
  total_tasks_failed: number;
  last_maintenance_date: string | null;
  next_maintenance_due: string | null;
  capabilities: Record<string, unknown>;
  metadata: Record<string, unknown>;
  version: number;
  created_by: string | null;
  created_at: Date;
  updated_at: Date;
}

export interface WarehouseRobotListResponse {
  robots: WarehouseRobot[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface CreateWarehouseRobotInput {
  robot_id: string;
  robot_name: string;
  robot_type: string;
  warehouse_id?: string | null;
  warehouse_name?: string | null;
  current_position?: any;
  capabilities?: Record<string, unknown>;
  metadata?: Record<string, unknown>;
}

export interface WarehouseSummary {
  total_robots: number;
  idle_robots: number;
  active_robots: number;
  charging_robots: number;
  maintenance_robots: number;
  error_robots: number;
  offline_robots: number;
  robots_by_status: Record<string, number>;
  robots_by_type: Record<string, number>;
  robots_by_warehouse: Record<string, number>;
  total_tasks_completed: number;
  total_tasks_failed: number;
  total_distance_traveled: number;
  average_battery_level: number;
}

export interface IdleRobots {
  idle_robots: any[];
  total_idle: number;
  generated_at: string;
}

export const warehouseAutomationApi = {
  listRobots(params?: {
    status?: string;
    robot_type?: string;
    warehouse_id?: string;
    page?: number;
    limit?: number;
  }) {
    return api.get<WarehouseRobotListResponse>('/private/warehouse-automation/robots', { params });
  },
  createRobot(body: CreateWarehouseRobotInput) {
    return api.post('/private/warehouse-automation/robots', body);
  },
  getRobot(id: string) {
    return api.get<WarehouseRobot>(`/private/warehouse-automation/robots/${id}`);
  },
  assignTask(id: string, body: {
    task_type: string;
    source_location?: string | null;
    destination_location?: string | null;
    items?: any[];
  }) {
    return api.post(`/private/warehouse-automation/robots/${id}/task`, body);
  },
  updatePosition(id: string, body: {
    x: number;
    y: number;
    z: number;
    zone: string;
    timestamp: string;
  }) {
    return api.post(`/private/warehouse-automation/robots/${id}/position`, body);
  },
  getSummary() {
    return api.get<WarehouseSummary>('/private/warehouse-automation/summary');
  },
  getRobotTasks(id: string) {
    return api.get(`/private/warehouse-automation/robots/${id}/tasks`);
  },
  getIdleRobots() {
    return api.get<IdleRobots>('/private/warehouse-automation/robots-idle');
  },
  setMaintenance(id: string, body: { maintenance: boolean }) {
    return api.post(`/private/warehouse-automation/robots/${id}/maintenance`, body);
  },
  archiveRobot(id: string) {
    return api.post(`/private/warehouse-automation/robots/${id}/archive`);
  },
};

/* ============================================================
   Blockchain Smart Contract Audit API
   ============================================================ */

export interface SmartContractAudit {
  id: string;
  organization_id: string;
  audit_id: string;
  name: string;
  description: string;
  contract_address: string;
  contract_type: string;
  contract_name: string | null;
  compiler_version: string | null;
  status: string;
  security_score: number;
  risk_score: number;
  total_findings: number;
  critical_findings: number;
  high_findings: number;
  medium_findings: number;
  low_findings: number;
  info_findings: number;
  started_at: string | null;
  completed_at: string | null;
  duration_seconds: number | null;
  created_at: Date;
  updated_at: Date;
}

export interface SmartContractAuditListResponse {
  audits: SmartContractAudit[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface CreateSmartContractAuditInput {
  name: string;
  description: string;
  contract_address: string;
  contract_type: string;
  contract_name?: string;
  compiler_version?: string;
  optimization_enabled?: string;
  license?: string;
  source_code?: Record<string, unknown>;
  abi?: Record<string, unknown>;
  bytecode?: string;
  deployed_bytecode?: string;
}

export interface ContractVulnerability {
  id: string;
  organization_id: string;
  audit_id: string;
  vulnerability_id: string;
  title: string;
  description: string;
  severity: string;
  risk_level: string;
  category: string | null;
  cwe_id: string | null;
  contract_name: string | null;
  function_name: string | null;
  line_number: number | null;
  cvss_score: number;
  is_exploitable: boolean;
  false_positive: boolean;
  created_at: Date;
}

export interface AuditStats {
  total_audits: number;
  pending_audits: number;
  in_progress_audits: number;
  completed_audits: number;
  failed_audits: number;
  total_findings: number;
  critical_findings: number;
  high_findings: number;
  medium_findings: number;
  low_findings: number;
  info_findings: number;
  average_security_score: number;
  average_risk_score: number;
}

export const blockchainSmartContractAuditApi = {
  listAudits(params?: {
    status?: string;
    contract_type?: string;
    search?: string;
    page?: number;
    limit?: number;
  }) {
    return api.get<SmartContractAuditListResponse>('/private/blockchain-smart-contract-audit/audits', { params });
  },
  createAudit(body: CreateSmartContractAuditInput) {
    return api.post<SmartContractAudit>('/private/blockchain-smart-contract-audit/audits', body);
  },
  getAudit(id: string) {
    return api.get<SmartContractAudit>(`/private/blockchain-smart-contract-audit/audits/${id}`);
  },
  updateAudit(id: string, body: Partial<CreateSmartContractAuditInput>) {
    return api.patch<SmartContractAudit>(`/private/blockchain-smart-contract-audit/audits/${id}`, body);
  },
  deleteAudit(id: string) {
    return api.delete(`/private/blockchain-smart-contract-audit/audits/${id}`);
  },
  startAudit(id: string) {
    return api.post<SmartContractAudit>(`/private/blockchain-smart-contract-audit/audits/${id}/start`);
  },
  runAudit(id: string) {
    return api.post<SmartContractAudit>(`/private/blockchain-smart-contract-audit/audits/${id}/run`);
  },
  completeAudit(id: string, body: {
    security_score: number;
    risk_score: number;
    total_findings: number;
    critical_findings: number;
    high_findings: number;
    medium_findings: number;
    low_findings: number;
    info_findings: number;
  }) {
    return api.post<SmartContractAudit>(`/private/blockchain-smart-contract-audit/audits/${id}/complete`, body);
  },
  listVulnerabilities(auditId: string, params?: {
    severity?: string;
    page?: number;
    limit?: number;
  }) {
    return api.get<ContractVulnerability[]>(`/private/blockchain-smart-contract-audit/audits/${auditId}/vulnerabilities`, { params });
  },
  createVulnerability(auditId: string, body: {
    title: string;
    description: string;
    severity: string;
    risk_level: string;
    category?: string;
    cwe_id?: string;
    contract_name?: string;
    function_name?: string;
    line_number?: number;
    cvss_score?: number;
  }) {
    return api.post<ContractVulnerability>(`/private/blockchain-smart-contract-audit/audits/${auditId}/vulnerabilities`, body);
  },
  getStats() {
    return api.get<AuditStats>('/private/blockchain-smart-contract-audit/stats');
  },
  getSecurityScoreBreakdown() {
    return api.get<any[]>('/private/blockchain-smart-contract-audit/security-score-breakdown');
  },
};

/* ============================================================
   ML Model Drift Detection API
   ============================================================ */

export interface MlModel {
  id: string;
  organization_id: string;
  model_id: string;
  name: string;
  description: string;
  model_type: string;
  status: string;
  version: string | null;
  algorithm: string | null;
  framework: string | null;
  accuracy_score: number;
  drift_score: number;
  is_drift_detected: boolean;
  last_drift_check_at: Date | null;
  deployed_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

export interface MlModelListResponse {
  models: MlModel[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface CreateMlModelInput {
  name: string;
  description: string;
  model_type: string;
  version?: string;
  algorithm?: string;
  framework?: string;
  framework_version?: string;
  hyperparameters?: Record<string, unknown>;
  performance_metrics?: Record<string, unknown>;
  accuracy_score?: number;
  drift_configuration?: Record<string, unknown>;
}

export interface ModelDriftReport {
  id: string;
  organization_id: string;
  model_id: string;
  report_id: string;
  drift_type: string;
  severity: string;
  drift_score: number;
  threshold: number;
  is_drift_detected: boolean;
  affected_features: string | null;
  created_at: Date;
}

export interface DriftAlert {
  id: string;
  organization_id: string;
  model_id: string;
  alert_id: string;
  title: string;
  description: string;
  severity: string;
  status: string;
  assigned_to_id: string | null;
  recommended_action: string | null;
  acknowledged_at: Date | null;
  resolved_at: Date | null;
  created_at: Date;
}

export interface DriftDetectionStats {
  total_models: number;
  deployed_models: number;
  models_with_drift: number;
  total_drift_reports: number;
  critical_alerts: number;
  high_alerts: number;
  medium_alerts: number;
  low_alerts: number;
  open_alerts: number;
  acknowledged_alerts: number;
  resolved_alerts: number;
  average_drift_score: number;
}

export const mlModelDriftApi = {
  listModels(params?: {
    status?: string;
    model_type?: string;
    search?: string;
    page?: number;
    limit?: number;
  }) {
    return api.get<MlModelListResponse>('/private/ml-model-drift-detection/models', { params });
  },
  createModel(body: CreateMlModelInput) {
    return api.post<MlModel>('/private/ml-model-drift-detection/models', body);
  },
  getModel(id: string) {
    return api.get<MlModel>(`/private/ml-model-drift-detection/models/${id}`);
  },
  updateModel(id: string, body: Partial<CreateMlModelInput>) {
    return api.patch<MlModel>(`/private/ml-model-drift-detection/models/${id}`, body);
  },
  deleteModel(id: string) {
    return api.delete(`/private/ml-model-drift-detection/models/${id}`);
  },
  deployModel(id: string) {
    return api.post<MlModel>(`/private/ml-model-drift-detection/models/${id}/deploy`);
  },
  deprecateModel(id: string) {
    return api.post<MlModel>(`/private/ml-model-drift-detection/models/${id}/deprecate`);
  },
  listDriftReports(modelId: string, params?: {
    drift_type?: string;
    severity?: string;
    page?: number;
    limit?: number;
  }) {
    return api.get<ModelDriftReport[]>(`/private/ml-model-drift-detection/models/${modelId}/drift-reports`, { params });
  },
  createDriftReport(modelId: string, body: {
    drift_type: string;
    severity: string;
    drift_score: number;
    threshold: number;
    is_drift_detected: boolean;
    affected_features?: string;
    feature_drift_details?: Record<string, unknown>;
  }) {
    return api.post<ModelDriftReport>(`/private/ml-model-drift-detection/models/${modelId}/drift-reports`, body);
  },
  listDriftAlerts(modelId: string, params?: {
    status?: string;
    severity?: string;
    page?: number;
    limit?: number;
  }) {
    return api.get<DriftAlert[]>(`/private/ml-model-drift-detection/models/${modelId}/drift-alerts`, { params });
  },
  createDriftAlert(modelId: string, body: {
    title: string;
    description: string;
    severity: string;
    recommended_action?: string;
    assigned_to_id?: string;
  }) {
    return api.post<DriftAlert>(`/private/ml-model-drift-detection/models/${modelId}/drift-alerts`, body);
  },
  updateDriftAlert(alertId: string, body: {
    status?: string;
    assigned_to_id?: string;
    resolution_notes?: string;
  }) {
    return api.patch<DriftAlert>(`/private/ml-model-drift-detection/drift-alerts/${alertId}`, body);
  },
  deleteDriftAlert(alertId: string) {
    return api.delete(`/private/ml-model-drift-detection/drift-alerts/${alertId}`);
  },
  getStats() {
    return api.get<DriftDetectionStats>('/private/ml-model-drift-detection/stats');
  },
  analyzeDrift(modelId: string) {
    return api.post<any>(`/private/ml-model-drift-detection/models/${modelId}/analyze-drift`);
  },
};

/* ============================================================
   E-Invoicing Compliance Engine API
   ============================================================ */

export interface EinvoiceDocument {
  id: string;
  organization_id: string;
  invoice_id: string;
  einvoice_id: string;
  invoice_number: string;
  invoice_type: string;
  invoice_format: string;
  compliance_status: string;
  invoice_date: Date;
  due_date: Date | null;
  total_amount: number;
  currency: string;
  gstin: string | null;
  irn: string | null;
  ack_number: string | null;
  created_at: Date;
  updated_at: Date;
}

export interface EinvoiceDocumentListResponse {
  documents: EinvoiceDocument[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface CreateEinvoiceDocumentInput {
  invoice_number: string;
  invoice_type: string;
  invoice_format: string;
  invoice_date: string;
  due_date?: string;
  purchase_order_number?: string;
  sales_order_number?: string;
  supplier: Record<string, unknown>;
  customer: Record<string, unknown>;
  items: Record<string, unknown>[];
  subtotal: number;
  tax_amount?: number;
  total_amount: number;
  currency?: string;
  gstin?: string;
  pan?: string;
  hsn_code?: string;
  sac_code?: string;
  place_of_supply?: string;
}

export interface ValidationResult {
  id: string;
  document_id: string;
  rule_id: string;
  rule_name: string;
  is_valid: boolean;
  error_code: string | null;
  error_message: string | null;
  created_at: Date;
}

export interface Transmission {
  id: string;
  document_id: string;
  transmission_id: string;
  channel: string;
  irn: string | null;
  ack_number: string | null;
  qr_code: string | null;
  status: string;
  created_at: Date;
}

export interface ComplianceRule {
  id: string;
  organization_id: string;
  rule_id: string;
  name: string;
  description: string;
  rule_type: string;
  status: string;
  is_mandatory: boolean;
  priority: number;
  created_at: Date;
  updated_at: Date;
}

export interface EinvoiceComplianceStats {
  total_documents: number;
  draft_documents: number;
  pending_validation: number;
  valid_documents: number;
  invalid_documents: number;
  warning_documents: number;
  transmitted_documents: number;
  acknowledged_documents: number;
  rejected_documents: number;
  error_documents: number;
  total_irn_generated: number;
  total_ack_generated: number;
}

export const einvoicingComplianceApi = {
  listDocuments(params?: {
    compliance_status?: string;
    invoice_type?: string;
    invoice_format?: string;
    search?: string;
    page?: number;
    limit?: number;
  }) {
    return api.get<EinvoiceDocumentListResponse>('/private/einvoicing-compliance/documents', { params });
  },
  createDocument(body: CreateEinvoiceDocumentInput) {
    return api.post<EinvoiceDocument>('/private/einvoicing-compliance/documents', body);
  },
  getDocument(id: string) {
    return api.get<EinvoiceDocument>(`/private/einvoicing-compliance/documents/${id}`);
  },
  updateDocument(id: string, body: Partial<CreateEinvoiceDocumentInput>) {
    return api.patch<EinvoiceDocument>(`/private/einvoicing-compliance/documents/${id}`, body);
  },
  deleteDocument(id: string) {
    return api.delete(`/private/einvoicing-compliance/documents/${id}`);
  },
  validateDocument(id: string, body?: {
    validation_level?: string;
    auto_correct?: boolean;
  }) {
    return api.post<{ document: EinvoiceDocument; results: ValidationResult[] }>(`/private/einvoicing-compliance/documents/${id}/validate`, body);
  },
  transmitDocument(id: string, body: {
    channel: string;
    endpoint?: string;
  }) {
    return api.post<Transmission>(`/private/einvoicing-compliance/documents/${id}/transmit`, body);
  },
  listTransmissions(documentId: string) {
    return api.get<Transmission[]>(`/private/einvoicing-compliance/documents/${documentId}/transmissions`);
  },
  listComplianceRules() {
    return api.get<ComplianceRule[]>('/private/einvoicing-compliance/compliance-rules');
  },
  createComplianceRule(body: {
    name: string;
    description: string;
    rule_type: string;
    rule_definition: Record<string, unknown>;
    parameters?: Record<string, unknown>;
    priority?: number;
    is_mandatory?: boolean;
  }) {
    return api.post<ComplianceRule>('/private/einvoicing-compliance/compliance-rules', body);
  },
  getStats() {
    return api.get<EinvoiceComplianceStats>('/private/einvoicing-compliance/stats');
  },
};

/* ============================================================
   API Developer Portal API
   ============================================================ */

export interface ApiSpecification {
  id: string;
  organization_id: string;
  spec_id: string;
  name: string;
  description: string;
  version: string | null;
  status: string;
  total_endpoints: number;
  total_operations: number;
  published_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

export interface ApiSpecificationListResponse {
  specifications: ApiSpecification[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface CreateApiSpecificationInput {
  name: string;
  description: string;
  version?: string;
  open_api_spec: Record<string, unknown>;
}

export interface ApiEndpoint {
  id: string;
  organization_id: string;
  specification_id: string;
  endpoint_id: string;
  path: string;
  method: string;
  summary: string;
  status: string;
  created_at: Date;
  updated_at: Date;
}

export interface ApiDeveloperKey {
  id: string;
  organization_id: string;
  key_id: string;
  api_key_prefix: string;
  developer_name: string;
  developer_email: string;
  status: string;
  total_requests: number;
  created_at: Date;
}

export interface ApiConsoleSession {
  id: string;
  organization_id: string;
  session_id: string;
  session_name: string;
  status: string;
  total_requests: number;
  created_at: Date;
  updated_at: Date;
}

export interface ConsoleExecutionResult {
  request_id: string;
  session_id: string;
  method: string;
  path: string;
  status_code: number;
  response_body: Record<string, unknown>;
  duration_ms: number;
  timestamp: Date;
  success: boolean;
}

export interface ApiPortalStats {
  total_specifications: number;
  published_specifications: number;
  draft_specifications: number;
  total_endpoints: number;
  active_endpoints: number;
  total_developer_keys: number;
  active_developer_keys: number;
  total_console_sessions: number;
  active_console_sessions: number;
  total_requests: number;
}

export const apiDeveloperPortalApi = {
  listSpecifications(params?: {
    status?: string;
    search?: string;
    page?: number;
    limit?: number;
  }) {
    return api.get<ApiSpecificationListResponse>('/private/api-developer-portal/specifications', { params });
  },
  createSpecification(body: CreateApiSpecificationInput) {
    return api.post<ApiSpecification>('/private/api-developer-portal/specifications', body);
  },
  getSpecification(id: string) {
    return api.get<ApiSpecification>(`/private/api-developer-portal/specifications/${id}`);
  },
  updateSpecification(id: string, body: Partial<CreateApiSpecificationInput> & { status?: string }) {
    return api.patch<ApiSpecification>(`/private/api-developer-portal/specifications/${id}`, body);
  },
  deleteSpecification(id: string) {
    return api.delete(`/private/api-developer-portal/specifications/${id}`);
  },
  listEndpoints(specId: string) {
    return api.get<ApiEndpoint[]>(`/private/api-developer-portal/specifications/${specId}/endpoints`);
  },
  createEndpoint(specId: string, body: {
    path: string;
    method: string;
    summary: string;
    description?: string;
  }) {
    return api.post<ApiEndpoint>(`/private/api-developer-portal/specifications/${specId}/endpoints`, body);
  },
  listDeveloperKeys() {
    return api.get<ApiDeveloperKey[]>('/private/api-developer-portal/developer-keys');
  },
  createDeveloperKey(body: {
    developer_name: string;
    developer_email: string;
    description?: string;
    scopes?: string[];
  }) {
    return api.post<ApiDeveloperKey>('/private/api-developer-portal/developer-keys', body);
  },
  revokeDeveloperKey(keyId: string, body?: { reason?: string }) {
    return api.delete(`/private/api-developer-portal/developer-keys/${keyId}`, { data: body });
  },
  listConsoleSessions() {
    return api.get<ApiConsoleSession[]>('/private/api-developer-portal/console-sessions');
  },
  createConsoleSession(body: {
    session_name: string;
    description?: string;
    developer_key_id?: string;
  }) {
    return api.post<ApiConsoleSession>('/private/api-developer-portal/console-sessions', body);
  },
  executeConsoleRequest(body: {
    session_id: string;
    method: string;
    path: string;
    headers?: Record<string, unknown>;
    request_body?: Record<string, unknown>;
  }) {
    return api.post<ConsoleExecutionResult>('/private/api-developer-portal/console/execute', body);
  },
  getStats() {
    return api.get<ApiPortalStats>('/private/api-developer-portal/stats');
  },
};

/* ============================================================
   Customer 360 View API
   ============================================================ */

export interface Customer360Profile {
  id: string;
  organization_id: string;
  customer_id: string;
  first_name: string;
  last_name: string;
  email: string;
  phone: string | null;
  company: string | null;
  job_title: string | null;
  status: string;
  tier: string;
  lifetime_value: number;
  total_orders: number;
  total_interactions: number;
  open_support_tickets: number;
  health_score: number;
  health_status: string;
  last_order_date: Date | null;
  last_interaction_date: Date | null;
  created_at: Date;
  updated_at: Date;
}

export interface Customer360ProfileListResponse {
  profiles: Customer360Profile[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface CreateCustomer360ProfileInput {
  first_name: string;
  last_name: string;
  email: string;
  phone?: string;
  company?: string;
  job_title?: string;
  status?: string;
  tier?: string;
  lifetime_value?: number;
  total_orders?: number;
  acquired_channel?: string;
}

export interface CustomerInteraction {
  id: string;
  customer_id: string;
  interaction_id: string;
  interaction_type: string;
  direction: string;
  subject: string;
  description: string;
  outcome: string | null;
  interaction_date: Date | null;
  handled_by: string | null;
  created_at: Date;
  updated_at: Date;
}

export interface CustomerHealthScore {
  id: string;
  customer_id: string;
  score_id: string;
  score: number;
  health_status: string;
  trend: string | null;
  recommendations: string | null;
  calculated_at: Date;
}

export interface CustomerSegment {
  id: string;
  organization_id: string;
  segment_id: string;
  name: string;
  description: string;
  customer_count: number;
  is_dynamic: boolean;
  created_at: Date;
  updated_at: Date;
}

export interface Customer360Stats {
  total_customers: number;
  active_customers: number;
  platinum_customers: number;
  gold_customers: number;
  silver_customers: number;
  bronze_customers: number;
  total_interactions: number;
  average_health_score: number;
  healthy_customers: number;
  at_risk_customers: number;
  critical_customers: number;
  total_lifetime_value: number;
}

export const customer360Api = {
  listProfiles(params?: {
    status?: string;
    tier?: string;
    health_status?: string;
    search?: string;
    page?: number;
    limit?: number;
  }) {
    return api.get<Customer360ProfileListResponse>('/private/customer-360/profiles', { params });
  },
  createProfile(body: CreateCustomer360ProfileInput) {
    return api.post<Customer360Profile>('/private/customer-360/profiles', body);
  },
  getProfile(id: string) {
    return api.get<Customer360Profile>(`/private/customer-360/profiles/${id}`);
  },
  updateProfile(id: string, body: Partial<CreateCustomer360ProfileInput>) {
    return api.patch<Customer360Profile>(`/private/customer-360/profiles/${id}`, body);
  },
  deleteProfile(id: string) {
    return api.delete(`/private/customer-360/profiles/${id}`);
  },
  createInteraction(customerId: string, body: {
    interaction_type: string;
    direction: string;
    subject: string;
    description: string;
    outcome?: string;
    interaction_date?: string;
  }) {
    return api.post<CustomerInteraction>(`/private/customer-360/profiles/customerId/${customerId}/interactions`, body);
  },
  listInteractions(customerId: string) {
    return api.get<CustomerInteraction[]>(`/private/customer-360/profiles/customerId/${customerId}/interactions`);
  },
  calculateHealthScore(customerId: string) {
    return api.post<CustomerHealthScore>('/private/customer-360/health-score/calculate', { customer_id: customerId });
  },
  listHealthScores(customerId: string) {
    return api.get<CustomerHealthScore[]>(`/private/customer-360/profiles/customerId/${customerId}/health-scores`);
  },
  listSegments() {
    return api.get<CustomerSegment[]>('/private/customer-360/segments');
  },
  createSegment(body: {
    name: string;
    description: string;
    criteria: Record<string, unknown>;
    is_dynamic?: boolean;
  }) {
    return api.post<CustomerSegment>('/private/customer-360/segments', body);
  },
  getStats() {
    return api.get<Customer360Stats>('/private/customer-360/stats');
  },
};

/* ============================================================
   Denied Party Screening API
   ============================================================ */

export interface DeniedPartyList {
  id: string;
  organization_id: string;
  list_id: string;
  name: string;
  description: string;
  list_type: string;
  source: string;
  status: string;
  entry_count: number;
  created_at: Date;
  updated_at: Date;
}

export interface DeniedPartyListListResponse {
  lists: DeniedPartyList[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface CreateDeniedPartyListInput {
  name: string;
  description: string;
  list_type: string;
  source: string;
  source_url?: string;
  reference_number?: string;
}

export interface DeniedPartyEntry {
  id: string;
  organization_id: string;
  list_id: string;
  entry_id: string;
  name: string;
  party_type: string;
  country: string | null;
  id_number: string | null;
  vessel_name: string | null;
  imo_number: string | null;
  created_at: Date;
  updated_at: Date;
}

export interface CreateDeniedPartyEntryInput {
  name: string;
  party_type: string;
  aliases?: string;
  address?: string;
  country?: string;
  id_number?: string;
  vessel_name?: string;
  imo_number?: string;
  designation?: string;
}

export interface ScreeningRecord {
  id: string;
  organization_id: string;
  screening_id: string;
  screening_type: string;
  status: string;
  entity_name: string;
  total_matches: number;
  match_score: number;
  created_at: Date;
  updated_at: Date;
}

export interface ScreeningMatch {
  id: string;
  screening_record_id: string;
  match_id: string;
  matched_name: string;
  confidence: string;
  similarity_score: number;
  match_status: string;
  created_at: Date;
}

export interface ScreeningResult {
  screening_id: string;
  entity_name: string;
  status: string;
  total_matches: number;
  matches: ScreeningMatch[];
}

export interface DeniedPartyStats {
  total_lists: number;
  active_lists: number;
  total_entries: number;
  total_screenings: number;
  total_matches: number;
  true_positives: number;
  false_positives: number;
  pending_reviews: number;
}

export const deniedPartyScreeningApi = {
  listLists(params?: {
    list_type?: string;
    source?: string;
    status?: string;
    search?: string;
    page?: number;
    limit?: number;
  }) {
    return api.get<DeniedPartyListListResponse>('/private/denied-party-screening/lists', { params });
  },
  createList(body: CreateDeniedPartyListInput) {
    return api.post<DeniedPartyList>('/private/denied-party-screening/lists', body);
  },
  getList(id: string) {
    return api.get<DeniedPartyList>(`/private/denied-party-screening/lists/${id}`);
  },
  updateList(id: string, body: Partial<CreateDeniedPartyListInput>) {
    return api.patch<DeniedPartyList>(`/private/denied-party-screening/lists/${id}`, body);
  },
  deleteList(id: string) {
    return api.delete(`/private/denied-party-screening/lists/${id}`);
  },
  listEntries(listId: string) {
    return api.get<DeniedPartyEntry[]>(`/private/denied-party-screening/lists/${listId}/entries`);
  },
  createEntry(listId: string, body: CreateDeniedPartyEntryInput) {
    return api.post<DeniedPartyEntry>(`/private/denied-party-screening/lists/${listId}/entries`, body);
  },
  screenEntity(body: {
    screening_type: string;
    entity_name: string;
    entity_type?: string;
    entity_id?: string;
  }) {
    return api.post<ScreeningResult>('/private/denied-party-screening/screen', body);
  },
  listScreenings(params?: {
    screening_type?: string;
    status?: string;
    page?: number;
    limit?: number;
  }) {
    return api.get<ScreeningRecord[]>('/private/denied-party-screening/screenings', { params });
  },
  getScreening(id: string) {
    return api.get<ScreeningRecord>(`/private/denied-party-screening/screenings/${id}`);
  },
  listMatches(screeningId: string) {
    return api.get<ScreeningMatch[]>(`/private/denied-party-screening/screenings/${screeningId}/matches`);
  },
  updateMatch(matchId: string, body: {
    match_status: string;
    analyst_decision?: string;
    analyst_notes?: string;
  }) {
    return api.patch<ScreeningMatch>(`/private/denied-party-screening/matches/${matchId}`, body);
  },
  getStats() {
    return api.get<DeniedPartyStats>('/private/denied-party-screening/stats');
  },
};


/* ============================================================
   Reliability Engineering API
   ============================================================ */

export type SloKind = 'availability' | 'latency' | 'error_rate' | 'throughput' | 'saturation';
export type SloWindow = '1h' | '6h' | '24h' | '7d' | '28d' | '30d';
export type SloStatus = 'healthy' | 'at_risk' | 'breached' | 'frozen';
export type BudgetDecisionKind = 'ship' | 'caution' | 'freeze_deploys' | 'escalate' | 'no_data';

export interface ReliabilitySlo {
  id: string;
  service_name: string;
  sli_name: string;
  kind: SloKind;
  window: SloWindow;
  comparison: 'lte' | 'gte';
  aggregation: string;
  target: number;
  good_events: number;
  total_events: number;
  error_budget_remaining: number;
  realised_value: number | null;
  burn_rate: number;
  status: SloStatus;
  last_alerted_at: string | null;
  window_started_at: string | null;
  last_evaluated_at: string | null;
  description: string | null;
  created_at: Date;
  updated_at: Date;
}

export interface SloListItem {
  id: string;
  service_name: string;
  sli_name: string;
  kind: SloKind;
  window: SloWindow;
  target: number;
  realised_value: number | null;
  error_budget_remaining: number;
  burn_rate: number;
  status: SloStatus;
  last_evaluated_at: Date | null;
}

export interface SloListResponse {
  items: SloListItem[];
  total: number;
}

export interface BurnAlert {
  slo_id: string;
  service_name: string;
  sli_name: string;
  severity: 'info' | 'warn' | 'critical';
  burn_rate: number;
  window_ms: number;
  preset: string;
  budget_remaining: number;
  message: string;
}

export interface PostmortemStats {
  total: number;
  by_severity: Record<string, number>;
  open_action_items: number;
  overdue_action_items: number;
  median_time_to_mitigate_minutes: number | null;
  median_time_to_resolve_minutes: number | null;
  top_services: Array<{ service_name: string; incidents: number }>;
}

export interface RunbookCoverage {
  total_runbooks: number;
  active_runbooks: number;
  never_executed_active: Array<{ runbook_id: string; name: string; service_name: string }>;
  stale_runbooks: Array<{ runbook_id: string; name: string; days_since_execution: number }>;
  success_rate: number | null;
}

export interface BudgetDecisionResult {
  service_name: string;
  decision: BudgetDecisionKind;
  policy: unknown;
  max_burn_rate: number;
  rationale: string;
}

export const reliabilityEngineeringApi = {
  createSlo(body: {
    service_name: string;
    sli_name: string;
    kind: SloKind;
    window: SloWindow;
    target: number;
    comparison?: 'lte' | 'gte';
    aggregation?: string;
    description?: string;
  }) {
    return api.post<ReliabilitySlo>('/private/reliability/slos', body);
  },
  listSlos(params?: {
    service_name?: string;
    kind?: string;
    status?: string;
    page?: number;
    limit?: number;
  }) {
    return api.get<SloListResponse>('/private/reliability/slos', { params });
  },
  recordObservation(sloId: string, body: { good: number; total: number }) {
    return api.post<ReliabilitySlo>('/private/reliability/slos/' + sloId + '/observations', body);
  },
  evaluateAll() {
    return api.post<{ evaluated: number; alerts: BurnAlert[] }>('/private/reliability/slos/evaluate', {});
  },
  getBudgetDecision(serviceName: string) {
    return api.get<BudgetDecisionResult>(
      '/private/reliability/budget-decisions/' + encodeURIComponent(serviceName),
    );
  },
  upsertPolicy(body: {
    service_name: string;
    warn_burn_rate?: number;
    freeze_burn_rate?: number;
    escalate_burn_rate?: number;
    warn_action?: string;
    freeze_action?: string;
    escalate_action?: string;
    active?: boolean;
    notes?: string;
  }) {
    return api.post<unknown>('/private/reliability/error-budget-policies', body);
  },
  createPostmortem(body: {
    service_name: string;
    title: string;
    severity: 'sev1' | 'sev2' | 'sev3' | 'sev4';
    started_at: string;
    detected_at: string;
    mitigated_at?: string;
    resolved_at?: string;
    customer_impact: string;
    timeline?: Array<{ at: string; event: string; actor_role?: string }>;
    contributing_factors?: Array<{ category: string; description: string; mitigated: boolean }>;
    action_items?: unknown[];
    what_went_well?: string[];
    lessons_learned?: string[];
    notes?: string;
  }) {
    return api.post<unknown>('/private/reliability/postmortems', body);
  },
  getPostmortemStats(params?: { days?: number; service_name?: string }) {
    return api.get<PostmortemStats>('/private/reliability/postmortems/stats', { params });
  },
  transitionPostmortem(postmortemId: string, body: { status: string; notes?: string }) {
    return api.post<unknown>('/private/reliability/postmortems/' + postmortemId + '/transitions', body);
  },
  createRunbook(body: {
    service_name: string;
    name: string;
    description?: string;
    triggers?: Array<{ signature: string; severity?: string }>;
    steps?: Array<{
      id: string;
      title: string;
      action: string;
      kind: 'manual' | 'automated';
      rollback?: string;
      expected_minutes?: number;
    }>;
    on_call_roles?: string[];
  }) {
    return api.post<unknown>('/private/reliability/runbooks', body);
  },
  getRunbookCoverage(params?: { stale_days?: number }) {
    return api.get<RunbookCoverage>('/private/reliability/runbooks', { params });
  },
  activateRunbook(runbookId: string, body?: { review_notes?: string }) {
    return api.post<unknown>('/private/reliability/runbooks/' + runbookId + '/activate', body || {});
  },
  startExecution(runbookId: string, body?: { trigger_signature?: string; incident_id?: string }) {
    return api.post<unknown>('/private/reliability/runbooks/' + runbookId + '/executions', body || {});
  },
  recordExecutionStep(
    executionId: string,
    body: { step_id: string; status: 'skipped' | 'succeeded' | 'failed'; output?: string; error?: string },
  ) {
    return api.post<unknown>('/private/reliability/executions/' + executionId + '/steps', body);
  },
};

/* ============================================================
   Digital Product Passport API (EU ESPR / Battery Regulation)
   ============================================================ */

export interface ProductPassportResponse {
  id: string;
  organization_id: string;
  passport_number: string;
  product_name: string;
  product_category: string;
  gtin: string | null;
  model_number: string | null;
  serial_number: string | null;
  manufacturer_name: string | null;
  facility_location: string | null;
  country_of_origin: string | null;
  status: string;
  compliance_frameworks: string[];
  recycled_content_pct: number;
  carbon_footprint_kgco2e: number;
  durability_score: number;
  repairability_score: number;
  recyclability_score: number;
  substances_of_concern: Array<{ name: string; cas_number?: string; concentration_ppm?: number; location?: string }>;
  data_carrier: string;
  passport_url: string | null;
  technical_documentation: Record<string, unknown>;
  valid_until: string | null;
  lifecycle_event_count: number;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface PassportListResponse {
  passports: ProductPassportResponse[];
  total: number;
  page: number;
  limit: number;
  total_pages: number;
}

export interface PassportSummary {
  total: number;
  active: number;
  drafts: number;
  categories: Array<{ category: string; count: number }>;
}

export interface CreateProductPassportInput {
  passport_number: string;
  product_name: string;
  product_category?: string;
  gtin?: string | null;
  model_number?: string | null;
  serial_number?: string | null;
  manufacturer_name?: string | null;
  facility_location?: string | null;
  country_of_origin?: string | null;
  compliance_frameworks?: string[];
  recycled_content_pct?: number;
  carbon_footprint_kgco2e?: number;
  durability_score?: number;
  repairability_score?: number;
  recyclability_score?: number;
  valid_until?: string | null;
}

export interface PassportLifecycleEventResponse {
  id: string;
  organization_id: string;
  passport_id: string;
  event_type: string;
  description: string | null;
  location: string | null;
  actor_name: string | null;
  event_data: Record<string, unknown>;
  occurred_at: string;
  created_at: string;
}

export interface AddPassportEventInput {
  event_type: string;
  description?: string | null;
  location?: string | null;
  actor_name?: string | null;
  occurred_at?: string | null;
  event_data?: Record<string, unknown>;
}

export interface GenerateDppUrlResponse {
  passport_id: string;
  passport_url: string;
}

export const digitalProductPassportApi = {
  listPassports(params?: {
    status?: string;
    category?: string;
    page?: number;
    limit?: number;
  }) {
    return api.get<PassportListResponse>('/private/digital-product-passport/passports', { params });
  },
  createPassport(body: CreateProductPassportInput) {
    return api.post<ProductPassportResponse>('/private/digital-product-passport/passports', body);
  },
  getPassport(id: string) {
    return api.get<{ passport: ProductPassportResponse; events: PassportLifecycleEventResponse[] }>(
      `/private/digital-product-passport/passports/${id}`,
    );
  },
  updatePassport(id: string, body: Partial<CreateProductPassportInput>) {
    return api.post<ProductPassportResponse>(`/private/digital-product-passport/passports/${id}`, body);
  },
  activatePassport(id: string) {
    return api.post<ProductPassportResponse>(`/private/digital-product-passport/passports/${id}/activate`);
  },
  archivePassport(id: string) {
    return api.post<ProductPassportResponse>(`/private/digital-product-passport/passports/${id}/archive`);
  },
  addPassportEvent(id: string, body: AddPassportEventInput) {
    return api.post<PassportLifecycleEventResponse>(
      `/private/digital-product-passport/passports/${id}/events`,
      body,
    );
  },
  getSummary() {
    return api.get<PassportSummary>('/private/digital-product-passport/summary');
  },
  generateDppUrl(id: string) {
    return api.post<GenerateDppUrlResponse>(`/private/digital-product-passport/passports/${id}/generate-url`);
  },
};

/* ============================================================
   Conflict Mineral & Due Diligence API (EU Conflict Minerals Regulation)
   ============================================================ */

export interface ConflictMineralRecordResponse {
  id: string;
  organization_id: string;
  supply_chain_name: string;
  mineral_type: string;
  mineral_types: string[];
  product_description: string | null;
  smelters_refiners: Array<{ name: string; location_country: string; facility_id?: string; rmci_conformant?: boolean; audit_date?: string }>;
  country_of_origin: string[];
  risk_assessment: Array<{ category: string; score: number; determination: string; evidence?: string }>;
  overall_risk_score: number;
  risk_determination: string;
  due_diligence_status: string;
  mitigation_plan: string | null;
  third_party_audit_report: string | null;
  conflict_free_declaration: boolean;
  supporting_documents: Record<string, unknown>;
  next_review_date: string | null;
  last_assessed_at: string | null;
  assessed_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface ConflictMineralListResponse {
  items: ConflictMineralRecordResponse[];
  total: number;
  page: number;
  limit: number;
  total_pages: number;
}

export interface ConflictMineralSummary {
  total: number;
  critical: number;
  high: number;
  completed: number;
  conflict_free_declarations: number;
}

export interface CreateConflictMineralInput {
  supply_chain_name: string;
  mineral_type?: string;
  mineral_types?: string[];
  product_description?: string | null;
  smelters_refiners?: any[];
  country_of_origin?: string[];
  risk_assessment?: any[];
  overall_risk_score?: number;
  risk_determination?: string;
  due_diligence_status?: string;
  mitigation_plan?: string | null;
  third_party_audit_report?: string | null;
  conflict_free_declaration?: boolean;
  next_review_date?: string | null;
}

export const conflictMineralDueDiligenceApi = {
  listRecords(params?: {
    status?: string;
    mineral_type?: string;
    page?: number;
    limit?: number;
  }) {
    return api.get<ConflictMineralListResponse>('/private/conflict-mineral-due-diligence/records', { params });
  },
  createRecord(body: CreateConflictMineralInput) {
    return api.post<ConflictMineralRecordResponse>('/private/conflict-mineral-due-diligence/records', body);
  },
  getRecord(id: string) {
    return api.get<ConflictMineralRecordResponse>(`/private/conflict-mineral-due-diligence/records/${id}`);
  },
  updateRecord(id: string, body: Partial<CreateConflictMineralInput>) {
    return api.post<ConflictMineralRecordResponse>(`/private/conflict-mineral-due-diligence/records/${id}`, body);
  },
  computeRiskScore(id: string) {
    return api.post<ConflictMineralRecordResponse>(`/private/conflict-mineral-due-diligence/records/${id}/compute-risk`);
  },
  archiveRecord(id: string) {
    return api.post<ConflictMineralRecordResponse>(`/private/conflict-mineral-due-diligence/records/${id}/archive`);
  },
  getSummary() {
    return api.get<ConflictMineralSummary>('/private/conflict-mineral-due-diligence/summary');
  },
};

/* ============================================================
   Carbon Border Adjustment Mechanism (CBAM) API
   ============================================================ */

export interface CbamReportResponse {
  id: string;
  organization_id: string;
  report_name: string;
  reporting_period: string;
  status: string;
  installations: Array<{ installation_id: string; name: string; country_code: string; goods_category: string; production_quantity?: number; direct_emissions_tonnes_co2e?: number; indirect_emissions_tonnes_co2e?: number }>;
  embedded_emissions: Array<{ source: string; emission_factor: number; quantity: number; unit: string; co2e_tonnes: number }>;
  total_direct_emissions_tonnes_co2e: number;
  total_indirect_emissions_tonnes_co2e: number;
  total_embedded_emissions_tonnes_co2e: number;
  cbam_goods_imported: Array<{ goods_category: string; cn_code: string; quantity_tonnes: number; origin_country: string; embedded_emissions_tonnes_co2e: number }>;
  verification_body: string | null;
  verified_at: string | null;
  submitted_at: string | null;
  submitted_by: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface CbamListResponse {
  reports: CbamReportResponse[];
  total: number;
  page: number;
  limit: number;
  total_pages: number;
}

export interface CbamSummary {
  total: number;
  submitted: number;
  verified: number;
  total_embedded_emissions_tonnes_co2e: number;
}

export interface CreateCbamReportInput {
  report_name: string;
  reporting_period: string;
  installations?: any[];
  embedded_emissions?: any[];
  cbam_goods_imported?: any[];
}

export const cbamApi = {
  listReports(params?: {
    status?: string;
    page?: number;
    limit?: number;
  }) {
    return api.get<CbamListResponse>('/private/cbam/reports', { params });
  },
  createReport(body: CreateCbamReportInput) {
    return api.post<CbamReportResponse>('/private/cbam/reports', body);
  },
  getReport(id: string) {
    return api.get<CbamReportResponse>(`/private/cbam/reports/${id}`);
  },
  updateReport(id: string, body: Partial<CreateCbamReportInput>) {
    return api.post<CbamReportResponse>(`/private/cbam/reports/${id}`, body);
  },
  submitReport(id: string) {
    return api.post<CbamReportResponse>(`/private/cbam/reports/${id}/submit`);
  },
  archiveReport(id: string) {
    return api.post<CbamReportResponse>(`/private/cbam/reports/${id}/archive`);
  },
  getSummary() {
    return api.get<CbamSummary>('/private/cbam/summary');
  },
};

/* ============================================================
   Working Capital & Reverse Factoring API
   ============================================================ */

export interface WorkingCapitalProgramResponse {
  id: string;
  organization_id: string;
  program_name: string;
  product_type: string;
  status: string;
  total_facility_amount: number;
  total_utilized_amount: number;
  average_discount_rate_pct: number;
  parties: Array<{ party_id: string; name: string; role: string; credit_limit?: number }>;
  tranches: Array<{ tranche_id: string; invoice_id: string; invoice_amount: number; discount_rate_pct: number; amount_advanced: number; status: string; due_date?: string }>;
  terms_and_conditions: string | null;
  start_date: string | null;
  maturity_date: string | null;
  supplier_count: number;
  invoice_count: number;
  financed_invoice_count: number;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface WorkingCapitalListResponse {
  programs: WorkingCapitalProgramResponse[];
  total: number;
  page: number;
  limit: number;
  total_pages: number;
}

export interface WorkingCapitalSummary {
  total: number;
  active: number;
  approved: number;
  total_facility_amount: number;
  total_utilized_amount: number;
}

export interface CreateWorkingCapitalInput {
  program_name: string;
  product_type?: string;
  total_facility_amount?: number;
  terms_and_conditions?: string | null;
  start_date?: string | null;
  maturity_date?: string | null;
  parties?: any[];
}

export interface AddTrancheInput {
  invoice_id: string;
  invoice_amount: number;
  discount_rate_pct: number;
  amount_advanced: number;
  due_date?: string | null;
}

export const workingCapitalApi = {
  listPrograms(params?: {
    status?: string;
    product_type?: string;
    page?: number;
    limit?: number;
  }) {
    return api.get<WorkingCapitalListResponse>('/private/working-capital/programs', { params });
  },
  createProgram(body: CreateWorkingCapitalInput) {
    return api.post<WorkingCapitalProgramResponse>('/private/working-capital/programs', body);
  },
  getProgram(id: string) {
    return api.get<WorkingCapitalProgramResponse>(`/private/working-capital/programs/${id}`);
  },
  updateProgram(id: string, body: Partial<CreateWorkingCapitalInput>) {
    return api.post<WorkingCapitalProgramResponse>(`/private/working-capital/programs/${id}`, body);
  },
  addTranche(id: string, body: AddTrancheInput) {
    return api.post<WorkingCapitalProgramResponse>(`/private/working-capital/programs/${id}/tranches`, body);
  },
  archiveProgram(id: string) {
    return api.post<WorkingCapitalProgramResponse>(`/private/working-capital/programs/${id}/archive`);
  },
  getSummary() {
    return api.get<WorkingCapitalSummary>('/private/working-capital/summary');
  },
};

/* ============================================================
   Post-Quantum Cryptography API
   ============================================================ */

export interface PqcKeyResponse {
  id: string;
  organization_id: string;
  key_label: string;
  algorithm: string;
  status: string;
  key_material: { public_key: string; private_key?: string; key_size_bits: number };
  operation_log: Array<{ operation: string; algorithm: string; timestamp: string; duration_ms: number; success: boolean; details?: Record<string, unknown> }>;
  security_strength_bits: number;
  is_primary: boolean;
  rotated_at: string | null;
  revoked_at: string | null;
  expires_at: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface PqcListResponse {
  keys: PqcKeyResponse[];
  total: number;
  page: number;
  limit: number;
  total_pages: number;
}

export interface PqcSummary {
  total: number;
  active: number;
  revoked: number;
  by_algorithm: Array<{ algorithm: string; count: number }>;
}

export interface CreatePqcKeyInput {
  key_label: string;
  algorithm?: string;
  is_primary?: boolean;
  expires_at?: string | null;
}

export interface PqcOperationInput {
  operation: string;
  details?: Record<string, unknown>;
}

export const pqcApi = {
  listKeys(params?: {
    status?: string;
    algorithm?: string;
    page?: number;
    limit?: number;
  }) {
    return api.get<PqcListResponse>('/private/post-quantum-crypto/keys', { params });
  },
  generateKey(body: CreatePqcKeyInput) {
    return api.post<PqcKeyResponse>('/private/post-quantum-crypto/keys', body);
  },
  getKey(id: string) {
    return api.get<PqcKeyResponse>(`/private/post-quantum-crypto/keys/${id}`);
  },
  rotateKey(id: string) {
    return api.post<PqcKeyResponse>(`/private/post-quantum-crypto/keys/${id}/rotate`);
  },
  revokeKey(id: string) {
    return api.post<PqcKeyResponse>(`/private/post-quantum-crypto/keys/${id}/revoke`);
  },
  performOperation(id: string, body: PqcOperationInput) {
    return api.post<{ key_id: string; operation: string; algorithm: string; duration_ms: number; success: boolean; log_entry: any }>(
      `/private/post-quantum-crypto/keys/${id}/operation`,
      body,
    );
  },
  getSummary() {
    return api.get<PqcSummary>('/private/post-quantum-crypto/summary');
  },
};

/* ============================================================
   Business Continuity Management API
   ============================================================ */

export interface BcmPlan {
  id: string;
  organizationId: string;
  planCode: string;
  name: string;
  scope: string | null;
  status: string;
  owner: string | null;
  department: string | null;
  approvedBy: string | null;
  approvedAt: string | null;
  lastExercisedAt: string | null;
  nextExerciseDue: string | null;
  healthScore: number;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface BcmPlanListResponse {
  plans: BcmPlan[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface CreateBcmPlanInput {
  planCode: string;
  name: string;
  scope?: string;
  owner?: string;
  department?: string;
}

export interface UpdateBcmPlanInput {
  name?: string;
  scope?: string;
  owner?: string;
  department?: string;
  status?: string;
}

export interface BcmImpactAnalysis {
  id: string;
  organizationId: string;
  planId: string;
  processName: string;
  description: string | null;
  criticality: string;
  criticalityScore: number;
  biaScore: number;
  rtoHours: number;
  rpoHours: number;
  maxTolerableDowntimeHours: number;
  dependencies: string[] | null;
  recoveryStrategies: string[] | null;
  owner: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface BcmImpactAnalysisListResponse {
  analyses: BcmImpactAnalysis[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface CreateBcmImpactAnalysisInput {
  processName: string;
  description?: string;
  criticality?: string;
  rtoHours?: number;
  rpoHours?: number;
  maxTolerableDowntimeHours?: number;
  dependencies?: string[];
  recoveryStrategies?: string[];
  owner?: string;
}

export interface BcmExercise {
  id: string;
  organizationId: string;
  planId: string;
  type: string;
  status: string;
  scheduledAt: string | null;
  completedAt: string | null;
  durationMinutes: number;
  participants: string[] | null;
  objectives: string[] | null;
  results: Record<string, unknown> | null;
  findings: any[] | null;
  successRate: number;
  score: number;
  lessonsLearned: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface BcmExerciseListResponse {
  exercises: BcmExercise[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface CreateBcmExerciseInput {
  type?: string;
  scheduledAt?: string;
  participants?: string[];
  objectives?: string[];
}

export interface CompleteBcmExerciseInput {
  score: number;
  findings?: any[];
  lessonsLearned?: string;
}

export interface BcmIncident {
  id: string;
  organizationId: string;
  planId: string;
  incidentCode: string;
  title: string;
  severity: string;
  status: string;
  declaredAt: string;
  activationReason: string | null;
  impact: Record<string, unknown>;
  rtoAchievedHours: number;
  dataLossHours: number;
  recoveryActions: any[];
  postIncidentReview: Record<string, unknown>;
  resolvedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface BcmIncidentListResponse {
  incidents: BcmIncident[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface CreateBcmIncidentInput {
  title: string;
  severity?: string;
  activationReason?: string;
  impact?: Record<string, unknown>;
}

export interface UpdateBcmIncidentInput {
  status?: string;
  severity?: string;
  title?: string;
  impact?: Record<string, unknown>;
}

export interface ResolveBcmIncidentInput {
  rtoAchievedHours?: number;
  dataLossHours?: number;
  recoveryActions?: any[];
  postIncidentReview?: Record<string, unknown>;
}

export interface BcmSummary {
  totalPlans: number;
  activePlans: number;
  byStatus: Record<string, number>;
  totalProcesses: number;
  byCriticality: Record<string, number>;
  totalExercises: number;
  completedExercises: number;
  averageExerciseScore: number;
  openIncidents: number;
  averageHealthScore: string;
}

export interface BcmCriticalProcess {
  id: string;
  planId: string;
  processName: string;
  criticality: string;
  rtoHours: number;
  rpoHours: number;
  criticalityScore: number;
}

export interface BcmOverdueItem {
  id: string;
  type: 'exercise' | 'plan_review' | 'bia_review';
  planId: string;
  planName: string;
  planCode: string;
  dueDate: string;
  daysOverdue: number;
}

/**
 * BCM responses are consumed as plain domain objects by the workspace (query
 * and mutation results are bound directly to typed state). Unwrap the axios
 * envelope here so callers never see an `AxiosResponse` where a domain value
 * is expected.
 */
function unwrapBcmResponse<T>(request: Promise<{ data: T }>): Promise<T> {
  return request.then((response) => response.data);
}

export const businessContinuityManagementApi = {
  // Plans
  listPlans(params?: {
    status?: string;
    search?: string;
    page?: number;
    limit?: number;
  }) {
    return unwrapBcmResponse(api.get<BcmPlanListResponse>('/private/business-continuity-management/plans', { params }));
  },
  createPlan(body: CreateBcmPlanInput) {
    return unwrapBcmResponse(api.post<BcmPlan>('/private/business-continuity-management/plans', body));
  },
  getPlan(id: string) {
    return unwrapBcmResponse(api.get<BcmPlan>(`/private/business-continuity-management/plans/${id}`));
  },
  updatePlan(id: string, body: UpdateBcmPlanInput) {
    return unwrapBcmResponse(api.patch<BcmPlan>(`/private/business-continuity-management/plans/${id}`, body));
  },
  archivePlan(id: string) {
    return unwrapBcmResponse(api.delete(`/private/business-continuity-management/plans/${id}`));
  },
  transitionPlan(id: string, body: { action: string; supersededById?: string }) {
    return unwrapBcmResponse(api.post<BcmPlan>(`/private/business-continuity-management/plans/${id}/transition`, body));
  },

  // Impact Analyses (BIAs)
  listImpactAnalyses(planId: string, params?: {
    criticality?: string;
    page?: number;
    limit?: number;
  }) {
    return unwrapBcmResponse(api.get<BcmImpactAnalysisListResponse>(`/private/business-continuity-management/plans/${planId}/impact-analyses`, { params }));
  },
  createImpactAnalysis(planId: string, body: CreateBcmImpactAnalysisInput) {
    return unwrapBcmResponse(api.post<BcmImpactAnalysis>(`/private/business-continuity-management/plans/${planId}/impact-analyses`, body));
  },
  updateImpactAnalysis(planId: string, biaId: string, body: Partial<CreateBcmImpactAnalysisInput>) {
    return unwrapBcmResponse(api.patch<BcmImpactAnalysis>(`/private/business-continuity-management/plans/${planId}/impact-analyses/${biaId}`, body));
  },
  getCriticalProcesses() {
    return unwrapBcmResponse(api.get<BcmCriticalProcess[]>('/private/business-continuity-management/critical-processes'));
  },

  // Exercises
  listExercises(params?: {
    status?: string;
    planId?: string;
    page?: number;
    limit?: number;
  }) {
    return unwrapBcmResponse(api.get<BcmExerciseListResponse>('/private/business-continuity-management/exercises', { params }));
  },
  createExercise(planId: string, body: CreateBcmExerciseInput) {
    return unwrapBcmResponse(api.post<BcmExercise>(`/private/business-continuity-management/plans/${planId}/exercises`, body));
  },
  completeExercise(planId: string, exerciseId: string, body: CompleteBcmExerciseInput) {
    return unwrapBcmResponse(api.post<BcmExercise>(`/private/business-continuity-management/plans/${planId}/exercises/${exerciseId}/complete`, body));
  },
  getOverdue() {
    return unwrapBcmResponse(api.get<BcmOverdueItem[]>('/private/business-continuity-management/overdue'));
  },

  // Incidents
  listIncidents(params?: {
    planId?: string;
    status?: string;
    page?: number;
    limit?: number;
  }) {
    return unwrapBcmResponse(api.get<BcmIncidentListResponse>('/private/business-continuity-management/incidents', { params }));
  },
  declareIncident(planId: string, body: CreateBcmIncidentInput) {
    return unwrapBcmResponse(api.post<BcmIncident>(`/private/business-continuity-management/plans/${planId}/incidents`, body));
  },
  updateIncident(incidentId: string, body: UpdateBcmIncidentInput) {
    return unwrapBcmResponse(api.patch<BcmIncident>(`/private/business-continuity-management/incidents/${incidentId}`, body));
  },
  resolveIncident(incidentId: string, body: ResolveBcmIncidentInput) {
    return unwrapBcmResponse(api.post<BcmIncident>(`/private/business-continuity-management/incidents/${incidentId}/resolve`, body));
  },

  // Summary
  getSummary() {
    return unwrapBcmResponse(api.get<BcmSummary>('/private/business-continuity-management/summary'));
  },
};
