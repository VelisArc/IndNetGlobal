import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';

import {
  SupplyChainNodeEntity,
} from '../entities/supply-chain-node.entity';
import {
  SupplyChainLinkEntity,
} from '../entities/supply-chain-link.entity';
import { LinkStatus } from '../entities/supply-chain-link.entity';
import { NetworkAnalysisService } from './network-analysis.service';
import { RiskPropagationService } from './risk-propagation.service';
import { AiMlModule } from '../../ai-ml/ai-ml.module';
import { AdvancedAnalyticsModule } from '../../advanced-analytics/advanced-analytics.module';

export enum ScenarioType {
  DEMAND_SURGE = 'demand_surge',
  DEMAND_DROP = 'demand_drop',
  SUPPLIER_DISRUPTION = 'supplier_disruption',
  LOGISTICS_DISRUPTION = 'logistics_disruption',
  RAW_MATERIAL_SHORTAGE = 'raw_material_shortage',
  REGULATORY_CHANGE = 'regulatory_change',
  NATURAL_DISASTER = 'natural_disaster',
  GEOPOLITICAL_EVENT = 'geopolitical_event',
  CYBER_ATTACK = 'cyber_attack',
  FINANCIAL_CRISIS = 'financial_crisis',
  PANDEMIC = 'pandemic',
  CUSTOM = 'custom',
}

export enum ScenarioStatus {
  DRAFT = 'draft',
  RUNNING = 'running',
  COMPLETED = 'completed',
  FAILED = 'failed',
}

export interface ScenarioDefinition {
  id: string;
  name: string;
  type: ScenarioType;
  description: string;
  parameters: {
    affectedNodes?: string[];
    affectedTiers?: string[];
    affectedRegions?: string[];
    affectedProducts?: string[];
    severity: 'low' | 'medium' | 'high' | 'extreme';
    durationDays: number;
    probability: number;
    demandChangePct?: number;
    supplyReductionPct?: number;
    leadTimeIncreasePct?: number;
    costIncreasePct?: number;
    qualityImpact?: number;
    customParameters?: Record<string, any>;
  };
  assumptions: string[];
  timeHorizonDays: number;
  mitigationStrategies?: Array<{
    strategyId: string;
    name: string;
    type: 'inventory' | 'sourcing' | 'logistics' | 'production' | 'demand' | 'financial';
    description: string;
    applicableNodes: string[];
    cost: number;
    implementationDays: number;
    effectiveness: number; // 0-1
    reducesImpact: Record<string, number>; // metric -> reduction %
  }>;
}

export interface ScenarioResult {
  scenarioId: string;
  scenarioName: string;
  status: ScenarioStatus;
  startedAt: Date;
  completedAt?: Date;
  executionTimeMs: number;
  baselineMetrics: {
    totalRevenue: number;
    totalCost: number;
    serviceLevel: number;
    inventoryTurns: number;
    cashFlow: number;
    carbonFootprint: number;
  };
  impactedMetrics: {
    totalRevenue: { baseline: number; scenario: number; change: number; changePct: number };
    totalCost: { baseline: number; scenario: number; change: number; changePct: number };
    serviceLevel: { baseline: number; scenario: number; change: number; changePct: number };
    inventoryTurns: { baseline: number; scenario: number; change: number; changePct: number };
    cashFlow: { baseline: number; scenario: number; change: number; changePct: number };
    carbonFootprint: { baseline: number; scenario: number; change: number; changePct: number };
  };
  nodeImpacts: Array<{
    nodeId: string;
    nodeName: string;
    tier: string;
    revenueImpact: number;
    costImpact: number;
    serviceLevelImpact: number;
    inventoryImpact: number;
    isCritical: boolean;
  }>;
  linkImpacts: Array<{
    linkId: string;
    sourceName: string;
    targetName: string;
    flowReduction: number;
    costIncrease: number;
    leadTimeIncrease: number;
    isDisrupted: boolean;
  }>;
  mitigationAnalysis: Array<{
    strategyId: string;
    strategyName: string;
    cost: number;
    benefit: number;
    roi: number;
    paybackDays: number;
    recommended: boolean;
  }>;
  riskMetrics: {
    var95: number; // Value at Risk 95%
    var99: number;
    expectedShortfall: number;
    maxDrawdown: number;
    recoveryTimeDays: number;
  };
  sensitivityAnalysis: Array<{
    parameter: string;
    baseValue: number;
    impactPerUnit: number;
    elasticity: number;
  }>;
  visualizations: Array<{
    type: 'heatmap' | 'network' | 'timeseries' | 'waterfall' | 'tornado';
    title: string;
    data: any;
  }>;
}

