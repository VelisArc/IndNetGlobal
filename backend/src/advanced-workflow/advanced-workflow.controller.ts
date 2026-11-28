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
  Request,
  BadRequestException,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { AdvancedWorkflowEngineService } from './services/advanced-workflow-engine.service';
import {
  WorkflowDefinition,
  WorkflowInstance,
  WorkflowTask,
  WorkflowCategory,
  WorkflowStatus,
  WorkflowInstanceStatus,
  TaskStatus,
  TaskPriority,
  NodeType,
  WorkflowDefinitionDTO,
  WorkflowInstanceDTO,
  WorkflowExecutionResult,
} from './entities/advanced-workflow.entity';
import * as __decoratedTypes0 from './entities/advanced-workflow.entity';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { OrganizationRole } from '../iam/enums/organization-role.enum';

@ApiTags('Advanced Workflow')
@ApiBearerAuth()
@Controller('api/v1/private/workflows')
@UseGuards(JwtAuthGuard, RolesGuard)
export class AdvancedWorkflowController {
  constructor(private readonly workflowService: AdvancedWorkflowEngineService) {}

  // ==================== DEFINITION MANAGEMENT ====================

  @Post('definitions')
  @ApiOperation({ summary: 'Create a new workflow definition' })
  @ApiResponse({ status: 201, description: 'Workflow definition created' })
  async createDefinition(
    @Body() dto: __decoratedTypes0.WorkflowDefinitionDTO,
    @Request() req: any,
  ): Promise<WorkflowDefinition> {
    return this.workflowService.createDefinition(req.user.organization_id, dto, req.user.id);
  }

  @Get('definitions')
  @ApiOperation({ summary: 'List workflow definitions' })
  @ApiResponse({ status: 200, description: 'Paginated list of workflow definitions' })
  @ApiQuery({ name: 'category', required: false, enum: WorkflowCategory })
  @ApiQuery({ name: 'status', required: false, enum: WorkflowStatus })
  @ApiQuery({ name: 'is_template', required: false, type: Boolean })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async listDefinitions(
    @Query() query: any,
    @Request() req: any,
  ) {
    return this.workflowService.listDefinitions(req.user.organization_id, {
      category: query.category,
      status: query.status,
      is_template: query.is_template === 'true',
      search: query.search,
      page: query.page ? parseInt(query.page) : 1,
      limit: query.limit ? parseInt(query.limit) : 20,
    });
  }

  @Get('definitions/:definitionId')
  @ApiOperation({ summary: 'Get workflow definition by ID' })
  @ApiResponse({ status: 200, description: 'Workflow definition' })
  @ApiResponse({ status: 404, description: 'Not found' })
  async getDefinition(
    @Param('definitionId') definitionId: string,
    @Request() req: any,
  ): Promise<WorkflowDefinition> {
    return this.workflowService.getDefinition(req.user.organization_id, definitionId);
  }

  @Put('definitions/:definitionId')
  @ApiOperation({ summary: 'Update workflow definition (draft only)' })
  @ApiResponse({ status: 200, description: 'Workflow definition updated' })
  async updateDefinition(
    @Param('definitionId') definitionId: string,
    @Body() updates: Partial<WorkflowDefinitionDTO>,
    @Request() req: any,
  ) {
    return this.workflowService.updateDefinition(req.user.organization_id, definitionId, updates, req.user.id);
  }

  @Post('definitions/:definitionId/publish')
  @ApiOperation({ summary: 'Publish workflow definition' })
  @ApiResponse({ status: 200, description: 'Workflow published' })
  async publishDefinition(
    @Param('definitionId') definitionId: string,
    @Request() req: any,
  ) {
    return this.workflowService.publishDefinition(req.user.organization_id, definitionId, req.user.id);
  }

  @Post('definitions/:definitionId/version')
  @ApiOperation({ summary: 'Create new version of workflow definition' })
  @ApiResponse({ status: 201, description: 'New version created' })
  async createNewVersion(
    @Param('definitionId') definitionId: string,
    @Request() req: any,
  ) {
    return this.workflowService.createNewVersion(req.user.organization_id, definitionId, req.user.id);
  }

