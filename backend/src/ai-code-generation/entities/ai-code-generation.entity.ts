import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
  OneToMany,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';

export enum CodeGenerationTaskType {
  CODE_COMPLETION = 'code_completion',
  CODE_GENERATION = 'code_generation',
  CODE_REVIEW = 'code_review',
  CODE_REFACTORING = 'code_refactoring',
  ARCHITECTURE_ANALYSIS = 'architecture_analysis',
  TEST_GENERATION = 'test_generation',
  DOCUMENTATION_GENERATION = 'documentation_generation',
  SECURITY_ANALYSIS = 'security_analysis',
  PERFORMANCE_OPTIMIZATION = 'performance_optimization',
  BUG_DETECTION = 'bug_detection',
  CODE_TRANSLATION = 'code_translation',
  API_GENERATION = 'api_generation',
  DATABASE_SCHEMA_GENERATION = 'database_schema_generation',
  INFRASTRUCTURE_CODE_GENERATION = 'infrastructure_code_generation',
}

export enum CodeGenerationStatus {
  PENDING = 'pending',
  IN_PROGRESS = 'in_progress',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
  REQUIRES_REVIEW = 'requires_review',
}

export enum CodeLanguage {
  TYPESCRIPT = 'typescript',
  JAVASCRIPT = 'javascript',
  PYTHON = 'python',
  JAVA = 'java',
  GO = 'go',
  RUST = 'rust',
  CSHARP = 'csharp',
  CPP = 'cpp',
  RUBY = 'ruby',
  PHP = 'php',
  SWIFT = 'swift',
  KOTLIN = 'kotlin',
  SCALA = 'scala',
  SQL = 'sql',
  GRAPHQL = 'graphql',
  YAML = 'yaml',
  DOCKERFILE = 'dockerfile',
  TERRAFORM = 'terraform',
  HELM = 'helm',
  KUBERNETES = 'kubernetes',
}

export enum CodeGenerationModel {
  GPT_4 = 'gpt-4',
  GPT_4_TURBO = 'gpt-4-turbo',
  CLAUDE_3_OPUS = 'claude-3-opus',
  CLAUDE_3_SONNET = 'claude-3-sonnet',
  CLAUDE_3_HAIKU = 'claude-3-haiku',
  GEMINI_PRO = 'gemini-pro',
  CODE_LLAMA = 'code-llama',
  STAR_CODER = 'star-coder',
  CUSTOM = 'custom',
}

@Entity('ai_code_generation_tasks')
@Index(['organizationId', 'status'])
@Index(['userId', 'status'])
@Index(['taskType', 'status'])
@Index(['language', 'status'])
@Index(['createdAt'])
export class AiCodeGenerationTask {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: CodeGenerationTaskType,
  })
  taskType: CodeGenerationTaskType;

  @Column({
    type: 'enum',
    enum: CodeGenerationStatus,
    default: CodeGenerationStatus.PENDING,
  })
  status: CodeGenerationStatus;

  @Column({
    type: 'enum',
    enum: CodeLanguage,
  })
  language: CodeLanguage;

  @Column({
    type: 'enum',
    enum: CodeGenerationModel,
    default: CodeGenerationModel.GPT_4_TURBO,
  })
  model: CodeGenerationModel;

  @Column({ type: 'text', nullable: true })
  prompt: string;

  @Column({ type: 'text', nullable: true })
  context: string;

  @Column({ type: 'text', nullable: true })
  inputCode: string;

  @Column({ type: 'text', nullable: true })
  generatedCode: string;

  @Column({ type: 'jsonb', nullable: true })
  generatedFiles: Record<string, string>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  parameters: Record<string, any>;

  @Column({ type: 'int', default: 0 })
  tokensUsed: number;

  @Column({ type: 'int', default: 0 })
  promptTokens: number;

  @Column({ type: 'int', default: 0 })
  completionTokens: number;

  @Column({ type: 'decimal', precision: 10, scale: 4, default: 0 })
  cost: number;

  @Column({ type: 'int', default: 0 })
  durationMs: number;

  @Column({ type: 'timestamp', nullable: true })
  startedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  completedAt: Date;

  @Column({ type: 'jsonb', nullable: true })
  reviewFeedback: Record<string, any>;

  @Column({ type: 'decimal', precision: 3, scale: 2, nullable: true })
  qualityScore: number;

  @Column({ type: 'jsonb', nullable: true })
  qualityMetrics: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  securityIssues: Record<string, any>[];

  @Column({ type: 'jsonb', nullable: true })
  performanceSuggestions: Record<string, any>[];

  @Column({ type: 'boolean', default: false })
  isApplied: boolean;

  @Column({ type: 'timestamp', nullable: true })
  appliedAt: Date;

  @Column({ type: 'uuid', nullable: true })
  appliedBy: string;

  @Column({ type: 'uuid', nullable: true })
  parentTaskId: string;

  @Column({ type: 'uuid', nullable: true })
  sessionId: string;

  @Column({ type: 'int', default: 1 })
  retryCount: number;

  @Column({ type: 'text', nullable: true })
  errorMessage: string;

  @Column({ type: 'jsonb', nullable: true })
  errorDetails: Record<string, any>;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  userId: string;

  @Column({ type: 'uuid', nullable: true })
  reviewedBy: string;

  @Column({ type: 'timestamp', nullable: true })
  reviewedAt: Date;

  @Column({ type: 'text', nullable: true })
  reviewNotes: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @OneToMany(() => AiCodeGenerationTask, (task) => task.parentTask)
  childTasks: AiCodeGenerationTask[];

  @ManyToOne(() => AiCodeGenerationTask, (task) => task.childTasks, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'parent_task_id' })
  parentTask: AiCodeGenerationTask;
}

