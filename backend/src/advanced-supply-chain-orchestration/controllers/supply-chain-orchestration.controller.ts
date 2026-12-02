import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  ParseUUIDPipe,
  HttpCode,
  HttpStatus,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiParam, ApiQuery } from '@nestjs/swagger';

import { SupplyChainOrchestrationService } from '../services/supply-chain-orchestration.service';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../auth/decorators/roles.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { User } from '../../iam/entities/user.entity';

import {
  CreateOrchestrationJobDto,
  CreateSupplyChainNodeDto,
  CreateSupplyChainConnectionDto,
  ExecuteOrchestrationJobDto,
  OptimizeSupplyChainDto,
  DisruptionAssessmentDto,
  OrchestrationJobFilterDto,
} from '../dto';

import { OrchestrationStatus, NodeType, ConnectionType, OptimizationGoal } from '../entities';

@ApiTags('Supply Chain Orchestration')
@ApiBearerAuth()
@Controller('api/v1/private/supply-chain-orchestration')
@UseGuards(JwtAuthGuard, RolesGuard)
export class SupplyChainOrchestrationController {
  constructor(private readonly service: SupplyChainOrchestrationService) {}

  // ==================== ORCHESTRATION JOBS ====================

  @Post('jobs')
  @Roles('owner', 'admin', 'procurement_manager', 'operations_manager')
  @ApiOperation({ summary: 'Create supply chain orchestration job' })
  @ApiResponse({ status: 201, description: 'Orchestration job created' })
  async createJob(
    @CurrentUser() user: User,
    @Body() dto: CreateOrchestrationJobDto,
  ) {
    return this.service.createJob(user.organization_id, user.id, dto);
  }

  @Get('jobs')
  @Roles('owner', 'admin', 'procurement_manager', 'operations_manager', 'viewer')
  @ApiOperation({ summary: 'List orchestration jobs' })
  @ApiResponse({ status: 200, description: 'List of jobs' })
  @ApiQuery({ name: 'status', required: false, enum: ['draft', 'running', 'completed', 'failed', 'cancelled', 'paused'] })
  @ApiQuery({ name: 'jobType', required: false, enum: ['demand_forecast', 'supply_planning', 'execution_planning', 'exception_handling', 'disruption_response', 'sustainability_optimization', 'cost_minimization', 'risk_mitigation'] })
  async listJobs(
    @CurrentUser() user: User,
    @Query() filters: OrchestrationJobFilterDto,
  ) {
    return this.service.listJobs(user.organization_id, filters);
  }

  @Get('jobs/:id')
  @Roles('owner', 'admin', 'procurement_manager', 'operations_manager', 'viewer')
  @ApiOperation({ summary: 'Get orchestration job by ID' })
  @ApiResponse({ status: 200, description: 'Job details' })
  @ApiParam({ name: 'id', description: 'Job ID' })
  async getJob(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.getJob(user.organization_id, id);
  }

  @Put('jobs/:id')
  @Roles('owner', 'admin', 'procurement_manager')
  @ApiOperation({ summary: 'Update orchestration job' })
  @ApiResponse({ status: 200, description: 'Job updated' })
  @ApiParam({ name: 'id', description: 'Job ID' })
  async updateJob(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: Partial<CreateOrchestrationJobDto>,
  ) {
    return this.service.updateJob(user.organization_id, id, user.id, dto);
  }

  @Delete('jobs/:id')
  @Roles('owner', 'admin')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete orchestration job' })
  @ApiParam({ name: 'id', description: 'Job ID' })
  async deleteJob(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    await this.service.deleteJob(user.organization_id, id, user.id);
  }

  @Post('jobs/:id/execute')
  @Roles('owner', 'admin', 'operations_manager')
  @ApiOperation({ summary: 'Execute orchestration job' })
  @ApiResponse({ status: 200, description: 'Execution started' })
  @ApiParam({ name: 'id', description: 'Job ID' })
  async executeJob(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto?: ExecuteOrchestrationJobDto,
  ) {
    return this.service.executeJob(user.organization_id, id, user.id, dto);
  }

  // ==================== NODE MANAGEMENT ====================

  @Post('nodes')
  @Roles('owner', 'admin', 'operations_manager')
  @ApiOperation({ summary: 'Create supply chain node' })
  @ApiResponse({ status: 201, description: 'Node created' })
  async createNode(
    @CurrentUser() user: User,
    @Body() dto: CreateSupplyChainNodeDto,
  ) {
    return this.service.createNode(user.organization_id, user.id, dto);
  }

  @Get('nodes')
  @Roles('owner', 'admin', 'operations_manager', 'viewer')
  @ApiOperation({ summary: 'List supply chain nodes' })
  @ApiResponse({ status: 200, description: 'List of nodes' })
  @ApiQuery({ name: 'nodeType', required: false })
  @ApiQuery({ name: 'isActive', required: false })
  async listNodes(
    @CurrentUser() user: User,
    @Query('nodeType') nodeType?: string,
    @Query('isActive') isActive?: string,
  ) {
    return this.service.listNodes(user.organization_id, {
      nodeType: nodeType as any,
      isActive: isActive !== undefined ? isActive === 'true' : undefined,
    });
  }

