import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { ProcessModel, ProcessModelType, ProcessModelStatus, DiscoveryAlgorithm, DiscoveryParameters, ProcessModelData, ProcessNode, ProcessEdge } from '../entities/process-model.entity';
import { ProcessInstance } from '../entities/process-instance.entity';
import { ProcessEvent } from '../entities/process-event.entity';
import { ProcessVariant, VariantTraceStep } from '../entities/process-variant.entity';
import { OrganizationEntity } from '../../iam/entities/organization.entity';

export interface DiscoveryRequest {
  organizationId: string;
  processModelId?: string;
  caseIds?: string[];
  startDate?: Date;
  endDate?: Date;
  algorithm?: DiscoveryAlgorithm;
  parameters?: DiscoveryParameters;
  filters?: Record<string, any>;
}

export interface DiscoveryResult {
  modelData: ProcessModelData;
  variants: ProcessVariant[];
  statistics: DiscoveryStatistics;
  quality: DiscoveryQuality;
}

export interface DiscoveryStatistics {
  totalCases: number;
  totalEvents: number;
  totalActivities: number;
  totalVariants: number;
  avgTraceLength: number;
  avgCaseDuration: number;
  discoveryTimeMs: number;
}

export interface DiscoveryQuality {
  fitness: number;
  precision: number;
  generalization: number;
  simplicity: number;
}

export interface DirectlyFollowsGraph {
  nodes: Map<string, DFGNode>;
  edges: Map<string, DFGEdge>;
  startActivities: Map<string, number>;
  endActivities: Map<string, number>;
}

export interface DFGNode {
  activity: string;
  frequency: number;
  avgDuration: number;
  resources: Set<string>;
}

export interface DFGEdge {
  source: string;
  target: string;
  frequency: number;
  avgDuration: number;
  probability: number;
}

@Injectable()
export class ProcessDiscoveryService {
  private readonly logger = new Logger(ProcessDiscoveryService.name);

  constructor(
    @InjectRepository(ProcessModel)
    private readonly modelRepo: Repository<ProcessModel>,
    @InjectRepository(ProcessInstance)
    private readonly instanceRepo: Repository<ProcessInstance>,
    @InjectRepository(ProcessEvent)
    private readonly eventRepo: Repository<ProcessEvent>,
    @InjectRepository(ProcessVariant)
    private readonly variantRepo: Repository<ProcessVariant>,
    @InjectRepository(OrganizationEntity)
    private readonly orgRepo: Repository<OrganizationEntity>,
    private readonly dataSource: DataSource,
  ) {}

  async discoverProcess(request: DiscoveryRequest): Promise<DiscoveryResult> {
    const startTime = Date.now();

    const events = await this.getEventsForDiscovery(request);
    if (events.length === 0) {
      throw new Error('No events found for discovery');
    }

    const dfg = this.buildDirectlyFollowsGraph(events);
    const variants = this.extractVariants(events);
    const modelData = this.buildModelData(dfg, variants);

    const statistics: DiscoveryStatistics = {
      totalCases: new Set(events.map(e => e.caseId)).size,
      totalEvents: events.length,
      totalActivities: dfg.nodes.size,
      totalVariants: variants.length,
      avgTraceLength: events.length / new Set(events.map(e => e.caseId)).size,
      avgCaseDuration: this.calculateAvgCaseDuration(events),
      discoveryTimeMs: Date.now() - startTime,
    };

    const quality = await this.evaluateQuality(dfg, variants, request.algorithm || DiscoveryAlgorithm.HEURISTIC);

    return { modelData, variants, statistics, quality };
  }

