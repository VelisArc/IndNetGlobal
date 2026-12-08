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
import { User } from '../../iam/entities/user.entity';

export enum LLMProvider {
  OPENAI = 'openai',
  ANTHROPIC = 'anthropic',
  AZURE_OPENAI = 'azure_openai',
  VERTEX_AI = 'vertex_ai',
  BEDROCK = 'bedrock',
  COHERE = 'cohere',
  MISTRAL = 'mistral',
  LLAMA = 'llama',
  CUSTOM = 'custom',
}

export enum LLMModelType {
  CHAT = 'chat',
  COMPLETION = 'completion',
  EMBEDDING = 'embedding',
  REASONING = 'reasoning',
  MULTIMODAL = 'multimodal',
  CODE = 'code',
  FUNCTION_CALLING = 'function_calling',
}

export enum PromptTemplateType {
  SYSTEM = 'system',
  USER = 'user',
  ASSISTANT = 'assistant',
  FUNCTION = 'function',
  TOOL = 'tool',
  RAG_CONTEXT = 'rag_context',
  CHAIN_OF_THOUGHT = 'chain_of_thought',
  FEW_SHOT = 'few_shot',
  STRUCTURED_OUTPUT = 'structured_output',
}

export enum ChainStepType {
  LLM_CALL = 'llm_call',
  TOOL_CALL = 'tool_call',
  CONDITIONAL = 'conditional',
  PARALLEL = 'parallel',
  LOOP = 'loop',
  TRANSFORM = 'transform',
  VALIDATE = 'validate',
  HUMAN_IN_LOOP = 'human_in_loop',
}

export interface FunctionDefinition {
  name: string;
  description: string;
  parameters: Record<string, any>;
}

export enum ExecutionStatus {
  PENDING = 'pending',
  RUNNING = 'running',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
  PARTIAL = 'partial',
}

export enum ModelPurpose {
  GENERAL_CHAT = 'general_chat',
  CONTRACT_ANALYSIS = 'contract_analysis',
  CONTRACT_DRAFTING = 'contract_drafting',
  NEGOTIATION = 'negotiation',
  SPEND_ANALYSIS = 'spend_analysis',
  SUPPLIER_EVALUATION = 'supplier_evaluation',
  RISK_ASSESSMENT = 'risk_assessment',
  DEMAND_FORECASTING = 'demand_forecasting',
  CODE_GENERATION = 'code_generation',
  SQL_GENERATION = 'sql_generation',
  REPORT_GENERATION = 'report_generation',
  EMAIL_DRAFTING = 'email_drafting',
  SUMMARIZATION = 'summarization',
  EXTRACTION = 'extraction',
  CLASSIFICATION = 'classification',
  TRANSLATION = 'translation',
  RAG_QUERY = 'rag_query',
  AGENT_PLANNING = 'agent_planning',
  FUNCTION_CALLING = 'function_calling',
}

@Entity('llm_models')
@Index(['organizationId', 'provider', 'modelId'], { unique: true })
@Index(['organizationId', 'purposes', 'isActive'])
export class LLMModelEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'provider', type: 'simple-enum', enum: LLMProvider })
  provider: LLMProvider;

  @Column({ name: 'model_id', length: 255 })
  modelId: string;

  @Column({ name: 'display_name', length: 255 })
  displayName: string;

  @Column({ name: 'model_type', type: 'simple-enum', enum: LLMModelType })
  modelType: LLMModelType;

  @Column({ name: 'purpose', type: 'simple-json', default: '[]' })
  purposes: ModelPurpose[];

  @Column({ name: 'max_tokens', type: 'int', default: 4096 })
  maxTokens: number;

  @Column({ name: 'max_output_tokens', type: 'int', default: 2048 })
  maxOutputTokens: number;

  @Column({ name: 'temperature', type: 'decimal', precision: 3, scale: 2, default: 0.7 })
  temperature: number;

  @Column({ name: 'top_p', type: 'decimal', precision: 3, scale: 2, default: 1.0 })
  topP: number;

  @Column({ name: 'frequency_penalty', type: 'decimal', precision: 3, scale: 2, default: 0 })
  frequencyPenalty: number;

  @Column({ name: 'presence_penalty', type: 'decimal', precision: 3, scale: 2, default: 0 })
  presencePenalty: number;

  @Column({ name: 'supports_functions', type: 'boolean', default: false })
  supportsFunctions: boolean;

  @Column({ name: 'supports_vision', type: 'boolean', default: false })
  supportsVision: boolean;

  @Column({ name: 'supports_streaming', type: 'boolean', default: true })
  supportsStreaming: boolean;

  @Column({ name: 'context_window', type: 'int', default: 4096 })
  contextWindow: number;

  @Column({ name: 'cost_per_1k_input_tokens', type: 'decimal', precision: 10, scale: 6, default: 0 })
  costPer1kInputTokens: number;

  @Column({ name: 'cost_per_1k_output_tokens', type: 'decimal', precision: 10, scale: 6, default: 0 })
  costPer1kOutputTokens: number;

  @Column({ name: 'rate_limit_rpm', type: 'int', default: 60 })
  rateLimitRpm: number;

  @Column({ name: 'rate_limit_tpm', type: 'int', default: 40000 })
  rateLimitTpm: number;

  @Column({ name: 'api_endpoint', length: 500, nullable: true })
  apiEndpoint: string;

  @Column({ name: 'api_key_encrypted', type: 'text', nullable: true })
  apiKeyEncrypted: string;

  @Column({ name: 'deployment_name', length: 255, nullable: true })
  deploymentName: string;

  @Column({ name: 'api_version', length: 50, nullable: true })
  apiVersion: string;

  @Column({ name: 'custom_headers', type: 'simple-json', nullable: true })
  customHeaders: Record<string, string>;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive: boolean;

  @Column({ name: 'is_default', type: 'boolean', default: false })
  isDefault: boolean;

  @Column({ name: 'priority', type: 'int', default: 100 })
  priority: number;

  @Column({ name: 'capabilities', type: 'simple-json', nullable: true })
  capabilities: Record<string, any>;

  @Column({ name: 'benchmark_scores', type: 'simple-json', nullable: true })
  benchmarkScores: Record<string, number>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @Column({ name: 'created_by', type: 'uuid' })
  createdBy: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  creator: User;
}

