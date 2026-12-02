import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from '../../auth/decorators/roles.decorator';
import { Role } from '../../auth/dto/login.dto';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { OrgScopeGuard } from '../../guards/org-scope.guard';
import {
  CompleteTaskDto,
  CreateScheduleDto,
  CreateWorkflowDto,
  CreateWorkflowVersionDto,
  ExecuteWorkflowDto,
  ExecutionListQueryDto,
  PublishWorkflowDto,
  RejectTaskDto,
  ScheduleListQueryDto,
  TaskAttachmentDto,
  TaskCommentDto,
  TaskListQueryDto,
  ToggleScheduleDto,
  UpdateWorkflowDto,
  WorkflowAnalyticsQueryDto,
  WorkflowGraphPayloadDto,
  WorkflowListQueryDto,
} from '../dto';
import { WorkflowEngineService } from '../services/workflow-engine.service';

const READ_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
  Role.APPROVER,
  Role.FINANCE_VIEWER,
  Role.PRODUCT_DESIGNER,
  Role.VIEWER,
];

const WRITE_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
];

const TASK_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
  Role.APPROVER,
];

/**
 * Graph driven workflows.
 *
 * State machine of a workflow: draft -> active -> paused | deprecated -> archived
 * State machine of an execution: pending -> running -> waiting -> completed
 *                                           |          |         (terminal)
 *                                           +----------+--> failed / cancelled
 */
