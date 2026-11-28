import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, In } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';

import {
  ProcessModelEntity,
  ProcessModelStatus,
} from '../entities/process-model.entity';
import {
  ProcessInstanceEntity,
  ProcessInstanceStatus,
} from '../entities/process-instance.entity';
import {
  ProcessEventEntity,
} from '../entities/process-event.entity';

export interface ConformanceCheckResult {
  instanceId: string;
  caseId: string;
  conformanceScore: number;
  isCompliant: boolean;
  deviations: Array<{
    type: 'skip' | 'insert' | 'reorder' | 'attribute_mismatch' | 'missing_resource' | 'timing_violation';
    activityId: string;
    expectedActivityId?: string;
    actualActivityId?: string;
    description: string;
    severity: 'low' | 'medium' | 'high' | 'critical';
    timestamp: Date;
    expectedValue?: any;
    actualValue?: any;
  }>;
  checkedAt: Date;
}

export interface ConformanceConfig {
  enabled: boolean;
  threshold: number; // minimum conformance score (0-100)
  checkFrequency: 'realtime' | 'hourly' | 'daily' | 'weekly';
  alertOnDeviation: boolean;
  deviationSeverityThreshold: 'low' | 'medium' | 'high' | 'critical';
  excludeActivities?: string[];
  customRules?: Array<{
    name: string;
    condition: string; // expression to evaluate
    severity: 'low' | 'medium' | 'high' | 'critical';
    description: string;
  }>;
}

@Injectable()
export class ConformanceService {
  private readonly logger = new Logger(ConformanceService.name);