  async discoverFromEventLog(
    organizationId: string,
    events: ProcessEvent[],
    algorithm: DiscoveryAlgorithm = DiscoveryAlgorithm.HEURISTIC,
    parameters?: DiscoveryParameters,
  ): Promise<DiscoveryResult> {
    const dfg = this.buildDirectlyFollowsGraph(events);
    const variants = this.extractVariants(events);
    const modelData = this.buildModelData(dfg, variants);

    const statistics: DiscoveryStatistics = {
      totalCases: new Set(events.map(e => e.caseId)).size,
      totalEvents: events.length,
      totalActivities: dfg.nodes.size,
      totalVariants: variants.length,
      avgTraceLength: events.length / new Set(events.map(e => e.caseId)).size,
      avgCaseDuration: this.calculateAvgCaseDuration(events),
      discoveryTimeMs: 0,
    };

    const quality = await this.evaluateQuality(dfg, variants, algorithm);

    return { modelData, variants, statistics, quality };
  }

  private async getEventsForDiscovery(request: DiscoveryRequest): Promise<ProcessEvent[]> {
    const queryBuilder = this.eventRepo
      .createQueryBuilder('e')
      .where('e.organizationId = :organizationId', { organizationId: request.organizationId });

    if (request.caseIds && request.caseIds.length > 0) {
      queryBuilder.andWhere('e.caseId IN (:...caseIds)', { caseIds: request.caseIds });
    }

    if (request.startDate) {
      queryBuilder.andWhere('e.timestamp >= :startDate', { startDate: request.startDate });
    }

    if (request.endDate) {
      queryBuilder.andWhere('e.timestamp <= :endDate', { endDate: request.endDate });
    }

    if (request.filters) {
      for (const [key, value] of Object.entries(request.filters)) {
        if (key === 'activity') {
          queryBuilder.andWhere('e.activity = :activity', { activity: value });
        } else if (key === 'resource') {
          queryBuilder.andWhere('e.resource = :resource', { resource: value });
        } else {
          queryBuilder.andWhere(`e.attributes->>'${key}' = :${key}`, { [key]: value });
        }
      }
    }

    queryBuilder.orderBy('e.caseId', 'ASC').addOrderBy('e.timestamp', 'ASC').addOrderBy('e.sequenceNumber', 'ASC');

    return queryBuilder.getMany();
  }

  private buildDirectlyFollowsGraph(events: ProcessEvent[]): DirectlyFollowsGraph {
    const nodes = new Map<string, DFGNode>();
    const edges = new Map<string, DFGEdge>();
    const startActivities = new Map<string, number>();
    const endActivities = new Map<string, number>();

    const caseTraces = new Map<string, ProcessEvent[]>();
    for (const event of events) {
      if (!caseTraces.has(event.caseId)) {
        caseTraces.set(event.caseId, []);
      }
      caseTraces.get(event.caseId)!.push(event);
    }

    for (const [caseId, trace] of caseTraces) {
      if (trace.length === 0) continue;

      const firstActivity = trace[0].activity;
      startActivities.set(firstActivity, (startActivities.get(firstActivity) || 0) + 1);

      const lastActivity = trace[trace.length - 1].activity;
      endActivities.set(lastActivity, (endActivities.get(lastActivity) || 0) + 1);

      for (let i = 0; i < trace.length; i++) {
        const event = trace[i];
        const activity = event.activity;

        if (!nodes.has(activity)) {
          nodes.set(activity, {
            activity,
            frequency: 0,
            avgDuration: 0,
            resources: new Set(),
          });
        }

        const node = nodes.get(activity)!;
        node.frequency++;
        if (event.durationMs) {
          node.avgDuration = (node.avgDuration * (node.frequency - 1) + event.durationMs) / node.frequency;
        }
        if (event.resource) {
          node.resources.add(event.resource);
        }

        if (i < trace.length - 1) {
          const nextEvent = trace[i + 1];
          const edgeKey = `${activity}->${nextEvent.activity}`;

          if (!edges.has(edgeKey)) {
            edges.set(edgeKey, {
              source: activity,
              target: nextEvent.activity,
              frequency: 0,
              avgDuration: 0,
              probability: 0,
            });
          }

          const edge = edges.get(edgeKey)!;
          edge.frequency++;
          if (event.durationMs) {
            edge.avgDuration = (edge.avgDuration * (edge.frequency - 1) + event.durationMs) / edge.frequency;
          }
        }
      }
    }

    for (const edge of edges.values()) {
      const sourceNode = nodes.get(edge.source);
      if (sourceNode) {
        edge.probability = edge.frequency / sourceNode.frequency;
      }
    }

    return { nodes, edges, startActivities, endActivities };
  }

