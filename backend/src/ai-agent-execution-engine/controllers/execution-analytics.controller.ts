import {
  Controller,
  Get,
  Body,
  Param,
  Query,
  ParseUUIDPipe,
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

import { ExecutionAnalyticsService } from '../services/execution-analytics.service';

@ApiTags('AI Execution Analytics')
@ApiBearerAuth()
@Controller('api/v1/execution-analytics')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class ExecutionAnalyticsController {
  constructor(
    private readonly analyticsService: ExecutionAnalyticsService,
  ) {}

  // ============================================================================
  // METRICS ENDPOINTS
  // ============================================================================

  @Get('executions/:id/metrics')
  @Roles('admin', 'owner', 'developer', 'viewer')
  @ApiOperation({ summary: 'Get execution metrics' })
  @ApiQuery({ name: 'metricTypes', required: false, isArray: true })
  @ApiResponse({ status: 200, description: 'Metrics retrieved' })
  async getExecutionMetrics(
    @Param('id', ParseUUIDPipe) executionId: string,
    @Query('metricTypes') metricTypes?: string[],
    @OrganizationContext() organizationId: string,
  ) {
    return this.analyticsService.getExecutionMetrics(
      executionId,
      organizationId,
      metricTypes || undefined,
    );
  }

  @Get('executions/metrics/trends')
  @Roles('admin', 'owner', 'developer', 'viewer')
  @ApiOperation({ summary: 'Get execution metrics trends' })
  @ApiQuery({ name: 'period', required: false, enum: ['hourly', 'daily', 'weekly', 'monthly'] })
  @ApiQuery({ name: 'days', required: false, type: Number })
  async getMetricsTrends(
    @Query('period', new DefaultValuePipe('daily')) period: 'hourly' | 'daily' | 'weekly' | 'monthly',
    @Query('days', new DefaultValuePipe(7), ParseIntPipe) days: number,
    @OrganizationContext() organizationId: string,
  ) {
    return this.analyticsService.getMetricsTrends(organizationId, period, days);
  }

  @Get('executions/metrics/top')
  @Roles('admin', 'owner', 'developer', 'viewer')
  @ApiOperation({ summary: 'Get top executions by metrics' })
  @ApiQuery({ name: 'metric', required: true })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'period', required: false, enum: ['24h', '7d', '30d', 'all'] })
  async getTopExecutions(
    @Query('metric') metric: string,
    @Query('limit', new DefaultValuePipe(10), ParseIntPipe) limit: number,
    @Query('period', new DefaultValuePipe('7d')) period: '24h' | '7d' | '30d' | 'all',
    @OrganizationContext() organizationId: string,
  ) {
    return this.analyticsService.getTopExecutions(
      organizationId,
      metric,
      limit,
      period,
    );
  }

  // ============================================================================
  // PROFILING ENDPOINTS
  // ============================================================================

  @Get('profiles/executions')
  @Roles('admin', 'owner', 'developer', 'viewer')
  @ApiOperation({ summary: 'Get execution profiles for analysis' })
  @ApiQuery({ name: 'executionId', required: false })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async getExecutionProfiles(
    @Query('executionId') executionId?: string,
    @Query('limit', new DefaultValuePipe(100), ParseIntPipe) limit: number,
    @OrganizationContext() organizationId: string,
  ) {
    return this.analyticsService.getExecutionProfiles(
      organizationId,
      executionId,
      limit,
    );
  }

  // ============================================================================
  // RESOURCE UTILIZATION ENDPOINTS
  // ============================================================================

  @Get('resources/utilization')
  @Roles('admin', 'owner', 'developer', 'viewer')
  @ApiOperation({ summary: 'Get resource utilization summary' })
  @ApiQuery({ name: 'period', required: false, enum: ['24h', '7d', '30d'] })
  async getResourceUtilization(
    @Query('period', new DefaultValuePipe('7d')) period: '24h' | '7d' | '30d',
    @OrganizationContext() organizationId: string,
  ) {
    return this.analyticsService.getResourceUtilization(organizationId, period);
  }

  @Get('resources/cost-breakdown')
  @Roles('admin', 'owner', 'developer', 'viewer')
  @ApiOperation({ summary: 'Get cost breakdown analysis' })
  @ApiQuery({ name: 'metric', required: false, enum: ['per-execution', 'per-user', 'per-template'] })
  @ApiQuery({ name: 'period', required: false, enum: ['24h', '7d', '30d', '90d'] })
  async getCostBreakdown(
    @Query('metric', new DefaultValuePipe('per-execution')) metric: 'per-execution' | 'per-user' | 'per-template',
    @Query('period', new DefaultValuePipe('7d')) period: '24h' | '7d' | '30d' | '90d',
    @OrganizationContext() organizationId: string,
  ) {
    return this.analyticsService.getCostBreakdown(organizationId, metric, period);
  }

  // ============================================================================
  // PERFORMANCE ENDPOINTS
  // ============================================================================

  @Get('performance/benchmarks')
  @Roles('admin', 'owner', 'developer', 'viewer')
  @ApiOperation({ summary: 'Get performance benchmarks' })
  async getPerformanceBenchmarks(
    @OrganizationContext() organizationId: string,
  ) {
    return this.analyticsService.getPerformanceBenchmarks(organizationId);
  }

  @Get('performance/trends')
  @Roles('admin', 'owner', 'developer', 'viewer')
  @ApiOperation({ summary: 'Get performance trends over time' })
  @ApiQuery({ name: 'metrics', required: false, isArray: true })
  @ApiQuery({ name: 'period', required: false, enum: ['24h', '7d', '30d'] })
  async getPerformanceTrends(
    @Query('metrics') metrics?: string[],
    @Query('period', new DefaultValuePipe('7d')) period: '24h' | '7d' | '30d',
    @OrganizationContext() organizationId: string,
  ) {
    return this.analyticsService.getPerformanceTrends(
      organizationId,
      metrics || ['cpu_time_ms', 'memory_peak_mb', 'duration_ms'],
      period,
    );
  }

  // ============================================================================
  // ANOMALY DETECTION ENDPOINTS
  // ============================================================================

  @Get('anomalies/detected')
  @Roles('admin', 'owner', 'developer', 'viewer')
  @ApiOperation({ summary: 'Get detected anomalies in execution patterns' })
  @ApiQuery({ name: 'type', required: false, enum: ['performance', 'cost', 'usage', 'all'] })
  @ApiQuery({ name: 'severity', required: false, enum: ['low', 'medium', 'high', 'critical'] })
  async getDetectedAnomalies(
    @Query('type', new DefaultValuePipe('all')) type: 'performance' | 'cost' | 'usage' | 'all',
    @Query('severity', new DefaultValuePipe('medium')) severity: 'low' | 'medium' | 'high' | 'critical',
    @OrganizationContext() organizationId: string,
  ) {
    return this.analyticsService.getDetectedAnomalies(organizationId, type, severity);
  }

  @Post('anomalies/analyze')
  @Roles('admin', 'owner', 'developer', 'operator')
  @ApiOperation({ summary: 'Run anomaly analysis on execution data' })
  async analyzeAnomalies(
    @Body() body: {
      startTime: string;
      endTime: string;
      metrics: string[];
      threshold?: number;
    },
    @OrganizationContext() organizationId: string,
  ) {
    return this.analyticsService.runAnomalyAnalysis(
      organizationId,
      new Date(body.startTime),
      new Date(body.endTime),
      body.metrics,
      body.threshold,
    );
  }

  // ============================================================================
  // REPORTING ENDPOINTS
  // ============================================================================

  @Post('reports/generate')
  @Roles('admin', 'owner', 'developer')
  @ApiOperation({ summary: 'Generate custom execution report' })
  async generateReport(
    @Body() body: {
      type: 'performance' | 'cost' | 'usage' | 'custom';
      filters: {
        startTime: string;
        endTime: string;
        status?: string[];
        templateId?: string;
        executionId?: string;
      };
      format?: 'json' | 'csv' | 'pdf';
      aggregations?: 'sum' | 'avg' | 'min' | 'max' | 'count';
    },
    @OrganizationContext() organizationId: string,
  ) {
    return this.analyticsService.generateReport(
      organizationId,
      body.type,
      body.filters,
      body.format || 'json',
      body.aggregations || 'avg',
    );
  }

  @Get('reports/templates')
  @Roles('admin', 'owner', 'developer', 'viewer')
  @ApiOperation({ summary: 'Get available report templates' })
  async getReportTemplates() {
    return this.analyticsService.getReportTemplates();
  }

  // ============================================================================
  // COMPARISON ENDPOINTS
  // ============================================================================

  @Post('comparison/benchmark')
  @Roles('admin', 'owner', 'developer', 'viewer')
  @ApiOperation({ summary: 'Compare execution performance against benchmarks' })
  async compareWithBenchmark(
    @Body() body: {
      executionIds: string[];
      benchmarkType?: 'best_practice' | 'historical' | 'peer_group';
    },
    @OrganizationContext() organizationId: string,
  ) {
    return this.analyticsService.compareWithBenchmark(
      organizationId,
      body.executionIds,
      body.benchmarkType || 'historical',
    );
  }

  @Post('comparison/analyze')
  @Roles('admin', 'owner', 'developer', 'viewer')
  @ApiOperation({ summary: 'Analyze differences between executions' })
  async compareExecutions(
    @Body() body: {
      executionIds: string[];
      dimensions?: string[];
    },
    @OrganizationContext() organizationId: string,
  ) {
    return this.analyticsService.compareExecutions(
      organizationId,
      body.executionIds,
      body.dimensions || ['duration_ms', 'cpu_time_ms', 'memory_peak_mb', 'cost_usd'],
    );
  }
}