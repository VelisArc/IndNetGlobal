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
import { AiContentGeneration } from './ai-content-generation.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum TemplateCategory {
  MARKETING = 'marketing',
  SALES = 'sales',
  SUPPORT = 'support',
  HR = 'hr',
  LEGAL = 'legal',
  FINANCE = 'finance',
  PRODUCT = 'product',
  ENGINEERING = 'engineering',
  OPERATIONS = 'operations',
  EXECUTIVE = 'executive',
  CUSTOM = 'custom',
}

@Entity('content_templates')
@Index(['generatorId', 'category'])
@Index(['organizationId', 'category'])
@Index(['key'], { unique: true })
export class ContentTemplate {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  generatorId: string;

  @ManyToOne(() => AiContentGeneration, (g) => g.templates, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'generator_id' })
  generator: AiContentGeneration;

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

  @Column({ type: 'text' })
  promptTemplate: string;

  @Column({ type: 'simple-json', default: '{}' })
  variables: Array<{
    name: string;
    type: 'string' | 'number' | 'boolean' | 'date' | 'select' | 'multiselect' | 'file' | 'url';
    label: string;
    description: string;
    required: boolean;
    defaultValue: unknown;
    options: Array<{ label: string; value: unknown }>;
    validation: Record<string, unknown>;
    example: string | null;
  }>;

  @Column({ type: 'simple-json', default: '{}' })
  systemPrompt: string;

  @Column({ type: 'simple-json', default: '{}' })
  configuration: {
    temperature: number;
    maxTokens: number;
    topP: number;
    model: string | null;
    responseFormat: 'text' | 'json' | 'markdown' | 'html';
    structuredOutputSchema: Record<string, unknown> | null;
  };

  @Column({ type: 'simple-json', default: '{}' })
  examples: Array<{
    name: string;
    variables: Record<string, unknown>;
    output: string;
    qualityScore: number;
  }>;

  @Column({ type: 'simple-json', default: '{}' })
  metadata: {
    tags: string[];
    useCases: string[];
    targetAudience: string;
    language: string;
    version: string;
    deprecated: boolean;
    replacementTemplateId: string | null;
  };

  @Column({ type: 'simple-json', default: '{}' })
  usage: {
    timesUsed: number;
    lastUsedAt: string | null;
    averageQualityScore: number;
    successRate: number;
  };

  @Column({ type: 'simple-json', default: '{}' })
  versioning: {
    currentVersion: string;
    versions: Array<{
      version: string;
      changelog: string;
      promptTemplate: string;
      variables: Array<unknown>;
      configuration: Record<string, unknown>;
      createdAt: string;
      createdBy: string;
      isActive: boolean;
    }>;
  };

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}