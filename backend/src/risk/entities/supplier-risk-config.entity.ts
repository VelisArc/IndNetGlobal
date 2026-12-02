import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export interface RiskWeights {
  delivery: number;
  quality: number;
  commercial: number;
  responsiveness: number;
  dispute: number;
  verification: number;
  concentration: number;
}

export const DEFAULT_RISK_WEIGHTS: RiskWeights = {
  delivery: 0.25,
  quality: 0.2,
  commercial: 0.15,
  responsiveness: 0.1,
  dispute: 0.1,
  verification: 0.1,
  concentration: 0.1,
};

/**
 * Organization-level risk model configuration. Weights are normalised at
 * scoring time, so partial edits never silently drop a component;
 */
@Entity('supplier_risk_configs')
@Index('UQ_supplier_risk_config_org', ['organization_id'], { unique: true })
export class SupplierRiskConfig {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ type: 'simple-json', default: JSON.stringify(DEFAULT_RISK_WEIGHTS) })
  weights: RiskWeights;

  /** Composite score boundaries: band is assigned from highest to lowest. */
  @Column({ default: 80 })
  low_band_min: number;

  @Column({ default: 60 })
  moderate_band_min: number;

  @Column({ default: 45 })
  elevated_band_min: number;

  @Column({ default: 30 })
  high_band_min: number;

  /** Spend share above which the concentration component starts degrading. */
  @Column('decimal', { precision: 8, scale: 4, default: 0.35 })
  concentration_threshold: number;

  /** Look-back window in days for evidence gathering. */
  @Column({ default: 365 })
  window_days: number;

  @Column({ default: false })
  paused: boolean;

  @Column({ default: true })
  notify_on_degradation: boolean;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
