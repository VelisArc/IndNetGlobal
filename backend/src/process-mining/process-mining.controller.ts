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
  BadRequestException,
  NotFoundException,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiQuery, ApiParam, ApiBody } from '@nestjs/swagger';
import { ProcessMiningService } from './process-mining.service';
import { CurrentOrganization } from '../auth/decorators/current-organization.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { ProcessMiningOrganizationGuard } from './process-mining-organization.guard';
import type { User } from '../iam/entities/user.entity';
import {
  ProcessModelEntity,
  ProcessModelType,
  ProcessModelStatus,
} from './entities/process-model.entity';
import {
  ProcessInstanceEntity,
  ProcessInstanceStatus,
} from './entities/process-instance.entity';
import {
  ProcessVariantEntity,
} from './entities/process-variant.entity';
import {
  ProcessAnalyticsEntity,
  AnalyticsType,
  AnalyticsStatus,
} from './entities/process-analytics.entity';

@ApiTags('Process Mining')
@UseGuards(JwtAuthGuard, ProcessMiningOrganizationGuard)
@Controller('api/v1/private/process-mining')
export class ProcessMiningController {
  constructor(private readonly service: ProcessMiningService) {}

  // ============================================================
  // Process Models
  // ============================================================

  @Get('sources')
  @ApiOperation({ summary: 'List organization-scoped event log sources and columns' })
  @ApiResponse({ status: 200, description: 'Available sources for process discovery' })
  async listEventLogSources() {
    return this.service.listEventLogSources();
  }

  @Post('models')
  @ApiOperation({ summary: 'Discover a new process model' })
  @ApiResponse({ status: 201, description: 'Process model discovery started' })
  async discoverProcess(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() user: User,
    @Body() body: {
      name: string;
      type: ProcessModelType;
      description?: string;
      event_log_source: string;
      case_id_column: string;
      activity_column: string;
      timestamp_column: string;
      resource_column?: string;
      filters?: any;
      time_range?: { from: string; to: string };
    },
  ): Promise<ProcessModelEntity> {
    if (!body.name) throw new BadRequestException('name is required');
    if (!body.type) throw new BadRequestException('type is required');
    if (!body.event_log_source) throw new BadRequestException('event_log_source is required');
    if (!body.case_id_column) throw new BadRequestException('case_id_column is required');
    if (!body.activity_column) throw new BadRequestException('activity_column is required');
    if (!body.timestamp_column) throw new BadRequestException('timestamp_column is required');
    return this.service.discoverProcess({
      organizationId,
      createdBy: user.id,
      name: body.name,
      type: body.type,
      description: body.description,
      eventLogSource: body.event_log_source,
      caseIdColumn: body.case_id_column,
      activityColumn: body.activity_column,
      timestampColumn: body.timestamp_column,
      resourceColumn: body.resource_column,
      filters: body.filters,
      timeRange: body.time_range,
    });
  }

  @Get('models')
  @ApiOperation({ summary: 'List process models' })
  @ApiQuery({ name: 'organization_id', required: true })
  @ApiQuery({ name: 'type', required: false, enum: ProcessModelType })
  @ApiQuery({ name: 'status', required: false, enum: ProcessModelStatus })
  async listModels(
    @CurrentOrganization() organizationId: string,
    @Query('type') type?: ProcessModelType,
    @Query('status') status?: ProcessModelStatus,
  ): Promise<ProcessModelEntity[]> {
    return this.service.listModels(organizationId, { type, status });
  }

  @Get('models/:id')
  @ApiOperation({ summary: 'Get process model' })
  @ApiParam({ name: 'id', description: 'Model ID' })
  @ApiQuery({ name: 'organization_id', required: true })
  async getModel(
    @Param('id') modelId: string,
    @CurrentOrganization() organizationId: string,
  ): Promise<ProcessModelEntity> {
    return this.service.getModel(organizationId, modelId);
  }

  @Post('models/:id/rediscover')
  @ApiOperation({ summary: 'Re-discover process model' })
  @ApiParam({ name: 'id', description: 'Model ID' })
  async reDiscover(
    @CurrentOrganization() organizationId: string,
    @Param('id') modelId: string,
  ): Promise<ProcessModelEntity> {
    return this.service.reDiscover(organizationId, modelId);
  }

  @Post('models/:id/publish')
  @ApiOperation({ summary: 'Publish a discovered process model' })
  async publishModel(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() user: User,
    @Param('id') modelId: string,
  ): Promise<ProcessModelEntity> {
    return this.service.publishModel(organizationId, modelId, user.id);
  }

