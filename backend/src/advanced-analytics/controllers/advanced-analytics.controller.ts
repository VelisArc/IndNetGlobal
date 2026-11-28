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
import { ApiBearerAuth, ApiTags, ApiOperation, ApiResponse, ApiQuery, ApiParam, ApiBody } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../../guards/org-scope.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { ForecastService } from '../services/forecast.service';
import { AnomalyService } from '../services/anomaly.service';
import { CohortService } from '../services/cohort.service';
import { SegmentationService } from '../services/segmentation.service';
import { AttributionService } from '../services/attribution.service';
import { OptimizationService } from '../services/optimization.service';
import { DemandForecastingService } from '../services/demand-forecasting.service';
import type { DemandForecastResult, SupplierLeadTimeData } from '../services/demand-forecasting.service';
import {
  ForecastType,
  ForecastMethod,
  ForecastStatus,
  ForecastFrequency,
  ForecastRequest,
} from '../entities/forecast.entity';
import * as __decoratedTypes0 from '../entities/forecast.entity';
import {
  AnomalyType,
  AnomalySeverity,
  AnomalyStatus,
  DetectionMethod,
} from '../entities/anomaly.entity';
import type { AnomalyDetectionRequest } from '../entities/anomaly.entity';
import {
  CohortType,
  CohortPeriod,
  CohortMetric,
} from '../entities/cohort.entity';
import type { CohortAnalysisRequest } from '../entities/cohort.entity';
import {
  SegmentationType,
  SegmentationMethod,
  SegmentStatus,
  SegmentationRequest,
} from '../entities/segmentation.entity';
import * as __decoratedTypes1 from '../entities/segmentation.entity';
import {
  AttributionType,
  AttributionModel,
  AttributionStatus,
  AttributionRequest,
} from '../entities/attribution.entity';
import * as __decoratedTypes2 from '../entities/attribution.entity';
import {
  OptimizationType,
  OptimizationMethod,
  OptimizationObjective,
  OptimizationStatus,
  OptimizationRequest,
} from '../entities/optimization.entity';
import * as __decoratedTypes3 from '../entities/optimization.entity';

