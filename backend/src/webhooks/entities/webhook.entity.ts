import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum WebhookEvent {
  // Organization events
  ORGANIZATION_CREATED = 'organization.created',
  ORGANIZATION_UPDATED = 'organization.updated',
  ORGANIZATION_DELETED = 'organization.deleted',
  ORGANIZATION_VERIFIED = 'organization.verified',
  ORGANIZATION_SUSPENDED = 'organization.suspended',

  // User events
  USER_CREATED = 'user.created',
  USER_UPDATED = 'user.updated',
  USER_DELETED = 'user.deleted',
  USER_INVITED = 'user.invited',
  USER_ACTIVATED = 'user.activated',
  USER_DEACTIVATED = 'user.deactivated',

  // Team events
  TEAM_CREATED = 'team.created',
  TEAM_UPDATED = 'team.updated',
  TEAM_DELETED = 'team.deleted',
  TEAM_MEMBER_ADDED = 'team.member_added',
  TEAM_MEMBER_REMOVED = 'team.member_removed',

  // Supplier/Connection events
  CONNECTION_REQUESTED = 'connection.requested',
  CONNECTION_ACCEPTED = 'connection.accepted',
  CONNECTION_REJECTED = 'connection.rejected',
  CONNECTION_REVOKED = 'connection.revoked',
  PRODUCT_CONNECTION_CREATED = 'product_connection.created',
  PRODUCT_CONNECTION_UPDATED = 'product_connection.updated',
  PRODUCT_CONNECTION_DELETED = 'product_connection.deleted',

  // Product/Catalog events
  PRODUCT_CREATED = 'product.created',
  PRODUCT_UPDATED = 'product.updated',
  PRODUCT_DELETED = 'product.deleted',
  PRODUCT_PUBLISHED = 'product.published',
  PRODUCT_UNPUBLISHED = 'product.unpublished',
  CATEGORY_CREATED = 'category.created',
  CATEGORY_UPDATED = 'category.updated',

  // Inquiry/Sourcing events
  INQUIRY_CREATED = 'inquiry.created',
  INQUIRY_UPDATED = 'inquiry.updated',
  INQUIRY_RESPONDED = 'inquiry.responded',
  INQUIRY_CLOSED = 'inquiry.closed',
  QUOTE_REQUEST_CREATED = 'quote_request.created',
  QUOTE_REQUEST_SENT = 'quote_request.sent',
  QUOTE_SUBMITTED = 'quote.submitted',
  QUOTE_ACCEPTED = 'quote.accepted',
  QUOTE_REJECTED = 'quote.rejected',
  QUOTE_EXPIRED = 'quote.expired',

  // Procurement events
  PURCHASE_ORDER_CREATED = 'purchase_order.created',
  PURCHASE_ORDER_UPDATED = 'purchase_order.updated',
  PURCHASE_ORDER_APPROVED = 'purchase_order.approved',
  PURCHASE_ORDER_SENT = 'purchase_order.sent',
  PURCHASE_ORDER_ACKNOWLEDGED = 'purchase_order.acknowledged',
  PURCHASE_ORDER_SHIPPED = 'purchase_order.shipped',
  PURCHASE_ORDER_DELIVERED = 'purchase_order.delivered',
  PURCHASE_ORDER_CANCELLED = 'purchase_order.cancelled',
  APPROVAL_REQUESTED = 'approval.requested',
  APPROVAL_DECIDED = 'approval.decided',

  // Inventory events
  INVENTORY_LOW_STOCK = 'inventory.low_stock',
  INVENTORY_OUT_OF_STOCK = 'inventory.out_of_stock',
  INVENTORY_REPLENISHED = 'inventory.replenished',
  STOCKTAKE_STARTED = 'stocktake.started',
  STOCKTAKE_COMPLETED = 'stocktake.completed',
  INBOUND_PLAN_CREATED = 'inbound_plan.created',
  INBOUND_RECEIPT_CREATED = 'inbound_receipt.created',

  // Shipment/Logistics events
  SHIPMENT_CREATED = 'shipment.created',
  SHIPMENT_UPDATED = 'shipment.updated',
  SHIPMENT_PICKED_UP = 'shipment.picked_up',
  SHIPMENT_IN_TRANSIT = 'shipment.in_transit',
  SHIPMENT_DELIVERED = 'shipment.delivered',
  SHIPMENT_EXCEPTION = 'shipment.exception',
  TRACKING_UPDATED = 'tracking.updated',

  // Document events
  DOCUMENT_UPLOADED = 'document.uploaded',
  DOCUMENT_VERSION_CREATED = 'document.version_created',
  DOCUMENT_SIGNED = 'document.signed',
  DOCUMENT_EXPIRED = 'document.expired',

  // Chat/Communication events
  CHAT_THREAD_CREATED = 'chat_thread.created',
  CHAT_MESSAGE_SENT = 'chat_message.sent',
  CHAT_MESSAGE_READ = 'chat_message.read',

  // Notification events
  NOTIFICATION_CREATED = 'notification.created',
  NOTIFICATION_READ = 'notification.read',

  // Payment/Financial events
  INVOICE_CREATED = 'invoice.created',
  INVOICE_PAID = 'invoice.paid',
  INVOICE_OVERDUE = 'invoice.overdue',
  PAYMENT_RECEIVED = 'payment.received',
  PAYMENT_FAILED = 'payment.failed',
  SUBSCRIPTION_CREATED = 'subscription.created',
  SUBSCRIPTION_UPDATED = 'subscription.updated',
  SUBSCRIPTION_CANCELLED = 'subscription.cancelled',
  SUBSCRIPTION_RENEWED = 'subscription.renewed',

  // Analytics events
  ANOMALY_DETECTED = 'anomaly.detected',
  FORECAST_GENERATED = 'forecast.generated',
  REPORT_GENERATED = 'report.generated',

  // AI/ML events
  AGENT_EXECUTION_COMPLETED = 'agent.execution_completed',
  MODEL_TRAINING_COMPLETED = 'model.training_completed',
  EMBEDDINGS_GENERATED = 'embeddings.generated',

  // Custom
  CUSTOM = 'custom',
}

