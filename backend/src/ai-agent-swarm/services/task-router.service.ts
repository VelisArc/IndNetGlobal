import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';

import { AgentTask } from '../entities/agent-task.entity';
import { Agent } from '../entities/agent.entity';
import { AgentSkill } from '../entities/agent-skill.entity';
import { AgentRegistryService } from './agent-registry.service';

interface RoutingRule {
  taskType: string;
  requiredSkills: string[];
  preferredAgents?: string[];
  excludedAgents?: string[];
  maxConcurrency: number;
  priority: number;
  fallbackStrategy: 'queue' | 'reject' | 'escalate' | 'random';
}

interface RoutingDecision {
  agentId: string;
  reason: string;
  confidence: number;
  estimatedDuration: number;
  queuePosition?: number;
}

interface AgentLoad {
  agentId: string;
  activeTasks: number;
  queuedTasks: number;
  avgTaskDuration: number;
  successRate: number;
  currentLoad: number;
}

@Injectable()
export class TaskRouterService {
  private readonly logger = new Logger(TaskRouterService.name);
  private readonly routingRules: Map<string, RoutingRule> = new Map();
  private readonly agentLoads: Map<string, AgentLoad> = new Map();

  constructor(
    @InjectRepository(AgentTask)
    private readonly taskRepo: Repository<AgentTask>,
    @InjectRepository(Agent)
    private readonly agentRepo: Repository<Agent>,
    @InjectRepository(AgentSkill)
    private readonly skillRepo: Repository<AgentSkill>,
    private readonly agentRegistry: AgentRegistryService,
    private readonly configService: ConfigService,
    private readonly eventEmitter: EventEmitter2,
    @InjectQueue('agent-execution')
    private readonly executionQueue: Queue,
  ) {
    this.initializeRoutingRules();
  }

  private initializeRoutingRules(): void {
    const rules: RoutingRule[] = [
      { taskType: 'analysis', requiredSkills: ['analysis'], maxConcurrency: 3, priority: 5, fallbackStrategy: 'queue' },
      { taskType: 'forecasting', requiredSkills: ['forecasting'], maxConcurrency: 2, priority: 4, fallbackStrategy: 'queue' },
      { taskType: 'optimization', requiredSkills: ['optimization'], maxConcurrency: 2, priority: 5, fallbackStrategy: 'queue' },
      { taskType: 'monitoring', requiredSkills: ['monitoring'], maxConcurrency: 5, priority: 3, fallbackStrategy: 'random' },
      { taskType: 'audit', requiredSkills: ['auditing'], maxConcurrency: 2, priority: 4, fallbackStrategy: 'queue' },
      { taskType: 'coordination', requiredSkills: ['coordination'], maxConcurrency: 3, priority: 4, fallbackStrategy: 'queue' },
      { taskType: 'planning', requiredSkills: ['planning'], maxConcurrency: 2, priority: 4, fallbackStrategy: 'queue' },
      { taskType: 'inspection', requiredSkills: ['inspection'], maxConcurrency: 3, priority: 3, fallbackStrategy: 'queue' },
      { taskType: 'extraction', requiredSkills: ['extraction'], maxConcurrency: 3, priority: 3, fallbackStrategy: 'queue' },
      { taskType: 'generation', requiredSkills: ['generation'], maxConcurrency: 2, priority: 3, fallbackStrategy: 'queue' },
      { taskType: 'validation', requiredSkills: ['validation'], maxConcurrency: 3, priority: 4, fallbackStrategy: 'queue' },
      { taskType: 'routing', requiredSkills: ['routing'], maxConcurrency: 5, priority: 3, fallbackStrategy: 'random' },
      { taskType: 'swarm_step', requiredSkills: [], maxConcurrency: 10, priority: 5, fallbackStrategy: 'queue' },
    ];

    for (const rule of rules) {
      this.routingRules.set(rule.taskType, rule);
    }
  }

