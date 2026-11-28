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
import { User } from '../../iam/entities/user.entity';

export enum SyncJobStatus {
  PENDING = 'pending',
  RUNNING = 'running',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
  PARTIAL = 'partial',
}

export enum SyncDirection {
  ERP_TO_PLATFORM = 'erp_to_platform',
  PLATFORM_TO_ERP = 'platform_to_erp',
  BIDIRECTIONAL = 'bidirectional',
}

export enum SyncEntityType {
  PRODUCT = 'product',
  CUSTOMER = 'customer',
  VENDOR = 'vendor',
  SALES_ORDER = 'sales_order',
  PURCHASE_ORDER = 'purchase_order',
  INVOICE = 'invoice',
  PAYMENT = 'payment',
  INVENTORY = 'inventory',
  PRICE_LIST = 'price_list',
  TAX_CODE = 'tax_code',
  UOM = 'uom',
  WAREHOUSE = 'warehouse',
  SHIPMENT = 'shipment',
  CREDIT_MEMO = 'credit_memo',
  JOURNAL_ENTRY = 'journal_entry',
}

@Entity('erp_sync_jobs')
@Index(['integration_id', 'status'])
@Index(['organization_id', 'status'])
@Index(['entity_type', 'status'])
@Index(['scheduled_at'])
export class ErpSyncJob {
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

  @Column({ name: 'job_name', length: 255 })
  job_name: string;

  @Column({ type: 'enum', enum: SyncJobStatus, default: SyncJobStatus.PENDING })
  status: SyncJobStatus;

  @Column({ type: 'enum', enum: SyncDirection })
  direction: SyncDirection;

  @Column({ type: 'enum', enum: SyncEntityType })
  entity_type: SyncEntityType;

  @Column({ name: 'entity_filter', type: 'jsonb', nullable: true })
  entity_filter: Record<string, any>;

  @Column({ name: 'triggered_by', length: 50, default: 'scheduled' })
  triggered_by: string;

  @Column({ name: 'triggered_by_user_id', nullable: true })
  triggered_by_user_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'triggered_by_user_id' })
  triggered_by_user: User;

  @Column({ name: 'scheduled_at', nullable: true })
  scheduled_at: Date;

  @Column({ name: 'started_at', nullable: true })
  started_at: Date;

  @Column({ name: 'completed_at', nullable: true })
  completed_at: Date;

  @Column({ name: 'records_processed', default: 0 })
  records_processed: number;

  @Column({ name: 'records_created', default: 0 })
  records_created: number;

  @Column({ name: 'records_updated', default: 0 })
  records_updated: number;

  @Column({ name: 'records_deleted', default: 0 })
  records_deleted: number;

  @Column({ name: 'records_failed', default: 0 })
  records_failed: number;

  @Column({ name: 'records_skipped', default: 0 })
  records_skipped: number;

  @Column({ name: 'error_summary', type: 'jsonb', nullable: true })
  error_summary: {
    errors: Array<{
      record_id: string;
      error: string;
      field?: string;
      severity: 'error' | 'warning';
    }>;
    warnings: Array<{
      record_id: string;
      message: string;
    }>;
  };

  @Column({ name: 'performance_metrics', type: 'jsonb', nullable: true })
  performance_metrics: {
    duration_ms: number;
    api_calls: number;
    avg_response_time_ms: number;
    throughput_records_per_sec: number;
  };

  @Column({ name: 'retry_count', default: 0 })
  retry_count: number;

  @Column({ name: 'max_retries', default: 3 })
  max_retries: number;

  @Column({ name: 'parent_job_id', nullable: true })
  parent_job_id: string;

  @Column({ name: 'is_incremental', default: false })
  is_incremental: boolean;

  @Column({ name: 'last_sync_timestamp', nullable: true })
  last_sync_timestamp: Date;

  @Column({ name: 'next_incremental_sync_at', nullable: true })
  next_incremental_sync_at: Date;

  @Column({ name: 'metadata', type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;
}