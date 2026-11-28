import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { ErpIntegration } from './erp-integration.entity';
import { Organization } from '../../iam/entities/organization.entity';

export enum WebhookEventType {
  PRODUCT_CREATED = 'product_created',
  PRODUCT_UPDATED = 'product_updated',
  PRODUCT_DELETED = 'product_deleted',
  CUSTOMER_CREATED = 'customer_created',
  CUSTOMER_UPDATED = 'customer_updated',
  CUSTOMER_DELETED = 'customer_deleted',
  SALES_ORDER_CREATED = 'sales_order_created',
  SALES_ORDER_UPDATED = 'sales_order_updated',
  SALES_ORDER_CANCELLED = 'sales_order_cancelled',
  PURCHASE_ORDER_CREATED = 'purchase_order_created',
  PURCHASE_ORDER_UPDATED = 'purchase_order_updated',
  INVOICE_CREATED = 'invoice_created',
  INVOICE_UPDATED = 'invoice_updated',
  PAYMENT_RECEIVED = 'payment_received',
  INVENTORY_CHANGED = 'inventory_changed',
  SHIPMENT_CREATED = 'shipment_created',
  SHIPMENT_UPDATED = 'shipment_updated',
}

export enum WebhookStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  FAILED = 'failed',
  PENDING_VERIFICATION = 'pending_verification',
}

@Entity('erp_webhooks')
@Index(['integration_id', 'status'])
@Index(['organization_id', 'event_type'])
export class ErpWebhook {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'integration_id' })
  integration_id: string;

  @ManyToOne(() => ErpIntegration, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'integration_id' })
  integration: ErpIntegration;

  @Column({ name: 'organization_id' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'webhook_name', length: 255 })
  webhook_name: string;

  @Column({ type: 'enum', enum: WebhookEventType })
  event_type: WebhookEventType;

  @Column({ name: 'callback_url', length: 500 })
  callback_url: string;

  @Column({ name: 'secret', length: 255, nullable: true })
  secret: string;

  @Column({ name: 'headers', type: 'jsonb', nullable: true })
  headers: Record<string, string>;

  @Column({ type: 'enum', enum: WebhookStatus, default: WebhookStatus.PENDING_VERIFICATION })
  status: WebhookStatus;

  @Column({ name: 'is_active', default: true })
  is_active: boolean;

  @Column({ name: 'retry_policy', type: 'jsonb', nullable: true })
  retry_policy: {
    max_retries: number;
    retry_intervals: number[]; // in seconds
    backoff_multiplier: number;
  };

  @Column({ name: 'delivery_stats', type: 'jsonb', nullable: true })
  delivery_stats: {
    total_deliveries: number;
    successful_deliveries: number;
    failed_deliveries: number;
    last_delivery_at: Date;
    last_success_at?: Date;
    last_failure_at?: Date;
    avg_response_time_ms: number;
  };

  @Column({ name: 'filter_conditions', type: 'jsonb', nullable: true })
  filter_conditions: Record<string, any>;

  @Column({ name: 'payload_template', type: 'text', nullable: true })
  payload_template: string;

  @Column({ name: 'verified_at', nullable: true })
  verified_at: Date;

  @Column({ name: 'last_failure_reason', type: 'text', nullable: true })
  last_failure_reason: string;

  @Column({ name: 'consecutive_failures', default: 0 })
  consecutive_failures: number;

  @Column({ name: 'max_consecutive_failures', default: 10 })
  max_consecutive_failures: number;

  @Column({ name: 'metadata', type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;
}
