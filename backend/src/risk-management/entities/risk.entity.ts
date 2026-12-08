import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const RISK_CATEGORIES = [
  'operational',
  'financial',
  'supply_chain',
  'compliance',
  'reputational',
  'cyber',
  'safety',
  'environmental',
  'strategic',
  'market',
] as const;

export const RISK_STATUSES = [
  'identified',
  'assessed',
  'mitigating',
  'monitored',
  'resolved',
  'accepted',
  'transferred',
  'closed',
] as const;

export const RISK_SEVERITIES = ['low', 'medium', 'high', 'critical'] as const;
export const RISK_LIKELIHOODS = ['rare', 'unlikely', 'possible', 'likely', 'almost_certain'] as const;

export type RiskCategory = (typeof RISK_CATEGORIES)[number];
export type RiskStatus = (typeof RISK_STATUSES)[number];
export type RiskSeverity = (typeof RISK_SEVERITIES)[number];
export type RiskLikelihood = (typeof RISK_LIKELIHOODS)[number];

@Entity('rm_risks')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'category'])
@Index(['organization_id', 'severity'])
export class Risk {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  organization_id: string;

  @Column({ type: 'varchar', length: 60 })
  risk_number: string;

  @Column({ type: 'varchar', length: 200 })
  title: string;

  @Column({ type: 'text', default: '' })
  description: string;

  @Column({ type: 'varchar', length: 30 })
  category: RiskCategory;

  @Column({ type: 'varchar', length: 30, default: 'identified' })
  status: RiskStatus;

  @Column({ type: 'varchar', length: 20, default: 'medium' })
  severity: RiskSeverity;

  @Column({ type: 'varchar', length: 30, default: 'possible' })
  likelihood: RiskLikelihood;

  @Column({ type: 'int', default: 0 })
  risk_score: number;

  @Column({ type: 'varchar', length: 160, nullable: true })
  owner: string | null;

  @Column({ type: 'varchar', length: 160, nullable: true })
  risk_owner_email: string | null;

  @Column({ type: Date, nullable: true })
  identified_date: Date | null;

  @Column({ type: Date, nullable: true })
  assessment_date: Date | null;

  @Column({ type: Date, nullable: true })
  target_resolution_date: Date | null;

  @Column({ type: Date, nullable: true })
  resolved_date: Date | null;

  @Column({ type: 'text', default: '' })
  impact_description: string;

  @Column({ type: 'text', default: '' })
  mitigation_plan: string;

  @Column({ type: 'text', default: '' })
  contingency_plan: string;

  @Column({ type: 'text', default: '' })
  early_warning_indicators: string;

  @Column({ type: 'boolean', default: false })
  is_mitigated: boolean;

  @Column({ type: 'int', default: 0 })
  residual_score: number;

  @Column({ type: 'varchar', length: 160, nullable: true })
  created_by: string | null;

  @Column({ type: 'varchar', length: 160, nullable: true })
  updated_by: string | null;

  @Column({ type: 'text', default: '' })
  internal_notes: string;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;

  @Column({ name: 'incidents', type: 'jsonb', nullable: true })
  incidents: any;
  @Column({ name: 'mitigations', type: 'jsonb', nullable: true })
  mitigations: any;
}
