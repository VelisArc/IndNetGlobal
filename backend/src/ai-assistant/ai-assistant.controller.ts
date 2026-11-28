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
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { AiAssistantService } from './ai-assistant.service';
import { AiAssistantEntity, AiAssistantStatus, AiAssistantTier } from './entities/ai-assistant.entity';
import { AiConversationEntity, ConversationType, ConversationStatus } from './entities/ai-conversation.entity';
import { AiMessageEntity, MessageRole, MessageType } from './entities/ai-message.entity';
import { AiInsightEntity, InsightType, InsightSeverity, InsightStatus } from './entities/ai-insight.entity';
import { AiWorkflowEntity, WorkflowStatus, WorkflowTriggerType, WorkflowCategory } from './entities/ai-workflow.entity';
import { AiModelConfigEntity, LlmProvider, ModelType, ModelStatus } from './entities/ai-model-config.entity';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { User } from '../iam/entities/user.entity';

@ApiTags('ai-assistant')
@ApiBearerAuth()
@Controller('api/v1/private/ai-assistant')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class AiAssistantController {
  constructor(private readonly aiAssistantService: AiAssistantService) {}

  // ============================================================
  // Assistant Management
  // ============================================================

  @Post('assistants')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin')
  @ApiOperation({ summary: 'Create a new AI Assistant' })
  @ApiResponse({ status: 201, type: AiAssistantEntity })
  async createAssistant(
    @CurrentUser() user: User,
    @Body() dto: {
      name: string;
      description?: string;
      tier?: AiAssistantTier;
      configuration?: Record<string, any>;
      capabilities?: Record<string, any>;
      llm_config?: Record<string, any>;
      prompt_templates?: Record<string, any>;
    },
  ): Promise<AiAssistantEntity> {
    return this.aiAssistantService.createAssistant(
      { organization_id: user.organization_id, ...dto },
      user.id,
    );
  }

  @Get('assistants')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager', 'viewer')
  @ApiOperation({ summary: 'List AI Assistants' })
  @ApiResponse({ status: 200, type: [AiAssistantEntity] })
  async listAssistants(
    @CurrentUser() user: User,
    @Query('status') status?: AiAssistantStatus,
  ): Promise<AiAssistantEntity[]> {
    return this.aiAssistantService.listAssistants(user.organization_id, status);
  }

  @Get('assistants/:id')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager', 'viewer')
  @ApiOperation({ summary: 'Get AI Assistant by ID' })
  @ApiResponse({ status: 200, type: AiAssistantEntity })
  async getAssistant(
    @CurrentUser() user: User,
    @Param('id') id: string,
  ): Promise<AiAssistantEntity> {
    return this.aiAssistantService.getAssistant(user.organization_id, id);
  }

  @Put('assistants/:id')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin')
  @ApiOperation({ summary: 'Update AI Assistant' })
  @ApiResponse({ status: 200, type: AiAssistantEntity })
  async updateAssistant(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() dto: Partial<{
      name: string;
      description: string;
      status: AiAssistantStatus;
      configuration: Record<string, any>;
      capabilities: Record<string, any>;
      usage_limits: Record<string, any>;
      llm_config: Record<string, any>;
      prompt_templates: Record<string, any>;
    }>,
  ): Promise<AiAssistantEntity> {
    return this.aiAssistantService.updateAssistant(user.organization_id, id, dto, user.id);
  }

  @Delete('assistants/:id')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete AI Assistant' })
  @ApiResponse({ status: 204 })
  async deleteAssistant(
    @CurrentUser() user: User,
    @Param('id') id: string,
  ): Promise<void> {
    return this.aiAssistantService.deleteAssistant(user.organization_id, id, user.id);
  }

  // ============================================================
  // Conversation Management
  // ============================================================

  @Post('assistants/:assistantId/conversations')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager')
  @ApiOperation({ summary: 'Create a new conversation' })
  @ApiResponse({ status: 201, type: AiConversationEntity })
  async createConversation(
    @CurrentUser() user: User,
    @Param('assistantId') assistantId: string,
    @Body() dto: {
      title: string;
      type?: ConversationType;
      context?: Record<string, any>;
      metadata?: Record<string, any>;
    },
  ): Promise<AiConversationEntity> {
    return this.aiAssistantService.createConversation({
      ...dto,
      organization_id: user.organization_id,
      assistant_id: assistantId,
      user_id: user.id,
    });
  }

  @Get('assistants/:assistantId/conversations')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager', 'viewer')
  @ApiOperation({ summary: 'List conversations' })
  @ApiResponse({ status: 200, type: [AiConversationEntity] })
  async listConversations(
    @CurrentUser() user: User,
    @Param('assistantId') assistantId: string,
    @Query('status') status?: ConversationStatus,
    @Query('page') page = 1,
    @Query('limit') limit = 20,
  ): Promise<{ items: AiConversationEntity[]; total: number }> {
    return this.aiAssistantService.listConversations(
      user.organization_id,
      assistantId,
      status,
      Number(page),
      Number(limit),
    );
  }

  @Get('conversations')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager', 'viewer')
  @ApiOperation({ summary: 'List conversations for the current organization' })
  @ApiResponse({ status: 200, type: [AiConversationEntity] })
  async listOrganizationConversations(
    @CurrentUser() user: User,
    @Query('assistant_id') assistantId?: string,
    @Query('status') status?: ConversationStatus,
    @Query('page') page = 1,
    @Query('limit') limit = 20,
  ): Promise<{ items: AiConversationEntity[]; total: number }> {
    return this.aiAssistantService.listConversations(
      user.organization_id,
      assistantId,
      status,
      Number(page),
      Number(limit),
    );
  }

  @Post('conversations')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager')
  @ApiOperation({ summary: 'Create a conversation for the current organization' })
  @ApiResponse({ status: 201, type: AiConversationEntity })
  async createOrganizationConversation(
    @CurrentUser() user: User,
    @Body() dto: {
      assistant_id?: string;
      title: string;
      type?: ConversationType;
      context?: Record<string, any>;
      metadata?: Record<string, any>;
    },
  ): Promise<AiConversationEntity> {
    let assistantId = dto.assistant_id;
    if (!assistantId) {
      const assistants = await this.aiAssistantService.listAssistants(
        user.organization_id,
        AiAssistantStatus.ACTIVE,
      );
      assistantId = assistants[0]?.id;
      if (!assistantId) {
        const assistant = await this.aiAssistantService.createAssistant(
          {
            organization_id: user.organization_id,
            name: 'Workspace Assistant',
            description: 'Default assistant for workspace conversations.',
            tier: AiAssistantTier.FREE,
          },
          user.id,
        );
        assistantId = assistant.id;
      }
    }

    return this.aiAssistantService.createConversation({
      organization_id: user.organization_id,
      assistant_id: assistantId,
      user_id: user.id,
      ...dto,
    });
  }

  @Get('conversations/:id')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager', 'viewer')
  @ApiOperation({ summary: 'Get conversation by ID' })
  @ApiResponse({ status: 200, type: AiConversationEntity })
  async getConversation(
    @CurrentUser() user: User,
    @Param('id') id: string,
  ): Promise<AiConversationEntity> {
    return this.aiAssistantService.getConversation(user.organization_id, id);
  }

  @Put('conversations/:id/archive')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager')
  @ApiOperation({ summary: 'Archive a conversation' })
  @ApiResponse({ status: 200, type: AiConversationEntity })
  async archiveConversation(
    @CurrentUser() user: User,
    @Param('id') id: string,
  ): Promise<AiConversationEntity> {
    return this.aiAssistantService.archiveConversation(user.organization_id, id);
  }

  // ============================================================
  // Message Processing
  // ============================================================

  @Post('conversations/:conversationId/messages')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager')
  @ApiOperation({ summary: 'Send a message and get AI response' })
  @ApiResponse({ status: 201, type: AiMessageEntity })
  async sendMessage(
    @CurrentUser() user: User,
    @Param('conversationId') conversationId: string,
    @Body() dto: {
      content: string;
      type?: MessageType;
      structured_data?: Record<string, any>;
    },
  ): Promise<AiMessageEntity> {
    return this.aiAssistantService.sendMessage({
      conversation_id: conversationId,
      user_id: user.id,
      ...dto,
    });
  }

  @Get('conversations/:conversationId/messages')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager', 'viewer')
  @ApiOperation({ summary: 'Get conversation messages' })
  @ApiResponse({ status: 200, type: [AiMessageEntity] })
  async getMessages(
    @CurrentUser() user: User,
    @Param('conversationId') conversationId: string,
    @Query('page') page = 1,
    @Query('limit') limit = 50,
  ): Promise<AiMessageEntity[]> {
    // Verify conversation belongs to organization
    const conversation = await this.aiAssistantService.getConversation(user.organization_id, conversationId);
    if (!conversation) throw new Error('Conversation not found');
    return this.aiAssistantService.getMessages(conversationId, Number(page), Number(limit));
  }

  // ============================================================
  // Insight Management
  // ============================================================

  @Post('insights')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager')
  @ApiOperation({ summary: 'Create an AI insight' })
  @ApiResponse({ status: 201, type: AiInsightEntity })
  async createInsight(
    @CurrentUser() user: User,
    @Body() dto: {
      assistant_id: string;
      conversation_id?: string;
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
    },
  ): Promise<AiInsightEntity> {
    return this.aiAssistantService.createInsight({
      organization_id: user.organization_id,
      user_id: user.id,
      ...dto,
    });
  }

  @Get('insights')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager', 'viewer')
  @ApiOperation({ summary: 'List AI insights' })
  @ApiResponse({ status: 200, type: [AiInsightEntity] })
  async listInsights(
    @CurrentUser() user: User,
    @Query('type') type?: InsightType,
    @Query('severity') severity?: InsightSeverity,
    @Query('status') status?: InsightStatus,
    @Query('assistant_id') assistant_id?: string,
    @Query('page') page = 1,
    @Query('limit') limit = 20,
  ): Promise<{ items: AiInsightEntity[]; total: number }> {
    return this.aiAssistantService.listInsights(user.organization_id, { type, severity, status, assistant_id }, Number(page), Number(limit));
  }

  @Get('insights/:id')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager', 'viewer')
  @ApiOperation({ summary: 'Get insight by ID' })
  @ApiResponse({ status: 200, type: AiInsightEntity })
  async getInsight(
    @CurrentUser() user: User,
    @Param('id') id: string,
  ): Promise<AiInsightEntity> {
    return this.aiAssistantService.getInsight(user.organization_id, id);
  }

  @Put('insights/:id/status')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager')
  @ApiOperation({ summary: 'Update insight status' })
  @ApiResponse({ status: 200, type: AiInsightEntity })
  async updateInsightStatus(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() dto: { status: InsightStatus; notes?: string },
  ): Promise<AiInsightEntity> {
    return this.aiAssistantService.updateInsightStatus(user.organization_id, id, dto.status, user.id, dto.notes);
  }

  // ============================================================
  // Workflow Management
  // ============================================================

  @Post('workflows')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager')
  @ApiOperation({ summary: 'Create an AI workflow' })
  @ApiResponse({ status: 201, type: AiWorkflowEntity })
  async createWorkflow(
    @CurrentUser() user: User,
    @Body() dto: {
      assistant_id: string;
      name: string;
      description?: string;
      category?: WorkflowCategory;
      trigger_type?: WorkflowTriggerType;
      trigger_config?: Record<string, any>;
      definition?: Record<string, any>;
      variables?: Record<string, any>;
      settings?: Record<string, any>;
    },
  ): Promise<AiWorkflowEntity> {
    return this.aiAssistantService.createWorkflow({
      organization_id: user.organization_id,
      created_by: user.id,
      ...dto,
    });
  }

  @Get('workflows')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager', 'viewer')
  @ApiOperation({ summary: 'List AI workflows' })
  @ApiResponse({ status: 200, type: [AiWorkflowEntity] })
  async listWorkflows(
    @CurrentUser() user: User,
    @Query('status') status?: WorkflowStatus,
    @Query('category') category?: WorkflowCategory,
    @Query('trigger_type') trigger_type?: WorkflowTriggerType,
    @Query('assistant_id') assistant_id?: string,
    @Query('page') page = 1,
    @Query('limit') limit = 20,
  ): Promise<{ items: AiWorkflowEntity[]; total: number }> {
    return this.aiAssistantService.listWorkflows(user.organization_id, { status, category, trigger_type, assistant_id }, Number(page), Number(limit));
  }

  @Get('workflow-executions')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager', 'viewer')
  @ApiOperation({ summary: 'List workflow execution history' })
  async listWorkflowExecutions(
    @CurrentUser() user: User,
    @Query('status') status?: string,
    @Query('page') page = 1,
    @Query('limit') limit = 100,
  ) {
    return this.aiAssistantService.listWorkflowExecutions(user.organization_id, status, Number(page), Number(limit));
  }

  @Get('workflows/:id')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager', 'viewer')
  @ApiOperation({ summary: 'Get workflow by ID' })
  @ApiResponse({ status: 200, type: AiWorkflowEntity })
  async getWorkflow(
    @CurrentUser() user: User,
    @Param('id') id: string,
  ): Promise<AiWorkflowEntity> {
    return this.aiAssistantService.getWorkflow(user.organization_id, id);
  }

  @Put('workflows/:id')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager')
  @ApiOperation({ summary: 'Update workflow' })
  @ApiResponse({ status: 200, type: AiWorkflowEntity })
  async updateWorkflow(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() dto: Partial<{
      name: string;
      description: string;
      category: WorkflowCategory;
      trigger_type: WorkflowTriggerType;
      trigger_config: Record<string, any>;
      definition: Record<string, any>;
      variables: Record<string, any>;
      settings: Record<string, any>;
      status: WorkflowStatus;
    }>,
  ): Promise<AiWorkflowEntity> {
    return this.aiAssistantService.updateWorkflow(user.organization_id, id, dto);
  }

  @Post('workflows/:id/execute')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager')
  @ApiOperation({ summary: 'Execute a workflow' })
  @ApiResponse({ status: 200, schema: { type: 'object', properties: { execution_id: { type: 'string' }, status: { type: 'string' } } } })
  async executeWorkflow(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() dto: { input?: Record<string, any> },
  ): Promise<{ execution_id: string; status: string }> {
    return this.aiAssistantService.executeWorkflow(user.organization_id, id, dto.input, user.id);
  }

  // ============================================================
  // Model Configuration
  // ============================================================

  @Post('model-configs')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin')
  @ApiOperation({ summary: 'Create model configuration' })
  @ApiResponse({ status: 201, type: AiModelConfigEntity })
  async createModelConfig(
    @CurrentUser() user: User,
    @Body() dto: {
      provider: LlmProvider;
      model_id: string;
      display_name: string;
      model_type?: ModelType;
      api_config?: Record<string, any>;
      parameters?: Record<string, any>;
      capabilities?: Record<string, any>;
      pricing?: Record<string, any>;
      limits?: Record<string, any>;
      priority?: number;
      is_default?: boolean;
      is_fallback?: boolean;
      description?: string;
    },
  ): Promise<AiModelConfigEntity> {
    return this.aiAssistantService.createModelConfig(user.organization_id, dto);
  }

  @Get('model-configs')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager', 'viewer')
  @ApiOperation({ summary: 'List model configurations' })
  @ApiResponse({ status: 200, type: [AiModelConfigEntity] })
  async listModelConfigs(
    @CurrentUser() user: User,
    @Query('provider') provider?: LlmProvider,
    @Query('model_type') modelType?: ModelType,
    @Query('status') status?: ModelStatus,
  ): Promise<AiModelConfigEntity[]> {
    return this.aiAssistantService.listModelConfigs(user.organization_id, provider, modelType, status);
  }

  @Get('model-configs/default/:modelType')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager', 'viewer')
  @ApiOperation({ summary: 'Get default model for type' })
  @ApiResponse({ status: 200, type: AiModelConfigEntity })
  async getDefaultModel(
    @CurrentUser() user: User,
    @Param('modelType') modelType: ModelType,
  ): Promise<AiModelConfigEntity | null> {
    return this.aiAssistantService.getDefaultModel(user.organization_id, modelType);
  }
}
