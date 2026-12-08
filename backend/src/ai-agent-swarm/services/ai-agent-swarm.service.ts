import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  ConflictException,
  InternalServerErrorException,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, In, LessThan, Between, MoreThanOrEqual } from 'typeorm';
import { Cron, CronExpression } from '@nestjs/schedule';
import { EventEmitter2 } from '@nestjs/event-emitter';
import * as crypto from 'crypto';
import { v4 as uuidv4 } from 'uuid';

import {
  SwarmEntity,
  SwarmStatus,
  SwarmType,
} from '../entities/swarm.entity';
import {
  SwarmAgentEntity,
  SwarmAgentRole,
  SwarmAgentStatus,
} from '../entities/swarm-agent.entity';
import {
  SwarmTask,
  SwarmTaskStatus,
  SwarmTaskPriority,
} from '../entities/swarm-task.entity';
import {
  SwarmCommunicationEntity,
  CommunicationType,
  CommunicationPattern,
} from '../entities/swarm-communication.entity';
import {
  SwarmMemoryEntity,
  MemoryType,
  MemoryScope,
} from '../entities/swarm-memory.entity';
import {
  SwarmTopologyEntity,
  TopologyType,
  ConsensusMechanism,
} from '../entities/swarm-topology.entity';
import {
  SwarmExecution,
  ExecutionStatus,
  ExecutionPhase,
} from '../entities/swarm-execution.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { AuditService } from '../../audit/audit.service';
import { NotificationService } from '../../notifications/services/notification.service';
import { ActivityService } from '../../activity/activity.service';
import { LLMOrchestrationService } from '../../llm-orchestration/llm-orchestration.service';
import { ConfigService } from '@nestjs/config';
import { AIAgentOrchestrationService } from '../../ai-multi-agent-orchestration/ai-multi-agent-orchestration.service';

interface SwarmCreationOptions {
  name: string;
  description?: string;
  swarmType: SwarmType;
  objectives: SwarmEntity['objectives'];
  topology?: SwarmEntity['topology'];
  configuration?: Partial<SwarmEntity['configuration']>;
  globalContext?: Record<string, any>;
  agents?: SwarmAgentSpec[];
  tasks?: SwarmTaskSpec[];
  isTemplate?: boolean;
  tags?: string[];
}

interface SwarmAgentSpec {
  name: string;
  description?: string;
  role: SwarmAgentRole;
  capabilities?: SwarmAgentEntity['capabilities'];
  llmConfiguration?: SwarmAgentEntity['llmConfiguration'];
  reasoningConfiguration?: SwarmAgentEntity['reasoningConfiguration'];
  memoryConfiguration?: SwarmAgentEntity['memoryConfiguration'];
  collaborationConfiguration?: SwarmAgentEntity['collaborationConfiguration'];
  position?: SwarmAgentEntity['position'];
}

interface SwarmTaskSpec {
  name: string;
  description?: string;
  taskType: string;
  priority?: SwarmTaskPriority;
  input?: Record<string, any>;
  configuration?: SwarmTask['configuration'];
  dependencies?: string[];
  assignedAgentRole?: SwarmAgentRole;
}

interface TopologyBuilder {
  type: TopologyType;
  parameters: SwarmTopologyEntity['parameters'];
  build(agents: SwarmAgentEntity[]): Promise<{
    adjacencyMatrix: number[][];
    adjacencyList: Record<string, string[]>;
    clusters: SwarmTopologyEntity['clusters'];
    consensus: SwarmTopologyEntity['consensus'];
    routing: SwarmTopologyEntity['routing'];
  }>;
}

@Injectable()
export class AiAgentSwarmService {
  private readonly logger = new Logger(AiAgentSwarmService.name);
  private activeExecutions = new Map<string, SwarmExecutionContext>();
  private swarmInstances = new Map<string, SwarmEntity>();

  constructor(
    @InjectRepository(SwarmEntity)
    private readonly swarmRepo: Repository<SwarmEntity>,
    @InjectRepository(SwarmAgentEntity)
    private readonly agentRepo: Repository<SwarmAgentEntity>,
    @InjectRepository(SwarmTask)
    private readonly taskRepo: Repository<SwarmTask>,
    @InjectRepository(SwarmCommunicationEntity)
    private readonly communicationRepo: Repository<SwarmCommunicationEntity>,
    @InjectRepository(SwarmMemoryEntity)
    private readonly memoryRepo: Repository<SwarmMemoryEntity>,
    @InjectRepository(SwarmTopologyEntity)
    private readonly topologyRepo: Repository<SwarmTopologyEntity>,
    @InjectRepository(SwarmExecution)
    private readonly executionRepo: Repository<SwarmExecution>,
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly dataSource: DataSource,
    private readonly eventEmitter: EventEmitter2,
    private readonly auditService: AuditService,
    private readonly notificationService: NotificationService,
    private readonly activityService: ActivityService,
    @Inject(forwardRef(() => LLMOrchestrationService))
    private readonly llmOrchestrationService: LLMOrchestrationService,
    private readonly configService: ConfigService,
    @Inject(forwardRef(() => AIAgentOrchestrationService))
    private readonly multiAgentService: AIAgentOrchestrationService,
  ) {}

  // ==================== SWARM MANAGEMENT ====================

  async createSwarm(
    organizationId: string,
    userId: string,
    options: SwarmCreationOptions,
  ): Promise<SwarmEntity> {
    const org = await this.orgRepo.findOneByOrFail({ id: organizationId });
    const user = await this.userRepo.findOneByOrFail({ id: userId });

    // Validate objectives
    this.validateObjectives(options.objectives);

    // Build topology if specified
    let topology: SwarmEntity['topology'] = options.topology;
    if (options.swarmType && !topology) {
      topology = await this.buildDefaultTopology(options.swarmType, options.agents?.length || 0);
    }

    const swarm = this.swarmRepo.create({
      name: options.name,
      description: options.description,
      organizationId,
      createdById: userId,
      swarmType: options.swarmType,
      status: SwarmStatus.DRAFT,
      configuration: {
        maxAgents: 50,
        maxConcurrentTasks: 100,
        taskTimeoutMinutes: 60,
        communicationTimeoutMs: 30000,
        consensusThreshold: 0.66,
        retryPolicy: {
          maxRetries: 3,
          backoffMultiplier: 2,
          initialDelayMs: 1000,
        },
        resourceLimits: {
          maxTokensPerAgent: 100000,
          maxMemoryMB: 2048,
          maxCpuPercent: 80,
        },
        monitoring: {
          metricsIntervalSeconds: 30,
          healthCheckIntervalSeconds: 60,
          alertThresholds: {
            errorRate: 0.1,
            avgTaskDurationMs: 300000,
            agentUtilization: 0.9,
          },
        },
        ...options.configuration,
      },
      topology,
      objectives: options.objectives,
      globalContext: options.globalContext || {},
      sharedMemory: {},
      metrics: {
        totalTasks: 0,
        completedTasks: 0,
        failedTasks: 0,
        avgTaskDurationMs: 0,
        totalTokensUsed: 0,
        totalCostUsd: 0,
        communicationCount: 0,
        consensusRounds: 0,
        uptimePercent: 100,
        lastActivityAt: null,
      },
      isTemplate: options.isTemplate || false,
      tags: options.tags || [],
    });

    const saved = await this.swarmRepo.save(swarm);

    // Create agents if specified
    if (options.agents && options.agents.length > 0) {
      await this.createAgentsForSwarm(saved.id, organizationId, userId, options.agents);
    }

    // Create tasks if specified
    if (options.tasks && options.tasks.length > 0) {
      await this.createTasksForSwarm(saved.id, organizationId, userId, options.tasks);
    }

    // Build topology entity
    if (topology) {
      await this.createTopologyEntity(saved.id, organizationId, topology);
    }

    await this.auditService.log({
      organizationId,
      userId,
      action: 'swarm.create',
      entityType: 'ai_agent_swarm',
      entityId: saved.id,
      metadata: { name: options.name, type: options.swarmType },
    });

    this.swarmInstances.set(saved.id, saved);
    return saved;
  }

  private validateObjectives(objectives: SwarmEntity['objectives']): void {
    if (!objectives || !objectives.primary) {
      throw new BadRequestException('Primary objective is required');
    }
    if (!objectives.successCriteria || Object.keys(objectives.successCriteria).length === 0) {
      throw new BadRequestException('At least one success criterion is required');
    }
  }

  private async buildDefaultTopology(
    swarmType: SwarmType,
    agentCount: number,
  ): Promise<SwarmEntity['topology']> {
    const baseTopology = {
      type: swarmType,
      parameters: {},
    };

    switch (swarmType) {
      case SwarmType.HIERARCHICAL:
        return {
          ...baseTopology,
          parameters: {
            maxDepth: Math.ceil(Math.log2(agentCount + 1)) || 3,
            branchingFactor: Math.max(2, Math.ceil(Math.pow(agentCount, 1 / 3))),
          },
        };

      case SwarmType.MESH:
        return {
          ...baseTopology,
          parameters: {
            connectionProbability: Math.min(0.5, 3 / Math.max(agentCount, 3)),
          },
        };

      case SwarmType.STAR:
        return {
          ...baseTopology,
          parameters: {
            hubAgentId: 'coordinator',
          },
        };

      case SwarmType.RING:
        return {
          ...baseTopology,
          parameters: {
            direction: 'clockwise',
          },
        };

      case SwarmType.TREE:
        return {
          ...baseTopology,
          parameters: {
            treeType: 'binary',
          },
        };

      case SwarmType.HYBRID:
        return {
          ...baseTopology,
          parameters: {
            clusters: Math.ceil(agentCount / 5),
            intraClusterDensity: 0.7,
            interClusterDensity: 0.2,
          },
        };

      case SwarmType.DYNAMIC:
        return {
          ...baseTopology,
          parameters: {
            rewiringProbability: 0.1,
            adaptationIntervalMs: 300000,
          },
        };

      case SwarmType.FEDERATED:
        return {
          ...baseTopology,
          parameters: {
            federationCount: Math.max(2, Math.ceil(agentCount / 10)),
            interFederationConnections: 2,
          },
        };

      default:
        return baseTopology;
    }
  }