@Entity('ai_code_generation_templates')
@Index(['organizationId', 'taskType'])
@Index(['language', 'taskType'])
@Index(['isPublic', 'isActive'])
export class AiCodeGenerationTemplate {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: CodeGenerationTaskType,
  })
  taskType: CodeGenerationTaskType;

  @Column({
    type: 'enum',
    enum: CodeLanguage,
  })
  language: CodeLanguage;

  @Column({ type: 'text' })
  systemPrompt: string;

  @Column({ type: 'text', nullable: true })
  userPromptTemplate: string;

  @Column({ type: 'jsonb', nullable: true })
  parameters: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  examples: Record<string, any>[];

  @Column({ type: 'jsonb', nullable: true })
  validationRules: Record<string, any>;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  @Column({ type: 'boolean', default: false })
  isPublic: boolean;

  @Column({ type: 'boolean', default: false })
  isVerified: boolean;

  @Column({ type: 'int', default: 0 })
  usageCount: number;

  @Column({ type: 'decimal', precision: 3, scale: 2, default: 0 })
  averageRating: number;

  @Column({ type: 'int', default: 0 })
  reviewCount: number;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  authorId: string;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('ai_code_review_sessions')
@Index(['organizationId', 'status'])
@Index(['repositoryId', 'status'])
@Index(['pullRequestId'])
export class AiCodeReviewSession {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'varchar', length: 100 })
  repositoryId: string;

  @Column({ type: 'varchar', length: 100 })
  repositoryUrl: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  pullRequestId: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  pullRequestUrl: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  branchName: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  baseBranch: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  commitSha: string;

  @Column({
    type: 'enum',
    enum: CodeGenerationStatus,
    default: CodeGenerationStatus.PENDING,
  })
  status: CodeGenerationStatus;

  @Column({ type: 'jsonb', nullable: true })
  configuration: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  rules: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  findings: Record<string, any>[];

  @Column({ type: 'int', default: 0 })
  filesAnalyzed: number;

  @Column({ type: 'int', default: 0 })
  linesAnalyzed: number;

  @Column({ type: 'int', default: 0 })
  issuesFound: number;

  @Column({ type: 'int', default: 0 })
  criticalIssues: number;

  @Column({ type: 'int', default: 0 })
  highIssues: number;

  @Column({ type: 'int', default: 0 })
  mediumIssues: number;

  @Column({ type: 'int', default: 0 })
  lowIssues: number;

  @Column({ type: 'int', default: 0 })
  infoIssues: number;

  @Column({ type: 'decimal', precision: 3, scale: 2, nullable: true })
  overallScore: number;

  @Column({ type: 'jsonb', nullable: true })
  summary: Record<string, any>;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  userId: string;

  @Column({ type: 'timestamp', nullable: true })
  startedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  completedAt: Date;

  @Column({ type: 'int', default: 0 })
  durationMs: number;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('ai_code_review_findings')
@Index(['sessionId', 'severity'])
@Index(['filePath', 'lineNumber'])
export class AiCodeReviewFinding {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  sessionId: string;

