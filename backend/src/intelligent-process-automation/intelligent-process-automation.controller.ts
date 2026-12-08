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
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { OrganizationContext } from '../iam/decorators/organization-context.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { IpaService } from './services/ipa.service';
import {
  CreateProcessDto,
  UpdateProcessDto,
  ProcessListQueryDto,
  ExecuteProcessDto,
  ProcessExecutionListQueryDto,
  TaskListQueryDto,
  CompleteTaskDto,
  CreateBotDto,
  UpdateBotDto,
  BotListQueryDto,
  CreateTemplateDto,
  TemplateListQueryDto,
  AnalyticsQueryDto,
} from './dto/ipa.dto';
import { ProcessStatus, ExecutionStatus, TaskStatus, BotStatus } from './entities/ipa.entity';

@ApiTags('Intelligent Process Automation (IPA)')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('intelligent-process-automation')
export class IpaController {
  constructor(private readonly ipaService: IpaService) {}

  @Post('processes')
  @ApiOperation({ summary: 'Create a new process' })
  @ApiResponse({ status: 201, description: 'Process created successfully' })
  async createProcess(
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: any,
    @Body() dto: CreateProcessDto,
  ) {
    return this.ipaService.createProcess(organizationId, user.id, dto);
  }

  @Get('processes')
  @ApiOperation({ summary: 'List processes with filters' })
  @ApiResponse({ status: 200, description: 'List of processes' })
  async listProcesses(
    @OrganizationContext() organizationId: string,
    @Query() query: ProcessListQueryDto,
  ) {
    return this.ipaService.listProcesses(organizationId, query);
  }

  @Get('processes/statistics')
  @ApiOperation({ summary: 'Get IPA statistics' })
  @ApiResponse({ status: 200, description: 'Statistics overview' })
  async getStatistics(@OrganizationContext() organizationId: string) {
    return this.ipaService.getStatistics(organizationId);
  }

  @Get('processes/:id')
  @ApiOperation({ summary: 'Get process by ID' })
  @ApiResponse({ status: 200, description: 'Process details' })
  async getProcess(
    @OrganizationContext() organizationId: string,
    @Param('id') processId: string,
  ) {
    return this.ipaService.getProcess(organizationId, processId);
  }

  @Put('processes/:id')
  @ApiOperation({ summary: 'Update process' })
  @ApiResponse({ status: 200, description: 'Process updated successfully' })
  async updateProcess(
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: any,
    @Param('id') processId: string,
    @Body() dto: UpdateProcessDto,
  ) {
    return this.ipaService.updateProcess(organizationId, processId, user.id, dto);
  }

  @Post('processes/:id/publish')
  @ApiOperation({ summary: 'Publish process (activate)' })
  @ApiResponse({ status: 200, description: 'Process published' })
  async publishProcess(
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: any,
    @Param('id') processId: string,
  ) {
    return this.ipaService.publishProcess(organizationId, processId, user.id);
  }

  @Post('processes/execute')
  @ApiOperation({ summary: 'Execute a process' })
  @ApiResponse({ status: 201, description: 'Execution started' })
  async executeProcess(
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: any,
    @Body() dto: ExecuteProcessDto,
  ) {
    return this.ipaService.executeProcess(organizationId, user.id, dto);
  }

  @Get('processes/:id/executions')
  @ApiOperation({ summary: 'List process executions' })
  @ApiResponse({ status: 200, description: 'List of executions' })
  async listExecutions(
    @OrganizationContext() organizationId: string,
    @Param('id') processId: string,
    @Query() query: ProcessExecutionListQueryDto,
  ) {
    return this.ipaService.listExecutions(organizationId, { ...query, processId });
  }

  @Get('executions')
  @ApiOperation({ summary: 'List all executions' })
  @ApiResponse({ status: 200, description: 'List of executions' })
  async listAllExecutions(
    @OrganizationContext() organizationId: string,
    @Query() query: ProcessExecutionListQueryDto,
  ) {
    return this.ipaService.listExecutions(organizationId, query);
  }

  @Get('executions/:id')
  @ApiOperation({ summary: 'Get execution by ID' })
  @ApiResponse({ status: 200, description: 'Execution details' })
  async getExecution(
    @OrganizationContext() organizationId: string,
    @Param('id') executionId: string,
  ) {
    return this.ipaService.getExecution(organizationId, executionId);
  }

  @Post('executions/:id/cancel')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Cancel execution' })
  @ApiResponse({ status: 200, description: 'Execution cancelled' })
  async cancelExecution(
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: any,
    @Param('id') executionId: string,
  ) {
    return this.ipaService.cancelExecution(organizationId, executionId, user.id);
  }