@Entity('prompt_templates')
@Index(['organizationId', 'name', 'version'], { unique: true })
@Index(['organizationId', 'type', 'isActive'])
export class PromptTemplateEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'name', length: 255 })
  name: string;

  @Column({ name: 'version', type: 'int', default: 1 })
  version: number;

  @Column({ name: 'description', type: 'text', nullable: true })
  description: string;

  @Column({ name: 'type', type: 'simple-enum', enum: PromptTemplateType })
  type: PromptTemplateType;

  @Column({ name: 'template', type: 'text' })
  template: string;

  @Column({ name: 'variables', type: 'simple-json', nullable: true })
  variables: Record<string, {
    type: string;
    description: string;
    required: boolean;
    default?: any;
    validation?: string;
  }>;

  @Column({ name: 'system_prompt', type: 'text', nullable: true })
  systemPrompt: string;

  @Column({ name: 'few_shot_examples', type: 'simple-json', nullable: true })
  fewShotExamples: Array<{
    input: Record<string, any>;
    output: string;
  }>;

  @Column({ name: 'model_preferences', type: 'simple-json', nullable: true })
  modelPreferences: {
    preferredModels?: string[];
    requiredCapabilities?: string[];
    maxTokens?: number;
    temperature?: number;
  };

  @Column({ name: 'output_schema', type: 'simple-json', nullable: true })
  outputSchema: Record<string, any>;

  @Column({ name: 'tags', type: 'simple-json', default: '[]' })
  tags: string[];

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive: boolean;

  @Column({ name: 'is_system', type: 'boolean', default: false })
  isSystem: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @Column({ name: 'created_by', type: 'uuid' })
  createdBy: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  creator: User;
}

@Entity('llm_chains')
@Index(['organizationId', 'name', 'version'], { unique: true })
@Index(['organizationId', 'isActive'])
export class LLMChainEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'name', length: 255 })
  name: string;

  @Column({ name: 'version', type: 'int', default: 1 })
  version: number;

  @Column({ name: 'description', type: 'text', nullable: true })
  description: string;

  @Column({ name: 'steps', type: 'simple-json' })
  steps: ChainStep[];

  @Column({ name: 'input_schema', type: 'simple-json', nullable: true })
  inputSchema: Record<string, any>;

  @Column({ name: 'output_schema', type: 'simple-json', nullable: true })
  outputSchema: Record<string, any>;

  @Column({ name: 'global_config', type: 'simple-json', nullable: true })
  globalConfig: {
    maxRetries?: number;
    timeoutMs?: number;
    fallbackModel?: string;
    enableTracing?: boolean;
    enableCaching?: boolean;
    cacheTtlSeconds?: number;
  };

  @Column({ name: 'tags', type: 'simple-json', default: '[]' })
  tags: string[];

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive: boolean;

  @Column({ name: 'is_published', type: 'boolean', default: false })
  isPublished: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @Column({ name: 'created_by', type: 'uuid' })
  createdBy: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  creator: User;
}

