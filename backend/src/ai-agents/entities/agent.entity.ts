import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  OneToMany,
} from 'typeorm';
import { AgentExecution } from './agent-execution.entity';
import { AgentMemory } from './agent-memory.entity';
import { AgentWorkflow } from './agent-workflow.entity';

export enum AgentType {
  AUTONOMOUS = 'autonomous',
  ASSISTIVE = 'assistive',
  REACTIVE = 'reactive',
  PROACTIVE = 'proactive',
  HYBRID = 'hybrid',
  CONVERSATIONAL = 'conversational',
  TASK_ORIENTED = 'task_oriented',
  GOAL_ORIENTED = 'goal_oriented',
  LEARNING = 'learning',
  COORDINATOR = 'coordinator',
  SPECIALIST = 'specialist',
  CUSTOM = 'custom',
}

export enum AgentStatus {
  DRAFT = 'draft',
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  MAINTENANCE = 'maintenance',
  DEPRECATED = 'deprecated',
  ARCHIVED = 'archived',
  ERROR = 'error',
}

export enum AgentCapability {
  REASONING = 'reasoning',
  PLANNING = 'planning',
  TOOL_USE = 'tool_use',
  MEMORY = 'memory',
  LEARNING = 'learning',
  COMMUNICATION = 'communication',
  COORDINATION = 'coordination',
  CODE_GENERATION = 'code_generation',
  DATA_ANALYSIS = 'data_analysis',
  DOCUMENT_PROCESSING = 'document_processing',
  IMAGE_PROCESSING = 'image_processing',
  AUDIO_PROCESSING = 'audio_processing',
  WEB_SEARCH = 'web_search',
  API_INTEGRATION = 'api_integration',
  DATABASE_QUERY = 'database_query',
  FILE_OPERATIONS = 'file_operations',
  EMAIL_AUTOMATION = 'email_automation',
  WORKFLOW_AUTOMATION = 'workflow_automation',
  DECISION_MAKING = 'decision_making',
  PREDICTION = 'prediction',
  OPTIMIZATION = 'optimization',
  MONITORING = 'monitoring',
  ALERTING = 'alerting',
  REPORTING = 'reporting',
  CUSTOM = 'custom',
}

@Entity('ai_agents')
@Index(['organizationId', 'status'])
@Index(['type', 'status'])
@Index(['createdBy'])
export class Agent {
  @PrimaryColumn('uuid')
  id: string;

  @Column('uuid')
  organizationId: string;

  @Column('uuid')
  createdBy: string;

  @Column('varchar', { length: 255 })
  name: string;

  @Column('text', { nullable: true })
  description: string;

  @Column({ type: 'enum', enum: AgentType })
  type: AgentType;

  @Column({ type: 'enum', enum: AgentStatus, default: AgentStatus.DRAFT })
  status: AgentStatus;

  @Column('jsonb')
  capabilities: AgentCapability[];

  @Column('jsonb', { nullable: true })
  systemPrompt: string;

  @Column('jsonb', { nullable: true })
  personality: PersonalityConfig;

  @Column('jsonb', { nullable: true })
  goals: Goal[];

  @Column('jsonb', { nullable: true })
  constraints: Constraint[];

  @Column('jsonb', { nullable: true })
  tools: ToolConfig[];

  @Column('jsonb', { nullable: true })
  knowledgeBases: KnowledgeBaseRef[];

  @Column('jsonb', { nullable: true })
  memoryConfig: MemoryConfig;

  @Column('jsonb', { nullable: true })
  learningConfig: LearningConfig;

  @Column('jsonb', { nullable: true })
  communicationConfig: CommunicationConfig;

  @Column('jsonb', { nullable: true })
  executionConfig: ExecutionConfig;

  @Column('jsonb', { nullable: true })
  securityConfig: SecurityConfig;

  @Column('jsonb', { nullable: true })
  monitoringConfig: MonitoringConfig;

  @Column('jsonb', { nullable: true })
  metadata: Record<string, any>;

