import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, MoreThanOrEqual } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { Cron, CronExpression } from '@nestjs/schedule';

import {
  AiAgentExecution,
  ExecutionStatus,
  ExecutionTrigger,
} from '../entities/ai-agent-execution.entity';
import { ExecutionMetric } from '../entities/execution-metric.entity';
import { WorkerNode, WorkerStatus } from '../entities/worker-node.entity';
import { ExecutionLog } from '../entities/execution-log.entity';
import { TaskQueue } from '../entities/task-queue.entity';
import { ResourcePool } from '../entities/resource-pool.entity';

@Injectable()
export class MonitoringService {
  private readonly logger = new Logger(MonitoringService.name);

  constructor(
    @InjectRepository(AiAgentExecution)
    private readonly executionRepository: Repository<AiAgentExecution>,
    @InjectRepository(ExecutionMetric)
    private readonly metricRepository: Repository<ExecutionMetric>,
    @InjectRepository(WorkerNode)
    private readonly workerNodeRepository: Repository<WorkerNode>,
    @InjectRepository(ExecutionLog)
    private readonly logRepository: Repository<ExecutionLog>,
    @InjectRepository(TaskQueue)
    private readonly taskQueueRepository: Repository<TaskQueue>,
    @InjectRepository(ResourcePool)
    private readonly resourcePoolRepository: Repository<ResourcePool>,
    private readonly configService: ConfigService,
  ) {}

  /**
   * Get execution health status
   */
  async getExecutionHealth(executionId: string, organizationId: string): Promise<{
    status: 'healthy' | 'warning' | 'critical';
    metrics: {
      duration_seconds: number;
      memory_mb: number;
      cpu_time_ms: number;
      error_count: number;
    };
    logs: Array<{ level: string; message: string; timestamp: Date }>;
    alerts: string[];
  }> {
    const execution = await this.executionRepository.findOne({
      where: { id: executionId, organization_id: organizationId },
    });

    if (!execution) {
      throw new NotFoundException('Execution not found');
    }

    const alerts: string[] = [];
    const durationSeconds = execution.metrics?.duration || 0;
    const cpuTime = execution.metrics?.cpu_time_ms || 0;
    const memoryMb = execution.metrics?.memory_peak_mb || 0;

    // Check for alerts
    if (execution.error && execution.error.retryable === false) {
      alerts.push('Non-retryable error occurred');
    }

    if (durationSeconds > (this.configService.get<number>('EXECUTION_TIMEOUT', 300000) / 1000)) {
      alerts.push('Execution approaching timeout');
    }

    const logs = await this.logRepository
      .createQueryBuilder('log')
      .where('log.execution_id = :executionId', { executionId })
      .orderBy('log.timestamp', 'DESC')
      .limit(50)
      .getMany()
      .then(logs => logs.map(l => ({
        level: l.level,
        message: l.message,
        timestamp: l.timestamp || l.created_at,
      })));

    const errorCount = logs.filter(l => l.level === 'error').length;

    let healthStatus: 'healthy' | 'warning' | 'critical' = 'healthy';
    if (alerts.length > 2 || errorCount > 5) {
      healthStatus = 'critical';
    } else if (alerts.length > 0 || errorCount > 0) {
      healthStatus = 'warning';
    }

    return {
      status: healthStatus,
      metrics: {
        duration_seconds: durationSeconds / 1000,
        memory_mb: memoryMb,
        cpu_time_ms: cpuTime,
        error_count: errorCount,
      },
      logs,
      alerts,
    };
  }

