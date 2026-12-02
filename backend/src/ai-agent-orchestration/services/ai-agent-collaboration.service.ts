import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between, MoreThanOrEqual, LessThanOrEqual } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';
import * as crypto from 'crypto';

import {
  AiAgentCollaboration,
  AiAgentCollaborationExecution,
  AiAgentCollaborationMessage,
  AiAgentCollaborationTemplate,
  CollaborationType,
  CollaborationStatus,
  AgentRole,
  MessageType,
} from '../entities/ai-agent-collaboration.entity';

import {
  AiAgent,
  AiAgentStatus,
} from '../entities/ai-agent.entity';
import {
  AiAgentExecution,
  AiAgentExecutionStatus,
} from '../entities/ai-agent-execution.entity';

import {
  CreateCollaborationDto,
  UpdateCollaborationDto,
  ExecuteCollaborationDto,
  CreateCollaborationTemplateDto,
  CollaborationQueryDto,
  ExecutionQueryDto,
  CollaborationResponseDto,
  ExecutionResponseDto,
  TemplateResponseDto,
  PaginatedResponseDto,
} from '../dto/ai-agent-collaboration.dto';

import { AuthService } from '../../auth/services/auth.service';
import { NotificationsService } from '../../notifications/notifications.service';
import { AiAgentOrchestrationService } from './ai-agent-orchestration.service';

@Injectable()
export class AiAgentCollaborationService {
  private readonly logger = new Logger(AiAgentCollaborationService.name);
  private readonly runningExecutions = new Map<string, NodeJS.Timeout>();

  constructor(
    @InjectRepository(AiAgentCollaboration)
    private readonly collaborationRepository: Repository<AiAgentCollaboration>,

    @InjectRepository(AiAgentCollaborationExecution)
    private readonly executionRepository: Repository<AiAgentCollaborationExecution>,

    @InjectRepository(AiAgentCollaborationMessage)
    private readonly messageRepository: Repository<AiAgentCollaborationMessage>,

    @InjectRepository(AiAgentCollaborationTemplate)
    private readonly templateRepository: Repository<AiAgentCollaborationTemplate>,

    @InjectRepository(AiAgent)
    private readonly agentRepository: Repository<AiAgent>,

    @InjectRepository(AiAgentExecution)
    private readonly agentExecutionRepository: Repository<AiAgentExecution>,

    private readonly configService: ConfigService,
    private readonly eventEmitter: EventEmitter2,
    private readonly authService: AuthService,
    private readonly notificationsService: NotificationsService,
    @Inject(forwardRef(() => AiAgentOrchestrationService))
    private readonly orchestrationService: AiAgentOrchestrationService,
  ) {}

  // ==================== COLLABORATION MANAGEMENT ====================

  async createCollaboration(
    createCollaborationDto: CreateCollaborationDto,
    organizationId: string,
    userId: string,
  ): Promise<CollaborationResponseDto> {
    // Validate all participant agents exist and belong to organization
    for (const participant of createCollaborationDto.participants) {
      const agent = await this.agentRepository.findOne({
        where: { id: participant.agentId, organizationId },
      });
      if (!agent) {
        throw new NotFoundException(`Agent ${participant.agentId} not found`);
      }
      if (agent.status !== AiAgentStatus.ACTIVE) {
        throw new BadRequestException(`Agent ${agent.name} is not active`);
      }
    }

    const collaboration = this.collaborationRepository.create({
      ...createCollaborationDto,
      organizationId,
      createdById: userId,
      status: CollaborationStatus.DRAFT,
      version: 1,
      orchestration: {
        maxIterations: 10,
        timeoutMs: 300000,
        consensusThreshold: 0.66,
        votingStrategy: 'majority',
        conflictResolution: 'best_score',
        handoffRules: [],
        aggregationStrategy: 'merge',
        ...createCollaborationDto.orchestration,
      },
      communication: {
        protocol: 'direct',
        messageFormat: 'json',
        encryptionEnabled: false,
        compressionEnabled: false,
        retryPolicy: {
          maxRetries: 3,
          backoffMs: 1000,
          backoffMultiplier: 2,
        },
        deadLetterQueue: true,
        ...createCollaborationDto.communication,
      },
      monitoring: {
        traceEnabled: true,
        metricsCollection: true,
        alerting: {
          onFailure: true,
          onTimeout: true,
          onConsensusFailure: true,
          webhookUrls: [],
        },
        logging: {
          level: 'info',
          retentionDays: 30,
        },
        ...createCollaborationDto.monitoring,
      },
      versioning: {
        currentVersion: '1.0.0',
        versions: [{
          version: '1.0.0',
          changelog: 'Initial version',
          createdAt: new Date().toISOString(),
          createdBy: userId,
          isActive: true,
          participantsSnapshot: createCollaborationDto.participants.map(p => ({
            agentId: p.agentId,
            role: p.role,
            config: p.config || {},
          })),
        }],
        rollbackVersion: null,
      },
    });

    const savedCollaboration = await this.collaborationRepository.save(collaboration);

    this.eventEmitter.emit('collaboration.created', {
      collaborationId: savedCollaboration.id,
      organizationId,
      userId,
    });

    this.logger.log(`Created collaboration ${savedCollaboration.id} for organization ${organizationId}`);
    return this.mapCollaborationToResponse(savedCollaboration);
  }

