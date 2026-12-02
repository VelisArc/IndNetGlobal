import { apiClient } from '@/lib/api-client';
import type { BatchJob, BatchJobStatus, BatchJobPriority } from './types';

/**
 * AI Batch Processing API Client
 * Provides operations for batch processing documents, RFQs, suppliers, and generating recommendations
 */

// ==================== Document Batch Processing ====================

export interface BatchProcessDocumentsParams {
  document_ids: string[];
  extract_entities?: boolean;
  extract_sentiment?: boolean;
  extract_risks?: boolean;
  extract_opportunities?: boolean;
  batch_size?: number;
}

export interface BatchProcessDocumentsResult {
  processed: number;
  results: Array<{
    document_id: string;
    status: 'success' | 'failed' | 'skipped';
    insights?: Record<string, any>;
    error?: string;
  }>;
  summary: {
    total_entities_found: number;
    avg_sentiment_score: number;
    risk_flags_identified: number;
    opportunities_found: number;
  };
}

export async function batchProcessDocuments(
  params: BatchProcessDocumentsParams
): Promise<BatchProcessDocumentsResult> {
  return apiClient.post('/api/v1/private/ai/batch/documents/process', params);
}

// ==================== RFQ Batch Processing ====================

export interface BatchProcessRFQsParams {
  rfq_ids: string[];
  compare_suppliers?: boolean;
  forecast_pricing?: boolean;
  identify_optimal_solutions?: boolean;
}

export interface BatchProcessRFQsResult {
  processed: number;
  comparisons: Array<{
    rfq_id: string;
    status: 'success' | 'failed';
    comparison?: Record<string, any>;
    error?: string;
  }>;
  pricing_forecasts?: Array<{
    rfq_id: string;
    predicted_price_range: [number, number];
    confidence: number;
  }>;
}

export async function batchProcessRFQs(
  params: BatchProcessRFQsParams
): Promise<BatchProcessRFQsResult> {
  return apiClient.post('/api/v1/private/ai/batch/rfqs/process', params);
}

// ==================== Supplier Portfolio Analysis ====================

export interface BatchAnalyzeSuppliersParams {
  supplier_ids: string[];
  risk_weight?: number;
  performance_weight?: number;
  financial_health_weight?: number;
}

export interface BatchAnalyzeSuppliersResult {
  analyzed: number;
  results: Array<{
    supplier_id: string;
    supplier_name: string;
    overall_score: number;
    risk_score: number;
    performance_score: number;
    health_score: number;
    recommendations: string[];
  }>;
  portfolio_insights: {
    avg_risk_score: number;
    avg_performance_score: number;
    concentration_risks: Array<{ supplier_id: string; level: string }>;
    diversification_opportunities: string[];
  };
}

export async function batchAnalyzeSuppliers(
  params: BatchAnalyzeSuppliersParams
): Promise<BatchAnalyzeSuppliersResult> {
  return apiClient.post('/api/v1/private/ai/batch/suppliers/analyze', params);
}

// ==================== Procurement Recommendations ====================

export interface BatchGenerateRecommendationsParams {
  category_ids: string[];
  time_horizon?: '30_days' | '90_days' | '1_year';
  include_alternative_sourcing?: boolean;
}

export interface BatchGenerateRecommendationsResult {
  generated: number;
  recommendations: Array<{
    category_id: string;
    category_name?: string;
    recommendations: Array<{
      type: 'sourcing_optimization' | 'cost_reduction' | 'risk_mitigation' | 'sustainability';
      priority: 'high' | 'medium' | 'low';
      description: string;
      estimated_savings?: number;
      implementer?: string;
    }>;
    confidence_score: number;
  }>;
}

export async function batchGenerateRecommendations(
  params: BatchGenerateRecommendationsParams
): Promise<BatchGenerateRecommendationsResult> {
  return apiClient.post('/api/v1/private/ai/batch/recommendations/generate', params);
}

// ==================== Batch Job Management ====================

export interface CreateBatchJobParams {
  job_type: 'document_processing' | 'rfq_analysis' | 'supplier_analysis' | 'recommendation_generation';
  input_ids: string[];
  parameters?: Record<string, any>;
  priority?: 'high' | 'medium' | 'low';
}

export interface BatchJobSummary {
  id: string;
  organization_id: string;
  job_type: string;
  status: BatchJobStatus;
  priority: BatchJobPriority;
  input_ids: string[];
  total_items: number;
  processed_items: number;
  progress: number;
  created_at: string;
  completed_at?: string;
  error?: string;
}

export async function createBatchJob(params: CreateBatchJobParams): Promise<BatchJobSummary> {
  return apiClient.post('/api/v1/private/ai/batch/jobs', params);
}

export interface ListBatchJobsFilters {
  status?: BatchJobStatus | 'all';
  job_type?: string;
  page?: number;
  limit?: number;
}

export interface ListBatchJobsResult {
  data: BatchJobSummary[];
  total: number;
  page: number;
  limit: number;
}

export async function listBatchJobs(filters?: ListBatchJobsFilters): Promise<ListBatchJobsResult> {
  return apiClient.get('/api/v1/private/ai/batch/jobs', { params: filters });
}

