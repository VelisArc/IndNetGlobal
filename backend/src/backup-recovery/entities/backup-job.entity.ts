import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

/**
 * Backup jobs define WHAT to back up, WHERE, how often, and retention policy.
 * Jobs are executed on a schedule (or on demand) by the backup engine.
 */
@Entity('backup_jobs')
@Index(['organization_id', 'last_status'])
@Index(['organization_id', 'target_type'])
@Index(['organization_id', 'next_run_at'])
export class BackupJob {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  /** What is being backed up: 'database', 'filesystem', 's3', 'blob', 'full'. */
  @Column({ length: 50 })
  target_type: string;

  /** Connection/target identifier for the backup destination. */
  @Column({ length: 500 })
  target: string;

  /** Cron expression for the schedule (e.g. '0 2 * * *'). */
  @Column({ length: 100, nullable: true })
  schedule_cron: string;

  /** Retention period in days. */
  @Column({ type: 'int', default: 30 })
  retention_days: number;

  /** Whether the job is enabled. */
  @Column({ default: true })
  is_enabled: boolean;

  /** Next scheduled run timestamp. */
  @Column({ type: Date, nullable: true })
  next_run_at: Date;

  /** Last run status and timestamp. */
  @Column({ length: 50, nullable: true })
  last_status: string; // pending, running, success, failed, cancelled

  @Column({ type: Date, nullable: true })
  last_run_at: Date;

  @Column({ type: 'simple-json', default: '{}' })
  config: Record<string, unknown>;

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, unknown>;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}
