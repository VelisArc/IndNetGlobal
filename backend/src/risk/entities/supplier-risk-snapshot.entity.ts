import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const RISK_BANDS = [
  'low',
  'moderate',
  'elevated',
  'high',
  'critical',
] as const;
export type RiskBand = (typeof RISK_BANDS)[number];

/**
 * Point-in-time risk assessment for one supplier. Component scores are all
 * oriented so that 100 is best; `composite_score` is the weighted rollup and
 * `band` is the operator-facing label. The raw evidence counts are stored
 * alongside so a score can always be explained after the fact;
 */
@Entity('supplier_risk_snapshots')
@Check('CHK_risk_band', "band IN ('low','moderate','elevated','high','critical')")
@Index('UQ_supplier_risk_version', ['organization_id', 'supplier_id', 'version'], {
  unique: true,
})
@Index('IDX_supplier_risk_org_band', ['organization_id', 'band', 'computed_at'])
export class SupplierRiskSnapshot {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column('uuid', { nullable: true })
  supplier_id: string | null;

  @Column({ length: 300, default: '' })
  supplier_name: string;

  @Column({ type: 'varchar', length: 20, default: 'moderate' })
  band: RiskBand;

  @Column({ default: 1 })
  version: number;

  /** 0-100 composite; higher is better. */
  @Column({ default: 50 })
  composite_score: number;

  /** 0-100 on-time delivery component. */
  @Column({ default: 50 })
  delivery_score: number;

  /** 0-100 quality component (inverse of NCR rate/severity). */
  @Column({ default: 50 })
  quality_score: number;

  /** 0-100 commercial component (contract adoption & price variance). */
  @Column({ default: 50 })
  commercial_score: number;

  /** 0-100 responsiveness component (RFx/quote participation). */
  @Column({ default: 50 })
  responsiveness_score: number;

  /** 0-100 dispute burden component. */
  @Column({ default: 50 })
  dispute_score: number;

  /** 0-100 verification/trust component. */
  @Column({ default: 50 })
  verification_score: number;

  /** 0-100 concentration safety component (100 = low exposure). */
  @Column({ default: 50 })
  concentration_score: number;

  /** True when the supplier is on the organization blacklist. */
  @Column({ default: false })
  blacklisted: boolean;

  // Evidence counts retained for explainability;
  @Column({ default: 0 })
  purchase_orders: number;

  @Column({ default: 0 })
  on_time_deliveries: number;

  @Column({ default: 0 })
  late_deliveries: number;

  @Column({ default: 0 })
  open_ncrs: number;

  @Column({ default: 0 })
  critical_ncrs: number;

  @Column({ default: 0 })
  open_disputes: number;

  @Column({ default: 0 })
  active_rate_contracts: number;

  @Column({ nullable: true })
  quote_response_rate: number | null;

  @Column('decimal', { precision: 16, scale: 2, default: 0 })
  spend_total: number;

  @Column('decimal', { precision: 8, scale: 4, default: 0 })
  spend_share: number;

  /** Organization spend covered by an active rate contract (0-1). */
  @Column('decimal', { precision: 8, scale: 4, default: 0 })
  contract_coverage: number;

  @Column({ default: 0 })
  data_completeness: number;

  /** Manual adjustment applied by a reviewer, in score points. */
  @Column({ default: 0 })
  manual_adjustment: number;

  @Column({ type: 'text', default: '' })
  override_reason: string;

  @Column({ length: 500, default: '' })
  summary: string;

  @Column({ type: 'simple-json', default: '[]' })
  recommendations: string[];

  @Column({ nullable: true })
  acknowledged_by: string | null;

  @Column({ length: 200, default: '' })
  acknowledged_by_name: string;

  @Column({ nullable: true })
  acknowledged_at: Date | null;

  @Column({ nullable: true })
  computed_at: Date;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
