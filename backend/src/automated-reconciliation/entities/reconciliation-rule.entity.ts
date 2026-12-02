import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
  JoinColumn,
} from 'typeorm';

@Entity('reconciliation_rules')
@Index('IDX_recon_rule_job' , ['job_id'])
export class ReconciliationRule {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 36 })
  job_id: string;

  @Column({ length: 200 })
  name: string;

  @Column({ length: 100 })
  source_field: string;

  @Column({ length: 100 })
  target_field: string;

  @Column('text')
  match_condition: string;

  @Column({ type: 'varchar', length: 20 })
  action: 'match' | 'create' | 'update' | 'skip';

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0.8 })
  confidence_threshold: number;

  @Column({ type: 'simple-json', nullable: true })
  validation_rules: Record<string, any> | null;

  @Column({ nullable: true })
  last_executed_at: Date | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}