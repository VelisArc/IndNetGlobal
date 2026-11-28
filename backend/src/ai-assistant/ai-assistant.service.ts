import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import { AiAssistantEntity, AiAssistantStatus, AiAssistantTier } from './entities/ai-assistant.entity';
import { AiConversationEntity, ConversationType, ConversationStatus } from './entities/ai-conversation.entity';
import { AiMessageEntity, MessageRole, MessageType } from './entities/ai-message.entity';
import { AiInsightEntity, InsightType, InsightSeverity, InsightStatus } from './entities/ai-insight.entity';
import { AiWorkflowEntity, WorkflowStatus, WorkflowTriggerType, WorkflowCategory } from './entities/ai-workflow.entity';
import { AiModelConfigEntity, LlmProvider, ModelType, ModelStatus } from './entities/ai-model-config.entity';
import { AiAssistantOrchestrator } from './services/ai-assistant-orchestrator.service';
import { LlmIntegrationService } from './services/llm-integration.service';
import { AuditService } from '../audit/audit.service';

interface CreateAssistantDto {
  organization_id: string;
  name: string;
  description?: string;
  tier?: AiAssistantTier;
  configuration?: Record<string, any>;
  capabilities?: Record<string, any>;
  llm_config?: Record<string, any>;
  prompt_templates?: Record<string, any>;
}

interface CreateConversationDto {
  organization_id: string;
  assistant_id: string;
  user_id: string;
  title: string;
  type?: ConversationType;
  context?: Record<string, any>;
  metadata?: Record<string, any>;
}

interface SendMessageDto {
  conversation_id: string;
  user_id: string;
  content: string;
  type?: MessageType;
  structured_data?: Record<string, any>;
}

interface CreateInsightDto {
  organization_id: string;
  assistant_id: string;
  conversation_id?: string;
  user_id?: string;
  type: InsightType;
  severity?: InsightSeverity;
  title: string;
  description: string;
  reasoning?: string;
  data?: Record<string, any>;
  evidence?: Record<string, any>;
  recommendations?: Record<string, any>;
  resource_type?: string;
  resource_id?: string;
  confidence_score?: number;
  estimated_impact_value?: number;
  impact_currency?: string;
  expires_at?: Date;
}

interface CreateWorkflowDto {
  organization_id: string;
  assistant_id: string;
  created_by: string;
  name: string;
  description?: string;
  category?: WorkflowCategory;
  trigger_type?: WorkflowTriggerType;
  trigger_config?: Record<string, any>;
  definition?: Record<string, any>;
  variables?: Record<string, any>;
  settings?: Record<string, any>;
}

interface UpdateWorkflowDto {
  name?: string;
  description?: string;
  category?: WorkflowCategory;
  trigger_type?: WorkflowTriggerType;
  trigger_config?: Record<string, any>;
  definition?: Record<string, any>;
  variables?: Record<string, any>;
  settings?: Record<string, any>;
  status?: WorkflowStatus;
}

@Injectable()
export class AiAssistantService {
  private readonly logger = new Logger(AiAssistantService.name);

  constructor(
    @InjectRepository(AiAssistantEntity)
    private readonly assistantRepo: Repository<AiAssistantEntity>,
    @InjectRepository(AiConversationEntity)
    private readonly conversationRepo: Repository<AiConversationEntity>,
    @InjectRepository(AiMessageEntity)
    private readonly messageRepo: Repository<AiMessageEntity>,
    @InjectRepository(AiInsightEntity)
    private readonly insightRepo: Repository<AiInsightEntity>,
    @InjectRepository(AiWorkflowEntity)
    private readonly workflowRepo: Repository<AiWorkflowEntity>,
    @InjectRepository(AiModelConfigEntity)
    private readonly modelConfigRepo: Repository<AiModelConfigEntity>,
    private readonly orchestrator: AiAssistantOrchestrator,
    private readonly llmService: LlmIntegrationService,
    private readonly auditService: AuditService,
  ) {}

  // ============================================================
  // Assistant Management
  // ============================================================

