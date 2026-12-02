import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  Unique,
  UpdateDateColumn,
} from 'typeorm';

export const FLAG_STATUSES = ['enabled', 'disabled'] as const;
export type FlagStatus = (typeof FLAG_STATUSES)[number];

export const EXPERIMENT_STATUSES = ['draft', 'running', 'paused', 'completed', 'cancelled'] as const;
export type ExperimentStatus = (typeof EXPERIMENT_STATUSES)[number];

@Entity('feature_flags')
@Unique('UQ_feature_flags_org_key', ['organization_id', 'flag_key'])
@Index('IDX_feature_flags_org_status', ['organization_id', 'status'])
@Check('CHK_feature_flags_status', "status IN ('enabled','disabled')")
@Check('CHK_feature_flags_rollout', 'rollout_percentage >= 0 AND rollout_percentage <= 100')
export class FeatureFlag {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 120 })
  flag_key: string;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'text', default: '' })
  description: string;

  @Column({ type: 'varchar', length: 16, default: 'disabled' })
  status: FlagStatus;

  @Column({ type: 'int', default: 100 })
  rollout_percentage: number;

  /** JSON-encoded array of roles allowed to see the flag; empty means all. */
  @Column({ type: 'text', default: '[]' })
  allowed_roles: string;

  @Column({ type: 'uuid', nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('feature_experiments')
@Unique('UQ_feature_experiments_org_key', ['organization_id', 'experiment_key'])
@Index('IDX_feature_experiments_org_status', ['organization_id', 'status'])
@Check(
  'CHK_feature_experiments_status',
  "status IN ('draft','running','paused','completed','cancelled')",
)
@Check('CHK_feature_experiments_allocation', 'allocation_percentage >= 0 AND allocation_percentage <= 100')
export class FeatureExperiment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 120 })
  experiment_key: string;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'text', default: '' })
  description: string;

  @Column({ type: 'varchar', length: 16, default: 'draft' })
  status: ExperimentStatus;

  /** JSON-encoded [{ key, weight }] describing the variants. */
  @Column({ type: 'text', default: '[]' })
  variants: string;

  @Column({ type: 'int', default: 100 })
  allocation_percentage: number;

  @Column({ type: Date, nullable: true })
  started_at: Date | null;

  @Column({ type: Date, nullable: true })
  ended_at: Date | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('feature_experiment_events')
@Index('IDX_feature_events_org_flag', ['organization_id', 'flag_key', 'created_at'])
@Index('IDX_feature_events_experiment', ['experiment_id', 'event_type'])
export class FeatureExperimentEvent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column('uuid', { nullable: true })
  experiment_id: string | null;

  @Column({ length: 120, default: '' })
  flag_key: string;

  @Column({ length: 120, default: '' })
  variant: string;

  @Column({ length: 60 })
  event_type: string;

  @Column('uuid', { nullable: true })
  user_id: string | null;

  @Column({ length: 64, default: '' })
  org_context: string;

  @Column({ type: 'text', default: '{}' })
  metadata: string;

  @CreateDateColumn()
  created_at: Date;
}
