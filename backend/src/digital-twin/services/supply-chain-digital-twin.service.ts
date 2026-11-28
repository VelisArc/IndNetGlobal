import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomBytes } from 'crypto';
import { In, Repository } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import {
  DigitalTwinEntity,
  DigitalTwinType,
  DigitalTwinStatus,
  SyncFrequency,
  DigitalTwinConfiguration,
  DigitalTwinMetadata,
  Scenario,
  ScenarioStatus,
} from '../entities/digital-twin.entity';
import {
  DigitalTwinAssetEntity,
  AssetType,
  AssetStatus,
  AssetCriticality,
} from '../entities/digital-twin-asset.entity';
import {
  DigitalTwinSimulationEntity,
  SimulationType,
  SimulationParameters,
  SimulationResults,
  SimulationConfiguration,
} from '../entities/digital-twin-simulation.entity';
import { EnhancedEntitlementsService } from '../../entitlements/services/enhanced-entitlements.service';
import { SupplierProfile } from '../../public-profile/entities/supplier-profile.entity';
import { Warehouse as InventoryWarehouse, InventoryItem } from '../../inventory/entities';
import { PurchaseOrder } from '../../procurement/entities/purchase-order.entity';
import { Shipment } from '../../shipment/entities/shipment.entity';
import { DemandForecast } from '../../demand-planning/entities/demand-forecast.entity';
import { WorkCenter, WorkCenterStatus } from '../../manufacturing/entities/work-center.entity';
import { Warehouse as WmsWarehouse, WarehouseStatus, WarehouseType } from '../../wms/entities/warehouse.entity';
import { DigitalTwinService } from '../digital-twin.service';

export interface SupplyChainNetwork {
  id: string;
  organizationId: string;
  nodes: SupplyChainNode[];
  edges: SupplyChainEdge[];
  digitalTwinId?: string;
  metadata: {
    name: string;
    description: string;
    version: string;
    created_at: Date;
    created_by: string;
  };
}

export interface SupplyChainNode {
  id: string;
  type: 'supplier' | 'manufacturer' | 'warehouse' | 'distribution_center' | 'retailer' | 'customer' | 'port' | 'hub';
  name: string;
  location: {
    latitude: number;
    longitude: number;
    address: string;
    country: string;
    region: string;
    timezone: string;
  };
  capacity: {
    storage: number;
    throughput: number;
    labor: number;
    equipment: number;
  };
  costs: {
    fixed: number;
    variable_per_unit: number;
    labor_per_hour: number;
    storage_per_unit_day: number;
  };
  lead_times: Record<string, number>; // destination_id -> days
  reliability: number; // 0-1
  inventory_policy: InventoryPolicy;
  current_inventory: Record<string, number>; // product_id -> quantity
  operating_hours: { start: string; end: string; timezone: string };
  certifications: string[];
  risk_factors: RiskFactor[];
}

export interface SupplyChainEdge {
  id: string;
  source_id: string;
  target_id: string;
  type: 'transport' | 'information' | 'financial' | 'material';
  mode: 'truck' | 'rail' | 'sea' | 'air' | 'pipeline' | 'digital';
  capacity: number;
  cost_per_unit: number;
  lead_time: { min: number; max: number; avg: number }; // days
  reliability: number; // 0-1
  frequency: number; // shipments per week
  distance_km: number;
  carbon_intensity: number; // kg CO2 per ton-km
  contracts: string[]; // contract IDs
  constraints: EdgeConstraint[];
}

export interface InventoryPolicy {
  type: 'continuous_review' | 'periodic_review' | 'min_max' | 'eoq' | 'ddmrp' | 'custom';
  parameters: Record<string, number>;
  safety_stock: number;
  reorder_point: number;
  order_quantity: number;
  review_period_days: number;
  service_level_target: number;
}

export interface RiskFactor {
  id: string;
  type: 'supplier' | 'logistics' | 'demand' | 'geopolitical' | 'natural_disaster' | 'cyber' | 'regulatory' | 'financial';
  description: string;
  probability: number; // 0-1
  impact: number; // 0-1
  mitigation: string[];
  indicators: string[];
}

export interface EdgeConstraint {
  type: 'capacity' | 'cost' | 'time_window' | 'temperature' | 'hazmat' | 'customs' | 'regulatory' | 'custom';
  value: any;
  severity: 'hard' | 'soft';
}

export interface SimulationScenario {
  id?: string;
  name: string;
  description: string;
  base_network: string; // network ID
  modifications: ScenarioModification[];
  time_horizon_days: number;
  replications: number;
  warmup_period_days: number;
  random_seed?: number;
}

export interface ScenarioModification {
  type: 'node_change' | 'edge_change' | 'demand_change' | 'supply_change' | 'policy_change' | 'disruption' | 'cost_change';
  target_id: string; // node/edge ID
  changes: Record<string, any>;
  start_day?: number;
  end_day?: number;
  probability?: number; // for disruptions
}

export interface WhatIfAnalysisRequest {
  network_id: string;
  base_scenario: SimulationScenario;
  comparison_scenarios: SimulationScenario[];
  kpis: string[];
  confidence_level: number;
}

export interface WhatIfAnalysisResult {
  base_results: SimulationResults;
  comparison_results: Array<{
    scenario_id: string;
    scenario_name: string;
    results: SimulationResults;
    delta: Record<string, { base: number; scenario: number; change: number; change_percent: number }>;
    statistical_significance: Record<string, { p_value: number; significant: boolean }>;
  }>;
  recommendations: WhatIfRecommendation[];
  sensitivity_analysis: SensitivityAnalysis;
}

export interface WhatIfRecommendation {
  type: 'cost_reduction' | 'service_improvement' | 'risk_mitigation' | 'capacity_optimization' | 'sustainability';
  priority: 'low' | 'medium' | 'high' | 'critical';
  description: string;
  expected_impact: Record<string, number>;
  implementation_effort: 'low' | 'medium' | 'high';
  affected_nodes: string[];
  affected_edges: string[];
  prerequisites: string[];
}

export interface SensitivityAnalysis {
  parameters: Array<{
    parameter: string;
    base_value: number;
    range: { min: number; max: number };
    impact_on_kpis: Record<string, { min: number; max: number; elasticity: number }>;
  }>;
  critical_parameters: string[];
}

export interface NetworkOptimizationRequest {
  network_id: string;
  objective: 'minimize_cost' | 'minimize_time' | 'maximize_service' | 'minimize_carbon' | 'maximize_resilience' | 'multi_objective';
  objectives_weights?: Record<string, number>;
  constraints: OptimizationConstraint[];
  decision_variables: DecisionVariable[];
  time_horizon_days: number;
  solver_config: SolverConfig;
}

export interface OptimizationConstraint {
  type: 'capacity' | 'budget' | 'service_level' | 'carbon_budget' | 'lead_time' | 'flow_balance' | 'custom';
  expression: string;
  parameters: Record<string, any>;
  priority: 'hard' | 'soft';
  penalty_weight?: number;
}

export interface DecisionVariable {
  id: string;
  type: 'node_location' | 'node_capacity' | 'edge_flow' | 'edge_mode' | 'inventory_policy' | 'sourcing_decision' | 'production_schedule';
  target_ids: string[]; // node/edge IDs
  domain: { type: 'continuous' | 'integer' | 'binary' | 'categorical'; bounds?: [number, number]; categories?: string[] };
  current_value: any;
}

export interface SolverConfig {
  solver: 'ortools' | 'gurobi' | 'cplex' | 'scipy' | 'genetic' | 'simulated_annealing' | 'particle_swarm';
  time_limit_seconds: number;
  gap_tolerance: number;
  threads: number;
  random_seed?: number;
  warm_start?: boolean;
}

export interface NetworkOptimizationResult {
  status: 'optimal' | 'feasible' | 'infeasible' | 'unbounded' | 'timeout' | 'error';
  objective_value: number;
  decision_values: Record<string, any>;
  kpis: Record<string, number>;
  solution_network: SupplyChainNetwork;
  solver_stats: {
    iterations: number;
    solve_time_seconds: number;
    gap: number;
    nodes_explored: number;
  };
  sensitivity: SensitivityAnalysis;
  implementation_plan: ImplementationStep[];
}

export interface ImplementationStep {
  step: number;
  action: string;
  target: string;
  from_value: any;
  to_value: any;
  estimated_cost: number;
  estimated_time_days: number;
  dependencies: number[];
  risk_level: 'low' | 'medium' | 'high';
}

export interface DisruptionSimulationRequest {
  network_id: string;
  disruption: {
    type: 'node_failure' | 'edge_failure' | 'demand_spike' | 'supply_shortage' | 'lead_time_increase' | 'cost_increase' | 'quality_issue' | 'regulatory_change';
    target_id: string;
    severity: number; // 0-1
    start_time: number; // days from now
    duration_days: number;
    probability?: number;
    cascade_effects?: boolean;
  };
  response_strategies: ResponseStrategy[];
  time_horizon_days: number;
  replications: number;
}

export interface ResponseStrategy {
  id: string;
  name: string;
  type: 'reroute' | 'expedite' | 'substitute' | 'increase_inventory' | 'activate_backup' | 'demand_shaping' | 'production_shift' | 'custom';
  trigger_conditions: Record<string, any>;
  actions: Array<{
    type: string;
    target_id: string;
    parameters: Record<string, any>;
  }>;
  cost_model: Record<string, number>;
  effectiveness: number; // 0-1
  implementation_time_days: number;
}

export interface DisruptionSimulationResult {
  baseline_kpis: Record<string, number>;
  disruption_kpis: Record<string, number>;
  strategy_results: Array<{
    strategy_id: string;
    strategy_name: string;
    kpis: Record<string, number>;
    cost: number;
    recovery_time_days: number;
    service_level_impact: number;
  }>;
  optimal_strategy: string;
  resilience_score: number;
  recommendations: string[];
}

@Injectable()
export class SupplyChainDigitalTwinService implements OnModuleInit {
  private readonly logger = new Logger(SupplyChainDigitalTwinService.name);
  private networks: Map<string, SupplyChainNetwork> = new Map();