@ApiTags('Workflow Engine')
@ApiBearerAuth()
@Controller('api/v1/private/workflow-engine')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class WorkflowEngineController {
  constructor(private readonly workflowService: WorkflowEngineService) {}

  // ==================== WORKFLOW CRUD ====================

  @Post('workflows')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Create a workflow graph' })
  createWorkflow(@Req() req: any, @Body() dto: CreateWorkflowDto) {
    return this.workflowService.createWorkflow(
      req.user.organization_id,
      req.user.id,
      dto,
    );
  }

  @Get('workflows')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'List workflow graphs' })
  listWorkflows(@Req() req: any, @Query() query: WorkflowListQueryDto) {
    return this.workflowService.listWorkflows(req.user.organization_id, {
      status: query.status,
      category: query.category,
      triggerType: query.triggerType,
      page: query.page,
      limit: query.limit,
    });
  }

  @Get('workflows/:id')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'Get a workflow graph' })
  getWorkflow(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.workflowService.getWorkflow(id, req.user.organization_id);
  }

  @Put('workflows/:id')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Update workflow metadata' })
  updateWorkflow(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateWorkflowDto,
  ) {
    return this.workflowService.updateWorkflow(
      id,
      req.user.organization_id,
      req.user.id,
      dto,
    );
  }

  @Put('workflows/:id/definition')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Replace the nodes and edges of a draft workflow' })
  updateWorkflowDefinition(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: WorkflowGraphPayloadDto,
  ) {
    return this.workflowService.updateWorkflowDefinition(
      id,
      req.user.organization_id,
      req.user.id,
      dto,
    );
  }

  @Delete('workflows/:id')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Delete a workflow graph' })
  async deleteWorkflow(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    await this.workflowService.deleteWorkflow(
      id,
      req.user.organization_id,
      req.user.id,
    );
    return { deleted: true, id };
  }

  // ==================== PUBLISHING & VERSIONING ====================

  @Post('workflows/:id/publish')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Publish and compile a draft workflow' })
  publishWorkflow(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: PublishWorkflowDto,
  ) {
    return this.workflowService.publishWorkflow(
      id,
      req.user.organization_id,
      req.user.id,
      dto?.changelog,
    );
  }

  @Post('workflows/:id/deprecate')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Deprecate an active workflow' })
  deprecateWorkflow(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.workflowService.deprecateWorkflow(
      id,
      req.user.organization_id,
      req.user.id,
    );
  }

  @Post('workflows/:id/version')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Cut a new draft version of a workflow' })
  createNewVersion(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateWorkflowVersionDto,
  ) {
    return this.workflowService.createNewVersion(
      id,
      req.user.organization_id,
      req.user.id,
      dto?.changelog,
    );
  }

  @Get('workflows/:id/versions')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'List the published versions of a workflow' })
  getWorkflowVersions(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.workflowService.getWorkflowVersions(
      id,
      req.user.organization_id,
    );
  }

  // ==================== EXECUTION ====================

  @Post('workflows/:id/execute')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Start an execution of a published workflow' })
  executeWorkflow(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ExecuteWorkflowDto,
  ) {
    return this.workflowService.executeWorkflow(
      id,
      req.user.organization_id,
      dto?.inputData ?? {},
      {
        correlationId: dto?.correlationId,
        triggeredBy: dto?.triggeredBy,
        triggerPayload: dto?.triggerPayload,
        initiatedById: req.user.id,
        trigger: 'manual',
      },
    );
  }

  @Get('executions')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'List workflow executions' })
  listExecutions(@Req() req: any, @Query() query: ExecutionListQueryDto) {
    return this.workflowService.listExecutions(req.user.organization_id, {
      workflowId: query.workflowId,
      status: query.status,
      correlationId: query.correlationId,
      page: query.page,
      limit: query.limit,
    });
  }

  @Get('executions/:id')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'Get execution details' })
  getExecution(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.workflowService.getExecution(id, req.user.organization_id);
  }

  @Post('executions/:id/cancel')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Cancel a running execution' })
  cancelExecution(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.workflowService.cancelExecution(
      id,
      req.user.organization_id,
      req.user.id,
    );
  }

  @Post('executions/:id/retry')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Retry a failed execution' })
  retryExecution(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.workflowService.retryExecution(
      id,
      req.user.organization_id,
      req.user.id,
    );
  }

  // ==================== TASK MANAGEMENT ====================

  @Get('tasks')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'List human tasks' })
  getTasks(@Req() req: any, @Query() query: TaskListQueryDto) {
    const onlyMine = query.mine === 'true';
    return this.workflowService.getTasks(
      req.user.organization_id,
      onlyMine ? req.user.id : undefined,
      {
        status: query.status,
        assigneeId: query.assigneeId,
        executionId: query.executionId,
      },
    );
  }

  @Get('tasks/:id')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'Get a human task' })
  getTask(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.workflowService.getTask(id, req.user.organization_id);
  }

  @Post('tasks/:id/claim')
  @Roles(...TASK_ROLES)
  @ApiOperation({ summary: 'Claim a human task' })
  claimTask(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.workflowService.claimTask(
      id,
      req.user.id,
      req.user.organization_id,
    );
  }

  @Post('tasks/:id/complete')
  @Roles(...TASK_ROLES)
  @ApiOperation({ summary: 'Complete a human task' })
  completeTask(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CompleteTaskDto,
  ) {
    return this.workflowService.completeTask(
      id,
      req.user.id,
      req.user.organization_id,
      dto?.resultData ?? {},
    );
  }

  @Post('tasks/:id/reject')
  @Roles(...TASK_ROLES)
  @ApiOperation({ summary: 'Reject a human task' })
  rejectTask(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RejectTaskDto,
  ) {
    return this.workflowService.rejectTask(
      id,
      req.user.id,
      req.user.organization_id,
      dto.reason,
    );
  }

  @Get('tasks/:id/comments')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'List the comments of a human task' })
  listTaskComments(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.workflowService.listTaskComments(id, req.user.organization_id);
  }

  @Post('tasks/:id/comments')
  @Roles(...TASK_ROLES)
  @ApiOperation({ summary: 'Add a comment to a human task' })
  addTaskComment(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: TaskCommentDto,
  ) {
    return this.workflowService.addTaskComment(
      id,
      req.user.organization_id,
      req.user.id,
      dto.content,
    );
  }

  @Get('tasks/:id/attachments')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'List the attachments of a human task' })
  listTaskAttachments(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.workflowService.listTaskAttachments(
      id,
      req.user.organization_id,
    );
  }

  @Post('tasks/:id/attachments')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Attach a file to a human task' })
  addTaskAttachment(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: TaskAttachmentDto,
  ) {
    return this.workflowService.addTaskAttachment(
      id,
      req.user.organization_id,
      req.user.id,
      dto,
    );
  }

  // ==================== SCHEDULING ====================

  @Post('schedules')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Create a cron schedule for a workflow' })
  createSchedule(@Req() req: any, @Body() dto: CreateScheduleDto) {
    return this.workflowService.createSchedule(
      req.user.organization_id,
      req.user.id,
      dto,
    );
  }

  @Get('schedules')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'List workflow schedules' })
  getSchedules(@Req() req: any, @Query() query: ScheduleListQueryDto) {
    return this.workflowService.getSchedules(
      req.user.organization_id,
      query.workflowId,
    );
  }

  @Put('schedules/:id/toggle')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Activate or deactivate a workflow schedule' })
  toggleSchedule(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ToggleScheduleDto,
  ) {
    return this.workflowService.toggleSchedule(
      id,
      req.user.organization_id,
      req.user.id,
      dto.isActive === true,
    );
  }

  // ==================== ANALYTICS ====================

  @Get('workflows/:id/analytics')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'Execution analytics of a workflow' })
  getWorkflowAnalytics(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: WorkflowAnalyticsQueryDto,
  ) {
    return this.workflowService.getWorkflowAnalytics(
      id,
      req.user.organization_id,
      query.days,
    );
  }
}