  async routeTask(task: AgentTask): Promise<RoutingDecision> {
    const rule = this.routingRules.get(task.type);
    if (!rule) {
      return this.fallbackRouting(task);
    }

    const availableAgents = await this.getAvailableAgents(task, rule);
    if (availableAgents.length === 0) {
      return this.handleNoAgentsAvailable(task, rule);
    }

    const scoredAgents = await this.scoreAgents(availableAgents, task, rule);
    const bestAgent = scoredAgents[0];

    await this.updateAgentLoad(bestAgent.agentId, 1);

    return {
      agentId: bestAgent.agentId,
      reason: bestAgent.reason,
      confidence: bestAgent.score,
      estimatedDuration: bestAgent.estimatedDuration,
    };
  }

  private async getAvailableAgents(task: AgentTask, rule: RoutingRule): Promise<Agent[]> {
    const query = this.agentRepo.createQueryBuilder('a')
      .where('a.isActive = true')
      .andWhere('a.status = :status', { status: 'active' });

    if (rule.requiredSkills.length > 0) {
      const agentsWithSkills = await this.getAgentsWithSkills(rule.requiredSkills);
      query.andWhere('a.agentId IN (:...agentIds)', { agentIds: agentsWithSkills });
    }

    if (rule.preferredAgents?.length) {
      query.andWhere('a.agentId IN (:...preferred)', { preferred: rule.preferredAgents });
    }

    if (rule.excludedAgents?.length) {
      query.andWhere('a.agentId NOT IN (:...excluded)', { excluded: rule.excludedAgents });
    }

    if (task.agentId) {
      query.andWhere('a.agentId = :agentId', { agentId: task.agentId });
    }

    if (task.swarmId) {
      query.andWhere('a.agentId IN (SELECT unnest(s.agentIds) FROM ai_swarms s WHERE s.swarmId = :swarmId)', { swarmId: task.swarmId });
    }

    return query.limit(50).getMany();
  }

  private async getAgentsWithSkills(skills: string[]): Promise<string[]> {
    const agents = await this.agentRepo
      .createQueryBuilder('a')
      .where('a.isActive = true')
      .andWhere('a.configuration->\'skills\' @> :skills', { skills: JSON.stringify(skills) })
      .select('a.agentId')
      .getRawMany();

    return agents.map(a => a.agentId);
  }

  private async scoreAgents(agents: Agent[], task: AgentTask, rule: RoutingRule): Promise<Array<{ agentId: string; score: number; reason: string; estimatedDuration: number }>> {
    const scored = [];

    for (const agent of agents) {
      const load = this.agentLoads.get(agent.agentId) || { currentLoad: 0, activeTasks: 0, avgTaskDuration: 30000, successRate: 1 };
      const capacity = rule.maxConcurrency - load.activeTasks;

      if (capacity <= 0) continue;

      let score = 0;
      let reasons: string[] = [];

      score += (capacity / rule.maxConcurrency) * 30;
      reasons.push(`capacity: ${capacity}/${rule.maxConcurrency}`);

      score += load.successRate * 25;
      reasons.push(`success rate: ${(load.successRate * 100).toFixed(0)}%`);

      const normalizedDuration = Math.min(1, 30000 / Math.max(load.avgTaskDuration, 1));
      score += normalizedDuration * 20;
      reasons.push(`speed: ${(normalizedDuration * 100).toFixed(0)}%`);

      const agentSkills = agent.configuration?.skills || [];
      const taskSkills = rule.requiredSkills;
      const skillMatch = taskSkills.filter(s => agentSkills.includes(s)).length / Math.max(taskSkills.length, 1);
      score += skillMatch * 15;
      reasons.push(`skill match: ${(skillMatch * 100).toFixed(0)}%`);

      if (rule.preferredAgents?.includes(agent.agentId)) {
        score += 10;
        reasons.push('preferred agent');
      }

      scored.push({
        agentId: agent.agentId,
        score: Math.min(100, score),
        reason: reasons.join(', '),
        estimatedDuration: load.avgTaskDuration,
      });
    }

    scored.sort((a, b) => b.score - a.score);
    return scored;
  }

