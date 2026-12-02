import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  ParseUUIDPipe,
  HttpCode,
  HttpStatus,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';

import { PredictiveAnalyticsService } from './services/predictive-analytics.service';
import type {
  CreateModelDto,
  TrainModelDto,
  GenerateForecastDto,
  GenerateSpendPredictionDto,
  DetectAnomaliesDto,
  OptimizePriceDto,
  CalculateSupplierRiskDto,
  CalculateSafetyStockDto,
  RunWhatIfScenarioDto,
} from './services/predictive-analytics.service';
import {
  PredictiveModel,
  PredictiveModelType,
  ModelStatus,
  ModelTrainingRun,
  DemandForecast,
  SpendPrediction,
  SupplierRiskPrediction,
  AnomalyDetection,
  PriceOptimizationRecommendation,
  InventoryOptimizationRecommendation,
  WhatIfScenario,
  PredictiveAlert,
} from './entities/predictive-model.entity';

@ApiTags('Predictive Analytics')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, OrgScopeGuard)
@Controller('api/v1/private/predictive-analytics')
export class PredictiveAnalyticsController {
  constructor(private readonly service: PredictiveAnalyticsService) {}

  // ==================== Model Management ====================

  @Post('models')
  @ApiOperation({ summary: 'Create a new predictive model' })
  @ApiResponse({ status: 201, type: PredictiveModel })
  async createModel(
    @Query('organizationId', ParseUUIDPipe) organizationId: string,
    @Query('userId', ParseUUIDPipe) userId: string,
    @Body() dto: CreateModelDto,
  ): Promise<PredictiveModel> {
    return this.service.createModel(organizationId, userId, dto);
  }

