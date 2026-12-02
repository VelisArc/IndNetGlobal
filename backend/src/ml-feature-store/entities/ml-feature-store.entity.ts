import {
  Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn,
  Index, ManyToOne, JoinColumn, Unique,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum FeatureType {
  NUMERIC = 'numeric',
  CATEGORICAL = 'categorical',
  BOOLEAN = 'boolean',
  TIMESTAMP = 'timestamp',
  TEXT = 'text',
  EMBEDDING = 'embedding',
}

export enum FeatureStatus {
  DRAFT = 'draft',
  ACTIVE = 'active',
  DEPRECATED = 'deprecated',
  ARCHIVED = 'archived',
}

export enum DatasetStatus {
  BUILDING = 'building',
  READY = 'ready',
  FAILED = 'failed',
}

export enum ModelStage {
  DEVELOPMENT = 'development',
  STAGING = 'staging',
  PRODUCTION = 'production',
  ARCHIVED = 'archived',
}

export enum RunStatus {
  RUNNING = 'running',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
}

@Entity('ml_feature_definitions')
@Index(['organization_id', 'name', 'version'], { unique: true })
@Index(['organization_id', 'status'])
export class FeatureDefinition {
  @PrimaryGeneratedColumn('uuid') id: string;

  @Column({ type: 'varchar' }) organization_id: string;
  @ManyToOne(() => Organization) @JoinColumn({ name: 'organization_id' }) organization: Organization;

  @Column({ type: 'varchar', length: 200 }) name: string;
  @Column({ type: 'varchar', length: 50 }) version: string;
  @Column({ type: 'text', nullable: true }) description: string;

  @Column({ type: 'varchar', length: 40 }) feature_type: FeatureType;
  @Column({ type: 'varchar', length: 100, nullable: true }) entity_type: string;

  @Column({ type: 'varchar', length: 30, default: FeatureStatus.DRAFT }) status: FeatureStatus;

  @Column({ type: 'simple-json' }) transformation: {
    source: string;
    query?: string;
    expression?: string;
    aggregation?: string;
    window?: string;
    dependencies?: string[];
  };

  @Column({ type: 'simple-json', nullable: true }) schema: {
    dataType: string;
    nullable: boolean;
    defaultValue?: any;
    constraints?: Record<string, any>;
  };

  @Column({ type: 'simple-json', nullable: true }) statistics: {
    count: number;
    mean?: number;
    std?: number;
    min?: number;
    max?: number;
    nullRate: number;
    distinctCount: number;
    histogram?: Array<{ bucket: string; count: number }>;
  };

  @Column({ type: 'simple-json', nullable: true }) lineage: {
    upstream: string[];
    downstream: string[];
    owner: string;
  };

  @Column({ type: 'int', default: 0 }) usage_count: number;
  @Column({ type: Date, nullable: true }) last_computed_at: Date;
  @Column({ type: 'varchar', length: 20, default: 'batch' }) serving_mode: string;

  @Column({ type: 'uuid' }) created_by_id: string;
  @ManyToOne(() => User) @JoinColumn({ name: 'created_by_id' }) created_by: User;

  @Column({ type: 'simple-json', nullable: true }) tags: string[];
  @Column({ type: 'simple-json', nullable: true }) metadata: Record<string, any>;

  @CreateDateColumn() created_at: Date;
  @UpdateDateColumn() updated_at: Date;
}

@Entity('ml_feature_values')
@Index(['organization_id', 'feature_id', 'entity_id'], { unique: true })
@Index(['organization_id', 'feature_id', 'computed_at'])
export class FeatureValue {
  @PrimaryGeneratedColumn('uuid') id: string;

  @Column({ type: 'varchar' }) organization_id: string;
  @ManyToOne(() => Organization) @JoinColumn({ name: 'organization_id' }) organization: Organization;

  @Column({ type: 'uuid' }) feature_id: string;
  @ManyToOne(() => FeatureDefinition) @JoinColumn({ name: 'feature_id' }) feature: FeatureDefinition;

  @Column({ type: 'varchar', length: 200 }) entity_id: string;
  @Column({ type: 'simple-json' }) value: any;
  @Column({ type: Date }) computed_at: Date;
  @Column({ type: Date, nullable: true }) expires_at: Date;

  @Column({ type: 'simple-json', nullable: true }) metadata: Record<string, any>;
  @CreateDateColumn() created_at: Date;
  @UpdateDateColumn() updated_at: Date;
}

@Entity('ml_training_datasets')
@Index(['organization_id', 'name', 'version'], { unique: true })
@Index(['organization_id', 'status'])
export class TrainingDataset {
  @PrimaryGeneratedColumn('uuid') id: string;

  @Column({ type: 'varchar' }) organization_id: string;
  @ManyToOne(() => Organization) @JoinColumn({ name: 'organization_id' }) organization: Organization;

  @Column({ type: 'varchar', length: 200 }) name: string;
  @Column({ type: 'varchar', length: 50 }) version: string;
  @Column({ type: 'text', nullable: true }) description: string;

  @Column({ type: 'simple-json' }) feature_ids: string[];
  @Column({ type: 'varchar', length: 100, nullable: true }) entity_type: string;

  @Column({ type: 'simple-json' }) filters: {
    dateRange?: { from: string; to: string };
    entityIds?: string[];
    labelExpression?: string;
    sampleSize?: number;
  };

  @Column({ type: 'varchar', length: 20, default: DatasetStatus.BUILDING }) status: DatasetStatus;

  @Column({ type: 'simple-json', nullable: true }) statistics: {
    rowCount: number;
    columnCount: number;
    labelDistribution?: Record<string, number>;
    missingValues?: Record<string, number>;
  };

  @Column({ type: 'varchar', length: 500, nullable: true }) storage_path: string;
  @Column({ type: 'int', default: 0 }) size_bytes: number;
  @Column({ type: 'bigint', nullable: true }) checksum: string;

  @Column({ type: 'uuid' }) created_by_id: string;
  @ManyToOne(() => User) @JoinColumn({ name: 'created_by_id' }) created_by: User;

  @Column({ type: 'simple-json', nullable: true }) metadata: Record<string, any>;
  @CreateDateColumn() created_at: Date;
  @UpdateDateColumn() updated_at: Date;
}

@Entity('ml_model_registry')
@Index(['organization_id', 'name', 'version'], { unique: true })
@Index(['organization_id', 'stage'])
export class ModelRegistry {
  @PrimaryGeneratedColumn('uuid') id: string;

  @Column({ type: 'varchar' }) organization_id: string;
  @ManyToOne(() => Organization) @JoinColumn({ name: 'organization_id' }) organization: Organization;

  @Column({ type: 'varchar', length: 200 }) name: string;
  @Column({ type: 'varchar', length: 50 }) version: string;
  @Column({ type: 'text', nullable: true }) description: string;

  @Column({ type: 'varchar', length: 100 }) framework: string;
  @Column({ type: 'varchar', length: 100 }) model_type: string;

  @Column({ type: 'uuid', nullable: true }) dataset_id: string;
  @ManyToOne(() => TrainingDataset) @JoinColumn({ name: 'dataset_id' }) dataset: TrainingDataset;

  @Column({ type: 'simple-json', nullable: true }) feature_ids: string[];

  @Column({ type: 'varchar', length: 30, default: ModelStage.DEVELOPMENT }) stage: ModelStage;

  @Column({ type: 'simple-json', nullable: true }) metrics: Record<string, number>;
  @Column({ type: 'simple-json', nullable: true }) parameters: Record<string, any>;
  @Column({ type: 'simple-json', nullable: true }) artifacts: {
    modelPath?: string;
    sizeBytes?: number;
    checksum?: string;
    format?: string;
  };

  @Column({ type: Date, nullable: true }) deployed_at: Date;
  @Column({ type: 'uuid', nullable: true }) deployed_by_id: string;

  @Column({ type: 'simple-json', nullable: true }) drift_config: {
    enabled: boolean;
    metrics: string[];
    thresholds: Record<string, number>;
  };

  @Column({ type: 'simple-json', nullable: true }) metadata: Record<string, any>;

  @Column({ type: 'uuid' }) created_by_id: string;
  @ManyToOne(() => User) @JoinColumn({ name: 'created_by_id' }) created_by: User;

  @CreateDateColumn() created_at: Date;
  @UpdateDateColumn() updated_at: Date;
}

@Entity('ml_experiment_runs')
@Index(['organization_id', 'model_id'])
@Index(['organization_id', 'status'])
export class ExperimentRun {
  @PrimaryGeneratedColumn('uuid') id: string;

  @Column({ type: 'varchar' }) organization_id: string;
  @ManyToOne(() => Organization) @JoinColumn({ name: 'organization_id' }) organization: Organization;

  @Column({ type: 'varchar', length: 200 }) name: string;
  @Column({ type: 'uuid', nullable: true }) model_id: string;
  @ManyToOne(() => ModelRegistry) @JoinColumn({ name: 'model_id' }) model: ModelRegistry;

  @Column({ type: 'varchar', length: 20, default: RunStatus.RUNNING }) status: RunStatus;

  @Column({ type: 'simple-json', nullable: true }) parameters: Record<string, any>;
  @Column({ type: 'simple-json', nullable: true }) metrics: Record<string, number>;
  @Column({ type: 'simple-json', nullable: true }) tags: Record<string, string>;

  @Column({ type: 'text', nullable: true }) notes: string;
  @Column({ type: 'int', default: 0 }) duration_seconds: number;
  @Column({ type: Date, nullable: true }) started_at: Date;
  @Column({ type: Date, nullable: true }) ended_at: Date;

  @Column({ type: 'uuid' }) created_by_id: string;
  @ManyToOne(() => User) @JoinColumn({ name: 'created_by_id' }) created_by: User;

  @Column({ type: 'simple-json', nullable: true }) metadata: Record<string, any>;
  @CreateDateColumn() created_at: Date;
  @UpdateDateColumn() updated_at: Date;
}

export const MLFeatureStoreEntities = [
  FeatureDefinition,
  FeatureValue,
  TrainingDataset,
  ModelRegistry,
  ExperimentRun,
];