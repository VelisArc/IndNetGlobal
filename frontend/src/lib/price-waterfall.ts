import { apiGet, apiPost, apiPatch, apiDelete } from './api';

/**
 * Client for the Price Waterfall & Margin Leakage backend
 * (`api/v1/private/price-waterfall`).
 *
 * Supports price waterfall analysis creation, step management,
 * margin leakage detection, and price override approval workflows.
 */

export interface PriceWaterfallAnalysis {
  id: string;
  organizationId: string;
  analysisNumber: string;
  name: string;
  description?: string;
  customerId?: string;
  customerName?: string;
  productId?: string;
  productName?: string;
  productCategory?: string;
  periodStart: string;
  periodEnd: string;
  currency: string;
  listPrice: number;
  totalDeductions: number;
  pocketPrice: number;
  pocketMarginPct: number;
  targetMarginPct: number;
  status: 'draft' | 'in_progress' | 'complete' | 'actioned';
  totalLeakageAmount: number;
  ownerId?: string;
  metadata?: Record<string, any>;
  createdAt: string;
  updatedAt: string;
}

export interface PriceWaterfallStep {
  id: string;
  organizationId: string;
  analysisId: string;
  sequence: number;
  stepType: string;
  label: string;
  driver?: string;
  referenceDocument?: string;
  amount: number;
  cumulativeAmount: number;
  percentOfList: number;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface MarginLeakageFinding {
  id: string;
  organizationId: string;
  analysisId?: string;
  leakageType: string;
  description: string;
  rootCause?: string;
  amountAtRisk: number;
  recoveredAmount: number;
  severity: 'low' | 'medium' | 'high' | 'critical';
  status: 'open' | 'investigating' | 'recovered' | 'written_off' | 'false_positive';
  customerName?: string;
  productName?: string;
  ownerId?: string;
  detectedAt: string;
  resolvedAt?: string;
  evidence?: Record<string, any>;
  createdAt: string;
  updatedAt: string;
}

export interface PriceOverrideAudit {
  id: string;
  organizationId: string;
  overrideNumber: string;
  productId: string;
  productName?: string;
  sku?: string;
  customerId?: string;
  customerName?: string;
  requestedById: string;
  approvedById?: string;
  listPrice: number;
  overridePrice: number;
  discountPct: number;
  marginImpactPct: number;
  quantity: number;
  totalMarginImpact: number;
  reason: string;
  status: 'pending' | 'approved' | 'rejected' | 'expired' | 'revoked';
  currency: string;
  requestedAt: string;
  approvedAt?: string;
  expiresAt?: string;
  approvalNotes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PriceWaterfallStats {
  totalAnalyses: number;
  completedAnalyses: number;
  totalLeakageAmount: number;
  totalRecoveredAmount: number;
  openFindings: number;
  criticalFindings: number;
  pendingOverrides: number;
  averagePocketMarginPct: number;
}

// ---------- Analyses ----------

export async function createWaterfallAnalysis(data: {
  name: string;
  description?: string;
  customerId?: string;
  customerName?: string;
  productId?: string;
  productName?: string;
  productCategory?: string;
  periodStart: string;
  periodEnd: string;
  currency?: string;
  listPrice: number;
  targetMarginPct?: number;
  metadata?: Record<string, any>;
}): Promise<PriceWaterfallAnalysis> {
  return apiPost('/api/v1/private/price-waterfall/analyses', data);
}

export async function listWaterfallAnalyses(params?: {
  status?: string;
  customerId?: string;
  productId?: string;
  search?: string;
  page?: number;
  limit?: number;
}): Promise<{ data: PriceWaterfallAnalysis[]; total: number }> {
  return apiGet('/api/v1/private/price-waterfall/analyses', { params });
}

export async function getWaterfallAnalysis(id: string): Promise<PriceWaterfallAnalysis> {
  return apiGet(`/api/v1/private/price-waterfall/analyses/${id}`);
}

export async function updateWaterfallAnalysis(id: string, data: {
  name?: string;
  description?: string;
  periodStart?: string;
  periodEnd?: string;
  listPrice?: number;
  targetMarginPct?: number;
  status?: string;
  metadata?: Record<string, any>;
}): Promise<PriceWaterfallAnalysis> {
  return apiPatch(`/api/v1/private/price-waterfall/analyses/${id}`, data);
}

export async function deleteWaterfallAnalysis(id: string): Promise<void> {
  return apiDelete(`/api/v1/private/price-waterfall/analyses/${id}`);
}

// ---------- Steps ----------

export async function addWaterfallStep(analysisId: string, data: {
  stepType: string;
  label: string;
  driver?: string;
  referenceDocument?: string;
  amount: number;
  notes?: string;
}): Promise<PriceWaterfallStep> {
  return apiPost(`/api/v1/private/price-waterfall/analyses/${analysisId}/steps`, data);
}

export async function addWaterfallStepsBulk(analysisId: string, data: {
  steps: Array<{
    stepType: string;
    label: string;
    driver?: string;
    referenceDocument?: string;
    amount: number;
    notes?: string;
  }>;
}): Promise<PriceWaterfallStep[]> {
  return apiPost(`/api/v1/private/price-waterfall/analyses/${analysisId}/steps/bulk`, data);
}

export async function completeWaterfallAnalysis(analysisId: string): Promise<PriceWaterfallAnalysis> {
  return apiPost(`/api/v1/private/price-waterfall/analyses/${analysisId}/complete`, {});
}

// ---------- Leakage Findings ----------

export async function listLeakageFindings(params?: {
  leakageType?: string;
  severity?: string;
  status?: string;
  search?: string;
  page?: number;
  limit?: number;
}): Promise<{ data: MarginLeakageFinding[]; total: number }> {
  return apiGet('/api/v1/private/price-waterfall/leakage-findings', { params });
}

export async function updateLeakageFindingStatus(id: string, data: {
  status: string;
  recoveredAmount?: number;
  rootCause?: string;
  notes?: string;
}): Promise<MarginLeakageFinding> {
  return apiPatch(`/api/v1/private/price-waterfall/leakage-findings/${id}/status`, data);
}

// ---------- Price Overrides ----------

export async function createPriceOverride(data: {
  productId: string;
  productName?: string;
  sku?: string;
  customerId?: string;
  customerName?: string;
  listPrice: number;
  overridePrice: number;
  quantity?: number;
  reason: string;
  currency?: string;
  expiresAt?: string;
}): Promise<PriceOverrideAudit> {
  return apiPost('/api/v1/private/price-waterfall/price-overrides', data);
}

export async function listPriceOverrides(params?: {
  status?: string;
  customerId?: string;
  productId?: string;
  page?: number;
  limit?: number;
}): Promise<{ data: PriceOverrideAudit[]; total: number }> {
  return apiGet('/api/v1/private/price-waterfall/price-overrides', { params });
}

export async function reviewPriceOverride(id: string, data: {
  decision: 'approved' | 'rejected';
  approvalNotes?: string;
}): Promise<PriceOverrideAudit> {
  return apiPost(`/api/v1/private/price-waterfall/price-overrides/${id}/review`, data);
}

// ---------- Detection & Stats ----------

export async function autoDetectLeakage(): Promise<{ created: number; totalAmount: number }> {
  return apiPost('/api/v1/private/price-waterfall/auto-detect-leakage', {});
}

export async function getPriceWaterfallStats(): Promise<PriceWaterfallStats> {
  return apiGet('/api/v1/private/price-waterfall/stats');
}
