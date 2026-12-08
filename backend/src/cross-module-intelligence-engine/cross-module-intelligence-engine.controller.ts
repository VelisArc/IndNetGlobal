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
  Req,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';

import { CrossModuleIntelligenceEngineService } from './cross-module-intelligence-engine.service';
import type {
  IntelligenceQueryDto,
  IntelligenceResponseDto,
  PredictiveInsightDto,
  AnomalyEventDto,
  IntelligenceSubscriptionDto,
  ModelRegistryDto,
  IntelligenceHealthDto,
  RealTimeInsightDto,
} from './dto';

@ApiTags('Cross-Module Intelligence Engine')
@ApiBearerAuth()
@Controller('api/v1/intelligence')
export class CrossModuleIntelligenceEngineController {
  constructor(
    private readonly intelligenceService: CrossModuleIntelligenceEngineService,
  ) {}

  @Post('query')
  @ApiOperation({ summary: 'Execute cross-module intelligence query' })
  @ApiResponse({ status: 200, description: 'Intelligence query executed successfully' })
  @HttpCode(HttpStatus.OK)
  async queryIntelligence(
    @Body() query: IntelligenceQueryDto,
    @Req() req: any,
  ): Promise<IntelligenceResponseDto> {
    query.tenantId = query.tenantId || req.user?.tenantId;
    return this.intelligenceService.queryIntelligence(query);
  }

  @Post('correlation')
  @ApiOperation({ summary: 'Perform cross-module correlation analysis' })
  @ApiResponse({ status: 200, description: 'Correlation analysis completed' })
  async analyzeCorrelation(
    @Body() query: IntelligenceQueryDto,
    @Req() req: any,
  ) {
    query.tenantId = query.tenantId || req.user?.tenantId;
    query.queryType = 'cross_module_correlation';
    return this.intelligenceService.queryIntelligence(query);
  }

  @Post('predict')
  @ApiOperation({ summary: 'Generate predictive insights' })
  @ApiResponse({ status: 200, description: 'Predictive insights generated' })
  async generatePredictions(
    @Body() query: IntelligenceQueryDto,
    @Req() req: any,
  ) {
    query.tenantId = query.tenantId || req.user?.tenantId;
    query.queryType = 'predictive_insight';
    return this.intelligenceService.queryIntelligence(query);
  }

  @Post('anomalies/detect')
  @ApiOperation({ summary: 'Detect anomalies across modules' })
  @ApiResponse({ status: 200, description: 'Anomaly detection completed' })
  async detectAnomalies(
    @Body() query: IntelligenceQueryDto,
    @Req() req: any,
  ) {
    query.tenantId = query.tenantId || req.user?.tenantId;
    query.queryType = 'anomaly_detection';
    return this.intelligenceService.queryIntelligence(query);
  }

  @Post('trends')
  @ApiOperation({ summary: 'Analyze trends across modules' })
  @ApiResponse({ status: 200, description: 'Trend analysis completed' })
  async analyzeTrends(
    @Body() query: IntelligenceQueryDto,
    @Req() req: any,
  ) {
    query.tenantId = query.tenantId || req.user?.tenantId;
    query.queryType = 'trend_analysis';
    return this.intelligenceService.queryIntelligence(query);
  }

  @Post('simulate')
  @ApiOperation({ summary: 'Run what-if simulation' })
  @ApiResponse({ status: 200, description: 'Simulation completed' })
  async runSimulation(
    @Body() query: IntelligenceQueryDto,
    @Req() req: any,
  ) {
    query.tenantId = query.tenantId || req.user?.tenantId;
    query.queryType = 'what_if_simulation';
    return this.intelligenceService.queryIntelligence(query);
  }

  @Post('root-cause')
  @ApiOperation({ summary: 'Perform root cause analysis' })
  @ApiResponse({ status: 200, description: 'Root cause analysis completed' })
  async rootCauseAnalysis(
    @Body() query: IntelligenceQueryDto,
    @Req() req: any,
  ) {
    query.tenantId = query.tenantId || req.user?.tenantId;
    query.queryType = 'root_cause_analysis';
    return this.intelligenceService.queryIntelligence(query);
  }

  @Post('optimize')
  @ApiOperation({ summary: 'Generate optimization recommendations' })
  @ApiResponse({ status: 200, description: 'Optimization recommendations generated' })
  async generateOptimizations(
    @Body() query: IntelligenceQueryDto,
    @Req() req: any,
  ) {
    query.tenantId = query.tenantId || req.user?.tenantId;
    query.queryType = 'optimization_recommendation';
    return this.intelligenceService.queryIntelligence(query);
  }

  @Post('subscriptions')
  @ApiOperation({ summary: 'Create intelligence subscription' })
  @ApiResponse({ status: 201, description: 'Subscription created' })
  @HttpCode(HttpStatus.CREATED)
  async createSubscription(
    @Body() subscription: IntelligenceSubscriptionDto,
    @Req() req: any,
  ) {
    subscription.tenantId = subscription.tenantId || req.user?.tenantId;
    return this.intelligenceService.createSubscription(subscription);
  }

