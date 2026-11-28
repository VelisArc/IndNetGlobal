import { apiGet, apiPost } from './api';

// AI Assistant API
export interface AIAssistantOverview {
  generated_at: string;
  metrics: Record<string, number>;
  attention: AttentionItem[];
  top_suppliers: SupplierSignal[];
  watchlist: SupplierSignal[];
  risk: {
    health_score: number;
    risk_score: number;
    band: 'low' | 'moderate' | 'elevated' | 'high';
    factors: RiskFactor[];
  };
  recommendations: Recommendation[];
}

export interface AttentionItem {
  type: string;
  severity: 'high' | 'medium' | 'low';
  count: number;
  title: string;
  detail: string;
  action: string;
  route: string;
}

export interface SupplierSignal {
  supplier_profile_id: string;
  company_name: string;
  avg_reliability: number;
  avg_delivery: number;
  matches: number;
}

export interface RiskFactor {
  name: string;
  value: string;
  impact: 'high' | 'medium' | 'low';
}

export interface Recommendation {
  priority: 'high' | 'medium' | 'low';
  confidence: number;
  title: string;
  why: string;
  route: string;
}

export async function getAssistantOverview(): Promise<AIAssistantOverview> {
  return apiGet('/private/assistant/overview');
}

export async function sendAIMessage(conversationId: string, content: string, type?: string, structuredData?: Record<string, any>) {
  return apiPost('/private/ai-assistant/conversations/:conversationId/messages', {
    conversationId,
    content,
    type,
    structured_data: structuredData,
  });
}

export async function createAIConversation(assistantId: string, title: string, type?: string, context?: Record<string, any>) {
  return apiPost('/private/ai-assistant/assistants/:assistantId/conversations', {
    assistantId,
    title,
    type,
    context,
  });
}

export async function listAIConversations(assistantId: string, status?: string, page = 1, limit = 20) {
  return apiGet(`/private/ai-assistant/assistants/:assistantId/conversations`, {
    params: { status, page, limit },
  });
}

// Knowledge Base API
export interface KnowledgeBase {
  id: string;
  name: string;
  description?: string;
  type: string;
  status: string;
  document_count: number;
  total_chunks: number;
  total_tokens: number;
  last_indexed_at?: string;
}

export interface KnowledgeBaseDocument {
  id: string;
  title: string;
  source_type: string;
  status: string;
  chunk_count: number;
  token_count: number;
  metadata: Record<string, any>;
}

export interface SearchResult {
  chunk_id: string;
  document_id: string;
  knowledge_base_id: string;
  content: string;
  score: number;
  metadata: Record<string, any>;
  document_title: string;
  document_source_type: string;
}

export async function createKnowledgeBase(data: {
  organization_id: string;
  name: string;
  description?: string;
  type?: string;
  configuration?: Record<string, any>;
  metadata?: Record<string, any>;
}) {
  return apiPost('/private/ai-ml/knowledge-bases', data);
}

export async function listKnowledgeBases(organizationId: string, status?: string, type?: string) {
  return apiGet('/private/ai-ml/knowledge-bases', {
    params: { organization_id: organizationId, status, type },
  });
}

export async function getKnowledgeBase(organizationId: string, id: string) {
  return apiGet(`/private/ai-ml/knowledge-bases/${id}`, {
    params: { organization_id: organizationId },
  });
}

export async function addDocumentToKnowledgeBase(knowledgeBaseId: string, organizationId: string, data: {
  title: string;
  description?: string;
  source_type?: string;
  source_url?: string;
  source_id?: string;
  file_name?: string;
  mime_type?: string;
  file_size?: number;
  content?: string;
  metadata?: Record<string, any>;
}) {
  return apiPost(`/private/ai-ml/knowledge-bases/${knowledgeBaseId}/documents`, data, {
    params: { organization_id: organizationId },
  });
}

export async function searchKnowledgeBase(data: {
  organization_id: string;
  query: string;
  knowledge_base_ids: string[];
  llm_model?: string;
  system_prompt?: string;
}) {
  return apiPost('/private/ai-ml/rag/query', data);
}

