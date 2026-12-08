import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';

import { Swarm } from '../entities/swarm.entity';
import { Agent } from '../entities/agent.entity';
import { SwarmExecution } from '../entities/swarm-execution.entity';
import { AgentTask } from '../entities/agent-task.entity';
import { Topology } from '../entities/topology.entity';
import { AgentRegistryService } from './agent-registry.service';
import { TopologyManagerService } from './topology-manager.service';

interface SwarmConfig {
  tenantId: string;
  name: string;
  description?: string;
  topologyId: string;
  agentIds: string[];
  configuration?: any;
}

interface ExecutionContext {
  executionId: string;
  swarmId: string;
  input: any;
  sharedMemory: any;
  globalContext: any;
  stepResults: Map<string, any>;
}

@Injectable()
export class SwarmOrchestratorService {
  private readonly logger = new Logger(SwarmOrchestratorService.name);
  private readonly activeExecutions: Map<string, ExecutionContext> = new Map();

  constructor(
    @InjectRepository(Swarm)
    private readonly swarmRepo: Repository<Swarm>,
    @InjectRepository(Agent)
    private readonly agentRepo: Repository<Agent>,
    @InjectRepository(SwarmExecution)
    private readonly executionRepo: Repository<SwarmExecution>,
    @InjectRepository(AgentTask)
    private readonly taskRepo: Repository<AgentTask>,
    @InjectRepository(Topology)
    private readonly topologyRepo: Repository<Topology>,
    private readonly agentRegistry: AgentRegistryService,
    private readonly topologyManager: TopologyManagerService,
    private readonly configService: ConfigService,
    private readonly eventEmitter: EventEmitter2,
    @InjectQueue('swarm-coordination')
    private readonly coordinationQueue: Queue,
    @InjectQueue('agent-execution')
    private readonly executionQueue: Queue,
  ) {}

  async createSwarm(config: SwarmConfig): Promise<Swarm> {
    const topology = await this.topologyRepo.findOne({ where: { topologyId: config.topologyId, isActive: true } });
    if (!topology) throw new Error(`Topology ${config.topologyId} not found`);

    const agents = await this.agentRepo.find({ where: { agentId: In(config.agentIds), isActive: true } });
    if (agents.length !== config.agentIds.length) {
      throw new Error('Some agents not found or inactive');
    }

    const swarm = this.swarmRepo.create({
      swarmId: require('crypto').randomUUID(),
      tenantId: config.tenantId,
      name: config.name,
      description: config.description,
      topologyId: config.topologyId,
      agentIds: config.agentIds,
      configuration: config.configuration || {},
      sharedMemory: {},
      globalContext: {},
      status: 'ready',
      isActive: true,
    });

    const saved = await this.swarmRepo.save(swarm);

    await this.eventEmitter.emitAsync('swarm.created', {
      swarmId: saved.swarmId,
      tenantId: config.tenantId,
      agentCount: config.agentIds.length,
      timestamp: new Date(),
    });

    return saved;
  }

  async executeSwarm(swarmId: string, input: any): Promise<SwarmExecution> {
    const swarm = await this.swarmRepo.findOne({ where: { swarmId, isActive: true } });
    if (!swarm) throw new Error(`Swarm ${swarmId} not found`);

    const topology = await this.topologyRepo.findOne({ where: { topologyId: swarm.topologyId } });
    if (!topology) throw new Error(`Topology ${swarm.topologyId} not found`);

    const execution = this.executionRepo.create({
      executionId: require('crypto').randomUUID(),
      tenantId: swarm.tenantId,
      swarmId,
      status: 'running',
      input,
      intermediateResults: {},
      startedAt: new Date(),
      totalSteps: this.estimateSteps(topology),
    });

    const saved = await this.executionRepo.save(execution);

    const context: ExecutionContext = {
      executionId: saved.executionId,
      swarmId,
      input,
      sharedMemory: swarm.sharedMemory || {},
      globalContext: swarm.globalContext || {},
      stepResults: new Map(),
    };

    this.activeExecutions.set(saved.executionId, context);

    swarm.status = 'running';
    swarm.lastExecutedAt = new Date();
    await this.swarmRepo.save(swarm);

    await this.coordinationQueue.add('coordinate-swarm', {
      executionId: saved.executionId,
      swarmId,
      topology: topology.structure,
      agents: swarm.agentIds,
      input,
    });

    return saved;
  }