  async getCollaboration(id: string, organizationId: string): Promise<CollaborationResponseDto> {
    const collaboration = await this.collaborationRepository.findOne({
      where: { id, organizationId },
      relations: ['participants'],
    });

    if (!collaboration) {
      throw new NotFoundException(`Collaboration ${id} not found`);
    }

    return this.mapCollaborationToResponse(collaboration);
  }

  async getCollaborations(query: CollaborationQueryDto, organizationId: string): Promise<PaginatedResponseDto<CollaborationResponseDto>> {
    const { search, type, status, page = 1, limit = 20, sortBy = 'createdAt', sortOrder = 'DESC' } = query;

    const qb = this.collaborationRepository.createQueryBuilder('collaboration')
      .where('collaboration.organizationId = :organizationId', { organizationId })
      .andWhere('collaboration.deletedAt IS NULL');

    if (search) {
      qb.andWhere('(collaboration.name ILIKE :search OR collaboration.description ILIKE :search)', { search: `%${search}%` });
    }

    if (type) {
      qb.andWhere('collaboration.type = :type', { type });
    }

    if (status) {
      qb.andWhere('collaboration.status = :status', { status });
    }

    qb.orderBy(`collaboration.${sortBy}`, sortOrder)
      .skip((page - 1) * limit)
      .take(limit);

    const [collaborations, total] = await qb.getManyAndCount();

    return {
      data: collaborations.map(this.mapCollaborationToResponse),
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  async updateCollaboration(
    id: string,
    updateCollaborationDto: UpdateCollaborationDto,
    organizationId: string,
    userId: string,
  ): Promise<CollaborationResponseDto> {
    const collaboration = await this.getCollaborationEntity(id, organizationId);

    if (collaboration.status === CollaborationStatus.ACTIVE) {
      throw new BadRequestException('Cannot update an active collaboration. Pause it first.');
    }

    Object.assign(collaboration, updateCollaborationDto);
    collaboration.version += 1;

    const savedCollaboration = await this.collaborationRepository.save(collaboration);

    this.eventEmitter.emit('collaboration.updated', {
      collaborationId: savedCollaboration.id,
      organizationId,
      userId,
      changes: updateCollaborationDto,
    });

    return this.mapCollaborationToResponse(savedCollaboration);
  }

  async deleteCollaboration(id: string, organizationId: string, userId: string): Promise<void> {
    const collaboration = await this.getCollaborationEntity(id, organizationId);
    collaboration.deletedAt = new Date();
    await this.collaborationRepository.save(collaboration);

    this.eventEmitter.emit('collaboration.deleted', {
      collaborationId: id,
      organizationId,
      userId,
    });
  }

  async activateCollaboration(id: string, organizationId: string, userId: string): Promise<CollaborationResponseDto> {
    const collaboration = await this.getCollaborationEntity(id, organizationId);
    collaboration.status = CollaborationStatus.ACTIVE;
    const savedCollaboration = await this.collaborationRepository.save(collaboration);

    this.eventEmitter.emit('collaboration.activated', {
      collaborationId: id,
      organizationId,
      userId,
    });

    return this.mapCollaborationToResponse(savedCollaboration);
  }

  async pauseCollaboration(id: string, organizationId: string, userId: string): Promise<CollaborationResponseDto> {
    const collaboration = await this.getCollaborationEntity(id, organizationId);
    collaboration.status = CollaborationStatus.PAUSED;
    const savedCollaboration = await this.collaborationRepository.save(collaboration);

    this.eventEmitter.emit('collaboration.paused', {
      collaborationId: id,
      organizationId,
      userId,
    });

    return this.mapCollaborationToResponse(savedCollaboration);
  }

  // ==================== COLLABORATION EXECUTION ====================

  async executeCollaboration(
    id: string,
    executeDto: ExecuteCollaborationDto,
    organizationId: string,
    userId: string,
  ): Promise<ExecutionResponseDto> {
    const collaboration = await this.getCollaborationEntity(id, organizationId);

    if (collaboration.status !== CollaborationStatus.ACTIVE) {
      throw new BadRequestException('Collaboration is not active');
    }

    // Create execution record
    const execution = this.executionRepository.create({
      collaborationId: id,
      organizationId,
      triggeredById: userId,
      status: CollaborationStatus.ACTIVE,
      input: executeDto.input,
      metadata: executeDto.context,
      agentStates: {},
      consensus: {
        required: collaboration.orchestration.consensusThreshold > 0,
        achieved: false,
        votes: [],
        finalDecision: 'pending',
        decisionTimestamp: null,
      },
      conflictResolution: {
        conflicts: [],
        escalatedToHuman: false,
        humanResolverId: null,
      },
      startedAt: new Date(),
    });

    const savedExecution = await this.executionRepository.save(execution);

    // Initialize agent states
    for (const participant of collaboration.participants) {
      savedExecution.agentStates[participant.agentId] = {
        status: 'idle',
        messageQueue: [],
      };
    }
    await this.executionRepository.save(savedExecution);

    // Start execution asynchronously
    void this.runCollaborationExecution(savedExecution.id, collaboration, executeDto).catch((error) => {
      this.logger.error(`Collaboration execution ${savedExecution.id} crashed: ${error?.message || error}`);
    });

    return this.mapExecutionToResponse(savedExecution);
  }

  private async runCollaborationExecution(
    executionId: string,
    collaboration: AiAgentCollaboration,
    executeDto: ExecuteCollaborationDto,
  ): Promise<void> {
    const timeoutMs = collaboration.orchestration.timeoutMs || 300000;
    const timeout = setTimeout(() => {
      this.handleExecutionTimeout(executionId);
    }, timeoutMs);

    this.runningExecutions.set(executionId, timeout);

    try {
      const execution = await this.executionRepository.findOne({
        where: { id: executionId },
      });
      if (!execution) return;

      const orchestration = collaboration.orchestration;
      const participants = collaboration.participants.sort((a, b) => (a.order || 0) - (b.order || 0));

      let currentInput = executeDto.input;
      let iteration = 0;
      const maxIterations = orchestration.maxIterations || 10;

      while (iteration < maxIterations) {
        iteration++;
        execution.totalSteps = iteration;

        // Check if execution was cancelled
        const current = await this.executionRepository.findOne({ where: { id: executionId } });
        if (!current || ['completed', 'failed', 'cancelled'].includes(current.status)) {
          return;
        }

        // Execute based on collaboration type
        switch (collaboration.type) {
          case CollaborationType.SEQUENTIAL:
            currentInput = await this.executeSequential(execution, collaboration, participants, currentInput);
            break;
          case CollaborationType.PARALLEL:
            currentInput = await this.executeParallel(execution, collaboration, participants, currentInput);
            break;
          case CollaborationType.HIERARCHICAL:
            currentInput = await this.executeHierarchical(execution, collaboration, participants, currentInput);
            break;
          case CollaborationType.PIPELINE:
            currentInput = await this.executePipeline(execution, collaboration, participants, currentInput);
            break;
          case CollaborationType.CONSENSUS:
            currentInput = await this.executeConsensus(execution, collaboration, participants, currentInput);
            break;
          case CollaborationType.COMPETITIVE:
            currentInput = await this.executeCompetitive(execution, collaboration, participants, currentInput);
            break;
          case CollaborationType.MESH:
            currentInput = await this.executeMesh(execution, collaboration, participants, currentInput);
            break;
          default:
            currentInput = await this.executeSequential(execution, collaboration, participants, currentInput);
        }

        execution.completedSteps = iteration;

        // Check for consensus if required
        if (orchestration.consensusThreshold > 0 && collaboration.type === CollaborationType.CONSENSUS) {
          const consensus = await this.checkConsensus(execution, collaboration);
          if (consensus.achieved) {
            execution.consensus = consensus;
            break;
          }
        }

        await this.executionRepository.save(execution);
      }

      // Finalize execution
      const finished = await this.executionRepository.findOne({ where: { id: executionId } });
      if (!finished || finished.status !== CollaborationStatus.ACTIVE) return;

      finished.status = CollaborationStatus.COMPLETED;
      finished.completedAt = new Date();
      finished.output = currentInput;
      if (finished.startedAt) {
        finished.executionTimeMs = finished.completedAt.getTime() - finished.startedAt.getTime();
      }
      await this.executionRepository.save(finished);

      // Update collaboration stats
      await this.updateCollaborationStats(collaboration.id, true, finished.executionTimeMs, 0);

      this.eventEmitter.emit('collaboration.execution.completed', {
        executionId: finished.id,
        collaborationId: collaboration.id,
        organizationId: finished.organizationId,
        userId: finished.triggeredById,
      });

    } catch (error) {
      await this.failExecution(executionId, error instanceof Error ? error.message : String(error));
    } finally {
      const timeout = this.runningExecutions.get(executionId);
      if (timeout) {
        clearTimeout(timeout);
        this.runningExecutions.delete(executionId);
      }
    }
  }

  private async executeSequential(
    execution: AiAgentCollaborationExecution,
    collaboration: AiAgentCollaboration,
    participants: any[],
    input: Record<string, any>,
  ): Promise<Record<string, any>> {
    let currentOutput = input;

    for (const participant of participants) {
      const agent = await this.agentRepository.findOne({
        where: { id: participant.agentId },
      });

      if (!agent) continue;

      const stepStartTime = Date.now();
      const stepNumber = execution.executionTrace.length + 1;

      // Update agent state
      execution.agentStates[agent.id] = {
        ...execution.agentStates[agent.id],
        status: 'running',
        currentTask: `Step ${stepNumber}: ${participant.role}`,
      };
      await this.executionRepository.save(execution);

      try {
        // Execute agent
        const result = await this.orchestrationService.executeAgent(
          agent.id,
          {
            input: { ...currentOutput, participantConfig: participant.config },
            conversationId: execution.id,
          },
          execution.organizationId,
          execution.triggeredById || 'system',
        );

        const stepDuration = Date.now() - stepStartTime;

        // Record trace
        execution.executionTrace.push({
          step: stepNumber,
          agentId: agent.id,
          agentRole: participant.role,
          messageType: MessageType.TASK,
          input: currentOutput,
          output: result.output,
          timestamp: new Date().toISOString(),
          durationMs: stepDuration,
          costUsd: result.costUsd,
          tokenUsage: result.tokenUsage,
          status: 'completed',
        });

        // Send message to next agent if needed
        if (participant.role !== AgentRole.AGGREGATOR) {
          await this.sendMessage(
            execution.id,
            agent.id,
            participant.agentId, // This would be the next agent in sequence
            MessageType.HANDOFF,
            result.output,
          );
        }

        currentOutput = { ...currentOutput, ...result.output, [`${participant.role}_output`]: result.output };
        execution.agentStates[agent.id] = {
          ...execution.agentStates[agent.id],
          status: 'completed',
          lastOutput: result.output,
        };

      } catch (error) {
        execution.executionTrace.push({
          step: stepNumber,
          agentId: agent.id,
          agentRole: participant.role,
          messageType: MessageType.TASK,
          input: currentOutput,
          output: {},
          timestamp: new Date().toISOString(),
          durationMs: Date.now() - stepStartTime,
          costUsd: 0,
          tokenUsage: {},
          status: 'failed',
          error: error.message,
        });

        execution.agentStates[agent.id] = {
          ...execution.agentStates[agent.id],
          status: 'failed',
        };

        // Handle error based on conflict resolution
        if (collaboration.orchestration.conflictResolution === 'human') {
          await this.escalateToHuman(execution, collaboration, agent.id, error.message);
          throw error;
        }
      }

      await this.executionRepository.save(execution);
    }

    return currentOutput;
  }

  private async executeParallel(
    execution: AiAgentCollaborationExecution,
    collaboration: AiAgentCollaboration,
    participants: any[],
    input: Record<string, any>,
  ): Promise<Record<string, any>> {
    const promises = participants.map(async (participant) => {
      const agent = await this.agentRepository.findOne({
        where: { id: participant.agentId },
      });

      if (!agent) return null;

      const stepStartTime = Date.now();
      const stepNumber = execution.executionTrace.length + 1;

      execution.agentStates[agent.id] = {
        ...execution.agentStates[agent.id],
        status: 'running',
        currentTask: `Parallel: ${participant.role}`,
      };

      try {
        const result = await this.orchestrationService.executeAgent(
          agent.id,
          {
            input: { ...input, participantConfig: participant.config },
            conversationId: execution.id,
          },
          execution.organizationId,
          execution.triggeredById || 'system',
        );

        execution.executionTrace.push({
          step: stepNumber,
          agentId: agent.id,
          agentRole: participant.role,
          messageType: MessageType.TASK,
          input,
          output: result.output,
          timestamp: new Date().toISOString(),
          durationMs: Date.now() - stepStartTime,
          costUsd: result.costUsd,
          tokenUsage: result.tokenUsage,
          status: 'completed',
        });

        execution.agentStates[agent.id] = {
          ...execution.agentStates[agent.id],
          status: 'completed',
          lastOutput: result.output,
        };

        return { agentId: agent.id, role: participant.role, output: result.output, weight: participant.weight || 1 };
      } catch (error) {
        execution.executionTrace.push({
          step: stepNumber,
          agentId: agent.id,
          agentRole: participant.role,
          messageType: MessageType.TASK,
          input,
          output: {},
          timestamp: new Date().toISOString(),
          durationMs: Date.now() - stepStartTime,
          costUsd: 0,
          tokenUsage: {},
          status: 'failed',
          error: error.message,
        });

        execution.agentStates[agent.id] = {
          ...execution.agentStates[agent.id],
          status: 'failed',
        };

        return { agentId: agent.id, role: participant.role, output: null, error: error.message };
      }
    });

    const results = await Promise.all(promises);
    const validResults = results.filter(r => r !== null && !r.error);

    // Aggregate results based on strategy
    let aggregatedOutput = {};
    switch (collaboration.orchestration.aggregationStrategy) {
      case 'concat':
        aggregatedOutput = { results: validResults.map(r => r.output) };
        break;
      case 'merge':
        for (const result of validResults) {
          aggregatedOutput = { ...aggregatedOutput, ...result.output };
        }
        break;
      case 'vote':
        // Simple voting - most common output wins
        aggregatedOutput = this.voteAggregation(validResults);
        break;
      case 'best':
        // Use result from highest weighted agent
        const best = validResults.reduce((a, b) => (a.weight > b.weight ? a : b));
        aggregatedOutput = best.output;
        break;
      default:
        aggregatedOutput = { results: validResults.map(r => r.output) };
    }

    return { ...input, ...aggregatedOutput, parallelResults: validResults };
  }

  private async executeHierarchical(
    execution: AiAgentCollaborationExecution,
    collaboration: AiAgentCollaboration,
    participants: any[],
    input: Record<string, any>,
  ): Promise<Record<string, any>> {
    // Find orchestrator
    const orchestrator = participants.find(p => p.role === AgentRole.ORCHESTRATOR);
    const specialists = participants.filter(p => p.role === AgentRole.SPECIALIST);
    const reviewers = participants.filter(p => p.role === AgentRole.REVIEWER);
    const aggregator = participants.find(p => p.role === AgentRole.AGGREGATOR);

    let currentOutput = input;

    // Orchestrator creates plan
    if (orchestrator) {
      const orchestratorAgent = await this.agentRepository.findOne({ where: { id: orchestrator.agentId } });
      if (orchestratorAgent) {
        const result = await this.orchestrationService.executeAgent(
          orchestratorAgent.id,
          { input: { ...input, task: 'create_plan', specialistCount: specialists.length }, conversationId: execution.id },
          execution.organizationId,
          execution.triggeredById || 'system',
        );
        currentOutput = { ...currentOutput, plan: result.output };
      }
    }

    // Specialists execute in parallel
    if (specialists.length > 0) {
      const specialistResults = await Promise.all(
        specialists.map(async (specialist) => {
          const agent = await this.agentRepository.findOne({ where: { id: specialist.agentId } });
          if (!agent) return null;

          const result = await this.orchestrationService.executeAgent(
            agent.id,
            { input: { ...currentOutput, specialistRole: specialist.role }, conversationId: execution.id },
            execution.organizationId,
            execution.triggeredById || 'system',
          );
          return { agentId: agent.id, role: specialist.role, output: result.output };
        })
      );

      currentOutput = { ...currentOutput, specialistOutputs: specialistResults.filter(r => r).map(r => r.output) };
    }

    // Reviewers review
    if (reviewers.length > 0) {
      for (const reviewer of reviewers) {
        const agent = await this.agentRepository.findOne({ where: { id: reviewer.agentId } });
        if (!agent) continue;

        const result = await this.orchestrationService.executeAgent(
          agent.id,
          { input: { ...currentOutput, task: 'review' }, conversationId: execution.id },
          execution.organizationId,
          execution.triggeredById || 'system',
        );
        currentOutput = { ...currentOutput, [`review_${reviewer.role}`]: result.output };
      }
    }

    // Aggregator combines
    if (aggregator) {
      const agent = await this.agentRepository.findOne({ where: { id: aggregator.agentId } });
      if (agent) {
        const result = await this.orchestrationService.executeAgent(
          agent.id,
          { input: { ...currentOutput, task: 'aggregate' }, conversationId: execution.id },
          execution.organizationId,
          execution.triggeredById || 'system',
        );
        currentOutput = result.output;
      }
    }

    return currentOutput;
  }

  private async executePipeline(
    execution: AiAgentCollaborationExecution,
    collaboration: AiAgentCollaboration,
    participants: any[],
    input: Record<string, any>,
  ): Promise<Record<string, any>> {
    // Similar to sequential but with handoff rules
    let currentOutput = input;

    for (let i = 0; i < participants.length; i++) {
      const participant = participants[i];
      const agent = await this.agentRepository.findOne({ where: { id: participant.agentId } });
      if (!agent) continue;

      const stepStartTime = Date.now();
      const stepNumber = execution.executionTrace.length + 1;

      // Apply handoff transformation if defined
      const handoffRule = collaboration.orchestration.handoffRules.find(
        h => h.fromAgent === (i > 0 ? participants[i - 1].agentId : null) && h.toAgent === participant.agentId
      );

      let handoffInput = currentOutput;
      if (handoffRule?.payloadTransform) {
        handoffInput = this.transformPayload(currentOutput, handoffRule.payloadTransform);
      }

      try {
        const result = await this.orchestrationService.executeAgent(
          agent.id,
          { input: { ...handoffInput, participantConfig: participant.config }, conversationId: execution.id },
          execution.organizationId,
          execution.triggeredById || 'system',
        );

        execution.executionTrace.push({
          step: stepNumber,
          agentId: agent.id,
          agentRole: participant.role,
          messageType: MessageType.HANDOFF,
          input: handoffInput,
          output: result.output,
          timestamp: new Date().toISOString(),
          durationMs: Date.now() - stepStartTime,
          costUsd: result.costUsd,
          tokenUsage: result.tokenUsage,
          status: 'completed',
        });

        currentOutput = { ...currentOutput, ...result.output };
      } catch (error) {
        execution.executionTrace.push({
          step: stepNumber,
          agentId: agent.id,
          agentRole: participant.role,
          messageType: MessageType.HANDOFF,
          input: handoffInput,
          output: {},
          timestamp: new Date().toISOString(),
          durationMs: Date.now() - stepStartTime,
          costUsd: 0,
          tokenUsage: {},
          status: 'failed',
          error: error.message,
        });
        throw error;
      }
    }

    return currentOutput;
  }

  private async executeConsensus(
    execution: AiAgentCollaborationExecution,
    collaboration: AiAgentCollaboration,
    participants: any[],
    input: Record<string, any>,
  ): Promise<Record<string, any>> {
    const votingAgents = participants.filter(p => p.role !== AgentRole.AGGREGATOR);
    const aggregator = participants.find(p => p.role === AgentRole.AGGREGATOR);

    // All voting agents execute in parallel
    const votes = await Promise.all(
      votingAgents.map(async (participant) => {
        const agent = await this.agentRepository.findOne({ where: { id: participant.agentId } });
        if (!agent) return null;

        const result = await this.orchestrationService.executeAgent(
          agent.id,
          { input: { ...input, task: 'vote', participantConfig: participant.config }, conversationId: execution.id },
          execution.organizationId,
          execution.triggeredById || 'system',
        );

        return {
          agentId: agent.id,
          vote: result.output.decision || 'abstain',
          reasoning: result.output.reasoning || '',
          confidence: result.output.confidence || 0.5,
          weight: participant.weight || 1,
        };
      })
    );

    const validVotes = votes.filter(v => v !== null);

    // Calculate consensus
    const totalWeight = validVotes.reduce((sum, v) => sum + v.weight, 0);
    const approveWeight = validVotes
      .filter(v => v.vote === 'approve')
      .reduce((sum, v) => sum + v.weight, 0);
    const consensusRatio = totalWeight > 0 ? approveWeight / totalWeight : 0;

    const consensus: AiAgentCollaborationExecution['consensus'] = {
      required: true,
      achieved: consensusRatio >= collaboration.orchestration.consensusThreshold,
      votes: validVotes.map(v => ({
        agentId: v.agentId,
        vote: (v.vote || 'abstain') as 'approve' | 'reject' | 'abstain',
        reasoning: String(v.reasoning || ''),
        weight: Number(v.weight ?? 1),
        timestamp: new Date().toISOString(),
      })),
      finalDecision: consensusRatio >= collaboration.orchestration.consensusThreshold ? 'approved' : 'rejected',
      decisionTimestamp: new Date().toISOString(),
    };

    execution.consensus = consensus;

    // If consensus achieved and aggregator exists, run aggregation
    if (consensus.achieved && aggregator) {
      const agent = await this.agentRepository.findOne({ where: { id: aggregator.agentId } });
      if (agent) {
        const result = await this.orchestrationService.executeAgent(
          agent.id,
          { input: { ...input, votes: validVotes, consensus }, conversationId: execution.id },
          execution.organizationId,
          execution.triggeredById || 'system',
        );
        return result.output;
      }
    }

    return { ...input, consensus, votes: validVotes };
  }

  private async executeCompetitive(
    execution: AiAgentCollaborationExecution,
    collaboration: AiAgentCollaboration,
    participants: any[],
    input: Record<string, any>,
  ): Promise<Record<string, any>> {
    // All agents compete to produce best result
    const results = await Promise.all(
      participants.map(async (participant) => {
        const agent = await this.agentRepository.findOne({ where: { id: participant.agentId } });
        if (!agent) return null;

        const result = await this.orchestrationService.executeAgent(
          agent.id,
          { input: { ...input, participantConfig: participant.config, mode: 'competitive' }, conversationId: execution.id },
          execution.organizationId,
          execution.triggeredById || 'system',
        );

        return {
          agentId: agent.id,
          role: participant.role,
          output: result.output,
          score: result.output.score || 0,
          metadata: result.output.metadata || {},
        };
      })
    );

    const validResults = results.filter(r => r !== null);
    const best = validResults.reduce((a, b) => (a.score > b.score ? a : b));

    return { ...input, ...best.output, competitiveResults: validResults, winner: best.agentId };
  }

  private async executeMesh(
    execution: AiAgentCollaborationExecution,
    collaboration: AiAgentCollaboration,
    participants: any[],
    input: Record<string, any>,
  ): Promise<Record<string, any>> {
    // Full mesh communication - all agents can talk to all
    const messageBus: Map<string, any[]> = new Map();
    participants.forEach(p => messageBus.set(p.agentId, []));

    let currentOutput = input;
    const maxRounds = collaboration.orchestration.maxIterations || 5;

    for (let round = 0; round < maxRounds; round++) {
      const roundResults = await Promise.all(
        participants.map(async (participant) => {
          const agent = await this.agentRepository.findOne({ where: { id: participant.agentId } });
          if (!agent) return null;

          // Collect messages for this agent
          const messages = messageBus.get(participant.agentId) || [];
          const agentInput = {
            ...currentOutput,
            participantConfig: participant.config,
            round,
            messages,
            allOutputs: currentOutput,
          };

          const result = await this.orchestrationService.executeAgent(
            agent.id,
            { input: agentInput, conversationId: execution.id },
            execution.organizationId,
            execution.triggeredById || 'system',
          );

          // Broadcast output to all other agents
          for (const [targetAgentId, queue] of messageBus.entries()) {
            if (targetAgentId !== participant.agentId) {
              queue.push({
                fromAgent: participant.agentId,
                type: MessageType.BROADCAST,
                payload: result.output,
                round,
              });
            }
          }

          return { agentId: agent.id, role: participant.role, output: result.output };
        })
      );

      // Merge outputs
      const validResults = roundResults.filter(r => r !== null);
      for (const result of validResults) {
        currentOutput = { ...currentOutput, [`${result.role}_round${round}`]: result.output };
      }

      // Check for convergence (simplified)
      if (round > 0) {
        // Could implement convergence detection here
      }
    }

    return currentOutput;
  }

  private async checkConsensus(
    execution: AiAgentCollaborationExecution,
    collaboration: AiAgentCollaboration,
  ): Promise<any> {
    // Implementation would check if consensus was reached
    return execution.consensus;
  }

  private voteAggregation(results: any[]): Record<string, any> {
    // Simple voting aggregation
    const outputs = results.map(r => JSON.stringify(r.output));
    const counts = new Map<string, number>();
    for (const output of outputs) {
      counts.set(output, (counts.get(output) || 0) + 1);
    }
    const winner = [...counts.entries()].reduce((a, b) => a[1] > b[1] ? a : b)[0];
    return JSON.parse(winner);
  }

  private transformPayload(payload: Record<string, any>, transform: Record<string, any>): Record<string, any> {
    const result: Record<string, any> = {};
    for (const [key, value] of Object.entries(transform)) {
      if (typeof value === 'string' && value.startsWith('$.')) {
        // JSONPath-like extraction
        const path = value.slice(2).split('.');
        let current: any = payload;
        for (const part of path) {
          current = current?.[part];
        }
        result[key] = current;
      } else {
        result[key] = value;
      }
    }
    return result;
  }

  private async sendMessage(
    executionId: string,
    fromAgentId: string,
    toAgentId: string,
    messageType: MessageType,
    payload: Record<string, any>,
  ): Promise<AiAgentCollaborationMessage> {
    const message = this.messageRepository.create({
      executionId,
      organizationId: '', // Would be filled from execution
      fromAgentId,
      toAgentId,
      messageType,
      payload,
      priority: 0,
    });
    return this.messageRepository.save(message);
  }

  private async escalateToHuman(
    execution: AiAgentCollaborationExecution,
    collaboration: AiAgentCollaboration,
    agentId: string,
    error: string,
  ): Promise<void> {
    execution.conflictResolution.conflicts.push({
      id: crypto.randomUUID(),
      agents: [agentId],
      issue: error,
      proposedSolutions: [],
      resolution: 'human',
      resolvedAt: null,
      resolvedBy: null,
    });
    execution.conflictResolution.escalatedToHuman = true;
    await this.executionRepository.save(execution);

    // Notify human operators
    this.notificationsService.createNotification({
      userId: collaboration.createdById || 'admin',
      type: 'collaboration_escalation',
      title: 'Collaboration Requires Human Intervention',
      body: `Collaboration ${collaboration.name} execution ${execution.id} has been escalated: ${error}`,
      priority: 'high',
      action_data: { executionId: execution.id, collaborationId: collaboration.id },
    });
  }

  private async handleExecutionTimeout(executionId: string): Promise<void> {
    const execution = await this.executionRepository.findOne({ where: { id: executionId } });
    if (!execution || execution.status !== CollaborationStatus.ACTIVE) return;

    execution.status = CollaborationStatus.FAILED;
    execution.errorDetails = { message: 'Execution timed out', code: 'TIMEOUT' };
    execution.completedAt = new Date();
    if (execution.startedAt) {
      execution.executionTimeMs = execution.completedAt.getTime() - execution.startedAt.getTime();
    }
    await this.executionRepository.save(execution);

    this.eventEmitter.emit('collaboration.execution.timeout', {
      executionId,
      collaborationId: execution.collaborationId,
    });
  }

  private async failExecution(executionId: string, error: string): Promise<void> {
    const execution = await this.executionRepository.findOne({ where: { id: executionId } });
    if (!execution) return;

    execution.status = CollaborationStatus.FAILED;
    execution.errorDetails = { message: error };
    execution.completedAt = new Date();
    if (execution.startedAt) {
      execution.executionTimeMs = execution.completedAt.getTime() - execution.startedAt.getTime();
    }
    await this.executionRepository.save(execution);

    this.eventEmitter.emit('collaboration.execution.failed', {
      executionId,
      collaborationId: execution.collaborationId,
      error,
    });
  }

  private async updateCollaborationStats(
    collaborationId: string,
    success: boolean,
    executionTimeMs: number,
    costUsd: number,
  ): Promise<void> {
    await this.collaborationRepository
      .createQueryBuilder()
      .update(AiAgentCollaboration)
      .set({
        executionCount: () => 'execution_count + 1',
        successCount: success ? () => 'success_count + 1' : () => 'success_count',
        failureCount: success ? () => 'failure_count' : () => 'failure_count + 1',
        averageExecutionTimeMs: () =>
          `CASE WHEN execution_count > 0 THEN ((average_execution_time_ms * execution_count) + ${executionTimeMs}) / (execution_count + 1) ELSE ${executionTimeMs} END`,
        totalCostUsd: () => `total_cost_usd + ${costUsd}`,
        lastExecutedAt: new Date(),
      })
      .where('id = :collaborationId', { collaborationId })
      .execute();
  }

  async getExecution(id: string, organizationId: string): Promise<ExecutionResponseDto> {
    const execution = await this.executionRepository.findOne({
      where: { id, organizationId },
      relations: ['collaboration'],
    });

    if (!execution) {
      throw new NotFoundException(`Execution ${id} not found`);
    }

    return this.mapExecutionToResponse(execution);
  }

  async getExecutions(query: ExecutionQueryDto, organizationId: string): Promise<PaginatedResponseDto<ExecutionResponseDto>> {
    const { collaborationId, status, startDate, endDate, page = 1, limit = 20 } = query;

    const qb = this.executionRepository.createQueryBuilder('execution')
      .where('execution.organizationId = :organizationId', { organizationId });

    if (collaborationId) qb.andWhere('execution.collaborationId = :collaborationId', { collaborationId });
    if (status) qb.andWhere('execution.status = :status', { status });
    if (startDate) qb.andWhere('execution.createdAt >= :startDate', { startDate });
    if (endDate) qb.andWhere('execution.createdAt <= :endDate', { endDate });

    qb.orderBy('execution.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [executions, total] = await qb.getManyAndCount();

    return {
      data: executions.map(this.mapExecutionToResponse),
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  // ==================== TEMPLATE MANAGEMENT ====================

  async createTemplate(
    createTemplateDto: CreateCollaborationTemplateDto,
    organizationId: string,
    userId: string,
  ): Promise<TemplateResponseDto> {
    const template = this.templateRepository.create({
      ...createTemplateDto,
      organizationId,
      createdById: userId,
      isPublic: createTemplateDto.isPublic || false,
      usageCount: 0,
      rating: 0,
      reviewCount: 0,
      version: 1,
    });

    const savedTemplate = await this.templateRepository.save(template);

    this.eventEmitter.emit('collaboration.template.created', {
      templateId: savedTemplate.id,
      organizationId,
      userId,
    });

    return this.mapTemplateToResponse(savedTemplate);
  }

  async getTemplates(organizationId: string, category?: string, isPublic?: boolean): Promise<TemplateResponseDto[]> {
    const qb = this.templateRepository.createQueryBuilder('template')
      .where('(template.organizationId = :organizationId OR template.isPublic = true)', { organizationId });

    if (category) {
      qb.andWhere('template.category = :category', { category });
    }

    if (isPublic !== undefined) {
      qb.andWhere('template.isPublic = :isPublic', { isPublic });
    }

    const templates = await qb.orderBy('template.usageCount', 'DESC')
      .addOrderBy('template.rating', 'DESC')
      .getMany();

    return templates.map(this.mapTemplateToResponse);
  }

  async useTemplate(templateId: string, organizationId: string, userId: string): Promise<CollaborationResponseDto> {
    const template = await this.templateRepository.findOne({
      where: { id: templateId },
    });

    if (!template) {
      throw new NotFoundException(`Template ${templateId} not found`);
    }

    if (!template.isPublic && template.organizationId !== organizationId) {
      throw new ForbiddenException('Not authorized to use this template');
    }

    template.usageCount += 1;
    await this.templateRepository.save(template);

    return this.createCollaboration(
      {
        name: `${template.name} (from template)`,
        description: template.description,
        type: template.type,
        participants: (template.participantTemplate || []).map((p, idx) => ({
          agentId: (p as any).agentId || '',
          role: p.role,
          order: p.order ?? idx,
          weight: p.weight,
          config: p.configTemplate,
        })),
        orchestration: template.orchestrationTemplate as any,
        communication: template.communicationTemplate as any,
        monitoring: template.monitoringTemplate as any,
      },
      organizationId,
      userId,
    );
  }

  // ==================== MAPPING METHODS ====================

  private mapCollaborationToResponse(collaboration: AiAgentCollaboration): CollaborationResponseDto {
    return {
      id: collaboration.id,
      name: collaboration.name,
      description: collaboration.description,
      type: collaboration.type,
      status: collaboration.status,
      organizationId: collaboration.organizationId,
      createdById: collaboration.createdById,
      participants: collaboration.participants,
      orchestration: collaboration.orchestration,
      communication: collaboration.communication,
      monitoring: collaboration.monitoring,
      versioning: collaboration.versioning,
      version: collaboration.version,
      metadata: collaboration.metadata,
      executionCount: collaboration.executionCount,
      successCount: collaboration.successCount,
      failureCount: collaboration.failureCount,
      averageExecutionTimeMs: collaboration.averageExecutionTimeMs,
      totalCostUsd: Number(collaboration.totalCostUsd),
      lastExecutedAt: collaboration.lastExecutedAt,
      createdAt: collaboration.createdAt,
      updatedAt: collaboration.updatedAt,
    };
  }

  private mapExecutionToResponse(execution: AiAgentCollaborationExecution): ExecutionResponseDto {
    return {
      id: execution.id,
      collaborationId: execution.collaborationId,
      organizationId: execution.organizationId,
      triggeredById: execution.triggeredById,
      status: execution.status,
      input: execution.input,
      output: execution.output,
      executionTrace: execution.executionTrace,
      agentStates: execution.agentStates,
      consensus: execution.consensus,
      conflictResolution: execution.conflictResolution,
      totalSteps: execution.totalSteps,
      completedSteps: execution.completedSteps,
      failedSteps: execution.failedSteps,
      executionTimeMs: execution.executionTimeMs,
      totalCostUsd: Number(execution.totalCostUsd),
      tokenUsage: execution.tokenUsage,
      startedAt: execution.startedAt,
      completedAt: execution.completedAt,
      createdAt: execution.createdAt,
    };
  }

  private mapTemplateToResponse(template: AiAgentCollaborationTemplate): TemplateResponseDto {
    return {
      id: template.id,
      name: template.name,
      description: template.description,
      type: template.type,
      organizationId: template.organizationId,
      createdById: template.createdById,
      participantTemplate: template.participantTemplate,
      orchestrationTemplate: template.orchestrationTemplate,
      communicationTemplate: template.communicationTemplate,
      monitoringTemplate: template.monitoringTemplate,
      useCases: (template.useCases || []).map((u: any) => ({
        name: u.name,
        description: u.description,
        industry: u.industry || 'general',
        complexity: u.complexity || 'medium',
        estimatedTimeMinutes: u.estimatedTimeMinutes || 15,
        prerequisites: u.prerequisites || [],
        exampleInput: u.exampleInput || {},
        expectedOutput: u.expectedOutput || {},
      })),
      metadata: template.metadata,
      isPublic: template.isPublic,
      usageCount: template.usageCount,
      rating: Number(template.rating),
      reviewCount: template.reviewCount,
      version: template.version,
      createdAt: template.createdAt,
      updatedAt: template.updatedAt,
    };
  }

  private async getCollaborationEntity(id: string, organizationId: string): Promise<AiAgentCollaboration> {
    const collaboration = await this.collaborationRepository.findOne({
      where: { id, organizationId },
    });

    if (!collaboration) {
      throw new NotFoundException(`Collaboration ${id} not found`);
    }

    return collaboration;
  }

  // ==================== SCHEDULED TASKS ====================

  @Cron(CronExpression.EVERY_DAY_AT_MIDNIGHT)
  async cleanupOldData(): Promise<void> {
    this.logger.log('Running daily cleanup of old collaboration data...');

    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - 90);

    await this.executionRepository
      .createQueryBuilder()
      .delete()
      .where('createdAt < :cutoffDate', { cutoffDate })
      .andWhere('status IN (:...statuses)', {
        statuses: [CollaborationStatus.COMPLETED, CollaborationStatus.FAILED],
      })
      .execute();

    await this.messageRepository
      .createQueryBuilder()
      .delete()
      .where('createdAt < :cutoffDate', { cutoffDate })
      .execute();

    this.logger.log('Daily cleanup completed');
  }
}