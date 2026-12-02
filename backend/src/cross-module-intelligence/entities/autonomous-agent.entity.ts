import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
  OneToMany,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum AgentType {
  SIGNAL_COLLECTOR = 'signal_collector',
  CORRELATION_DETECTOR = 'correlation_detector',
  INSIGHT_GENERATOR = 'insight_generator',
  PREDICTIVE_ANALYST = 'predictive_analyst',
  OPTIMIZATION_AGENT = 'optimization_agent',
  DECISION_SUPPORT = 'decision_support',
  WORKFLOW_ORCHESTRATOR = 'workflow_orchestrator',
  AUTOMATION_EXECUTOR = 'automation_executor',
  MONITORING_AGENT = 'monitoring_agent',
  ALERT_MANAGER = 'alert_manager',
  KNOWLEDGE_CURATOR = 'knowledge_curator',
  DATA_QUALITY_AGENT = 'data_quality_agent',
  COMPLIANCE_CHECKER = 'compliance_checker',
  RISK_ASSESSOR = 'risk_assessor',
  SUPPLIER_EVALUATOR = 'supplier_evaluator',
  INVENTORY_OPTIMIZER = 'inventory_optimizer',
  DEMAND_FORECASTER = 'demand_forecaster',
  PRICE_OPTIMIZER = 'price_optimizer',
  CONTRACT_ANALYZER = 'contract_analyzer',
  NEGOTIATION_AGENT = 'negotiation_agent',
  PROCUREMENT_ADVISOR = 'procurement_advisor',
  FINANCIAL_ANALYST = 'financial_analyst',
  CASH_FLOW_MANAGER = 'cash_flow_manager',
  TREASURY_OPERATOR = 'treasury_operator',
  LOGISTICS_COORDINATOR = 'logistics_coordinator',
  PRODUCTION_SCHEDULER = 'production_scheduler',
  QUALITY_INSPECTOR = 'quality_inspector',
  MAINTENANCE_PLANNER = 'maintenance_planner',
  WORKFORCE_SCHEDULER = 'workforce_scheduler',
  RECRUITMENT_AGENT = 'recruitment_agent',
  ONBOARDING_AGENT = 'onboarding_agent',
  PERFORMANCE_COACH = 'performance_coach',
  CUSTOMER_SUCCESS_AGENT = 'customer_success_agent',
  CHURN_PREVENTION = 'churn_prevention',
  UPSELL_IDENTIFIER = 'upsell_identifier',
  MARKETING_OPTIMIZER = 'marketing_optimizer',
  CAMPAIGN_MANAGER = 'campaign_manager',
  CONTENT_GENERATOR = 'content_generator',
  DOCUMENT_PROCESSOR = 'document_processor',
  TRANSLATION_AGENT = 'translation_agent',
  SUMMARIZATION_AGENT = 'summarization_agent',
  QA_AGENT = 'qa_agent',
  TEST_GENERATOR = 'test_generator',
  CODE_REVIEWER = 'code_reviewer',
  SECURITY_ANALYST = 'security_analyst',
  VULNERABILITY_SCANNER = 'vulnerability_scanner',
  INCIDENT_RESPONDER = 'incident_responder',
  AUDIT_AGENT = 'audit_agent',
  GOVERNANCE_ENFORCER = 'governance_enforcer',
  CUSTOM = 'custom',
}