  @Get('nodes/:id')
  @Roles('owner', 'admin', 'operations_manager', 'viewer')
  @ApiOperation({ summary: 'Get supply chain node by ID' })
  @ApiResponse({ status: 200, description: 'Node details' })
  @ApiParam({ name: 'id', description: 'Node ID' })
  async getNode(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.getNode(user.organization_id, id);
  }

  @Put('nodes/:id')
  @Roles('owner', 'admin', 'operations_manager')
  @ApiOperation({ summary: 'Update supply chain node' })
  @ApiResponse({ status: 200, description: 'Node updated' })
  @ApiParam({ name: 'id', description: 'Node ID' })
  async updateNode(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: Partial<CreateSupplyChainNodeDto>,
  ) {
    return this.service.updateNode(user.organization_id, id, user.id, dto);
  }

  @Delete('nodes/:id')
  @Roles('owner', 'admin')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete supply chain node' })
  @ApiParam({ name: 'id', description: 'Node ID' })
  async deleteNode(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    await this.service.deleteNode(user.organization_id, id);
  }

  // ==================== CONNECTIONS ====================

  @Post('connections')
  @Roles('owner', 'admin', 'operations_manager')
  @ApiOperation({ summary: 'Create supply chain connection' })
  @ApiResponse({ status: 201, description: 'Connection created' })
  async createConnection(
    @CurrentUser() user: User,
    @Body() dto: CreateSupplyChainConnectionDto,
  ) {
    return this.service.createConnection(user.organization_id, user.id, dto);
  }

  @Get('connections')
  @Roles('owner', 'admin', 'operations_manager', 'viewer')
  @ApiOperation({ summary: 'List supply chain connections' })
  @ApiResponse({ status: 200, description: 'List of connections' })
  @ApiQuery({ name: 'sourceNodeId', required: false })
  @ApiQuery({ name: 'targetNodeId', required: false })
  @ApiQuery({ name: 'connectionType', required: false, enum: ['procurement', 'manufacturing', 'distribution', 'fulfillment', 'transportation', 'financial', 'information'] })
  async listConnections(
    @CurrentUser() user: User,
    @Query() filters: {
      sourceNodeId?: string;
      targetNodeId?: string;
      connectionType?: string;
    },
  ) {
    return this.service.listConnections(user.organization_id, filters);
  }

  // ==================== EXECUTIONS ====================

  @Get('executions')
  @Roles('owner', 'admin', 'operations_manager', 'viewer')
  @ApiOperation({ summary: 'List orchestration executions' })
  @ApiResponse({ status: 200, description: 'List of executions' })
  @ApiQuery({ name: 'jobId', required: false })
  @ApiQuery({ name: 'status', required: false, enum: ['running', 'completed', 'failed'] })
  async listExecutions(
    @CurrentUser() user: User,
    @Query() filters: { jobId?: string; status?: OrchestrationStatus },
  ) {
    return this.service.listExecutions(
      user.organization_id,
      filters.jobId,
      filters.status,
    );
  }

  @Get('executions/:id')
  @Roles('owner', 'admin', 'operations_manager', 'viewer')
  @ApiOperation({ summary: 'Get orchestration execution by ID' })
  @ApiResponse({ status: 200, description: 'Execution details' })
  @ApiParam({ name: 'id', description: 'Execution ID' })
  async getExecution(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.getExecution(user.organization_id, id);
  }

  // ==================== OPTIMIZATION ====================

  @Post('optimize')
  @Roles('owner', 'admin', 'operations_manager')
  @ApiOperation({ summary: 'Run supply chain optimization' })
  @ApiResponse({ status: 201, description: 'Optimization completed' })
  async optimizeSupplyChain(
    @CurrentUser() user: User,
    @Body() dto: OptimizeSupplyChainDto,
  ) {
    return this.service.optimizeSupplyChain(user.organization_id, user.id, dto);
  }

  // ==================== DISRUPTION MANAGEMENT ====================

  @Post('disruptions/assess')
  @Roles('owner', 'admin', 'operations_manager', 'risk_manager')
  @ApiOperation({ summary: 'Assess supply chain disruption impact' })
  @ApiResponse({ status: 200, description: 'Disruption assessment completed' })
  async assessDisruption(
    @CurrentUser() user: User,
    @Body() dto: DisruptionAssessmentDto,
  ) {
    return this.service.assessDisruption(user.organization_id, user.id, dto);
  }

  // ==================== SNAPSHOTS ====================

  @Post('snapshots')
  @Roles('owner', 'admin', 'operations_manager')
  @ApiOperation({ summary: 'Create supply chain snapshot' })
  @ApiResponse({ status: 201, description: 'Snapshot created' })
  async createSnapshot(
    @CurrentUser() user: User,
    @Body() body: { snapshotType: 'state' | 'model' | 'hierarchy' | 'performance' },
  ) {
    return this.service.createSnapshot(user.organization_id, user.id, body.snapshotType);
  }

  // ==================== KPIs ====================

  @Get('kpis')
  @Roles('owner', 'admin', 'operations_manager', 'executive_viewer')
  @ApiOperation({ summary: 'Get supply chain KPIs' })
  @ApiResponse({ status: 200, description: 'KPIs collected' })
  async collectKPIs(@CurrentUser() user: User) {
    return this.service.collectKPIs(user.organization_id);
  }
}