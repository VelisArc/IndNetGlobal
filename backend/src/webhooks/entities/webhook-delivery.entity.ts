import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

export const WEBHOOK_DELIVERY_STATUSES = [
  'pending',
  'delivered',
  'failed',
  'dead_letter',
] as const;

export type WebhookDeliveryStatus =
  (typeof WEBHOOK_DELIVERY_STATUSES)[number];

@Entity('workspace_webhook_deliveries')
@Check(
  'CHK_webhook_delivery_status',
  "status IN ('pending','delivered','failed','dead_letter')",
)
@Index('IDX_webhook_deliveries_org_created', ['organization_id', 'created_at'])
@Index('IDX_webhook_deliveries_endpoint', ['endpoint_id', 'created_at'])
@Index('IDX_webhook_deliveries_retry', ['status', 'next_attempt_at'])
export class WebhookDelivery {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column('uuid')
  endpoint_id: string;

  @Column({ length: 80 })
  event_type: string;

  @Column('uuid')
  event_id: string;

  @Column({ type: 'text' })
  payload: string;

  @Column({ type: 'varchar', length: 24, default: 'pending' })
  status: WebhookDeliveryStatus;

  @Column({ default: 0 })
  attempt_count: number;

  @Column({ nullable: true })
  next_attempt_at: Date | null;

  @Column({ type: 'int', nullable: true })
  http_status: number | null;

  @Column({ type: 'int', nullable: true })
  duration_ms: number | null;

  @Column({ type: 'text', nullable: true })
  response_excerpt: string | null;

  @Column({ type: 'text', nullable: true })
  error_message: string | null;

  @Column({ nullable: true })
  delivered_at: Date | null;

  @CreateDateColumn()
  created_at: Date;

  @Column({ name: 'metadata', type: 'jsonb', nullable: true })
  metadata: any;
}
