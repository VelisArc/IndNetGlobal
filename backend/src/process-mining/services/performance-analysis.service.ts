import {
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';

import {
  ProcessModelEntity,
} from '../entities/process-model.entity';
import {
  ProcessInstanceEntity,
  ProcessInstanceStatus,
} from '../entities/process-instance.entity';
import {
  ProcessEventEntity,
} from '../entities/process-event.entity';

export interface PerformanceMetrics {
  overall: {
    totalInstances: number;
    completedInstances: number;
    activeInstances: number;
    avgCycleTime: number;
    medianCycleTime: number;
    minCycleTime: number;
    maxCycleTime: number;
    throughput: number; // per day
    wip: number;
  };
  byActivity: Array<{
    activityId: string;
    activityName: string;
    frequency: number;
    avgDuration: number;
    medianDuration: number;
    minDuration: number;
    maxDuration: number;
    totalWaitTime: number;
    avgWaitTime: number;
    resourceUtilization: number;
    bottleneckScore: number;
  }>;
  byResource: Array<{
    resourceId: string;
    resourceName: string;
    totalWorkTime: number;
    idleTime: number;
    utilization: number;
    tasksCompleted: number;
    avgTaskDuration: number;
  }>;
  byTime: Array<{
    period: string;
    instancesStarted: number;
    instancesCompleted: number;
    avgCycleTime: number;
    throughput: number;
  }>;
  sla: {
    targetCycleTime: number;
    withinSLA: number;
    breachedSLA: number;
    slaComplianceRate: number;
  };
}

export interface BottleneckAnalysis {
  bottlenecks: Array<{
    activityId: string;
    activityName: string;
    severity: 'critical' | 'high' | 'medium' | 'low';
    avgWaitTime: number;
    queueLength: number;
    utilization: number;
    impactOnCycleTime: number; // percentage
    rootCauses: string[];
    recommendations: string[];
  }>;
  summary: {
    totalBottlenecks: number;
    criticalCount: number;
    estimatedCycleTimeReduction: number;
  };
}

@Injectable()
export class PerformanceAnalysisService {
  private readonly logger = new Logger(PerformanceAnalysisService.name);

  constructor(
    @InjectRepository(ProcessModelEntity)
    private readonly modelRepo: Repository<ProcessModelEntity>,
    @InjectRepository(ProcessInstanceEntity)
    private readonly instanceRepo: Repository<ProcessInstanceEntity>,
    @InjectRepository(ProcessEventEntity)
    private readonly eventRepo: Repository<ProcessEventEntity>,
    private readonly config: ConfigService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async analyzePerformance(
    modelId: string,
    timeRange?: { from: Date; to: Date },
  ): Promise<PerformanceMetrics> {
    const model = await this.modelRepo.findOne({ where: { id: modelId } });
    if (!model) throw new NotFoundException('Process model not found');

    // Get instances in time range
    const qb = this.instanceRepo.createQueryBuilder('i').where('i.process_model_id = :modelId', { modelId });

    if (timeRange) {
      qb.andWhere('i.start_time BETWEEN :from AND :to', {
        from: timeRange.from,
        to: timeRange.to
      });
    }

    const instances = await qb.getMany();

    // Overall metrics
    const completedInstances = instances.filter(i => i.status === ProcessInstanceStatus.COMPLETED);
    const activeInstances = instances.filter(i => i.status === ProcessInstanceStatus.RUNNING);

    const cycleTimes = completedInstances.map(i => i.durationSeconds || 0);
    const avgCycleTime = cycleTimes.length > 0 ? cycleTimes.reduce((a, b) => a + b, 0) / cycleTimes.length : 0;
    const sortedCycleTimes = [...cycleTimes].sort((a, b) => a - b);
    const medianCycleTime = sortedCycleTimes.length > 0
      ? sortedCycleTimes[Math.floor(sortedCycleTimes.length / 2)]
      : 0;
    const minCycleTime = sortedCycleTimes.length > 0 ? sortedCycleTimes[0] : 0;
    const maxCycleTime = sortedCycleTimes.length > 0 ? sortedCycleTimes[sortedCycleTimes.length - 1] : 0;

    // Time range for throughput
    const from = timeRange?.from || instances.reduce((min, i) => i.startTime < min ? i.startTime : min, new Date());
    const to = timeRange?.to || new Date();
    const days = Math.max(1, (to.getTime() - from.getTime()) / 86400000);
    const throughput = instances.length / days;

    // Activity-level metrics
    const activityMetrics = await this.calculateActivityMetrics(modelId, instances);

    // Resource metrics
    const resourceMetrics = await this.calculateResourceMetrics(modelId, instances);

    // Time-series metrics
    const timeMetrics = this.calculateTimeMetrics(instances, days);

    // SLA metrics
    const slaTarget = model.metrics?.bottleneckActivities?.[0]?.avgWaitTime || 86400; // Default 24h
    const withinSLA = completedInstances.filter(i => (i.durationSeconds || 0) <= slaTarget).length;
    const breachedSLA = completedInstances.length - withinSLA;

    return {
      overall: {
        totalInstances: instances.length,
        completedInstances: completedInstances.length,
        activeInstances: activeInstances.length,
        avgCycleTime,
        medianCycleTime,
        minCycleTime,
        maxCycleTime,
        throughput,
        wip: activeInstances.length,
      },
      byActivity: activityMetrics,
      byResource: resourceMetrics,
      byTime: timeMetrics,
      sla: {
        targetCycleTime: slaTarget,
        withinSLA,
        breachedSLA,
        slaComplianceRate: completedInstances.length > 0 ? (withinSLA / completedInstances.length) * 100 : 0,
      },
    };
  }

  private async calculateActivityMetrics(
    modelId: string,
    instances: ProcessInstanceEntity[],
  ): Promise<PerformanceMetrics['byActivity']> {
    const activityMap = new Map<string, {
      name: string;
      durations: number[];
      waitTimes: number[];
      resources: Set<string>;
      frequency: number;
    }>();

    for (const instance of instances) {
      if (instance.timeline?.activities) {
        for (const activity of instance.timeline.activities) {
          if (activity.status === 'completed' && activity.duration) {
            if (!activityMap.has(activity.activityId)) {
              activityMap.set(activity.activityId, {
                name: activity.activityName,
                durations: [],
                waitTimes: [],
                resources: new Set(),
                frequency: 0,
              });
            }
            const data = activityMap.get(activity.activityId)!;
            data.durations.push(activity.duration);
            if (activity.waitingTime) data.waitTimes.push(activity.waitingTime);
            if (activity.resource) data.resources.add(activity.resource);
            data.frequency++;
          }
        }
      }
    }

    return Array.from(activityMap.entries()).map(([activityId, data]) => ({
      activityId,
      activityName: data.name,
      frequency: data.frequency,
      avgDuration: data.durations.length > 0 ? data.durations.reduce((a, b) => a + b, 0) / data.durations.length : 0,
      medianDuration: this.median(data.durations),
      minDuration: data.durations.length > 0 ? Math.min(...data.durations) : 0,
      maxDuration: data.durations.length > 0 ? Math.max(...data.durations) : 0,
      totalWaitTime: data.waitTimes.reduce((a, b) => a + b, 0),
      avgWaitTime: data.waitTimes.length > 0 ? data.waitTimes.reduce((a, b) => a + b, 0) / data.waitTimes.length : 0,
      resourceUtilization: data.resources.size > 0 ? 80 : 0, // Simplified
      bottleneckScore: this.calculateBottleneckScore(data),
    }));
  }

  private async calculateResourceMetrics(
    modelId: string,
    instances: ProcessInstanceEntity[],
  ): Promise<PerformanceMetrics['byResource']> {
    const resourceMap = new Map<string, {
      name: string;
      workTime: number;
      idleTime: number;
      tasksCompleted: number;
      taskDurations: number[];
    }>();

    for (const instance of instances) {
      if (instance.timeline?.activities) {
        for (const activity of instance.timeline.activities) {
          if (activity.resource && activity.duration) {
            if (!resourceMap.has(activity.resource)) {
              resourceMap.set(activity.resource, {
                name: activity.resource,
                workTime: 0,
                idleTime: 0,
                tasksCompleted: 0,
                taskDurations: [],
              });
            }
            const data = resourceMap.get(activity.resource)!;
            data.workTime += activity.duration;
            data.tasksCompleted++;
            data.taskDurations.push(activity.duration);
          }
        }
      }
    }

    return Array.from(resourceMap.entries()).map(([resourceId, data]) => ({
      resourceId,
      resourceName: data.name,
      totalWorkTime: data.workTime,
      idleTime: data.idleTime,
      utilization: data.workTime > 0 ? Math.min(100, (data.workTime / (data.workTime + data.idleTime)) * 100) : 0,
      tasksCompleted: data.tasksCompleted,
      avgTaskDuration: data.taskDurations.length > 0 ? data.taskDurations.reduce((a, b) => a + b, 0) / data.taskDurations.length : 0,
    }));
  }

  private calculateTimeMetrics(
    instances: ProcessInstanceEntity[],
    days: number,
  ): PerformanceMetrics['byTime'] {
    // Group by day
    const dailyMap = new Map<string, { started: number; completed: number; cycleTimes: number[] }>();

    for (const instance of instances) {
      const dayKey = instance.startTime.toISOString().split('T')[0];
      if (!dailyMap.has(dayKey)) {
        dailyMap.set(dayKey, { started: 0, completed: 0, cycleTimes: [] });
      }
      const data = dailyMap.get(dayKey)!;
      data.started++;
      if (instance.status === ProcessInstanceStatus.COMPLETED) {
        data.completed++;
        if (instance.durationSeconds) data.cycleTimes.push(instance.durationSeconds);
      }
    }

    return Array.from(dailyMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-30) // Last 30 days
      .map(([period, data]) => ({
        period,
        instancesStarted: data.started,
        instancesCompleted: data.completed,
        avgCycleTime: data.cycleTimes.length > 0 ? data.cycleTimes.reduce((a, b) => a + b, 0) / data.cycleTimes.length : 0,
        throughput: data.completed,
      }));
  }

  private calculateBottleneckScore(data: { durations: number[]; waitTimes: number[]; frequency: number }): number {
    if (data.durations.length === 0) return 0;

    const avgDuration = data.durations.reduce((a, b) => a + b, 0) / data.durations.length;
    const avgWaitTime = data.waitTimes.length > 0 ? data.waitTimes.reduce((a, b) => a + b, 0) / data.waitTimes.length : 0;
    const frequency = data.frequency;

    // Bottleneck score based on wait time ratio and frequency
    const waitRatio = avgDuration > 0 ? avgWaitTime / avgDuration : 0;
    const freqScore = Math.min(1, frequency / 100); // Normalize

    return Math.min(100, (waitRatio * 50 + freqScore * 50) * 100);
  }

  private median(values: number[]): number {
    if (values.length === 0) return 0;
    const sorted = [...values].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
  }

  async analyzeBottlenecks(
    modelId: string,
    timeRange?: { from: Date; to: Date },
  ): Promise<BottleneckAnalysis> {
    const metrics = await this.analyzePerformance(modelId, timeRange);

    const bottlenecks = metrics.byActivity
      .filter(a => a.bottleneckScore > 30)
      .map(a => ({
        activityId: a.activityId,
        activityName: a.activityName,
        severity: this.getSeverity(a.bottleneckScore),
        avgWaitTime: a.avgWaitTime,
        queueLength: Math.ceil(a.frequency * (a.avgWaitTime / Math.max(1, a.avgDuration))),
        utilization: a.resourceUtilization,
        impactOnCycleTime: Math.min(100, (a.avgWaitTime / Math.max(1, metrics.overall.avgCycleTime)) * 100),
        rootCauses: this.identifyRootCauses(a),
        recommendations: this.generateBottleneckRecommendations(a),
      }))
      .sort((a, b) => b.impactOnCycleTime - a.impactOnCycleTime);

    const criticalCount = bottlenecks.filter(b => b.severity === 'critical').length;
    const estimatedReduction = bottlenecks.reduce((sum, b) => sum + b.impactOnCycleTime, 0);

    return {
      bottlenecks,
      summary: {
        totalBottlenecks: bottlenecks.length,
        criticalCount,
        estimatedCycleTimeReduction: Math.min(80, estimatedReduction),
      },
    };
  }

  private getSeverity(score: number): 'critical' | 'high' | 'medium' | 'low' {
    if (score > 80) return 'critical';
    if (score > 60) return 'high';
    if (score > 30) return 'medium';
    return 'low';
  }

  private identifyRootCauses(activity: PerformanceMetrics['byActivity'][0]): string[] {
    const causes: string[] = [];

    if (activity.avgWaitTime > activity.avgDuration) {
      causes.push('Excessive waiting time - upstream dependency or resource constraint');
    }
    if (activity.resourceUtilization > 90) {
      causes.push('Resource overutilization - insufficient capacity');
    }
    if (activity.maxDuration > activity.avgDuration * 3) {
      causes.push('High variability - inconsistent execution or exceptions');
    }
    if (activity.frequency > 100 && activity.avgWaitTime > 3600) {
      causes.push('High volume with significant wait - batch processing or queue');
    }

    return causes.length > 0 ? causes : ['Unknown - requires detailed analysis'];
  }

  private generateBottleneckRecommendations(activity: PerformanceMetrics['byActivity'][0]): string[] {
    const recommendations: string[] = [];

    if (activity.avgWaitTime > activity.avgDuration) {
      recommendations.push('Analyze upstream dependencies and implement pull-based scheduling');
      recommendations.push('Consider parallelizing upstream activities');
    }
    if (activity.resourceUtilization > 90) {
      recommendations.push('Add capacity (resources, equipment, or automation)');
      recommendations.push('Implement workload leveling');
    }
    if (activity.maxDuration > activity.avgDuration * 3) {
      recommendations.push('Standardize activity execution to reduce variability');
      recommendations.push('Implement exception handling for outliers');
    }

    return recommendations.length > 0 ? recommendations : ['Conduct detailed process observation'];
  }
}
