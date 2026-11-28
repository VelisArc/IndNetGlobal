import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  BadRequestException,
  Body,
  Param,
  Query,
  HttpCode,
  HttpStatus,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { CurrentOrganization } from '../../auth/decorators/current-organization.decorator';

import { WorkflowOrchestrationService } from '../services/workflow-orchestration.service';
import {
  WorkflowDefinitionEntity,
  WorkflowVersionEntity,
  WorkflowInstanceEntity,
  WorkflowStatus,
  WorkflowInstanceStatus,
  TaskStatus,
  TaskType,
} from '../entities/workflow-orchestration.entity';
import type { User } from '../../iam/entities/user.entity';

const DEFAULT_WORKFLOW_BPMN = '<definitions xmlns="http://www.omg.org/spec/BPMN/20100524/MODEL" id="WorkflowDefinitions" targetNamespace="https://indnet.in/workflows"><process id="workflow_process" isExecutable="true"><startEvent id="StartEvent_1"/><sequenceFlow id="Flow_1" sourceRef="StartEvent_1" targetRef="EndEvent_1"/><endEvent id="EndEvent_1"/></process></definitions>';

@ApiTags('Workflow Orchestration')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller(['api/v1/workflows', 'api/v1/workflow-orchestration'])
export class WorkflowOrchestrationController {
  constructor(private readonly workflowService: WorkflowOrchestrationService) {}

  // ==================== WORKFLOW DEFINITION ENDPOINTS ====================

  @Post(['workflows', 'definitions'])
  @ApiOperation({ summary: 'Create a new workflow definition' })
  @ApiResponse({ status: 201, description: 'Workflow created successfully' })
  async createWorkflow(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() user: User,
    @Body() body: {
      key: string;
      name: string;
      description?: string;
      bpmnXml?: string;
      diagramJson?: any;
      variablesSchema?: any;
      configuration?: any;
    },
  ): Promise<WorkflowDefinitionEntity> {
    return this.workflowService.createWorkflow(organizationId, user.id, {
      ...body,
      bpmnXml: body.bpmnXml || DEFAULT_WORKFLOW_BPMN,
    });
  }

  @Get(['workflows', 'definitions'])
  @ApiOperation({ summary: 'List workflow definitions' })
  @ApiResponse({ status: 200, description: 'List of workflows' })
  async getWorkflows(
    @CurrentOrganization() organizationId: string,
    @Query('search') search?: string,
    @Query('status') status?: WorkflowStatus,
    @Query('key') key?: string,
    @Query('page') page = 1,
    @Query('limit') limit = 20,
    @Query('sortBy') sortBy = 'createdAt',
    @Query('sortOrder') sortOrder: 'ASC' | 'DESC' = 'DESC',
  ): Promise<{ data: WorkflowDefinitionEntity[]; total: number }> {
    return this.workflowService.getWorkflows(organizationId, { search, status, key, page, limit, sortBy, sortOrder });
  }

  @Get(['workflows/:id', 'definitions/:id'])
  @ApiOperation({ summary: 'Get workflow definition by ID' })
  @ApiResponse({ status: 200, description: 'Workflow details' })
  async getWorkflow(
    @CurrentOrganization() organizationId: string,
    @Param('id') workflowId: string,
  ): Promise<WorkflowDefinitionEntity> {
    return this.workflowService.getWorkflow(organizationId, workflowId);
  }

  @Get(['workflows/:id/versions', 'definitions/:id/versions'])
  @ApiOperation({ summary: 'List workflow versions' })
  async getWorkflowVersions(
    @CurrentOrganization() organizationId: string,
    @Param('id') workflowId: string,
  ): Promise<WorkflowVersionEntity[]> {
    return this.workflowService.getWorkflowVersions(organizationId, workflowId);
  }

