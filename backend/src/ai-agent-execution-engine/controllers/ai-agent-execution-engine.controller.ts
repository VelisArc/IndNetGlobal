import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  Req,
  ParseUUIDPipe,
  HttpCode,
  HttpStatus,
  UseGuards,
  DefaultValuePipe,
  ParseIntPipe,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { Roles } from '../../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { OrgScopeGuard } from '../../guards/org-scope.guard';
import { OrganizationContext } from '../../iam/decorators/organization-context.decorator';

import { AiAgentExecutionEngineService } from '../services/ai-agent-execution-engine.service';
import {
  ExecuteExecutionDto,
  BatchExecuteDto,
  CancelExecutionDto,
  RescheduleExecutionDto,
  ExecutionStatusType as ExecutionStatus,
  ExecutionTriggerType as ExecutionTrigger,
} from '../dto/execute-execution.dto';

@ApiTags('AI Agent Execution Engine')
@ApiBearerAuth()
@Controller('api/v1/ai-execution-engine')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class AiAgentExecutionEngineController {
  constructor(
    private readonly executionEngineService: AiAgentExecutionEngineService,
  ) {}

  @Post('executions')
  @Roles('admin', 'owner', 'developer', 'operator')
  @ApiOperation({ summary: 'Execute an AI agent' })
  @ApiResponse({ status: 201, description: 'Execution started' })
  async executeExecution(
    @Body() dto: ExecuteExecutionDto,
    @Req() req: any,
    @OrganizationContext() organizationId: string,
  ) {
    return this.executionEngineService.executeExecution(organizationId, {
      installation_id: dto.installation_id,
      name: dto.name,
      input_data: dto.input_data,
      configuration: dto.configuration,
      context: dto.context,
      trigger: dto.trigger as any,
      priority: dto.priority,
      scheduled_at: dto.scheduled_at,
      timeout_ms: dto.timeout_ms,
      notifications: dto.notifications,
      correlation_id: dto.correlation_id,
      parent_execution_id: dto.parent_execution_id,
      tags: dto.tags,
    }, req.user.id);
  }

  @Post('executions/batch')
  @Roles('admin', 'owner', 'developer', 'operator')
  @ApiOperation({ summary: 'Batch execute multiple AI agents' })
  @ApiResponse({ status: 201, description: 'Batch execution started' })
  async batchExecute(
    @Body() dto: BatchExecuteDto,
    @Req() req: any,
    @OrganizationContext() organizationId: string,
  ) {
    return this.executionEngineService.executeBatch(
      organizationId,
      dto.installations.map(ins => ({
        installation_id: ins.installation_id,
        name: ins.name,
        input_data: ins.input_data,
        configuration: ins.configuration,
      })),
      req.user.id,
      {
        parallel: dto.parallel,
        stopOnError: dto.stop_on_error,
      },
    );
  }

  @Get('executions/:id')
  @Roles('admin', 'owner', 'developer', 'viewer', 'operator')
  @ApiOperation({ summary: 'Get execution details' })
  @ApiResponse({ status: 200, description: 'Execution found' })
  @ApiResponse({ status: 404, description: 'Execution not found' })
  async getExecution(
    @Param('id', ParseUUIDPipe) id: string,
    @OrganizationContext() organizationId: string,
  ) {
    return this.executionEngineService.getExecution(id, organizationId);
  }

  @Get('executions')
  @Roles('admin', 'owner', 'developer', 'viewer')
  @ApiOperation({ summary: 'List executions with filters' })
  @ApiQuery({ name: 'status', required: false, isArray: true })
  @ApiQuery({ name: 'trigger', required: false, isArray: true })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'search', required: false, type: String })
  async listExecutions(
    @Query('status') status?: ExecutionStatus[],
    @Query('trigger') trigger?: ExecutionTrigger[],
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page = 1,
    @Query('limit', new DefaultValuePipe(50), ParseIntPipe) limit = 50,
    @Query('search') search?: string,
    @OrganizationContext() organizationId?: string,
  ) {
    return this.executionEngineService.listExecutions(organizationId || '', {
      status: status as any,
      trigger: trigger as any,
      page,
      limit,
      search,
    });
  }

  @Get('executions/:id/logs')
  @Roles('admin', 'owner', 'developer', 'viewer', 'operator')
  @ApiOperation({ summary: 'Get execution logs' })
  @ApiQuery({ name: 'level', required: false })
  async getExecutionLogs(
    @Param('id', ParseUUIDPipe) id: string,
    @OrganizationContext() organizationId: string,
    @Query('level') level?: 'debug' | 'info' | 'warn' | 'error',
  ) {
    return this.executionEngineService.getExecutionLogs(id, organizationId, level);
  }

  @Get('executions/:id/metrics')
  @Roles('admin', 'owner', 'developer', 'viewer', 'operator')
  @ApiOperation({ summary: 'Get execution metrics' })
  async getExecutionMetrics(
    @Param('id', ParseUUIDPipe) id: string,
    @OrganizationContext() organizationId: string,
    @Query('metricTypes') metricTypes?: string[],
  ) {
    return this.executionEngineService.getExecutionMetrics(
      id,
      organizationId,
      metricTypes || undefined,
    );
  }

  @Post('executions/:id/cancel')
  @Roles('admin', 'owner', 'developer', 'operator')
  @ApiOperation({ summary: 'Cancel a running execution' })
  @ApiResponse({ status: 200, description: 'Execution cancelled' })
  async cancelExecution(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: any,
    @OrganizationContext() organizationId: string,
  ) {
    return this.executionEngineService.cancelExecution(id, organizationId, req.user.id);
  }

  @Post('executions/:id/retry')
  @Roles('admin', 'owner', 'developer', 'operator')
  @ApiOperation({ summary: 'Retry a failed execution' })
  @ApiQuery({ name: 'fromCheckpoint', required: false, type: Boolean })
  async retryExecution(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('fromCheckpoint', new DefaultValuePipe(false)) fromCheckpoint: boolean,
    @OrganizationContext() organizationId: string,
  ) {
    return this.executionEngineService.retryExecution(id, organizationId, { fromCheckpoint });
  }

  @Put('executions/:id/reschedule')
  @Roles('admin', 'owner', 'developer', 'operator')
  @ApiOperation({ summary: 'Reschedule an execution' })
  async rescheduleExecution(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RescheduleExecutionDto,
  ) {
    return this.executionEngineService.rescheduleExecution(id, dto);
  }

  @Get('monitoring/health')
  @Roles('admin', 'owner', 'developer', 'viewer')
  @ApiOperation({ summary: 'Get system health report' })
  async getHealthReport(
    @OrganizationContext() organizationId: string,
  ) {
    return this.executionEngineService.generateHealthReport(organizationId);
  }

  @Get('monitoring/dashboard')
  @Roles('admin', 'owner', 'developer', 'viewer')
  @ApiOperation({ summary: 'Get system metrics dashboard' })
  async getDashboard(
    @OrganizationContext() organizationId: string,
  ) {
    return this.executionEngineService.getSystemMetrics(organizationId);
  }

  @Get('monitoring/anomalies')
  @Roles('admin', 'owner', 'developer', 'viewer')
  @ApiOperation({ summary: 'Detect system anomalies' })
  async getAnomalies(
    @OrganizationContext() organizationId: string,
  ) {
    return this.executionEngineService.detectAnomalies(organizationId);
  }

  @Get('monitoring/queues')
  @Roles('admin', 'owner', 'developer', 'viewer')
  @ApiOperation({ summary: 'Get queue statistics' })
  async getQueueStats(
    @OrganizationContext() organizationId: string,
  ) {
    return this.executionEngineService.getQueueStats(organizationId);
  }

  // ============================================================================
  // CHECKPOINT ENDPOINTS
  // ============================================================================

  @Post('executions/:id/checkpoints')
  @Roles('admin', 'owner', 'developer', 'operator')
  @ApiOperation({ summary: 'Create a checkpoint for an execution' })
  async createCheckpoint(
    @Param('id', ParseUUIDPipe) executionId: string,
    @Body() body: { state: Record<string, any>; description?: string },
    @OrganizationContext() organizationId: string,
  ) {
    return this.executionEngineService.createCheckpoint(
      executionId,
      organizationId,
      body.state,
      body.description,
    );
  }

  @Get('executions/:id/checkpoints')
  @Roles('admin', 'owner', 'developer', 'viewer')
  @ApiOperation({ summary: 'List all checkpoints for an execution' })
  async listCheckpoints(
    @Param('id', ParseUUIDPipe) executionId: string,
    @OrganizationContext() organizationId: string,
  ) {
    return this.executionEngineService.listCheckpoints(executionId, organizationId);
  }

  @Post('executions/:id/resume')
  @Roles('admin', 'owner', 'developer', 'operator')
  @ApiOperation({ summary: 'Resume execution from a checkpoint' })
  async resumeFromCheckpoint(
    @Param('id', ParseUUIDPipe) executionId: string,
    @Body() body: { checkpoint_id: string },
    @OrganizationContext() organizationId: string,
  ) {
    return this.executionEngineService.resumeFromCheckpoint(
      executionId,
      organizationId,
      body.checkpoint_id,
    );
  }

  // ============================================================================
  // WORKFLOW ENDPOINTS
  // ============================================================================

  @Post('workflows')
  @Roles('admin', 'owner', 'developer', 'operator')
  @ApiOperation({ summary: 'Execute a workflow' })
  async executeWorkflow(
    @Body() dto: {
      workflow_id: string;
      trigger?: ExecutionTrigger;
      variables?: Record<string, any>;
      run_as_user_id?: string;
      dry_run?: boolean;
    },
    @Req() req: any,
    @OrganizationContext() organizationId: string,
  ) {
    return this.executionEngineService.executeWorkflow(
      organizationId,
      dto as any,
      req.user.id,
    );
  }

  // ============================================================================
  // EXECUTION TREE ENDPOINTS
  // ============================================================================

  @Get('executions/:id/tree')
  @Roles('admin', 'owner', 'developer', 'viewer')
  @ApiOperation({ summary: 'Get execution tree (parent and children)' })
  @ApiQuery({ name: 'deep', required: false, type: Boolean })
  async getExecutionTree(
    @Param('id', ParseUUIDPipe) executionId: string,
    @Query('deep', new DefaultValuePipe(false)) deep: boolean,
    @OrganizationContext() organizationId: string,
  ) {
    return this.executionEngineService.getExecutionTree(executionId, organizationId, deep);
  }

  // ============================================================================
  // BULK OPERATIONS
  // ============================================================================

  @Post('executions/bulk-update')
  @Roles('admin', 'owner', 'developer', 'operator')
  @ApiOperation({ summary: 'Bulk update execution statuses' })
  async bulkUpdateStatus(
    @Body() dto: {
      updates: Array<{ execution_id: string; status: ExecutionStatus; reason?: string }>;
    },
    @Req() req: any,
    @OrganizationContext() organizationId: string,
  ) {
    return this.executionEngineService.bulkUpdateStatus(
      organizationId,
      dto.updates as any,
      req.user.id,
    );
  }

  @Get('executions/detailed-metrics')
  @Roles('admin', 'owner', 'developer', 'viewer')
  @ApiOperation({ summary: 'Get detailed metrics across executions' })
  @ApiQuery({ name: 'organizationId', required: false })
  @ApiQuery({ name: 'metricType', required: false })
  async getDetailedMetrics(
    @Query('organizationId') organizationId?: string,
    @Query('metricType') metricType?: string,
  ) {
    if (!organizationId) return { data: [], total: 0 };
    return await this.executionEngineService.getExecutionMetrics(
      'all',
      organizationId,
      metricType ? [metricType] : undefined,
    );
  }

}
