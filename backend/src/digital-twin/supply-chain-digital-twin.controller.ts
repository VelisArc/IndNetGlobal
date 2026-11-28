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
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { SupplyChainDigitalTwinService, SupplyChainNetwork, SimulationScenario, WhatIfAnalysisRequest, WhatIfAnalysisResult, NetworkOptimizationRequest, NetworkOptimizationResult, DisruptionSimulationRequest, DisruptionSimulationResult } from './services/supply-chain-digital-twin.service';
import * as __decoratedTypes0 from './services/supply-chain-digital-twin.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { OrganizationRole } from '../iam/enums/organization-role.enum';

@ApiTags('Supply Chain Digital Twin')
@ApiBearerAuth()
@Controller('api/v1/private/digital-twin/supply-chain')
@UseGuards(JwtAuthGuard, RolesGuard)
export class SupplyChainDigitalTwinController {
  constructor(private readonly digitalTwinService: SupplyChainDigitalTwinService) {}

  // ==================== NETWORK CONSTRUCTION ====================

  @Post('networks/build')
  @ApiOperation({ summary: 'Build supply chain network from live organizational data' })
  @ApiResponse({ status: 201, description: 'Network built successfully' })
  async buildNetwork(
    @Body() body: {
      name: string;
      description: string;
      include_suppliers?: boolean;
      include_manufacturing?: boolean;
      include_warehouses?: boolean;
      include_distribution?: boolean;
      include_retail?: boolean;
      include_logistics?: boolean;
      time_horizon_days?: number;
    },
    @Request() req: any,
  ): Promise<SupplyChainNetwork> {
    return this.digitalTwinService.buildNetworkFromLiveData(
      req.user.organization_id,
      body.name,
      body.description,
      req.user.id,
      body,
    );
  }

  @Get('networks')
  @ApiOperation({ summary: 'List all supply chain networks' })
  @ApiResponse({ status: 200, description: 'List of networks' })
  async listNetworks(@Request() req: any) {
    return this.digitalTwinService.listNetworks(req.user.organization_id);
  }

  @Get('networks/:networkId')
  @ApiOperation({ summary: 'Get network by ID' })
  @ApiResponse({ status: 200, description: 'Network details' })
  @ApiResponse({ status: 404, description: 'Network not found' })
  async getNetwork(@Param('networkId') networkId: string, @Request() req: any) {
    const network = this.digitalTwinService.getNetwork(networkId, req.user.organization_id);
    if (!network) {
      throw new NotFoundException(`Network ${networkId} not found`);
    }
    return network;
  }

  @Put('networks/:networkId')
  @ApiOperation({ summary: 'Update network' })
  @ApiResponse({ status: 200, description: 'Network updated' })
  async updateNetwork(
    @Param('networkId') networkId: string,
    @Body() updates: Partial<SupplyChainNetwork>,
    @Request() req: any,
  ) {
    return this.digitalTwinService.updateNetwork(networkId, req.user.organization_id, updates);
  }