  @Put(['workflows/:id', 'definitions/:id'])
  @ApiOperation({ summary: 'Update workflow definition' })
  @ApiResponse({ status: 200, description: 'Workflow updated successfully' })
  async updateWorkflow(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() user: User,
    @Param('id') workflowId: string,
    @Body() body: Partial<Pick<WorkflowDefinitionEntity, 'name' | 'description' | 'bpmnXml' | 'diagramJson' | 'variablesSchema' | 'configuration'>>,
  ): Promise<WorkflowDefinitionEntity> {
    return this.workflowService.updateWorkflow(organizationId, user.id, workflowId, body);
  }

  @Post(['workflows/:id/publish', 'definitions/:id/publish'])
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Publish workflow (make it active)' })
  @ApiResponse({ status: 200, description: 'Workflow published successfully' })
  async publishWorkflow(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() user: User,
    @Param('id') workflowId: string,
  ): Promise<WorkflowDefinitionEntity> {
    return this.workflowService.publishWorkflow(organizationId, user.id, workflowId);
  }

  // ==================== WORKFLOW INSTANCE ENDPOINTS ====================

  @Post('instances')
  @ApiOperation({ summary: 'Start a new workflow instance' })
  @ApiResponse({ status: 201, description: 'Workflow instance started' })
  async startInstance(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() user: User | null,
    @Body() body: {
      workflowId: string;
      variables?: Record<string, any>;
      businessKey?: string;
    },
  ): Promise<WorkflowInstanceEntity> {
    return this.workflowService.startWorkflow(
      { organizationId, userId: user?.id, variables: body.variables || {} },
      body.workflowId,
      body.variables || {},
      body.businessKey,
    );
  }

  @Post('instances/:id/start')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Retry a pending or failed workflow instance' })
  async retryInstance(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() user: User,
    @Param('id') instanceId: string,
  ): Promise<WorkflowInstanceEntity> {
    return this.workflowService.retryInstance(organizationId, user.id, instanceId);
  }

  @Get('instances')
  @ApiOperation({ summary: 'List workflow instances' })
  @ApiResponse({ status: 200, description: 'List of workflow instances' })
  async getInstances(
    @CurrentOrganization() organizationId: string,
    @Query('workflowId') workflowId?: string,
    @Query('status') status?: WorkflowInstanceStatus,
    @Query('businessKey') businessKey?: string,
    @Query('page') page = 1,
    @Query('limit') limit = 20,
    @Query('sortBy') sortBy = 'createdAt',
    @Query('sortOrder') sortOrder: 'ASC' | 'DESC' = 'DESC',
  ): Promise<{ data: WorkflowInstanceEntity[]; total: number }> {
    return this.workflowService.getInstances(organizationId, { workflowId, status, businessKey, page, limit, sortBy, sortOrder });
  }

  @Get('instances/:id')
  @ApiOperation({ summary: 'Get workflow instance details' })
  @ApiResponse({ status: 200, description: 'Workflow instance details' })
  async getInstance(
    @CurrentOrganization() organizationId: string,
    @Param('id') instanceId: string,
  ): Promise<WorkflowInstanceEntity> {
    return this.workflowService.getInstance(organizationId, instanceId);
  }

  @Get('dashboard/summary')
  @ApiOperation({ summary: 'Get workflow orchestration dashboard metrics' })
  async getDashboardSummary(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() user: User,
  ) {
    const [definitions, instances, tasks] = await Promise.all([
      this.workflowService.getWorkflows(organizationId, { page: 1, limit: 5000 }),
      this.workflowService.getInstances(organizationId, { page: 1, limit: 5000 }),
      this.workflowService.getTasks(organizationId, { page: 1, limit: 5000 }),
    ]);
    const countStatuses = <T extends { status: string }>(items: T[]) =>
      Object.entries(items.reduce<Record<string, number>>((counts, item) => {
        counts[item.status] = (counts[item.status] || 0) + 1;
        return counts;
      }, {})).map(([status, count]) => ({ status, count }));
    const completed = instances.data.filter((instance) =>
      instance.status === WorkflowInstanceStatus.COMPLETED && instance.startedAt && instance.completedAt,
    );
    const overdueTasks = tasks.data.filter((task) =>
      task.dueDate && new Date(task.dueDate) < new Date() && task.status !== TaskStatus.COMPLETED,
    ).length;

    return {
      totals: { definitions: definitions.total, instances: instances.total, tasks: tasks.total },
      my_tasks: tasks.data.filter((task) => task.assigneeId === user.id).length,
      running_instances: instances.data.filter((instance) => instance.status === WorkflowInstanceStatus.RUNNING).length,
      instance_statuses: countStatuses(instances.data),
      task_statuses: countStatuses(tasks.data),
      overdue_tasks: overdueTasks,
      avg_completion_time_ms: completed.length
        ? completed.reduce((sum, instance) => sum + instance.completedAt!.getTime() - instance.startedAt!.getTime(), 0) / completed.length
        : 0,
    };
  }