  @Delete('models/:id')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Archive a process model' })
  async archiveModel(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() user: User,
    @Param('id') modelId: string,
  ): Promise<ProcessModelEntity> {
    return this.service.archiveModel(organizationId, modelId, user.id);
  }

  @Get('models/:id/variants')
  @ApiOperation({ summary: 'Get process variants' })
  @ApiParam({ name: 'id', description: 'Model ID' })
  async getVariants(@Param('id') modelId: string): Promise<ProcessVariantEntity[]> {
    return this.service.getVariants(modelId);
  }

  @Get('models/:id/instances')
  @ApiOperation({ summary: 'Get process instances' })
  @ApiParam({ name: 'id', description: 'Model ID' })
  @ApiQuery({ name: 'status', required: false, enum: ProcessInstanceStatus })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async getInstances(
    @Param('id') modelId: string,
    @Query('status') status?: ProcessInstanceStatus,
    @Query('limit') limit?: number,
  ): Promise<ProcessInstanceEntity[]> {
    return this.service.getInstances(modelId, { status, limit });
  }

  @Get('models/:modelId/dashboard')
  @ApiOperation({ summary: 'Get process model dashboard metrics' })
  async getModelDashboard(
    @CurrentOrganization() organizationId: string,
    @Param('modelId') modelId: string,
  ) {
    await this.service.getModel(organizationId, modelId);
    const [instances, variants, performance, bottleneckAnalysis, automation] = await Promise.all([
      this.service.getInstances(modelId, { limit: 5000 }),
      this.service.getVariants(modelId),
      this.service.analyzePerformance(modelId),
      this.service.analyzeBottlenecks(modelId),
      this.service.discoverAutomationOpportunities(modelId),
    ]);
    const mapInstance = (instance: ProcessInstanceEntity) => ({
      id: instance.id,
      correlation_id: instance.caseId,
      business_key: instance.attributes?.customAttributes?.businessKey || null,
      status: instance.status,
      variant_id: instance.variantId,
      duration_ms: instance.durationSeconds == null ? null : instance.durationSeconds * 1000,
      started_at: instance.startTime,
      completed_at: instance.endTime,
    });
    const topVariants = variants
      .slice()
      .sort((a, b) => (b.metrics?.frequency || 0) - (a.metrics?.frequency || 0))
      .slice(0, 5)
      .map((variant) => ({
        id: variant.id,
        variant_key: variant.id.slice(0, 8),
        name: variant.name,
        frequency: variant.metrics?.frequency || 0,
        frequency_percentage: variant.metrics?.percentage || 0,
        is_happy_path: variant.isHappyPath,
        avg_duration_ms: (variant.metrics?.avgDuration || 0) * 1000,
        conformance_fitness: (variant.metrics?.complianceRate || 0) / 100,
        status: variant.isHappyPath ? 'published' : 'discovered',
        bottlenecks: [],
      }));

    return {
      total_instances: performance.overall.totalInstances,
      running_instances: performance.overall.activeInstances,
      completed_instances: performance.overall.completedInstances,
      error_instances: instances.filter((instance) => instance.status === ProcessInstanceStatus.FAILED).length,
      avg_throughput_time: performance.overall.avgCycleTime * 1000,
      avg_cycle_time: performance.overall.avgCycleTime * 1000,
      completion_rate: performance.overall.totalInstances
        ? performance.overall.completedInstances / performance.overall.totalInstances
        : 0,
      error_rate: performance.overall.totalInstances
        ? instances.filter((instance) => instance.status === ProcessInstanceStatus.FAILED).length / performance.overall.totalInstances
        : 0,
      top_variants: topVariants,
      bottlenecks: bottleneckAnalysis.bottlenecks.map((item) => ({
        activity_id: item.activityId,
        activity_name: item.activityName,
        avg_wait_time: item.avgWaitTime * 1000,
        severity: item.severity,
      })),
      rework_activities: performance.byActivity
        .filter((item) => /rework/i.test(item.activityName))
        .map((item) => ({ activity_id: item.activityId, activity_name: item.activityName, rework_count: item.frequency })),
      automation_opportunities: automation.candidates.map((item) => ({
        activity_id: item.activityId,
        activity_name: item.activityName,
        potential: item.automationPotential / 100,
      })),
      recent_instances: instances.slice(0, 10).map(mapInstance),
    };
  }

  // ============================================================
  // Conformance
  // ============================================================

  @Post('models/:modelId/conformance/check')
  @ApiOperation({ summary: 'Check conformance for instance' })
  @ApiParam({ name: 'modelId', description: 'Model ID' })
  async checkConformance(
    @Param('modelId') modelId: string,
    @Body() body: { instance_id: string },
  ) {
    if (!body.instance_id) throw new BadRequestException('instance_id is required');
    return this.service.checkConformance(modelId, body.instance_id);
  }