  @Post('executions/:id/retry')
  @ApiOperation({ summary: 'Retry failed execution' })
  @ApiResponse({ status: 201, description: 'Execution retried' })
  async retryExecution(
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: any,
    @Param('id') executionId: string,
  ) {
    return this.ipaService.retryExecution(organizationId, executionId, user.id);
  }

  @Get('executions/:id/tasks')
  @ApiOperation({ summary: 'Get tasks for execution' })
  @ApiResponse({ status: 200, description: 'List of tasks' })
  async getExecutionTasks(
    @OrganizationContext() organizationId: string,
    @Param('id') executionId: string,
  ) {
    return this.ipaService.getExecutionTasks(organizationId, executionId);
  }

  @Get('tasks')
  @ApiOperation({ summary: 'List tasks with filters' })
  @ApiResponse({ status: 200, description: 'List of tasks' })
  async listTasks(
    @OrganizationContext() organizationId: string,
    @Query() query: TaskListQueryDto,
  ) {
    return this.ipaService.listTasks(organizationId, query);
  }

  @Get('tasks/:id')
  @ApiOperation({ summary: 'Get task by ID' })
  @ApiResponse({ status: 200, description: 'Task details' })
  async getTask(
    @OrganizationContext() organizationId: string,
    @Param('id') taskId: string,
  ) {
    return this.ipaService.getTask(organizationId, taskId);
  }

  @Post('tasks/:id/complete')
  @ApiOperation({ summary: 'Complete a task' })
  @ApiResponse({ status: 200, description: 'Task completed' })
  async completeTask(
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: any,
    @Param('id') taskId: string,
    @Body() dto: CompleteTaskDto,
  ) {
    return this.ipaService.completeTask(organizationId, taskId, user.id, dto);
  }

  @Post('bots')
  @ApiOperation({ summary: 'Create a new bot' })
  @ApiResponse({ status: 201, description: 'Bot created successfully' })
  async createBot(
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: any,
    @Body() dto: CreateBotDto,
  ) {
    return this.ipaService.createBot(organizationId, user.id, dto);
  }

  @Get('bots')
  @ApiOperation({ summary: 'List bots with filters' })
  @ApiResponse({ status: 200, description: 'List of bots' })
  async listBots(
    @OrganizationContext() organizationId: string,
    @Query() query: BotListQueryDto,
  ) {
    return this.ipaService.listBots(organizationId, query);
  }

  @Get('bots/:id')
  @ApiOperation({ summary: 'Get bot by ID' })
  @ApiResponse({ status: 200, description: 'Bot details' })
  async getBot(
    @OrganizationContext() organizationId: string,
    @Param('id') botId: string,
  ) {
    return this.ipaService.getBot(organizationId, botId);
  }

  @Put('bots/:id')
  @ApiOperation({ summary: 'Update bot' })
  @ApiResponse({ status: 200, description: 'Bot updated successfully' })
  async updateBot(
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: any,
    @Param('id') botId: string,
    @Body() dto: UpdateBotDto,
  ) {
    return this.ipaService.updateBot(organizationId, botId, user.id, dto);
  }

  @Post('bots/:id/heartbeat')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Bot heartbeat' })
  @ApiResponse({ status: 200, description: 'Heartbeat recorded' })
  async botHeartbeat(
    @Param('id') botId: string,
    @Body() body: { status: BotStatus; currentExecutionId?: string; currentTaskId?: string },
  ) {
    return this.ipaService.botHeartbeat(botId, body.status, body.currentExecutionId, body.currentTaskId);
  }

  @Post('templates')
  @ApiOperation({ summary: 'Create a process template' })
  @ApiResponse({ status: 201, description: 'Template created successfully' })
  async createTemplate(
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: any,
    @Body() dto: CreateTemplateDto,
  ) {
    return this.ipaService.createTemplate(organizationId, user.id, dto);
  }

  @Get('templates')
  @ApiOperation({ summary: 'List templates with filters' })
  @ApiResponse({ status: 200, description: 'List of templates' })
  async listTemplates(
    @OrganizationContext() organizationId: string,
    @Query() query: TemplateListQueryDto,
  ) {
    return this.ipaService.listTemplates(organizationId, query);
  }

  @Post('templates/:id/create-process')
  @ApiOperation({ summary: 'Create process from template' })
  @ApiResponse({ status: 201, description: 'Process created from template' })
  async createProcessFromTemplate(
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: any,
    @Param('id') templateId: string,
    @Body('parameters') parameters: Record<string, any>,
  ) {
    return this.ipaService.createProcessFromTemplate(organizationId, user.id, templateId, parameters);
  }

  @Post('analytics')
  @ApiOperation({ summary: 'Get process analytics' })
  @ApiResponse({ status: 200, description: 'Analytics data' })
  async getAnalytics(
    @OrganizationContext() organizationId: string,
    @Body() dto: AnalyticsQueryDto,
  ) {
    return this.ipaService.getAnalytics(organizationId, dto);
  }
}