import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const YARD_MOVE_TYPES = ['spot_to_spot', 'drop', 'hook', 'live_load'] as const;
export type YardMoveType = (typeof YARD_MOVE_TYPES)[number];

export const YARD_MOVE_STATUSES = [
  'queued',
  'assigned',
  'in_progress',
  'completed',
  'cancelled',
] as const;
export type YardMoveStatus = (typeof YARD_MOVE_STATUSES)[number];

/** A yard jockey task moving a trailer between spots or onto a door. */
@Entity('yd_moves')
@Check(
  'CHK_move_type',
  "move_type IN ('spot_to_spot','drop','hook','live_load')",
)
@Check(
  'CHK_move_status',
  "status IN ('queued','assigned','in_progress','completed','cancelled')",
)
@Check('CHK_move_dwell_avoided', 'dwell_avoided_minutes >= 0')
@Index('UQ_move_number', ['organization_id', 'move_number'], { unique: true })
@Index('IDX_move_org_status', ['organization_id', 'status', 'created_at'])
@Index('IDX_move_org_check_in', ['organization_id', 'check_in_id'])
@Index('IDX_move_org_assigned', ['organization_id', 'assigned_to', 'status'])
export class YardMove {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 40 })
  move_number: string;

  @Column('uuid')
  warehouse_id: string;

  @Column('uuid', { nullable: true })
  check_in_id: string | null;

  @Column({ length: 60, default: '' })
  trailer_no: string;

  @Column('uuid', { nullable: true })
  from_spot_id: string | null;

  @Column('uuid', { nullable: true })
  to_spot_id: string | null;

  @Column({ length: 60, default: '' })
  from_spot_code: string;

  @Column({ length: 60, default: '' })
  to_spot_code: string;

  @Column({ type: 'varchar', length: 16, default: 'spot_to_spot' })
  move_type: YardMoveType;

  @Column({ type: 'varchar', length: 16, default: 'queued' })
  status: YardMoveStatus;

  @Column('uuid', { nullable: true })
  assigned_to: string | null;

  @Column({ length: 160, default: '' })
  assigned_name: string;

  @Column({ type: 'text', default: '' })
  reason: string;

  @Column({ type: 'timestamptz', default: () => 'NOW()' })
  requested_at: Date;

  @Column({ type: 'timestamptz', nullable: true })
  assigned_at: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  completed_at: Date | null;

  @Column({ type: 'integer', default: 0 })
  dwell_avoided_minutes: number;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}