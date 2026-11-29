import {
  AutomationAction,
  AutomationConditionGroup,
} from './entities/automation-rule.entity';

/**
 * Event catalogue for the automation engine.
 *
 * Publishers keep emitting through `WebhooksService.dispatchEvent`, which now
 * mirrors every event onto the internal bus. Entries here are the events users
 * can subscribe a rule to; `sample` documents the payload a condition reads.
 */
export interface AutomationEventDefinition {
  event: string;
  domain: string;
  description: string;
  sample: Record<string, any>;
}

const DOMAIN_LABELS: Record<string, string> = {
  procurement: 'Procurement',
  sourcing: 'e-Sourcing',
  inventory: 'Inventory',
  inbound: 'Receiving & returns',
  finance: 'Finance',
  quality: 'Quality',
  marketplace: 'Marketplace',
  automation: 'Automation',
  crm: 'CRM',
};

export const AUTOMATION_EVENT_CATALOG: AutomationEventDefinition[] = [
  {
    event: 'po.created',
    domain: 'procurement',
    description: 'A purchase order was released to a supplier.',
    sample: {
      po_number: 'PO-20261129-1042',
      supplier_name: 'Sundram Metals',
      total_amount: 840000,
      status: 'pending_acknowledgement',
      item_count: 6,
    },
  },
  {
    event: 'po.acknowledged',
    domain: 'procurement',
    description: 'A supplier acknowledged a purchase order.',
    sample: {
      po_number: 'PO-20261129-1042',
      supplier_name: 'Sundram Metals',
      acknowledged_at: '2026-11-29T10:12:00.000Z',
    },
  },
  {
    event: 'po.cancelled',
    domain: 'procurement',
    description: 'A purchase order was cancelled.',
    sample: { po_id: 'uuid', po_number: 'PO-20261129-1042', reason: 'budget hold' },
  },
  {
    event: 'po.closed',
    domain: 'procurement',
    description: 'A purchase order reached a terminal state.',
    sample: { po_id: 'uuid', po_number: 'PO-20261129-1042' },
  },
  {
    event: 'po.ack_overdue',
    domain: 'procurement',
    description: 'Scheduled check: a PO is still awaiting supplier acknowledgement.',
    sample: {
      po_id: 'uuid',
      po_number: 'PO-20261129-1042',
      supplier_name: 'Sundram Metals',
      days_pending: 4,
    },
  },
  {
    event: 'po.delivery_overdue',
    domain: 'procurement',
    description: 'Scheduled check: a PO passed its expected delivery date.',
    sample: {
      po_id: 'uuid',
      po_number: 'PO-20261129-1042',
      supplier_name: 'Sundram Metals',
      days_overdue: 6,
      total_amount: 840000,
    },
  },
  {
    event: 'rate_contract.created',
    domain: 'procurement',
    description: 'A standing supplier rate contract was created.',
    sample: { contract_number: 'RC-2026-0042', supplier_name: 'Sundram Metals' },
  },
  {
    event: 'rate_contract.released',
    domain: 'procurement',
    description: 'A purchase order was generated from a rate contract.',
    sample: {
      contract_number: 'RC-2026-0042',
      po_number: 'PO-RC-20261129-0007',
    },
  },
  {
    event: 'sourcing.rfx_published',
    domain: 'sourcing',
    description: 'An RFx tender was published to invited suppliers.',
    sample: { rfx_number: 'RFQ-20261129-5512', invited_count: 4 },
  },
  {
    event: 'sourcing.bid_submitted',
    domain: 'sourcing',
    description: 'A supplier submitted a bid on a tender.',
    sample: {
      rfx_number: 'RFQ-20261129-5512',
      supplier_name: 'Vaidya Polymers',
      total_amount: 512000,
      weighted_score: 88.5,
    },
  },
  {
    event: 'sourcing.rfx_awarded',
    domain: 'sourcing',
    description: 'A tender was awarded and converted to a purchase order.',
    sample: { rfx_number: 'RFQ-20261129-5512', po_number: 'PO-RFX-20261129-3341' },
  },
  {
    event: 'sourcing.rfx_deadline_passed',
    domain: 'sourcing',
    description: 'Scheduled check: a published tender passed its submission deadline.',
    sample: { rfx_number: 'RFQ-20261129-5512', bid_count: 0 },
  },
  {
    event: 'inbound.received',
    domain: 'inbound',
    description: 'A receipt was recorded against a purchase order.',
    sample: {
      po_number: 'PO-20261129-1042',
      receipt_number: 'RCV-2026-0912',
      accepted_quantity: 120,
      rejected_quantity: 4,
    },
  },
  {
    event: 'inbound.landed_cost_allocated',
    domain: 'inbound',
    description: 'Landed costs were allocated to a receipt.',
    sample: { receipt_id: 'uuid', landed_cost: 48200.5 },
  },
  {
    event: 'return.requested',
    domain: 'inbound',
    description: 'A receipt-backed supplier return was requested.',
    sample: { return_number: 'RET-2026-0031', supplier_name: 'Sundram Metals' },
  },
  {
    event: 'return.approved',
    domain: 'inbound',
    description: 'A supplier return was approved for dispatch.',
    sample: { return_number: 'RET-2026-0031' },
  },
  {
    event: 'return.completed',
    domain: 'inbound',
    description: 'A supplier return was completed.',
    sample: { return_number: 'RET-2026-0031', credit_amount: 24000 },
  },
  {
    event: 'return.credit_reconciled',
    domain: 'inbound',
    description: 'A supplier credit note was reconciled.',
    sample: { credit_note_number: 'CN-8842', amount: 24000 },
  },
  {
    event: 'invoice.created',
    domain: 'finance',
    description: 'An invoice was created or issued.',
    sample: { invoice_number: 'INV-2026-771', amount: 512000 },
  },
  {
    event: 'invoice.paid',
    domain: 'finance',
    description: 'An invoice was marked paid.',
    sample: { invoice_number: 'INV-2026-771', amount: 512000 },
  },
  {
    event: 'payment.recorded',
    domain: 'finance',
    description: 'A payment was recorded against a payable.',
    sample: { amount: 512000, method: 'bank_transfer' },
  },
  {
    event: 'adjustment_note.issued',
    domain: 'finance',
    description: 'A credit or debit note was issued.',
    sample: { note_number: 'CN-8842', amount: 24000, note_type: 'credit' },
  },
  {
    event: 'inventory.low_stock',
    domain: 'inventory',
    description: 'Stock fell to or below its reorder point.',
    sample: {
      sku: 'BRG-6203-2RS',
      component_name: 'Ball bearing 6203-2RS',
      available_quantity: 12,
      reorder_point: 40,
    },
  },
  {
    event: 'quality.inspection_recorded',
    domain: 'quality',
    description: 'An incoming quality inspection was recorded.',
    sample: {
      inspection_number: 'IQC-2026-0451',
      result: 'rejected',
      rejected_quantity: 12,
    },
  },
  {
    event: 'quality.ncr_opened',
    domain: 'quality',
    description: 'A non-conformance report was opened.',
    sample: {
      ncr_number: 'NCR-2026-0088',
      title: 'Dimensional variance on bracket lot',
      severity: 'major',
      supplier_name: 'Vaidya Polymers',
    },
  },
  {
    event: 'quality.ncr_updated',
    domain: 'quality',
    description: 'A non-conformance report transitioned in its 8D lifecycle.',
    sample: { ncr_number: 'NCR-2026-0088', status: 'root_cause' },
  },
  {
    event: 'quality.ncr_closed',
    domain: 'quality',
    description: 'A non-conformance report was closed.',
    sample: { ncr_number: 'NCR-2026-0088', copq_amount: 18400 },
  },
  {
    event: 'quality.ncr_overdue',
    domain: 'quality',
    description: 'Scheduled check: an open NCR passed its due date.',
    sample: { ncr_number: 'NCR-2026-0088', days_overdue: 5, severity: 'major' },
  },
  {
    event: 'dispute.escalated',
    domain: 'marketplace',
    description: 'A marketplace dispute was escalated for review.',
    sample: { dispute_number: 'DSP-2026-0012', reason: 'quality claim' },
  },
  {
    event: 'crm.lead_created',
    domain: 'crm',
    description: 'A new sales lead entered the pipeline.',
    sample: {
      lead_number: 'LEAD-20261129-0004',
      title: 'Bulk bracket enquiry',
      source: 'marketplace',
      estimated_value: 480000,
    },
  },
  {
    event: 'crm.lead_converted',
    domain: 'crm',
    description: 'A lead was converted into a deal.',
    sample: { lead_number: 'LEAD-20261129-0004', deal_number: 'DEAL-20261129-0002' },
  },
  {
    event: 'crm.opportunity_stage_changed',
    domain: 'crm',
    description: 'A deal moved to another pipeline stage.',
    sample: {
      deal_number: 'DEAL-20261129-0002',
      stage: 'negotiation',
      previous_stage: 'proposal',
      value: 900000,
    },
  },
  {
    event: 'crm.opportunity_won',
    domain: 'crm',
    description: 'A deal was marked won.',
    sample: { deal_number: 'DEAL-20261129-0002', value: 900000 },
  },
  {
    event: 'crm.opportunity_lost',
    domain: 'crm',
    description: 'A deal was marked lost.',
    sample: {
      deal_number: 'DEAL-20261129-0002',
      value: 900000,
      loss_reason: 'pricing',
    },
  },
  {
    event: 'automation.rule_triggered',
    domain: 'automation',
    description: 'An automation rule executed (use to bridge to external systems).',
    sample: {
      rule_name: 'Escalate large purchase orders',
      source_event: 'po.created',
      actions: ['notify_roles', 'create_operations_task'],
    },
  },
];

