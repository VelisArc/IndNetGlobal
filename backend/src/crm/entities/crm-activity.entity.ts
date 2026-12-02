import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const CRM_ACTIVITY_TYPES = [
  'note',
  'call',
  'email',
  'meeting',
  'task',
] as const;
export type CrmActivityType = (typeof CRM_ACTIVITY_TYPES)[number];

export const CRM_ACTIVITY_STATUSES = [
  'open',
  'completed',
  'cancelled',
] as const;
export type CrmActivityStatus = (typeof CRM_ACTIVITY_STATUSES)[number];

/** Follow-up tasks are considered due three days after they are created. */
export const TASK_DEFAULT_DUE_DAYS = 3;

/**
 * A logged interaction or follow-up. Exactly one of `contact_id` /
 * `deal_id` must reference a record in the same organization — that invariant
 * is enforced in `CrmService.createActivity` and documented in the
 * `20261130100000-CrmSalesPipeline` migration, because a partial reference
 * (both null, or both set) would orphan the activity from the pipeline;
 */
@Entity('crm_activities')
@Check(
  'CHK_crm_activities_type',
  "type IN ('note','call','email','meeting','task')",
)
@Check(
  'CHK_crm_activities_status',
  "status IN ('open','completed','cancelled')",
)
@Index('IDX_crm_activities_org_contact', ['organization_id', 'contact_id'])
@Index('IDX_crm_activities_org_deal', ['organization_id', 'deal_id'])
@Index('IDX_crm_activities_org_due', ['organization_id', 'status', 'due_at'])
export class CrmActivity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column('uuid', { nullable: true })
  contact_id: string | null;

  @Column('uuid', { nullable: true })
  deal_id: string | null;

  @Column({ type: 'varchar', length: 20, default: 'note' })
  type: CrmActivityType;

  @Column({ length: 300 })
  subject: string;

  @Column({ type: 'text', default: '' })
  body: string;

  @Column({ type: 'varchar', length: 20, default: 'open' })
  status: CrmActivityStatus;

  @Column({ type: Date, nullable: true })
  due_at: Date | null;

  @Column({ type: Date, nullable: true })
  completed_at: Date | null;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
