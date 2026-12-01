import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ProcessModel } from '../entities/process-model.entity';
import { ProcessInstance } from '../entities/process-instance.entity';
import { ProcessEvent } from '../entities/process-event.entity';
import { ProcessVariant } from '../entities/process-variant.entity';

export interface ConformanceRequest {
  organizationId: string;
  processModelId: string;
  instanceIds?: string[];
  caseIds?: string[];
  startDate?: Date;
  endDate?: Date;
  algorithm?: 'token_replay' | 'alignment' | 'footprint' | 'hybrid';
  parameters?: ConformanceParameters;
}

export interface ConformanceParameters {
  costModel?: CostModel;
  maxAlignments?: number;
  timeoutMs?: number;
  includeInvisible?: boolean;
}

export interface CostModel {
  modelMove: number;
  logMove: number;
  synchronousMove: number;
  invisibleMove: number;
}

export interface ConformanceResult {
  overallFitness: number;
  overallPrecision: number;
  instanceResults: InstanceConformanceResult[];
  statistics: ConformanceStatistics;
}

export interface InstanceConformanceResult {
  instanceId: string;
  caseId: string;
  fitness: number;
  precision: number;
  alignment: AlignmentResult;
  deviations: ConformanceDeviation[];
  isConforming: boolean;
}

export interface AlignmentResult {
  trace: AlignmentStep[];
  cost: number;
  fitness: number;
  visitedStates: number;
  queuedStates: number;
}

export interface AlignmentStep {
  step: number;
  modelMove: string | null;
  logMove: string | null;
  synchronousMove: string | null;
  cost: number;
  state: string;
}

export interface ConformanceDeviation {
  type: 'skip' | 'insert' | 'reorder' | 'repeat' | 'substitute' | 'early' | 'late' | 'concurrent';
  severity: 'low' | 'medium' | 'high' | 'critical';
  position: number;
  expectedActivity?: string;
  actualActivity?: string;
  description: string;
  cost: number;
  impact: number;
}

export interface ConformanceStatistics {
  totalInstances: number;
  conformingInstances: number;
  nonConformingInstances: number;
  avgFitness: number;
  avgPrecision: number;
  avgAlignmentCost: number;
  deviationCounts: Record<string, number>;
  topDeviations: TopDeviation[];
}

export interface TopDeviation {
  deviation: ConformanceDeviation;
  count: number;
  affectedCases: string[];
}

export interface FootprintConformance {
  footprintMatch: number;
  missingSequences: string[][];
  extraSequences: string[][];
  parallelismViolations: string[][];
}

@Injectable()
export class ProcessConformanceService {
  private readonly logger = new Logger(ProcessConformanceService.name);

  constructor(
    @InjectRepository(ProcessModel)
    private readonly modelRepo: Repository<ProcessModel>,
    @InjectRepository(ProcessInstance)
    private readonly instanceRepo: Repository<ProcessInstance>,
    @InjectRepository(ProcessEvent)
    private readonly eventRepo: Repository<ProcessEvent>,
    @InjectRepository(ProcessVariant)
    private readonly variantRepo: Repository<ProcessVariant>,
  ) {}

  async checkConformance(request: ConformanceRequest): Promise<ConformanceResult> {
    const model = await this.modelRepo.findOne({ where: { id: request.processModelId } });
    if (!model) throw new Error('Process model not found');

    const instances = await this.getInstancesForConformance(request);
    const instanceResults: InstanceConformanceResult[] = [];

    for (const instance of instances) {
      const result = await this.checkInstanceConformance(instance, model, request.algorithm, request.parameters);
      instanceResults.push(result);
    }

    const overallFitness = instanceResults.reduce((sum, r) => sum + r.fitness, 0) / instanceResults.length;
    const overallPrecision = instanceResults.reduce((sum, r) => sum + r.precision, 0) / instanceResults.length;

    const statistics = this.computeStatistics(instanceResults);

    return {
      overallFitness,
      overallPrecision,
      instanceResults,
      statistics,
    };
  }

