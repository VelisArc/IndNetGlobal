'use client';

export interface WorkflowTrigger {
  id: string;
  type: 'event' | 'schedule' | 'webhook' | 'manual' | 'condition';
  event?: string;
  schedule?: string;
  webhookUrl?: string;
  conditions?: WorkflowCondition[];
  description: string;
}

export interface WorkflowCondition {
  id: string;
  field: string;
  operator: 'equals' | 'not_equals' | 'contains' | 'not_contains' | 'greater_than' | 'less_than' | 'in' | 'not_in' | 'is_empty' | 'is_not_empty';
  value: any;
  logicalOperator?: 'AND' | 'OR';
}

export interface WorkflowAction {
  id: string;
  type: 'api_call' | 'notification' | 'email' | 'sms' | 'webhook' | 'create_record' | 'update_record' | 'delete_record' | 'assign_task' | 'approve' | 'reject' | 'escalate' | 'delay' | 'branch' | 'loop' | 'script';
  name: string;
  description: string;
  config: Record<string, any>;
  retryPolicy?: RetryPolicy;
  timeout?: number;
  continueOnError?: boolean;
}

export interface RetryPolicy {
  maxAttempts: number;
  backoffMultiplier: number;
  initialDelayMs: number;
  maxDelayMs: number;
  retryableErrors?: string[];
}

export interface WorkflowNode {
  id: string;
  type: 'trigger' | 'action' | 'condition' | 'parallel' | 'merge' | 'delay' | 'approval';
  position: { x: number; y: number };
  data: WorkflowTrigger | WorkflowAction | WorkflowCondition | any;
  connections: string[];
}

export interface WorkflowEdge {
  id: string;
  source: string;
  target: string;
  sourceHandle?: string;
  targetHandle?: string;
  condition?: string;
  label?: string;
}

export interface WorkflowDefinition {
  id: string;
  name: string;
  description: string;
  version: string;
  status: 'draft' | 'active' | 'paused' | 'archived' | 'error';
  category: string;
  tags: string[];
  trigger: WorkflowTrigger;
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
  variables: WorkflowVariable[];
  secrets: string[];
  settings: WorkflowSettings;
  createdAt: Date;
  updatedAt: Date;
  createdBy: string;
  lastRunAt?: Date;
  runCount: number;
  successCount: number;
  errorCount: number;
}

export interface WorkflowVariable {
  id: string;
  name: string;
  type: 'string' | 'number' | 'boolean' | 'object' | 'array' | 'secret';
  defaultValue?: any;
  description: string;
  required: boolean;
  scope: 'global' | 'local' | 'input' | 'output';
}

export interface WorkflowSettings {
  maxConcurrentRuns: number;
  timeoutMinutes: number;
  enableLogging: boolean;
  logLevel: 'debug' | 'info' | 'warn' | 'error';
  notifyOnSuccess: boolean;
  notifyOnFailure: boolean;
  notificationChannels: string[];
  retryFailedRuns: boolean;
  maxRetries: number;
}

export interface WorkflowExecution {
  id: string;
  workflowId: string;
  workflowVersion: string;
  status: 'pending' | 'running' | 'completed' | 'failed' | 'cancelled' | 'waiting_approval';
  triggerData: Record<string, any>;
  variables: Record<string, any>;
  currentNodeId?: string;
  completedNodes: string[];
  failedNodeId?: string;
  error?: string;
  startedAt: Date;
  completedAt?: Date;
  durationMs?: number;
  logs: WorkflowLog[];
  context: Record<string, any>;
}

export interface WorkflowLog {
  id: string;
  executionId: string;
  nodeId: string;
  nodeName: string;
  level: 'debug' | 'info' | 'warn' | 'error';
  message: string;
  data?: Record<string, any>;
  timestamp: Date;
  durationMs?: number;
}

export interface WorkflowTemplate {
  id: string;
  name: string;
  description: string;
  category: string;
  icon: string;
  tags: string[];
  definition: Partial<WorkflowDefinition>;
  isOfficial: boolean;
  createdBy: string;
  usageCount: number;
  rating: number;
}

