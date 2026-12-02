import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const COLLECTION_POLICY_STATUSES = [
  'draft',
  'active',
  'inactive',
] as const;
export type CollectionPolicyStatus = (typeof COLLECTION_POLICY_STATUSES)[number];

export const DUNNING_CHANNELS = ['email', 'sms', 'letter', 'manual'] as const;
export type DunningChannel = (typeof DUNNING_CHANNELS)[number];

/** Configurable aging/escalation rules applied to a workspace's collection cases. */
@Entity('collection_policies')
@Check(
  'CHK_collection_policy_status',
  "status IN ('draft','active','inactive')",
)
@Check(
  'CHK_collection_policy_channel',
  "channel IN ('email','sms','letter','manual')",
)
@Check('CHK_collection_policy_days', 'grace_days >= 0 AND notice_interval_days >= 1')
@Check('CHK_collection_policy_notices', 'max_notices >= 1 AND max_notices <= 12')
@Index('UQ_collection_policy_code', ['organization_id', 'code'], { unique: true })
@Index('IDX_collection_policy_org_status', ['organization_id', 'status'])
export class CollectionPolicy {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 40 })
  code: string;

  @Column({ length: 200 })
  name: string;

  @Column({ length: 3, default: 'INR' })
  currency: string;

  @Column({ type: 'varchar', length: 16, default: 'email' })
  channel: DunningChannel;

  @Column({ type: 'integer', default: 5 })
  grace_days: number;

  @Column({ type: 'integer', default: 7 })
  notice_interval_days: number;

  @Column({ type: 'integer', default: 3 })
  max_notices: number;

  @Column({ type: 'integer', default: 30 })
  escalate_after_days: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  escalation_amount: number;

  @Column({ type: 'boolean', default: true })
  auto_escalate: boolean;

  @Column({ type: 'boolean', default: true })
  ptp_required: boolean;

  @Column({ type: 'varchar', length: 16, default: 'draft' })
  status: CollectionPolicyStatus;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
