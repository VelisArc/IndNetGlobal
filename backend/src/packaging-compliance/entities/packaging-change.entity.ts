import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const CHANGE_REASONS = [
  'cost_reduction',
  'sustainability',
  'supplier_switch',
  'regulatory',
  'design_change',
  'damage_reduction',
] as const;
export type ChangeReason = (typeof CHANGE_REASONS)[number];

export const CHANGE_STATES = [
  'draft',
  'submitted',
  'approved',
  'rejected',
  'activated',
  'rolled_back',
] as const;
export type ChangeState = (typeof CHANGE_STATES)[number];

/** A change request raised against an approved packaging specification. */
@Entity('pk_changes')
@Check(
  'CHK_pk_change_reason',
  "change_reason IN ('cost_reduction','sustainability','supplier_switch','regulatory','design_change','damage_reduction')",
)
@Check(
  'CHK_pk_change_state',
  "approval_state IN ('draft','submitted','approved','rejected','activated','rolled_back')",
)
@Index('UQ_pk_change_number', ['organization_id', 'change_number'], { unique: true })
@Index('IDX_pk_change_org_spec', ['organization_id', 'spec_id', 'created_at'])
@Index('IDX_pk_change_org_state', ['organization_id', 'approval_state', 'change_reason'])
export class PackagingChange {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  /** Server-generated business key: CHG-YYYYMMDD-NNNN. */
  @Column({ length: 40 })
  change_number: string;

  @Column('uuid')
  spec_id: string;

  @Column({ length: 200, default: '' })
  title: string;

  @Column({ type: 'varchar', length: 20, default: 'cost_reduction' })
  change_reason: ChangeReason;

  /** Deltas versus the specification being changed; signed values. */
  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  cost_delta: number;

  @Column({ type: 'decimal', precision: 14, scale: 3, default: 0 })
  weight_delta: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  recyclability_delta: number;

  @Column({ type: 'varchar', length: 16, default: 'draft' })
  approval_state: ChangeState;

  @Column({ type: Date, nullable: true })
  effective_date: string | null;

  @Column({ type: 'text', default: '' })
  rollback_plan: string;

  @Column({ length: 200, default: '' })
  decided_by_name: string;

  @Column({ type: Date, nullable: true })
  decided_at: string | null;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
