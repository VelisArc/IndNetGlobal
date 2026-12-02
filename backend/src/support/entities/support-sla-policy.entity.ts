import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const SUPPORT_PRIORITIES = ['low', 'normal', 'high', 'urgent'] as const;
export type SupportPriority = (typeof SUPPORT_PRIORITIES)[number];

/**
 * Built-in fallback targets, used only when neither an organization-specific
 * nor a platform-wide SLA policy covers the priority;
 *
 * first response minutes / resolution minutes;
 */
export const DEFAULT_SLA_TARGETS: Record<
  SupportPriority,
  { first_response_minutes: number; resolution_minutes: number }
> = {
  low: { first_response_minutes: 480, resolution_minutes: 5760 },
  normal: { first_response_minutes: 240, resolution_minutes: 2880 },
  high: { first_response_minutes: 60, resolution_minutes: 1440 },
  urgent: { first_response_minutes: 15, resolution_minutes: 480 },
};

/**
 * An SLA policy applies to exactly one priority within one scope:
 * either a single organization (`organization_id` set) or the whole
 * platform (`organization_id IS NULL`);
 *
 * At most one ACTIVE policy per (organization_id, priority) pair is allowed;
 * That invariant is enforced in `SupportService` (check + ConflictException)
 * rather than by a partial unique index, which TypeORM/SQLite migrations in
 * this repository do not express portably;
 */
@Entity('support_sla_policies')
@Check(
  'CHK_support_sla_policy_minutes',
  'first_response_minutes > 0 AND resolution_minutes > 0',
)
@Index('IDX_support_sla_policies_scope', [
  'organization_id',
  'priority',
  'is_active',
])
export class SupportSlaPolicy {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  /** NULL = platform-wide default policy. */
  @Column({ nullable: true })
  organization_id: string | null;

  @Column({ length: 120 })
  name: string;

  @Column({ type: 'varchar', length: 20, default: 'normal' })
  priority: SupportPriority;

  @Column({ type: 'int' })
  first_response_minutes: number;

  @Column({ type: 'int' })
  resolution_minutes: number;

  @Column({ default: true })
  is_active: boolean;

  /** Platform role that should be pinged when this policy is breached. */
  @Column({ length: 60, nullable: true })
  escalation_role: string | null;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
