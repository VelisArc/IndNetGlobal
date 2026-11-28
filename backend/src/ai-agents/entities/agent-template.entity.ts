import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum TemplateCategory {
  AUTONOMOUS = 'autonomous',
  ASSISTIVE = 'assistive',
  CONVERSATIONAL = 'conversational',
  TASK_AUTOMATION = 'task_automation',
  DATA_PROCESSING = 'data_processing',
  CODE_GENERATION = 'code_generation',
  DOCUMENT_PROCESSING = 'document_processing',
  WORKFLOW_AUTOMATION = 'workflow_automation',
  MONITORING = 'monitoring',
  ALERTING = 'alerting',
  REPORTING = 'reporting',
  RESEARCH = 'research',
  ANALYSIS = 'analysis',
  OPTIMIZATION = 'optimization',
  DECISION_SUPPORT = 'decision_support',
  CUSTOMER_SUPPORT = 'customer_support',
  SALES_ASSISTANT = 'sales_assistant',
  PROCUREMENT = 'procurement',
  INVENTORY = 'inventory',
  LOGISTICS = 'logistics',
  FINANCE = 'finance',
  HR = 'hr',
  LEGAL = 'legal',
  COMPLIANCE = 'compliance',
  SECURITY = 'security',
  DEVOPS = 'devops',
  CUSTOM = 'custom',
}

@Entity('agent_templates')
@Index(['category', 'status'])
@Index(['createdBy'])
export class AgentTemplate {
  @PrimaryColumn('uuid')
  id: string;

  @Column('varchar', { length: 255 })
  name: string;

  @Column('text', { nullable: true })
  description: string;

  @Column({ type: 'enum', enum: TemplateCategory })
  category: TemplateCategory;

  @Column('varchar', { length: 50, default: '1.0.0' })
  version: string;

  @Column({ type: 'enum', enum: ['draft', 'published', 'deprecated', 'archived'], default: 'draft' })
  status: string;

  @Column('jsonb')
  agentConfig: AgentConfig;

  @Column('jsonb', { nullable: true })
  defaultParameters: Record<string, any>;

  @Column('jsonb', { nullable: true })
  parameterSchema: ParameterSchema[];

  @Column('jsonb', { nullable: true })
  exampleInputs: ExampleInput[];

  @Column('jsonb', { nullable: true })
  exampleOutputs: ExampleOutput[];

  @Column('jsonb', { nullable: true })
  testCases: TestCase[];

  @Column('jsonb', { nullable: true })
  documentation: Documentation;

  @Column('jsonb', { nullable: true })
  requirements: Requirements;

  @Column('jsonb', { nullable: true })
  dependencies: Dependency[];

  @Column('jsonb', { nullable: true })
  metadata: Record<string, any>;

  @Column('jsonb', { nullable: true })
  tags: string[];

  @Column('uuid')
  createdBy: string;

  @Column('uuid', { nullable: true })
  organizationId: string;

  @Column('int', { default: 0 })
  usageCount: number;

  @Column('decimal', { precision: 3, scale: 2, default: 0 })
  rating: string;

  @Column('int', { default: 0 })
  reviewCount: number;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

export interface AgentConfig {
  type: string;
  capabilities: string[];
  systemPrompt: string;
  personality: any;
  goals: any[];
  constraints: any[];
  tools: any[];
  knowledgeBases: any[];
  memoryConfig: any;
  learningConfig: any;
  communicationConfig: any;
  executionConfig: any;
  securityConfig: any;
  monitoringConfig: any;
}

export interface ParameterSchema {
  name: string;
  type: 'string' | 'number' | 'boolean' | 'json' | 'array' | 'file' | 'dataset' | 'model';
  description: string;
  required: boolean;
  default?: any;
  validation?: ParameterValidation;
  ui?: ParameterUI;
}

export interface ParameterValidation {
  type: 'string' | 'number' | 'boolean' | 'enum' | 'regex' | 'custom';
  min?: number;
  max?: number;
  minLength?: number;
  maxLength?: number;
  pattern?: string;
  enum?: any[];
  customValidator?: string;
}

export interface ParameterUI {
  widget: 'input' | 'select' | 'multiselect' | 'textarea' | 'file' | 'date' | 'slider' | 'toggle' | 'custom';
  placeholder?: string;
  helpText?: string;
  options?: { label: string; value: any }[];
}

export interface ExampleInput {
  name: string;
  description: string;
  input: Record<string, any>;
  expectedOutput?: any;
}

export interface ExampleOutput {
  name: string;
  description: string;
  output: any;
}

export interface TestCase {
  name: string;
  description: string;
  input: Record<string, any>;
  expectedOutput: any;
  tags: string[];
  priority: 'low' | 'medium' | 'high' | 'critical';
}

export interface Documentation {
  overview: string;
  quickStart: string;
  configuration: string;
  examples: Example[];
  troubleshooting: TroubleshootingEntry[];
  faq: FAQEntry[];
  changelog: ChangelogEntry[];
}

export interface Example {
  title: string;
  description: string;
  code: string;
  language: string;
}

export interface TroubleshootingEntry {
  problem: string;
  cause: string;
  solution: string;
  prevention: string;
}

export interface FAQEntry {
  question: string;
  answer: string;
  category: string;
}

export interface ChangelogEntry {
  version: string;
  date: Date;
  changes: string[];
  breaking: boolean;
}

export interface Requirements {
  minVersion: string;
  maxVersion?: string;
  dependencies: Dependency[];
  permissions: Permission[];
  resources: ResourceRequirement[];
  environment: EnvironmentRequirement[];
}

export interface Dependency {
  name: string;
  version: string;
  type: 'npm' | 'pip' | 'maven' | 'gradle' | 'cargo' | 'go' | 'docker' | 'system' | 'custom';
  optional: boolean;
  purpose: string;
}

export interface Permission {
  resource: string;
  actions: string[];
  scope: 'global' | 'organization' | 'project' | 'custom';
}

export interface ResourceRequirement {
  type: 'cpu' | 'memory' | 'gpu' | 'storage' | 'network' | 'custom';
  minimum: string;
  recommended: string;
  unit: string;
}

export interface EnvironmentRequirement {
  variable: string;
  required: boolean;
  default?: string;
  description: string;
}

export interface Requirements {
  minVersion: string;
  maxVersion?: string;
  dependencies: Dependency[];
  permissions: Permission[];
  resources: ResourceRequirement[];
  environment: EnvironmentRequirement[];
}