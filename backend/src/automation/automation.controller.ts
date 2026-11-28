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
import { AutomationService } from './automation.service';
import { AutomationEntity, AutomationStatus, AutomationCategory } from './entities/automation.entity';
import { AutomationStepEntity, AutomationStepType } from './entities/automation-step.entity';
import { AutomationTriggerEntity, TriggerType, EventType } from './entities/automation-trigger.entity';
import { AutomationVariableEntity, VariableType, VariableScope } from './entities/automation-variable.entity';
import { AutomationExecutionEntity, ExecutionStatus, ExecutionTrigger } from './entities/automation-execution.entity';
import { AutomationLogEntity, LogLevel, LogCategory } from './entities/automation-log.entity';
import { AutomationTemplateEntity, TemplateCategory, TemplateDifficulty } from './entities/automation-template.entity';
import { AutomationWebhookEntity, WebhookEvent, WebhookStatus } from './entities/automation-webhook.entity';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { User } from '../iam/entities/user.entity';

@ApiTags('automation')
@ApiBearerAuth()
@Controller('api/v1/private/automation')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class AutomationController {
  constructor(private readonly automationService: AutomationService) {}

  // ============================================================
  // Automation Management
  // ============================================================

  @Post()
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager')
  @ApiOperation({ summary: 'Create a new automation' })
  @ApiResponse({ status: 201, type: AutomationEntity })
  async createAutomation(
    @CurrentUser() user: User,
    @Body() dto: {
      name: string;
      description?: string;
      category?: AutomationCategory;
      trigger_type?: string;
      trigger_config?: Record<string, any>;
      settings?: Record<string, any>;
      steps?: Array<{
        name: string;
        description?: string;
        step_type: AutomationStepType;
        config: Record<string, any>;
        input_mapping?: Record<string, any>;
        output_mapping?: Record<string, any>;
        conditions?: Record<string, any>;
        retry_policy?: Record<string, any>;
        timeout_seconds?: number;
        continue_on_failure?: boolean;
        is_parallel?: boolean;
        parallel_group_id?: string;
      }>;
      variables?: Array<{
        name: string;
        description?: string;
        variable_type?: VariableType;
        scope?: VariableScope;
        default_value?: any;
        is_secret?: boolean;
        is_required?: boolean;
        validation?: Record<string, any>;
      }>;
      triggers?: Array<{
        trigger_type: TriggerType;
        event_type?: EventType;
        event_filters?: Record<string, any>;
        schedule_cron?: string;
        schedule_timezone?: string;
        webhook_path?: string;
        webhook_config?: Record<string, any>;
        condition?: Record<string, any>;
      }>;
    },
  ): Promise<AutomationEntity> {
    return this.automationService.createAutomation({ organization_id: user.organization_id, ...dto }, user.id);
  }

  @Get()
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager', 'viewer')
  @ApiOperation({ summary: 'List automations' })
  @ApiResponse({ status: 200, schema: { type: 'object', properties: { items: { type: 'array', items: { $ref: '#/components/schemas/AutomationEntity' } }, total: { type: 'number' } } } })
  async listAutomations(
    @CurrentUser() user: User,
    @Query('status') status?: AutomationStatus,
    @Query('category') category?: AutomationCategory,
    @Query('search') search?: string,
    @Query('page') page = 1,
    @Query('limit') limit = 20,
  ): Promise<{ items: AutomationEntity[]; total: number }> {
    return this.automationService.listAutomations(user.organization_id, { status, category, search }, Number(page), Number(limit));
  }

  @Get(':id')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager', 'viewer')
  @ApiOperation({ summary: 'Get automation by ID' })
  @ApiResponse({ status: 200, type: AutomationEntity })
  async getAutomation(
    @CurrentUser() user: User,
    @Param('id') id: string,
  ): Promise<AutomationEntity> {
    return this.automationService.getAutomation(user.organization_id, id);
  }

  @Put(':id')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager')
  @ApiOperation({ summary: 'Update automation' })
  @ApiResponse({ status: 200, type: AutomationEntity })
  async updateAutomation(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() dto: Partial<{
      name: string;
      description: string;
      category: AutomationCategory;
      trigger_type: string;
      trigger_config: Record<string, any>;
      settings: Record<string, any>;
      status: AutomationStatus;
    }>,
  ): Promise<AutomationEntity> {
    return this.automationService.updateAutomation(user.organization_id, id, dto, user.id);
  }

  @Delete(':id')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete automation' })
  @ApiResponse({ status: 204 })
  async deleteAutomation(
    @CurrentUser() user: User,
    @Param('id') id: string,
  ): Promise<void> {
    return this.automationService.deleteAutomation(user.organization_id, id, user.id);
  }

  @Post(':id/deploy')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager')
  @ApiOperation({ summary: 'Deploy automation (set status to active)' })
  @ApiResponse({ status: 200, type: AutomationEntity })
  async deployAutomation(
    @CurrentUser() user: User,
    @Param('id') id: string,
  ): Promise<AutomationEntity> {
    return this.automationService.deployAutomation(user.organization_id, id, user.id);
  }

  @Post(':id/pause')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager')
  @ApiOperation({ summary: 'Pause automation' })
  @ApiResponse({ status: 200, type: AutomationEntity })
  async pauseAutomation(
    @CurrentUser() user: User,
    @Param('id') id: string,
  ): Promise<AutomationEntity> {
    return this.automationService.pauseAutomation(user.organization_id, id, user.id);
  }

  // ============================================================
  // Execution
  // ============================================================

  @Post(':id/execute')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager')
  @ApiOperation({ summary: 'Execute automation manually' })
  @ApiResponse({ status: 200, type: AutomationExecutionEntity })
  async executeAutomation(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() dto: {
      input?: Record<string, any>;
      trigger_source?: ExecutionTrigger;
      trigger_data?: Record<string, any>;
    },
  ): Promise<AutomationExecutionEntity> {
    return this.automationService.executeAutomation(
      user.organization_id,
      id,
      dto.input,
      user.id,
      dto.trigger_source || ExecutionTrigger.MANUAL,
      dto.trigger_data,
    );
  }

  @Get(':id/executions')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager', 'viewer')
  @ApiOperation({ summary: 'List automation executions' })
  @ApiResponse({ status: 200, schema: { type: 'object', properties: { items: { type: 'array', items: { $ref: '#/components/schemas/AutomationExecutionEntity' } }, total: { type: 'number' } } } })
  async listExecutions(
    @CurrentUser() user: User,
    @Param('id') automationId: string,
    @Query('status') status?: ExecutionStatus,
    @Query('triggered_by') triggered_by?: string,
    @Query('page') page = 1,
    @Query('limit') limit = 20,
  ): Promise<{ items: AutomationExecutionEntity[]; total: number }> {
    return this.automationService.listExecutions(user.organization_id, automationId, { status, triggered_by }, Number(page), Number(limit));
  }

  @Get(':id/executions/:executionId')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager', 'viewer')
  @ApiOperation({ summary: 'Get execution by ID' })
  @ApiResponse({ status: 200, type: AutomationExecutionEntity })
  async getExecution(
    @CurrentUser() user: User,
    @Param('id') automationId: string,
    @Param('executionId') executionId: string,
  ): Promise<AutomationExecutionEntity> {
    return this.automationService.getExecution(user.organization_id, automationId, executionId);
  }

  @Post(':id/executions/:executionId/cancel')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager')
  @ApiOperation({ summary: 'Cancel running execution' })
  @ApiResponse({ status: 200, type: AutomationExecutionEntity })
  async cancelExecution(
    @CurrentUser() user: User,
    @Param('id') automationId: string,
    @Param('executionId') executionId: string,
  ): Promise<AutomationExecutionEntity> {
    return this.automationService.cancelExecution(user.organization_id, automationId, executionId);
  }

  @Post(':id/executions/:executionId/retry')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager')
  @ApiOperation({ summary: 'Retry failed execution' })
  @ApiResponse({ status: 200, type: AutomationExecutionEntity })
  async retryExecution(
    @CurrentUser() user: User,
    @Param('id') automationId: string,
    @Param('executionId') executionId: string,
  ): Promise<AutomationExecutionEntity> {
    return this.automationService.retryExecution(user.organization_id, automationId, executionId);
  }

  // ============================================================
  // Step Management
  // ============================================================

  @Post(':id/steps')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager')
  @ApiOperation({ summary: 'Add step to automation' })
  @ApiResponse({ status: 201, type: AutomationStepEntity })
  async addStep(
    @CurrentUser() user: User,
    @Param('id') automationId: string,
    @Body() dto: {
      name: string;
      description?: string;
      step_type: AutomationStepType;
      config: Record<string, any>;
      input_mapping?: Record<string, any>;
      output_mapping?: Record<string, any>;
      conditions?: Record<string, any>;
      retry_policy?: Record<string, any>;
      timeout_seconds?: number;
      continue_on_failure?: boolean;
      is_parallel?: boolean;
      parallel_group_id?: string;
    },
  ): Promise<AutomationStepEntity> {
    return this.automationService.addStep(user.organization_id, automationId, dto);
  }

  @Put(':id/steps/:stepId')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager')
  @ApiOperation({ summary: 'Update step' })
  @ApiResponse({ status: 200, type: AutomationStepEntity })
  async updateStep(
    @CurrentUser() user: User,
    @Param('id') automationId: string,
    @Param('stepId') stepId: string,
    @Body() dto: Partial<{
      name: string;
      description: string;
      step_type: AutomationStepType;
      config: Record<string, any>;
      input_mapping: Record<string, any>;
      output_mapping: Record<string, any>;
      conditions: Record<string, any>;
      retry_policy: Record<string, any>;
      timeout_seconds: number;
      continue_on_failure: boolean;
      is_parallel: boolean;
      parallel_group_id: string;
    }>,
  ): Promise<AutomationStepEntity> {
    return this.automationService.updateStep(user.organization_id, automationId, stepId, dto);
  }

  @Delete(':id/steps/:stepId')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete step' })
  @ApiResponse({ status: 204 })
  async deleteStep(
    @CurrentUser() user: User,
    @Param('id') automationId: string,
    @Param('stepId') stepId: string,
  ): Promise<void> {
    return this.automationService.deleteStep(user.organization_id, automationId, stepId);
  }

  // ============================================================
  // Variable Management
  // ============================================================

  @Post(':id/variables')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager')
  @ApiOperation({ summary: 'Add variable to automation' })
  @ApiResponse({ status: 201, type: AutomationVariableEntity })
  async addVariable(
    @CurrentUser() user: User,
    @Param('id') automationId: string,
    @Body() dto: {
      name: string;
      description?: string;
      variable_type?: VariableType;
      scope?: VariableScope;
      default_value?: any;
      is_secret?: boolean;
      is_required?: boolean;
      validation?: Record<string, any>;
    },
  ): Promise<AutomationVariableEntity> {
    return this.automationService.addVariable(user.organization_id, automationId, dto);
  }

  @Put(':id/variables/:variableId')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager')
  @ApiOperation({ summary: 'Update variable' })
  @ApiResponse({ status: 200, type: AutomationVariableEntity })
  async updateVariable(
    @CurrentUser() user: User,
    @Param('id') automationId: string,
    @Param('variableId') variableId: string,
    @Body() dto: Partial<{
      name: string;
      description: string;
      variable_type: VariableType;
      scope: VariableScope;
      default_value: any;
      current_value: any;
      is_secret: boolean;
      is_required: boolean;
      validation: Record<string, any>;
    }>,
  ): Promise<AutomationVariableEntity> {
    return this.automationService.updateVariable(user.organization_id, automationId, variableId, dto);
  }

  @Delete(':id/variables/:variableId')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete variable' })
  @ApiResponse({ status: 204 })
  async deleteVariable(
    @CurrentUser() user: User,
    @Param('id') automationId: string,
    @Param('variableId') variableId: string,
  ): Promise<void> {
    return this.automationService.deleteVariable(user.organization_id, automationId, variableId);
  }

  // ============================================================
  // Trigger Management
  // ============================================================

  @Post(':id/triggers')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager')
  @ApiOperation({ summary: 'Add trigger to automation' })
  @ApiResponse({ status: 201, type: AutomationTriggerEntity })
  async addTrigger(
    @CurrentUser() user: User,
    @Param('id') automationId: string,
    @Body() dto: {
      trigger_type: TriggerType;
      event_type?: EventType;
      event_filters?: Record<string, any>;
      schedule_cron?: string;
      schedule_timezone?: string;
      webhook_path?: string;
      webhook_config?: Record<string, any>;
      condition?: Record<string, any>;
    },
  ): Promise<AutomationTriggerEntity> {
    return this.automationService.addTrigger(user.organization_id, automationId, dto);
  }

  @Put(':id/triggers/:triggerId')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager')
  @ApiOperation({ summary: 'Update trigger' })
  @ApiResponse({ status: 200, type: AutomationTriggerEntity })
  async updateTrigger(
    @CurrentUser() user: User,
    @Param('id') automationId: string,
    @Param('triggerId') triggerId: string,
    @Body() dto: Partial<{
      event_type: EventType;
      event_filters: Record<string, any>;
      schedule_cron: string;
      schedule_timezone: string;
      webhook_path: string;
      webhook_config: Record<string, any>;
      condition: Record<string, any>;
      is_active: boolean;
    }>,
  ): Promise<AutomationTriggerEntity> {
    return this.automationService.updateTrigger(user.organization_id, automationId, triggerId, dto);
  }

  @Delete(':id/triggers/:triggerId')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete trigger' })
  @ApiResponse({ status: 204 })
  async deleteTrigger(
    @CurrentUser() user: User,
    @Param('id') automationId: string,
    @Param('triggerId') triggerId: string,
  ): Promise<void> {
    return this.automationService.deleteTrigger(user.organization_id, automationId, triggerId);
  }

  // ============================================================
  // Template Management
  // ============================================================

  @Post('templates')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin')
  @ApiOperation({ summary: 'Create automation template' })
  @ApiResponse({ status: 201, type: AutomationTemplateEntity })
  async createTemplate(
    @CurrentUser() user: User,
    @Body() dto: Partial<{
      name: string;
      description: string;
      category: TemplateCategory;
      difficulty: TemplateDifficulty;
      definition: Record<string, any>;
      variables: Record<string, any>;
      parameters: Record<string, any>;
      prerequisites: Record<string, any>;
      tags: string[];
    }>,
  ): Promise<AutomationTemplateEntity> {
    return this.automationService.createTemplate(user.organization_id, dto, user.id);
  }

  @Get('templates')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager', 'viewer')
  @ApiOperation({ summary: 'List automation templates' })
  @ApiResponse({ status: 200, schema: { type: 'object', properties: { items: { type: 'array', items: { $ref: '#/components/schemas/AutomationTemplateEntity' } }, total: { type: 'number' } } } })
  async listTemplates(
    @CurrentUser() user: User,
    @Query('category') category?: TemplateCategory,
    @Query('difficulty') difficulty?: string,
    @Query('search') search?: string,
    @Query('page') page = 1,
    @Query('limit') limit = 20,
  ): Promise<{ items: AutomationTemplateEntity[]; total: number }> {
    return this.automationService.listTemplates(user.organization_id, { category, difficulty, search }, Number(page), Number(limit));
  }

  @Get('templates/:templateId')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager', 'viewer')
  @ApiOperation({ summary: 'Get template by ID' })
  @ApiResponse({ status: 200, type: AutomationTemplateEntity })
  async getTemplate(
    @CurrentUser() user: User,
    @Param('templateId') templateId: string,
  ): Promise<AutomationTemplateEntity> {
    return this.automationService.getTemplate(templateId);
  }

  @Post('templates/:templateId/create')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager')
  @ApiOperation({ summary: 'Create automation from template' })
  @ApiResponse({ status: 201, type: AutomationEntity })
  async createFromTemplate(
    @CurrentUser() user: User,
    @Param('templateId') templateId: string,
    @Body() dto: { customizations?: Record<string, any> },
  ): Promise<AutomationEntity> {
    return this.automationService.createAutomationFromTemplate(user.organization_id, templateId, user.id, dto.customizations);
  }

  // ============================================================
  // Webhook Management
  // ============================================================

  @Post('webhooks')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin')
  @ApiOperation({ summary: 'Create webhook' })
  @ApiResponse({ status: 201, type: AutomationWebhookEntity })
  async createWebhook(
    @CurrentUser() user: User,
    @Body() dto: Partial<{
      name: string;
      description: string;
      url: string;
      events: WebhookEvent[];
      headers: Record<string, string>;
      filters: Record<string, any>;
      retry_policy: Record<string, any>;
      verify_ssl: boolean;
      timeout_seconds: number;
    }>,
  ): Promise<AutomationWebhookEntity> {
    return this.automationService.createWebhook(user.organization_id, dto, user.id);
  }

  @Get('webhooks')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager', 'viewer')
  @ApiOperation({ summary: 'List webhooks' })
  @ApiResponse({ status: 200, schema: { type: 'object', properties: { items: { type: 'array', items: { $ref: '#/components/schemas/AutomationWebhookEntity' } }, total: { type: 'number' } } } })
  async listWebhooks(
    @CurrentUser() user: User,
    @Query('page') page = 1,
    @Query('limit') limit = 20,
  ): Promise<{ items: AutomationWebhookEntity[]; total: number }> {
    return this.automationService.listWebhooks(user.organization_id, Number(page), Number(limit));
  }

  @Get('webhooks/:webhookId')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager', 'viewer')
  @ApiOperation({ summary: 'Get webhook by ID' })
  @ApiResponse({ status: 200, type: AutomationWebhookEntity })
  async getWebhook(
    @CurrentUser() user: User,
    @Param('webhookId') webhookId: string,
  ): Promise<AutomationWebhookEntity> {
    return this.automationService.getWebhook(user.organization_id, webhookId);
  }

  @Put('webhooks/:webhookId')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin')
  @ApiOperation({ summary: 'Update webhook' })
  @ApiResponse({ status: 200, type: AutomationWebhookEntity })
  async updateWebhook(
    @CurrentUser() user: User,
    @Param('webhookId') webhookId: string,
    @Body() dto: Partial<{
      name: string;
      description: string;
      url: string;
      events: WebhookEvent[];
      headers: Record<string, string>;
      filters: Record<string, any>;
      retry_policy: Record<string, any>;
      status: WebhookStatus;
      verify_ssl: boolean;
      timeout_seconds: number;
    }>,
  ): Promise<AutomationWebhookEntity> {
    return this.automationService.updateWebhook(user.organization_id, webhookId, dto);
  }

  @Delete('webhooks/:webhookId')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete webhook' })
  @ApiResponse({ status: 204 })
  async deleteWebhook(
    @CurrentUser() user: User,
    @Param('webhookId') webhookId: string,
  ): Promise<void> {
    return this.automationService.deleteWebhook(user.organization_id, webhookId);
  }

  // ============================================================
  // Logs
  // ============================================================

  @Get(':id/logs')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager', 'viewer')
  @ApiOperation({ summary: 'Get automation logs' })
  @ApiResponse({ status: 200, schema: { type: 'object', properties: { items: { type: 'array', items: { $ref: '#/components/schemas/AutomationLogEntity' } }, total: { type: 'number' } } } })
  async getLogs(
    @CurrentUser() user: User,
    @Param('id') automationId: string,
    @Query('execution_id') execution_id?: string,
    @Query('step_id') step_id?: string,
    @Query('level') level?: LogLevel,
    @Query('category') category?: LogCategory,
    @Query('page') page = 1,
    @Query('limit') limit = 100,
  ): Promise<{ items: AutomationLogEntity[]; total: number }> {
    return this.automationService.getLogs(automationId, { execution_id, step_id, level, category }, Number(page), Number(limit));
  }
}
