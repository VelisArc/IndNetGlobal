import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const SOP_CYCLE_STATUSES = [
  'draft',
  'data_collection',
  'reconciled',
  'consensus',
  'approved',
  'published',
  'cancelled',
] as const;
export type SopCycleStatus = (typeof SOP_CYCLE_STATUSES)[number];

@Entity('sop_cycle')
@Check('CHK_sop_cycle_status', "status IN ('draft','data_collection','reconciled','consensus','approved','published','cancelled')")
@Check('CHK_sop_cycle_period', 'LENGTH(period) = 7')
@Index('UQ_sop_cycle_number', ['organization_id', 'cycle_number'], { unique: true })
@Index('IDX_sop_cycle_org_status', ['organization_id', 'status', 'created_at'])
export class SopCycle {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 40 })
  cycle_number: string;

  /** Planning period in YYYY-MM form. */
  @Column({ length: 7 })
  period: string;

  @Column({ type: Date, nullable: true })
  period_start: string | null;

  @Column({ type: Date, nullable: true })
  period_end: string | null;

  @Column({ type: 'varchar', length: 24, default: 'draft' })
  status: SopCycleStatus;

  @Column('uuid', { nullable: true })
  demand_owner_user_id: string | null;

  @Column('uuid', { nullable: true })
  supply_owner_user_id: string | null;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column({ nullable: true })
  approved_at: Date | null;

  @Column('uuid', { nullable: true })
  approved_by: string | null;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
