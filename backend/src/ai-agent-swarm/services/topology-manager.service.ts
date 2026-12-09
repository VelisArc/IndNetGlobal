import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';

import { Topology } from '../entities/topology.entity';

interface TopologyTemplate {
  name: string;
  type: string;
  description: string;
  structure: any;
  routingRules?: any;
  consensusConfig?: any;
  communicationProtocol?: any;
  failureHandling?: any;
}

@Injectable()
export class TopologyManagerService implements OnModuleInit {
  private readonly logger = new Logger(TopologyManagerService.name);
  private readonly builtInTopologies: Map<string, TopologyTemplate> = new Map();

  constructor(
    @InjectRepository(Topology)
    private readonly topologyRepo: Repository<Topology>,
    private readonly configService: ConfigService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async onModuleInit() {
    try {
      await this.registerBuiltInTopologies();
      this.logger.log('Topology Manager initialized');
    } catch (error) {
      this.logger.warn(`Non-fatal onModuleInit error: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  private async registerBuiltInTopologies(): Promise<void> {
    const topologies: TopologyTemplate[] = [
      {
        name: 'Sequential Pipeline',
        type: 'sequential',
        description: 'Agents execute in a linear sequence, each passing output to the next',
        structure: {
          type: 'sequential',
          agents: [],
          steps: [],
        },
        routingRules: { mode: 'sequential', passContext: true },
        consensusConfig: { required: false },
        communicationProtocol: { type: 'direct', serialization: 'json' },
        failureHandling: { strategy: 'stop_on_failure', retryAttempts: 2 },
      },
      {
        name: 'Parallel Fan-Out',
        type: 'parallel',
        description: 'Multiple agents execute simultaneously on the same input',
        structure: {
          type: 'parallel',
          agents: [],
          aggregator: 'merge',
        },
        routingRules: { mode: 'broadcast', aggregation: 'merge_results' },
        consensusConfig: { required: false },
        communicationProtocol: { type: 'broadcast', serialization: 'json' },
        failureHandling: { strategy: 'continue_on_failure', aggregatePartial: true },
      },
      {
        name: 'Hierarchical Tree',
        type: 'hierarchical',
        description: 'Agents organized in levels with parent-child relationships',
        structure: {
          type: 'hierarchical',
          levels: [
            { name: 'coordinator', agents: [], role: 'orchestrate' },
            { name: 'workers', agents: [], role: 'execute' },
            { name: 'validators', agents: [], role: 'verify' },
          ],
        },
        routingRules: { mode: 'hierarchical', upwardFlow: 'results', downwardFlow: 'instructions' },
        consensusConfig: { required: true, threshold: 0.66, algorithm: 'weighted_voting' },
        communicationProtocol: { type: 'tree', serialization: 'json' },
        failureHandling: { strategy: 'retry_level', fallbackAgents: true },
      },
      {
        name: 'Mesh Network',
        type: 'mesh',
        description: 'All agents can communicate with each other directly',
        structure: {
          type: 'mesh',
          agents: [],
          connections: 'full',
        },
        routingRules: { mode: 'peer_to_peer', discovery: 'dynamic' },
        consensusConfig: { required: true, threshold: 0.51, algorithm: 'majority_voting' },
        communicationProtocol: { type: 'gossip', serialization: 'json', ttl: 3 },
        failureHandling: { strategy: 'reroute', selfHealing: true },
      },
      {
        name: 'Map-Reduce',
        type: 'map_reduce',
        description: 'Map phase processes data in parallel, reduce phase aggregates results',
        structure: {
          type: 'map_reduce',
          mappers: [],
          reducer: null,
          combiner: null,
        },
        routingRules: { mode: 'map_reduce', partitionStrategy: 'hash' },
        consensusConfig: { required: false },
        communicationProtocol: { type: 'shuffle', serialization: 'json' },
        failureHandling: { strategy: 'retry_mapper', speculativeExecution: true },
      },
      {
        name: 'Pipeline with Feedback',
        type: 'pipeline_feedback',
        description: 'Sequential pipeline with feedback loops for iterative refinement',
        structure: {
          type: 'pipeline_feedback',
          stages: [],
          feedbackLoops: [],
          maxIterations: 3,
        },
        routingRules: { mode: 'pipeline', feedback: true, convergenceCheck: 'similarity' },
        consensusConfig: { required: true, threshold: 0.8, algorithm: 'convergence' },
        communicationProtocol: { type: 'pipeline', serialization: 'json', feedbackChannel: true },
        failureHandling: { strategy: 'rollback_stage', maxRetries: 2 },
      },
      {
        name: 'Swarm Intelligence',
        type: 'swarm_intelligence',
        description: 'Agents exhibit emergent behavior through local interactions',
        structure: {
          type: 'swarm_intelligence',
          agents: [],
          pheromoneTrails: {},
          neighborhoodRadius: 2,
        },
        routingRules: { mode: 'stigmergic', pheromoneEvaporation: 0.1 },
        consensusConfig: { required: true, threshold: 0.6, algorithm: 'pheromone_based' },
        communicationProtocol: { type: 'indirect', serialization: 'json', medium: 'shared_environment' },
        failureHandling: { strategy: 'redundancy', agentReplacement: true },
      },
      {
        name: 'Debate Council',
        type: 'debate',
        description: 'Agents debate a topic, presenting arguments and counter-arguments',
        structure: {
          type: 'debate',
          participants: [],
          moderator: null,
          rounds: 3,
          positions: ['pro', 'con', 'neutral'],
        },
        routingRules: { mode: 'structured_debate', turnBased: true },
        consensusConfig: { required: true, threshold: 0.66, algorithm: 'argument_weighting' },
        communicationProtocol: { type: 'forum', serialization: 'json', threads: true },
        failureHandling: { strategy: 'continue', missingArguments: 'neutral' },
      },
      {
        name: 'Ensemble Voting',
        type: 'ensemble',
        description: 'Multiple agents vote on decisions with weighted expertise',
        structure: {
          type: 'ensemble',
          voters: [],
          weights: {},
          tieBreaker: 'highest_weight',
        },
        routingRules: { mode: 'voting', secretBallot: false },
        consensusConfig: { required: true, threshold: 0.51, algorithm: 'weighted_majority' },
        communicationProtocol: { type: 'ballot', serialization: 'json' },
        failureHandling: { strategy: 'exclude_failed', recalculateWeights: true },
      },
      {
        name: 'Research Team',
        type: 'research_team',
        description: 'Collaborative research with specialized roles',
        structure: {
          type: 'research_team',
          roles: {
            researcher: [],
            analyst: [],
            synthesizer: [],
            reviewer: [],
          },
          workflow: ['research', 'analyze', 'synthesize', 'review'],
        },
        routingRules: { mode: 'role_based', handoffs: true },
        consensusConfig: { required: true, threshold: 0.75, algorithm: 'peer_review' },
        communicationProtocol: { type: 'workspace', serialization: 'json', sharedDocs: true },
        failureHandling: { strategy: 'reassign_role', backupAgents: true },
      },
    ];

    for (const topology of topologies) {
      const key = topology.name.toLowerCase().replace(/\s+/g, '_');
      this.builtInTopologies.set(key, topology);
      await this.upsertTopology(topology, key);
    }

    this.logger.log(`Registered ${topologies.length} built-in topologies`);
  }

  private async upsertTopology(template: TopologyTemplate, templateId: string): Promise<Topology> {
    let topology = await this.topologyRepo.findOne({ where: { name: template.name, isBuiltIn: true } });

    if (!topology) {
      topology = this.topologyRepo.create({ topologyId: require('crypto').randomUUID() });
    }

    Object.assign(topology, {
      tenantId: topology.tenantId || 'system',
      name: template.name,
      description: template.description,
      type: template.type,
      structure: template.structure,
      routingRules: template.routingRules,
      consensusConfig: template.consensusConfig,
      communicationProtocol: template.communicationProtocol,
      failureHandling: template.failureHandling,
      isActive: true,
      isBuiltIn: true,
    });

    return this.topologyRepo.save(topology);
  }

  async createTopology(tenantId: string, config: Partial<Topology>): Promise<Topology> {
    const topology = this.topologyRepo.create({
      ...config,
      topologyId: require('crypto').randomUUID(),
      tenantId,
      isBuiltIn: false,
      isActive: true,
    });

    return this.topologyRepo.save(topology);
  }

  async getTopology(topologyId: string): Promise<Topology | null> {
    return this.topologyRepo.findOne({ where: { topologyId } });
  }

  async getTopologies(tenantId: string, filters: { type?: string; isBuiltIn?: boolean } = {}): Promise<Topology[]> {
    const query = this.topologyRepo.createQueryBuilder('t')
      .where('(t.tenantId = :tenantId OR t.isBuiltIn = true)', { tenantId })
      .andWhere('t.isActive = true');

    if (filters.type) query.andWhere('t.type = :type', { type: filters.type });
    if (filters.isBuiltIn !== undefined) query.andWhere('t.isBuiltIn = :isBuiltIn', { isBuiltIn: filters.isBuiltIn });

    return query.orderBy('t.usageCount', 'DESC').getMany();
  }

  async updateTopology(topologyId: string, updates: Partial<Topology>): Promise<Topology> {
    const topology = await this.topologyRepo.findOne({ where: { topologyId } });
    if (!topology) throw new Error(`Topology ${topologyId} not found`);

    Object.assign(topology, updates);
    return this.topologyRepo.save(topology);
  }

  async deleteTopology(topologyId: string): Promise<void> {
    const topology = await this.topologyRepo.findOne({ where: { topologyId } });
    if (!topology) throw new Error(`Topology ${topologyId} not found`);
    if (topology.isBuiltIn) throw new Error('Cannot delete built-in topology');

    await this.topologyRepo.remove(topology);
  }

  async validateTopology(topologyId: string, agentIds: string[]): Promise<{ valid: boolean; errors: string[] }> {
    const topology = await this.getTopology(topologyId);
    if (!topology) return { valid: false, errors: ['Topology not found'] };

    const errors: string[] = [];
    const structure = topology.structure;

    if (structure.type === 'sequential') {
      const requiredAgents = structure.agents?.length || structure.steps?.length || 0;
      if (agentIds.length < requiredAgents) {
        errors.push(`Sequential topology requires at least ${requiredAgents} agents, got ${agentIds.length}`);
      }
    } else if (structure.type === 'parallel') {
      if (agentIds.length < 2) {
        errors.push('Parallel topology requires at least 2 agents');
      }
    } else if (structure.type === 'hierarchical') {
      const totalRequired = structure.levels?.reduce((sum: number, level: any) => sum + (level.agents?.length || 0), 0) || 0;
      if (agentIds.length < totalRequired) {
        errors.push(`Hierarchical topology requires ${totalRequired} agents across levels, got ${agentIds.length}`);
      }
    } else if (structure.type === 'map_reduce') {
      if ((structure.mappers?.length || 0) < 1) {
        errors.push('Map-Reduce topology requires at least 1 mapper');
      }
      if (!structure.reducer) {
        errors.push('Map-Reduce topology requires a reducer');
      }
    }

    return { valid: errors.length === 0, errors };
  }

  async recommendTopology(requirements: {
    taskType: string;
    agentCount: number;
    parallelism: 'low' | 'medium' | 'high';
    consensusRequired: boolean;
    faultTolerance: 'low' | 'medium' | 'high';
  }): Promise<Topology[]> {
    const allTopologies = await this.getTopologies('', { isBuiltIn: true });
    const scored = allTopologies.map(t => ({
      topology: t,
      score: this.calculateTopologyScore(t, requirements),
    }));

    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, 3).map(s => s.topology);
  }

  private calculateTopologyScore(topology: Topology, requirements: any): number {
    let score = 0;
    const structure = topology.structure;

    if (requirements.parallelism === 'high' && ['parallel', 'mesh', 'map_reduce'].includes(structure.type)) score += 30;
    if (requirements.parallelism === 'low' && ['sequential', 'pipeline_feedback'].includes(structure.type)) score += 30;

    if (requirements.consensusRequired && topology.consensusConfig?.required) score += 25;
    if (!requirements.consensusRequired && !topology.consensusConfig?.required) score += 10;

    if (requirements.faultTolerance === 'high' && ['mesh', 'swarm_intelligence'].includes(structure.type)) score += 25;
    if (requirements.faultTolerance === 'low' && ['sequential'].includes(structure.type)) score += 10;

    if (requirements.agentCount > 5 && ['mesh', 'hierarchical', 'swarm_intelligence'].includes(structure.type)) score += 20;
    if (requirements.agentCount <= 3 && ['sequential', 'parallel', 'ensemble'].includes(structure.type)) score += 20;

    return score;
  }

  getBuiltInTopologies(): TopologyTemplate[] {
    return Array.from(this.builtInTopologies.values());
  }

  getTemplate(topologyId: string): TopologyTemplate | undefined {
    return this.builtInTopologies.get(topologyId);
  }

  async incrementUsage(topologyId: string): Promise<void> {
    await this.topologyRepo.increment({ topologyId }, 'usageCount', 1);
  }
}