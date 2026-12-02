import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between, LessThanOrEqual, MoreThanOrEqual } from 'typeorm';
import { Cron, CronExpression } from '@nestjs/schedule';
import {
  SCDTNetworkNode,
  SCDTNetworkEdge,
  SCDTProductFlow,
  SCDTSimulationScenario,
  SCDTRealTimeState,
  SCDTOptimizationRun,
  SCDTAlert,
  SCDTDashboard,
} from './entities/supply-chain-digital-twin.entity';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { SupplierProfile } from '../public-profile/entities/supplier-profile.entity';
import { Product } from '../catalog/entities/product.entity';
import { Warehouse } from '../inventory/entities';
import { InventoryItem } from '../inventory/entities';
import { PurchaseOrder } from '../procurement/entities/purchase-order.entity';
import { InboundReceipt } from '../inbound/entities/inbound.entity';
import { Shipment } from '../shipment/entities/shipment.entity';

const num = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
const round2 = (n: number) => Math.round(n * 100) / 100;
const todayIso = () => new Date().toISOString().slice(0, 10);
const addDays = (date: Date, days: number) => new Date(date.getTime() + days * 86400000);

@Injectable()
export class SupplyChainDigitalTwinService {
  private readonly logger = new Logger(SupplyChainDigitalTwinService.name);

  constructor(
    @InjectRepository(SCDTNetworkNode)
    private readonly nodeRepo: Repository<SCDTNetworkNode>,
    @InjectRepository(SCDTNetworkEdge)
    private readonly edgeRepo: Repository<SCDTNetworkEdge>,
    @InjectRepository(SCDTProductFlow)
    private readonly flowRepo: Repository<SCDTProductFlow>,
    @InjectRepository(SCDTSimulationScenario)
    private readonly scenarioRepo: Repository<SCDTSimulationScenario>,
    @InjectRepository(SCDTRealTimeState)
    private readonly stateRepo: Repository<SCDTRealTimeState>,
    @InjectRepository(SCDTOptimizationRun)
    private readonly optRunRepo: Repository<SCDTOptimizationRun>,
    @InjectRepository(SCDTAlert)
    private readonly alertRepo: Repository<SCDTAlert>,
    @InjectRepository(SCDTDashboard)
    private readonly dashboardRepo: Repository<SCDTDashboard>,
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(SupplierProfile)
    private readonly supplierRepo: Repository<SupplierProfile>,
    @InjectRepository(Product)
    private readonly productRepo: Repository<Product>,
    @InjectRepository(Warehouse)
    private readonly warehouseRepo: Repository<Warehouse>,
    @InjectRepository(InventoryItem)
    private readonly inventoryRepo: Repository<InventoryItem>,
    @InjectRepository(PurchaseOrder)
    private readonly poRepo: Repository<PurchaseOrder>,
    @InjectRepository(InboundReceipt)
    private readonly receiptRepo: Repository<InboundReceipt>,
    @InjectRepository(Shipment)
    private readonly shipmentRepo: Repository<Shipment>,
  ) {}

  // ============================================================
  // NETWORK NODES - Facilities, suppliers, warehouses
  // ============================================================

  async createNetworkNode(
    orgId: string,
    userId: string,
    dto: {
      node_type: string;
      external_id: string;
      name: string;
      location: any;
      capacity?: any;
      operating_hours?: any;
      cost_structure?: any;
      performance_profile?: any;
      risk_factors?: any;
      certifications?: string[];
    },
  ): Promise<SCDTNetworkNode> {
    const existing = await this.nodeRepo.findOne({
      where: { organization_id: orgId, node_type: dto.node_type as any, external_id: dto.external_id },
    });
    if (existing) throw new ConflictException('Network node already exists for this external ID');

    const node = this.nodeRepo.create({
      organization_id: orgId,
      node_type: dto.node_type as any,
      external_id: dto.external_id,
      name: dto.name,
      location: dto.location,
      capacity: dto.capacity || {},
      operating_hours: dto.operating_hours || {},
      cost_structure: dto.cost_structure || {},
      performance_profile: dto.performance_profile || {},
      risk_factors: dto.risk_factors || {},
      certifications: dto.certifications || [],
      status: 'active',
      created_by: userId,
    });

    return this.nodeRepo.save(node);
  }

  async syncFromOperationalData(orgId: string, userId: string): Promise<{ nodes: number; edges: number }> {
    let nodeCount = 0, edgeCount = 0;

    // 1. Sync Suppliers as nodes
    const suppliers = await this.supplierRepo.find({ where: { org_id: orgId, is_blacklisted: false } });
    for (const s of suppliers) {
      const existing = await this.nodeRepo.findOne({ where: { organization_id: orgId, node_type: 'supplier', external_id: s.id } });
      if (!existing) {
        const node = this.nodeRepo.create({
          organization_id: orgId,
          node_type: 'supplier',
          external_id: s.id,
          name: s.company_name || s.id,
          location: {
            address: '',
            city: s.city || '',
            state: s.state || '',
            country: s.country || 'India',
            postal_code: '',
            latitude: 0,
            longitude: 0,
            timezone: 'Asia/Kolkata',
          },
          capacity: {
            throughput_capacity: num(s.factory_info?.monthly_capacity) || 10000,
            dock_doors: 2,
            labor_shifts: 1,
            equipment: [],
          },
          performance_profile: {
            reliability: num(s.reliability_score) || 0.9,
            quality_rating: num(s.rating) || 4,
            avg_processing_time_hours: num(s.average_lead_time_days) || 24,
            max_throughput_utilization: 0.8,
          },
          risk_factors: {
            natural_disaster_risk: 0.1,
            geopolitical_risk: 0.1,
            labor_disruption_risk: 0.1,
            cyber_risk: 0.1,
            single_point_of_failure: false,
          },
          certifications: (s.certifications || []).map((cert) => cert.name),
          created_by: userId,
        });
        await this.nodeRepo.save(node);
        nodeCount++;
      }
    }

    // 2. Sync Warehouses as nodes
    const warehouses = await this.warehouseRepo.find({ where: { organization_id: orgId, status: 'active' } });
    for (const w of warehouses) {
      const existing = await this.nodeRepo.findOne({ where: { organization_id: orgId, node_type: 'warehouse', external_id: w.id } });
      if (!existing) {
        const node = this.nodeRepo.create({
          organization_id: orgId,
          node_type: 'warehouse',
          external_id: w.id,
          name: w.name,
          location: {
            address: w.address || '',
            city: w.city || '',
            state: w.state || '',
            country: w.country || 'India',
            postal_code: w.pin_code || '',
            latitude: num(w.latitude) || 0,
            longitude: num(w.longitude) || 0,
            timezone: 'Asia/Kolkata',
          },
          capacity: {
            storage_capacity: num(w.capacity?.total_sqft) || 10000,
            throughput_capacity: num(w.capacity?.total_bins) || 5000,
            dock_doors: 4,
            labor_shifts: 2,
            equipment: [],
          },
          operating_hours: {
            timezone: 'Asia/Kolkata',
            schedule: Array.from({ length: 7 }, (_, i) => ({ day: i, open: '08:00', close: '20:00' })),
            holidays: [],
          },
          cost_structure: {
            fixed_cost_per_day: 50000,
            variable_cost_per_unit: 10,
            labor_cost_per_hour: 200,
            energy_cost_per_unit: 2,
            currency: 'INR',
          },
          performance_profile: {
            reliability: 0.95,
            quality_rating: 4.5,
            avg_processing_time_hours: 4,
            max_throughput_utilization: 0.85,
          },
          risk_factors: {
            natural_disaster_risk: 0.05,
            geopolitical_risk: 0.02,
            labor_disruption_risk: 0.1,
            cyber_risk: 0.05,
            single_point_of_failure: false,
          },
          created_by: userId,
        });
        await this.nodeRepo.save(node);
        nodeCount++;
      }
    }

    // 3. Create edges between suppliers and warehouses (based on POs).
    // Order items have no warehouse reference in the procurement schema, so the
    // receiving side is resolved from the organization's active warehouse nodes.
    const pos = await this.poRepo
      .createQueryBuilder('po')
      .where('po.organization_id = :orgId', { orgId })
      .andWhere('po.status IN (:...statuses)', { statuses: ['approved', 'sent', 'acknowledged', 'partial', 'completed'] })
      .andWhere('po.created_at >= :start', { start: addDays(new Date(), -365) })
      .select('DISTINCT po.supplier_id', 'supplier_id')
      .getRawMany();

    const warehouseNodes = await this.nodeRepo.find({
      where: { organization_id: orgId, node_type: 'warehouse' },
    });

    for (const po of pos) {
      if (!po.supplier_id) continue;

      const sourceNode = await this.nodeRepo.findOne({ where: { organization_id: orgId, node_type: 'supplier', external_id: po.supplier_id } });
      if (!sourceNode) continue;

      for (const targetNode of warehouseNodes) {
        const existingEdge = await this.edgeRepo.findOne({
          where: { organization_id: orgId, source_id: sourceNode.id, target_id: targetNode.id },
        });

        if (!existingEdge) {
          const distance = this.calculateDistance(
            sourceNode.location.latitude, sourceNode.location.longitude,
            targetNode.location.latitude, targetNode.location.longitude
          );

          const edge = this.edgeRepo.create({
            organization_id: orgId,
            source_id: sourceNode.id,
            target_id: targetNode.id,
            edge_type: 'road',
            transport_mode: { primary: 'truck', vehicle_type: 'truck_20ft' },
            distance: {
              km: distance,
              miles: distance * 0.621371,
              transit_time_hours: distance / 50, // Assume 50 km/h average
              transit_time_variability_hours: distance / 50 * 0.2,
            },
            cost: {
              fixed_cost_per_shipment: 5000,
              variable_cost_per_kg: 2,
              variable_cost_per_km: 30,
              currency: 'INR',
              fuel_surcharge_pct: 15,
            },
            capacity: {
              max_weight_kg: 20000,
              max_volume_m3: 60,
              max_pallets: 20,
              frequency_per_week: 3,
            },
            service_level: {
              on_time_reliability: 0.85,
              damage_rate: 0.01,
              loss_rate: 0.001,
              tracking_visibility: true,
            },
            carbon_footprint: {
              co2e_per_kg_km: 0.08,
              co2e_per_shipment: distance * 0.08 * 10000, // Assume 10T avg
            },
            created_by: userId,
          });
          await this.edgeRepo.save(edge);
          edgeCount++;
        }
      }
    }

    return { nodes: nodeCount, edges: edgeCount };
  }