export const WORKFLOW_TEMPLATES: WorkflowTemplate[] = [
  {
    id: 'auto-approve-small-po',
    name: 'Auto-Approve Small POs',
    description: 'Automatically approve purchase orders under a threshold from preferred suppliers',
    category: 'Procurement',
    icon: 'CheckCircle',
    tags: ['po', 'approval', 'automation'],
    isOfficial: true,
    createdBy: 'system',
    usageCount: 1247,
    rating: 4.8,
    definition: {
      name: 'Auto-Approve Small POs',
      description: 'Automatically approve purchase orders under $5,000 from preferred suppliers',
      category: 'Procurement',
      trigger: {
        id: 'trigger-1',
        type: 'event',
        event: 'purchase_order.created',
        conditions: [
          { id: 'cond-1', field: 'total_amount', operator: 'less_than', value: 5000 },
          { id: 'cond-2', field: 'supplier.tier', operator: 'equals', value: 'preferred' },
        ],
        description: 'PO created under $5K from preferred supplier',
      },
      nodes: [
        { id: 'node-1', type: 'trigger', position: { x: 100, y: 100 }, data: {}, connections: ['node-2'] },
        {
          id: 'node-2',
          type: 'action',
          position: { x: 400, y: 100 },
          data: {
            type: 'approve',
            name: 'Auto Approve PO',
            config: { approvalLevel: 'auto', comment: 'Auto-approved: Under threshold from preferred supplier' },
          },
          connections: ['node-3'],
        },
        {
          id: 'node-3',
          type: 'action',
          position: { x: 700, y: 100 },
          data: {
            type: 'notification',
            name: 'Notify Requester',
            config: { channel: 'in_app', template: 'po_auto_approved', recipients: ['requester'] },
          },
          connections: [],
        },
      ],
      edges: [
        { id: 'edge-1', source: 'node-1', target: 'node-2' },
        { id: 'edge-2', source: 'node-2', target: 'node-3' },
      ],
      variables: [],
      settings: { maxConcurrentRuns: 100, timeoutMinutes: 5, enableLogging: true, logLevel: 'info', notifyOnSuccess: false, notifyOnFailure: true, notificationChannels: ['email'], retryFailedRuns: true, maxRetries: 3 },
    },
  },
  {
    id: 'delivery-overdue-escalation',
    name: 'Delivery Overdue Escalation',
    description: 'Escalate overdue deliveries to management after configurable delays',
    category: 'Operations',
    icon: 'AlertTriangle',
    tags: ['delivery', 'escalation', 'supplier'],
    isOfficial: true,
    createdBy: 'system',
    usageCount: 892,
    rating: 4.7,
    definition: {
      name: 'Delivery Overdue Escalation',
      description: 'Escalate overdue PO deliveries to procurement manager after 3 days, director after 7 days',
      category: 'Operations',
      trigger: {
        id: 'trigger-1',
        type: 'schedule',
        schedule: '0 9 * * *',
        conditions: [
          { id: 'cond-1', field: 'po.status', operator: 'equals', value: 'confirmed' },
          { id: 'cond-2', field: 'po.expected_delivery_date', operator: 'less_than', value: '{{now}}' },
        ],
        description: 'Daily check for overdue deliveries',
      },
      nodes: [
        { id: 'node-1', type: 'trigger', position: { x: 100, y: 100 }, data: {}, connections: ['node-2'] },
        {
          id: 'node-2',
          type: 'action',
          position: { x: 400, y: 100 },
          data: {
            type: 'script',
            name: 'Calculate Days Overdue',
            config: { script: 'return Math.floor((new Date() - new Date(po.expected_delivery_date)) / (1000 * 60 * 60 * 24));' },
          },
          connections: ['node-3', 'node-5'],
        },
        {
          id: 'node-3',
          type: 'condition',
          position: { x: 700, y: 50 },
          data: { field: 'daysOverdue', operator: 'greater_than', value: 7 },
          connections: ['node-4'],
        },
        {
          id: 'node-4',
          type: 'action',
          position: { x: 1000, y: 50 },
          data: {
            type: 'escalate',
            name: 'Escalate to Director',
            config: { level: 'director', channels: ['email', 'slack'], urgency: 'high' },
          },
          connections: [],
        },
        {
          id: 'node-5',
          type: 'condition',
          position: { x: 700, y: 150 },
          data: { field: 'daysOverdue', operator: 'greater_than', value: 3 },
          connections: ['node-6'],
        },
        {
          id: 'node-6',
          type: 'action',
          position: { x: 1000, y: 150 },
          data: {
            type: 'escalate',
            name: 'Escalate to Manager',
            config: { level: 'procurement_manager', channels: ['email', 'in_app'], urgency: 'medium' },
          },
          connections: [],
        },
      ],
      edges: [],
      variables: [],
      settings: { maxConcurrentRuns: 10, timeoutMinutes: 10, enableLogging: true, logLevel: 'info', notifyOnSuccess: false, notifyOnFailure: true, notificationChannels: ['email'], retryFailedRuns: false, maxRetries: 0 },
    },
  },
  {
    id: 'supplier-onboarding',
    name: 'Supplier Onboarding Workflow',
    description: 'Automated supplier onboarding with document collection, verification, and approval',
    category: 'Supplier Management',
    icon: 'UserPlus',
    tags: ['onboarding', 'supplier', 'compliance'],
    isOfficial: true,
    createdBy: 'system',
    usageCount: 567,
    rating: 4.9,
    definition: {
      name: 'Supplier Onboarding Workflow',
      description: 'Complete supplier onboarding: request docs -> verify -> approve -> setup in systems',
      category: 'Supplier Management',
      trigger: {
        id: 'trigger-1',
        type: 'event',
        event: 'supplier.registration_submitted',
        description: 'New supplier registration submitted',
      },
      nodes: [
        { id: 'node-1', type: 'trigger', position: { x: 100, y: 100 }, data: {}, connections: ['node-2'] },
        {
          id: 'node-2',
          type: 'action',
          position: { x: 400, y: 100 },
          data: {
            type: 'email',
            name: 'Send Document Request',
            config: { template: 'supplier_doc_request', recipients: ['supplier'], attachments: ['NDA', 'Compliance Questionnaire', 'Insurance Cert'] },
          },
          connections: ['node-3'],
        },
        {
          id: 'node-3',
          type: 'delay',
          position: { x: 700, y: 100 },
          data: { duration: 7, unit: 'days' },
          connections: ['node-4'],
        },
        {
          id: 'node-4',
          type: 'condition',
          position: { x: 1000, y: 100 },
          data: { field: 'documents_received', operator: 'equals', value: true },
          connections: ['node-5', 'node-8'],
        },
        {
          id: 'node-5',
          type: 'action',
          position: { x: 1300, y: 50 },
          data: { type: 'script', name: 'Run Verification Checks', config: { script: '// Run KYC, financial, compliance checks' } },
          connections: ['node-6'],
        },
        {
          id: 'node-6',
          type: 'approval',
          position: { x: 1600, y: 50 },
          data: { approvers: ['procurement_lead', 'compliance_officer'], required: 'all' },
          connections: ['node-7', 'node-9'],
        },
        {
          id: 'node-7',
          type: 'action',
          position: { x: 1900, y: 50 },
          data: { type: 'create_record', name: 'Create Supplier Record', config: { entity: 'supplier', status: 'active' } },
          connections: ['node-10'],
        },
        {
          id: 'node-8',
          type: 'action',
          position: { x: 1300, y: 200 },
          data: { type: 'notification', name: 'Follow Up for Documents', config: { channel: 'email', template: 'doc_followup', recipients: ['supplier', 'procurement'] } },
          connections: ['node-3'],
        },
        {
          id: 'node-9',
          type: 'action',
          position: { x: 1900, y: 150 },
          data: { type: 'notification', name: 'Notify Rejection', config: { channel: 'email', template: 'supplier_rejected', recipients: ['supplier'] } },
          connections: [],
        },
        {
          id: 'node-10',
          type: 'action',
          position: { x: 2200, y: 50 },
          data: { type: 'notification', name: 'Welcome Supplier', config: { channel: 'email', template: 'supplier_welcome', recipients: ['supplier'] } },
          connections: [],
        },
      ],
      edges: [],
      variables: [],
      settings: { maxConcurrentRuns: 50, timeoutMinutes: 10080, enableLogging: true, logLevel: 'info', notifyOnSuccess: true, notifyOnFailure: true, notificationChannels: ['email'], retryFailedRuns: true, maxRetries: 2 },
    },
  },
  {
    id: 'contract-renewal-reminder',
    name: 'Contract Renewal Reminder',
    description: 'Send automated reminders 90, 60, 30 days before contract expiry',
    category: 'Legal & Compliance',
    icon: 'Calendar',
    tags: ['contract', 'renewal', 'reminder'],
    isOfficial: true,
    createdBy: 'system',
    usageCount: 1123,
    rating: 4.6,
    definition: {
      name: 'Contract Renewal Reminder',
      description: 'Multi-stage renewal reminders with escalation',
      category: 'Legal & Compliance',
      trigger: {
        id: 'trigger-1',
        type: 'schedule',
        schedule: '0 8 * * *',
        conditions: [
          { id: 'cond-1', field: 'contract.status', operator: 'equals', value: 'active' },
          { id: 'cond-2', field: 'contract.expiry_date', operator: 'in', value: ['{{+90d}}', '{{+60d}}', '{{+30d}}', '{{+7d}}'] },
        ],
        description: 'Daily check for expiring contracts',
      },
      nodes: [
        { id: 'node-1', type: 'trigger', position: { x: 100, y: 100 }, data: {}, connections: ['node-2'] },
        {
          id: 'node-2',
          type: 'action',
          position: { x: 400, y: 100 },
          data: {
            type: 'script',
            name: 'Calculate Days to Expiry',
            config: { script: 'return Math.ceil((new Date(contract.expiry_date) - new Date()) / (1000 * 60 * 60 * 24));' },
          },
          connections: ['node-3', 'node-4', 'node-5', 'node-6'],
        },
        {
          id: 'node-3',
          type: 'condition',
          position: { x: 700, y: 20 },
          data: { field: 'daysToExpiry', operator: 'equals', value: 90 },
          connections: ['node-7'],
        },
        {
          id: 'node-4',
          type: 'condition',
          position: { x: 700, y: 100 },
          data: { field: 'daysToExpiry', operator: 'equals', value: 60 },
          connections: ['node-8'],
        },
        {
          id: 'node-5',
          type: 'condition',
          position: { x: 700, y: 180 },
          data: { field: 'daysToExpiry', operator: 'equals', value: 30 },
          connections: ['node-9'],
        },
        {
          id: 'node-6',
          type: 'condition',
          position: { x: 700, y: 260 },
          data: { field: 'daysToExpiry', operator: 'equals', value: 7 },
          connections: ['node-10'],
        },
        {
          id: 'node-7',
          type: 'action',
          position: { x: 1000, y: 20 },
          data: { type: 'notification', name: '90-Day Notice', config: { channel: 'email', template: 'contract_renewal_90d', recipients: ['contract_owner', 'procurement'] } },
          connections: [],
        },
        {
          id: 'node-8',
          type: 'action',
          position: { x: 1000, y: 100 },
          data: { type: 'notification', name: '60-Day Notice', config: { channel: 'email', template: 'contract_renewal_60d', recipients: ['contract_owner', 'procurement', 'legal'] } },
          connections: [],
        },
        {
          id: 'node-9',
          type: 'action',
          position: { x: 1000, y: 180 },
          data: { type: 'notification', name: '30-Day Notice', config: { channel: 'email', template: 'contract_renewal_30d', recipients: ['contract_owner', 'procurement', 'legal', 'finance'] } },
          connections: [],
        },
        {
          id: 'node-10',
          type: 'action',
          position: { x: 1000, y: 260 },
          data: { type: 'escalate', name: '7-Day Urgent', config: { level: 'director', channels: ['email', 'slack', 'sms'], urgency: 'critical' } },
          connections: [],
        },
      ],
      edges: [],
      variables: [],
      settings: { maxConcurrentRuns: 100, timeoutMinutes: 5, enableLogging: true, logLevel: 'info', notifyOnSuccess: false, notifyOnFailure: true, notificationChannels: ['email'], retryFailedRuns: true, maxRetries: 3 },
    },
  },
  {
    id: 'inventory-reorder-automation',
    name: 'Inventory Reorder Automation',
    description: 'Automatically create purchase requisitions when stock falls below reorder point',
    category: 'Inventory',
    icon: 'Package',
    tags: ['inventory', 'reorder', 'automation'],
    isOfficial: true,
    createdBy: 'system',
    usageCount: 2156,
    rating: 4.8,
    definition: {
      name: 'Inventory Reorder Automation',
      description: 'Monitor stock levels and auto-create PRs for items below reorder point',
      category: 'Inventory',
      trigger: {
        id: 'trigger-1',
        type: 'schedule',
        schedule: '0 */4 * * *',
        conditions: [
          { id: 'cond-1', field: 'item.current_stock', operator: 'less_than', value: '{{item.reorder_point}}' },
          { id: 'cond-2', field: 'item.status', operator: 'equals', value: 'active' },
          { id: 'cond-3', field: 'item.auto_reorder', operator: 'equals', value: true },
        ],
        description: 'Every 4 hours check for low stock items',
      },
      nodes: [
        { id: 'node-1', type: 'trigger', position: { x: 100, y: 100 }, data: {}, connections: ['node-2'] },
        {
          id: 'node-2',
          type: 'action',
          position: { x: 400, y: 100 },
          data: {
            type: 'script',
            name: 'Calculate Order Quantity',
            config: { script: 'return Math.max(item.max_stock - item.current_stock, item.moq);' },
          },
          connections: ['node-3'],
        },
        {
          id: 'node-3',
          type: 'action',
          position: { x: 700, y: 100 },
          data: {
            type: 'create_record',
            name: 'Create Purchase Requisition',
            config: { entity: 'purchase_requisition', fields: { item_id: '{{item.id}}', quantity: '{{orderQty}}', priority: 'normal', source: 'auto_reorder' } },
          },
          connections: ['node-4'],
        },
        {
          id: 'node-4',
          type: 'action',
          position: { x: 1000, y: 100 },
          data: {
            type: 'notification',
            name: 'Notify Inventory Team',
            config: { channel: 'in_app', template: 'auto_reorder_created', recipients: ['inventory_managers'] },
          },
          connections: [],
        },
      ],
      edges: [],
      variables: [],
      settings: { maxConcurrentRuns: 200, timeoutMinutes: 5, enableLogging: true, logLevel: 'info', notifyOnSuccess: false, notifyOnFailure: true, notificationChannels: ['email'], retryFailedRuns: true, maxRetries: 3 },
    },
  },
  {
    id: 'quality-ncr-escalation',
    name: 'Quality NCR Escalation',
    description: 'Escalate non-conformance reports based on severity and aging',
    category: 'Quality',
    icon: 'AlertCircle',
    tags: ['quality', 'ncr', 'escalation'],
    isOfficial: true,
    createdBy: 'system',
    usageCount: 743,
    rating: 4.7,
    definition: {
      name: 'Quality NCR Escalation',
      description: 'Escalate open NCRs: Critical->24h, Major->72h, Minor->7d',
      category: 'Quality',
      trigger: {
        id: 'trigger-1',
        type: 'schedule',
        schedule: '0 10 * * *',
        conditions: [
          { id: 'cond-1', field: 'ncr.status', operator: 'equals', value: 'open' },
        ],
        description: 'Daily check for aging NCRs',
      },
      nodes: [
        { id: 'node-1', type: 'trigger', position: { x: 100, y: 100 }, data: {}, connections: ['node-2'] },
        {
          id: 'node-2',
          type: 'action',
          position: { x: 400, y: 100 },
          data: {
            type: 'script',
            name: 'Calculate NCR Age',
            config: { script: 'return Math.floor((new Date() - new Date(ncr.created_at)) / (1000 * 60 * 60 * 24));' },
          },
          connections: ['node-3', 'node-5', 'node-7'],
        },
        {
          id: 'node-3',
          type: 'condition',
          position: { x: 700, y: 20 },
          data: { field: 'ncr.severity', operator: 'equals', value: 'critical' },
          connections: ['node-4'],
        },
        {
          id: 'node-4',
          type: 'condition',
          position: { x: 1000, y: 20 },
          data: { field: 'ncrAge', operator: 'greater_than', value: 1 },
          connections: ['node-11'],
        },
        {
          id: 'node-5',
          type: 'condition',
          position: { x: 700, y: 100 },
          data: { field: 'ncr.severity', operator: 'equals', value: 'major' },
          connections: ['node-6'],
        },
        {
          id: 'node-6',
          type: 'condition',
          position: { x: 1000, y: 100 },
          data: { field: 'ncrAge', operator: 'greater_than', value: 3 },
          connections: ['node-12'],
        },
        {
          id: 'node-7',
          type: 'condition',
          position: { x: 700, y: 180 },
          data: { field: 'ncr.severity', operator: 'equals', value: 'minor' },
          connections: ['node-8'],
        },
        {
          id: 'node-8',
          type: 'condition',
          position: { x: 1000, y: 180 },
          data: { field: 'ncrAge', operator: 'greater_than', value: 7 },
          connections: ['node-13'],
        },
        {
          id: 'node-11',
          type: 'action',
          position: { x: 1300, y: 20 },
          data: { type: 'escalate', name: 'Escalate Critical NCR', config: { level: 'quality_director', channels: ['email', 'slack', 'sms'], urgency: 'critical' } },
          connections: [],
        },
        {
          id: 'node-12',
          type: 'action',
          position: { x: 1300, y: 100 },
          data: { type: 'escalate', name: 'Escalate Major NCR', config: { level: 'quality_manager', channels: ['email', 'slack'], urgency: 'high' } },
          connections: [],
        },
        {
          id: 'node-13',
          type: 'action',
          position: { x: 1300, y: 180 },
          data: { type: 'notification', name: 'Remind Minor NCR Owner', config: { channel: 'email', template: 'ncr_aging_reminder', recipients: ['ncr_owner', 'quality_team'] } },
          connections: [],
        },
      ],
      edges: [],
      variables: [],
      settings: { maxConcurrentRuns: 100, timeoutMinutes: 5, enableLogging: true, logLevel: 'info', notifyOnSuccess: false, notifyOnFailure: true, notificationChannels: ['email'], retryFailedRuns: true, maxRetries: 3 },
    },
  },
];

