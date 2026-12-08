import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Param,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { OrgScopeGuard } from '../../guards/org-scope.guard';
import { OrganizationContext } from '../../iam/decorators/organization-context.decorator';
import { AgentTask } from '../entities/agent-task.entity';
import { AgentRegistryService } from '../services/agent-registry.service';
import { ConsensusEngineService } from '../services/consensus-engine.service';
import { SwarmOrchestratorService } from '../services/swarm-orchestrator.service';
import { TopologyManagerService } from '../services/topology-manager.service';

@ApiTags('AI Swarm')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
@Controller('api/v1/ai-swarm')
export class AiSwarmController {
  constructor(
    private readonly agentRegistry: AgentRegistryService,
    private readonly swarmOrchestrator: SwarmOrchestratorService,
    private readonly topologyManager: TopologyManagerService,
    private readonly consensusEngine: ConsensusEngineService,
    @InjectRepository(AgentTask)
    private readonly taskRepo: Repository<AgentTask>,
  ) {}

  private resolveTenant(orgId: string | null, explicitTenantId?: string): string {
    const tenantId = orgId || explicitTenantId;
    if (!tenantId) {
      throw new BadRequestException('Organization/tenant context is required');
    }
    return tenantId;
  }

  // ==================== AGENTS ====================

  @Get('agents')
  @ApiOperation({ summary: 'List registered AI swarm agents' })
  async getAgents(
    @OrganizationContext() orgId: string,
    @Query('tenantId') tenantId?: string,
    @Query('type') type?: string,
    @Query('status') status?: string,
    @Query('isTemplate') isTemplate?: string,
  ) {
    return this.agentRegistry.getAgents(this.resolveTenant(orgId, tenantId), {
      type,
      status,
      isTemplate: isTemplate !== undefined ? isTemplate === 'true' : undefined,
    });
  }

  @Get('agents/:agentId')
  @ApiOperation({ summary: 'Get agent details' })
  async getAgent(@Param('agentId') agentId: string) {
    const agent = await this.agentRegistry.getAgent(agentId);
    if (!agent) throw new NotFoundException(`Agent ${agentId} not found`);
    return agent;
  }

  @Post('agents')
  @ApiOperation({ summary: 'Create an AI swarm agent' })
  async createAgent(
    @OrganizationContext() orgId: string,
    @Body() body: Record<string, any>,
  ) {
    const tenantId = this.resolveTenant(orgId, body.tenantId);
    return this.agentRegistry.createAgent(tenantId, body);
  }

  @Put('agents/:agentId')
  @ApiOperation({ summary: 'Update an AI swarm agent' })
  async updateAgent(
    @Param('agentId') agentId: string,
    @Body() body: Record<string, any>,
  ) {
    return this.agentRegistry.updateAgent(agentId, body);
  }

