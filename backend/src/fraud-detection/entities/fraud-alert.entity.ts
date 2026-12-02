import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const FRAUD_ALERT_STATUS = [
  'open',
  'under_review',
  'confirmed',
  'dismissed',
  'false_positive',
] as const;
export type FraudAlertStatus = (typeof FRAUD_ALERT_STATUS)[number];

export interface FraudAlertEvidence {
  field: string;
  observed_value: unknown;
  expected_value: unknown;
  deviation_score: number;
  rule_id?: string | null;
  rule_name?: string | null;
}

export interface FraudAlertRiskScore {
  overall: number;
  components: Record<string, number>;
  factors: string[];
}

export interface FraudAlertDecision {
  decision: 'approve' | 'reject' | 'flag_for_review' | 'escalate';
  reason: string;
  decided_by?: string | null;
  decided_at?: string;
}

@Entity('fraud_alerts')
@Check(
  'CHK_fraud_alerts_status',
  "status IN ('open','under_review','confirmed','dismissed','false_positive')",
)
@Index('UQ_fraud_alerts_org_reference', ['organization_id', 'reference_type', 'reference_id'], {
  unique: true,
})
@Index('IDX_fraud_alerts_org_status', ['organization_id', 'status', 'created_at'])
@Index('IDX_fraud_alerts_org_risk', ['organization_id', 'risk_score', 'created_at'])
@Index('IDX_fraud_alerts_reference', ['reference_type', 'reference_id'])
export class FraudAlert {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 60 })
  reference_type: string;

  @Column()
  reference_id: string;

  @Column({ type: 'varchar', length: 24, default: 'open' })
  status: FraudAlertStatus;

  @Column({ type: 'simple-json', default: '[]' })
  triggered_rules: Array<{
    rule_id: string;
    rule_name: string;
    rule_type: string;
    severity: string;
    score: number;
    matched_conditions: string[];
  }>;

  @Column({ type: 'simple-json', default: '[]' })
  evidence: FraudAlertEvidence[];

  @Column({ type: 'simple-json', default: '{}' })
  risk_score: FraudAlertRiskScore;

  @Column({ type: 'simple-json', default: '{}' })
  context: Record<string, unknown>;

  @Column({ type: 'simple-json', default: null, nullable: true })
  decision: FraudAlertDecision | null;

  @Column({ default: 0 })
  false_positive_votes: number;

  @Column({ default: 0 })
  true_positive_votes: number;

  @Column({ nullable: true })
  reviewed_by: string | null;

  @Column({ nullable: true })
  reviewed_at: Date | null;

  @Column({ nullable: true })
  created_by: string | null;

  @Column({ default: 1 })
  version: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
