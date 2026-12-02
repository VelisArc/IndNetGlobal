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
import { WorkerNode } from '../entities/worker-node.entity';

export interface ExecutionSummary {
  total_executions: number;
  completed: number;
  failed: number;
  cancelled: number;
  running: number;
  success_rate: number;
  avg_duration_seconds: number;
  total_cost_usd: number;
  by_trigger: Record<string, number>;
  by_status: Record<string, number>;
}

export interface CostAnalysis {
  total_cost_usd: number;
  avg_cost_per_execution: number;
  cost_by_status: Record<string, number>;
  cost_by_trigger: Record<string, number>;
  daily_costs: Array<{ date: string; cost: number }>;
}

export interface PerformanceInsights {
  avg_cpu_time_ms: number;
  avg_memory_mb: number;
  avg_network_in_bytes: number;
  avg_network_out_bytes: number;
  total_computes: number;
  efficiency_score: number; // 0-100
}

@Injectable()
export class ExecutionAnalyticsService {
  private readonly logger = new Logger(ExecutionAnalyticsService.name);

  constructor(
    @InjectRepository(AiAgentExecution)
    private readonly executionRepository: Repository<AiAgentExecution>,
    @InjectRepository(ExecutionMetric)
    private readonly metricRepository: Repository<ExecutionMetric>,
    @InjectRepository(WorkerNode)
    private readonly workerNodeRepository: Repository<WorkerNode>,
    private readonly configService: ConfigService,
  ) {}

  /**
   * Get execution summary for an organization
   */
  async getExecutionSummary(
    organizationId: string,
    periodDays: number = 30,
  ): Promise<ExecutionSummary> {
    const startDate = new Date(Date.now() - periodDays * 24 * 60 * 60 * 1000);

    const query = this.executionRepository.createQueryBuilder('execution')
      .where('execution.organization_id = :organizationId', { organizationId })
      .andWhere('execution.created_at >= :startDate', { startDate });

    const executions = await query.getMany();

    const byTrigger: Record<string, number> = {};
    const byStatus: Record<string, number> = {};

    let completed = 0;
    let failed = 0;
    let cancelled = 0;
    let running = 0;
    let totalDuration = 0;
    let totalCost = 0;

    for (const exec of executions) {
      // Count by trigger
      const trigger = exec.trigger || 'manual';
      byTrigger[trigger] = (byTrigger[trigger] || 0) + 1;

      // Count by status
      byStatus[exec.status] = (byStatus[exec.status] || 0) + 1;

      switch (exec.status) {
        case ExecutionStatus.COMPLETED:
          completed++;
          totalDuration += exec.metrics?.duration || 0;
          totalCost += exec.metrics?.cost_usd || 0;
          break;
        case ExecutionStatus.FAILED:
          failed++;
          totalCost += exec.metrics?.cost_usd || 0;
          break;
        case ExecutionStatus.CANCELLED:
          cancelled++;
          break;
        case ExecutionStatus.RUNNING:
          running++;
          break;
      }
    }

    const total = executions.length;
    const successRate = total > 0 ? completed / total : 0;

    return {
      total_executions: total,
      completed,
      failed,
      cancelled,
      running,
      success_rate: successRate,
      avg_duration_seconds: completed > 0 ? totalDuration / completed / 1000 : 0,
      total_cost_usd: totalCost,
      by_trigger: byTrigger,
      by_status: byStatus,
    };
  }

