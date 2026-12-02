import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

/**
 * Individual backup run records — an immutable log of every backup execution,
 * its outcome, size, duration, and any error. Provides the audit trail for
 * recovery-point and recovery-time objectives.
 */
@Entity('backup_runs')
@Index(['organization_id', 'job_id'])
@Index(['organization_id', 'status'])
@Index(['organization_id', 'started_at'])
export class BackupRun {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid' })
  job_id: string;

  @Column({ length: 50 })
  status: string; // pending, running, success, failed, cancelled

  @Column({ type: 'bigint', nullable: true })
  bytes_processed: number;

  @Column({ type: 'int', nullable: true })
  object_count: number;

  @Column({ type: 'int', nullable: true })
  duration_seconds: number;

  @Column({ type: Date })
  started_at: Date;

  @Column({ type: Date, nullable: true })
  completed_at: Date;

  @Column({ type: 'text', nullable: true })
  error_message: string;

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, unknown>;

  @Column({ type: 'simple-json', default: '{}' })
  checksums: Record<string, string>;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}
