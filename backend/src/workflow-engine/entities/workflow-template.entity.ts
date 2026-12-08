import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
  OneToMany,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { Workflow } from './workflow.entity';

export enum WorkflowTemplateCategory {
  PROCUREMENT = 'procurement',
  SALES = 'sales',
  HR = 'hr',
  FINANCE = 'finance',
  OPERATIONS = 'operations',
  IT = 'it',
  MARKETING = 'marketing',
  CUSTOMER_SERVICE = 'customer_service',
  COMPLIANCE = 'compliance',
  PROJECT_MANAGEMENT = 'project_management',
  DATA_PROCESSING = 'data_processing',
  AI_ML = 'ai_ml',
  INTEGRATION = 'integration',
  APPROVAL = 'approval',
  NOTIFICATION = 'notification',
  REPORTING = 'reporting',
  AUTOMATION = 'automation',
  CUSTOM = 'custom',
}

export enum TemplateStatus {
  DRAFT = 'draft',
  PUBLISHED = 'published',
  DEPRECATED = 'deprecated',
  ARCHIVED = 'archived',
}

export enum TemplateVisibility {
  PRIVATE = 'private',
  ORGANIZATION = 'organization',
  PUBLIC = 'public',
  MARKETPLACE = 'marketplace',
}

@Entity('workflow_templates')
@Index('IDX_workflow_templates_org_category', ['organizationId', 'category'])
@Index('IDX_workflow_templates_category_status', ['category', 'status'])
@Index('IDX_workflow_templates_visibility', ['visibility'])
@Index('IDX_workflow_templates_popularity', ['downloadCount', 'rating'])
export class WorkflowTemplate {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid', nullable: true })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'created_by_id', type: 'uuid', nullable: true })
  createdById: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'created_by_id' })
  createdBy: User;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ length: 100 })
  category: string;

  @Column({ type: 'simple-json', default: '[]' })
  tags: string[];

  @Column({
    type: 'simple-enum',
    enum: TemplateStatus,
    default: TemplateStatus.DRAFT,
  })
  status: TemplateStatus;

  @Column({
    type: 'simple-enum',
    enum: TemplateVisibility,
    default: TemplateVisibility.PRIVATE,
  })
  visibility: TemplateVisibility;

  @Column({ type: 'simple-json', default: '{}' })
  definition: {
    nodes: Array<{
      id: string;
      type: string;
      name: string;
      config: Record<string, any>;
      position: { x: number; y: number };
      inputSchema: Record<string, any>;
      outputSchema: Record<string, any>;
      documentation: string;
      required: boolean;
      retryConfig: Record<string, any>;
      timeoutMs: number;
    }>;
    edges: Array<{
      id: string;
      source: string;
      target: string;
      sourcePort: string;
      targetPort: string;
      condition: Record<string, any> | null;
      label: string;
    }>;
    variables: Record<string, {
      type: string;
      default: any;
      description: string;
      required: boolean;
      validation: Record<string, any>;
    }>;
    triggers: Array<{
      type: string;
      config: Record<string, any>;
    }>;
  };

  @Column({ type: 'simple-json', default: '{}' })
  ui: {
    canvas: {
      viewport: { x: number; y: number; zoom: number };
      grid: { enabled: boolean; size: number };
      theme: 'light' | 'dark' | 'auto';
    };
    groups: Array<{
      id: string;
      name: string;
      color: string;
      nodes: string[];
      collapsed: boolean;
    }>;
    annotations: Array<{
      id: string;
      text: string;
      position: { x: number; y: number };
      color: string;
    }>;
  };

  @Column({ type: 'simple-json', default: '[]' })
  parameters: Array<{
    key: string;
    label: string;
    type: 'string' | 'number' | 'boolean' | 'select' | 'multiselect' | 'date' | 'datetime' | 'json' | 'file';
    description: string;
    required: boolean;
    defaultValue: any;
    options: Array<{ value: any; label: string }>;
    validation: {
      pattern: string | null;
      min: number | null;
      max: number | null;
      minLength: number | null;
      maxLength: number | null;
      customValidator: string | null;
    };
    dependsOn: string | null;
    showIf: Record<string, any> | null;
    group: string | null;
  }>;

  @Column({ type: 'simple-json', default: '[]' })
  documentation: Array<{
    section: string;
    title: string;
    content: string;
    order: number;
    type: 'markdown' | 'html' | 'video' | 'image' | 'code';
  }>;

  @Column({ type: 'simple-json', default: '[]' })
  useCases: Array<{
    name: string;
    description: string;
    industry: string;
    complexity: 'simple' | 'medium' | 'complex';
    estimatedTimeMinutes: number;
    prerequisites: string[];
    exampleInput: Record<string, any>;
    expectedOutput: Record<string, any>;
  }>;

  @Column({ type: 'simple-json', default: '{}' })
  requirements: {
    connectors: Array<{
      type: string;
      name: string;
      required: boolean;
      description: string;
      setupInstructions: string;
    }>;
    permissions: string[];
    environmentVariables: Array<{
      key: string;
      description: string;
      required: boolean;
      defaultValue: string | null;
      sensitive: boolean;
    }>;
    externalServices: Array<{
      name: string;
      url: string;
      authType: string;
      required: boolean;
    }>;
    minVersion: string;
    dependencies: string[];
  };

  @Column({ type: 'simple-json', default: '{}' })
  testing: {
    testCases: Array<{
      name: string;
      description: string;
      input: Record<string, any>;
      expectedOutput: Record<string, any>;
      assertions: Array<{
        path: string;
        operator: 'equals' | 'contains' | 'exists' | 'gt' | 'lt' | 'regex' | 'custom';
        expected: any;
        customFn: string | null;
      }>;
      setup: Record<string, any>;
      teardown: Record<string, any>;
    }>;
    mockData: Record<string, any>;
    coverageTarget: number;
  };

  @Column({ type: 'simple-json', default: '{}' })
  versioning: {
    currentVersion: string;
    versions: Array<{
      version: string;
      changelog: string;
      createdAt: string;
      createdBy: string;
      isActive: boolean;
      downloadCount: number;
      breakingChanges: boolean;
      migrationGuide: string | null;
    }>;
    autoUpdate: boolean;
    updateChannel: 'stable' | 'beta' | 'alpha';
  };

  @Column({ type: 'simple-json', default: '{}' })
  marketplace: {
    price: number;
    currency: string;
    pricingModel: 'free' | 'one_time' | 'subscription' | 'usage_based' | 'tiered';
    trialDays: number;
    license: string;
    supportLevel: 'community' | 'standard' | 'premium' | 'enterprise';
    sla: {
      responseTimeHours: number;
      uptimePercent: number;
      supportChannels: string[];
    };
    categories: string[];
    featured: boolean;
    verified: boolean;
    publisher: {
      name: string;
      email: string;
      website: string;
      verified: boolean;
    };
  };

  @Column({ type: 'int', default: 0, name: 'download_count' })
  downloadCount: number;

  @Column({ type: 'int', default: 0, name: 'install_count' })
  installCount: number;

  @Column({ type: 'decimal', precision: 3, scale: 2, default: 0, name: 'rating' })
  rating: number;

  @Column({ type: 'int', default: 0, name: 'review_count' })
  reviewCount: number;

  @Column({ type: 'int', default: 0, name: 'fork_count' })
  forkCount: number;

  @Column({ type: 'int', default: 0, name: 'star_count' })
  starCount: number;

  @Column({ type: 'int', default: 0, name: 'view_count' })
  viewCount: number;

  @Column({ type: 'simple-json', default: '{}', name: 'metadata' })
  metadata: Record<string, any>;

  @Column({ type: Date, nullable: true, name: 'published_at' })
  publishedAt: Date;

  @Column({ type: Date, nullable: true, name: 'last_updated_at' })
  lastUpdatedAt: Date;

  @Column({ type: Date, nullable: true, name: 'deleted_at' })
  deletedAt: Date;

  @OneToMany(() => WorkflowTemplateReview, (review) => review.template)
  reviews: WorkflowTemplateReview[];

  @OneToMany(() => WorkflowTemplateInstallation, (installation) => installation.template)
  installations: WorkflowTemplateInstallation[];

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('workflow_template_reviews')
@Index('IDX_workflow_template_reviews_template', ['templateId'])
@Index('IDX_workflow_template_reviews_user', ['userId'])
export class WorkflowTemplateReview {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'template_id', type: 'uuid' })
  templateId: string;

  @ManyToOne(() => WorkflowTemplate, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'template_id' })
  template: WorkflowTemplate;

  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column({ type: 'int' })
  rating: number;

  @Column({ type: 'text', nullable: true })
  title: string;

  @Column({ type: 'text', nullable: true })
  content: string;

  @Column({ type: 'simple-json', default: '{}' })
  pros: string[];

  @Column({ type: 'simple-json', default: '{}' })
  cons: string[];

  @Column({ type: 'simple-json', default: '{}' })
  ratings: {
    easeOfUse: number;
    documentation: number;
    flexibility: number;
    performance: number;
    support: number;
  };

  @Column({ type: 'simple-json', default: '[]' })
  useCase: {
    industry: string;
    complexity: string;
    teamSize: number;
  };

  @Column({ type: 'boolean', default: true, name: 'verified_purchase' })
  verifiedPurchase: boolean;

  @Column({ type: 'boolean', default: false, name: 'helpful' })
  helpful: boolean;

  @Column({ type: 'int', default: 0, name: 'helpful_count' })
  helpfulCount: number;

  @Column({ type: Date, nullable: true, name: 'deleted_at' })
  deletedAt: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('workflow_template_installations')
