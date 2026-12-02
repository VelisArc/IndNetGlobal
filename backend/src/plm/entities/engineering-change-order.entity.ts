import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const ECO_STATUSES = [
  'draft',
  'review',
  'approved',
  'in_progress',
  'completed',
  'rejected',
  'cancelled',
] as const;
export type EcoStatus = (typeof ECO_STATUSES)[number];

export const ECO_TRANSITIONS: Record<EcoStatus, EcoStatus[]> = {
  draft: ['review', 'cancelled'],
  review: ['approved', 'rejected', 'draft'],
  approved: ['in_progress', 'cancelled'],
  in_progress: ['completed', 'cancelled'],
  completed: [],
  rejected: ['draft'],
  cancelled: ['draft'],
};

@Entity('plm_engineering_change_orders')
@Check(
  'CHK_plm_eco_status',
  "status IN ('draft','review','approved','in_progress','completed','rejected','cancelled')",
)
@Check(
  'CHK_plm_eco_priority',
  "priority IN ('critical','high','medium','low')",
)
@Index('UQ_plm_eco_number', ['organization_id', 'eco_number'], { unique: true })
@Index('IDX_plm_eco_org_status', ['organization_id', 'status'])
@Index('IDX_plm_eco_target', ['organization_id', 'target_revision_id'])
export class EngineeringChangeOrder {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 50 })
  eco_number: string;

  @Column({ length: 300 })
  title: string;

  @Column({ type: 'text', default: '' })
  reason: string;

  @Column({ type: 'varchar', length: 20, default: 'draft' })
  status: EcoStatus;

  @Column({ type: 'varchar', length: 10, default: 'medium' })
  priority: 'critical' | 'high' | 'medium' | 'low';

  @Column('uuid', { nullable: true })
  target_revision_id: string | null;

  @Column({ type: 'text', default: '' })
  impact: string;

  @Column({ nullable: true })
  requested_by: string | null;

  @Column({ length: 200, default: '' })
  requested_by_name: string;

  @Column({ length: 200, default: '' })
  assignee_name: string;

  @Column({ length: 200, default: '' })
  approved_by_name: string;

  @Column({ nullable: true })
  approved_at: Date | null;

  @Column({ nullable: true })
  applied_at: Date | null;

  @Column({ type: Date, nullable: true })
  due_date: string | null;

  @Column({ default: 0 })
  actions_count: number;

  @Column({ default: 0 })
  actions_done: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
