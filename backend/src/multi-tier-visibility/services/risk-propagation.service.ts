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
import { NodeTier } from '../entities/supply-chain-node.entity';
import {
  SupplyChainLinkEntity,
} from '../entities/supply-chain-link.entity';
import { LinkStatus } from '../entities/supply-chain-link.entity';
import {
  RiskPropagationEntity,
  RiskEventType,
  PropagationDirection,
  ImpactSeverity,
  RiskEvent,
  PropagationPath,
  MitigationStrategy,
  RiskPropagationResult,
} from '../entities/risk-propagation.entity';
import { NetworkAnalysisService } from './network-analysis.service';
import { AiMlModule } from '../../ai-ml/ai-ml.module';
import { ComplianceRiskModule } from '../../compliance-risk/compliance-risk.module';

@Injectable()
export class RiskPropagationService {
  private readonly logger = new Logger(RiskPropagationService.name);

  constructor(
    @InjectRepository(SupplyChainNodeEntity)
    private readonly nodeRepo: Repository<SupplyChainNodeEntity>,
    @InjectRepository(SupplyChainLinkEntity)
    private readonly linkRepo: Repository<SupplyChainLinkEntity>,
    @InjectRepository(RiskPropagationEntity)
    private readonly propagationRepo: Repository<RiskPropagationEntity>,
    private readonly config: ConfigService,
    private readonly eventEmitter: EventEmitter2,
    @Inject(forwardRef(() => NetworkAnalysisService)) private readonly networkAnalysis: NetworkAnalysisService,
    @Inject(forwardRef(() => AiMlModule)) private readonly aiMlModule: AiMlModule,
    @Inject(forwardRef(() => ComplianceRiskModule)) private readonly complianceRiskModule: ComplianceRiskModule,
  ) {}

  async simulateRiskPropagation(input: {
    organizationId: string;
    eventType: RiskEventType;
    sourceNodeId: string;
    event: Partial<RiskEvent>;
    direction?: PropagationDirection;
    maxTiers?: number;
    simulationConfig?: {
      monteCarloRuns?: number;
      confidenceLevel?: number;
      timeHorizonDays?: number;
      includeSecondaryEffects?: boolean;
      includeMitigations?: boolean;
    };
    createdBy: string;
  }): Promise<RiskPropagationEntity> {
    const sourceNode = await this.nodeRepo.findOne({ where: { id: input.sourceNodeId, organizationId: input.organizationId } });
    if (!sourceNode) throw new NotFoundException('Source node not found');

    const propagation = this.propagationRepo.create({
      organizationId: input.organizationId,
      eventType: input.eventType,
      name: `${input.eventType} at ${sourceNode.name}`,
      description: input.event.description,
      sourceNodeId: input.sourceNodeId,
      event: {
        id: `event_${Date.now()}`,
        type: input.eventType,
        title: input.event.title || `${input.eventType} at ${sourceNode.name}`,
        description: input.event.description || '',
        sourceNodeId: input.sourceNodeId,
        detectedAt: input.event.detectedAt || new Date(),
        severity: input.event.severity || ImpactSeverity.MODERATE,
        probability: input.event.probability ?? 1,
        estimatedDuration: input.event.estimatedDuration ?? 30,
        affectedProducts: input.event.affectedProducts || [],
        affectedRegions: input.event.affectedRegions || [],
        rootCause: input.event.rootCause,
        earlyWarnings: input.event.earlyWarnings || [],
      },
      direction: input.direction || PropagationDirection.DOWNSTREAM,
      maxTiers: input.maxTiers ?? 3,
      simulationConfig: input.simulationConfig || {
        monteCarloRuns: 1000,
        confidenceLevel: 0.95,
        timeHorizonDays: 90,
        includeSecondaryEffects: true,
        includeMitigations: true,
      },
      status: 'running',
      progressPercent: 0,
      createdBy: input.createdBy,
      startedAt: new Date(),
    });

    const saved = await this.propagationRepo.save(propagation);

    // Run simulation asynchronously
    this.runSimulationAsync(saved.id);

    return saved;
  }