export enum AgentCapability {
  READ_SIGNALS = 'read_signals',
  WRITE_SIGNALS = 'write_signals',
  READ_CORRELATIONS = 'read_correlations',
  WRITE_CORRELATIONS = 'write_correlations',
  READ_INSIGHTS = 'read_insights',
  WRITE_INSIGHTS = 'write_insights',
  READ_PREDICTIONS = 'read_predictions',
  WRITE_PREDICTIONS = 'write_predictions',
  READ_KNOWLEDGE_GRAPH = 'read_knowledge_graph',
  WRITE_KNOWLEDGE_GRAPH = 'write_knowledge_graph',
  EXECUTE_WORKFLOWS = 'execute_workflows',
  TRIGGER_AUTOMATIONS = 'trigger_automations',
  CALL_APIS = 'call_apis',
  QUERY_DATABASE = 'query_database',
  SEND_NOTIFICATIONS = 'send_notifications',
  CREATE_TASKS = 'create_tasks',
  ASSIGN_TASKS = 'assign_tasks',
  APPROVE_REQUESTS = 'approve_requests',
  REJECT_REQUESTS = 'reject_requests',
  GENERATE_REPORTS = 'generate_reports',
  CREATE_DASHBOARDS = 'create_dashboards',
  TRAIN_MODELS = 'train_models',
  DEPLOY_MODELS = 'deploy_models',
  RUN_OPTIMIZATION = 'run_optimization',
  RUN_SIMULATIONS = 'run_simulations',
  ANALYZE_DOCUMENTS = 'analyze_documents',
  EXTRACT_ENTITIES = 'extract_entities',
  CLASSIFY_CONTENT = 'classify_content',
  SUMMARIZE_TEXT = 'summarize_text',
  TRANSLATE = 'translate',
  GENERATE_CODE = 'generate_code',
  REVIEW_CODE = 'review_code',
  RUN_TESTS = 'run_tests',
  SCAN_VULNERABILITIES = 'scan_vulnerabilities',
  RESPOND_INCIDENTS = 'respond_incidents',
  ENFORCE_POLICIES = 'enforce_policies',
  AUDIT_LOGS = 'audit_logs',
  MANAGE_USERS = 'manage_users',
  MANAGE_ROLES = 'manage_roles',
  CONFIGURE_SYSTEM = 'configure_system',
  CUSTOM = 'custom',
}

export enum AgentTriggerType {
  SCHEDULED = 'scheduled',
  EVENT_DRIVEN = 'event_driven',
  SIGNAL_THRESHOLD = 'signal_threshold',
  CORRELATION_DETECTED = 'correlation_detected',
  INSIGHT_GENERATED = 'insight_generated',
  PREDICTION_MADE = 'prediction_made',
  ANOMALY_DETECTED = 'anomaly_detected',
  WORKFLOW_COMPLETED = 'workflow_completed',
  WORKFLOW_FAILED = 'workflow_failed',
  TASK_ASSIGNED = 'task_assigned',
  TASK_COMPLETED = 'task_completed',
  TASK_OVERDUE = 'task_overdue',
  USER_REQUEST = 'user_request',
  API_CALL = 'api_call',
  WEBHOOK_RECEIVED = 'webhook_received',
  DATA_CHANGE = 'data_change',
  THRESHOLD_BREACH = 'threshold_breach',
  PATTERN_MATCH = 'pattern_match',
  TIME_BASED = 'time_based',
  CONDITION_MET = 'condition_met',
  MANUAL = 'manual',
  CHAINED = 'chained',
}

export enum AgentStatus {
  DRAFT = 'draft',
  ACTIVE = 'active',
  PAUSED = 'paused',
  RUNNING = 'running',
  COMPLETED = 'completed',
  FAILED = 'failed',
  ERROR = 'error',
  ARCHIVED = 'archived',
  DEPRECATED = 'deprecated',
}

export enum AgentExecutionStatus {
  PENDING = 'pending',
  QUEUED = 'queued',
  RUNNING = 'running',
  WAITING = 'waiting',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
  TIMED_OUT = 'timed_out',
  RETRYING = 'retrying',
}

