import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const RECON_RULE_MATCH_TYPE = [
  'exact_amount',
  'amount_tolerance',
  'utr',
  'cheque',
  'counterparty_name',
  'reference_contains',
  'date_range',
] as const;
export type ReconRuleMatchType = (typeof RECON_RULE_MATCH_TYPE)[number];

export const RECON_RULE_ACTION = [
  'auto_match',
  'suggest_match',
  'ignore',
] as const;
export type ReconRuleAction = (typeof RECON_RULE_ACTION)[number];

@Entity('reconciliation_rules')
@Check(
  "CHK_recon_rule_match_type",
  "match_type IN ('exact_amount','amount_tolerance','utr','cheque','counterparty_name','reference_contains','date_range')",
)
@Check(
  "CHK_recon_rule_action",
  "action IN ('auto_match','suggest_match','ignore')",
)
@Index('IDX_recon_rule_org_enabled', ['organization_id', 'is_enabled'])
@Index('UQ_recon_rule_name', ['organization_id', 'rule_name'], {
  unique: true,
})
export class ReconciliationRule {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 120 })
  rule_name: string;

  @Column({ type: 'text', default: '' })
  description: string;

  @Column({ type: 'varchar', length: 40, default: 'exact_amount' })
  match_type: ReconRuleMatchType;

  @Column({ type: 'simple-json', default: '{}' })
  match_config: Record<string, unknown>;

  @Column({ type: 'varchar', length: 20, default: 'auto_match' })
  action: ReconRuleAction;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  amount_tolerance: number;

  @Column({ default: 0 })
  priority: number;

  @Column({ default: true })
  is_enabled: boolean;

  @Column({ default: 0 })
  match_count: number;

  @Column({ type: 'text', default: '' })
  created_by: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