@Index('IDX_workflow_template_inst_template', ['templateId'])
@Index('IDX_workflow_template_inst_org', ['organizationId'])
@Index('IDX_workflow_template_inst_workflow', ['workflowId'])
export class WorkflowTemplateInstallation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'template_id', type: 'uuid' })
  templateId: string;

  @ManyToOne(() => WorkflowTemplate, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'template_id' })
  template: WorkflowTemplate;

  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'installed_by_id', type: 'uuid' })
  installedById: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'installed_by_id' })
  installedBy: User;

  @Column({ name: 'workflow_id', type: 'uuid', nullable: true })
  workflowId: string;

  @ManyToOne(() => Workflow, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'workflow_id' })
  workflow: Workflow;

  @Column({ length: 100 })
  version: string;

  @Column({ type: 'simple-json', default: '{}' })
  parameters: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}' })
  customizations: {
    nodesAdded: string[];
    nodesRemoved: string[];
    nodesModified: Array<{
      nodeId: string;
      changes: Record<string, any>;
    }>;
    edgesAdded: Array<{
      source: string;
      target: string;
      condition: Record<string, any> | null;
    }>;
    edgesRemoved: Array<{
      source: string;
      target: string;
    }>;
    variablesModified: Record<string, any>;
  };

  @Column({ type: 'simple-json', default: '{}' })
  status: {
    state: 'pending' | 'installing' | 'installed' | 'failed' | 'uninstalled' | 'error';
    progress: number;
    error: string | null;
    logs: Array<{
      timestamp: string;
      level: string;
      message: string;
    }>;
  };

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, any>;

  @Column({ type: Date, nullable: true, name: 'uninstalled_at' })
  uninstalledAt: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('workflow_template_categories')
