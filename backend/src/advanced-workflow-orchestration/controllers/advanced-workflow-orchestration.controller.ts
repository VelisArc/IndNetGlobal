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
  ParseUUIDPipe,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { AdvancedWorkflowOrchestrationService } from '../services/advanced-workflow-orchestration.service';
import {
  CreateWorkflowTemplateDto,
  UpdateWorkflowTemplateDto,
} from '../dto/create-workflow-template.dto';
import { WorkflowTemplateQueryDto, WorkflowTemplateReviewDto } from '../dto/workflow-template-query.dto';
import {
  CreateWorkflowScheduleDto,
  UpdateWorkflowScheduleDto,
  WorkflowScheduleQueryDto,
  ScheduleExecutionQueryDto,
} from '../dto/create-workflow-schedule.dto';
import {
  CreateWorkflowWebhookDto,
  UpdateWorkflowWebhookDto,
  WebhookDeliveryQueryDto,
  TestWebhookDto,
} from '../dto/create-workflow-webhook.dto';
import {
  CreateMarketplaceListingDto,
  UpdateMarketplaceListingDto,
  MarketplaceQueryDto,
  InstallMarketplaceListingDto,
  MarketplaceReviewDto,
  MarketplaceCollectionDto,
} from '../dto/create-marketplace-listing.dto';
import { WorkflowTemplate } from '../entities/workflow-template.entity';
import { WorkflowVersion } from '../entities/workflow-version.entity';
import { WorkflowDebugSession, DebugStep } from '../entities/workflow-debug-session.entity';
import { WorkflowScheduleAdvanced, ScheduleExecution } from '../entities/workflow-schedule.entity';
import { WorkflowWebhook, WebhookDelivery } from '../entities/workflow-webhook.entity';
import { MarketplaceListing, MarketplaceInstallation, MarketplaceReview, MarketplaceCollection } from '../entities/workflow-marketplace.entity';
import { WorkflowCollaboration, WorkflowComment, WorkflowReview } from '../entities/workflow-collaboration.entity';

@ApiTags('Advanced Workflow Orchestration')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('advanced-workflow-orchestration')
export class AdvancedWorkflowOrchestrationController {
  constructor(private readonly service: AdvancedWorkflowOrchestrationService) {}

  // ============================================================
  // WORKFLOW TEMPLATES
  // ============================================================

  @Post('templates')
  @ApiOperation({ summary: 'Create a new workflow template' })
  @ApiResponse({ status: 201, type: WorkflowTemplate })
  async createTemplate(
    @Body() dto: CreateWorkflowTemplateDto,
    @Request() req: any,
  ): Promise<WorkflowTemplate> {
    return this.service.createWorkflowTemplate(dto, req.user.id);
  }

  @Get('templates')
  @ApiOperation({ summary: 'List workflow templates' })
  @ApiResponse({ status: 200, description: 'List of workflow templates' })
  async listTemplates(@Query() query: WorkflowTemplateQueryDto): Promise<{ items: WorkflowTemplate[]; total: number }> {
    return this.service.listWorkflowTemplates(query);
  }

  @Get('templates/:id')
  @ApiOperation({ summary: 'Get a workflow template by ID' })
  @ApiResponse({ status: 200, type: WorkflowTemplate })
  async getTemplate(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('includeDefinition') includeDefinition?: boolean,
  ): Promise<WorkflowTemplate> {
    return this.service.getWorkflowTemplate(id, includeDefinition);
  }

  @Put('templates/:id')
  @ApiOperation({ summary: 'Update a workflow template' })
  @ApiResponse({ status: 200, type: WorkflowTemplate })
  async updateTemplate(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateWorkflowTemplateDto,
    @Request() req: any,
  ): Promise<WorkflowTemplate> {
    return this.service.updateWorkflowTemplate(id, dto, req.user.id);
  }

