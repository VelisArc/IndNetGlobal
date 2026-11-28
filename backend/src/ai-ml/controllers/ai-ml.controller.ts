import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  HttpCode,
  HttpStatus,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { CurrentOrganization } from '../../auth/decorators/current-organization.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import type { User } from '../../iam/entities/user.entity';
import { ApiTags, ApiOperation, ApiResponse, ApiQuery, ApiParam, ApiBody } from '@nestjs/swagger';
import { EmbeddingService } from '../services/embedding.service';
import { LLMService } from '../services/llm.service';
import { RAGService } from '../services/rag/rag.service';
import { RAGService as CollectionRAGService } from '../services/rag.service';
import { NLQService } from '../services/nlq/nlq.service';
import { PredictiveAnalyticsService } from '../services/predictive/predictive-analytics.service';
import { CostOptimizationService } from '../services/cost-optimization/cost-optimization.service';
import { DocumentIntelligenceService } from '../services/document-intelligence/document-intelligence.service';
import { WorkflowBuilderService } from '../services/workflow-builder/workflow-builder.service';
import { AgentService as AgentExecutionService } from '../services/agents/agent.service';
import { AgentService } from '../services/agent.service';
import { FineTuneService } from '../services/fine-tune.service';
import { PromptTemplateService } from '../services/prompt-template.service';
import { ModelEvaluationService } from '../services/model-evaluation.service';
import {
  EmbeddingSourceType,
  EmbeddingModel,
  EmbeddingBatchRequest,
  SemanticSearchRequest,
} from '../entities/embedding.entity';
import * as __decoratedTypes0 from '../entities/embedding.entity';
import {
  LLMProvider,
  LLMModel,
  MessageRole,
  ChatCompletionRequest,
} from '../entities/llm-conversation.entity';
import * as __decoratedTypes1 from '../entities/llm-conversation.entity';
import {
  ChunkSourceType,
  RAGCollectionConfig,
  RAGIngestionRequest,
  RAGSearchRequest,
  RAGSearchResult,
} from '../entities/rag-chunk.entity';
import * as __decoratedTypes2 from '../entities/rag-chunk.entity';
import {
  AgentType,
  AgentStatus,
  AgentExecutionRequest,
} from '../entities/ai-agent.entity';
import * as __decoratedTypes3 from '../entities/ai-agent.entity';
import {
  FineTuneProvider,
  BaseModel,
  FineTuneStatus,
  FineTuneRequest,
} from '../entities/fine-tune.entity';
import * as __decoratedTypes4 from '../entities/fine-tune.entity';
import {
  PromptCategory,
  PromptStatus,
  PromptTemplateRenderRequest,
} from '../entities/prompt-template.entity';
import * as __decoratedTypes5 from '../entities/prompt-template.entity';
import {
  EvaluationType,
  EvaluationStatus,
  EvaluationMetric,
  EvaluationRequest,
} from '../entities/model-evaluation.entity';
import * as __decoratedTypes6 from '../entities/model-evaluation.entity';
import { AutoMLService } from '../services/automl/automl.service';
import { CausalInferenceService } from '../services/causal-inference/causal-inference.service';
import { GraphNeuralNetworkService } from '../services/graph-neural-network/graph-neural-network.service';
import { MLOpsService } from '../services/mlops/mlops.service';
import { SimulationService } from '../services/simulation/simulation.service';
import {
  CreateExperimentRequest,
  AutoMLTaskType,
  AutoMLMetric,
  AutoMLStatus,
} from '../services/automl/automl.service';
import type { AutoMLPredictionRequest } from '../services/automl/automl.service';
import * as __decoratedTypes7 from '../services/automl/automl.service';
import {
  CausalAnalysisRequest,
  CausalMethod,
  CausalGraphType,
} from '../services/causal-inference/causal-inference.service';
import * as __decoratedTypes8 from '../services/causal-inference/causal-inference.service';
import {
  GraphConstructionRequest,
  GNNModelType,
  GNNTaskType,
  GNNTrainingConfig,
  SupplierRiskGNNRequest,
} from '../services/graph-neural-network/graph-neural-network.service';
import * as __decoratedTypes9 from '../services/graph-neural-network/graph-neural-network.service';
import { KnowledgeBaseStatus, KnowledgeBaseType, KnowledgeBaseEntity } from '../entities/knowledge-base/knowledge-base.entity';
import { DocumentProcessingStatus, DocumentSourceType } from '../entities/knowledge-base/knowledge-base-document.entity';
import { WorkflowCategory } from '../services/workflow-builder/workflow-builder.service';
import { AgentType as NewAgentType, AgentStatus as NewAgentStatus, AgentTriggerType } from '../entities/agent/ai-agent.entity';
import type {
  CreateModelRequest,
  LogModelRequest,
  TransitionStageRequest,
  DeployModelRequest,
  CreateABTestRequest,
  ModelMonitoringConfig,
} from '../services/mlops/mlops.service';
import { SimulationType } from '../services/simulation/simulation.service';
import type {
  SimulationConfig,
  WhatIfScenario,
  StressTestScenario,
  ScenarioPlanningRequest,
} from '../services/simulation/simulation.service';

@ApiTags('AI/ML')
@Controller('api/v1/private/ai-ml')
export class AiMlController {
  constructor(
    private readonly embeddingService: EmbeddingService,
    private readonly llmService: LLMService,
    private readonly ragService: RAGService,
    private readonly collectionRagService: CollectionRAGService,
    private readonly agentService: AgentService,
    private readonly agentExecutionService: AgentExecutionService,
    private readonly nlqService: NLQService,
    private readonly predictiveService: PredictiveAnalyticsService,
    private readonly costOptimizationService: CostOptimizationService,
    private readonly documentIntelligenceService: DocumentIntelligenceService,
    private readonly workflowBuilderService: WorkflowBuilderService,
    private readonly fineTuneService: FineTuneService,
    private readonly promptTemplateService: PromptTemplateService,
    private readonly modelEvaluationService: ModelEvaluationService,
    private readonly autoMLService: AutoMLService,
    private readonly causalInferenceService: CausalInferenceService,
    private readonly graphNeuralNetworkService: GraphNeuralNetworkService,
    private readonly mlopsService: MLOpsService,
    private readonly simulationService: SimulationService,
    @InjectDataSource() private readonly dataSource: DataSource,
  ) {}

  // ============================================================
  // Embeddings
  // ============================================================

