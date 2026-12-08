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
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { PredictiveIntelligenceService } from '../services/predictive-intelligence.service';
import { DemandForecastingService } from '../services/demand-forecasting.service';
import { SupplyForecastingService } from '../services/supply-forecasting.service';
import { PriceForecastingService } from '../services/price-forecasting.service';
import { RiskForecastingService } from '../services/risk-forecasting.service';
import { AnomalyForecastingService } from '../services/anomaly-forecasting.service';
import { ScenarioPlanningService } from '../services/scenario-planning.service';
import { ForecastAccuracyService } from '../services/forecast-accuracy.service';

@ApiTags('Predictive Intelligence')
@ApiBearerAuth()
@Controller('predictive-intelligence')
export class PredictiveIntelligenceController {
  constructor(
    private readonly predictiveService: PredictiveIntelligenceService,
    private readonly demandForecasting: DemandForecastingService,
    private readonly supplyForecasting: SupplyForecastingService,
    private readonly priceForecasting: PriceForecastingService,
    private readonly riskForecasting: RiskForecastingService,
    private readonly anomalyForecasting: AnomalyForecastingService,
    private readonly scenarioPlanning: ScenarioPlanningService,
    private readonly accuracyService: ForecastAccuracyService,
  ) {}

  // ========================================================================
  // MODEL MANAGEMENT
  // ========================================================================

  @Post('models')
  @ApiOperation({ summary: 'Create and train a new predictive model' })
  @ApiResponse({ status: 201, description: 'Model created and training started' })
  async createModel(@Body() body: {
    organization_id: string;
    name: string;
    description?: string;
    model_type: string;
    algorithm: string;
    target_variable: string;
    feature_columns: string[];
    hyperparameters?: Record<string, any>;
    training_config?: Record<string, any>;
    tags?: string[];
  }) {
    return this.predictiveService.createModel(
      body as any,
      body.organization_id,
      'current-user',
    );
  }

  @Get('models')
  @ApiOperation({ summary: 'List predictive models' })
  @ApiResponse({ status: 200, description: 'List of models' })
  async getModels(
    @Query('organization_id') organizationId: string,
    @Query('model_type') modelType?: string,
    @Query('status') status?: string,
    @Query('algorithm') algorithm?: string,
  ) {
    return this.predictiveService.getModels(organizationId, {
      model_type: modelType as any,
      status: status as any,
      algorithm,
    });
  }

  @Get('models/:id')
  @ApiOperation({ summary: 'Get model by ID' })
  @ApiResponse({ status: 200, description: 'Model details' })
  async getModel(
    @Param('id') id: string,
    @Query('organization_id') organizationId: string,
  ) {
    return this.predictiveService.getModel(id, organizationId);
  }

  @Post('models/:id/retrain')
  @ApiOperation({ summary: 'Retrain a model' })
  @ApiResponse({ status: 200, description: 'Retraining started' })
  async retrainModel(
    @Param('id') id: string,
    @Query('organization_id') organizationId: string,
  ) {
    return this.predictiveService.retrainModel(id, organizationId, 'current-user');
  }

  @Post('models/:id/deploy')
  @ApiOperation({ summary: 'Deploy a trained model' })
  @ApiResponse({ status: 200, description: 'Model deployed' })
  async deployModel(
    @Param('id') id: string,
    @Query('organization_id') organizationId: string,
  ) {
    return this.predictiveService.deployModel(id, organizationId);
  }