  private async runSimulationAsync(propagationId: string): Promise<void> {
    const propagation = await this.propagationRepo.findOne({ where: { id: propagationId } });
    if (!propagation) return;

    try {
      this.logger.log(`Running risk propagation simulation for ${propagationId}`);

      // Get network data
      const nodes = await this.nodeRepo.find({ where: { organizationId: propagation.organizationId } });
      const links = await this.linkRepo.find({
        where: { organizationId: propagation.organizationId, status: LinkStatus.ACTIVE }
      });

      const nodeMap = new Map(nodes.map(n => [n.id, n]));
      const sourceNode = nodeMap.get(propagation.sourceNodeId);
      if (!sourceNode) throw new Error('Source node not found');

      // Build adjacency
      const adjacency = this.buildAdjacency(nodes, links, propagation.direction);

      // Run Monte Carlo simulation
      const scenarios = await this.runMonteCarloSimulation(
        propagation,
        sourceNode,
        adjacency,
        nodeMap,
      );

      // Apply mitigations if configured
      if (propagation.simulationConfig?.includeMitigations) {
        for (const scenario of scenarios) {
          scenario.mitigationResults = await this.applyMitigations(scenario, propagation);
        }
      }

      // Generate recommendations
      const recommendations = this.generateRecommendations(scenarios);

      const result: RiskPropagationResult = {
        eventId: propagation.event.id,
        simulatedAt: new Date(),
        scenarios,
        recommendations,
      };

      propagation.result = result;
      propagation.status = 'completed';
      propagation.progressPercent = 100;
      propagation.completedAt = new Date();

      await this.propagationRepo.save(propagation);
      this.eventEmitter.emit('multi_tier_risk.simulation_completed', { propagationId, scenarioCount: scenarios.length });
    } catch (error) {
      this.logger.error(`Risk propagation simulation failed for ${propagationId}:`, error);
      propagation.status = 'failed';
      propagation.errorMessage = error.message;
      propagation.completedAt = new Date();
      await this.propagationRepo.save(propagation);
    }
  }

  private buildAdjacency(
    nodes: SupplyChainNodeEntity[],
    links: SupplyChainLinkEntity[],
    direction: PropagationDirection,
  ): Map<string, Map<string, { link: SupplyChainLinkEntity; probability: number; delay: number }>> {
    const adjacency = new Map();

    for (const node of nodes) {
      adjacency.set(node.id, new Map());
    }

    for (const link of links) {
      let fromId: string, toId: string;

      if (direction === PropagationDirection.UPSTREAM) {
        fromId = link.targetNodeId;
        toId = link.sourceNodeId;
      } else if (direction === PropagationDirection.DOWNSTREAM) {
        fromId = link.sourceNodeId;
        toId = link.targetNodeId;
      } else {
        // Bidirectional - add both directions
        adjacency.get(link.sourceNodeId).set(link.targetNodeId, {
          link,
          probability: this.calculateTransmissionProbability(link),
          delay: link.logistics?.leadTime?.avg || 7,
        });
        adjacency.get(link.targetNodeId).set(link.sourceNodeId, {
          link,
          probability: this.calculateTransmissionProbability(link),
          delay: link.logistics?.leadTime?.avg || 7,
        });
        continue;
      }

      if (!adjacency.has(fromId)) adjacency.set(fromId, new Map());
      adjacency.get(fromId).set(toId, {
        link,
        probability: this.calculateTransmissionProbability(link),
        delay: link.logistics?.leadTime?.avg || 7,
      });
    }

    return adjacency;
  }

  private calculateTransmissionProbability(link: SupplyChainLinkEntity): number {
    // Base probability modified by link characteristics
    let prob = 0.7; // Base 70%

    // Reduce if link has risk factors
    if (link.risk?.singlePointOfFailure) prob *= 1.2; // More likely to propagate
    if (link.risk?.riskScore > 50) prob *= 1.1;
    if (link.quality?.defectRate > 0.05) prob *= 1.15;

    // Reduce if mitigation exists
    if (link.risk?.businessContinuityPlan) prob *= 0.8;
    if (link.risk?.alternativeSources?.length > 0) prob *= 0.7;

    return Math.min(0.95, Math.max(0.1, prob));
  }