export interface ScenarioComparison {
  scenarioIds: string[];
  comparison: Array<{
    metric: string;
    baseline: number;
    scenarios: Array<{ scenarioId: string; value: number; changePct: number }>;
  }>;
  ranking: Array<{
    scenarioId: string;
    scenarioName: string;
    compositeScore: number;
    rank: number;
  }>;
  tradeoffs: Array<{
    scenarioA: string;
    scenarioB: string;
    metric: string;
    winner: string;
    reasoning: string;
  }>;
}

@Injectable()
export class ScenarioModelingService {
  private readonly logger = new Logger(ScenarioModelingService.name);

  constructor(
    @InjectRepository(SupplyChainNodeEntity)
    private readonly nodeRepo: Repository<SupplyChainNodeEntity>,
    @InjectRepository(SupplyChainLinkEntity)
    private readonly linkRepo: Repository<SupplyChainLinkEntity>,
    private readonly config: ConfigService,
    private readonly eventEmitter: EventEmitter2,
    @Inject(forwardRef(() => NetworkAnalysisService)) private readonly networkAnalysis: NetworkAnalysisService,
    @Inject(forwardRef(() => RiskPropagationService)) private readonly riskPropagation: RiskPropagationService,
    @Inject(forwardRef(() => AiMlModule)) private readonly aiMlModule: AiMlModule,
    @Inject(forwardRef(() => AdvancedAnalyticsModule)) private readonly analyticsModule: AdvancedAnalyticsModule,
  ) {}

