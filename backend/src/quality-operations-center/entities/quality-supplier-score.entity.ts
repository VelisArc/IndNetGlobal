import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

@Index('IDX_quality_supplier_scores_org', ['organization_id'])
@Index('IDX_quality_supplier_scores_supplier', ['supplier_id'])
@Entity('quality_supplier_scores')
export class QualitySupplierScore {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column('uuid')
  supplier_id: string;

  @Column({ length: 300, default: '' })
  supplier_name: string;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  quality_score: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  delivery_score: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  compliance_score: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  certification_score: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  overall_score: number;

  @Column({ length: 20, default: 'neutral' })
  reliability_band: 'excellent' | 'good' | 'neutral' | 'at_risk' | 'critical';

  @Column({ type: 'simple-json', default: '{}' })
  component_scores: Record<string, unknown>;

  @Column({ type: 'simple-json', default: '[]' })
  recent_incidents: unknown[];

  @Column({ type: 'simple-json', default: '{}' })
  improvement_plan: Record<string, unknown>;

  @Column({ default: 0 })
  consecutive_good_periods: number;

  @Column({ default: 0 })
  total_inspections: number;

  @Column({ default: 0 })
  failed_inspections: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 100 })
  current_cpr: number;

  @CreateDateColumn()
  calculated_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}