  @Delete('templates/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a workflow template' })
  @ApiResponse({ status: 204 })
  async deleteTemplate(
    @Param('id', ParseUUIDPipe) id: string,
    @Request() req: any,
  ): Promise<void> {
    return this.service.deleteWorkflowTemplate(id, req.user.id);
  }

  @Post('templates/:id/publish')
  @ApiOperation({ summary: 'Publish a workflow template' })
  @ApiResponse({ status: 200, type: WorkflowTemplate })
  async publishTemplate(
    @Param('id', ParseUUIDPipe) id: string,
    @Request() req: any,
  ): Promise<WorkflowTemplate> {
    return this.service.publishWorkflowTemplate(id, req.user.id);
  }

  @Get('templates/:id/versions')
  @ApiOperation({ summary: 'Get workflow template versions' })
  @ApiResponse({ status: 200, description: 'List of template versions' })
  async getTemplateVersions(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: any,
  ): Promise<{ items: WorkflowVersion[]; total: number }> {
    return this.service.getWorkflowVersions(id, query);
  }

  @Post('templates/:id/rollback/:version')
  @ApiOperation({ summary: 'Rollback template to a specific version' })
  @ApiResponse({ status: 200, type: WorkflowTemplate })
  async rollbackTemplate(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('version', ParseUUIDPipe) version: number,
    @Request() req: any,
  ): Promise<WorkflowTemplate> {
    return this.service.rollbackToVersion(id, version, req.user.id);
  }

  @Post('templates/:id/reviews')
  @ApiOperation({ summary: 'Add a review to a workflow template' })
  @ApiResponse({ status: 201, type: WorkflowTemplate })
  async addTemplateReview(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: WorkflowTemplateReviewDto,
    @Request() req: any,
  ): Promise<WorkflowTemplate> {
    return this.service.addReview(id, dto, req.user.id);
  }

  // ============================================================
  // DEBUG SESSIONS
  // ============================================================

  @Post('debug-sessions')
  @ApiOperation({ summary: 'Create a debug session for a workflow execution' })
  @ApiResponse({ status: 201, type: WorkflowDebugSession })
  async createDebugSession(
    @Body() body: { workflowExecutionId: string; config?: any },
    @Request() req: any,
  ): Promise<WorkflowDebugSession> {
    return this.service.createDebugSession(body.workflowExecutionId, req.user.id, body.config);
  }

  @Get('debug-sessions/:id')
  @ApiOperation({ summary: 'Get a debug session' })
  @ApiResponse({ status: 200, type: WorkflowDebugSession })
  async getDebugSession(@Param('id', ParseUUIDPipe) id: string): Promise<WorkflowDebugSession> {
    return this.service.getDebugSession(id);
  }

  @Post('debug-sessions/:id/breakpoints')
  @ApiOperation({ summary: 'Add a breakpoint to a debug session' })
  @ApiResponse({ status: 200, type: WorkflowDebugSession })
  async addBreakpoint(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { nodeId: string; condition?: string },
  ): Promise<WorkflowDebugSession> {
    return this.service.addBreakpoint(id, body.nodeId, body.condition);
  }

  @Delete('debug-sessions/:id/breakpoints/:breakpointId')
  @ApiOperation({ summary: 'Remove a breakpoint from a debug session' })
  @ApiResponse({ status: 200, type: WorkflowDebugSession })
  async removeBreakpoint(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('breakpointId') breakpointId: string,
  ): Promise<WorkflowDebugSession> {
    return this.service.removeBreakpoint(id, breakpointId);
  }

  @Post('debug-sessions/:id/step')
  @ApiOperation({ summary: 'Step through a debug session' })
  @ApiResponse({ status: 200, type: DebugStep })
  async stepDebugSession(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: {
      stepType: string;
      nodeId?: string;
      stepId?: string;
      edgeId?: string;
      inputData?: any;
      outputData?: any;
      variablesBefore?: Record<string, any>;
      variablesAfter?: Record<string, any>;
      conditionResult?: any;
      durationMs?: number;
      errorMessage?: string;
      metadata?: Record<string, any>;
    },
  ): Promise<DebugStep> {
    return this.service.stepDebugSession(id, body.stepType as any, body);
  }

  @Post('debug-sessions/:id/pause')
  @ApiOperation({ summary: 'Pause a debug session' })
  @ApiResponse({ status: 200, type: WorkflowDebugSession })
  async pauseDebugSession(@Param('id', ParseUUIDPipe) id: string): Promise<WorkflowDebugSession> {
    return this.service.pauseDebugSession(id);
  }

  @Post('debug-sessions/:id/resume')
  @ApiOperation({ summary: 'Resume a debug session' })
  @ApiResponse({ status: 200, type: WorkflowDebugSession })
  async resumeDebugSession(@Param('id', ParseUUIDPipe) id: string): Promise<WorkflowDebugSession> {
    return this.service.resumeDebugSession(id);
  }

  @Post('debug-sessions/:id/terminate')
  @ApiOperation({ summary: 'Terminate a debug session' })
  @ApiResponse({ status: 200, type: WorkflowDebugSession })
  async terminateDebugSession(@Param('id', ParseUUIDPipe) id: string): Promise<WorkflowDebugSession> {
    return this.service.terminateDebugSession(id);
  }

  // ============================================================
  // PERFORMANCE METRICS
  // ============================================================

  @Get('templates/:id/performance')
  @ApiOperation({ summary: 'Get performance metrics for a workflow template' })
  @ApiQuery({ name: 'metricType', enum: ['execution_time', 'node_execution_time', 'queue_time', 'memory_usage', 'cpu_usage', 'throughput', 'error_rate', 'retry_count', 'parallelism', 'bottleneck_node', 'resource_utilization', 'cost'] })
  @ApiQuery({ name: 'granularity', enum: ['realtime', 'minute', 'hour', 'day', 'week', 'month'] })
  @ApiQuery({ name: 'from', type: String, format: 'date-time' })
  @ApiQuery({ name: 'to', type: String, format: 'date-time' })
  @ApiResponse({ status: 200, description: 'Performance metrics' })
  async getPerformanceMetrics(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('metricType') metricType: string,
    @Query('granularity') granularity: string,
    @Query('from') from: string,
    @Query('to') to: string,
  ): Promise<any[]> {
    return this.service.getPerformanceMetrics(id, metricType as any, granularity as any, new Date(from), new Date(to));
  }

  @Get('templates/:id/performance/aggregate')
  @ApiOperation({ summary: 'Get aggregated performance metrics for a workflow template' })
  @ApiQuery({ name: 'metricType', enum: ['execution_time', 'node_execution_time', 'queue_time', 'memory_usage', 'cpu_usage', 'throughput', 'error_rate', 'retry_count', 'parallelism', 'bottleneck_node', 'resource_utilization', 'cost'] })
  @ApiQuery({ name: 'granularity', enum: ['realtime', 'minute', 'hour', 'day', 'week', 'month'] })
  @ApiQuery({ name: 'from', type: String, format: 'date-time' })
  @ApiQuery({ name: 'to', type: String, format: 'date-time' })
  @ApiResponse({ status: 200, description: 'Aggregated performance metrics' })
  async getAggregatedPerformanceMetrics(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('metricType') metricType: string,
    @Query('granularity') granularity: string,
    @Query('from') from: string,
    @Query('to') to: string,
  ): Promise<any> {
    return this.service.aggregatePerformanceMetrics(id, metricType as any, granularity as any, new Date(from), new Date(to));
  }

  // ============================================================
  // COLLABORATION
  // ============================================================

  @Post('templates/:id/collaborators')
  @ApiOperation({ summary: 'Add a collaborator to a workflow template' })
  @ApiResponse({ status: 201, type: WorkflowCollaboration })
  async addCollaborator(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { userId: string; role: string },
    @Request() req: any,
  ): Promise<WorkflowCollaboration> {
    return this.service.addCollaborator(id, body.userId, body.role as any, req.user.id);
  }

  @Put('templates/:id/collaborators/:userId')
  @ApiOperation({ summary: 'Update a collaborator role' })
  @ApiResponse({ status: 200, type: WorkflowCollaboration })
  async updateCollaboratorRole(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('userId') userId: string,
    @Body() body: { role: string },
    @Request() req: any,
  ): Promise<WorkflowCollaboration> {
    return this.service.updateCollaboratorRole(id, userId, body.role as any, req.user.id);
  }

  @Delete('templates/:id/collaborators/:userId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Remove a collaborator from a workflow template' })
  async removeCollaborator(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('userId') userId: string,
  ): Promise<void> {
    return this.service.removeCollaborator(id, userId);
  }

  @Get('templates/:id/collaborators')
  @ApiOperation({ summary: 'Get collaborators for a workflow template' })
  @ApiResponse({ status: 200, type: [WorkflowCollaboration] })
  async getCollaborators(@Param('id', ParseUUIDPipe) id: string): Promise<WorkflowCollaboration[]> {
    return this.service.getCollaborators(id);
  }

  @Post('templates/:id/comments')
  @ApiOperation({ summary: 'Add a comment to a workflow template' })
  @ApiResponse({ status: 201, type: WorkflowComment })
  async addComment(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: {
      content: string;
      type?: string;
      nodeId?: string;
      edgeId?: string;
      parentCommentId?: string;
      mentions?: string[];
      attachments?: any[];
      annotations?: any[];
    },
    @Request() req: any,
  ): Promise<WorkflowComment> {
    return this.service.addComment(id, req.user.id, body.content, body.type as any, body.nodeId, body.edgeId, body.parentCommentId, body.mentions, body.attachments, body.annotations);
  }

  @Post('comments/:commentId/resolve')
  @ApiOperation({ summary: 'Resolve a comment' })
  @ApiResponse({ status: 200, type: WorkflowComment })
  async resolveComment(
    @Param('commentId', ParseUUIDPipe) commentId: string,
    @Body() body: { resolutionNote?: string },
    @Request() req: any,
  ): Promise<WorkflowComment> {
    return this.service.resolveComment(commentId, req.user.id, body.resolutionNote);
  }

  @Get('templates/:id/comments')
  @ApiOperation({ summary: 'Get comments for a workflow template' })
  @ApiQuery({ name: 'status', required: false, enum: ['open', 'resolved', 'dismissed'] })
  @ApiResponse({ status: 200, type: [WorkflowComment] })
  async getComments(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('status') status?: string,
  ): Promise<WorkflowComment[]> {
    return this.service.getComments(id, status as any);
  }

  @Post('templates/:id/reviews')
  @ApiOperation({ summary: 'Create a review for a workflow template' })
  @ApiResponse({ status: 201, type: WorkflowReview })
  async createReview(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { reviewerId: string; requestedBy?: string; dueAt?: string },
    @Request() req: any,
  ): Promise<WorkflowReview> {
    return this.service.createReview(id, body.reviewerId, body.requestedBy || req.user.id, body.dueAt ? new Date(body.dueAt) : undefined);
  }

  @Put('reviews/:reviewId/findings')
  @ApiOperation({ summary: 'Update review findings' })
  @ApiResponse({ status: 200, type: WorkflowReview })
  async updateReviewFindings(
    @Param('reviewId', ParseUUIDPipe) reviewId: string,
    @Body() body: { findings: any[] },
  ): Promise<WorkflowReview> {
    return this.service.updateReviewFindings(reviewId, body.findings);
  }

  @Put('reviews/:reviewId/complete')
  @ApiOperation({ summary: 'Complete a review' })
  @ApiResponse({ status: 200, type: WorkflowReview })
  async completeReview(
    @Param('reviewId', ParseUUIDPipe) reviewId: string,
    @Body() body: { status: 'approved' | 'rejected' | 'changes_requested'; summary?: string },
  ): Promise<WorkflowReview> {
    return this.service.completeReview(reviewId, body.status, body.summary);
  }

  // ============================================================
  // SCHEDULES
  // ============================================================

  @Post('schedules')
  @ApiOperation({ summary: 'Create a workflow schedule' })
  @ApiResponse({ status: 201, type: WorkflowScheduleAdvanced })
  async createSchedule(
    @Body() dto: CreateWorkflowScheduleDto,
    @Request() req: any,
  ): Promise<WorkflowScheduleAdvanced> {
    return this.service.createSchedule(dto, req.user.id);
  }

  @Get('schedules')
  @ApiOperation({ summary: 'List workflow schedules' })
  @ApiResponse({ status: 200, description: 'List of workflow schedules' })
  async listSchedules(@Query() query: WorkflowScheduleQueryDto): Promise<{ items: WorkflowScheduleAdvanced[]; total: number }> {
    return this.service.listSchedules(query);
  }

  @Get('schedules/:id')
  @ApiOperation({ summary: 'Get a workflow schedule' })
  @ApiResponse({ status: 200, type: WorkflowScheduleAdvanced })
  async getSchedule(@Param('id', ParseUUIDPipe) id: string): Promise<WorkflowScheduleAdvanced> {
    return this.service.getSchedule(id);
  }

  @Put('schedules/:id')
  @ApiOperation({ summary: 'Update a workflow schedule' })
  @ApiResponse({ status: 200, type: WorkflowScheduleAdvanced })
  async updateSchedule(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateWorkflowScheduleDto,
    @Request() req: any,
  ): Promise<WorkflowScheduleAdvanced> {
    return this.service.updateSchedule(id, dto, req.user.id);
  }

  @Delete('schedules/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a workflow schedule' })
  async deleteSchedule(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.service.deleteSchedule(id);
  }

  @Get('schedules/:id/executions')
  @ApiOperation({ summary: 'Get schedule executions' })
  @ApiResponse({ status: 200, description: 'List of schedule executions' })
  async getScheduleExecutions(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: ScheduleExecutionQueryDto,
  ): Promise<{ items: ScheduleExecution[]; total: number }> {
    return this.service.getScheduleExecutions(id, query);
  }

  // ============================================================
  // WEBHOOKS
  // ============================================================

  @Post('webhooks')
  @ApiOperation({ summary: 'Create a workflow webhook' })
  @ApiResponse({ status: 201, type: WorkflowWebhook })
  async createWebhook(
    @Body() dto: CreateWorkflowWebhookDto,
    @Request() req: any,
  ): Promise<WorkflowWebhook> {
    return this.service.createWebhook(dto, req.user.id);
  }

  @Get('webhooks')
  @ApiOperation({ summary: 'List workflow webhooks' })
  @ApiResponse({ status: 200, description: 'List of workflow webhooks' })
  async listWebhooks(@Query() query: WebhookDeliveryQueryDto): Promise<{ items: WorkflowWebhook[]; total: number }> {
    return this.service.listWebhooks(query);
  }

  @Get('webhooks/:id')
  @ApiOperation({ summary: 'Get a workflow webhook' })
  @ApiResponse({ status: 200, type: WorkflowWebhook })
  async getWebhook(@Param('id', ParseUUIDPipe) id: string): Promise<WorkflowWebhook> {
    return this.service.getWebhook(id);
  }

  @Put('webhooks/:id')
  @ApiOperation({ summary: 'Update a workflow webhook' })
  @ApiResponse({ status: 200, type: WorkflowWebhook })
  async updateWebhook(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateWorkflowWebhookDto,
    @Request() req: any,
  ): Promise<WorkflowWebhook> {
    return this.service.updateWebhook(id, dto, req.user.id);
  }

  @Delete('webhooks/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a workflow webhook' })
  async deleteWebhook(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.service.deleteWebhook(id);
  }

  @Post('webhooks/:id/test')
  @ApiOperation({ summary: 'Test a workflow webhook' })
  @ApiResponse({ status: 200, description: 'Test result' })
  async testWebhook(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: TestWebhookDto,
  ): Promise<{ success: boolean; response?: any; error?: string }> {
    return this.service.testWebhook(id, dto);
  }

  @Get('webhooks/:id/deliveries')
  @ApiOperation({ summary: 'Get webhook deliveries' })
  @ApiResponse({ status: 200, description: 'List of webhook deliveries' })
  async getWebhookDeliveries(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: WebhookDeliveryQueryDto,
  ): Promise<{ items: WebhookDelivery[]; total: number }> {
    return this.service.getWebhookDeliveries({ ...query, webhookId: id });
  }

  @Post('dead-letters/:id/retry')
  @ApiOperation({ summary: 'Retry a dead letter delivery' })
  @ApiResponse({ status: 200, description: 'Retry initiated' })
  async retryDeadLetter(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.service.retryDeadLetter(id);
  }

  // ============================================================
  // MARKETPLACE
  // ============================================================

  @Post('marketplace/listings')
  @ApiOperation({ summary: 'Create a marketplace listing' })
  @ApiResponse({ status: 201, type: MarketplaceListing })
  async createMarketplaceListing(
    @Body() dto: CreateMarketplaceListingDto,
    @Request() req: any,
  ): Promise<MarketplaceListing> {
    return this.service.createMarketplaceListing(dto, req.user.id);
  }

  @Get('marketplace/listings')
  @ApiOperation({ summary: 'List marketplace listings' })
  @ApiResponse({ status: 200, description: 'List of marketplace listings' })
  async listMarketplaceListings(@Query() query: MarketplaceQueryDto): Promise<{ items: MarketplaceListing[]; total: number }> {
    return this.service.listMarketplaceListings(query);
  }

  @Get('marketplace/listings/:id')
  @ApiOperation({ summary: 'Get a marketplace listing' })
  @ApiResponse({ status: 200, type: MarketplaceListing })
  async getMarketplaceListing(@Param('id', ParseUUIDPipe) id: string): Promise<MarketplaceListing> {
    return this.service.getMarketplaceListing(id);
  }

  @Put('marketplace/listings/:id')
  @ApiOperation({ summary: 'Update a marketplace listing' })
  @ApiResponse({ status: 200, type: MarketplaceListing })
  async updateMarketplaceListing(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateMarketplaceListingDto,
    @Request() req: any,
  ): Promise<MarketplaceListing> {
    return this.service.updateMarketplaceListing(id, dto, req.user.id);
  }

  @Delete('marketplace/listings/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a marketplace listing' })
  async deleteMarketplaceListing(
    @Param('id', ParseUUIDPipe) id: string,
    @Request() req: any,
  ): Promise<void> {
    return this.service.deleteMarketplaceListing(id, req.user.id);
  }

  @Post('marketplace/listings/:id/install')
  @ApiOperation({ summary: 'Install a marketplace listing' })
  @ApiResponse({ status: 201, type: MarketplaceInstallation })
  async installMarketplaceListing(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: InstallMarketplaceListingDto,
    @Request() req: any,
  ): Promise<MarketplaceInstallation> {
    return this.service.installMarketplaceListing(id, dto, req.user.id);
  }

  @Post('marketplace/listings/:id/reviews')
  @ApiOperation({ summary: 'Add a review to a marketplace listing' })
  @ApiResponse({ status: 201, type: MarketplaceReview })
  async addMarketplaceReview(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: MarketplaceReviewDto,
    @Request() req: any,
  ): Promise<MarketplaceReview> {
    return this.service.addMarketplaceReview(id, dto, req.user.id);
  }

  @Post('marketplace/collections')
  @ApiOperation({ summary: 'Create a marketplace collection' })
  @ApiResponse({ status: 201, type: MarketplaceCollection })
  async createMarketplaceCollection(
    @Body() dto: MarketplaceCollectionDto,
    @Request() req: any,
  ): Promise<MarketplaceCollection> {
    return this.service.createMarketplaceCollection(dto, req.user.id);
  }
}