  @Delete('models/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a model' })
  @ApiResponse({ status: 204, description: 'Model deleted' })
  async deleteModel(@Param('id') id: string) {
    return this.predictiveService.deleteModel('current-user', id);
  }

  // ========================================================================
  // FORECAST GENERATION
  // ========================================================================

  @Post('forecasts')
  @ApiOperation({ summary: 'Generate a forecast' })
  @ApiResponse({ status: 201, description: 'Forecast generated' })
  async generateForecast(@Body() body: {
    organization_id: string;
    model_type: string;
    entity_type: string;
    entity_id: string;
    horizon: string;
    forecast_type?: string;
    confidence_level?: number;
    scenarios?: any[];
    metadata?: Record<string, any>;
  }) {
    // Request payloads carry raw strings; narrow them to the forecast enums the service expects
    return this.predictiveService.generateForecast({
      ...body,
      model_type: body.model_type as any,
      horizon: body.horizon as any,
      forecast_type: body.forecast_type as any,
    });
  }

  @Post('forecasts/batch')
  @ApiOperation({ summary: 'Generate batch forecasts' })
  @ApiResponse({ status: 200, description: 'Batch forecasts generated' })
  async generateBatchForecasts(@Body() body: {
    organization_id: string;
    model_type: string;
    entities: Array<{ entity_type: string; entity_id: string }>;
    horizon: string;
  }) {
    return this.predictiveService.generateBatchForecasts(
      body.organization_id,
      body.model_type as any,
      body.entities,
      body.horizon as any,
    );
  }

  @Get('forecasts')
  @ApiOperation({ summary: 'List forecasts' })
  @ApiResponse({ status: 200, description: 'List of forecasts' })
  async getForecasts(
    @Query('organization_id') organizationId: string,
    @Query('model_id') modelId?: string,
    @Query('entity_type') entityType?: string,
    @Query('entity_id') entityId?: string,
    @Query('status') status?: string,
  ) {
    return this.predictiveService.getForecasts(organizationId, { model_id: modelId, entity_type: entityType, entity_id: entityId, status: status as any });
  }

  @Post('forecasts/:id/validate')
  @ApiOperation({ summary: 'Validate a forecast with actual values' })
  @ApiResponse({ status: 200, description: 'Forecast validated' })
  async validateForecast(@Param('id') id: string, @Body() body: { actual_values: Record<string, number> }) {
    return this.predictiveService.validateForecast('current-user', id, body.actual_values);
  }

  // ========================================================================
  // DEMAND FORECASTING
  // ========================================================================

  @Post('forecasts/demand')
  @ApiOperation({ summary: 'Generate demand forecast' })
  @ApiResponse({ status: 200, description: 'Demand forecast generated' })
  async generateDemandForecast(@Body() body: {
    organization_id: string;
    product_ids?: string[];
    category_ids?: string[];
    location_ids?: string[];
    customer_segment_ids?: string[];
    horizon: string;
    include_promotions: boolean;
    include_seasonality: boolean;
    include_external_factors: boolean;
    confidence_level: number;
  }) {
    // horizon arrives as a raw string from the API contract; narrow it to the forecast enum
    return this.demandForecasting.generateDemandForecast({
      ...body,
      horizon: body.horizon as any,
    });
  }

  // ========================================================================
  // SUPPLY FORECASTING
  // ========================================================================

  @Post('forecasts/supply')
  @ApiOperation({ summary: 'Generate supply forecast' })
  @ApiResponse({ status: 200, description: 'Supply forecast generated' })
  async generateSupplyForecast(@Body() body: {
    organization_id: string;
    supplier_ids?: string[];
    category_ids?: string[];
    material_ids?: string[];
    horizon: string;
    include_lead_time_variability: boolean;
    include_supplier_risk: boolean;
    include_market_conditions: boolean;
    confidence_level: number;
  }) {
    // horizon arrives as a raw string from the API contract; narrow it to the forecast enum
    return this.supplyForecasting.generateSupplyForecast({
      ...body,
      horizon: body.horizon as any,
    });
  }

  // ========================================================================
  // PRICE FORECASTING
  // ========================================================================

  @Post('forecasts/price')
  @ApiOperation({ summary: 'Generate price forecast' })
  @ApiResponse({ status: 200, description: 'Price forecast generated' })
  async generatePriceForecast(@Body() body: {
    organization_id: string;
    material_ids?: string[];
    category_ids?: string[];
    supplier_ids?: string[];
    region_ids?: string[];
    horizon: string;
    include_commodity_indices: boolean;
    include_currency_impact: boolean;
    include_supplier_cost_structure: boolean;
    include_market_demand: boolean;
    confidence_level: number;
  }) {
    // horizon arrives as a raw string from the API contract; narrow it to the forecast enum
    return this.priceForecasting.generatePriceForecast({
      ...body,
      horizon: body.horizon as any,
    });
  }

  // ========================================================================
  // RISK FORECASTING
  // ========================================================================

  @Post('forecasts/risk')
  @ApiOperation({ summary: 'Generate risk forecast' })
  @ApiResponse({ status: 200, description: 'Risk forecast generated' })
  async generateRiskForecast(@Body() body: {
    organization_id: string;
    risk_categories?: string[];
    business_units?: string[];
    horizon: string;
    include_external_threats: boolean;
    include_operational_risks: boolean;
    include_financial_risks: boolean;
    include_compliance_risks: boolean;
    include_cyber_risks: boolean;
    confidence_level: number;
  }) {
    // horizon arrives as a raw string from the API contract; narrow it to the forecast enum
    return this.riskForecasting.generateRiskForecast({
      ...body,
      horizon: body.horizon as any,
    });
  }

  // ========================================================================
  // ANOMALY FORECASTING
  // ========================================================================

  @Post('forecasts/anomaly')
  @ApiOperation({ summary: 'Generate anomaly forecast' })
  @ApiResponse({ status: 200, description: 'Anomaly forecast generated' })
  async generateAnomalyForecast(@Body() body: {
    organization_id: string;
    modules?: string[];
    entity_types?: string[];
    horizon: string;
    include_seasonal_patterns: boolean;
    include_correlation_patterns: boolean;
    include_ml_predictions: boolean;
    confidence_level: number;
  }) {
    // horizon arrives as a raw string from the API contract; narrow it to the forecast enum
    return this.anomalyForecasting.generateAnomalyForecast({
      ...body,
      horizon: body.horizon as any,
    });
  }

  // ========================================================================
  // SCENARIO PLANNING
  // ========================================================================

  @Post('scenarios')
  @ApiOperation({ summary: 'Create a scenario' })
  @ApiResponse({ status: 201, description: 'Scenario created' })
  async createScenario(@Body() body: {
    organization_id: string;
    name: string;
    description?: string;
    scenario_type: string;
    scope: string;
    base_assumptions: Record<string, any>;
    variable_parameters: any[];
    constraints?: any[];
    objectives?: any[];
    simulation_config?: Record<string, any>;
    iterations?: number;
    tags?: string[];
  }) {
    // scenario_type/scope arrive as raw strings from the API contract; narrow them to the scenario enums
    return this.scenarioPlanning.createScenario({
      ...body,
      scenario_type: body.scenario_type as any,
      scope: body.scope as any,
    });
  }

  @Post('scenarios/:id/run')
  @ApiOperation({ summary: 'Run a scenario simulation' })
  @ApiResponse({ status: 200, description: 'Scenario running' })
  async runScenario(@Param('id') id: string) {
    return this.scenarioPlanning.runScenario(id);
  }

  @Post('scenarios/predefined')
  @ApiOperation({ summary: 'Run a predefined scenario' })
  @ApiResponse({ status: 200, description: 'Scenario completed' })
  async runPredefinedScenario(@Body() body: {
    organization_id: string;
    name: string;
    description: string;
    scenario_type: string;
    scope: string;
    assumptions: Record<string, any>;
    parameters: any[];
    objectives: any[];
  }) {
    // scenario_type/scope arrive as raw strings from the API contract; narrow them to the scenario enums
    return this.scenarioPlanning.runPredefinedScenario(body.organization_id, {
      ...body,
      scenario_type: body.scenario_type as any,
      scope: body.scope as any,
    });
  }

  @Post('scenarios/compare')
  @ApiOperation({ summary: 'Compare multiple scenarios' })
  @ApiResponse({ status: 200, description: 'Scenario comparison' })
  async compareScenarios(@Body() body: { scenario_ids: string[] }) {
    return this.scenarioPlanning.compareScenarios(body.scenario_ids);
  }

  @Get('scenarios/templates')
  @ApiOperation({ summary: 'Get predefined scenario templates' })
  @ApiResponse({ status: 200, description: 'Scenario templates' })
  async getScenarioTemplates() {
    return this.scenarioPlanning.getScenarioTemplates();
  }

  @Get('scenarios')
  @ApiOperation({ summary: 'List scenarios' })
  @ApiResponse({ status: 200, description: 'List of scenarios' })
  async getScenarios(
    @Query('organization_id') organizationId: string,
    @Query('scenario_type') scenarioType?: string,
    @Query('scope') scope?: string,
    @Query('status') status?: string,
  ) {
    return this.scenarioPlanning.getScenarios(organizationId, {
      scenario_type: scenarioType as any,
      scope: scope as any,
      status: status as any,
    });
  }

  // ========================================================================
  // ACCURACY & HEALTH
  // ========================================================================

  @Get('accuracy/:modelId')
  @ApiOperation({ summary: 'Get accuracy report for a model' })
  @ApiResponse({ status: 200, description: 'Accuracy report' })
  async getAccuracyReport(
    @Param('modelId') modelId: string,
    @Query('start') start: string,
    @Query('end') end: string,
  ) {
    return this.accuracyService.generateAccuracyReport(modelId, {
      start: new Date(start),
      end: new Date(end),
    });
  }

  @Get('health/:modelId')
  @ApiOperation({ summary: 'Get model health report' })
  @ApiResponse({ status: 200, description: 'Model health report' })
  async getModelHealth(
    @Param('modelId') modelId: string,
    @Query('start') start: string,
    @Query('end') end: string,
  ) {
    return this.accuracyService.generateModelHealthReport(modelId, {
      start: new Date(start),
      end: new Date(end),
    });
  }
}