import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

@Entity('sync_jobs')
@Index(['tenantId', 'status'])
@Index(['integrationId', 'status'])
@Index(['scheduledAt', 'status'])
export class SyncJob {
  @PrimaryColumn('uuid')
  jobId: string;

  @Column({ length: 100 })
  tenantId: string;

  @Column({ length: 100 })
  integrationId: string;

  @Column({ length: 50 })
  type: string;

  @Column({ length: 20, default: 'pending' })
  status: string;

  @Column('jsonb', { nullable: true })
  parameters: any;

  @Column('jsonb', { nullable: true })
  filters: any;

  @Column({ nullable: true })
  scheduledAt: Date;

  @Column({ nullable: true })
  startedAt: Date;

  @Column({ nullable: true })
  completedAt: Date;

  @Column({ default: 0 })
  recordsProcessed: number;

  @Column({ default: 0 })
  recordsSucceeded: number;

  @Column({ default: 0 })
  recordsFailed: number;

  @Column('text', { nullable: true })
  errorMessage: string;

  @Column('jsonb', { nullable: true })
  metadata: any;

  @Column({ default: 0 })
  retryCount: number;

  @Column({ default: 3 })
  maxRetries: number;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}