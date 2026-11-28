import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum ToolCategory {
  BUILTIN = 'builtin',
  CUSTOM = 'custom',
  API = 'api',
  FUNCTION = 'function',
  MODEL = 'model',
  WORKFLOW = 'workflow',
  AGENT = 'agent',
  DATABASE = 'database',
  FILE_SYSTEM = 'file_system',
  WEB_SEARCH = 'web_search',
  EMAIL = 'email',
  NOTIFICATION = 'notification',
  STORAGE = 'storage',
  COMPUTATION = 'computation',
  TRANSFORMATION = 'transformation',
  VALIDATION = 'validation',
  MONITORING = 'monitoring',
  LOGGING = 'logging',
  DEBUGGING = 'debugging',
  TESTING = 'testing',
  DEPLOYMENT = 'deployment',
  SECURITY = 'security',
  COMPLIANCE = 'compliance',
  DATA_QUERY = 'database',
  DATA_MUTATION = 'database',
  ANALYSIS = 'computation',
  COMMUNICATION = 'notification',
}

// Keep the legacy aliases above usable in code while giving TypeORM unique
// values for PostgreSQL's enum type (duplicate labels make schema creation fail).
const TOOL_CATEGORY_ENUM_VALUES = [...new Set(Object.values(ToolCategory))];

export enum ToolRiskLevel {
  LOW = 1,
  MEDIUM = 2,
  MODERATE = 2,
  HIGH = 3,
  CRITICAL = 4,
}

export enum ToolStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  DEPRECATED = 'deprecated',
  BETA = 'beta',
  EXPERIMENTAL = 'experimental',
  ARCHIVED = 'archived',
}

@Entity('agent_tools')
@Index(['name', 'version'], { unique: true })
@Index(['category', 'status'])
@Index(['createdBy'])
export class AgentTool {
  @PrimaryColumn('uuid')
  id: string;

  @Column('varchar', { length: 255 })
  name: string;

  @Column('varchar', { length: 50 })
  version: string;

  @Column('text', { nullable: true })
  description: string;

  @Column({ type: 'enum', enum: TOOL_CATEGORY_ENUM_VALUES })
  category: ToolCategory;

  @Column({ type: 'enum', enum: ToolStatus, default: ToolStatus.ACTIVE })
  status: ToolStatus;

  @Column('jsonb')
  schema: ToolSchema;

  @Column('jsonb', { nullable: true })
  implementation: ImplementationConfig;

  @Column('jsonb', { nullable: true })
  configuration: ConfigurationSchema;

  @Column('jsonb', { nullable: true })
  permissions: Permission[];

  @Column('jsonb', { nullable: true })
  rateLimits: RateLimit[];

  @Column('jsonb', { nullable: true })
  authentication: AuthenticationConfig;

  @Column('jsonb', { nullable: true })
  errorHandling: ErrorHandlingConfig;

  @Column('jsonb', { nullable: true })
  monitoring: MonitoringConfig;

  @Column('jsonb', { nullable: true })
  testing: TestingConfig;

  @Column('jsonb', { nullable: true })
  documentation: DocumentationConfig;

  @Column('jsonb', { nullable: true })
  examples: Example[];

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

  @Column('decimal', { precision: 10, scale: 5, default: 0 })
  avgLatencyMs: string;

  @Column('decimal', { precision: 5, scale: 2, default: 0 })
  successRate: string;