  private estimateSteps(topology: Topology): number {
    const structure = topology.structure;
    if (structure.type === 'sequential') return structure.agents?.length || 1;
    if (structure.type === 'parallel') return 1;
    if (structure.type === 'hierarchical') return (structure.levels?.length || 1) * (structure.agentsPerLevel || 1);
    return structure.agents?.length || 1;
  }

  async coordinateStep(executionId: string, step: number, context: ExecutionContext): Promise<any> {
    const execution = await this.executionRepo.findOne({ where: { executionId } });
    if (!execution) throw new Error(`Execution ${executionId} not found`);

    const swarm = await this.swarmRepo.findOne({ where: { swarmId: execution.swarmId } });
    if (!swarm) throw new Error(`Swarm not found`);

    const topology = await this.topologyRepo.findOne({ where: { topologyId: swarm.topologyId } });
    if (!topology) throw new Error(`Topology not found`);

    const stepConfig = this.getStepConfig(topology, step);
    if (!stepConfig) {
      await this.completeExecution(executionId, context);
      return { completed: true };
    }

    const tasks = await this.createTasksForStep(executionId, stepConfig, context);

    for (const task of tasks) {
      await this.executionQueue.add('execute-task', {
        taskId: task.taskId,
        agentId: task.agentId,
        input: task.input,
        context: { ...context.globalContext, ...context.sharedMemory },
      });
    }

    execution.completedSteps = step;
    await this.executionRepo.save(execution);

    return { tasksCreated: tasks.length, step };
  }

  private getStepConfig(topology: Topology, step: number): any {
    const structure = topology.structure;
    if (structure.type === 'sequential') {
      return structure.steps?.[step] || structure.agents?.[step];
    }
    if (structure.type === 'parallel') {
      return { agents: structure.agents, parallel: true };
    }
    if (structure.type === 'hierarchical') {
      const level = structure.levels?.[step];
      return level ? { agents: level.agents, level: level.name } : null;
    }
    return null;
  }

  private async createTasksForStep(executionId: string, stepConfig: any, context: ExecutionContext): Promise<AgentTask[]> {
    const tasks: AgentTask[] = [];
    const agents = stepConfig.agents || [stepConfig];

    for (const agentConfig of agents) {
      const agentId = typeof agentConfig === 'string' ? agentConfig : agentConfig.agentId;
      const taskInput = typeof agentConfig === 'object' ? { ...context.input, ...agentConfig.input } : context.input;

      const task = this.taskRepo.create({
        taskId: require('crypto').randomUUID(),
        tenantId: context.executionId.split('-')[0],
        agentId,
        swarmId: context.swarmId,
        name: `Step ${context.stepResults.size + 1} - ${agentId}`,
        type: 'swarm_step',
        status: 'pending',
        input: taskInput,
        parameters: { step: context.stepResults.size + 1, executionId },
        context: { sharedMemory: context.sharedMemory, globalContext: context.globalContext },
        priority: 1,
      });

      tasks.push(task);
    }

    if (tasks.length > 0) {
      await this.taskRepo.save(tasks);
    }

    return tasks;
  }

  async handleTaskResult(taskId: string, result: any): Promise<void> {
    const task = await this.taskRepo.findOne({ where: { taskId } });
    if (!task) return;

    task.status = result.success ? 'completed' : 'failed';
    task.output = result.output;
    task.completedAt = new Date();
    if (!result.success) task.errorMessage = result.error;
    await this.taskRepo.save(task);

    const context = this.activeExecutions.get(task.swarmId + '-' + task.taskId.split('-')[0]) || this.activeExecutions.get(task.swarmId);
    if (context) {
      context.stepResults.set(task.agentId, result.output);
    }

    const execution = await this.executionRepo.findOne({ where: { executionId: task.parameters?.executionId } });
    if (execution) {
      execution.intermediateResults = {
        ...execution.intermediateResults,
        [task.agentId]: result.output,
      };
      execution.completedSteps++;
      await this.executionRepo.save(execution);
    }

    await this.checkExecutionCompletion(task.parameters?.executionId);
  }

  private async checkExecutionCompletion(executionId: string): Promise<void> {
    const execution = await this.executionRepo.findOne({ where: { executionId } });
    if (!execution || execution.status !== 'running') return;

    const pendingTasks = await this.taskRepo.count({
      where: { swarmId: execution.swarmId, status: In(['pending', 'running']) },
    });

    if (pendingTasks === 0) {
      await this.completeExecution(executionId, this.activeExecutions.get(executionId)!);
    }
  }