  @Column('jsonb', { nullable: true })
  tags: string[];

  @Column('uuid', { nullable: true })
  templateId: string;

  @Column('uuid', { nullable: true })
  parentAgentId: string;

  @Column('int', { default: 1 })
  version: number;

  @Column('timestamp', { nullable: true })
  deployedAt: Date;

  @Column('timestamp', { nullable: true })
  lastActiveAt: Date;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @OneToMany(() => AgentExecution, execution => execution.agent)
  executions: AgentExecution[];

  @OneToMany(() => AgentMemory, memory => memory.agent)
  memories: AgentMemory[];

  @OneToMany(() => AgentWorkflow, workflow => workflow.coordinatorAgent)
  coordinatedWorkflows: AgentWorkflow[];
}

export interface PersonalityConfig {
  tone: 'professional' | 'friendly' | 'technical' | 'creative' | 'analytical' | 'empathetic' | 'assertive' | 'custom';
  verbosity: 'concise' | 'normal' | 'verbose' | 'detailed';
  formality: 'formal' | 'semi_formal' | 'casual' | 'technical';
  language: string;
  cultural_context: string;
  humor_level: 'none' | 'minimal' | 'moderate' | 'high';
  empathy_level: 'low' | 'medium' | 'high';
  confidence_level: 'uncertain' | 'moderate' | 'confident' | 'authoritative';
  custom_traits: Record<string, any>;
}

export interface Goal {
  id: string;
  name: string;
  description: string;
  priority: 'critical' | 'high' | 'medium' | 'low';
  type: 'achievement' | 'maintenance' | 'avoidance' | 'optimization' | 'learning' | 'compliance';
  success_criteria: SuccessCriterion[];
  constraints: Constraint[];
  deadline?: Date;
  progress: number;
  status: 'pending' | 'in_progress' | 'completed' | 'failed' | 'paused' | 'cancelled';
  sub_goals: SubGoal[];
}

export interface SuccessCriterion {
  metric: string;
  target: number;
  operator: 'greater_than' | 'less_than' | 'equals' | 'not_equals';
  weight: number;
}

export interface Constraint {
  type: 'hard' | 'soft' | 'budget' | 'time' | 'resource' | 'ethical' | 'legal' | 'technical' | 'custom';
  expression: string;
  severity: 'critical' | 'high' | 'medium' | 'low';
  penalty?: number;
}

export interface SubGoal {
  id: string;
  name: string;
  description: string;
  status: 'pending' | 'in_progress' | 'completed' | 'failed';
  progress: number;
}

export interface ToolConfig {
  id: string;
  name: string;
  type: 'builtin' | 'custom' | 'api' | 'function' | 'model' | 'workflow' | 'agent';
  enabled: boolean;
  priority: number;
  configuration: Record<string, any>;
  permissions: ToolPermission[];
  rate_limits: RateLimit[];
  fallback_tools: string[];
  error_handling: ErrorHandlingConfig;
}

export interface ToolPermission {
  resource: string;
  actions: ('read' | 'write' | 'execute' | 'delete' | 'admin')[];
  conditions?: string;
}

export interface RateLimit {
  requests_per_minute: number;
  requests_per_hour: number;
  requests_per_day: number;
  burst_allowance: number;
}

export interface ErrorHandlingConfig {
  retry_policy: RetryPolicy;
  fallback_action: 'retry' | 'skip' | 'fallback_tool' | 'escalate' | 'abort' | 'custom';
  escalation_path: string[];
  notification_channels: string[];
}

export interface RetryPolicy {
  max_attempts: number;
  backoff: BackoffConfig;
  retryable_errors: string[];
  non_retryable_errors: string[];
}

export interface BackoffConfig {
  type: 'fixed' | 'exponential' | 'linear' | 'custom';
  initial_ms: number;
  multiplier: number;
  max_ms: number;
  jitter: boolean;
}

export interface KnowledgeBaseRef {
  id: string;
  name: string;
  type: 'vector' | 'graph' | 'relational' | 'document' | 'hybrid';
  access_level: 'read' | 'write' | 'admin';
  query_config: QueryConfig;
  embedding_model?: string;
}

