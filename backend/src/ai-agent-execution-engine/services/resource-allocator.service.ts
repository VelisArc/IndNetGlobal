import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';

import { WorkerNode, WorkerStatus } from '../entities/worker-node.entity';
import { ResourcePool } from '../entities/resource-pool.entity';

@Injectable()
export class ResourceAllocatorService {
  private readonly logger = new Logger(ResourceAllocatorService.name);
  private readonly resourceWeights = {
    cpu: 0.3,
    memory: 0.3,
    storage: 0.2,
    max_concurrent: 0.2,
  };

  constructor(
    @InjectRepository(WorkerNode)
    private readonly workerNodeRepository: Repository<WorkerNode>,
    @InjectRepository(ResourcePool)
    private readonly resourcePoolRepository: Repository<ResourcePool>,
  ) {}

  /**
   * Allocate resources for an execution
   */
  async allocate(
    organizationId: string,
    requirements: {
      cpu_cores: number;
      memory_gb: number;
      storage_gb: number;
      max_concurrent_executions?: number;
    },
    region?: string,
  ): Promise<{
    worker_id: string;
    resources_allocated: {
      cpu_cores: number;
      memory_gb: number;
      storage_gb: number;
      gpu?: { type: string; memory_gb: number };
    };
    pool?: string;
  }> {
    // Find suitable worker
    const workers = await this.workerNodeRepository.find({
      where: {
        organization_id: organizationId,
        status: WorkerStatus.ONLINE,
        ...(region && { region }),
      },
    });

    if (workers.length === 0) {
      throw new BadRequestException('No available workers in the requested region');
    }

    // Find best worker that meets requirements
    let bestWorker: WorkerNode | null = null;
    let bestFitScore = Infinity;

    for (const worker of workers) {
      const availableCpu = worker.capabilities.cpu_cores - 
                          (worker.resource_utilization.active_executions * 0.5);
      const availableMemory = worker.capabilities.memory_gb - 
                             (worker.resource_utilization.active_executions * 1);

      if (availableCpu >= requirements.cpu_cores && 
          availableMemory >= requirements.memory_gb) {
        // Score based on remaining resources (lower is better)
        const score = availableCpu + availableMemory;
        if (score < bestFitScore) {
          bestFitScore = score;
          bestWorker = worker;
        }
      }
    }

    if (!bestWorker) {
      throw new BadRequestException('No worker can meet the resource requirements');
    }

    // Mark worker as busy
    bestWorker.status = WorkerStatus.BUSY;
    bestWorker.resource_utilization.active_executions = 
      (bestWorker.resource_utilization.active_executions || 0) + 1;
    await this.workerNodeRepository.save(bestWorker);

    return {
      worker_id: bestWorker.id,
      resources_allocated: {
        cpu_cores: bestWorker.capabilities.cpu_cores,
        memory_gb: bestWorker.capabilities.memory_gb,
        storage_gb: bestWorker.capabilities.storage_gb,
        gpu: bestWorker.capabilities.gpu,
      },
      pool: bestWorker.name,
    };
  }

  /**
   * Deallocate resources after execution
   */
  async deallocate(workerId: string): Promise<void> {
    const worker = await this.workerNodeRepository.findOne({ where: { id: workerId } });
    if (worker) {
      worker.resource_utilization.active_executions = 
        Math.max(0, (worker.resource_utilization.active_executions || 0) - 1);
      
      if (worker.resource_utilization.active_executions === 0) {
        worker.status = WorkerStatus.ONLINE;
      }
      
      await this.workerNodeRepository.save(worker);
    }
  }

  /**
   * Get resource pool for organization
   */
  async getResourcePool(
    organizationId: string,
    region: string,
  ): Promise<ResourcePool> {
    const pool = await this.resourcePoolRepository.findOne({
      where: { organization_id: organizationId, region },
    });

    if (!pool) {
      throw new NotFoundException('Resource pool not found');
    }

    return pool;
  }