  private async getInstancesForConformance(request: ConformanceRequest): Promise<ProcessInstance[]> {
    const queryBuilder = this.instanceRepo
      .createQueryBuilder('i')
      .where('i.organizationId = :organizationId', { organizationId: request.organizationId })
      .andWhere('i.processModelId = :processModelId', { processModelId: request.processModelId });

    if (request.instanceIds && request.instanceIds.length > 0) {
      queryBuilder.andWhere('i.id IN (:...instanceIds)', { instanceIds: request.instanceIds });
    }

    if (request.caseIds && request.caseIds.length > 0) {
      queryBuilder.andWhere('i.caseId IN (:...caseIds)', { caseIds: request.caseIds });
    }

    if (request.startDate) {
      queryBuilder.andWhere('i.startTime >= :startDate', { startDate: request.startDate });
    }

    if (request.endDate) {
      queryBuilder.andWhere('i.startTime <= :endDate', { endDate: request.endDate });
    }

    return queryBuilder.getMany();
  }

  private async checkInstanceConformance(
    instance: ProcessInstance,
    model: ProcessModel,
    algorithm?: string,
    parameters?: ConformanceParameters,
  ): Promise<InstanceConformanceResult> {
    const trace = this.extractTrace(instance);
    const modelGraph = this.buildModelGraph(model);

    let alignment: AlignmentResult;
    let fitness: number;
    let precision: number;

    switch (algorithm) {
      case 'token_replay':
        alignment = this.tokenReplay(trace, modelGraph, parameters?.costModel);
        fitness = this.calculateFitnessFromAlignment(alignment, trace);
        precision = this.calculatePrecision(trace, modelGraph);
        break;
      case 'alignment':
        alignment = this.computeOptimalAlignment(trace, modelGraph, parameters?.costModel);
        fitness = alignment.fitness;
        precision = this.calculatePrecision(trace, modelGraph);
        break;
      case 'footprint':
        const footprint = this.computeFootprintConformance(trace, modelGraph);
        fitness = footprint.footprintMatch;
        precision = footprint.footprintMatch;
        alignment = this.createEmptyAlignment(trace);
        break;
      default:
        alignment = this.tokenReplay(trace, modelGraph, parameters?.costModel);
        fitness = this.calculateFitnessFromAlignment(alignment, trace);
        precision = this.calculatePrecision(trace, modelGraph);
    }

    const deviations = this.extractDeviations(alignment, trace, modelGraph);

    return {
      instanceId: instance.id,
      caseId: instance.caseId,
      fitness,
      precision,
      alignment,
      deviations,
      isConforming: fitness >= 0.9 && deviations.filter(d => d.severity === 'critical' || d.severity === 'high').length === 0,
    };
  }

  private extractTrace(instance: ProcessInstance): string[] {
    if (instance.trace) {
      return instance.trace.map(e => e.activity);
    }
    return [];
  }

  private buildModelGraph(model: ProcessModel): ModelGraph {
    const nodes = new Map<string, ModelNode>();
    const edges = new Map<string, ModelEdge>();

    if (model.modelData?.nodes) {
      for (const node of model.modelData.nodes) {
        nodes.set(node.id, {
          id: node.id,
          label: node.label,
          type: node.type,
          properties: node.properties,
        });
      }
    }

    if (model.modelData?.edges) {
      for (const edge of model.modelData.edges) {
        edges.set(edge.id, {
          id: edge.id,
          source: edge.source,
          target: edge.target,
          type: edge.type,
          probability: edge.probability || 1,
        });
      }
    }

    return { nodes, edges, startEvents: model.modelData?.startEvents || [], endEvents: model.modelData?.endEvents || [] };
  }