export interface QueryConfig {
  top_k: number;
  similarity_threshold: number;
  rerank: boolean;
  rerank_model?: string;
  filters: Record<string, any>;
}

export interface MemoryConfig {
  short_term: ShortTermMemoryConfig;
  long_term: LongTermMemoryConfig;
  episodic: EpisodicMemoryConfig;
  semantic: SemanticMemoryConfig;
  working: WorkingMemoryConfig;
}

export interface ShortTermMemoryConfig {
  capacity: number;
  ttl_seconds: number;
  compression: 'none' | 'summarize' | 'embed' | 'custom';
  importance_threshold: number;
}

export interface LongTermMemoryConfig {
  capacity: number;
  retention_days: number;
  consolidation: ConsolidationConfig;
  retrieval: RetrievalConfig;
}

export interface ConsolidationConfig {
  enabled: boolean;
  interval: string;
  strategy: 'importance' | 'recency' | 'frequency' | 'custom';
  threshold: number;
}

export interface RetrievalConfig {
  method: 'vector' | 'keyword' | 'hybrid' | 'graph' | 'custom';
  top_k: number;
  similarity_threshold: number;
  rerank: boolean;
}

export interface EpisodicMemoryConfig {
  capacity: number;
  episode_length: number;
  encoding: 'temporal' | 'semantic' | 'hybrid';
  recall_triggers: RecallTrigger[];
}

export interface RecallTrigger {
  type: 'similarity' | 'temporal' | 'contextual' | 'goal_based' | 'emotional' | 'custom';
  threshold: number;
  context_window: number;
}

export interface SemanticMemoryConfig {
  capacity: number;
  concept_extraction: ConceptExtractionConfig;
  relationship_mapping: RelationshipMappingConfig;
  inference: InferenceConfig;
}

export interface ConceptExtractionConfig {
  enabled: boolean;
  method: 'llm' | 'embedding' | 'graph' | 'custom';
  min_confidence: number;
  update_frequency: string;
}

export interface RelationshipMappingConfig {
  enabled: boolean;
  types: ('causal' | 'temporal' | 'hierarchical' | 'associative' | 'causal' | 'custom')[];
  confidence_threshold: number;
}

export interface InferenceConfig {
  enabled: boolean;
  engine: 'logic' | 'probabilistic' | 'neural' | 'hybrid' | 'custom';
  depth: number;
  confidence_threshold: number;
}

export interface WorkingMemoryConfig {
  capacity: number;
  attention_mechanism: 'sliding_window' | 'attention' | 'custom';
  context_window: number;
  attention_heads: number;
}

export interface LearningConfig {
  enabled: boolean;
  mode: 'online' | 'batch' | 'continual' | 'transfer' | 'meta' | 'few_shot' | 'zero_shot';
  algorithms: LearningAlgorithm[];
  feedback_mechanism: FeedbackMechanism;
  evaluation: EvaluationConfig;
  adaptation: AdaptationConfig;
}

export interface LearningAlgorithm {
  name: string;
  type: 'supervised' | 'unsupervised' | 'reinforcement' | 'self_supervised' | 'meta' | 'few_shot' | 'custom';
  hyperparameters: Record<string, any>;
  schedule: string;
}

export interface FeedbackMechanism {
  types: ('explicit' | 'implicit' | 'reward' | 'penalty' | 'correction' | 'demonstration' | 'preference')[];
  weight: Record<string, number>;
  processing: 'immediate' | 'batched' | 'scheduled' | 'custom';
}

export interface EvaluationConfig {
  metrics: ('accuracy' | 'precision' | 'recall' | 'f1' | 'reward' | 'efficiency' | 'safety' | 'custom')[];
  benchmarks: BenchmarkConfig[];
  frequency: string;
  threshold: number;
}

export interface BenchmarkConfig {
  name: string;
  dataset: string;
  metric: string;
  target: number;
  baseline?: number;
}

