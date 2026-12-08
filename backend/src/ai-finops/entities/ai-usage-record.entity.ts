import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

export const AI_USAGE_TYPE = [
  'completion',
  'embedding',
  'fine_tune',
  'batch',
  'rerank',
] as const;
export type AiUsageType = (typeof AI_USAGE_TYPE)[number];

export const AI_USAGE_STATUS = ['success', 'error', 'throttled', 'cached'] as const;
export type AiUsageStatus = (typeof AI_USAGE_STATUS)[number];

/**
 * One metered AI inference call. Append-only: usage rows are the billing source
 * of truth and must never be edited after the fact.
 */
@Entity('ai_usage_records')
@Index('IDX_ai_usage_org_recorded', ['organization_id', 'recorded_at'])
@Index('IDX_ai_usage_org_model', ['organization_id', 'provider', 'model'])
@Index('IDX_ai_usage_org_feature', ['organization_id', 'feature'])
export class AiUsageRecord {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 40 })
  provider: string;

  @Column({ length: 80 })
  model: string;

  @Column({ length: 24, default: 'completion' })
  usage_type: AiUsageType;

  @Column({ type: 'int', default: 0 })
  prompt_tokens: number;

  @Column({ type: 'int', default: 0 })
  completion_tokens: number;

  @Column({ type: 'int', default: 0 })
  total_tokens: number;

  /** Cost in micro-dollars (x10^-6) so cents stay exact without a decimal column. */
  @Column({ type: 'bigint', default: 0 })
  cost_micro_usd: string;

  @Column({ type: 'int', default: 0 })
  latency_ms: number;

  @Column({ length: 16, default: 'success' })
  status: AiUsageStatus;

  /** Which product feature made the call — enables chargeback. */
  @Column({ length: 120, nullable: true })
  feature: string;

  @Column({ length: 120, nullable: true })
  requester_user_id: string;

  /** Correlation id tying the call back to a request or agent run. */
  @Column({ length: 120, nullable: true })
  trace_id: string;

  @Column({ type: Date })
  recorded_at: Date;

  @CreateDateColumn()
  created_at: Date;
}