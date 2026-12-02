import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/** Metrics captured alongside a reconciliation run. */
export interface SopKpiMetrics {
  total_skus: number;
  at_risk_skus: number;
  total_demand: number;
  total_supply: number;
  total_gap: number;
  average_fill_rate: number;
  average_coverage_days: number;
}

@Entity('sop_kpi_snapshot')
@Index('UQ_sop_kpi_capture_day', ['organization_id', 'cycle_id', 'capture_day'], {
  unique: true,
})
@Index('IDX_sop_kpi_org_captured', ['organization_id', 'captured_at'])
export class KpiSnapshot {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column('uuid')
  cycle_id: string;

  @Column({ type: 'simple-json', default: '{}' })
  metrics: SopKpiMetrics;

  @Column({ nullable: true })
  captured_at: Date | null;

  /** Date-precision component of captured_at (YYYY-MM-DD) used for uniqueness. */
  @Column({ length: 10 })
  capture_day: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