  private async handleNoAgentsAvailable(task: AgentTask, rule: RoutingRule): Promise<RoutingDecision> {
    switch (rule.fallbackStrategy) {
      case 'queue':
        return {
          agentId: '',
          reason: 'No agents available, task queued',
          confidence: 0,
          estimatedDuration: 0,
          queuePosition: await this.getQueuePosition(task),
        };
      case 'reject':
        throw new Error(`No agents available for task type: ${task.type}`);
      case 'escalate':
        return {
          agentId: 'escalation',
          reason: 'Escalated to human operator',
          confidence: 0.5,
          estimatedDuration: 3600000,
        };
      case 'random':
        const allAgents = await this.agentRepo.find({ where: { isActive: true, status: 'active' } });
        if (allAgents.length === 0) throw new Error('No active agents in system');
        const randomAgent = allAgents[Math.floor(Math.random() * allAgents.length)];
        return {
          agentId: randomAgent.agentId,
          reason: 'Random fallback',
          confidence: 0.3,
          estimatedDuration: 60000,
        };
    }
  }

  private fallbackRouting(task: AgentTask): RoutingDecision {
    return {
      agentId: task.agentId || 'any',
      reason: 'No specific routing rule, using default',
      confidence: 0.5,
      estimatedDuration: 30000,
    };
  }

  private async getQueuePosition(task: AgentTask): Promise<number> {
    return this.taskRepo.count({
      where: { type: task.type, status: 'pending' },
    });
  }

  async updateAgentLoad(agentId: string, delta: number): Promise<void> {
    let load = this.agentLoads.get(agentId);
    if (!load) {
      load = { agentId, activeTasks: 0, queuedTasks: 0, avgTaskDuration: 30000, successRate: 1, currentLoad: 0 };
    }

    load.activeTasks = Math.max(0, load.activeTasks + delta);
    load.currentLoad = load.activeTasks / 10;
    this.agentLoads.set(agentId, load);
  }

  async recordTaskCompletion(agentId: string, duration: number, success: boolean): Promise<void> {
    let load = this.agentLoads.get(agentId);
    if (!load) {
      load = { agentId, activeTasks: 0, queuedTasks: 0, avgTaskDuration: 30000, successRate: 1, currentLoad: 0 };
    }

    load.activeTasks = Math.max(0, load.activeTasks - 1);
    load.avgTaskDuration = (load.avgTaskDuration * 0.9) + (duration * 0.1);
    load.successRate = (load.successRate * 0.95) + (success ? 0.05 : 0);
    load.currentLoad = load.activeTasks / 10;
    this.agentLoads.set(agentId, load);
  }

  async getAgentLoad(agentId: string): Promise<AgentLoad | null> {
    return this.agentLoads.get(agentId) || null;
  }

  async getAllAgentLoads(): Promise<AgentLoad[]> {
    return Array.from(this.agentLoads.values());
  }

  async getRoutingStats(): Promise<any> {
    const pendingByType = await this.taskRepo
      .createQueryBuilder('t')
      .select('t.type', 'type')
      .addSelect('COUNT(*)', 'count')
      .where('t.status = :status', { status: 'pending' })
      .groupBy('t.type')
      .getRawMany();

    return {
      pendingTasks: pendingByType.reduce((sum, t) => sum + parseInt(t.count), 0),
      byType: pendingByType,
      agentLoads: Array.from(this.agentLoads.entries()).map(([id, load]) => ({ agentId: id, ...load })),
      routingRules: Array.from(this.routingRules.entries()).map(([type, rule]) => ({ type, ...rule })),
    };
  }

  async addRoutingRule(rule: RoutingRule): Promise<void> {
    this.routingRules.set(rule.taskType, rule);
    this.logger.log(`Added routing rule for ${rule.taskType}`);
  }

  async removeRoutingRule(taskType: string): Promise<void> {
    this.routingRules.delete(taskType);
    this.logger.log(`Removed routing rule for ${taskType}`);
  }
}