  @Post('models/:modelId/conformance/check-batch')
  @ApiOperation({ summary: 'Check conformance for multiple instances' })
  @ApiParam({ name: 'modelId', description: 'Model ID' })
  async checkConformanceBatch(
    @Param('modelId') modelId: string,
    @Body() body: { instance_ids: string[] },
  ) {
    if (!body.instance_ids?.length) throw new BadRequestException('instance_ids is required');
    return this.service.checkConformanceBatch(modelId, body.instance_ids);
  }

  @Post('models/:modelId/conformance/check-all')
  @ApiOperation({ summary: 'Check conformance for all active instances' })
  @ApiParam({ name: 'modelId', description: 'Model ID' })
  async checkAllActiveInstances(@Param('modelId') modelId: string) {
    return this.service.checkAllActiveInstances(modelId);
  }

  @Put('models/:modelId/conformance/config')
  @ApiOperation({ summary: 'Update conformance configuration' })
  @ApiParam({ name: 'modelId', description: 'Model ID' })
  async updateConformanceConfig(
    @Param('modelId') modelId: string,
    @Body() body: { config: any },
  ) {
    if (!body.config) throw new BadRequestException('config is required');
    return this.service.updateConformanceConfig(modelId, body.config);
  }

  @Get('models/:modelId/conformance/config')
  @ApiOperation({ summary: 'Get conformance configuration' })
  @ApiParam({ name: 'modelId', description: 'Model ID' })
  async getConformanceConfig(@Param('modelId') modelId: string) {
    return this.service.getConformanceConfig(modelId);
  }

  @Get('models/:modelId/conformance/report')
  @ApiOperation({ summary: 'Get conformance report' })
  @ApiParam({ name: 'modelId', description: 'Model ID' })
  @ApiQuery({ name: 'from', required: false })
  @ApiQuery({ name: 'to', required: false })
  async getConformanceReport(
    @Param('modelId') modelId: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.service.getConformanceReport(modelId, {
      from: from ? new Date(from) : undefined,
      to: to ? new Date(to) : undefined,
    });
  }

  // ============================================================
  // Enhancement & Analytics
  // ============================================================

  @Post('models/:modelId/improvement-plan')
  @ApiOperation({ summary: 'Generate process improvement plan' })
  @ApiParam({ name: 'modelId', description: 'Model ID' })
  async generateImprovementPlan(@Param('modelId') modelId: string) {
    return this.service.generateImprovementPlan(modelId);
  }

  @Post('models/:modelId/analytics')
  @ApiOperation({ summary: 'Run analytics' })
  @ApiParam({ name: 'modelId', description: 'Model ID' })
  async runAnalytics(
    @Param('modelId') modelId: string,
    @CurrentUser() user: User,
    @Body() body: {
      type: AnalyticsType;
      configuration: any;
    },
  ) {
    if (!body.type) throw new BadRequestException('type is required');
    if (!body.configuration) throw new BadRequestException('configuration is required');
    return this.service.runAnalytics(modelId, body.type, body.configuration, user.id);
  }

  @Get('models/:modelId/analytics')
  @ApiOperation({ summary: 'List analytics' })
  @ApiParam({ name: 'modelId', description: 'Model ID' })
  @ApiQuery({ name: 'type', required: false, enum: AnalyticsType })
  @ApiQuery({ name: 'status', required: false, enum: AnalyticsStatus })
  async listAnalytics(
    @Param('modelId') modelId: string,
    @Query('type') type?: AnalyticsType,
    @Query('status') status?: AnalyticsStatus,
  ): Promise<ProcessAnalyticsEntity[]> {
    return this.service.listAnalytics(modelId, { type, status });
  }

  @Get('models/:modelId/analytics/:analyticsId')
  @ApiOperation({ summary: 'Get analytics result' })
  @ApiParam({ name: 'modelId', description: 'Model ID' })
  @ApiParam({ name: 'analyticsId', description: 'Analytics ID' })
  async getAnalytics(
    @Param('modelId') modelId: string,
    @Param('analyticsId') analyticsId: string,
  ): Promise<ProcessAnalyticsEntity> {
    return this.service.getAnalytics(modelId, analyticsId);
  }

  // ============================================================
  // Variant Analysis
  // ============================================================

  @Post('models/:modelId/variants/compare')
  @ApiOperation({ summary: 'Compare variants' })
  @ApiParam({ name: 'modelId', description: 'Model ID' })
  async compareVariants(
    @Param('modelId') modelId: string,
    @Body() body: { variant_ids: string[] },
  ) {
    if (!body.variant_ids?.length) throw new BadRequestException('variant_ids is required');
    return this.service.compareVariants(modelId, body.variant_ids);
  }