  constructor(
    @InjectRepository(DigitalTwinEntity)
    private readonly twinRepo: Repository<DigitalTwinEntity>,
    @InjectRepository(DigitalTwinAssetEntity)
    private readonly assetRepo: Repository<DigitalTwinAssetEntity>,
    @InjectRepository(DigitalTwinSimulationEntity)
    private readonly simulationRepo: Repository<DigitalTwinSimulationEntity>,
    @InjectRepository(SupplierProfile)
    private readonly supplierRepo: Repository<SupplierProfile>,
    @InjectRepository(InventoryWarehouse)
    private readonly inventoryWarehouseRepo: Repository<InventoryWarehouse>,
    @InjectRepository(WmsWarehouse)
    private readonly wmsWarehouseRepo: Repository<WmsWarehouse>,
    @InjectRepository(InventoryItem)
    private readonly inventoryItemRepo: Repository<InventoryItem>,
    @InjectRepository(PurchaseOrder)
    private readonly purchaseOrderRepo: Repository<PurchaseOrder>,
    @InjectRepository(Shipment)
    private readonly shipmentRepo: Repository<Shipment>,
    @InjectRepository(DemandForecast)
    private readonly demandForecastRepo: Repository<DemandForecast>,
    @InjectRepository(WorkCenter)
    private readonly workCenterRepo: Repository<WorkCenter>,
    @InjectRepository(Scenario)
    private readonly scenarioRepo: Repository<Scenario>,
    private readonly eventEmitter: EventEmitter2,
    private readonly entitlementsService: EnhancedEntitlementsService,
    private readonly digitalTwinService: DigitalTwinService,
  ) {}

  async onModuleInit(): Promise<void> {
    const twins = await this.twinRepo.find({
      where: { twin_type: DigitalTwinType.SUPPLY_CHAIN_NETWORK },
    });
    for (const twin of twins) {
      const topology = twin.topology || {};
      if (twin.status === DigitalTwinStatus.ARCHIVED || !topology.network_id) continue;
      if (!Array.isArray(topology.nodes) || !Array.isArray(topology.edges)) continue;
      const networkId = String(topology.network_id);
      this.networks.set(networkId, {
        id: networkId,
        organizationId: twin.organization_id,
        digitalTwinId: twin.id,
        nodes: topology.nodes as SupplyChainNode[],
        edges: topology.edges as SupplyChainEdge[],
        metadata: {
          name: twin.name,
          description: twin.description || '',
          version: String(twin.metadata?.version || '1.0.0'),
          created_at: twin.created_at,
          created_by: twin.createdBy || '',
        },
      });
    }
    this.logger.log(`Restored ${this.networks.size} supply chain digital twin network(s)`);
  }

  // ============================================================
  // Network Construction from Live Data
  // ============================================================