  /**
   * Get cost analysis for an organization
   */
  async getCostAnalysis(
    organizationId: string,
    periodDays: number = 30,
  ): Promise<CostAnalysis> {
    const startDate = new Date(Date.now() - periodDays * 24 * 60 * 60 * 1000);

    const executions = await this.executionRepository
      .createQueryBuilder('execution')
      .where('execution.organization_id = :organizationId', { organizationId })
      .andWhere('execution.created_at >= :startDate', { startDate })
      .getMany();

    let totalCost = 0;
    const costByStatus: Record<string, number> = {};
    const costByTrigger: Record<string, number> = {};
    const dailyCosts = new Map<string, number>();

    for (const exec of executions) {
      const cost = exec.metrics?.cost_usd || 0;
      totalCost += cost;

      // Cost by status
      costByStatus[exec.status] = (costByStatus[exec.status] || 0) + cost;

      // Cost by trigger
      const trigger = exec.trigger || 'manual';
      costByTrigger[trigger] = (costByTrigger[trigger] || 0) + cost;

      // Daily cost
      const date = exec.created_at.toISOString().split('T')[0];
      dailyCosts.set(date, (dailyCosts.get(date) || 0) + cost);
    }

    const sortedDates = Array.from(dailyCosts.keys()).sort();
    const dailyCostArray = sortedDates.map(date => ({
      date,
      cost: dailyCosts.get(date) || 0,
    }));

    const avgCostPerExecution = executions.length > 0 ? totalCost / executions.length : 0;

    return {
      total_cost_usd: totalCost,
      avg_cost_per_execution: avgCostPerExecution,
      cost_by_status: costByStatus,
      cost_by_trigger: costByTrigger,
      daily_costs: dailyCostArray,
    };
  }

  /**
   * Get performance insights
   */
  async getPerformanceInsights(
    organizationId: string,
    periodDays: number = 30,
  ): Promise<PerformanceInsights> {
    const startDate = new Date(Date.now() - periodDays * 24 * 60 * 60 * 1000);

    const executions = await this.executionRepository
      .createQueryBuilder('execution')
      .where('execution.organization_id = :organizationId', { organizationId })
      .andWhere('execution.created_at >= :startDate', { startDate })
      .getMany();

    let totalCpuTime = 0;
    let totalMemory = 0;
    let totalNetworkIn = 0;
    let totalNetworkOut = 0;
    let totalComputes = 0;

    for (const exec of executions) {
      const metrics = exec.metrics;
      if (metrics) {
        totalCpuTime += metrics.cpu_time_ms || 0;
        totalMemory += metrics.memory_peak_mb || 0;
        totalNetworkIn += metrics.network_in_bytes || 0;
        totalNetworkOut += metrics.network_out_bytes || 0;
        totalComputes++;
      }
    }

    // Calculate efficiency score based on various factors
    const avgCpuTime = totalComputes > 0 ? totalCpuTime / totalComputes : 0;
    const avgMemory = totalComputes > 0 ? totalMemory / totalComputes : 0;
    const avgNetworkIn = totalComputes > 0 ? totalNetworkIn / totalComputes : 0;
    const avgNetworkOut = totalComputes > 0 ? totalNetworkOut / totalComputes : 0;

    // Efficiency is based on how well resources are utilized
    // Lower is better for CPU/memory, but some network is expected
    let efficiencyScore = 100;
    efficiencyScore -= Math.min(avgCpuTime / 100, 30); // Penalize high CPU
    efficiencyScore -= Math.min(avgMemory / 100, 20); // Penalize high memory
    efficiencyScore = Math.max(0, Math.min(100, efficiencyScore));

    return {
      avg_cpu_time_ms: avgCpuTime,
      avg_memory_mb: avgMemory,
      avg_network_in_bytes: avgNetworkIn,
      avg_network_out_bytes: avgNetworkOut,
      total_computes: totalComputes,
      efficiency_score: efficiencyScore,
    };
  }

  /**
   * Get top executions by various metrics
   */
  async getTopExecutions(
    organizationId: string,
    metric: 'duration' | 'cost' | 'error_count' = 'duration',
    limit: number = 10,
    periodDays: number = 30,
  ): Promise<AiAgentExecution[]> {
    const startDate = new Date(Date.now() - periodDays * 24 * 60 * 60 * 1000);

    const executions = await this.executionRepository
      .createQueryBuilder('execution')
      .where('execution.organization_id = :organizationId', { organizationId })
      .andWhere('execution.created_at >= :startDate', { startDate })
      .orderBy(`execution.metrics->'duration'`, 'DESC')
      .limit(limit)
      .getMany();

    return executions;
  }

