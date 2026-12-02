import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { ModelEntity } from './model.entity';
import { ModelVersionEntity } from './model-version.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum LineageType {
  DATA = 'data',
  CODE = 'code',
  MODEL = 'model',
  ENVIRONMENT = 'environment',
  PARAMETER = 'parameter',
  METRIC = 'metric',
  ARTIFACT = 'artifact',
}

export enum LineageRelation {
  DERIVED_FROM = 'derived_from',
  TRAINED_ON = 'trained_on',
  VALIDATED_ON = 'validated_on',
  DEPLOYED_WITH = 'deployed_with',
  MONITORED_WITH = 'monitored_with',
  EXPERIMENTED_ON = 'experimented_on',
  COMPARED_WITH = 'compared_with',
  PROMOTED_FROM = 'promoted_from',
  ROLLED_BACK_TO = 'rolled_back_to',
  FORKED_FROM = 'forked_from',
  MERGED_WITH = 'merged_with',
  DEPENDS_ON = 'depends_on',
}

@Entity('ai_model_lineage')
@Index(['source_model_id', 'target_model_id'])
@Index(['source_version_id', 'target_version_id'])
@Index(['organization_id', 'relation_type'])
@Index(['source_type', 'source_id'])
@Index(['target_type', 'target_id'])
export class ModelLineageEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'varchar', length: 50 })
  source_type: LineageType;

  @Column({ type: 'uuid' })
  source_id: string;

  @Column({ type: 'uuid', nullable: true })
  source_model_id: string;

  @ManyToOne(() => ModelEntity)
  @JoinColumn({ name: 'source_model_id' })
  source_model: ModelEntity;

  @Column({ type: 'uuid', nullable: true })
  source_version_id: string;

  @ManyToOne(() => ModelVersionEntity)
  @JoinColumn({ name: 'source_version_id' })
  source_version: ModelVersionEntity;

  @Column({ type: 'varchar', length: 50 })
  target_type: LineageType;

  @Column({ type: 'uuid' })
  target_id: string;

  @Column({ type: 'uuid', nullable: true })
  target_model_id: string;

  @ManyToOne(() => ModelEntity)
  @JoinColumn({ name: 'target_model_id' })
  target_model: ModelEntity;

  @Column({ type: 'uuid', nullable: true })
  target_version_id: string;

  @ManyToOne(() => ModelVersionEntity)
  @JoinColumn({ name: 'target_version_id' })
  target_version: ModelVersionEntity;

  @Column({ type: 'varchar', length: 50 })
  relation_type: LineageRelation;

  @Column({ type: 'jsonb', nullable: true })
  metadata: {
    transformation?: string;
    transformation_code?: string;
    parameters?: Record<string, any>;
    quality_metrics?: Record<string, number>;
    validation_results?: Record<string, boolean>;
    timestamp?: Date;
    initiated_by?: string;
    automation_id?: string;
    pipeline_id?: string;
    run_id?: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  diff: {
    added?: any[];
    removed?: any[];
    modified?: any[];
    summary?: string;
  };

  @Column({ type: 'uuid', nullable: true })
  created_by: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @Column({ type: 'boolean', default: true })
  is_active: boolean;

  @Column({ type: 'timestamp', nullable: true })
  deactivated_at: Date;

  @Column({ type: 'uuid', nullable: true })
  deactivated_by: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'deactivated_by' })
  deactivator: User;

  @Column({ type: 'jsonb', nullable: true })
  custom_metadata: Record<string, any>;
}