export interface AdaptationConfig {
  enabled: boolean;
  triggers: AdaptationTrigger[];
  strategy: 'parameter_update' | 'architecture' | 'data_augmentation' | 'ensemble' | 'custom';
  constraints: AdaptationConstraint[];
}

export interface AdaptationTrigger {
  type: 'performance_drop' | 'distribution_shift' | 'new_data' | 'feedback' | 'error_pattern' | 'custom';
  threshold: number;
  window: string;
}

export interface AdaptationConstraint {
  type: 'parameter_bounds' | 'architecture' | 'data' | 'compute' | 'time' | 'custom';
  limits: Record<string, any>;
}

export interface CommunicationConfig {
  protocols: ('http' | 'websocket' | 'grpc' | 'message_queue' | 'email' | 'slack' | 'teams' | 'custom')[];
  protocols_config: Record<string, ProtocolConfig>;
  message_format: 'json' | 'protobuf' | 'avro' | 'custom';
  compression: boolean;
  encryption: boolean;
  authentication: AuthenticationConfig;
  rate_limiting: RateLimitingConfig;
  circuit_breaker: CircuitBreakerConfig;
}

export interface ProtocolConfig {
  endpoint: string;
  timeout: number;
  retries: number;
  headers: Record<string, string>;
  payload_limits: PayloadLimits;
}

export interface PayloadLimits {
  max_size: number;
  max_fields: number;
  max_depth: number;
}

export interface AuthenticationConfig {
  type: 'none' | 'api_key' | 'jwt' | 'oauth2' | 'mtls' | 'custom';
  config: Record<string, any>;
  token_refresh: boolean;
  scopes: string[];
}

export interface RateLimitingConfig {
  enabled: boolean;
  requests_per_second: number;
  burst: number;
  window_seconds: number;
  per_client: boolean;
}

export interface CircuitBreakerConfig {
  enabled: boolean;
  failure_threshold: number;
  success_threshold: number;
  timeout: number;
  half_open_requests: number;
}

export interface ExecutionConfig {
  mode: 'sync' | 'async' | 'streaming' | 'batch' | 'scheduled';
  concurrency: ConcurrencyConfig;
  timeout: TimeoutConfig;
  resource_limits: ResourceLimits;
  checkpointing: CheckpointConfig;
  parallel_execution: boolean;
  max_parallelism: number;
}

export interface ConcurrencyConfig {
  max_concurrent_executions: number;
  max_concurrent_steps: number;
  queue_size: number;
  priority_levels: number;
  preemption: boolean;
}

export interface TimeoutConfig {
  default_timeout_ms: number;
  max_timeout_ms: number;
  per_step_timeout: Record<string, number>;
  hard_timeout: boolean;
  grace_period_ms: number;
}

export interface ResourceLimits {
  max_memory_mb: number;
  max_cpu_percent: number;
  max_disk_mb: number;
  max_network_mbps: number;
  max_gpu_memory_mb: number;
}

export interface CheckpointConfig {
  enabled: boolean;
  interval: string;
  max_checkpoints: number;
  storage: 'memory' | 'disk' | 'database' | 'custom';
  compression: boolean;
}

export interface SecurityConfig {
  sandbox: SandboxConfig;
  permissions: PermissionConfig;
  data_protection: DataProtectionConfig;
  audit: AuditConfig;
  compliance: ComplianceConfig;
}

export interface SandboxConfig {
  enabled: boolean;
  type: 'process' | 'container' | 'vm' | 'wasm' | 'custom';
  isolation_level: 'low' | 'medium' | 'high' | 'maximum';
  allowed_syscalls: string[];
  blocked_syscalls: string[];
  resource_limits: ResourceLimits;
  network_access: 'none' | 'internal' | 'external' | 'custom';
  filesystem_access: 'none' | 'read_only' | 'read_write' | 'custom';
}

export interface PermissionConfig {
  model: 'rbac' | 'abac' | 'pbac' | 'custom';
  roles: Role[];
  policies: Policy[];
  default_deny: boolean;
}

