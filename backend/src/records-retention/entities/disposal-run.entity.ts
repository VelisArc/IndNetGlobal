import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const DISPOSAL_RUN_STATUSES = [
  'draft',
  'completed',
  'cancelled',
] as const;
export type DisposalRunStatus = (typeof DISPOSAL_RUN_STATUSES)[number];

/** A batch execution log of retention-driven archive/dispose decisions. */
@Entity('disposal_runs')
@Check(
  'CHK_disposal_run_status',
  "status IN ('draft','completed','cancelled')",
)
@Check(
  'CHK_disposal_run_counts',
  'requested_count >= 0 AND disposed_count >= 0 AND skipped_count >= 0',
)
@Index('UQ_disposal_run_number', ['organization_id', 'run_number'], {
  unique: true,
})
@Index('IDX_disposal_run_org', ['organization_id', 'created_at'])
export class DisposalRun {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 40 })
  run_number: string;

  @Column({ type: Date })
  executed_on: string;

  @Column({ length: 16, default: 'archive' })
  action: string;

  @Column({ type: 'integer', default: 0 })
  requested_count: number;

  @Column({ type: 'integer', default: 0 })
  disposed_count: number;

  @Column({ type: 'integer', default: 0 })
  skipped_count: number;

  @Column({ type: 'varchar', length: 16, default: 'completed' })
  status: DisposalRunStatus;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column('uuid', { nullable: true })
  executed_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