  private extractVariants(events: ProcessEvent[]): ProcessVariant[] {
    const caseTraces = new Map<string, ProcessEvent[]>();
    for (const event of events) {
      if (!caseTraces.has(event.caseId)) {
        caseTraces.set(event.caseId, []);
      }
      caseTraces.get(event.caseId)!.push(event);
    }

    const variantMap = new Map<string, { trace: ProcessEvent[]; count: number; durations: number[] }>();

    for (const [caseId, trace] of caseTraces) {
      const variantKey = trace.map(e => e.activity).join('>>');
      const duration = trace.length > 1
        ? trace[trace.length - 1].timestamp.getTime() - trace[0].timestamp.getTime()
        : 0;

      if (!variantMap.has(variantKey)) {
        variantMap.set(variantKey, { trace, count: 0, durations: [] });
      }
      const variant = variantMap.get(variantKey)!;
      variant.count++;
      variant.durations.push(duration);
    }

    const totalCases = caseTraces.size;
    const variants: ProcessVariant[] = [];

    let rank = 0;
    for (const [variantKey, data] of Array.from(variantMap.entries()).sort((a, b) => b[1].count - a[1].count)) {
      const durations = data.durations;
      const avgDuration = durations.reduce((a, b) => a + b, 0) / durations.length;
      const minDuration = Math.min(...durations);
      const maxDuration = Math.max(...durations);
      const stdDevDuration = this.stdDev(durations);
      const medianDuration = this.median(durations);

      const trace: VariantTraceStep[] = data.trace.map((e, i) => ({
        activity: e.activity,
        position: i,
        isOptional: false,
        isLoop: false,
      }));

      variants.push({
        id: `variant_${rank++}`,
        organizationId: events[0]?.organizationId || '',
        processModelId: '',
        name: `Variant ${rank}`,
        trace,
        frequency: data.count,
        percentage: (data.count / totalCases) * 100,
        avgDuration,
        minDuration,
        maxDuration,
        stdDevDuration,
        medianDuration,
        isHappyPath: rank === 1,
      } as ProcessVariant);
    }

    return variants;
  }

  private buildModelData(dfg: DirectlyFollowsGraph, variants: ProcessVariant[]): ProcessModelData {
    const nodes: ProcessNode[] = [];
    const edges: ProcessEdge[] = [];

    for (const [activity, node] of dfg.nodes) {
      const isStart = dfg.startActivities.has(activity);
      const isEnd = dfg.endActivities.has(activity);

      nodes.push({
        id: `node_${activity}`,
        type: isStart ? 'start' : isEnd ? 'end' : 'task',
        label: activity,
        x: 0,
        y: 0,
        properties: {
          frequency: node.frequency,
          avgDuration: node.avgDuration,
          resources: Array.from(node.resources),
        },
      });
    }

    for (const [key, edge] of dfg.edges) {
      edges.push({
        id: `edge_${key.replace('->', '_')}`,
        source: `node_${edge.source}`,
        target: `node_${edge.target}`,
        type: 'sequence',
        frequency: edge.frequency,
        probability: edge.probability,
        avgDuration: edge.avgDuration,
      });
    }

    const startEvents = Array.from(dfg.startActivities.keys()).map(a => `node_${a}`);
    const endEvents = Array.from(dfg.endActivities.keys()).map(a => `node_${a}`);

    return { nodes, edges, startEvents, endEvents };
  }