  @Column('decimal', { precision: 10, scale: 5, default: 0 })
  avgCost: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

export interface ToolSchema {
  type: 'function' | 'procedure' | 'api' | 'query' | 'mutation' | 'subscription' | 'custom';
  input: InputSchema;
  output: OutputSchema;
  errors: ErrorSchema[];
  examples: SchemaExample[];
}

export interface InputSchema {
  type: 'object';
  properties: Record<string, PropertySchema>;
  required: string[];
  additionalProperties: boolean;
}

export interface OutputSchema {
  type: 'object' | 'array' | 'string' | 'number' | 'boolean' | 'null';
  properties?: Record<string, PropertySchema>;
  items?: PropertySchema;
}

export interface PropertySchema {
  type: 'string' | 'number' | 'integer' | 'boolean' | 'array' | 'object' | 'null' | 'any';
  description?: string;
  format?: string;
  enum?: any[];
  minimum?: number;
  maximum?: number;
  minLength?: number;
  maxLength?: number;
  pattern?: string;
  default?: any;
  examples?: any[];
  properties?: Record<string, PropertySchema>;
  items?: PropertySchema;
  required?: string[];
  additionalProperties?: boolean;
}

export interface ErrorSchema {
  code: string;
  message: string;
  type: 'validation' | 'authentication' | 'authorization' | 'rate_limit' | 'not_found' | 'server_error' | 'timeout' | 'custom';
  retryable: boolean;
  fields?: string[];
}

export interface SchemaExample {
  name: string;
  input: any;
  output: any;
  description: string;
}

export interface ImplementationConfig {
  type: 'builtin' | 'custom' | 'container' | 'function' | 'wasm' | 'sql' | 'script' | 'custom';
  language?: 'typescript' | 'javascript' | 'python' | 'go' | 'rust' | 'java' | 'cpp' | 'custom';
  code?: string;
  entryPoint?: string;
  dependencies?: Dependency[];
  environment?: EnvironmentConfig;
  build?: BuildConfig;
  deploy?: DeployConfig;
}

export interface Dependency {
  name: string;
  version: string;
  type: 'npm' | 'pip' | 'maven' | 'gradle' | 'cargo' | 'go' | 'custom';
  optional: boolean;
}

export interface EnvironmentConfig {
  variables: Record<string, string>;
  secrets: string[];
  configMaps: string[];
}

export interface BuildConfig {
  commands: string[];
  artifacts: string[];
  cache: boolean;
}

export interface DeployConfig {
  platform: 'kubernetes' | 'cloud_run' | 'lambda' | 'functions' | 'custom';
  config: Record<string, any>;
}

export interface ConfigurationSchema {
  type: 'object';
  properties: Record<string, ConfigProperty>;
  required: string[];
}

export interface ConfigProperty {
  type: 'string' | 'number' | 'boolean' | 'array' | 'object' | 'enum';
  description: string;
  default?: any;
  enum?: any[];
  minimum?: number;
  maximum?: number;
  minLength?: number;
  maxLength?: number;
  pattern?: string;
  secret: boolean;
}

export interface Permission {
  resource: string;
  actions: ('read' | 'write' | 'execute' | 'delete' | 'admin')[];
  conditions?: Record<string, any>;
}

export interface RateLimit {
  requestsPerMinute: number;
  requestsPerHour: number;
  requestsPerDay: number;
  burstAllowance: number;
  keyGenerator?: string;
}

export interface AuthenticationConfig {
  type: 'none' | 'api_key' | 'jwt' | 'oauth2' | 'mtls' | 'basic' | 'custom';
  config: Record<string, any>;
  scopes?: string[];
}

export interface ErrorHandlingConfig {
  retryPolicy: RetryPolicy;
  fallbackAction: 'retry' | 'skip' | 'fallback' | 'escalate' | 'abort' | 'custom';
  escalationPath: string[];
  notificationChannels: string[];
  circuitBreaker: CircuitBreakerConfig;
}

export interface RetryPolicy {
  maxAttempts: number;
  backoff: BackoffConfig;
  retryableErrors: string[];
  nonRetryableErrors: string[];
}

export interface BackoffConfig {
  type: 'fixed' | 'exponential' | 'linear' | 'custom';
  initialMs: number;
  multiplier: number;
  maxMs: number;
  jitter: boolean;
}

export interface CircuitBreakerConfig {
  enabled: boolean;
  failureThreshold: number;
  successThreshold: number;
  timeout: number;
  halfOpenRequests: number;
}

export interface MonitoringConfig {
  enabled: boolean;
  metrics: MetricConfig[];
  alerts: AlertConfig[];
  logging: LoggingConfig;
  tracing: TracingConfig;
}

export interface MetricConfig {
  name: string;
  type: 'counter' | 'gauge' | 'histogram' | 'summary';
  description: string;
  labels: Record<string, string>;
  buckets?: number[];
}

export interface AlertConfig {
  name: string;
  metric: string;
  condition: 'gt' | 'lt' | 'eq' | 'neq' | 'rate_of_change' | 'anomaly';
  threshold: number;
  duration: string;
  severity: 'info' | 'warning' | 'critical';
  channels: string[];
  labels: Record<string, string>;
}

export interface LoggingConfig {
  level: 'debug' | 'info' | 'warn' | 'error';
  format: 'json' | 'text' | 'structured';
  destination: 'stdout' | 'file' | 'syslog' | 'cloudwatch' | 'datadog' | 'custom';
  sampling: SamplingConfig;
}

export interface SamplingConfig {
  enabled: boolean;
  rate: number;
  rules: SamplingRule[];
}

export interface SamplingRule {
  condition: string;
  rate: number;
}

export interface TracingConfig {
  enabled: boolean;
  samplingRate: number;
  exporter: 'jaeger' | 'zipkin' | 'otlp' | 'console' | 'custom';
  endpoint: string;
}

export interface TestingConfig {
  unitTests: TestCase[];
  integrationTests: TestCase[];
  contractTests: ContractTest[];
  performanceTests: PerformanceTest[];
  chaosTests: ChaosTest[];
}

export interface TestCase {
  name: string;
  description: string;
  input: any;
  expectedOutput: any;
  setup?: string;
  teardown?: string;
  timeout: number;
  retries: number;
  tags: string[];
}

export interface ContractTest {
  provider: string;
  consumer: string;
  contract: string;
  verification: boolean;
}

export interface PerformanceTest {
  name: string;
  scenario: string;
  load: LoadConfig;
  thresholds: ThresholdConfig[];
  duration: string;
}

export interface LoadConfig {
  type: 'constant' | 'ramp' | 'spike' | 'step' | 'custom';
  users: number;
  duration: string;
  rate?: number;
}

export interface ThresholdConfig {
  metric: string;
  operator: 'gt' | 'lt' | 'eq' | 'lte' | 'gte';
  value: number;
  action: 'fail' | 'warn' | 'log';
}

export interface ChaosTest {
  name: string;
  fault: FaultConfig;
  hypothesis: string;
  rollback: boolean;
}

export interface FaultConfig {
  type: 'latency' | 'error' | 'crash' | 'cpu' | 'memory' | 'network' | 'disk' | 'custom';
  severity: number;
  duration: string;
  targets: string[];
}

export interface DocumentationConfig {
  overview: string;
  quickStart: string;
  apiReference: ApiReference[];
  guides: Guide[];
  tutorials: Tutorial[];
  faq: FAQEntry[];
  changelog: ChangelogEntry[];
}

export interface ApiReference {
  endpoint: string;
  method: string;
  description: string;
  parameters: ParameterDoc[];
  responses: ResponseDoc[];
  examples: Example[];
}

export interface ParameterDoc {
  name: string;
  type: string;
  required: boolean;
  description: string;
  example?: any;
}

export interface ResponseDoc {
  status: number;
  description: string;
  schema: any;
  example?: any;
}

export interface Guide {
  title: string;
  description: string;
  steps: GuideStep[];
  estimatedTime: string;
  difficulty: 'beginner' | 'intermediate' | 'advanced';
  prerequisites: string[];
}

export interface GuideStep {
  order: number;
  title: string;
  description: string;
  code?: string;
  expectedResult: string;
}

export interface Tutorial {
  title: string;
  description: string;
  objectives: string[];
  steps: TutorialStep[];
  estimatedTime: string;
  resources: Resource[];
}

export interface TutorialStep {
  order: number;
  title: string;
  content: string;
  code?: string;
  validation: ValidationCheck[];
}

export interface ValidationCheck {
  type: 'output' | 'state' | 'metric' | 'custom';
  condition: string;
  expected: any;
}

export interface Resource {
  type: 'documentation' | 'video' | 'code' | 'dataset' | 'model' | 'tool';
  title: string;
  url: string;
  description: string;
}

export interface FAQEntry {
  question: string;
  answer: string;
  category: string;
  tags: string[];
}

export interface ChangelogEntry {
  version: string;
  date: Date;
  changes: string[];
  breaking: boolean;
  author: string;
}

export interface Example {
  name: string;
  description: string;
  input: any;
  output: any;
  explanation: string;
  language?: string;
  code?: string;
}

// Compatibility alias for the legacy tool registry.
export const AgentToolEntity = AgentTool;
export type AgentToolEntity = any;
