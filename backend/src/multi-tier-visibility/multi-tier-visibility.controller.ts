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
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiQuery, ApiParam, ApiBody } from '@nestjs/swagger';
import { MultiTierVisibilityService } from './multi-tier-visibility.service';
import {
  SupplyChainNodeEntity,
  NodeType,
  NodeTier,
  NodeStatus,
  CriticalityLevel,
} from './entities/supply-chain-node.entity';
import {
  SupplyChainLinkEntity,
  LinkType,
  LinkStatus,
} from './entities/supply-chain-link.entity';
import {
  TierVisibilityEntity,
  VisibilityScope,
  VisibilityDepth,
} from './entities/tier-visibility.entity';
import {
  RiskPropagationEntity,
  RiskEventType,
  PropagationDirection,
  ImpactSeverity,
} from './entities/risk-propagation.entity';
import {
  ScenarioType,
  ScenarioStatus,
} from './services/scenario-modeling.service';

@ApiTags('Multi-Tier Visibility')
@Controller('api/v1/private/multi-tier-visibility')
export class MultiTierVisibilityController {
  constructor(private readonly service: MultiTierVisibilityService) {}

  // ============================================================
  // Supply Chain Nodes
  // ============================================================

  @Post('nodes')
  @ApiOperation({ summary: 'Create supply chain node' })
  @ApiResponse({ status: 201, description: 'Node created' })
  async createNode(
    @Body() body: {
      organization_id: string;
      external_id: string;
      name: string;
      description?: string;
      type: NodeType;
      tier: NodeTier;
      status?: NodeStatus;
      criticality?: CriticalityLevel;
      location?: any;
      capabilities?: any;
      financials?: any;
      relationships?: any;
      products_supplied?: any[];
      risk_factors?: any[];
      visibility_level?: 'none' | 'basic' | 'detailed' | 'real_time';
      data_sources?: any[];
      created_by: string;
    },
  ): Promise<SupplyChainNodeEntity> {
    if (!body.organization_id) throw new BadRequestException('organization_id is required');
    if (!body.external_id) throw new BadRequestException('external_id is required');
    if (!body.name) throw new BadRequestException('name is required');
    if (!body.type) throw new BadRequestException('type is required');
    if (!body.tier) throw new BadRequestException('tier is required');
    if (!body.created_by) throw new BadRequestException('created_by is required');
    // Implementation would be in service
    throw new NotFoundException('Node creation not yet implemented');
  }