  @Post('embeddings/generate')
  @ApiOperation({ summary: 'Generate embeddings for a batch of texts' })
  @ApiResponse({ status: 201, description: 'Embeddings generated successfully' })
  async generateEmbeddings(
    @Body() request: __decoratedTypes0.EmbeddingBatchRequest,
    @Query('organization_id') organizationId: string,
  ) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.embeddingService.generateEmbeddings(organizationId, request);
  }

  @Post('embeddings/search')
  @ApiOperation({ summary: 'Semantic search using embeddings' })
  @ApiResponse({ status: 200, description: 'Search results' })
  async semanticSearch(@Body() request: __decoratedTypes0.SemanticSearchRequest) {
    if (!request.organization_id) throw new BadRequestException('organization_id is required');
    if (!request.query) throw new BadRequestException('query is required');
    return this.embeddingService.semanticSearch(request);
  }

  @Get('embeddings/stats')
  @ApiOperation({ summary: 'Get embedding statistics' })
  @ApiQuery({ name: 'organization_id', required: true })
  async getEmbeddingStats(@Query('organization_id') organizationId: string) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.embeddingService.getEmbeddingStats(organizationId);
  }

  @Delete('embeddings')
  @ApiOperation({ summary: 'Delete embeddings by source' })
  @ApiQuery({ name: 'organization_id', required: true })
  @ApiQuery({ name: 'source_type', required: true, enum: EmbeddingSourceType })
  @ApiQuery({ name: 'source_ids', required: true, type: [String] })
  async deleteEmbeddings(
    @Query('organization_id') organizationId: string,
    @Query('source_type') sourceType: EmbeddingSourceType,
    @Query('source_ids') sourceIds: string[],
  ) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    if (!sourceType) throw new BadRequestException('source_type is required');
    if (!sourceIds || sourceIds.length === 0) throw new BadRequestException('source_ids is required');
    const count = await this.embeddingService.deleteEmbeddings(organizationId, sourceType, sourceIds);
    return { deleted: count };
  }

  // ============================================================
  // LLM Conversations
  // ============================================================

  @Post('conversations')
  @ApiOperation({ summary: 'Create a new LLM conversation' })
  @ApiResponse({ status: 201, description: 'Conversation created' })
  async createConversation(
    @Body() body: {
      organization_id: string;
      user_id: string;
      title?: string;
      provider?: LLMProvider;
      model?: LLMModel;
      system_prompt?: string;
      tools?: any[];
      tool_choice?: any;
      temperature?: number;
      max_tokens?: number;
      top_p?: number;
    },
  ) {
    if (!body.organization_id) throw new BadRequestException('organization_id is required');
    if (!body.user_id) throw new BadRequestException('user_id is required');
    return this.llmService.createConversation(body.organization_id, body.user_id, body);
  }

  @Post('conversations/:id/messages')
  @ApiOperation({ summary: 'Add a message to a conversation' })
  @ApiParam({ name: 'id', description: 'Conversation ID' })
  async addMessage(
    @Param('id') conversationId: string,
    @Body() body: {
      role: MessageRole;
      content: string;
      name?: string;
      tool_calls?: any[];
      tool_call_id?: string;
      metadata?: Record<string, any>;
    },
  ) {
    return this.llmService.addMessage(conversationId, body);
  }

  @Post('chat/completions')
  @ApiOperation({ summary: 'Chat completion (creates conversation if needed)' })
  @ApiResponse({ status: 200, description: 'Chat completion response' })
  async chatCompletion(@Body() request: __decoratedTypes1.ChatCompletionRequest) {
    if (!request.organization_id) throw new BadRequestException('organization_id is required');
    if (!request.user_id) throw new BadRequestException('user_id is required');
    if (!request.messages || request.messages.length === 0) throw new BadRequestException('messages are required');
    return this.llmService.chatCompletion(request);
  }

  @Post('chat/completions/stream')
  @ApiOperation({ summary: 'Streaming chat completion' })
  async streamChatCompletion(@Body() request: __decoratedTypes1.ChatCompletionRequest) {
    if (!request.organization_id) throw new BadRequestException('organization_id is required');
    if (!request.user_id) throw new BadRequestException('user_id is required');
    if (!request.messages || request.messages.length === 0) throw new BadRequestException('messages are required');

    // For streaming, we'd return a stream - simplified here
    const result = await this.llmService.chatCompletion(request);
    return result;
  }

  @Get('conversations')
  @ApiOperation({ summary: 'List conversations' })
  @ApiQuery({ name: 'organization_id', required: true })
  @ApiQuery({ name: 'user_id', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async listConversations(
    @Query('organization_id') organizationId: string,
    @Query('user_id') userId: string,
    @Query('page') page: number = 1,
    @Query('limit') limit: number = 20,
  ) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.llmService.listConversations(organizationId, userId, page, limit);
  }

  @Get('conversations/:id')
  @ApiOperation({ summary: 'Get conversation with messages' })
  @ApiParam({ name: 'id', description: 'Conversation ID' })
  @ApiQuery({ name: 'organization_id', required: true })
  async getConversation(
    @Param('id') conversationId: string,
    @Query('organization_id') organizationId: string,
  ) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.llmService.getConversation(organizationId, conversationId);
  }

  @Delete('conversations/:id')
  @ApiOperation({ summary: 'Delete a conversation' })
  @ApiParam({ name: 'id', description: 'Conversation ID' })
  @ApiQuery({ name: 'organization_id', required: true })
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteConversation(
    @Param('id') conversationId: string,
    @Query('organization_id') organizationId: string,
  ) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    await this.llmService.deleteConversation(organizationId, conversationId);
  }

  @Get('conversations/stats')
  @ApiOperation({ summary: 'Get LLM usage statistics' })
  @ApiQuery({ name: 'organization_id', required: true })
  @ApiQuery({ name: 'from', required: false })
  @ApiQuery({ name: 'to', required: false })
  async getUsageStats(
    @Query('organization_id') organizationId: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.llmService.getUsageStats(organizationId, from ? new Date(from) : undefined, to ? new Date(to) : undefined);
  }

  // ============================================================
  // RAG
  // ============================================================

  @Post('rag/collections')
  @ApiOperation({ summary: 'Create a RAG collection' })
  @ApiResponse({ status: 201, description: 'Collection created' })
  async createCollection(@Body() config: __decoratedTypes2.RAGCollectionConfig) {
    if (!config.organization_id) throw new BadRequestException('organization_id is required');
    if (!config.name) throw new BadRequestException('name is required');
    return this.collectionRagService.createCollection(config);
  }

  @Get('rag/collections')
  @ApiOperation({ summary: 'List RAG collections' })
  @ApiQuery({ name: 'organization_id', required: true })
  async listCollections(@Query('organization_id') organizationId: string) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.collectionRagService.listCollections(organizationId);
  }

  @Get('rag/collections/:name')
  @ApiOperation({ summary: 'Get RAG collection' })
  @ApiParam({ name: 'name', description: 'Collection name' })
  @ApiQuery({ name: 'organization_id', required: true })
  async getCollection(
    @Param('name') collectionName: string,
    @Query('organization_id') organizationId: string,
  ) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.collectionRagService.getCollection(organizationId, collectionName);
  }

  @Delete('rag/collections/:name')
  @ApiOperation({ summary: 'Delete RAG collection' })
  @ApiParam({ name: 'name', description: 'Collection name' })
  @ApiQuery({ name: 'organization_id', required: true })
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteCollection(
    @Param('name') collectionName: string,
    @Query('organization_id') organizationId: string,
  ) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    await this.collectionRagService.deleteCollection(organizationId, collectionName);
  }

  @Post('rag/ingest')
  @ApiOperation({ summary: 'Ingest document into RAG collection' })
  @ApiResponse({ status: 201, description: 'Document ingested' })
  async ingestDocument(@Body() request: __decoratedTypes2.RAGIngestionRequest) {
    if (!request.organization_id) throw new BadRequestException('organization_id is required');
    if (!request.collection_name) throw new BadRequestException('collection_name is required');
    if (!request.content) throw new BadRequestException('content is required');
    return this.collectionRagService.ingestDocument(request);
  }

  @Post('rag/search')
  @ApiOperation({ summary: 'Search RAG collection' })
  @ApiResponse({ status: 200, description: 'Search results' })
  async searchRag(@Body() request: __decoratedTypes2.RAGSearchRequest): Promise<RAGSearchResult[]> {
    if (!request.organization_id) throw new BadRequestException('organization_id is required');
    if (!request.collection_name) throw new BadRequestException('collection_name is required');
    if (!request.query) throw new BadRequestException('query is required');
    return this.collectionRagService.search(request);
  }

  @Post('rag/generate')
  @ApiOperation({ summary: 'Generate answer using RAG' })
  @ApiResponse({ status: 200, description: 'Generated answer with citations' })
  async generateAnswer(
    @Body() body: {
      organization_id: string;
      collection_name: string;
      query: string;
      top_k?: number;
      threshold?: number;
      temperature?: number;
      max_tokens?: number;
      system_prompt?: string;
      include_citations?: boolean;
    },
  ): Promise<{ answer: string; citations: Array<{ chunk_id: string; content: string; score: number }>; usage: { prompt_tokens: number; completion_tokens: number; total_tokens: number } }> {
    if (!body.organization_id) throw new BadRequestException('organization_id is required');
    if (!body.collection_name) throw new BadRequestException('collection_name is required');
    if (!body.query) throw new BadRequestException('query is required');
    return this.collectionRagService.generateAnswer(
      body.organization_id,
      body.collection_name,
      body.query,
      body,
    );
  }

  @Post('rag/hybrid-search')
  @ApiOperation({ summary: 'Hybrid search (semantic + keyword)' })
  @ApiResponse({ status: 200, description: 'Search results' })
  async hybridSearch(
    @Body() body: {
      organization_id: string;
      collection_name: string;
      query: string;
      top_k?: number;
      semantic_weight?: number;
      keyword_weight?: number;
      filters?: Record<string, any>;
    },
  ): Promise<RAGSearchResult[]> {
    if (!body.organization_id) throw new BadRequestException('organization_id is required');
    if (!body.collection_name) throw new BadRequestException('collection_name is required');
    if (!body.query) throw new BadRequestException('query is required');
    return this.collectionRagService.hybridSearch(body.organization_id, body.collection_name, body.query, body);
  }

  @Get('rag/collections/:name/stats')
  @ApiOperation({ summary: 'Get RAG collection statistics' })
  @ApiParam({ name: 'name', description: 'Collection name' })
  @ApiQuery({ name: 'organization_id', required: true })
  async getCollectionStats(
    @Param('name') collectionName: string,
    @Query('organization_id') organizationId: string,
  ) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.collectionRagService.getCollectionStats(organizationId, collectionName);
  }

  @Post('rag/collections/:name/reindex')
  @ApiOperation({ summary: 'Reindex RAG collection' })
  @ApiParam({ name: 'name', description: 'Collection name' })
  @ApiQuery({ name: 'organization_id', required: true })
  async reindexCollection(
    @Param('name') collectionName: string,
    @Query('organization_id') organizationId: string,
  ) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.collectionRagService.reindexCollection(organizationId, collectionName);
  }

  // ============================================================
  // AI Agents
  // ============================================================

  @Post('agents')
  @ApiOperation({ summary: 'Create an AI agent' })
  @ApiResponse({ status: 201, description: 'Agent created' })
  async createAgent(
    @Body() body: {
      organization_id: string;
      created_by: string;
      name: string;
      description?: string;
      type: AgentType;
      system_prompt?: any;
      tools?: any[];
      tool_config?: any;
      provider?: string;
      model?: string;
      temperature?: number;
      max_tokens?: number;
      top_p?: number;
      max_iterations?: number;
      max_tool_calls?: number;
      enable_memory?: boolean;
      memory_window?: number;
      memory_config?: any;
      guardrails?: any;
      examples?: any[];
      is_template?: boolean;
      is_public?: boolean;
      from_template?: AgentType;
    },
  ) {
    if (!body.organization_id) throw new BadRequestException('organization_id is required');
    if (!body.created_by) throw new BadRequestException('created_by is required');
    if (!body.name) throw new BadRequestException('name is required');
    if (!body.type) throw new BadRequestException('type is required');
    return this.agentService.createAgent(body.organization_id, body.created_by, body);
  }

  @Get('agents')
  @ApiOperation({ summary: 'List AI agents' })
  @ApiQuery({ name: 'organization_id', required: true })
  @ApiQuery({ name: 'type', required: false, enum: AgentType })
  @ApiQuery({ name: 'status', required: false, enum: AgentStatus })
  @ApiQuery({ name: 'is_template', required: false, type: Boolean })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async listAgents(
    @Query('organization_id') organizationId: string,
    @Query('type') type?: AgentType,
    @Query('status') status?: AgentStatus,
    @Query('is_template') isTemplate?: boolean,
    @Query('page') page: number = 1,
    @Query('limit') limit: number = 20,
  ) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.agentService.listAgents(organizationId, { type, status, is_template: isTemplate, page, limit });
  }

  @Get('agent-executions')
  @ApiOperation({ summary: 'List AI agent executions for the current organization' })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async listOrganizationAgentExecutions(
    @CurrentOrganization() organizationId: string,
    @Query('page') page = 1,
    @Query('limit') limit = 100,
  ) {
    if (!organizationId) throw new BadRequestException('Organization context is required');
    const safePage = Math.max(1, Number(page) || 1);
    const safeLimit = Math.min(100, Math.max(1, Number(limit) || 100));
    const offset = (safePage - 1) * safeLimit;
    const [rows, countRows] = await Promise.all([
      this.dataSource.query(
        `SELECT e.*, a.name AS agent_name
         FROM llm_agent_executions e
         LEFT JOIN llm_agents a ON a.id = e.agent_id
         WHERE e.organization_id = $1
         ORDER BY e.created_at DESC
         LIMIT $2 OFFSET $3`,
        [organizationId, safeLimit, offset],
      ),
      this.dataSource.query(
        `SELECT COUNT(*)::int AS total FROM llm_agent_executions WHERE organization_id = $1`,
        [organizationId],
      ),
    ]);
    return {
      items: rows.map((execution: any) => {
        const startedAt = execution.started_at ? new Date(execution.started_at).getTime() : null;
        const completedAt = execution.completed_at ? new Date(execution.completed_at).getTime() : null;
        const steps = Array.isArray(execution.steps) ? execution.steps : [];
        const totalTokens = Number(execution.tokens_used) || 0;
        return {
          id: execution.id,
          agent_id: execution.agent_id,
          agent_name: execution.agent_name || 'Agent',
          status: execution.status,
          input: JSON.stringify(execution.input || {}),
          output: execution.output ? JSON.stringify(execution.output) : undefined,
          steps: steps.map((step: any, index: number) => ({
            step: index + 1,
            type: step.type || 'action',
            content: step.name || step.error || step.status || 'Execution step',
            timestamp: step.started_at || execution.created_at,
          })),
          tokens_used: { prompt: 0, completion: 0, total: totalTokens },
          execution_time_ms: startedAt !== null && completedAt !== null ? Math.max(0, completedAt - startedAt) : 0,
          error_message: execution.error || undefined,
          created_at: execution.created_at,
        };
      }),
      total: Number(countRows[0]?.total) || 0,
      page: safePage,
      limit: safeLimit,
    };
  }

  @Get('agents/templates')
  @ApiOperation({ summary: 'Get built-in agent templates' })
  async getAgentTemplates() {
    return this.agentService.getAgentTemplates();
  }

  @Get('agents/enhanced')
  @ApiOperation({ summary: 'List enhanced AI agents' })
  @ApiQuery({ name: 'organization_id', required: true })
  @ApiQuery({ name: 'status', required: false, enum: NewAgentStatus })
  @ApiQuery({ name: 'type', required: false, enum: NewAgentType })
  async listEnhancedAgents(
    @Query('organization_id') organizationId: string,
    @Query('status') status?: NewAgentStatus,
    @Query('type') type?: NewAgentType,
  ) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.agentExecutionService.listAgents(organizationId, status, type);
  }

  @Get('agents/:id')
  @ApiOperation({ summary: 'Get AI agent' })
  @ApiParam({ name: 'id', description: 'Agent ID' })
  @ApiQuery({ name: 'organization_id', required: true })
  async getAgent(
    @Param('id') agentId: string,
    @Query('organization_id') organizationId: string,
  ) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.agentService.getAgent(organizationId, agentId);
  }

  @Put('agents/:id')
  @ApiOperation({ summary: 'Update AI agent' })
  @ApiParam({ name: 'id', description: 'Agent ID' })
  @ApiQuery({ name: 'organization_id', required: true })
  @ApiQuery({ name: 'updated_by', required: true })
  async updateAgent(
    @Param('id') agentId: string,
    @Query('organization_id') organizationId: string,
    @Query('updated_by') updatedBy: string,
    @Body() data: any,
  ) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    if (!updatedBy) throw new BadRequestException('updated_by is required');
    return this.agentService.updateAgent(organizationId, agentId, data, updatedBy);
  }

  @Delete('agents/:id')
  @ApiOperation({ summary: 'Delete AI agent' })
  @ApiParam({ name: 'id', description: 'Agent ID' })
  @ApiQuery({ name: 'organization_id', required: true })
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteAgent(
    @Param('id') agentId: string,
    @Query('organization_id') organizationId: string,
  ) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    await this.agentService.deleteAgent(organizationId, agentId);
  }

  @Post('agents/:id/execute')
  @ApiOperation({ summary: 'Execute AI agent' })
  @ApiParam({ name: 'id', description: 'Agent ID' })
  @ApiResponse({ status: 200, description: 'Agent execution result' })
  async executeAgent(
    @Param('id') agentId: string,
    @Body() body: __decoratedTypes3.AgentExecutionRequest,
  ) {
    if (!body.organization_id) throw new BadRequestException('organization_id is required');
    if (!body.user_id) throw new BadRequestException('user_id is required');
    if (!body.input) throw new BadRequestException('input is required');
    body.agent_id = agentId;
    return this.agentService.executeAgent(body);
  }

  @Post('agents/:id/duplicate')
  @ApiOperation({ summary: 'Duplicate AI agent' })
  @ApiParam({ name: 'id', description: 'Agent ID' })
  @ApiQuery({ name: 'organization_id', required: true })
  @ApiQuery({ name: 'new_name', required: true })
  @ApiQuery({ name: 'created_by', required: true })
  async duplicateAgent(
    @Param('id') agentId: string,
    @Query('organization_id') organizationId: string,
    @Query('new_name') newName: string,
    @Query('created_by') createdBy: string,
  ) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    if (!newName) throw new BadRequestException('new_name is required');
    if (!createdBy) throw new BadRequestException('created_by is required');
    return this.agentService.duplicateAgent(organizationId, agentId, newName, createdBy);
  }

  @Get('agents/:id/stats')
  @ApiOperation({ summary: 'Get agent statistics' })
  @ApiParam({ name: 'id', description: 'Agent ID' })
  @ApiQuery({ name: 'organization_id', required: true })
  async getAgentStats(
    @Param('id') agentId: string,
    @Query('organization_id') organizationId: string,
  ) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.agentService.getAgentStats(organizationId, agentId);
  }

  // ============================================================
  // Fine-tuning
  // ============================================================

  @Post('fine-tunes')
  @ApiOperation({ summary: 'Create a fine-tuning job' })
  @ApiResponse({ status: 201, description: 'Fine-tuning job created' })
  async createFineTune(
    @Body() body: __decoratedTypes4.FineTuneRequest,
    @CurrentOrganization() organizationId: string,
    @CurrentUser() user: User,
  ) {
    if (!organizationId) throw new BadRequestException('Organization context is required');
    if (!user?.id) throw new BadRequestException('User context is required');
    if (!body || typeof body !== 'object') throw new BadRequestException('Fine-tune request body is required');
    if (!body.name) throw new BadRequestException('name is required');
    if (!body.provider) throw new BadRequestException('provider is required');
    if (!body.base_model) throw new BadRequestException('base_model is required');
    if (!body.training_data?.file_id) throw new BadRequestException('training_data.file_id is required');
    return this.fineTuneService.createFineTune(organizationId, user.id, {
      ...body,
      organization_id: organizationId,
      created_by: user.id,
    });
  }

  @Get('fine-tunes')
  @ApiOperation({ summary: 'List fine-tuning jobs' })
  @ApiQuery({ name: 'status', required: false, enum: FineTuneStatus })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async listFineTunes(
    @CurrentOrganization() organizationId: string,
    @Query('status') status?: FineTuneStatus,
    @Query('page') page: number = 1,
    @Query('limit') limit: number = 20,
  ) {
    if (!organizationId) throw new BadRequestException('Organization context is required');
    return this.fineTuneService.listFineTunes(organizationId, { status, page, limit });
  }

  @Get('fine-tunes/:id')
  @ApiOperation({ summary: 'Get fine-tuning job' })
  @ApiParam({ name: 'id', description: 'Fine-tune ID' })
  async getFineTune(
    @Param('id') fineTuneId: string,
    @CurrentOrganization() organizationId: string,
  ) {
    if (!organizationId) throw new BadRequestException('Organization context is required');
    return this.fineTuneService.getFineTune(organizationId, fineTuneId);
  }

  @Post('fine-tunes/:id/cancel')
  @ApiOperation({ summary: 'Cancel fine-tuning job' })
  @ApiParam({ name: 'id', description: 'Fine-tune ID' })
  async cancelFineTune(
    @Param('id') fineTuneId: string,
    @CurrentOrganization() organizationId: string,
  ) {
    if (!organizationId) throw new BadRequestException('Organization context is required');
    return this.fineTuneService.cancelFineTune(organizationId, fineTuneId);
  }

  @Get('fine-tunes/:id/events')
  @ApiOperation({ summary: 'Get fine-tuning events' })
  @ApiParam({ name: 'id', description: 'Fine-tune ID' })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async getFineTuneEvents(
    @Param('id') fineTuneId: string,
    @CurrentOrganization() organizationId: string,
    @Query('page') page: number = 1,
    @Query('limit') limit: number = 50,
  ) {
    if (!organizationId) throw new BadRequestException('Organization context is required');
    return this.fineTuneService.getFineTuneEvents(organizationId, fineTuneId, page, limit);
  }

  @Get('fine-tunes/:id/metrics')
  @ApiOperation({ summary: 'Get fine-tuning metrics' })
  @ApiParam({ name: 'id', description: 'Fine-tune ID' })
  async getFineTuneMetrics(
    @Param('id') fineTuneId: string,
    @CurrentOrganization() organizationId: string,
  ) {
    if (!organizationId) throw new BadRequestException('Organization context is required');
    return this.fineTuneService.getFineTuneMetrics(organizationId, fineTuneId);
  }

  @Post('fine-tunes/estimate-cost')
  @ApiOperation({ summary: 'Estimate fine-tuning cost' })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        base_model: { type: 'string', enum: Object.values(BaseModel) },
        training_tokens: { type: 'number' },
        epochs: { type: 'number', default: 1 },
      },
      required: ['base_model', 'training_tokens'],
    },
  })
  async estimateFineTuneCost(
    @Body() body: { base_model: BaseModel; training_tokens: number; epochs?: number },
  ) {
    if (!body.base_model) throw new BadRequestException('base_model is required');
    if (!body.training_tokens) throw new BadRequestException('training_tokens is required');
    return this.fineTuneService.estimateCost(body.base_model, body.training_tokens, body.epochs);
  }

  @Post('fine-tunes/validate-data')
  @ApiOperation({ summary: 'Validate training data file' })
  @ApiQuery({ name: 'file_id', required: true })
  @ApiQuery({ name: 'format', required: false, enum: ['jsonl'] })
  async validateTrainingData(
    @Query('file_id') fileId: string,
    @Query('format') format = 'jsonl',
    @CurrentOrganization() organizationId: string,
  ) {
    if (!fileId) throw new BadRequestException('file_id is required');
    if (!organizationId) throw new BadRequestException('Organization context is required');
    return this.fineTuneService.validateTrainingData(organizationId, fileId, format);
  }

  // ============================================================
  // Prompt Templates
  // ============================================================

  @Post('prompt-templates')
  @ApiOperation({ summary: 'Create a prompt template' })
  @ApiResponse({ status: 201, description: 'Template created' })
  async createPromptTemplate(
    @Body() body: {
      organization_id: string;
      created_by: string;
      name: string;
      description?: string;
      category: PromptCategory;
      template: string;
      variables: any[];
      example_inputs?: any[];
      example_outputs?: string[];
      recommended_model?: string;
      recommended_temperature?: number;
      recommended_max_tokens?: number;
      metadata?: any;
      tags?: string[];
      is_public?: boolean;
    },
  ) {
    if (!body.organization_id) throw new BadRequestException('organization_id is required');
    if (!body.created_by) throw new BadRequestException('created_by is required');
    if (!body.name) throw new BadRequestException('name is required');
    if (!body.category) throw new BadRequestException('category is required');
    if (!body.template) throw new BadRequestException('template is required');
    if (!body.variables) throw new BadRequestException('variables is required');
    return this.promptTemplateService.createTemplate(body.organization_id, body.created_by, body);
  }

  @Get('prompt-templates')
  @ApiOperation({ summary: 'List prompt templates' })
  @ApiQuery({ name: 'organization_id', required: true })
  @ApiQuery({ name: 'category', required: false, enum: PromptCategory })
  @ApiQuery({ name: 'status', required: false, enum: PromptStatus })
  @ApiQuery({ name: 'is_system', required: false, type: Boolean })
  @ApiQuery({ name: 'tags', required: false, type: [String] })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async listPromptTemplates(
    @Query('organization_id') organizationId: string,
    @Query('category') category?: PromptCategory,
    @Query('status') status?: PromptStatus,
    @Query('is_system') isSystem?: boolean,
    @Query('tags') tags?: string[],
    @Query('page') page: number = 1,
    @Query('limit') limit: number = 20,
  ) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.promptTemplateService.listTemplates(organizationId, { category, status, is_system: isSystem, tags, page, limit });
  }

  @Get('prompt-templates/:id')
  @ApiOperation({ summary: 'Get prompt template' })
  @ApiParam({ name: 'id', description: 'Template ID' })
  @ApiQuery({ name: 'organization_id', required: true })
  async getPromptTemplate(
    @Param('id') templateId: string,
    @Query('organization_id') organizationId: string,
  ) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.promptTemplateService.getTemplate(organizationId, templateId);
  }

  @Put('prompt-templates/:id')
  @ApiOperation({ summary: 'Update prompt template' })
  @ApiParam({ name: 'id', description: 'Template ID' })
  @ApiQuery({ name: 'organization_id', required: true })
  @ApiQuery({ name: 'updated_by', required: true })
  async updatePromptTemplate(
    @Param('id') templateId: string,
    @Query('organization_id') organizationId: string,
    @Query('updated_by') updatedBy: string,
    @Body() data: any,
  ) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    if (!updatedBy) throw new BadRequestException('updated_by is required');
    return this.promptTemplateService.updateTemplate(organizationId, templateId, data, updatedBy);
  }

  @Delete('prompt-templates/:id')
  @ApiOperation({ summary: 'Delete prompt template' })
  @ApiParam({ name: 'id', description: 'Template ID' })
  @ApiQuery({ name: 'organization_id', required: true })
  @HttpCode(HttpStatus.NO_CONTENT)
  async deletePromptTemplate(
    @Param('id') templateId: string,
    @Query('organization_id') organizationId: string,
  ) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    await this.promptTemplateService.deleteTemplate(organizationId, templateId);
  }

  @Post('prompt-templates/render')
  @ApiOperation({ summary: 'Render prompt template with variables' })
  @ApiResponse({ status: 200, description: 'Rendered prompt' })
  async renderPromptTemplate(@Body() request: __decoratedTypes5.PromptTemplateRenderRequest) {
    if (!request.organization_id) throw new BadRequestException('organization_id is required');
    if (!request.template_id) throw new BadRequestException('template_id is required');
    if (!request.variables) throw new BadRequestException('variables is required');
    return this.promptTemplateService.renderTemplate(request);
  }

  @Post('prompt-templates/:id/publish')
  @ApiOperation({ summary: 'Publish prompt template' })
  @ApiParam({ name: 'id', description: 'Template ID' })
  @ApiQuery({ name: 'organization_id', required: true })
  async publishPromptTemplate(
    @Param('id') templateId: string,
    @Query('organization_id') organizationId: string,
  ) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.promptTemplateService.publishTemplate(organizationId, templateId);
  }

  @Post('prompt-templates/:id/rate')
  @ApiOperation({ summary: 'Rate prompt template' })
  @ApiParam({ name: 'id', description: 'Template ID' })
  @ApiQuery({ name: 'organization_id', required: true })
  @ApiQuery({ name: 'rating', required: true, type: Number })
  @ApiQuery({ name: 'user_id', required: true })
  async ratePromptTemplate(
    @Param('id') templateId: string,
    @Query('organization_id') organizationId: string,
    @Query('rating') rating: number,
    @Query('user_id') userId: string,
  ) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    if (!rating) throw new BadRequestException('rating is required');
    if (!userId) throw new BadRequestException('user_id is required');
    return this.promptTemplateService.rateTemplate(organizationId, templateId, rating, userId);
  }

  @Get('prompt-templates/stats')
  @ApiOperation({ summary: 'Get prompt template statistics' })
  @ApiQuery({ name: 'organization_id', required: true })
  async getPromptTemplateStats(@Query('organization_id') organizationId: string) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.promptTemplateService.getTemplateStats(organizationId);
  }

  // ============================================================
  // Model Evaluations
  // ============================================================

  @Post('evaluations')
  @ApiOperation({ summary: 'Create a model evaluation' })
  @ApiResponse({ status: 201, description: 'Evaluation created' })
  async createEvaluation(
    @Body() body: __decoratedTypes6.EvaluationRequest,
    @CurrentOrganization() organizationId: string,
    @CurrentUser() user: User,
  ) {
    if (!organizationId) throw new BadRequestException('Organization context is required');
    if (!user?.id) throw new BadRequestException('User context is required');
    if (!body || typeof body !== 'object') throw new BadRequestException('Evaluation request body is required');
    if (!body.name) throw new BadRequestException('name is required');
    if (!body.type) throw new BadRequestException('type is required');
    if (!body.model_id) throw new BadRequestException('model_id is required');
    if (!body.dataset?.file_id) throw new BadRequestException('dataset.file_id is required');
    if (!body.metrics || body.metrics.length === 0) throw new BadRequestException('metrics is required');
    return this.modelEvaluationService.createEvaluation(organizationId, user.id, {
      ...body,
      organization_id: organizationId,
      created_by: user.id,
    });
  }

  @Get('evaluations')
  @ApiOperation({ summary: 'List model evaluations' })
  @ApiQuery({ name: 'type', required: false, enum: EvaluationType })
  @ApiQuery({ name: 'status', required: false, enum: EvaluationStatus })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async listEvaluations(
    @CurrentOrganization() organizationId: string,
    @Query('type') type?: EvaluationType,
    @Query('status') status?: EvaluationStatus,
    @Query('page') page: number = 1,
    @Query('limit') limit: number = 20,
  ) {
    if (!organizationId) throw new BadRequestException('Organization context is required');
    return this.modelEvaluationService.listEvaluations(organizationId, { type, status, page, limit });
  }

  @Get('evaluations/:id')
  @ApiOperation({ summary: 'Get model evaluation' })
  @ApiParam({ name: 'id', description: 'Evaluation ID' })
  async getEvaluation(
    @Param('id') evaluationId: string,
    @CurrentOrganization() organizationId: string,
  ) {
    if (!organizationId) throw new BadRequestException('Organization context is required');
    return this.modelEvaluationService.getEvaluation(organizationId, evaluationId);
  }

  @Get('evaluations/:id/result')
  @ApiOperation({ summary: 'Get evaluation result' })
  @ApiParam({ name: 'id', description: 'Evaluation ID' })
  async getEvaluationResult(
    @Param('id') evaluationId: string,
    @CurrentOrganization() organizationId: string,
  ) {
    if (!organizationId) throw new BadRequestException('Organization context is required');
    return this.modelEvaluationService.getEvaluationResult(organizationId, evaluationId);
  }

  @Post('evaluations/:id/cancel')
  @ApiOperation({ summary: 'Cancel evaluation' })
  @ApiParam({ name: 'id', description: 'Evaluation ID' })
  async cancelEvaluation(
    @Param('id') evaluationId: string,
    @CurrentOrganization() organizationId: string,
  ) {
    if (!organizationId) throw new BadRequestException('Organization context is required');
    return this.modelEvaluationService.cancelEvaluation(organizationId, evaluationId);
  }

  @Post('evaluations/compare')
  @ApiOperation({ summary: 'Compare multiple evaluations' })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        evaluation_ids: { type: 'array', items: { type: 'string' } },
      },
      required: ['evaluation_ids'],
    },
  })
  async compareEvaluations(
    @CurrentOrganization() organizationId: string,
    @Body() body: { evaluation_ids: string[] },
  ) {
    if (!organizationId) throw new BadRequestException('Organization context is required');
    if (!Array.isArray(body?.evaluation_ids) || body.evaluation_ids.length < 2 || body.evaluation_ids.length > 100) {
      throw new BadRequestException('Provide between 2 and 100 evaluation_ids');
    }
    if (body.evaluation_ids.some(id => typeof id !== 'string' || id.length > 64)) {
      throw new BadRequestException('evaluation_ids must contain valid IDs');
    }
    return this.modelEvaluationService.compareEvaluations(organizationId, body.evaluation_ids);
  }

  @Get('evaluations/stats')
  @ApiOperation({ summary: 'Get evaluation statistics' })
  async getEvaluationStats(@CurrentOrganization() organizationId: string) {
    if (!organizationId) throw new BadRequestException('Organization context is required');
    return this.modelEvaluationService.getEvaluationStats(organizationId);
  }

  // ============================================================
  // Knowledge Base (RAG v2)
  // ============================================================

  @Post('knowledge-bases')
  @ApiOperation({ summary: 'Create a knowledge base' })
  @ApiResponse({ status: 201, description: 'Knowledge base created' })
  async createKnowledgeBase(
    @Body() body: {
      organization_id: string;
      name: string;
      description?: string;
      type?: KnowledgeBaseType;
      configuration?: Record<string, any>;
      metadata?: Record<string, any>;
    },
  ) {
    if (!body.organization_id) throw new BadRequestException('organization_id is required');
    if (!body.name) throw new BadRequestException('name is required');
    return this.ragService.createKnowledgeBase(body);
  }

  @Get('knowledge-bases')
  @ApiOperation({ summary: 'List knowledge bases' })
  @ApiQuery({ name: 'organization_id', required: true })
  @ApiQuery({ name: 'status', required: false, enum: KnowledgeBaseStatus })
  @ApiQuery({ name: 'type', required: false, enum: KnowledgeBaseType })
  async listKnowledgeBases(
    @Query('organization_id') organizationId: string,
    @Query('status') status?: KnowledgeBaseStatus,
    @Query('type') type?: KnowledgeBaseType,
  ) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.ragService.listKnowledgeBases(organizationId, status, type);
  }

  @Get('knowledge-bases/:id')
  @ApiOperation({ summary: 'Get knowledge base' })
  @ApiParam({ name: 'id', description: 'Knowledge base ID' })
  @ApiQuery({ name: 'organization_id', required: true })
  async getKnowledgeBase(
    @Param('id') id: string,
    @Query('organization_id') organizationId: string,
  ) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.ragService.getKnowledgeBase(organizationId, id);
  }

  @Put('knowledge-bases/:id')
  @ApiOperation({ summary: 'Update knowledge base' })
  @ApiParam({ name: 'id', description: 'Knowledge base ID' })
  @ApiQuery({ name: 'organization_id', required: true })
  async updateKnowledgeBase(
    @Param('id') id: string,
    @Query('organization_id') organizationId: string,
    @Body() dto: Partial<KnowledgeBaseEntity>,
  ) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.ragService.updateKnowledgeBase(organizationId, id, dto);
  }

  @Delete('knowledge-bases/:id')
  @ApiOperation({ summary: 'Delete knowledge base' })
  @ApiParam({ name: 'id', description: 'Knowledge base ID' })
  @ApiQuery({ name: 'organization_id', required: true })
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteKnowledgeBase(
    @Param('id') id: string,
    @Query('organization_id') organizationId: string,
  ) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.ragService.deleteKnowledgeBase(organizationId, id);
  }

  @Post('knowledge-bases/:id/documents')
  @ApiOperation({ summary: 'Add document to knowledge base' })
  @ApiParam({ name: 'id', description: 'Knowledge base ID' })
  @ApiQuery({ name: 'organization_id', required: true })
  async addDocument(
    @Param('id') knowledgeBaseId: string,
    @Query('organization_id') organizationId: string,
    @Body() body: {
      title: string;
      description?: string;
      source_type?: DocumentSourceType;
      source_url?: string;
      source_id?: string;
      file_name?: string;
      mime_type?: string;
      file_size?: number;
      content?: string;
      metadata?: Record<string, any>;
    },
  ) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    if (!body.title) throw new BadRequestException('title is required');
    return this.ragService.addDocument({
      knowledge_base_id: knowledgeBaseId,
      organization_id: organizationId,
      ...body,
    });
  }

  @Get('knowledge-bases/:id/documents')
  @ApiOperation({ summary: 'List documents in knowledge base' })
  @ApiParam({ name: 'id', description: 'Knowledge base ID' })
  @ApiQuery({ name: 'organization_id', required: true })
  @ApiQuery({ name: 'status', required: false, enum: DocumentProcessingStatus })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async listDocuments(
    @Param('id') knowledgeBaseId: string,
    @Query('organization_id') organizationId: string,
    @Query('status') status?: DocumentProcessingStatus,
    @Query('page') page: number = 1,
    @Query('limit') limit: number = 20,
  ) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.ragService.listDocuments(organizationId, knowledgeBaseId, status, page, limit);
  }

  @Delete('knowledge-bases/:id/documents/:documentId')
  @ApiOperation({ summary: 'Delete document from knowledge base' })
  @ApiParam({ name: 'id', description: 'Knowledge base ID' })
  @ApiParam({ name: 'documentId', description: 'Document ID' })
  @ApiQuery({ name: 'organization_id', required: true })
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteDocument(
    @Param('id') knowledgeBaseId: string,
    @Param('documentId') documentId: string,
    @Query('organization_id') organizationId: string,
  ) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.ragService.deleteDocument(organizationId, knowledgeBaseId, documentId);
  }

  @Get('knowledge-bases/:id/stats')
  @ApiOperation({ summary: 'Get knowledge base statistics' })
  @ApiParam({ name: 'id', description: 'Knowledge base ID' })
  @ApiQuery({ name: 'organization_id', required: true })
  async getKnowledgeBaseStats(
    @Param('id') knowledgeBaseId: string,
    @Query('organization_id') organizationId: string,
  ) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.ragService.getKnowledgeBaseStats(organizationId, knowledgeBaseId);
  }

  @Post('rag/query')
  @ApiOperation({ summary: 'Query knowledge base with LLM' })
  @ApiResponse({ status: 200, description: 'Answer with sources' })
  async queryKnowledgeBase(
    @Body() body: {
      organization_id: string;
      query: string;
      knowledge_base_ids: string[];
      llm_model?: string;
      system_prompt?: string;
    },
  ) {
    if (!body.organization_id) throw new BadRequestException('organization_id is required');
    if (!body.query) throw new BadRequestException('query is required');
    if (!body.knowledge_base_ids || body.knowledge_base_ids.length === 0) {
      throw new BadRequestException('knowledge_base_ids is required');
    }
    return this.ragService.queryWithContext(
      body.organization_id,
      body.query,
      body.knowledge_base_ids,
      body.llm_model,
      body.system_prompt,
    );
  }

  // ============================================================
  // Natural Language Query (NLQ)
  // ============================================================

  @Post('nlq/query')
  @ApiOperation({ summary: 'Execute natural language query' })
  @ApiResponse({ status: 200, description: 'Query results with SQL and explanation' })
  async executeNLQ(
    @Body() body: {
      organization_id: string;
      query: string;
      context?: Record<string, any>;
      knowledge_base_ids?: string[];
      max_results?: number;
    },
  ) {
    if (!body.organization_id) throw new BadRequestException('organization_id is required');
    if (!body.query) throw new BadRequestException('query is required');
    return this.nlqService.processQuery(body);
  }

  @Get('nlq/suggestions')
  @ApiOperation({ summary: 'Get suggested NLQ queries' })
  @ApiQuery({ name: 'organization_id', required: true })
  async getNLQSuggestions(@Query('organization_id') organizationId: string) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.nlqService.getSuggestedQueries(organizationId);
  }

  // ============================================================
  // Predictive Analytics
  // ============================================================

  @Post('predictive/demand-forecast')
  @ApiOperation({ summary: 'Generate demand forecast for a product' })
  @ApiResponse({ status: 200, description: 'Demand forecast' })
  async forecastDemand(
    @Body() body: {
      organization_id: string;
      product_id: string;
      horizon_days?: number;
      include_seasonality?: boolean;
    },
  ) {
    if (!body.organization_id) throw new BadRequestException('organization_id is required');
    if (!body.product_id) throw new BadRequestException('product_id is required');
    return this.predictiveService.forecastDemand(
      body.product_id,
      body.organization_id,
      body.horizon_days || 90,
      body.include_seasonality !== false,
    );
  }

  @Post('predictive/demand-forecast/batch')
  @ApiOperation({ summary: 'Generate demand forecasts for multiple products' })
  @ApiResponse({ status: 200, description: 'Demand forecasts' })
  async batchForecastDemand(
    @Body() body: {
      organization_id: string;
      product_ids: string[];
      horizon_days?: number;
    },
  ) {
    if (!body.organization_id) throw new BadRequestException('organization_id is required');
    if (!body.product_ids || body.product_ids.length === 0) throw new BadRequestException('product_ids is required');
    return this.predictiveService.batchForecastDemand(
      body.organization_id,
      body.product_ids,
      body.horizon_days || 90,
    );
  }

  @Post('predictive/price-trends')
  @ApiOperation({ summary: 'Analyze price trends' })
  @ApiResponse({ status: 200, description: 'Price trend analysis' })
  async analyzePriceTrends(
    @Body() body: {
      organization_id: string;
      product_ids?: string[];
      category_id?: string;
    },
  ) {
    if (!body.organization_id) throw new BadRequestException('organization_id is required');
    return this.predictiveService.analyzePriceTrends(
      body.organization_id,
      body.product_ids,
      body.category_id,
    );
  }

  @Post('predictive/supplier-risk')
  @ApiOperation({ summary: 'Assess supplier risk' })
  @ApiResponse({ status: 200, description: 'Supplier risk assessment' })
  async assessSupplierRisk(
    @Body() body: {
      organization_id: string;
      supplier_id: string;
    },
  ) {
    if (!body.organization_id) throw new BadRequestException('organization_id is required');
    if (!body.supplier_id) throw new BadRequestException('supplier_id is required');
    return this.predictiveService.assessSupplierRisk(body.organization_id, body.supplier_id);
  }

  @Post('predictive/supplier-risk/batch')
  @ApiOperation({ summary: 'Assess multiple suppliers risk' })
  @ApiResponse({ status: 200, description: 'Supplier risk assessments' })
  async batchAssessSupplierRisk(
    @Body() body: {
      organization_id: string;
      supplier_ids: string[];
    },
  ) {
    if (!body.organization_id) throw new BadRequestException('organization_id is required');
    if (!body.supplier_ids || body.supplier_ids.length === 0) throw new BadRequestException('supplier_ids is required');
    return this.predictiveService.batchAssessSupplierRisk(body.organization_id, body.supplier_ids);
  }

  @Post('predictive/inventory-optimization')
  @ApiOperation({ summary: 'Optimize inventory levels' })
  @ApiResponse({ status: 200, description: 'Inventory optimization recommendations' })
  async optimizeInventory(
    @Body() body: {
      organization_id: string;
      warehouse_id?: string;
    },
  ) {
    if (!body.organization_id) throw new BadRequestException('organization_id is required');
    return this.predictiveService.optimizeInventory(body.organization_id, body.warehouse_id);
  }

  // ============================================================
  // Cost Optimization
  // ============================================================

  @Post('cost-optimization/spend-analysis')
  @ApiOperation({ summary: 'Analyze spend patterns' })
  @ApiResponse({ status: 200, description: 'Spend analysis with savings opportunities' })
  async analyzeSpend(
    @Body() body: {
      organization_id: string;
      start_date: string;
      end_date: string;
    },
  ) {
    if (!body.organization_id) throw new BadRequestException('organization_id is required');
    if (!body.start_date) throw new BadRequestException('start_date is required');
    if (!body.end_date) throw new BadRequestException('end_date is required');
    return this.costOptimizationService.analyzeSpend(
      body.organization_id,
      new Date(body.start_date),
      new Date(body.end_date),
    );
  }

  @Post('cost-optimization/volume-discounts')
  @ApiOperation({ summary: 'Find volume discount opportunities' })
  @ApiResponse({ status: 200, description: 'Volume discount opportunities' })
  async findVolumeDiscounts(
    @Body() body: {
      organization_id: string;
      start_date: string;
      end_date: string;
    },
  ) {
    if (!body.organization_id) throw new BadRequestException('organization_id is required');
    return this.costOptimizationService.findVolumeDiscountOpportunities(
      body.organization_id,
      new Date(body.start_date),
      new Date(body.end_date),
    );
  }

  @Post('cost-optimization/substitution')
  @ApiOperation({ summary: 'Find product substitution opportunities' })
  @ApiResponse({ status: 200, description: 'Substitution opportunities' })
  async findSubstitutionOpportunities(
    @Body() body: {
      organization_id: string;
    },
  ) {
    if (!body.organization_id) throw new BadRequestException('organization_id is required');
    return this.costOptimizationService.findSubstitutionOpportunities(body.organization_id);
  }

  @Post('cost-optimization/substitution/:productId')
  @ApiOperation({ summary: 'Get detailed substitution analysis for a product' })
  @ApiParam({ name: 'productId', description: 'Product ID' })
  @ApiQuery({ name: 'organization_id', required: true })
  async getSubstitutionAnalysis(
    @Param('productId') productId: string,
    @Query('organization_id') organizationId: string,
  ) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.costOptimizationService.getDetailedSubstitutionAnalysis(organizationId, productId);
  }

  @Post('cost-optimization/payment-terms')
  @ApiOperation({ summary: 'Find payment terms optimization opportunities' })
  @ApiResponse({ status: 200, description: 'Payment terms opportunities' })
  async findPaymentTermsOpportunities(
    @Body() body: {
      organization_id: string;
    },
  ) {
    if (!body.organization_id) throw new BadRequestException('organization_id is required');
    return this.costOptimizationService.findPaymentTermsOpportunities(body.organization_id, []);
  }

  @Post('cost-optimization/spec-optimization/:productId')
  @ApiOperation({ summary: 'Optimize product specifications for cost' })
  @ApiParam({ name: 'productId', description: 'Product ID' })
  @ApiQuery({ name: 'organization_id', required: true })
  async optimizeSpecifications(
    @Param('productId') productId: string,
    @Query('organization_id') organizationId: string,
  ) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.costOptimizationService.optimizeSpecifications(organizationId, productId);
  }

  // ============================================================
  // Document Intelligence
  // ============================================================

  @Post('document-intelligence/classify')
  @ApiOperation({ summary: 'Classify document type' })
  @ApiResponse({ status: 200, description: 'Document classification' })
  async classifyDocument(
    @Body() body: {
      organization_id: string;
      content: string;
      file_name?: string;
    },
  ) {
    if (!body.organization_id) throw new BadRequestException('organization_id is required');
    if (!body.content) throw new BadRequestException('content is required');
    return this.documentIntelligenceService.classifyDocument(
      body.organization_id,
      body.content,
      body.file_name,
    );
  }

  @Post('document-intelligence/quote/:quoteId')
  @ApiOperation({ summary: 'Analyze quote document' })
  @ApiParam({ name: 'quoteId', description: 'Quote ID' })
  @ApiQuery({ name: 'organization_id', required: true })
  async analyzeQuote(
    @Param('quoteId') quoteId: string,
    @Query('organization_id') organizationId: string,
  ) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.documentIntelligenceService.analyzeQuote(organizationId, quoteId);
  }

  @Post('document-intelligence/quotes/compare')
  @ApiOperation({ summary: 'Compare multiple quotes' })
  @ApiResponse({ status: 200, description: 'Quote comparison with recommendation' })
  async compareQuotes(
    @Body() body: {
      organization_id: string;
      quote_request_id: string;
    },
  ) {
    if (!body.organization_id) throw new BadRequestException('organization_id is required');
    if (!body.quote_request_id) throw new BadRequestException('quote_request_id is required');
    return this.documentIntelligenceService.compareQuotes(body.organization_id, body.quote_request_id);
  }

  @Post('document-intelligence/invoice/:documentId')
  @ApiOperation({ summary: 'Verify invoice with 3-way match' })
  @ApiParam({ name: 'documentId', description: 'Invoice document ID' })
  @ApiQuery({ name: 'organization_id', required: true })
  async verifyInvoice(
    @Param('documentId') documentId: string,
    @Query('organization_id') organizationId: string,
  ) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.documentIntelligenceService.verifyInvoice(organizationId, documentId);
  }

  @Post('document-intelligence/contract/:documentId')
  @ApiOperation({ summary: 'Analyze contract document' })
  @ApiParam({ name: 'documentId', description: 'Contract document ID' })
  @ApiQuery({ name: 'organization_id', required: true })
  async analyzeContract(
    @Param('documentId') documentId: string,
    @Query('organization_id') organizationId: string,
  ) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.documentIntelligenceService.analyzeContract(organizationId, documentId);
  }

  // ============================================================
  // Workflow Builder
  // ============================================================

  @Post('workflow/generate')
  @ApiOperation({ summary: 'Generate workflow from natural language' })
  @ApiResponse({ status: 200, description: 'Generated workflow template' })
  async generateWorkflow(
    @Body() body: {
      organization_id: string;
      process_name: string;
      description: string;
      trigger_type: 'manual' | 'scheduled' | 'event' | 'webhook';
      trigger_config?: Record<string, any>;
      category?: WorkflowCategory;
      requirements?: string[];
      constraints?: string[];
      integrations?: string[];
    },
  ) {
    if (!body.organization_id) throw new BadRequestException('organization_id is required');
    if (!body.process_name) throw new BadRequestException('process_name is required');
    if (!body.description) throw new BadRequestException('description is required');
    if (!body.trigger_type) throw new BadRequestException('trigger_type is required');
    return this.workflowBuilderService.generateWorkflow(body.organization_id, body);
  }

  @Post('workflow/deploy')
  @ApiOperation({ summary: 'Deploy generated workflow as agent' })
  @ApiResponse({ status: 200, description: 'Deployed agent' })
  async deployWorkflow(
    @Body() body: {
      organization_id: string;
      generated_workflow: any;
    },
    @Query('actor_id') actorId: string,
  ) {
    if (!body.organization_id) throw new BadRequestException('organization_id is required');
    if (!body.generated_workflow) throw new BadRequestException('generated_workflow is required');
    if (!actorId) throw new BadRequestException('actor_id is required');
    return this.workflowBuilderService.deployWorkflow(body.organization_id, body.generated_workflow, actorId);
  }

  @Get('workflow/templates')
  @ApiOperation({ summary: 'Get workflow templates' })
  @ApiQuery({ name: 'organization_id', required: true })
  @ApiQuery({ name: 'category', required: false, enum: WorkflowCategory })
  async getWorkflowTemplates(
    @Query('organization_id') organizationId: string,
    @Query('category') category?: WorkflowCategory,
  ) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.workflowBuilderService.getWorkflowTemplates(organizationId, category);
  }

  @Post('workflow/instances')
  @ApiOperation({ summary: 'Create workflow instance' })
  @ApiResponse({ status: 201, description: 'Workflow instance created' })
  async createWorkflowInstance(
    @Body() body: {
      organization_id: string;
      template_id: string;
      variables: Record<string, any>;
    },
    @Query('created_by') createdBy: string,
  ) {
    if (!body.organization_id) throw new BadRequestException('organization_id is required');
    if (!body.template_id) throw new BadRequestException('template_id is required');
    if (!body.variables) throw new BadRequestException('variables is required');
    if (!createdBy) throw new BadRequestException('created_by is required');
    return this.workflowBuilderService.createWorkflowInstance(
      body.organization_id,
      body.template_id,
      body.variables,
      createdBy,
    );
  }

  @Post('workflow/discover')
  @ApiOperation({ summary: 'Discover processes from activity logs' })
  @ApiResponse({ status: 200, description: 'Discovered processes' })
  async discoverProcesses(
    @Body() body: {
      organization_id: string;
      start_date: string;
      end_date: string;
      min_frequency?: number;
      event_types?: string[];
    },
  ) {
    if (!body.organization_id) throw new BadRequestException('organization_id is required');
    if (!body.start_date) throw new BadRequestException('start_date is required');
    if (!body.end_date) throw new BadRequestException('end_date is required');
    return this.workflowBuilderService.discoverProcesses(body.organization_id, {
      start_date: new Date(body.start_date),
      end_date: new Date(body.end_date),
      min_frequency: body.min_frequency,
      event_types: body.event_types,
    });
  }

  // ============================================================
  // AI Agents (Enhanced)
  // ============================================================

  @Post('agents/enhanced')
  @ApiOperation({ summary: 'Create enhanced AI agent' })
  @ApiResponse({ status: 201, description: 'Enhanced agent created' })
  async createEnhancedAgent(
    @Body() body: {
      organization_id: string;
      name: string;
      description?: string;
      type?: NewAgentType;
      trigger_type?: AgentTriggerType;
      trigger_config?: Record<string, any>;
      configuration?: Record<string, any>;
      capabilities?: Record<string, any>;
      goals?: Record<string, any>;
      constraints?: Record<string, any>;
      tools?: Record<string, any>;
      llm_model?: string;
      llm_provider?: string;
      llm_parameters?: Record<string, any>;
      system_prompt?: string;
      max_iterations?: number;
      timeout_seconds?: number;
      requires_approval?: boolean;
      approval_config?: Record<string, any>;
    },
    @Query('actor_id') actorId: string,
  ) {
    if (!body.organization_id) throw new BadRequestException('organization_id is required');
    if (!body.name) throw new BadRequestException('name is required');
    if (!actorId) throw new BadRequestException('actor_id is required');
    return this.agentExecutionService.createAgent(body, actorId);
  }

  @Post('agents/enhanced/:id/execute')
  @ApiOperation({ summary: 'Execute enhanced AI agent' })
  @ApiParam({ name: 'id', description: 'Agent ID' })
  @ApiResponse({ status: 200, description: 'Agent execution result' })
  async executeEnhancedAgent(
    @Param('id') agentId: string,
    @Body() body: {
      organization_id: string;
      triggered_by?: string;
      trigger_type?: string;
      trigger_data?: Record<string, any>;
      input?: Record<string, any>;
      requires_approval?: boolean;
    },
  ) {
    if (!body.organization_id) throw new BadRequestException('organization_id is required');
    return this.agentExecutionService.executeAgent({
      agent_id: agentId,
      organization_id: body.organization_id,
      triggered_by: body.triggered_by,
      trigger_type: body.trigger_type as any,
      trigger_data: body.trigger_data,
      input: body.input,
      requires_approval: body.requires_approval,
    });
  }

  @Post('agents/enhanced/:id/approve')
  @ApiOperation({ summary: 'Approve agent execution' })
  @ApiParam({ name: 'id', description: 'Execution ID' })
  @ApiQuery({ name: 'organization_id', required: true })
  @ApiQuery({ name: 'user_id', required: true })
  async approveAgentExecution(
    @Param('id') executionId: string,
    @Query('organization_id') organizationId: string,
    @Query('user_id') userId: string,
    @Body() body: { notes?: string },
  ) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    if (!userId) throw new BadRequestException('user_id is required');
    return this.agentExecutionService.approveExecution(organizationId, executionId, userId, body.notes);
  }

  @Post('agents/enhanced/:id/reject')
  @ApiOperation({ summary: 'Reject agent execution' })
  @ApiParam({ name: 'id', description: 'Execution ID' })
  @ApiQuery({ name: 'organization_id', required: true })
  @ApiQuery({ name: 'user_id', required: true })
  async rejectAgentExecution(
    @Param('id') executionId: string,
    @Query('organization_id') organizationId: string,
    @Query('user_id') userId: string,
    @Body() body: { notes?: string },
  ) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    if (!userId) throw new BadRequestException('user_id is required');
    return this.agentExecutionService.rejectExecution(organizationId, executionId, userId, body.notes);
  }

  // ============================================================
  // AutoML
  // ============================================================

  @Get('automl/datasets')
  @ApiOperation({ summary: 'List organization datasets available to AutoML' })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async listAutoMLDatasets(
    @CurrentOrganization() organizationId: string,
    @Query('page') page = 1,
    @Query('limit') limit = 50,
  ) {
    if (!organizationId) throw new BadRequestException('Organization context is required');
    return this.autoMLService.listDatasets(organizationId, page, limit);
  }

  @Post('automl/experiments')
  @ApiOperation({ summary: 'Create AutoML experiment' })
  @ApiResponse({ status: 201, description: 'Experiment created' })
  async createAutoMLExperiment(
    @Body() request: __decoratedTypes7.CreateExperimentRequest,
    @CurrentOrganization() organizationId: string,
    @CurrentUser() user: User,
  ) {
    if (!organizationId) throw new BadRequestException('Organization context is required');
    if (!user?.id) throw new BadRequestException('User context is required');
    return this.autoMLService.createExperiment(organizationId, user.id, request);
  }

  @Post('automl/experiments/:id/start')
  @ApiOperation({ summary: 'Start AutoML experiment' })
  @ApiParam({ name: 'id', description: 'Experiment ID' })
  async startAutoMLExperiment(
    @Param('id') experimentId: string,
    @CurrentOrganization() organizationId: string,
    @CurrentUser() user: User,
  ) {
    if (!organizationId) throw new BadRequestException('Organization context is required');
    if (!user?.id) throw new BadRequestException('User context is required');
    return this.autoMLService.startExperiment(organizationId, experimentId, user.id);
  }

  @Get('automl/experiments')
  @ApiOperation({ summary: 'List AutoML experiments' })
  @ApiQuery({ name: 'status', required: false, enum: AutoMLStatus })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async listAutoMLExperiments(
    @CurrentOrganization() organizationId: string,
    @Query('status') status?: AutoMLStatus,
    @Query('page') page: number = 1,
    @Query('limit') limit: number = 20,
  ) {
    if (!organizationId) throw new BadRequestException('Organization context is required');
    return this.autoMLService.listExperiments(organizationId, status, page, limit);
  }

  @Get('automl/experiments/:id')
  @ApiOperation({ summary: 'Get AutoML experiment' })
  @ApiParam({ name: 'id', description: 'Experiment ID' })
  async getAutoMLExperiment(
    @Param('id') experimentId: string,
    @CurrentOrganization() organizationId: string,
  ) {
    if (!organizationId) throw new BadRequestException('Organization context is required');
    return this.autoMLService.getExperiment(organizationId, experimentId);
  }

  @Post('automl/datasets/profile')
  @ApiOperation({ summary: 'Profile dataset for AutoML' })
  @ApiResponse({ status: 200, description: 'Dataset profile' })
  async profileDataset(
    @Body() body: { dataset_id: string; target_column?: string },
    @CurrentOrganization() organizationId: string,
  ) {
    if (!organizationId) throw new BadRequestException('Organization context is required');
    if (!body.dataset_id) throw new BadRequestException('dataset_id is required');
    return this.autoMLService.profileDataset(organizationId, body.dataset_id, body.target_column);
  }

  @Post('automl/predict')
  @ApiOperation({ summary: 'Make predictions with AutoML model' })
  @ApiResponse({ status: 200, description: 'Predictions' })
  async autoMLPredict(
    @Body() body: AutoMLPredictionRequest,
    @CurrentOrganization() organizationId: string,
  ) {
    if (!organizationId) throw new BadRequestException('Organization context is required');
    return this.autoMLService.predict({ ...body, organization_id: organizationId });
  }

  @Post('automl/explain')
  @ApiOperation({ summary: 'Explain AutoML model' })
  @ApiResponse({ status: 200, description: 'Model explanation' })
  async autoMLExplain(
    @Body() body: { experiment_id: string; model_id?: string },
    @CurrentOrganization() organizationId: string,
  ) {
    if (!organizationId) throw new BadRequestException('Organization context is required');
    if (!body.experiment_id) throw new BadRequestException('experiment_id is required');
    return this.autoMLService.explainModel(body.experiment_id, body.model_id, organizationId);
  }

  // ============================================================
  // Causal Inference
  // ============================================================

  @Get('causal/analyses')
  @ApiOperation({ summary: 'List saved causal analyses for the current organization' })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async listCausalAnalyses(
    @CurrentOrganization() organizationId: string,
    @Query('page') page = 1,
    @Query('limit') limit = 50,
  ) {
    if (!organizationId) throw new BadRequestException('Organization context is required');
    return this.causalInferenceService.listAnalyses(organizationId, page, limit);
  }

  @Get('causal/analyses/:id')
  @ApiOperation({ summary: 'Get a saved causal analysis' })
  async getCausalAnalysis(
    @CurrentOrganization() organizationId: string,
    @Param('id') analysisId: string,
  ) {
    if (!organizationId) throw new BadRequestException('Organization context is required');
    return this.causalInferenceService.getAnalysis(organizationId, analysisId);
  }

  @Post('causal/analyze')
  @ApiOperation({ summary: 'Run causal analysis' })
  @ApiResponse({ status: 200, description: 'Causal effect estimation' })
  async runCausalAnalysis(
    @CurrentOrganization() organizationId: string,
    @Body() request: __decoratedTypes8.CausalAnalysisRequest,
  ) {
    if (!organizationId) throw new BadRequestException('Organization context is required');
    if (!request.dataset_id || !request.treatment_variable || !request.outcome_variable) {
      throw new BadRequestException('dataset_id, treatment_variable, and outcome_variable are required');
    }
    return this.causalInferenceService.runAndSaveAnalysis(organizationId, request);
  }

  @Post('causal/discover')
  @ApiOperation({ summary: 'Discover causal structure' })
  @ApiResponse({ status: 200, description: 'Causal graph' })
  async discoverCausalStructure(
    @CurrentOrganization() organizationId: string,
    @Body() body: { dataset_id: string; variables: string[]; method?: CausalMethod; significance_level?: number },
  ) {
    if (!organizationId) throw new BadRequestException('Organization context is required');
    if (!body.dataset_id) throw new BadRequestException('dataset_id is required');
    if (!body.variables || body.variables.length === 0) throw new BadRequestException('variables is required');
    return this.causalInferenceService.discoverCausalStructure(organizationId, body.dataset_id, body.variables, body.method, body.significance_level);
  }

  @Post('causal/mediation')
  @ApiOperation({ summary: 'Run mediation analysis' })
  @ApiResponse({ status: 200, description: 'Mediation analysis results' })
  async runMediationAnalysis(
    @CurrentOrganization() organizationId: string,
    @Body() body: { dataset_id: string; treatment: string; outcome: string; mediators: string[]; covariates: string[]; bootstrap_samples?: number },
  ) {
    if (!organizationId) throw new BadRequestException('Organization context is required');
    if (!body.dataset_id) throw new BadRequestException('dataset_id is required');
    if (!body.treatment) throw new BadRequestException('treatment is required');
    if (!body.outcome) throw new BadRequestException('outcome is required');
    if (!body.mediators || body.mediators.length === 0) throw new BadRequestException('mediators is required');
    return this.causalInferenceService.runMediationAnalysis(organizationId, body.dataset_id, body.treatment, body.outcome, body.mediators, body.covariates, body.bootstrap_samples);
  }

  @Post('causal/timeseries')
  @ApiOperation({ summary: 'Run time series causal analysis' })
  @ApiResponse({ status: 200, description: 'Time series causal analysis' })
  async runTimeSeriesCausalAnalysis(
    @CurrentOrganization() organizationId: string,
    @Body() body: { dataset_id: string; variables: string[]; max_lag?: number },
  ) {
    if (!organizationId) throw new BadRequestException('Organization context is required');
    if (!body.dataset_id) throw new BadRequestException('dataset_id is required');
    if (!body.variables || body.variables.length === 0) throw new BadRequestException('variables is required');
    return this.causalInferenceService.runTimeSeriesCausalAnalysis(organizationId, body.dataset_id, body.variables, body.max_lag);
  }

  @Post('causal/counterfactuals')
  @ApiOperation({ summary: 'Generate counterfactual predictions' })
  @ApiResponse({ status: 200, description: 'Counterfactual predictions' })
  async generateCounterfactuals(
    @CurrentOrganization() organizationId: string,
    @Body() body: { experiment_id: string; model_id: string; instances: Record<string, any>[]; treatment_variable: string; treatment_values: any[] },
  ) {
    if (!organizationId) throw new BadRequestException('Organization context is required');
    if (!body.experiment_id) throw new BadRequestException('experiment_id is required');
    if (!body.model_id) throw new BadRequestException('model_id is required');
    if (!body.instances || body.instances.length === 0) throw new BadRequestException('instances is required');
    if (!body.treatment_variable) throw new BadRequestException('treatment_variable is required');
    if (!body.treatment_values || body.treatment_values.length === 0) throw new BadRequestException('treatment_values is required');
    return this.causalInferenceService.generateCounterfactuals(organizationId, body.experiment_id, body.model_id, body.instances, body.treatment_variable, body.treatment_values);
  }

  // ============================================================
  // Graph Neural Networks
  // ============================================================

  @Post('gnn/graph/construct')
  @ApiOperation({ summary: 'Construct graph from data' })
  @ApiResponse({ status: 200, description: 'Graph data' })
  async constructGraph(
    @CurrentOrganization() organizationId: string,
    @Body() request: __decoratedTypes9.GraphConstructionRequest,
  ) {
    return this.graphNeuralNetworkService.constructSupplierNetwork(organizationId, { ...request, organization_id: organizationId });
  }

  @Post('gnn/train')
  @ApiOperation({ summary: 'Train GNN model' })
  @ApiResponse({ status: 200, description: 'Training result' })
  async trainGNN(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() user: User,
    @Body() body: { graph_data: any; config: GNNTrainingConfig },
  ) {
    if (!body.graph_data) throw new BadRequestException('graph_data is required');
    if (!body.config) throw new BadRequestException('config is required');
    return this.graphNeuralNetworkService.trainGNN(organizationId, body.graph_data, body.config, user.id);
  }

  @Post('gnn/inference')
  @ApiOperation({ summary: 'Run GNN inference' })
  @ApiResponse({ status: 200, description: 'Inference results' })
  async gnnInference(@Body() request: any) {
    return this.graphNeuralNetworkService.runInference(request);
  }

  @Post('gnn/network/analyze')
  @ApiOperation({ summary: 'Analyze supplier network' })
  @ApiResponse({ status: 200, description: 'Network analysis' })
  async analyzeNetwork(
    @CurrentOrganization() organizationId: string,
    @Body() body: { supplier_ids?: string[]; include_products?: boolean; include_geography?: boolean; time_window_days?: number },
  ) {
    return this.graphNeuralNetworkService.analyzeSupplierNetwork(organizationId, body);
  }

  @Post('gnn/risk/predict')
  @ApiOperation({ summary: 'Predict supplier risk using GNN' })
  @ApiResponse({ status: 200, description: 'Supplier risk predictions' })
  async predictSupplierRiskGNN(
    @CurrentOrganization() organizationId: string,
    @Body() request: __decoratedTypes9.SupplierRiskGNNRequest,
  ) {
    return this.graphNeuralNetworkService.predictSupplierRiskGNN(organizationId, { ...request, organization_id: organizationId });
  }

  @Post('gnn/deploy')
  @ApiOperation({ summary: 'Deploy an organization-owned GNN model' })
  async deployGNNModel(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() user: User,
    @Body() body: { model_id: string },
  ) {
    if (!body.model_id) throw new BadRequestException('model_id is required');
    return this.graphNeuralNetworkService.deployModel(organizationId, body.model_id, user.id);
  }

  @Get('gnn/models')
  @ApiOperation({ summary: 'List GNN models' })
  async listGNNModels(@CurrentOrganization() organizationId: string) {
    return this.graphNeuralNetworkService.listModels(organizationId);
  }

  @Delete('gnn/models/:id')
  @ApiOperation({ summary: 'Delete GNN model' })
  @ApiParam({ name: 'id', description: 'Model ID' })
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteGNNModel(
    @Param('id') modelId: string,
    @CurrentOrganization() organizationId: string,
    @CurrentUser() user: User,
  ) {
    return this.graphNeuralNetworkService.deleteModel(organizationId, modelId, user.id);
  }

  // ============================================================
  // MLOps
  // ============================================================

  @Post('mlops/experiments')
  @ApiOperation({ summary: 'Create an MLOps experiment' })
  async createMLOpsExperiment(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() user: User,
    @Body() body: { name: string; description?: string; artifact_location?: string; tags?: Record<string, string> },
  ) {
    if (!body.name?.trim()) throw new BadRequestException('name is required');
    return this.mlopsService.createExperiment(organizationId, user.id, body.name.trim(), body.description, body.artifact_location, body.tags);
  }

  @Get('mlops/experiments')
  @ApiOperation({ summary: 'List MLOps experiments for the current organization' })
  async listMLOpsExperiments(
    @CurrentOrganization() organizationId: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.mlopsService.listExperiments(organizationId, Number(page) || 1, Number(limit) || 50);
  }

  @Get('mlops/experiments/:id/runs')
  @ApiOperation({ summary: 'List runs for an organization-owned experiment' })
  async listMLOpsExperimentRuns(
    @Param('id') experimentId: string,
    @CurrentOrganization() organizationId: string,
    @Query('limit') limit?: string,
    @Query('offset') offset?: string,
  ) {
    return this.mlopsService.listRuns(organizationId, experimentId, Number(limit) || 50, Number(offset) || 0);
  }

  @Post('mlops/models')
  @ApiOperation({ summary: 'Register model' })
  @ApiResponse({ status: 201, description: 'Model registered' })
  async createModel(
    @Query('organization_id') organizationId: string,
    @Query('user_id') userId: string,
    @Body() request: CreateModelRequest,
  ) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    if (!userId) throw new BadRequestException('user_id is required');
    return this.mlopsService.createModel(organizationId, userId, request);
  }

  @Get('mlops/models')
  @ApiOperation({ summary: 'Search models' })
  @ApiQuery({ name: 'organization_id', required: true })
  async searchModels(@Query('organization_id') organizationId: string, @Query() query: any) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.mlopsService.searchModels(organizationId, query);
  }

  @Get('mlops/models/:id')
  @ApiOperation({ summary: 'Get model' })
  @ApiParam({ name: 'id', description: 'Model ID' })
  @ApiQuery({ name: 'organization_id', required: true })
  async getModel(@Param('id') modelId: string, @Query('organization_id') organizationId: string) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.mlopsService.getModel(organizationId, modelId);
  }

  @Post('mlops/models/:id/versions')
  @ApiOperation({ summary: 'Log model version' })
  @ApiResponse({ status: 201, description: 'Model version logged' })
  async logModelVersion(
    @Param('id') modelId: string,
    @Query('organization_id') organizationId: string,
    @Query('user_id') userId: string,
    @Body() request: LogModelRequest,
  ) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    if (!userId) throw new BadRequestException('user_id is required');
    return this.mlopsService.logModelVersion(organizationId, userId, { ...request, model_id: modelId });
  }

  @Get('mlops/models/:id/versions')
  @ApiOperation({ summary: 'List model versions' })
  @ApiParam({ name: 'id', description: 'Model ID' })
  @ApiQuery({ name: 'organization_id', required: true })
  @ApiQuery({ name: 'stage', required: false })
  async listModelVersions(
    @Param('id') modelId: string,
    @Query('organization_id') organizationId: string,
    @Query('stage') stage?: string,
  ) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.mlopsService.listModelVersions(organizationId, modelId, stage as any);
  }

  @Post('mlops/versions/:id/transition')
  @ApiOperation({ summary: 'Transition model version stage' })
  @ApiParam({ name: 'id', description: 'Version ID' })
  async transitionStage(
    @Param('id') versionId: string,
    @CurrentOrganization() organizationId: string,
    @CurrentUser() user: User,
    @Body() request: Pick<TransitionStageRequest, 'stage' | 'archive_existing_versions'>,
  ) {
    return this.mlopsService.transitionStage(organizationId, user.id, versionId, request);
  }

  @Post('mlops/deploy')
  @ApiOperation({ summary: 'Deploy model' })
  @ApiResponse({ status: 201, description: 'Deployment created' })
  async deployModel(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() user: User,
    @Body() request: DeployModelRequest,
  ) {
    return this.mlopsService.deployModel(organizationId, user.id, request);
  }

  @Get('mlops/deployments')
  @ApiOperation({ summary: 'List deployments' })
  async listDeployments(@CurrentOrganization() organizationId: string, @Query() query: any) {
    return this.mlopsService.listDeployments(organizationId, query.model_version_id, query.status);
  }

  @Post('mlops/ab-tests')
  @ApiOperation({ summary: 'Create A/B test' })
  @ApiResponse({ status: 201, description: 'A/B test created' })
  async createABTest(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() user: User,
    @Body() request: CreateABTestRequest,
  ) {
    return this.mlopsService.createABTest(organizationId, user.id, request);
  }

  @Get('mlops/ab-tests')
  @ApiOperation({ summary: 'List A/B tests for the current organization' })
  async listABTests(@CurrentOrganization() organizationId: string) {
    return { items: await this.mlopsService.listABTests(organizationId) };
  }

  @Post('mlops/ab-tests/:id/start')
  @ApiOperation({ summary: 'Start A/B test' })
  @ApiParam({ name: 'id', description: 'A/B test ID' })
  async startABTest(
    @Param('id') testId: string,
    @CurrentOrganization() organizationId: string,
    @CurrentUser() user: User,
  ) {
    return this.mlopsService.startABTest(organizationId, testId, user.id);
  }

  @Post('mlops/ab-tests/:id/stop')
  @ApiOperation({ summary: 'Stop A/B test' })
  @ApiParam({ name: 'id', description: 'A/B test ID' })
  async stopABTest(
    @Param('id') testId: string,
    @CurrentOrganization() organizationId: string,
    @CurrentUser() user: User,
  ) {
    return this.mlopsService.stopABTest(organizationId, testId, user.id);
  }

  @Get('mlops/ab-tests/:id/results')
  @ApiOperation({ summary: 'Get A/B test results' })
  @ApiParam({ name: 'id', description: 'A/B test ID' })
  async getABTestResults(@Param('id') testId: string, @CurrentOrganization() organizationId: string) {
    return this.mlopsService.getABTestResults(organizationId, testId);
  }

  @Post('mlops/monitoring')
  @ApiOperation({ summary: 'Configure model monitoring' })
  @ApiResponse({ status: 201, description: 'Monitoring configured' })
  async configureMonitoring(
    @CurrentOrganization() organizationId: string,
    @Query('model_version_id') modelVersionId: string,
    @CurrentUser() user: User,
    @Body() config: ModelMonitoringConfig,
  ) {
    if (!modelVersionId) throw new BadRequestException('model_version_id is required');
    return this.mlopsService.configureMonitoring(organizationId, modelVersionId, config, user.id);
  }

  // ============================================================
  // Simulation & Digital Twin
  // ============================================================

  @Post('simulation/run')
  @ApiOperation({ summary: 'Run simulation' })
  @ApiResponse({ status: 200, description: 'Simulation results' })
  async runSimulation(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() user: User,
    @Body() body: SimulationConfig | { simulation_id: string },
  ) {
    const config = 'simulation_id' in body
      ? (await this.simulationService.getSimulation(organizationId, body.simulation_id)).config
      : body;
    return this.simulationService.runMonteCarloSimulation(organizationId, config, user.id);
  }

  @Post('simulation/whatif')
  @ApiOperation({ summary: 'Run what-if analysis' })
  @ApiResponse({ status: 200, description: 'What-if analysis results' })
  async runWhatIfAnalysis(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() user: User,
    @Body() body: { base_simulation_id: string; scenarios: WhatIfScenario[] },
  ) {
    if (!body.base_simulation_id) throw new BadRequestException('base_simulation_id is required');
    if (!body.scenarios || body.scenarios.length === 0) throw new BadRequestException('scenarios is required');
    const scenarios = body.scenarios.map((scenario) => ({
      ...scenario,
      created_by: user.id,
      created_at: scenario.created_at || new Date(),
    }));
    return this.simulationService.runWhatIfAnalysis(organizationId, body.base_simulation_id, scenarios, user.id);
  }

  @Post('simulation/stresstest')
  @ApiOperation({ summary: 'Run stress test' })
  @ApiResponse({ status: 200, description: 'Stress test results' })
  async runStressTest(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() user: User,
    @Body() body: { base_simulation_id: string; scenarios: StressTestScenario[] },
  ) {
    if (!body.base_simulation_id) throw new BadRequestException('base_simulation_id is required');
    if (!body.scenarios || body.scenarios.length === 0) throw new BadRequestException('scenarios is required');
    return this.simulationService.runStressTest(organizationId, body.base_simulation_id, body.scenarios, user.id);
  }

  @Post('simulation/scenario')
  @ApiOperation({ summary: 'Run scenario planning' })
  @ApiResponse({ status: 200, description: 'Scenario planning results' })
  async runScenarioPlanning(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() user: User,
    @Body() request: ScenarioPlanningRequest,
  ) {
    return this.simulationService.runScenarioPlanning(organizationId, { ...request, organization_id: organizationId }, user.id);
  }

  @Post('simulation/digitaltwin')
  @ApiOperation({ summary: 'Create digital twin' })
  @ApiResponse({ status: 201, description: 'Digital twin created' })
  async createDigitalTwin(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() user: User,
    @Body() config: any,
  ) {
    return this.simulationService.createDigitalTwin(organizationId, config, user.id);
  }

  @Post('simulation/digitaltwin/:id/sync')
  @ApiOperation({ summary: 'Synchronize digital twin' })
  @ApiParam({ name: 'id', description: 'Digital twin ID' })
  @ApiQuery({ name: 'organization_id', required: true })
  async synchronizeDigitalTwin(
    @Param('id') twinId: string,
    @CurrentOrganization() organizationId: string,
  ) {
    return this.simulationService.synchronizeDigitalTwin(organizationId, twinId);
  }

  @Get('simulation/list')
  @ApiOperation({ summary: 'List simulations' })
  @ApiQuery({ name: 'organization_id', required: true })
  @ApiQuery({ name: 'status', required: false })
  async listSimulations(
    @CurrentOrganization() organizationId: string,
    @Query('status') status?: string,
    @Query('page') page: number = 1,
    @Query('limit') limit: number = 20,
  ) {
    return this.simulationService.listSimulations(organizationId, status as any, page, limit);
  }

  @Get('simulation/whatif')
  @ApiOperation({ summary: 'List saved what-if scenarios for the current organization' })
  async listWhatIfScenarios(
    @CurrentOrganization() organizationId: string,
    @Query('page') page = 1,
    @Query('limit') limit = 20,
  ) {
    return this.simulationService.listWhatIfScenarios(organizationId, page, limit);
  }

  @Get('simulation/stresstest')
  @ApiOperation({ summary: 'List saved stress test results for the current organization' })
  async listStressTests(
    @CurrentOrganization() organizationId: string,
    @Query('page') page = 1,
    @Query('limit') limit = 20,
  ) {
    return this.simulationService.listStressTests(organizationId, page, limit);
  }

  @Get('simulation/digitaltwin')
  @ApiOperation({ summary: 'List digital twins for the current organization' })
  async listDigitalTwins(
    @CurrentOrganization() organizationId: string,
    @Query('page') page = 1,
    @Query('limit') limit = 20,
  ) {
    return this.simulationService.listDigitalTwins(organizationId, page, limit);
  }

  @Get('simulation/:id')
  @ApiOperation({ summary: 'Get simulation details' })
  async getSimulation(
    @Param('id') simulationId: string,
    @CurrentOrganization() organizationId: string,
  ) {
    return this.simulationService.getSimulation(organizationId, simulationId);
  }

  // ============================================================
  // Health Check
  // ============================================================

  @Get('health')
  @ApiOperation({ summary: 'Health check' })
  async healthCheck() {
    return {
      status: 'ok',
      module: 'ai-ml',
      timestamp: new Date().toISOString(),
      services: {
        embeddings: 'available',
        llm: 'available',
        rag: 'available',
        agents: 'available',
        fine_tuning: 'available',
        prompt_templates: 'available',
        model_evaluation: 'available',
        knowledge_base: 'available',
        nlq: 'available',
        predictive: 'available',
        cost_optimization: 'available',
        document_intelligence: 'available',
        workflow_builder: 'available',
        enhanced_agents: 'available',
        automl: 'available',
        causal_inference: 'available',
        gnn: 'available',
        mlops: 'available',
        simulation: 'available',
      },
    };
  }
}
