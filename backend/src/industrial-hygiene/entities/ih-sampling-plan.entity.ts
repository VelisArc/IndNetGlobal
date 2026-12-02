import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const IH_PLAN_STATUSES = ['active', 'overdue', 'suspended'] as const;
export type IhPlanStatus = (typeof IH_PLAN_STATUSES)[number];

/**
 * A recurring occupational hygiene monitoring plan: who monitors what, where,
 * how often and by which analytical method. `overdue` is derived from
 * `next_due_date` and is kept in sync by the service, never set by clients.
 */
@Entity('ih_sampling_plans')
@Check(
  'CHK_ih_plan_status',
  "status IN ('active','overdue','suspended')",
)
@Check('CHK_ih_plan_frequency', 'required_frequency_days >= 1 AND sample_count >= 0')
@Index('UQ_ih_plan_number', ['organization_id', 'plan_number'], { unique: true })
@Index('IDX_ih_plan_org_status', ['organization_id', 'status', 'next_due_date'])
@Index('IDX_ih_plan_org_agent', ['organization_id', 'agent_id'])
@Index('IDX_ih_plan_org_assigned', ['organization_id', 'assigned_to', 'status'])
@Index('IDX_ih_plan_org_area', ['organization_id', 'area'])
export class IhSamplingPlan {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 40 })
  plan_number: string;

  @Column({ length: 200 })
  name: string;

  @Column('uuid')
  agent_id: string;

  @Column({ length: 40, default: '' })
  agent_code: string;

  @Column({ length: 200, default: '' })
  agent_name: string;

  @Column({ length: 120, default: '' })
  area: string;

  @Column({ length: 120, default: '' })
  department: string;

  /** Comma separated job roles covered by this plan. */
  @Column({ length: 500, default: '' })
  job_roles: string;

  /** Monitoring interval in days (OSHA/ACGIH exposure frequency). */
  @Column({ type: 'integer', default: 180 })
  required_frequency_days: number;

  /** Analytical method reference, e.g. NIOSH 1500 / OSHA ID-180 / EN 689. */
  @Column({ length: 120, default: '' })
  method: string;

  /** Regulatory driver behind the plan, e.g. OSHA 1910.1000 / COSHH. */
  @Column({ length: 200, default: '' })
  regulatory_driver: string;

  @Column({ type: Date, nullable: true })
  next_due_date: string | null;

  @Column({ type: Date, nullable: true })
  last_sample_date: string | null;

  @Column({ type: 'integer', default: 0 })
  sample_count: number;

  @Column({ type: 'varchar', length: 20, default: 'active' })
  status: IhPlanStatus;

  @Column('uuid', { nullable: true })
  assigned_to: string | null;

  @Column({ length: 200, default: '' })
  assigned_name: string;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
