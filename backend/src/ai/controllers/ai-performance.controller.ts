import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Query,
  Req,
  UseGuards,
  ParseUUIDPipe,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { OrgScopeGuard } from '../../guards/org-scope.guard';
import { Roles } from '../../auth/decorators/roles.decorator';
import { Role } from '../../auth/dto/login.dto';
import { AiPerformanceIntelligenceService } from '../services/ai-performance-intelligence.service';
import type { PerformanceMetric, PerformanceAnalysisRequest } from '../services/ai-performance-intelligence.service';

const READ_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCESS_OWNER,
  Role.VIEWER,
];

const WRITE_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCESS_OWNER,
];

@Controller('api/v1/private/ai/performance')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class AiPerformanceController {
  constructor(
    private readonly performanceService: AiPerformanceIntelligenceService,
  ) {}

  // ========================================
  // Metric Recording
  // ========================================

  @Post('metrics')
  @Roles(...WRITE_ROLES)
  @HttpCode(HttpStatus.CREATED)
  async recordMetric(@Req() req: any, @Body() metric: PerformanceMetric) {
    metric.organization_id = req.user.organization_id;
    const recorded = await this.performanceService.recordMetric(metric);
    return recorded;
  }

  @Post('metrics/batch')
  @Roles(...WRITE_ROLES)
  async recordBatchMetrics(@Req() req: any, @Body() body: { metrics: PerformanceMetric[] }) {
    const metrics = (body.metrics || []).map((m) => ({
      ...m,
      organization_id: req.user.organization_id,
    }));
    const recorded = await this.performanceService.recordBatchMetrics(metrics);
    return { recorded: recorded.length };
  }

  // ========================================
  // Analysis
  // ========================================

  @Post('analyze')
  @Roles(...READ_ROLES)
  async analyzePerformance(@Req() req: any, @Body() body: PerformanceAnalysisRequest) {
    return this.performanceService.analyzePerformance({
      organizationId: req.user.organization_id,
      ...body,
    });
  }

  @Get('metrics')
  @Roles(...READ_ROLES)
  async listMetrics(
    @Req() req: any,
    @Query('processId') processId?: string,
    @Query('metric') metric?: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('limit') limit?: string,
  ) {
    const where: any = { organization_id: req.user.organization_id };
    if (processId) where.process_id = processId;
    if (metric) where.metric_name = metric;
    if (startDate || endDate) {
      where.measured_at = {};
      if (startDate) where.measured_at.$gte = new Date(startDate);
      if (endDate) where.measured_at.$lte = new Date(endDate);
    }

    const metrics = await this.performanceService['metricRepo'].find({
      where,
      order: { measured_at: 'DESC' },
      take: limit ? Number(limit) : 100,
    });

    return metrics;
  }

  @Get('metrics/summary')
  @Roles(...READ_ROLES)
  async getMetricsSummary(
    @Req() req: any,
    @Query('processId') processId?: string,
    @Query('days') days?: string,
  ) {
    const dateRange = {
      from: new Date(Date.now() - (Number(days) || 30) * 24 * 60 * 60 * 1000),
      to: new Date(),
    };

    return this.performanceService.analyzePerformance({
      organizationId: req.user.organization_id,
      processId,
      dateRange,
    });
  }

  // ========================================
  // Anomaly Detection
  // ========================================

  @Get('anomalies')
  @Roles(...READ_ROLES)
  async listAnomalies(
    @Req() req: any,
    @Query('severity') severity?: string,
    @Query('resolved') resolved?: string,
    @Query('metric') metric?: string,
    @Query('processId') processId?: string,
    @Query('limit') limit?: string,
  ) {
    const where: any = {
      organization_id: req.user.organization_id,
    };
    if (severity) where.severity = severity;
    if (resolved === 'true') where.resolved = true;
    if (resolved === 'false') where.resolved = false;
    if (metric) where.metric_name = metric;
    if (processId) where.process_id = processId;

    const anomalies = await this.performanceService['anomalyRepo'].find({
      where,
      order: { detected_at: 'DESC' },
      take: limit ? Number(limit) : 50,
    });

    return anomalies;
  }

  @Post('anomalies/:id/resolve')
  @Roles(...WRITE_ROLES)
  async resolveAnomaly(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { notes?: string },
  ) {
    return this.performanceService.resolveAnomaly(req.user.organization_id, id, body.notes);
  }

  // ========================================
  // Forecasting
  // ========================================

  @Post('forecast')
  @Roles(...READ_ROLES)
  async generateForecast(
    @Req() req: any,
    @Body() body: {
      metric_name: string;
      months?: number;
      process_id?: string;
    },
  ) {
    return this.performanceService.generateForecast(
      req.user.organization_id,
      body.metric_name,
      body.months || 3,
      body.process_id,
    );
  }

  @Get('forecast/:metricName')
  @Roles(...READ_ROLES)
  async getForecast(
    @Req() req: any,
    @Param('metricName') metricName: string,
    @Query('processId') processId?: string,
  ) {
    const forecasts = await this.performanceService['forecastRepo'].find({
      where: {
        organization_id: req.user.organization_id,
        metric_name: metricName,
        ...(processId ? { process_id: processId } : {}),
      },
      order: { created_at: 'DESC' },
    });

    return forecasts;
  }

  // ========================================
  // Bottleneck Detection
  // ========================================

  @Get('bottlenecks/:processId')
  @Roles(...READ_ROLES)
  async detectBottlenecks(
    @Req() req: any,
    @Param('processId') processId: string,
  ) {
    return this.performanceService.detectProcessBottlenecks(
      req.user.organization_id,
      processId,
    );
  }

  // ========================================
  // Heatmap
  // ========================================

  @Get('heatmap')
  @Roles(...READ_ROLES)
  async getHeatmap(
    @Req() req: any,
    @Query('days') days?: string,
    @Query('metric') metric?: string,
  ) {
    const dateRange = {
      from: new Date(Date.now() - (Number(days) || 30) * 24 * 60 * 60 * 1000),
      to: new Date(),
    };

    return this.performanceService.getPerformanceHeatmap(
      req.user.organization_id,
      dateRange,
    );
  }
}