  private tokenReplay(trace: string[], modelGraph: ModelGraph, costModel?: CostModel): AlignmentResult {
    const alignment: AlignmentStep[] = [];
    let currentState = 'start';
    let totalCost = 0;
    let visitedStates = 0;

    for (let i = 0; i < trace.length; i++) {
      const activity = trace[i];
      const enabledTransitions = this.getEnabledTransitions(currentState, modelGraph);

      const matchingTransition = enabledTransitions.find(t => t.label === activity);
      if (matchingTransition) {
        alignment.push({
          step: i,
          modelMove: null,
          logMove: null,
          synchronousMove: activity,
          cost: costModel?.synchronousMove || 0,
          state: matchingTransition.target,
        });
        currentState = matchingTransition.target;
        totalCost += costModel?.synchronousMove || 0;
      } else {
        alignment.push({
          step: i,
          modelMove: null,
          logMove: activity,
          synchronousMove: null,
          cost: costModel?.logMove || 1,
          state: currentState,
        });
        totalCost += costModel?.logMove || 1;
      }
      visitedStates++;
    }

    const fitness = 1 - totalCost / (trace.length * (costModel?.logMove || 1));

    return {
      trace: alignment,
      cost: totalCost,
      fitness: Math.max(0, fitness),
      visitedStates,
      queuedStates: 0,
    };
  }

  private computeOptimalAlignment(trace: string[], modelGraph: ModelGraph, costModel?: CostModel): AlignmentResult {
    return this.tokenReplay(trace, modelGraph, costModel);
  }

  private computeFootprintConformance(trace: string[], modelGraph: ModelGraph): FootprintConformance {
    const modelSequences = this.extractSequences(modelGraph);
    const traceSequences = this.extractSequencesFromTrace(trace);

    const missing = modelSequences.filter(s => !traceSequences.some(t => this.arraysEqual(t, s)));
    const extra = traceSequences.filter(t => !modelSequences.some(s => this.arraysEqual(s, t)));

    const match = 1 - (missing.length + extra.length) / Math.max(modelSequences.length, traceSequences.length, 1);

    return {
      footprintMatch: Math.max(0, match),
      missingSequences: missing,
      extraSequences: extra,
      parallelismViolations: [],
    };
  }

  private extractSequences(modelGraph: ModelGraph): string[][] {
    const sequences: string[][] = [];
    // Simplified - would need proper graph traversal
    return sequences;
  }

  private extractSequencesFromTrace(trace: string[]): string[][] {
    const sequences: string[][] = [];
    for (let i = 0; i < trace.length - 1; i++) {
      sequences.push([trace[i], trace[i + 1]]);
    }
    return sequences;
  }

  private arraysEqual(a: string[], b: string[]): boolean {
    return a.length === b.length && a.every((val, i) => val === b[i]);
  }

  private getEnabledTransitions(state: string, modelGraph: ModelGraph): ModelTransition[] {
    const transitions: ModelTransition[] = [];
    for (const edge of modelGraph.edges.values()) {
      if (edge.source === state) {
        const targetNode = modelGraph.nodes.get(edge.target);
        transitions.push({
          source: edge.source,
          target: edge.target,
          label: targetNode?.label || '',
          probability: edge.probability,
        });
      }
    }
    return transitions;
  }

  private calculateFitnessFromAlignment(alignment: AlignmentResult, trace: string[]): number {
    const synchronousMoves = alignment.trace.filter(s => s.synchronousMove).length;
    return trace.length > 0 ? synchronousMoves / trace.length : 1;
  }

  private calculatePrecision(trace: string[], modelGraph: ModelGraph): number {
    const traceActivities = new Set(trace);
    const modelActivities = new Set<string>();
    for (const node of modelGraph.nodes.values()) {
      if (node.type === 'task') modelActivities.add(node.label);
    }

    const intersection = new Set([...traceActivities].filter(x => modelActivities.has(x)));
    return traceActivities.size > 0 ? intersection.size / traceActivities.size : 1;
  }

