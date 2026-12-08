import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  ConflictException,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { InjectRepository, InjectDataSource } from '@nestjs/typeorm';
import { Repository, DataSource, In } from 'typeorm';
import { AgentSwarm } from './entities/agent-swarm.entity';
import { SwarmAgent } from './entities/swarm-agent.entity';
import { SwarmTask } from './entities/swarm-task.entity';
import { SwarmExecution } from './entities/swarm-execution.entity';
import { SwarmConsensus } from './entities/swarm-consensus.entity';
import { SwarmMessage } from './entities/swarm-message.entity';
import {
  SWARM_STATUS,
  SWARM_TOPOLOGY,
  SWARM_AGENT_STATUS,
  AGENT_ROLE,
  SWARM_TASK_STATUS,
  SWARM_TASK_PRIORITY,
  SWARM_TASK_TYPE,
  SwarmTaskStatus,
  SwarmTaskPriority,
  SWARM_EXECUTION_STATUS,
  CONSENSUS_STATUS,
  CONSENSUS_MECHANISM,
  SWARM_MESSAGE_TYPE,
  SWARM_MESSAGE_PRIORITY,
} from './entities/agent-swarm.entity';
import {
  selectBestAgents,
  swarmHealth,
  computeConsensus,
  decomposeTask,
  aggregateResults,
  agentCapabilityMatch,
  agentLoadScore,
  agentReputation,
} from './swarm-math.util';
import { AuditService } from '../audit/audit.service';

export interface CreateSwarmDto {
  name: string;
  description?: string;
  topology?: typeof SWARM_TOPOLOGY[number];
  minAgents?: number;
  maxAgents?: number;
  targetAgentCount?: number;
  capabilities?: string[];
  resourceBudget?: Record<string, any>;
  healthThresholds?: Record<string, any>;
}

export interface RegisterAgentDto {
  swarmId: string;
  name: string;
  description?: string;
  role?: typeof AGENT_ROLE[number];
  capabilities?: string[];
  specializations?: string[];
  resourceProfile?: Record<string, any>;
}

export interface CreateTaskDto {
  swarmId: string;
  name: string;
  description?: string;
  taskType?: typeof SWARM_TASK_TYPE[number];
  priority?: typeof SWARM_TASK_PRIORITY[number];
  inputData?: Record<string, any>;
  requiredCapabilities?: string[];
  maxRetries?: number;
  deadlineAt?: string;
}

export interface ConsensusVoteDto {
  taskId: string;
  mechanism?: typeof CONSENSUS_MECHANISM[number];
  requiredVotes?: number;
  voterId: string;
  voteValue: any;
  voterWeight?: number;
  voterConfidence?: number;
}

@Injectable()
export class AiAgentSwarmService {
  private readonly logger = new Logger(AiAgentSwarmService.name);

  constructor(
    @InjectRepository(AgentSwarm)
    private readonly swarmRepo: Repository<AgentSwarm>,
    @InjectRepository(SwarmAgent)
    private readonly agentRepo: Repository<SwarmAgent>,
    @InjectRepository(SwarmTask)
    private readonly taskRepo: Repository<SwarmTask>,
    @InjectRepository(SwarmExecution)
    private readonly executionRepo: Repository<SwarmExecution>,
    @InjectRepository(SwarmConsensus)
    private readonly consensusRepo: Repository<SwarmConsensus>,
    @InjectRepository(SwarmMessage)
    private readonly messageRepo: Repository<SwarmMessage>,
    @InjectDataSource() private readonly dataSource: DataSource,
    @Inject(forwardRef(() => AuditService))
    private readonly auditService: AuditService,
  ) {}

  // ==================== SWARMS ====================