  @Get('models/:modelId/variants/:variantId/evolution')
  @ApiOperation({ summary: 'Analyze variant evolution' })
  @ApiParam({ name: 'modelId', description: 'Model ID' })
  @ApiParam({ name: 'variantId', description: 'Variant ID' })
  @ApiQuery({ name: 'from', required: true })
  @ApiQuery({ name: 'to', required: true })
  async analyzeVariantEvolution(
    @Param('modelId') modelId: string,
    @Param('variantId') variantId: string,
    @Query('from') from: string,
    @Query('to') to: string,
  ) {
    if (!from || !to) throw new BadRequestException('from and to are required');
    return this.service.analyzeVariantEvolution(modelId, variantId, {
      from: new Date(from),
      to: new Date(to),
    });
  }

  @Get('models/:modelId/variants/happy-path')
  @ApiOperation({ summary: 'Get happy path variant' })
  @ApiParam({ name: 'modelId', description: 'Model ID' })
  async getHappyPath(@Param('modelId') modelId: string) {
    return this.service.getHappyPath(modelId);
  }

  @Get('models/:modelId/variants/statistics')
  @ApiOperation({ summary: 'Get variant statistics' })
  @ApiParam({ name: 'modelId', description: 'Model ID' })
  async getVariantStatistics(@Param('modelId') modelId: string) {
    return this.service.getVariantStatistics(modelId);
  }

  // ============================================================
  // Performance Analysis
  // ============================================================

  @Get('models/:modelId/performance')
  @ApiOperation({ summary: 'Analyze process performance' })
  @ApiParam({ name: 'modelId', description: 'Model ID' })
  @ApiQuery({ name: 'from', required: false })
  @ApiQuery({ name: 'to', required: false })
  async analyzePerformance(
    @Param('modelId') modelId: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.service.analyzePerformance(modelId, {
      from: from ? new Date(from) : undefined,
      to: to ? new Date(to) : undefined,
    });
  }

  @Get('models/:modelId/bottlenecks')
  @ApiOperation({ summary: 'Analyze bottlenecks' })
  @ApiParam({ name: 'modelId', description: 'Model ID' })
  @ApiQuery({ name: 'from', required: false })
  @ApiQuery({ name: 'to', required: false })
  async analyzeBottlenecks(
    @Param('modelId') modelId: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.service.analyzeBottlenecks(modelId, {
      from: from ? new Date(from) : undefined,
      to: to ? new Date(to) : undefined,
    });
  }

  // ============================================================
  // Root Cause Analysis
  // ============================================================

  @Post('models/:modelId/root-cause')
  @ApiOperation({ summary: 'Perform root cause analysis' })
  @ApiParam({ name: 'modelId', description: 'Model ID' })
  async analyzeRootCause(
    @Param('modelId') modelId: string,
    @Body() body: {
      type: 'delay' | 'deviation' | 'error' | 'rework' | 'sla_breach' | 'cost_overrun';
      instance_ids?: string[];
      filters?: {
        activity_id?: string;
        resource?: string;
        time_range?: { from: string; to: string };
        variant_id?: string;
      };
      description: string;
    },
  ) {
    if (!body.type) throw new BadRequestException('type is required');
    if (!body.description) throw new BadRequestException('description is required');
    return this.service.analyzeRootCause(modelId, body);
  }

  @Post('models/:modelId/five-whys')
  @ApiOperation({ summary: 'Perform Five Whys analysis' })
  @ApiParam({ name: 'modelId', description: 'Model ID' })
  async performFiveWhys(
    @Param('modelId') modelId: string,
    @Body() body: {
      problem: string;
      answers: string[];
    },
  ) {
    if (!body.problem) throw new BadRequestException('problem is required');
    if (!body.answers || body.answers.length !== 5) throw new BadRequestException('Exactly 5 answers required');
    return this.service.performFiveWhys(body.problem, body.answers);
  }

  // ============================================================
  // Automation Discovery
  // ============================================================

  @Get('models/:modelId/automation')
  @ApiOperation({ summary: 'Discover automation opportunities' })
  @ApiParam({ name: 'modelId', description: 'Model ID' })
  async discoverAutomationOpportunities(@Param('modelId') modelId: string) {
    return this.service.discoverAutomationOpportunities(modelId);
  }

  // ============================================================
  // Health Check
  // ============================================================

  @Get('health')
  @ApiOperation({ summary: 'Health check' })
  async healthCheck() {
    return this.service.healthCheck();
  }
}