export interface ChainStep {
  id: string;
  name: string;
  type: ChainStepType;
  description?: string;
  config: {
    modelId?: string;
    promptTemplateId?: string;
    promptVariables?: Record<string, any>;
    toolName?: string;
    toolParameters?: Record<string, any>;
    condition?: string;
    parallelSteps?: string[];
    loopConfig?: {
      itemsVariable: string;
      maxIterations: number;
      stepId: string;
    };
    transformCode?: string;
    validationRules?: Record<string, any>;
    humanInLoopConfig?: {
      assigneeRole?: string;
      timeoutMinutes?: number;
      instructions?: string;
    };
    // LLM call configuration
    temperature?: number;
    topP?: number;
    maxTokens?: number;
    functions?: FunctionDefinition[];
    functionCall?: 'auto' | 'none' | { name: string };
    responseFormat?: { type: 'json_object' | 'text' };
    seed?: number;
    stop?: string[];
  };
  dependsOn: string[];
  retryPolicy?: {
    maxRetries: number;
    backoffMs: number;
    retryOn?: string[];
  };
  fallbackStepId?: string;
}

@Entity('llm_executions')
@Index(['organizationId', 'status', 'createdAt'])
@Index(['organizationId', 'chainId', 'createdAt'])
@Index(['organizationId', 'userId', 'createdAt'])
@Index(['correlationId'])
export class LLMExecutionEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'chain_id', type: 'uuid', nullable: true })
  chainId: string;

  @ManyToOne(() => LLMChainEntity)
  @JoinColumn({ name: 'chain_id' })
  chain: LLMChainEntity;

  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column({ name: 'correlation_id', length: 255, nullable: true })
  correlationId: string;

  @Column({ name: 'input', type: 'simple-json' })
  input: Record<string, any>;

  @Column({ name: 'output', type: 'simple-json', nullable: true })
  output: Record<string, any>;

  @Column({ name: 'status', type: 'simple-enum', enum: ExecutionStatus, default: ExecutionStatus.PENDING })
  status: ExecutionStatus;

  @Column({ name: 'current_step_id', length: 255, nullable: true })
  currentStepId: string;

  @Column({ name: 'step_outputs', type: 'simple-json', nullable: true })
  stepOutputs: Record<string, any>;

  @Column({ name: 'step_durations_ms', type: 'simple-json', nullable: true })
  stepDurationsMs: Record<string, number>;

  @Column({ name: 'total_tokens_used', type: 'int', default: 0 })
  totalTokensUsed: number;

  @Column({ name: 'prompt_tokens_used', type: 'int', default: 0 })
  promptTokensUsed: number;

  @Column({ name: 'completion_tokens_used', type: 'int', default: 0 })
  completionTokensUsed: number;

  @Column({ name: 'estimated_cost_usd', type: 'decimal', precision: 10, scale: 6, default: 0 })
  estimatedCostUsd: number;

  @Column({ name: 'model_used', length: 255, nullable: true })
  modelUsed: string;

  @Column({ name: 'error_message', type: 'text', nullable: true })
  errorMessage: string;

  @Column({ name: 'error_details', type: 'simple-json', nullable: true })
  errorDetails: Record<string, any>;

  @Column({ name: 'trace_id', length: 255, nullable: true })
  traceId: string;

  @Column({ name: 'trace_data', type: 'simple-json', nullable: true })
  traceData: Record<string, any>;

  @Column({ name: 'started_at', type: Date, nullable: true })
  startedAt: Date;

  @Column({ name: 'completed_at', type: Date, nullable: true })
  completedAt: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('llm_usage_analytics')
@Index(['organizationId', 'modelId', 'date'])
@Index(['organizationId', 'purpose', 'date'])
export class LLMUsageAnalyticsEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'model_id', type: 'uuid' })
  modelId: string;

  @ManyToOne(() => LLMModelEntity)
  @JoinColumn({ name: 'model_id' })
  model: LLMModelEntity;

  @Column({ name: 'purpose', type: 'simple-enum', enum: ModelPurpose })
  purpose: ModelPurpose;

  @Column({ name: 'date', type: Date })
  date: Date;

  @Column({ name: 'total_requests', type: 'int', default: 0 })
  totalRequests: number;

  @Column({ name: 'successful_requests', type: 'int', default: 0 })
  successfulRequests: number;

  @Column({ name: 'failed_requests', type: 'int', default: 0 })
  failedRequests: number;

  @Column({ name: 'total_prompt_tokens', type: 'bigint', default: '0' })
  totalPromptTokens: number;

  @Column({ name: 'total_completion_tokens', type: 'bigint', default: '0' })
  totalCompletionTokens: number;

  @Column({ name: 'total_cost_usd', type: 'decimal', precision: 12, scale: 6, default: 0 })
  totalCostUsd: number;

  @Column({ name: 'avg_latency_ms', type: 'decimal', precision: 10, scale: 2, default: 0 })
  avgLatencyMs: number;

  @Column({ name: 'p50_latency_ms', type: 'int', default: 0 })
  p50LatencyMs: number;

  @Column({ name: 'p95_latency_ms', type: 'int', default: 0 })
  p95LatencyMs: number;

  @Column({ name: 'p99_latency_ms', type: 'int', default: 0 })
  p99LatencyMs: number;

  @Column({ name: 'unique_users', type: 'int', default: 0 })
  uniqueUsers: number;

  @Column({ name: 'unique_chains', type: 'int', default: 0 })
  uniqueChains: number;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('rag_knowledge_bases')
