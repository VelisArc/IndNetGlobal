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
import { Organization } from '../../iam/entities/organization.entity';

export enum EmbeddingProvider {
  OPENAI = 'openai',
  COHERE = 'cohere',
  VOYAGE = 'voyage',
  HUGGINGFACE = 'huggingface',
  VERTEX_AI = 'vertex_ai',
  AZURE_OPENAI = 'azure_openai',
  CUSTOM = 'custom',
}

export enum EmbeddingStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  DEPRECATED = 'deprecated',
  TRAINING = 'training',
  ERROR = 'error',
}

@Entity('embedding_models')
@Index(['organizationId', 'provider'])
@Index(['organizationId', 'status'])
export class EmbeddingModelEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'varchar', length: 100 })
  name: string;

  @Column({ type: 'varchar', length: 50 })
  provider: EmbeddingProvider;

  @Column({ type: 'varchar', length: 100 })
  modelId: string;

  @Column({ type: 'int' })
  dimension: number;

  @Column({ type: 'int', default: 8192 })
  maxTokens: number;

  @Column({ type: 'varchar', length: 50, default: 'cosine' })
  similarityMetric: string;

  @Column({ type: 'decimal', precision: 10, scale: 6, nullable: true })
  costPer1kTokens: number;

  @Column({ type: 'varchar', length: 20, default: 'active' })
  status: EmbeddingStatus;

  @Column({ type: 'simple-json', nullable: true })
  config: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  credentials: Record<string, any>;

  @Column({ type: 'boolean', default: false })
  isDefault: boolean;

  @Column({ type: 'boolean', default: false })
  isCustom: boolean;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'simple-json', nullable: true })
  performanceMetrics: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @Column({ type: Date, nullable: true })
  lastUsedAt: Date;

  @Column({ type: 'bigint', default: 0 })
  totalEmbeddingsGenerated: number;
}