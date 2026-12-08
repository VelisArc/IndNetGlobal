import {
  Controller,
  Post,
  Get,
  Put,
  Delete,
  Param,
  Body,
  Query,
  UseGuards,
  BadRequestException,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { User } from '../iam/entities/user.entity';
import { AiAgentSwarmService } from './ai-agent-swarm.service';
import { SwarmAgentStatus } from './entities/swarm-agent.entity';
import { SWARM_MESSAGE_TYPE, SWARM_MESSAGE_PRIORITY } from './entities/swarm-message.entity';
import type {
  CreateSwarmDto,
  RegisterAgentDto,
  CreateTaskDto,
  ConsensusVoteDto,
} from './ai-agent-swarm.service';
import { SWARM_AGENT_STATUS } from './entities/swarm-agent.entity';

@Controller('api/v1/private/ai-agent-swarm')
@UseGuards(JwtAuthGuard, RolesGuard)
export class AiAgentSwarmController {
  constructor(private readonly service: AiAgentSwarmService) {}

  // ==================== SWARMS ====================

  @Post('swarms')
  @Roles(Role.ORG_ADMIN, Role.SUPER_ADMIN, Role.PLATFORM_ADMIN)
  async createSwarm(
    @CurrentUser() user: User,
    @Body() dto: CreateSwarmDto,
  ) {
    return this.service.createSwarm(user.organization_id, user.id, dto);
  }

  @Get('swarms')
  @Roles(Role.ORG_ADMIN, Role.SUPER_ADMIN, Role.PLATFORM_ADMIN, Role.VIEWER)
  async listSwarms(
    @CurrentUser() user: User,
    @Query()
    query: { status?: string; topology?: string; page?: string; limit?: string },
  ) {
    return this.service.listSwarms(user.organization_id, {
      status: query.status,
      topology: query.topology,
      page: query.page ? Number(query.page) : undefined,
      limit: query.limit ? Number(query.limit) : undefined,
    });
  }

  @Get('swarms/:id')
  @Roles(Role.ORG_ADMIN, Role.SUPER_ADMIN, Role.PLATFORM_ADMIN, Role.VIEWER)
  async getSwarm(@CurrentUser() user: User, @Param('id') id: string) {
    return this.service.getSwarm(user.organization_id, id);
  }

  @Put('swarms/:id')
  @Roles(Role.ORG_ADMIN, Role.SUPER_ADMIN, Role.PLATFORM_ADMIN)
  async updateSwarm(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() dto: Partial<CreateSwarmDto>,
  ) {
    return this.service.updateSwarm(user.organization_id, id, user.id, dto);
  }

  @Delete('swarms/:id')
  @Roles(Role.ORG_ADMIN, Role.SUPER_ADMIN)
  async deleteSwarm(@CurrentUser() user: User, @Param('id') id: string) {
    return this.service.deleteSwarm(user.organization_id, id, user.id);
  }

  @Get('swarms/:id/health')
  @Roles(Role.ORG_ADMIN, Role.SUPER_ADMIN, Role.PLATFORM_ADMIN, Role.VIEWER)
  async getSwarmHealth(@CurrentUser() user: User, @Param('id') id: string) {
    return this.service.getSwarmHealth(user.organization_id, id);
  }

  // ==================== AGENTS ====================

  @Post('swarms/:swarmId/agents')
  @Roles(Role.ORG_ADMIN, Role.SUPER_ADMIN, Role.PLATFORM_ADMIN)
  async registerAgent(
    @CurrentUser() user: User,
    @Param('swarmId') swarmId: string,
    @Body() dto: RegisterAgentDto,
  ) {
    return this.service.registerAgent(user.organization_id, user.id, {
      ...dto,
      swarmId,
    });
  }

  @Get('swarms/:swarmId/agents')
  @Roles(Role.ORG_ADMIN, Role.SUPER_ADMIN, Role.PLATFORM_ADMIN, Role.VIEWER)
  async listAgents(
    @CurrentUser() user: User,
    @Param('swarmId') swarmId: string,
  ) {
    return this.service.listAgents(user.organization_id, swarmId);
  }

  @Put('swarms/:swarmId/agents/:agentId/status')
  @Roles(Role.ORG_ADMIN, Role.SUPER_ADMIN, Role.PLATFORM_ADMIN)
  async updateAgentStatus(
    @CurrentUser() user: User,
    @Param('swarmId') swarmId: string,
    @Param('agentId') agentId: string,
    @Body() body: { status: string },
  ) {
    return this.service.updateAgentStatus(
      user.organization_id,
      swarmId,
      agentId,
      user.id,
      body.status as typeof SWARM_AGENT_STATUS[number],
    );
  }

  @Post('agents/:agentId/heartbeat')
  @Roles(Role.ORG_ADMIN, Role.SUPER_ADMIN, Role.PLATFORM_ADMIN)
  async recordHeartbeat(
    @CurrentUser() user: User,
    @Param('agentId') agentId: string,
    @Body() body: { status?: string; taskCount?: number; latencyMs?: number },
  ) {
    return this.service.recordHeartbeat(user.organization_id, agentId, body);
  }

  // ==================== TASKS ====================

  @Post('swarms/:swarmId/tasks')
  @Roles(Role.ORG_ADMIN, Role.SUPER_ADMIN, Role.PLATFORM_ADMIN, Role.PROCUREMENT_MANAGER)
  async createTask(
    @CurrentUser() user: User,
    @Param('swarmId') swarmId: string,
    @Body() dto: CreateTaskDto,
  ) {
    return this.service.createTask(user.organization_id, user.id, {
      ...dto,
      swarmId,
    });
  }

  @Get('swarms/:swarmId/tasks')
  @Roles(Role.ORG_ADMIN, Role.SUPER_ADMIN, Role.PLATFORM_ADMIN, Role.VIEWER)
  async listTasks(
    @CurrentUser() user: User,
    @Param('swarmId') swarmId: string,
  ) {
    return this.service.listTasks(user.organization_id, swarmId);
  }

  @Post('tasks/:id/assign')
  @Roles(Role.ORG_ADMIN, Role.SUPER_ADMIN, Role.PLATFORM_ADMIN)
  async assignBestAgent(
    @CurrentUser() user: User,
    @Param('id') id: string,
  ) {
    return this.service.assignBestAgent(user.organization_id, id, user.id);
  }

  @Post('tasks/:id/complete')
  @Roles(Role.ORG_ADMIN, Role.SUPER_ADMIN, Role.PLATFORM_ADMIN)
  async completeTask(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() body: { outputData?: Record<string, any>; success?: boolean; errorInfo?: Record<string, any> },
  ) {
    return this.service.completeTask(user.organization_id, id, user.id, body);
  }

  @Post('tasks/:id/decompose')
  @Roles(Role.ORG_ADMIN, Role.SUPER_ADMIN, Role.PLATFORM_ADMIN)
  async decomposeTask(
    @CurrentUser() user: User,
    @Param('id') id: string,
  ) {
    return this.service.decomposeAndCreateSubtasks(user.organization_id, user.id, id);
  }

  @Get('tasks/:id/aggregate')
  @Roles(Role.ORG_ADMIN, Role.SUPER_ADMIN, Role.PLATFORM_ADMIN, Role.VIEWER)
  async aggregateResults(
    @CurrentUser() user: User,
    @Param('id') id: string,
  ) {
    return this.service.aggregateSubtaskResults(user.organization_id, id);
  }

  // ==================== CONSENSUS ====================

  @Post('consensus/propose')
  @Roles(Role.ORG_ADMIN, Role.SUPER_ADMIN, Role.PLATFORM_ADMIN)
  async proposeConsensus(
    @CurrentUser() user: User,
    @Body() dto: ConsensusVoteDto,
  ) {
    return this.service.proposeConsensus(user.organization_id, user.id, dto);
  }

  @Post('consensus/:id/vote')
  @Roles(Role.ORG_ADMIN, Role.SUPER_ADMIN, Role.PLATFORM_ADMIN)
  async castConsensusVote(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() body: { value: any; weight?: number; confidence?: number },
  ) {
    return this.service.castConsensusVote(user.organization_id, id, user.id, body);
  }

  // ==================== EXECUTIONS ====================

  @Post('swarms/:swarmId/executions')
  @Roles(Role.ORG_ADMIN, Role.SUPER_ADMIN, Role.PLATFORM_ADMIN)
  async createExecution(
    @CurrentUser() user: User,
    @Param('swarmId') swarmId: string,
    @Body() body: { name: string; description?: string; triggerData?: Record<string, any> },
  ) {
    return this.service.createExecution(user.organization_id, user.id, {
      swarmId,
      ...body,
    });
  }

  @Get('swarms/:swarmId/executions')
  @Roles(Role.ORG_ADMIN, Role.SUPER_ADMIN, Role.PLATFORM_ADMIN, Role.VIEWER)
  async listExecutions(
    @CurrentUser() user: User,
    @Param('swarmId') swarmId: string,
  ) {
    return this.service.listExecutions(user.organization_id, swarmId);
  }

  // ==================== MESSAGES ====================

  @Post('swarms/:swarmId/messages')
  @Roles(Role.ORG_ADMIN, Role.SUPER_ADMIN, Role.PLATFORM_ADMIN)
  async sendMessage(
    @CurrentUser() user: User,
    @Param('swarmId') swarmId: string,
    @Body() body: {
      fromAgentId: string;
      toAgentId?: string;
      messageType?: typeof SWARM_MESSAGE_TYPE[number];
      priority?: typeof SWARM_MESSAGE_PRIORITY[number];
      payload?: Record<string, any>;
      parentMessageId?: string;
    },
  ) {
    return this.service.sendMessage(user.organization_id, user.id, {
      swarmId,
      ...body,
    });
  }

  @Get('swarms/:swarmId/messages')
  @Roles(Role.ORG_ADMIN, Role.SUPER_ADMIN, Role.PLATFORM_ADMIN, Role.VIEWER)
  async listMessages(
    @CurrentUser() user: User,
    @Param('swarmId') swarmId: string,
  ) {
    return this.service.listMessages(user.organization_id, swarmId);
  }

  // ==================== DASHBOARD ====================

  @Get('dashboard')
  @Roles(Role.ORG_ADMIN, Role.SUPER_ADMIN, Role.PLATFORM_ADMIN, Role.VIEWER)
  async getDashboard(@CurrentUser() user: User) {
    return this.service.getDashboard(user.organization_id);
  }
}
