import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export type BackupType = 'full' | 'incremental' | 'differential';
export type BackupStatus = 'pending' | 'running' | 'completed' | 'failed';

@Entity('backup_jobs')
@Index('IDX_backup_job_type_status', ['backup_type', 'status'])
@Index('IDX_backup_job_created', ['created_at'])
export class BackupJob {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ type: 'varchar', length: 20 }) backup_type: BackupType;
  @Column({ type: 'varchar', length: 20, default: 'pending' }) status: BackupStatus;
  @Column({ length: 500, nullable: true }) storage_path: string | null;
  @Column({ type: 'bigint', nullable: true }) file_size_bytes: number | null;
  @Column({ length: 128, nullable: true }) checksum: string | null;
  @Column({ nullable: true }) error_message: string | null;
  @Column({ type: 'simple-json', default: '{}' }) metadata: Record<string, any>;
  @Column({ nullable: true }) started_at: Date | null;
  @Column({ nullable: true }) completed_at: Date | null;
  @Column({ length: 36, nullable: true }) triggered_by: string | null;
  @CreateDateColumn() created_at: Date;
  @UpdateDateColumn() updated_at: Date;
}

@Entity('restore_points')
@Index('IDX_restore_point_backup', ['backup_id'])
@Index('IDX_restore_point_created', ['created_at'])
export class RestorePoint {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ length: 36 }) backup_id: string;
  @Column({ length: 200 }) label: string;
  @Column({ length: 20, default: 'pending' }) status: string;
  @Column({ nullable: true }) restored_at: Date | null;
  @Column({ nullable: true }) error_message: string | null;
  @Column({ length: 36, nullable: true }) restored_by: string | null;
  @CreateDateColumn() created_at: Date;
}

@Entity('disaster_recovery_drills')
@Index('IDX_drill_status', ['status'])
@Index('IDX_drill_created', ['created_at'])
export class DisasterRecoveryDrill {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ length: 200 }) name: string;
  @Column({ length: 20, default: 'pending' }) status: string;
  @Column({ type: 'int', default: 0 }) rto_minutes: number;
  @Column({ type: 'int', default: 0 }) rpo_minutes: number;
  @Column({ type: 'int', default: 0 }) actual_recovery_minutes: number;
  @Column({ nullable: true }) notes: string | null;
  @Column({ type: 'simple-json', default: '{}' }) results: Record<string, any>;
  @Column({ length: 36, nullable: true }) executed_by: string | null;
  @CreateDateColumn() created_at: Date;
  @UpdateDateColumn() updated_at: Date;
}