  /**
   * Get execution volume trend
   */
  async getExecutionTrend(
    organizationId: string,
    periodDays: number = 30,
  ): Promise<Array<{ date: string; count: number; completed: number; failed: number }>> {
    const startDate = new Date(Date.now() - periodDays * 24 * 60 * 60 * 1000);

    const executions = await this.executionRepository
      .createQueryBuilder('execution')
      .where('execution.organization_id = :organizationId', { organizationId })
      .andWhere('execution.created_at >= :startDate', { startDate })
      .getMany();

    const dailyStats = new Map<string, { count: number; completed: number; failed: number }>();

    for (const exec of executions) {
      const date = exec.created_at.toISOString().split('T')[0];
      const stats = dailyStats.get(date) || { count: 0, completed: 0, failed: 0 };
      stats.count++;
      if (exec.status === ExecutionStatus.COMPLETED) {
        stats.completed++;
      } else if (exec.status === ExecutionStatus.FAILED) {
        stats.failed++;
      }
      dailyStats.set(date, stats);
    }

    const result: Array<{ date: string; count: number; completed: number; failed: number }> = [];
    const sortedDates = Array.from(dailyStats.keys()).sort();

    for (const date of sortedDates) {
      const stats = dailyStats.get(date)!;
      result.push({ date, ...stats });
    }

    return result;
  }

  /**
   * Get resource utilization statistics
   */
  async getResourceUtilization(
    organizationId: string,
  ): Promise<{
    total_workers: number;
    online_workers: number;
    avg_cpu_utilization: number;
    avg_memory_utilization: number;
    worker_types: Record<string, number>;
  }> {
    const workers = await this.workerNodeRepository.find({
      where: { organization_id: organizationId },
    });

    let totalCpu = 0;
    let totalMemory = 0;
    let onlineWorkers = 0;

    for (const worker of workers) {
      totalCpu += worker.resource_utilization.cpu_percent || 0;
      totalMemory += worker.resource_utilization.memory_percent || 0;
      if (worker.status === 'online') {
        onlineWorkers++;
      }
    }

    const avgCpu = workers.length > 0 ? totalCpu / workers.length : 0;
    const avgMemory = workers.length > 0 ? totalMemory / workers.length : 0;

    const workerTypes: Record<string, number> = {};
    for (const worker of workers) {
      const type = worker.worker_type || 'unknown';
      workerTypes[type] = (workerTypes[type] || 0) + 1;
    }

    return {
      total_workers: workers.length,
      online_workers: onlineWorkers,
      avg_cpu_utilization: avgCpu,
      avg_memory_utilization: avgMemory,
      worker_types: workerTypes,
    };
  }

  /**
   * Generate insights report
   */
  async generateInsights(
    organizationId: string,
    periodDays: number = 30,
  ): Promise<{
    summary: ExecutionSummary;
    cost: CostAnalysis;
    performance: PerformanceInsights;
    recommendations: string[];
  }> {
    const summary = await this.getExecutionSummary(organizationId, periodDays);
    const cost = await this.getCostAnalysis(organizationId, periodDays);
    const performance = await this.getPerformanceInsights(organizationId, periodDays);

    const recommendations: string[] = [];

    // Cost recommendations
    if (cost.total_cost_usd > 1000) {
      recommendations.push('High execution costs detected. Consider optimizing agent code or using cheaper compute instances.');
    }

    // Success rate recommendations
    if (summary.success_rate < 0.9) {
      recommendations.push(`Low success rate (${Math.round(summary.success_rate * 100)}%). Review error logs and fix common failure patterns.`);
    }

    // Performance recommendations
    if (performance.avg_cpu_time_ms > 5000) {
      recommendations.push('High average CPU time detected. Consider profiling agent code for optimization opportunities.');
    }

    // Resource utilization recommendations
    if (performance.efficiency_score < 70) {
      recommendations.push('Low efficiency score. Review resource allocation and consider right-sizing worker pools.');
    }

    // Queue backlog recommendations
    if (summary.running > 50) {
      recommendations.push('High concurrent running executions. Consider scaling worker pool.');
    }

    if (recommendations.length === 0) {
      recommendations.push('All metrics are within acceptable ranges. Continue monitoring.');
    }

    return {
      summary,
      cost,
      performance,
      recommendations,
    };
  }