  @Get('nodes')
  @ApiOperation({ summary: 'List supply chain nodes' })
  @ApiQuery({ name: 'organization_id', required: true })
  @ApiQuery({ name: 'type', required: false, enum: NodeType })
  @ApiQuery({ name: 'tier', required: false, enum: NodeTier })
  @ApiQuery({ name: 'status', required: false, enum: NodeStatus })
  @ApiQuery({ name: 'criticality', required: false, enum: CriticalityLevel })
  @ApiQuery({ name: 'region', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async listNodes(
    @Query('organization_id') organizationId: string,
    @Query('type') type?: NodeType,
    @Query('tier') tier?: NodeTier,
    @Query('status') status?: NodeStatus,
    @Query('criticality') criticality?: CriticalityLevel,
    @Query('region') region?: string,
    @Query('page') page: number = 1,
    @Query('limit') limit: number = 50,
  ): Promise<{ items: SupplyChainNodeEntity[]; total: number }> {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    // Implementation would be in service
    return { items: [], total: 0 };
  }

  @Get('nodes/:id')
  @ApiOperation({ summary: 'Get supply chain node' })
  @ApiParam({ name: 'id', description: 'Node ID' })
  async getNode(@Param('id') nodeId: string): Promise<SupplyChainNodeEntity> {
    // Implementation would be in service
    throw new NotFoundException('Node not found');
  }

  // ============================================================
  // Supply Chain Links
  // ============================================================

  @Post('links')
  @ApiOperation({ summary: 'Create supply chain link' })
  @ApiResponse({ status: 201, description: 'Link created' })
  async createLink(
    @Body() body: {
      organization_id: string;
      source_node_id: string;
      target_node_id: string;
      link_type: LinkType;
      status?: LinkStatus;
      products?: any;
      logistics?: any;
      quality?: any;
      risk?: any;
      compliance?: any;
      visibility_level?: 'none' | 'basic' | 'detailed' | 'real_time';
      data_sharing_agreement?: boolean;
      real_time_tracking?: boolean;
      created_by: string;
    },
  ): Promise<SupplyChainLinkEntity> {
    if (!body.organization_id) throw new BadRequestException('organization_id is required');
    if (!body.source_node_id) throw new BadRequestException('source_node_id is required');
    if (!body.target_node_id) throw new BadRequestException('target_node_id is required');
    if (!body.link_type) throw new BadRequestException('link_type is required');
    if (!body.created_by) throw new BadRequestException('created_by is required');
    // Implementation would be in service
    throw new NotFoundException('Link creation not yet implemented');
  }

  @Get('links')
  @ApiOperation({ summary: 'List supply chain links' })
  @ApiQuery({ name: 'organization_id', required: true })
  @ApiQuery({ name: 'source_node_id', required: false })
  @ApiQuery({ name: 'target_node_id', required: false })
  @ApiQuery({ name: 'link_type', required: false, enum: LinkType })
  @ApiQuery({ name: 'status', required: false, enum: LinkStatus })
  async listLinks(
    @Query('organization_id') organizationId: string,
    @Query('source_node_id') sourceNodeId?: string,
    @Query('target_node_id') targetNodeId?: string,
    @Query('link_type') linkType?: LinkType,
    @Query('status') status?: LinkStatus,
  ): Promise<SupplyChainLinkEntity[]> {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    // Implementation would be in service
    return [];
  }

  // ============================================================
  // Network Analysis
  // ============================================================

  @Get('organizations/:organizationId/network/metrics')
  @ApiOperation({ summary: 'Get network metrics' })
  @ApiParam({ name: 'organizationId', description: 'Organization ID' })
  async getNetworkMetrics(@Param('organizationId') organizationId: string) {
    return this.service.analyzeNetwork(organizationId);
  }

  @Get('organizations/:organizationId/network/centrality')
  @ApiOperation({ summary: 'Get node centrality metrics' })
  @ApiParam({ name: 'organizationId', description: 'Organization ID' })
  async getNodeCentrality(@Param('organizationId') organizationId: string) {
    return this.service.calculateNodeCentrality(organizationId);
  }

  @Get('organizations/:organizationId/network/critical-paths')
  @ApiOperation({ summary: 'Find critical paths between nodes' })
  @ApiParam({ name: 'organizationId', description: 'Organization ID' })
  @ApiQuery({ name: 'source_node_id', required: true })
  @ApiQuery({ name: 'target_node_id', required: true })
  @ApiQuery({ name: 'max_paths', required: false, type: Number })
  async findCriticalPaths(
    @Param('organizationId') organizationId: string,
    @Query('source_node_id') sourceNodeId: string,
    @Query('target_node_id') targetNodeId: string,
    @Query('max_paths') maxPaths?: number,
  ) {
    if (!sourceNodeId) throw new BadRequestException('source_node_id is required');
    if (!targetNodeId) throw new BadRequestException('target_node_id is required');
    return this.service.findCriticalPaths(organizationId, sourceNodeId, targetNodeId, maxPaths);
  }

  @Get('organizations/:organizationId/network/communities')
  @ApiOperation({ summary: 'Detect communities in supply chain' })
  @ApiParam({ name: 'organizationId', description: 'Organization ID' })
  async detectCommunities(@Param('organizationId') organizationId: string) {
    return this.service.detectCommunities(organizationId);
  }

  @Get('organizations/:organizationId/network/spof')
  @ApiOperation({ summary: 'Identify single points of failure' })
  @ApiParam({ name: 'organizationId', description: 'Organization ID' })
  async identifySPOFs(@Param('organizationId') organizationId: string) {
    return this.service.identifySinglePointsOfFailure(organizationId);
  }

  // ============================================================
  // Risk Propagation
  // ============================================================

  @Post('risk/simulate')
  @ApiOperation({ summary: 'Simulate risk propagation' })
  async simulateRiskPropagation(
    @Body() body: {
      organization_id: string;
      event_type: RiskEventType;
      source_node_id: string;
      event: {
        title?: string;
        description?: string;
        severity?: ImpactSeverity;
        probability?: number;
        estimated_duration?: number;
        affected_products?: string[];
        affected_regions?: string[];
        root_cause?: string;
        early_warnings?: string[];
      };
      direction?: PropagationDirection;
      max_tiers?: number;
      simulation_config?: {
        monte_carlo_runs?: number;
        confidence_level?: number;
        time_horizon_days?: number;
        include_secondary_effects?: boolean;
        include_mitigations?: boolean;
      };
      created_by: string;
    },
  ) {
    if (!body.organization_id) throw new BadRequestException('organization_id is required');
    if (!body.event_type) throw new BadRequestException('event_type is required');
    if (!body.source_node_id) throw new BadRequestException('source_node_id is required');
    if (!body.created_by) throw new BadRequestException('created_by is required');
    return this.service.simulateRiskPropagation(body);
  }

  @Get('risk/simulations')
  @ApiOperation({ summary: 'List risk propagation simulations' })
  @ApiQuery({ name: 'organization_id', required: true })
  @ApiQuery({ name: 'event_type', required: false, enum: RiskEventType })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'source_node_id', required: false })
  async listSimulations(
    @Query('organization_id') organizationId: string,
    @Query('event_type') eventType?: RiskEventType,
    @Query('status') status?: string,
    @Query('source_node_id') sourceNodeId?: string,
  ) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.service.listPropagations(organizationId, { eventType, status, sourceNodeId });
  }

  @Get('risk/simulations/:id')
  @ApiOperation({ summary: 'Get risk propagation simulation' })
  @ApiParam({ name: 'id', description: 'Simulation ID' })
  @ApiQuery({ name: 'organization_id', required: true })
  async getSimulation(
    @Param('id') propagationId: string,
    @Query('organization_id') organizationId: string,
  ) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.service.getPropagation(organizationId, propagationId);
  }

  @Get('risk/simulations/:id/result')
  @ApiOperation({ summary: 'Get risk propagation result' })
  @ApiParam({ name: 'id', description: 'Simulation ID' })
  async getSimulationResult(@Param('id') propagationId: string) {
    return this.service.getPropagationResult(propagationId);
  }

  // ============================================================
  // Supplier Mapping
  // ============================================================

  @Post('mapping/create')
  @ApiOperation({ summary: 'Create supplier mapping' })
  async createMapping(
    @Body() body: {
      organization_id: string;
      focal_company_id: string;
      target_tiers: string[];
      product_categories?: string[];
      regions?: string[];
      mapping_depth: 'direct' | 'tier_2' | 'tier_3' | 'full';
      data_sources: Array<'erp' | 'edi' | 'portal' | 'survey' | 'public' | 'third_party' | 'blockchain'>;
      created_by: string;
    },
  ) {
    if (!body.organization_id) throw new BadRequestException('organization_id is required');
    if (!body.focal_company_id) throw new BadRequestException('focal_company_id is required');
    if (!body.target_tiers?.length) throw new BadRequestException('target_tiers is required');
    if (!body.mapping_depth) throw new BadRequestException('mapping_depth is required');
    if (!body.data_sources?.length) throw new BadRequestException('data_sources is required');
    if (!body.created_by) throw new BadRequestException('created_by is required');
    return this.service.createMapping(body);
  }

  @Get('nodes/:nodeId/profile')
  @ApiOperation({ summary: 'Get supplier profile' })
  @ApiParam({ name: 'nodeId', description: 'Node ID' })
  async getSupplierProfile(@Param('nodeId') nodeId: string) {
    return this.service.getSupplierProfile(nodeId);
  }

  @Post('nodes/:nodeId/enrich')
  @ApiOperation({ summary: 'Enrich supplier data' })
  @ApiParam({ name: 'nodeId', description: 'Node ID' })
  async enrichSupplierData(
    @Param('nodeId') nodeId: string,
    @Body() body: { data_sources: string[] },
  ) {
    if (!body.data_sources?.length) throw new BadRequestException('data_sources is required');
    return this.service.enrichSupplierData(nodeId, body.data_sources);
  }

  // ============================================================
  // Scenario Modeling
  // ============================================================

  @Post('scenarios')
  @ApiOperation({ summary: 'Create scenario' })
  async createScenario(
    @Body() body: {
      organization_id: string;
      name: string;
      type: ScenarioType;
      description: string;
      parameters: {
        affected_nodes?: string[];
        affected_tiers?: string[];
        affected_regions?: string[];
        affected_products?: string[];
        severity: 'low' | 'medium' | 'high' | 'extreme';
        duration_days: number;
        probability: number;
        demand_change_pct?: number;
        supply_reduction_pct?: number;
        lead_time_increase_pct?: number;
        cost_increase_pct?: number;
        quality_impact?: number;
      };
      assumptions: string[];
      time_horizon_days: number;
      mitigation_strategies?: any[];
      created_by: string;
    },
  ) {
    if (!body.organization_id) throw new BadRequestException('organization_id is required');
    if (!body.name) throw new BadRequestException('name is required');
    if (!body.type) throw new BadRequestException('type is required');
    if (!body.parameters) throw new BadRequestException('parameters is required');
    if (!body.created_by) throw new BadRequestException('created_by is required');
    return this.service.createScenario(body.organization_id, body, body.created_by);
  }

  @Post('scenarios/:scenarioId/run')
  @ApiOperation({ summary: 'Run scenario' })
  @ApiParam({ name: 'scenarioId', description: 'Scenario ID' })
  async runScenario(
    @Param('scenarioId') scenarioId: string,
    @Body() body: {
      organization_id: string;
      name: string;
      type: ScenarioType;
      description: string;
      parameters: any;
      assumptions: string[];
      time_horizon_days: number;
      mitigation_strategies?: any[];
    },
  ) {
    if (!body.organization_id) throw new BadRequestException('organization_id is required');
    return this.service.runScenario(body.organization_id, scenarioId, body);
  }

  @Post('scenarios/compare')
  @ApiOperation({ summary: 'Compare scenarios' })
  async compareScenarios(
    @Body() body: {
      organization_id: string;
      scenario_ids: string[];
      definitions: any[];
    },
  ) {
    if (!body.organization_id) throw new BadRequestException('organization_id is required');
    if (!body.scenario_ids?.length) throw new BadRequestException('scenario_ids is required');
    if (!body.definitions?.length) throw new BadRequestException('definitions is required');
    return this.service.compareScenarios(body.organization_id, body.scenario_ids, body.definitions);
  }

  @Post('scenarios/optimize')
  @ApiOperation({ summary: 'Optimize scenario' })
  async optimizeScenario(
    @Body() body: {
      organization_id: string;
      name: string;
      type: ScenarioType;
      description: string;
      parameters: any;
      assumptions: string[];
      time_horizon_days: number;
      mitigation_strategies?: any[];
      objective: 'minimize_cost' | 'maximize_service_level' | 'minimize_risk' | 'balance';
      constraints: {
        max_budget?: number;
        min_service_level?: number;
        max_inventory_days?: number;
        max_lead_time_days?: number;
      };
    },
  ) {
    if (!body.organization_id) throw new BadRequestException('organization_id is required');
    return this.service.optimizeScenario(
      body.organization_id,
      body,
      body.objective,
      body.constraints,
    );
  }

  // ============================================================
  // Tier Visibility
  // ============================================================

  @Post('visibility')
  @ApiOperation({ summary: 'Create tier visibility program' })
  async createVisibilityProgram(
    @Body() body: {
      organization_id: string;
      name: string;
      description?: string;
      scope: VisibilityScope;
      depth?: VisibilityDepth;
      target_tiers: string[];
      target_regions?: string[];
      target_products?: string[];
      budget?: number;
      governance?: any;
      created_by: string;
    },
  ): Promise<TierVisibilityEntity> {
    // Implementation would be in service
    throw new NotFoundException('Visibility program creation not yet implemented');
  }

  @Get('visibility')
  @ApiOperation({ summary: 'List visibility programs' })
  @ApiQuery({ name: 'organization_id', required: true })
  @ApiQuery({ name: 'status', required: false })
  async listVisibilityPrograms(
    @Query('organization_id') organizationId: string,
    @Query('status') status?: string,
  ): Promise<TierVisibilityEntity[]> {
    // Implementation would be in service
    return [];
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