@ApiTags('Advanced Analytics')
@ApiBearerAuth()
@Controller('api/v1/private/advanced-analytics')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class AdvancedAnalyticsController {
  constructor(
    private readonly forecastService: ForecastService,
    private readonly anomalyService: AnomalyService,
    private readonly cohortService: CohortService,
    private readonly segmentationService: SegmentationService,
    private readonly attributionService: AttributionService,
    private readonly optimizationService: OptimizationService,
    private readonly demandForecastingService: DemandForecastingService,
  ) {}

  // ============================================================
  // Forecasting
  // ============================================================

  @Post('forecasts')
  @ApiOperation({ summary: 'Create a new forecast' })
  @ApiResponse({ status: 201, description: 'Forecast created' })
  async createForecast(@Body() body: __decoratedTypes0.ForecastRequest) {
    if (!body.organization_id) throw new BadRequestException('organization_id is required');
    if (!body.created_by) throw new BadRequestException('created_by is required');
    if (!body.name) throw new BadRequestException('name is required');
    if (!body.type) throw new BadRequestException('type is required');
    if (!body.method) throw new BadRequestException('method is required');
    if (!body.frequency) throw new BadRequestException('frequency is required');
    if (!body.horizon) throw new BadRequestException('horizon is required');
    if (!body.training_data) throw new BadRequestException('training_data is required');
    return this.forecastService.createForecast(body.organization_id, body.created_by, body);
  }

  @Get('forecasts')
  @ApiOperation({ summary: 'List forecasts' })
  @ApiQuery({ name: 'organization_id', required: true })
  @ApiQuery({ name: 'type', required: false, enum: ForecastType })
  @ApiQuery({ name: 'status', required: false, enum: ForecastStatus })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async listForecasts(
    @Query('organization_id') organizationId: string,
    @Query('type') type?: ForecastType,
    @Query('status') status?: ForecastStatus,
    @Query('page') page: number = 1,
    @Query('limit') limit: number = 20,
  ) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.forecastService.listForecasts(organizationId, { type, status, page, limit });
  }

  @Get('forecasts/:id')
  @ApiOperation({ summary: 'Get forecast' })
  @ApiParam({ name: 'id', description: 'Forecast ID' })
  @ApiQuery({ name: 'organization_id', required: true })
  async getForecast(
    @Param('id') forecastId: string,
    @Query('organization_id') organizationId: string,
  ) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.forecastService.getForecast(organizationId, forecastId);
  }

  @Get('forecasts/:id/result')
  @ApiOperation({ summary: 'Get forecast results with predictions' })
  @ApiParam({ name: 'id', description: 'Forecast ID' })
  @ApiQuery({ name: 'organization_id', required: true })
  async getForecastResult(
    @Param('id') forecastId: string,
    @Query('organization_id') organizationId: string,
  ) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.forecastService.getForecastResult(organizationId, forecastId);
  }

  @Post('forecasts/:id/scenarios')
  @ApiOperation({ summary: 'Run scenario analysis on forecast' })
  @ApiParam({ name: 'id', description: 'Forecast ID' })
  @ApiQuery({ name: 'organization_id', required: true })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        scenarios: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              name: { type: 'string' },
              adjustments: { type: 'object', additionalProperties: { type: 'number' } },
            },
            required: ['name', 'adjustments'],
          },
        },
      },
      required: ['scenarios'],
    },
  })
  async runScenarioAnalysis(
    @Param('id') forecastId: string,
    @Query('organization_id') organizationId: string,
    @Body() body: { scenarios: Array<{ name: string; adjustments: Record<string, number> }> },
  ) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    if (!body || !Array.isArray(body.scenarios) || body.scenarios.length === 0) {
      throw new BadRequestException('scenarios is required');
    }
    return this.forecastService.runScenarioAnalysis(organizationId, forecastId, body.scenarios);
  }

  @Get('forecasts/stats')
  @ApiOperation({ summary: 'Get forecast statistics' })
  @ApiQuery({ name: 'organization_id', required: true })
  async getForecastStats(@Query('organization_id') organizationId: string) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.forecastService.getForecastStats(organizationId);
  }

  // ============================================================
  // Anomaly Detection
  // ============================================================

  @Post('anomalies/detect')
  @ApiOperation({ summary: 'Run anomaly detection' })
  @ApiResponse({ status: 200, description: 'Anomaly detection results' })
  async detectAnomalies(@Body() request: AnomalyDetectionRequest) {
    if (!request || !request.organization_id) throw new BadRequestException('organization_id is required');
    if (!request.entity_type) throw new BadRequestException('entity_type is required');
    if (!request.method) throw new BadRequestException('method is required');
    if (!request.config) throw new BadRequestException('config is required');
    return this.anomalyService.detectAnomalies(request);
  }

  @Get('anomalies')
  @ApiOperation({ summary: 'List anomalies' })
  @ApiQuery({ name: 'organization_id', required: true })
  @ApiQuery({ name: 'entity_type', required: false })
  @ApiQuery({ name: 'entity_id', required: false })
  @ApiQuery({ name: 'type', required: false, enum: AnomalyType })
  @ApiQuery({ name: 'severity', required: false, enum: AnomalySeverity })
  @ApiQuery({ name: 'status', required: false, enum: AnomalyStatus })
  @ApiQuery({ name: 'from', required: false })
  @ApiQuery({ name: 'to', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async listAnomalies(
    @Query('organization_id') organizationId: string,
    @Query('entity_type') entityType?: string,
    @Query('entity_id') entityId?: string,
    @Query('type') type?: AnomalyType,
    @Query('severity') severity?: AnomalySeverity,
    @Query('status') status?: AnomalyStatus,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('page') page: number = 1,
    @Query('limit') limit: number = 50,
  ) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.anomalyService.listAnomalies(organizationId, {
      entity_type: entityType,
      entity_id: entityId,
      type,
      severity,
      status,
      from: from ? new Date(from) : undefined,
      to: to ? new Date(to) : undefined,
      page,
      limit,
    });
  }

  @Get('anomalies/:id')
  @ApiOperation({ summary: 'Get anomaly details' })
  @ApiParam({ name: 'id', description: 'Anomaly ID' })
  @ApiQuery({ name: 'organization_id', required: true })
  async getAnomaly(
    @Param('id') anomalyId: string,
    @Query('organization_id') organizationId: string,
  ) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.anomalyService.getAnomaly(organizationId, anomalyId);
  }

  @Put('anomalies/:id/status')
  @ApiOperation({ summary: 'Update anomaly status' })
  @ApiParam({ name: 'id', description: 'Anomaly ID' })
  @ApiQuery({ name: 'organization_id', required: true })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        status: { type: 'string', enum: Object.values(AnomalyStatus) },
        assigned_to: { type: 'string' },
        resolution_notes: { type: 'string' },
      },
      required: ['status'],
    },
  })
  async updateAnomalyStatus(
    @Param('id') anomalyId: string,
    @Query('organization_id') organizationId: string,
    @Body() body: { status: AnomalyStatus; assigned_to?: string; resolution_notes?: string },
  ) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    if (!body.status) throw new BadRequestException('status is required');
    return this.anomalyService.updateAnomalyStatus(organizationId, anomalyId, body.status, body.assigned_to, body.resolution_notes);
  }

  @Get('anomalies/stats')
  @ApiOperation({ summary: 'Get anomaly statistics' })
  @ApiQuery({ name: 'organization_id', required: true })
  @ApiQuery({ name: 'from', required: false })
  @ApiQuery({ name: 'to', required: false })
  async getAnomalyStats(
    @Query('organization_id') organizationId: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.anomalyService.getAnomalyStats(organizationId, from ? new Date(from) : undefined, to ? new Date(to) : undefined);
  }

  // ============================================================
  // Cohort Analysis
  // ============================================================

  @Post('cohorts')
  @ApiOperation({ summary: 'Create cohort analysis' })
  @ApiResponse({ status: 201, description: 'Cohort analysis created' })
  async createCohort(@Body() body: CohortAnalysisRequest) {
    if (!body.organization_id) throw new BadRequestException('organization_id is required');
    if (!body.created_by) throw new BadRequestException('created_by is required');
    if (!body.name) throw new BadRequestException('name is required');
    if (!body.type) throw new BadRequestException('type is required');
    if (!body.start_date) throw new BadRequestException('start_date is required');
    return this.cohortService.createCohort(body);
  }

  @Get('cohorts')
  @ApiOperation({ summary: 'List cohort analyses' })
  @ApiQuery({ name: 'organization_id', required: true })
  @ApiQuery({ name: 'type', required: false, enum: CohortType })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async listCohorts(
    @Query('organization_id') organizationId: string,
    @Query('type') type?: CohortType,
    @Query('page') page: number = 1,
    @Query('limit') limit: number = 20,
  ) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.cohortService.listCohorts(organizationId, { type, page, limit });
  }

  @Get('cohorts/:id')
  @ApiOperation({ summary: 'Get cohort analysis' })
  @ApiParam({ name: 'id', description: 'Cohort ID' })
  @ApiQuery({ name: 'organization_id', required: true })
  async getCohort(
    @Param('id') cohortId: string,
    @Query('organization_id') organizationId: string,
  ) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.cohortService.getCohort(organizationId, cohortId);
  }

  @Get('cohorts/:id/result')
  @ApiOperation({ summary: 'Get cohort analysis results' })
  @ApiParam({ name: 'id', description: 'Cohort ID' })
  @ApiQuery({ name: 'organization_id', required: true })
  async getCohortResult(
    @Param('id') cohortId: string,
    @Query('organization_id') organizationId: string,
  ) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.cohortService.getCohortResult(organizationId, cohortId);
  }

  // ============================================================
  // Segmentation
  // ============================================================

  @Post('segments')
  @ApiOperation({ summary: 'Create segmentation' })
  @ApiResponse({ status: 201, description: 'Segmentation created' })
  async createSegmentation(@Body() body: __decoratedTypes1.SegmentationRequest) {
    if (!body.organization_id) throw new BadRequestException('organization_id is required');
    if (!body.created_by) throw new BadRequestException('created_by is required');
    if (!body.name) throw new BadRequestException('name is required');
    if (!body.type) throw new BadRequestException('type is required');
    if (!body.method) throw new BadRequestException('method is required');
    if (!body.features) throw new BadRequestException('features is required');
    if (!body.method_config) throw new BadRequestException('method_config is required');
    return this.segmentationService.createSegmentation(body);
  }

  @Get('segments')
  @ApiOperation({ summary: 'List segmentations' })
  @ApiQuery({ name: 'organization_id', required: true })
  @ApiQuery({ name: 'type', required: false, enum: SegmentationType })
  @ApiQuery({ name: 'status', required: false, enum: SegmentStatus })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async listSegmentations(
    @Query('organization_id') organizationId: string,
    @Query('type') type?: SegmentationType,
    @Query('status') status?: SegmentStatus,
    @Query('page') page: number = 1,
    @Query('limit') limit: number = 20,
  ) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.segmentationService.listSegmentations(organizationId, { type, status, page, limit });
  }

  @Get('segments/:id')
  @ApiOperation({ summary: 'Get segmentation' })
  @ApiParam({ name: 'id', description: 'Segmentation ID' })
  @ApiQuery({ name: 'organization_id', required: true })
  async getSegmentation(
    @Param('id') segmentId: string,
    @Query('organization_id') organizationId: string,
  ) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.segmentationService.getSegmentation(organizationId, segmentId);
  }

  @Get('segments/:id/result')
  @ApiOperation({ summary: 'Get segmentation results with assignments' })
  @ApiParam({ name: 'id', description: 'Segmentation ID' })
  @ApiQuery({ name: 'organization_id', required: true })
  async getSegmentationResult(
    @Param('id') segmentId: string,
    @Query('organization_id') organizationId: string,
  ) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.segmentationService.getSegmentationResult(organizationId, segmentId);
  }

  @Get('segments/:id/profiles')
  @ApiOperation({ summary: 'Get segment profiles' })
  @ApiParam({ name: 'id', description: 'Segmentation ID' })
  @ApiQuery({ name: 'organization_id', required: true })
  async getSegmentProfiles(
    @Param('id') segmentId: string,
    @Query('organization_id') organizationId: string,
  ) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.segmentationService.getSegmentProfiles(organizationId, segmentId);
  }

  // ============================================================
  // Attribution
  // ============================================================

  @Post('attributions')
  @ApiOperation({ summary: 'Create attribution analysis' })
  @ApiResponse({ status: 201, description: 'Attribution created' })
  async createAttribution(@Body() body: __decoratedTypes2.AttributionRequest) {
    if (!body.organization_id) throw new BadRequestException('organization_id is required');
    if (!body.created_by) throw new BadRequestException('created_by is required');
    if (!body.name) throw new BadRequestException('name is required');
    if (!body.type) throw new BadRequestException('type is required');
    if (!body.model) throw new BadRequestException('model is required');
    if (!body.entity_type) throw new BadRequestException('entity_type is required');
    if (!body.entity_id) throw new BadRequestException('entity_id is required');
    if (!body.start_date) throw new BadRequestException('start_date is required');
    if (!body.end_date) throw new BadRequestException('end_date is required');
    if (!body.touchpoints) throw new BadRequestException('touchpoints is required');
    return this.attributionService.createAttribution(body);
  }

  @Get('attributions')
  @ApiOperation({ summary: 'List attributions' })
  @ApiQuery({ name: 'organization_id', required: true })
  @ApiQuery({ name: 'type', required: false, enum: AttributionType })
  @ApiQuery({ name: 'model', required: false, enum: AttributionModel })
  @ApiQuery({ name: 'status', required: false, enum: AttributionStatus })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async listAttributions(
    @Query('organization_id') organizationId: string,
    @Query('type') type?: AttributionType,
    @Query('model') model?: AttributionModel,
    @Query('status') status?: AttributionStatus,
    @Query('page') page: number = 1,
    @Query('limit') limit: number = 20,
  ) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.attributionService.listAttributions(organizationId, { type, model, status, page, limit });
  }

  @Get('attributions/:id')
  @ApiOperation({ summary: 'Get attribution' })
  @ApiParam({ name: 'id', description: 'Attribution ID' })
  @ApiQuery({ name: 'organization_id', required: true })
  async getAttribution(
    @Param('id') attributionId: string,
    @Query('organization_id') organizationId: string,
  ) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.attributionService.getAttribution(organizationId, attributionId);
  }

  @Get('attributions/:id/result')
  @ApiOperation({ summary: 'Get attribution results' })
  @ApiParam({ name: 'id', description: 'Attribution ID' })
  @ApiQuery({ name: 'organization_id', required: true })
  async getAttributionResult(
    @Param('id') attributionId: string,
    @Query('organization_id') organizationId: string,
  ) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.attributionService.getAttributionResult(organizationId, attributionId);
  }

  @Post('attributions/compare-models')
  @ApiOperation({ summary: 'Compare attribution models' })
  @ApiQuery({ name: 'organization_id', required: true })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        entity_type: { type: 'string' },
        entity_id: { type: 'string' },
        start_date: { type: 'string', format: 'date' },
        end_date: { type: 'string', format: 'date' },
        touchpoints: { type: 'array' },
        models: { type: 'array', items: { type: 'string', enum: Object.values(AttributionModel) } },
      },
      required: ['entity_type', 'entity_id', 'start_date', 'end_date', 'touchpoints', 'models'],
    },
  })
  async compareAttributionModels(
    @Query('organization_id') organizationId: string,
    @Body() body: {
      entity_type: string;
      entity_id: string;
      start_date: string;
      end_date: string;
      touchpoints: AttributionRequest['touchpoints'];
      models: AttributionModel[];
    },
  ) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.attributionService.compareModels(organizationId, body);
  }

  // ============================================================
  // Optimization
  // ============================================================

  @Post('optimizations')
  @ApiOperation({ summary: 'Create optimization problem' })
  @ApiResponse({ status: 201, description: 'Optimization created' })
  async createOptimization(@Body() body: __decoratedTypes3.OptimizationRequest) {
    if (!body.organization_id) throw new BadRequestException('organization_id is required');
    if (!body.created_by) throw new BadRequestException('created_by is required');
    if (!body.name) throw new BadRequestException('name is required');
    if (!body.type) throw new BadRequestException('type is required');
    if (!body.method) throw new BadRequestException('method is required');
    if (!body.objective) throw new BadRequestException('objective is required');
    if (!body.variables) throw new BadRequestException('variables is required');
    if (!body.constraints) throw new BadRequestException('constraints is required');
    return this.optimizationService.createOptimization(body);
  }

  @Get('optimizations')
  @ApiOperation({ summary: 'List optimizations' })
  @ApiQuery({ name: 'organization_id', required: true })
  @ApiQuery({ name: 'type', required: false, enum: OptimizationType })
  @ApiQuery({ name: 'status', required: false, enum: OptimizationStatus })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async listOptimizations(
    @Query('organization_id') organizationId: string,
    @Query('type') type?: OptimizationType,
    @Query('status') status?: OptimizationStatus,
    @Query('page') page: number = 1,
    @Query('limit') limit: number = 20,
  ) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.optimizationService.listOptimizations(organizationId, { type, status, page, limit });
  }

  @Get('optimizations/:id')
  @ApiOperation({ summary: 'Get optimization' })
  @ApiParam({ name: 'id', description: 'Optimization ID' })
  @ApiQuery({ name: 'organization_id', required: true })
  async getOptimization(
    @Param('id') optimizationId: string,
    @Query('organization_id') organizationId: string,
  ) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.optimizationService.getOptimization(organizationId, optimizationId);
  }

  @Get('optimizations/:id/result')
  @ApiOperation({ summary: 'Get optimization results' })
  @ApiParam({ name: 'id', description: 'Optimization ID' })
  @ApiQuery({ name: 'organization_id', required: true })
  async getOptimizationResult(
    @Param('id') optimizationId: string,
    @Query('organization_id') organizationId: string,
  ) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.optimizationService.getOptimizationResult(organizationId, optimizationId);
  }

  @Post('optimizations/:id/scenarios')
  @ApiOperation({ summary: 'Run scenario analysis on optimization' })
  @ApiParam({ name: 'id', description: 'Optimization ID' })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        scenarios: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              name: { type: 'string' },
              parameter_changes: { type: 'object' },
            },
            required: ['name', 'parameter_changes'],
          },
        },
      },
      required: ['scenarios'],
    },
  })
  async runOptimizationScenarios(
    @Param('id') optimizationId: string,
    @Query('organization_id') organizationId: string,
    @Body() body: { scenarios: Array<{ name: string; parameter_changes: Record<string, any> }> },
  ) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    if (!body.scenarios || body.scenarios.length === 0) throw new BadRequestException('scenarios is required');
    return this.optimizationService.runScenarios(organizationId, optimizationId, body.scenarios);
  }

  // ============================================================
  // Health Check
  // ============================================================

  // ============================================================
  // Demand Forecasting & Reorder Recommendations
  // ============================================================

  @Post('demand-forecast')
  @ApiOperation({ summary: 'Generate demand forecast for products' })
  @ApiResponse({ status: 201, description: 'Demand forecast generated' })
  async generateDemandForecast(
    @Body() body: {
      organization_id: string;
      user_id: string;
      product_ids?: string[];
      category_ids?: string[];
      horizon_days?: number;
      frequency?: ForecastFrequency;
      method?: ForecastMethod;
      include_seasonality?: boolean;
      include_external_factors?: boolean;
    },
  ): Promise<DemandForecastResult[]> {
    if (!body.organization_id) throw new BadRequestException('organization_id is required');
    if (!body.user_id) throw new BadRequestException('user_id is required');
    return this.demandForecastingService.generateDemandForecast(body.organization_id, body.user_id, {
      product_ids: body.product_ids,
      category_ids: body.category_ids,
      horizon_days: body.horizon_days,
      frequency: body.frequency,
      method: body.method,
      include_seasonality: body.include_seasonality,
      include_external_factors: body.include_external_factors,
    });
  }

  @Get('demand-forecast/supplier-lead-times')
  @ApiOperation({ summary: 'Get supplier lead time analysis' })
  @ApiQuery({ name: 'organization_id', required: true })
  async getSupplierLeadTimes(@Query('organization_id') organizationId: string): Promise<SupplierLeadTimeData[]> {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.demandForecastingService.getSupplierLeadTimeAnalysis(organizationId);
  }

  @Get('demand-forecast/reorder-recommendations')
  @ApiOperation({ summary: 'Get reorder recommendations based on demand forecast' })
  @ApiQuery({ name: 'organization_id', required: true })
  async getReorderRecommendations(@Query('organization_id') organizationId: string) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.demandForecastingService.generateReorderRecommendations(organizationId);
  }

  @Get('health')
  @ApiOperation({ summary: 'Health check' })
  async healthCheck() {
    return {
      status: 'ok',
      module: 'advanced-analytics',
      timestamp: new Date().toISOString(),
      services: {
        forecasting: 'available',
        anomaly_detection: 'available',
        cohort_analysis: 'available',
        segmentation: 'available',
        attribution: 'available',
        optimization: 'available',
        demand_forecasting: 'available',
      },
    };
  }
}