export async function getBatchJob(jobId: string): Promise<BatchJobSummary> {
  return apiClient.get(`/api/v1/private/ai/batch/jobs/${jobId}`);
}

export async function cancelBatchJob(jobId: string): Promise<{ cancelled: boolean; job_id: string }> {
  return apiClient.post(`/api/v1/private/ai/batch/jobs/${jobId}/cancel`);
}

// ==================== Advanced AI Tools ====================

export async function extractEntities(
  text: string,
  entityTypes?: string[]
): Promise<{
  items: Array<{ type: string; name: string; value: string; confidence: number }>;
  count: number;
}> {
  return apiClient.post('/api/v1/private/ai/tools/extract-entities', {
    text,
    entity_types: entityTypes,
  });
}

export async function analyzeSentiment(text: string): Promise<{
  sentiment: 'positive' | 'negative' | 'neutral' | 'mixed';
  score: number;
  magnitude: number;
  emotions: Record<string, number>;
}> {
  return apiClient.post('/api/v1/private/ai/tools/analyze-sentiment', { text });
}

export async function identifyRisks(
  text: string,
  riskTypes?: string[]
): Promise<{ risks: Array<{ category: string; description: string; severity: string; score: number }> }> {
  return apiClient.post('/api/v1/private/ai/tools/identify-risks', { text, risk_types: riskTypes });
}

export async function identifyOpportunities(text: string): Promise<{
  opportunities: Array<{
    type: string;
    description: string;
    priority: 'high' | 'medium' | 'low';
    estimated_savings?: number;
  }>;
}> {
  return apiClient.post('/api/v1/private/ai/tools/identify-opportunities', { text });
}

export async function analyzeCategory(categoryId: string): Promise<{
  category_id: string;
  category_name: string;
  risk_level: 'low' | 'medium' | 'high';
  savings_potential: number;
  supplier_concentration: number;
  market_trend: string;
  recommendations: string[];
  confidence_score: number;
}> {
  return apiClient.post('/api/v1/private/ai/tools/analyze-category', { category_id: categoryId });
}

export async function analyzeSupplierHealth(supplierId: string): Promise<{
  supplier_id: string;
  supplier_name: string;
  risk_score: number;
  performance_score: number;
  financial_health_score: number;
  compliance_score: number;
  recommendations: string[];
}> {
  return apiClient.post('/api/v1/private/ai/tools/analyze-supplier-health', { supplier_id: supplierId });
}

export async function analyzeRFQComparison(rfqId: string): Promise<{
  rfq_id: string;
  supplier_comparisons: Array<{
    supplier_id: string;
    supplier_name: string;
    price_score: number;
    quality_score: number;
    lead_time_score: number;
    compliance_score: number;
    total_score: number;
  }>;
  recommended_suppliers: string[];
  price_variance: number;
  best_value_supplier: string;
}> {
  return apiClient.post('/api/v1/private/ai/tools/analyze-rfq-comparison', { rfq_id: rfqId });
}

export async function forecastPricing(rfqId: string): Promise<{
  rfq_id: string;
  range: [number, number];
  confidence: number;
  factors: string[];
}> {
  return apiClient.post('/api/v1/private/ai/tools/forecast-pricing', { rfq_id: rfqId });
}

export async function optimizeSupplierSelection(
  rfqId: string,
  criteria?: Record<string, any>
): Promise<{
  rfq_id: string;
  optimization_method: string;
  selected_suppliers: Array<{ supplier_id: string; score: number; rationale: string }>;
  trade_offs: Array<{ factor: string; gain: number; loss: number }>;
  alternative_options: string[];
}> {
  return apiClient.post('/api/v1/private/ai/tools/optimize-supplier-selection', {
    rfq_id: rfqId,
    optimization_criteria: criteria,
  });
}

export async function generateProcurementInsights(
  params: Record<string, any>
): Promise<{
  insights: Array<{
    id: string;
    type: 'cost_savings' | 'risk' | 'opportunity' | 'compliance' | 'quality';
    title: string;
    description: string;
    impact_score: number;
    priority: 'high' | 'medium' | 'low';
    recommendation: string;
  }>;
  summary: {
    total_insights: number;
    high_priority: number;
    medium_priority: number;
    low_priority: number;
  };
}> {
  return apiClient.post('/api/v1/private/ai/tools/generate-procurement-insights', params);
}

export async function predictSupplierFailure(supplierId: string): Promise<{
  supplier_id: string;
  failure_probability: number;
  risk_factors: Array<{ factor: string; weight: number }>;
  timeline: { early_warning: Date; critical_period: Date };
  mitigation_actions: string[];
  confidence: number;
}> {
  return apiClient.post('/api/v1/private/ai/tools/predict-supplier-failure', { supplier_id: supplierId });
}

export async function generateContractAnalysis(contractId: string): Promise<{
  contract_id: string;
  risk_assessment: { financial_risk: number; compliance_risk: number; termination_risk: number; renewal_risk: number };
  key_clauses?: Array<{ clause: string; summary: string; risk_level: string }>;
  obligations_count: number;
  recommendations: string[];
}> {
  return apiClient.post('/api/v1/private/ai/tools/generate-contract-analysis', { contract_id: contractId });
}