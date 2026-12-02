import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { IntegrationHub } from './integration.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum TemplateCategory {
  DATA_SYNC = 'data_sync',
  API_INTEGRATION = 'api_integration',
  EVENT_PROCESSING = 'event_processing',
  FILE_TRANSFER = 'file_transfer',
  DATABASE_REPLICATION = 'database_replication',
  CDC = 'cdc',
  ETL = 'etl',
  ELT = 'elt',
  STREAMING = 'streaming',
  BATCH_PROCESSING = 'batch_processing',
  WORKFLOW_AUTOMATION = 'workflow_automation',
  B2B = 'b2b',
  IOT = 'iot',
  AI_ML = 'ai_ml',
  CUSTOM = 'custom',
}

export enum TemplateStatus {
  DRAFT = 'draft',
  PUBLISHED = 'published',
  DEPRECATED = 'deprecated',
  ARCHIVED = 'archived',
}

@Entity('integration_hub_templates')
@Index(['hubId', 'category'])
@Index(['organizationId', 'category'])
@Index(['key'], { unique: true })
export class IntegrationTemplate {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  hubId: string;

  @ManyToOne(() => IntegrationHub, (h) => h.templates, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'hub_id' })
  hub: IntegrationHub;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  createdById: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'created_by_id' })
  createdBy: User;

  @Column({ length: 100, unique: true })
  key: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'simple-enum',
    enum: TemplateCategory,
    default: TemplateCategory.CUSTOM,
  })
  category: TemplateCategory;

  @Column({ type: 'simple-json', default: '{}' })
  definition: {
    flowType: string;
    triggerType: string;
    triggerConfig: Record<string, unknown>;
    source: Record<string, unknown>;
    destination: Record<string, unknown>;
    transformations: Array<Record<string, unknown>>;
    errorHandling: Record<string, unknown>;
    scheduling: Record<string, unknown>;
    monitoring: Record<string, unknown>;
  };

  @Column({ type: 'simple-json', default: '{}' })
  parameters: Array<{
    name: string;
    type: 'string' | 'number' | 'boolean' | 'object' | 'array' | 'connection';
    label: string;
    description: string;
    required: boolean;
    defaultValue: unknown;
    options: Array<{ label: string; value: unknown }>;
    validation: Record<string, unknown>;
    dependsOn: string | null;
  }>;

  @Column({ type: 'simple-json', default: '{}' })
  connections: Array<{
    name: string;
    type: string;
    required: boolean;
    description: string;
    suggestedConfigs: Record<string, unknown>[];
  }>;

  @Column({ type: 'simple-json', default: '{}' })
  metadata: {
    tags: string[];
    useCases: string[];
    industry: string[];
    complexity: 'low' | 'medium' | 'high';
    estimatedSetupTimeMinutes: number;
    prerequisites: string[];
    documentation: string | null;
    videoUrl: string | null;
    sampleData: Record<string, unknown> | null;
  };

  @Column({ type: 'simple-json', default: '{}' })
  versioning: {
    currentVersion: string;
    versions: Array<{
      version: string;
      changelog: string;
      definition: Record<string, unknown>;
      createdAt: string;
      createdBy: string;
      isActive: boolean;
    }>;
  };

  @Column({ type: 'simple-json', default: '{}' })
  usage: {
    timesUsed: number;
    lastUsedAt: string | null;
    successRate: number;
    averageSetupTimeMinutes: number;
    ratings: Array<{ userId: string; rating: number; comment: string | null; at: string }>;
  };

  @Column({
    type: 'simple-enum',
    enum: TemplateStatus,
    default: TemplateStatus.DRAFT,
  })
  status: TemplateStatus;

  @Column({ type: 'simple-json', default: '{}' })
  marketplace: {
    listed: boolean;
    price: number | null;
    currency: string | null;
    license: string | null;
    supportLevel: 'community' | 'standard' | 'premium' | null;
    verified: boolean;
  };

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}