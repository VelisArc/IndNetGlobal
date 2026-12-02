import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, IsNull } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { v4 as uuidv4 } from 'uuid';

import { WorkerNode, WorkerStatus } from '../entities/worker-node.entity';
import { ResourcePool } from '../entities/resource-pool.entity';

@Injectable()
export class WorkerPoolService {
  private readonly logger = new Logger(WorkerPoolService.name);
  private readonly regionWorkers: Map<string, WorkerNode[]> = new Map();
  private readonly busyWorkers: Set<string> = new Set();

  constructor(
    @InjectRepository(WorkerNode)
    private readonly workerNodeRepository: Repository<WorkerNode>,
    @InjectRepository(ResourcePool)
    private readonly resourcePoolRepository: Repository<ResourcePool>,
    private readonly configService: ConfigService,
  ) {}

  /**
   * Acquire a worker for an organization
   */
  async acquireWorker(organizationId: string): Promise<WorkerNode | null> {
    // Mark all workers as available first
    await this.updateWorkerPoolStatus(organizationId);

    // Find available workers
    const workers = await this.workerNodeRepository.find({
      where: [
        { status: WorkerStatus.ONLINE, organization_id: organizationId },
        { status: WorkerStatus.ONLINE, organization_id: IsNull() },
      ],
    });

    if (workers.length === 0) {
      this.logger.warn('No online workers available');
      return null;
    }

    // Find the best worker (least busy, compatible capabilities)
    let bestWorker: WorkerNode | null = null;
    let bestScore = Infinity;

    for (const worker of workers) {
      if (this.busyWorkers.has(worker.id)) {
        continue;
      }

      // Simple scoring: prefer workers with lower utilization
      const utilizationScore = worker.resource_utilization.active_executions / 
                               (worker.capabilities.max_concurrent_executions || 1);

      if (utilizationScore < bestScore) {
        bestScore = utilizationScore;
        bestWorker = worker;
      }
    }

    if (bestWorker) {
      // Mark as busy
      this.busyWorkers.add(bestWorker.id);
      bestWorker.resource_utilization.active_executions = 
        (bestWorker.resource_utilization.active_executions || 0) + 1;
      await this.workerNodeRepository.save(bestWorker);
    }

    return bestWorker;
  }

  /**
   * Release a worker back to the pool
   */
  async releaseWorker(workerId: string, organizationId: string): Promise<void> {
    const worker = await this.workerNodeRepository.findOne({
      where: [
        { id: workerId, organization_id: organizationId },
        { id: workerId, organization_id: IsNull() },
      ],
    });
    if (worker) {
      this.busyWorkers.delete(workerId);
      worker.resource_utilization.active_executions = 
        Math.max(0, (worker.resource_utilization.active_executions || 0) - 1);
      await this.workerNodeRepository.save(worker);
    }
  }

  /**
   * Scale worker pool based on demand
   */
  async scalePool(organizationId: string, region: string): Promise<void> {
    const pool = await this.resourcePoolRepository.findOne({
      where: { organization_id: organizationId, region },
    });

    if (!pool) {
      throw new NotFoundException('Resource pool not found');
    }

    const availableWorkers = await this.workerNodeRepository.count({
      where: {
        organization_id: organizationId,
        region,
        status: WorkerStatus.ONLINE,
      },
    });

    const busyWorkers = await this.workerNodeRepository.count({
      where: {
        organization_id: organizationId,
        region,
        status: WorkerStatus.BUSY,
      },
    });

    const utilization = availableWorkers > 0 ? busyWorkers / availableWorkers : 0;

    // Scale up if utilization is high
    if (utilization > pool.config.scale_up_threshold && availableWorkers < pool.config.max_workers) {
      const newWorkerCount = Math.min(
        pool.config.max_workers,
        Math.ceil(availableWorkers * 1.5),
      );

      await this.provisionWorkers(organizationId, region, newWorkerCount - availableWorkers);
      this.logger.log(`Scaled up worker pool for ${organizationId} in ${region}`);
    }

    // Scale down if utilization is low
    if (utilization < pool.config.scale_down_threshold && availableWorkers > pool.config.min_workers) {
      const workerCount = Math.max(
        pool.config.min_workers,
        Math.floor(availableWorkers * 0.8),
      );

      await this.deprovisionWorkers(organizationId, region, availableWorkers - workerCount);
      this.logger.log(`Scaled down worker pool for ${organizationId} in ${region}`);
    }
  }

