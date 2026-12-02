import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity('reconciliation_results')
@Index('IDX_recon_result_job_status', ['job_id', 'status'])
@Index('IDX_recon_result_source_id', ['source_id'])
@Index('IDX_recon_result_target_id', ['target_id'])
export class ReconciliationResult {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 36 })
  job_id: string;

  @Column({ length: 36, nullable: true })
  rule_id: string | null;

  @Column({ length: 20 })
  status: 'match' | 'create' | 'update' | 'skip' | 'error';

  @Column({ type: 'text', nullable: true })
  error_message: string | null;

  @Column({ nullable: true })
  source_id: string | null;

  @Column({ nullable: true })
  target_id: string | null;

  @Column({ type: 'text', nullable: true })
  source_data: string | null;

  @Column({ type: 'text', nullable: true })
  target_data: string | null;

  @Column({ type: 'text', nullable: true })
  difference: string | null;

  @Column({ type: 'decimal', precision: 5, scale: 2, nullable: true })
  confidence_score: number | null;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any> | null;

  @Column()
  processed_at: Date;

  @Column({ length: 36, nullable: true })
  processed_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}