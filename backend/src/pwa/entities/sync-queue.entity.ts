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
import { DeviceEntity } from './device.entity';

export enum SyncOperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  BATCH = 'batch',
}

export enum SyncStatus {
  PENDING = 'pending',
  PROCESSING = 'processing',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CONFLICT = 'conflict',
}

@Entity('pwa_sync_queue')
@Index(['device_id', 'status'])
@Index(['organization_id', 'entity_type', 'entity_id'])
@Index(['created_at'])
export class SyncQueueEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  device_id: string;

  @ManyToOne(() => DeviceEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'device_id' })
  device: DeviceEntity;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid', nullable: true })
  user_id: string;

  @Column({ length: 100 })
  entity_type: string; // e.g., 'product', 'order', 'inventory_item'

  @Column({ type: 'uuid', nullable: true })
  entity_id: string;

  @Column({
    type: 'enum',
    enum: SyncOperationType,
  })
  operation: SyncOperationType;

  @Column({ type: 'jsonb' })
  payload: Record<string, any>; // The data to sync

  @Column({ type: 'jsonb', nullable: true })
  original_data: Record<string, any>; // For conflict resolution

  @Column({
    type: 'enum',
    enum: SyncStatus,
    default: SyncStatus.PENDING,
  })
  status: SyncStatus;

  @Column({ default: 0 })
  retry_count: number;

  @Column({ default: 3 })
  max_retries: number;

  @Column({ nullable: true })
  error_message: string;

  @Column({ type: 'jsonb', nullable: true })
  conflict_resolution: {
    strategy: 'server_wins' | 'client_wins' | 'merge' | 'manual';
    resolved_data?: Record<string, any>;
    resolved_by?: string;
    resolved_at?: Date;
  };

  @Column({ nullable: true })
  processed_at: Date;

  @Column({ nullable: true })
  completed_at: Date;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}