  private async runMonteCarloSimulation(
    propagation: RiskPropagationEntity,
    sourceNode: SupplyChainNodeEntity,
    adjacency: Map<string, Map<string, { link: SupplyChainLinkEntity; probability: number; delay: number }>>,
    nodeMap: Map<string, SupplyChainNodeEntity>,
  ): Promise<RiskPropagationResult['scenarios']> {
    const config = propagation.simulationConfig;
    const runs = config?.monteCarloRuns || 1000;
    const timeHorizon = config?.timeHorizonDays || 90;
    const confidence = config?.confidenceLevel || 0.95;

    const scenarios: Map<string, {
      paths: PropagationPath[];
      count: number;
      totalProbability: number;
      totalImpact: number;
    }> = new Map();

    // Run simulations
    for (let run = 0; run < runs; run++) {
      if (run % 100 === 0) {
        propagation.progressPercent = Math.round((run / runs) * 80); // 80% for simulation
        await this.propagationRepo.save(propagation);
      }

      const path = this.simulateSinglePropagation(
        propagation.sourceNodeId,
        adjacency,
        nodeMap,
        timeHorizon,
      );

      if (path.nodes.length > 0) {
        const pathKey = path.nodes.map(n => n.nodeId).join('-');
        if (!scenarios.has(pathKey)) {
          scenarios.set(pathKey, { paths: [], count: 0, totalProbability: 0, totalImpact: 0 });
        }
        const scenario = scenarios.get(pathKey)!;
        scenario.paths.push(path);
        scenario.count++;
        scenario.totalProbability += path.nodes.reduce((sum, n) => sum + n.impactAtNode.probability, 0);
        scenario.totalImpact += path.nodes.reduce((sum, n) => sum + this.severityToScore(n.impactAtNode.severity), 0);
      }
    }

    // Aggregate scenarios
    const aggregatedScenarios: RiskPropagationResult['scenarios'] = [];

    for (const [pathKey, data] of scenarios) {
      if (data.count < runs * 0.01) continue; // Filter rare paths (< 1%)

      const probability = data.count / runs;
      const avgPath = this.averagePath(data.paths);

      // Calculate aggregated impact
      const nodesAffected = new Set(avgPath.nodes.map(n => n.nodeId)).size;
      const tiersAffected = new Set(
        avgPath.nodes
          .map((n) => nodeMap.get(n.nodeId)?.tier)
          .filter((tier): tier is NodeTier => Boolean(tier)),
      );
      const maxSeverity = this.maxSeverity(avgPath.nodes.map(n => n.impactAtNode.severity));

      const estimatedCost = avgPath.nodes.reduce((sum, n) => sum + this.estimateNodeImpactCost(n, nodeMap), 0);
      const estimatedDelay = avgPath.nodes.reduce((sum, n) => sum + n.arrivalTime, 0);
      const revenueAtRisk = this.estimateRevenueAtRisk(avgPath.nodes, nodeMap);

      aggregatedScenarios.push({
        scenarioId: `scenario_${pathKey}_${Date.now()}`,
        name: `Path: ${avgPath.nodes.map(n => n.nodeName).join(' -> ')}`,
        probability,
        propagationPaths: [avgPath],
        aggregatedImpact: {
          nodesAffected,
          tiersAffected: [...tiersAffected],
          maxSeverity,
          estimatedCost,
          estimatedDelay,
          revenueAtRisk,
        },
        mitigationResults: [],
      });
    }

    // Sort by probability * impact
    aggregatedScenarios.sort((a, b) =>
      (b.probability * this.severityToScore(b.aggregatedImpact.maxSeverity)) -
      (a.probability * this.severityToScore(a.aggregatedImpact.maxSeverity))
    );

    return aggregatedScenarios;
  }