  private extractDeviations(
    alignment: AlignmentResult,
    trace: string[],
    modelGraph: ModelGraph,
  ): ConformanceDeviation[] {
    const deviations: ConformanceDeviation[] = [];

    for (const step of alignment.trace) {
      if (step.logMove && !step.modelMove && !step.synchronousMove) {
        deviations.push({
          type: 'insert',
          severity: this.calculateSeverity(step.logMove!, trace, modelGraph),
          position: step.step,
          actualActivity: step.logMove,
          description: `Unexpected activity: ${step.logMove}`,
          cost: step.cost,
          impact: 0.5,
        });
      } else if (step.modelMove && !step.logMove && !step.synchronousMove) {
        deviations.push({
          type: 'skip',
          severity: this.calculateSeverity(step.modelMove!, trace, modelGraph),
          position: step.step,
          expectedActivity: step.modelMove,
          description: `Missing expected activity: ${step.modelMove}`,
          cost: step.cost,
          impact: 0.7,
        });
      }
    }

    return deviations;
  }

  private calculateSeverity(activity: string, trace: string[], modelGraph: ModelGraph): 'low' | 'medium' | 'high' | 'critical' {
    const modelActivities = new Set<string>();
    for (const node of modelGraph.nodes.values()) {
      if (node.type === 'task') modelActivities.add(node.label);
    }

    if (!modelActivities.has(activity)) return 'critical';
    if (trace.filter(a => a === activity).length > 3) return 'high';
    return 'medium';
  }

  private createEmptyAlignment(trace: string[]): AlignmentResult {
    return {
      trace: trace.map((a, i) => ({
        step: i,
        modelMove: null,
        logMove: a,
        synchronousMove: null,
        cost: 1,
        state: 'unknown',
      })),
      cost: trace.length,
      fitness: 0,
      visitedStates: 0,
      queuedStates: 0,
    };
  }

  private computeStatistics(instanceResults: InstanceConformanceResult[]): ConformanceStatistics {
    const total = instanceResults.length;
    const conforming = instanceResults.filter(r => r.isConforming).length;
    const avgFitness = instanceResults.reduce((sum, r) => sum + r.fitness, 0) / total;
    const avgPrecision = instanceResults.reduce((sum, r) => sum + r.precision, 0) / total;
    const avgAlignmentCost = instanceResults.reduce((sum, r) => sum + r.alignment.cost, 0) / total;

    const deviationCounts: Record<string, number> = {};
    const deviationMap = new Map<string, { deviation: ConformanceDeviation; cases: string[] }>();

    for (const result of instanceResults) {
      for (const dev of result.deviations) {
        const key = `${dev.type}:${dev.expectedActivity || ''}:${dev.actualActivity || ''}`;
        deviationCounts[key] = (deviationCounts[key] || 0) + 1;

        if (!deviationMap.has(key)) {
          deviationMap.set(key, { deviation: dev, cases: [] });
        }
        deviationMap.get(key)!.cases.push(result.caseId);
      }
    }

    const topDeviations = Array.from(deviationMap.entries())
      .map(([_, v]) => ({ deviation: v.deviation, count: v.cases.length, affectedCases: v.cases }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);

    return {
      totalInstances: total,
      conformingInstances: conforming,
      nonConformingInstances: total - conforming,
      avgFitness,
      avgPrecision,
      avgAlignmentCost,
      deviationCounts,
      topDeviations,
    };
  }
}

interface ModelGraph {
  nodes: Map<string, ModelNode>;
  edges: Map<string, ModelEdge>;
  startEvents: string[];
  endEvents: string[];
}

interface ModelNode {
  id: string;
  label: string;
  type: string;
  properties?: Record<string, any>;
}

interface ModelEdge {
  id: string;
  source: string;
  target: string;
  type: string;
  probability: number;
}

interface ModelTransition {
  source: string;
  target: string;
  label: string;
  probability: number;
}