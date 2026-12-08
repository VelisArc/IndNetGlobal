import { apiGet, apiPost, apiPatch, apiDelete } from './api';

/**
 * Client for the MRO & Spare Parts Management backend
 * (`api/v1/private/mro-spare-parts`).
 *
 * Supports MRO work orders, spare part inventory, work order parts
 * allocation, and spare part transaction tracking.
 */

export interface MROWorkOrder {
  id: string;
  organizationId: string;
  workOrderNumber: string;
  title: string;
  description?: string;
  workOrderType: 'preventive' | 'corrective' | 'predictive' | 'inspection' | 'calibration' | 'overhaul';
  status: 'draft' | 'open' | 'in_progress' | 'pending_parts' | 'completed' | 'closed' | 'cancelled';
  priority: 'low' | 'medium' | 'high' | 'critical' | 'emergency';
  assetId?: string;
  assetName?: string;
  assetTag?: string;
  location?: string;
  requestedById?: string;
  assignedToId?: string;
  scheduledDate?: string;
  startedAt?: string;
  completedAt?: string;
  estimatedHours: number;
  actualHours: number;
  estimatedCost: number;
  actualCost: number;
  failureCode?: string;
  resolutionCode?: string;
  notes?: string;
  metadata?: Record<string, any>;
  createdAt: string;
  updatedAt: string;
}

export interface SparePart {
  id: string;
  organizationId: string;
  partNumber: string;
  name: string;
  description?: string;
  category: 'mechanical' | 'electrical' | 'hydraulic' | 'pneumatic' | 'filter' | 'belt' | 'bearing' | 'seal' | 'sensor' | 'electronics' | 'consumable' | 'other';
  status: 'active' | 'inactive' | 'obsolete' | 'discontinued';
  condition: 'new' | 'refurbished' | 'used';
  sku?: string;
  manufacturer?: string;
  manufacturerPartNumber?: string;
  supplierId?: string;
  supplierName?: string;
  unitCost: number;
  unitPrice: number;
  currency: string;
  quantityOnHand: number;
  quantityAllocated: number;
  reorderPoint: number;
  reorderQuantity: number;
  maxStockLevel: number;
  leadTimeDays: number;
  unitOfMeasure?: string;
  storageLocation?: string;
  isCritical: boolean;
  isSerialized: boolean;
  specifications?: Record<string, any>;
  metadata?: Record<string, any>;
  createdAt: string;
  updatedAt: string;
}