@Index('IDX_workflow_template_categories_parent', ['parentId'])
export class WorkflowTemplateCategoryEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid', nullable: true })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'parent_id', type: 'uuid', nullable: true })
  parentId: string;

  @ManyToOne(() => WorkflowTemplateCategoryEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'parent_id' })
  parent: WorkflowTemplateCategoryEntity;

  @OneToMany(() => WorkflowTemplateCategoryEntity, (cat) => cat.parent)
  children: WorkflowTemplateCategoryEntity[];

  @Column({ length: 100 })
  key: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ length: 50, nullable: true })
  icon: string;

  @Column({ length: 7, nullable: true })
  color: string;

  @Column({ type: 'int', default: 0 })
  order: number;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('workflow_debug_sessions')
@Index('IDX_workflow_debug_sessions_workflow', ['workflowId'])
@Index('IDX_workflow_debug_sessions_execution', ['executionId'])
@Index('IDX_workflow_debug_sessions_user', ['userId'])
export class WorkflowDebugSession {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'workflow_id', type: 'uuid' })
  workflowId: string;

  @ManyToOne(() => Workflow, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'workflow_id' })
  workflow: Workflow;

  @Column({ name: 'execution_id', type: 'uuid', nullable: true })
  executionId: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column({ type: 'simple-json', default: '{}' })
  breakpoints: Array<{
    nodeId: string;
    condition: string | null;
    hitCount: number;
    enabled: boolean;
    logExpression: string | null;
  }>;

  @Column({ type: 'simple-json', default: '{}' })
  watchExpressions: Array<{
    expression: string;
    name: string | null;
    enabled: boolean;
  }>;

  @Column({ type: 'simple-json', default: '{}' })
  callStack: Array<{
    nodeId: string;
    functionName: string;
    variables: Record<string, any>;
    timestamp: string;
  }>;

  @Column({ type: 'simple-json', default: '{}' })
  variables: Record<string, any>;

  @Column({ type: 'simple-json', default: '[]' })
  stepHistory: Array<{
    step: number;
    nodeId: string;
    action: 'step_into' | 'step_over' | 'step_out' | 'continue' | 'pause' | 'stop';
    timestamp: string;
    durationMs: number;
    variablesBefore: Record<string, any>;
    variablesAfter: Record<string, any>;
    output: Record<string, any>;
    error: string | null;
  }>;

  @Column({
    type: 'simple-enum',
    enum: ['active', 'paused', 'completed', 'terminated', 'error'],
    default: 'active',
  })
  status: string;

  @Column({ type: 'simple-json', default: '{}' })
  config: {
    autoPauseOnError: boolean;
    autoPauseOnBreakpoint: boolean;
    maxSteps: number;
    stepDelayMs: number;
    recordVariables: boolean;
    recordOutputs: boolean;
  };

  @Column({ type: 'int', default: 0, name: 'total_steps' })
  totalSteps: number;

  @Column({ type: 'int', default: 0, name: 'current_step' })
  currentStep: number;

  @Column({ type: Date, nullable: true, name: 'started_at' })
  startedAt: Date;

  @Column({ type: Date, nullable: true, name: 'completed_at' })
  completedAt: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('workflow_test_runs')
