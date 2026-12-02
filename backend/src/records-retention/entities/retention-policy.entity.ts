import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const RECORD_CATEGORIES = [
  'invoice',
  'contract',
  'customer',
  'supplier',
  'quality',
  'hr',
  'general',
] as const;
export type RecordCategory = (typeof RECORD_CATEGORIES)[number];

export const RETENTION_ACTIONS = ['archive', 'delete', 'anonymize'] as const;
export type RetentionAction = (typeof RETENTION_ACTIONS)[number];

export const RETENTION_POLICY_STATUSES = [
  'draft',
  'active',
  'inactive',
] as const;
export type RetentionPolicyStatus =
  (typeof RETENTION_POLICY_STATUSES)[number];

/** Governing rule for how long a record category must be kept. */
@Entity('retention_policies')
@Check(
  'CHK_retention_policy_status',
  "status IN ('draft','active','inactive')",
)
@Check(
  'CHK_retention_policy_action',
  "action IN ('archive','delete','anonymize')",
)
@Check(
  'CHK_retention_policy_category',
  "category IN ('invoice','contract','customer','supplier','quality','hr','general')",
)
@Check('CHK_retention_policy_days', 'retention_days >= 1 AND retention_days <= 36500')
@Index('UQ_retention_policy_code', ['organization_id', 'code'], { unique: true })
@Index('IDX_retention_policy_org_status', ['organization_id', 'status'])
export class RetentionPolicy {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 40 })
  code: string;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'varchar', length: 20 })
  category: RecordCategory;

  @Column({ type: 'integer', default: 2555 })
  retention_days: number;

  @Column({ type: 'varchar', length: 16, default: 'archive' })
  action: RetentionAction;

  @Column({ length: 200, default: '' })
  legal_basis: string;

  @Column({ type: 'varchar', length: 16, default: 'draft' })
  status: RetentionPolicyStatus;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