  @Get('templates')
  @ApiOperation({ summary: 'List workflow templates' })
  async getTemplates(
    @CurrentOrganization() organizationId: string,
    @Query('page') page = 1,
    @Query('limit') limit = 20,
    @Query('category') category?: string,
    @Query('is_active') isActive?: string,
  ) {
    const result = await this.workflowService.getWorkflows(organizationId, { page, limit: 5000 });
    const templates = result.data.filter((workflow) =>
      workflow.configuration?.isTemplate &&
      (!category || workflow.configuration.category === category) &&
      (isActive === undefined || (workflow.configuration.isActive !== false) === (isActive === 'true')),
    );
    const data = templates
      .slice((page - 1) * limit, page * limit)
      .map((workflow) => ({
        ...workflow,
        template_key: workflow.key,
        category: workflow.configuration?.category || 'general',
        is_active: workflow.configuration?.isActive !== false,
      }));
    return { data, total: templates.length };
  }

  @Post('templates')
  @ApiOperation({ summary: 'Create a workflow template' })
  async createTemplate(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() user: User,
    @Body() body: { template_key: string; name: string; description?: string; category?: string },
  ): Promise<WorkflowDefinitionEntity> {
    return this.workflowService.createWorkflow(organizationId, user.id, {
      key: body.template_key,
      name: body.name,
      description: body.description,
      bpmnXml: DEFAULT_WORKFLOW_BPMN,
      configuration: { category: body.category, isTemplate: true, isActive: true },
    });
  }

  @Post('instances/:id/suspend')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Suspend a running workflow instance' })
  @ApiResponse({ status: 200, description: 'Instance suspended' })
  async suspendInstance(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() user: User,
    @Param('id') instanceId: string,
  ): Promise<WorkflowInstanceEntity> {
    return this.workflowService.suspendInstance(organizationId, user.id, instanceId);
  }

  @Post('instances/:id/resume')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Resume a suspended workflow instance' })
  @ApiResponse({ status: 200, description: 'Instance resumed' })
  async resumeInstance(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() user: User,
    @Param('id') instanceId: string,
  ): Promise<WorkflowInstanceEntity> {
    return this.workflowService.resumeInstance(organizationId, user.id, instanceId);
  }

  @Post(['instances/:id/terminate', 'instances/:id/cancel'])
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Terminate a workflow instance' })
  @ApiResponse({ status: 200, description: 'Instance terminated' })
  async terminateInstance(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() user: User,
    @Param('id') instanceId: string,
    @Body() body: { reason?: string },
  ): Promise<WorkflowInstanceEntity> {
    return this.workflowService.terminateInstance(organizationId, user.id, instanceId, body.reason);
  }

  @Post('instances/:id/signal')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Deliver a signal to a workflow instance' })
  async signalInstance(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() user: User,
    @Param('id') instanceId: string,
    @Body() body: { signal_name: string; payload?: Record<string, any> },
  ): Promise<WorkflowInstanceEntity> {
    return this.workflowService.signalInstance(
      organizationId,
      user.id,
      instanceId,
      body.signal_name,
      body.payload || {},
    );
  }

  // ==================== TASK ENDPOINTS ====================

