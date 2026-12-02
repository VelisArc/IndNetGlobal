import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { ForecastingService } from './forecasting.service';
import { ForecastingAdvancedService } from './forecasting-advanced.service';

const READ_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
  Role.APPROVER,
  Role.FINANCE_VIEWER,
  Role.PRODUCT_DESIGNER,
  Role.VIEWER,
  'inventory_controller',
  'logistics_viewer',
  'warehouse_manager',
  'operations_manager',
];

const WRITE_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
  'inventory_controller',
  'warehouse_manager',
  'operations_manager',
];

@Controller('api/v1/private/forecasting')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class ForecastingController {
  constructor(
    private readonly forecastingService: ForecastingService,
    private readonly advancedForecastingService: ForecastingAdvancedService,
  ) {}

  @Get('summary')
  @Roles(...READ_ROLES)
  summary(@Req() req: any) {
    return this.forecastingService.getSummary(req.user.organization_id);
  }

  @Get('policy')
  @Roles(...READ_ROLES)
  getPolicy(@Req() req: any) {
    return this.forecastingService.getPolicy(req.user.organization_id);
  }

  @Put('policy')
  @Roles(...WRITE_ROLES)
  updatePolicy(@Req() req: any, @Body() body: any) {
    return this.forecastingService.updatePolicy(
      req.user.organization_id,
      body || {},
    );
  }

  @Post('sweep')
  @Roles(...WRITE_ROLES)
  runSweep(@Req() req: any, @Body() body: any = {}) {
    return this.forecastingService.runForecastSweep(
      req.user.organization_id,
      {
        horizon: body?.horizon ? Number(body.horizon) : undefined,
        actorId: req.user.id,
      },
    );
  }

  @Post('items/:itemId/forecast')
  @Roles(...WRITE_ROLES)
  forecastItem(
    @Req() req: any,
    @Param('itemId', ParseUUIDPipe) itemId: string,
    @Body() body: any = {},
  ) {
    return this.forecastingService.runForecastForItem(
      req.user.organization_id,
      itemId,
      { horizon: body?.horizon ? Number(body.horizon) : undefined, actorId: req.user.id },
    );
  }

  @Get('forecasts')
  @Roles(...READ_ROLES)
  listForecasts(
    @Req() req: any,
    @Query('itemId') itemId?: string,
    @Query('grade') grade?: string,
    @Query('limit') limit?: string,
  ) {
    return this.forecastingService.listForecasts(req.user.organization_id, {
      itemId,
      grade,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Get('forecasts/:forecastId')
  @Roles(...READ_ROLES)
  getForecast(
    @Req() req: any,
    @Param('forecastId', ParseUUIDPipe) forecastId: string,
  ) {
    return this.forecastingService.getForecast(req.user.organization_id, forecastId);
  }

  @Get('recommendations')
  @Roles(...READ_ROLES)
  listRecommendations(
    @Req() req: any,
    @Query('status') status?: string,
    @Query('priority') priority?: string,
    @Query('limit') limit?: string,
  ) {
    return this.forecastingService.listRecommendations(
      req.user.organization_id,
      { status, priority, limit: limit ? Number(limit) : undefined },
    );
  }

  @Post('recommendations/:id/decision')
  @Roles(...WRITE_ROLES)
  decide(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    const decision = body?.decision === 'accept' ? 'accept' : 'reject';
    return this.forecastingService.decideRecommendation(
      req.user.organization_id,
      id,
      {
        decision,
        reason: body?.reason ? String(body.reason).slice(0, 300) : undefined,
      },
      { id: req.user.id, name: `${req.user.first_name || ''} ${req.user.last_name || ''}`.trim() },
    );
  }

  // ============================================================
  // Advanced Forecasting Features - Accuracy Analysis
  // ============================================================

  @Get('accuracy/:itemId')
  @Roles(...READ_ROLES)
  async getForecastAccuracy(@Req() req: any, @Param('itemId', ParseUUIDPipe) itemId: string) {
    return this.advancedForecastingService.getForecastAccuracy(
      req.user.organization_id,
      itemId,
    );
  }

  @Get('accuracy/:itemId/metrics')
  @Roles(...READ_ROLES)
  async getAccuracyMetrics(@Req() req: any, @Param('itemId', ParseUUIDPipe) itemId: string) {
    return this.advancedForecastingService.getForecastAccuracy(req.user.organization_id, itemId);
  }

  @Get('bias/:itemId')
  @Roles(...READ_ROLES)
  async getForecastBias(@Req() req: any, @Param('itemId', ParseUUIDPipe) itemId: string) {
    return this.advancedForecastingService.getForecastBias(
      req.user.organization_id,
      itemId,
    );
  }

  @Get('bias/:itemId/analysis')
  @Roles(...READ_ROLES)
  async getBiasAnalysis(@Req() req: any, @Param('itemId', ParseUUIDPipe) itemId: string) {
    return this.advancedForecastingService.getForecastBias(req.user.organization_id, itemId);
  }

  @Get('seasonality/:itemId')
  @Roles(...READ_ROLES)
  async getSeasonality(@Req() req: any, @Param('itemId', ParseUUIDPipe) itemId: string) {
    return this.advancedForecastingService.analyzeSeasonality(
      req.user.organization_id,
      itemId,
    );
  }

  @Post('items/:itemId/simulate')
  @Roles(...WRITE_ROLES)
  async simulateForecast(@Req() req: any, @Param('itemId', ParseUUIDPipe) itemId: string, @Body() body: any) {
    return this.advancedForecastingService.simulateForecast(
      req.user.organization_id,
      itemId,
      body || {},
    );
  }

  @Post('items/:itemId/simulation')
  @Roles(...WRITE_ROLES)
  async runSimulation(@Req() req: any, @Param('itemId', ParseUUIDPipe) itemId: string, @Body() body: any) {
    return this.advancedForecastingService.simulateForecast(
      req.user.organization_id,
      itemId,
      { scenario: body?.scenario, variations: body?.variations, horizon: body?.horizon },
    );
  }

  @Post('batch-forecast')
  @Roles(...WRITE_ROLES)
  async batchForecast(@Req() req: any, @Body() body: any) {
    return this.advancedForecastingService.batchForecast(
      req.user.organization_id,
      body?.item_ids || [],
      body?.horizon,
      { actor_id: req.user.id },
    );
  }

  @Post('batch-forecasting')
  @Roles(...WRITE_ROLES)
  async runBatchForecasting(@Req() req: any, @Body() body: any) {
    const itemIds = body?.item_ids || [body?.item_id].filter(Boolean);
    return this.advancedForecastingService.batchForecast(
      req.user.organization_id,
      itemIds,
      body?.horizon,
      { actor_id: req.user.id },
    );
  }

  @Get('inventory-optimization')
  @Roles(...READ_ROLES)
  async getInventoryOptimization(@Req() req: any, @Query('itemId') itemId?: string) {
    return this.advancedForecastingService.getInventoryOptimization(
      req.user.organization_id,
      { item_id: itemId },
    );
  }

  @Get('inventory-optimization/recommendations')
  @Roles(...READ_ROLES)
  async getOptimizationRecommendations(@Req() req: any, @Query('itemId') itemId?: string, @Query('all') all?: string) {
    const filters = all === 'true' ? {} : { item_id: itemId };
    return this.advancedForecastingService.getInventoryOptimization(req.user.organization_id, filters);
  }

  @Post('inventory-optimization')
  @Roles(...WRITE_ROLES)
  async optimizeInventory(@Req() req: any, @Body() body: any) {
    const itemIds = body?.item_ids || [body?.item_id].filter(Boolean);
    return this.advancedForecastingService.runInventoryOptimization(
      req.user.organization_id,
      itemIds,
      body?.constraints || {},
      { actor_id: req.user.id },
    );
  }

  @Post('inventory-optimization/run')
  @Roles(...WRITE_ROLES)
  async runOptimization(@Req() req: any, @Body() body: any) {
    const itemIds = body?.item_ids || [body?.item_id].filter(Boolean);
    return this.advancedForecastingService.runInventoryOptimization(
      req.user.organization_id,
      itemIds,
      body?.constraints || {},
      { actor_id: req.user.id },
    );
  }

  @Post('items/:itemId/optimize-reorder')
  @Roles(...WRITE_ROLES)
  async optimizeReorderPoint(@Req() req: any, @Param('itemId', ParseUUIDPipe) itemId: string) {
    return this.advancedForecastingService.optimizeReorderPoint(
      req.user.organization_id,
      itemId,
      { actor_id: req.user.id },
    );
  }

  @Post('items/:itemId/reorder-analysis')
  @Roles(...WRITE_ROLES)
  async analyzeReorderPoint(@Req() req: any, @Param('itemId', ParseUUIDPipe) itemId: string) {
    return this.advancedForecastingService.optimizeReorderPoint(
      req.user.organization_id,
      itemId,
      { actor_id: req.user.id },
    );
  }

  @Get('supply-demand-gap')
  @Roles(...READ_ROLES)
  async getSupplyDemandGap(@Req() req: any, @Query('itemId') itemId?: string) {
    return this.advancedForecastingService.analyzeSupplyDemandGap(
      req.user.organization_id,
      { item_id: itemId },
    );
  }

  @Get('supply-demand-gap/analysis')
  @Roles(...READ_ROLES)
  async analyzeSupplyDemandGap(@Req() req: any, @Query('itemId') itemId?: string) {
    return this.advancedForecastingService.analyzeSupplyDemandGap(
      req.user.organization_id,
      { item_id: itemId },
    );
  }

  @Get('what-if-analysis')
  @Roles(...READ_ROLES)
  async getWhatIfAnalysis(@Req() req: any, @Query() query: any) {
    return this.advancedForecastingService.whatIfAnalysis(
      req.user.organization_id,
      {
        scenario: query.scenario,
        parameters: query.parameters,
        horizon: query.horizon ? Number(query.horizon) : undefined,
      },
    );
  }

  @Get('what-if/scenarios')
  @Roles(...READ_ROLES)
  async listWhatIfScenarios(@Req() req: any) {
    return this.advancedForecastingService.whatIfAnalysis(
      req.user.organization_id,
      { scenario: 'list', parameters: {} },
    );
  }

  @Post('model-training')
  @Roles(...WRITE_ROLES)
  async trainModel(@Req() req: any, @Body() body: any) {
    return this.advancedForecastingService.trainForecastModel(
      req.user.organization_id,
      body || {},
      { actor_id: req.user.id },
    );
  }

  @Get('model-performance/:modelId')
  @Roles(...READ_ROLES)
  async getModelPerformance(@Req() req: any, @Param('modelId', ParseUUIDPipe) modelId: string) {
    return this.advancedForecastingService.getModelPerformance(req.user.organization_id, modelId);
  }

  @Get('model-performance')
  @Roles(...READ_ROLES)
  async listModelPerformance(@Req() req: any, @Query('modelId') modelId?: string) {
    if (modelId) {
      return this.advancedForecastingService.getModelPerformance(req.user.organization_id, modelId);
    }
    return { message: 'Specify modelId query parameter' };
  }

  @Post('feature-importance/:itemId')
  @Roles(...READ_ROLES)
  async getFeatureImportance(@Req() req: any, @Param('itemId', ParseUUIDPipe) itemId: string) {
    return this.advancedForecastingService.getFeatureImportance(req.user.organization_id, itemId);
  }

  @Get('feature-importance/:itemId')
  @Roles(...READ_ROLES)
  async computeFeatureImportance(@Req() req: any, @Param('itemId', ParseUUIDPipe) itemId: string) {
    return this.advancedForecastingService.getFeatureImportance(req.user.organization_id, itemId);
  }

  @Get('confidence-intervals/:itemId')
  @Roles(...READ_ROLES)
  async getConfidenceIntervals(@Req() req: any, @Param('itemId', ParseUUIDPipe) itemId: string, @Query('horizon') horizon?: string) {
    return this.advancedForecastingService.getForecastConfidenceIntervals(
      req.user.organization_id,
      itemId,
      horizon ? Number(horizon) : undefined,
    );
  }

  @Get('confidence/:itemId')
  @Roles(...READ_ROLES)
  async getForecastConfidence(@Req() req: any, @Param('itemId', ParseUUIDPipe) itemId: string, @Query('horizon') horizon?: string) {
    return this.advancedForecastingService.getForecastConfidenceIntervals(
      req.user.organization_id,
      itemId,
      horizon ? Number(horizon) : undefined,
    );
  }

  // ============================================================
  // Reorder Point Optimization Endpoints
  // ============================================================

  @Get('reorder-points/auto-optimize')
  @Roles(...WRITE_ROLES)
  async autoOptimizeReorderPoints(@Req() req: any, @Query('itemId') itemId?: string) {
    const filter = itemId ? { item_id: itemId } : undefined;
    const recommendations = await this.advancedForecastingService.analyzeSupplyDemandGap(
      req.user.organization_id,
      filter || {},
    );
    
    return {
      organization_id: req.user.organization_id,
      optimized_recommendations: recommendations.gaps.map(gap => ({
        item_id: gap.item_id,
        reorder_point: gap.demand || gap.gap,
        safety_stock: gap.demand * 0.25,
        recommended_action: gap.status,
      })),
      analysis_timestamp: new Date().toISOString(),
    };
  }

  // ============================================================
  // Advanced Forecasting Methods
  // ============================================================

  @Get('advanced/confidence/:itemId')
  @Roles(...READ_ROLES)
  getForecastWithConfidence(@Req() req: any, @Param('itemId', ParseUUIDPipe) itemId: string) {
    return this.forecastingService.getForecastWithConfidence(
      req.user.organization_id,
      itemId,
    );
  }

  @Get('advanced/cross-dock/:itemId')
  @Roles(...READ_ROLES)
  analyzeCrossDockFeasibility(@Req() req: any, @Param('itemId', ParseUUIDPipe) itemId: string) {
    return this.forecastingService.analyzeCrossDockFeasibility(
      req.user.organization_id,
      itemId,
    );
  }

  @Post('advanced/segment-demand')
  @Roles(...READ_ROLES)
  segmentDemand(@Req() req: any, @Body() body: { itemIds: string[] }) {
    return this.forecastingService.segmentDemand(
      req.user.organization_id,
      body.itemIds || [],
    );
  }

  @Get('advanced/error-analysis/:itemId')
  @Roles(...READ_ROLES)
  analyzeForecastErrors(@Req() req: any, @Param('itemId', ParseUUIDPipe) itemId: string) {
    return this.forecastingService.analyzeForecastErrors(
      req.user.organization_id,
      itemId,
    );
  }

  @Get('advanced/multi-stage/:itemId')
  @Roles(...READ_ROLES)
  getMultiStageForecast(@Req() req: any, @Param('itemId', ParseUUIDPipe) itemId: string) {
    return this.forecastingService.getMultiStageForecast(
      req.user.organization_id,
      itemId,
    );
  }

  @Post('advanced/sensitivity/:itemId')
  @Roles(...READ_ROLES)
  getSensitivityAnalysis(
    @Req() req: any,
    @Param('itemId', ParseUUIDPipe) itemId: string,
    @Body() body: { parameters: Array<{ param: string; delta: number }> },
  ) {
    return this.forecastingService.sensitivityAnalysis(
      req.user.organization_id,
      itemId,
      body.parameters || [],
    );
  }
}