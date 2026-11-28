import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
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
import { EventType, ProcessEventEntity } from '../entities/process-event.entity';
import {
  ProcessVariantEntity,
} from '../entities/process-variant.entity';

export interface RootCauseAnalysisResult {
  issueId: string;
  issueType: 'delay' | 'deviation' | 'error' | 'rework' | 'sla_breach' | 'cost_overrun';
  description: string;
  affectedInstances: string[];
  rootCauses: Array<{
    cause: string;
    category: 'process' | 'resource' | 'system' | 'data' | 'external' | 'policy' | 'quality';
    confidence: number; // 0-100
    evidence: string[];
    contributingFactors: string[];
  }>;
  impact: {
    instancesAffected: number;
    avgDelay: number;
    costImpact: number;
    qualityImpact: number;
  };
  recommendations: Array<{
    action: string;
    priority: 'immediate' | 'short_term' | 'long_term';
    effort: 'low' | 'medium' | 'high';
    owner: string;
    estimatedImpact: string;
  }>;
  similarIssues: Array<{
    issueId: string;
    description: string;
    similarity: number;
  }>;
}

export interface FiveWhysAnalysis {
  problem: string;
  whys: Array<{
    level: number;
    question: string;
    answer: string;
    evidence: string[];
  }>;
  rootCause: string;
  correctiveActions: string[];
}

@Injectable()
export class RootCauseAnalysisService {
  private readonly logger = new Logger(RootCauseAnalysisService.name);

