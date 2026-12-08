import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const BENEFIT_CONFIDENCE = ['low', 'medium', 'high'] as const;
export type BenefitConfidence = (typeof BENEFIT_CONFIDENCE)[number];

@Entity('benefit_measurements')
@Index('IDX_benefit_measurement_org', ['organization_id', 'initiative_id', 'period'])
export class BenefitMeasurement {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column()
  initiative_id: string;

  /** Period label, e.g. "2026-Q4" or "2026-11". */
  @Column({ length: 20 })
  period: string;

  @Column({ type: Date, nullable: true })
  period_start: Date;

  @Column({ type: Date, nullable: true })
  period_end: Date;

  /** Value realised in this period only. */
  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  period_value: number;

  /** Running total after this measurement. */
  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  cumulative_value: number;

  /** current_value - baseline_value, expressed relative to the target. */
  @Column({ type: 'decimal', precision: 8, scale: 2, default: 0 })
  variant_value: number;

  @Column({ type: 'decimal', precision: 8, scale: 2, default: 0 })
  realization_percentage: number;

  /** Cost avoidance included separately so it is not double counted as savings. */
  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  avoided_cost: number;

  /** One-off project or programme spend incurred to deliver the benefit. */
  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  investment: number;

  @Column({ length: 10, default: 'medium' })
  confidence: BenefitConfidence;

  @Column({ length: 500, nullable: true })
  evidence_reference: string;

  @Column({ type: 'text', nullable: true })
  notes: string;

  @Column({ length: 120, nullable: true })
  recorded_by: string;

  @Column({ type: Date, nullable: true })
  measured_at: Date;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}