// NLQ API
export interface NLQResponse {
  sql: string;
  explanation: string;
  results: any[];
  columns: string[];
  row_count: number;
  execution_time_ms: number;
  confidence: number;
  warnings: string[];
}

export async function executeNLQ(data: {
  organization_id: string;
  query: string;
  context?: Record<string, any>;
  knowledge_base_ids?: string[];
  max_results?: number;
}): Promise<NLQResponse> {
  return apiPost('/private/ai-ml/nlq/query', data);
}

export async function getNLQSuggestions(organizationId: string) {
  return apiGet('/private/ai-ml/nlq/suggestions', {
    params: { organization_id: organizationId },
  });
}

// Predictive Analytics API
export interface DemandForecast {
  product_id: string;
  product_name: string;
  sku?: string;
  forecast_period_days: number;
  predictions: ForecastPoint[];
  confidence_interval: number;
  model_used: string;
  accuracy_metrics?: { mape: number; rmse: number; mae: number };
  seasonality_detected: boolean;
  trend: 'increasing' | 'decreasing' | 'stable';
  recommended_reorder_point?: number;
  recommended_order_quantity?: number;
}

export interface ForecastPoint {
  date: string;
  predicted_demand: number;
  lower_bound: number;
  upper_bound: number;
}

export interface PriceTrend {
  product_id: string;
  product_name: string;
  current_price: number;
  currency: string;
  trend_direction: 'up' | 'down' | 'stable';
  trend_strength: number;
  predicted_price_30d: number;
  predicted_price_90d: number;
  factors: PriceFactor[];
  confidence: number;
}

export interface PriceFactor {
  factor: string;
  impact: 'high' | 'medium' | 'low';
  description: string;
  direction: 'upward' | 'downward' | 'neutral';
}

export interface SupplierRisk {
  supplier_id: string;
  supplier_name: string;
  overall_score: number;
  risk_level: 'low' | 'medium' | 'high' | 'critical';
  factors: RiskFactor[];
  financial_health: FinancialHealth;
  operational_risk: OperationalRisk;
  compliance_risk: ComplianceRisk;
  geopolitical_risk: GeopoliticalRisk;
  last_updated: string;
  recommendations: string[];
}

export interface RiskFactor {
  category: string;
  factor: string;
  score: number;
  weight: number;
  description: string;
  trend: 'improving' | 'stable' | 'deteriorating';
}

export interface FinancialHealth { score: number; revenue_trend: string; profitability: string; debt_level: string; payment_history: string; data_sources: string[]; }
export interface OperationalRisk { score: number; delivery_reliability: number; quality_score: number; capacity_utilization: number; lead_time_variability: number; single_source_dependency: boolean; data_sources: string[]; }
export interface ComplianceRisk { score: number; certifications_valid: boolean; regulatory_issues: string[]; audit_findings: number; last_audit_date: string | null; data_sources: string[]; }
export interface GeopoliticalRisk { score: number; country_risk: string; trade_restrictions: string[]; political_stability: string; currency_risk: string; data_sources: string[]; }

export interface InventoryOptimization {
  product_id: string;
  product_name: string;
  warehouse_id: string;
  warehouse_name: string;
  current_stock: number;
  recommended_min: number;
  recommended_max: number;
  recommended_reorder_point: number;
  recommended_order_quantity: number;
  carrying_cost_annual: number;
  stockout_risk: number;
  service_level: number;
  turnover_rate: number;
  days_of_supply: number;
  abc_classification: 'A' | 'B' | 'C';
  recommendations: string[];
}

export async function forecastDemand(data: {
  organization_id: string;
  product_id: string;
  horizon_days?: number;
  include_seasonality?: boolean;
}): Promise<DemandForecast> {
  return apiPost('/private/ai-ml/predictive/demand-forecast', data);
}

export async function batchForecastDemand(data: {
  organization_id: string;
  product_ids: string[];
  horizon_days?: number;
}): Promise<DemandForecast[]> {
  return apiPost('/private/ai-ml/predictive/demand-forecast/batch', data);
}