  @Delete('definitions/:definitionId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete workflow definition (draft only)' })
  @ApiResponse({ status: 204, description: 'Workflow deleted' })
  async deleteDefinition(
    @Param('definitionId') definitionId: string,
    @Request() req: any,
  ) {
    await this.workflowService.deleteDefinition(req.user.organization_id, definitionId, req.user.id);
  }

  // ==================== INSTANCE MANAGEMENT ====================

  @Post('instances')
  @ApiOperation({ summary: 'Start a new workflow instance' })
  @ApiResponse({ status: 201, description: 'Workflow instance started' })
  async startInstance(
    @Body() dto: __decoratedTypes0.WorkflowInstanceDTO,
    @Request() req: any,
  ): Promise<WorkflowExecutionResult> {
    return this.workflowService.startInstance(req.user.organization_id, dto, req.user.id);
  }

  @Get('instances')
  @ApiOperation({ summary: 'List workflow instances' })
  @ApiResponse({ status: 200, description: 'Paginated list of instances' })
  @ApiQuery({ name: 'definition_id', required: false })
  @ApiQuery({ name: 'status', required: false, enum: WorkflowInstanceStatus })
  @ApiQuery({ name: 'business_key', required: false })
  @ApiQuery({ name: 'correlation_id', required: false })
  @ApiQuery({ name: 'started_by', required: false })
  @ApiQuery({ name: 'date_from', required: false })
  @ApiQuery({ name: 'date_to', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async listInstances(
    @Query() query: any,
    @Request() req: any,
  ) {
    return this.workflowService.listInstances(req.user.organization_id, {
      definition_id: query.definition_id,
      status: query.status,
      business_key: query.business_key,
      correlation_id: query.correlation_id,
      started_by: query.started_by,
      date_from: query.date_from ? new Date(query.date_from) : undefined,
      date_to: query.date_to ? new Date(query.date_to) : undefined,
      page: query.page ? parseInt(query.page) : 1,
      limit: query.limit ? parseInt(query.limit) : 20,
    });
  }

  @Get('instances/:instanceId')
  @ApiOperation({ summary: 'Get workflow instance by ID' })
  @ApiResponse({ status: 200, description: 'Workflow instance' })
  @ApiResponse({ status: 404, description: 'Not found' })
  async getInstance(
    @Param('instanceId') instanceId: string,
    @Request() req: any,
  ): Promise<WorkflowInstance> {
    return this.workflowService.getInstance(req.user.organization_id, instanceId);
  }

  @Post('instances/:instanceId/execute')
  @ApiOperation({ summary: 'Execute workflow instance (trigger next step)' })
  @ApiResponse({ status: 200, description: 'Workflow executed' })
  async executeInstance(
    @Param('instanceId') instanceId: string,
    @Body() body: {
      node_id?: string;
      action?: string;
      form_data?: Record<string, any>;
      variables?: Record<string, any>;
      completed_by?: string;
    },
    @Request() req: any,
  ): Promise<WorkflowExecutionResult> {
    return this.workflowService.executeInstance(req.user.organization_id, instanceId, body);
  }

  @Post('instances/:instanceId/suspend')
  @ApiOperation({ summary: 'Suspend workflow instance' })
  @ApiResponse({ status: 200, description: 'Instance suspended' })
  async suspendInstance(
    @Param('instanceId') instanceId: string,
    @Request() req: any,
  ) {
    return this.workflowService.suspendInstance(req.user.organization_id, instanceId, req.user.id);
  }

  @Post('instances/:instanceId/resume')
  @ApiOperation({ summary: 'Resume suspended workflow instance' })
  @ApiResponse({ status: 200, description: 'Instance resumed' })
  async resumeInstance(
    @Param('instanceId') instanceId: string,
    @Request() req: any,
  ) {
    return this.workflowService.resumeInstance(req.user.organization_id, instanceId, req.user.id);
  }

  @Post('instances/:instanceId/cancel')
  @ApiOperation({ summary: 'Cancel workflow instance' })
  @ApiResponse({ status: 200, description: 'Instance cancelled' })
  async cancelInstance(
    @Param('instanceId') instanceId: string,
    @Request() req: any,
  ) {
    return this.workflowService.cancelInstance(req.user.organization_id, instanceId, req.user.id);
  }

  @Post('instances/:instanceId/terminate')
  @ApiOperation({ summary: 'Terminate workflow instance (force stop)' })
  @ApiResponse({ status: 200, description: 'Instance terminated' })
  async terminateInstance(
    @Param('instanceId') instanceId: string,
    @Request() req: any,
  ) {
    return this.workflowService.terminateInstance(req.user.organization_id, instanceId, req.user.id);
  }

  // ==================== TASK MANAGEMENT ====================

  @Get('instances/:instanceId/tasks')
  @ApiOperation({ summary: 'Get tasks for workflow instance' })
  @ApiResponse({ status: 200, description: 'Instance tasks' })
  async getInstanceTasks(
    @Param('instanceId') instanceId: string,
    @Request() req: any,
  ) {
    const instance = await this.workflowService.getInstance(req.user.organization_id, instanceId);
    return instance.tasks || [];
  }

  @Get('tasks')
  @ApiOperation({ summary: 'List tasks with filters' })
  @ApiResponse({ status: 200, description: 'Paginated list of tasks' })
  @ApiQuery({ name: 'status', required: false, enum: TaskStatus })
  @ApiQuery({ name: 'assignee_id', required: false })
  @ApiQuery({ name: 'candidate_user', required: false })
  @ApiQuery({ name: 'priority', required: false, enum: TaskPriority })
  @ApiQuery({ name: 'definition_id', required: false })
  @ApiQuery({ name: 'node_id', required: false })
  @ApiQuery({ name: 'date_from', required: false })
  @ApiQuery({ name: 'date_to', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async listTasks(
    @Query() query: any,
    @Request() req: any,
  ) {
    return this.workflowService.listTasks(req.user.organization_id, {
      status: query.status,
      assignee_id: query.assignee_id,
      candidate_user: query.candidate_user,
      priority: query.priority,
      definition_id: query.definition_id,
      node_id: query.node_id,
      date_from: query.date_from ? new Date(query.date_from) : undefined,
      date_to: query.date_to ? new Date(query.date_to) : undefined,
      page: query.page ? Number(query.page) : 1,
      limit: query.limit ? Number(query.limit) : 20,
    });
  }

  @Get('tasks/:taskId')
  @ApiOperation({ summary: 'Get task by ID' })
  @ApiResponse({ status: 200, description: 'Task details' })
  @ApiResponse({ status: 404, description: 'Not found' })
  async getTask(
    @Param('taskId') taskId: string,
    @Request() req: any,
  ): Promise<WorkflowTask> {
    return this.workflowService.getTask(req.user.organization_id, taskId);
  }

  @Post('tasks/:taskId/claim')
  @ApiOperation({ summary: 'Claim a task' })
  @ApiResponse({ status: 200, description: 'Task claimed' })
  async claimTask(
    @Param('taskId') taskId: string,
    @Request() req: any,
  ) {
    return this.workflowService.claimTask(req.user.organization_id, taskId, req.user.id);
  }

  @Post('tasks/:taskId/complete')
  @ApiOperation({ summary: 'Complete a task' })
  @ApiResponse({ status: 200, description: 'Task completed, workflow advanced' })
  async completeTask(
    @Param('taskId') taskId: string,
    @Body() body: {
      action: string;
      form_data?: Record<string, any>;
      output_data?: Record<string, any>;
    },
    @Request() req: any,
  ): Promise<WorkflowExecutionResult> {
    return this.workflowService.completeTask(
      req.user.organization_id,
      taskId,
      req.user.id,
      body.action,
      body.form_data,
      body.output_data,
    );
  }

  @Post('tasks/:taskId/delegate')
  @ApiOperation({ summary: 'Delegate a task to another user' })
  @ApiResponse({ status: 200, description: 'Task delegated' })
  async delegateTask(
    @Param('taskId') taskId: string,
    @Body() body: { to_user_id: string; reason?: string },
    @Request() req: any,
  ) {
    return this.workflowService.delegateTask(req.user.organization_id, taskId, req.user.id, body.to_user_id, body.reason);
  }

  @Post('tasks/:taskId/escalate')
  @ApiOperation({ summary: 'Escalate a task' })
  @ApiResponse({ status: 200, description: 'Task escalated' })
  async escalateTask(
    @Param('taskId') taskId: string,
    @Body() body: { reason?: string },
    @Request() req: any,
  ) {
    return this.workflowService.escalateTask(req.user.organization_id, taskId, req.user.id, body.reason);
  }

  // ==================== AI-POWERED FEATURES ====================

  @Get('instances/:instanceId/predict')
  @ApiOperation({ summary: 'Get AI predictions for workflow instance' })
  @ApiResponse({ status: 200, description: 'Predictions' })
  async predictInstance(
    @Param('instanceId') instanceId: string,
    @Request() req: any,
  ) {
    return this.workflowService.predictInstanceOutcome(req.user.organization_id, instanceId);
  }

  @Get('tasks/:taskId/assignee-suggestions')
  @ApiOperation({ summary: 'Get AI-suggested assignees for task' })
  @ApiResponse({ status: 200, description: 'Assignee suggestions' })
  async getAssigneeSuggestions(
    @Param('taskId') taskId: string,
    @Request() req: any,
  ) {
    return this.workflowService.suggestTaskAssignee(req.user.organization_id, taskId);
  }

  @Get('instances/:instanceId/anomalies')
  @ApiOperation({ summary: 'Detect anomalies in workflow instance' })
  @ApiResponse({ status: 200, description: 'Anomaly detection results' })
  async detectAnomalies(
    @Param('instanceId') instanceId: string,
    @Request() req: any,
  ) {
    return this.workflowService.detectAnomalies(req.user.organization_id, instanceId);
  }

  // ==================== ANALYTICS ====================

  @Get('analytics')
  @ApiOperation({ summary: 'Get workflow analytics' })
  @ApiResponse({ status: 200, description: 'Analytics data' })
  @ApiQuery({ name: 'definition_id', required: false })
  @ApiQuery({ name: 'date_from', required: false })
  @ApiQuery({ name: 'date_to', required: false })
  async getAnalytics(
    @Query() query: any,
    @Request() req: any,
  ) {
    return this.workflowService.getWorkflowAnalytics(req.user.organization_id, {
      definition_id: query.definition_id,
      date_from: query.date_from ? new Date(query.date_from) : undefined,
      date_to: query.date_to ? new Date(query.date_to) : undefined,
    });
  }

  @Get('analytics/bottlenecks')
  @ApiOperation({ summary: 'Get workflow bottlenecks' })
  @ApiResponse({ status: 200, description: 'Bottleneck analysis' })
  async getBottlenecks(
    @Query() query: any,
    @Request() req: any,
  ) {
    const analytics = await this.workflowService.getWorkflowAnalytics(req.user.organization_id, {
      date_from: query.date_from ? new Date(query.date_from) : undefined,
      date_to: query.date_to ? new Date(query.date_to) : undefined,
    });
    return analytics.bottleneck_tasks;
  }

  @Get('analytics/sla-compliance')
  @ApiOperation({ summary: 'Get SLA compliance metrics' })
  @ApiResponse({ status: 200, description: 'SLA compliance' })
  async getSLACompliance(
    @Query() query: any,
    @Request() req: any,
  ) {
    const analytics = await this.workflowService.getWorkflowAnalytics(req.user.organization_id, {
      date_from: query.date_from ? new Date(query.date_from) : undefined,
      date_to: query.date_to ? new Date(query.date_to) : undefined,
    });
    return {
      sla_compliance_rate: analytics.sla_compliance_rate,
      by_definition: analytics.by_definition,
    };
  }

  // ==================== TEMPLATES ====================

  @Get('templates')
  @ApiOperation({ summary: 'Get workflow templates' })
  @ApiResponse({ status: 200, description: 'Workflow templates' })
  async getTemplates(
    @Query('category') category?: WorkflowCategory,
    @Request() req?: any,
  ) {
    const { items } = await this.workflowService.listDefinitions(req.user.organization_id, {
      is_template: true,
      category,
    });
    return items;
  }

  @Post('definitions/from-template/:templateId')
  @ApiOperation({ summary: 'Create workflow definition from template' })
  @ApiResponse({ status: 201, description: 'Workflow created from template' })
  async createFromTemplate(
    @Param('templateId') templateId: string,
    @Body() body: { name: string; key: string; description?: string },
    @Request() req: any,
  ) {
    const template = await this.workflowService.getDefinition(req.user.organization_id, templateId);
    if (!template.is_template) {
      throw new BadRequestException('Not a template');
    }

    return this.workflowService.createDefinition(req.user.organization_id, {
      key: body.key,
      name: body.name,
      description: body.description,
      category: template.category,
      bpmn_xml: template.bpmn_xml,
      diagram_json: template.diagram_json,
      form_schema: template.form_schema,
      ui_schema: template.ui_schema,
      variables_schema: template.variables_schema,
      configuration: template.configuration,
      sla_config: template.sla_config,
      ai_config: template.ai_config,
      integration_config: template.integration_config,
      tags: template.tags,
      metadata: template.metadata,
      is_template: false,
      template_id: template.id,
    }, req.user.id);
  }
}
