import {
  Controller,
  Get,
  Post,
  Put,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  Request,
  ParseUUIDPipe,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiQuery, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';

import { PredictiveSupplyChainService } from './predictive-supply-chain.service';
import {
  DemandForecast,
  ForecastModel,
  ForecastModelType,
  ForecastStatus,
  ForecastFrequency,
  ForecastScenario,
  ScenarioType,
  InventoryOptimization,
  InventoryPolicyType,
  ReplenishmentPlan,
  ReplenishmentTriggerType,
  SupplyChainNetwork,
  NetworkOptimizationRun,
  NetworkOptimizationObjective,
  SupplyChainDisruption,
  DisruptionType,
  RiskLevel,
  PredictiveSupplyChainKPI,
} from './entities/predictive-supply-chain.entity';

@ApiTags('Predictive Supply Chain')
@ApiBearerAuth()
@Controller('api/v1/private/predictive-supply-chain')
@UseGuards(JwtAuthGuard, RolesGuard)
export class PredictiveSupplyChainController {
  constructor(private readonly service: PredictiveSupplyChainService) {}

  // ==================== FORECAST MODELS ====================

  @Post('models')
  @Roles('admin', 'data_scientist', 'supply_chain_analyst', 'demand_planner')
  @ApiOperation({ summary: 'Create a new Forecast Model' })
  @ApiResponse({ status: 201, type: ForecastModel })
  async createForecastModel(
    @Request() req: any,
    @Body() data: {
      name: string;
      version: string;
      description?: string;
      modelType: ForecastModelType;
      framework?: ForecastModel['framework'];
      hyperparameters: Record<string, any>;
      trainingConfig: ForecastModel['training_config'];
      driftConfig?: ForecastModel['drift_config'];
    },
  ): Promise<ForecastModel> {
    return this.service.createForecastModel(req.user.organization_id, req.user.sub, data);
  }

  @Post('models/:id/train')
  @Roles('admin', 'data_scientist', 'supply_chain_analyst')
  @ApiOperation({ summary: 'Train a Forecast Model' })
  @ApiResponse({ status: 200, type: ForecastModel })
  async trainForecastModel(
    @Request() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() trainingData: Array<Record<string, any>>,
  ): Promise<ForecastModel> {
    return this.service.trainForecastModel(req.user.organization_id, req.user.sub, id, trainingData);
  }

  @Get('models')
  @Roles('admin', 'data_scientist', 'supply_chain_analyst', 'demand_planner', 'viewer')
  @ApiOperation({ summary: 'Get all Forecast Models' })
  @ApiQuery({ name: 'modelType', required: false, enum: ForecastModelType })
  @ApiQuery({ name: 'status', required: false, enum: ForecastStatus })
  @ApiResponse({ status: 200, type: [ForecastModel] })
  async getForecastModels(
    @Request() req: any,
    @Query('modelType') modelType?: ForecastModelType,
    @Query('status') status?: ForecastStatus,
  ): Promise<ForecastModel[]> {
    return this.service.getForecastModels(req.user.organization_id, { modelType, status });
  }

  @Get('models/:id')
  @Roles('admin', 'data_scientist', 'supply_chain_analyst', 'demand_planner', 'viewer')
  @ApiOperation({ summary: 'Get Forecast Model by ID' })
  @ApiResponse({ status: 200, type: ForecastModel })
  async getForecastModelById(
    @Request() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<ForecastModel> {
    return this.service.getForecastModelById(req.user.organization_id, id);
  }

  // ==================== DEMAND FORECASTS ====================

  @Post('forecasts/generate')
  @Roles('admin', 'data_scientist', 'demand_planner', 'supply_chain_analyst')
  @ApiOperation({ summary: 'Generate Demand Forecasts' })
  @ApiResponse({ status: 201 })
  async generateForecast(
    @Request() req: any,
    @Body() data: {
      model_id: string;
      productId?: string;
      categoryId?: string;
      locationId?: string;
      customerId?: string;
      forecastHorizon: number;
      frequency: ForecastFrequency;
      features?: Record<string, any>;
      scenarios?: ForecastScenario['parameters'][];
    },
  ): Promise<{ forecasts: DemandForecast[]; scenarios: ForecastScenario[] }> {
    return this.service.generateForecast(req.user.organization_id, req.user.sub, data);
  }

  @Get('forecasts')
  @Roles('admin', 'data_scientist', 'demand_planner', 'supply_chain_analyst', 'procurement_manager', 'viewer')
  @ApiOperation({ summary: 'Get Demand Forecasts' })
  @ApiQuery({ name: 'productId', required: false })
  @ApiQuery({ name: 'modelId', required: false })
  @ApiQuery({ name: 'fromDate', required: false })
  @ApiQuery({ name: 'toDate', required: false })
  @ApiResponse({ status: 200, type: [DemandForecast] })
  async getForecasts(
    @Request() req: any,
    @Query('productId') productId?: string,
    @Query('modelId') modelId?: string,
    @Query('fromDate') fromDate?: string,
    @Query('toDate') toDate?: string,
  ): Promise<DemandForecast[]> {
    return this.service.getForecasts(req.user.organization_id, {
      productId,
      modelId,
      fromDate: fromDate ? new Date(fromDate) : undefined,
      toDate: toDate ? new Date(toDate) : undefined,
    });
  }

  // ==================== SCENARIOS ====================

  @Post('scenarios')
  @Roles('admin', 'data_scientist', 'demand_planner', 'supply_chain_analyst')
  @ApiOperation({ summary: 'Create a Forecast Scenario' })
  @ApiResponse({ status: 201, type: ForecastScenario })
  async createScenario(
    @Request() req: any,
    @Body() data: {
      model_id: string;
      name: string;
      description?: string;
      scenarioType: ScenarioType;
      parameters: Record<string, any>;
      assumptions?: ForecastScenario['assumptions'];
      simulationConfig?: ForecastScenario['simulation_config'];
    },
  ): Promise<ForecastScenario> {
    return this.service.createScenario(req.user.organization_id, req.user.sub, data);
  }

  @Get('scenarios')
  @Roles('admin', 'data_scientist', 'demand_planner', 'supply_chain_analyst', 'viewer')
  @ApiOperation({ summary: 'Get Forecast Scenarios' })
  @ApiQuery({ name: 'modelId', required: false })
  @ApiQuery({ name: 'scenarioType', required: false, enum: ScenarioType })
  @ApiQuery({ name: 'status', required: false })
  @ApiResponse({ status: 200, type: [ForecastScenario] })
  async getScenarios(
    @Request() req: any,
    @Query('modelId') modelId?: string,
    @Query('scenarioType') scenarioType?: ScenarioType,
    @Query('status') status?: string,
  ): Promise<ForecastScenario[]> {
    return this.service.getScenarios(req.user.organization_id, { modelId, scenarioType, status });
  }

  // ==================== INVENTORY OPTIMIZATION ====================

  @Post('inventory/optimize')
  @Roles('admin', 'supply_chain_analyst', 'demand_planner', 'inventory_manager')
  @ApiOperation({ summary: 'Optimize Inventory Policy' })
  @ApiResponse({ status: 201, type: InventoryOptimization })
  async optimizeInventory(
    @Request() req: any,
    @Body() data: {
      product_id: string;
      locationId?: string;
      supplierId?: string;
      policyType: InventoryPolicyType;
      policyParameters: InventoryOptimization['policy_parameters'];
      costParameters: InventoryOptimization['cost_parameters'];
      demandParameters: InventoryOptimization['demand_parameters'];
    },
  ): Promise<InventoryOptimization> {
    return this.service.optimizeInventory(req.user.organization_id, req.user.sub, data);
  }

  @Get('inventory/optimizations')
  @Roles('admin', 'supply_chain_analyst', 'demand_planner', 'inventory_manager', 'viewer')
  @ApiOperation({ summary: 'Get Inventory Optimizations' })
  @ApiQuery({ name: 'productId', required: false })
  @ApiQuery({ name: 'locationId', required: false })
  @ApiQuery({ name: 'status', required: false })
  @ApiResponse({ status: 200, type: [InventoryOptimization] })
  async getInventoryOptimizations(
    @Request() req: any,
    @Query('productId') productId?: string,
    @Query('locationId') locationId?: string,
    @Query('status') status?: string,
  ): Promise<InventoryOptimization[]> {
    return this.service.getInventoryOptimizations(req.user.organization_id, { productId, locationId, status });
  }

  // ==================== REPLENISHMENT PLANNING ====================

  @Post('replenishment')
  @Roles('admin', 'supply_chain_analyst', 'demand_planner', 'inventory_manager', 'procurement_manager')
  @ApiOperation({ summary: 'Generate Replenishment Plan' })
  @ApiResponse({ status: 201, type: ReplenishmentPlan })
  async generateReplenishmentPlan(
    @Request() req: any,
    @Body() data: {
      product_id: string;
      locationId?: string;
      supplierId?: string;
      triggerType: ReplenishmentTriggerType;
      triggerConfig: ReplenishmentPlan['trigger_config'];
      recommendedQuantity: number;
      minQuantity?: number;
      maxQuantity?: number;
      context: ReplenishmentPlan['context'];
      constraints?: ReplenishmentPlan['constraints'];
      dueDate?: Date;
    },
  ): Promise<ReplenishmentPlan> {
    return this.service.generateReplenishmentPlan(req.user.organization_id, req.user.sub, data);
  }

  @Post('replenishment/:id/approve')
  @Roles('admin', 'procurement_manager', 'supply_chain_manager')
  @ApiOperation({ summary: 'Approve Replenishment Plan' })
  @ApiResponse({ status: 200, type: ReplenishmentPlan })
  async approveReplenishmentPlan(
    @Request() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() data?: { linkedPoId?: string },
  ): Promise<ReplenishmentPlan> {
    return this.service.approveReplenishmentPlan(req.user.organization_id, req.user.sub, id, data?.linkedPoId);
  }

  @Get('replenishment')
  @Roles('admin', 'supply_chain_analyst', 'demand_planner', 'inventory_manager', 'procurement_manager', 'viewer')
  @ApiOperation({ summary: 'Get Replenishment Plans' })
  @ApiQuery({ name: 'productId', required: false })
  @ApiQuery({ name: 'locationId', required: false })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'fromDate', required: false })
  @ApiQuery({ name: 'toDate', required: false })
  @ApiResponse({ status: 200, type: [ReplenishmentPlan] })
  async getReplenishmentPlans(
    @Request() req: any,
    @Query('productId') productId?: string,
    @Query('locationId') locationId?: string,
    @Query('status') status?: string,
    @Query('fromDate') fromDate?: Date,
    @Query('toDate') toDate?: Date,
  ): Promise<ReplenishmentPlan[]> {
    return this.service.getReplenishmentPlans(req.user.organization_id, { productId, locationId, status, fromDate, toDate });
  }

  // ==================== SUPPLY CHAIN NETWORK ====================

  @Post('network')
  @Roles('admin', 'supply_chain_analyst', 'network_designer')
  @ApiOperation({ summary: 'Create Supply Chain Network' })
  @ApiResponse({ status: 201, type: SupplyChainNetwork })
  async createSupplyChainNetwork(
    @Request() req: any,
    @Body() data: {
      name: string;
      description?: string;
      nodes: SupplyChainNetwork['nodes'];
      edges: SupplyChainNetwork['edges'];
      products: SupplyChainNetwork['products'];
      constraints?: SupplyChainNetwork['constraints'];
    },
  ): Promise<SupplyChainNetwork> {
    return this.service.createSupplyChainNetwork(req.user.organization_id, req.user.sub, data);
  }

  @Post('network/:id/validate')
  @Roles('admin', 'supply_chain_analyst', 'network_designer')
  @ApiOperation({ summary: 'Validate Supply Chain Network' })
  @ApiResponse({ status: 200, type: SupplyChainNetwork })
  async validateNetwork(
    @Request() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<SupplyChainNetwork> {
    return this.service.validateNetwork(req.user.organization_id, id);
  }

  @Get('network')
  @Roles('admin', 'supply_chain_analyst', 'network_designer', 'viewer')
  @ApiOperation({ summary: 'Get Supply Chain Networks' })
  @ApiQuery({ name: 'status', required: false })
  @ApiResponse({ status: 200, type: [SupplyChainNetwork] })
  async getSupplyChainNetworks(
    @Request() req: any,
    @Query('status') status?: string,
  ): Promise<SupplyChainNetwork[]> {
    return this.service.getSupplyChainNetworks(req.user.organization_id, { status });
  }

  // ==================== NETWORK OPTIMIZATION ====================

  @Post('optimization')
  @Roles('admin', 'supply_chain_analyst', 'network_designer', 'operations_research')
  @ApiOperation({ summary: 'Run Network Optimization' })
  @ApiResponse({ status: 201, type: NetworkOptimizationRun })
  async runNetworkOptimization(
    @Request() req: any,
    @Body() data: {
      network_id: string;
      name: string;
      description?: string;
      objective: NetworkOptimizationObjective;
      solverConfig: NetworkOptimizationRun['solver_config'];
      objectiveWeights?: NetworkOptimizationRun['objective_weights'];
      constraints?: Record<string, any>;
    },
  ): Promise<NetworkOptimizationRun> {
    return this.service.runNetworkOptimization(req.user.organization_id, req.user.sub, data);
  }

  @Get('optimization')
  @Roles('admin', 'supply_chain_analyst', 'network_designer', 'operations_research', 'viewer')
  @ApiOperation({ summary: 'Get Optimization Runs' })
  @ApiQuery({ name: 'networkId', required: false })
  @ApiQuery({ name: 'objective', required: false, enum: NetworkOptimizationObjective })
  @ApiQuery({ name: 'status', required: false })
  @ApiResponse({ status: 200, type: [NetworkOptimizationRun] })
  async getOptimizationRuns(
    @Request() req: any,
    @Query('networkId') networkId?: string,
    @Query('objective') objective?: NetworkOptimizationObjective,
    @Query('status') status?: string,
  ): Promise<NetworkOptimizationRun[]> {
    return this.service.getOptimizationRuns(req.user.organization_id, { networkId, objective, status });
  }

  // ==================== DISRUPTION MANAGEMENT ====================

  @Post('disruptions')
  @Roles('admin', 'supply_chain_analyst', 'risk_manager', 'supply_chain_manager')
  @ApiOperation({ summary: 'Create Supply Chain Disruption' })
  @ApiResponse({ status: 201, type: SupplyChainDisruption })
  async createDisruption(
    @Request() req: any,
    @Body() data: {
      name: string;
      description?: string;
      disruptionType: DisruptionType;
      riskLevel: RiskLevel;
      affectedEntities: SupplyChainDisruption['affected_entities'];
      impactAssessment: SupplyChainDisruption['impact_assessment'];
      probability?: SupplyChainDisruption['probability'];
      mitigationStrategies?: SupplyChainDisruption['mitigation_strategies'];
      contingencyPlans?: SupplyChainDisruption['contingency_plans'];
      startDate: Date;
      endDate?: Date;
    },
  ): Promise<SupplyChainDisruption> {
    return this.service.createDisruption(req.user.organization_id, req.user.sub, data);
  }

  @Patch('disruptions/:id/status')
  @Roles('admin', 'supply_chain_analyst', 'risk_manager', 'supply_chain_manager')
  @ApiOperation({ summary: 'Update Disruption Status' })
  @ApiResponse({ status: 200, type: SupplyChainDisruption })
  async updateDisruptionStatus(
    @Request() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() data: {
      status: SupplyChainDisruption['status'];
      mitigationProgress?: SupplyChainDisruption['mitigation_strategies'];
    },
  ): Promise<SupplyChainDisruption> {
    return this.service.updateDisruptionStatus(req.user.organization_id, req.user.sub, id, data.status, data.mitigationProgress);
  }

  @Get('disruptions')
  @Roles('admin', 'supply_chain_analyst', 'risk_manager', 'supply_chain_manager', 'viewer')
  @ApiOperation({ summary: 'Get Supply Chain Disruptions' })
  @ApiQuery({ name: 'disruptionType', required: false, enum: DisruptionType })
  @ApiQuery({ name: 'riskLevel', required: false, enum: RiskLevel })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'fromDate', required: false })
  @ApiQuery({ name: 'toDate', required: false })
  @ApiResponse({ status: 200, type: [SupplyChainDisruption] })
  async getDisruptions(
    @Request() req: any,
    @Query('disruptionType') disruptionType?: DisruptionType,
    @Query('riskLevel') riskLevel?: RiskLevel,
    @Query('status') status?: string,
    @Query('fromDate') fromDate?: Date,
    @Query('toDate') toDate?: Date,
  ): Promise<SupplyChainDisruption[]> {
    return this.service.getDisruptions(req.user.organization_id, { disruptionType, riskLevel, status, fromDate, toDate });
  }

  // ==================== KPIs ====================

  @Post('kpis')
  @Roles('admin', 'supply_chain_analyst', 'demand_planner', 'finance_manager')
  @ApiOperation({ summary: 'Record Predictive Supply Chain KPI' })
  @ApiResponse({ status: 201, type: PredictiveSupplyChainKPI })
  async recordKPI(
    @Request() req: any,
    @Body() data: {
      kpi_type: PredictiveSupplyChainKPI['kpi_type'];
      kpiName: string;
      value: number;
      unit: string;
      periodStart: Date;
      periodEnd: Date;
      breakdown?: PredictiveSupplyChainKPI['breakdown'];
      targets?: PredictiveSupplyChainKPI['targets'];
    },
  ): Promise<PredictiveSupplyChainKPI> {
    return this.service.recordKPI(req.user.organization_id, req.user.sub, data);
  }

  @Get('kpis')
  @Roles('admin', 'supply_chain_analyst', 'demand_planner', 'finance_manager', 'viewer')
  @ApiOperation({ summary: 'Get Predictive Supply Chain KPIs' })
  @ApiQuery({ name: 'kpiType', required: false })
  @ApiQuery({ name: 'fromDate', required: false })
  @ApiQuery({ name: 'toDate', required: false })
  @ApiResponse({ status: 200, type: [PredictiveSupplyChainKPI] })
  async getKPIs(
    @Request() req: any,
    @Query('kpiType') kpiType?: string,
    @Query('fromDate') fromDate?: Date,
    @Query('toDate') toDate?: Date,
  ): Promise<PredictiveSupplyChainKPI[]> {
    return this.service.getKPIs(req.user.organization_id, { kpiType, fromDate, toDate });
  }

  @Get('accuracy/:modelId')
  @Roles('admin', 'data_scientist', 'demand_planner', 'supply_chain_analyst', 'viewer')
  @ApiOperation({ summary: 'Calculate Forecast Accuracy for a Model' })
  @ApiQuery({ name: 'fromDate', required: true })
  @ApiQuery({ name: 'toDate', required: true })
  @ApiResponse({ status: 200 })
  async calculateForecastAccuracy(
    @Request() req: any,
    @Param('modelId', ParseUUIDPipe) modelId: string,
    @Query('fromDate') fromDate: Date,
    @Query('toDate') toDate: Date,
  ): Promise<{
    mape: number;
    rmse: number;
    mae: number;
    bias: number;
    coverage: number;
  }> {
    return this.service.calculateForecastAccuracy(req.user.organization_id, modelId, fromDate, toDate);
  }
}
