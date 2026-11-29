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
