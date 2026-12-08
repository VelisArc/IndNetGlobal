import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  HttpCode,
  HttpStatus,
  UseGuards,
  Request,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../auth/decorators/roles.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { AiAgentSwarmService } from '../services/ai-agent-swarm.service';
import {
  SwarmEntity,
  SwarmStatus,
  SwarmType,
  SwarmAgentRole,
  SwarmAgentStatus,
  SwarmTaskStatus,
  SwarmTaskPriority,
  CommunicationType,
  CommunicationPattern,
  MemoryType,
  MemoryScope,
  ExecutionStatus,
  ExecutionPhase,
} from '../entities';

@ApiTags('AI Agent Swarm')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('ai-agent-swarm')
export class AiAgentSwarmController {
  constructor(private readonly swarmService: AiAgentSwarmService) {}

  // ==================== SWARM MANAGEMENT ====================

  @Post()
  @Roles('admin', 'operator', 'developer')
  @ApiOperation({ summary: 'Create a new AI agent swarm' })
  @ApiResponse({ status: 201, description: 'Swarm created successfully' })
  async createSwarm(
    @CurrentUser('organizationId') organizationId: string,
    @CurrentUser('sub') userId: string,
    @Body() body: {
      name: string;
      description?: string;
      swarmType: SwarmType;
      objectives: {
        primary: string;
        secondary?: string[];
        constraints?: Record<string, any>;
        successCriteria: Record<string, any>;
        kpis?: string[];
      };
      topology?: {
        type: SwarmType;
        parameters: Record<string, any>;
      };
      configuration?: {
        maxAgents?: number;
        maxConcurrentTasks?: number;
        taskTimeoutMinutes?: number;
        communicationTimeoutMs?: number;
        consensusThreshold?: number;
      };
      globalContext?: Record<string, any>;
      agents?: Array<{
        name: string;
        description?: string;
        role: SwarmAgentRole;
        capabilities?: any;
        llmConfiguration?: any;
        reasoningConfiguration?: any;
        memoryConfiguration?: any;
        collaborationConfiguration?: any;
        position?: any;
      }>;
      tasks?: Array<{
        name: string;
        description?: string;
        taskType: string;
        priority?: SwarmTaskPriority;
        input?: Record<string, any>;
        configuration?: any;
        dependencies?: string[];
        assignedAgentRole?: SwarmAgentRole;
      }>;
      isTemplate?: boolean;
      tags?: string[];
    },
  ): Promise<SwarmEntity> {
    return this.swarmService.createSwarm(organizationId, userId, body);
  }

  @Get()
  @Roles('admin', 'operator', 'developer', 'viewer')
  @ApiOperation({ summary: 'List all swarms' })
  @ApiResponse({ status: 200, description: 'List of swarms' })
  async listSwarms(
    @CurrentUser('organizationId') organizationId: string,
    @Query('status') status?: SwarmStatus,
    @Query('swarmType') swarmType?: SwarmType,
    @Query('isTemplate') isTemplate?: boolean,
    @Query('tags') tags?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ): Promise<{ data: SwarmEntity[]; total: number; page: number; limit: number }> {
    return this.swarmService.listSwarms(organizationId, {
      status,
      swarmType,
      isTemplate,
      tags: tags?.split(',') || [],
      page,
      limit,
    });
  }

  @Get(':swarmId')
  @Roles('admin', 'operator', 'developer', 'viewer')
  @ApiOperation({ summary: 'Get swarm by ID' })
  @ApiResponse({ status: 200, description: 'Swarm details' })
  async getSwarm(
    @CurrentUser('organizationId') organizationId: string,
    @Param('swarmId') swarmId: string,
  ): Promise<SwarmEntity> {
    return this.swarmService.getSwarm(organizationId, swarmId);
  }

  @Put(':swarmId')
  @Roles('admin', 'operator', 'developer')
  @ApiOperation({ summary: 'Update swarm' })
  @ApiResponse({ status: 200, description: 'Swarm updated successfully' })
  async updateSwarm(
    @CurrentUser('organizationId') organizationId: string,
    @CurrentUser('sub') userId: string,
    @Param('swarmId') swarmId: string,
    @Body() body: Partial<SwarmEntity>,
  ): Promise<SwarmEntity> {
    return this.swarmService.updateSwarm(organizationId, swarmId, userId, body);
  }

  @Delete(':swarmId')
  @Roles('admin', 'operator')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete swarm' })
  @ApiResponse({ status: 204, description: 'Swarm deleted successfully' })
  async deleteSwarm(
    @CurrentUser('organizationId') organizationId: string,
    @CurrentUser('sub') userId: string,
    @Param('swarmId') swarmId: string,
  ): Promise<void> {
    return this.swarmService.deleteSwarm(organizationId, swarmId, userId);
  }

  // ==================== SWARM EXECUTION ====================

  @Post(':swarmId/execute')
  @Roles('admin', 'operator', 'developer')
  @ApiOperation({ summary: 'Execute a swarm' })
  @ApiResponse({ status: 201, description: 'Swarm execution started' })
  async executeSwarm(
    @CurrentUser('organizationId') organizationId: string,
    @CurrentUser('sub') userId: string,
    @Param('swarmId') swarmId: string,
    @Body() body: {
      input: Record<string, any>;
      correlationId?: string;
      overrideConfiguration?: any;
      overrideTopology?: any;
      maxDurationMinutes?: number;
    },
  ) {
    return this.swarmService.executeSwarm(organizationId, swarmId, userId, body.input, {
      correlationId: body.correlationId,
      overrideConfiguration: body.overrideConfiguration,
      overrideTopology: body.overrideTopology,
      maxDurationMinutes: body.maxDurationMinutes,
    });
  }

