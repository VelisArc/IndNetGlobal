import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Patch,
  Body,
  Param,
  Query,
  HttpCode,
  HttpStatus,
  UseGuards,
  Req,
  ParseUUIDPipe,
  DefaultValuePipe,
  ParseIntPipe,
  createParamDecorator,
  ExecutionContext,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { AiIntelligenceService } from './ai-intelligence.service';
import { RagEngineService } from './services/rag-engine.service';
import { FineTuningEngineService } from './services/finetuning-engine.service';
import { AiModel } from './entities/ai-model.entity';
import {
  ModelType,
  ModelProvider,
  ModelStatus,
  DeploymentTarget,
  InferenceMode,
  ModelConfig,
  TrainingConfig,
  DeploymentConfig,
} from './entities/ai-model.entity';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { User } from '../iam/entities/user.entity';

export const CurrentUser = createParamDecorator(
  (data: unknown, ctx: ExecutionContext) => ctx.switchToHttp().getRequest().user,
);

@ApiTags('AI Intelligence')
@ApiBearerAuth()
@Controller('api/v1/private/ai-intelligence')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class AiIntelligenceController {
  constructor(
    private readonly aiIntelligenceService: AiIntelligenceService,
    private readonly ragEngineService: RagEngineService,
    private readonly fineTuningEngineService: FineTuningEngineService,
  ) {}

  // ==================== MODEL ENDPOINTS ====================

  @Post('models')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Create a new AI model' })
  @ApiResponse({ status: 201, type: AiModel })
  async createModel(
    @Req() req: any,
    @CurrentUser() user: User,
    @Body() body: {
      name: string;
      description?: string;
      type: ModelType;
      provider: ModelProvider;
      modelId?: string;
      version?: string;
      config?: Partial<ModelConfig>;
      hyperparameters?: Partial<any>;
      trainingConfig?: Partial<TrainingConfig>;
      deployment?: Partial<DeploymentConfig>;
      monitoring?: Partial<any>;
      pricing?: Partial<any>;
      limits?: Partial<any>;
      metadata?: any;
      tags?: string[];
      permissions?: Partial<AiModel['permissions']>;
    },
  ): Promise<AiModel> {
    return this.aiIntelligenceService.createModel(req.orgId, user.id, body);
  }

  @Get('models')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'List AI models' })
  @ApiQuery({ name: 'status', required: false, enum: ['draft', 'training', 'ready', 'deployed', 'deprecated', 'failed', 'archived', 'all'] })
  @ApiQuery({ name: 'type', required: false, enum: Object.values(ModelType) })
  @ApiQuery({ name: 'provider', required: false, enum: Object.values(ModelProvider) })
  @ApiQuery({ name: 'search', required: false, type: String })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'sortBy', required: false, enum: ['name', 'created_at', 'updated_at', 'inference_count'] })
  @ApiQuery({ name: 'sortOrder', required: false, enum: ['ASC', 'DESC'] })
  async getModels(
    @Req() req: any,
    @CurrentUser() user: User,
    @Query('status') status?: ModelStatus | 'all',
    @Query('type') type?: ModelType,
    @Query('provider') provider?: ModelProvider,
    @Query('search') search?: string,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page?: number,
    @Query('limit', new DefaultValuePipe(20), ParseIntPipe) limit?: number,
    @Query('sortBy') sortBy?: 'name' | 'created_at' | 'updated_at' | 'inference_count',
    @Query('sortOrder') sortOrder?: 'ASC' | 'DESC',
  ) {
    return this.aiIntelligenceService.getModels(req.orgId, user.id, {
      status,
      type,
      provider,
      search,
      page,
      limit,
      sortBy,
      sortOrder,
    });
  }

  @Get('models/:id')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get an AI model by ID' })
  @ApiResponse({ status: 200, type: AiModel })
  async getModel(
    @Req() req: any,
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<AiModel> {
    return this.aiIntelligenceService.getModelById(req.orgId, id, user.id);
  }

  @Put('models/:id')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Update an AI model' })
  @ApiResponse({ status: 200, type: AiModel })
  async updateModel(
    @Req() req: any,
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Partial<AiModel>,
  ): Promise<AiModel> {
    return this.aiIntelligenceService.updateModel(req.orgId, id, user.id, body);
  }

  @Delete('models/:id')
  @Roles('owner', 'admin')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete an AI model' })
  async deleteModel(
    @Req() req: any,
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.aiIntelligenceService.deleteModel(req.orgId, id, user.id);
  }

  @Post('models/:id/deploy')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Deploy an AI model' })
  @ApiResponse({ status: 200, type: AiModel })
  async deployModel(
    @Req() req: any,
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { target?: DeploymentTarget; config?: Partial<DeploymentConfig> } = {},
  ): Promise<AiModel> {
    return this.aiIntelligenceService.deployModel(req.orgId, id, user.id, body);
  }

  @Post('models/:id/undeploy')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Undeploy an AI model' })
  @ApiResponse({ status: 200, type: AiModel })
  async undeployModel(
    @Req() req: any,
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<AiModel> {
    return this.aiIntelligenceService.undeployModel(req.orgId, id, user.id);
  }

  @Post('models/:id/train')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Start model training' })
  @ApiResponse({ status: 200, type: AiModel })
  async startTraining(
    @Req() req: any,
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { config?: Partial<TrainingConfig> } = {},
  ): Promise<AiModel> {
    return this.aiIntelligenceService.startTraining(req.orgId, id, user.id, body.config);
  }

  @Post('models/:id/evaluate')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Evaluate a model' })
  @ApiResponse({ status: 200, type: AiModel })
  async evaluateModel(
    @Req() req: any,
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body('testSetId') testSetId: string,
  ): Promise<AiModel> {
    return this.aiIntelligenceService.evaluateModel(req.orgId, id, user.id, testSetId);
  }

  // ==================== INFERENCE ENDPOINTS ====================

  @Post('models/:id/infer')
  @Roles('owner', 'admin', 'member')
  @ApiOperation({ summary: 'Run inference on a model' })
  @ApiResponse({ status: 200, description: 'Inference result' })
  async inference(
    @Req() req: any,
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { input: any; stream?: boolean; config?: Partial<ModelConfig>; metadata?: Record<string, any> },
  ) {
    return this.aiIntelligenceService.inference(req.orgId, id, user.id, body.input, {
      stream: body.stream,
      config: body.config,
      metadata: body.metadata,
    });
  }

  @Post('models/:id/infer/stream')
  @Roles('owner', 'admin', 'member')
  @ApiOperation({ summary: 'Run streaming inference on a model' })
  @ApiResponse({ status: 200, description: 'Streaming inference result' })
  async streamInference(
    @Req() req: any,
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { input: any; config?: Partial<ModelConfig> },
  ) {
    // This would return a stream - simplified for now
    return this.aiIntelligenceService.streamInference(req.orgId, id, user.id, body.input, { config: body.config });
  }

  // ==================== PROMPT ENDPOINTS ====================

  @Post('prompts')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Create a prompt template' })
  @ApiResponse({ status: 201, description: 'Created prompt' })
  async createPrompt(
    @Req() req: any,
    @CurrentUser() user: User,
    @Body() body: {
      name: string;
      description?: string;
      template: string;
      variables: any[];
      modelId?: string;
      config?: any;
      examples?: any[];
      evaluation?: any;
      tags?: string[];
      category?: string;
    },
  ) {
    return this.aiIntelligenceService.createPrompt(req.orgId, user.id, body);
  }

  @Get('prompts')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'List prompt templates' })
  @ApiResponse({ status: 200, description: 'List of prompts' })
  async getPrompts(
    @Req() req: any,
    @CurrentUser() user: User,
  ) {
    return this.aiIntelligenceService.getPrompts(req.orgId, user.id);
  }

  // ==================== AGENT ENDPOINTS ====================

  @Post('agents')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Create an AI agent' })
  @ApiResponse({ status: 201, description: 'Created agent' })
  async createAgent(
    @Req() req: any,
    @CurrentUser() user: User,
    @Body() body: {
      name: string;
      description?: string;
      type: 'conversational' | 'task' | 'workflow' | 'research' | 'coding' | 'analysis' | 'custom';
      modelId: string;
      promptId?: string;
      tools?: any[];
      memory?: any;
      planning?: any;
      reasoning?: any;
      guardrails?: any;
      permissions?: any;
    },
  ) {
    return this.aiIntelligenceService.createAgent(req.orgId, user.id, body);
  }

  @Get('agents')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'List AI agents' })
  @ApiResponse({ status: 200, description: 'List of agents' })
  async getAgents(
    @Req() req: any,
    @CurrentUser() user: User,
  ) {
    return this.aiIntelligenceService.getAgents(req.orgId, user.id);
  }

  @Post('agents/:id/invoke')
  @Roles('owner', 'admin', 'member')
  @ApiOperation({ summary: 'Invoke an AI agent' })
  @ApiResponse({ status: 200, description: 'Agent response' })
  async invokeAgent(
    @Req() req: any,
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { input: string; context?: Record<string, any> },
  ) {
    return this.aiIntelligenceService.invokeAgent(req.orgId, id, user.id, body.input, body.context);
  }

  // ==================== EXPERIMENT ENDPOINTS ====================

  @Post('experiments')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Create an experiment' })
  @ApiResponse({ status: 201, description: 'Created experiment' })
  async createExperiment(
    @Req() req: any,
    @CurrentUser() user: User,
    @Body() body: { model_id: string; name: string; description?: string; config: any },
  ) {
    return this.aiIntelligenceService.createExperiment(req.orgId, user.id, {
      ...body,
      modelId: body.model_id,
    });
  }

  @Get('experiments')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'List experiments' })
  @ApiResponse({ status: 200, description: 'List of experiments' })
  async getExperiments(
    @Req() req: any,
    @CurrentUser() user: User,
  ) {
    return this.aiIntelligenceService.getExperiments(req.orgId, user.id);
  }

  // ==================== UTILITY ENDPOINTS ====================

  @Get('model-types')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get available model types' })
  getModelTypes(): { value: ModelType; label: string; description: string; category: string }[] {
    return [
      { value: ModelType.LLM, label: 'Large Language Model', description: 'Text generation, chat, completion', category: 'Generative' },
      { value: ModelType.EMBEDDING, label: 'Embedding Model', description: 'Vector representations for search, similarity', category: 'Representation' },
      { value: ModelType.CLASSIFICATION, label: 'Classification', description: 'Text/image classification', category: 'Predictive' },
      { value: ModelType.REGRESSION, label: 'Regression', description: 'Numerical prediction', category: 'Predictive' },
      { value: ModelType.CLUSTERING, label: 'Clustering', description: 'Unsupervised grouping', category: 'Unsupervised' },
      { value: ModelType.ANOMALY_DETECTION, label: 'Anomaly Detection', description: 'Outlier detection', category: 'Unsupervised' },
      { value: ModelType.FORECASTING, label: 'Forecasting', description: 'Time series prediction', category: 'Predictive' },
      { value: ModelType.RECOMMENDATION, label: 'Recommendation', description: 'Personalized recommendations', category: 'Predictive' },
      { value: ModelType.NER, label: 'Named Entity Recognition', description: 'Extract entities from text', category: 'NLP' },
      { value: ModelType.SENTIMENT, label: 'Sentiment Analysis', description: 'Analyze sentiment/emotion', category: 'NLP' },
      { value: ModelType.SUMMARIZATION, label: 'Summarization', description: 'Generate summaries', category: 'Generative' },
      { value: ModelType.TRANSLATION, label: 'Translation', description: 'Language translation', category: 'NLP' },
      { value: ModelType.SPEECH_TO_TEXT, label: 'Speech to Text', description: 'Audio transcription', category: 'Audio' },
      { value: ModelType.TEXT_TO_SPEECH, label: 'Text to Speech', description: 'Speech synthesis', category: 'Audio' },
      { value: ModelType.IMAGE_CLASSIFICATION, label: 'Image Classification', description: 'Classify images', category: 'Vision' },
      { value: ModelType.OBJECT_DETECTION, label: 'Object Detection', description: 'Detect objects in images', category: 'Vision' },
      { value: ModelType.OCR, label: 'OCR', description: 'Optical character recognition', category: 'Vision' },
      { value: ModelType.CUSTOM, label: 'Custom Model', description: 'Custom model type', category: 'Custom' },
    ];
  }

  @Get('providers')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get available model providers' })
  getProviders(): { value: ModelProvider; label: string; description: string; models: string[] }[] {
    return [
      { value: ModelProvider.OPENAI, label: 'OpenAI', description: 'GPT-4, GPT-3.5, embeddings', models: ['gpt-4', 'gpt-4-turbo', 'gpt-3.5-turbo', 'text-embedding-3-large', 'text-embedding-3-small'] },
      { value: ModelProvider.ANTHROPIC, label: 'Anthropic', description: 'Claude models', models: ['claude-3-opus', 'claude-3-sonnet', 'claude-3-haiku', 'claude-2.1', 'claude-2'] },
      { value: ModelProvider.GOOGLE, label: 'Google', description: 'Gemini, PaLM, Vertex AI', models: ['gemini-pro', 'gemini-pro-vision', 'text-bison', 'chat-bison', 'embedding-gecko'] },
      { value: ModelProvider.AZURE_OPENAI, label: 'Azure OpenAI', description: 'Enterprise OpenAI on Azure', models: ['gpt-4', 'gpt-35-turbo', 'text-embedding-ada-002'] },
      { value: ModelProvider.AWS_BEDROCK, label: 'AWS Bedrock', description: 'Foundation models on AWS', models: ['claude-3', 'llama-2', 'titan', 'jurassic-2', 'command'] },
      { value: ModelProvider.HUGGINGFACE, label: 'Hugging Face', description: 'Open-source models', models: ['llama-2', 'mistral', 'falcon', 'bloom', 'custom'] },
      { value: ModelProvider.COHERE, label: 'Cohere', description: 'Command, embed models', models: ['command', 'command-light', 'embed-english', 'embed-multilingual'] },
      { value: ModelProvider.MISTRAL, label: 'Mistral AI', description: 'Mistral models', models: ['mistral-large', 'mistral-medium', 'mistral-small', 'mistral-7b'] },
      { value: ModelProvider.LLAMA, label: 'Llama', description: 'Meta Llama models', models: ['llama-2-7b', 'llama-2-13b', 'llama-2-70b', 'codellama'] },
      { value: ModelProvider.LOCAL, label: 'Local', description: 'Self-hosted models', models: ['any GGUF/ONNX model'] },
      { value: ModelProvider.CUSTOM, label: 'Custom', description: 'Custom provider integration', models: ['custom'] },
    ];
  }

  @Get('deployment-targets')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get deployment targets' })
  getDeploymentTargets(): Array<{ value: DeploymentTarget; label: string; description: string }> {
    return [
      { value: DeploymentTarget.CLOUD, label: 'Cloud', description: 'Deploy to cloud infrastructure (AWS, GCP, Azure)' },
      { value: DeploymentTarget.EDGE, label: 'Edge', description: 'Deploy to edge devices' },
      { value: DeploymentTarget.ON_PREMISE, label: 'On-Premise', description: 'Deploy to on-premise infrastructure' },
      { value: DeploymentTarget.HYBRID, label: 'Hybrid', description: 'Hybrid cloud/on-premise deployment' },
      { value: DeploymentTarget.SERVERLESS, label: 'Serverless', description: 'Serverless function deployment' },
    ];
  }

  @Get('inference-modes')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get inference modes' })
  getInferenceModes(): Array<{ value: InferenceMode; label: string; description: string }> {
    return [
      { value: InferenceMode.SYNC, label: 'Synchronous', description: 'Request-response pattern' },
      { value: InferenceMode.ASYNC, label: 'Asynchronous', description: 'Fire-and-forget with callback/webhook' },
      { value: InferenceMode.BATCH, label: 'Batch', description: 'Process multiple inputs together' },
      { value: InferenceMode.STREAMING, label: 'Streaming', description: 'Token-by-token streaming response' },
    ];
  }

  // ==================== RAG ENDPOINTS ====================

  @Post('rag/index')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Index documents for RAG' })
  @ApiResponse({ status: 201, description: 'Indexing job created' })
  async indexDocuments(
    @Req() req: any,
    @CurrentUser() user: User,
    @Body() body: {
      documentIds: string[];
      config?: {
        chunkSize?: number;
        chunkOverlap?: number;
        embeddingModel?: string;
        retrievalTopK?: number;
        retrievalThreshold?: number;
        rerankModel?: string;
        rerankTopK?: number;
        systemPrompt?: string;
        includeSources?: boolean;
        maxContextTokens?: number;
      };
    },
  ) {
    return this.ragEngineService.indexDocuments(req.orgId, user.id, body.documentIds, body.config);
  }

  @Get('rag/index/:jobId')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get indexing job status' })
  async getIndexingJob(
    @Req() req: any,
    @Param('jobId') jobId: string,
  ) {
    return this.ragEngineService.getIndexingJob(jobId);
  }

  @Get('rag/index')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'List indexing jobs' })
  async listIndexingJobs(
    @Req() req: any,
    @Query('status') status?: 'pending' | 'running' | 'completed' | 'failed',
  ) {
    return this.ragEngineService.listIndexingJobs(req.orgId, status);
  }

  @Post('rag/index/:jobId/cancel')
  @Roles('owner', 'admin')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Cancel indexing job' })
  async cancelIndexingJob(
    @Param('jobId') jobId: string,
  ) {
    return this.ragEngineService.cancelIndexingJob(jobId);
  }

  @Post('rag/query')
  @Roles('owner', 'admin', 'member')
  @ApiOperation({ summary: 'Query RAG system' })
  @ApiResponse({ status: 200, description: 'RAG query response' })
  async queryRag(
    @Req() req: any,
    @CurrentUser() user: User,
    @Body() body: {
      question: string;
      modelId: string;
      config?: {
        chunkSize?: number;
        chunkOverlap?: number;
        embeddingModel?: string;
        retrievalTopK?: number;
        retrievalThreshold?: number;
        rerankModel?: string;
        rerankTopK?: number;
        systemPrompt?: string;
        includeSources?: boolean;
        maxContextTokens?: number;
      };
      filters?: Record<string, any>;
      conversationHistory?: Array<{ role: string; content: string }>;
    },
  ) {
    return this.ragEngineService.query({
      organizationId: req.orgId,
      question: body.question,
      modelId: body.modelId,
      config: body.config,
      filters: body.filters,
      conversationHistory: body.conversationHistory,
    }, user.id);
  }

  @Delete('rag/document/:documentId')
  @Roles('owner', 'admin')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Delete document from RAG index' })
  async deleteDocumentIndex(
    @Req() req: any,
    @Param('documentId') documentId: string,
  ) {
    return this.ragEngineService.deleteDocumentIndex(req.orgId, documentId);
  }

  @Post('rag/document/:documentId/reindex')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Re-index a document' })
  async reindexDocument(
    @Req() req: any,
    @CurrentUser() user: User,
    @Param('documentId') documentId: string,
    @Body() body: { config?: any } = {},
  ) {
    return this.ragEngineService.updateDocumentIndex(req.orgId, user.id, documentId, body.config);
  }

  // ==================== FINE-TUNING ENDPOINTS ====================

  @Post('finetuning/jobs')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Create a fine-tuning job' })
  @ApiResponse({ status: 201, description: 'Fine-tuning job created' })
  async createFineTuningJob(
    @Req() req: any,
    @CurrentUser() user: User,
    @Body() body: {
      baseModelId: string;
      name: string;
      description?: string;
      provider: ModelProvider;
      config: {
        method: 'lora' | 'qlora' | 'full' | 'adapter' | 'prefix_tuning' | 'p_tuning';
        loraConfig?: {
          r: number;
          alpha: number;
          dropout: number;
          targetModules: string[];
          bias: 'none' | 'all' | 'lora_only';
          taskType: 'CAUSAL_LM' | 'SEQ_CLS' | 'TOKEN_CLS' | 'QUESTION_ANS';
        };
        qloraConfig?: {
          r: number;
          alpha: number;
          dropout: number;
          targetModules: string[];
          quantType: 'nf4' | 'fp4';
          doubleQuant: boolean;
          computeDtype: 'float16' | 'bfloat16' | 'float32';
        };
        adapterConfig?: {
          adapterSize: number;
          adapterLayers: number;
          adapterAct: string;
        };
        outputModelName: string;
        outputModelDescription?: string;
        tags?: string[];
        pushToHub?: boolean;
        hubModelId?: string;
        privateHub?: boolean;
      };
      dataset: {
        trainDatasetId: string;
        valDatasetId?: string;
        testDatasetId?: string;
        format: 'alpaca' | 'sharegpt' | 'openai' | 'custom';
        trainSplit: number;
        valSplit: number;
        testSplit: number;
        promptTemplate: string;
        responseTemplate?: string;
        maxSequenceLength: number;
        packing: boolean;
        preprocessing?: {
          removeEmpty: boolean;
          truncate: boolean;
          filterByLength: { min: number; max: number };
          deduplicate: boolean;
        };
      };
      hyperparameters: {
        learningRate?: number;
        batchSize?: number;
        epochs?: number;
        optimizer?: 'adam' | 'sgd' | 'adamw' | 'rmsprop';
        scheduler?: 'cosine' | 'linear' | 'constant' | 'reduce_on_plateau';
        weightDecay?: number;
        dropout?: number;
        warmupSteps?: number;
      };
    },
  ) {
    return this.fineTuningEngineService.createFineTuningJob(req.orgId, user.id, body);
  }

  @Get('finetuning/jobs')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'List fine-tuning jobs' })
  async listFineTuningJobs(
    @Req() req: any,
    @Query('status') status?: 'pending' | 'queued' | 'running' | 'completed' | 'failed' | 'cancelled',
    @Query('baseModelId') baseModelId?: string,
  ) {
    return this.fineTuningEngineService.listFineTuningJobs(req.orgId, { status, baseModelId });
  }

  @Get('finetuning/jobs/:jobId')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get fine-tuning job status' })
  async getFineTuningJob(
    @Req() req: any,
    @Param('jobId') jobId: string,
  ) {
    return this.fineTuningEngineService.getFineTuningJob(jobId);
  }

  @Post('finetuning/jobs/:jobId/cancel')
  @Roles('owner', 'admin')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Cancel fine-tuning job' })
  async cancelFineTuningJob(
    @Param('jobId') jobId: string,
  ) {
    return this.fineTuningEngineService.cancelFineTuningJob(jobId);
  }

  // ==================== DATASET ENDPOINTS ====================

  @Post('datasets')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Create a dataset for fine-tuning' })
  @ApiResponse({ status: 201, description: 'Dataset created' })
  async createDataset(
    @Req() req: any,
    @CurrentUser() user: User,
    @Body() body: {
      name: string;
      description?: string;
      format: 'alpaca' | 'sharegpt' | 'openai' | 'custom' | 'csv' | 'jsonl' | 'parquet';
      source: 'upload' | 'huggingface' | 's3' | 'gcs' | 'azure' | 'generated';
      sourcePath?: string;
      schema: {
        fields: Array<{ name: string; type: 'string' | 'number' | 'boolean' | 'array' | 'object'; required: boolean; description?: string }>;
        promptField: string;
        responseField?: string;
        conversationField?: string;
        systemField?: string;
      };
      tags?: string[];
    },
  ) {
    return this.fineTuningEngineService.createDataset(req.orgId, user.id, body);
  }

  @Get('datasets')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'List datasets' })
  async listDatasets(
    @Req() req: any,
    @Query('status') status?: 'uploading' | 'processing' | 'ready' | 'failed',
    @Query('tag') tag?: string,
  ) {
    return this.fineTuningEngineService.listDatasets(req.orgId, { status, tag });
  }

  @Get('datasets/:datasetId')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get dataset details' })
  async getDataset(
    @Req() req: any,
    @Param('datasetId') datasetId: string,
  ) {
    return this.fineTuningEngineService.getDataset(datasetId);
  }

  @Delete('datasets/:datasetId')
  @Roles('owner', 'admin')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Delete dataset' })
  async deleteDataset(
    @Param('datasetId') datasetId: string,
  ) {
    return this.fineTuningEngineService.deleteDataset(datasetId);
  }

  // ==================== HYPERPARAMETER SEARCH ENDPOINTS ====================

  @Post('finetuning/hyperparameter-search')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Create hyperparameter search job' })
  @ApiResponse({ status: 201, description: 'Hyperparameter search job created' })
  async createHyperparameterSearch(
    @Req() req: any,
    @CurrentUser() user: User,
    @Body() body: {
      baseModelId: string;
      name: string;
      searchSpace: {
        learningRate?: { min: number; max: number; scale: 'linear' | 'log' };
        batchSize?: { values: number[] };
        epochs?: { min: number; max: number };
        loraR?: { min: number; max: number };
        loraAlpha?: { min: number; max: number };
        loraDropout?: { min: number; max: number };
        weightDecay?: { min: number; max: number; scale: 'linear' | 'log' };
        warmupSteps?: { min: number; max: number };
        custom?: Record<string, { type: 'categorical' | 'int' | 'float'; values?: any[]; min?: number; max?: number }>;
      };
      algorithm: 'grid' | 'random' | 'bayesian' | 'hyperband';
      maxTrials: number;
      maxParallelTrials: number;
      objective: {
        metric: 'val_loss' | 'val_accuracy' | 'val_f1' | 'train_loss' | 'custom';
        mode: 'minimize' | 'maximize';
      };
      datasetId: string;
    },
  ) {
    return this.fineTuningEngineService.createHyperparameterSearch(req.orgId, user.id, body);
  }

  @Get('finetuning/hyperparameter-search')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'List hyperparameter search jobs' })
  async listHyperparameterSearchJobs(
    @Req() req: any,
  ) {
    return this.fineTuningEngineService.listHyperparameterSearchJobs(req.orgId);
  }

  @Get('finetuning/hyperparameter-search/:jobId')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get hyperparameter search job' })
  async getHyperparameterSearchJob(
    @Req() req: any,
    @Param('jobId') jobId: string,
  ) {
    return this.fineTuningEngineService.getHyperparameterSearchJob(jobId);
  }

  // ==================== MODEL MERGING ENDPOINTS ====================

  @Post('models/merge')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Merge multiple models' })
  @ApiResponse({ status: 201, description: 'Merged model created' })
  async mergeModels(
    @Req() req: any,
    @CurrentUser() user: User,
    @Body() body: {
      baseModelId: string;
      adapterModelIds: string[];
      method: 'weighted' | 'ties' | 'dare' | 'linear' | 'slerp';
      weights?: number[];
      outputModelName: string;
      outputModelDescription?: string;
    },
  ) {
    return this.fineTuningEngineService.mergeModels(req.orgId, user.id, body);
  }

  @Get('dashboard')
  @Roles('owner', 'admin', 'member', 'viewer')
  async getDashboard(@Req() req: any) {
    return this.aiIntelligenceService.getDashboardStats(req.orgId || req.user?.organization_id);
  }

  @Get('predictions')
  @Roles('owner', 'admin', 'member', 'viewer')
  async listPredictions(@Req() req: any, @Query('limit') limit?: string) {
    return this.aiIntelligenceService.listPredictions(
      req.orgId || req.user?.organization_id,
      limit ? Number(limit) : 50,
    );
  }

  @Get('anomalies')
  @Roles('owner', 'admin', 'member', 'viewer')
  async listAnomalies(@Req() req: any, @Query('limit') limit?: string) {
    return this.aiIntelligenceService.listAnomalies(
      req.orgId || req.user?.organization_id,
      limit ? Number(limit) : 50,
    );
  }

  @Post('anomalies/detect')
  @Roles('owner', 'admin', 'member')
  async detectAnomalies(@Req() req: any, @CurrentUser() user: User, @Body() body: any) {
    return this.aiIntelligenceService.detectAnomalies(
      req.orgId || req.user?.organization_id,
      user?.id || req.user?.id,
      body,
    );
  }

  @Put('anomalies/:id/status')
  @Roles('owner', 'admin', 'member')
  async updateAnomalyStatus(
    @Req() req: any,
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { status: string },
  ) {
    return this.aiIntelligenceService.updateAnomalyStatus(
      req.orgId || req.user?.organization_id,
      id,
      body?.status,
      user?.id || req.user?.id,
    );
  }

  @Get('recommendations')
  @Roles('owner', 'admin', 'member', 'viewer')
  async listRecommendations(@Req() req: any, @Query('limit') limit?: string) {
    return this.aiIntelligenceService.listRecommendations(
      req.orgId || req.user?.organization_id,
      limit ? Number(limit) : 50,
    );
  }

  @Post('recommendations/generate')
  @Roles('owner', 'admin', 'member')
  async generateRecommendations(@Req() req: any, @CurrentUser() user: User, @Body() body: any) {
    return this.aiIntelligenceService.generateRecommendations(
      req.orgId || req.user?.organization_id,
      user?.id || req.user?.id,
      body,
    );
  }

  @Put('recommendations/:id/status')
  @Roles('owner', 'admin', 'member')
  async updateRecommendationStatus(
    @Req() req: any,
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { status: string },
  ) {
    return this.aiIntelligenceService.updateRecommendationStatus(
      req.orgId || req.user?.organization_id,
      id,
      body?.status,
      user?.id || req.user?.id,
    );
  }
}