export enum WebhookStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  PAUSED = 'paused',
  FAILED = 'failed',
  DELETED = 'deleted',
}

export enum WebhookTriggerType {
  EVENT = 'event',
  SCHEDULE = 'schedule',
  MANUAL = 'manual',
}

@Entity('webhooks')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'event'])
export class Webhook {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column()
  created_by: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @Column({ length: 300 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: WebhookEvent,
  })
  event: WebhookEvent;

  @Column({
    type: 'enum',
    enum: WebhookStatus,
    default: WebhookStatus.ACTIVE,
  })
  status: WebhookStatus;

  @Column({ length: 500 })
  target_url: string;

  @Column('simple-json', { nullable: true })
  headers: Record<string, string>;

  @Column({ nullable: true })
  secret: string; // For HMAC signature verification

  @Column({ default: 'application/json' })
  content_type: string;

  @Column({ type: 'int', default: 30 })
  timeout_seconds: number;

  @Column({ default: 3 })
  max_retries: number;

  @Column({ default: 60 })
  retry_delay_seconds: number;

  @Column({ default: true })
  verify_ssl: boolean;

  @Column('simple-json', { nullable: true })
  filter: Record<string, any>; // Event filtering conditions

  @Column('simple-json', { nullable: true })
  transformation: {
    template?: string; // Handlebars template for payload transformation
    mapping?: Record<string, string>; // Field mapping
  };

  @Column({ type: 'int', default: 0 })
  total_deliveries: number;

  @Column({ type: 'int', default: 0 })
  successful_deliveries: number;

  @Column({ type: 'int', default: 0 })
  failed_deliveries: number;

  @Column({ type: 'int', default: 0 })
  consecutive_failures: number;

  @Column({ nullable: true })
  last_triggered_at: Date;

  @Column({ nullable: true })
  last_success_at: Date;

  @Column({ nullable: true })
  last_failure_at: Date;

  @Column({ type: 'text', nullable: true })
  last_error: string;

  @Column({ nullable: true })
  paused_at: Date;

  @Column({ nullable: true })
  paused_by: string;

  @Column({ type: 'text', nullable: true })
  pause_reason: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

export interface WebhookCreateRequest {
  organization_id: string;
  created_by: string;
  name: string;
  description?: string;
  event: WebhookEvent;
  target_url: string;
  headers?: Record<string, string>;
  secret?: string;
  content_type?: string;
  timeout_seconds?: number;
  max_retries?: number;
  retry_delay_seconds?: number;
  verify_ssl?: boolean;
  filter?: Record<string, any>;
  transformation?: Webhook['transformation'];
}

export interface WebhookDeliveryView {
  id: string;
  webhook_id: string;
  event: WebhookEvent;
  payload: any;
  attempt: number;
  status: 'pending' | 'sent' | 'success' | 'failed' | 'retrying' | 'abandoned';
  request_headers: Record<string, string>;
  request_body: string;
  response_status?: number;
  response_headers?: Record<string, string>;
  response_body?: string;
  error?: string;
  duration_ms: number;
  created_at: Date;
  completed_at?: Date;
}

export interface WebhookTestRequest {
  webhook_id: string;
  test_payload?: any;
}

export interface WebhookEventPayload {
  event: WebhookEvent;
  timestamp: string;
  organization_id: string;
  data: any;
  metadata?: {
    source: string;
    correlation_id?: string;
    causation_id?: string;
  };
}