  private async completeExecution(executionId: string, context: ExecutionContext): Promise<void> {
    const execution = await this.executionRepo.findOne({ where: { executionId } });
    if (!execution) return;

    const finalOutput = this.aggregateResults(context.stepResults, execution.input);

    execution.status = 'completed';
    execution.output = finalOutput;
    execution.completedAt = new Date();
    execution.completedSteps = execution.totalSteps;
    await this.executionRepo.save(execution);

    const swarm = await this.swarmRepo.findOne({ where: { swarmId: execution.swarmId } });
    if (swarm) {
      swarm.status = 'ready';
      swarm.executionCount++;
      swarm.successCount++;
      swarm.sharedMemory = context.sharedMemory;
      swarm.globalContext = context.globalContext;
      await this.swarmRepo.save(swarm);
    }

    this.activeExecutions.delete(executionId);

    await this.eventEmitter.emitAsync('swarm.execution.completed', {
      executionId,
      swarmId: execution.swarmId,
      output: finalOutput,
      duration: execution.completedAt!.getTime() - execution.startedAt.getTime(),
      timestamp: new Date(),
    });
  }

  private aggregateResults(stepResults: Map<string, any>, originalInput: any): any {
    const results = Object.fromEntries(stepResults);
    return { input: originalInput, results, summary: `Completed ${stepResults.size} agent steps` };
  }

  async getSwarm(swarmId: string): Promise<Swarm | null> {
    return this.swarmRepo.findOne({ where: { swarmId } });
  }

  async getSwarms(tenantId: string, filters: { status?: string } = {}): Promise<Swarm[]> {
    const query = this.swarmRepo.createQueryBuilder('s')
      .where('s.tenantId = :tenantId', { tenantId })
      .andWhere('s.isActive = true');

    if (filters.status) query.andWhere('s.status = :status', { status: filters.status });

    return query.orderBy('s.createdAt', 'DESC').getMany();
  }

  async updateSwarm(swarmId: string, updates: Partial<Swarm>): Promise<Swarm> {
    const swarm = await this.swarmRepo.findOne({ where: { swarmId } });
    if (!swarm) throw new Error(`Swarm ${swarmId} not found`);

    Object.assign(swarm, updates);
    return this.swarmRepo.save(swarm);
  }

  async deleteSwarm(swarmId: string): Promise<void> {
    await this.swarmRepo.delete(swarmId);
    await this.eventEmitter.emitAsync('swarm.deleted', { swarmId, timestamp: new Date() });
  }

  async getExecution(executionId: string): Promise<SwarmExecution | null> {
    return this.executionRepo.findOne({ where: { executionId } });
  }

  async getExecutions(swarmId: string, limit: number = 50): Promise<SwarmExecution[]> {
    return this.executionRepo.find({
      where: { swarmId },
      order: { createdAt: 'DESC' },
      take: limit,
    });
  }

  async pauseExecution(executionId: string): Promise<void> {
    const execution = await this.executionRepo.findOne({ where: { executionId } });
    if (!execution || execution.status !== 'running') return;

    execution.status = 'paused';
    await this.executionRepo.save(execution);

    const context = this.activeExecutions.get(executionId);
    if (context) {
      // Pause logic
    }

    await this.eventEmitter.emitAsync('swarm.execution.paused', { executionId, timestamp: new Date() });
  }

  async resumeExecution(executionId: string): Promise<void> {
    const execution = await this.executionRepo.findOne({ where: { executionId } });
    if (!execution || execution.status !== 'paused') return;

    execution.status = 'running';
    await this.executionRepo.save(execution);

    await this.coordinationQueue.add('coordinate-swarm', { executionId, resume: true });
  }

  async cancelExecution(executionId: string): Promise<void> {
    const execution = await this.executionRepo.findOne({ where: { executionId } });
    if (!execution) return;

    execution.status = 'cancelled';
    execution.completedAt = new Date();
    await this.executionRepo.save(execution);

    this.activeExecutions.delete(executionId);

    await this.taskRepo.update({ swarmId: execution.swarmId, status: In(['pending', 'running']) }, { status: 'cancelled' });

    await this.eventEmitter.emitAsync('swarm.execution.cancelled', { executionId, timestamp: new Date() });
  }
}