  @ManyToOne(() => AiCodeReviewSession, (session) => session.findings, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'session_id' })
  session: AiCodeReviewSession;

  @Column({ type: 'varchar', length: 500 })
  filePath: string;

  @Column({ type: 'int', nullable: true })
  lineNumber: number;

  @Column({ type: 'int', nullable: true })
  endLineNumber: number;

  @Column({
    type: 'enum',
    enum: ['critical', 'high', 'medium', 'low', 'info'],
  })
  severity: string;

  @Column({ type: 'varchar', length: 100 })
  category: string;

  @Column({ type: 'varchar', length: 255 })
  title: string;

  @Column({ type: 'text' })
  description: string;

  @Column({ type: 'text', nullable: true })
  suggestion: string;

  @Column({ type: 'text', nullable: true })
  codeSnippet: string;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'boolean', default: false })
  isFixed: boolean;

  @Column({ type: 'timestamp', nullable: true })
  fixedAt: Date;

  @Column({ type: 'uuid', nullable: true })
  fixedBy: string;

  @Column({ type: 'boolean', default: false })
  isFalsePositive: boolean;

  @Column({ type: 'uuid', nullable: true })
  dismissedBy: string;

  @Column({ type: 'timestamp', nullable: true })
  dismissedAt: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('ai_architecture_analysis')
@Index(['organizationId', 'status'])
@Index(['repositoryId', 'status'])
export class AiArchitectureAnalysis {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'varchar', length: 100 })
  repositoryId: string;

  @Column({ type: 'varchar', length: 100 })
  repositoryUrl: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  branchName: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  commitSha: string;

  @Column({
    type: 'enum',
    enum: CodeGenerationStatus,
    default: CodeGenerationStatus.PENDING,
  })
  status: CodeGenerationStatus;

  @Column({ type: 'jsonb', nullable: true })
  architectureOverview: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  components: Record<string, any>[];

  @Column({ type: 'jsonb', nullable: true })
  dependencies: Record<string, any>[];

  @Column({ type: 'jsonb', nullable: true })
  patterns: Record<string, any>[];

  @Column({ type: 'jsonb', nullable: true })
  antiPatterns: Record<string, any>[];

  @Column({ type: 'jsonb', nullable: true })
  recommendations: Record<string, any>[];

  @Column({ type: 'jsonb', nullable: true })
  risks: Record<string, any>[];

  @Column({ type: 'jsonb', nullable: true })
  metrics: Record<string, any>;

  @Column({ type: 'decimal', precision: 3, scale: 2, nullable: true })
  maintainabilityScore: number;

  @Column({ type: 'decimal', precision: 3, scale: 2, nullable: true })
  scalabilityScore: number;

  @Column({ type: 'decimal', precision: 3, scale: 2, nullable: true })
  securityScore: number;

  @Column({ type: 'decimal', precision: 3, scale: 2, nullable: true })
  performanceScore: number;

  @Column({ type: 'decimal', precision: 3, scale: 2, nullable: true })
  overallScore: number;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  userId: string;

  @Column({ type: 'timestamp', nullable: true })
  startedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  completedAt: Date;

  @Column({ type: 'int', default: 0 })
  durationMs: number;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('ai_code_generation_analytics')
@Index(['organizationId', 'date'])
@Index(['taskType', 'date'])
@Index(['language', 'date'])
export class AiCodeGenerationAnalytics {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'date' })
  date: Date;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({
    type: 'enum',
    enum: CodeGenerationTaskType,
  })
  taskType: CodeGenerationTaskType;

  @Column({
    type: 'enum',
    enum: CodeLanguage,
  })
  language: CodeLanguage;

  @Column({ type: 'int', default: 0 })
  totalTasks: number;

  @Column({ type: 'int', default: 0 })
  completedTasks: number;

  @Column({ type: 'int', default: 0 })
  failedTasks: number;

  @Column({ type: 'int', default: 0 })
  totalTokens: number;

  @Column({ type: 'decimal', precision: 10, scale: 4, default: 0 })
  totalCost: number;

  @Column({ type: 'int', default: 0 })
  totalDurationMs: number;

  @Column({ type: 'decimal', precision: 3, scale: 2, nullable: true })
  averageQualityScore: number;

  @Column({ type: 'int', default: 0 })
  appliedCount: number;

  @Column({ type: 'int', default: 0 })
  uniqueUsers: number;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}