  async getExecutionMetrics(
    executionId: string,
    organizationId: string,
    metricTypes?: string[],
  ): Promise<ExecutionMetric[]> {
    const execution = await this.executionRepository.findOne({
      where: { id: executionId, organization_id: organizationId },
    });
    if (!execution) {
      throw new NotFoundException(`Execution ${executionId} not found`);
    }
    const qb = this.metricRepository
      .createQueryBuilder('metric')
      .where('metric.execution_id = :executionId', { executionId });
    if (metricTypes && metricTypes.length > 0) {
      qb.andWhere('metric.metric_type IN (:...metricTypes)', { metricTypes });
    }
    return qb.orderBy('metric.created_at', 'ASC').getMany();
  }

  async getMetricsTrends(
    organizationId: string,
    period: 'hourly' | 'daily' | 'weekly' | 'monthly' = 'daily',
    days: number = 7,
  ) {
    const trend = await this.getExecutionTrend(organizationId, days);
    return { period, days, points: trend };
  }

  async getExecutionProfiles(
    organizationId: string,
    executionId?: string,
    limit: number = 100,
  ) {
    const where: any = { organization_id: organizationId };
    if (executionId) where.id = executionId;
    const executions = await this.executionRepository.find({
      where,
      order: { created_at: 'DESC' },
      take: limit,
    });
    return executions.map((e) => ({
      id: e.id,
      name: e.name,
      status: e.status,
      duration_ms: e.metrics?.duration || 0,
      cpu_time_ms: e.metrics?.cpu_time_ms || 0,
      memory_peak_mb: e.metrics?.memory_peak_mb || 0,
      cost_usd: e.metrics?.cost_usd || 0,
      created_at: e.created_at,
    }));
  }

  async getCostBreakdown(
    organizationId: string,
    metric: 'per-execution' | 'per-user' | 'per-template' = 'per-execution',
    period: '24h' | '7d' | '30d' | '90d' = '7d',
  ) {
    const days = period === '24h' ? 1 : period === '7d' ? 7 : period === '30d' ? 30 : 90;
    const analysis = await this.getCostAnalysis(organizationId, days);
    return { metric, period, ...analysis };
  }

  async getPerformanceBenchmarks(organizationId: string) {
    const insights = await this.getPerformanceInsights(organizationId, 30);
    return {
      organizationId,
      benchmarks: insights,
      targets: {
        avg_cpu_time_ms: 2000,
        avg_memory_mb: 512,
        efficiency_score: 85,
      },
    };
  }

  async getPerformanceTrends(
    organizationId: string,
    metrics: string[] = ['cpu_time_ms', 'memory_peak_mb', 'duration_ms'],
    period: '24h' | '7d' | '30d' = '7d',
  ) {
    const days = period === '24h' ? 1 : period === '7d' ? 7 : 30;
    const startDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
    const executions = await this.executionRepository.find({
      where: { organization_id: organizationId, created_at: MoreThanOrEqual(startDate) },
      order: { created_at: 'ASC' },
    });
    return {
      period,
      metrics,
      series: executions.map((e) => ({
        executionId: e.id,
        timestamp: e.created_at,
        cpu_time_ms: e.metrics?.cpu_time_ms || 0,
        memory_peak_mb: e.metrics?.memory_peak_mb || 0,
        duration_ms: e.metrics?.duration || 0,
      })),
    };
  }