  async createAssistant(dto: CreateAssistantDto, actorId?: string): Promise<AiAssistantEntity> {
    const assistant = this.assistantRepo.create({
      ...dto,
      tier: dto.tier || AiAssistantTier.FREE,
      configuration: dto.configuration || {},
      capabilities: dto.capabilities || this.getDefaultCapabilities(dto.tier || AiAssistantTier.FREE),
      usage_limits: this.getDefaultUsageLimits(dto.tier || AiAssistantTier.FREE),
      usage_current: {},
      llm_config: dto.llm_config || {},
      prompt_templates: dto.prompt_templates || {},
      status: AiAssistantStatus.ACTIVE,
    });

    const saved = await this.assistantRepo.save(assistant);

    await this.auditService.log({
      organization_id: dto.organization_id,
      actor_id: actorId,
      action: 'ai_assistant.create',
      resource_type: 'ai_assistant',
      resource_id: saved.id,
      metadata: { name: saved.name, tier: saved.tier },
    });

    // Create default model configs for the assistant
    await this.createDefaultModelConfigs(saved.id, dto.organization_id);

    return saved;
  }

  async getAssistant(organizationId: string, id: string): Promise<AiAssistantEntity> {
    const assistant = await this.assistantRepo.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!assistant) throw new NotFoundException('AI Assistant not found');
    return assistant;
  }

  async listAssistants(organizationId: string, status?: AiAssistantStatus): Promise<AiAssistantEntity[]> {
    const where: any = { organization_id: organizationId };
    if (status) where.status = status;
    return this.assistantRepo.find({ where, order: { created_at: 'DESC' } });
  }

  async updateAssistant(
    organizationId: string,
    id: string,
    dto: Partial<CreateAssistantDto>,
    actorId?: string,
  ): Promise<AiAssistantEntity> {
    const assistant = await this.getAssistant(organizationId, id);
    const allowedFields: Array<keyof AiAssistantEntity> = [
      'name',
      'description',
      'status',
      'configuration',
      'capabilities',
      'usage_limits',
      'llm_config',
      'prompt_templates',
    ];
    for (const key of allowedFields) {
      if (dto[key] !== undefined) (assistant as any)[key] = dto[key];
    }
    assistant.updated_at = new Date();
    const saved = await this.assistantRepo.save(assistant);

    await this.auditService.log({
      organization_id: organizationId,
      actor_id: actorId,
      action: 'ai_assistant.update',
      resource_type: 'ai_assistant',
      resource_id: id,
      metadata: dto,
    });

    return saved;
  }

  async deleteAssistant(organizationId: string, id: string, actorId?: string): Promise<void> {
    const assistant = await this.getAssistant(organizationId, id);
    await this.assistantRepo.remove(assistant);

    await this.auditService.log({
      organization_id: organizationId,
      actor_id: actorId,
      action: 'ai_assistant.delete',
      resource_type: 'ai_assistant',
      resource_id: id,
    });
  }

  // ============================================================
  // Conversation Management
  // ============================================================

  async createConversation(dto: CreateConversationDto): Promise<AiConversationEntity> {
    const assistant = await this.getAssistant(dto.organization_id, dto.assistant_id);
    if (assistant.status !== AiAssistantStatus.ACTIVE) {
      throw new BadRequestException('Assistant is not active');
    }

    const conversation = this.conversationRepo.create({
      ...dto,
      type: dto.type || ConversationType.GENERAL,
      context: dto.context || {},
      metadata: dto.metadata || {},
      status: ConversationStatus.ACTIVE,
      message_count: 0,
      token_usage: 0,
    });

    return this.conversationRepo.save(conversation);
  }

  async getConversation(organizationId: string, id: string): Promise<AiConversationEntity> {
    const conversation = await this.conversationRepo.findOne({
      where: { id, organization_id: organizationId },
      relations: ['messages'],
    });
    if (!conversation) throw new NotFoundException('Conversation not found');
    return conversation;
  }

  async listConversations(
    organizationId: string,
    assistantId?: string,
    status?: ConversationStatus,
    page = 1,
    limit = 20,
  ): Promise<{ items: AiConversationEntity[]; total: number }> {
    const where: any = { organization_id: organizationId };
    if (assistantId) where.assistant_id = assistantId;
    if (status) where.status = status;

    const [items, total] = await this.conversationRepo.findAndCount({
      where,
      order: { last_message_at: 'DESC', created_at: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });

    return { items, total };
  }

  async archiveConversation(organizationId: string, id: string): Promise<AiConversationEntity> {
    const conversation = await this.getConversation(organizationId, id);
    conversation.status = ConversationStatus.ARCHIVED;
    conversation.archived_at = new Date();
    return this.conversationRepo.save(conversation);
  }

  // ============================================================
  // Message Processing
  // ============================================================

  async sendMessage(dto: SendMessageDto): Promise<AiMessageEntity> {
    const conversation = await this.conversationRepo.findOne({
      where: { id: dto.conversation_id },
      relations: ['assistant'],
    });
    if (!conversation) throw new NotFoundException('Conversation not found');

    // Save user message
    const userMessage = this.messageRepo.create({
      conversation_id: dto.conversation_id,
      role: MessageRole.USER,
      type: dto.type || MessageType.TEXT,
      content: dto.content,
      structured_data: dto.structured_data,
      token_count: this.estimateTokens(dto.content),
    });
    await this.messageRepo.save(userMessage);

    // Update conversation
    conversation.message_count += 1;
    conversation.last_message_at = new Date();
    conversation.token_usage += userMessage.token_count;
    await this.conversationRepo.save(conversation);

    // Process with AI orchestrator
    const assistantResponse = await this.orchestrator.processMessage(conversation, dto.content);

    // Save assistant response
    const assistantMessage = this.messageRepo.create({
      conversation_id: dto.conversation_id,
      role: MessageRole.ASSISTANT,
      type: MessageType.TEXT,
      content: assistantResponse.content,
      structured_data: assistantResponse.structured_data,
      tool_calls: assistantResponse.tool_calls,
      tool_results: assistantResponse.tool_results,
      token_count: assistantResponse.token_count,
      metadata: assistantResponse.metadata,
    });
    await this.messageRepo.save(assistantMessage);

    // Update conversation again
    conversation.message_count += 1;
    conversation.token_usage += assistantMessage.token_count;
    await this.conversationRepo.save(conversation);

    // Update assistant usage
    await this.incrementUsage(conversation.assistant_id, 'conversations', 1);
    await this.incrementUsage(conversation.assistant_id, 'tokens', assistantMessage.token_count);

    return assistantMessage;
  }

  async getMessages(conversationId: string, page = 1, limit = 50): Promise<AiMessageEntity[]> {
    return this.messageRepo.find({
      where: { conversation_id: conversationId },
      order: { created_at: 'ASC' },
      skip: (page - 1) * limit,
      take: limit,
    });
  }

  // ============================================================
  // Insight Management
  // ============================================================

  async createInsight(dto: CreateInsightDto): Promise<AiInsightEntity> {
    const insight = this.insightRepo.create({
      ...dto,
      severity: dto.severity || InsightSeverity.MEDIUM,
      status: InsightStatus.PENDING,
      data: dto.data || {},
      evidence: dto.evidence || {},
      recommendations: dto.recommendations || {},
      confidence_score: dto.confidence_score || 0,
    });
    return this.insightRepo.save(insight);
  }

  async getInsight(organizationId: string, id: string): Promise<AiInsightEntity> {
    const insight = await this.insightRepo.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!insight) throw new NotFoundException('Insight not found');
    return insight;
  }

  async listInsights(
    organizationId: string,
    filters?: {
      type?: InsightType;
      severity?: InsightSeverity;
      status?: InsightStatus;
      assistant_id?: string;
    },
    page = 1,
    limit = 20,
  ): Promise<{ items: AiInsightEntity[]; total: number }> {
    const where: any = { organization_id: organizationId };
    if (filters?.type) where.type = filters.type;
    if (filters?.severity) where.severity = filters.severity;
    if (filters?.status) where.status = filters.status;
    if (filters?.assistant_id) where.assistant_id = filters.assistant_id;

    const [items, total] = await this.insightRepo.findAndCount({
      where,
      order: { created_at: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });

    return { items, total };
  }

  async updateInsightStatus(
    organizationId: string,
    id: string,
    status: InsightStatus,
    userId: string,
    notes?: string,
  ): Promise<AiInsightEntity> {
    const insight = await this.getInsight(organizationId, id);
    insight.status = status;
    insight.reviewed_at = new Date();
    insight.reviewed_by = userId;
    if (notes) insight.review_notes = notes;
    if (status === InsightStatus.IMPLEMENTED) insight.implemented_at = new Date();
    return this.insightRepo.save(insight);
  }

  // ============================================================
  // Workflow Management
  // ============================================================

  async createWorkflow(dto: CreateWorkflowDto): Promise<AiWorkflowEntity> {
    const workflow = this.workflowRepo.create({
      ...dto,
      category: dto.category || WorkflowCategory.CUSTOM,
      trigger_type: dto.trigger_type || WorkflowTriggerType.MANUAL,
      trigger_config: dto.trigger_config || {},
      definition: dto.definition || {},
      variables: dto.variables || {},
      settings: dto.settings || {},
      version: 1,
      status: WorkflowStatus.DRAFT,
    });
    return this.workflowRepo.save(workflow);
  }

  async getWorkflow(organizationId: string, id: string): Promise<AiWorkflowEntity> {
    const workflow = await this.workflowRepo.findOne({
      where: { id, organization_id: organizationId },
      relations: ['steps'],
    });
    if (!workflow) throw new NotFoundException('Workflow not found');
    return workflow;
  }

  async listWorkflows(
    organizationId: string,
    filters?: {
      status?: WorkflowStatus;
      category?: WorkflowCategory;
      trigger_type?: WorkflowTriggerType;
      assistant_id?: string;
    },
    page = 1,
    limit = 20,
  ): Promise<{ items: AiWorkflowEntity[]; total: number }> {
    const where: any = { organization_id: organizationId };
    if (filters?.status) where.status = filters.status;
    if (filters?.category) where.category = filters.category;
    if (filters?.trigger_type) where.trigger_type = filters.trigger_type;
    if (filters?.assistant_id) where.assistant_id = filters.assistant_id;

    const [items, total] = await this.workflowRepo.findAndCount({
      where,
      relations: ['steps'],
      order: { created_at: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });

    return { items, total };
  }

  async listWorkflowExecutions(
    organizationId: string,
    status?: string,
    page = 1,
    limit = 100,
  ): Promise<{ items: Record<string, any>[]; total: number }> {
    return this.orchestrator.listWorkflowExecutions(organizationId, status, page, limit);
  }

  async updateWorkflow(
    organizationId: string,
    id: string,
    dto: UpdateWorkflowDto,
  ): Promise<AiWorkflowEntity> {
    const workflow = await this.getWorkflow(organizationId, id);
    const allowedFields: Array<keyof AiWorkflowEntity> = [
      'name',
      'description',
      'category',
      'trigger_type',
      'trigger_config',
      'definition',
      'variables',
      'settings',
      'status',
    ];
    for (const key of allowedFields) {
      if (dto[key] !== undefined) (workflow as any)[key] = dto[key];
    }
    workflow.version += 1;
    workflow.updated_at = new Date();
    return this.workflowRepo.save(workflow);
  }

  async executeWorkflow(
    organizationId: string,
    id: string,
    input?: Record<string, any>,
    triggeredBy?: string,
  ): Promise<{ execution_id: string; status: string }> {
    const workflow = await this.getWorkflow(organizationId, id);
    if (workflow.status !== WorkflowStatus.ACTIVE) {
      throw new BadRequestException('Workflow is not active');
    }

    return this.orchestrator.executeWorkflow(workflow, input, triggeredBy);
  }

  // ============================================================
  // Model Configuration
  // ============================================================

  async createModelConfig(
    organizationId: string | null,
    dto: Partial<AiModelConfigEntity>,
  ): Promise<AiModelConfigEntity> {
    const config = this.modelConfigRepo.create({
      ...dto,
      organization_id: organizationId,
      status: ModelStatus.ACTIVE,
    });
    return this.modelConfigRepo.save(config);
  }

  async getModelConfig(id: string): Promise<AiModelConfigEntity> {
    const config = await this.modelConfigRepo.findOne({ where: { id } });
    if (!config) throw new NotFoundException('Model config not found');
    return config;
  }

  async listModelConfigs(
    organizationId: string | null,
    provider?: LlmProvider,
    modelType?: ModelType,
    status?: ModelStatus,
  ): Promise<AiModelConfigEntity[]> {
    const where: any = {};
    if (organizationId) where.organization_id = organizationId;
    else where.organization_id = null; // Global configs
    if (provider) where.provider = provider;
    if (modelType) where.model_type = modelType;
    if (status) where.status = status;

    return this.modelConfigRepo.find({
      where,
      order: { priority: 'DESC', is_default: 'DESC', created_at: 'ASC' },
    });
  }

  async getDefaultModel(organizationId: string, modelType: ModelType): Promise<AiModelConfigEntity | null> {
    const configs = await this.listModelConfigs(organizationId, undefined, modelType, ModelStatus.ACTIVE);
    return configs.find((c) => c.is_default) || configs[0] || null;
  }

  // ============================================================
  // Helper Methods
  // ============================================================

  private getDefaultCapabilities(tier: AiAssistantTier): Record<string, any> {
    const base = {
      chat: true,
      quote_analysis: true,
      supplier_matching: true,
      bom_analysis: true,
      workflow_generation: true,
      document_processing: true,
    };

    switch (tier) {
      case AiAssistantTier.FREE:
        return { ...base, fraud_detection: false, predictive_analytics: false, negotiation: false };
      case AiAssistantTier.PROFESSIONAL:
        return { ...base, fraud_detection: true, predictive_analytics: true, negotiation: false };
      case AiAssistantTier.ENTERPRISE:
        return { ...base, fraud_detection: true, predictive_analytics: true, negotiation: true };
      default:
        return base;
    }
  }

  private getDefaultUsageLimits(tier: AiAssistantTier): Record<string, any> {
    switch (tier) {
      case AiAssistantTier.FREE:
        return { conversations_per_month: 100, tokens_per_month: 50000, insights_per_month: 20 };
      case AiAssistantTier.PROFESSIONAL:
        return { conversations_per_month: 1000, tokens_per_month: 500000, insights_per_month: 200 };
      case AiAssistantTier.ENTERPRISE:
        return { conversations_per_month: 10000, tokens_per_month: 5000000, insights_per_month: 2000 };
      default:
        return { conversations_per_month: 100, tokens_per_month: 50000, insights_per_month: 20 };
    }
  }

  private async createDefaultModelConfigs(assistantId: string, organizationId: string): Promise<void> {
    const defaults = [
      {
        organization_id: organizationId,
        provider: LlmProvider.OPENAI,
        model_id: 'gpt-4o',
        display_name: 'GPT-4o',
        model_type: ModelType.CHAT,
        parameters: { temperature: 0.7, max_tokens: 4096 },
        capabilities: { chat: true, function_calling: true, vision: true },
        pricing: { input_per_1k: 0.005, output_per_1k: 0.015 },
        limits: { rpm: 500, tpm: 30000 },
        priority: 10,
        is_default: true,
      },
      {
        organization_id: organizationId,
        provider: LlmProvider.OPENAI,
        model_id: 'gpt-4o-mini',
        display_name: 'GPT-4o Mini',
        model_type: ModelType.CHAT,
        parameters: { temperature: 0.7, max_tokens: 4096 },
        capabilities: { chat: true, function_calling: true },
        pricing: { input_per_1k: 0.00015, output_per_1k: 0.0006 },
        limits: { rpm: 1000, tpm: 100000 },
        priority: 5,
        is_fallback: true,
      },
    ];

    for (const config of defaults) {
      await this.modelConfigRepo.save(this.modelConfigRepo.create(config));
    }
  }

  private async incrementUsage(assistantId: string, metric: string, value: number): Promise<void> {
    await this.assistantRepo
      .createQueryBuilder()
      .update(AiAssistantEntity)
      .set({
        usage_current: () => `jsonb_set(COALESCE(usage_current, '{}'), '{${metric}}', COALESCE((usage_current->>'${metric}')::int, 0) + ${value}, true)`,
        last_active_at: new Date(),
      })
      .where('id = :id', { id: assistantId })
      .execute();
  }

  private estimateTokens(text: string): number {
    return Math.ceil(text.length / 4);
  }
}
