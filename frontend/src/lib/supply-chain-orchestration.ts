/**
 * Supply Chain Orchestration Library
 * 
 * Provides APIs and types for supply chain visualization,
 * orchestration, event management, and real-time tracking.
 */

import { api, apiGet, apiPost, apiPut, apiPatch, apiDelete } from './api';

// ============================================================================
// Types
// ============================================================================

export type NodeType = 
  | 'supplier'
  | 'manufacturer'
  | 'distributor'
  | 'warehouse'
  | 'retailer'
  | 'consumer'
  | 'logistics'
  | 'service_provider';

export type NodeStatus = 'active' | 'inactive' | 'suspended' | 'degraded' | 'critical';

export type EdgeType = 
  | 'supply'
  | 'manufacture'
  | 'distribute'
  | 'service'
  | 'logistics'
  | 'data';

export type EdgeStatus = 'active' | 'inactive' | 'blocked' | 'maintenance';

export type EventType = 
  | 'order_created'
  | 'order_confirmed'
  | 'order_cancelled'
  | 'shipment_dispatched'
  | 'delivery_in_transit'
  | 'delivery_delivered'
  | 'delivery_late'
  | 'production_started'
  | 'production_completed'
  | 'quality_inspection'
  | 'quality_approved'
  | 'quality_rejected'
  | 'inventory_update'
  | 'stock_low'
  | 'stock_out'
  | 'supplier_alert'
  | 'disaster'
  | 'maintenance'
  | 'recovery';

export type EventPriority = 'low' | 'medium' | 'high' | 'critical';

export type EventStatus = 'open' | 'acknowledged' | 'resolved' | 'escalated' | 'closed';

export type OrchestrationStatus = 
  | 'draft'
  | 'active'
  | 'paused'
  | 'stopped'
  | 'completed'
  | 'failed';

export interface SupplyChainNode {
  id: string;
  organizationId: string;
  nodeId: string;
  nodeName: string;
  nodeType: NodeType;
  status: NodeStatus;
  location?: {
    latitude?: number;
    longitude?: number;
    address?: string;
    city?: string;
    state?: string;
    country?: string;
    postalCode?: string;
  };
  capabilities?: Record<string, any>[];
  metrics?: {
    capacity?: number;
    utilization?: number;
    leadTime?: number;
    qualityScore?: number;
    reliabilityScore?: number;
    carbonFootprint?: number;
  };
  tierLevel?: number;
  riskLevel?: string;
  riskScore?: number;
  parentNodeId?: string;
  attributes?: Record<string, any>;
  createdAt: Date;
  updatedAt: Date;
  outgoingEdges?: SupplyChainEdge[];
  incomingEdges?: SupplyChainEdge[];
}

export interface SupplyChainEdge {
  id: string;
  organizationId: string;
  fromNodeId: string;
  toNodeId: string;
  fromNode?: SupplyChainNode;
  toNode?: SupplyChainNode;
  edgeId: string;
  edgeType: EdgeType;
  status: EdgeStatus;
  capacity?: number;
  utilization?: number;
  leadTimeDays?: number;
  cost?: number;
  currency?: string;
  constraints?: Record<string, any>;
  performanceMetrics?: {
    onTimeDeliveryRate?: number;
    qualityScore?: number;
    costVariance?: number;
    leadTimeVariance?: number;
  };
  createdAt: Date;
  updatedAt: Date;
}

