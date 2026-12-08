import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const POLICY_STATUS = ['draft', 'active', 'deprecated', 'archived'] as const;
export type PolicyStatus = (typeof POLICY_STATUS)[number];

export const POLICY_ENFORCEMENT = ['enforce', 'audit', 'warn'] as const;
export type PolicyEnforcement = (typeof POLICY_ENFORCEMENT)[number];

export const POLICY_DECISION = ['allow', 'deny', 'warn'] as const;
export type PolicyDecision = (typeof POLICY_DECISION)[number];

/**
 * A policy in the Rego-lite style: a named rule set with a default decision used
 * when no rule matches. `priority` breaks ties between policies, and `deny`
 * always beats `allow` within a single evaluation (deny-overrides), which is the
 * conventional and safest composition for access and spend policies.
 */
@Entity('policy_definitions')
@Index('IDX_policy_org_status', ['organization_id', 'status'])
@Index('IDX_policy_org_key', ['organization_id', 'key'])
export class PolicyDefinition {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  /** Machine key used by callers, e.g. "procurement.spend.ceiling". */
  @Column({ length: 120 })
  key: string;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ length: 20, default: 'draft' })
  status: PolicyStatus;

  /** enforce blocks, audit records, warn records and flags but does not block. */
  @Column({ length: 10, default: 'enforce' })
  enforcement: PolicyEnforcement;

  /** Result when no rule matches. */
  @Column({ length: 10, default: 'deny' })
  default_decision: PolicyDecision;

  /** Higher wins when several policies apply to the same subject. */
  @Column({ type: 'int', default: 100 })
  priority: number;

  /** Subject the policy applies to, e.g. "requisition" or "supplier_onboarding". */
  @Column({ length: 120 })
  subject_type: string;

  @Column({ length: 24, default: '1.0.0' })
  version: string;

  @Column({ type: 'simple-json', default: '[]' })
  tags: string[];

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, unknown>;

  @Column({ length: 120, nullable: true })
  created_by: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}