export async function analyzePriceTrends(data: {
  organization_id: string;
  product_ids?: string[];
  category_id?: string;
}): Promise<PriceTrend[]> {
  return apiPost('/private/ai-ml/predictive/price-trends', data);
}

export async function assessSupplierRisk(data: {
  organization_id: string;
  supplier_id: string;
}): Promise<SupplierRisk> {
  return apiPost('/private/ai-ml/predictive/supplier-risk', data);
}

export async function batchAssessSupplierRisk(data: {
  organization_id: string;
  supplier_ids: string[];
}): Promise<SupplierRisk[]> {
  return apiPost('/private/ai-ml/predictive/supplier-risk/batch', data);
}

export async function optimizeInventory(data: {
  organization_id: string;
  warehouse_id?: string;
}): Promise<InventoryOptimization[]> {
  return apiPost('/private/ai-ml/predictive/inventory-optimization', data);
}

// Cost Optimization API
export interface SpendAnalysis {
  total_spend: number;
  currency: string;
  by_category: CategorySpend[];
  by_supplier: SupplierSpend[];
  by_month: MonthlySpend[];
  top_cost_drivers: CostDriver[];
  savings_opportunities: SavingsOpportunity[];
}

export interface CategorySpend {
  category_id: string;
  category_name: string;
  spend: number;
  percentage: number;
  order_count: number;
  supplier_count: number;
  avg_order_value: number;
}

export interface SupplierSpend {
  supplier_id: string;
  supplier_name: string;
  spend: number;
  percentage: number;
  order_count: number;
  product_count: number;
  avg_lead_time: number;
  on_time_rate: number;
}

export interface MonthlySpend {
  month: string;
  spend: number;
  order_count: number;
  invoice_count: number;
}

export interface CostDriver {
  driver: string;
  impact: number;
  description: string;
  trend: 'increasing' | 'decreasing' | 'stable';
}

export interface SavingsOpportunity {
  id: string;
  type: 'volume_discount' | 'supplier_consolidation' | 'substitution' | 'spec_optimization' | 'payment_terms' | 'demand_management';
  title: string;
  description: string;
  estimated_annual_savings: number;
  currency: string;
  confidence: number;
  effort: 'low' | 'medium' | 'high';
  timeline: string;
  affected_products: string[];
  affected_suppliers: string[];
  implementation_steps: string[];
  risks: string[];
}

export async function analyzeSpend(data: {
  organization_id: string;
  start_date: string;
  end_date: string;
}): Promise<SpendAnalysis> {
  return apiPost('/private/ai-ml/cost-optimization/spend-analysis', data);
}

export async function findVolumeDiscounts(data: {
  organization_id: string;
  start_date: string;
  end_date: string;
}): Promise<SavingsOpportunity[]> {
  return apiPost('/private/ai-ml/cost-optimization/volume-discounts', data);
}

export async function findSubstitutionOpportunities(organizationId: string): Promise<SavingsOpportunity[]> {
  return apiPost('/private/ai-ml/cost-optimization/substitution', { organization_id: organizationId });
}

export async function getSubstitutionAnalysis(organizationId: string, productId: string) {
  return apiPost(`/private/ai-ml/cost-optimization/substitution/${productId}`, {}, {
    params: { organization_id: organizationId },
  });
}

export async function findPaymentTermsOpportunities(organizationId: string): Promise<SavingsOpportunity[]> {
  return apiPost('/private/ai-ml/cost-optimization/payment-terms', { organization_id: organizationId });
}

export async function optimizeSpecifications(organizationId: string, productId: string) {
  return apiPost(`/private/ai-ml/cost-optimization/spec-optimization/${productId}`, {}, {
    params: { organization_id: organizationId },
  });
}

// Document Intelligence API
export interface QuoteAnalysis {
  quote_id: string;
  supplier_id: string;
  supplier_name: string;
  total_price: number;
  currency: string;
  line_items: QuoteLineAnalysis[];
  terms: QuoteTerms;
  risk_score: number;
  anomalies: Anomaly[];
  score_breakdown: ScoreBreakdown;
}

