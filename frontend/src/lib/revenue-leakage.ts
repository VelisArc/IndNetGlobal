import { apiGet, apiPost, apiPatch, apiDelete } from './api';

/**
 * Client for the Revenue Leakage Detection backend
 * (`api/v1/private/revenue-leakage`).
 *
 * Supports revenue leakage case management, line items, status/workflow
 * transitions, and automated leakage detection.
 */

export interface RevenueLeakageCase {
  id: string;
  organizationId: string;
  caseNumber: string;
  leakageType: string;
  status: 'open' | 'investigating' | 'confirmed' | 'recovered' | 'written_off' | 'false_positive';
  severity: 'low' | 'medium' | 'high' | 'critical';
  title: string;
  description: string;
  estimatedLeakageAmount: number;
  recoveredAmount: number;
  confirmedLeakageAmount: number;
  customerId?: string;
  customerName?: string;
  contractId?: string;
  contractName?: string;
  invoiceId?: string;
  invoiceNumber?: string;
  currency: string;
  ownerId?: string;
  assignedToId?: string;
  detectedAt: string;
  resolvedAt?: string;
  rootCause?: string;
  resolutionNotes?: string;
  evidence?: Record<string, any>;
  metadata?: Record<string, any>;
  createdAt: string;
  updatedAt: string;
}

export interface RevenueLeakageLineItem {
  id: string;
  organizationId: string;
  caseId: string;
  lineType: string;
  description: string;
  expectedAmount: number;
  actualAmount: number;
  leakageAmount: number;
  sourceDocumentId?: string;
  sourceDocumentNumber?: string;
  transactionDate?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface RevenueLeakageStats {
  totalCases: number;
  openCases: number;
  investigatingCases: number;
  confirmedCases: number;
  recoveredCases: number;
  writtenOffCases: number;
  falsePositiveCases: number;
  totalEstimatedLeakage: number;
  totalRecoveredAmount: number;
  totalConfirmedLeakage: number;
  criticalCases: number;
}

// ---------- Cases ----------

export async function createRevenueLeakageCase(data: {
  leakageType: string;
  status?: string;
  severity?: string;
  title: string;
  description: string;
  estimatedLeakageAmount: number;
  customerId?: string;
  customerName?: string;
  contractId?: string;
  contractName?: string;
  invoiceId?: string;
  invoiceNumber?: string;
  currency?: string;
  ownerId?: string;
  assignedToId?: string;
  evidence?: Record<string, any>;
  metadata?: Record<string, any>;
}): Promise<RevenueLeakageCase> {
  return apiPost('/api/v1/private/revenue-leakage/cases', data);
}

export async function listRevenueLeakageCases(params?: {
  status?: string;
  leakageType?: string;
  severity?: string;
  customerId?: string;
  contractId?: string;
  ownerId?: string;
  assignedToId?: string;
  search?: string;
  page?: number;
  limit?: number;
}): Promise<{ data: RevenueLeakageCase[]; total: number }> {
  return apiGet('/api/v1/private/revenue-leakage/cases', { params });
}

export async function getRevenueLeakageCase(id: string): Promise<RevenueLeakageCase> {
  return apiGet(`/api/v1/private/revenue-leakage/cases/${id}`);
}

export async function updateRevenueLeakageCase(id: string, data: {
  title?: string;
  description?: string;
  leakageType?: string;
  status?: string;
  severity?: string;
  estimatedLeakageAmount?: number;
  confirmedLeakageAmount?: number;
  customerId?: string;
  customerName?: string;
  contractId?: string;
  contractName?: string;
  invoiceId?: string;
  invoiceNumber?: string;
  currency?: string;
  ownerId?: string;
  assignedToId?: string;
  rootCause?: string;
  resolutionNotes?: string;
  evidence?: Record<string, any>;
  metadata?: Record<string, any>;
}): Promise<RevenueLeakageCase> {
  return apiPatch(`/api/v1/private/revenue-leakage/cases/${id}`, data);
}

export async function deleteRevenueLeakageCase(id: string): Promise<void> {
  return apiDelete(`/api/v1/private/revenue-leakage/cases/${id}`);
}

// ---------- Line Items ----------

export async function addLeakageLineItem(caseId: string, data: {
  lineType: string;
  description: string;
  expectedAmount: number;
  actualAmount: number;
  sourceDocumentId?: string;
  sourceDocumentNumber?: string;
  transactionDate?: string;
  notes?: string;
}): Promise<RevenueLeakageLineItem> {
  return apiPost(`/api/v1/private/revenue-leakage/cases/${caseId}/line-items`, data);
}

// ---------- Case Status ----------

export async function updateLeakageCaseStatus(id: string, data: {
  status: string;
  recoveredAmount?: number;
  rootCause?: string;
  resolutionNotes?: string;
}): Promise<RevenueLeakageCase> {
  return apiPatch(`/api/v1/private/revenue-leakage/cases/${id}/status`, data);
}

// ---------- Detection ----------

export async function runLeakageDetection(data: {
  customerId?: string;
  contractId?: string;
  fromDate?: string;
  toDate?: string;
  autoCreateCases?: boolean;
}): Promise<{ casesCreated: number; totalLeakageAmount: number }> {
  return apiPost('/api/v1/private/revenue-leakage/detect', data);
}

// ---------- Stats ----------

export async function getRevenueLeakageStats(): Promise<RevenueLeakageStats> {
  return apiGet('/api/v1/private/revenue-leakage/stats');
}