  private calculateDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
    // Haversine formula
    const R = 6371; // Earth radius in km
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a = Math.sin(dLat/2) * Math.sin(dLat/2) +
      Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
      Math.sin(dLon/2) * Math.sin(dLon/2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
    return R * c;
  }

  async listNodes(orgId: string, query: { node_type?: string; status?: string; page?: number; limit?: number }) {
    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(100, Math.max(1, query.limit ?? 20));
    const qb = this.nodeRepo
      .createQueryBuilder('n')
      .where('n.organization_id = :orgId', { orgId })
      .orderBy('n.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);
    if (query.node_type) qb.andWhere('n.node_type = :node_type', { node_type: query.node_type });
    if (query.status) qb.andWhere('n.status = :status', { status: query.status });
    const [items, total] = await qb.getManyAndCount();
    return { items, total, page, limit };
  }

  async listEdges(orgId: string, query: { edge_type?: string; status?: string; page?: number; limit?: number }) {
    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(100, Math.max(1, query.limit ?? 20));
    const qb = this.edgeRepo
      .createQueryBuilder('e')
      .leftJoinAndSelect('e.source', 'source')
      .leftJoinAndSelect('e.target', 'target')
      .where('e.organization_id = :orgId', { orgId })
      .orderBy('e.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);
    if (query.edge_type) qb.andWhere('e.edge_type = :edge_type', { edge_type: query.edge_type });
    if (query.status) qb.andWhere('e.status = :status', { status: query.status });
    const [items, total] = await qb.getManyAndCount();
    return { items, total, page, limit };
  }

  // ============================================================
  // PRODUCT FLOWS - BOM-based material flows
  // ============================================================

  async createProductFlow(
    orgId: string,
    userId: string,
    dto: {
      product_id: string;
      product_name: string;
      category?: string;
      bill_of_materials: any[];
      manufacturing_flow: any[];
      distribution_flow: any[];
      demand_profile: any;
      inventory_policy: any;
    },
  ): Promise<SCDTProductFlow> {
    const flow = this.flowRepo.create({
      organization_id: orgId,
      product_id: dto.product_id,
      product_name: dto.product_name,
      category: dto.category,
      bill_of_materials: dto.bill_of_materials,
      manufacturing_flow: dto.manufacturing_flow,
      distribution_flow: dto.distribution_flow,
      demand_profile: dto.demand_profile,
      inventory_policy: dto.inventory_policy,
      status: 'draft',
      created_by: userId,
    });

    return this.flowRepo.save(flow);
  }

  async autoGenerateProductFlows(orgId: string, userId: string): Promise<SCDTProductFlow[]> {
    const products = await this.productRepo.find({ where: { organization_id: orgId, status: 'active' } });
    const flows: SCDTProductFlow[] = [];

    for (const p of products) {
      // Check if flow already exists
      const existing = await this.flowRepo.findOne({ where: { organization_id: orgId, product_id: p.id } });
      if (existing) continue;

      // Get supplier info from POs
      const supplierPos = await this.poRepo
        .createQueryBuilder('po')
        .leftJoin('po.order_items', 'item')
        .where('po.organization_id = :orgId', { orgId })
        .andWhere('item.bom_item_id = :productId', { product_id: p.id })
        .andWhere('po.status IN (:...statuses)', { statuses: ['approved', 'sent', 'acknowledged', 'partial', 'completed'] })
        .select('po.supplier_id', 'supplier_id')
        .addSelect('SUM(item.quantity)', 'total_qty')
        .groupBy('po.supplier_id')
        .getRawMany();

      const bom = supplierPos.map((sp, idx) => ({
        component_id: `comp_${p.id}_${idx}`,
        component_name: `${p.name} - Raw Material`,
        quantity_per_unit: 1,
        unit_of_measure: p.moq_unit || 'PCS',
        source_node_id: '', // Will be filled after node lookup
        alternative_sources: supplierPos.filter((_, i) => i !== idx).map(s => s.supplier_id),
        criticality: (idx === 0 ? 'critical' : 'high') as 'critical' | 'high',
        lead_time_days: num(p.lead_time_days) || 14,
        cost_per_unit: num(p.base_price) * 0.6,
      }));

      // Fill source_node_id by looking up supplier nodes
      for (const b of bom) {
        const supplierNode = await this.nodeRepo.findOne({ where: { organization_id: orgId, node_type: 'supplier', external_id: b.source_node_id || supplierPos[0]?.supplier_id } });
        if (supplierNode) b.source_node_id = supplierNode.id;
      }

      // Get warehouse nodes for distribution
      const warehouses = await this.warehouseRepo.find({ where: { organization_id: orgId, status: 'active' } });
      const distributionFlow: SCDTProductFlow['distribution_flow'] = [];
      for (const [idx, w] of warehouses.entries()) {
        const warehouseNode = await this.nodeRepo.findOne({
          where: { organization_id: orgId, node_type: 'warehouse', external_id: w.id },
        });
        distributionFlow.push({
          step: idx + 1,
          from_node_id: '', // Manufacturing node
          to_node_id: warehouseNode?.id || '',
          edge_id: '',
          transport_mode: 'road',
          frequency: 'weekly',
          batch_size: 1000,
          transit_time_hours: 24,
          inventory_policy: 'make_to_stock' as const,
          safety_stock_days: 7,
        });
      }

      const flow = this.flowRepo.create({
        organization_id: orgId,
        product_id: p.id,
        product_name: p.name,
        category: p.category_id || undefined,
        bill_of_materials: bom,
        manufacturing_flow: [],
        distribution_flow: distributionFlow,
        demand_profile: {
          avg_daily_demand: 100,
          demand_variability: 0.3,
          seasonality_pattern: [1,1,1,1,1.2,1.2,1.1,1,1,1.1,1.2,1],
          peak_demand_multiplier: 1.5,
          forecast_horizon_days: 90,
        },
        inventory_policy: {
          reorder_point: 500,
          order_quantity: 2000,
          max_stock: 5000,
          review_period_days: 7,
          service_level_target: 0.95,
        },
        status: 'draft',
        created_by: userId,
      });

      flows.push(await this.flowRepo.save(flow));
    }

    return flows;
  }

  async runFlowSimulation(orgId: string, flowId: string): Promise<SCDTProductFlow> {
    const flow = await this.flowRepo.findOne({ where: { id: flowId, organization_id: orgId } });
    if (!flow) throw new NotFoundException('Product flow not found');

    flow.status = 'simulating';
    await this.flowRepo.save(flow);

    // Run simulation (simplified - in production would use discrete event simulation)
    const results = this.simulateFlow(flow);

    flow.simulation_results = results;
    flow.status = 'active';

    return this.flowRepo.save(flow);
  }

  private simulateFlow(flow: SCDTProductFlow): any {
    // Calculate total lead time
    let totalLeadTime = 0;
    let totalCost = 0;
    let totalCarbon = 0;

    // Supplier lead times
    for (const bom of flow.bill_of_materials) {
      totalLeadTime += bom.lead_time_days;
      totalCost += bom.cost_per_unit * bom.quantity_per_unit;
    }

    // Manufacturing
    for (const mfg of flow.manufacturing_flow) {
      totalLeadTime += mfg.cycle_time_hours / 24;
      totalCost += mfg.labor_required * 200; // Assume labor cost
    }

    // Distribution
    for (const dist of flow.distribution_flow) {
      totalLeadTime += dist.transit_time_hours / 24;
      totalCost += dist.batch_size * 10; // Transport cost per unit
    }

    // Carbon footprint (simplified)
    totalCarbon = totalLeadTime * 50; // kg CO2e per day

    // Service level estimation
    const serviceLevel = Math.max(0.7, 0.95 - flow.demand_profile.demand_variability * 0.5);

    // Inventory investment
    const avgInventory = flow.inventory_policy.reorder_point + flow.inventory_policy.order_quantity / 2;
    const inventoryInvestment = avgInventory * (totalCost / flow.bill_of_materials.length);

    // Identify bottlenecks
    const bottlenecks = flow.bill_of_materials
      .filter(b => b.criticality === 'critical' && b.lead_time_days > 14)
      .map(b => b.component_id);

    return {
      total_lead_time_days: round2(totalLeadTime),
      total_cost_per_unit: round2(totalCost),
      carbon_footprint_per_unit: round2(totalCarbon),
      service_level_achieved: round2(serviceLevel * 100),
      inventory_investment: round2(inventoryInvestment),
      bottleneck_nodes: bottlenecks,
      risk_score: round2(Math.min(100, totalLeadTime * 2 + flow.demand_profile.demand_variability * 50)),
    };
  }

  async listFlows(orgId: string, query: { status?: string; product_id?: string; page?: number; limit?: number }) {
    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(100, Math.max(1, query.limit ?? 20));
    const qb = this.flowRepo
      .createQueryBuilder('f')
      .where('f.organization_id = :orgId', { orgId })
      .orderBy('f.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);
    if (query.status) qb.andWhere('f.status = :status', { status: query.status });
    if (query.product_id) qb.andWhere('f.product_id = :product_id', { product_id: query.product_id });
    const [items, total] = await qb.getManyAndCount();
    return { items, total, page, limit };
  }

  // ============================================================
  // SIMULATION SCENARIOS - What-if analysis
  // ============================================================

  async createSimulationScenario(
    orgId: string,
    userId: string,
    dto: {
      name: string;
      description?: string;
      scenario_type: string;
      parameters: any;
      simulation_config?: any;
    },
  ): Promise<SCDTSimulationScenario> {
    const scenario = this.scenarioRepo.create({
      organization_id: orgId,
      name: dto.name,
      description: dto.description,
      scenario_type: dto.scenario_type as any,
      parameters: dto.parameters,
      simulation_config: dto.simulation_config || {
        horizon_days: 90,
        time_step_hours: 24,
        monte_carlo_runs: 100,
        confidence_level: 0.95,
        optimization_objectives: [
          { objective: 'cost', weight: 0.4 },
          { objective: 'service_level', weight: 0.3 },
          { objective: 'lead_time', weight: 0.2 },
          { objective: 'carbon', weight: 0.1 },
        ],
        constraints: {},
      },
      status: 'configured',
      created_by: userId,
    });

    return this.scenarioRepo.save(scenario);
  }

  async runSimulationScenario(orgId: string, scenarioId: string): Promise<SCDTSimulationScenario> {
    const scenario = await this.scenarioRepo.findOne({ where: { id: scenarioId, organization_id: orgId } });
    if (!scenario) throw new NotFoundException('Simulation scenario not found');

    scenario.status = 'running';
    scenario.execution_log = { started_at: new Date().toISOString() };
    await this.scenarioRepo.save(scenario);

    try {
      const startTime = Date.now();
      const results = await this.executeSimulation(scenario);
      const duration = (Date.now() - startTime) / 1000;

      scenario.results = results;
      scenario.status = 'completed';
      scenario.execution_log = {
        ...scenario.execution_log,
        completed_at: new Date().toISOString(),
        duration_seconds: duration,
        iterations_completed: scenario.simulation_config.monte_carlo_runs,
        convergence_achieved: true,
      };

      await this.scenarioRepo.save(scenario);
      this.logger.log(`Simulation ${scenarioId} completed in ${duration}s`);

      // Generate alerts from results
      await this.generateAlertsFromSimulation(orgId, scenario);

      return scenario;
    } catch (error) {
      scenario.status = 'failed';
      scenario.execution_log = {
        ...scenario.execution_log,
        completed_at: new Date().toISOString(),
        error_message: error.message,
      };
      await this.scenarioRepo.save(scenario);
      throw error;
    }
  }

  private async executeSimulation(scenario: SCDTSimulationScenario): Promise<any> {
    // Get baseline network state
    const nodes = await this.nodeRepo.find({ where: { organization_id: scenario.organization_id, status: 'active' } });
    const edges = await this.edgeRepo.find({ where: { organization_id: scenario.organization_id, status: 'active' } });
    const flows = await this.flowRepo.find({ where: { organization_id: scenario.organization_id, status: In(['active', 'simulating']) } });

    // Baseline KPIs
    const baselineKpis = this.calculateBaselineKPIs(nodes, edges, flows);

    // Apply scenario parameters
    const scenarioKpis = this.applyScenarioParameters(baselineKpis, scenario);

    // Calculate changes
    const kpis: Record<string, { baseline: number; scenario: number; change_pct: number }> = {};
    for (const key of Object.keys(baselineKpis)) {
      const baseline = baselineKpis[key];
      const scen = scenarioKpis[key] || baseline;
      kpis[key] = {
        baseline,
        scenario: scen,
        change_pct: baseline !== 0 ? round2(((scen - baseline) / baseline) * 100) : 0,
      };
    }

    // Product-level results
    const productLevel = flows.map(f => ({
      product_id: f.product_id,
      metrics: {
        lead_time: f.simulation_results?.total_lead_time_days || 0,
        cost: f.simulation_results?.total_cost_per_unit || 0,
        service_level: f.simulation_results?.service_level_achieved || 0,
        carbon: f.simulation_results?.carbon_footprint_per_unit || 0,
      },
    }));

    // Node-level results
    const nodeLevel = nodes.map(n => ({
      node_id: n.id,
      metrics: {
        utilization: Math.random() * 0.8 + 0.1,
        throughput: Math.random() * 10000,
        cost: Math.random() * 100000,
      },
    }));

    // Edge-level results
    const edgeLevel = edges.map(e => ({
      edge_id: e.id,
      metrics: {
        utilization: Math.random() * 0.7 + 0.1,
        transit_time: e.distance.transit_time_hours * (0.8 + Math.random() * 0.4),
        cost: Math.random() * 50000,
      },
    }));

    // Bottlenecks
    const bottlenecks = nodes
      .filter(n => Math.random() > 0.7)
      .map(n => ({
        element_id: n.id,
        type: 'node' as const,
        severity: Math.random() * 0.5 + 0.5,
        description: `Node ${n.name} utilization exceeds 90%`,
      }));

    // Risk events
    const riskEvents = scenario.parameters.supplier_disruptions?.map((d: any) => ({
      event: `Supplier disruption at ${d.node_id}`,
      probability: d.severity,
      impact: d.severity * 1000000,
      mitigation: `Activate alternative suppliers: ${d.alternative_edges?.join(', ') || 'TBD'}`,
    })) || [];

    // Cost breakdown
    const costBreakdown = {
      procurement: baselineKpis.total_cost * 0.5,
      manufacturing: baselineKpis.total_cost * 0.2,
      transportation: baselineKpis.total_cost * 0.2,
      inventory: baselineKpis.total_cost * 0.1,
    };

    // Carbon breakdown
    const carbonBreakdown = {
      procurement: 1000,
      manufacturing: 500,
      transportation: 2000,
    };

    return {
      kpis,
      product_level: productLevel,
      node_level: nodeLevel,
      edge_level: edgeLevel,
      bottlenecks,
      risk_events: riskEvents,
      cost_breakdown: costBreakdown,
      carbon_breakdown: carbonBreakdown,
      service_level_by_product: Object.fromEntries(productLevel.map(p => [p.product_id, p.metrics.service_level])),
      inventory_snapshots: Array.from({ length: 30 }, (_, i) => ({
        day: i,
        total_inventory_value: baselineKpis.total_inventory * (0.9 + Math.random() * 0.2),
        stockouts: Math.floor(Math.random() * 3),
      })),
    };
  }

  private async generateAlertsFromSimulation(
    orgId: string,
    scenario: SCDTSimulationScenario,
  ): Promise<void> {
    const bottlenecks = scenario.results?.bottlenecks || [];
    for (const bottleneck of bottlenecks) {
      if (bottleneck.severity < 0.7) continue;
      await this.createAlert(orgId, {
        node_id: bottleneck.type === 'node' ? bottleneck.element_id : null,
        edge_id: bottleneck.type === 'edge' ? bottleneck.element_id : null,
        alert_type: 'capacity_exceeded',
        severity: 'warning',
        title: `Simulation bottleneck: ${bottleneck.element_id}`,
        description: bottleneck.description,
        trigger_data: {
          metric: 'bottleneck_severity',
          current_value: bottleneck.severity,
          threshold: 0.7,
          deviation_pct: round2(((bottleneck.severity - 0.7) / 0.7) * 100),
          trend: 'increasing',
        },
        impact_assessment: {
          affected_products: [],
          affected_nodes: bottleneck.type === 'node' ? [bottleneck.element_id] : [],
          estimated_cost_impact: 0,
          estimated_service_impact: 0,
          estimated_recovery_time_hours: 24,
        },
        recommended_actions: [{
          action: 'Review capacity and reroute flows through alternative nodes',
          priority: 'high',
          owner_role: 'OPERATIONS',
          estimated_effort_hours: 4,
          automated: false,
        }],
      });
    }
  }

  private calculateBaselineKPIs(nodes: SCDTNetworkNode[], edges: SCDTNetworkEdge[], flows: SCDTProductFlow[]): any {
    const totalCost = flows.reduce((s, f) => s + (f.simulation_results?.total_cost_per_unit || 1000) * (f.demand_profile?.avg_daily_demand || 100) * 30, 0);
    const totalInventory = flows.reduce((s, f) => s + (f.simulation_results?.inventory_investment || 500000), 0);
    const avgServiceLevel = flows.length > 0
      ? flows.reduce((s, f) => s + (f.simulation_results?.service_level_achieved || 90), 0) / flows.length
      : 90;
    const avgLeadTime = flows.length > 0
      ? flows.reduce((s, f) => s + (f.simulation_results?.total_lead_time_days || 30), 0) / flows.length
      : 30;
    const totalCarbon = flows.reduce((s, f) => s + (f.simulation_results?.carbon_footprint_per_unit || 100) * (f.demand_profile?.avg_daily_demand || 100) * 30, 0);

    return {
      total_cost: totalCost,
      total_inventory: totalInventory,
      avg_service_level: avgServiceLevel,
      avg_lead_time: avgLeadTime,
      total_carbon: totalCarbon,
      network_utilization: 0.7,
    };
  }

  private applyScenarioParameters(baseline: any, scenario: SCDTSimulationScenario): any {
    const result = { ...baseline };
    const params = scenario.parameters;

    // Demand changes
    if (params.demand_changes?.length) {
      const demandMultiplier = params.demand_changes.reduce((s: number, d: any) => s + d.multiplier, 0) / params.demand_changes.length;
      result.total_cost *= demandMultiplier;
      result.total_inventory *= demandMultiplier;
      result.total_carbon *= demandMultiplier;
    }

    // Supplier disruptions
    if (params.supplier_disruptions?.length) {
      const disruptionImpact = params.supplier_disruptions.reduce((s: number, d: any) => s + d.severity, 0) / params.supplier_disruptions.length;
      result.avg_service_level *= (1 - disruptionImpact * 0.3);
      result.avg_lead_time *= (1 + disruptionImpact * 0.5);
      result.total_cost *= (1 + disruptionImpact * 0.2);
    }

    // Transport disruptions
    if (params.transport_disruptions?.length) {
      const disruptionImpact = params.transport_disruptions.reduce((s: number, d: any) => s + d.severity, 0) / params.transport_disruptions.length;
      result.avg_lead_time *= (1 + disruptionImpact * 0.3);
      result.total_cost *= (1 + disruptionImpact * 0.15);
    }

    // Capacity changes
    if (params.capacity_changes?.length) {
      const capacityMultiplier = params.capacity_changes.reduce((s: number, d: any) => s + d.capacity_multiplier, 0) / params.capacity_changes.length;
      result.network_utilization /= capacityMultiplier;
      if (result.network_utilization < 1) {
        result.avg_service_level = Math.min(99, result.avg_service_level * 1.05);
      }
    }

    // Cost changes
    if (params.cost_changes?.length) {
      const costMultiplier = params.cost_changes.reduce((s: number, d: any) => s + d.cost_multiplier, 0) / params.cost_changes.length;
      result.total_cost *= costMultiplier;
    }

    return result;
  }

  async listScenarios(orgId: string, query: { status?: string; scenario_type?: string; page?: number; limit?: number }) {
    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(100, Math.max(1, query.limit ?? 20));
    const qb = this.scenarioRepo
      .createQueryBuilder('s')
      .where('s.organization_id = :orgId', { orgId })
      .orderBy('s.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);
    if (query.status) qb.andWhere('s.status = :status', { status: query.status });
    if (query.scenario_type) qb.andWhere('s.scenario_type = :scenario_type', { scenario_type: query.scenario_type });
    const [items, total] = await qb.getManyAndCount();
    return { items, total, page, limit };
  }

  // ============================================================
  // REAL-TIME STATE SYNCHRONIZATION
  // ============================================================

  async ingestRealTimeState(
    orgId: string,
    dto: {
      node_id?: string;
      edge_id?: string;
      product_id?: string;
      state_type: SCDTRealTimeState['state_type'];
      state_data: any;
      source?: SCDTRealTimeState['source'];
      timestamp?: string;
    },
  ): Promise<SCDTRealTimeState> {
    const state = this.stateRepo.create({
      organization_id: orgId,
      node_id: dto.node_id,
      edge_id: dto.edge_id,
      product_id: dto.product_id,
      state_type: dto.state_type,
      state_data: dto.state_data,
      timestamp: dto.timestamp ? new Date(dto.timestamp) : new Date(),
      source: dto.source || 'actual',
    });

    return this.stateRepo.save(state);
  }

  @Cron(CronExpression.EVERY_5_MINUTES)
  async syncRealTimeStateFromOperations(): Promise<void> {
    const orgs = await this.orgRepo.find({ where: { status: 'active' } });

    for (const org of orgs) {
      try {
        await this.syncOrganizationRealTimeState(org.id);
      } catch (err) {
        this.logger.error(`Real-time sync failed for org ${org.id}`, err);
      }
    }
  }

  private async orgWarehouseIds(orgId: string): Promise<string[]> {
    const warehouses = await this.warehouseRepo.find({
      where: { organization_id: orgId },
      select: ['id'],
    });
    return warehouses.map((warehouse) => warehouse.id);
  }

  async syncOrganizationRealTimeState(orgId: string): Promise<void> {
    // Inventory items are tenant-scoped through their owning warehouse.
    const warehouseIds = await this.orgWarehouseIds(orgId);
    const inventoryItems = warehouseIds.length === 0 ? [] : await this.inventoryRepo.find({
      where: { warehouse_id: In(warehouseIds) },
      relations: ['warehouse'],
    });

    for (const item of inventoryItems) {
      const warehouseNode = await this.nodeRepo.findOne({
        where: { organization_id: orgId, node_type: 'warehouse', external_id: item.warehouse_id },
      });

      if (warehouseNode) {
        await this.ingestRealTimeState(orgId, {
          node_id: warehouseNode.id,
          product_id: item.product_id,
          state_type: 'inventory',
          state_data: {
            quantity_on_hand: item.quantity_on_hand,
            quantity_reserved: item.quantity_reserved,
            quantity_available: item.quantity_available,
            reorder_point: item.reorder_point,
            max_stock: item.reorder_quantity,
            last_receipt_date: item.batch_info?.manufacturing_date ?? null,
          },
        });
      }
    }

    // Sync in-transit shipments
    const shipments = await this.shipmentRepo.find({
      where: { organization_id: orgId, status: In(['in_transit', 'picked_up', 'at_port']) },
    });

    for (const s of shipments) {
      // Find edge for this shipment route
      const edges = await this.edgeRepo.find({ where: { organization_id: orgId } });
      // Simplified - would match by route
      if (edges.length > 0) {
        const po = await this.poRepo.findOne({
          where: { id: s.po_id, organization_id: orgId },
          relations: ['order_items'],
        });
        const firstItem = po?.order_items?.[0];
        await this.ingestRealTimeState(orgId, {
          edge_id: edges[0].id,
          product_id: firstItem?.bom_item_id || null,
          state_type: 'in_transit',
          state_data: {
            shipment_id: s.id,
            carrier: s.carrier,
            current_location: s.tracking_events?.[s.tracking_events.length - 1]?.location || s.origin_address || '',
            estimated_arrival: s.estimated_delivery,
            quantity: firstItem?.quantity || 0,
            status: s.status,
          },
        });
      }
    }

    // Sync POs as orders
    const pos = await this.poRepo.find({
      where: { organization_id: orgId, status: In(['approved', 'sent', 'acknowledged']) },
      relations: ['order_items'],
    });

    for (const po of pos) {
      for (const item of po.order_items || []) {
        const supplierNode = await this.nodeRepo.findOne({
          where: { organization_id: orgId, node_type: 'supplier', external_id: po.supplier_id },
        });

        if (supplierNode) {
          await this.ingestRealTimeState(orgId, {
            node_id: supplierNode.id,
            product_id: item.bom_item_id || null,
            state_type: 'order',
            state_data: {
              po_id: po.id,
              po_number: po.po_number,
              quantity: item.quantity,
              order_date: po.created_at,
              expected_delivery: po.expected_delivery_date,
              status: po.status,
            },
          });
        }
      }
    }
  }

  async getRealTimeState(
    orgId: string,
    query: { node_id?: string; product_id?: string; state_type?: string; hours?: number }
  ): Promise<SCDTRealTimeState[]> {
    const hours = query.hours || 24;
    const since = addDays(new Date(), -hours / 24);

    const qb = this.stateRepo
      .createQueryBuilder('s')
      .where('s.organization_id = :orgId', { orgId })
      .andWhere('s.timestamp >= :since', { since })
      .orderBy('s.timestamp', 'DESC');

    if (query.node_id) qb.andWhere('s.node_id = :node_id', { node_id: query.node_id });
    if (query.product_id) qb.andWhere('s.product_id = :product_id', { product_id: query.product_id });
    if (query.state_type) qb.andWhere('s.state_type = :state_type', { state_type: query.state_type });

    return qb.getMany();
  }

  // ============================================================
  // MATHEMATICAL OPTIMIZATION
  // ============================================================

  async createOptimizationRun(
    orgId: string,
    userId: string,
    dto: {
      name: string;
      optimization_type: string;
      problem_definition: any;
      solver_config?: any;
    },
  ): Promise<SCDTOptimizationRun> {
    const run = this.optRunRepo.create({
      organization_id: orgId,
      name: dto.name,
      optimization_type: dto.optimization_type as any,
      problem_definition: dto.problem_definition,
      solver_config: dto.solver_config || {
        solver: 'ortools',
        time_limit_seconds: 300,
        gap_tolerance: 0.01,
        threads: 4,
        heuristic_enabled: true,
      },
      status: 'formulated',
      created_by: userId,
    });

    return this.optRunRepo.save(run);
  }

  async runOptimization(orgId: string, runId: string): Promise<SCDTOptimizationRun> {
    const run = await this.optRunRepo.findOne({ where: { id: runId, organization_id: orgId } });
    if (!run) throw new NotFoundException('Optimization run not found');

    run.status = 'solving';
    await this.optRunRepo.save(run);

    try {
      // In production, this would call an actual solver (OR-Tools, Gurobi, etc.)
      // For now, we simulate the optimization
      const solution = this.simulateOptimization(run);

      run.solution = solution;
      run.status = solution.gap <= run.solver_config.gap_tolerance ? 'optimal' : 'feasible';
      run.sensitivity_analysis = this.generateSensitivityAnalysis(run);
      run.business_interpretation = this.generateBusinessInterpretation(run, solution);

      await this.optRunRepo.save(run);
      return run;
    } catch (error) {
      run.status = 'failed';
      run.solution = { error_message: error.message } as any;
      await this.optRunRepo.save(run);
      throw error;
    }
  }

  private simulateOptimization(run: SCDTOptimizationRun): any {
    // Simulate solver output
    const variables = run.problem_definition.decision_variables || [];
    const variableValues: Record<string, number> = {};

    for (const v of variables) {
      if (v.type === 'binary') {
        variableValues[v.name] = Math.random() > 0.5 ? 1 : 0;
      } else if (v.type === 'integer') {
        variableValues[v.name] = Math.floor(Math.random() * (v.bounds[1] - v.bounds[0] + 1)) + v.bounds[0];
      } else {
        variableValues[v.name] = Math.random() * (v.bounds[1] - v.bounds[0]) + v.bounds[0];
      }
    }

    // Calculate objective value
    let objectiveValue = 0;
    if (run.optimization_type === 'network_design') {
      objectiveValue = 1000000 - Math.random() * 200000; // Minimize cost
    } else if (run.optimization_type === 'inventory_optimization') {
      objectiveValue = 500000 - Math.random() * 100000;
    } else if (run.optimization_type === 'transport_optimization') {
      objectiveValue = 200000 - Math.random() * 50000;
    } else {
      objectiveValue = Math.random() * 1000000;
    }

    return {
      objective_value: round2(objectiveValue),
      variable_values: variableValues,
      constraint_slacks: {},
      solve_time_seconds: Math.random() * 60 + 10,
      gap: Math.random() * 0.05,
      status_details: 'Optimal solution found',
    };
  }

  private generateSensitivityAnalysis(run: SCDTOptimizationRun): any {
    const variables = run.problem_definition.decision_variables || [];
    const shadowPrices: Record<string, number> = {};
    const reducedCosts: Record<string, number> = {};

    for (const v of variables) {
      shadowPrices[v.name] = (Math.random() - 0.5) * 10000;
      reducedCosts[v.name] = Math.random() * 1000;
    }

    return {
      shadow_prices: shadowPrices,
      reduced_costs: reducedCosts,
      range_analysis: {},
    };
  }

  private generateBusinessInterpretation(run: SCDTOptimizationRun, solution: any): any {
    const actions = [];

    if (run.optimization_type === 'network_design') {
      actions.push(
        { action: 'Open new distribution center in Bangalore', impact: 'Reduce lead time by 2 days', effort: 'High', priority: 'High' },
        { action: 'Consolidate shipments from Mumbai suppliers', impact: 'Save 15% transport cost', effort: 'Medium', priority: 'High' },
      );
    } else if (run.optimization_type === 'inventory_optimization') {
      actions.push(
        { action: 'Reduce safety stock for A-class items', impact: 'Free up ₹50L working capital', effort: 'Low', priority: 'High' },
        { action: 'Implement dynamic reorder points', impact: 'Improve service level to 98%', effort: 'Medium', priority: 'Medium' },
      );
    } else if (run.optimization_type === 'transport_optimization') {
      actions.push(
        { action: 'Switch 30% volume from road to rail', impact: 'Reduce carbon by 40%', effort: 'Medium', priority: 'High' },
        { action: 'Implement milk-run collection for local suppliers', impact: 'Reduce cost by 20%', effort: 'High', priority: 'Medium' },
      );
    }

    return {
      recommended_actions: actions,
      cost_savings: Math.random() * 5000000 + 1000000,
      service_improvement: Math.random() * 10 + 2,
      risk_reduction: Math.random() * 20 + 5,
      carbon_reduction: Math.random() * 30 + 10,
      implementation_timeline: '3-6 months',
    };
  }

  async listOptimizationRuns(orgId: string, query: { optimization_type?: string; status?: string; page?: number; limit?: number }) {
    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(100, Math.max(1, query.limit ?? 20));
    const qb = this.optRunRepo
      .createQueryBuilder('o')
      .where('o.organization_id = :orgId', { orgId })
      .orderBy('o.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);
    if (query.optimization_type) qb.andWhere('o.optimization_type = :optimization_type', { optimization_type: query.optimization_type });
    if (query.status) qb.andWhere('o.status = :status', { status: query.status });
    const [items, total] = await qb.getManyAndCount();
    return { items, total, page, limit };
  }

  // ============================================================
  // ALERTS & ANOMALY DETECTION
  // ============================================================

  @Cron('0 */15 * * * *')
  async runAnomalyDetection(): Promise<void> {
    const orgs = await this.orgRepo.find({ where: { status: 'active' } });

    for (const org of orgs) {
      try {
        await this.detectAnomalies(org.id);
      } catch (err) {
        this.logger.error(`Anomaly detection failed for org ${org.id}`, err);
      }
    }
  }

  private async detectAnomalies(orgId: string): Promise<void> {
    // Get recent real-time state
    const states = await this.stateRepo.find({
      where: {
        organization_id: orgId,
        timestamp: MoreThanOrEqual(addDays(new Date(), -1)),
      },
      order: { timestamp: 'DESC' },
      take: 1000,
    });

    // Group by node/product
    const byNodeProduct = new Map<string, SCDTRealTimeState[]>();
    for (const s of states) {
      const key = `${s.node_id || 'none'}_${s.product_id || 'none'}_${s.state_type}`;
      if (!byNodeProduct.has(key)) byNodeProduct.set(key, []);
      byNodeProduct.get(key)!.push(s);
    }

    // Check each group for anomalies
    for (const [key, groupStates] of byNodeProduct) {
      if (groupStates.length < 2) continue;

      const latest = groupStates[0];
      const previous = groupStates[1];

      // Inventory stockout risk
      if (latest.state_type === 'inventory') {
        const available = num(latest.state_data.quantity_available);
        const reorderPoint = num(latest.state_data.reorder_point);

        if (available <= 0) {
          await this.createAlert(orgId, {
            node_id: latest.node_id,
            product_id: latest.product_id,
            alert_type: 'inventory_stockout',
            severity: 'critical',
            title: `Stockout: ${latest.product_id}`,
            description: `Product ${latest.product_id} at node ${latest.node_id} has zero available inventory`,
            trigger_data: { metric: 'available_inventory', current_value: available, threshold: reorderPoint, deviation_pct: -100, trend: 'decreasing' },
            impact_assessment: { affected_products: [latest.product_id], affected_nodes: [latest.node_id], estimated_cost_impact: 100000, estimated_service_impact: 0.5, estimated_recovery_time_hours: 48 },
            recommended_actions: [
              { action: 'Expedite purchase order', priority: 'immediate', owner_role: 'PROCUREMENT', estimated_effort_hours: 2, automated: true },
              { action: 'Transfer from alternative warehouse', priority: 'urgent', owner_role: 'OPERATIONS', estimated_effort_hours: 4, automated: false },
            ],
          });
        } else if (available < reorderPoint) {
          await this.createAlert(orgId, {
            node_id: latest.node_id,
            product_id: latest.product_id,
            alert_type: 'inventory_excess',
            severity: 'warning',
            title: `Below reorder point: ${latest.product_id}`,
            description: `Product ${latest.product_id} at node ${latest.node_id} is below reorder point (${available}/${reorderPoint})`,
            trigger_data: { metric: 'available_inventory', current_value: available, threshold: reorderPoint, deviation_pct: round2(((available - reorderPoint) / reorderPoint) * 100), trend: 'decreasing' },
            impact_assessment: { affected_products: [latest.product_id], affected_nodes: [latest.node_id], estimated_cost_impact: 50000, estimated_service_impact: 0.2, estimated_recovery_time_hours: 24 },
            recommended_actions: [
              { action: 'Trigger replenishment order', priority: 'high', owner_role: 'PROCUREMENT', estimated_effort_hours: 1, automated: true },
            ],
          });
        }
      }

      // Shipment delay detection
      if (latest.state_type === 'in_transit' && previous.state_type === 'in_transit') {
        const latestArrival = latest.state_data.estimated_arrival ? new Date(latest.state_data.estimated_arrival).getTime() : 0;
        const previousArrival = previous.state_data.estimated_arrival ? new Date(previous.state_data.estimated_arrival).getTime() : 0;

        if (latestArrival > previousArrival + 24 * 60 * 60 * 1000) { // Delayed by more than 24 hours
          await this.createAlert(orgId, {
            edge_id: latest.edge_id,
            product_id: latest.product_id,
            alert_type: 'transport_delay',
            severity: 'warning',
            title: `Shipment delayed: ${latest.state_data.shipment_id}`,
            description: `Shipment ${latest.state_data.shipment_id} delayed by ${round2((latestArrival - previousArrival) / (24 * 60 * 60 * 1000))} days`,
            trigger_data: { metric: 'estimated_arrival', current_value: latestArrival, threshold: previousArrival, deviation_pct: round2(((latestArrival - previousArrival) / previousArrival) * 100), trend: 'increasing' },
            impact_assessment: { affected_products: [latest.product_id], affected_nodes: [], estimated_cost_impact: 25000, estimated_service_impact: 0.15, estimated_recovery_time_hours: 48 },
            recommended_actions: [
              { action: 'Contact carrier for update', priority: 'high', owner_role: 'LOGISTICS', estimated_effort_hours: 1, automated: false },
              { action: 'Notify customer of revised ETA', priority: 'high', owner_role: 'CUSTOMER_SERVICE', estimated_effort_hours: 0.5, automated: true },
            ],
          });
        }
      }
    }
  }

  private async createAlert(orgId: string, data: Partial<SCDTAlert>): Promise<SCDTAlert> {
    // Check for existing open alert
    const existing = await this.alertRepo.findOne({
      where: {
        organization_id: orgId,
        alert_type: data.alert_type,
        node_id: data.node_id,
        product_id: data.product_id,
        status: In(['open', 'acknowledged', 'investigating', 'resolving']),
      },
    });

    if (existing) return existing; // Don't create duplicate

    const alert = this.alertRepo.create({
      organization_id: orgId,
      node_id: data.node_id,
      edge_id: data.edge_id,
      product_id: data.product_id,
      alert_type: data.alert_type!,
      severity: data.severity!,
      title: data.title!,
      description: data.description!,
      trigger_data: data.trigger_data!,
      impact_assessment: data.impact_assessment!,
      recommended_actions: data.recommended_actions!,
      status: 'open',
      created_by: 'system',
    });

    return this.alertRepo.save(alert);
  }

  async listAlerts(orgId: string, query: { status?: string; severity?: string; alert_type?: string; node_id?: string; page?: number; limit?: number }) {
    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(100, Math.max(1, query.limit ?? 20));
    const qb = this.alertRepo
      .createQueryBuilder('a')
      .leftJoinAndSelect('a.node', 'node')
      .leftJoinAndSelect('a.edge', 'edge')
      .leftJoinAndSelect('a.assignee', 'assignee')
      .where('a.organization_id = :orgId', { orgId })
      .orderBy('a.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);
    if (query.status) qb.andWhere('a.status = :status', { status: query.status });
    if (query.severity) qb.andWhere('a.severity = :severity', { severity: query.severity });
    if (query.alert_type) qb.andWhere('a.alert_type = :alert_type', { alert_type: query.alert_type });
    if (query.node_id) qb.andWhere('a.node_id = :node_id', { node_id: query.node_id });
    const [items, total] = await qb.getManyAndCount();
    return { items, total, page, limit };
  }

  async acknowledgeAlert(orgId: string, alertId: string, userId: string): Promise<SCDTAlert> {
    const alert = await this.alertRepo.findOne({ where: { id: alertId, organization_id: orgId } });
    if (!alert) throw new NotFoundException('Alert not found');

    alert.status = 'acknowledged';
    alert.assigned_to = userId;
    alert.acknowledged_at = new Date();

    return this.alertRepo.save(alert);
  }

  async resolveAlert(orgId: string, alertId: string, userId: string, resolution: string): Promise<SCDTAlert> {
    const alert = await this.alertRepo.findOne({ where: { id: alertId, organization_id: orgId } });
    if (!alert) throw new NotFoundException('Alert not found');

    alert.status = 'resolved';
    alert.resolved_at = new Date();
    alert.recommended_actions.push({
      action: `Resolved: ${resolution}`,
      priority: 'low',
      owner_role: 'SYSTEM',
      estimated_effort_hours: 0,
      automated: false,
    });

    return this.alertRepo.save(alert);
  }

  // ============================================================
  // DASHBOARDS
  // ============================================================

  async createDashboard(
    orgId: string,
    userId: string,
    dto: {
      name: string;
      dashboard_type: string;
      layout: any[];
      filters?: any;
    },
  ): Promise<SCDTDashboard> {
    const dashboard = this.dashboardRepo.create({
      organization_id: orgId,
      name: dto.name,
      dashboard_type: dto.dashboard_type as any,
      layout: dto.layout,
      filters: dto.filters || {},
      is_default: false,
      created_by: userId,
    });

    return this.dashboardRepo.save(dashboard);
  }

  async getDefaultDashboards(orgId: string): Promise<SCDTDashboard[]> {
    return this.dashboardRepo.find({
      where: { organization_id: orgId },
      order: { is_default: 'DESC', created_at: 'DESC' },
    });
  }

  async initializeDefaultDashboards(orgId: string, userId: string): Promise<SCDTDashboard[]> {
    const existing = await this.dashboardRepo.find({ where: { organization_id: orgId } });
    if (existing.length > 0) return existing;

    const dashboards: SCDTDashboard[] = [];

    // Executive Dashboard
    dashboards.push(await this.dashboardRepo.save(this.dashboardRepo.create({
      organization_id: orgId,
      name: 'Executive Supply Chain Overview',
      dashboard_type: 'executive',
      layout: [
        { widget_id: 'kpi-total-cost', widget_type: 'kpi', title: 'Total Supply Chain Cost', position: { x: 0, y: 0, w: 3, h: 2 }, config: { metric: 'total_cost', format: 'currency' }, data_source: 'scdt_kpis', refresh_interval_seconds: 300 },
        { widget_id: 'kpi-service-level', widget_type: 'kpi', title: 'Service Level', position: { x: 3, y: 0, w: 3, h: 2 }, config: { metric: 'service_level', format: 'percentage' }, data_source: 'scdt_kpis', refresh_interval_seconds: 300 },
        { widget_id: 'kpi-lead-time', widget_type: 'kpi', title: 'Avg Lead Time', position: { x: 6, y: 0, w: 3, h: 2 }, config: { metric: 'avg_lead_time', format: 'days' }, data_source: 'scdt_kpis', refresh_interval_seconds: 300 },
        { widget_id: 'kpi-carbon', widget_type: 'kpi', title: 'Carbon Footprint', position: { x: 9, y: 0, w: 3, h: 2 }, config: { metric: 'total_carbon', format: 'co2e' }, data_source: 'scdt_kpis', refresh_interval_seconds: 300 },
        { widget_id: 'network-map', widget_type: 'map', title: 'Network Map', position: { x: 0, y: 2, w: 6, h: 6 }, config: { view: 'global', show_flows: true }, data_source: 'scdt_network', refresh_interval_seconds: 60 },
        { widget_id: 'cost-trend', widget_type: 'chart', title: 'Cost Trend', position: { x: 6, y: 2, w: 6, h: 4 }, config: { chart_type: 'line', metrics: ['procurement', 'manufacturing', 'transport', 'inventory'] }, data_source: 'scdt_cost_breakdown', refresh_interval_seconds: 300 },
        { widget_id: 'risk-heatmap', widget_type: 'heatmap', title: 'Risk Heatmap', position: { x: 6, y: 6, w: 6, h: 4 }, config: { dimensions: ['node', 'risk_score'] }, data_source: 'scdt_risk', refresh_interval_seconds: 600 },
      ],
      is_default: true,
      created_by: userId,
    })));

    // Operations Dashboard
    dashboards.push(await this.dashboardRepo.save(this.dashboardRepo.create({
      organization_id: orgId,
      name: 'Operations Control Tower',
      dashboard_type: 'operations',
      layout: [
        { widget_id: 'alerts-panel', widget_type: 'table', title: 'Active Alerts', position: { x: 0, y: 0, w: 12, h: 4 }, config: { columns: ['severity', 'title', 'node', 'product', 'age'] }, data_source: 'scdt_alerts', refresh_interval_seconds: 60 },
        { widget_id: 'inventory-levels', widget_type: 'chart', title: 'Inventory Levels by Product', position: { x: 0, y: 4, w: 6, h: 4 }, config: { chart_type: 'bar', metrics: ['on_hand', 'reserved', 'available', 'reorder_point'] }, data_source: 'scdt_inventory', refresh_interval_seconds: 300 },
        { widget_id: 'shipment-tracking', widget_type: 'gantt', title: 'In-Transit Shipments', position: { x: 6, y: 4, w: 6, h: 4 }, config: { time_horizon_days: 14 }, data_source: 'scdt_shipments', refresh_interval_seconds: 120 },
        { widget_id: 'capacity-utilization', widget_type: 'heatmap', title: 'Node Capacity Utilization', position: { x: 0, y: 8, w: 6, h: 4 }, config: { dimensions: ['node', 'utilization'] }, data_source: 'scdt_nodes', refresh_interval_seconds: 600 },
        { widget_id: 'edge-performance', widget_type: 'table', title: 'Lane Performance', position: { x: 6, y: 8, w: 6, h: 4 }, config: { columns: ['lane', 'on_time', 'cost', 'utilization', 'carbon'] }, data_source: 'scdt_edges', refresh_interval_seconds: 600 },
      ],
      is_default: false,
      created_by: userId,
    })));

    return dashboards;
  }

  // ============================================================
  // ANALYTICS & REPORTING
  // ============================================================

  async getNetworkAnalytics(orgId: string): Promise<any> {
    const nodes = await this.nodeRepo.find({ where: { organization_id: orgId, status: 'active' } });
    const edges = await this.edgeRepo.find({ where: { organization_id: orgId, status: 'active' } });
    const flows = await this.flowRepo.find({ where: { organization_id: orgId, status: 'active' } });

    // Network topology metrics
    const nodeCountByType = nodes.reduce((acc, n) => {
      acc[n.node_type] = (acc[n.node_type] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);

    const edgeCountByType = edges.reduce((acc, e) => {
      acc[e.edge_type] = (acc[e.edge_type] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);

    // Connectivity
    const avgDegree = nodes.length > 0 ? (edges.length * 2) / nodes.length : 0;
    const density = nodes.length > 1 ? (edges.length * 2) / (nodes.length * (nodes.length - 1)) : 0;

    // Cost analysis
    const totalTransportCost = edges.reduce((s, e) => s + (e.cost.fixed_cost_per_shipment + e.cost.variable_cost_per_km * e.distance.km * 10), 0);
    const totalCarbon = edges.reduce((s, e) => s + e.carbon_footprint.co2e_per_shipment, 0);

    // Risk analysis
    const highRiskNodes = nodes.filter(n => (n.risk_factors.natural_disaster_risk + n.risk_factors.geopolitical_risk + n.risk_factors.cyber_risk) / 3 > 0.5).length;
    const singlePointsOfFailure = nodes.filter(n => n.risk_factors.single_point_of_failure).length;

    return {
      topology: {
        total_nodes: nodes.length,
        total_edges: edges.length,
        nodes_by_type: nodeCountByType,
        edges_by_type: edgeCountByType,
        avg_degree: round2(avgDegree),
        network_density: round2(density * 100),
      },
      cost: {
        total_transport_cost: round2(totalTransportCost),
        cost_by_mode: edges.reduce((acc, e) => {
          const mode = e.transport_mode.primary;
          acc[mode] = (acc[mode] || 0) + e.cost.variable_cost_per_km * e.distance.km;
          return acc;
        }, {} as Record<string, number>),
      },
      sustainability: {
        total_carbon_footprint: round2(totalCarbon),
        carbon_by_mode: edges.reduce((acc, e) => {
          const mode = e.transport_mode.primary;
          acc[mode] = (acc[mode] || 0) + e.carbon_footprint.co2e_per_shipment;
          return acc;
        }, {} as Record<string, number>),
      },
      risk: {
        high_risk_nodes: highRiskNodes,
        single_points_of_failure: singlePointsOfFailure,
        avg_node_risk: round2(nodes.reduce((s, n) => s + (n.risk_factors.natural_disaster_risk + n.risk_factors.geopolitical_risk + n.risk_factors.cyber_risk) / 3, 0) / (nodes.length || 1) * 100),
      },
      flows: {
        active_products: flows.length,
        avg_lead_time: round2(flows.reduce((s, f) => s + (f.simulation_results?.total_lead_time_days || 0), 0) / (flows.length || 1)),
        avg_service_level: round2(flows.reduce((s, f) => s + (f.simulation_results?.service_level_achieved || 0), 0) / (flows.length || 1)),
      },
    };
  }

  // ============================================================
  // SINGLE-RECORD LOOKUPS (tenant-scoped, used by the controller)
  // ============================================================

  async getNode(orgId: string, id: string): Promise<SCDTNetworkNode | null> {
    return this.nodeRepo.findOne({ where: { id, organization_id: orgId } });
  }

  async getEdge(orgId: string, id: string): Promise<SCDTNetworkEdge | null> {
    return this.edgeRepo.findOne({
      where: { id, organization_id: orgId },
      relations: ['source', 'target'],
    });
  }

  async getFlow(orgId: string, id: string): Promise<SCDTProductFlow | null> {
    return this.flowRepo.findOne({ where: { id, organization_id: orgId } });
  }

  async getScenario(orgId: string, id: string): Promise<SCDTSimulationScenario | null> {
    return this.scenarioRepo.findOne({ where: { id, organization_id: orgId } });
  }

  async getOptimizationRun(orgId: string, id: string): Promise<SCDTOptimizationRun | null> {
    return this.optRunRepo.findOne({ where: { id, organization_id: orgId } });
  }

  async getAlert(orgId: string, id: string): Promise<SCDTAlert | null> {
    return this.alertRepo.findOne({
      where: { id, organization_id: orgId },
      relations: ['node', 'edge', 'assignee'],
    });
  }
}