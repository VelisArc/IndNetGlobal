import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
  OneToMany,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { AiGeneration } from './ai-generation.entity';

export enum AiTemplateType {
  CONTRACT = 'contract',
  RFP_RESPONSE = 'rfp_response',
  PROPOSAL = 'proposal',
  REPORT = 'report',
  EMAIL = 'email',
  LETTER = 'letter',
  MEMO = 'memo',
  SPECIFICATION = 'specification',
  SCOPE_OF_WORK = 'scope_of_work',
  TERMS_CONDITIONS = 'terms_conditions',
  NDA = 'nda',
  MSA = 'msa',
  SLA = 'sla',
  PURCHASE_ORDER = 'purchase_order',
  INVOICE = 'invoice',
  QUOTE = 'quote',
  COMPLIANCE_CHECKLIST = 'compliance_checklist',
  DUE_DILIGENCE = 'due_diligence',
  RISK_ASSESSMENT = 'risk_assessment',
  MARKET_ANALYSIS = 'market_analysis',
  FINANCIAL_MODEL = 'financial_model',
  BOARD_RESOLUTION = 'board_resolution',
  SHAREHOLDER_AGREEMENT = 'shareholder_agreement',
  EMPLOYMENT_CONTRACT = 'employment_contract',
  VENDOR_AGREEMENT = 'vendor_agreement',
  PARTNERSHIP_AGREEMENT = 'partnership_agreement',
  JOINT_VENTURE = 'joint_venture',
  LICENSE_AGREEMENT = 'license_agreement',
  CUSTOM = 'custom',
}

export enum AiTemplateStatus {
  DRAFT = 'draft',
  ACTIVE = 'active',
  ARCHIVED = 'archived',
  DEPRECATED = 'deprecated',
}

export enum AiModelProvider {
  OPENAI = 'openai',
  ANTHROPIC = 'anthropic',
  GOOGLE = 'google',
  AZURE = 'azure',
  AWS = 'aws',
  HUGGINGFACE = 'huggingface',
  LOCAL = 'local',
  CUSTOM = 'custom',
}

@Entity('ai_templates')
@Index(['organization_id', 'status'])
@Index(['template_type', 'status'])
@Index(['is_system', 'status'])
export class AiTemplate {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'simple-enum', enum: AiTemplateType })
  @Index()
  template_type: AiTemplateType;

  @Column({ type: 'varchar', length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'simple-enum', enum: AiTemplateStatus, default: AiTemplateStatus.DRAFT })
  @Index()
  status: AiTemplateStatus;

  @Column({ type: 'boolean', default: false })
  is_system: boolean;

  @Column({ type: 'boolean', default: false })
  is_public: boolean;

  @Column({ type: 'text' })
  prompt_template: string;

  @Column({ type: 'simple-json', nullable: true })
  system_prompt: string;

  @Column({ type: 'simple-json', nullable: true })
  variables: Array<{
    name: string;
    label: string;
    type: 'string' | 'number' | 'boolean' | 'date' | 'select' | 'multiselect' | 'textarea' | 'json';
    required: boolean;
    default?: any;
    options?: string[];
    validation?: string;
    description?: string;
    depends_on?: string;
    conditional_value?: any;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  model_config: {
    provider: AiModelProvider;
    model: string;
    temperature?: number;
    max_tokens?: number;
    top_p?: number;
    frequency_penalty?: number;
    presence_penalty?: number;
    stop_sequences?: string[];
  };

  @Column({ type: 'simple-json', nullable: true })
  output_format: {
    type: 'text' | 'markdown' | 'html' | 'pdf' | 'docx' | 'json' | 'structured';
    schema?: any;
    template?: string;
  };

  @Column({ type: 'simple-json', nullable: true })
  examples: Array<{
    input: Record<string, any>;
    output: string;
    description?: string;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  validation_rules: Array<{
    rule: string;
    error_message: string;
    severity: 'error' | 'warning';
  }>;

  @Column({ type: 'simple-json', nullable: true })
  post_processing: {
    steps: Array<{
      type: 'replace' | 'format' | 'validate' | 'transform' | 'enrich';
      config: any;
    }>;
  };

  @Column({ type: 'simple-json', nullable: true })
  tags: string[];

  @Column({ type: 'int', default: 0 })
  usage_count: number;

  @Column({ type: 'int', default: 0 })
  success_count: number;

  @Column({ type: 'int', default: 0 })
  error_count: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  avg_rating: number;

  @Column({ type: 'int', default: 0 })
  rating_count: number;

  @Column({ type: Date, nullable: true })
  last_used_at: Date;

  @Column({ type: 'uuid', nullable: true })
  created_by: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @Column({ type: 'uuid', nullable: true })
  updated_by: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'updated_by' })
  updater: User;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @OneToMany(() => AiGeneration, (gen) => gen.template)
  generations: AiGeneration[];
}