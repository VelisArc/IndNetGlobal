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

export enum BusinessRuleType {
  VALIDATION = 'validation',
  TRANSFORMATION = 'transformation',
  ROUTING = 'routing',
  CALCULATION = 'calculation',
  APPROVAL = 'approval',
  NOTIFICATION = 'notification',
  ENFORCEMENT = 'enforcement',
  COMPLIANCE = 'compliance',
  PRICING = 'pricing',
  DISCOUNT = 'discount',
  ALLOCATION = 'allocation',
  SCHEDULING = 'scheduling',
  CUSTOM = 'custom',
}

export enum BusinessRuleStatus {
  DRAFT = 'draft',
  ACTIVE = 'active',
  PAUSED = 'paused',
  DEPRECATED = 'deprecated',
  ARCHIVED = 'archived',
}

export enum BusinessRuleLanguage {
  NATURAL = 'natural',
  DSL = 'dsl',
  JAVASCRIPT = 'javascript',
  PYTHON = 'python',
  SQL = 'sql',
  DMN = 'dmn',
  DROOLS = 'drools',
  JSON_LOGIC = 'json_logic',
}

export enum BusinessRuleScope {
  GLOBAL = 'global',
  ORGANIZATION = 'organization',
  DEPARTMENT = 'department',
  PROCESS = 'process',
  ENTITY = 'entity',
  USER = 'user',
}

export enum BusinessRuleTrigger {
  ON_CREATE = 'on_create',
  ON_UPDATE = 'on_update',
  ON_DELETE = 'on_delete',
  ON_READ = 'on_read',
  SCHEDULED = 'scheduled',
  EVENT_DRIVEN = 'event_driven',
  MANUAL = 'manual',
  API = 'api',
}

@Entity('business_rules')
@Index(['organizationId', 'status'])
@Index(['organizationId', 'ruleType'])
@Index(['organizationId', 'scope'])
export class BusinessRule {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'varchar', length: 100 })
  code: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: BusinessRuleType,
  })
  ruleType: BusinessRuleType;

  @Column({
    type: 'enum',
    enum: BusinessRuleStatus,
    default: BusinessRuleStatus.DRAFT,
  })
  status: BusinessRuleStatus;

  @Column({
    type: 'enum',
    enum: BusinessRuleLanguage,
    default: BusinessRuleLanguage.NATURAL,
  })
  language: BusinessRuleLanguage;

  @Column({
    type: 'enum',
    enum: BusinessRuleScope,
    default: BusinessRuleScope.ORGANIZATION,
  })
  scope: BusinessRuleScope;

  @Column({ type: 'varchar', length: 255, nullable: true })
  scopeRef: string;

  @Column({ type: 'text' })
  naturalLanguageDescription: string;

  @Column({ type: 'text', nullable: true })
  generatedCode: string;

  @Column({ type: 'jsonb', nullable: true })
  compiledAST: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  parameters: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  conditions: Record<string, any>[];

  @Column({ type: 'jsonb', nullable: true })
  actions: Record<string, any>[];

  @Column({ type: 'jsonb', nullable: true })
  elseActions: Record<string, any>[];

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  tags: string[];

  @Column({ type: 'int', default: 1 })
  priority: number;

  @Column({ type: 'boolean', default: true })
  stopOnMatch: boolean;

  @Column({ type: 'boolean', default: false })
  isAsync: boolean;

  @Column({ type: 'jsonb', nullable: true })
  triggers: BusinessRuleTrigger[];

  @Column({ type: 'jsonb', nullable: true })
  scheduleConfig: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  eventConfig: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  testCases: Record<string, any>[];

  @Column({ type: 'jsonb', nullable: true })
  testResults: Record<string, any>;

  @Column({ type: 'int', default: 0 })
  executionCount: number;

  @Column({ type: 'int', default: 0 })
  successCount: number;

  @Column({ type: 'int', default: 0 })
  errorCount: number;

  @Column({ type: 'float', default: 0 })
  avgExecutionTimeMs: number;

  @Column({ type: 'timestamp', nullable: true })
  lastExecutedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  lastErrorAt: Date;

  @Column({ type: 'text', nullable: true })
  lastError: string;

  @Column({ type: 'uuid', nullable: true })
  parentRuleId: string;

  @Column({ type: 'boolean', default: false })
  isTemplate: boolean;

  @Column({ type: 'uuid', nullable: true })
  templateId: string;

  @Column({ type: 'int', default: 1 })
  version: number;

  @Column({ type: 'uuid', nullable: true })
  previousVersionId: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  createdBy: string;

  @Column({ type: 'uuid', nullable: true })
  updatedBy: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

@Entity('business_rule_executions')
@Index(['ruleId', 'executedAt'])
@Index(['organizationId', 'status'])
@Index(['correlationId'])
export class BusinessRuleExecution {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  ruleId: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  correlationId: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  trigger: string;

  @Column({ type: 'jsonb', nullable: true })
  inputData: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  outputData: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  contextData: Record<string, any>;

  @Column({ type: 'varchar', length: 50 })
  status: 'success' | 'error' | 'partial' | 'skipped';

  @Column({ type: 'jsonb', nullable: true })
  matchedConditions: Record<string, any>[];

  @Column({ type: 'jsonb', nullable: true })
  executedActions: Record<string, any>[];

  @Column({ type: 'jsonb', nullable: true })
  skippedActions: Record<string, any>[];

  @Column({ type: 'text', nullable: true })
  errorMessage: string;

  @Column({ type: 'int', nullable: true })
  executionTimeMs: number;

  @Column({ type: 'timestamp' })
  executedAt: Date;

  @Column({ type: 'uuid', nullable: true })
  executedBy: string;
}

@Entity('business_rule_templates')
@Index(['organizationId', 'category'])
export class BusinessRuleTemplate {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'varchar', length: 100 })
  category: string;

  @Column({ type: 'text' })
  naturalLanguagePattern: string;

  @Column({ type: 'jsonb', nullable: true })
  parameterSchema: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  exampleInputs: Record<string, any>[];

  @Column({ type: 'jsonb', nullable: true })
  exampleOutputs: Record<string, any>[];

  @Column({ type: 'jsonb', nullable: true })
  generatedRuleTemplate: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  tags: string[];

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  @Column({ type: 'int', default: 0 })
  usageCount: number;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  createdBy: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

@Entity('business_rule_sets')
@Index(['organizationId', 'status'])
export class BusinessRuleSet {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'jsonb' })
  ruleIds: string[];

  @Column({ type: 'jsonb', nullable: true })
  executionOrder: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  conflictResolution: Record<string, any>;

  @Column({
    type: 'enum',
    enum: BusinessRuleStatus,
    default: BusinessRuleStatus.DRAFT,
  })
  status: BusinessRuleStatus;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  createdBy: string;

  @Column({ type: 'uuid', nullable: true })
  updatedBy: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}