export interface SupplyChainEvent {
  id: string;
  organizationId: string;
  sourceNodeId: string;
  sourceNode?: SupplyChainNode;
  relatedNodeId?: string;
  relatedNode?: SupplyChainNode;
  eventType: EventType;
  priority: EventPriority;
  eventId: string;
  payload: Record<string, any>;
  impact?: {
    estimatedCost?: number;
    estimatedDelayHours?: number;
    affectedNodes?: string[];
    affectedOrders?: string[];
    affectedShipments?: string[];
  };
  status: EventStatus;
  acknowledgedBy?: string;
  acknowledgedAt?: Date;
  resolvedBy?: string;
  resolvedAt?: Date;
  resolutionNotes?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface SupplyChainOrchestration {
  id: string;
  organizationId: string;
  orchestrationId: string;
  name: string;
  description: string;
  workflowDefinition: {
    nodes: Array<{ id: string; type: string; config: Record<string, any> }>;
    edges: Array<{ source: string; target: string; type: string }>;
  };
  status: OrchestrationStatus;
  triggers?: Array<Record<string, any>>;
  actions?: Array<Record<string, any>>;
  conditions?: Record<string, any>;
  settings?: {
    maxRetries?: number;
    retryDelaySeconds?: number;
    timeoutSeconds?: number;
    concurrencyLimit?: number;
    catchUpOnReconnect?: boolean;
  };
  executionState?: {
    currentStep?: string;
    activeNodes?: string[];
    completedNodes?: string[];
    failedNodes?: string[];
    inProgressNodes?: string[];
    lastUpdated?: Date;
    executionHistory?: Array<{
      nodeId: string;
      status: string;
      startedAt: Date;
      completedAt?: Date;
      durationMs?: number;
      error?: string;
    }>;
  };
  createdAt: Date;
  updatedAt: Date;
  startedBy?: string;
  stoppedBy?: string;
  lastRunAt?: Date;
  completedAt?: Date;
  failureReason?: string;
}

export interface SupplyChainHierarchy {
  nodes: SupplyChainNode[];
  edges: SupplyChainEdge[];
}

// ============================================================================
// API Functions
// ============================================================================

export async function createNode(
  organizationId: string,
  node: Omit<SupplyChainNode, 'id' | 'organizationId' | 'createdAt' | 'updatedAt' | 'outgoingEdges' | 'incomingEdges'>,
): Promise<SupplyChainNode> {
  const response = await apiPost<SupplyChainNode>(
    `/private/supply-chain/nodes?orgId=${encodeURIComponent(organizationId)}`,
    node,
  );
  return response;
}

export async function listNodes(
  organizationId: string,
  params?: {
    nodeType?: NodeType;
    status?: NodeStatus;
    search?: string;
    tierLevel?: number;
    riskLevel?: string;
    page?: number;
    limit?: number;
  },
): Promise<{ data: SupplyChainNode[]; total: number }> {
  const response = await apiGet<{ data: SupplyChainNode[]; total: number }>(
    `/private/supply-chain/nodes?orgId=${encodeURIComponent(organizationId)}`,
    params,
  );
  return response;
}

export async function getNodeById(
  organizationId: string,
  nodeId: string,
): Promise<SupplyChainNode> {
  const response = await apiGet<SupplyChainNode>(
    `/private/supply-chain/nodes/${nodeId}?orgId=${encodeURIComponent(organizationId)}`,
  );
  return response;
}

export async function getNodeByNodeId(
  organizationId: string,
  nodeId: string,
): Promise<SupplyChainNode> {
  const response = await apiGet<SupplyChainNode>(
    `/private/supply-chain/nodes/${nodeId}/nodeId?orgId=${encodeURIComponent(organizationId)}`,
  );
  return response;
}

export async function updateNode(
  organizationId: string,
  nodeId: string,
  updates: Partial<SupplyChainNode>,
): Promise<SupplyChainNode> {
  const response = await apiPatch<SupplyChainNode>(
    `/private/supply-chain/nodes/${nodeId}?orgId=${encodeURIComponent(organizationId)}`,
    updates,
  );
  return response;
}

export async function deleteNode(
  organizationId: string,
  nodeId: string,
): Promise<void> {
  await apiDelete(
    `/private/supply-chain/nodes/${nodeId}?orgId=${encodeURIComponent(organizationId)}`,
  );
}

export async function getNodeHierarchy(
  organizationId: string,
  rootNodeId: string,
  maxDepth?: number,
): Promise<SupplyChainHierarchy> {
  const params = maxDepth ? { maxDepth } : undefined;
  const response = await apiGet<SupplyChainHierarchy>(
    `/private/supply-chain/nodes/${rootNodeId}/hierarchy?orgId=${encodeURIComponent(organizationId)}`,
    params,
  );
  return response;
}

// Edge operations
export async function createEdge(
  organizationId: string,
  edge: Omit<SupplyChainEdge, 'id' | 'organizationId' | 'createdAt' | 'updatedAt' | 'fromNode' | 'toNode'>,
): Promise<SupplyChainEdge> {
  const response = await apiPost<SupplyChainEdge>(
    `/private/supply-chain/edges?orgId=${encodeURIComponent(organizationId)}`,
    edge,
  );
  return response;
}

export async function listEdges(
  organizationId: string,
  params?: {
    fromNodeId?: string;
    toNodeId?: string;
    edgeType?: EdgeType;
    status?: EdgeStatus;
    page?: number;
    limit?: number;
  },
): Promise<{ data: SupplyChainEdge[]; total: number }> {
  const response = await apiGet<{ data: SupplyChainEdge[]; total: number }>(
    `/private/supply-chain/edges?orgId=${encodeURIComponent(organizationId)}`,
    params,
  );
  return response;
}

export async function getEdgeById(
  organizationId: string,
  edgeId: string,
): Promise<SupplyChainEdge> {
  const response = await apiGet<SupplyChainEdge>(
    `/private/supply-chain/edges/${edgeId}?orgId=${encodeURIComponent(organizationId)}`,
  );
  return response;
}

export async function updateEdge(
  organizationId: string,
  edgeId: string,
  updates: Partial<SupplyChainEdge>,
): Promise<SupplyChainEdge> {
  const response = await apiPatch<SupplyChainEdge>(
    `/private/supply-chain/edges/${edgeId}?orgId=${encodeURIComponent(organizationId)}`,
    updates,
  );
  return response;
}

export async function deleteEdge(
  organizationId: string,
  edgeId: string,
): Promise<void> {
  await apiDelete(
    `/private/supply-chain/edges/${edgeId}?orgId=${encodeURIComponent(organizationId)}`,
  );
}

// Event operations
export async function createEvent(
  organizationId: string,
  event: Omit<SupplyChainEvent, 'id' | 'organizationId' | 'createdAt' | 'updatedAt' | 'sourceNode' | 'relatedNode'>,
): Promise<SupplyChainEvent> {
  const response = await apiPost<SupplyChainEvent>(
    `/private/supply-chain/events?orgId=${encodeURIComponent(organizationId)}`,
    event,
  );
  return response;
}

export async function listEvents(
  organizationId: string,
  params?: {
    eventType?: EventType;
    priority?: EventPriority;
    status?: EventStatus;
    sourceNodeId?: string;
    page?: number;
    limit?: number;
  },
): Promise<{ data: SupplyChainEvent[]; total: number }> {
  const response = await apiGet<{ data: SupplyChainEvent[]; total: number }>(
    `/private/supply-chain/events?orgId=${encodeURIComponent(organizationId)}`,
    params,
  );
  return response;
}

export async function getEventById(
  organizationId: string,
  eventId: string,
): Promise<SupplyChainEvent> {
  const response = await apiGet<SupplyChainEvent>(
    `/private/supply-chain/events/${eventId}?orgId=${encodeURIComponent(organizationId)}`,
  );
  return response;
}

export async function acknowledgeEvent(
  organizationId: string,
  eventId: string,
): Promise<SupplyChainEvent> {
  const response = await apiPatch<SupplyChainEvent>(
    `/private/supply-chain/events/${eventId}/acknowledge?orgId=${encodeURIComponent(organizationId)}`,
    {},
  );
  return response;
}

export async function resolveEvent(
  organizationId: string,
  eventId: string,
  resolutionNotes?: string,
): Promise<SupplyChainEvent> {
  const response = await apiPatch<SupplyChainEvent>(
    `/private/supply-chain/events/${eventId}/resolve?orgId=${encodeURIComponent(organizationId)}`,
    { resolutionNotes },
  );
  return response;
}

// Orchestration operations
export async function createOrchestration(
  organizationId: string,
  orchestration: Omit<SupplyChainOrchestration, 'id' | 'organizationId' | 'createdAt' | 'updatedAt' | 'startedBy' | 'stoppedBy' | 'lastRunAt' | 'completedAt' | 'failureReason'>,
): Promise<SupplyChainOrchestration> {
  const response = await apiPost<SupplyChainOrchestration>(
    `/private/supply-chain/orchestrations?orgId=${encodeURIComponent(organizationId)}`,
    orchestration,
  );
  return response;
}

export async function listOrchestrations(
  organizationId: string,
  params?: {
    status?: OrchestrationStatus;
    search?: string;
    page?: number;
    limit?: number;
  },
): Promise<{ data: SupplyChainOrchestration[]; total: number }> {
  const response = await apiGet<{ data: SupplyChainOrchestration[]; total: number }>(
    `/private/supply-chain/orchestrations?orgId=${encodeURIComponent(organizationId)}`,
    params,
  );
  return response;
}

export async function getOrchestrationById(
  organizationId: string,
  orchestrationId: string,
): Promise<SupplyChainOrchestration> {
  const response = await apiGet<SupplyChainOrchestration>(
    `/private/supply-chain/orchestrations/${orchestrationId}?orgId=${encodeURIComponent(organizationId)}`,
  );
  return response;
}

export async function startOrchestration(
  organizationId: string,
  orchestrationId: string,
): Promise<SupplyChainOrchestration> {
  const response = await apiPost<SupplyChainOrchestration>(
    `/private/supply-chain/orchestrations/${orchestrationId}/start?orgId=${encodeURIComponent(organizationId)}`,
    {},
  );
  return response;
}

export async function stopOrchestration(
  organizationId: string,
  orchestrationId: string,
  reason?: string,
): Promise<SupplyChainOrchestration> {
  const response = await apiPost<SupplyChainOrchestration>(
    `/private/supply-chain/orchestrations/${orchestrationId}/stop?orgId=${encodeURIComponent(organizationId)}`,
    { reason },
  );
  return response;
}

export async function pauseOrchestration(
  organizationId: string,
  orchestrationId: string,
): Promise<SupplyChainOrchestration> {
  const response = await apiPost<SupplyChainOrchestration>(
    `/private/supply-chain/orchestrations/${orchestrationId}/pause?orgId=${encodeURIComponent(organizationId)}`,
    {},
  );
  return response;
}

export async function completeOrchestration(
  organizationId: string,
  orchestrationId: string,
): Promise<SupplyChainOrchestration> {
  const response = await apiPost<SupplyChainOrchestration>(
    `/private/supply-chain/orchestrations/${orchestrationId}/complete?orgId=${encodeURIComponent(organizationId)}`,
    {},
  );
  return response;
}

// ============================================================================
// Utilities
// ============================================================================

export function getNodeTypeName(nodeType: NodeType): string {
  const names: Record<NodeType, string> = {
    supplier: 'Supplier',
    manufacturer: 'Manufacturer',
    distributor: 'Distributor',
    warehouse: 'Warehouse',
    retailer: 'Retailer',
    consumer: 'Consumer',
    logistics: 'Logistics Provider',
    service_provider: 'Service Provider',
  };
  return names[nodeType] || nodeType;
}

export function getEventPriorityColor(priority: EventPriority): string {
  const colors: Record<EventPriority, string> = {
    low: 'bg-green-100 text-green-800',
    medium: 'bg-yellow-100 text-yellow-800',
    high: 'bg-orange-100 text-orange-800',
    critical: 'bg-red-100 text-red-800',
  };
  return colors[priority] || 'bg-gray-100 text-gray-800';
}

export function getOrchestrationStatusColor(status: OrchestrationStatus): string {
  const colors: Record<OrchestrationStatus, string> = {
    draft: 'bg-slate-100 text-slate-800',
    active: 'bg-green-100 text-green-800',
    paused: 'bg-yellow-100 text-yellow-800',
    stopped: 'bg-gray-100 text-gray-800',
    completed: 'bg-emerald-100 text-emerald-800',
    failed: 'bg-red-100 text-red-800',
  };
  return colors[status] || 'bg-slate-100 text-slate-800';
}
// ============================================================================
// Backwards-compatible aliases used by the orchestration dashboards.
// ============================================================================

export type CreateSupplyChainOrchestrationDto = Omit<SupplyChainOrchestration, 'id' | 'organizationId' | 'orchestrationId' | 'status' | 'createdAt' | 'updatedAt' | 'startedBy' | 'stoppedBy' | 'lastRunAt' | 'completedAt' | 'failureReason'> & {
  orchestrationId?: string;
  status?: OrchestrationStatus;
};

export const scoListNodes = listNodes;
export const scoListEvents = listEvents;
export const scoListOrchestrations = listOrchestrations;