  /**
   * Get system-wide metrics dashboard
   */
  async getSystemMetrics(organizationId?: string): Promise<{
    executions: {
      total: number;
      by_status: Record<string, number>;
      by_trigger: Record<string, number>;
      success_rate: number;
      avg_duration_seconds: number;
      throughput_per_hour: number;
    };
    resources: {
      workers: {
        total: number;
        online: number;
        busy: number;
        offline: number;
        avg_utilization: number;
      };
      pools: {
        total: number;
        active: number;
        regions: string[];
      };
    };
    infrastructure: {
      queues: {
        pending: number;
        processing: number;
        delayed: number;
      };
    };
  }> {
    const where: any = organizationId ? { organization_id: organizationId } : {};

    // Execution metrics
    const execCount = await this.executionRepository.count(where);
    const statusCounts = await this.executionRepository
      .createQueryBuilder('exec')
      .select('exec.status', 'status')
      .addSelect('COUNT(*)', 'count')
      .where(where)
      .groupBy('exec.status')
      .getRawMany();

    const triggerCounts = await this.executionRepository
      .createQueryBuilder('exec')
      .select('exec.trigger', 'trigger')
      .addSelect('COUNT(*)', 'count')
      .where(where)
      .groupBy('exec.trigger')
      .getRawMany();

    // Calculate success rate and average duration
    const [completed, failed] = await Promise.all([
      this.executionRepository.count({ ...where, status: ExecutionStatus.COMPLETED }),
      this.executionRepository.count({ ...where, status: ExecutionStatus.FAILED }),
    ]);

    const successRate = execCount > 0 ? completed / execCount : 0;

    // Average duration (last 24 hours)
    const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const recentExecutions = await this.executionRepository.find({
      where: {
        ...where,
        completed_at: MoreThanOrEqual(yesterday),
      },
    });

    const avgDuration = recentExecutions.length > 0
      ? recentExecutions.reduce((sum, e) => sum + (e.metrics?.duration || 0), 0) / recentExecutions.length
      : 0;

    // Resource metrics
    const [workers, pools] = await Promise.all([
      this.workerNodeRepository.count(where),
      this.resourcePoolRepository.count(where),
    ]);

    const onlineWorkers = await this.workerNodeRepository.count({
      ...where,
      status: WorkerStatus.ONLINE,
    });

    const busyWorkers = await this.workerNodeRepository.count({
      ...where,
      status: WorkerStatus.BUSY,
    });

    const offlineWorkers = await this.workerNodeRepository.count({
      ...where,
      status: WorkerStatus.OFFLINE,
    });

    // Calculate average utilization
    const allWorkers = await this.workerNodeRepository.find(where);
    const avgUtilization = allWorkers.reduce((sum, w) => {
      const total = w.capabilities.max_concurrent_executions || 1;
      const active = w.resource_utilization.active_executions || 0;
      return sum + (active / total);
    }, 0) / Math.max(allWorkers.length, 1);

    // Queue metrics
    const pendingTasks = await this.taskQueueRepository.count({
      where: { ...where, status: 'pending' },
    });

    const processingTasks = await this.taskQueueRepository.count({
      where: { ...where, status: 'processing' },
    });

    const delayedTasks = await this.taskQueueRepository.count({
      where: { ...where, status: 'delayed' },
    });

    // Get unique regions
    const poolsWithRegion = await this.resourcePoolRepository.find(where);
    const regions = [...new Set(poolsWithRegion.map(p => p.region))];

    const activePools = poolsWithRegion.filter(p => p.is_active).length;

    return {
      executions: {
        total: execCount,
        by_status: {
          pending: await this.executionRepository.count({ ...where, status: ExecutionStatus.PENDING }),
          queued: await this.executionRepository.count({ ...where, status: ExecutionStatus.QUEUED }),
          running: await this.executionRepository.count({ ...where, status: ExecutionStatus.RUNNING }),
          completed: completed,
          failed: failed,
          cancelled: await this.executionRepository.count({ ...where, status: ExecutionStatus.CANCELLED }),
        },
        by_trigger: {
          manual: await this.executionRepository.count({ ...where, trigger: ExecutionTrigger.MANUAL }),
          scheduled: await this.executionRepository.count({ ...where, trigger: ExecutionTrigger.SCHEDULED }),
          webhook: await this.executionRepository.count({ ...where, trigger: ExecutionTrigger.WEBHOOK }),
          api: await this.executionRepository.count({ ...where, trigger: ExecutionTrigger.API }),
        },
        success_rate: successRate,
        avg_duration_seconds: avgDuration / 1000,
        throughput_per_hour: Math.round(execCount / 24),
      },
      resources: {
        workers: {
          total: workers,
          online: onlineWorkers,
          busy: busyWorkers,
          offline: offlineWorkers,
          avg_utilization: avgUtilization,
        },
        pools: {
          total: poolsWithRegion.length,
          active: activePools,
          regions,
        },
      },
      infrastructure: {
        queues: {
          pending: pendingTasks,
          processing: processingTasks,
          delayed: delayedTasks,
        },
      },
    };
  }