  async createSwarm(orgId: string, actorId: string, dto: CreateSwarmDto) {
    const topology = dto.topology || 'swarm';
    if (!SWARM_TOPOLOGY.includes(topology as any)) {
      throw new BadRequestException(`Invalid topology: ${topology}`);
    }
    const minAgents = Math.max(1, dto.minAgents ?? 1);
    const maxAgents = Math.max(minAgents, dto.maxAgents ?? 3);
    const target = Math.min(
      maxAgents,
      Math.max(minAgents, dto.targetAgentCount ?? minAgents),
    );

    const swarm = this.swarmRepo.create({
      organization_id: orgId,
      name: dto.name,
      description: dto.description ?? null,
      status: 'draft',
      topology,
      min_agents: minAgents,
      max_agents: maxAgents,
      target_agent_count: target,
      capabilities: dto.capabilities ?? null,
      resource_budget: dto.resourceBudget ?? null,
      health_thresholds: dto.healthThresholds ?? null,
      created_by: actorId,
    });

    const saved = await this.swarmRepo.save(swarm);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actorId,
      action: 'agent_swarm.create',
      resource_type: 'agent_swarm',
      resource_id: saved.id,
      metadata: { name: dto.name, topology, target_agent_count: target },
    });

    return saved;
  }

  async listSwarms(
    orgId: string,
    filters: { status?: string; topology?: string; page?: number; limit?: number } = {},
  ) {
    const where: any = { organization_id: orgId };
    if (filters.status) where.status = filters.status;
    if (filters.topology) where.topology = filters.topology;

    const page = Math.max(filters.page || 1, 1);
    const limit = Math.min(Math.max(filters.limit || 20, 1), 100);

    const [swarms, total] = await this.swarmRepo.findAndCount({
      where,
      order: { updated_at: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });

    return { swarms, total, page, limit, totalPages: Math.ceil(total / limit) };
  }

  async getSwarm(orgId: string, swarmId: string) {
    const swarm = await this.swarmRepo.findOne({
      where: { id: swarmId, organization_id: orgId },
      relations: ['agents', 'tasks'],
    });
    if (!swarm) throw new NotFoundException('Swarm not found');

    const agents = await this.agentRepo.find({
      where: { swarmId: swarmId },
      order: { created_at: 'ASC' },
    });
    const health = swarmHealth(
      agents.length,
      agents.filter((a) => a.status === 'active' || a.status === 'idle').length,
      swarm.target_agent_count,
      swarm.total_tasks,
      swarm.completed_tasks,
      swarm.failed_tasks,
    );

    return { ...swarm, agents, health, agentCount: agents.length };
  }

  async updateSwarm(
    orgId: string,
    swarmId: string,
    actorId: string,
    updates: {
      name?: string;
      description?: string;
      status?: (typeof SWARM_STATUS)[number];
      topology?: (typeof SWARM_TOPOLOGY)[number];
      minAgents?: number;
      maxAgents?: number;
      targetAgentCount?: number;
      capabilities?: string[];
      resourceBudget?: Record<string, any>;
      healthThresholds?: Record<string, any>;
    },
  ) {
    const swarm = await this.swarmRepo.findOne({
      where: { id: swarmId, organization_id: orgId },
    });
    if (!swarm) throw new NotFoundException('Swarm not found');

    if (updates.status && !SWARM_STATUS.includes(updates.status)) {
      throw new BadRequestException(`Invalid status: ${updates.status}`);
    }
    if (updates.topology && !SWARM_TOPOLOGY.includes(updates.topology)) {
      throw new BadRequestException(`Invalid topology: ${updates.topology}`);
    }

    if (updates.name !== undefined) swarm.name = updates.name;
    if (updates.description !== undefined) swarm.description = updates.description;
    if (updates.status !== undefined) {
      swarm.status = updates.status;
      if (updates.status === 'archived') swarm.archived_at = new Date();
      if (updates.status === 'active' && swarm.status !== 'active')
        swarm.last_active_at = new Date();
    }
    if (updates.topology !== undefined) swarm.topology = updates.topology;
    if (updates.minAgents !== undefined) swarm.min_agents = updates.minAgents;
    if (updates.maxAgents !== undefined) swarm.max_agents = updates.maxAgents;
    if (updates.targetAgentCount !== undefined)
      swarm.target_agent_count = updates.targetAgentCount;
    if (updates.capabilities !== undefined)
      swarm.capabilities = updates.capabilities;
    if (updates.resourceBudget !== undefined)
      swarm.resource_budget = updates.resourceBudget;
    if (updates.healthThresholds !== undefined)
      swarm.health_thresholds = updates.healthThresholds;

    const saved = await this.swarmRepo.save(swarm);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actorId,
      action: 'agent_swarm.update',
      resource_type: 'agent_swarm',
      resource_id: swarmId,
      metadata: updates,
    });

    return saved;
  }

  async deleteSwarm(orgId: string, swarmId: string, actorId: string) {
    const swarm = await this.swarmRepo.findOne({
      where: { id: swarmId, organization_id: orgId },
    });
    if (!swarm) throw new NotFoundException('Swarm not found');

    const activeAgents = await this.agentRepo.count({
      where: { swarmId: swarmId, status: In(['active', 'idle', 'busy']) },
    });
    if (activeAgents > 0) {
      throw new ConflictException(
        'Cannot delete a swarm with active agents. Retire agents first.',
      );
    }

    await this.swarmRepo.remove(swarm);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actorId,
      action: 'agent_swarm.delete',
      resource_type: 'agent_swarm',
      resource_id: swarmId,
    });

    return { deleted: true };
  }

  // ==================== AGENTS ====================

  async registerAgent(orgId: string, actorId: string, dto: RegisterAgentDto) {
    const swarm = await this.swarmRepo.findOne({
      where: { id: dto.swarmId, organization_id: orgId },
    });
    if (!swarm) throw new NotFoundException('Swarm not found');

    const role = dto.role || 'worker';
    if (!AGENT_ROLE.includes(role as any)) {
      throw new BadRequestException(`Invalid role: ${role}`);
    }

    const existingCount = await this.agentRepo.count({
      where: { swarmId: dto.swarmId },
    });
    if (existingCount >= swarm.max_agents) {
      throw new ConflictException('Swarm has reached maximum agent capacity');
    }

    const agent = this.agentRepo.create({
      organization_id: orgId,
      swarm_id: dto.swarmId,
      name: dto.name,
      description: dto.description ?? undefined,
      status: 'active',
      role,
      capabilities: dto.capabilities ?? undefined,
      specializations: dto.specializations ?? undefined,
      resource_profile: dto.resourceProfile ?? undefined,
      created_by: actorId,
    });

    const saved = await this.agentRepo.save(agent);

    await this.swarmRepo.increment({ id: dto.swarmId }, 'total_tasks', 0);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actorId,
      action: 'swarm_agent.register',
      resource_type: 'swarm_agent',
      resource_id: saved.id,
      metadata: { swarmId: dto.swarmId, role, name: dto.name },
    });

    return saved;
  }

  async listAgents(orgId: string, swarmId: string) {
    const swarm = await this.swarmRepo.findOne({
      where: { id: swarmId, organization_id: orgId },
    });
    if (!swarm) throw new NotFoundException('Swarm not found');

    return this.agentRepo.find({
      where: { swarmId: swarmId },
      order: { created_at: 'ASC' },
    });
  }

  async updateAgentStatus(
    orgId: string,
    swarmId: string,
    agentId: string,
    actorId: string,
    status: typeof SWARM_AGENT_STATUS[number],
  ) {
    if (!SWARM_AGENT_STATUS.includes(status as any)) {
      throw new BadRequestException(`Invalid status: ${status}`);
    }

    const agent = await this.agentRepo.findOne({
      where: { id: agentId, swarmId: swarmId, organization_id: orgId },
    });
    if (!agent) throw new NotFoundException('Agent not found');

    agent.status = status;
    if (status === 'retired') agent.retired_at = new Date();
    if (status === 'draining') agent.drained_at = new Date();
    if (status === 'active' || status === 'idle') agent.last_heartbeat = new Date();

    const saved = await this.agentRepo.save(agent);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actorId,
      action: 'swarm_agent.status_change',
      resource_type: 'swarm_agent',
      resource_id: agentId,
      metadata: { swarmId: swarmId, status },
    });

    return saved;
  }

  async recordHeartbeat(
    orgId: string,
    agentId: string,
    heartbeat: { status?: string; taskCount?: number; latencyMs?: number },
  ) {
    const agent = await this.agentRepo.findOne({
      where: { id: agentId, organization_id: orgId },
    });
    if (!agent) throw new NotFoundException('Agent not found');

    agent.last_heartbeat = new Date();
    if (heartbeat.status) agent.status = heartbeat.status as any;
    if (heartbeat.taskCount !== undefined) agent.taskCount = heartbeat.taskCount;
    if (heartbeat.latencyMs !== undefined) {
      agent.averageLatencyMs = Math.round(
        (agent.averageLatencyMs + heartbeat.latencyMs) / 2,
      );
    }

    return this.agentRepo.save(agent);
  }

  // ==================== TASKS ====================

  async createTask(orgId: string, actorId: string, dto: CreateTaskDto) {
    const swarm = await this.swarmRepo.findOne({
      where: { id: dto.swarmId, organization_id: orgId },
    });
    if (!swarm) throw new NotFoundException('Swarm not found');

    const taskType = dto.taskType || 'analysis';
    if (!SWARM_TASK_TYPE.includes(taskType as any)) {
      throw new BadRequestException(`Invalid task type: ${taskType}`);
    }
    const priority = dto.priority || 'medium';
    if (!SWARM_TASK_PRIORITY.includes(priority as any)) {
      throw new BadRequestException(`Invalid priority: ${priority}`);
    }

    const task = this.taskRepo.create({
      organizationId: orgId,
      swarmId: dto.swarmId,
      name: dto.name,
      description: dto.description ?? undefined,
      taskType: taskType,
      priority: priority as SwarmTaskPriority,
      status: SwarmTaskStatus.PENDING,
      input: dto.inputData ?? undefined,
      configuration: {
        requiredCapabilities: dto.requiredCapabilities ?? [],
        maxRetries: dto.maxRetries ?? 3,
      } as SwarmTask['configuration'],
      deadlineAt: dto.deadlineAt ? new Date(dto.deadlineAt) : undefined,
      createdById: actorId,
    });

    const saved = await this.taskRepo.save(task);

    await this.swarmRepo.increment({ id: dto.swarmId }, 'total_tasks', 1);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actorId,
      action: 'swarm_task.create',
      resource_type: 'swarm_task',
      resource_id: saved.id,
      metadata: { swarmId: dto.swarmId, taskType: taskType, priority },
    });

    return saved;
  }

  async listTasks(orgId: string, swarmId: string) {
    const swarm = await this.swarmRepo.findOne({
      where: { id: swarmId, organization_id: orgId },
    });
    if (!swarm) throw new NotFoundException('Swarm not found');

    return this.taskRepo.find({
      where: { swarmId: swarmId },
      order: { createdAt: 'DESC' },
    });
  }

  async assignBestAgent(orgId: string, taskId: string, actorId: string) {
    const task = await this.taskRepo.findOne({
      where: { id: taskId, organizationId: orgId },
      relations: ['swarm'],
    });
    if (!task) throw new NotFoundException('Task not found');

    if (task.status !== 'pending') {
      throw new BadRequestException(
        `Task already ${task.status}, cannot assign`,
      );
    }

    const agents = await this.agentRepo.find({
      where: { swarmId: task.swarmId },
    });
    const eligible = agents.filter(
      (a) => a.status === 'active' || a.status === 'idle',
    );
    if (eligible.length === 0) {
      throw new BadRequestException('No eligible agents available');
    }

    const scored = selectBestAgents(
      eligible.map((a) => ({
        id: a.id,
        capabilities: (a.capabilities as string[]) ?? [],
        status: a.status,
        taskCount: a.taskCount,
        successCount: a.successCount,
        failureCount: a.failureCount,
        averageLatencyMs: a.averageLatencyMs,
        weight: a.weight,
        reputationScore: a.reputationScore,
      })),
      (task.configuration.requiredCapabilities as string[]) ?? [],
      1,
    );

    if (scored.length === 0) {
      throw new BadRequestException('No agent meets required capabilities');
    }

    const best = scored[0];
    const agent = await this.agentRepo.findOne({ where: { id: best.id } });

    task.status = SwarmTaskStatus.ASSIGNED;
    task.assignedAgentId = agent.id;
    (task.metrics as any).agentScores = { [agent.id]: best.score };

    const saved = await this.taskRepo.save(task);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actorId,
      action: 'swarm_task.assign',
      resource_type: 'swarm_task',
      resource_id: taskId,
      metadata: { agentId: agent.id, score: best.score },
    });

    return { task: saved, agent, score: best.score };
  }

  async completeTask(
    orgId: string,
    taskId: string,
    actorId: string,
    result: { outputData?: Record<string, any>; success?: boolean; errorInfo?: Record<string, any> },
  ) {
    const task = await this.taskRepo.findOne({
      where: { id: taskId, organizationId: orgId },
    });
    if (!task) throw new NotFoundException('Task not found');

    task.status = result.success !== false ? SwarmTaskStatus.COMPLETED : SwarmTaskStatus.FAILED;
    (task.result as any) = { ...(task.result ?? {}), data: result.outputData ?? null };
    (task.metrics as any).completedAt = new Date();
    if (result.errorInfo) task.result.error = { code: 'ERROR', message: String(result.errorInfo), stack: '', retryable: false } as any;

    const saved = await this.taskRepo.save(task);

    if (task.assignedAgentId) {
      const agent = await this.agentRepo.findOne({
        where: { id: task.assignedAgentId },
      });
      if (agent) {
        (agent as any).taskCount = ((agent as any).taskCount || 0) + 1;
        if (result.success !== false) (agent as any).successCount = ((agent as any).successCount || 0) + 1;
        else (agent as any).failureCount = ((agent as any).failureCount || 0) + 1;
        (agent as any).lastTaskAt = new Date();
        (agent as any).reputationScore = agentReputation(
          (agent as any).successCount,
          (agent as any).failureCount,
          agent.weight,
        );
        await this.agentRepo.save(agent);
      }
    }

    await this.swarmRepo.increment({
      id: task.swarmId,
    }, result.success !== false ? 'completed_tasks' : 'failed_tasks', 1);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actorId,
      action: 'swarm_task.complete',
      resource_type: 'swarm_task',
      resource_id: taskId,
      metadata: { status: task.status, agentId: task.assignedAgentId },
    });

    return saved;
  }

  // ==================== CONSENSUS ====================

  async proposeConsensus(orgId: string, actorId: string, dto: ConsensusVoteDto) {
    const task = await this.taskRepo.findOne({
      where: { id: dto.taskId, organizationId: orgId },
    });
    if (!task) throw new NotFoundException('Task not found');

    const mechanism = dto.mechanism || 'majority';
    if (!CONSENSUS_MECHANISM.includes(mechanism as any)) {
      throw new BadRequestException(`Invalid mechanism: ${mechanism}`);
    }

    const existing = await this.consensusRepo.findOne({
      where: { task_id: dto.taskId, status: In(['proposing', 'voting']) },
    });
    if (existing) {
      throw new ConflictException(
        'A consensus process is already active for this task',
      );
    }

    const consensus = this.consensusRepo.create({
      organization_id: orgId,
      task_id: dto.taskId,
      status: 'proposing',
      mechanism,
      proposal: { value: dto.voteValue, proposed_by: actorId },
      required_votes: dto.requiredVotes ?? 1,
      received_votes: 0,
      votes: {},
      voter_weights: {},
      voter_confidence: {},
      confidence_score: 0,
      created_by: actorId,
    });

    const saved = await this.consensusRepo.save(consensus);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actorId,
      action: 'swarm_consensus.propose',
      resource_type: 'swarm_consensus',
      resource_id: saved.id,
      metadata: { task_id: dto.taskId, mechanism },
    });

    return saved;
  }

  async castConsensusVote(
    orgId: string,
    consensusId: string,
    actorId: string,
    vote: { value: any; weight?: number; confidence?: number },
  ) {
    const consensus = await this.consensusRepo.findOne({
      where: { id: consensusId, organization_id: orgId },
    });
    if (!consensus) throw new NotFoundException('Consensus not found');

    if (consensus.status !== 'proposing' && consensus.status !== 'voting') {
      throw new BadRequestException(
        `Consensus is ${consensus.status}, voting not allowed`,
      );
    }

    consensus.status = 'voting';
    consensus.received_votes = (consensus.received_votes || 0) + 1;
    consensus.votes = {
      ...(consensus.votes as Record<string, any>),
      [actorId]: {
        value: vote.value,
        weight: vote.weight ?? 1,
        confidence: vote.confidence ?? 1,
        voted_at: new Date().toISOString(),
      },
    };
    consensus.voter_weights = {
      ...(consensus.voter_weights as Record<string, number>),
      [actorId]: vote.weight ?? 1,
    };
    consensus.voter_confidence = {
      ...(consensus.voter_confidence as Record<string, number>),
      [actorId]: vote.confidence ?? 1,
    };

    const votesTyped = consensus.votes as Record<
      string,
      { value: any; weight: number; confidence: number }
    >;
    const result = computeConsensus(
      votesTyped,
      consensus.mechanism as any,
      consensus.required_votes,
    );

    if (result.reached) {
      consensus.status = 'reached';
      consensus.decision = result.decision;
      consensus.confidence_score = result.confidence;
      consensus.reached_at = new Date();
    }

    const saved = await this.consensusRepo.save(consensus);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actorId,
      action: 'swarm_consensus.vote',
      resource_type: 'swarm_consensus',
      resource_id: consensusId,
      metadata: { vote_value: vote.value, reached: consensus.status === 'reached' },
    });

    return { consensus: saved, consensusResult: result };
  }

  // ==================== EXECUTIONS ====================

  async createExecution(orgId: string, actorId: string, dto: {
    swarmId: string;
    name: string;
    description?: string;
    triggerData?: Record<string, any>;
  }) {
    const swarm = await this.swarmRepo.findOne({
      where: { id: dto.swarmId, organization_id: orgId },
    });
    if (!swarm) throw new NotFoundException('Swarm not found');

    const execution = this.executionRepo.create({
      organization_id: orgId,
      tenantId: orgId,
      swarmId: dto.swarmId,
      name: dto.name,
      description: dto.description ?? undefined,
      status: 'queued',
      input: dto.triggerData ?? {},
      trigger_data: dto.triggerData ?? undefined,
      created_by: actorId,
    });

    const saved = await this.executionRepo.save(execution);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actorId,
      action: 'swarm_execution.create',
      resource_type: 'swarm_execution',
      resource_id: saved.id,
      metadata: { swarmId: dto.swarmId },
    });

    return saved;
  }

  async listExecutions(orgId: string, swarmId: string) {
    const swarm = await this.swarmRepo.findOne({
      where: { id: swarmId, organization_id: orgId },
    });
    if (!swarm) throw new NotFoundException('Swarm not found');

    return this.executionRepo.find({
      where: { swarmId: swarmId },
      order: { createdAt: 'DESC' },
    });
  }

  // ==================== MESSAGES ====================

  async sendMessage(orgId: string, actorId: string, dto: {
    swarmId: string;
    fromAgentId: string;
    toAgentId?: string;
    messageType?: typeof SWARM_MESSAGE_TYPE[number];
    priority?: typeof SWARM_MESSAGE_PRIORITY[number];
    payload?: Record<string, any>;
    parentMessageId?: string;
  }) {
    const swarm = await this.swarmRepo.findOne({
      where: { id: dto.swarmId, organization_id: orgId },
    });
    if (!swarm) throw new NotFoundException('Swarm not found');

    const messageType = dto.messageType || 'coordination';
    if (!SWARM_MESSAGE_TYPE.includes(messageType as any)) {
      throw new BadRequestException(`Invalid message type: ${messageType}`);
    }

    const message = this.messageRepo.create({
      organization_id: orgId,
      swarm_id: dto.swarmId,
      from_agent_id: dto.fromAgentId,
      to_agent_id: dto.toAgentId ?? null,
      message_type: messageType,
      priority: dto.priority || 'medium',
      payload: dto.payload ?? undefined,
      parent_message_id: dto.parentMessageId ?? null,
      max_delivery_attempts: 3,
    });

    const saved = await this.messageRepo.save(message);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actorId,
      action: 'swarm_message.send',
      resource_type: 'swarm_message',
      resource_id: saved.id,
      metadata: { swarmId: dto.swarmId, message_type: messageType },
    });

    return saved;
  }

  async listMessages(orgId: string, swarmId: string) {
    const swarm = await this.swarmRepo.findOne({
      where: { id: swarmId, organization_id: orgId },
    });
    if (!swarm) throw new NotFoundException('Swarm not found');

    return this.messageRepo.find({
      where: { swarmId: swarmId },
      order: { createdAt: 'DESC' },
    });
  }

  // ==================== DECOMPOSITION & COORDINATION ====================

  async decomposeAndCreateSubtasks(
    orgId: string,
    actorId: string,
    taskId: string,
  ) {
    const task = await this.taskRepo.findOne({
      where: { id: taskId, organizationId: orgId },
    });
    if (!task) throw new NotFoundException('Task not found');

    const subTasks = decomposeTask(
      task.taskType,
      task.input as Record<string, any>,
    );

    const created: any[] = [];
    for (const sub of subTasks) {
      const createdSub = await this.taskRepo.save(
        this.taskRepo.create({
          organizationId: orgId,
          swarmId: task.swarmId,
          name: `${task.name} - ${sub.subTaskType}`,
          description: sub.input.phase ? `Phase: ${sub.input.phase}` : undefined,
          taskType: task.taskType,
          priority: task.priority,
          status: SwarmTaskStatus.PENDING,
          input: sub.input,
          configuration: {
            requiredCapabilities: task.configuration?.requiredCapabilities ?? [],
            maxRetries: task.configuration?.maxRetries ?? 3,
          } as SwarmTask['configuration'],
          createdById: actorId,
        }),
      );
      created.push(createdSub);
    }

    return { parentTaskId: taskId, subTasks: created };
  }

  async aggregateSubtaskResults(
    orgId: string,
    taskId: string,
  ) {
    const task = await this.taskRepo.findOne({
      where: { id: taskId, organizationId: orgId },
    });
    if (!task) throw new NotFoundException('Task not found');

    // Find sibling sub-tasks (tasks with same swarm, not the root itself)
    // In this simplified model we aggregate the task's own result
    const aggregated = aggregateResults([
      {
        subTaskType: task.taskType,
        output: task.result as Record<string, any>,
        success: task.status === 'completed',
      },
    ]);

    return { taskId, aggregated };
  }

  // ==================== HEALTH & METRICS ====================

  async getSwarmHealth(orgId: string, swarmId: string) {
    const swarm = await this.swarmRepo.findOne({
      where: { id: swarmId, organization_id: orgId },
    });
    if (!swarm) throw new NotFoundException('Swarm not found');

    const agents = await this.agentRepo.find({
      where: { swarmId: swarmId },
    });

    return {
      swarmId,
      status: swarm.status,
      topology: swarm.topology,
      health: swarmHealth(
        agents.length,
        agents.filter((a) => a.status === 'active' || a.status === 'idle').length,
        swarm.target_agent_count,
        swarm.total_tasks,
        swarm.completed_tasks,
        swarm.failed_tasks,
      ),
      agentCount: agents.length,
      activeAgentCount: agents.filter(
        (a) => a.status === 'active' || a.status === 'idle',
      ).length,
      targetAgentCount: swarm.target_agent_count,
      totalTasks: swarm.total_tasks,
      completedTasks: swarm.completed_tasks,
      failedTasks: swarm.failed_tasks,
      successRate:
        swarm.total_tasks > 0
          ? swarm.completed_tasks / swarm.total_tasks
          : 0,
      lastHealthCheck: new Date().toISOString(),
    };
  }

  async getDashboard(orgId: string) {
    const swarms = await this.swarmRepo.find({
      where: { organization_id: orgId },
      order: { updated_at: 'DESC' },
    });

    const agentStats = await this.agentRepo
      .createQueryBuilder('agent')
      .select('agent.status', 'status')
      .addSelect('COUNT(*)', 'count')
      .where('agent.organizationId = :orgId', { orgId })
      .groupBy('agent.status')
      .getRawMany();

    const taskStats = await this.taskRepo
      .createQueryBuilder('task')
      .select('task.status', 'status')
      .addSelect('COUNT(*)', 'count')
      .where('task.organizationId = :orgId', { orgId })
      .groupBy('task.status')
      .getRawMany();

    const totalSwarms = swarms.length;
    const activeSwarms = swarms.filter((s) => s.status === 'active').length;
    const totalTasks = swarms.reduce((sum, s) => sum + s.total_tasks, 0);
    const totalCompleted = swarms.reduce((sum, s) => sum + s.completed_tasks, 0);
    const totalFailed = swarms.reduce((sum, s) => sum + s.failed_tasks, 0);

    return {
      totalSwarms,
      activeSwarms,
      draftSwarms: swarms.filter((s) => s.status === 'draft').length,
      pausedSwarms: swarms.filter((s) => s.status === 'paused').length,
      totalTasks,
      totalCompleted,
      totalFailed,
      successRate: totalTasks > 0 ? totalCompleted / totalTasks : 0,
      agentStats,
      taskStats,
      swarms: swarms.map((s) => ({
        id: s.id,
        name: s.name,
        status: s.status,
        topology: s.topology,
        totalTasks: s.total_tasks,
        completedTasks: s.completed_tasks,
        failedTasks: s.failed_tasks,
      })),
      generatedAt: new Date().toISOString(),
    };
  }
}
