import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const AI_ALERT_TYPE = [
  'threshold_exceeded',
  'budget_exceeded',
  'anomaly',
  'unused_budget',
] as const;
export type AiAlertType = (typeof AI_ALERT_TYPE)[number];

export const AI_ALERT_SEVERITY = ['info', 'warning', 'critical'] as const;
export type AiAlertSeverity = (typeof AI_ALERT_SEVERITY)[number];

export const AI_ALERT_STATUS = ['open', 'acknowledged', 'resolved'] as const;
export type AiAlertStatus = (typeof AI_ALERT_STATUS)[number];

@Entity('ai_cost_alerts')
@Index('IDX_ai_alert_org_status', ['organization_id', 'status', 'created_at'])
@Index('IDX_ai_alert_org_budget', ['organization_id', 'budget_id'])
export class AiCostAlert {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 120, nullable: true })
  budget_id: string;

  @Column({ length: 24, default: 'threshold_exceeded' })
  alert_type: AiAlertType;

  @Column({ length: 10, default: 'warning' })
  severity: AiAlertSeverity;

  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 })
  observed_spend_usd: number;

  @Column({ type: 'decimal', precision: 12, scale: 2, nullable: true })
  budget_limit_usd: number;

  @Column({ length: 500, nullable: true })
  message: string;

  @Column({ length: 20, default: 'open' })
  status: AiAlertStatus;

  @Column({ length: 120, nullable: true })
  acknowledged_by: string;

  @Column({ type: Date, nullable: true })
  acknowledged_at: Date;

  @Column({ type: Date, nullable: true })
  resolved_at: Date;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}