  @Delete('agents/:agentId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete an AI swarm agent' })
  async deleteAgent(@Param('agentId') agentId: string) {
    await this.agentRegistry.deleteAgent(agentId);
  }

  @Post('agents/:agentId/deploy')
  @ApiOperation({ summary: 'Deploy an AI swarm agent' })
  async deployAgent(@Param('agentId') agentId: string) {
    return this.agentRegistry.deployAgent(agentId);
  }

  @Post('agents/:agentId/undeploy')
  @ApiOperation({ summary: 'Undeploy an AI swarm agent' })
  async undeployAgent(@Param('agentId') agentId: string) {
    return this.agentRegistry.undeployAgent(agentId);
  }

  // ==================== TEMPLATES ====================

  @Get('templates')
  @ApiOperation({ summary: 'List built-in agent templates' })
  getTemplates() {
    return this.agentRegistry.getTemplates();
  }

  // ==================== SWARMS ====================

  @Get('swarms')
  @ApiOperation({ summary: 'List orchestrated swarms' })
  async getSwarms(
    @OrganizationContext() orgId: string,
    @Query('tenantId') tenantId?: string,
    @Query('status') status?: string,
  ) {
    return this.swarmOrchestrator.getSwarms(
      this.resolveTenant(orgId, tenantId),
      { status },
    );
  }

  @Get('swarms/:swarmId')
  @ApiOperation({ summary: 'Get swarm by ID' })
  async getSwarm(@Param('swarmId') swarmId: string) {
    const swarm = await this.swarmOrchestrator.getSwarm(swarmId);
    if (!swarm) throw new NotFoundException(`Swarm ${swarmId} not found`);
    return swarm;
  }

  @Post('swarms')
  @ApiOperation({ summary: 'Create an orchestrated swarm' })
  async createSwarm(
    @OrganizationContext() orgId: string,
    @Body()
    body: {
      tenantId?: string;
      name: string;
      description?: string;
      topologyId: string;
      agentIds: string[];
      configuration?: any;
    },
  ) {
    return this.swarmOrchestrator.createSwarm({
      ...body,
      tenantId: this.resolveTenant(orgId, body.tenantId),
    });
  }

  @Put('swarms/:swarmId')
  @ApiOperation({ summary: 'Update an orchestrated swarm' })
  async updateSwarm(
    @Param('swarmId') swarmId: string,
    @Body() body: Record<string, any>,
  ) {
    return this.swarmOrchestrator.updateSwarm(swarmId, body);
  }

  @Delete('swarms/:swarmId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete an orchestrated swarm' })
  async deleteSwarm(@Param('swarmId') swarmId: string) {
    await this.swarmOrchestrator.deleteSwarm(swarmId);
  }

  @Post('swarms/:swarmId/execute')
  @ApiOperation({ summary: 'Execute an orchestrated swarm' })
  async executeSwarm(
    @Param('swarmId') swarmId: string,
    @Body() body: { input?: any },
  ) {
    return this.swarmOrchestrator.executeSwarm(swarmId, body?.input ?? {});
  }

  // ==================== EXECUTIONS ====================

  @Get('executions')
  @ApiOperation({ summary: 'List swarm executions' })
  async getExecutions(
    @Query('swarmId') swarmId: string,
    @Query('limit') limit?: string,
  ) {
    if (!swarmId) return [];
    return this.swarmOrchestrator.getExecutions(
      swarmId,
      limit ? Number(limit) : 50,
    );
  }

  @Get('executions/:executionId')
  @ApiOperation({ summary: 'Get swarm execution by ID' })
  async getExecution(@Param('executionId') executionId: string) {
    const execution = await this.swarmOrchestrator.getExecution(executionId);
    if (!execution) {
      throw new NotFoundException(`Execution ${executionId} not found`);
    }
    return execution;
  }

  @Post('executions/:executionId/pause')
  @ApiOperation({ summary: 'Pause a swarm execution' })
  async pauseExecution(@Param('executionId') executionId: string) {
    await this.swarmOrchestrator.pauseExecution(executionId);
    return { status: 'paused', executionId };
  }

  @Post('executions/:executionId/resume')
  @ApiOperation({ summary: 'Resume a swarm execution' })
  async resumeExecution(@Param('executionId') executionId: string) {
    await this.swarmOrchestrator.resumeExecution(executionId);
    return { status: 'running', executionId };
  }

  @Post('executions/:executionId/cancel')
  @ApiOperation({ summary: 'Cancel a swarm execution' })
  async cancelExecution(@Param('executionId') executionId: string) {
    await this.swarmOrchestrator.cancelExecution(executionId);
    return { status: 'cancelled', executionId };
  }

  // ==================== TOPOLOGIES ====================

  @Get('topologies')
  @ApiOperation({ summary: 'List swarm topologies' })
  async getTopologies(
    @OrganizationContext() orgId: string,
    @Query('tenantId') tenantId?: string,
    @Query('type') type?: string,
    @Query('isBuiltIn') isBuiltIn?: string,
  ) {
    return this.topologyManager.getTopologies(
      this.resolveTenant(orgId, tenantId),
      {
        type,
        isBuiltIn: isBuiltIn !== undefined ? isBuiltIn === 'true' : undefined,
      },
    );
  }

  @Post('topologies/recommend')
  @ApiOperation({ summary: 'Recommend topologies for workload requirements' })
  async recommendTopology(
    @Body()
    body: {
      taskType: string;
      agentCount: number;
      parallelism: 'low' | 'medium' | 'high';
      consensusRequired: boolean;
      faultTolerance: 'low' | 'medium' | 'high';
    },
  ) {
    return this.topologyManager.recommendTopology(body);
  }

  @Get('topologies/:topologyId')
  @ApiOperation({ summary: 'Get topology by ID' })
  async getTopology(@Param('topologyId') topologyId: string) {
    const topology = await this.topologyManager.getTopology(topologyId);
    if (!topology) {
      throw new NotFoundException(`Topology ${topologyId} not found`);
    }
    return topology;
  }

  @Post('topologies')
  @ApiOperation({ summary: 'Create a custom swarm topology' })
  async createTopology(
    @OrganizationContext() orgId: string,
    @Body() body: Record<string, any>,
  ) {
    return this.topologyManager.createTopology(
      this.resolveTenant(orgId, body.tenantId),
      body,
    );
  }

  @Put('topologies/:topologyId')
  @ApiOperation({ summary: 'Update a swarm topology' })
  async updateTopology(
    @Param('topologyId') topologyId: string,
    @Body() body: Record<string, any>,
  ) {
    return this.topologyManager.updateTopology(topologyId, body);
  }

  @Delete('topologies/:topologyId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a custom swarm topology' })
  async deleteTopology(@Param('topologyId') topologyId: string) {
    await this.topologyManager.deleteTopology(topologyId);
  }

  @Post('topologies/:topologyId/validate')
  @ApiOperation({ summary: 'Validate topology against selected agents' })
  async validateTopology(
    @Param('topologyId') topologyId: string,
    @Body() body: { agentIds: string[] },
  ) {
    return this.topologyManager.validateTopology(
      topologyId,
      body?.agentIds || [],
    );
  }

  // ==================== CONSENSUS ====================

  @Get('consensus')
  @ApiOperation({ summary: 'List consensus rounds for a swarm' })
  async getConsensusRounds(
    @Query('swarmId') swarmId: string,
    @Query('limit') limit?: string,
  ) {
    if (!swarmId) return this.consensusEngine.getActiveRounds();
    return this.consensusEngine.getRounds(
      swarmId,
      limit ? Number(limit) : 50,
    );
  }

  @Get('consensus/:roundId')
  @ApiOperation({ summary: 'Get consensus round by ID' })
  async getConsensusRound(@Param('roundId') roundId: string) {
    const round = await this.consensusEngine.getRound(roundId);
    if (!round) {
      throw new NotFoundException(`Consensus round ${roundId} not found`);
    }
    return round;
  }

  // ==================== SKILLS ====================

  @Get('skills')
  @ApiOperation({ summary: 'List agent skills' })
  async getSkills(
    @OrganizationContext() orgId: string,
    @Query('tenantId') tenantId?: string,
    @Query('category') category?: string,
  ) {
    return this.agentRegistry.getSkills(
      this.resolveTenant(orgId, tenantId),
      category,
    );
  }

  @Post('skills')
  @ApiOperation({ summary: 'Create an agent skill' })
  async createSkill(
    @OrganizationContext() orgId: string,
    @Body() body: Record<string, any>,
  ) {
    return this.agentRegistry.createSkill({
      ...body,
      tenantId: this.resolveTenant(orgId, body.tenantId),
    });
  }

  // ==================== TASKS ====================

  @Get('tasks')
  @ApiOperation({ summary: 'List agent tasks' })
  async getTasks(
    @OrganizationContext() orgId: string,
    @Query('agentId') agentId?: string,
    @Query('swarmId') swarmId?: string,
    @Query('status') status?: string,
    @Query('type') type?: string,
  ) {
    const qb = this.taskRepo
      .createQueryBuilder('t')
      .where('t.tenantId = :tenantId', { tenantId: this.resolveTenant(orgId) });
    if (agentId) qb.andWhere('t.agentId = :agentId', { agentId });
    if (swarmId) qb.andWhere('t.swarmId = :swarmId', { swarmId });
    if (status) qb.andWhere('t.status = :status', { status });
    if (type) qb.andWhere('t.type = :type', { type });
    return qb.orderBy('t.createdAt', 'DESC').take(100).getMany();
  }

  @Get('tasks/:taskId')
  @ApiOperation({ summary: 'Get agent task by ID' })
  async getTask(
    @OrganizationContext() orgId: string,
    @Param('taskId') taskId: string,
  ) {
    const task = await this.taskRepo.findOne({
      where: { taskId, tenantId: this.resolveTenant(orgId) },
    });
    if (!task) throw new NotFoundException(`Task ${taskId} not found`);
    return task;
  }
}