@Index(['organizationId', 'name'], { unique: true })
@Index(['organizationId', 'isActive'])
export class RAGKnowledgeBaseEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'name', length: 255 })
  name: string;

  @Column({ name: 'description', type: 'text', nullable: true })
  description: string;

  @Column({ name: 'embedding_model_id', type: 'uuid' })
  embeddingModelId: string;

  @ManyToOne(() => LLMModelEntity)
  @JoinColumn({ name: 'embedding_model_id' })
  embeddingModel: LLMModelEntity;

  @Column({ name: 'vector_dimension', type: 'int', default: 1536 })
  vectorDimension: number;

  @Column({ name: 'chunk_size', type: 'int', default: 1000 })
  chunkSize: number;

  @Column({ name: 'chunk_overlap', type: 'int', default: 200 })
  chunkOverlap: number;

  @Column({ name: 'similarity_threshold', type: 'decimal', precision: 3, scale: 2, default: 0.7 })
  similarityThreshold: number;

  @Column({ name: 'max_results', type: 'int', default: 10 })
  maxResults: number;

  @Column({ name: 'rerank_model_id', type: 'uuid', nullable: true })
  rerankModelId: string;

  @Column({ name: 'metadata_schema', type: 'simple-json', nullable: true })
  metadataSchema: Record<string, any>;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @Column({ name: 'created_by', type: 'uuid' })
  createdBy: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  creator: User;
}

@Entity('rag_documents')
@Index(['knowledgeBaseId', 'status'])
@Index(['knowledgeBaseId', 'sourceType', 'sourceId'])
export class RAGDocumentEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'knowledge_base_id', type: 'uuid' })
  knowledgeBaseId: string;

  @ManyToOne(() => RAGKnowledgeBaseEntity)
  @JoinColumn({ name: 'knowledge_base_id' })
  knowledgeBase: RAGKnowledgeBaseEntity;

  @Column({ name: 'title', length: 500 })
  title: string;

  @Column({ name: 'content', type: 'text' })
  content: string;

  @Column({ name: 'source_type', length: 100 })
  sourceType: string;

  @Column({ name: 'source_id', length: 255, nullable: true })
  sourceId: string;

  @Column({ name: 'source_url', length: 1000, nullable: true })
  sourceUrl: string;

  @Column({ name: 'metadata', type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @Column({ name: 'status', length: 50, default: 'pending' })
  status: string;

  @Column({ name: 'chunk_count', type: 'int', default: 0 })
  chunkCount: number;

  @Column({ name: 'token_count', type: 'int', default: 0 })
  tokenCount: number;

  @Column({ name: 'error_message', type: 'text', nullable: true })
  errorMessage: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @Column({ name: 'processed_at', type: Date, nullable: true })
  processedAt: Date;
}

@Entity('llm_model_benchmarks')
@Index(['organizationId', 'modelId', 'benchmarkName'])
export class LLMModelBenchmarkEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'model_id', type: 'uuid' })
  modelId: string;

  @ManyToOne(() => LLMModelEntity)
  @JoinColumn({ name: 'model_id' })
  model: LLMModelEntity;

  @Column({ name: 'benchmark_name', length: 255 })
  benchmarkName: string;

  @Column({ name: 'benchmark_version', length: 50, nullable: true })
  benchmarkVersion: string;

  @Column({ name: 'category', length: 100 })
  category: string;

  @Column({ name: 'score', type: 'decimal', precision: 5, scale: 2 })
  score: number;

  @Column({ name: 'max_score', type: 'decimal', precision: 5, scale: 2, default: 100 })
  maxScore: number;

  @Column({ name: 'metadata', type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @Column({ name: 'error', type: 'jsonb', nullable: true })
  error: any;
}

export const LLMEntities = [
  LLMModelEntity,
  PromptTemplateEntity,
  LLMChainEntity,
  LLMExecutionEntity,
  LLMUsageAnalyticsEntity,
  RAGKnowledgeBaseEntity,
  RAGDocumentEntity,
  LLMModelBenchmarkEntity,
];