export const AUTOMATION_TRIGGER_EVENTS: string[] = [
  ...AUTOMATION_EVENT_CATALOG.map((entry) => entry.event),
];

export const AUTOMATION_EVENT_GROUPS = Object.entries(DOMAIN_LABELS).map(
  ([domain, label]) => ({
    domain,
    label,
    events: AUTOMATION_EVENT_CATALOG.filter((entry) => entry.domain === domain),
  }),
);

export interface AutomationRuleTemplate {
  key: string;
  name: string;
  description: string;
  trigger_event: string;
  conditions: AutomationConditionGroup;
  actions: AutomationAction[];
  priority: number;
}

/**
 * Ready-made rules that cover the most common operational escalations. They are
 * installed verbatim (and remain fully editable), so they double as worked
 * examples of the condition/action DSL.
 */
export const AUTOMATION_RULE_TEMPLATES: AutomationRuleTemplate[] = [
  {
    key: 'escalate_large_purchase_order',
    name: 'Escalate high-value purchase orders',
    description:
      'Any purchase order at or above the threshold gets an owner/admin notification and a follow-up operations task.',
    trigger_event: 'po.created',
    conditions: {
      all: [{ field: 'data.total_amount', op: 'gte', value: 500000 }],
    },
    actions: [
      {
        type: 'notify_roles',
        roles: ['owner', 'org_admin'],
        title: 'High-value purchase order released',
        body: 'PO {{data.po_number}} to {{data.supplier_name}} for {{data.total_amount}} needs your review.',
        priority: 'high',
      },
      {
        type: 'create_operations_task',
        title: 'Review high-value PO {{data.po_number}}',
        description:
          'Purchase order {{data.po_number}} ({{data.total_amount}}) to {{data.supplier_name}} crossed the escalation threshold.',
        priority: 'high',
        due_in_hours: 24,
      },
    ],
    priority: 90,
  },
  {
    key: 'unacknowledged_po_watch',
    name: 'Chase unacknowledged purchase orders',
    description:
      'Runs hourly and creates a procurement task when a PO has waited more than two days for supplier acknowledgement.',
    trigger_event: 'po.ack_overdue',
    conditions: {
      all: [{ field: 'data.days_pending', op: 'gte', value: 2 }],
    },
    actions: [
      {
        type: 'create_operations_task',
        title: 'Chase acknowledgement for {{data.po_number}}',
        description:
          'PO {{data.po_number}} ({{data.supplier_name}}) has been awaiting acknowledgement for {{data.days_pending}} days.',
        priority: 'high',
        due_in_hours: 8,
      },
      {
        type: 'notify_roles',
        roles: ['procurement_manager'],
        title: 'PO {{data.po_number}} awaiting acknowledgement',
        body: '{{data.supplier_name}} has not acknowledged PO {{data.po_number}} for {{data.days_pending}} days.',
      },
    ],
    priority: 80,
  },
  {
    key: 'overdue_delivery_follow_up',
    name: 'Follow up overdue deliveries',
    description:
      'When a purchase order passes its expected delivery date, assign a procurement follow-up task.',
    trigger_event: 'po.delivery_overdue',
    conditions: {
      all: [{ field: 'data.days_overdue', op: 'gte', value: 1 }],
    },
    actions: [
      {
        type: 'create_operations_task',
        title: 'Expedite overdue PO {{data.po_number}}',
        description:
          'PO {{data.po_number}} to {{data.supplier_name}} is {{data.days_overdue}} days past its expected delivery date.',
        priority: 'critical',
        due_in_hours: 4,
      },
    ],
    priority: 85,
  },
  {
    key: 'reject_shipment_quality_task',
    name: 'Quarantine rejected receipts',
    description:
      'When an incoming inspection rejects material, open a quality containment task for the procurement manager.',
    trigger_event: 'quality.inspection_recorded',
    conditions: {
      all: [{ field: 'data.result', op: 'eq', value: 'rejected' }],
    },
    actions: [
      {
        type: 'create_operations_task',
        title: 'Contain rejected material from {{data.inspection_number}}',
        description:
          'Inspection {{data.inspection_number}} rejected {{data.rejected_quantity}} units. Quarantine the lot and open a supplier claim.',
        priority: 'critical',
        due_in_hours: 6,
      },
      {
        type: 'notify_roles',
        roles: ['procurement_manager', 'org_admin'],
        title: 'Receipt rejected in IQC',
        body: 'Inspection {{data.inspection_number}} rejected {{data.rejected_quantity}} units.',
        priority: 'high',
      },
    ],
    priority: 95,
  },
  {
    key: 'ncr_overdue_escalation',
    name: 'Escalate overdue supplier NCRs',
    description:
      'An open non-conformance report that passes its due date is escalated to management with a follow-up task.',
    trigger_event: 'quality.ncr_overdue',
    conditions: {
      all: [{ field: 'data.days_overdue', op: 'gte', value: 1 }],
    },
    actions: [
      {
        type: 'notify_roles',
        roles: ['owner', 'org_admin'],
        title: 'Supplier NCR {{data.ncr_number}} is overdue',
        body: 'NCR {{data.ncr_number}} ({{data.severity}}) is {{data.days_overdue}} days past its due date.',
        priority: 'high',
      },
      {
        type: 'create_operations_task',
        title: 'Resolve overdue NCR {{data.ncr_number}}',
        description:
          'Supplier non-conformance {{data.ncr_number}} is {{data.days_overdue}} days overdue. Update containment, root cause or CAPA before closing.',
        priority: 'high',
        due_in_hours: 12,
      },
    ],
    priority: 88,
  },
  {
    key: 'low_stock_replenishment',
    name: 'Replenish low stock automatically',
    description:
      'A low-stock signal creates a replenishment task in the operations center.',
    trigger_event: 'inventory.low_stock',
    conditions: {
      all: [{ field: 'data.available_quantity', op: 'lte', value: 40 }],
    },
    actions: [
      {
        type: 'create_operations_task',
        title: 'Replenish {{data.sku}}',
        description:
          '{{data.component_name}} ({{data.sku}}) is at {{data.available_quantity}} units against a reorder point of {{data.reorder_point}}.',
        priority: 'normal',
        due_in_hours: 48,
      },
    ],
    priority: 70,
  },
  {
    key: 'no_bid_tender_watch',
    name: 'Watch tenders that close without bids',
    description:
      'Notify the sourcing owner when a tender deadline passed without a single bid.',
    trigger_event: 'sourcing.rfx_deadline_passed',
    conditions: {
      all: [{ field: 'data.bid_count', op: 'eq', value: 0 }],
    },
    actions: [
      {
        type: 'notify_roles',
        roles: ['procurement_manager'],
        title: 'Tender {{data.rfx_number}} closed without bids',
        body: 'Tender {{data.rfx_number}} passed its deadline with no bids. Re-invite suppliers or extend the window.',
        priority: 'high',
      },
    ],
    priority: 75,
  },
  {
    key: 'return_approval_escalation',
    name: 'Escalate supplier return approvals',
    description:
      'Every new receipt-backed supplier return asks an approver for a decision.',
    trigger_event: 'return.requested',
    conditions: { all: [{ field: 'data.return_number', op: 'exists' }] },
    actions: [
      {
        type: 'notify_roles',
        roles: ['approver', 'org_admin'],
        title: 'Supplier return {{data.return_number}} needs approval',
        body: 'Return {{data.return_number}} against {{data.supplier_name}} is waiting for approval.',
        priority: 'high',
      },
    ],
    priority: 65,
  },
  {
    key: 'large_payment_confirmation',
    name: 'Confirm large outbound payments',
    description:
      'Payments above the threshold notify finance roles for a second pair of eyes.',
    trigger_event: 'payment.recorded',
    conditions: {
      all: [{ field: 'data.amount', op: 'gte', value: 1000000 }],
    },
    actions: [
      {
        type: 'notify_roles',
        roles: ['finance_viewer', 'org_admin'],
        title: 'Large payment recorded',
        body: 'A payment of {{data.amount}} was recorded via {{data.method}}.',
        priority: 'high',
      },
    ],
    priority: 72,
  },
];