export interface QuoteLineAnalysis {
  line_item_id: string;
  product_name: string;
  specification: string;
  quantity: number;
  unit_price: number;
  total_price: number;
  lead_time_days: number;
  payment_terms: string;
  warranty_months: number;
  certifications: string[];
  anomalies: Anomaly[];
}

export interface QuoteTerms {
  payment_terms: string;
  delivery_terms: string;
  validity_days: number;
  warranty: string;
  penalties: string;
  special_conditions: string[];
}

export interface ScoreBreakdown {
  price: number;
  lead_time: number;
  quality: number;
  terms: number;
  supplier_reliability: number;
  total: number;
}

export interface Anomaly {
  type: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  field: string;
  expected: any;
  actual: any;
  description: string;
  confidence: number;
}

export interface QuoteComparison {
  quote_request_id: string;
  quotes: QuoteAnalysis[];
  comparison: ComparisonMatrix;
  recommendation: QuoteRecommendation;
}

export interface ComparisonMatrix {
  criteria: ComparisonCriterion[];
  rankings: SupplierRanking[];
}

export interface ComparisonCriterion {
  name: string;
  weight: number;
  type: 'lower_better' | 'higher_better' | 'target';
  target_value?: number;
}

export interface SupplierRanking {
  supplier_id: string;
  supplier_name: string;
  scores: Record<string, number>;
  weighted_score: number;
  rank: number;
}

export interface QuoteRecommendation {
  recommended_quote_id: string;
  recommended_supplier_id: string;
  rationale: string;
  negotiation_points: string[];
  conditions: string[];
  estimated_savings: number;
}

export interface InvoiceVerification {
  invoice_id: string;
  po_match: POMatchResult;
  grn_match: GRNMatchResult;
  price_verification: PriceVerification;
  quantity_verification: QuantityVerification;
  tax_verification: TaxVerification;
  overall_status: 'approved' | 'rejected' | 'requires_review';
  discrepancies: Discrepancy[];
  recommended_action: string;
}

export interface POMatchResult {
  matched: boolean;
  po_id?: string;
  match_score: number;
  matched_fields: string[];
  unmatched_fields: string[];
}

export interface GRNMatchResult {
  matched: boolean;
  grn_id?: string;
  match_score: number;
  received_quantity: number;
  invoiced_quantity: number;
  variance: number;
}

export interface PriceVerification {
  verified: boolean;
  po_price: number;
  invoice_price: number;
  variance_pct: number;
  tolerance_pct: number;
}

export interface QuantityVerification {
  verified: boolean;
  po_quantity: number;
  grn_quantity: number;
  invoice_quantity: number;
  variance_pct: number;
}

export interface TaxVerification {
  verified: boolean;
  calculated_tax: number;
  invoice_tax: number;
  variance: number;
  tax_rate_applied: number;
}

export interface Discrepancy {
  field: string;
  po_value: any;
  invoice_value: any;
  grn_value?: any;
  severity: 'low' | 'medium' | 'high';
  description: string;
}

export interface ContractAnalysis {
  contract_id: string;
  key_terms: ContractTerm[];
  obligations: ContractObligation[];
  risks: ContractRisk[];
  compliance_gaps: ComplianceGap[];
  renewal_dates: RenewalDate[];
  summary: string;
}

export interface ContractTerm {
  clause: string;
  term: string;
  value: string;
  category: 'commercial' | 'legal' | 'operational' | 'compliance';
  importance: 'critical' | 'high' | 'medium' | 'low';
}

export interface ContractObligation {
  party: 'buyer' | 'supplier' | 'both';
  description: string;
  deadline: string | null;
  frequency: 'once' | 'recurring' | 'continuous';
  measurable: boolean;
  metrics?: string[];
}

export interface ContractRisk {
  clause: string;
  risk: string;
  likelihood: 'low' | 'medium' | 'high';
  impact: 'low' | 'medium' | 'high';
  mitigation: string;
}

export interface ComplianceGap {
  requirement: string;
  current_status: 'compliant' | 'non_compliant' | 'partial' | 'unknown';
  gap_description: string;
  remediation: string;
  deadline: string | null;
}