  /**
   * Provision new workers
   */
  private async provisionWorkers(
    organizationId: string,
    region: string,
    count: number,
  ): Promise<WorkerNode[]> {
    const workers: WorkerNode[] = [];

    for (let i = 0; i < count; i++) {
      const worker = this.workerNodeRepository.create({
        name: `worker-${organizationId}-${region}-${uuidv4().slice(0, 8)}`,
        region,
        status: WorkerStatus.ONLINE,
        worker_type: 'execution',
        organization_id: organizationId,
        capabilities: {
          cpu_cores: 2,
          memory_gb: 4,
          storage_gb: 50,
          max_concurrent_executions: 2,
          supported_languages: ['javascript', 'python', 'wasm'],
          runtime_versions: { node: '18', python: '3.11' },
        },
        resource_utilization: {
          cpu_percent: 0,
          memory_percent: 0,
          storage_percent: 0,
          active_executions: 0,
          pending_tasks: 0,
        },
        network_info: {
          protocol: 'http',
          port: 3001,
        },
        labels: {
          provisioned_by: 'auto-scaling',
          environment: 'production',
        },
        deployed_at: new Date(),
      });

      const savedWorker = await this.workerNodeRepository.save(worker);
      workers.push(savedWorker);
    }

    return workers;
  }

  /**
   * Deprovision workers
   */
  private async deprovisionWorkers(
    organizationId: string,
    region: string,
    count: number,
  ): Promise<void> {
    const workers = await this.workerNodeRepository.find({
      where: {
        organization_id: organizationId,
        region,
        status: In([WorkerStatus.ONLINE, WorkerStatus.IDLE]),
      },
    });

    // Sort by least recently used (prioritize keeping newer workers)
    const sortedWorkers = [...workers].sort((a, b) => 
      (b.created_at?.getTime() || 0) - (a.created_at?.getTime() || 0)
    );

    const toDeprovision = sortedWorkers.slice(0, count);
    const workerIds = toDeprovision.map(w => w.id);

    await this.workerNodeRepository.update(workerIds, {
      status: WorkerStatus.SHUTTING_DOWN,
      decommissioned_at: new Date(),
    });

    // Wait a bit then delete
    setTimeout(async () => {
      await this.workerNodeRepository.softDelete(workerIds);
    }, 30000);
  }

  /**
   * Update worker pool status based on last heartbeat
   */
  private async updateWorkerPoolStatus(organizationId: string): Promise<void> {
    const now = new Date();
    const workers = await this.workerNodeRepository.find({
      where: [
        { organization_id: organizationId },
        { organization_id: IsNull() },
      ],
    });

    for (const worker of workers) {
      if (worker.status === WorkerStatus.ONLINE) {
        const lastHeartbeat = worker.last_heartbeat || worker.created_at || new Date(0);
        const heartbeatAge = now.getTime() - lastHeartbeat.getTime();

        if (heartbeatAge > 60000) { // 1 minute
          if (this.busyWorkers.has(worker.id)) {
            this.busyWorkers.delete(worker.id);
          }
          
          worker.status = WorkerStatus.OFFLINE;
          worker.resource_utilization = {
            cpu_percent: 0,
            memory_percent: 0,
            storage_percent: 0,
            active_executions: 0,
            pending_tasks: 0,
          };
          await this.workerNodeRepository.save(worker);
        }
      }
    }
  }