  async getDetectedAnomalies(
    organizationId: string,
    type: 'performance' | 'cost' | 'usage' | 'all' = 'all',
    severity: 'low' | 'medium' | 'high' | 'critical' = 'medium',
  ) {
    const executions = await this.executionRepository.find({
      where: { organization_id: organizationId },
      order: { created_at: 'DESC' },
      take: 200,
    });
    const anomalies: Array<{
      executionId: string;
      type: string;
      severity: 'low' | 'medium' | 'high' | 'critical';
      message: string;
    }> = [];
    for (const e of executions) {
      const duration = e.metrics?.duration || 0;
      const cost = e.metrics?.cost_usd || 0;
      if ((type === 'all' || type === 'performance') && duration > 60000) {
        anomalies.push({
          executionId: e.id,
          type: 'performance',
          severity: duration > 180000 ? 'critical' : 'high',
          message: `Slow execution (${duration}ms)`,
        });
      }
      if ((type === 'all' || type === 'cost') && cost > 5) {
        anomalies.push({
          executionId: e.id,
          type: 'cost',
          severity: cost > 25 ? 'critical' : 'medium',
          message: `High execution cost ($${cost.toFixed(2)})`,
        });
      }
    }
    const rank: Record<string, number> = { low: 1, medium: 2, high: 3, critical: 4 };
    return {
      anomalies: anomalies.filter((a) => rank[a.severity] >= rank[severity]),
      total: anomalies.length,
    };
  }

  async runAnomalyAnalysis(
    organizationId: string,
    startTime: Date,
    endTime: Date,
    metrics: string[],
    threshold: number = 2,
  ) {
    const executions = await this.executionRepository
      .createQueryBuilder('e')
      .where('e.organization_id = :organizationId', { organizationId })
      .andWhere('e.created_at BETWEEN :startTime AND :endTime', { startTime, endTime })
      .getMany();
    return {
      analyzedExecutions: executions.length,
      metrics,
      threshold,
      anomaliesDetected: executions.filter((e) => e.status === ExecutionStatus.FAILED).length,
    };
  }

  async generateReport(
    organizationId: string,
    type: 'performance' | 'cost' | 'usage' | 'custom',
    filters: { startTime: string; endTime: string; status?: string[]; templateId?: string; executionId?: string },
    format: 'json' | 'csv' | 'pdf' = 'json',
    aggregations: 'sum' | 'avg' | 'min' | 'max' | 'count' = 'avg',
  ) {
    const insights = await this.generateInsights(organizationId, 30);
    return {
      reportId: `rep_${Date.now()}`,
      type,
      format,
      aggregations,
      filters,
      generatedAt: new Date(),
      ...insights,
    };
  }

  getReportTemplates() {
    return [
      { id: 'performance-summary', name: 'Performance Summary', type: 'performance' },
      { id: 'cost-breakdown', name: 'Cost Breakdown', type: 'cost' },
      { id: 'usage-overview', name: 'Usage Overview', type: 'usage' },
    ];
  }

  async compareWithBenchmark(
    organizationId: string,
    executionIds: string[],
    benchmarkType: 'best_practice' | 'historical' | 'peer_group' = 'historical',
  ) {
    const executions = executionIds.length
      ? await this.executionRepository.find({ where: { id: In(executionIds), organization_id: organizationId } })
      : [];
    const insights = await this.getPerformanceInsights(organizationId, 30);
    return {
      benchmarkType,
      baseline: insights,
      executions: executions.map((e) => ({
        id: e.id,
        name: e.name,
        duration_ms: e.metrics?.duration || 0,
        cost_usd: e.metrics?.cost_usd || 0,
      })),
    };
  }

  async compareExecutions(
    organizationId: string,
    executionIds: string[],
    dimensions: string[] = ['duration_ms', 'cpu_time_ms', 'memory_peak_mb', 'cost_usd'],
  ) {
    const executions = executionIds.length
      ? await this.executionRepository.find({ where: { id: In(executionIds), organization_id: organizationId } })
      : [];
    return {
      dimensions,
      executions: executions.map((e) => ({
        id: e.id,
        name: e.name,
        status: e.status,
        duration_ms: e.metrics?.duration || 0,
        cpu_time_ms: e.metrics?.cpu_time_ms || 0,
        memory_peak_mb: e.metrics?.memory_peak_mb || 0,
        cost_usd: e.metrics?.cost_usd || 0,
      })),
    };
  }
}