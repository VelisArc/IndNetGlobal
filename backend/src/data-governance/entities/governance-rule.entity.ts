import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { GOVERNANCE_DIMENSIONS, GovernanceDimension, GovernanceSeverity } from '../governance-math.util';

export const RULE_DIMENSIONS = GOVERNANCE_DIMENSIONS;

export type RuleDimension = GovernanceDimension;
export type RuleSeverity = GovernanceSeverity;

/**
 * A single data-quality rule for one governed field of one master-data domain;
 *
 * Rules are intentionally declarative: the assessment engine evaluates the same
 * shape for `completeness`, `validity`, `consistency` and `uniqueness`, so a
 * domain owner can express a new expectation without touching the engine;
 */
@Entity('governance_quality_rules')
@Check(
  'CHK_governance_rule_dimension',
  "dimension IN ('completeness','validity','consistency','uniqueness')",
)
@Check('CHK_governance_rule_severity', "severity IN ('low','medium','high','critical')")
@Index('UQ_governance_rule_domain_field', ['organization_id', 'domain', 'field_key', 'dimension'], {
  unique: true,
})
@Index('IDX_governance_rule_org_domain', ['organization_id', 'domain', 'is_active'])
export class GovernanceRule {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 64 })
  @Index()
  organization_id: string;

  @Column({ length: 40 })
  domain: string;

  @Column({ length: 120 })
  field_key: string;

  @Column({ type: 'varchar', length: 20 })
  dimension: RuleDimension;

  @Column({ type: 'varchar', length: 20, default: 'medium' })
  severity: RuleSeverity;

  /** Relative importance; higher means the failure matters more. */
  @Column({ type: 'int', default: 5 })
  weight: number;

  /** Minimum length for a value to be considered populated (0 = no minimum). */
  @Column({ type: 'int', default: 0 })
  min_length: number;

  /** Maximum length allowed; 0 disables the upper bound. */
  @Column({ type: 'int', default: 0 })
  max_length: number;

  /** Optional regex an acceptable value must satisfy. */
  @Column({ type: 'text', nullable: true })
  pattern: string | null;

  @Column({ type: 'text', default: '' })
  description: string;

  @Column({ type: 'boolean', default: true })
  is_active: boolean;

  @Column({ type: 'int', default: 1 })
  version: number;

  @Column({ length: 64, nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