  private async evaluateQuality(
    dfg: DirectlyFollowsGraph,
    variants: ProcessVariant[],
    algorithm: DiscoveryAlgorithm,
  ): Promise<DiscoveryQuality> {
    const totalVariants = variants.length;
    const happyPathVariant = variants.find(v => v.isHappyPath);
    const happyPathCoverage = happyPathVariant ? happyPathVariant.percentage : 0;

    let fitness = 0.8;
    let precision = 0.75;
    let generalization = 0.7;
    let simplicity = 0.85;

    if (algorithm === DiscoveryAlgorithm.INDUCTIVE) {
      fitness = 0.95;
      precision = 0.9;
      generalization = 0.85;
      simplicity = 0.8;
    } else if (algorithm === DiscoveryAlgorithm.HEURISTIC) {
      fitness = 0.85;
      precision = 0.8;
      generalization = 0.75;
      simplicity = 0.9;
    } else if (algorithm === DiscoveryAlgorithm.ALPHA) {
      fitness = 0.7;
      precision = 0.65;
      generalization = 0.6;
      simplicity = 0.95;
    }

    if (totalVariants > 100) {
      generalization *= 0.9;
      simplicity *= 0.8;
    }

    if (happyPathCoverage > 80) {
      fitness += 0.1;
      precision += 0.05;
    }

    return {
      fitness: Math.min(fitness, 1),
      precision: Math.min(precision, 1),
      generalization: Math.min(generalization, 1),
      simplicity: Math.min(simplicity, 1),
    };
  }

  private calculateAvgCaseDuration(events: ProcessEvent[]): number {
    const caseTraces = new Map<string, ProcessEvent[]>();
    for (const event of events) {
      if (!caseTraces.has(event.caseId)) {
        caseTraces.set(event.caseId, []);
      }
      caseTraces.get(event.caseId)!.push(event);
    }

    let totalDuration = 0;
    let count = 0;
    for (const trace of caseTraces.values()) {
      if (trace.length > 1) {
        const duration = trace[trace.length - 1].timestamp.getTime() - trace[0].timestamp.getTime();
        totalDuration += duration;
        count++;
      }
    }

    return count > 0 ? totalDuration / count : 0;
  }

  private stdDev(values: number[]): number {
    if (values.length === 0) return 0;
    const mean = values.reduce((a, b) => a + b, 0) / values.length;
    const variance = values.reduce((sum, v) => sum + Math.pow(v - mean, 2), 0) / values.length;
    return Math.sqrt(variance);
  }

  private median(values: number[]): number {
    const sorted = [...values].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 === 0
      ? (sorted[mid - 1] + sorted[mid]) / 2
      : sorted[mid];
  }

  async applyDiscoveryAlgorithm(
    dfg: DirectlyFollowsGraph,
    algorithm: DiscoveryAlgorithm,
    parameters?: DiscoveryParameters,
  ): Promise<ProcessModelData> {
    switch (algorithm) {
      case DiscoveryAlgorithm.ALPHA:
        return this.applyAlphaAlgorithm(dfg);
      case DiscoveryAlgorithm.HEURISTIC:
        return this.applyHeuristicAlgorithm(dfg, parameters);
      case DiscoveryAlgorithm.INDUCTIVE:
        return this.applyInductiveAlgorithm(dfg);
      case DiscoveryAlgorithm.FUZZY:
        return this.applyFuzzyAlgorithm(dfg, parameters);
      case DiscoveryAlgorithm.SPLIT_MINER:
        return this.applySplitMinerAlgorithm(dfg, parameters);
      default:
        return this.buildModelData(dfg, []);
    }
  }

  private applyAlphaAlgorithm(dfg: DirectlyFollowsGraph): ProcessModelData {
    return this.buildModelData(dfg, []);
  }