  /**
   * Check if organization has sufficient quota
   */
  async checkQuota(
    organizationId: string,
    region: string,
    request: {
      cpu_cores: number;
      memory_gb: number;
      execution_cost_usd: number;
    },
  ): Promise<{ allowed: boolean; reason?: string }> {
    const pool = await this.getResourcePool(organizationId, region);

    // Check concurrent executions quota
    if (pool.quotas.max_concurrent_executions) {
      if (pool.current_concurrent_executions >= pool.quotas.max_concurrent_executions) {
        return { allowed: false, reason: 'Maximum concurrent executions quota reached' };
      }
    }

    // Check daily execution limit
    if (pool.quotas.daily_execution_limit && pool.daily_executions >= pool.quotas.daily_execution_limit) {
      return { allowed: false, reason: 'Daily execution limit reached' };
    }

    // Check daily cost limit
    if (pool.quotas.daily_cost_limit_usd && pool.daily_cost_usd + request.execution_cost_usd > pool.quotas.daily_cost_limit_usd) {
      return { allowed: false, reason: 'Daily cost limit would be exceeded' };
    }

    return { allowed: true };
  }

  /**
   * Create or update resource pool
   */
  async createOrUpdatePool(
    organizationId: string,
    region: string,
    config: {
      min_workers: number;
      max_workers: number;
      auto_scaling_enabled: boolean;
      quotas?: {
        max_concurrent_executions: number;
        daily_execution_limit: number;
        daily_cost_limit_usd: number;
      };
    },
  ): Promise<ResourcePool> {
    let pool = await this.resourcePoolRepository.findOne({
      where: { organization_id: organizationId, region },
    });

    if (!pool) {
      pool = this.resourcePoolRepository.create({
        name: `${organizationId}-${region}-pool`,
        organization_id: organizationId,
        region,
        pool_type: 'managed',
        config: {
          min_workers: config.min_workers || 1,
          max_workers: config.max_workers || 10,
          worker_types: ['execution'],
          idle_timeout_ms: 300000,
          scale_up_threshold: 0.7,
          scale_down_threshold: 0.3,
          auto_scaling_enabled: config.auto_scaling_enabled !== false,
          max_concurrent_per_worker: 2,
        },
        quotas: config.quotas,
        is_active: true,
      });
    } else {
      pool.config = {
        ...pool.config,
        min_workers: config.min_workers,
        max_workers: config.max_workers,
        auto_scaling_enabled: config.auto_scaling_enabled,
      };
      if (config.quotas) {
        pool.quotas = { ...pool.quotas, ...config.quotas };
      }
    }

    return await this.resourcePoolRepository.save(pool);
  }

  /**
   * Get cluster resource utilization
   */
  async getClusterUtilization(
    organizationId?: string,
    region?: string,
  ): Promise<{
    total_cpu_cores: number;
    allocated_cpu_cores: number;
    total_memory_gb: number;
    allocated_memory_gb: number;
    total_storage_gb: number;
    allocated_storage_gb: number;
    utilization_percent: number;
  }> {
    const where: any = {};
    if (organizationId) where.organization_id = organizationId;
    if (region) where.region = region;

    const workers = await this.workerNodeRepository.find(where);

    let totalCpu = 0;
    let allocatedCpu = 0;
    let totalMemory = 0;
    let allocatedMemory = 0;
    let totalStorage = 0;
    let allocatedStorage = 0;

    for (const worker of workers) {
      if (worker.status === WorkerStatus.ONLINE || worker.status === WorkerStatus.BUSY) {
        totalCpu += worker.capabilities.cpu_cores;
        totalMemory += worker.capabilities.memory_gb;
        totalStorage += worker.capabilities.storage_gb;

        const activeExecutions = worker.resource_utilization.active_executions || 0;
        allocatedCpu += activeExecutions * 0.5;
        allocatedMemory += activeExecutions * 1;
        allocatedStorage += activeExecutions * 0.1;
      }
    }

    const total = totalCpu + totalMemory + totalStorage;
    const allocated = allocatedCpu + allocatedMemory + allocatedStorage;

    return {
      total_cpu_cores: totalCpu,
      allocated_cpu_cores: allocatedCpu,
      total_memory_gb: totalMemory,
      allocated_memory_gb: allocatedMemory,
      total_storage_gb: totalStorage,
      allocated_storage_gb: allocatedStorage,
      utilization_percent: total > 0 ? (allocated / total) * 100 : 0,
    };
  }
}