@Entity('autonomous_agents')
@Index(['organizationId', 'agentType', 'status'])
@Index(['organizationId', 'createdAt'])
@Index(['name'])
export class AutonomousAgent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: AgentType })
  agentType: AgentType;

  @Column({ type: 'enum', enum: AgentStatus, default: AgentStatus.DRAFT })
  status: AgentStatus;

  @Column({ type: 'varchar', length: 50, nullable: true })
  version: string;

  @Column({ type: 'jsonb', nullable: true })
  capabilities: AgentCapability[];

  @Column({ type: 'jsonb', nullable: true })
  requiredPermissions: string[];

  @Column({ type: 'jsonb', nullable: true })
  configuration: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  triggerConfig: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  scheduleConfig: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  eventFilters: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  signalFilters: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  correlationFilters: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  insightFilters: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  predictionFilters: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  llmConfig: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  promptTemplates: Record<string, string>;

  @Column({ type: 'jsonb', nullable: true })
  systemPrompt: string;

  @Column({ type: 'jsonb', nullable: true })
  tools: Array<{
    name: string;
    description: string;
    parameters: Record<string, any>;
    required: string[];
  }>;

  @Column({ type: 'jsonb', nullable: true })
  memoryConfig: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  learningConfig: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  safetyConfig: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  guardrails: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  approvalRequirements: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  escalationRules: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  notificationRules: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  reportingConfig: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  resourceLimits: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  retryConfig: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  timeoutConfig: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  createdByUserId: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_user_id' })
  createdByUser: User;

  @Column({ type: 'uuid', nullable: true })
  updatedByUserId: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'updated_by_user_id' })
  updatedByUser: User;

  @Column({ type: 'uuid', nullable: true })
  deployedByUserId: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'deployed_by_user_id' })
  deployedByUser: User;

  @Column({ type: 'timestamp with time zone', nullable: true })
  deployedAt: Date;

  @Column({ type: 'timestamp with time zone', nullable: true })
  lastExecutedAt: Date;

  @Column({ type: 'timestamp with time zone', nullable: true })
  nextScheduledAt: Date;

  @Column({ type: 'int', default: 0 })
  executionCount: number;

  @Column({ type: 'int', default: 0 })
  successCount: number;

  @Column({ type: 'int', default: 0 })
  failureCount: number;

  @Column({ type: 'float', default: 0 })
  successRate: number;

  @Column({ type: 'float', nullable: true })
  avgExecutionTimeMs: number;

  @Column({ type: 'float', nullable: true })
  avgResourceUsage: number;

  @Column({ type: 'boolean', default: false })
  isAutonomous: boolean;

  @Column({ type: 'boolean', default: false })
  requiresApproval: boolean;

  @Column({ type: 'boolean', default: true })
  isMonitored: boolean;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @OneToMany(() => AgentExecution, execution => execution.agent)
  executions: AgentExecution[];

  @OneToMany(() => AgentChain, chain => chain.parentAgent)
  childChains: AgentChain[];

  @OneToMany(() => AgentChain, chain => chain.childAgent)
  parentChains: AgentChain[];
}

@Entity('agent_executions')
@Index(['organizationId', 'agentId', 'createdAt'])
@Index(['organizationId', 'status'])
@Index(['triggerType'])
@Index(['correlationId'])
export class AgentExecution {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  @Index()
  agentId: string;

  @ManyToOne(() => AutonomousAgent, agent => agent.executions)
  @JoinColumn({ name: 'agent_id' })
  agent: AutonomousAgent;

  @Column({ type: 'enum', enum: AgentTriggerType })
  triggerType: AgentTriggerType;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  triggerId: string;

  @Column({ type: 'jsonb', nullable: true })
  triggerPayload: Record<string, any>;

  @Column({ type: 'enum', enum: AgentExecutionStatus, default: AgentExecutionStatus.PENDING })
  status: AgentExecutionStatus;