  private simulateSinglePropagation(
    sourceNodeId: string,
    adjacency: Map<string, Map<string, { link: SupplyChainLinkEntity; probability: number; delay: number }>>,
    nodeMap: Map<string, SupplyChainNodeEntity>,
    timeHorizon: number,
  ): PropagationPath {
    const path: PropagationPath = {
      pathId: `path_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      nodes: [],
      totalPaths: 1,
      criticalPath: [],
      timeToCustomer: 0,
    };

    const visited = new Set<string>();
    const queue: Array<{ nodeId: string; arrivalTime: number; probability: number }> = [
      { nodeId: sourceNodeId, arrivalTime: 0, probability: 1 },
    ];

    let currentTime = 0;
    const sourceNode = nodeMap.get(sourceNodeId)!;

    path.nodes.push({
      nodeId: sourceNodeId,
      nodeName: sourceNode.name,
      tier: sourceNode.tier,
      arrivalTime: 0,
      impactAtNode: {
        severity: ImpactSeverity.MAJOR,
        probability: 1,
        description: 'Initial event',
      },
      mitigationOptions: [],
    });
    visited.add(sourceNodeId);
    path.criticalPath.push(sourceNodeId);

    while (queue.length > 0 && currentTime < timeHorizon) {
      queue.sort((a, b) => a.arrivalTime - b.arrivalTime);
      const { nodeId, arrivalTime, probability } = queue.shift()!;

      if (arrivalTime > timeHorizon) break;
      currentTime = arrivalTime;

      const nodeAdjacency = adjacency.get(nodeId);
      if (!nodeAdjacency) continue;

      for (const [nextNodeId, edge] of nodeAdjacency) {
        if (visited.has(nextNodeId)) continue;

        const transmissionProb = probability * edge.probability;
        if (transmissionProb < 0.05) continue; // Threshold

        const nextArrival = arrivalTime + edge.delay;
        const nextNode = nodeMap.get(nextNodeId);
        if (!nextNode) continue;

        // Determine impact severity at this node
        const severity = this.calculateImpactSeverity(probability, edge, nextNode);

        path.nodes.push({
          nodeId: nextNodeId,
          nodeName: nextNode.name,
          tier: nextNode.tier,
          arrivalTime: nextArrival,
          impactAtNode: {
            severity,
            probability: transmissionProb,
            description: `Impact propagated from ${nodeMap.get(nodeId)?.name} via ${edge.link.linkType}`,
          },
          mitigationOptions: this.getMitigationOptions(nextNode, edge.link),
        });

        path.criticalPath.push(nextNodeId);
        visited.add(nextNodeId);

        queue.push({
          nodeId: nextNodeId,
          arrivalTime: nextArrival,
          probability: transmissionProb,
        });
      }
    }

    // Calculate time to customer (tier -1 or -2)
    const customerNodes = path.nodes.filter(n => n.tier.startsWith('tier_-'));
    if (customerNodes.length > 0) {
      path.timeToCustomer = Math.min(...customerNodes.map(n => n.arrivalTime));
    }

    return path;
  }

  private calculateImpactSeverity(
    probability: number,
    edge: { link: SupplyChainLinkEntity; probability: number; delay: number },
    node: SupplyChainNodeEntity,
  ): ImpactSeverity {
    const baseScore = probability * edge.probability * (node.criticality === 'critical' ? 1.5 : 1);

    if (baseScore > 0.7) return ImpactSeverity.CATASTROPHIC;
    if (baseScore > 0.5) return ImpactSeverity.SEVERE;
    if (baseScore > 0.3) return ImpactSeverity.MAJOR;
    if (baseScore > 0.15) return ImpactSeverity.MODERATE;
    if (baseScore > 0.05) return ImpactSeverity.MINOR;
    return ImpactSeverity.NEGLIGIBLE;
  }

  private getMitigationOptions(node: SupplyChainNodeEntity, link: SupplyChainLinkEntity): string[] {
    const options: string[] = [];

    if (link.risk?.alternativeSources?.length > 0) {
      options.push(`Switch to alternative supplier: ${link.risk.alternativeSources.join(', ')}`);
    }
    if (link.risk?.businessContinuityPlan) {
      options.push('Activate business continuity plan');
    }
    if (node.capabilities?.capacity.maximum > node.capabilities?.capacity.current * 1.2) {
      options.push('Increase production capacity');
    }
    if (link.logistics?.transportModes?.length > 1) {
      options.push('Expedite via alternative transport mode');
    }

    return options.length > 0 ? options : ['Monitor situation closely', 'Communicate with stakeholders'];
  }

  private async applyMitigations(
    scenario: RiskPropagationResult['scenarios'][0],
    propagation: RiskPropagationEntity,
  ): Promise<RiskPropagationResult['scenarios'][0]['mitigationResults']> {
    const results = [];

    // Get available mitigations for affected nodes
    for (const path of scenario.propagationPaths) {
      for (const node of path.nodes) {
        if (node.mitigationOptions.length > 0) {
          const strategy: MitigationStrategy = {
            id: `mit_${node.nodeId}_${Date.now()}`,
            name: `Mitigation for ${node.nodeName}`,
            type: 'corrective',
            description: node.mitigationOptions.join('; '),
            applicableNodes: [node.nodeId],
            cost: 10000, // Placeholder
            implementationTime: 7,
            effectiveness: 0.6,
            reducesProbability: 0.3,
            reducesImpact: 0.5,
            prerequisites: [],
            status: 'proposed',
          };

          const riskReduction = strategy.effectiveness * (strategy.reducesProbability + strategy.reducesImpact) / 2;
          const costBenefitRatio = (scenario.aggregatedImpact.estimatedCost * riskReduction) / strategy.cost;

          results.push({
            strategyId: strategy.id,
            riskReduction,
            costBenefitRatio,
          });
        }
      }
    }

    return results;
  }

  private generateRecommendations(scenarios: RiskPropagationResult['scenarios']): RiskPropagationResult['recommendations'] {
    const recommendations = [];

    // Top risk scenarios
    for (const scenario of scenarios.slice(0, 5)) {
      const impact = scenario.aggregatedImpact;

      recommendations.push({
        priority: 1,
        action: `Implement monitoring for critical path: ${scenario.name}`,
        rationale: `High probability (${(scenario.probability * 100).toFixed(1)}%) and severe impact (${impact.maxSeverity})`,
        estimatedBenefit: impact.estimatedCost * 0.3,
      });
    }

    // Cross-cutting recommendations
    recommendations.push({
      priority: 2,
      action: 'Establish multi-tier visibility program',
      rationale: 'Improve early warning detection across all tiers',
      estimatedBenefit: scenarios.reduce((sum, s) => sum + s.aggregatedImpact.estimatedCost, 0) * 0.1,
    });

    recommendations.push({
      priority: 3,
      action: 'Develop alternate sourcing for single points of failure',
      rationale: 'Reduce dependency on critical nodes',
      estimatedBenefit: scenarios.reduce((sum, s) => sum + s.aggregatedImpact.estimatedCost, 0) * 0.2,
    });

    return recommendations.sort((a, b) => a.priority - b.priority);
  }

  private averagePath(paths: PropagationPath[]): PropagationPath {
    if (paths.length === 0) throw new Error('No paths to average');
    if (paths.length === 1) return paths[0];

    // Average node properties
    const avgNodes = paths[0].nodes.map((node, i) => ({
      ...node,
      arrivalTime: Math.round(paths.reduce((sum, p) => sum + p.nodes[i]?.arrivalTime || 0, 0) / paths.length),
      impactAtNode: {
        ...node.impactAtNode,
        probability: paths.reduce((sum, p) => sum + p.nodes[i]?.impactAtNode.probability || 0, 0) / paths.length,
      },
    }));

    return {
      ...paths[0],
      nodes: avgNodes,
    };
  }

  private severityToScore(severity: ImpactSeverity): number {
    const scores = {
      [ImpactSeverity.NEGLIGIBLE]: 1,
      [ImpactSeverity.MINOR]: 2,
      [ImpactSeverity.MODERATE]: 4,
      [ImpactSeverity.MAJOR]: 8,
      [ImpactSeverity.SEVERE]: 16,
      [ImpactSeverity.CATASTROPHIC]: 32,
    };
    return scores[severity] || 0;
  }

  private maxSeverity(severities: ImpactSeverity[]): ImpactSeverity {
    return severities.reduce((max, s) =>
      this.severityToScore(s) > this.severityToScore(max) ? s : max,
      ImpactSeverity.NEGLIGIBLE
    );
  }

  private estimateNodeImpactCost(node: PropagationPath['nodes'][0], nodeMap: Map<string, SupplyChainNodeEntity>): number {
    const n = nodeMap.get(node.nodeId);
    if (!n) return 0;

    const baseCost = n.capabilities?.capacity.maximum * 100 || 10000;
    const severityMultiplier = this.severityToScore(node.impactAtNode.severity);
    return baseCost * node.impactAtNode.probability * severityMultiplier / 10;
  }

  private estimateRevenueAtRisk(nodes: PropagationPath['nodes'], nodeMap: Map<string, SupplyChainNodeEntity>): number {
    let revenue = 0;
    for (const node of nodes) {
      const n = nodeMap.get(node.nodeId);
      if (n?.financials?.revenue) {
        revenue += n.financials.revenue * node.impactAtNode.probability * 0.1;
      }
    }
    return revenue;
  }

  // Public API
  async getPropagation(organizationId: string, propagationId: string): Promise<RiskPropagationEntity> {
    const propagation = await this.propagationRepo.findOne({
      where: { id: propagationId, organizationId }
    });
    if (!propagation) throw new NotFoundException('Risk propagation not found');
    return propagation;
  }

  async listPropagations(
    organizationId: string,
    filters: { eventType?: RiskEventType; status?: string; sourceNodeId?: string } = {},
  ): Promise<RiskPropagationEntity[]> {
    const qb = this.propagationRepo.createQueryBuilder('rp').where('rp.organization_id = :orgId', { orgId: organizationId });

    if (filters.eventType) qb.andWhere('rp.event_type = :eventType', { eventType: filters.eventType });
    if (filters.status) qb.andWhere('rp.status = :status', { status: filters.status });
    if (filters.sourceNodeId) qb.andWhere('rp.source_node_id = :sourceNodeId', { sourceNodeId: filters.sourceNodeId });

    return qb.orderBy('rp.created_at', 'DESC').getMany();
  }

  async getPropagationResult(propagationId: string): Promise<RiskPropagationResult> {
    const propagation = await this.propagationRepo.findOne({ where: { id: propagationId } });
    if (!propagation) throw new NotFoundException('Risk propagation not found');
    if (!propagation.result) throw new BadRequestException('Simulation not completed');
    return propagation.result;
  }
}