export function validateWorkflow(definition: WorkflowDefinition): { valid: boolean; errors: string[] } {
  const errors: string[] = [];

  if (!definition.name?.trim()) errors.push('Workflow name is required');
  if (!definition.trigger) errors.push('Trigger is required');
  if (!definition.nodes?.length) errors.push('At least one node is required');

  const nodeIds = new Set(definition.nodes?.map((n) => n.id) || []);
  const hasTrigger = definition.nodes?.some((n) => n.type === 'trigger');
  if (!hasTrigger) errors.push('At least one trigger node is required');

  definition.edges?.forEach((edge) => {
    if (!nodeIds.has(edge.source)) errors.push(`Edge references unknown source node: ${edge.source}`);
    if (!nodeIds.has(edge.target)) errors.push(`Edge references unknown target node: ${edge.target}`);
  });

  const reachable = new Set<string>();
  const startNodes = definition.nodes?.filter((n) => n.type === 'trigger') || [];
  const traverse = (nodeId: string) => {
    if (reachable.has(nodeId)) return;
    reachable.add(nodeId);
    const node = definition.nodes?.find((n) => n.id === nodeId);
    if (node?.connections) {
      node.connections.forEach((connId) => traverse(connId));
    }
  };
  startNodes.forEach((n) => traverse(n.id));

  definition.nodes?.forEach((node) => {
    if (node.type !== 'trigger' && !reachable.has(node.id)) {
      errors.push(`Node "${node.id}" (${node.type}) is not reachable from trigger`);
    }
  });

  return { valid: errors.length === 0, errors };
}

export function getWorkflowTemplate(id: string): WorkflowTemplate | undefined {
  return WORKFLOW_TEMPLATES.find((t) => t.id === id);
}

export function getTemplatesByCategory(category: string): WorkflowTemplate[] {
  return WORKFLOW_TEMPLATES.filter((t) => t.category === category);
}

export function getAllCategories(): string[] {
  return [...new Set(WORKFLOW_TEMPLATES.map((t) => t.category))];
}