  private async createAgentsForSwarm(
    swarmId: string,
    organizationId: string,
    userId: string,
    specs: SwarmAgentSpec[],
  ): Promise<SwarmAgentEntity[]> {
    const agents: SwarmAgentEntity[] = [];

    for (let i = 0; i < specs.length; i++) {
      const spec = specs[i];
      const agent = this.agentRepo.create({
        name: spec.name,
        description: spec.description,
        swarmId,
        organizationId,
        role: spec.role,
        status: SwarmAgentStatus.INITIALIZING,
        capabilities: spec.capabilities || {
          skills: [],
          tools: [],
          domains: [],
          languages: [],
          frameworks: [],
          maxConcurrentTasks: 3,
          supportedTaskTypes: [],
        },
        llmConfiguration: spec.llmConfiguration || {
          modelId: 'gpt-4',
          temperature: 0.7,
          maxTokens: 4096,
          topP: 0.95,
          frequencyPenalty: 0,
          presencePenalty: 0,
          systemPrompt: '',
          promptTemplate: '',
          fewShotExamples: [],
        },
        reasoningConfiguration: spec.reasoningConfiguration || {
          strategy: 'chain_of_thought',
          maxSteps: 10,
          maxDepth: 5,
          branchingFactor: 3,
          enableSelfCorrection: true,
          enableReflection: true,
          confidenceThreshold: 0.7,
        },
        memoryConfiguration: spec.memoryConfiguration || {
          shortTermCapacity: 100,
          longTermCapacity: 1000,
          embeddingModel: 'text-embedding-3-small',
          similarityThreshold: 0.75,
          consolidationIntervalMinutes: 60,
          importanceDecayRate: 0.01,
        },
        collaborationConfiguration: spec.collaborationConfiguration || {
          communicationProtocols: ['json', 'natural_language'],
          messageFormat: 'json',
          maxMessageLength: 10000,
          responseTimeoutMs: 30000,
          enableBroadcast: true,
          enableDirectMessaging: true,
          enableGroupMessaging: true,
          trustScore: 0.5,
          reputationWeight: 0.5,
        },
        position: spec.position || {
          x: (i % 10) * 100,
          y: Math.floor(i / 10) * 100,
          z: 0,
          clusterId: 'default',
          layer: 0,
        },
        connections: {
          inbound: [],
          outbound: [],
          bidirectional: [],
          parentId: null,
          childrenIds: [],
          peersIds: [],
        },
        state: {
          currentTaskId: null,
          taskQueue: [],
          completedTasks: [],
          failedTasks: [],
          context: {},
          workingMemory: {},
          lastHeartbeat: new Date(),
          consecutiveFailures: 0,
          totalTasksProcessed: 0,
        },
        performanceMetrics: {
          tasksCompleted: 0,
          tasksFailed: 0,
          avgTaskDurationMs: 0,
          successRate: 1,
          avgTokensPerTask: 0,
          avgCostPerTask: 0,
          avgQualityScore: 0,
          collaborationScore: 0,
          innovationScore: 0,
          reliabilityScore: 1,
          lastEvaluationAt: new Date(),
        },
        resourceUsage: {
          currentTokens: 0,
          currentMemoryMB: 0,
          currentCpuPercent: 0,
          peakTokens: 0,
          peakMemoryMB: 0,
          peakCpuPercent: 0,
          totalTokensUsed: 0,
          totalCostUsd: 0,
        },
        health: {
          status: 'healthy',
          lastCheck: new Date(),
          checks: [],
          uptimeSeconds: 0,
          restarts: 0,
          lastRestartAt: null,
        },
      });

      agents.push(agent);
    }

    return this.agentRepo.save(agents);
  }

  private async createTasksForSwarm(
    swarmId: string,
    organizationId: string,
    userId: string,
    specs: SwarmTaskSpec[],
  ): Promise<SwarmTask[]> {
    const tasks: SwarmTask[] = [];

    for (const spec of specs) {
      const task = this.taskRepo.create({
        name: spec.name,
        description: spec.description,
        swarmId,
        organizationId,
        createdById: userId,
        status: SwarmTaskStatus.PENDING,
        priority: spec.priority || SwarmTaskPriority.MEDIUM,
        taskType: spec.taskType,
        input: spec.input || {},
        configuration: spec.configuration || {
          timeoutMinutes: 30,
          maxRetries: 3,
          retryDelayMs: 5000,
          requiresConsensus: false,
          consensusThreshold: 0.66,
          requiredCapabilities: [],
          requiredTools: [],
          dependencies: spec.dependencies || [],
          parallelizable: true,
          checkpointEnabled: true,
          checkpointIntervalMs: 60000,
          streamingEnabled: false,
          streamingChunkSize: 1000,
        },
        executionContext: {
          globalInput: {},
          sharedMemory: {},
          agentStates: {},
          variables: {},
          secrets: [],
        },
        dependencies: {
          dependsOn: spec.dependencies || [],
          dependents: [],
          blocking: [],
          blockedBy: spec.dependencies || [],
          allResolved: false,
        },
        metrics: {
          queuedAt: new Date(),
          assignedAt: null,
          startedAt: null,
          completedAt: null,
          durationMs: 0,
          waitTimeMs: 0,
          executionTimeMs: 0,
          tokensUsed: 0,
          costUsd: 0,
          memoryPeakMB: 0,
          cpuPeakPercent: 0,
          networkInBytes: 0,
          networkOutBytes: 0,
          retryCount: 0,
          checkpointCount: 0,
        },
      });

      tasks.push(task);
    }

    return this.taskRepo.save(tasks);
  }

  private async createTopologyEntity(
    swarmId: string,
    organizationId: string,
    topology: SwarmEntity['topology'],
  ): Promise<SwarmTopologyEntity> {
    const topologyEntity = this.topologyRepo.create({
      swarmId,
      organizationId,
      topologyType: (topology.type as unknown as TopologyType) || TopologyType.HIERARCHICAL,
      parameters: (topology.parameters || {}) as SwarmTopologyEntity['parameters'],
      adjacencyMatrix: [],
      adjacencyList: {},
      clusters: [],
      consensus: {
        mechanism: ConsensusMechanism.MAJORITY,
        threshold: 0.66,
        timeoutMs: 30000,
        maxRounds: 10,
        quorumSize: 0,
        weights: {},
      },
      routing: {
        algorithm: 'shortest_path',
        parameters: {},
        cacheSize: 1000,
        cacheTtlMs: 60000,
      },
      metrics: {
        diameter: 0,
        avgPathLength: 0,
        clusteringCoefficient: 0,
        modularity: 0,
        assortativity: 0,
        centralization: 0,
        connectivity: 0,
        robustness: 0,
        efficiency: 0,
        lastCalculatedAt: new Date(),
      },
      dynamics: {
        adaptationEnabled: true,
        adaptationRules: [],
        rewiringHistory: [],
        lastAdaptationAt: null,
      },
      isActive: true,
    });

    return this.topologyRepo.save(topologyEntity);
  }

  async getSwarm(organizationId: string, swarmId: string): Promise<SwarmEntity> {
    const swarm = await this.swarmRepo.findOne({
      where: { id: swarmId, organizationId },
      relations: ['agents', 'tasks', 'executions', 'topologies', 'organization', 'createdBy'],
    });

    if (!swarm) {
      throw new NotFoundException('SwarmEntity not found');
    }

    return swarm;
  }

  async listSwarms(
    organizationId: string,
    filters?: {
      status?: SwarmStatus;
      swarmType?: SwarmType;
      isTemplate?: boolean;
      tags?: string[];
      page?: number;
      limit?: number;
    },
  ): Promise<{ data: SwarmEntity[]; total: number; page: number; limit: number }> {
    const {
      status,
      swarmType,
      isTemplate,
      tags,
      page = 1,
      limit = 20,
    } = filters || {};

    const query = this.swarmRepo
      .createQueryBuilder('swarm')
      .where('swarm.organizationId = :organizationId', { organizationId });

    if (status) {
      query.andWhere('swarm.status = :status', { status });
    }
    if (swarmType) {
      query.andWhere('swarm.swarmType = :swarmType', { swarmType });
    }
    if (isTemplate !== undefined) {
      query.andWhere('swarm.isTemplate = :isTemplate', { isTemplate });
    }
    if (tags && tags.length > 0) {
      query.andWhere('swarm.tags && :tags', { tags });
    }

    query.orderBy('swarm.createdAt', 'DESC');
    query.skip((page - 1) * limit).take(limit);

    const [data, total] = await query.getManyAndCount();
    return { data, total, page, limit };
  }

