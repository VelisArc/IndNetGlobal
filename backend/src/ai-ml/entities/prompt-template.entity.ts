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
import { User } from '../../iam/entities/user.entity';

export enum PromptCategory {
  GENERAL = 'general',
  PROCUREMENT = 'procurement',
  SUPPLIER_ANALYSIS = 'supplier_analysis',
  RISK_ASSESSMENT = 'risk_assessment',
  CONTRACT_REVIEW = 'contract_review',
  INVOICE_EXTRACTION = 'invoice_extraction',
  DEMAND_FORECASTING = 'demand_forecasting',
  ESG_REPORTING = 'esg_reporting',
  COMPLIANCE = 'compliance',
  NEGOTIATION = 'negotiation',
  MARKET_RESEARCH = 'market_research',
  CODE_GENERATION = 'code_generation',
  DATA_ANALYSIS = 'data_analysis',
  SUMMARIZATION = 'summarization',
  TRANSLATION = 'translation',
  CLASSIFICATION = 'classification',
  EXTRACTION = 'extraction',
  REASONING = 'reasoning',
  CREATIVE = 'creative',
  CUSTOM = 'custom',
}

export enum PromptStatus {
  DRAFT = 'draft',
  PUBLISHED = 'published',
  ARCHIVED = 'archived',
  DEPRECATED = 'deprecated',
}

@Entity('ai_prompt_templates')
@Index(['organization_id', 'category'])
@Index(['organization_id', 'status'])
@Index(['is_system'])
export class PromptTemplate {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column()
  created_by: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: PromptCategory,
    default: PromptCategory.GENERAL,
  })
  category: PromptCategory;

  @Column({
    type: 'enum',
    enum: PromptStatus,
    default: PromptStatus.DRAFT,
  })
  status: PromptStatus;

  @Column({ default: false })
  is_system: boolean;

  @Column({ default: false })
  is_public: boolean;

  @Column('text')
  template: string;

  @Column('simple-json')
  variables: Array<{
    name: string;
    type: 'string' | 'number' | 'boolean' | 'array' | 'object';
    description: string;
    required: boolean;
    default?: any;
    enum?: string[];
    validation?: {
      min?: number;
      max?: number;
      pattern?: string;
    };
  }>;

  @Column('simple-json', { nullable: true })
  example_inputs: Record<string, any>[];

  @Column('simple-json', { nullable: true })
  example_outputs: string[];

  @Column({ length: 100, nullable: true })
  recommended_model: string;

  @Column({ type: 'float', nullable: true })
  recommended_temperature: number;

  @Column({ type: 'int', nullable: true })
  recommended_max_tokens: number;

  @Column('simple-json', { nullable: true })
  metadata: Record<string, any>;

  @Column('simple-json', { nullable: true })
  tags: string[];

  @Column({ type: 'int', default: 1 })
  version: number;

  @Column({ nullable: true })
  parent_template_id: string;

  @Column({ type: 'int', default: 0 })
  usage_count: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, nullable: true })
  avg_rating: number;

  @Column({ type: 'int', default: 0 })
  rating_count: number;

  @Column({ nullable: true })
  last_used_at: Date;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

export interface PromptTemplateRenderRequest {
  template_id: string;
  variables: Record<string, any>;
  organization_id: string;
}

export interface PromptTemplateRenderResult {
  rendered_prompt: string;
  missing_variables: string[];
  invalid_variables: Array<{
    name: string;
    error: string;
  }>;
}

export interface PromptTemplateVersion {
  version: number;
  template: string;
  variables: PromptTemplate['variables'];
  created_at: Date;
  created_by: string;
  changelog: string;
}