  @Column({ type: 'jsonb', nullable: true })
  input: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  output: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  intermediateSteps: Array<{
    step: number;
    action: string;
    input: Record<string, any>;
    output: Record<string, any>;
    status: string;
    timestamp: Date;
    durationMs: number;
    tokensUsed: number;
    cost: number;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  toolCalls: Array<{
    tool: string;
    parameters: Record<string, any>;
    result: Record<string, any>;
    durationMs: number;
    success: boolean;
    error: string;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  llmInteractions: Array<{
    prompt: string;
    response: string;
    model: string;
    tokensIn: number;
    tokensOut: number;
    cost: number;
    durationMs: number;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  signalsCreated: string[];

  @Column({ type: 'jsonb', nullable: true })
  correlationsCreated: string[];

  @Column({ type: 'jsonb', nullable: true })
  insightsGenerated: string[];

  @Column({ type: 'jsonb', nullable: true })
  predictionsMade: string[];

  @Column({ type: 'jsonb', nullable: true })
  actionsTaken: Array<{
    action: string;
    target: string;
    result: Record<string, any>;
    success: boolean;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  workflowsTriggered: string[];

  @Column({ type: 'jsonb', nullable: true })
  notificationsSent: string[];

  @Column({ type: 'jsonb', nullable: true })
  tasksCreated: string[];

  @Column({ type: 'text', nullable: true })
  errorMessage: string;

  @Column({ type: 'jsonb', nullable: true })
  errorDetails: Record<string, any>;

  @Column({ type: 'int', default: 0 })
  retryCount: number;

  @Column({ type: 'int', nullable: true })
  maxRetries: number;

  @Column({ type: 'uuid', nullable: true })
  parentExecutionId: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  correlationId: string;

  @Column({ type: 'uuid', nullable: true })
  chainId: string;

  @Column({ type: 'int', nullable: true })
  chainStep: number;

  @Column({ type: 'float', nullable: true })
  totalCost: number;

  @Column({ type: 'int', nullable: true })
  totalTokens: number;

  @Column({ type: 'int', nullable: true })
  durationMs: number;

  @Column({ type: 'timestamp with time zone', nullable: true })
  startedAt: Date;

  @Column({ type: 'timestamp with time zone', nullable: true })
  completedAt: Date;

  @Column({ type: 'uuid', nullable: true })
  initiatedByUserId: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'initiated_by_user_id' })
  initiatedByUser: User;

  @Column({ type: 'uuid', nullable: true })
  approvedByUserId: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'approved_by_user_id' })
  approvedByUser: User;

  @Column({ type: 'timestamp with time zone', nullable: true })
  approvedAt: Date;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('agent_chains')
@Index(['organizationId', 'parentAgentId'])
@Index(['organizationId', 'childAgentId'])
export class AgentChain {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  @Index()
  parentAgentId: string;

  @ManyToOne(() => AutonomousAgent, agent => agent.childChains)
  @JoinColumn({ name: 'parent_agent_id' })
  parentAgent: AutonomousAgent;

  @Column({ type: 'uuid' })
  @Index()
  childAgentId: string;

  @ManyToOne(() => AutonomousAgent, agent => agent.parentChains)
  @JoinColumn({ name: 'child_agent_id' })
  childAgent: AutonomousAgent;

  @Column({ type: 'jsonb', nullable: true })
  triggerCondition: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  inputMapping: Record<string, string>;

  @Column({ type: 'jsonb', nullable: true })
  outputMapping: Record<string, string>;

  @Column({ type: 'enum', enum: ['sequential', 'parallel', 'conditional', 'loop'], default: 'sequential' })
  executionMode: string;

  @Column({ type: 'int', default: 0 })
  priority: number;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  createdByUserId: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_user_id' })
  createdByUser: User;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('agent_learning_events')
@Index(['organizationId', 'agentId', 'createdAt'])
@Index(['eventType'])
export class AgentLearningEvent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  @Index()
  agentId: string;

  @ManyToOne(() => AutonomousAgent)
  @JoinColumn({ name: 'agent_id' })
  agent: AutonomousAgent;

  @Column({ type: 'enum', enum: ['feedback', 'correction', 'reward', 'penalty', 'observation', 'pattern', 'drift', 'improvement'] })
  eventType: string;

  @Column({ type: 'jsonb' })
  input: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  expectedOutput: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  actualOutput: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  correction: Record<string, any>;

  @Column({ type: 'float', nullable: true })
  reward: number;

  @Column({ type: 'float', nullable: true })
  confidence: number;

  @Column({ type: 'jsonb', nullable: true })
  features: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  context: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  executionId: string;

  @Column({ type: 'uuid', nullable: true })
  providedByUserId: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'provided_by_user_id' })
  providedByUser: User;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}