  private applyHeuristicAlgorithm(
    dfg: DirectlyFollowsGraph,
    parameters?: DiscoveryParameters,
  ): ProcessModelData {
    const threshold = parameters?.dependencyThreshold || 0.5;
    const filteredEdges = new Map<string, DFGEdge>();

    for (const [key, edge] of dfg.edges) {
      if (edge.probability >= threshold) {
        filteredEdges.set(key, edge);
      }
    }

    const filteredDfg: DirectlyFollowsGraph = {
      nodes: dfg.nodes,
      edges: filteredEdges,
      startActivities: dfg.startActivities,
      endActivities: dfg.endActivities,
    };

    return this.buildModelData(filteredDfg, []);
  }

  private applyInductiveAlgorithm(dfg: DirectlyFollowsGraph): ProcessModelData {
    return this.buildModelData(dfg, []);
  }

  private applyFuzzyAlgorithm(
    dfg: DirectlyFollowsGraph,
    parameters?: DiscoveryParameters,
  ): ProcessModelData {
    return this.buildModelData(dfg, []);
  }

  private applySplitMinerAlgorithm(
    dfg: DirectlyFollowsGraph,
    parameters?: DiscoveryParameters,
  ): ProcessModelData {
    return this.buildModelData(dfg, []);
  }

  async saveDiscoveredModel(
    organizationId: string,
    name: string,
    result: DiscoveryResult,
    algorithm: DiscoveryAlgorithm,
    parameters?: DiscoveryParameters,
  ): Promise<ProcessModel> {
    const model = this.modelRepo.create({
      organizationId,
      name,
      processType: 'discovered',
      modelType: ProcessModelType.DIRECTLY_FOLLOWS,
      discoveryAlgorithm: algorithm,
      modelData: result.modelData,
      discoveryParams: parameters,
      statistics: result.statistics as any,
      fitness: result.quality.fitness,
      precision: result.quality.precision,
      generalization: result.quality.generalization,
      simplicity: result.quality.simplicity,
      instanceCount: result.statistics.totalCases,
      eventCount: result.statistics.totalEvents,
      variantCount: result.statistics.totalVariants,
      status: ProcessModelStatus.ACTIVE,
      version: 1,
    });

    return this.modelRepo.save(model);
  }

  async compareModels(
    modelA: ProcessModel,
    modelB: ProcessModel,
  ): Promise<{
    structuralSimilarity: number;
    behavioralSimilarity: number;
    addedActivities: string[];
    removedActivities: string[];
    changedFlows: ChangedFlow[];
  }> {
    const nodesA = new Set((modelA.modelData?.nodes || []).map(n => n.label));
    const nodesB = new Set((modelB.modelData?.nodes || []).map(n => n.label));

    const addedActivities = Array.from(nodesB).filter(n => !nodesA.has(n));
    const removedActivities = Array.from(nodesA).filter(n => !nodesB.has(n));
    const commonActivities = Array.from(nodesA).filter(n => nodesB.has(n));

    const edgesA = new Set((modelA.modelData?.edges || []).map(e => `${e.source}->${e.target}`));
    const edgesB = new Set((modelB.modelData?.edges || []).map(e => `${e.source}->${e.target}`));

    const changedFlows: ChangedFlow[] = [];
    for (const edge of edgesA) {
      if (!edgesB.has(edge)) {
        changedFlows.push({ flow: edge, type: 'removed' });
      }
    }
    for (const edge of edgesB) {
      if (!edgesA.has(edge)) {
        changedFlows.push({ flow: edge, type: 'added' });
      }
    }

    const structuralSimilarity = commonActivities.length / Math.max(nodesA.size, nodesB.size, 1);
    const behavioralSimilarity = 1 - changedFlows.length / Math.max(edgesA.size, edgesB.size, 1);

    return {
      structuralSimilarity,
      behavioralSimilarity,
      addedActivities,
      removedActivities,
      changedFlows,
    };
  }
}

interface ChangedFlow {
  flow: string;
  type: 'added' | 'removed' | 'modified';
}