  @Post(':swarmId/pause')
  @Roles('admin', 'operator')
  @ApiOperation({ summary: 'Pause a running swarm' })
  @ApiResponse({ status: 200, description: 'Swarm paused' })
  async pauseSwarm(
    @CurrentUser('organizationId') organizationId: string,
    @Param('swarmId') swarmId: string,
  ): Promise<SwarmEntity> {
    return this.swarmService.pauseSwarm(organizationId, swarmId);
  }

  @Post(':swarmId/resume')
  @Roles('admin', 'operator')
  @ApiOperation({ summary: 'Resume a paused swarm' })
  @ApiResponse({ status: 200, description: 'Swarm resumed' })
  async resumeSwarm(
    @CurrentUser('organizationId') organizationId: string,
    @Param('swarmId') swarmId: string,
  ): Promise<SwarmEntity> {
    return this.swarmService.resumeSwarm(organizationId, swarmId);
  }

  @Post(':swarmId/stop')
  @Roles('admin', 'operator')
  @ApiOperation({ summary: 'Stop a swarm' })
  @ApiResponse({ status: 200, description: 'Swarm stopped' })
  async stopSwarm(
    @CurrentUser('organizationId') organizationId: string,
    @Param('swarmId') swarmId: string,
    @Body() body: { reason?: string },
  ): Promise<SwarmEntity> {
    return this.swarmService.stopSwarm(organizationId, swarmId, body.reason);
  }

  // ==================== COMMUNICATION ====================

  @Post(':swarmId/messages')
  @Roles('admin', 'operator', 'developer')
  @ApiOperation({ summary: 'Send a message in the swarm' })
  @ApiResponse({ status: 201, description: 'Message sent' })
  async sendMessage(
    @CurrentUser('organizationId') organizationId: string,
    @Param('swarmId') swarmId: string,
    @Body() body: {
      fromAgentId?: string;
      toAgentId?: string;
      type: CommunicationType;
      pattern?: CommunicationPattern;
      subject?: string;
      payload: Record<string, any>;
      correlationId?: string;
      requiresAck?: boolean;
      ttlMs?: number;
    },
  ) {
    return this.swarmService.sendMessage(organizationId, swarmId, body.fromAgentId, body.toAgentId, body.type, body.payload, {
      pattern: body.pattern,
      subject: body.subject,
      correlationId: body.correlationId,
      requiresAck: body.requiresAck,
      ttlMs: body.ttlMs,
    });
  }

  // ==================== MEMORY MANAGEMENT ====================

  @Post(':swarmId/memory')
  @Roles('admin', 'operator', 'developer')
  @ApiOperation({ summary: 'Store a memory in the swarm' })
  @ApiResponse({ status: 201, description: 'Memory stored' })
  async storeMemory(
    @CurrentUser('organizationId') organizationId: string,
    @Param('swarmId') swarmId: string,
    @Body() body: {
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
  ) {
    return this.swarmService.storeMemory(organizationId, swarmId, body);
  }

  @Get(':swarmId/memory')
  @Roles('admin', 'operator', 'developer', 'viewer')
  @ApiOperation({ summary: 'Retrieve memories from the swarm' })
  @ApiResponse({ status: 200, description: 'Memories retrieved' })
  async retrieveMemory(
    @CurrentUser('organizationId') organizationId: string,
    @Param('swarmId') swarmId: string,
    @Query('agentId') agentId?: string,
    @Query('type') type?: MemoryType,
    @Query('scope') scope?: MemoryScope,
    @Query('key') key?: string,
    @Query('searchText') searchText?: string,
    @Query('limit') limit?: number,
    @Query('minImportance') minImportance?: number,
  ) {
    return this.swarmService.retrieveMemory(organizationId, swarmId, {
      agentId,
      type,
      scope,
      key,
      searchText,
      limit,
      minImportance,
    });
  }

  @Post(':swarmId/memory/search')
  @Roles('admin', 'operator', 'developer')
  @ApiOperation({ summary: 'Search memories by embedding similarity' })
  @ApiResponse({ status: 200, description: 'Similar memories found' })
  async searchMemoryByEmbedding(
    @CurrentUser('organizationId') organizationId: string,
    @Param('swarmId') swarmId: string,
    @Body() body: {
      embedding: number[];
      limit?: number;
      threshold?: number;
    },
  ) {
    return this.swarmService.searchMemoryByEmbedding(organizationId, swarmId, body.embedding, body.limit, body.threshold);
  }

  // ==================== ANALYTICS ====================

  @Get(':swarmId/analytics')
  @Roles('admin', 'operator', 'developer', 'viewer')
  @ApiOperation({ summary: 'Get swarm analytics' })
  @ApiResponse({ status: 200, description: 'Swarm analytics' })
  async getSwarmAnalytics(
    @CurrentUser('organizationId') organizationId: string,
    @Param('swarmId') swarmId: string,
  ) {
    return this.swarmService.getSwarmAnalytics(organizationId, swarmId);
  }
}