  async createScenario(
    organizationId: string,
    definition: ScenarioDefinition,
    createdBy: string,
  ): Promise<{ scenarioId: string; status: ScenarioStatus }> {
    // Store scenario definition (in production, would have a dedicated entity)
    const scenarioId = `scenario_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

    this.logger.log(`Created scenario ${scenarioId}: ${definition.name}`);

    return { scenarioId, status: ScenarioStatus.DRAFT };
  }

  async runScenario(
    organizationId: string,
    scenarioId: string,
    definition: ScenarioDefinition,
  ): Promise<ScenarioResult> {
    this.logger.log(`Running scenario ${scenarioId}: ${definition.name}`);

    const startTime = Date.now();

    try {
      // Get network data
      const nodes = await this.nodeRepo.find({ where: { organizationId } });
      const links = await this.linkRepo.find({
        where: { organizationId, status: LinkStatus.ACTIVE }
      });

      const nodeMap = new Map(nodes.map(n => [n.id, n]));

      // Calculate baseline metrics
      const baselineMetrics = this.calculateBaselineMetrics(nodes, links);

      // Simulate scenario impact
      const impactedMetrics = await this.simulateImpact(
        organizationId,
        definition,
        nodes,
        links,
        nodeMap,
        baselineMetrics,
      );

      // Analyze node and link impacts
      const nodeImpacts = await this.analyzeNodeImpacts(definition, nodes, links, nodeMap, baselineMetrics);
      const linkImpacts = await this.analyzeLinkImpacts(definition, nodes, links, nodeMap);

      // Evaluate mitigations
      const mitigationAnalysis = await this.evaluateMitigations(definition, nodeImpacts, linkImpacts, baselineMetrics);

      // Calculate risk metrics
      const riskMetrics = this.calculateRiskMetrics(impactedMetrics, nodeImpacts);

      // Sensitivity analysis
      const sensitivityAnalysis = this.performSensitivityAnalysis(definition, baselineMetrics);

      // Generate visualizations
      const visualizations = this.generateVisualizations(definition, nodes, links, nodeImpacts, linkImpacts);

      const result: ScenarioResult = {
        scenarioId,
        scenarioName: definition.name,
        status: ScenarioStatus.COMPLETED,
        startedAt: new Date(startTime),
        completedAt: new Date(),
        executionTimeMs: Date.now() - startTime,
        baselineMetrics,
        impactedMetrics,
        nodeImpacts,
        linkImpacts,
        mitigationAnalysis,
        riskMetrics,
        sensitivityAnalysis,
        visualizations,
      };

      this.eventEmitter.emit('multi_tier.scenario_completed', { scenarioId, organizationId });
      return result;
    } catch (error) {
      this.logger.error(`Scenario ${scenarioId} failed:`, error);
      throw error;
    }
  }

  async compareScenarios(
    organizationId: string,
    scenarioIds: string[],
    definitions: ScenarioDefinition[],
  ): Promise<ScenarioComparison> {
    // Run all scenarios
    const results = await Promise.all(
      definitions.map(def => this.runScenario(organizationId, def.id, def))
    );

    // Compare metrics
    const baseline = results[0].baselineMetrics;
    const metrics = ['totalRevenue', 'totalCost', 'serviceLevel', 'inventoryTurns', 'cashFlow', 'carbonFootprint'];

    const comparison = metrics.map(metric => ({
      metric,
      baseline: baseline[metric],
      scenarios: results.map((r, i) => ({
        scenarioId: scenarioIds[i],
        value: r.impactedMetrics[metric].scenario,
        changePct: r.impactedMetrics[metric].changePct,
      })),
    }));

    // Rank scenarios
    const ranking = results.map((r, i) => ({
      scenarioId: scenarioIds[i],
      scenarioName: definitions[i].name,
      compositeScore: this.calculateCompositeScore(r.impactedMetrics),
      rank: 0,
    })).sort((a, b) => b.compositeScore - a.compositeScore)
      .map((r, i) => ({ ...r, rank: i + 1 }));

    // Tradeoff analysis
    const tradeoffs = this.analyzeTradeoffs(definitions, results);

    return {
      scenarioIds,
      comparison,
      ranking,
      tradeoffs,
    };
  }

  async optimizeScenario(
    organizationId: string,
    definition: ScenarioDefinition,
    objective: 'minimize_cost' | 'maximize_service_level' | 'minimize_risk' | 'balance',
    constraints: {
      maxBudget?: number;
      minServiceLevel?: number;
      maxInventoryDays?: number;
      maxLeadTimeDays?: number;
    },
  ): Promise<{
    optimizedParameters: ScenarioDefinition['parameters'];
    optimalMitigations: string[];
    expectedOutcome: ScenarioResult['impactedMetrics'];
  }> {
    // In production, would use optimization algorithms
    // For now, return heuristic optimization

    const optimizedParams = { ...definition.parameters };
    const optimalMitigations: string[] = [];

    // Simple heuristic: if cost is primary concern, reduce inventory buffers
    if (objective === 'minimize_cost') {
      optimizedParams.costIncreasePct = Math.max(0, (optimizedParams.costIncreasePct || 0) - 5);
      optimalMitigations.push('Reduce safety stock by 10%');
      optimalMitigations.push('Negotiate extended payment terms');
    }

    if (objective === 'maximize_service_level') {
      optimizedParams.supplyReductionPct = Math.max(0, (optimizedParams.supplyReductionPct || 0) - 10);
      optimalMitigations.push('Increase safety stock by 20%');
      optimalMitigations.push('Expedite critical shipments');
    }

    return {
      optimizedParameters: optimizedParams,
      optimalMitigations,
      expectedOutcome: {} as any, // Would run scenario with optimized params
    };
  }

  // Private methods
  private calculateBaselineMetrics(nodes: SupplyChainNodeEntity[], links: SupplyChainLinkEntity[]): ScenarioResult['baselineMetrics'] {
    const totalRevenue = nodes.reduce((sum, n) => sum + (n.financials?.revenue || 0), 0);
    const totalCost = links.reduce((sum, l) => sum + (l.products?.totalAnnualValue || 0), 0) * 0.8; // Assume 80% cost ratio
    const serviceLevel = 95; // Baseline 95%
    const inventoryTurns = 8; // Baseline 8 turns/year
    const cashFlow = totalRevenue - totalCost;
    const carbonFootprint = nodes.reduce((sum, n) => sum + (n.capabilities?.sustainability?.carbonFootprint || 0), 0);

    return { totalRevenue, totalCost, serviceLevel, inventoryTurns, cashFlow, carbonFootprint };
  }

  private async simulateImpact(
    organizationId: string,
    definition: ScenarioDefinition,
    nodes: SupplyChainNodeEntity[],
    links: SupplyChainLinkEntity[],
    nodeMap: Map<string, SupplyChainNodeEntity>,
    baseline: ScenarioResult['baselineMetrics'],
  ): Promise<ScenarioResult['impactedMetrics']> {
    const params = definition.parameters;

    // Calculate impact factors
    const demandFactor = 1 + (params.demandChangePct || 0) / 100;
    const supplyFactor = 1 - (params.supplyReductionPct || 0) / 100;
    const leadTimeFactor = 1 + (params.leadTimeIncreasePct || 0) / 100;
    const costFactor = 1 + (params.costIncreasePct || 0) / 100;

    // Determine affected nodes
    const affectedNodeIds = new Set<string>();
    if (params.affectedNodes) params.affectedNodes.forEach(id => affectedNodeIds.add(id));
    if (params.affectedTiers) {
      for (const node of nodes) {
        if (params.affectedTiers!.includes(node.tier)) affectedNodeIds.add(node.id);
      }
    }
    if (params.affectedRegions) {
      for (const node of nodes) {
        if (node.location?.region && params.affectedRegions!.includes(node.location.region)) {
          affectedNodeIds.add(node.id);
        }
      }
    }

    // Calculate revenue impact
    let revenueImpact = 0;
    for (const nodeId of affectedNodeIds) {
      const node = nodeMap.get(nodeId);
      if (node?.financials?.revenue) {
        revenueImpact += node.financials.revenue * (1 - supplyFactor) * 0.5; // 50% passthrough
      }
    }

    const demandImpact = baseline.totalRevenue * (1 - demandFactor);
    const totalRevenue = baseline.totalRevenue - revenueImpact + demandImpact;

    // Calculate cost impact
    const supplyCostImpact = baseline.totalCost * (1 - supplyFactor) * 0.8; // 80% variable
    const leadTimeCostImpact = baseline.totalCost * (leadTimeFactor - 1) * 0.3; // 30% sensitive
    const directCostImpact = baseline.totalCost * (costFactor - 1);
    const totalCost = baseline.totalCost + supplyCostImpact + leadTimeCostImpact + directCostImpact;

    // Service level impact
    const supplySLImpact = (1 - supplyFactor) * 20; // Each 10% supply reduction = 2% SL drop
    const leadTimeSLImpact = (leadTimeFactor - 1) * 15;
    const serviceLevel = Math.max(0, baseline.serviceLevel - supplySLImpact - leadTimeSLImpact);

    // Inventory turns impact
    const inventoryImpact = (leadTimeFactor - 1) * 0.5 + (1 - supplyFactor) * 0.3;
    const inventoryTurns = baseline.inventoryTurns * (1 - inventoryImpact);

    // Cash flow
    const cashFlow = totalRevenue - totalCost;

    // Carbon footprint
    const carbonFootprint = baseline.carbonFootprint * (1 + (params.costIncreasePct || 0) / 100 * 0.1);

    return {
      totalRevenue: { baseline: baseline.totalRevenue, scenario: totalRevenue, change: totalRevenue - baseline.totalRevenue, changePct: ((totalRevenue - baseline.totalRevenue) / baseline.totalRevenue) * 100 },
      totalCost: { baseline: baseline.totalCost, scenario: totalCost, change: totalCost - baseline.totalCost, changePct: ((totalCost - baseline.totalCost) / baseline.totalCost) * 100 },
      serviceLevel: { baseline: baseline.serviceLevel, scenario: serviceLevel, change: serviceLevel - baseline.serviceLevel, changePct: ((serviceLevel - baseline.serviceLevel) / baseline.serviceLevel) * 100 },
      inventoryTurns: { baseline: baseline.inventoryTurns, scenario: inventoryTurns, change: inventoryTurns - baseline.inventoryTurns, changePct: ((inventoryTurns - baseline.inventoryTurns) / baseline.inventoryTurns) * 100 },
      cashFlow: { baseline: baseline.cashFlow, scenario: cashFlow, change: cashFlow - baseline.cashFlow, changePct: ((cashFlow - baseline.cashFlow) / Math.abs(baseline.cashFlow)) * 100 },
      carbonFootprint: { baseline: baseline.carbonFootprint, scenario: carbonFootprint, change: carbonFootprint - baseline.carbonFootprint, changePct: ((carbonFootprint - baseline.carbonFootprint) / baseline.carbonFootprint) * 100 },
    };
  }

  private async analyzeNodeImpacts(
    definition: ScenarioDefinition,
    nodes: SupplyChainNodeEntity[],
    links: SupplyChainLinkEntity[],
    nodeMap: Map<string, SupplyChainNodeEntity>,
    baseline: ScenarioResult['baselineMetrics'],
  ): Promise<ScenarioResult['nodeImpacts']> {
    const params = definition.parameters;
    const affectedNodeIds = new Set<string>();

    if (params.affectedNodes) params.affectedNodes.forEach(id => affectedNodeIds.add(id));
    if (params.affectedTiers) {
      for (const node of nodes) {
        if (params.affectedTiers!.includes(node.tier)) affectedNodeIds.add(node.id);
      }
    }
    if (params.affectedRegions) {
      for (const node of nodes) {
        if (node.location?.region && params.affectedRegions!.includes(node.location.region)) {
          affectedNodeIds.add(node.id);
        }
      }
    }

    const impacts: ScenarioResult['nodeImpacts'] = [];

    for (const node of nodes) {
      const isAffected = affectedNodeIds.has(node.id);
      const revenue = node.financials?.revenue || 0;

      let revenueImpact = 0;
      let costImpact = 0;
      let serviceLevelImpact = 0;
      let inventoryImpact = 0;

      if (isAffected) {
        revenueImpact = -revenue * (params.supplyReductionPct || 0) / 100 * 0.5;
        costImpact = revenue * (params.costIncreasePct || 0) / 100 * 0.3;
        serviceLevelImpact = -((params.supplyReductionPct || 0) / 100) * 30;
        inventoryImpact = -((params.leadTimeIncreasePct || 0) / 100) * 20;
      } else {
        // Cascading effects
        const downstreamImpact = this.calculateDownstreamImpact(node.id, affectedNodeIds, links, nodeMap);
        revenueImpact = downstreamImpact * revenue * 0.1;
        serviceLevelImpact = downstreamImpact * 5;
      }

      impacts.push({
        nodeId: node.id,
        nodeName: node.name,
        tier: node.tier,
        revenueImpact,
        costImpact,
        serviceLevelImpact,
        inventoryImpact,
        isCritical: node.criticality === 'critical' || node.criticality === 'strategic',
      });
    }

    return impacts;
  }

  private calculateDownstreamImpact(
    nodeId: string,
    affectedNodeIds: Set<string>,
    links: SupplyChainLinkEntity[],
    nodeMap: Map<string, SupplyChainNodeEntity>,
  ): number {
    // Find downstream links
    const downstreamLinks = links.filter(l => l.sourceNodeId === nodeId);
    let totalImpact = 0;

    for (const link of downstreamLinks) {
      const targetNode = nodeMap.get(link.targetNodeId);
      if (!targetNode) continue;

      const linkRevenueShare = link.products?.products.reduce((sum, p) => sum + p.revenueShare, 0) || 0;

      if (affectedNodeIds.has(link.targetNodeId)) {
        totalImpact += linkRevenueShare * 0.5;
      } else {
        // Recursive downstream
        totalImpact += this.calculateDownstreamImpact(link.targetNodeId, affectedNodeIds, links, nodeMap) * linkRevenueShare * 0.3;
      }
    }

    return Math.min(1, totalImpact);
  }

  private async analyzeLinkImpacts(
    definition: ScenarioDefinition,
    nodes: SupplyChainNodeEntity[],
    links: SupplyChainLinkEntity[],
    nodeMap: Map<string, SupplyChainNodeEntity>,
  ): Promise<ScenarioResult['linkImpacts']> {
    const params = definition.parameters;
    const affectedNodeIds = new Set<string>();

    if (params.affectedNodes) params.affectedNodes.forEach(id => affectedNodeIds.add(id));
    if (params.affectedTiers) {
      for (const node of nodes) {
        if (params.affectedTiers!.includes(node.tier)) affectedNodeIds.add(node.id);
      }
    }

    const impacts: ScenarioResult['linkImpacts'] = [];

    for (const link of links) {
      const sourceAffected = affectedNodeIds.has(link.sourceNodeId);
      const targetAffected = affectedNodeIds.has(link.targetNodeId);
      const isDisrupted = sourceAffected || targetAffected;

      let flowReduction = 0;
      let costIncrease = 0;
      let leadTimeIncrease = 0;

      if (isDisrupted) {
        flowReduction = params.supplyReductionPct || 0;
        costIncrease = params.costIncreasePct || 0;
        leadTimeIncrease = params.leadTimeIncreasePct || 0;
      }

      const sourceNode = nodeMap.get(link.sourceNodeId);
      const targetNode = nodeMap.get(link.targetNodeId);

      impacts.push({
        linkId: link.id,
        sourceName: sourceNode?.name || link.sourceNodeId,
        targetName: targetNode?.name || link.targetNodeId,
        flowReduction,
        costIncrease,
        leadTimeIncrease,
        isDisrupted,
      });
    }

    return impacts;
  }

  private async evaluateMitigations(
    definition: ScenarioDefinition,
    nodeImpacts: ScenarioResult['nodeImpacts'],
    linkImpacts: ScenarioResult['linkImpacts'],
    baseline: ScenarioResult['baselineMetrics'],
  ): Promise<ScenarioResult['mitigationAnalysis']> {
    const results: ScenarioResult['mitigationAnalysis'] = [];

    if (!definition.mitigationStrategies) return results;

    for (const strategy of definition.mitigationStrategies) {
      // Calculate benefit based on affected nodes/links
      let totalBenefit = 0;

      for (const nodeId of strategy.applicableNodes) {
        const nodeImpact = nodeImpacts.find(n => n.nodeId === nodeId);
        if (nodeImpact) {
          // Estimate benefit based on strategy effectiveness
          const revenueBenefit = Math.abs(nodeImpact.revenueImpact) * strategy.effectiveness *
            (strategy.reducesImpact.revenue || 0);
          const costBenefit = Math.abs(nodeImpact.costImpact) * strategy.effectiveness *
            (strategy.reducesImpact.cost || 0);
          const slBenefit = Math.abs(nodeImpact.serviceLevelImpact) * strategy.effectiveness *
            (strategy.reducesImpact.serviceLevel || 0) * baseline.totalRevenue * 0.01;

          totalBenefit += revenueBenefit + costBenefit + slBenefit;
        }
      }

      const roi = strategy.cost > 0 ? (totalBenefit - strategy.cost) / strategy.cost * 100 : 0;
      const paybackDays = totalBenefit > 0 ? (strategy.cost / (totalBenefit / 365)) : 999;

      results.push({
        strategyId: strategy.strategyId,
        strategyName: strategy.name,
        cost: strategy.cost,
        benefit: totalBenefit,
        roi,
        paybackDays,
        recommended: roi > 20 && paybackDays < 180,
      });
    }

    return results.sort((a, b) => b.roi - a.roi);
  }

  private calculateRiskMetrics(
    impactedMetrics: ScenarioResult['impactedMetrics'],
    nodeImpacts: ScenarioResult['nodeImpacts'],
  ): ScenarioResult['riskMetrics'] {
    const revenueLoss = Math.abs(impactedMetrics.totalRevenue.change);
    const costIncrease = Math.max(0, impactedMetrics.totalCost.change);
    const totalExposure = revenueLoss + costIncrease;

    return {
      var95: totalExposure * 1.65, // Approximate
      var99: totalExposure * 2.33,
      expectedShortfall: totalExposure * 2.0,
      maxDrawdown: Math.abs(impactedMetrics.cashFlow.changePct),
      recoveryTimeDays: 90, // Would calculate from scenario duration
    };
  }

  private performSensitivityAnalysis(
    definition: ScenarioDefinition,
    baseline: ScenarioResult['baselineMetrics'],
  ): ScenarioResult['sensitivityAnalysis'] {
    const params = definition.parameters;
    const analysis: ScenarioResult['sensitivityAnalysis'] = [];

    // Test each parameter
    const testParams = [
      { key: 'demandChangePct', base: params.demandChangePct || 0, label: 'Demand Change' },
      { key: 'supplyReductionPct', base: params.supplyReductionPct || 0, label: 'Supply Reduction' },
      { key: 'leadTimeIncreasePct', base: params.leadTimeIncreasePct || 0, label: 'Lead Time Increase' },
      { key: 'costIncreasePct', base: params.costIncreasePct || 0, label: 'Cost Increase' },
    ];

    for (const tp of testParams) {
      if (tp.base === 0) continue;

      // Calculate impact of 1% change
      const testValue = tp.base + 1;
      const impactPerUnit = this.estimateParameterImpact(tp.key, tp.base, testValue, baseline);
      const elasticity = impactPerUnit / baseline.totalRevenue * 100;

      analysis.push({
        parameter: tp.label,
        baseValue: tp.base,
        impactPerUnit,
        elasticity,
      });
    }

    return analysis;
  }

  private estimateParameterImpact(
    param: string,
    base: number,
    test: number,
    baseline: ScenarioResult['baselineMetrics'],
  ): number {
    const delta = test - base;
    switch (param) {
      case 'demandChangePct':
        return baseline.totalRevenue * delta / 100;
      case 'supplyReductionPct':
        return baseline.totalRevenue * delta / 100 * 0.5;
      case 'leadTimeIncreasePct':
        return baseline.totalCost * delta / 100 * 0.3;
      case 'costIncreasePct':
        return baseline.totalCost * delta / 100;
      default:
        return 0;
    }
  }

  private generateVisualizations(
    definition: ScenarioDefinition,
    nodes: SupplyChainNodeEntity[],
    links: SupplyChainLinkEntity[],
    nodeImpacts: ScenarioResult['nodeImpacts'],
    linkImpacts: ScenarioResult['linkImpacts'],
  ): ScenarioResult['visualizations'] {
    return [
      {
        type: 'heatmap',
        title: 'Node Impact Heatmap by Tier',
        data: {
          nodes: nodeImpacts.map(n => ({
            id: n.nodeId,
            name: n.nodeName,
            tier: n.tier,
            revenueImpact: n.revenueImpact,
            serviceLevelImpact: n.serviceLevelImpact,
            isCritical: n.isCritical,
          })),
        },
      },
      {
        type: 'network',
        title: 'Supply Chain Network with Disruptions',
        data: {
          nodes: nodes.map(n => ({
            id: n.id,
            name: n.name,
            tier: n.tier,
            criticality: n.criticality,
            x: Math.random() * 800,
            y: Math.random() * 600,
          })),
          links: linkImpacts.map(l => ({
            source: l.sourceName,
            target: l.targetName,
            flowReduction: l.flowReduction,
            isDisrupted: l.isDisrupted,
          })),
        },
      },
      {
        type: 'waterfall',
        title: 'Financial Impact Waterfall',
        data: {
          steps: [
            { label: 'Baseline Revenue', value: 0 },
            { label: 'Demand Impact', value: 0 },
            { label: 'Supply Impact', value: 0 },
            { label: 'Cost Impact', value: 0 },
            { label: 'Net Impact', value: 0 },
          ],
        },
      },
      {
        type: 'tornado',
        title: 'Sensitivity Analysis',
        data: {
          parameters: [],
        },
      },
    ];
  }

  private calculateCompositeScore(metrics: ScenarioResult['impactedMetrics']): number {
    // Weighted score: revenue (30%), cost (20%), service level (25%), inventory (15%), cash flow (10%)
    const weights = {
      totalRevenue: 0.30,
      totalCost: 0.20,
      serviceLevel: 0.25,
      inventoryTurns: 0.15,
      cashFlow: 0.10,
    };

    let score = 0;
    score += weights.totalRevenue * (-metrics.totalRevenue.changePct); // Negative change is bad
    score += weights.totalCost * (metrics.totalCost.changePct); // Positive change is bad
    score += weights.serviceLevel * (-metrics.serviceLevel.changePct); // Negative change is bad
    score += weights.inventoryTurns * (-metrics.inventoryTurns.changePct); // Negative change is bad
    score += weights.cashFlow * (-metrics.cashFlow.changePct); // Negative change is bad

    return 100 - score; // Higher is better
  }

  private analyzeTradeoffs(
    definitions: ScenarioDefinition[],
    results: ScenarioResult[],
  ): ScenarioComparison['tradeoffs'] {
    const tradeoffs: ScenarioComparison['tradeoffs'] = [];

    for (let i = 0; i < definitions.length; i++) {
      for (let j = i + 1; j < definitions.length; j++) {
        const metrics = ['totalRevenue', 'totalCost', 'serviceLevel', 'inventoryTurns'];

        for (const metric of metrics) {
          const valI = results[i].impactedMetrics[metric].changePct;
          const valJ = results[j].impactedMetrics[metric].changePct;

          if (Math.abs(valI - valJ) > 5) { // Significant difference
            tradeoffs.push({
              scenarioA: definitions[i].name,
              scenarioB: definitions[j].name,
              metric,
              winner: valI < valJ ? definitions[i].name : definitions[j].name, // Less negative is better
              reasoning: `${definitions[i].name} has ${valI.toFixed(1)}% vs ${definitions[j].name} ${valJ.toFixed(1)}%`,
            });
          }
        }
      }
    }

    return tradeoffs.slice(0, 10);
  }
}