  @Get('models')
  @ApiOperation({ summary: 'Get all predictive models for organization' })
  @ApiResponse({ status: 200, description: 'List of models' })
  @ApiQuery({ name: 'model_type', required: false, enum: PredictiveModelType })
  @ApiQuery({ name: 'status', required: false, enum: ModelStatus })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'offset', required: false, type: Number })
  async getModels(
    @Query('organizationId', ParseUUIDPipe) organizationId: string,
    @Query('model_type') modelType?: PredictiveModelType,
    @Query('status') status?: ModelStatus,
    @Query('limit') limit?: number,
    @Query('offset') offset?: number,
  ) {
    return this.service.getModels(organizationId, { model_type: modelType, status, limit, offset });
  }

  @Get('models/:id')
  @ApiOperation({ summary: 'Get model by ID' })
  @ApiResponse({ status: 200, type: PredictiveModel })
  async getModel(
    @Query('organizationId', ParseUUIDPipe) organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<PredictiveModel> {
    return this.service.getModelById(organizationId, id);
  }

  @Post('models/:id/train')
  @ApiOperation({ summary: 'Start model training' })
  @ApiResponse({ status: 201, type: ModelTrainingRun })
  async trainModel(
    @Query('organizationId', ParseUUIDPipe) organizationId: string,
    @Query('userId', ParseUUIDPipe) userId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: TrainModelDto,
  ): Promise<ModelTrainingRun> {
    return this.service.trainModel(organizationId, userId, id, dto);
  }

  // ==================== Demand Forecasting ====================

  @Post('forecasts/demand')
  @ApiOperation({ summary: 'Generate demand forecast for a product' })
  @ApiResponse({ status: 201, type: [DemandForecast] })
  async generateDemandForecast(
    @Query('organizationId', ParseUUIDPipe) organizationId: string,
    @Query('userId', ParseUUIDPipe) userId: string,
    @Body() dto: GenerateForecastDto,
  ): Promise<DemandForecast[]> {
    return this.service.generateDemandForecast(organizationId, userId, dto);
  }

  @Get('forecasts/demand')
  @ApiOperation({ summary: 'Get demand forecasts' })
  @ApiResponse({ status: 200, description: 'List of demand forecasts' })
  @ApiQuery({ name: 'product_id', required: false, type: String })
  @ApiQuery({ name: 'warehouse_id', required: false, type: String })
  @ApiQuery({ name: 'start_date', required: false, type: Date })
  @ApiQuery({ name: 'end_date', required: false, type: Date })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'offset', required: false, type: Number })
  async getDemandForecasts(
    @Query('organizationId', ParseUUIDPipe) organizationId: string,
    @Query('product_id') productId?: string,
    @Query('warehouse_id') warehouseId?: string,
    @Query('start_date') startDate?: Date,
    @Query('end_date') endDate?: Date,
    @Query('limit') limit?: number,
    @Query('offset') offset?: number,
  ) {
    return this.service.getDemandForecasts(organizationId, {
      product_id: productId,
      warehouse_id: warehouseId,
      start_date: startDate,
      end_date: endDate,
      limit,
      offset,
    });
  }

  // ==================== Spend Prediction ====================

  @Post('predictions/spend')
  @ApiOperation({ summary: 'Generate spend prediction' })
  @ApiResponse({ status: 201, type: SpendPrediction })
  async generateSpendPrediction(
    @Query('organizationId', ParseUUIDPipe) organizationId: string,
    @Query('userId', ParseUUIDPipe) userId: string,
    @Body() dto: GenerateSpendPredictionDto,
  ): Promise<SpendPrediction> {
    return this.service.generateSpendPrediction(organizationId, userId, dto);
  }

  // ==================== Anomaly Detection ====================

  @Post('anomalies/detect')
  @ApiOperation({ summary: 'Detect anomalies in time series data' })
  @ApiResponse({ status: 201, type: [AnomalyDetection] })
  async detectAnomalies(
    @Query('organizationId', ParseUUIDPipe) organizationId: string,
    @Query('userId', ParseUUIDPipe) userId: string,
    @Body() dto: DetectAnomaliesDto,
  ): Promise<AnomalyDetection[]> {
    return this.service.detectAnomalies(organizationId, userId, dto);
  }

  @Get('anomalies')
  @ApiOperation({ summary: 'Get detected anomalies' })
  @ApiResponse({ status: 200, description: 'List of anomalies' })
  @ApiQuery({ name: 'entity_type', required: false, type: String })
  @ApiQuery({ name: 'entity_id', required: false, type: String })
  @ApiQuery({ name: 'status', required: false, type: String })
  @ApiQuery({ name: 'severity', required: false, type: String })
  @ApiQuery({ name: 'start_date', required: false, type: Date })
  @ApiQuery({ name: 'end_date', required: false, type: Date })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'offset', required: false, type: Number })
  async getAnomalies(
    @Query('organizationId', ParseUUIDPipe) organizationId: string,
    @Query('entity_type') entityType?: string,
    @Query('entity_id') entityId?: string,
    @Query('status') status?: string,
    @Query('severity') severity?: string,
    @Query('start_date') startDate?: Date,
    @Query('end_date') endDate?: Date,
    @Query('limit') limit?: number,
    @Query('offset') offset?: number,
  ) {
    return this.service.getAnomalies(organizationId, {
      entity_type: entityType,
      entity_id: entityId,
      status,
      severity,
      start_date: startDate,
      end_date: endDate,
      limit,
      offset,
    });
  }

  @Put('anomalies/:id/status')
  @ApiOperation({ summary: 'Update anomaly status' })
  @ApiResponse({ status: 200, type: AnomalyDetection })
  async updateAnomalyStatus(
    @Query('organizationId', ParseUUIDPipe) organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('userId', ParseUUIDPipe) userId: string,
    @Body('status') status: string,
    @Body('resolution_notes') resolutionNotes?: string,
  ): Promise<AnomalyDetection> {
    return this.service.updateAnomalyStatus(organizationId, id, status, userId, resolutionNotes);
  }

  // ==================== Price Optimization ====================

  @Post('optimization/price')
  @ApiOperation({ summary: 'Generate price optimization recommendation' })
  @ApiResponse({ status: 201, type: PriceOptimizationRecommendation })
  async optimizePrice(
    @Query('organizationId', ParseUUIDPipe) organizationId: string,
    @Query('userId', ParseUUIDPipe) userId: string,
    @Body() dto: OptimizePriceDto,
  ): Promise<PriceOptimizationRecommendation> {
    return this.service.optimizePrice(organizationId, userId, dto);
  }

  @Get('optimization/price')
  @ApiOperation({ summary: 'Get price optimization recommendations' })
  @ApiResponse({ status: 200, description: 'List of price optimization recommendations' })
  @ApiQuery({ name: 'product_id', required: false, type: String })
  @ApiQuery({ name: 'status', required: false, type: String })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'offset', required: false, type: Number })
  async getPriceOptimizationRecommendations(
    @Query('organizationId', ParseUUIDPipe) organizationId: string,
    @Query('product_id') productId?: string,
    @Query('status') status?: string,
    @Query('limit') limit?: number,
    @Query('offset') offset?: number,
  ) {
    return this.service.getPriceOptimizationRecommendations(organizationId, {
      product_id: productId,
      status,
      limit,
      offset,
    });
  }

  @Put('optimization/price/:id/approve')
  @ApiOperation({ summary: 'Approve price optimization recommendation' })
  @ApiResponse({ status: 200, type: PriceOptimizationRecommendation })
  async approvePriceRecommendation(
    @Query('organizationId', ParseUUIDPipe) organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('userId', ParseUUIDPipe) userId: string,
    @Body('notes') notes?: string,
  ): Promise<PriceOptimizationRecommendation> {
    return this.service.approvePriceRecommendation(organizationId, id, userId, notes);
  }

  // ==================== Supplier Risk ====================

  @Post('risk/supplier')
  @ApiOperation({ summary: 'Calculate supplier risk score' })
  @ApiResponse({ status: 201, type: SupplierRiskPrediction })
  async calculateSupplierRisk(
    @Query('organizationId', ParseUUIDPipe) organizationId: string,
    @Query('userId', ParseUUIDPipe) userId: string,
    @Body() dto: CalculateSupplierRiskDto,
  ): Promise<SupplierRiskPrediction> {
    return this.service.calculateSupplierRisk(organizationId, userId, dto);
  }

  @Get('risk/supplier')
  @ApiOperation({ summary: 'Get supplier risk predictions' })
  @ApiResponse({ status: 200, description: 'List of supplier risk predictions' })
  @ApiQuery({ name: 'supplier_id', required: false, type: String })
  @ApiQuery({ name: 'risk_level', required: false, type: String })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'offset', required: false, type: Number })
  async getSupplierRiskPredictions(
    @Query('organizationId', ParseUUIDPipe) organizationId: string,
    @Query('supplier_id') supplierId?: string,
    @Query('risk_level') riskLevel?: string,
    @Query('limit') limit?: number,
    @Query('offset') offset?: number,
  ) {
    return this.service.getSupplierRiskPredictions(organizationId, {
      supplier_id: supplierId,
      risk_level: riskLevel,
      limit,
      offset,
    });
  }

  // ==================== Inventory Optimization ====================

  @Post('optimization/inventory/safety-stock')
  @ApiOperation({ summary: 'Calculate safety stock recommendation' })
  @ApiResponse({ status: 201, type: InventoryOptimizationRecommendation })
  async calculateSafetyStock(
    @Query('organizationId', ParseUUIDPipe) organizationId: string,
    @Query('userId', ParseUUIDPipe) userId: string,
    @Body() dto: CalculateSafetyStockDto,
  ): Promise<InventoryOptimizationRecommendation> {
    return this.service.calculateSafetyStock(organizationId, userId, dto);
  }

  @Get('optimization/inventory')
  @ApiOperation({ summary: 'Get inventory optimization recommendations' })
  @ApiResponse({ status: 200, description: 'List of inventory optimization recommendations' })
  @ApiQuery({ name: 'product_id', required: false, type: String })
  @ApiQuery({ name: 'warehouse_id', required: false, type: String })
  @ApiQuery({ name: 'recommendation_type', required: false, type: String })
  @ApiQuery({ name: 'status', required: false, type: String })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'offset', required: false, type: Number })
  async getInventoryOptimizationRecommendations(
    @Query('organizationId', ParseUUIDPipe) organizationId: string,
    @Query('product_id') productId?: string,
    @Query('warehouse_id') warehouseId?: string,
    @Query('recommendation_type') recommendationType?: string,
    @Query('status') status?: string,
    @Query('limit') limit?: number,
    @Query('offset') offset?: number,
  ) {
    return this.service.getInventoryOptimizationRecommendations(organizationId, {
      product_id: productId,
      warehouse_id: warehouseId,
      recommendation_type: recommendationType,
      status,
      limit,
      offset,
    });
  }

  // ==================== What-If Scenarios ====================

  @Post('scenarios')
  @ApiOperation({ summary: 'Run what-if scenario analysis' })
  @ApiResponse({ status: 201, type: WhatIfScenario })
  async runWhatIfScenario(
    @Query('organizationId', ParseUUIDPipe) organizationId: string,
    @Query('userId', ParseUUIDPipe) userId: string,
    @Body() dto: RunWhatIfScenarioDto,
  ): Promise<WhatIfScenario> {
    return this.service.runWhatIfScenario(organizationId, userId, dto);
  }

  @Get('scenarios')
  @ApiOperation({ summary: 'Get what-if scenarios' })
  @ApiResponse({ status: 200, description: 'List of what-if scenarios' })
  @ApiQuery({ name: 'scenario_type', required: false, type: String })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'offset', required: false, type: Number })
  async getWhatIfScenarios(
    @Query('organizationId', ParseUUIDPipe) organizationId: string,
    @Query('scenario_type') scenarioType?: string,
    @Query('limit') limit?: number,
    @Query('offset') offset?: number,
  ) {
    return this.service.getWhatIfScenarios(organizationId, {
      scenario_type: scenarioType,
      limit,
      offset,
    });
  }

  // ==================== Predictive Alerts ====================

  @Get('alerts')
  @ApiOperation({ summary: 'Get predictive alerts' })
  @ApiResponse({ status: 200, description: 'List of predictive alerts' })
  @ApiQuery({ name: 'alert_type', required: false, type: String })
  @ApiQuery({ name: 'entity_type', required: false, type: String })
  @ApiQuery({ name: 'entity_id', required: false, type: String })
  @ApiQuery({ name: 'severity', required: false, type: String })
  @ApiQuery({ name: 'status', required: false, type: String })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'offset', required: false, type: Number })
  async getPredictiveAlerts(
    @Query('organizationId', ParseUUIDPipe) organizationId: string,
    @Query('alert_type') alertType?: string,
    @Query('entity_type') entityType?: string,
    @Query('entity_id') entityId?: string,
    @Query('severity') severity?: string,
    @Query('status') status?: string,
    @Query('limit') limit?: number,
    @Query('offset') offset?: number,
  ) {
    return this.service.getPredictiveAlerts(organizationId, {
      alert_type: alertType,
      entity_type: entityType,
      entity_id: entityId,
      severity,
      status,
      limit,
      offset,
    });
  }

  @Put('alerts/:id/acknowledge')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Acknowledge predictive alert' })
  @ApiResponse({ status: 200, type: PredictiveAlert })
  async acknowledgeAlert(
    @Query('organizationId', ParseUUIDPipe) organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('userId', ParseUUIDPipe) userId: string,
  ): Promise<PredictiveAlert> {
    return this.service.acknowledgeAlert(organizationId, id, userId);
  }

  @Put('alerts/:id/resolve')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Resolve predictive alert' })
  @ApiResponse({ status: 200, type: PredictiveAlert })
  async resolveAlert(
    @Query('organizationId', ParseUUIDPipe) organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('userId', ParseUUIDPipe) userId: string,
  ): Promise<PredictiveAlert> {
    return this.service.resolveAlert(organizationId, id, userId);
  }
}