  constructor(
    @InjectRepository(ProcessModelEntity)
    private readonly modelRepo: Repository<ProcessModelEntity>,
    @InjectRepository(ProcessInstanceEntity)
    private readonly instanceRepo: Repository<ProcessInstanceEntity>,
    @InjectRepository(ProcessEventEntity)
    private readonly eventRepo: Repository<ProcessEventEntity>,
    @InjectRepository(ProcessVariantEntity)
    private readonly variantRepo: Repository<ProcessVariantEntity>,
    private readonly config: ConfigService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async analyzeRootCause(
    modelId: string,
    issue: {
      type: 'delay' | 'deviation' | 'error' | 'rework' | 'sla_breach' | 'cost_overrun';
      instanceIds?: string[];
      filters?: {
        activityId?: string;
        resource?: string;
        timeRange?: { from: Date; to: Date };
        variantId?: string;
      };
      description: string;
    },
  ): Promise<RootCauseAnalysisResult> {
    const model = await this.modelRepo.findOne({ where: { id: modelId } });
    if (!model) throw new NotFoundException('Process model not found');

    // Get affected instances
    let instances: ProcessInstanceEntity[];

    if (issue.instanceIds?.length) {
      instances = await this.instanceRepo.findByIds(issue.instanceIds);
    } else {
      const qb = this.instanceRepo.createQueryBuilder('i').where('i.process_model_id = :modelId', { modelId });

      if (issue.filters?.timeRange) {
        qb.andWhere('i.start_time BETWEEN :from AND :to', {
          from: issue.filters.timeRange.from,
          to: issue.filters.timeRange.to
        });
      }
      if (issue.filters?.activityId) {
        qb.andWhere('i.timeline->\'activities\' @> :activity', {
          activity: JSON.stringify([{ activityId: issue.filters.activityId }])
        });
      }
      if (issue.filters?.resource) {
        qb.andWhere('i.timeline->\'activities\' @> :resource', {
          resource: JSON.stringify([{ resource: issue.filters.resource }])
        });
      }
      if (issue.filters?.variantId) {
        qb.andWhere('i.variant_id = :variantId', { variantId: issue.filters.variantId });
      }

      instances = await qb.getMany();
    }

    if (instances.length === 0) {
      throw new BadRequestException('No instances found matching criteria');
    }

    // Perform root cause analysis
    const rootCauses = await this.identifyRootCauses(instances, issue.type);
    const impact = this.calculateImpact(instances, issue.type);
    const recommendations = this.generateRecommendations(rootCauses, impact);
    const similarIssues = await this.findSimilarIssues(modelId, issue.type, rootCauses);

    return {
      issueId: `rca_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      issueType: issue.type,
      description: issue.description,
      affectedInstances: instances.map(i => i.id),
      rootCauses,
      impact,
      recommendations,
      similarIssues,
    };
  }

  private async identifyRootCauses(
    instances: ProcessInstanceEntity[],
    issueType: string,
  ): Promise<RootCauseAnalysisResult['rootCauses']> {
    const causes: RootCauseAnalysisResult['rootCauses'] = [];

    // Analyze based on issue type
    switch (issueType) {
      case 'delay':
        causes.push(...await this.analyzeDelayCauses(instances));
        break;
      case 'deviation':
        causes.push(...await this.analyzeDeviationCauses(instances));
        break;
      case 'error':
        causes.push(...await this.analyzeErrorCauses(instances));
        break;
      case 'rework':
        causes.push(...await this.analyzeReworkCauses(instances));
        break;
      case 'sla_breach':
        causes.push(...await this.analyzeSLABreachCauses(instances));
        break;
      case 'cost_overrun':
        causes.push(...await this.analyzeCostOverrunCauses(instances));
        break;
    }

    // Cross-cutting analysis
    causes.push(...await this.analyzeResourceConstraints(instances));
    causes.push(...await this.analyzeSystemIssues(instances));
    causes.push(...await this.analyzeDataQualityIssues(instances));

    // Sort by confidence
    return causes.sort((a, b) => b.confidence - a.confidence);
  }

  private async analyzeDelayCauses(instances: ProcessInstanceEntity[]): Promise<RootCauseAnalysisResult['rootCauses']> {
    const causes: RootCauseAnalysisResult['rootCauses'] = [];

    // Check for waiting time patterns
    const activitiesWithWait = new Map<string, number[]>();
    for (const instance of instances) {
      if (instance.timeline?.activities) {
        for (const activity of instance.timeline.activities) {
          if (activity.waitingTime && activity.waitingTime > 0) {
            if (!activitiesWithWait.has(activity.activityId)) {
              activitiesWithWait.set(activity.activityId, []);
            }
            activitiesWithWait.get(activity.activityId)!.push(activity.waitingTime);
          }
        }
      }

      // Identify activities with high average wait time
      for (const [activityId, waitTimes] of activitiesWithWait) {
        const avgWait = waitTimes.reduce((a, b) => a + b, 0) / waitTimes.length;
        if (avgWait > 3600) { // > 1 hour
          causes.push({
            cause: `Excessive wait time before activity ${activityId}`,
            category: 'process',
            confidence: Math.min(95, 60 + (avgWait / 3600) * 10),
            evidence: [
              `${instances.filter(i => i.timeline?.activities?.some(a => a.activityId === activityId && a.waitingTime > 3600)).length} instances affected`,
              `Average wait time: ${(avgWait / 3600).toFixed(1)} hours`,
              `Max wait time: ${(Math.max(...waitTimes) / 3600).toFixed(1)} hours`,
            ],
            contributingFactors: [
              'Upstream activity delays',
              'Resource unavailability',
              'Batch processing delays',
              'Approval bottlenecks',
            ],
          });
        }
      }
    }

    return causes;
  }

  private async analyzeDeviationCauses(instances: ProcessInstanceEntity[]): Promise<RootCauseAnalysisResult['rootCauses']> {
    const causes: RootCauseAnalysisResult['rootCauses'] = [];

    // Group deviations by type
    const deviationMap = new Map<string, ProcessInstanceEntity[]>();
    for (const instance of instances) {
      if (instance.deviations) {
        for (const dev of instance.deviations) {
          if (!deviationMap.has(dev.type)) deviationMap.set(dev.type, []);
          deviationMap.get(dev.type)!.push(instance);
        }
      }
    }

    for (const [devType, affectedInstances] of deviationMap) {
      const frequency = affectedInstances.length / instances.length * 100;

      causes.push({
        cause: `Process deviation: ${devType}`,
        category: 'process',
        confidence: Math.min(90, 50 + frequency * 2),
        evidence: [
          `${frequency.toFixed(1)}% of instances have this deviation`,
          `${affectedInstances.length} out of ${instances.length} instances`,
        ],
        contributingFactors: this.getDeviationContributingFactors(devType),
      });
    }

    return causes;
  }

  private getDeviationContributingFactors(devType: string): string[] {
    const factors: Record<string, string[]> = {
      skip: ['Resource unavailable', 'Exception handling', 'Policy exception', 'System error'],
      insert: ['Manual workaround', 'Additional quality check', 'Regulatory requirement', 'Exception path'],
      reorder: ['Parallel execution', 'Resource optimization', 'Priority change', 'Dependency change'],
      attribute_mismatch: ['Data entry error', 'System integration issue', 'Manual override', 'Template mismatch'],
    };
    return factors[devType] || ['Unknown'];
  }

  private async analyzeErrorCauses(instances: ProcessInstanceEntity[]): Promise<RootCauseAnalysisResult['rootCauses']> {
    const causes: RootCauseAnalysisResult['rootCauses'] = [];

    // Get error events
    const errorEvents = new Map<string, { count: number; instances: Set<string>; messages: Set<string> }>();

    for (const instance of instances) {
      const events = await this.eventRepo.find({
        where: { processInstanceId: instance.id, eventType: EventType.ERROR }
      });

      for (const event of events) {
        const key = event.payload?.errorCode || 'unknown';
        if (!errorEvents.has(key)) {
          errorEvents.set(key, { count: 0, instances: new Set(), messages: new Set() });
        }
        const data = errorEvents.get(key)!;
        data.count++;
        data.instances.add(instance.id);
        if (event.payload?.errorMessage) data.messages.add(event.payload.errorMessage);
      }
    }

    for (const [errorCode, data] of errorEvents) {
      const affectedPct = data.instances.size / instances.length * 100;
      causes.push({
        cause: `System error: ${errorCode}`,
        category: 'system',
        confidence: Math.min(95, 70 + affectedPct),
        evidence: [
          `${data.count} occurrences`,
          `Affects ${data.instances.size} instances (${affectedPct.toFixed(1)}%)`,
          `Error messages: ${Array.from(data.messages).slice(0, 3).join('; ')}`,
        ],
        contributingFactors: [
          'Software bug',
          'Integration failure',
          'Configuration error',
          'Infrastructure issue',
        ],
      });
    }

    return causes;
  }

  private async analyzeReworkCauses(instances: ProcessInstanceEntity[]): Promise<RootCauseAnalysisResult['rootCauses']> {
    const causes: RootCauseAnalysisResult['rootCauses'] = [];

    // Find instances with rework (activities executed multiple times)
    const reworkActivities = new Map<string, { count: number; instances: Set<string> }>();

    for (const instance of instances) {
      if (instance.timeline?.activities) {
        const activityCounts = new Map<string, number>();
        for (const activity of instance.timeline.activities) {
          activityCounts.set(activity.activityId, (activityCounts.get(activity.activityId) || 0) + 1);
        }

        for (const [activityId, count] of activityCounts) {
          if (count > 1) {
            if (!reworkActivities.has(activityId)) {
              reworkActivities.set(activityId, { count: 0, instances: new Set() });
            }
            const data = reworkActivities.get(activityId)!;
            data.count += count - 1;
            data.instances.add(instance.id);
          }
        }
      }
    }

    for (const [activityId, data] of reworkActivities) {
      const affectedPct = data.instances.size / instances.length * 100;
      causes.push({
        cause: `Rework detected in activity ${activityId}`,
        category: 'quality',
        confidence: Math.min(90, 50 + affectedPct * 2),
        evidence: [
          `${data.count} rework occurrences`,
          `Affects ${data.instances.size} instances (${affectedPct.toFixed(1)}%)`,
        ],
        contributingFactors: [
          'Quality issues requiring redo',
          'Incorrect initial execution',
          'Missing information',
          'Specification changes',
        ],
      });
    }

    return causes;
  }

  private async analyzeSLABreachCauses(instances: ProcessInstanceEntity[]): Promise<RootCauseAnalysisResult['rootCauses']> {
    const causes: RootCauseAnalysisResult['rootCauses'] = [];

    const breachedInstances = instances.filter(i =>
      i.durationSeconds && i.durationSeconds > 86400 // > 24 hours
    );

    if (breachedInstances.length === 0) return causes;

    const breachRate = breachedInstances.length / instances.length * 100;

    causes.push({
      cause: 'SLA breach - cycle time exceeds target',
      category: 'process',
      confidence: Math.min(95, 60 + breachRate),
      evidence: [
        `${breachRate.toFixed(1)}% of instances breached SLA`,
        `Average breach duration: ${(breachedInstances.reduce((sum, i) => sum + (i.durationSeconds || 0), 0) / breachedInstances.length / 3600).toFixed(1)} hours`,
      ],
      contributingFactors: [
        'Process complexity',
        'Resource constraints',
        'Upstream delays',
        'Lack of monitoring',
      ],
    });

    return causes;
  }

  private async analyzeCostOverrunCauses(instances: ProcessInstanceEntity[]): Promise<RootCauseAnalysisResult['rootCauses']> {
    // Would integrate with cost data
    return [];
  }

  private async analyzeResourceConstraints(instances: ProcessInstanceEntity[]): Promise<RootCauseAnalysisResult['rootCauses']> {
    const causes: RootCauseAnalysisResult['rootCauses'] = [];

    const resourceUtilization = new Map<string, { totalTime: number; instances: Set<string> }>();

    for (const instance of instances) {
      if (instance.timeline?.activities) {
        for (const activity of instance.timeline.activities) {
          if (activity.resource && activity.duration) {
            if (!resourceUtilization.has(activity.resource)) {
              resourceUtilization.set(activity.resource, { totalTime: 0, instances: new Set() });
            }
            const data = resourceUtilization.get(activity.resource)!;
            data.totalTime += activity.duration;
            data.instances.add(instance.id);
          }
        }
      }
    }

    for (const [resource, data] of resourceUtilization) {
      const utilizationHours = data.totalTime / 3600;
      if (utilizationHours > 40) { // > 40 hours in period
        causes.push({
          cause: `Resource constraint: ${resource} overutilized`,
          category: 'resource',
          confidence: Math.min(85, 50 + utilizationHours / 10),
          evidence: [
            `${utilizationHours.toFixed(1)} hours of work in period`,
            `Serves ${data.instances.size} instances`,
          ],
          contributingFactors: [
            'Insufficient staffing',
            'Skill mismatch',
            'Peak demand',
            'Inefficient allocation',
          ],
        });
      }
    }

    return causes;
  }

  private async analyzeSystemIssues(instances: ProcessInstanceEntity[]): Promise<RootCauseAnalysisResult['rootCauses']> {
    // Would integrate with system monitoring
    return [];
  }

  private async analyzeDataQualityIssues(instances: ProcessInstanceEntity[]): Promise<RootCauseAnalysisResult['rootCauses']> {
    const causes: RootCauseAnalysisResult['rootCauses'] = [];

    // Check for missing data
    const missingAttributes = new Map<string, number>();
    for (const instance of instances) {
      if (!instance.attributes) missingAttributes.set('attributes', (missingAttributes.get('attributes') || 0) + 1);
      if (!instance.timeline) missingAttributes.set('timeline', (missingAttributes.get('timeline') || 0) + 1);
    }

    for (const [attr, count] of missingAttributes) {
      const pct = count / instances.length * 100;
      if (pct > 10) {
        causes.push({
          cause: `Missing ${attr} in ${pct.toFixed(1)}% of instances`,
          category: 'data',
          confidence: 80,
          evidence: [`${count} out of ${instances.length} instances missing ${attr}`],
          contributingFactors: ['Integration gaps', 'Manual entry errors', 'System migration issues'],
        });
      }
    }

    return causes;
  }

  private calculateImpact(
    instances: ProcessInstanceEntity[],
    issueType: string,
  ): RootCauseAnalysisResult['impact'] {
    const completedInstances = instances.filter(i => i.status === ProcessInstanceStatus.COMPLETED);
    const avgDelay = completedInstances.length > 0
      ? completedInstances.reduce((sum, i) => sum + (i.durationSeconds || 0), 0) / completedInstances.length
      : 0;

    return {
      instancesAffected: instances.length,
      avgDelay,
      costImpact: avgDelay * 0.5, // $0.5 per second delay (example)
      qualityImpact: issueType === 'rework' ? 20 : issueType === 'error' ? 15 : 5,
    };
  }

  private generateRecommendations(
    rootCauses: RootCauseAnalysisResult['rootCauses'],
    impact: RootCauseAnalysisResult['impact'],
  ): RootCauseAnalysisResult['recommendations'] {
    const recommendations: RootCauseAnalysisResult['recommendations'] = [];

    for (const cause of rootCauses.slice(0, 5)) { // Top 5 causes
      const priority = cause.confidence > 80 ? 'immediate' : cause.confidence > 60 ? 'short_term' : 'long_term';
      const effort = cause.category === 'system' ? 'high' : cause.category === 'process' ? 'medium' : 'low';

      recommendations.push({
        action: `Address: ${cause.cause}`,
        priority,
        effort,
        owner: this.getOwnerForCategory(cause.category),
        estimatedImpact: this.estimateImpact(cause, impact),
      });
    }

    return recommendations;
  }

  private getOwnerForCategory(category: string): string {
    const owners: Record<string, string> = {
      process: 'Process Owner',
      resource: 'Operations Manager',
      system: 'IT/Engineering',
      data: 'Data Team',
      external: 'Vendor Manager',
      policy: 'Compliance/Management',
      quality: 'Quality Manager',
    };
    return owners[category] || 'Process Owner';
  }

  private estimateImpact(cause: RootCauseAnalysisResult['rootCauses'][0], impact: RootCauseAnalysisResult['impact']): string {
    const reduction = cause.confidence / 100 * 0.5; // Up to 50% reduction
    return `~${(reduction * 100).toFixed(0)}% reduction in ${impact.instancesAffected} affected instances`;
  }

  private async findSimilarIssues(
    modelId: string,
    issueType: string,
    rootCauses: RootCauseAnalysisResult['rootCauses'],
  ): Promise<RootCauseAnalysisResult['similarIssues']> {
    // In production, query historical RCA database
    return [
      {
        issueId: 'rca_historical_1',
        description: 'Similar delay pattern in Q3 2023',
        similarity: 0.85,
      },
      {
        issueId: 'rca_historical_2',
        description: 'Resource constraint during peak season',
        similarity: 0.72,
      },
    ];
  }

  async performFiveWhys(
    problem: string,
    answers: string[],
  ): Promise<FiveWhysAnalysis> {
    if (answers.length !== 5) {
      throw new BadRequestException('Exactly 5 answers required for Five Whys analysis');
    }

    const whys: FiveWhysAnalysis['whys'] = answers.map((answer, index) => ({
      level: index + 1,
      question: index === 0 ? `Why ${problem}?` : `Why ${answers[index - 1]}?`,
      answer,
      evidence: [],
    }));

    return {
      problem,
      whys,
      rootCause: answers[4],
      correctiveActions: [
        `Implement fix for: ${answers[4]}`,
        `Add monitoring for: ${answers[3]}`,
        `Create prevention for: ${answers[2]}`,
      ],
    };
  }
}