export interface Role {
  id: string;
  name: string;
  description: string;
  permissions: Permission[];
  inherits: string[];
}

export interface Permission {
  resource: string;
  actions: string[];
  conditions?: Record<string, any>;
}

export interface Policy {
  id: string;
  name: string;
  effect: 'allow' | 'deny';
  resources: string[];
  actions: string[];
  conditions: Condition[];
}

export interface Condition {
  field: string;
  operator: 'equals' | 'not_equals' | 'in' | 'not_in' | 'contains' | 'starts_with' | 'ends_with' | 'greater_than' | 'less_than';
  value: any;
}

export interface DataProtectionConfig {
  encryption_at_rest: boolean;
  encryption_in_transit: boolean;
  key_management: 'managed' | 'customer' | 'external';
  data_classification: 'public' | 'internal' | 'confidential' | 'restricted';
  retention_policy: RetentionPolicy;
  disposal_policy: DisposalPolicy;
}

export interface RetentionPolicy {
  default_days: number;
  per_data_type: Record<string, number>;
  archive_after_days: number;
  legal_hold: boolean;
}

export interface DisposalPolicy {
  method: 'shred' | 'cryptographic_erase' | 'physical_destruction' | 'custom';
  verification: boolean;
  certificate: boolean;
}

export interface AuditConfig {
  enabled: boolean;
  events: AuditEvent[];
  log_level: 'debug' | 'info' | 'warn' | 'error';
  retention_days: number;
  export: ExportConfig;
}

export interface AuditEvent {
  type: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  include_context: boolean;
  sampling_rate: number;
}

export interface ExportConfig {
  enabled: boolean;
  destination: 's3' | 'gcs' | 'azure' | 'elasticsearch' | 'splunk' | 'custom';
  format: 'json' | 'csv' | 'parquet' | 'custom';
  schedule: string;
  compression: boolean;
  encryption: boolean;
}

export interface ComplianceConfig {
  frameworks: ('gdpr' | 'ccpa' | 'hipaa' | 'sox' | 'pci_dss' | 'iso27001' | 'nist' | 'custom')[];
  certifications: string[];
  data_processing_agreements: boolean;
  privacy_impact_assessment: boolean;
  risk_assessment: boolean;
}

export interface MonitoringConfig {
  enabled: boolean;
  metrics: MonitoringMetric[];
  alerts: AlertRule[];
  dashboards: string[];
  logging: LoggingConfig;
  tracing: TracingConfig;
  profiling: ProfilingConfig;
}

export interface MonitoringMetric {
  name: string;
  type: 'counter' | 'gauge' | 'histogram' | 'summary';
  description: string;
  labels: Record<string, string>;
  buckets?: number[];
}

export interface AlertRule {
  name: string;
  metric: string;
  condition: 'gt' | 'lt' | 'eq' | 'neq' | 'rate_of_change' | 'anomaly';
  threshold: number;
  duration: string;
  severity: 'info' | 'warning' | 'critical';
  channels: string[];
  labels: Record<string, string>;
  annotations: Record<string, string>;
}

export interface LoggingConfig {
  level: 'debug' | 'info' | 'warn' | 'error';
  format: 'json' | 'text' | 'structured';
  destination: 'stdout' | 'file' | 'syslog' | 'cloudwatch' | 'datadog' | 'custom';
  rotation: RotationConfig;
  sampling: SamplingConfig;
}

export interface RotationConfig {
  enabled: boolean;
  max_size: string;
  max_files: number;
  compress: boolean;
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
  sampling_rate: number;
  exporter: 'jaeger' | 'zipkin' | 'otlp' | 'console' | 'custom';
  endpoint: string;
  baggage_propagation: boolean;
}

export interface ProfilingConfig {
  enabled: boolean;
  interval: string;
  duration: string;
  events: ('cpu' | 'memory' | 'gc' | 'block' | 'mutex' | 'custom')[];
  output: 'file' | 'memory' | 'network' | 'custom';
}