  constructor(
    @InjectRepository(ProcessModelEntity)
    private readonly modelRepo: Repository<ProcessModelEntity>,
    @InjectRepository(ProcessInstanceEntity)
    private readonly instanceRepo: Repository<ProcessInstanceEntity>,
    @InjectRepository(ProcessEventEntity)
    private readonly eventRepo: Repository<ProcessEventEntity>,
    private readonly dataSource: DataSource,
    private readonly config: ConfigService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async checkConformance(
    modelId: string,
    instanceId: string,
  ): Promise<ConformanceCheckResult> {
    const model = await this.modelRepo.findOne({ where: { id: modelId } });
    if (!model) throw new NotFoundException('Process model not found');

    if (!model.graph) throw new BadRequestException('Process model has no graph (not discovered)');

    const instance = await this.instanceRepo.findOne({
      where: { id: instanceId, processModelId: modelId },
      relations: ['events'],
    });
    if (!instance) throw new NotFoundException('Process instance not found');

    const config = model.conformanceConfig as ConformanceConfig;
    if (!config?.enabled) {
      throw new BadRequestException('Conformance checking not enabled for this model');
    }

    // Get expected path from model graph
    const expectedPaths = this.extractExpectedPaths(model.graph!);

    // Get actual path from instance timeline
    const actualPath = this.extractActualPath(instance);

    // Compare paths
    const result = this.comparePaths(expectedPaths, actualPath, instance, config);

    // Update instance with conformance results
    instance.conformanceScore = result.conformanceScore;
    instance.deviations = result.deviations.map((deviation) => ({
      type: deviation.type === 'skip' || deviation.type === 'insert' || deviation.type === 'reorder'
        ? deviation.type
        : 'attribute_mismatch',
      activityId: deviation.activityId,
      expectedActivityId: deviation.expectedActivityId,
      description: deviation.description,
      severity: deviation.severity === 'critical' ? 'high' : deviation.severity,
      timestamp: deviation.timestamp,
    }));
    await this.instanceRepo.save(instance);

    // Emit alerts for critical deviations
    if (config.alertOnDeviation) {
      const criticalDeviations = result.deviations.filter(d =>
        this.severityLevel(d.severity) >= this.severityLevel(config.deviationSeverityThreshold)
      );
      if (criticalDeviations.length > 0) {
        this.eventEmitter.emit('process_mining.conformance_alert', {
          modelId,
          instanceId,
          caseId: instance.caseId,
          deviations: criticalDeviations,
        });
      }
    }

    return result;
  }

  async checkConformanceBatch(
    modelId: string,
    instanceIds: string[],
  ): Promise<ConformanceCheckResult[]> {
    const results: ConformanceCheckResult[] = [];

    for (const instanceId of instanceIds) {
      try {
        const result = await this.checkConformance(modelId, instanceId);
        results.push(result);
      } catch (error) {
        this.logger.warn(`Conformance check failed for instance ${instanceId}:`, error);
      }
    }

    return results;
  }

  async checkAllActiveInstances(modelId: string): Promise<{
    checked: number;
    compliant: number;
    nonCompliant: number;
    avgScore: number;
  }> {
    const instances = await this.instanceRepo.find({
      where: {
        processModelId: modelId,
        status: In([ProcessInstanceStatus.RUNNING, ProcessInstanceStatus.WAITING, ProcessInstanceStatus.ON_HOLD]),
      },
    });

    let compliant = 0;
    let nonCompliant = 0;
    let totalScore = 0;

    for (const instance of instances) {
      try {
        const result = await this.checkConformance(modelId, instance.id);
        totalScore += result.conformanceScore;
        if (result.isCompliant) compliant++;
        else nonCompliant++;
      } catch (error) {
        this.logger.warn(`Conformance check failed for instance ${instance.id}:`, error);
      }
    }

    return {
      checked: instances.length,
      compliant,
      nonCompliant,
      avgScore: instances.length > 0 ? totalScore / instances.length : 0,
    };
  }

  @Cron(CronExpression.EVERY_HOUR)
  async scheduledConformanceCheck(): Promise<void> {
    const models = await this.modelRepo.find({
      where: {
        status: ProcessModelStatus.PUBLISHED,
        conformanceConfig: { enabled: true } as any,
      },
    });

    for (const model of models) {
      const config = model.conformanceConfig as ConformanceConfig;
      if (!config?.enabled) continue;

      const shouldCheck = this.shouldRunCheck(config.checkFrequency, model.updatedAt);
      if (!shouldCheck) continue;

      try {
        await this.checkAllActiveInstances(model.id);
      } catch (error) {
        this.logger.error(`Scheduled conformance check failed for model ${model.id}:`, error);
      }
    }
  }

  private shouldRunCheck(frequency: string, lastRun?: Date): boolean {
    if (!lastRun) return true;

    const now = new Date();
    const diffHours = (now.getTime() - lastRun.getTime()) / 3600000;

    switch (frequency) {
      case 'realtime': return true; // Would use event-driven instead
      case 'hourly': return diffHours >= 1;
      case 'daily': return diffHours >= 24;
      case 'weekly': return diffHours >= 168;
      default: return false;
    }
  }

  private extractExpectedPaths(graph: any): string[][] {
    // Extract all valid paths from the process graph
    // This is a simplified implementation
    const paths: string[][] = [];
    const startNodes = graph.nodes.filter((n: any) => n.type === 'start');

    for (const startNode of startNodes) {
      this.dfsPaths(graph, startNode.id, [startNode.id], paths);
    }

    return paths.map(path => path.map(nodeId => {
      const node = graph.nodes.find((n: any) => n.id === nodeId);
      return node?.label || nodeId;
    }));
  }

  private dfsPaths(graph: any, currentNodeId: string, currentPath: string[], paths: string[][]): void {
    const node = graph.nodes.find((n: any) => n.id === currentNodeId);
    if (!node) return;

    if (node.type === 'end') {
      paths.push([...currentPath]);
      return;
    }

    const outgoingEdges = graph.edges.filter((e: any) => e.source === currentNodeId);
    for (const edge of outgoingEdges) {
      if (!currentPath.includes(edge.target)) { // Avoid cycles for simplicity
        this.dfsPaths(graph, edge.target, [...currentPath, edge.target], paths);
      }
    }
  }

  private extractActualPath(instance: ProcessInstanceEntity): string[] {
    if (!instance.timeline?.activities) return [];
    return instance.timeline.activities
      .filter(a => a.status === 'completed')
      .map(a => a.activityName);
  }

  private comparePaths(
    expectedPaths: string[][],
    actualPath: string[],
    instance: ProcessInstanceEntity,
    config: ConformanceConfig,
  ): ConformanceCheckResult {
    const deviations: ConformanceCheckResult['deviations'] = [];

    // Find best matching expected path
    let bestMatch: string[] = [];
    let maxSimilarity = 0;

    for (const expectedPath of expectedPaths) {
      const similarity = this.calculateSequenceSimilarity(expectedPath, actualPath);
      if (similarity > maxSimilarity) {
        maxSimilarity = similarity;
        bestMatch = expectedPath;
      }
    }

    // Check for deviations
    const conformanceScore = Math.round(maxSimilarity * 100);
    const isCompliant = conformanceScore >= (config.threshold || 80);

    // Detect specific deviation types
    this.detectSkippedActivities(bestMatch, actualPath, deviations);
    this.detectInsertedActivities(bestMatch, actualPath, deviations);
    this.detectReordering(bestMatch, actualPath, deviations);
    this.detectAttributeMismatches(instance, deviations);

    return {
      instanceId: instance.id,
      caseId: instance.caseId,
      conformanceScore,
      isCompliant,
      deviations,
      checkedAt: new Date(),
    };
  }

  private calculateSequenceSimilarity(seq1: string[], seq2: string[]): number {
    // Levenshtein-based similarity
    const matrix: number[][] = Array(seq1.length + 1)
      .fill(null)
      .map(() => Array(seq2.length + 1).fill(0));

    for (let i = 0; i <= seq1.length; i++) matrix[i][0] = i;
    for (let j = 0; j <= seq2.length; j++) matrix[0][j] = j;

    for (let i = 1; i <= seq1.length; i++) {
      for (let j = 1; j <= seq2.length; j++) {
        if (seq1[i - 1] === seq2[j - 1]) {
          matrix[i][j] = matrix[i - 1][j - 1];
        } else {
          matrix[i][j] = Math.min(
            matrix[i - 1][j] + 1,    // deletion
            matrix[i][j - 1] + 1,    // insertion
            matrix[i - 1][j - 1] + 1 // substitution
          );
        }
      }
    }

    const distance = matrix[seq1.length][seq2.length];
    const maxLen = Math.max(seq1.length, seq2.length);
    return maxLen === 0 ? 1 : 1 - distance / maxLen;
  }

  private detectSkippedActivities(
    expected: string[],
    actual: string[],
    deviations: ConformanceCheckResult['deviations'],
  ): void {
    let actualIndex = 0;
    for (let i = 0; i < expected.length; i++) {
      const expectedActivity = expected[i];
      const foundIndex = actual.indexOf(expectedActivity, actualIndex);

      if (foundIndex === -1) {
        deviations.push({
          type: 'skip',
          activityId: expectedActivity,
          description: `Expected activity '${expectedActivity}' was skipped`,
          severity: 'high',
          timestamp: new Date(),
        });
      } else {
        actualIndex = foundIndex + 1;
      }
    }
  }

  private detectInsertedActivities(
    expected: string[],
    actual: string[],
    deviations: ConformanceCheckResult['deviations'],
  ): void {
    const expectedSet = new Set(expected);
    for (const activity of actual) {
      if (!expectedSet.has(activity)) {
        deviations.push({
          type: 'insert',
          activityId: activity,
          description: `Unexpected activity '${activity}' was inserted`,
          severity: 'medium',
          timestamp: new Date(),
        });
      }
    }
  }

  private detectReordering(
    expected: string[],
    actual: string[],
    deviations: ConformanceCheckResult['deviations'],
  ): void {
    // Check if actual is a reordered version of expected
    const common = actual.filter(a => expected.includes(a));
    if (common.length === expected.length && common.length === actual.length) {
      // Same activities, check order
      const expectedIndices = common.map(a => expected.indexOf(a));
      const isReordered = expectedIndices.some((v, i) => v !== i);

      if (isReordered) {
        deviations.push({
          type: 'reorder',
          activityId: common.join(','),
          description: 'Activities executed in different order than expected',
          severity: 'medium',
          timestamp: new Date(),
        });
      }
    }
  }

  private detectAttributeMismatches(
    instance: ProcessInstanceEntity,
    deviations: ConformanceCheckResult['deviations'],
  ): void {
    // Check resource mismatches, timing violations, etc.
    if (instance.timeline?.activities) {
      for (const activity of instance.timeline.activities) {
        // Check for timing violations
        if (activity.duration && activity.waitingTime && activity.waitingTime > activity.duration * 2) {
          deviations.push({
            type: 'timing_violation',
            activityId: activity.activityId,
            description: `Excessive waiting time before activity '${activity.activityName}'`,
            severity: 'medium',
            timestamp: activity.startTime,
          });
        }
      }
    }
  }

  private severityLevel(severity: string): number {
    const levels = { low: 1, medium: 2, high: 3, critical: 4 };
    return levels[severity as keyof typeof levels] || 0;
  }

  // Configuration
  async updateConformanceConfig(
    modelId: string,
    config: Partial<ConformanceConfig>,
  ): Promise<ProcessModelEntity> {
    const model = await this.modelRepo.findOne({ where: { id: modelId } });
    if (!model) throw new NotFoundException('Process model not found');

    model.conformanceConfig = {
      ...model.conformanceConfig,
      ...config,
    } as any;

    return this.modelRepo.save(model);
  }

  async getConformanceConfig(modelId: string): Promise<ConformanceConfig> {
    const model = await this.modelRepo.findOne({ where: { id: modelId } });
    if (!model) throw new NotFoundException('Process model not found');
    return model.conformanceConfig as ConformanceConfig;
  }

  // Reporting
  async getConformanceReport(
    modelId: string,
    timeRange?: { from: Date; to: Date },
  ): Promise<{
    totalInstances: number;
    compliantInstances: number;
    avgConformanceScore: number;
    deviationBreakdown: Record<string, number>;
    topDeviations: Array<{ type: string; count: number; severity: string }>;
    trend: Array<{ date: string; avgScore: number; compliant: number; total: number }>;
  }> {
    const qb = this.instanceRepo
      .createQueryBuilder('i')
      .where('i.process_model_id = :modelId', { modelId });

    if (timeRange) {
      qb.andWhere('i.start_time BETWEEN :from AND :to', {
        from: timeRange.from,
        to: timeRange.to
      });
    }

    const instances = await qb.getMany();

    let totalScore = 0;
    let compliantInstances = 0;
    const deviationBreakdown: Record<string, number> = {};

    for (const instance of instances) {
      if (instance.conformanceScore !== null) {
        totalScore += instance.conformanceScore;
        if (instance.conformanceScore >= 80) compliantInstances++; // Default threshold
      }

      if (instance.deviations) {
        for (const dev of instance.deviations) {
          deviationBreakdown[dev.type] = (deviationBreakdown[dev.type] || 0) + 1;
        }
      }
    }

    // Top deviations
    const topDeviations = Object.entries(deviationBreakdown)
      .map(([type, count]) => ({ type, count, severity: 'high' }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);

    // Daily trend (simplified)
    const trend: Array<{ date: string; avgScore: number; compliant: number; total: number }> = [];

    return {
      totalInstances: instances.length,
      compliantInstances,
      avgConformanceScore: instances.length > 0 ? totalScore / instances.length : 0,
      deviationBreakdown,
      topDeviations,
      trend,
    };
  }
}
