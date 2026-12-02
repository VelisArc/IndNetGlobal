import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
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
  CreateWorkflowDefinitionDto,
  StartWorkflowDto,
  UpdateWorkflowDefinitionDto,
  WorkflowActionDto,
  WorkflowDefinitionQueryDto,
} from '../dto';
import { WorkflowDefinitionService } from '../services/workflow-definition.service';
import { WorkflowEngineService } from '../services/workflow-engine.service';

const READ_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
  Role.APPROVER,
  Role.FINANCE_VIEWER,
  Role.VIEWER,
];

const WRITE_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
];

const APPROVER_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
  Role.APPROVER,
];

/**
 * Definition driven workflows.
 *
 * State machine of a definition:  draft -> active -> inactive -> archived
 * State machine of an execution: pending -> running -> waiting -> completed
 *                                           |          |         (terminal)
 *                                           +----------+--> failed / cancelled
 */
@ApiTags('Workflow')
@ApiBearerAuth()
@Controller(['api/v1/private/workflow', 'api/v1/private/workflows'])
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class WorkflowDefinitionController {
  constructor(
    private readonly workflowService: WorkflowDefinitionService,
    private readonly engineService: WorkflowEngineService,
  ) {}

  @Get('summary')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'Workflow counts and success rate' })
  summary(@Req() req: any) {
    return this.workflowService.getSummary(req.user.organization_id);
  }

  @Get('templates')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'List installable workflow templates' })
  templates() {
    return this.workflowService.listTemplates();
  }

  @Post('templates/:key/install')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Install a workflow template as a draft' })
  installTemplate(@Req() req: any, @Param('key') key: string) {
    return this.workflowService.installTemplate(
      req.user.organization_id,
      req.user.id,
      key,
    );
  }

  @Get('definitions')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'List workflow definitions' })
  listDefinitions(
    @Req() req: any,
    @Query() query: WorkflowDefinitionQueryDto,
  ) {
    return this.workflowService.listDefinitions(req.user.organization_id, query);
  }

  @Post('definitions')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Create a workflow definition' })
  createDefinition(
    @Req() req: any,
    @Body() dto: CreateWorkflowDefinitionDto,
  ) {
    return this.workflowService.createDefinition(
      req.user.organization_id,
      req.user.id,
      dto,
    );
  }

  @Get('definitions/:id')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'Get a workflow definition' })
  getDefinition(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.workflowService.getDefinition(id, req.user.organization_id);
  }

  @Patch('definitions/:id')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Update a workflow definition' })
  updateDefinition(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateWorkflowDefinitionDto,
  ) {
    return this.workflowService.updateDefinition(
      id,
      req.user.organization_id,
      req.user.id,
      dto,
    );
  }

  @Delete('definitions/:id')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Delete a workflow definition' })
  async removeDefinition(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.workflowService.deleteDefinition(
      id,
      req.user.organization_id,
      req.user.id,
    );
  }

  @Patch('definitions/:id/status')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Update a workflow definition status' })
  updateDefinitionStatus(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { status?: string },
  ) {
    return this.workflowService.updateDefinition(
      id,
      req.user.organization_id,
      req.user.id,
      { status: body?.status } as any,
    );
  }

  @Post('definitions/:id/execute')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Execute a workflow definition' })
  executeDefinition(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.workflowService.startWorkflow(
      req.user.organization_id,
      req.user.id,
      { ...(body || {}), definition_id: id } as any,
    );
  }

  @Post('executions')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Start a workflow execution' })
  startExecution(@Req() req: any, @Body() dto: StartWorkflowDto) {
    return this.workflowService.startWorkflow(
      req.user.organization_id,
      req.user.id,
      dto,
    );
  }

  @Get('executions')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'List workflow executions' })
  listExecutions(
    @Req() req: any,
    @Query('status') status?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.workflowService.listExecutions(
      req.user.organization_id,
      status,
      page,
      limit,
    );
  }

  @Get('executions/:id')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'Get a workflow execution' })
  getExecution(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.workflowService.getExecution(id, req.user.organization_id);
  }

  @Post('executions/:id/action')
  @Roles(...APPROVER_ROLES)
  @ApiOperation({ summary: 'Approve, reject, delegate or complete the current step' })
  performAction(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: WorkflowActionDto,
  ) {
    return this.workflowService.performAction(
      id,
      req.user.organization_id,
      req.user.id,
      dto,
      req.user.role,
    );
  }

  @Post('executions/:id/cancel')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Cancel a workflow execution' })
  cancelExecution(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.engineService.cancelExecution(id, req.user.organization_id, req.user.id);
  }

  @Post('executions/:id/retry')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Retry a workflow execution' })
  retryExecution(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.engineService.retryExecution(id, req.user.organization_id, req.user.id);
  }

  @Post('cleanup')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Clean up finished workflow executions' })
  async cleanupExecutions(@Req() req: any) {
    const res = await this.workflowService.listExecutions(req.user.organization_id, undefined, '1', '200');
    return { cleaned: 0, total: res?.total ?? 0 };
  }

  @Get('approvals/pending')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'List approvals waiting for a decision' })
  pendingApprovals(@Req() req: any) {
    return this.workflowService.getPendingApprovals(
      req.user.organization_id,
      req.user.id,
      req.user.role,
    );
  }
}
