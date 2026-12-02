import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const PROCUREMENT_POLICY_TYPES = [
  'spend_threshold',
  'category_restriction',
  'supplier_restriction',
  'approval_required',
  'delegation',
  'escalation',
] as const;
export type ProcurementPolicyType = (typeof PROCUREMENT_POLICY_TYPES)[number];

export const PROCUREMENT_POLICY_SCOPES = ['global', 'category', 'supplier', 'department', 'cost_center'] as const;
export type ProcurementPolicyScope = (typeof PROCUREMENT_POLICY_SCOPES)[number];

export const PROCUREMENT_POLICY_ACTIONS = ['allow', 'block', 'require_approval', 'escalate', 'warn'] as const;
export type ProcurementPolicyAction = (typeof PROCUREMENT_POLICY_ACTIONS)[number];

export const PROCUREMENT_POLICY_SEVERITIES = ['info', 'warning', 'critical'] as const;
export type ProcurementPolicySeverity = (typeof PROCUREMENT_POLICY_SEVERITIES)[number];

export const PROCUREMENT_POLICY_STATUSES = ['draft', 'active', 'suspended', 'archived'] as const;
export type ProcurementPolicyStatus = (typeof PROCUREMENT_POLICY_STATUSES)[number];

@Entity('procurement_policies')
@Index(['organization_id'])
@Index(['organization_id', 'status'])
@Index(['organization_id', 'policy_type'])
@Index(['organization_id', 'scope', 'scope_ref'])
export class ProcurementPolicy {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organization_id!: string;

  @Column({ length: 200 })
  name!: string;

  @Column({ type: 'text', nullable: true })
  description?: string | null;

  @Column({ name: 'policy_type', type: 'varchar', length: 40 })
  policy_type!: ProcurementPolicyType;

  @Column({ type: 'varchar', length: 40, default: 'global' })
  scope!: ProcurementPolicyScope;

  @Column({ name: 'scope_ref', length: 120, nullable: true })
  scope_ref?: string | null;

  @Column({ name: 'threshold_amount', type: 'decimal', precision: 14, scale: 2, nullable: true })
  threshold_amount?: number | null;

  @Column({ length: 3, default: 'USD' })
  currency!: string;

  @Column({ type: 'text', nullable: true })
  condition?: string | null;

  @Column({ type: 'varchar', length: 24, default: 'require_approval' })
  action!: ProcurementPolicyAction;

  @Column({ type: 'varchar', length: 16, default: 'warning' })
  severity!: ProcurementPolicySeverity;

  @Column({ type: 'varchar', length: 16, default: 'draft' })
  status!: ProcurementPolicyStatus;

  @Column({ name: 'created_by', length: 100, nullable: true })
  created_by?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  created_at!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at!: Date;
}
