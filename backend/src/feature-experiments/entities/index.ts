import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export type FlagStatus = 'disabled' | 'enabled' | 'rollout';

@Entity('feature_flags')
@Index('UQ_feature_flag_key', ['flag_key'], { unique: true })
@Index('IDX_feature_flag_status', ['status'])
export class FeatureFlag {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ length: 100 }) flag_key: string;
  @Column({ length: 200 }) name: string;
  @Column({ nullable: true }) description: string | null;
  @Column({ type: 'varchar', length: 20, default: 'disabled' }) status: FlagStatus;
  @Column({ length: 20, default: 'off' }) rollout_stage: string;
  @Column({ type: 'simple-json', default: '[]' }) target_roles: string[];
  @Column({ type: 'simple-json', default: '[]' }) target_organizations: string[];
  @Column({ nullable: true }) rollout_rule: string | null;
  @Column({ default: false }) is_permanent: boolean;
  @Column({ nullable: true }) expires_at: Date | null;
  @Column({ length: 36, nullable: true }) created_by: string | null;
  @CreateDateColumn() created_at: Date;
  @UpdateDateColumn() updated_at: Date;
}

@Entity('experiments')
@Index('IDX_experiment_status', ['status'])
@Index('IDX_experiment_created', ['created_at'])
export class Experiment {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ length: 200 }) name: string;
  @Column({ nullable: true }) hypothesis: string | null;
  @Column({ length: 20, default: 'draft' }) status: string;
  @Column({ type: 'simple-json', default: '{}' }) variants: Record<string, any>;
  @Column({ type: 'simple-json', default: '[]' }) target_roles: string[];
  @Column({ type: 'simple-json', default: '[]' }) target_organizations: string[];
  @Column({ type: 'int', default: 100 }) traffic_percentage: number;
  @Column({ type: 'simple-json', default: '{}' }) metrics: Record<string, any>;
  @Column({ nullable: true }) started_at: Date | null;
  @Column({ nullable: true }) ended_at: Date | null;
  @Column({ nullable: true }) winner_variant: string | null;
  @Column({ nullable: true }) conclusion: string | null;
  @Column({ length: 36, nullable: true }) created_by: string | null;
  @CreateDateColumn() created_at: Date;
  @UpdateDateColumn() updated_at: Date;
}

@Entity('experiment_events')
@Index('IDX_experiment_event_experiment', ['experiment_id'])
@Index('IDX_experiment_event_variant', ['experiment_id', 'variant'])
@Index('IDX_experiment_event_created', ['created_at'])
export class ExperimentEvent {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ length: 36 }) experiment_id: string;
  @Column({ length: 100 }) variant: string;
  @Column({ length: 36 }) user_id: string;
  @Column({ length: 100 }) event_name: string;
  @Column({ type: 'simple-json', default: '{}' }) properties: Record<string, any>;
  @CreateDateColumn() created_at: Date;
}