export interface RenewalDate {
  event: string;
  date: string;
  notice_period_days: number;
  auto_renewal: boolean;
  action_required: string;
}

export async function analyzeQuote(organizationId: string, quoteId: string): Promise<QuoteAnalysis> {
  return apiPost(`/private/ai-ml/document-intelligence/quote/${quoteId}`, {}, {
    params: { organization_id: organizationId },
  });
}

export async function compareQuotes(data: {
  organization_id: string;
  quote_request_id: string;
}): Promise<QuoteComparison> {
  return apiPost('/private/ai-ml/document-intelligence/quotes/compare', data);
}

export async function verifyInvoice(organizationId: string, documentId: string): Promise<InvoiceVerification> {
  return apiPost(`/private/ai-ml/document-intelligence/invoice/${documentId}`, {}, {
    params: { organization_id: organizationId },
  });
}

export async function analyzeContract(organizationId: string, documentId: string): Promise<ContractAnalysis> {
  return apiPost(`/private/ai-ml/document-intelligence/contract/${documentId}`, {}, {
    params: { organization_id: organizationId },
  });
}

export async function classifyDocument(organizationId: string, content: string, fileName?: string) {
  return apiPost('/private/ai-ml/document-intelligence/classify', {
    organization_id: organizationId,
    content,
    file_name: fileName,
  });
}

// Workflow Builder API
export interface WorkflowTemplate {
  id: string;
  name: string;
  description: string;
  category: string;
  version: string;
  tags: string[];
  steps: WorkflowTemplateStep[];
  variables: WorkflowVariable[];
  triggers: WorkflowTrigger[];
  estimated_duration_minutes: number;
  complexity: 'simple' | 'medium' | 'complex';
}

export interface WorkflowTemplateStep {
  step_id: string;
  name: string;
  description: string;
  type: string;
  config: Record<string, any>;
  input_mapping: Record<string, any>;
  output_mapping: Record<string, any>;
  depends_on: string[];
  is_parallel: boolean;
  parallel_group_id?: string;
  order_index: number;
  estimated_duration_minutes: number;
  required_roles: string[];
}

export interface WorkflowVariable {
  name: string;
  type: 'string' | 'number' | 'boolean' | 'object' | 'array' | 'date';
  description: string;
  required: boolean;
  default_value?: any;
  validation?: Record<string, any>;
  sensitive: boolean;
}

export interface WorkflowTrigger {
  type: 'manual' | 'scheduled' | 'event' | 'webhook' | 'threshold';
  config: Record<string, any>;
  description: string;
}

export interface GeneratedWorkflow {
  template: WorkflowTemplate;
  agent_config: Partial<{
    name: string;
    description: string;
    type: string;
    trigger_type: string;
    trigger_config: Record<string, any>;
    configuration: Record<string, any>;
    capabilities: Record<string, any>;
    goals: Record<string, any>;
    constraints: Record<string, any>;
    tools: Record<string, any>;
    llm_model: string;
    llm_provider: string;
    llm_parameters: Record<string, any>;
    system_prompt: string;
    max_iterations: number;
    timeout_seconds: number;
    requires_approval: boolean;
    approval_config: Record<string, any>;
  }>;
  steps: any[];
  explanation: string;
  estimated_savings: {
    time_hours_per_month: number;
    cost_reduction_pct: number;
  };
}

export async function generateWorkflow(data: {
  organization_id: string;
  process_name: string;
  description: string;
  trigger_type: 'manual' | 'scheduled' | 'event' | 'webhook';
  trigger_config?: Record<string, any>;
  category?: string;
  requirements?: string[];
  constraints?: string[];
  integrations?: string[];
}): Promise<GeneratedWorkflow> {
  return apiPost('/private/ai-ml/workflow/generate', data);
}

export async function deployWorkflow(data: {
  organization_id: string;
  generated_workflow: any;
}, actorId: string) {
  return apiPost('/private/ai-ml/workflow/deploy', data, {
    params: { actor_id: actorId },
  });
}

