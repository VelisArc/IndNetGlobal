import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';

export enum FeatureType {
  NUMERIC = 'numeric',
  CATEGORICAL = 'categorical',
  TEXT = 'text',
  EMBEDDING = 'embedding',
  TIMESTAMP = 'timestamp',
  BOOLEAN = 'boolean',
}

export enum FeatureStatus {
  DRAFT = 'draft',
  ACTIVE = 'active',
  DEPRECATED = 'deprecated',
  ARCHIVED = 'archived',
}

export enum FeatureSourceType {
  DATABASE = 'database',
  API = 'api',
  FILE = 'file',
  MESSAGE_QUEUE = 'message_queue',
  STREAM = 'stream',
  EXTERNAL = 'external',
}

@Entity('ml_feature_groups')
@Index(['organizationId', 'status'])
export class MLFeatureGroup {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organizationId: string;

  @Column()
  @Index()
  groupId: string;

  @Column()
  name: string;

  @Column({ type: 'text' })
  description: string;

  @Column({ type: 'enum', enum: FeatureStatus, default: FeatureStatus.DRAFT })
  status: FeatureStatus;

  @Column({ type: 'jsonb', nullable: true })
  tags: string[];

  @Column({ nullable: true })
  ownerId: string;

  @Column({ nullable: true })
  createdAt: Date;

  @Column({ nullable: true })
  updatedAt: Date;
}

@Entity('ml_features')
@Index(['organizationId', 'status', 'entityType'])
export class MLFeature {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organizationId: string;

  @Column({ type: 'uuid' })
  @Index()
  featureGroupId: string;

  @Column()
  @Index()
  featureId: string;

  @Column()
  name: string;

  @Column({ type: 'text' })
  description: string;

  @Column({ type: 'enum', enum: FeatureType })
  type: FeatureType;

  @Column({ type: 'enum', enum: FeatureSourceType })
  sourceType: FeatureSourceType;

  @Column({ type: 'enum', enum: FeatureStatus, default: FeatureStatus.DRAFT })
  status: FeatureStatus;

  @Column({ type: 'jsonb' })
  metadata: Record<string, any>;

  @Column({ nullable: true })
  entityType: string;

  @Column({ nullable: true })
  version: number;

  @Column({ nullable: true })
  createdAt: Date;

  @Column({ nullable: true })
  updatedAt: Date;

  @Column({ nullable: true })
  createdById: string;

  @Column({ type: 'uuid', nullable: true })
  approvedById?: string;

  @Column({ type: 'timestamp with time zone', nullable: true })
  approvedAt?: Date;
}

@Entity('ml_feature_values')
@Index(['featureGroupId', 'entityId', 'eventTimestamp'])
export class MLFeatureValue {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  featureGroupId: string;

  @Column({ type: 'uuid' })
  @Index()
  featureId: string;

  @Column()
  @Index()
  entityId: string;

  @Column({ type: 'jsonb' })
  value: Record<string, any>;

  @Column({ type: 'timestamp' })
  @Index()
  eventTimestamp: Date;

  @Column({ default: 0 })
  isLatest: boolean;

  @Column({ nullable: true })
  createdAt: Date;
}

@Entity('ml_feature_servicing_endpoints')
@Index(['organizationId'])
export class MLFeatureServingEndpoint {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organizationId: string;

  @Column()
  endpointUrl: string;

  @Column({ default: true })
  isHealthy: boolean;

  @Column({ nullable: true })
  lastHealthCheck: Date;

  @Column({ nullable: true })
  responseTimeMs: number;

  @Column({ nullable: true })
  requestCount: number;

  @Column({ nullable: true })
  errorCount: number;

  @Column({ type: 'text', nullable: true })
  errorMessage?: string | null;

  @Column({ nullable: true })
  createdAt: Date;

  @Column({ nullable: true })
  updatedAt: Date;
}