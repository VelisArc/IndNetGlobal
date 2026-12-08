import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const WEBHOOK_EVENT_TOPICS = [
  '*',
  'webhook.test',
  'po.created',
  'po.acknowledged',
  'po.cancelled',
  'po.closed',
  'rate_contract.created',
  'rate_contract.released',
  'sourcing.rfx_published',
  'sourcing.bid_submitted',
  'sourcing.rfx_awarded',
  'inbound.received',
  'inbound.landed_cost_allocated',
  'return.requested',
  'return.approved',
  'return.completed',
  'return.credit_reconciled',
  'invoice.created',
  'invoice.paid',
  'payment.recorded',
  'adjustment_note.issued',
  'inventory.low_stock',
  'quality.inspection_recorded',
  'quality.ncr_opened',
  'quality.ncr_updated',
  'quality.ncr_closed',
  'dispute.escalated',
  'gst.einvoice_generated',
  'gst.einvoice_cancelled',
  'gst.eway_generated',
  'freight.booked',
  'freight.dispatched',
  'freight.in_transit',
  'freight.delivered',
  'freight.cancelled',
  'price.campaign_published',
  'price.book_activated',
  // Sales CRM (leads / opportunities / activities)
  'crm.lead_created',
  'crm.lead_status_changed',
  'crm.lead_converted',
  'crm.lead_lost',
  'crm.opportunity_stage_changed',
  'crm.opportunity_won',
  'crm.opportunity_lost',
  // Workspace automation engine
  'automation.rule_triggered',
  // Integrations hub
  'integration.connection_created',
  'integration.sync_succeeded',
  'integration.sync_failed',
  // Supplier portal
  'portal.invite_created',
  'portal.invite_revoked',
  'portal.po_acknowledged',
  'portal.asn_submitted',
  'portal.invoice_submitted',
  'portal.bid_submitted',
  // Warranty & field service
  'warranty.registered',
  'warranty.ticket_created',
  'warranty.ticket_escalated',
  'warranty.ticket_closed',
  // Asset serial lifecycle
  'asset.serial_registered',
  'asset.status_changed',
  // Manufacturing production orders
  'production.order_created',
  'production.order_released',
  'production.component_issued',
  'production.order_completed',
  'production.order_cancelled',
  // Metrology & calibration (ISO 17025)
  'calibration.event_recorded',
  'calibration.oot_detected',
  'calibration.overdue',
] as const;

export type WebhookEventTopic = (typeof WEBHOOK_EVENT_TOPICS)[number];

@Entity('workspace_webhook_endpoints')
@Index('IDX_webhook_endpoints_org_active', ['organization_id', 'is_active'])
export class WebhookEndpoint {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 120 })
  name: string;

  @Column({ length: 500 })
  url: string;

  @Column({ length: 300, default: '' })
  description: string;

  @Column({ length: 512, select: false })
  signing_secret: string;

  @Column({ length: 24 })
  secret_preview: string;

  @Column({ type: 'simple-json', default: '["*"]' })
  events: string[];

  @Column({ type: 'simple-json', default: '{}' })
  custom_headers: Record<string, string>;

  @Column({ default: true })
  is_active: boolean;

  @Column({ default: 0 })
  failure_count: number;

  @Column({ type: 'int', nullable: true })
  last_status_code: number | null;

  @Column({ nullable: true })
  last_delivered_at: Date | null;

  @Column({ type: 'text', nullable: true })
  last_error: string | null;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @Column({ default: 1 })
  version: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