  /**
   * Get detailed metrics for an execution
   */
  async getDetailedMetrics(
    executionId: string,
    organizationId: string,
    options?: {
      startTime?: Date;
      endTime?: Date;
      interval?: '1m' | '5m' | '1h' | '1d';
    },
  ): Promise<{
    timeline: Array<{
      timestamp: Date;
      cpu_percent: number;
      memory_mb: number;
      duration_seconds: number;
      tokens_processed?: number;
    }>;
    summary: {
      total_tokens: number;
      total_cost_usd: number;
      total_duration_seconds: number;
      error_count: number;
    };
  }> {
    const execution = await this.executionRepository.findOne({
      where: { id: executionId, organization_id: organizationId },
    });

    if (!execution) {
      throw new NotFoundException('Execution not found');
    }

    const startTime = options?.startTime || execution.created_at;
    const endTime = options?.endTime || execution.completed_at || new Date();

    const metrics = await this.metricRepository
      .createQueryBuilder('metric')
      .where('metric.execution_id = :executionId', { executionId })
      .andWhere('metric.created_at BETWEEN :start AND :end', { start: startTime, end: endTime })
      .getMany();

    const timeline = metrics.map(m => ({
      timestamp: m.created_at,
      cpu_percent: m.value, // Simplified - would need proper mapping
      memory_mb: m.value,
      duration_seconds: m.metric_type === 'execution_duration' ? m.value / 1000 : 0,
      tokens_processed: m.metric_type === 'tokens_processed' ? m.value : undefined,
    }));

    const summary = {
      total_tokens: execution.metrics?.tokens_processed?.total_tokens || 0,
      total_cost_usd: execution.metrics?.cost_usd || 0,
      total_duration_seconds: execution.metrics?.duration || 0,
      error_count: execution.error ? 1 : 0,
    };

    return { timeline, summary };
  }

  /**
   * Check for anomalies in execution patterns
   */
  async detectAnomalies(organizationId: string): Promise<{
    anomalies: Array<{
      type: 'high_error_rate' | 'slow_executions' | 'resource_starvation' | 'worker_degradation';
      severity: 'low' | 'medium' | 'high' | 'critical';
      description: string;
      affected_executions: string[];
      recommendation: string;
    }>;
  }> {
    const anomalies: Array<{
      type: 'high_error_rate' | 'slow_executions' | 'resource_starvation' | 'worker_degradation';
      severity: 'low' | 'medium' | 'high' | 'critical';
      description: string;
      affected_executions: string[];
      recommendation: string;
    }> = [];

    // Check error rate
    const lastHour = new Date(Date.now() - 60 * 60 * 1000);
    const [totalRecent, failedRecent] = await Promise.all([
      this.executionRepository.count({
        where: { organization_id: organizationId, created_at: MoreThanOrEqual(lastHour) },
      }),
      this.executionRepository.count({
        where: { organization_id: organizationId, status: ExecutionStatus.FAILED, created_at: MoreThanOrEqual(lastHour) },
      }),
    ]);

    if (totalRecent > 10 && failedRecent / totalRecent > 0.1) {
      anomalies.push({
        type: 'high_error_rate',
        severity: 'high',
        description: `Error rate is ${Math.round((failedRecent / totalRecent) * 100)}% (${failedRecent}/${totalRecent}) in the last hour`,
        affected_executions: [],
        recommendation: 'Check execution logs and agent code for common issues',
      });
    }

    // Check worker utilization
    const workers = await this.workerNodeRepository.find({ where: { organization_id: organizationId } });
    const highUtilWorkers = workers.filter(w => w.resource_utilization.cpu_percent > 90);
    if (highUtilWorkers.length > 0) {
      anomalies.push({
        type: 'resource_starvation',
        severity: 'medium',
        description: `${highUtilWorkers.length} workers have CPU utilization above 90%`,
        affected_executions: [],
        recommendation: 'Consider scaling up worker pool or optimizing agent performance',
      });
    }

    // Check offline workers
    const offlineWorkers = workers.filter(w => w.status === WorkerStatus.OFFLINE);
    if (offlineWorkers.length > 0) {
      anomalies.push({
        type: 'worker_degradation',
        severity: 'high',
        description: `${offlineWorkers.length} workers are offline`,
        affected_executions: [],
        recommendation: 'Check worker health and restart offline workers',
      });
    }

    return { anomalies };
  }