  /**
   * Heartbeat from worker
   */
  async updateHeartbeat(
    workerId: string,
    organizationId: string,
    metrics?: {
      cpu_percent?: number;
      memory_percent?: number;
      storage_percent?: number;
      active_executions?: number;
      pending_tasks?: number;
    },
  ): Promise<WorkerNode> {
    const worker = await this.workerNodeRepository.findOne({
      where: { id: workerId, organization_id: organizationId },
    });
    if (!worker) {
      throw new NotFoundException('Worker not found');
    }

    worker.last_heartbeat = new Date();
    worker.status = WorkerStatus.ONLINE;

    if (metrics) {
      worker.resource_utilization = {
        ...worker.resource_utilization,
        ...metrics,
      };
    }

    return await this.workerNodeRepository.save(worker);
  }

  /**
   * Get worker pool statistics
   */
  async getPoolStats(organizationId?: string, region?: string): Promise<{
    total: number;
    online: number;
    offline: number;
    busy: number;
    utilization: number;
    byRegion: Record<string, { total: number; online: number; busy: number }>;
  }> {
    const where: any = {};
    if (organizationId) where.organization_id = organizationId;
    if (region) where.region = region;

    const workers = await this.workerNodeRepository.find(where);

    const online = workers.filter(w => w.status === WorkerStatus.ONLINE).length;
    const offline = workers.filter(w => w.status === WorkerStatus.OFFLINE).length;
    const busy = workers.filter(w => w.status === WorkerStatus.BUSY).length;

    const byRegion: Record<string, { total: number; online: number; busy: number }> = {};
    for (const worker of workers) {
      if (!byRegion[worker.region]) {
        byRegion[worker.region] = { total: 0, online: 0, busy: 0 };
      }
      byRegion[worker.region].total++;
      if (worker.status === WorkerStatus.ONLINE) byRegion[worker.region].online++;
      if (worker.status === WorkerStatus.BUSY) byRegion[worker.region].busy++;
    }

    return {
      total: workers.length,
      online,
      offline,
      busy,
      utilization: online > 0 ? busy / online : 0,
      byRegion,
    };
  }

  /**
   * Register a new worker
   */
  async registerWorker(
    registration: {
      name: string;
      region: string;
      organization_id?: string;
      capabilities?: {
        cpu_cores: number;
        memory_gb: number;
        gpu?: { type: string; memory_gb: number };
        storage_gb: number;
        max_concurrent_executions: number;
        supported_languages: string[];
        runtime_versions: Record<string, string>;
      };
      network_info?: {
        ip_address?: string;
        public_ip?: string;
        port?: number;
        protocol?: string;
      };
    },
  ): Promise<WorkerNode> {
    const worker = this.workerNodeRepository.create({
      name: registration.name,
      region: registration.region,
      status: WorkerStatus.ONLINE,
      worker_type: 'execution',
      organization_id: registration.organization_id,
      capabilities: registration.capabilities || {
        cpu_cores: 2,
        memory_gb: 4,
        storage_gb: 50,
        max_concurrent_executions: 2,
        supported_languages: ['javascript', 'python', 'wasm'],
        runtime_versions: { node: '18', python: '3.11' },
      },
      resource_utilization: {
        cpu_percent: 0,
        memory_percent: 0,
        storage_percent: 0,
        active_executions: 0,
        pending_tasks: 0,
      },
      network_info: registration.network_info || {
        protocol: 'http',
        port: 3001,
      },
      labels: {
        provisioned_by: 'manual',
        registered_at: new Date().toISOString(),
      },
      deployed_at: new Date(),
    });

    return await this.workerNodeRepository.save(worker);
  }

  /**
   * Unregister/decommission a worker
   */
  async unregisterWorker(workerId: string, organizationId: string): Promise<void> {
    const worker = await this.workerNodeRepository.findOne({
      where: { id: workerId, organization_id: organizationId },
    });
    if (!worker) {
      throw new NotFoundException('Worker not found');
    }

    if (this.busyWorkers.has(workerId)) {
      this.busyWorkers.delete(workerId);
    }

    worker.status = WorkerStatus.SHUTTING_DOWN;
    worker.decommissioned_at = new Date();
    await this.workerNodeRepository.save(worker);
  }
}