  @Delete('networks/:networkId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete network' })
  @ApiResponse({ status: 204, description: 'Network deleted' })
  async deleteNetwork(@Param('networkId') networkId: string, @Request() req: any) {
    return this.digitalTwinService.deleteNetwork(networkId, req.user.organization_id);
  }

  @Get('networks/:networkId/health')
  @ApiOperation({ summary: 'Get real-time network health status' })
  @ApiResponse({ status: 200, description: 'Network health' })
  async getNetworkHealth(
    @Param('networkId') networkId: string,
    @Request() req: any,
  ) {
    return this.digitalTwinService.getNetworkHealth(req.user.organization_id, networkId);
  }

  // ==================== WHAT-IF ANALYSIS ====================

  @Post('what-if')
  @ApiOperation({ summary: 'Run what-if analysis comparing multiple scenarios' })
  @ApiResponse({ status: 200, description: 'What-if analysis results' })
  async runWhatIfAnalysis(
    @Body() body: __decoratedTypes0.WhatIfAnalysisRequest,
    @Request() req: any,
  ): Promise<WhatIfAnalysisResult> {
    return this.digitalTwinService.runWhatIfAnalysis(req.user.organization_id, body);
  }

  @Post('what-if/quick')
  @ApiOperation({ summary: 'Run quick what-if analysis with single scenario comparison' })
  @ApiResponse({ status: 200, description: 'Quick what-if results' })
  async runQuickWhatIf(
    @Body() body: {
      network_id: string;
      scenario: SimulationScenario;
      kpis: string[];
    },
    @Request() req: any,
  ) {
    return this.digitalTwinService.runWhatIfAnalysis(req.user.organization_id, {
      network_id: body.network_id,
      base_scenario: { ...body.scenario, id: 'base', name: 'Base Scenario', modifications: [] },
      comparison_scenarios: [body.scenario],
      kpis: body.kpis,
      confidence_level: 0.95,
    });
  }

  // ==================== NETWORK OPTIMIZATION ====================

  @Post('optimize')
  @ApiOperation({ summary: 'Optimize supply chain network design' })
  @ApiResponse({ status: 200, description: 'Optimization results' })
  async optimizeNetwork(
    @Body() body: __decoratedTypes0.NetworkOptimizationRequest,
    @Request() req: any,
  ): Promise<NetworkOptimizationResult> {
    return this.digitalTwinService.optimizeNetwork(req.user.organization_id, body);
  }

  @Post('optimize/multi-objective')
  @ApiOperation({ summary: 'Multi-objective network optimization' })
  @ApiResponse({ status: 200, description: 'Pareto-optimal solutions' })
  async optimizeMultiObjective(
    @Body() body: NetworkOptimizationRequest & { objectives: Array<{ name: string; weight: number }> },
    @Request() req: any,
  ) {
    if (!body.network_id || !Array.isArray(body.objectives) || body.objectives.length === 0) {
      throw new BadRequestException('network_id and at least one objective are required');
    }
    const allowedObjectives = new Set([
      'minimize_cost',
      'minimize_time',
      'maximize_service',
      'minimize_carbon',
      'maximize_resilience',
      'multi_objective',
    ]);
    if (body.objectives.some((objective) => !allowedObjectives.has(objective.name) || objective.weight < 0)) {
      throw new BadRequestException('Optimization objective names or weights are invalid');
    }
    const solutions = await Promise.all(body.objectives.map((objective) =>
      this.digitalTwinService.optimizeNetwork(req.user.organization_id, {
        ...body,
        objective: objective.name as NetworkOptimizationRequest['objective'],
      }),
    ));
    return {
      network_id: body.network_id,
      pareto_solutions: body.objectives.map((objective, index) => ({
        objective: objective.name,
        weight: objective.weight,
        solution: solutions[index],
      })),
    };
  }

  // ==================== DISRUPTION SIMULATION ====================

  @Post('disruption/simulate')
  @ApiOperation({ summary: 'Simulate supply chain disruption and test response strategies' })
  @ApiResponse({ status: 200, description: 'Disruption simulation results' })
  async simulateDisruption(
    @Body() body: __decoratedTypes0.DisruptionSimulationRequest,
    @Request() req: any,
  ): Promise<DisruptionSimulationResult> {
    return this.digitalTwinService.simulateDisruption(req.user.organization_id, body);
  }

  @Post('disruption/resilience-assessment')
  @ApiOperation({ summary: 'Comprehensive resilience assessment with multiple disruption scenarios' })
  @ApiResponse({ status: 200, description: 'Resilience assessment report' })
  async assessResilience(
    @Body() body: {
      network_id: string;
      disruption_scenarios: DisruptionSimulationRequest['disruption'][];
      response_strategies: DisruptionSimulationRequest['response_strategies'];
      time_horizon_days: number;
      replications: number;
    },
    @Request() req: any,
  ) {
    const results = [];
    for (const disruption of body.disruption_scenarios) {
      const result = await this.digitalTwinService.simulateDisruption(req.user.organization_id, {
        network_id: body.network_id,
        disruption,
        response_strategies: body.response_strategies,
        time_horizon_days: body.time_horizon_days,
        replications: body.replications,
      });
      results.push({ disruption, result });
    }

    return {
      network_id: body.network_id,
      overall_resilience_score: results.reduce((sum, r) => sum + r.result.resilience_score, 0) / results.length,
      scenario_results: results,
      summary: {
        critical_vulnerabilities: results.filter(r => r.result.resilience_score < 0.5).length,
        recommended_investments: [],
        risk_mitigation_priorities: [],
      },
    };
  }

  // ==================== SCENARIO MANAGEMENT ====================

  @Post('scenarios')
  @ApiOperation({ summary: 'Create a simulation scenario' })
  @ApiResponse({ status: 201, description: 'Scenario created' })
  async createScenario(
    @Body() body: __decoratedTypes0.SimulationScenario,
    @Request() req: any,
  ) {
    return this.digitalTwinService.createScenario(req.user.organization_id, req.user.id, body);
  }

  @Get('scenarios/:scenarioId')
  @ApiOperation({ summary: 'Get scenario by ID' })
  @ApiResponse({ status: 200, description: 'Scenario details' })
  async getScenario(@Param('scenarioId') scenarioId: string, @Request() req: any) {
    return this.digitalTwinService.getScenario(req.user.organization_id, scenarioId);
  }

  @Get('scenarios')
  @ApiOperation({ summary: 'List all scenarios' })
  @ApiResponse({ status: 200, description: 'List of scenarios' })
  async listScenarios(
    @Request() req: any,
    @Query('network_id') networkId?: string,
  ) {
    return this.digitalTwinService.listScenarios(req.user.organization_id, networkId);
  }

  // ==================== SIMULATION EXECUTION ====================

  @Post('simulations/run')
  @ApiOperation({ summary: 'Run a simulation with given parameters' })
  @ApiResponse({ status: 200, description: 'Simulation queued' })
  async runSimulation(
    @Body() body: {
      network_id: string;
      simulation_type: 'discrete_event' | 'monte_carlo' | 'agent_based' | 'system_dynamics';
      parameters: any;
      configuration?: any;
    },
    @Request() req: any,
  ) {
    if (!body.network_id || !body.parameters) throw new BadRequestException('network_id and parameters are required');
    return this.digitalTwinService.runNetworkSimulation(
      req.user.organization_id,
      req.user.id,
      body.network_id,
      body.simulation_type as any,
      body.parameters,
      body.configuration,
    );
  }

  @Get('simulations/:simulationId/status')
  @ApiOperation({ summary: 'Get simulation status' })
  @ApiResponse({ status: 200, description: 'Simulation status' })
  async getSimulationStatus(@Param('simulationId') simulationId: string, @Request() req: any) {
    const simulation = await this.digitalTwinService.getNetworkSimulation(req.user.organization_id, simulationId);
    return {
      simulation_id: simulation.id,
      status: simulation.status,
      progress: simulation.progressPercent,
      current_step: simulation.currentStep,
      total_steps: simulation.totalSteps,
      started_at: simulation.startedAt,
      completed_at: simulation.completedAt,
      error: simulation.errorMessage,
    };
  }

  @Get('simulations/:simulationId/results')
  @ApiOperation({ summary: 'Get simulation results' })
  @ApiResponse({ status: 200, description: 'Simulation results' })
  async getSimulationResults(@Param('simulationId') simulationId: string, @Request() req: any) {
    const simulation = await this.digitalTwinService.getNetworkSimulation(req.user.organization_id, simulationId);
    return { simulation_id: simulation.id, status: simulation.status, results: simulation.results || null };
  }

  // ==================== TEMPLATES ====================

  @Get('templates/networks')
  @ApiOperation({ summary: 'Get pre-built network templates' })
  @ApiResponse({ status: 200, description: 'Network templates' })
  async getNetworkTemplates() {
    return [
      {
        id: 'template_global_manufacturing',
        name: 'Global Manufacturing Network',
        description: 'Multi-tier supplier network with regional distribution centers',
        node_types: ['supplier', 'manufacturer', 'warehouse', 'distribution_center', 'customer'],
        typical_size: { nodes: 50, edges: 100 },
      },
      {
        id: 'template_retail_distribution',
        name: 'Retail Distribution Network',
        description: 'Distribution center to store network with last-mile delivery',
        node_types: ['distribution_center', 'retailer', 'customer'],
        typical_size: { nodes: 100, edges: 200 },
      },
      {
        id: 'template_cold_chain',
        name: 'Cold Chain Network',
        description: 'Temperature-controlled supply chain for perishables',
        node_types: ['supplier', 'cold_storage', 'distribution_center', 'retailer'],
        typical_size: { nodes: 30, edges: 60 },
      },
    ];
  }

  @Get('templates/scenarios')
  @ApiOperation({ summary: 'Get pre-built scenario templates' })
  @ApiResponse({ status: 200, description: 'Scenario templates' })
  async getScenarioTemplates() {
    return [
      {
        id: 'scenario_demand_surge',
        name: 'Demand Surge',
        description: 'Sudden 50% increase in demand for 30 days',
        type: 'demand_change',
        typical_modifications: [{ type: 'demand_change', changes: { demand_multiplier: 1.5 } }],
      },
      {
        id: 'scenario_supplier_disruption',
        name: 'Key Supplier Disruption',
        description: 'Primary supplier offline for 2 weeks',
        type: 'node_failure',
        typical_modifications: [{ type: 'node_failure', target_id: 'supplier_primary', changes: { capacity_multiplier: 0 } }],
      },
      {
        id: 'scenario_transport_disruption',
        name: 'Transport Corridor Disruption',
        description: 'Major shipping lane blocked',
        type: 'edge_failure',
        typical_modifications: [{ type: 'edge_failure', target_id: 'edge_main_route', changes: { capacity_multiplier: 0 } }],
      },
      {
        id: 'scenario_fuel_price_shock',
        name: 'Fuel Price Shock',
        description: '100% increase in fuel costs',
        type: 'cost_change',
        typical_modifications: [{ type: 'cost_change', changes: { transport_cost_multiplier: 2.0 } }],
      },
    ];
  }
}