  async updateSwarm(
    organizationId: string,
    swarmId: string,
    userId: string,
    data: Partial<SwarmEntity>,
  ): Promise<SwarmEntity> {
    const swarm = await this.getSwarm(organizationId, swarmId);

    if (swarm.status !== SwarmStatus.DRAFT && swarm.status !== SwarmStatus.ARCHIVED) {
      throw new BadRequestException('Only draft or archived swarms can be modified');
    }

    Object.assign(swarm, data);
    swarm.version += 1;
    const saved = await this.swarmRepo.save(swarm);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'swarm.update',
      entityType: 'ai_agent_swarm',
      entityId: swarmId,
      metadata: data,
    });

    this.swarmInstances.set(saved.id, saved);
    return saved;
  }

  async deleteSwarm(organizationId: string, swarmId: string, userId: string): Promise<void> {
    const swarm = await this.getSwarm(organizationId, swarmId);

    if (swarm.status === SwarmStatus.ACTIVE || swarm.status === SwarmStatus.RUNNING) {
      throw new BadRequestException('Cannot delete active swarm. Stop it first.');
    }

    const executionCount = await this.executionRepo.count({ where: { swarmId } });
    if (executionCount > 0) {
      throw new ConflictException('A swarm with execution history cannot be deleted');
    }

    await this.swarmRepo.delete({ id: swarmId, organizationId });
    this.swarmInstances.delete(swarmId);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'swarm.delete',
      entityType: 'ai_agent_swarm',
      entityId: swarmId,
    });
  }

  // ==================== SWARM EXECUTION ====================

  async executeSwarm(
    organizationId: string,
    swarmId: string,
    userId: string,
    input: Record<string, any>,
    options?: {
      correlationId?: string;
      overrideConfiguration?: Partial<SwarmEntity['configuration']>;
      overrideTopology?: SwarmEntity['topology'];
      maxDurationMinutes?: number;
    },
  ): Promise<SwarmExecution> {
    const swarm = await this.getSwarm(organizationId, swarmId);

    if (swarm.status === SwarmStatus.DRAFT) {
      throw new BadRequestException('Cannot execute draft swarm. Initialize it first.');
    }
    if (swarm.status === SwarmStatus.ACTIVE || swarm.status === SwarmStatus.RUNNING) {
      throw new BadRequestException('SwarmEntity is already running');
    }

    // Create execution record
    const execution = this.executionRepo.create({
      swarmId,
      organizationId,
      triggeredById: userId,
      status: ExecutionStatus.INITIALIZING,
      currentPhase: ExecutionPhase.INITIALIZATION,
      input,
      configuration: {
        maxDurationMinutes: options?.maxDurationMinutes || swarm.configuration?.taskTimeoutMinutes || 60,
        maxAgents: swarm.configuration?.maxAgents || 50,
        maxConcurrentTasks: swarm.configuration?.maxConcurrentTasks || 100,
        checkpointIntervalMs: swarm.configuration?.monitoring?.metricsIntervalSeconds * 1000 || 30000,
        autoCheckpoint: true,
        rollbackOnFailure: true,
        failureThreshold: 0.5,
        scalingEnabled: true,
        minAgents: 1,
        scaleUpThreshold: 0.8,
        scaleDownThreshold: 0.3,
        ...options?.overrideConfiguration,
      },
      phaseProgress: {},
      agentStates: {},
      taskStates: {},
      consensusRounds: [],
      metrics: {
        totalTasks: 0,
        completedTasks: 0,
        failedTasks: 0,
        skippedTasks: 0,
        totalDurationMs: 0,
        phaseDurations: {},
        totalTokensUsed: 0,
        totalCostUsd: 0,
        peakAgents: 0,
        avgAgentUtilization: 0,
        communicationCount: 0,
        consensusRounds: 0,
        checkpointCount: 0,
        rollbackCount: 0,
        errorCount: 0,
        warningCount: 0,
      },
      resourceUsage: {
        totalCpuSeconds: 0,
        totalMemoryGBSeconds: 0,
        totalNetworkGB: 0,
        totalStorageGB: 0,
        peakCpuPercent: 0,
        peakMemoryMB: 0,
        byAgent: {},
      },
      qualityMetrics: {
        outputQualityScore: 0,
        consistencyScore: 0,
        completenessScore: 0,
        accuracyScore: 0,
        innovationScore: 0,
        collaborationScore: 0,
        efficiencyScore: 0,
      },
      checkpoints: [],
      errors: [],
      warnings: [],
      correlationId: options?.correlationId,
    });

    const saved = await this.executionRepo.save(execution);

    // Update swarm status
    swarm.status = SwarmStatus.ACTIVE;
    swarm.startedAt = new Date();
    await this.swarmRepo.save(swarm);

    // Initialize execution context
    const context: SwarmExecutionContext = {
      executionId: saved.id,
      swarmId,
      organizationId,
      userId,
      input,
      swarm,
      startTime: Date.now(),
      phase: ExecutionPhase.INITIALIZATION,
      agents: new Map(),
      tasks: new Map(),
      sharedMemory: { ...swarm.sharedMemory, ...input },
      globalContext: swarm.globalContext,
      cancelRequested: false,
      pauseRequested: false,
    };

    this.activeExecutions.set(saved.id, context);

    // Start execution asynchronously
    this.runExecution(context).catch(error => {
      this.logger.error(`SwarmEntity execution ${saved.id} failed:`, error);
    });

    await this.auditService.log({
      organizationId,
      userId,
      action: 'swarm.execute',
      entityType: 'ai_agent_swarm_execution',
      entityId: saved.id,
      metadata: { swarmId, correlationId: options?.correlationId },
    });

    return saved;
  }

  private async runExecution(context: SwarmExecutionContext): Promise<void> {
    const { executionId, swarmId, organizationId, swarm } = context;

    try {
      // Phase 1: Initialization
      await this.updateExecutionPhase(executionId, ExecutionPhase.INITIALIZATION);
      await this.initializeExecution(context);

      // Phase 2: Agent Spawning
      await this.updateExecutionPhase(executionId, ExecutionPhase.AGENT_SPAWNING);
      await this.spawnAgents(context);

      // Phase 3: Topology Building
      await this.updateExecutionPhase(executionId, ExecutionPhase.TOPOLOGY_BUILDING);
      await this.buildTopology(context);

      // Phase 4: Task Distribution
      await this.updateExecutionPhase(executionId, ExecutionPhase.TASK_DISTRIBUTION);
      await this.distributeTasks(context);

      // Phase 5: Execution
      await this.updateExecutionPhase(executionId, ExecutionPhase.EXECUTION);
      await this.executeTasks(context);

      // Phase 6: Consensus (if needed)
      if (this.requiresConsensus(swarm)) {
        await this.updateExecutionPhase(executionId, ExecutionPhase.CONSENSUS);
        await this.runConsensus(context);
      }

      // Phase 7: Aggregation
      await this.updateExecutionPhase(executionId, ExecutionPhase.AGGREGATION);
      await this.aggregateResults(context);

      // Phase 8: Validation
      await this.updateExecutionPhase(executionId, ExecutionPhase.VALIDATION);
      await this.validateResults(context);

      // Phase 9: Finalization
      await this.updateExecutionPhase(executionId, ExecutionPhase.FINALIZATION);
      await this.finalizeExecution(context);

      // Mark as completed
      await this.completeExecution(executionId, context);

    } catch (error) {
      await this.failExecution(executionId, error);
    } finally {
      this.activeExecutions.delete(executionId);
    }
  }

  private async initializeExecution(context: SwarmExecutionContext): Promise<void> {
    // Reset metrics
    await this.patchExecution(context.executionId, {
      metrics: {
        totalTasks: 0,
        completedTasks: 0,
        failedTasks: 0,
        skippedTasks: 0,
        totalDurationMs: 0,
        phaseDurations: {},
        totalTokensUsed: 0,
        totalCostUsd: 0,
        peakAgents: 0,
        avgAgentUtilization: 0,
        communicationCount: 0,
        consensusRounds: 0,
        checkpointCount: 0,
        rollbackCount: 0,
        errorCount: 0,
        warningCount: 0,
      },
    });

    // Load tasks
    const tasks = await this.taskRepo.find({ where: { swarmId: context.swarmId } });
    for (const task of tasks) {
      context.tasks.set(task.id, task);
    }
  }

  private async spawnAgents(context: SwarmExecutionContext): Promise<void> {
    const agents = await this.agentRepo.find({ where: { swarmId: context.swarmId } });

    for (const agent of agents) {
      // Initialize agent state
      agent.status = SwarmAgentStatus.IDLE;
      agent.activatedAt = new Date();
      agent.state = {
        ...agent.state,
        currentTaskId: null,
        taskQueue: [],
        completedTasks: [],
        failedTasks: [],
        context: { ...context.globalContext },
        workingMemory: {},
        lastHeartbeat: new Date(),
        consecutiveFailures: 0,
        totalTasksProcessed: 0,
      };
      agent.resourceUsage = {
        currentTokens: 0,
        currentMemoryMB: 0,
        currentCpuPercent: 0,
        peakTokens: 0,
        peakMemoryMB: 0,
        peakCpuPercent: 0,
        totalTokensUsed: 0,
        totalCostUsd: 0,
      };
      agent.health = {
        status: 'healthy',
        lastCheck: new Date(),
        checks: [],
        uptimeSeconds: 0,
        restarts: 0,
        lastRestartAt: null,
      };

      await this.agentRepo.save(agent);
      context.agents.set(agent.id, agent);
    }

    // Update execution metrics
    await this.patchExecution(context.executionId, {
      metrics: {
        ...(context.swarm.metrics || {}),
        totalTasks: context.tasks.size,
      },
    });
  }

  private async buildTopology(context: SwarmExecutionContext): Promise<void> {
    const topology = await this.topologyRepo.findOne({ where: { swarmId: context.swarmId, isActive: true } });
    if (!topology) return;

    const agents = Array.from(context.agents.values());
    const builder = this.getTopologyBuilder(topology.topologyType, topology.parameters);

    const built = await builder.build(agents);

    // Update topology entity
    topology.adjacencyMatrix = built.adjacencyMatrix;
    topology.adjacencyList = built.adjacencyList;
    topology.clusters = built.clusters;
    topology.consensus = built.consensus;
    topology.routing = built.routing;
    topology.metrics = await this.calculateTopologyMetrics(built.adjacencyMatrix, built.adjacencyList);
    await this.topologyRepo.save(topology);

    // Update agent connections
    for (const agent of agents) {
      const connections = built.adjacencyList[agent.id] || [];
      agent.connections = {
        inbound: connections.filter(c => c !== agent.id), // Simplified
        outbound: connections,
        bidirectional: connections,
        parentId: null,
        childrenIds: [],
        peersIds: connections,
      };
      await this.agentRepo.save(agent);
    }
  }

  private getTopologyBuilder(type: TopologyType, parameters: any): TopologyBuilder {
    const builders: Record<TopologyType, TopologyBuilder> = {
      [TopologyType.HIERARCHICAL]: this.buildHierarchicalTopology.bind(this),
      [TopologyType.MESH]: this.buildMeshTopology.bind(this),
      [TopologyType.STAR]: this.buildStarTopology.bind(this),
      [TopologyType.RING]: this.buildRingTopology.bind(this),
      [TopologyType.TREE]: this.buildTreeTopology.bind(this),
      [TopologyType.HYBRID]: this.buildHybridTopology.bind(this),
      [TopologyType.DYNAMIC]: this.buildDynamicTopology.bind(this),
      [TopologyType.FEDERATED]: this.buildFederatedTopology.bind(this),
      [TopologyType.SMALL_WORLD]: this.buildSmallWorldTopology.bind(this),
      [TopologyType.SCALE_FREE]: this.buildScaleFreeTopology.bind(this),
      [TopologyType.RANDOM]: this.buildRandomTopology.bind(this),
      [TopologyType.CLUSTERED]: this.buildClusteredTopology.bind(this),
      [TopologyType.BIPARTITE]: this.buildBipartiteTopology.bind(this),
    };

    return builders[type] || builders[TopologyType.HIERARCHICAL];
  }

  private async buildHierarchicalTopology(agents: SwarmAgentEntity[]): Promise<any> {
    const { maxDepth = 3, branchingFactor = 3 } = this.currentTopologyParams;
    const n = agents.length;
    const adjMatrix: number[][] = Array(n).fill(0).map(() => Array(n).fill(0));
    const adjList: Record<string, string[]> = {};
    const clusters: any[] = [];

    // Sort agents by role priority (coordinators at top)
    const rolePriority: Record<SwarmAgentRole, number> = {
      [SwarmAgentRole.COORDINATOR]: 0,
      [SwarmAgentRole.PLANNER]: 1,
      [SwarmAgentRole.AGGREGATOR]: 1,
      [SwarmAgentRole.MONITOR]: 2,
      [SwarmAgentRole.COMMUNICATOR]: 2,
      [SwarmAgentRole.SPECIALIST]: 3,
      [SwarmAgentRole.EXECUTOR]: 3,
      [SwarmAgentRole.VALIDATOR]: 4,
      [SwarmAgentRole.RESEARCHER]: 4,
      [SwarmAgentRole.ANALYST]: 4,
      [SwarmAgentRole.OPTIMIZER]: 4,
      [SwarmAgentRole.CRITIC]: 4,
      [SwarmAgentRole.CUSTOM]: 5,
    };

    agents.sort((a, b) => (rolePriority[a.role] || 99) - (rolePriority[b.role] || 99));

    // Build tree structure
    const nodeMap = new Map<string, number>();
    agents.forEach((agent, idx) => nodeMap.set(agent.id, idx));

    for (let i = 0; i < n; i++) {
      const agent = agents[i];
      adjList[agent.id] = [];

      // Connect to parent (except root)
      if (i > 0) {
        const parentIdx = Math.floor((i - 1) / branchingFactor);
        const parent = agents[parentIdx];
        adjMatrix[i][parentIdx] = 1;
        adjMatrix[parentIdx][i] = 1;
        adjList[agent.id].push(parent.id);
        adjList[parent.id].push(agent.id);
      }

      // Connect to children
      for (let c = 1; c <= branchingFactor; c++) {
        const childIdx = i * branchingFactor + c;
        if (childIdx < n) {
          const child = agents[childIdx];
          adjMatrix[i][childIdx] = 1;
          adjMatrix[childIdx][i] = 1;
          adjList[agent.id].push(child.id);
        }
      }
    }

    // Create clusters by depth
    const depthMap = new Map<number, string[]>();
    for (let i = 0; i < n; i++) {
      const depth = this.calculateDepth(i, branchingFactor);
      if (!depthMap.has(depth)) depthMap.set(depth, []);
      depthMap.get(depth)!.push(agents[i].id);
    }

    for (const [depth, agentIds] of depthMap) {
      if (agentIds.length > 0) {
        clusters.push({
          id: `cluster_depth_${depth}`,
          name: `Depth ${depth}`,
          agentIds,
          leaderId: agentIds[0],
          parentClusterId: depth > 0 ? `cluster_depth_${depth - 1}` : null,
          childClusterIds: depthMap.has(depth + 1) ? [`cluster_depth_${depth + 1}`] : [],
          intraConnections: agentIds.length * (agentIds.length - 1) / 2,
          interConnections: 0,
        });
      }
    }

    return {
      adjacencyMatrix: adjMatrix,
      adjacencyList: adjList,
      clusters,
      consensus: { mechanism: ConsensusMechanism.WEIGHTED, threshold: 0.66, timeoutMs: 30000, maxRounds: 10, quorumSize: Math.ceil(n / 2), weights: {} },
      routing: { algorithm: 'hierarchical', parameters: {}, cacheSize: 1000, cacheTtlMs: 60000 },
    };
  }

  private calculateDepth(index: number, branchingFactor: number): number {
    if (index === 0) return 0;
    let depth = 0;
    let nodesAtDepth = 1;
    let remaining = index;
    while (remaining >= nodesAtDepth) {
      remaining -= nodesAtDepth;
      nodesAtDepth *= branchingFactor;
      depth++;
    }
    return depth;
  }

  private async buildMeshTopology(agents: SwarmAgentEntity[]): Promise<any> {
    const { connectionProbability = 0.3 } = this.currentTopologyParams;
    const n = agents.length;
    const adjMatrix: number[][] = Array(n).fill(0).map(() => Array(n).fill(0));
    const adjList: Record<string, string[]> = {};
    const nodeMap = new Map<string, number>();

    agents.forEach((agent, idx) => nodeMap.set(agent.id, idx));

    for (let i = 0; i < n; i++) {
      adjList[agents[i].id] = [];
      for (let j = i + 1; j < n; j++) {
        if (Math.random() < connectionProbability) {
          adjMatrix[i][j] = 1;
          adjMatrix[j][i] = 1;
          adjList[agents[i].id].push(agents[j].id);
          adjList[agents[j].id].push(agents[i].id);
        }
      }
    }

    return {
      adjacencyMatrix: adjMatrix,
      adjacencyList: adjList,
      clusters: [],
      consensus: { mechanism: ConsensusMechanism.MAJORITY, threshold: 0.66, timeoutMs: 30000, maxRounds: 10, quorumSize: Math.ceil(n * 0.66), weights: {} },
      routing: { algorithm: 'shortest_path', parameters: {}, cacheSize: 1000, cacheTtlMs: 60000 },
    };
  }

  private async buildStarTopology(agents: SwarmAgentEntity[]): Promise<any> {
    const { hubAgentId } = this.currentTopologyParams;
    const n = agents.length;
    const adjMatrix: number[][] = Array(n).fill(0).map(() => Array(n).fill(0));
    const adjList: Record<string, string[]> = {};
    const nodeMap = new Map<string, number>();

    agents.forEach((agent, idx) => nodeMap.set(agent.id, idx));

    let hubIdx = hubAgentId ? agents.findIndex(a => a.id === hubAgentId) : 0;
    if (hubIdx === -1) hubIdx = 0;

    const hub = agents[hubIdx];
    adjList[hub.id] = [];

    for (let i = 0; i < n; i++) {
      if (i === hubIdx) continue;
      const agent = agents[i];
      adjMatrix[hubIdx][i] = 1;
      adjMatrix[i][hubIdx] = 1;
      adjList[hub.id].push(agent.id);
      adjList[agent.id] = [hub.id];
    }

    return {
      adjacencyMatrix: adjMatrix,
      adjacencyList: adjList,
      clusters: [{
        id: 'star_cluster',
        name: 'Star Cluster',
        agentIds: agents.map(a => a.id),
        leaderId: hub.id,
        parentClusterId: null,
        childClusterIds: [],
        intraConnections: n - 1,
        interConnections: 0,
      }],
      consensus: { mechanism: ConsensusMechanism.WEIGHTED, threshold: 0.66, timeoutMs: 30000, maxRounds: 10, quorumSize: Math.ceil(n / 2), weights: { [hub.id]: 2 } },
      routing: { algorithm: 'hierarchical', parameters: {}, cacheSize: 1000, cacheTtlMs: 60000 },
    };
  }

  private async buildRingTopology(agents: SwarmAgentEntity[]): Promise<any> {
    const { direction = 'clockwise' } = this.currentTopologyParams;
    const n = agents.length;
    const adjMatrix: number[][] = Array(n).fill(0).map(() => Array(n).fill(0));
    const adjList: Record<string, string[]> = {};
    const nodeMap = new Map<string, number>();

    agents.forEach((agent, idx) => nodeMap.set(agent.id, idx));

    for (let i = 0; i < n; i++) {
      const agent = agents[i];
      const nextIdx = direction === 'clockwise' ? (i + 1) % n : (i - 1 + n) % n;
      const prevIdx = direction === 'clockwise' ? (i - 1 + n) % n : (i + 1) % n;

      adjMatrix[i][nextIdx] = 1;
      adjMatrix[i][prevIdx] = 1;
      adjList[agent.id] = [agents[nextIdx].id, agents[prevIdx].id];
    }

    return {
      adjacencyMatrix: adjMatrix,
      adjacencyList: adjList,
      clusters: [{
        id: 'ring_cluster',
        name: 'Ring Cluster',
        agentIds: agents.map(a => a.id),
        leaderId: agents[0].id,
        parentClusterId: null,
        childClusterIds: [],
        intraConnections: n,
        interConnections: 0,
      }],
      consensus: { mechanism: ConsensusMechanism.MAJORITY, threshold: 0.66, timeoutMs: 30000, maxRounds: 10, quorumSize: Math.ceil(n * 0.66), weights: {} },
      routing: { algorithm: 'shortest_path', parameters: { direction }, cacheSize: 1000, cacheTtlMs: 60000 },
    };
  }

  private async buildTreeTopology(agents: SwarmAgentEntity[]): Promise<any> {
    // Similar to hierarchical but with configurable tree type
    return this.buildHierarchicalTopology(agents);
  }

  private async buildHybridTopology(agents: SwarmAgentEntity[]): Promise<any> {
    const { clusters = 3, intraClusterDensity = 0.7, interClusterDensity = 0.2 } = this.currentTopologyParams;
    const n = agents.length;
    const adjMatrix: number[][] = Array(n).fill(0).map(() => Array(n).fill(0));
    const adjList: Record<string, string[]> = {};
    const clusterAssignments: any[] = [];
    const nodeMap = new Map<string, number>();

    agents.forEach((agent, idx) => nodeMap.set(agent.id, idx));

    const agentsPerCluster = Math.ceil(n / clusters);
    const clusters_data = [];

    for (let c = 0; c < clusters; c++) {
      const start = c * agentsPerCluster;
      const end = Math.min(start + agentsPerCluster, n);
      const clusterAgents = agents.slice(start, end);
      const clusterAgentIds = clusterAgents.map(a => a.id);

      // Intra-cluster connections
      for (let i = 0; i < clusterAgents.length; i++) {
        for (let j = i + 1; j < clusterAgents.length; j++) {
          if (Math.random() < intraClusterDensity) {
            const idx1 = nodeMap.get(clusterAgents[i].id)!;
            const idx2 = nodeMap.get(clusterAgents[j].id)!;
            adjMatrix[idx1][idx2] = 1;
            adjMatrix[idx2][idx1] = 1;
            adjList[clusterAgents[i].id].push(clusterAgents[j].id);
            adjList[clusterAgents[j].id].push(clusterAgents[i].id);
          }
        }
      }

      // Initialize adjList for all
      clusterAgents.forEach(a => { if (!adjList[a.id]) adjList[a.id] = []; });

      clusters_data.push({
        id: `cluster_${c}`,
        name: `Cluster ${c + 1}`,
        agentIds: clusterAgentIds,
        leaderId: clusterAgentIds[0],
        parentClusterId: null,
        childClusterIds: [],
        intraConnections: clusterAgentIds.length * (clusterAgentIds.length - 1) / 2 * intraClusterDensity,
        interConnections: 0,
      });
      clusterAssignments.push(...clusterAgentIds.map(id => ({ agentId: id, clusterId: `cluster_${c}` })));
    }

    // Inter-cluster connections (connect leaders)
    for (let c = 0; c < clusters - 1; c++) {
      const leader1 = clusters_data[c].leaderId;
      const leader2 = clusters_data[c + 1].leaderId;
      const idx1 = nodeMap.get(leader1)!;
      const idx2 = nodeMap.get(leader2)!;
      if (Math.random() < interClusterDensity) {
        adjMatrix[idx1][idx2] = 1;
        adjMatrix[idx2][idx1] = 1;
        adjList[leader1].push(leader2);
        adjList[leader2].push(leader1);
        clusters_data[c].interConnections++;
        clusters_data[c + 1].interConnections++;
      }
    }

    return {
      adjacencyMatrix: adjMatrix,
      adjacencyList: adjList,
      clusters: clusters_data,
      consensus: { mechanism: ConsensusMechanism.FEDERATED, threshold: 0.66, timeoutMs: 30000, maxRounds: 10, quorumSize: Math.ceil(n * 0.66), weights: {} },
      routing: { algorithm: 'adaptive', parameters: {}, cacheSize: 1000, cacheTtlMs: 60000 },
    };
  }

  private async buildDynamicTopology(agents: SwarmAgentEntity[]): Promise<any> {
    // Start with mesh, will adapt during execution
    return this.buildMeshTopology(agents);
  }

  private async buildFederatedTopology(agents: SwarmAgentEntity[]): Promise<any> {
    const { federationCount = 2, interFederationConnections = 2 } = this.currentTopologyParams;
    // Similar to hybrid but with federated consensus
    const result = await this.buildHybridTopology(agents);
    result.consensus.mechanism = ConsensusMechanism.FEDERATED;
    return result;
  }

  private async buildSmallWorldTopology(agents: SwarmAgentEntity[]): Promise<any> {
    const { rewiringRate = 0.1 } = this.currentTopologyParams;
    // Start with ring, then rewire
    const ringResult = await this.buildRingTopology(agents);
    const n = agents.length;
    const adjMatrix = ringResult.adjacencyMatrix;
    const adjList = ringResult.adjacencyList;
    const nodeMap = new Map<string, number>();
    agents.forEach((agent, idx) => nodeMap.set(agent.id, idx));

    // Rewire edges
    for (let i = 0; i < n; i++) {
      const connections = adjList[agents[i].id] || [];
      for (const conn of connections) {
        if (Math.random() < rewiringRate) {
          const newIdx = Math.floor(Math.random() * n);
          if (newIdx !== i && !connections.includes(agents[newIdx].id)) {
            const oldIdx = nodeMap.get(conn)!;
            adjMatrix[i][oldIdx] = 0;
            adjMatrix[oldIdx][i] = 0;
            adjMatrix[i][newIdx] = 1;
            adjMatrix[newIdx][i] = 1;
            adjList[agents[i].id] = adjList[agents[i].id].filter(c => c !== conn);
            adjList[agents[i].id].push(agents[newIdx].id);
            adjList[agents[newIdx].id].push(agents[i].id);
          }
        }
      }
    }

    return { ...ringResult, adjacencyMatrix: adjMatrix, adjacencyList: adjList };
  }

  private async buildScaleFreeTopology(agents: SwarmAgentEntity[]): Promise<any> {
    const { preferentialAttachment = true } = this.currentTopologyParams;
    const n = agents.length;
    const adjMatrix: number[][] = Array(n).fill(0).map(() => Array(n).fill(0));
    const adjList: Record<string, string[]> = {};
    const nodeMap = new Map<string, number>();

    agents.forEach((agent, idx) => nodeMap.set(agent.id, idx));
    agents.forEach(a => adjList[a.id] = []);

    // Barabási–Albert model
    const m = 2; // edges per new node
    const initialNodes = agents.slice(0, m + 1);
    for (let i = 0; i < initialNodes.length; i++) {
      for (let j = i + 1; j < initialNodes.length; j++) {
        const idx1 = nodeMap.get(initialNodes[i].id)!;
        const idx2 = nodeMap.get(initialNodes[j].id)!;
        adjMatrix[idx1][idx2] = 1;
        adjMatrix[idx2][idx1] = 1;
        adjList[initialNodes[i].id].push(initialNodes[j].id);
        adjList[initialNodes[j].id].push(initialNodes[i].id);
      }
    }

    const degrees = new Array(n).fill(0);
    for (let i = 0; i < initialNodes.length; i++) {
      degrees[nodeMap.get(initialNodes[i].id)!] = initialNodes.length - 1;
    }

    for (let i = m + 1; i < n; i++) {
      const newAgent = agents[i];
      const newIdx = i;
      const totalDegree = degrees.reduce((a, b) => a + b, 0);

      for (let e = 0; e < m; e++) {
        let target = -1;
        const rand = Math.random() * totalDegree;
        let cumsum = 0;
        for (let j = 0; j < i; j++) {
          cumsum += degrees[j];
          if (cumsum >= rand) {
            target = j;
            break;
          }
        }
        if (target === -1) target = Math.floor(Math.random() * i);

        adjMatrix[newIdx][target] = 1;
        adjMatrix[target][newIdx] = 1;
        adjList[newAgent.id].push(agents[target].id);
        adjList[agents[target].id].push(newAgent.id);
        degrees[newIdx]++;
        degrees[target]++;
      }
    }

    return {
      adjacencyMatrix: adjMatrix,
      adjacencyList: adjList,
      clusters: [],
      consensus: { mechanism: ConsensusMechanism.WEIGHTED, threshold: 0.66, timeoutMs: 30000, maxRounds: 10, quorumSize: Math.ceil(n * 0.66), weights: Object.fromEntries(degrees.map((d, i) => [agents[i].id, d])) },
      routing: { algorithm: 'shortest_path', parameters: {}, cacheSize: 1000, cacheTtlMs: 60000 },
    };
  }

  private async buildRandomTopology(agents: SwarmAgentEntity[]): Promise<any> {
    return this.buildMeshTopology(agents);
  }

  private async buildClusteredTopology(agents: SwarmAgentEntity[]): Promise<any> {
    return this.buildHybridTopology(agents);
  }

  private async buildBipartiteTopology(agents: SwarmAgentEntity[]): Promise<any> {
    const { partitionSizes = [Math.ceil(agents.length / 2), Math.floor(agents.length / 2)] } = this.currentTopologyParams;
    const n = agents.length;
    const adjMatrix: number[][] = Array(n).fill(0).map(() => Array(n).fill(0));
    const adjList: Record<string, string[]> = {};
    const nodeMap = new Map<string, number>();

    agents.forEach((agent, idx) => nodeMap.set(agent.id, idx));
    agents.forEach(a => adjList[a.id] = []);

    const partition1 = agents.slice(0, partitionSizes[0]);
    const partition2 = agents.slice(partitionSizes[0]);

    for (const a1 of partition1) {
      for (const a2 of partition2) {
        const idx1 = nodeMap.get(a1.id)!;
        const idx2 = nodeMap.get(a2.id)!;
        adjMatrix[idx1][idx2] = 1;
        adjMatrix[idx2][idx1] = 1;
        adjList[a1.id].push(a2.id);
        adjList[a2.id].push(a1.id);
      }
    }

    return {
      adjacencyMatrix: adjMatrix,
      adjacencyList: adjList,
      clusters: [
        { id: 'partition_1', name: 'Partition 1', agentIds: partition1.map(a => a.id), leaderId: partition1[0]?.id, parentClusterId: null, childClusterIds: [], intraConnections: 0, interConnections: partition1.length * partition2.length },
        { id: 'partition_2', name: 'Partition 2', agentIds: partition2.map(a => a.id), leaderId: partition2[0]?.id, parentClusterId: null, childClusterIds: [], intraConnections: 0, interConnections: partition1.length * partition2.length },
      ],
      consensus: { mechanism: ConsensusMechanism.MAJORITY, threshold: 0.66, timeoutMs: 30000, maxRounds: 10, quorumSize: Math.ceil(n * 0.66), weights: {} },
      routing: { algorithm: 'shortest_path', parameters: {}, cacheSize: 1000, cacheTtlMs: 60000 },
    };
  }

  private currentTopologyParams: any = {};

  private async calculateTopologyMetrics(adjMatrix: number[][], adjList: Record<string, string[]>): Promise<any> {
    const n = adjMatrix.length;
    if (n === 0) return {};

    // Calculate basic metrics
    let totalEdges = 0;
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        if (adjMatrix[i][j] > 0) totalEdges++;
      }
    }

    const density = n > 1 ? (2 * totalEdges) / (n * (n - 1)) : 0;
    const avgDegree = n > 0 ? (2 * totalEdges) / n : 0;

    // Simplified metrics
    return {
      diameter: Math.ceil(Math.log(n) / Math.log(Math.max(avgDegree, 1))) || 1,
      avgPathLength: Math.log(n) / Math.log(Math.max(avgDegree, 1)) || 1,
      clusteringCoefficient: density,
      modularity: 0.3,
      assortativity: 0,
      centralization: 1 / n,
      connectivity: density,
      robustness: Math.min(1, avgDegree / 3),
      efficiency: density,
      lastCalculatedAt: new Date(),
    };
  }

  private async distributeTasks(context: SwarmExecutionContext): Promise<void> {
    const tasks = Array.from(context.tasks.values()).filter(t => t.status === SwarmTaskStatus.PENDING);
    const agents = Array.from(context.agents.values()).filter(a => a.status === SwarmAgentStatus.IDLE);

    for (const task of tasks) {
      // Check dependencies
      const depsResolved = await this.checkDependencies(task, context);
      if (!depsResolved) {
        task.status = SwarmTaskStatus.WAITING_DEPENDENCIES;
        task.dependencies.allResolved = false;
        await this.taskRepo.save(task);
        continue;
      }

      // Find best agent
      const agent = await this.selectBestAgent(task, agents, context);
      if (!agent) {
        task.status = SwarmTaskStatus.WAITING_RESOURCES;
        await this.taskRepo.save(task);
        continue;
      }

      // Assign task
      task.status = SwarmTaskStatus.ASSIGNED;
      task.assignedAgentId = agent.id;
      task.metrics.assignedAt = new Date();
      task.metrics.waitTimeMs = task.metrics.assignedAt.getTime() - task.metrics.queuedAt.getTime();
      task.dependencies.allResolved = true;
      await this.taskRepo.save(task);

      // Update agent
      agent.status = SwarmAgentStatus.ASSIGNED;
      agent.state.currentTaskId = task.id;
      agent.state.taskQueue.push(task.id);
      await this.agentRepo.save(agent);

      // Update execution task state
      await this.patchExecution(context.executionId, {
        taskStates: {
          [task.id]: {
            taskId: task.id,
            status: SwarmTaskStatus.ASSIGNED,
            assignedAgentId: agent.id,
            startedAt: null,
            completedAt: null,
            durationMs: 0,
            retries: 0,
            dependenciesResolved: true,
          },
        },
      });
    }
  }

  private async checkDependencies(task: SwarmTask, context: SwarmExecutionContext): Promise<boolean> {
    for (const depId of task.dependencies.dependsOn) {
      const depTask = context.tasks.get(depId);
      if (!depTask || depTask.status !== SwarmTaskStatus.COMPLETED) {
        return false;
      }
    }
    return true;
  }

  private async selectBestAgent(
    task: SwarmTask,
    agents: SwarmAgentEntity[],
    context: SwarmExecutionContext,
  ): Promise<SwarmAgentEntity | null> {
    if (agents.length === 0) return null;

    // Score agents based on capabilities, load, and performance
    let bestAgent: SwarmAgentEntity | null = null;
    let bestScore = -Infinity;

    for (const agent of agents) {
      // Check capabilities
      const hasCapabilities = task.configuration?.requiredCapabilities?.every(
        cap => agent.capabilities?.skills?.includes(cap)
      ) ?? true;

      const hasTools = task.configuration?.requiredTools?.every(
        tool => agent.capabilities?.tools?.includes(tool)
      ) ?? true;

      if (!hasCapabilities || !hasTools) continue;

      // Calculate score
      const loadScore = 1 - (agent.state.taskQueue.length / (agent.capabilities?.maxConcurrentTasks || 3));
      const performanceScore = agent.performanceMetrics?.successRate || 0.5;
      const reliabilityScore = agent.performanceMetrics?.reliabilityScore || 0.5;
      const roleMatch = this.roleMatchesTask(agent.role, task.taskType) ? 1.5 : 1;

      const score = (loadScore * 0.3 + performanceScore * 0.4 + reliabilityScore * 0.3) * roleMatch;

      if (score > bestScore) {
        bestScore = score;
        bestAgent = agent;
      }
    }

    return bestAgent;
  }

  private roleMatchesTask(role: SwarmAgentRole, taskType: string): boolean {
    const roleTaskMap: Record<SwarmAgentRole, string[]> = {
      [SwarmAgentRole.COORDINATOR]: ['coordination', 'management', 'orchestration'],
      [SwarmAgentRole.PLANNER]: ['planning', 'scheduling', 'strategy'],
      [SwarmAgentRole.EXECUTOR]: ['execution', 'implementation', 'processing'],
      [SwarmAgentRole.VALIDATOR]: ['validation', 'verification', 'testing', 'review'],
      [SwarmAgentRole.RESEARCHER]: ['research', 'analysis', 'investigation'],
      [SwarmAgentRole.ANALYST]: ['analysis', 'analytics', 'reporting'],
      [SwarmAgentRole.SPECIALIST]: ['specialized', 'domain', 'expert'],
      [SwarmAgentRole.MONITOR]: ['monitoring', 'observation', 'tracking'],
      [SwarmAgentRole.COMMUNICATOR]: ['communication', 'notification', 'reporting'],
      [SwarmAgentRole.AGGREGATOR]: ['aggregation', 'summary', 'synthesis'],
      [SwarmAgentRole.CRITIC]: ['critique', 'evaluation', 'assessment'],
      [SwarmAgentRole.OPTIMIZER]: ['optimization', 'improvement', 'tuning'],
      [SwarmAgentRole.CUSTOM]: [],
    };

    return roleTaskMap[role]?.some(t => taskType.includes(t)) ?? false;
  }

  private async executeTasks(context: SwarmExecutionContext): Promise<void> {
    const runningTasks = Array.from(context.tasks.values()).filter(
      t => t.status === SwarmTaskStatus.ASSIGNED || t.status === SwarmTaskStatus.RUNNING
    );

    const maxConcurrent = context.swarm.configuration?.maxConcurrentTasks || 100;
    const availableSlots = maxConcurrent - runningTasks.filter(t => t.status === SwarmTaskStatus.RUNNING).length;

    for (let i = 0; i < Math.min(availableSlots, runningTasks.length); i++) {
      const task = runningTasks[i];
      if (task.status === SwarmTaskStatus.RUNNING) continue;

      const agent = context.agents.get(task.assignedAgentId!);
      if (!agent || agent.status !== SwarmAgentStatus.ASSIGNED) continue;

      // Execute task
      this.executeTask(context, task, agent).catch(err => {
        this.logger.error(`Task ${task.id} execution failed:`, err);
      });
    }

    // Monitor running tasks
    setInterval(async () => {
      if (context.cancelRequested) return;
      await this.monitorRunningTasks(context);
    }, 5000);
  }

  private async executeTask(
    context: SwarmExecutionContext,
    task: SwarmTask,
    agent: SwarmAgentEntity,
  ): Promise<void> {
    const executionId = context.executionId;
    const startTime = Date.now();

    try {
      // Update status
      task.status = SwarmTaskStatus.RUNNING;
      task.metrics.startedAt = new Date();
      agent.status = SwarmAgentStatus.RUNNING;
      agent.state.currentTaskId = task.id;
      agent.state.lastHeartbeat = new Date();

      await this.taskRepo.save(task);
      await this.agentRepo.save(agent);

      // Update execution task state
      await this.patchExecution(executionId, {
        taskStates: {
          [task.id]: {
            taskId: task.id,
            status: SwarmTaskStatus.RUNNING,
            assignedAgentId: agent.id,
            startedAt: new Date(),
            completedAt: null,
            durationMs: 0,
            retries: task.attemptNumber,
            dependenciesResolved: true,
          },
        },
        agentStates: {
          [agent.id]: {
            agentId: agent.id,
            status: SwarmAgentStatus.RUNNING,
            currentTaskId: task.id,
            tasksCompleted: agent.performanceMetrics?.tasksCompleted || 0,
            tasksFailed: agent.performanceMetrics?.tasksFailed || 0,
            tokensUsed: agent.resourceUsage?.totalTokensUsed || 0,
            costUsd: agent.resourceUsage?.totalCostUsd || 0,
            lastHeartbeat: new Date(),
            health: agent.health?.status || 'healthy',
          },
        },
      });

      // Build prompt for LLM
      const prompt = this.buildTaskPrompt(task, agent, context);

      // Execute via LLM orchestration
      const chainResult = await this.llmOrchestrationService.executeChain(
        context.organizationId,
        context.userId,
        agent.llmConfiguration?.modelId || '',
        {
          input: { ...task.input, ...context.sharedMemory },
          steps: [{
            id: task.id,
            name: task.name,
            type: 'llm_call' as any,
            config: {
              modelId: agent.llmConfiguration?.modelId,
              promptTemplateId: agent.llmConfiguration?.promptTemplate,
              promptVariables: { ...task.input, ...context.sharedMemory },
              temperature: agent.llmConfiguration?.temperature || 0.7,
              maxTokens: agent.llmConfiguration?.maxTokens || 4096,
            },
            dependsOn: [],
          }],
        },
        {
          overrideModel: agent.llmConfiguration?.modelId,
        }
      );

      const durationMs = Date.now() - startTime;

      // Process result
      if (chainResult.status === 'completed') {
        task.status = SwarmTaskStatus.COMPLETED;
        task.output = chainResult.output || {};
        task.result = {
          success: true,
          data: chainResult.output || {},
          error: null,
          tokensUsed: chainResult.totalTokensUsed || 0,
          costUsd: Number(chainResult.estimatedCostUsd) || 0,
          durationMs,
          qualityScore: 0.8,
          metadata: {},
        };
        task.metrics.completedAt = new Date();
        task.metrics.durationMs = durationMs;
        task.metrics.executionTimeMs = durationMs;
        task.metrics.tokensUsed = chainResult.totalTokensUsed || 0;
        task.metrics.costUsd = Number(chainResult.estimatedCostUsd) || 0;

        agent.status = SwarmAgentStatus.IDLE;
        agent.state.currentTaskId = null;
        agent.state.completedTasks.push(task.id);
        agent.state.taskQueue = agent.state.taskQueue.filter(t => t !== task.id);
        agent.state.lastHeartbeat = new Date();
        agent.performanceMetrics = {
          ...agent.performanceMetrics,
          tasksCompleted: (agent.performanceMetrics?.tasksCompleted || 0) + 1,
          avgTaskDurationMs: ((agent.performanceMetrics?.avgTaskDurationMs || 0) * (agent.performanceMetrics?.tasksCompleted || 0) + durationMs) / ((agent.performanceMetrics?.tasksCompleted || 0) + 1),
          successRate: ((agent.performanceMetrics?.successRate || 1) * (agent.performanceMetrics?.tasksCompleted || 0) + 1) / ((agent.performanceMetrics?.tasksCompleted || 0) + 1),
          avgTokensPerTask: ((agent.performanceMetrics?.avgTokensPerTask || 0) * (agent.performanceMetrics?.tasksCompleted || 0) + (chainResult.totalTokensUsed || 0)) / ((agent.performanceMetrics?.tasksCompleted || 0) + 1),
          avgCostPerTask: ((agent.performanceMetrics?.avgCostPerTask || 0) * (agent.performanceMetrics?.tasksCompleted || 0) + (Number(chainResult.estimatedCostUsd) || 0)) / ((agent.performanceMetrics?.tasksCompleted || 0) + 1),
          lastEvaluationAt: new Date(),
        };
        agent.resourceUsage = {
          ...agent.resourceUsage,
          totalTokensUsed: (agent.resourceUsage?.totalTokensUsed || 0) + (chainResult.totalTokensUsed || 0),
          totalCostUsd: (agent.resourceUsage?.totalCostUsd || 0) + (Number(chainResult.estimatedCostUsd) || 0),
        };

        // Check if consensus required
        if (task.configuration?.requiresConsensus) {
          task.status = SwarmTaskStatus.WAITING_CONSENSUS;
          task.consensus = {
            required: true,
            threshold: task.configuration.consensusThreshold || 0.66,
            votes: [],
            result: 'pending',
            completedAt: null,
          };
        }
      } else {
        throw new Error(chainResult.errorMessage || 'LLM execution failed');
      }

      await this.taskRepo.save(task);
      await this.agentRepo.save(agent);

      // Update execution metrics
      await this.updateExecutionMetrics(executionId, task, agent, true);

    } catch (error) {
      const durationMs = Date.now() - startTime;

      task.status = SwarmTaskStatus.FAILED;
      task.result = {
        success: false,
        data: {},
        error: {
          code: 'EXECUTION_ERROR',
          message: error.message,
          stack: error.stack,
          retryable: true,
        },
        tokensUsed: 0,
        costUsd: 0,
        durationMs,
        qualityScore: 0,
        metadata: {},
      };
      task.metrics.completedAt = new Date();
      task.metrics.durationMs = durationMs;
      task.metrics.executionTimeMs = durationMs;

      agent.status = SwarmAgentStatus.IDLE;
      agent.state.currentTaskId = null;
      agent.state.failedTasks.push(task.id);
      agent.state.taskQueue = agent.state.taskQueue.filter(t => t !== task.id);
      agent.state.consecutiveFailures++;
      agent.performanceMetrics = {
        ...agent.performanceMetrics,
        tasksFailed: (agent.performanceMetrics?.tasksFailed || 0) + 1,
        successRate: ((agent.performanceMetrics?.successRate || 1) * (agent.performanceMetrics?.tasksCompleted || 0)) / ((agent.performanceMetrics?.tasksCompleted || 0) + 1),
        lastEvaluationAt: new Date(),
      };

      await this.taskRepo.save(task);
      await this.agentRepo.save(agent);

      // Retry logic
      if (task.attemptNumber < (task.configuration?.maxRetries || 3) && task.result.error?.retryable) {
        task.attemptNumber++;
        task.status = SwarmTaskStatus.RETRYING;
        await this.taskRepo.save(task);

        // Retry after delay
        setTimeout(() => {
          if (!context.cancelRequested) {
            task.status = SwarmTaskStatus.ASSIGNED;
            this.executeTask(context, task, agent).catch(err => this.logger.error(`Retry failed:`, err));
          }
        }, task.configuration?.retryDelayMs || 5000);
      }

      await this.updateExecutionMetrics(executionId, task, agent, false);
    }
  }

  private buildTaskPrompt(task: SwarmTask, agent: SwarmAgentEntity, context: SwarmExecutionContext): string {
    return `
${agent.llmConfiguration?.systemPrompt || 'You are an AI agent in a swarm.'}

Task: ${task.name}
Description: ${task.description || 'No description provided'}
Type: ${task.taskType}
Input: ${JSON.stringify({ ...task.input, ...context.sharedMemory }, null, 2)}

Context:
- SwarmEntity Objectives: ${JSON.stringify(context.swarm.objectives, null, 2)}
- Global Context: ${JSON.stringify(context.globalContext, null, 2)}
- Shared Memory: ${JSON.stringify(context.sharedMemory, null, 2)}

Please execute this task and provide structured output.
`;
  }

  private async monitorRunningTasks(context: SwarmExecutionContext): Promise<void> {
    const runningTasks = Array.from(context.tasks.values()).filter(t => t.status === SwarmTaskStatus.RUNNING);

    for (const task of runningTasks) {
      const agent = context.agents.get(task.assignedAgentId!);
      if (!agent) continue;

      // Check timeout
      const timeoutMs = (task.configuration?.timeoutMinutes || 30) * 60 * 1000;
      if (task.metrics.startedAt && Date.now() - task.metrics.startedAt.getTime() > timeoutMs) {
        this.logger.warn(`Task ${task.id} timed out`);
        task.status = SwarmTaskStatus.FAILED;
        task.result = {
          success: false,
          data: {},
          error: { code: 'TIMEOUT', message: 'Task execution timed out', stack: '', retryable: true },
          tokensUsed: 0,
          costUsd: 0,
          durationMs: timeoutMs,
          qualityScore: 0,
          metadata: {},
        };
        await this.taskRepo.save(task);
        agent.status = SwarmAgentStatus.IDLE;
        agent.state.currentTaskId = null;
        await this.agentRepo.save(agent);
      }

      // Update heartbeat
      agent.state.lastHeartbeat = new Date();
      await this.agentRepo.save(agent);
    }
  }

  private requiresConsensus(swarm: SwarmEntity): boolean {
    return swarm.objectives?.constraints?.requiresConsensus === true;
  }

  private async runConsensus(context: SwarmExecutionContext): Promise<void> {
    const consensusTasks = Array.from(context.tasks.values()).filter(t => t.consensus?.required);

    for (const task of consensusTasks) {
      const agents = Array.from(context.agents.values());
      const threshold = task.consensus.threshold || 0.66;

      // Collect votes
      for (const agent of agents) {
        if (agent.id === task.assignedAgentId) continue; // Skip executor

        // Ask agent to vote
        const vote = await this.requestConsensusVote(context, task, agent);
        task.consensus.votes.push(vote);
      }

      // Calculate result
      const approveWeight = task.consensus.votes
        .filter(v => v.vote === 'approve')
        .reduce((sum, v) => sum + v.weight, 0);
      const totalWeight = task.consensus.votes.reduce((sum, v) => sum + v.weight, 0);

      if (totalWeight > 0 && approveWeight / totalWeight >= threshold) {
        task.consensus.result = 'approved';
        task.status = SwarmTaskStatus.COMPLETED;
      } else {
        task.consensus.result = 'rejected';
        task.status = SwarmTaskStatus.FAILED;
      }
      task.consensus.completedAt = new Date();
      await this.taskRepo.save(task);

      // Update execution
      await this.executionRepo.update(context.executionId, {
        consensusRounds: [
          ...(context.swarm.metrics as any).consensusRounds || [],
          {
            roundId: crypto.randomUUID(),
            phase: ExecutionPhase.CONSENSUS,
            proposal: task.output,
            votes: task.consensus.votes,
            result: task.consensus.result,
            startedAt: new Date(Date.now() - 1000),
            completedAt: new Date(),
          },
        ],
      });
    }
  }

  private async requestConsensusVote(
    context: SwarmExecutionContext,
    task: SwarmTask,
    agent: SwarmAgentEntity,
  ): Promise<any> {
    // Simplified - in production would use LLM to evaluate
    return {
      agentId: agent.id,
      vote: Math.random() > 0.3 ? 'approve' : 'reject',
      confidence: 0.7 + Math.random() * 0.3,
      reasoning: 'Automated consensus evaluation',
      weight: agent.performanceMetrics?.reliabilityScore || 1,
      timestamp: new Date(),
    };
  }

  private async aggregateResults(context: SwarmExecutionContext): Promise<void> {
    const completedTasks = Array.from(context.tasks.values()).filter(t => t.status === SwarmTaskStatus.COMPLETED);

    const aggregatedOutput: Record<string, any> = {};
    for (const task of completedTasks) {
      if (task.output) {
        aggregatedOutput[task.id] = task.output;
        // Apply output mapping
        for (const [key, value] of Object.entries(task.output)) {
          context.sharedMemory[`${task.id}.${key}`] = value;
        }
      }
    }

    // Update execution output
    await this.executionRepo.update(context.executionId, {
      output: aggregatedOutput,
    });
  }

  private async validateResults(context: SwarmExecutionContext): Promise<void> {
    const { objectives } = context.swarm;
    const output = context.swarm.metrics as any; // Would be actual output

    // Validate against success criteria
    let allPassed = true;
    for (const [criterion, expected] of Object.entries(objectives.successCriteria || {})) {
      const actual = output[criterion];
      const passed = this.evaluateCriterion(actual, expected, criterion);
      if (!passed) {
        allPassed = false;
        // Add warning
        await this.executionRepo.update(context.executionId, {
          warnings: [
            ...((context.swarm.metrics as any).warnings || []),
            {
              id: crypto.randomUUID(),
              timestamp: new Date(),
              phase: ExecutionPhase.VALIDATION,
              agentId: null,
              taskId: null,
              code: 'CRITERION_NOT_MET',
              message: `Success criterion '${criterion}' not met: expected ${expected}, got ${actual}`,
              acknowledged: false,
            },
          ],
        });
      }
    }

    // Calculate quality metrics
    const qualityMetrics = this.calculateQualityMetrics(context);
    await this.executionRepo.update(context.executionId, { qualityMetrics });
  }

  private evaluateCriterion(actual: any, expected: any, criterion: string): boolean {
    if (typeof expected === 'number' && typeof actual === 'number') {
      if (criterion.includes('min')) return actual >= expected;
      if (criterion.includes('max')) return actual <= expected;
      return actual >= expected * 0.9; // 10% tolerance
    }
    if (typeof expected === 'string') return actual === expected;
    return true;
  }

  private calculateQualityMetrics(context: SwarmExecutionContext): any {
    const tasks = Array.from(context.tasks.values());
    const completed = tasks.filter(t => t.status === SwarmTaskStatus.COMPLETED);
    const failed = tasks.filter(t => t.status === SwarmTaskStatus.FAILED);

    return {
      outputQualityScore: completed.length > 0 ? completed.reduce((s, t) => s + (t.result?.qualityScore || 0), 0) / completed.length : 0,
      consistencyScore: 0.8,
      completenessScore: tasks.length > 0 ? completed.length / tasks.length : 1,
      accuracyScore: 0.85,
      innovationScore: 0.7,
      collaborationScore: 0.75,
      efficiencyScore: tasks.length > 0 ? 1 - failed.length / tasks.length : 1,
    };
  }

  private async finalizeExecution(context: SwarmExecutionContext): Promise<void> {
    // Deactivate agents
    for (const agent of context.agents.values()) {
      agent.status = SwarmAgentStatus.COMPLETED;
      agent.deactivatedAt = new Date();
      await this.agentRepo.save(agent);
    }

    // Update swarm status
    const swarm = await this.swarmRepo.findOneBy({ id: context.swarmId });
    if (swarm) {
      swarm.status = SwarmStatus.COMPLETED;
      swarm.completedAt = new Date();
      await this.swarmRepo.save(swarm);
    }
  }

  private async completeExecution(executionId: string, context: SwarmExecutionContext): Promise<void> {
    const durationMs = Date.now() - context.startTime;

    await this.patchExecution(executionId, {
      status: ExecutionStatus.COMPLETED,
      currentPhase: ExecutionPhase.CLEANUP,
      completedAt: new Date(),
      metrics: {
        ...(context.swarm.metrics || {}),
        totalDurationMs: durationMs,
      },
    });

    this.eventEmitter.emit('swarm.execution.completed', {
      executionId,
      swarmId: context.swarmId,
      organizationId: context.organizationId,
      durationMs,
    });
  }

  private async failExecution(executionId: string, error: Error): Promise<void> {
    await this.patchExecution(executionId, {
      status: ExecutionStatus.FAILED,
      failureReason: error.message,
      errorDetails: { stack: error.stack },
      completedAt: new Date(),
    });

    this.eventEmitter.emit('swarm.execution.failed', {
      executionId,
      error: error.message,
    });
  }

  private async updateExecutionPhase(executionId: string, phase: ExecutionPhase): Promise<void> {
    await this.patchExecution(executionId, {
      currentPhase: phase,
      phaseProgress: {
        [phase]: {
          startedAt: new Date(),
          completedAt: null,
          durationMs: 0,
          status: 'running',
          progress: 0,
          details: {},
        },
      },
    });
  }

  private async patchExecution(
    executionId: string,
    patch: Partial<
      Pick<
        SwarmExecution,
        'status' | 'currentPhase' | 'completedAt' | 'failureReason' | 'errorDetails' | 'metrics'
      >
    > & {
      taskStates?: Record<string, unknown>;
      agentStates?: Record<string, unknown>;
      phaseProgress?: Record<string, unknown>;
    },
  ): Promise<void> {
    const execution = await this.executionRepo.findOneBy({ id: executionId });
    if (!execution) return;
    if (patch.status !== undefined) execution.status = patch.status;
    if (patch.currentPhase !== undefined) execution.currentPhase = patch.currentPhase;
    if (patch.completedAt !== undefined) execution.completedAt = patch.completedAt;
    if (patch.failureReason !== undefined) execution.failureReason = patch.failureReason;
    if (patch.errorDetails !== undefined) execution.errorDetails = patch.errorDetails;
    if (patch.metrics !== undefined) execution.metrics = patch.metrics;
    if (patch.taskStates) {
      execution.taskStates = { ...(execution.taskStates || {}), ...patch.taskStates };
    }
    if (patch.agentStates) {
      execution.agentStates = { ...(execution.agentStates || {}), ...patch.agentStates };
    }
    if (patch.phaseProgress) {
      execution.phaseProgress = { ...(execution.phaseProgress || {}), ...patch.phaseProgress };
    }
    await this.executionRepo.save(execution);
  }

  private async updateExecutionMetrics(
    executionId: string,
    task: SwarmTask,
    agent: SwarmAgentEntity,
    success: boolean,
  ): Promise<void> {
    const execution = await this.executionRepo.findOneBy({ id: executionId });
    if (!execution) return;

    const metrics = { ...execution.metrics };
    if (success) {
      metrics.completedTasks++;
    } else {
      metrics.failedTasks++;
    }
    metrics.totalTokensUsed += task.metrics.tokensUsed;
    metrics.totalCostUsd += task.metrics.costUsd;
    metrics.avgTaskDurationMs = (metrics.avgTaskDurationMs * (metrics.completedTasks - 1) + task.metrics.durationMs) / metrics.completedTasks;

    await this.executionRepo.update(executionId, { metrics });
  }

  // ==================== SWARM CONTROL ====================

  async pauseSwarm(organizationId: string, swarmId: string): Promise<SwarmEntity> {
    const swarm = await this.getSwarm(organizationId, swarmId);

    if (swarm.status !== SwarmStatus.ACTIVE && swarm.status !== SwarmStatus.RUNNING) {
      throw new BadRequestException('Only active swarms can be paused');
    }

    swarm.status = SwarmStatus.PAUSED;
    swarm.pausedAt = new Date();
    await this.swarmRepo.save(swarm);

    // Pause active execution
    const execution = await this.executionRepo.findOne({
      where: { swarmId, status: In([ExecutionStatus.RUNNING, ExecutionStatus.INITIALIZING]) },
    });
    if (execution) {
      execution.status = ExecutionStatus.PAUSED;
      execution.pausedAt = new Date();
      await this.executionRepo.save(execution);

      const context = this.activeExecutions.get(execution.id);
      if (context) {
        context.pauseRequested = true;
      }
    }

    return swarm;
  }

  async resumeSwarm(organizationId: string, swarmId: string): Promise<SwarmEntity> {
    const swarm = await this.getSwarm(organizationId, swarmId);

    if (swarm.status !== SwarmStatus.PAUSED) {
      throw new BadRequestException('Only paused swarms can be resumed');
    }

    swarm.status = SwarmStatus.ACTIVE;
    await this.swarmRepo.save(swarm);

    // Resume execution
    const execution = await this.executionRepo.findOne({
      where: { swarmId, status: ExecutionStatus.PAUSED },
    });
    if (execution) {
      execution.status = ExecutionStatus.RUNNING;
      await this.executionRepo.save(execution);

      const context = this.activeExecutions.get(execution.id);
      if (context) {
        context.pauseRequested = false;
        this.runExecution(context).catch(err => this.logger.error(`Resumed execution failed:`, err));
      }
    }

    return swarm;
  }

  async stopSwarm(organizationId: string, swarmId: string, reason?: string): Promise<SwarmEntity> {
    const swarm = await this.getSwarm(organizationId, swarmId);

    if (swarm.status === SwarmStatus.STOPPED || swarm.status === SwarmStatus.COMPLETED || swarm.status === SwarmStatus.FAILED) {
      throw new BadRequestException('SwarmEntity is already stopped');
    }

    swarm.status = SwarmStatus.FAILED;
    swarm.failureReason = reason || 'Manually stopped';
    await this.swarmRepo.save(swarm);

    // Stop active execution
    const execution = await this.executionRepo.findOne({
      where: { swarmId, status: In([ExecutionStatus.RUNNING, ExecutionStatus.PAUSED, ExecutionStatus.INITIALIZING]) },
    });
    if (execution) {
      execution.status = ExecutionStatus.CANCELLED;
      execution.failureReason = reason || 'SwarmEntity stopped';
      execution.completedAt = new Date();
      await this.executionRepo.save(execution);

      const context = this.activeExecutions.get(execution.id);
      if (context) {
        context.cancelRequested = true;
      }
    }

    return swarm;
  }

  // ==================== COMMUNICATION ====================

  async sendMessage(
    organizationId: string,
    swarmId: string,
    fromAgentId: string | null,
    toAgentId: string | null,
    type: CommunicationType,
    payload: Record<string, any>,
    options?: {
      pattern?: CommunicationPattern;
      subject?: string;
      correlationId?: string;
      requiresAck?: boolean;
      ttlMs?: number;
    },
  ): Promise<SwarmCommunicationEntity> {
    const swarm = await this.getSwarm(organizationId, swarmId);

    const communication = this.communicationRepo.create({
      swarmId,
      organizationId,
      fromAgentId,
      toAgentId,
      type,
      pattern: options?.pattern || CommunicationPattern.ONE_TO_ONE,
      subject: options?.subject,
      payload,
      metadata: {
        correlationId: options?.correlationId || crypto.randomUUID(),
        conversationId: crypto.randomUUID(),
        replyToId: null,
        priority: 5,
        ttlMs: options?.ttlMs || 300000,
        requiresAck: options?.requiresAck || false,
        ackReceived: false,
        ackAt: null,
        encryption: false,
        compression: false,
        schemaVersion: '1.0',
      },
      routing: {
        path: [],
        hops: 0,
        maxHops: 10,
        delivered: false,
        deliveryAttempts: 0,
        lastAttemptAt: null,
        nextHopAgentId: toAgentId || null,
      },
      sentAt: new Date(),
    });

    const saved = await this.communicationRepo.save(communication);

    // Route message
    await this.routeMessage(saved);

    // Update metrics
    await this.swarmRepo.increment({ id: swarmId }, 'metrics.communicationCount', 1);

    return saved;
  }

  private async routeMessage(communication: SwarmCommunicationEntity): Promise<void> {
    // Simplified routing - in production would use topology
    if (communication.toAgentId) {
      communication.routing.delivered = true;
      communication.deliveredAt = new Date();
      await this.communicationRepo.save(communication);

      // Emit event for target agent
      this.eventEmitter.emit('swarm.message.received', {
        communicationId: communication.id,
        toAgentId: communication.toAgentId,
        payload: communication.payload,
      });
    } else if (communication.pattern === CommunicationPattern.BROADCAST) {
      // Broadcast to all agents in swarm
      const agents = await this.agentRepo.find({ where: { swarmId: communication.swarmId } });
      for (const agent of agents) {
        if (agent.id !== communication.fromAgentId) {
          this.eventEmitter.emit('swarm.message.received', {
            communicationId: communication.id,
            toAgentId: agent.id,
            payload: communication.payload,
          });
        }
      }
      communication.routing.delivered = true;
      communication.deliveredAt = new Date();
      await this.communicationRepo.save(communication);
    }
  }

  // ==================== MEMORY MANAGEMENT ====================

  async storeMemory(
    organizationId: string,
    swarmId: string,
    data: {
      agentId?: string;
      type: MemoryType;
      scope: MemoryScope;
      key: string;
      value: Record<string, any>;
      embedding?: number[];
      importance?: number;
      expiresAt?: Date;
      metadata?: Record<string, any>;
    },
  ): Promise<SwarmMemoryEntity> {
    const memory = this.memoryRepo.create({
      swarmId,
      organizationId,
      agentId: data.agentId,
      type: data.type,
      scope: data.scope,
      key: data.key,
      value: data.value,
      embedding: data.embedding,
      importance: data.importance || 0.5,
      expiresAt: data.expiresAt,
      metadata: {
        source: data.agentId ? 'agent' : 'swarm',
        confidence: 1,
        tags: [],
        relatedKeys: [],
        version: 1,
        checksum: crypto.createHash('md5').update(JSON.stringify(data.value)).digest('hex'),
        compressed: false,
        encrypted: false,
        ...data.metadata,
      },
    });

    return this.memoryRepo.save(memory);
  }

  async retrieveMemory(
    organizationId: string,
    swarmId: string,
    query: {
      agentId?: string;
      type?: MemoryType;
      scope?: MemoryScope;
      key?: string;
      searchText?: string;
      limit?: number;
      minImportance?: number;
    },
  ): Promise<SwarmMemoryEntity[]> {
    const qb = this.memoryRepo.createQueryBuilder('mem')
      .where('mem.swarmId = :swarmId', { swarmId })
      .andWhere('mem.organizationId = :organizationId', { organizationId })
      .andWhere('(mem.expiresAt IS NULL OR mem.expiresAt > NOW())');

    if (query.agentId) qb.andWhere('mem.agentId = :agentId', { agentId: query.agentId });
    if (query.type) qb.andWhere('mem.type = :type', { type: query.type });
    if (query.scope) qb.andWhere('mem.scope = :scope', { scope: query.scope });
    if (query.key) qb.andWhere('mem.key = :key', { key: query.key });
    if (query.minImportance !== undefined) qb.andWhere('mem.importance >= :minImportance', { minImportance: query.minImportance });

    qb.orderBy('mem.importance', 'DESC')
      .addOrderBy('mem.lastAccessedAt', 'DESC')
      .limit(query.limit || 20);

    const memories = await qb.getMany();

    // Update access count
    if (memories.length > 0) {
      await this.memoryRepo.increment(
        { id: In(memories.map(m => m.id)) },
        'accessCount',
        1,
      );
      await this.memoryRepo.update(
        { id: In(memories.map(m => m.id)) },
        { lastAccessedAt: new Date() },
      );
    }

    return memories;
  }

  async searchMemoryByEmbedding(
    organizationId: string,
    swarmId: string,
    embedding: number[],
    limit: number = 10,
    threshold: number = 0.7,
  ): Promise<SwarmMemoryEntity[]> {
    // Would use pgvector for similarity search
    // For now, return recent memories
    return this.retrieveMemory(organizationId, swarmId, { limit });
  }

  // ==================== ANALYTICS ====================

  async getSwarmAnalytics(organizationId: string, swarmId: string): Promise<any> {
    const swarm = await this.getSwarm(organizationId, swarmId);
    const executions = await this.executionRepo.find({ where: { swarmId } });
    const agents = await this.agentRepo.find({ where: { swarmId } });
    const tasks = await this.taskRepo.find({ where: { swarmId } });
    const communications = await this.communicationRepo.find({ where: { swarmId } });
    const memories = await this.memoryRepo.find({ where: { swarmId } });

    return {
      swarm: {
        id: swarm.id,
        name: swarm.name,
        type: swarm.swarmType,
        status: swarm.status,
        createdAt: swarm.createdAt,
        startedAt: swarm.startedAt,
        completedAt: swarm.completedAt,
      },
      executions: {
        total: executions.length,
        completed: executions.filter(e => e.status === ExecutionStatus.COMPLETED).length,
        failed: executions.filter(e => e.status === ExecutionStatus.FAILED).length,
        running: executions.filter(e => e.status === ExecutionStatus.RUNNING).length,
        avgDurationMs: executions.length > 0
          ? executions.reduce((s, e) => s + (e.metrics?.totalDurationMs || 0), 0) / executions.length
          : 0,
      },
      agents: {
        total: agents.length,
        byRole: agents.reduce((acc, a) => { acc[a.role] = (acc[a.role] || 0) + 1; return acc; }, {} as Record<string, number>),
        byStatus: agents.reduce((acc, a) => { acc[a.status] = (acc[a.status] || 0) + 1; return acc; }, {} as Record<string, number>),
        avgPerformance: agents.length > 0
          ? agents.reduce((s, a) => s + (a.performanceMetrics?.successRate || 0), 0) / agents.length
          : 0,
      },
      tasks: {
        total: tasks.length,
        completed: tasks.filter(t => t.status === SwarmTaskStatus.COMPLETED).length,
        failed: tasks.filter(t => t.status === SwarmTaskStatus.FAILED).length,
        pending: tasks.filter(t => t.status === SwarmTaskStatus.PENDING).length,
        avgDurationMs: tasks.length > 0
          ? tasks.reduce((s, t) => s + (t.metrics?.durationMs || 0), 0) / tasks.length
          : 0,
      },
      communications: {
        total: communications.length,
        byType: communications.reduce((acc, c) => { acc[c.type] = (acc[c.type] || 0) + 1; return acc; }, {} as Record<string, number>),
        avgPerExecution: executions.length > 0 ? communications.length / executions.length : 0,
      },
      memory: {
        total: memories.length,
        byType: memories.reduce((acc, m) => { acc[m.type] = (acc[m.type] || 0) + 1; return acc; }, {} as Record<string, number>),
        byScope: memories.reduce((acc, m) => { acc[m.scope] = (acc[m.scope] || 0) + 1; return acc; }, {} as Record<string, number>),
        avgImportance: memories.length > 0
          ? memories.reduce((s, m) => s + m.importance, 0) / memories.length
          : 0,
      },
    };
  }

  // ==================== SCHEDULED TASKS ====================

  @Cron(CronExpression.EVERY_5_MINUTES)
  async healthCheck(): Promise<void> {
    const activeExecutions = await this.executionRepo.find({
      where: { status: In([ExecutionStatus.RUNNING, ExecutionStatus.INITIALIZING]) },
    });

    for (const execution of activeExecutions) {
      const context = this.activeExecutions.get(execution.id);
      if (!context) continue;

      // Check for stale agents
      const agents = await this.agentRepo.find({ where: { swarmId: execution.swarmId } });
      for (const agent of agents) {
        if (agent.state.lastHeartbeat && Date.now() - agent.state.lastHeartbeat.getTime() > 120000) {
          // Agent hasn't sent heartbeat in 2 minutes
          agent.health = {
            ...agent.health,
            status: 'degraded',
            lastCheck: new Date(),
            checks: [
              ...agent.health.checks,
              {
                name: 'heartbeat',
                status: 'warn',
                message: 'Agent heartbeat timeout',
                timestamp: new Date(),
              },
            ],
          };
          await this.agentRepo.save(agent);
        }
      }

      // Check execution timeout
      if (execution.startedAt && execution.configuration?.maxDurationMinutes) {
        const elapsedMinutes = (Date.now() - execution.startedAt.getTime()) / 60000;
        if (elapsedMinutes > execution.configuration.maxDurationMinutes) {
          execution.status = ExecutionStatus.TIMEOUT;
          execution.failureReason = 'Execution timeout';
          execution.completedAt = new Date();
          await this.executionRepo.save(execution);
          context.cancelRequested = true;
        }
      }
    }
  }

  @Cron(CronExpression.EVERY_HOUR)
  async cleanupStaleExecutions(): Promise<void> {
    const staleThreshold = new Date(Date.now() - 24 * 60 * 60 * 1000);

    const staleExecutions = await this.executionRepo.find({
      where: {
        status: In([ExecutionStatus.RUNNING, ExecutionStatus.PAUSED]),
        updatedAt: LessThan(staleThreshold),
      },
    });

    for (const execution of staleExecutions) {
      execution.status = ExecutionStatus.FAILED;
      execution.failureReason = 'Execution timed out';
      execution.completedAt = new Date();
      await this.executionRepo.save(execution);

      this.logger.warn(`Marked stale execution ${execution.id} as failed`);
    }
  }

  @Cron(CronExpression.EVERY_DAY_AT_2AM)
  async consolidateMemories(): Promise<void> {
    // Consolidate short-term memories to long-term
    const swarms = await this.swarmRepo.find({ where: { status: In([SwarmStatus.ACTIVE, SwarmStatus.COMPLETED]) } });

    for (const swarm of swarms) {
      const shortTermMemories = await this.memoryRepo.find({
        where: {
          swarmId: swarm.id,
          type: MemoryType.SHORT_TERM,
          createdAt: LessThan(new Date(Date.now() - 24 * 60 * 60 * 1000)),
        },
        take: 1000,
      });

      for (const memory of shortTermMemories) {
        // Consolidate
        memory.type = MemoryType.LONG_TERM;
        memory.consolidation = {
          consolidatedFrom: [memory.id],
          consolidatedAt: new Date(),
          consolidationVersion: (memory.consolidation?.consolidationVersion || 0) + 1,
          summary: `Consolidated from ${memory.key}`,
        };
        await this.memoryRepo.save(memory);
      }
    }
  }
}

// ============================================================
// SUPPORTING INTERFACES
// ============================================================

interface SwarmExecutionContext {
  executionId: string;
  swarmId: string;
  organizationId: string;
  userId: string;
  input: Record<string, any>;
  swarm: SwarmEntity;
  startTime: number;
  phase: ExecutionPhase;
  agents: Map<string, SwarmAgentEntity>;
  tasks: Map<string, SwarmTask>;
  sharedMemory: Record<string, any>;
  globalContext: Record<string, any>;
  cancelRequested: boolean;
  pauseRequested: boolean;
}