@Index('IDX_workflow_test_runs_workflow', ['workflowId'])
@Index('IDX_workflow_test_runs_template', ['templateId'])
@Index('IDX_workflow_test_runs_status', ['status'])
export class WorkflowTestRun {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'workflow_id', type: 'uuid', nullable: true })
  workflowId: string;

  @ManyToOne(() => Workflow, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'workflow_id' })
  workflow: Workflow;

  @Column({ name: 'template_id', type: 'uuid', nullable: true })
  templateId: string;

  @ManyToOne(() => WorkflowTemplate, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'template_id' })
  template: WorkflowTemplate;

  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'triggered_by_id', type: 'uuid' })
  triggeredById: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'triggered_by_id' })
  triggeredBy: User;

  @Column({ type: 'simple-json', default: '[]' })
  testCases: Array<{
    id: string;
    name: string;
    description: string;
    input: Record<string, any>;
    expectedOutput: Record<string, any>;
    assertions: Array<{
      path: string;
      operator: string;
      expected: any;
      customFn: string | null;
    }>;
    setup: Record<string, any>;
    teardown: Record<string, any>;
  }>;

  @Column({ type: 'simple-json', default: '{}' })
  results: {
    total: number;
    passed: number;
    failed: number;
    skipped: number;
    durationMs: number;
    coverage: number;
    testCaseResults: Array<{
      testCaseId: string;
      status: 'passed' | 'failed' | 'skipped' | 'error';
      durationMs: number;
      actualOutput: Record<string, any>;
      assertionResults: Array<{
        path: string;
        passed: boolean;
        expected: any;
        actual: any;
        message: string;
      }>;
      error: string | null;
      logs: Array<{
        level: string;
        message: string;
        timestamp: string;
      }>;
    }>;
  };

  @Column({
    type: 'simple-enum',
    enum: ['pending', 'running', 'completed', 'failed', 'cancelled'],
    default: 'pending',
  })
  status: string;

  @Column({ type: 'simple-json', default: '{}' })
  environment: {
    variables: Record<string, string>;
    mockServices: Record<string, any>;
    seedData: Record<string, any>;
  };

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, any>;

  @Column({ type: Date, nullable: true, name: 'started_at' })
  startedAt: Date;

  @Column({ type: Date, nullable: true, name: 'completed_at' })
  completedAt: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
