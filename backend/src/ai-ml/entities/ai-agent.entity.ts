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

export enum AgentType {
  CHAT = 'chat',
  RESEARCH = 'research',
  ANALYSIS = 'analysis',
  CODING = 'coding',
  PROCUREMENT = 'procurement',
  SUPPLIER_MATCHING = 'supplier_matching',
  RISK_ASSESSMENT = 'risk_assessment',
  DEMAND_FORECASTING = 'demand_forecasting',
  CONTRACT_REVIEW = 'contract_review',
  INVOICE_PROCESSING = 'invoice_processing',
  COMPLIANCE_CHECK = 'compliance_check',
  ESG_ANALYSIS = 'esg_analysis',
  CUSTOM = 'custom',
}

export enum AgentStatus {
  DRAFT = 'draft',
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  DEPRECATED = 'deprecated',
}

export enum ToolType {
  FUNCTION = 'function',
  API = 'api',
  DATABASE = 'database',
  SEARCH = 'search',
  CALCULATOR = 'calculator',
  CODE_INTERPRETER = 'code_interpreter',
  WEB_SCRAPER = 'web_scraper',
  DOCUMENT_PARSER = 'document_parser',
  EMAIL_SENDER = 'email_sender',
  WEBHOOK = 'webhook',
  CUSTOM = 'custom',
}

@Entity('llm_agents')
@Index(['organization_id', 'type'])
@Index(['organization_id', 'status'])
@Index(['is_template'])
export class AIAgent {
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
    enum: AgentType,
  })
  type: AgentType;

  @Column({
    type: 'enum',
    enum: AgentStatus,
    default: AgentStatus.DRAFT,
  })
  status: AgentStatus;

  @Column({ default: false })
  is_template: boolean;

  @Column({ default: false })
  is_public: boolean;

  @Column('simple-json')
  system_prompt: {
    template: string;
    variables: Record<string, { type: string; description: string; required: boolean }>;
  };

  @Column('simple-json', { nullable: true })
  tools: Array<{
    name: string;
    type: ToolType;
    description: string;
    parameters: Record<string, any>;
    config?: Record<string, any>;
    required?: boolean;
  }>;

  @Column('simple-json', { nullable: true })
  tool_config: Record<string, any>;

  @Column({
    type: 'enum',
    enum: ['openai', 'anthropic', 'google', 'azure_openai', 'cohere', 'mistral', 'custom'],
    default: 'openai',
  })
  provider: string;

  @Column({ length: 100 })
  model: string;

  @Column({ type: 'float', default: 0.7 })
  temperature: number;

  @Column({ type: 'int', default: 4096 })
  max_tokens: number;

  @Column({ type: 'float', default: 1.0 })
  top_p: number;

  @Column({ type: 'int', default: 10 })
  max_iterations: number;

  @Column({ type: 'int', default: 5 })
  max_tool_calls: number;

  @Column({ default: true })
  enable_memory: boolean;

  @Column({ type: 'int', default: 10 })
  memory_window: number;

  @Column('simple-json', { nullable: true })
  memory_config: Record<string, any>;

  @Column('simple-json', { nullable: true })
  guardrails: {
    input_filters?: string[];
    output_filters?: string[];
    pii_detection?: boolean;
    toxicity_threshold?: number;
    allowed_domains?: string[];
    blocked_keywords?: string[];
  };

  @Column('simple-json', { nullable: true })
  examples: Array<{
    input: string;
    output: string;
    tools_used?: string[];
  }>;

  @Column({ type: 'int', default: 0 })
  total_conversations: number;

  @Column({ type: 'int', default: 0 })
  total_messages: number;

  @Column({ type: 'int', default: 0 })
  total_tokens: number;

  @Column({ type: 'decimal', precision: 12, scale: 6, default: 0 })
  total_cost_usd: number;

  @Column({ nullable: true })
  last_used_at: Date;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

}

export interface AgentExecutionRequest {
  agent_id: string;
  organization_id: string;
  user_id: string;
  input: string;
  conversation_id?: string;
  context?: Record<string, any>;
  override_config?: Partial<{
    temperature: number;
    max_tokens: number;
    max_iterations: number;
    max_tool_calls: number;
    tools: string[];
  }>;
  stream?: boolean;
}

export interface AgentExecutionResult {
  conversation_id: string;
  output: string;
  tool_calls: Array<{
    name: string;
    arguments: Record<string, any>;
    result: any;
    success: boolean;
    error?: string;
  }>;
  iterations: number;
  tokens_used: {
    prompt: number;
    completion: number;
    total: number;
  };
  cost_usd: number;
  finish_reason: string;
  metadata: Record<string, any>;
}

export interface AgentTemplate {
  type: AgentType;
  name: string;
  description: string;
  system_prompt: AIAgent['system_prompt'];
  tools: AIAgent['tools'];
  model: string;
  temperature: number;
  examples: AIAgent['examples'];
}
