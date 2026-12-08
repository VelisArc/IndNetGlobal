import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

@Index('IDX_quality_capa_org_status', ['organization_id', 'status'])
@Index('IDX_quality_capa_owner', ['owner_id'])
@Entity('quality_capas')
export class QualityCapa {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 100, unique: true })
  capa_number: string;

  @Column({ length: 50 })
  ncr_id: string;

  @Column({ length: 50, default: '' })
  ncr_number: string;

  @Column({ length: 300 })
  title: string;

  @Column({ type: 'text', default: '' })
  description: string;

  @Column({ length: 50, default: 'open' })
  status: 'open' | 'investigating' | 'verification' | 'validated' | 'closed' | 'cancelled';

  @Column({ length: 50, default: 'medium' })
  priority: 'low' | 'medium' | 'high' | 'critical';

  @Column('uuid', { nullable: true })
  owner_id: string | null;

  @Column({ length: 200, default: '' })
  owner_name: string | null;

  @Column({ type: 'simple-json', default: '{}' })
  assigned_to: Record<string, unknown>;

  @Column({ type: 'text', default: '' })
  root_cause_analysis: string;

  @Column({ type: 'text', default: '' })
  corrective_action: string;

  @Column({ type: 'text', default: '' })
  preventive_action: string;

  @Column({ type: 'simple-json', default: '[]' })
  implementation_steps: unknown[];

  @Column({ type: Date, nullable: true })
  target_completion_date: Date | null;

  @Column({ type: Date, nullable: true })
  actual_completion_date: Date | null;

  @Column({ type: 'simple-json', default: '[]' })
  verification_methods: unknown[];

  @Column({ type: 'simple-json', default: '{}' })
  effectiveness_check: Record<string, unknown>;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  estimated_cost: number;

  @Column({ length: 10, default: 'USD' })
  currency: string;

  @Column({ default: 0 })
  version: number;

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, unknown>;

  @Column({ type: 'text', default: '' })
  long_term_corrective_action: string;

  @Column({ type: Date, nullable: true })
  closed_at: Date | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}