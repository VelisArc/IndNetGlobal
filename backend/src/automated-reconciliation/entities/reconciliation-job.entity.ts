import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity('reconciliation_jobs')
@Index('IDX_recon_job_org_status', ['organization_id', 'status'])
@Index('IDX_recon_job_org_created', ['organization_id', 'created_at'])
export class ReconciliationJob {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 36 })
  organization_id: string;

  @Column({ length: 200 })
  name: string;

  @Column('text')
  description: string;

  @Column({ length: 100 })
  source_system: string;

  @Column({ length: 100 })
  target_system: string;

  @Column({ type: 'varchar', length: 20, default: 'pending' })
  status: 'pending' | 'running' | 'completed' | 'failed' | 'cancelled';

  @Column({ length: 255, nullable: true })
  schedule: string | null;

  @Column({ length: 36 })
  created_by: string;

  @Column({ nullable: true })
  started_at: Date | null;

  @Column({ nullable: true })
  completed_at: Date | null;

  @Column({ type: 'int', default: 0 })
  total_records: number;

  @Column({ type: 'int', default: 0 })
  matched_count: number;

  @Column({ type: 'int', default: 0 })
  created_count: number;

  @Column({ type: 'int', default: 0 })
  updated_count: number;

  @Column({ type: 'int', default: 0 })
  skipped_count: number;

  @Column({ type: 'int', default: 0 })
  error_count: number;

  @Column({ length: 500, nullable: true })
  error_message: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}