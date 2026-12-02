import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const ECO_ACTION_TYPES = [
  'add_line',
  'update_line',
  'remove_line',
  'replace_part',
  'set_cost',
  'set_scrap',
  'release_revision',
  'custom',
] as const;
export type EcoActionType = (typeof ECO_ACTION_TYPES)[number];

export const ECO_ACTION_STATUSES = [
  'open',
  'in_progress',
  'done',
  'skipped',
  'blocked',
] as const;
export type EcoActionStatus = (typeof ECO_ACTION_STATUSES)[number];

@Entity('plm_eco_actions')
@Check(
  'CHK_plm_eco_action_type',
  "action_type IN ('add_line','update_line','remove_line','replace_part','set_cost','set_scrap','release_revision','custom')",
)
@Check(
  'CHK_plm_eco_action_status',
  "status IN ('open','in_progress','done','skipped','blocked')",
)
@Index('IDX_plm_eco_action_eco', ['organization_id', 'eco_id', 'status'])
export class EngineeringChangeAction {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column('uuid')
  eco_id: string;

  @Column({ type: 'varchar', length: 30 })
  action_type: EcoActionType;

  @Column({ type: 'varchar', length: 20, default: 'open' })
  status: EcoActionStatus;

  @Column('uuid', { nullable: true })
  target_line_id: string | null;

  @Column('uuid', { nullable: true })
  target_revision_id: string | null;

  /** Typed action payload; validated again when the ECO is applied. */
  @Column({ type: 'simple-json', default: '{}' })
  payload: Record<string, any>;

  @Column({ length: 200, default: '' })
  owner_name: string;

  @Column({ type: Date, nullable: true })
  due_date: string | null;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column({ type: 'text', default: '' })
  result: string;

  @Column({ nullable: true })
  completed_at: Date | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