export interface MROWorkOrderPart {
  id: string;
  organizationId: string;
  workOrderId: string;
  sparePartId: string;
  partNumber: string;
  partName: string;
  quantity: number;
  unitCost: number;
  totalCost: number;
  usageType: 'installed' | 'returned' | 'scrapped';
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface SparePartTransaction {
  id: string;
  organizationId: string;
  transactionNumber: string;
  transactionType: 'receipt' | 'issue' | 'return' | 'adjustment' | 'scrap' | 'transfer' | 'count';
  status: 'pending' | 'completed' | 'cancelled';
  sparePartId: string;
  workOrderId?: string;
  quantity: number;
  unitCost: number;
  totalCost: number;
  referenceDocument?: string;
  notes?: string;
  performedById?: string;
  fromLocation?: string;
  toLocation?: string;
  transactionDate: string;
  metadata?: Record<string, any>;
  createdAt: string;
  updatedAt: string;
}

export interface MROSparePartsStats {
  totalWorkOrders: number;
  openWorkOrders: number;
  inProgressWorkOrders: number;
  completedWorkOrders: number;
  totalSpareParts: number;
  lowStockParts: number;
  criticalSpareParts: number;
  totalTransactionValue: number;
}

// ---------- MRO Work Orders ----------

export async function createMROWorkOrder(data: {
  title: string;
  description?: string;
  workOrderType: string;
  priority?: string;
  assetId?: string;
  assetName?: string;
  assetTag?: string;
  location?: string;
  scheduledDate?: string;
  estimatedHours?: number;
  estimatedCost?: number;
  failureCode?: string;
  metadata?: Record<string, any>;
}): Promise<MROWorkOrder> {
  return apiPost('/api/v1/private/mro-spare-parts/work-orders', data);
}

export async function listMROWorkOrders(params?: {
  status?: string;
  workOrderType?: string;
  priority?: string;
  assetId?: string;
  assignedToId?: string;
  search?: string;
  page?: number;
  limit?: number;
}): Promise<{ data: MROWorkOrder[]; total: number }> {
  return apiGet('/api/v1/private/mro-spare-parts/work-orders', { params });
}

export async function getMROWorkOrder(id: string): Promise<MROWorkOrder> {
  return apiGet(`/api/v1/private/mro-spare-parts/work-orders/${id}`);
}

export async function updateMROWorkOrder(id: string, data: {
  title?: string;
  description?: string;
  workOrderType?: string;
  status?: string;
  priority?: string;
  assetId?: string;
  assetName?: string;
  location?: string;
  assignedToId?: string;
  scheduledDate?: string;
  estimatedHours?: number;
  estimatedCost?: number;
  failureCode?: string;
  resolutionCode?: string;
  notes?: string;
  metadata?: Record<string, any>;
}): Promise<MROWorkOrder> {
  return apiPatch(`/api/v1/private/mro-spare-parts/work-orders/${id}`, data);
}

export async function deleteMROWorkOrder(id: string): Promise<void> {
  return apiDelete(`/api/v1/private/mro-spare-parts/work-orders/${id}`);
}

export async function startMROWorkOrder(id: string): Promise<MROWorkOrder> {
  return apiPost(`/api/v1/private/mro-spare-parts/work-orders/${id}/start`, {});
}

export async function completeMROWorkOrder(id: string): Promise<MROWorkOrder> {
  return apiPost(`/api/v1/private/mro-spare-parts/work-orders/${id}/complete`, {});
}

export async function addPartToWorkOrder(workOrderId: string, data: {
  sparePartId: string;
  quantity: number;
  unitCost: number;
  usageType?: string;
  notes?: string;
}): Promise<MROWorkOrderPart> {
  return apiPost(`/api/v1/private/mro-spare-parts/work-orders/${workOrderId}/parts`, data);
}

// ---------- Spare Parts ----------

export async function createSparePart(data: {
  partNumber: string;
  name: string;
  description?: string;
  category: string;
  status?: string;
  condition?: string;
  sku?: string;
  manufacturer?: string;
  manufacturerPartNumber?: string;
  supplierId?: string;
  supplierName?: string;
  unitCost?: number;
  unitPrice?: number;
  currency?: string;
  quantityOnHand?: number;
  reorderPoint?: number;
  reorderQuantity?: number;
  maxStockLevel?: number;
  leadTimeDays?: number;
  unitOfMeasure?: string;
  storageLocation?: string;
  isCritical?: boolean;
  isSerialized?: boolean;
  specifications?: Record<string, any>;
  metadata?: Record<string, any>;
}): Promise<SparePart> {
  return apiPost('/api/v1/private/mro-spare-parts/spare-parts', data);
}

export async function listSpareParts(params?: {
  category?: string;
  status?: string;
  condition?: string;
  supplierId?: string;
  search?: string;
  isCritical?: boolean;
  page?: number;
  limit?: number;
}): Promise<{ data: SparePart[]; total: number }> {
  return apiGet('/api/v1/private/mro-spare-parts/spare-parts', { params });
}

export async function getSparePart(id: string): Promise<SparePart> {
  return apiGet(`/api/v1/private/mro-spare-parts/spare-parts/${id}`);
}

export async function updateSparePart(id: string, data: {
  name?: string;
  description?: string;
  category?: string;
  status?: string;
  condition?: string;
  sku?: string;
  manufacturer?: string;
  manufacturerPartNumber?: string;
  supplierId?: string;
  supplierName?: string;
  unitCost?: number;
  unitPrice?: number;
  currency?: string;
  quantityOnHand?: number;
  reorderPoint?: number;
  reorderQuantity?: number;
  maxStockLevel?: number;
  leadTimeDays?: number;
  unitOfMeasure?: string;
  storageLocation?: string;
  isCritical?: boolean;
  isSerialized?: boolean;
  specifications?: Record<string, any>;
  metadata?: Record<string, any>;
}): Promise<SparePart> {
  return apiPatch(`/api/v1/private/mro-spare-parts/spare-parts/${id}`, data);
}

export async function deleteSparePart(id: string): Promise<void> {
  return apiDelete(`/api/v1/private/mro-spare-parts/spare-parts/${id}`);
}

export async function reorderSparePart(id: string, data: {
  quantity: number;
  unitCost: number;
  referenceDocument?: string;
  notes?: string;
}): Promise<SparePart> {
  return apiPost(`/api/v1/private/mro-spare-parts/spare-parts/${id}/reorder`, data);
}

// ---------- Transactions ----------

export async function createSparePartTransaction(data: {
  transactionType: string;
  sparePartId: string;
  workOrderId?: string;
  quantity: number;
  unitCost: number;
  referenceDocument?: string;
  notes?: string;
  fromLocation?: string;
  toLocation?: string;
  transactionDate?: string;
  metadata?: Record<string, any>;
}): Promise<SparePartTransaction> {
  return apiPost('/api/v1/private/mro-spare-parts/transactions', data);
}

export async function listSparePartTransactions(params?: {
  transactionType?: string;
  status?: string;
  sparePartId?: string;
  workOrderId?: string;
  search?: string;
  page?: number;
  limit?: number;
}): Promise<{ data: SparePartTransaction[]; total: number }> {
  return apiGet('/api/v1/private/mro-spare-parts/transactions', { params });
}

export async function updateTransactionStatus(id: string, data: {
  status: string;
}): Promise<SparePartTransaction> {
  return apiPatch(`/api/v1/private/mro-spare-parts/transactions/${id}/status`, data);
}

// ---------- Alerts & Stats ----------

export async function getLowStockAlerts(): Promise<SparePart[]> {
  return apiGet('/api/v1/private/mro-spare-parts/low-stock-alerts');
}

export async function getMROSparePartsStats(): Promise<MROSparePartsStats> {
  return apiGet('/api/v1/private/mro-spare-parts/stats');
}