export async function getWorkflowTemplates(organizationId: string, category?: string) {
  return apiGet('/private/ai-ml/workflow/templates', {
    params: { organization_id: organizationId, category },
  });
}

export async function createWorkflowInstance(data: {
  organization_id: string;
  template_id: string;
  variables: Record<string, any>;
}, createdBy: string) {
  return apiPost('/private/ai-ml/workflow/instances', data, {
    params: { created_by: createdBy },
  });
}

export async function discoverProcesses(data: {
  organization_id: string;
  start_date: string;
  end_date: string;
  min_frequency?: number;
  event_types?: string[];
}) {
  return apiPost('/private/ai-ml/workflow/discover', data);
}

// Enhanced Agents API
export interface EnhancedAgent {
  id: string;
  name: string;
  description?: string;
  type: string;
  trigger_type: string;
  trigger_config: Record<string, any>;
  configuration: Record<string, any>;
  capabilities: Record<string, any>;
  goals: Record<string, any>;
  constraints: Record<string, any>;
  tools: Record<string, any>;
  llm_model: string;
  llm_provider: string;
  llm_parameters: Record<string, any>;
  system_prompt: string;
  max_iterations: number;
  timeout_seconds: number;
  requires_approval: boolean;
  approval_config: Record<string, any>;
  status: string;
  execution_count: number;
  success_count: number;
  failure_count: number;
  last_executed_at?: string;
}

export interface AgentExecution {
  id: string;
  agent_id: string;
  organization_id: string;
  triggered_by?: string;
  trigger_type: string;
  trigger_data: Record<string, any>;
  input: Record<string, any>;
  context: Record<string, any>;
  status: string;
  steps: AgentExecutionStep[];
  current_step: number;
  total_steps: number;
  tokens_used: number;
  cost_usd: number;
  error?: string;
  started_at?: string;
  completed_at?: string;
}

export interface AgentExecutionStep {
  step_id: string;
  name: string;
  type: string;
  status: string;
  input: Record<string, any>;
  output: Record<string, any>;
  started_at?: string;
  completed_at?: string;
  error?: string;
  iterations: number;
}

export async function createEnhancedAgent(data: {
  organization_id: string;
  name: string;
  description?: string;
  type?: string;
  trigger_type?: string;
  trigger_config?: Record<string, any>;
  configuration?: Record<string, any>;
  capabilities?: Record<string, any>;
  goals?: Record<string, any>;
  constraints?: Record<string, any>;
  tools?: Record<string, any>;
  llm_model?: string;
  llm_provider?: string;
  llm_parameters?: Record<string, any>;
  system_prompt?: string;
  max_iterations?: number;
  timeout_seconds?: number;
  requires_approval?: boolean;
  approval_config?: Record<string, any>;
}, actorId: string): Promise<EnhancedAgent> {
  return apiPost('/private/ai-ml/agents/enhanced', data, {
    params: { actor_id: actorId },
  });
}

export async function listEnhancedAgents(organizationId: string, status?: string, type?: string) {
  return apiGet('/private/ai-ml/agents/enhanced', {
    params: { organization_id: organizationId, status, type },
  });
}

export async function executeEnhancedAgent(agentId: string, data: {
  organization_id: string;
  triggered_by?: string;
  trigger_type?: string;
  trigger_data?: Record<string, any>;
  input?: Record<string, any>;
  requires_approval?: boolean;
}) {
  return apiPost(`/private/ai-ml/agents/enhanced/${agentId}/execute`, data);
}

export async function approveAgentExecution(executionId: string, organizationId: string, userId: string, notes?: string) {
  return apiPost(`/private/ai-ml/agents/enhanced/${executionId}/approve`, { notes }, {
    params: { organization_id: organizationId, user_id: userId },
  });
}

export async function rejectAgentExecution(executionId: string, organizationId: string, userId: string, notes?: string) {
  return apiPost(`/private/ai-ml/agents/enhanced/${executionId}/reject`, { notes }, {
    params: { organization_id: organizationId, user_id: userId },
  });
}