  @Get('subscriptions')
  @ApiOperation({ summary: 'Get all subscriptions for tenant' })
  @ApiResponse({ status: 200, description: 'Subscriptions retrieved' })
  async getSubscriptions(@Req() req: any) {
    const tenantId = req.user?.tenantId;
    return this.intelligenceService.getSubscriptions(tenantId);
  }

  @Put('subscriptions/:subscriptionId')
  @ApiOperation({ summary: 'Update subscription' })
  @ApiResponse({ status: 200, description: 'Subscription updated' })
  async updateSubscription(
    @Param('subscriptionId') subscriptionId: string,
    @Body() updates: Partial<IntelligenceSubscriptionDto>,
    @Req() req: any,
  ) {
    return this.intelligenceService.updateSubscription(subscriptionId, updates);
  }

  @Delete('subscriptions/:subscriptionId')
  @ApiOperation({ summary: 'Delete subscription' })
  @ApiResponse({ status: 204, description: 'Subscription deleted' })
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteSubscription(
    @Param('subscriptionId') subscriptionId: string,
    @Req() req: any,
  ) {
    const tenantId = req.user?.tenantId;
    return this.intelligenceService.deleteSubscription(subscriptionId, tenantId);
  }

  @Post('models')
  @ApiOperation({ summary: 'Register ML model' })
  @ApiResponse({ status: 201, description: 'Model registered' })
  @HttpCode(HttpStatus.CREATED)
  async registerModel(
    @Body() model: ModelRegistryDto,
    @Req() req: any,
  ) {
    model.tenantId = model.tenantId || req.user?.tenantId;
    return this.intelligenceService.registerModel(model);
  }

  @Post('models/:modelId/deploy')
  @ApiOperation({ summary: 'Deploy ML model' })
  @ApiResponse({ status: 200, description: 'Model deployed' })
  async deployModel(@Param('modelId') modelId: string) {
    return this.intelligenceService.deployModel(modelId);
  }

  @Post('models/:modelId/retrain')
  @ApiOperation({ summary: 'Retrain ML model' })
  @ApiResponse({ status: 202, description: 'Retraining started' })
  @HttpCode(HttpStatus.ACCEPTED)
  async retrainModel(
    @Param('modelId') modelId: string,
    @Body() body: { trainingData?: any },
  ) {
    return this.intelligenceService.retrainModel(modelId, body.trainingData);
  }

  @Get('models')
  @ApiOperation({ summary: 'Get model registry' })
  @ApiResponse({ status: 200, description: 'Model registry retrieved' })
  async getModels(@Req() req: any) {
    const tenantId = req.user?.tenantId;
    return this.intelligenceService.getModelRegistry(tenantId);
  }

  @Post('features/compute')
  @ApiOperation({ summary: 'Compute feature vectors' })
  @ApiResponse({ status: 200, description: 'Features computed' })
  async computeFeatures(
    @Body() request: any,
    @Req() req: any,
  ) {
    request.tenantId = request.tenantId || req.user?.tenantId;
    return this.intelligenceService.computeFeatures(request);
  }

  @Get('features/:entityType/:entityId')
  @ApiOperation({ summary: 'Get feature vectors for entity' })
  @ApiResponse({ status: 200, description: 'Feature vectors retrieved' })
  async getFeatures(
    @Param('entityType') entityType: string,
    @Param('entityId') entityId: string,
    @Req() req: any,
  ) {
    const tenantId = req.user?.tenantId;
    return this.intelligenceService.getFeatureVectors(tenantId, entityType, [entityId]);
  }

  @Get('health')
  @ApiOperation({ summary: 'Get intelligence engine health status' })
  @ApiResponse({ status: 200, description: 'Health status retrieved' })
  async getHealth(): Promise<IntelligenceHealthDto> {
    return this.intelligenceService.getHealthStatus();
  }

  @Get('insights/recent')
  @ApiOperation({ summary: 'Get recent predictive insights' })
  @ApiResponse({ status: 200, description: 'Recent insights retrieved' })
  async getRecentInsights(
    @Req() req: any,
    @Query('limit') limit: number = 50,
    @Query('module') module?: string,
  ) {
    const tenantId = req.user?.tenantId;
    // This would query the predictive insights repository
    return { insights: [], tenantId, limit, module };
  }

  @Get('anomalies/recent')
  @ApiOperation({ summary: 'Get recent anomalies' })
  @ApiResponse({ status: 200, description: 'Recent anomalies retrieved' })
  async getRecentAnomalies(
    @Req() req: any,
    @Query('limit') limit: number = 50,
    @Query('severity') severity?: string,
    @Query('module') module?: string,
  ) {
    const tenantId = req.user?.tenantId;
    return { anomalies: [], tenantId, limit, severity, module };
  }

  @Get('correlations/recent')
  @ApiOperation({ summary: 'Get recent correlations' })
  @ApiResponse({ status: 200, description: 'Recent correlations retrieved' })
  async getRecentCorrelations(
    @Query('limit') limit: number = 50,
    @Query('minStrength') minStrength: number = 0.5,
    @Req() req: any,
  ) {
    const tenantId = req.user?.tenantId;
    return { correlations: [], tenantId, limit, minStrength };
  }
}