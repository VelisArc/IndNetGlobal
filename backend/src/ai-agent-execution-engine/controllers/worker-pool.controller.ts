import {
  BadRequestException,
  Controller,
  Delete,
  Get,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Body,
  UseGuards,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { FindOptionsWhere, In, Repository } from 'typeorm';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../auth/decorators/roles.decorator';
import { OrgScopeGuard } from '../../guards/org-scope.guard';
import { OrganizationContext } from '../../iam/decorators/organization-context.decorator';
import { ResourcePool } from '../entities/resource-pool.entity';
import { WorkerNode, WorkerStatus } from '../entities/worker-node.entity';
import { WorkerPoolService } from '../services/worker-pool.service';

@ApiTags('AI Agent Worker Pools')
@ApiBearerAuth()
@Controller('api/v1/ai-execution-engine')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class WorkerPoolController {
  constructor(
    @InjectRepository(WorkerNode)
    private readonly workerRepository: Repository<WorkerNode>,
    @InjectRepository(ResourcePool)
    private readonly poolRepository: Repository<ResourcePool>,
    private readonly workerPoolService: WorkerPoolService,
  ) {}

  @Get('workers')
  @Roles('admin', 'owner', 'developer', 'operator', 'viewer')
  @ApiOperation({ summary: 'List worker nodes for the current organization' })
  async listWorkers(
    @OrganizationContext() organizationId: string,
    @Query('status') status?: string,
    @Query('region') region?: string,
    @Query('page') pageValue?: string,
    @Query('limit') limitValue?: string,
  ) {
    const where: FindOptionsWhere<WorkerNode> = { organization_id: organizationId };
    if (region?.trim()) where.region = region.trim();
    if (status?.trim()) {
      const statuses = status.split(',').map((item) => item.trim()).filter(Boolean);
      const allowed = new Set(Object.values(WorkerStatus));
      if (statuses.some((item) => !allowed.has(item as WorkerStatus))) {
        throw new BadRequestException('One or more worker statuses are invalid');
      }
      where.status = statuses.length > 1 ? In(statuses as WorkerStatus[]) : (statuses[0] as WorkerStatus);
    }

    const page = this.parsePositiveInteger(pageValue, 1, 1_000_000, 'page');
    const limit = this.parsePositiveInteger(limitValue, 20, 100, 'limit');
    const [data, total] = await this.workerRepository.findAndCount({
      where,
      order: { created_at: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });
    return { data, total, page, limit };
  }

  @Get('workers/stats')
  @Roles('admin', 'owner', 'developer', 'operator', 'viewer')
  @ApiOperation({ summary: 'Get organization-scoped worker pool statistics' })
  getWorkerStats(
    @OrganizationContext() organizationId: string,
    @Query('region') region?: string,
  ) {
    return this.workerPoolService.getPoolStats(organizationId, region?.trim() || undefined);
  }

  @Post('workers')
  @Roles('admin', 'owner', 'developer', 'operator')
  @ApiOperation({ summary: 'Register a worker in the current organization' })
  registerWorker(
    @OrganizationContext() organizationId: string,
    @Body()
    registration: {
      name?: string;
      region?: string;
      capabilities?: WorkerNode['capabilities'];
      network_info?: WorkerNode['network_info'];
    },
  ) {
    if (!registration || !registration.name?.trim() || !registration.region?.trim()) {
      throw new BadRequestException('Worker name and region are required');
    }
    return this.workerPoolService.registerWorker({
      ...registration,
      name: registration.name.trim(),
      region: registration.region.trim(),
      organization_id: organizationId,
    });
  }

  @Post('workers/:workerId/heartbeat')
  @Roles('admin', 'owner', 'developer', 'operator')
  @ApiOperation({ summary: 'Update worker heartbeat and utilization' })
  async updateHeartbeat(
    @OrganizationContext() organizationId: string,
    @Param('workerId', ParseUUIDPipe) workerId: string,
    @Body()
    body: {
      metrics?: Partial<WorkerNode['resource_utilization']>;
    },
  ) {
    const worker = await this.workerRepository.findOne({ where: { id: workerId, organization_id: organizationId } });
    if (!worker || worker.decommissioned_at || worker.status === WorkerStatus.SHUTTING_DOWN) {
      throw new NotFoundException('Active worker not found');
    }
    this.validateMetrics(body?.metrics);
    return this.workerPoolService.updateHeartbeat(workerId, organizationId, body?.metrics);
  }

  @Delete('workers/:workerId')
  @Roles('admin', 'owner', 'operator')
  @ApiOperation({ summary: 'Decommission a worker' })
  async unregisterWorker(
    @OrganizationContext() organizationId: string,
    @Param('workerId', ParseUUIDPipe) workerId: string,
  ) {
    const worker = await this.workerRepository.findOne({ where: { id: workerId, organization_id: organizationId } });
    if (!worker) throw new NotFoundException('Worker not found');
    await this.workerPoolService.unregisterWorker(workerId, organizationId);
    return { id: workerId, status: WorkerStatus.SHUTTING_DOWN };
  }

  @Get('pools')
  @Roles('admin', 'owner', 'developer', 'operator', 'viewer')
  @ApiOperation({ summary: 'List resource pools for the current organization' })
  async listPools(
    @OrganizationContext() organizationId: string,
    @Query('region') region?: string,
    @Query('pool_type') poolType?: string,
    @Query('is_active') activeValue?: string,
    @Query('page') pageValue?: string,
    @Query('limit') limitValue?: string,
  ) {
    const where: FindOptionsWhere<ResourcePool> = { organization_id: organizationId };
    if (region?.trim()) where.region = region.trim();
    if (poolType?.trim()) {
      if (!['managed', 'dedicated', 'shared'].includes(poolType)) {
        throw new BadRequestException('pool_type must be managed, dedicated, or shared');
      }
      where.pool_type = poolType as ResourcePool['pool_type'];
    }
    if (activeValue !== undefined) {
      if (!['true', 'false'].includes(activeValue.toLowerCase())) {
        throw new BadRequestException('is_active must be true or false');
      }
      where.is_active = activeValue.toLowerCase() === 'true';
    }

    const page = this.parsePositiveInteger(pageValue, 1, 1_000_000, 'page');
    const limit = this.parsePositiveInteger(limitValue, 20, 100, 'limit');
    const [data, total] = await this.poolRepository.findAndCount({
      where,
      order: { updated_at: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });
    return { data, total, page, limit };
  }

  @Get('pools/:poolId')
  @Roles('admin', 'owner', 'developer', 'operator', 'viewer')
  @ApiOperation({ summary: 'Get a resource pool scoped to the current organization' })
  async getPool(
    @OrganizationContext() organizationId: string,
    @Param('poolId', ParseUUIDPipe) poolId: string,
  ) {
    const pool = await this.poolRepository.findOne({ where: { id: poolId, organization_id: organizationId } });
    if (!pool) throw new NotFoundException('Resource pool not found');
    return pool;
  }

  private parsePositiveInteger(value: string | undefined, fallback: number, max: number, field: string): number {
    if (value === undefined || value === '') return fallback;
    const parsed = Number(value);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > max) {
      throw new BadRequestException(`${field} must be an integer between 1 and ${max}`);
    }
    return parsed;
  }

  private validateMetrics(metrics?: Partial<WorkerNode['resource_utilization']>): void {
    if (!metrics) return;
    const percentages = ['cpu_percent', 'memory_percent', 'storage_percent', 'gpu_utilization'] as const;
    for (const key of percentages) {
      const value = metrics[key];
      if (value !== undefined && (!Number.isFinite(value) || value < 0 || value > 100)) {
        throw new BadRequestException(`${key} must be between 0 and 100`);
      }
    }
    const counts = ['active_executions', 'pending_tasks'] as const;
    for (const key of counts) {
      const value = metrics[key];
      if (value !== undefined && (!Number.isInteger(value) || value < 0)) {
        throw new BadRequestException(`${key} must be a non-negative integer`);
      }
    }
  }
}