  @Get('tasks')
  @ApiOperation({ summary: 'List tasks' })
  @ApiResponse({ status: 200, description: 'List of tasks' })
  async getTasks(
    @CurrentOrganization() organizationId: string,
    @Query('instanceId') instanceId?: string,
    @Query('assigneeId') assigneeId?: string,
    @Query('status') status?: TaskStatus,
    @Query('type') type?: TaskType,
    @Query('definitionKey') definitionKey?: string,
    @Query('page') page = 1,
    @Query('limit') limit = 20,
    @Query('sortBy') sortBy = 'createdAt',
    @Query('sortOrder') sortOrder: 'ASC' | 'DESC' = 'DESC',
  ): Promise<{ data: any[]; total: number }> {
    return this.workflowService.getTasks(organizationId, { instanceId, assigneeId, status, type, definitionKey, page, limit, sortBy, sortOrder });
  }

  @Post('tasks/:id/claim')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Claim a task' })
  @ApiResponse({ status: 200, description: 'Task claimed successfully' })
  async claimTask(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() user: User,
    @Param('id') taskId: string,
  ): Promise<any> {
    return this.workflowService.claimTask(organizationId, user.id, taskId);
  }

  @Post('tasks/:id/complete')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Complete a task' })
  @ApiResponse({ status: 200, description: 'Task completed successfully' })
  async completeTask(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() user: User,
    @Param('id') taskId: string,
    @Body() body: { outputVariables?: Record<string, any> },
  ): Promise<any> {
    return this.workflowService.completeTask(organizationId, user.id, taskId, body.outputVariables || {});
  }

  @Post('tasks/:id/delegate')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Delegate a task to another user' })
  @ApiResponse({ status: 200, description: 'Task delegated successfully' })
  async delegateTask(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() user: User,
    @Param('id') taskId: string,
    @Body() body: { newAssigneeId: string; reason?: string },
  ): Promise<any> {
    return this.workflowService.delegateTask(organizationId, user.id, taskId, body.newAssigneeId, body.reason);
  }

  @Post('tasks/:id/escalate')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Escalate a task' })
  @ApiResponse({ status: 200, description: 'Task escalated successfully' })
  async escalateTask(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() user: User,
    @Param('id') taskId: string,
    @Body() body: { escalationTargetId: string; reason?: string },
  ): Promise<any> {
    return this.workflowService.escalateTask(organizationId, user.id, taskId, body.escalationTargetId, body.reason);
  }

  // ==================== VARIABLE ENDPOINTS ====================

  @Get('instances/:id/variables')
  @ApiOperation({ summary: 'Get workflow instance variables' })
  @ApiResponse({ status: 200, description: 'Instance variables' })
  async getVariables(
    @CurrentOrganization() organizationId: string,
    @Param('id') instanceId: string,
  ): Promise<Record<string, any>> {
    return this.workflowService.getVariables(organizationId, instanceId);
  }

  @Put('instances/:id/variables/:name')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Set a workflow variable' })
  @ApiResponse({ status: 200, description: 'Variable set successfully' })
  async setVariable(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() user: User,
    @Param('id') instanceId: string,
    @Param('name') name: string,
    @Body() body: { value: any },
  ): Promise<void> {
    return this.workflowService.setVariable(organizationId, user.id, instanceId, name, body.value);
  }

  // ==================== DECISION TABLE ENDPOINTS ====================

  @Post('decision-tables')
  @ApiOperation({ summary: 'Create a decision table' })
  @ApiResponse({ status: 201, description: 'Decision table created' })
  async createDecisionTable(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() user: User,
    @Body() body: any,
  ): Promise<any> {
    return this.workflowService.createDecisionTable(organizationId, user.id, body);
  }

  @Post('decision-tables/:id/evaluate')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Evaluate a decision table' })
  @ApiResponse({ status: 200, description: 'Decision result' })
  async evaluateDecisionTable(
    @CurrentOrganization() organizationId: string,
    @Param('id') decisionTableId: string,
    @Body() body: { inputs: Record<string, any> },
  ): Promise<Record<string, any>> {
    return this.workflowService.evaluateDecisionTable(organizationId, decisionTableId, body.inputs);
  }
}