  /**
   * Generate health report
   */
  async generateHealthReport(organizationId: string): Promise<{
    timestamp: Date;
    overall_health: 'healthy' | 'degraded' | 'critical';
    status: {
      executions: 'healthy' | 'degraded' | 'critical';
      workers: 'healthy' | 'degraded' | 'critical';
      queues: 'healthy' | 'degraded' | 'critical';
    };
    metrics: any;
    issues: string[];
  }> {
    const metrics = await this.getSystemMetrics(organizationId);
    const anomalies = await this.detectAnomalies(organizationId);

    const issues: string[] = [];

    // Determine overall health
    let overallHealth: 'healthy' | 'degraded' | 'critical' = 'healthy';

    const execHealth: 'healthy' | 'degraded' | 'critical' =
      metrics.executions.success_rate > 0.95 ? 'healthy' :
      metrics.executions.success_rate > 0.8 ? 'degraded' : 'critical';
    if (execHealth === 'critical') overallHealth = 'critical';
    else if (execHealth === 'degraded' && (overallHealth as string) !== 'critical') overallHealth = 'degraded';

    const workerHealth: 'healthy' | 'degraded' | 'critical' =
      metrics.resources.workers.avg_utilization < 0.8 ? 'healthy' :
      metrics.resources.workers.avg_utilization < 0.95 ? 'degraded' : 'critical';
    if (workerHealth === 'critical') overallHealth = 'critical';
    else if (workerHealth === 'degraded' && (overallHealth as string) !== 'critical') overallHealth = 'degraded';

    const queueHealth: 'healthy' | 'degraded' | 'critical' =
      metrics.infrastructure.queues.pending < 1000 ? 'healthy' :
      metrics.infrastructure.queues.pending < 5000 ? 'degraded' : 'critical';
    if (queueHealth === 'critical') overallHealth = 'critical';
    else if (queueHealth === 'degraded' && (overallHealth as string) !== 'critical') overallHealth = 'degraded';

    // Collect issues from anomalies
    if (metrics.executions.success_rate < 0.9) {
      issues.push(`Low success rate: ${(metrics.executions.success_rate * 100).toFixed(1)}%`);
    }
    if (metrics.resources.workers.offline > 0) {
      issues.push(`${metrics.resources.workers.offline} workers offline`);
    }
    if (metrics.infrastructure.queues.pending > 1000) {
      issues.push(`High queue backlog: ${metrics.infrastructure.queues.pending} pending`);
    }

    return {
      timestamp: new Date(),
      overall_health: overallHealth,
      status: {
        executions: execHealth,
        workers: workerHealth,
        queues: queueHealth,
      },
      metrics,
      issues,
    };
  }

  /**
   * Set up alerting rules
   */
  @Cron(CronExpression.EVERY_5_MINUTES)
  async checkAlerts(organizationId: string): Promise<void> {
    const report = await this.generateHealthReport(organizationId);

    if (report.overall_health !== 'healthy') {
      // Emit alert event
      this.emitAlert(report);
      
      // Log critical issues
      if (report.overall_health === 'critical') {
        this.logger.error(`CRITICAL: System health degraded for organization ${organizationId}`, JSON.stringify(report));
      }
    }
  }

  private emitAlert(report: any): void {
    // In a real implementation, this would send to monitoring system
    // like Prometheus, Datadog, PagerDuty, etc.
  }
}