  async buildNetworkFromLiveData(
    organizationId: string,
    name: string,
    description: string,
    createdBy: string,
    options: {
      include_suppliers?: boolean;
      include_manufacturing?: boolean;
      include_warehouses?: boolean;
      include_distribution?: boolean;
      include_retail?: boolean;
      include_logistics?: boolean;
      time_horizon_days?: number;
    } = {},
  ): Promise<SupplyChainNetwork> {
    // Check entitlements
    await this.entitlementsService.assertFeatureAccess(
      organizationId,
      'supply_chain.digital_twin',
      1,
    );
    const networkId = `network_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    const nodes: SupplyChainNode[] = [];
    const edges: SupplyChainEdge[] = [];

    // Fetch live data from various modules
    const [
      suppliers,
      warehouses,
      inventory,
      purchaseOrders,
      shipments,
      demandForecasts,
    ] = await Promise.all([
      options.include_suppliers !== false ? this.fetchSuppliers(organizationId) : Promise.resolve([]),
      options.include_warehouses !== false ? this.fetchWarehouses(organizationId) : Promise.resolve([]),
      this.fetchInventory(organizationId),
      this.fetchPurchaseOrders(organizationId),
      this.fetchShipments(organizationId),
      this.fetchDemandForecasts(organizationId),
    ]);

    // Build supplier nodes
    for (const supplier of suppliers) {
      nodes.push(this.createSupplierNode(supplier));
    }

    // Build warehouse nodes
    for (const warehouse of warehouses) {
      nodes.push(this.createWarehouseNode(warehouse, inventory));
    }

    // Build manufacturing nodes (if applicable)
    if (options.include_manufacturing) {
      const manufacturingNodes = await this.fetchManufacturingNodes(organizationId);
      nodes.push(...manufacturingNodes);
    }

    // Build distribution/retail nodes
    if (options.include_distribution || options.include_retail) {
      const distributionNodes = await this.fetchDistributionNodes(
        organizationId,
        options.include_distribution === true,
        options.include_retail === true,
      );
      nodes.push(...distributionNodes);
    }

    // Build edges from procurement and shipment data
    edges.push(...this.buildProcurementEdges(purchaseOrders, nodes));
    // Shipment records are the available source of physical logistics routes.
    // Purchase orders remain represented when callers omit logistics data.
    if (options.include_logistics !== false) {
      edges.push(...this.buildShipmentEdges(shipments, nodes, purchaseOrders));
    }

    // Add demand forecast edges to customer nodes
    edges.push(...this.buildDemandEdges(demandForecasts, nodes));

    const network: SupplyChainNetwork = {
      id: networkId,
      organizationId,
      nodes,
      edges,
      metadata: {
        name,
        description,
        version: '1.0.0',
        created_at: new Date(),
        created_by: createdBy,
      },
    };

    // Create digital twin entity
    const twin = await this.createDigitalTwinFromNetwork(organizationId, networkId, network, createdBy);
    network.digitalTwinId = twin.id;
    this.networks.set(networkId, network);

    this.eventEmitter.emit('supply_chain.network_built', {
      organizationId,
      networkId,
      nodeCount: nodes.length,
      edgeCount: edges.length,
    });

    return network;
  }

  private async fetchSuppliers(organizationId: string): Promise<any[]> {
    return this.supplierRepo.find({
      where: { org_id: organizationId, is_blacklisted: false },
      order: { updated_at: 'DESC' },
    });
  }

  private async fetchWarehouses(organizationId: string): Promise<any[]> {
    return this.inventoryWarehouseRepo.find({
      where: { organization_id: organizationId, status: 'active' },
    });
  }

  private async fetchInventory(organizationId: string): Promise<any[]> {
    const warehouses = await this.inventoryWarehouseRepo.find({
      where: { organization_id: organizationId },
      select: ['id'],
    });
    if (warehouses.length === 0) return [];
    return this.inventoryItemRepo.find({
      where: { warehouse_id: In(warehouses.map((warehouse) => warehouse.id)), is_active: true },
    });
  }

  private async fetchPurchaseOrders(organizationId: string): Promise<any[]> {
    const orders = await this.purchaseOrderRepo.find({
      where: { organization_id: organizationId },
      relations: ['order_items'],
    });
    return orders
      .filter((order) => !['draft', 'cancelled', 'rejected'].includes(String(order.status || '').toLowerCase()))
      .map((order) => {
        const quantity = (order.order_items || []).reduce((sum, item) => sum + Number(item.quantity || 0), 0);
        const leadTimes = (order.order_items || [])
          .map((item) => Number(item.lead_time_days))
          .filter((days) => Number.isFinite(days) && days > 0);
        const avgLeadTime = leadTimes.length
          ? leadTimes.reduce((sum, days) => sum + days, 0) / leadTimes.length
          : 5;
        return {
          ...order,
          quantity,
          unit_cost: quantity > 0
            ? (order.order_items || []).reduce((sum, item) => sum + Number(item.unit_price || 0) * Number(item.quantity || 0), 0) / quantity
            : 0,
          lead_time_min: leadTimes.length ? Math.min(...leadTimes) : Math.max(1, avgLeadTime - 2),
          lead_time_max: leadTimes.length ? Math.max(...leadTimes) : avgLeadTime + 2,
          lead_time_avg: avgLeadTime,
          mode: this.transportMode(order.shipping_method),
        };
      });
  }

  private async fetchShipments(organizationId: string): Promise<any[]> {
    return this.shipmentRepo.find({ where: { organization_id: organizationId } });
  }

  private async fetchDemandForecasts(organizationId: string): Promise<any[]> {
    return this.demandForecastRepo.find({
      where: { organization_id: organizationId },
    });
  }

  private async fetchManufacturingNodes(organizationId: string): Promise<SupplyChainNode[]> {
    const workCenters = await this.workCenterRepo.find({
      where: { organization_id: organizationId, status: WorkCenterStatus.ACTIVE },
      relations: ['warehouse'],
    });
    return workCenters.map((workCenter): SupplyChainNode => {
      const efficiency = Math.max(0, Math.min(1, Number(workCenter.efficiency_factor) || 0));
      return {
        id: `manufacturer_${workCenter.id}`,
        type: 'manufacturer',
        name: workCenter.name,
        location: {
          latitude: 0,
          longitude: 0,
          address: workCenter.warehouse?.address || [
            workCenter.warehouse?.city,
            workCenter.warehouse?.state,
            workCenter.warehouse?.country,
          ].filter(Boolean).join(', '),
          country: workCenter.warehouse?.country || '',
          region: workCenter.warehouse?.state || '',
          timezone: 'UTC',
        },
        capacity: {
          storage: 0,
          throughput: Math.max(0, Number(workCenter.capacity_units) || 0) * 8 * efficiency,
          labor: Math.max(0, Number(workCenter.max_operators) || 0),
          equipment: 1,
        },
        costs: {
          fixed: 0,
          variable_per_unit: 0,
          labor_per_hour: Number(workCenter.hourly_rate || 0) + Number(workCenter.overhead_rate_per_hour || 0),
          storage_per_unit_day: 0,
        },
        lead_times: {},
        reliability: efficiency || 0.5,
        inventory_policy: {
          type: 'continuous_review',
          parameters: {},
          safety_stock: 0,
          reorder_point: 0,
          order_quantity: 0,
          review_period_days: 1,
          service_level_target: 0.95,
        },
        current_inventory: {},
        operating_hours: { start: '08:00', end: '17:00', timezone: 'UTC' },
        certifications: Array.isArray(workCenter.capabilities?.certifications)
          ? workCenter.capabilities.certifications
          : [],
        risk_factors: workCenter.is_schedulable
          ? []
          : [{
              id: `work_center_${workCenter.id}_not_schedulable`,
              type: 'logistics',
              description: 'Work center is not schedulable',
              probability: 1,
              impact: 0.5,
              mitigation: ['Review work center scheduling configuration'],
              indicators: ['is_schedulable'],
            }],
      };
    });
  }

  private async fetchDistributionNodes(
    organizationId: string,
    includeDistribution: boolean,
    includeRetail: boolean,
  ): Promise<SupplyChainNode[]> {
    const warehouses = await this.wmsWarehouseRepo.find({
      where: { organization_id: organizationId, status: WarehouseStatus.ACTIVE },
      order: { name: 'ASC' },
    });
    const distributionTypes = new Set<WarehouseType>([
      WarehouseType.DISTRIBUTION,
      WarehouseType.FULFILLMENT,
      WarehouseType.COLD_STORAGE,
      WarehouseType.HAZMAT,
      WarehouseType.BONDED,
      WarehouseType.CONSOLIDATION,
      WarehouseType.CROSS_DOCK,
    ]);
    return warehouses
      .filter((warehouse) => warehouse.type === WarehouseType.RETAIL
        ? includeRetail
        : includeDistribution && distributionTypes.has(warehouse.type))
      .map((warehouse): SupplyChainNode => {
        const nodeType: SupplyChainNode['type'] = warehouse.type === WarehouseType.RETAIL
          ? 'retailer'
          : [WarehouseType.CONSOLIDATION, WarehouseType.CROSS_DOCK].includes(warehouse.type)
            ? 'hub'
            : 'distribution_center';
        const openDay = Object.values(warehouse.operating_hours || {})
          .find((hours) => hours && !hours.is_closed);
        return {
          id: `wms_warehouse_${warehouse.id}`,
          type: nodeType,
          name: warehouse.name,
          location: {
            latitude: 0,
            longitude: 0,
            address: warehouse.address || [warehouse.city, warehouse.state, warehouse.postal_code].filter(Boolean).join(', '),
            country: warehouse.country || '',
            region: warehouse.state || '',
            timezone: 'UTC',
          },
          capacity: {
            storage: Math.max(0, Number(warehouse.usable_area_sqft) || 0),
            throughput: Math.max(0, Number(warehouse.number_of_docks) || 0),
            labor: 0,
            equipment: Math.max(0, Number(warehouse.number_of_doors) || 0),
          },
          costs: { fixed: 0, variable_per_unit: 0, labor_per_hour: 0, storage_per_unit_day: 0 },
          lead_times: {},
          reliability: 0.95,
          inventory_policy: {
            type: 'continuous_review',
            parameters: {},
            safety_stock: 0,
            reorder_point: 0,
            order_quantity: 0,
            review_period_days: 1,
            service_level_target: 0.95,
          },
          current_inventory: {},
          operating_hours: {
            start: openDay?.open || '00:00',
            end: openDay?.close || '23:59',
            timezone: 'UTC',
          },
          certifications: (warehouse.certifications || []).map((certification) => certification.name).filter(Boolean),
          risk_factors: [],
        };
      });
  }

  private createSupplierNode(supplier: any): SupplyChainNode {
    const rawReliability = [
      supplier.reliability_score,
      supplier.fulfillment_rate,
      supplier.on_time_delivery_rate,
    ]
      .map(Number)
      .find((score) => Number.isFinite(score) && score > 0) ?? 95;
    const reliability = Math.max(0, Math.min(1, rawReliability > 1 ? rawReliability / 100 : rawReliability));
    return {
      id: `supplier_${supplier.id}`,
      type: 'supplier',
      name: supplier.company_name || supplier.name || supplier.org_id || supplier.id,
      location: {
        latitude: Number(supplier.latitude) || 0,
        longitude: Number(supplier.longitude) || 0,
        address: supplier.address || [supplier.city, supplier.state, supplier.country].filter(Boolean).join(', '),
        country: supplier.country || '',
        region: supplier.region || '',
        timezone: supplier.timezone || 'UTC',
      },
      capacity: {
        storage: supplier.capacity?.storage || 0,
        throughput: supplier.capacity?.throughput || supplier.factory_info?.production_lines || 1000,
        labor: supplier.capacity?.labor || 0,
        equipment: supplier.capacity?.equipment || 0,
      },
      costs: {
        fixed: supplier.costs?.fixed || 0,
        variable_per_unit: supplier.costs?.variable_per_unit || Number(supplier.average_unit_cost) || 0,
        labor_per_hour: supplier.costs?.labor_per_hour || 0,
        storage_per_unit_day: supplier.costs?.storage_per_unit_day || 0,
      },
      lead_times: supplier.lead_times || {},
      reliability,
      inventory_policy: supplier.inventory_policy || {
        type: 'continuous_review',
        parameters: {},
        safety_stock: 0,
        reorder_point: 0,
        order_quantity: 0,
        review_period_days: 7,
        service_level_target: 0.95,
      },
      current_inventory: supplier.current_inventory || {},
      operating_hours: supplier.operating_hours || { start: '08:00', end: '17:00', timezone: 'UTC' },
      certifications: (supplier.certifications || []).map((certification: any) =>
        typeof certification === 'string' ? certification : certification.name,
      ).filter(Boolean),
      risk_factors: supplier.is_verified === false
        ? [{
            id: `verification_${supplier.id}`,
            type: 'supplier',
            description: 'Supplier verification is incomplete',
            probability: 0.25,
            impact: 0.5,
            mitigation: ['Complete supplier verification'],
            indicators: ['verification_status'],
          }]
        : [],
    };
  }

  private createWarehouseNode(warehouse: any, inventory: any[]): SupplyChainNode {
    const whInventory = inventory.filter(i => i.warehouse_id === warehouse.id);
    return {
      id: `warehouse_${warehouse.id}`,
      type: 'warehouse',
      name: warehouse.name,
      location: {
        latitude: warehouse.latitude || 0,
        longitude: warehouse.longitude || 0,
        address: warehouse.address || [warehouse.city, warehouse.state, warehouse.country].filter(Boolean).join(', '),
        country: warehouse.country || '',
        region: warehouse.region || '',
        timezone: warehouse.timezone || 'UTC',
      },
      capacity: {
        storage: warehouse.capacity?.total_bins || warehouse.capacity?.total_sqft || 100000,
        throughput: warehouse.capacity?.total_bins || 10000,
        labor: warehouse.capacity?.labor || 100,
        equipment: warehouse.capacity?.equipment || 50,
      },
      costs: {
        fixed: warehouse.costs?.fixed || 10000,
        variable_per_unit: warehouse.costs?.variable_per_unit || 2,
        labor_per_hour: warehouse.costs?.labor_per_hour || 25,
        storage_per_unit_day: warehouse.costs?.storage_per_unit_day || 0.10,
      },
      lead_times: warehouse.lead_times || {},
      reliability: warehouse.status === 'active' ? 0.99 : 0.8,
      inventory_policy: {
        type: 'min_max',
        parameters: {},
        safety_stock: 100,
        reorder_point: 500,
        order_quantity: 1000,
        review_period_days: 1,
        service_level_target: 0.98,
      },
      current_inventory: whInventory.reduce((acc, item) => {
        acc[item.product_id || item.sku] = Number(item.quantity_available ?? item.quantity_on_hand ?? 0);
        return acc;
      }, {}),
      operating_hours: warehouse.operating_hours || { start: '06:00', end: '22:00', timezone: 'UTC' },
      certifications: warehouse.certifications || [],
      risk_factors: warehouse.risk_factors || [],
    };
  }

  private buildProcurementEdges(purchaseOrders: any[], nodes: SupplyChainNode[]): SupplyChainEdge[] {
    const edges: SupplyChainEdge[] = [];
    const nodeMap = new Map(nodes.map(n => [n.id, n]));

    for (const po of purchaseOrders) {
      const supplierNode = nodeMap.get(`supplier_${po.supplier_id}`);
      const buyerNode = nodeMap.get(`warehouse_${po.warehouse_id}`) || this.findWarehouseForAddress(nodes, po.shipping_address);

      if (supplierNode && buyerNode) {
        edges.push({
          id: `edge_po_${po.id}`,
          source_id: supplierNode.id,
          target_id: buyerNode.id,
          type: 'material',
          mode: po.mode || 'truck',
          capacity: po.quantity || 1000,
          cost_per_unit: po.unit_cost || 10,
          lead_time: { min: po.lead_time_min || 3, max: po.lead_time_max || 10, avg: po.lead_time_avg || 5 },
          reliability: 0.95,
          frequency: 1,
          distance_km: po.distance_km || 500,
          carbon_intensity: 0.15,
          contracts: [po.id],
          constraints: [],
        });
      }
    }

    return edges;
  }

  private buildShipmentEdges(shipments: any[], nodes: SupplyChainNode[], purchaseOrders: any[]): SupplyChainEdge[] {
    const edges: SupplyChainEdge[] = [];
    const nodeMap = new Map(nodes.map(n => [n.id, n]));
    const purchaseOrderById = new Map(purchaseOrders.map((order) => [order.id, order]));

    for (const shipment of shipments) {
      const purchaseOrder = purchaseOrderById.get(shipment.po_id);
      const sourceNode = nodeMap.get(shipment.origin_id || `supplier_${purchaseOrder?.supplier_id}`);
      const targetNode = nodeMap.get(shipment.destination_id)
        || this.findWarehouseForAddress(nodes, purchaseOrder?.shipping_address);
      const mode = this.transportMode(shipment.transport_mode);
      const quantity = purchaseOrder?.quantity || shipment.weight_kg || 1000;
      const shippedAt = shipment.shipped_at ? new Date(shipment.shipped_at).getTime() : undefined;
      const deliveredAt = shipment.actual_delivery || shipment.estimated_delivery
        ? new Date(shipment.actual_delivery || shipment.estimated_delivery).getTime()
        : undefined;
      const transitDays = shippedAt && deliveredAt && deliveredAt >= shippedAt
        ? (deliveredAt - shippedAt) / 86400000
        : 3;

      if (sourceNode && targetNode) {
        edges.push({
          id: `edge_shipment_${shipment.id}`,
          source_id: sourceNode.id,
          target_id: targetNode.id,
          type: 'material',
          mode,
          capacity: quantity,
          cost_per_unit: quantity > 0 ? Number(shipment.shipping_cost || 0) / quantity : 0,
          lead_time: { min: Math.max(1, transitDays - 1), max: transitDays + 2, avg: transitDays },
          reliability: shipment.reliability || 0.9,
          frequency: 1,
          distance_km: 0,
          carbon_intensity: this.getCarbonIntensity(mode),
          contracts: [shipment.po_id].filter(Boolean),
          constraints: this.getModeConstraints(mode),
        });
      }
    }

    return edges;
  }

  private buildDemandEdges(demandForecasts: any[], nodes: SupplyChainNode[]): SupplyChainEdge[] {
    const edges: SupplyChainEdge[] = [];
    const nodeMap = new Map(nodes.map((node) => [node.id, node]));
    for (const forecast of demandForecasts) {
      const source = nodeMap.get(`warehouse_${forecast.warehouse_id}`);
      if (!source) continue;
      const customerId = forecast.customer_id || forecast.id;
      const targetId = `customer_${customerId}`;
      if (!nodeMap.has(targetId)) {
        const customer = this.createDemandNode(forecast, targetId);
        nodes.push(customer);
        nodeMap.set(targetId, customer);
      }
      const forecastQuantity = (forecast.forecast_data || []).reduce(
        (sum: number, period: any) => sum + Number(period.forecast || 0),
        0,
      );
      edges.push({
        id: `edge_demand_${forecast.id}`,
        source_id: source.id,
        target_id: targetId,
        type: 'material',
        mode: 'truck',
        capacity: forecastQuantity,
        cost_per_unit: 0,
        lead_time: { min: 1, max: 3, avg: 2 },
        reliability: 0.95,
        frequency: 1,
        distance_km: 0,
        carbon_intensity: this.getCarbonIntensity('truck'),
        contracts: [],
        constraints: [],
      });
    }
    return edges;
  }

  private createDemandNode(forecast: any, id: string): SupplyChainNode {
    return {
      id,
      type: 'customer',
      name: forecast.customer_name || `Customer ${id.replace(/^customer_/, '')}`,
      location: { latitude: 0, longitude: 0, address: '', country: '', region: '', timezone: 'UTC' },
      capacity: { storage: 0, throughput: 0, labor: 0, equipment: 0 },
      costs: { fixed: 0, variable_per_unit: 0, labor_per_hour: 0, storage_per_unit_day: 0 },
      lead_times: {},
      reliability: 0.95,
      inventory_policy: {
        type: 'continuous_review',
        parameters: {},
        safety_stock: 0,
        reorder_point: 0,
        order_quantity: 0,
        review_period_days: 1,
        service_level_target: Number(forecast.confidence_level || 95) / 100,
      },
      current_inventory: {},
      operating_hours: { start: '00:00', end: '23:59', timezone: 'UTC' },
      certifications: [],
      risk_factors: [],
    };
  }

  private findWarehouseForAddress(nodes: SupplyChainNode[], address?: Record<string, any>): SupplyChainNode | undefined {
    if (!address) return undefined;
    const city = String(address.city || '').trim().toLowerCase();
    const country = String(address.country || '').trim().toLowerCase();
    if (!city && !country) return undefined;
    return nodes.find((node) =>
      ['warehouse', 'distribution_center', 'retailer', 'hub'].includes(node.type) &&
      (!city || node.location.address.toLowerCase().includes(city) || node.location.region.toLowerCase() === city) &&
      (!country || node.location.country.toLowerCase() === country),
    );
  }

  private transportMode(value?: string): SupplyChainEdge['mode'] {
    const mode = value?.toLowerCase();
    if (mode === 'rail') return 'rail';
    if (mode === 'sea' || mode === 'ocean' || mode === 'ship') return 'sea';
    if (mode === 'air' || mode === 'air freight') return 'air';
    if (mode === 'pipeline') return 'pipeline';
    if (mode === 'digital') return 'digital';
    return 'truck';
  }

  private getCarbonIntensity(mode?: string): number {
    const intensities: Record<string, number> = {
      'truck': 0.15,
      'rail': 0.03,
      'sea': 0.01,
      'air': 0.50,
      'pipeline': 0.005,
    };
    return intensities[mode?.toLowerCase() || 'truck'] || 0.15;
  }

  private getModeConstraints(mode?: string): EdgeConstraint[] {
    const constraints: EdgeConstraint[] = [];
    if (mode === 'air') {
      constraints.push({ type: 'capacity', value: 10000, severity: 'hard' });
      constraints.push({ type: 'custom', value: 5.0, severity: 'soft' });
    }
    return constraints;
  }

  private async createDigitalTwinFromNetwork(
    organizationId: string,
    networkId: string,
    network: SupplyChainNetwork,
    createdBy: string,
  ): Promise<DigitalTwinEntity> {
    const twin = this.twinRepo.create({
      twin_code: `DT-${randomBytes(5).toString('hex').toUpperCase()}`,
      organization_id: organizationId,
      name: network.metadata.name,
      description: network.metadata.description,
      twin_type: DigitalTwinType.SUPPLY_CHAIN_NETWORK,
      status: DigitalTwinStatus.DESIGN,
      topology: {
        network_id: networkId,
        nodes: network.nodes,
        edges: network.edges,
        simulation_engine: 'discrete_event',
        time_step: 'day',
        enable_stochastic: true,
        enable_optimization: true,
        enable_ml_predictions: true,
      } as DigitalTwinConfiguration,
      metadata: {
        description: network.metadata.description,
        version: network.metadata.version,
        author: network.metadata.created_by,
        units: 'metric',
        node_count: network.nodes.length,
        edge_count: network.edges.length,
        isTemplate: false,
        syncFrequency: SyncFrequency.DAILY,
        kpiDefinitions: this.getDefaultKPIDefinitions(),
        alertRules: this.getDefaultAlertRules(),
      } as DigitalTwinMetadata,
      isTemplate: false,
      kpiDefinitions: this.getDefaultKPIDefinitions(),
      alertRules: this.getDefaultAlertRules(),
      synchronization_config: { frequency: SyncFrequency.DAILY },
      sync_frequency: SyncFrequency.DAILY,
      createdBy,
    });

    const saved = await this.twinRepo.save(twin);

    // Create assets for each node
    for (const node of network.nodes) {
      const asset = this.assetRepo.create({
        digitalTwinId: saved.id,
        externalId: node.id,
        name: node.name,
        type: this.mapNodeTypeToAssetType(node.type),
        status: AssetStatus.ACTIVE,
        criticality: node.reliability > 0.95 ? AssetCriticality.HIGH : AssetCriticality.MEDIUM,
        locationX: node.location.longitude,
        locationY: node.location.latitude,
        locationZ: 0,
        createdBy,
        properties: {
          customAttributes: {
            capacity: node.capacity,
            costs: node.costs,
            inventory_policy: node.inventory_policy,
            current_inventory: node.current_inventory,
            operating_hours: node.operating_hours,
            certifications: node.certifications,
            risk_factors: node.risk_factors,
          },
        },
      });
      await this.assetRepo.save(asset);
    }

    return saved;
  }

  private mapNodeTypeToAssetType(nodeType: string): AssetType {
    const mapping: Record<string, AssetType> = {
      supplier: AssetType.CUSTOM,
      manufacturer: AssetType.WORKSTATION,
      warehouse: AssetType.STORAGE_UNIT,
      distribution_center: AssetType.STORAGE_UNIT,
      retailer: AssetType.CUSTOM,
      customer: AssetType.CUSTOM,
      port: AssetType.INFRASTRUCTURE,
      hub: AssetType.INFRASTRUCTURE,
    };
    return mapping[nodeType] || AssetType.CUSTOM;
  }

  private getDefaultKPIDefinitions(): any[] {
    return [
      { id: 'total_cost', name: 'Total Supply Chain Cost', unit: 'USD', target: 0, formula: 'sum(edge.cost_per_unit * flow)' },
      { id: 'avg_lead_time', name: 'Average Lead Time', unit: 'days', target: 7, formula: 'mean(edge.lead_time.avg)' },
      { id: 'service_level', name: 'Service Level', unit: '%', target: 95, formula: 'fulfilled_orders / total_orders * 100' },
      { id: 'inventory_turns', name: 'Inventory Turns', unit: 'x/year', target: 12, formula: 'cogs / avg_inventory' },
      { id: 'carbon_footprint', name: 'Carbon Footprint', unit: 'kg CO2', target: 0, formula: 'sum(edge.carbon_intensity * flow * edge.distance_km)' },
      { id: 'resilience_score', name: 'Resilience Score', unit: 'index', target: 0.8, formula: 'network_connectivity * redundancy * flexibility' },
      { id: 'asset_utilization', name: 'Asset Utilization', unit: '%', target: 85, formula: 'actual_throughput / capacity * 100' },
      { id: 'order_accuracy', name: 'Order Accuracy', unit: '%', target: 99.5, formula: 'accurate_orders / total_orders * 100' },
    ];
  }

  private getDefaultAlertRules(): any[] {
    return [
      { id: 'inventory_below_safety', name: 'Inventory Below Safety Stock', condition: 'current_inventory < safety_stock', severity: 'warning' },
      { id: 'lead_time_exceeded', name: 'Lead Time Exceeded', condition: 'actual_lead_time > planned_lead_time * 1.2', severity: 'critical' },
      { id: 'supplier_risk_high', name: 'Supplier Risk High', condition: 'supplier.risk_score > 0.7', severity: 'warning' },
      { id: 'capacity_exceeded', name: 'Capacity Exceeded', condition: 'utilization > 0.95', severity: 'critical' },
      { id: 'carbon_budget_exceeded', name: 'Carbon Budget Exceeded', condition: 'carbon_footprint > budget * 1.1', severity: 'warning' },
    ];
  }

  // ============================================================
  // What-If Analysis
  // ============================================================

  async runWhatIfAnalysis(
    organizationId: string,
    request: WhatIfAnalysisRequest,
  ): Promise<WhatIfAnalysisResult> {
    await this.entitlementsService.assertFeatureAccess(
      organizationId,
      'supply_chain.digital_twin',
      1,
    );

    this.requireNetwork(organizationId, request.base_scenario.base_network);

    // Run base simulation
    const baseResults = await this.runSimulationScenario(
      request.base_scenario,
      request.kpis,
      organizationId,
    );

    // Run comparison scenarios
    const comparisonResults = [];
    for (const scenario of request.comparison_scenarios) {
      this.requireNetwork(organizationId, scenario.base_network);
      const results = await this.runSimulationScenario(scenario, request.kpis, organizationId);
      const delta = this.calculateDelta(baseResults.kpis, results.kpis);
      const significance = this.calculateSignificance(baseResults, results, request.confidence_level);

      comparisonResults.push({
        scenario_id: scenario.id,
        scenario_name: scenario.name,
        results,
        delta,
        statistical_significance: significance,
      });
    }

    // Generate recommendations
    const recommendations = this.generateRecommendations(baseResults, comparisonResults);

    // Sensitivity analysis
    const sensitivityAnalysis = await this.runSensitivityAnalysis(
      request.base_scenario,
      request.kpis,
      organizationId,
    );

    return {
      base_results: baseResults,
      comparison_results: comparisonResults,
      recommendations,
      sensitivity_analysis: sensitivityAnalysis,
    };
  }

  private async runSimulationScenario(
    scenario: SimulationScenario,
    kpis: string[],
    organizationId: string,
  ): Promise<SimulationResults> {
    // Apply modifications to base network
    const modifiedNetwork = this.applyModifications(
      this.requireNetwork(organizationId, scenario.base_network),
      scenario.modifications,
    );

    return this.generateSimulationResults(modifiedNetwork, kpis);
  }

  private applyModifications(
    baseNetwork: SupplyChainNetwork,
    modifications: ScenarioModification[],
  ): SupplyChainNetwork {
    let network: SupplyChainNetwork = JSON.parse(JSON.stringify(baseNetwork)) as SupplyChainNetwork;

    for (const mod of modifications) {
      switch (mod.type) {
        case 'node_change':
          const node = network.nodes.find(n => n.id === mod.target_id);
          if (node) {
            Object.assign(node, mod.changes);
          }
          break;
        case 'edge_change':
          const edge = network.edges.find(e => e.id === mod.target_id);
          if (edge) {
            Object.assign(edge, mod.changes);
          }
          break;
        case 'demand_change':
          {
            const multiplier = Number(mod.changes.demand_multiplier ?? mod.changes.multiplier);
            const customers = network.nodes.filter((node) =>
              mod.target_id ? node.id === mod.target_id : node.type === 'customer' || node.type === 'retailer',
            );
            if (Number.isFinite(multiplier) && multiplier >= 0) {
              for (const customer of customers) {
                for (const edge of network.edges.filter((item) => item.target_id === customer.id)) {
                  edge.capacity *= multiplier;
                }
              }
            }
          }
          break;
        case 'supply_change':
          {
            const multiplier = Number(mod.changes.capacity_multiplier ?? mod.changes.supply_multiplier);
            const suppliers = network.nodes.filter((node) =>
              mod.target_id ? node.id === mod.target_id : node.type === 'supplier',
            );
            if (Number.isFinite(multiplier) && multiplier >= 0) {
              for (const supplier of suppliers) supplier.capacity.throughput *= multiplier;
            }
          }
          break;
        case 'policy_change':
          {
            const node = network.nodes.find((item) => item.id === mod.target_id);
            if (node && mod.changes.inventory_policy && typeof mod.changes.inventory_policy === 'object') {
              node.inventory_policy = { ...node.inventory_policy, ...mod.changes.inventory_policy };
            }
          }
          break;
        case 'disruption':
          network = this.applyDisruption(network, {
            type: mod.changes.disruption_type || mod.changes.type || 'node_failure',
            target_id: mod.target_id,
            severity: mod.probability ?? mod.changes.severity ?? 0.5,
          });
          break;
        case 'cost_change':
          {
            const multiplier = Number(mod.changes.cost_multiplier ?? mod.changes.multiplier);
            const edges = network.edges.filter((item) => mod.target_id ? item.id === mod.target_id : true);
            if (Number.isFinite(multiplier) && multiplier >= 0) {
              for (const edge of edges) edge.cost_per_unit *= multiplier;
            }
          }
          break;
      }
    }

    return network;
  }

  private calculateDelta(
    baseKpis: Record<string, number | { mean: number }>,
    scenarioKpis: Record<string, number | { mean: number }>,
  ): Record<string, { base: number; scenario: number; change: number; change_percent: number }> {
    const delta: Record<string, { base: number; scenario: number; change: number; change_percent: number }> = {};

    for (const key of new Set([...Object.keys(baseKpis), ...Object.keys(scenarioKpis)])) {
      const baseValue = baseKpis[key];
      const scenarioValue = scenarioKpis[key];
      const base = typeof baseValue === 'number' ? baseValue : baseValue?.mean || 0;
      const scenario = typeof scenarioValue === 'number' ? scenarioValue : scenarioValue?.mean || 0;
      const change = scenario - base;
      const changePercent = base !== 0 ? (change / base) * 100 : 0;

      delta[key] = { base, scenario, change, change_percent: Math.round(changePercent * 100) / 100 };
    }

    return delta;
  }

  private calculateSignificance(
    baseResults: SimulationResults,
    scenarioResults: SimulationResults,
    confidenceLevel: number,
  ): Record<string, { p_value: number; significant: boolean }> {
    const significance: Record<string, { p_value: number; significant: boolean }> = {};

    for (const key of Object.keys(baseResults.kpis || {})) {
      const base = baseResults.kpis[key];
      const scenario = scenarioResults.kpis[key];
      if (!scenario) continue;
      const replicationsBase = Math.max(1, baseResults.summary.replicationsCompleted || 1);
      const replicationsScenario = Math.max(1, scenarioResults.summary.replicationsCompleted || 1);
      const standardError = Math.sqrt(
        (base.stdDev ** 2) / replicationsBase + (scenario.stdDev ** 2) / replicationsScenario,
      );
      const difference = Math.abs(base.mean - scenario.mean);
      const pValue = standardError === 0
        ? 1
        : Math.max(0, Math.min(1, 2 * (1 - this.normalCdf(difference / standardError))));
      significance[key] = {
        p_value: Math.round(pValue * 10000) / 10000,
        significant: pValue < (1 - confidenceLevel),
      };
    }

    return significance;
  }

  private normalCdf(value: number): number {
    const x = Math.abs(value);
    const t = 1 / (1 + 0.2316419 * x);
    const density = 0.3989422804014327 * Math.exp(-0.5 * x * x);
    const tail = density * t * (
      0.319381530 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429)))
    );
    return value >= 0 ? 1 - tail : tail;
  }

  private generateRecommendations(
    baseResults: SimulationResults,
    comparisonResults: Array<any>,
  ): WhatIfRecommendation[] {
    const recommendations: WhatIfRecommendation[] = [];

    for (const comp of comparisonResults) {
      for (const [kpi, delta] of Object.entries(comp.delta)) {
        const d = delta as { change: number; change_percent: number };

        if (kpi.includes('cost') && d.change < 0) {
          recommendations.push({
            type: 'cost_reduction',
            priority: Math.abs(d.change_percent) > 10 ? 'high' : 'medium',
            description: `${comp.scenario_name} reduces ${kpi} by ${Math.abs(d.change_percent).toFixed(1)}%`,
            expected_impact: { [kpi]: d.change },
            implementation_effort: 'medium',
            affected_nodes: [],
            affected_edges: [],
            prerequisites: [],
          });
        }

        if (kpi.includes('service') && d.change > 0) {
          recommendations.push({
            type: 'service_improvement',
            priority: d.change_percent > 5 ? 'high' : 'medium',
            description: `${comp.scenario_name} improves ${kpi} by ${d.change_percent.toFixed(1)}%`,
            expected_impact: { [kpi]: d.change },
            implementation_effort: 'medium',
            affected_nodes: [],
            affected_edges: [],
            prerequisites: [],
          });
        }

        if (kpi.includes('carbon') && d.change < 0) {
          recommendations.push({
            type: 'sustainability',
            priority: Math.abs(d.change_percent) > 10 ? 'high' : 'medium',
            description: `${comp.scenario_name} reduces carbon footprint by ${Math.abs(d.change_percent).toFixed(1)}%`,
            expected_impact: { [kpi]: d.change },
            implementation_effort: 'high',
            affected_nodes: [],
            affected_edges: [],
            prerequisites: [],
          });
        }
      }
    }

    return recommendations.sort((a, b) => {
      const priorityOrder = { critical: 4, high: 3, medium: 2, low: 1 };
      return priorityOrder[b.priority] - priorityOrder[a.priority];
    });
  }

  private async runSensitivityAnalysis(
    baseScenario: SimulationScenario,
    kpis: string[],
    organizationId: string,
  ): Promise<SensitivityAnalysis> {
    // Identify key parameters that could be varied
    const parameters = [
      { parameter: 'supplier_lead_time', base_value: 7, range: { min: 3, max: 21 } },
      { parameter: 'demand_variability', base_value: 0.2, range: { min: 0.1, max: 0.5 } },
      { parameter: 'transport_cost', base_value: 1.0, range: { min: 0.5, max: 2.0 } },
      { parameter: 'inventory_holding_cost', base_value: 0.25, range: { min: 0.1, max: 0.5 } },
      { parameter: 'service_level_target', base_value: 0.95, range: { min: 0.85, max: 0.99 } },
      { parameter: 'supplier_reliability', base_value: 0.95, range: { min: 0.8, max: 0.99 } },
    ];

    const network = this.requireNetwork(organizationId, baseScenario.base_network);
    const baseMetrics = this.calculateNetworkMetrics(network);
    const elasticityByParameter: Record<string, Record<string, number>> = {
      supplier_lead_time: { avg_lead_time: 0.8, total_cost: 0.3, service_level: -0.2 },
      demand_variability: { total_cost: 0.4, service_level: -0.3, inventory_turns: -0.5 },
      transport_cost: { total_cost: 0.9, avg_lead_time: 0.1 },
      inventory_holding_cost: { total_cost: 0.3, inventory_turns: -0.4 },
      service_level_target: { service_level: 0.6, total_cost: 0.3 },
      supplier_reliability: { service_level: 0.8, resilience_score: 0.7 },
    };
    const results = parameters.map(param => {
      const impactOnKpis: Record<string, { min: number; max: number; elasticity: number }> = {};

      for (const kpi of kpis) {
        const elasticity = elasticityByParameter[param.parameter]?.[kpi] || 0;
        const baseValue = baseMetrics[kpi] ?? 0;
        const parameterBase = Math.abs(param.base_value) || 1;
        const minImpact = Math.max(0, baseValue * (1 + elasticity * (param.range.min - param.base_value) / parameterBase));
        const maxImpact = Math.max(0, baseValue * (1 + elasticity * (param.range.max - param.base_value) / parameterBase));

        impactOnKpis[kpi] = {
          min: Math.min(minImpact, maxImpact),
          max: Math.max(minImpact, maxImpact),
          elasticity: Math.round(elasticity * 100) / 100,
        };
      }

      return {
        parameter: param.parameter,
        base_value: param.base_value,
        range: param.range,
        impact_on_kpis: impactOnKpis,
      };
    });

    const criticalParameters = results
      .filter(p => Object.values(p.impact_on_kpis).some(i => Math.abs(i.elasticity) > 0.5))
      .map(p => p.parameter);

    return { parameters: results, critical_parameters: criticalParameters };
  }

  private generateSimulationResults(network: SupplyChainNetwork, kpis: string[]): SimulationResults {
    const metrics = this.calculateNetworkMetrics(network);
    const results: SimulationResults = {
      summary: {
        duration: 0,
        replicationsCompleted: 1,
        status: 'completed',
      },
      kpis: {},
    };

    for (const kpi of kpis) {
      const value = Number(metrics[kpi] || 0);
      results.kpis[kpi] = {
        mean: value,
        stdDev: 0,
        min: value,
        max: value,
        percentiles: { p50: value, p95: value },
      };
    }

    return results;
  }

  // ============================================================
  // Network Optimization
  // ============================================================

  async optimizeNetwork(
    organizationId: string,
    request: NetworkOptimizationRequest,
  ): Promise<NetworkOptimizationResult> {
    await this.entitlementsService.assertFeatureAccess(
      organizationId,
      'supply_chain.network_design',
      1,
    );

    const baseNetwork = this.requireNetwork(organizationId, request.network_id);

    const optimizedNetwork = this.applyOptimization(baseNetwork, request);
    const kpis = this.calculateNetworkMetrics(optimizedNetwork);
    const objectiveValues: Record<NetworkOptimizationRequest['objective'], number> = {
      minimize_cost: kpis.total_cost,
      minimize_time: kpis.avg_lead_time,
      maximize_service: -kpis.service_level,
      minimize_carbon: kpis.carbon_footprint,
      maximize_resilience: -kpis.resilience_score,
      multi_objective: kpis.total_cost - kpis.service_level - kpis.resilience_score * 100,
    };
    const changedEdges = optimizedNetwork.edges.filter((edge) => {
      const base = baseNetwork.edges.find((item) => item.id === edge.id);
      return base && (edge.mode !== base.mode || edge.cost_per_unit !== base.cost_per_unit);
    });
    const changedWarehouses = optimizedNetwork.nodes.filter((node) => {
      const base = baseNetwork.nodes.find((item) => item.id === node.id);
      return base && node.capacity.storage !== base.capacity.storage;
    });

    return {
      status: 'feasible',
      objective_value: objectiveValues[request.objective],
      decision_values: {
        warehouse_capacity_changes: changedWarehouses.map((node) => ({ id: node.id, storage: node.capacity.storage })),
        transport_mode_changes: changedEdges.map((edge) => ({ id: edge.id, mode: edge.mode })),
      },
      kpis,
      solution_network: optimizedNetwork,
      solver_stats: {
        iterations: 1,
        solve_time_seconds: 0,
        gap: 0,
        nodes_explored: 0,
      },
      sensitivity: await this.runOptimizationSensitivity(baseNetwork),
      implementation_plan: this.generateImplementationPlan(optimizedNetwork, baseNetwork),
    };
  }

  private applyOptimization(
    baseNetwork: SupplyChainNetwork,
    request: NetworkOptimizationRequest,
  ): SupplyChainNetwork {
    const network = JSON.parse(JSON.stringify(baseNetwork)) as SupplyChainNetwork;
    const objective = request.objective;

    for (const node of network.nodes) {
      if (node.type === 'warehouse' && ['maximize_service', 'maximize_resilience', 'multi_objective'].includes(objective)) {
        node.capacity.storage *= 1.1;
        node.inventory_policy.safety_stock *= 1.1;
      }
    }

    for (const edge of network.edges) {
      if ((objective === 'minimize_cost' || objective === 'minimize_carbon' || objective === 'multi_objective') &&
          edge.mode === 'truck' && edge.distance_km >= 500) {
        edge.mode = 'rail';
        edge.cost_per_unit *= 0.6;
        edge.carbon_intensity *= 0.2;
        edge.lead_time.avg *= 1.2;
        edge.lead_time.max *= 1.2;
      } else if ((objective === 'minimize_time' || objective === 'maximize_service') &&
          edge.lead_time.avg > 2 && edge.reliability >= 0.8) {
        edge.mode = 'air';
        edge.cost_per_unit *= 2;
        edge.carbon_intensity = this.getCarbonIntensity('air');
        edge.lead_time.min *= 0.6;
        edge.lead_time.avg *= 0.6;
        edge.lead_time.max *= 0.7;
      }
      if (objective === 'maximize_resilience') {
        edge.reliability = Math.min(1, edge.reliability * 1.05);
      }
    }

    return network;
  }

  private async runOptimizationSensitivity(
    network: SupplyChainNetwork,
  ): Promise<SensitivityAnalysis> {
    const metrics = this.calculateNetworkMetrics(network);
    const parameters = [
      { parameter: 'demand_growth_rate', base_value: 0.05, range: { min: -0.1, max: 0.2 } },
      { parameter: 'fuel_price', base_value: 1, range: { min: 0.5, max: 2 } },
    ];
    const elasticities: Record<string, Record<string, number>> = {
      demand_growth_rate: { total_cost: 0.8, service_level: -0.3, avg_lead_time: 0.2 },
      fuel_price: { total_cost: 0.9, carbon_footprint: 0.1 },
    };
    const results = parameters.map((parameter) => {
      const impact_on_kpis: SensitivityAnalysis['parameters'][number]['impact_on_kpis'] = {};
      for (const [kpi, elasticity] of Object.entries(elasticities[parameter.parameter])) {
        const base = metrics[kpi] || 0;
        const denominator = Math.abs(parameter.base_value) || 1;
        const min = Math.max(0, base * (1 + elasticity * (parameter.range.min - parameter.base_value) / denominator));
        const max = Math.max(0, base * (1 + elasticity * (parameter.range.max - parameter.base_value) / denominator));
        impact_on_kpis[kpi] = { min: Math.min(min, max), max: Math.max(min, max), elasticity };
      }
      return { ...parameter, impact_on_kpis };
    });
    const critical_parameters = results
      .filter((parameter) => Object.values(parameter.impact_on_kpis).some((impact) => Math.abs(impact.elasticity) >= 0.5))
      .map((parameter) => parameter.parameter);
    return { parameters: results, critical_parameters };
  }

  private generateImplementationPlan(
    optimizedNetwork: SupplyChainNetwork,
    baseNetwork: SupplyChainNetwork,
  ): ImplementationStep[] {
    const steps: ImplementationStep[] = [];
    let step = 1;

    // Compare networks and generate steps
    for (const optNode of optimizedNetwork.nodes) {
      const baseNode = baseNetwork.nodes.find(n => n.id === optNode.id);
      if (!baseNode) continue;

      if (optNode.capacity.storage !== baseNode.capacity.storage) {
        steps.push({
          step: step++,
          action: `Expand ${optNode.name} storage capacity`,
          target: optNode.id,
          from_value: baseNode.capacity.storage,
          to_value: optNode.capacity.storage,
          estimated_cost: (optNode.capacity.storage - baseNode.capacity.storage) * 100,
          estimated_time_days: 90,
          dependencies: [],
          risk_level: 'medium',
        });
      }
    }

    for (const optEdge of optimizedNetwork.edges) {
      const baseEdge = baseNetwork.edges.find(e => e.id === optEdge.id);
      if (!baseEdge) continue;

      if (optEdge.mode !== baseEdge.mode) {
        steps.push({
          step: step++,
          action: `Shift transport mode from ${baseEdge.mode} to ${optEdge.mode}`,
          target: optEdge.id,
          from_value: baseEdge.mode,
          to_value: optEdge.mode,
          estimated_cost: 50000,
          estimated_time_days: 30,
          dependencies: [],
          risk_level: 'low',
        });
      }
    }

    return steps;
  }

  // ============================================================
  // Disruption Simulation & Resilience
  // ============================================================

  async simulateDisruption(
    organizationId: string,
    request: DisruptionSimulationRequest,
  ): Promise<DisruptionSimulationResult> {
    await this.entitlementsService.assertFeatureAccess(
      organizationId,
      'supply_chain.risk_management',
      1,
    );

    const baseNetwork = this.requireNetwork(organizationId, request.network_id);
    if (
      !Number.isFinite(request.disruption.severity) ||
      request.disruption.severity < 0 ||
      request.disruption.severity > 1
    ) {
      throw new BadRequestException('Disruption severity must be between 0 and 1');
    }
    if (!Array.isArray(request.response_strategies)) {
      throw new BadRequestException('Response strategies must be an array');
    }

    // Run baseline simulation
    const baselineKPIs = await this.runBaselineSimulation(baseNetwork);

    // Apply disruption and simulate
    const disruptedNetwork = this.applyDisruption(baseNetwork, request.disruption);
    const disruptionKPIs = await this.runSimulationOnNetwork(disruptedNetwork);

    // Test response strategies
    const strategyResults = [];
    for (const strategy of request.response_strategies) {
      const strategyNetwork = this.applyStrategy(disruptedNetwork, strategy);
      const strategyKPIs = await this.runSimulationOnNetwork(strategyNetwork);
      const cost = this.calculateStrategyCost(strategy);
      const recoveryTime = this.estimateRecoveryTime(strategy);

      strategyResults.push({
        strategy_id: strategy.id,
        strategy_name: strategy.name,
        kpis: strategyKPIs,
        cost,
        recovery_time_days: recoveryTime,
        service_level_impact: ((strategyKPIs.service_level || 0) - (disruptionKPIs.service_level || 0)) / (baselineKPIs.service_level || 1) * 100,
      });
    }

    // Find optimal strategy
    const optimalStrategy = strategyResults.reduce((best, current) => {
      const bestScore = (best.kpis.service_level || 0) - best.cost * 0.001;
      const currentScore = (current.kpis.service_level || 0) - current.cost * 0.001;
      return currentScore > bestScore ? current : best;
    }, strategyResults[0]);

    // Calculate resilience score
    const resilienceScore = this.calculateResilienceScore(baselineKPIs, disruptionKPIs, strategyResults);

    return {
      baseline_kpis: baselineKPIs,
      disruption_kpis: disruptionKPIs,
      strategy_results: strategyResults,
      optimal_strategy: optimalStrategy?.strategy_id || '',
      resilience_score: resilienceScore,
      recommendations: this.generateResilienceRecommendations(disruptionKPIs, strategyResults),
    };
  }

  private applyDisruption(network: SupplyChainNetwork, disruption: any): SupplyChainNetwork {
    const disrupted = JSON.parse(JSON.stringify(network));
    const severity = Math.max(0, Math.min(1, Number(disruption.severity) || 0));
    const selectedNode = disrupted.nodes.find((node) => node.id === disruption.target_id);
    const selectedEdge = disrupted.edges.find((edge) => edge.id === disruption.target_id);

    switch (disruption.type) {
      case 'node_failure':
        if (!selectedNode) throw new NotFoundException(`Node ${disruption.target_id} not found`);
        selectedNode.capacity.throughput *= (1 - severity);
        selectedNode.reliability *= (1 - severity);
        break;
      case 'edge_failure':
        if (!selectedEdge) throw new NotFoundException(`Edge ${disruption.target_id} not found`);
        selectedEdge.capacity *= (1 - severity);
        selectedEdge.reliability *= (1 - severity);
        break;
      case 'demand_spike':
        for (const edge of disrupted.edges.filter((item) =>
          selectedNode ? item.target_id === selectedNode.id : disrupted.nodes.some(
            (node) => node.id === item.target_id && (node.type === 'customer' || node.type === 'retailer'),
          ),
        )) edge.capacity *= 1 + severity;
        break;
      case 'supply_shortage':
        for (const node of disrupted.nodes.filter((item) =>
          selectedNode ? item.id === selectedNode.id : item.type === 'supplier',
        )) {
          node.capacity.throughput *= 1 - severity;
          node.reliability *= 1 - severity * 0.5;
        }
        break;
      case 'lead_time_increase':
        for (const edge of disrupted.edges.filter((item) => !selectedEdge || item.id === selectedEdge.id)) {
          edge.lead_time.min *= 1 + severity;
          edge.lead_time.avg *= 1 + severity;
          edge.lead_time.max *= 1 + severity;
        }
        break;
      case 'cost_increase':
        for (const edge of disrupted.edges.filter((item) => !selectedEdge || item.id === selectedEdge.id)) {
          edge.cost_per_unit *= 1 + severity;
        }
        break;
      case 'quality_issue':
        if (selectedNode) selectedNode.reliability *= 1 - severity;
        else if (selectedEdge) selectedEdge.reliability *= 1 - severity;
        else throw new NotFoundException(`Disruption target ${disruption.target_id} not found`);
        break;
      case 'regulatory_change':
        for (const edge of disrupted.edges.filter((item) => !selectedEdge || item.id === selectedEdge.id)) {
          edge.lead_time.avg *= 1 + severity;
          edge.lead_time.max *= 1 + severity;
          edge.cost_per_unit *= 1 + severity * 0.5;
          edge.constraints.push({ type: 'regulatory', value: severity, severity: 'hard' });
        }
        break;
    }

    return disrupted;
  }

  private applyStrategy(network: SupplyChainNetwork, strategy: ResponseStrategy): SupplyChainNetwork {
    const result = JSON.parse(JSON.stringify(network));

    for (const action of strategy.actions) {
      const node = result.nodes.find((item) => item.id === action.target_id);
      const edge = result.edges.find((item) => item.id === action.target_id);
      const effectiveness = Math.max(0, Math.min(1, Number(strategy.effectiveness) || 0));
      switch (action.type) {
        case 'reroute':
          if (edge) {
            const mode = action.parameters.mode;
            if (mode) edge.mode = this.transportMode(String(mode));
            edge.lead_time.avg *= 1 - effectiveness * 0.2;
            edge.lead_time.max *= 1 - effectiveness * 0.1;
          }
          break;
        case 'expedite':
          for (const target of result.edges.filter((item) => !action.target_id || item.id === action.target_id)) {
            target.lead_time.min = Math.max(0, target.lead_time.min * (1 - effectiveness * 0.5));
            target.lead_time.avg = Math.max(0, target.lead_time.avg * (1 - effectiveness * 0.5));
            target.lead_time.max = Math.max(0, target.lead_time.max * (1 - effectiveness * 0.5));
            target.cost_per_unit *= 1 + effectiveness * 0.25;
          }
          break;
        case 'substitute':
          if (node?.type === 'supplier') {
            const replacementId = String(action.parameters.replacement_id || action.parameters.supplier_id || '');
            const replacement = result.nodes.find((item) => item.id === replacementId && item.type === 'supplier')
              || result.nodes.find((item) => item.type === 'supplier' && item.id !== node.id && item.reliability >= node.reliability);
            if (replacement) {
              for (const connected of result.edges.filter((item) => item.source_id === node.id)) {
                connected.source_id = replacement.id;
              }
            }
          }
          break;
        case 'increase_inventory':
          if (node) {
            const amount = Math.max(0, Number(action.parameters.quantity) || node.inventory_policy.safety_stock * effectiveness);
            node.inventory_policy.safety_stock += amount;
            const productId = String(action.parameters.product_id || 'default');
            node.current_inventory[productId] = (node.current_inventory[productId] || 0) + amount;
          }
          break;
        case 'activate_backup':
          if (node) {
            node.reliability = Math.max(node.reliability, Number(action.parameters.reliability) || 0.9);
            node.capacity.throughput = Math.max(node.capacity.throughput, Number(action.parameters.throughput) || 0);
          }
          if (edge) {
            edge.reliability = Math.max(edge.reliability, Number(action.parameters.reliability) || 0.9);
            edge.capacity = Math.max(edge.capacity, Number(action.parameters.capacity) || 0);
          }
          break;
        case 'demand_shaping':
          for (const target of result.edges.filter((item) =>
            (!action.target_id || item.target_id === action.target_id) &&
            result.nodes.some((customer) => customer.id === item.target_id && customer.type === 'customer'),
          )) {
            const reduction = Math.max(0, Math.min(1, Number(action.parameters.reduction) || effectiveness * 0.2));
            target.capacity *= 1 - reduction;
          }
          break;
        case 'production_shift':
          if (node?.type === 'manufacturer') {
            const multiplier = Math.max(1, Number(action.parameters.capacity_multiplier) || 1 + effectiveness * 0.25);
            node.capacity.throughput *= multiplier;
          }
          break;
      }
    }

    return result;
  }

  private async runBaselineSimulation(network: SupplyChainNetwork): Promise<Record<string, number>> {
    return this.calculateNetworkMetrics(network);
  }

  private async runSimulationOnNetwork(network: SupplyChainNetwork): Promise<Record<string, number>> {
    return this.calculateNetworkMetrics(network);
  }

  private calculateNetworkMetrics(network: SupplyChainNetwork): Record<string, number> {
    const nodes = network.nodes || [];
    const edges = network.edges || [];
    const nodeReliability = nodes.length
      ? nodes.reduce((sum, node) => sum + Math.max(0, Math.min(1, Number(node.reliability) || 0)), 0) / nodes.length
      : 0;
    const edgeReliability = edges.length
      ? edges.reduce((sum, edge) => sum + Math.max(0, Math.min(1, Number(edge.reliability) || 0)), 0) / edges.length
      : nodeReliability;
    const serviceLevel = (nodeReliability * 0.65 + edgeReliability * 0.35) * 100;
    const totalCost = nodes.reduce((sum, node) => sum + Number(node.costs.fixed || 0), 0)
      + edges.reduce((sum, edge) => sum + Math.max(0, Number(edge.capacity) || 0) * Math.max(0, Number(edge.cost_per_unit) || 0), 0);
    const weightedLeadTime = edges.reduce(
      (sum, edge) => sum + Math.max(0, Number(edge.capacity) || 0) * Math.max(0, Number(edge.lead_time.avg) || 0),
      0,
    );
    const totalFlow = edges.reduce((sum, edge) => sum + Math.max(0, Number(edge.capacity) || 0), 0);
    const avgLeadTime = totalFlow > 0 ? weightedLeadTime / totalFlow : 0;
    const carbonFootprint = edges.reduce(
      (sum, edge) => sum + Math.max(0, Number(edge.capacity) || 0)
        * Math.max(0, Number(edge.distance_km) || 0)
        * Math.max(0, Number(edge.carbon_intensity) || 0),
      0,
    );
    const inventory = nodes.reduce((sum, node) => sum + Object.values(node.current_inventory || {}).reduce(
      (nodeSum, quantity) => nodeSum + Math.max(0, Number(quantity) || 0),
      0,
    ), 0);
    const degrees = new Map(nodes.map((node) => [node.id, 0]));
    for (const edge of edges) {
      degrees.set(edge.source_id, (degrees.get(edge.source_id) || 0) + 1);
      degrees.set(edge.target_id, (degrees.get(edge.target_id) || 0) + 1);
    }
    const redundancy = nodes.length
      ? [...degrees.values()].filter((degree) => degree > 1).length / nodes.length
      : 0;
    return {
      total_cost: totalCost,
      avg_lead_time: avgLeadTime,
      service_level: serviceLevel,
      inventory_turns: inventory > 0 ? totalFlow / inventory : 0,
      carbon_footprint: carbonFootprint,
      resilience_score: Math.max(0, Math.min(1, nodeReliability * (0.5 + redundancy * 0.5))),
    };
  }

  private calculateStrategyCost(strategy: ResponseStrategy): number {
    return Object.values(strategy.cost_model || {}).reduce(
      (sum, value) => sum + (Number.isFinite(value) ? Math.max(0, value) : 0),
      0,
    );
  }

  private estimateRecoveryTime(strategy: ResponseStrategy): number {
    return strategy.implementation_time_days + (strategy.actions.length * 2);
  }

  private calculateResilienceScore(
    baseline: Record<string, number>,
    disruption: Record<string, number>,
    strategies: any[],
  ): number {
    const serviceLevelDrop = baseline.service_level > 0
      ? (baseline.service_level - disruption.service_level) / baseline.service_level
      : 0;
    const bestRecovery = strategies.length ? Math.max(...strategies.map(s => s.service_level_impact)) / 100 : 0;
    return Math.max(0, Math.min(1, 1 - serviceLevelDrop * 0.5 + bestRecovery * 0.1));
  }

  private generateResilienceRecommendations(
    disruptionKPIs: Record<string, number>,
    strategyResults: any[],
  ): string[] {
    const recommendations: string[] = [];

    if (disruptionKPIs.service_level < 90) {
      recommendations.push('Implement multi-sourcing strategy for critical suppliers');
      recommendations.push('Increase safety stock at strategic locations');
      recommendations.push('Develop contingency transportation contracts');
    }

    if (disruptionKPIs.avg_lead_time > 14) {
      recommendations.push('Pre-position inventory at regional distribution centers');
      recommendations.push('Negotiate expedited shipping agreements');
    }

    const bestStrategy = strategyResults.reduce((best, curr) =>
      (curr.kpis.service_level || 0) - curr.cost * 0.001 > (best.kpis.service_level || 0) - best.cost * 0.001 ? curr : best,
      strategyResults[0],
    );

    if (bestStrategy) recommendations.push(`Recommended response: ${bestStrategy.strategy_name}`);

    return recommendations;
  }

  // ============================================================
  // Real-time Monitoring & Alerts
  // ============================================================

  async getNetworkHealth(organizationId: string, networkId: string): Promise<{
    overall_health: 'healthy' | 'degraded' | 'critical';
    node_health: Array<{ node_id: string; status: string; issues: string[] }>;
    edge_health: Array<{ edge_id: string; status: string; issues: string[] }>;
    kpis: Record<string, { value: number; target: number; status: 'good' | 'warning' | 'critical' }>;
    alerts: Array<{ id: string; severity: 'info' | 'warning' | 'critical'; message: string; timestamp: Date }>;
  }> {
    const network = this.requireNetwork(organizationId, networkId);
    const node_health = network.nodes.map((node) => {
      const issues = node.risk_factors.map((risk) => risk.description);
      if (node.reliability < 0.8) issues.push(`Reliability is below target (${(node.reliability * 100).toFixed(1)}%)`);
      const status = node.reliability < 0.5 ? 'critical' : node.reliability < 0.8 || issues.length ? 'degraded' : 'operational';
      return { node_id: node.id, status, issues };
    });
    const edge_health = network.edges.map((edge) => {
      const issues: string[] = [];
      if (edge.reliability < 0.8) issues.push(`Reliability is below target (${(edge.reliability * 100).toFixed(1)}%)`);
      if (edge.capacity <= 0) issues.push('Capacity is unavailable');
      const status = edge.reliability < 0.5 || edge.capacity <= 0
        ? 'critical'
        : edge.reliability < 0.8 || issues.length
          ? 'degraded'
          : 'operational';
      return { edge_id: edge.id, status, issues };
    });
    const metrics = this.calculateNetworkMetrics(network);
    const criticalCount = [...node_health, ...edge_health].filter((item) => item.status === 'critical').length;
    const degradedCount = [...node_health, ...edge_health].filter((item) => item.status === 'degraded').length;
    const statusFor = (value: number, target: number, lowerIsBetter = false): 'good' | 'warning' | 'critical' => {
      const good = lowerIsBetter ? value <= target : value >= target;
      const critical = lowerIsBetter ? value > target * 1.5 : value < target * 0.8;
      return good ? 'good' : critical ? 'critical' : 'warning';
    };
    const alerts = [
      ...node_health.filter((item) => item.status !== 'operational').map((item) => ({
        id: `node_${item.node_id}`,
        severity: item.status === 'critical' ? 'critical' as const : 'warning' as const,
        message: `Node ${item.node_id}: ${item.issues.join(', ')}`,
        timestamp: new Date(),
      })),
      ...edge_health.filter((item) => item.status !== 'operational').map((item) => ({
        id: `edge_${item.edge_id}`,
        severity: item.status === 'critical' ? 'critical' as const : 'warning' as const,
        message: `Edge ${item.edge_id}: ${item.issues.join(', ')}`,
        timestamp: new Date(),
      })),
    ];

    return {
      overall_health: criticalCount > 0 || network.nodes.length === 0
        ? 'critical'
        : degradedCount > 0
          ? 'degraded'
          : 'healthy',
      node_health,
      edge_health,
      kpis: {
        service_level: { value: metrics.service_level, target: 95, status: statusFor(metrics.service_level, 95) },
        avg_lead_time: { value: metrics.avg_lead_time, target: 7, status: statusFor(metrics.avg_lead_time, 7, true) },
        inventory_turns: { value: metrics.inventory_turns, target: 12, status: statusFor(metrics.inventory_turns, 12) },
        carbon_footprint: { value: metrics.carbon_footprint, target: 100000, status: statusFor(metrics.carbon_footprint, 100000, true) },
        resilience_score: { value: metrics.resilience_score, target: 0.8, status: statusFor(metrics.resilience_score, 0.8) },
      },
      alerts,
    };
  }

  // ============================================================
  // Network Management
  // ============================================================

  getNetwork(networkId: string, organizationId: string): SupplyChainNetwork | undefined {
    const network = this.networks.get(networkId);
    return network?.organizationId === organizationId ? network : undefined;
  }

  listNetworks(organizationId: string): Array<{ id: string; metadata: SupplyChainNetwork['metadata']; node_count: number; edge_count: number }> {
    return Array.from(this.networks.entries())
      .filter(([, network]) => network.organizationId === organizationId)
      .map(([id, network]) => ({
      id,
      metadata: network.metadata,
      node_count: network.nodes.length,
      edge_count: network.edges.length,
      }));
  }

  async updateNetwork(
    networkId: string,
    organizationId: string,
    updates: Partial<SupplyChainNetwork>,
  ): Promise<SupplyChainNetwork> {
    const network = this.requireNetwork(organizationId, networkId);
    if (updates.nodes !== undefined && !Array.isArray(updates.nodes)) {
      throw new BadRequestException('Network nodes must be an array');
    }
    if (updates.edges !== undefined && !Array.isArray(updates.edges)) {
      throw new BadRequestException('Network edges must be an array');
    }
    const updated: SupplyChainNetwork = {
      ...network,
      nodes: updates.nodes ?? network.nodes,
      edges: updates.edges ?? network.edges,
      metadata: { ...network.metadata, ...(updates.metadata || {}) },
    };
    await this.persistNetwork(updated);
    this.networks.set(networkId, updated);

    this.eventEmitter.emit('supply_chain.network_updated', { networkId });

    return updated;
  }

  async deleteNetwork(networkId: string, organizationId: string): Promise<void> {
    const network = this.requireNetwork(organizationId, networkId);
    if (network.digitalTwinId) {
      const twin = await this.twinRepo.findOne({
        where: { id: network.digitalTwinId, organization_id: organizationId },
      });
      if (twin) {
        twin.status = DigitalTwinStatus.ARCHIVED;
        twin.metadata = { ...twin.metadata, deletedAt: new Date().toISOString() };
        await this.twinRepo.save(twin);
      }
    }
    this.networks.delete(networkId);
    this.eventEmitter.emit('supply_chain.network_deleted', { networkId, organizationId });
  }

  private requireNetwork(organizationId: string, networkId: string): SupplyChainNetwork {
    const network = this.networks.get(networkId);
    if (!network || network.organizationId !== organizationId) {
      throw new NotFoundException(`Network ${networkId} not found`);
    }
    return network;
  }

  async createScenario(
    organizationId: string,
    userId: string,
    scenario: SimulationScenario,
  ): Promise<Scenario> {
    const network = this.requireNetwork(organizationId, scenario.base_network);
    if (!network.digitalTwinId) throw new NotFoundException('Digital twin for network not found');
    if (!scenario.name?.trim()) throw new BadRequestException('Scenario name is required');
    if (!Number.isFinite(scenario.time_horizon_days) || scenario.time_horizon_days <= 0) {
      throw new BadRequestException('Scenario time horizon must be greater than zero');
    }
    if (!Array.isArray(scenario.modifications)) throw new BadRequestException('Scenario modifications must be an array');
    const entity = this.scenarioRepo.create({
      scenario_code: `SC-${randomBytes(5).toString('hex').toUpperCase()}`,
      name: scenario.name,
      description: scenario.description || '',
      twin_id: network.digitalTwinId,
      status: ScenarioStatus.DRAFT,
      base_parameters: {
        time_horizon_days: scenario.time_horizon_days,
        replications: scenario.replications,
        warmup_period_days: scenario.warmup_period_days,
        random_seed: scenario.random_seed,
      },
      modified_parameters: { modifications: scenario.modifications },
      created_by_id: userId,
      organization_id: organizationId,
      metadata: { networkId: network.id, scenarioId: scenario.id || null },
    });
    return this.scenarioRepo.save(entity);
  }

  async getScenario(organizationId: string, scenarioId: string): Promise<Scenario> {
    const scenario = await this.scenarioRepo.findOne({ where: { id: scenarioId, organization_id: organizationId } });
    if (!scenario) throw new NotFoundException('Scenario not found');
    return scenario;
  }

  async listScenarios(organizationId: string, networkId?: string): Promise<Scenario[]> {
    if (!networkId) {
      return this.scenarioRepo.find({ where: { organization_id: organizationId }, order: { created_at: 'DESC' } });
    }
    const network = this.requireNetwork(organizationId, networkId);
    if (!network.digitalTwinId) return [];
    return this.scenarioRepo.find({
      where: { organization_id: organizationId, twin_id: network.digitalTwinId },
      order: { created_at: 'DESC' },
    });
  }

  async runNetworkSimulation(
    organizationId: string,
    userId: string,
    networkId: string,
    type: SimulationType,
    parameters: SimulationParameters,
    configuration?: SimulationConfiguration,
  ): Promise<DigitalTwinSimulationEntity> {
    const network = this.requireNetwork(organizationId, networkId);
    if (!network.digitalTwinId) throw new NotFoundException('Digital twin for network not found');
    const simulation = await this.digitalTwinService.createSimulation({
      organizationId,
      digitalTwinId: network.digitalTwinId,
      name: `Supply chain simulation ${new Date().toISOString()}`,
      description: `Simulation for network ${network.id}`,
      type,
      parameters,
      configuration,
      createdBy: userId,
    });
    return this.digitalTwinService.runSimulation(organizationId, network.digitalTwinId, simulation.id, userId);
  }

  async getNetworkSimulation(organizationId: string, simulationId: string): Promise<DigitalTwinSimulationEntity> {
    const simulation = await this.simulationRepo.findOne({
      where: { id: simulationId },
      relations: ['digitalTwin'],
    });
    if (!simulation || simulation.digitalTwin?.organization_id !== organizationId) {
      throw new NotFoundException('Simulation not found');
    }
    return simulation;
  }

  private async persistNetwork(network: SupplyChainNetwork): Promise<void> {
    if (!network.digitalTwinId) return;
    const twin = await this.twinRepo.findOne({
      where: { id: network.digitalTwinId, organization_id: network.organizationId },
    });
    if (!twin) throw new NotFoundException('Digital twin for network not found');
    twin.topology = {
      ...(twin.topology || {}),
      network_id: network.id,
      nodes: network.nodes,
      edges: network.edges,
    };
    twin.metadata = {
      ...twin.metadata,
      node_count: network.nodes.length,
      edge_count: network.edges.length,
      version: network.metadata.version,
    };
    await this.twinRepo.save(twin);
  }
}
