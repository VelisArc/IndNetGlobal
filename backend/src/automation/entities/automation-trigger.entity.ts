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
import { AutomationEntity } from './automation.entity';

export enum TriggerType {
  EVENT = 'event',
  SCHEDULE = 'schedule',
  WEBHOOK = 'webhook',
  API = 'api',
  MANUAL = 'manual',
  CONDITION = 'condition',
  RECURRING = 'recurring',
}

export enum EventType {
  QUOTE_CREATED = 'quote_created',
  QUOTE_UPDATED = 'quote_updated',
  QUOTE_ACCEPTED = 'quote_accepted',
  QUOTE_REJECTED = 'quote_rejected',
  PO_CREATED = 'po_created',
  PO_APPROVED = 'po_approved',
  PO_SENT = 'po_sent',
  PO_RECEIVED = 'po_received',
  INVENTORY_LOW = 'inventory_low',
  INVENTORY_OUT = 'inventory_out',
  SHIPMENT_CREATED = 'shipment_created',
  SHIPMENT_DELAYED = 'shipment_delayed',
  SHIPMENT_DELIVERED = 'shipment_delivered',
  PAYMENT_RECEIVED = 'payment_received',
  PAYMENT_FAILED = 'payment_failed',
  SUPPLIER_REGISTERED = 'supplier_registered',
  SUPPLIER_VERIFIED = 'supplier_verified',
  USER_CREATED = 'user_created',
  DOCUMENT_UPLOADED = 'document_uploaded',
  APPROVAL_REQUESTED = 'approval_requested',
  APPROVAL_APPROVED = 'approval_approved',
  APPROVAL_REJECTED = 'approval_rejected',
}

@Entity('automation_triggers')
@Index(['automation_id', 'trigger_type'])
@Index(['event_type', 'is_active'])
@Index(['webhook_path', 'is_active'])
export class AutomationTriggerEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  automation_id: string;

  @Column({
    type: 'enum',
    enum: TriggerType,
  })
  trigger_type: TriggerType;

  @Column({ type: 'varchar', length: 100, nullable: true })
  event_type: string;

  @Column({ type: 'jsonb', default: {} })
  event_filters: Record<string, any>;

  @Column({ type: 'varchar', length: 200, nullable: true })
  schedule_cron: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  schedule_timezone: string;

  @Column({ type: 'varchar', length: 200, nullable: true })
  webhook_path: string;

  @Column({ type: 'jsonb', default: {} })
  webhook_config: Record<string, any>;

  @Column({ type: 'jsonb', default: {} })
  condition: Record<string, any>;

  @Column({ type: 'boolean', default: true })
  is_active: boolean;

  @Column({ type: 'int', default: 0 })
  fire_count: number;

  @Column({ type: 'timestamp', nullable: true })
  last_fired_at: Date;

  @Column({ type: 'timestamp', nullable: true })
  next_fire_at: Date;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @ManyToOne(() => AutomationEntity, (automation) => automation.triggers)
  @JoinColumn({ name: 'automation_id' })
  automation: AutomationEntity;
}
