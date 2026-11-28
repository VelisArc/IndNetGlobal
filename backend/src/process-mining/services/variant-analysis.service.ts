import {
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, Repository } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';

import {
  ProcessModelEntity,
} from '../entities/process-model.entity';
import {
  ProcessInstanceEntity,
} from '../entities/process-instance.entity';
import {
  ProcessVariantEntity,
} from '../entities/process-variant.entity';

export interface VariantComparison {
  variantIds: string[];
  metrics: {
    frequency: Record<string, number>;
    avgDuration: Record<string, number>;
    complianceRate: Record<string, number>;
    automationRate: Record<string, number>;
    cost: Record<string, number>;
  };
  differences: Array<{
    type: 'activity' | 'sequence' | 'resource' | 'decision';
    description: string;
    variants: string[];
    impact: 'high' | 'medium' | 'low';
  }>;
  recommendation: string;
}

export interface VariantEvolution {
  variantId: string;
  period: { from: Date; to: Date };
  changes: Array<{
    date: Date;
    changeType: 'added_activity' | 'removed_activity' | 'reordered' | 'metric_shift';
    description: string;
    metricsBefore: any;
    metricsAfter: any;
  }>;
  trend: 'improving' | 'stable' | 'degrading';
}

@Injectable()
export class VariantAnalysisService {
  private readonly logger = new Logger(VariantAnalysisService.name);

  constructor(
    @InjectRepository(ProcessModelEntity)
    private readonly modelRepo: Repository<ProcessModelEntity>,
    @InjectRepository(ProcessInstanceEntity)
    private readonly instanceRepo: Repository<ProcessInstanceEntity>,
    @InjectRepository(ProcessVariantEntity)
    private readonly variantRepo: Repository<ProcessVariantEntity>,
    private readonly config: ConfigService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async compareVariants(modelId: string, variantIds: string[]): Promise<VariantComparison> {
    const model = await this.modelRepo.findOne({ where: { id: modelId } });
    if (!model) throw new NotFoundException('Process model not found');

    const variants = await this.variantRepo.findByIds(variantIds);
    if (variants.length !== variantIds.length) {
      throw new NotFoundException('One or more variants not found');
    }

    const metrics = {
      frequency: {} as Record<string, number>,
      avgDuration: {} as Record<string, number>,
      complianceRate: {} as Record<string, number>,
      automationRate: {} as Record<string, number>,
      cost: {} as Record<string, number>,
    };

    const differences: VariantComparison['differences'] = [];

    // Collect metrics
    for (const variant of variants) {
      metrics.frequency[variant.id] = variant.metrics.frequency;
      metrics.avgDuration[variant.id] = variant.metrics.avgDuration;
      metrics.complianceRate[variant.id] = variant.metrics.complianceRate;
      metrics.automationRate[variant.id] = variant.metrics.automationRate;
      metrics.cost[variant.id] = variant.metrics.avgCost || 0;
    }

    // Compare paths
    if (variants.length >= 2) {
      const pathDifferences = this.comparePaths(variants);
      differences.push(...pathDifferences);
    }

    // Compare metrics
    const metricDifferences = this.compareMetrics(variants, metrics);
    differences.push(...metricDifferences);

    // Generate recommendation
    const recommendation = this.generateRecommendation(variants, differences);

    return {
      variantIds,
      metrics,
      differences,
      recommendation,
    };
  }

  private comparePaths(variants: ProcessVariantEntity[]): VariantComparison['differences'] {
    const differences: VariantComparison['differences'] = [];

    // Compare each pair
    for (let i = 0; i < variants.length; i++) {
      for (let j = i + 1; j < variants.length; j++) {
        const v1 = variants[i];
        const v2 = variants[j];

        const activities1 = v1.path.activities.map(a => a.activityName);
        const activities2 = v2.path.activities.map(a => a.activityName);

        // Activities only in v1
        const onlyInV1 = activities1.filter(a => !activities2.includes(a));
        if (onlyInV1.length > 0) {
          differences.push({
            type: 'activity',
            description: `Activities in ${v1.name} but not in ${v2.name}: ${onlyInV1.join(', ')}`,
            variants: [v1.id, v2.id],
            impact: onlyInV1.length > 2 ? 'high' : 'medium',
          });
        }

        // Activities only in v2
        const onlyInV2 = activities2.filter(a => !activities1.includes(a));
        if (onlyInV2.length > 0) {
          differences.push({
            type: 'activity',
            description: `Activities in ${v2.name} but not in ${v1.name}: ${onlyInV2.join(', ')}`,
            variants: [v1.id, v2.id],
            impact: onlyInV2.length > 2 ? 'high' : 'medium',
          });
        }

        // Sequence differences (simplified)
        const commonActivities = activities1.filter(a => activities2.includes(a));
        if (commonActivities.length > 1) {
          const seq1 = commonActivities.map(a => activities1.indexOf(a));
          const seq2 = commonActivities.map(a => activities2.indexOf(a));

          const isReordered = seq1.some((v, i) => v !== seq2[i]);
          if (isReordered) {
            differences.push({
              type: 'sequence',
              description: `Activity sequence differs between ${v1.name} and ${v2.name}`,
              variants: [v1.id, v2.id],
              impact: 'medium',
            });
          }
        }
      }
    }

    return differences;
  }

  private compareMetrics(
    variants: ProcessVariantEntity[],
    metrics: VariantComparison['metrics'],
  ): VariantComparison['differences'] {
    const differences: VariantComparison['differences'] = [];

    // Duration comparison
    const durations = Object.entries(metrics.avgDuration);
    const maxDuration = Math.max(...durations.map(([, v]) => v));
    const minDuration = Math.min(...durations.map(([, v]) => v));

    if (maxDuration > minDuration * 2) {
      const slowest = durations.find(([, v]) => v === maxDuration)?.[0];
      const fastest = durations.find(([, v]) => v === minDuration)?.[0];
      differences.push({
        type: 'activity',
        description: `Duration varies significantly: ${fastest} (${minDuration.toFixed(0)}s) vs ${slowest} (${maxDuration.toFixed(0)}s)`,
        variants: [fastest!, slowest!],
        impact: 'high',
      });
    }

    // Compliance comparison
    const compliance = Object.entries(metrics.complianceRate);
    const minCompliance = Math.min(...compliance.map(([, v]) => v));
    if (minCompliance < 90) {
      const nonCompliant = compliance.find(([, v]) => v === minCompliance)?.[0];
      differences.push({
        type: 'activity',
        description: `Low compliance rate: ${nonCompliant} (${minCompliance.toFixed(1)}%)`,
        variants: [nonCompliant!],
        impact: 'high',
      });
    }

    // Automation rate comparison
    const automation = Object.entries(metrics.automationRate);
    const maxAuto = Math.max(...automation.map(([, v]) => v));
    const minAuto = Math.min(...automation.map(([, v]) => v));

    if (maxAuto - minAuto > 50) {
      differences.push({
        type: 'activity',
        description: `Automation rate varies: ${minAuto.toFixed(1)}% to ${maxAuto.toFixed(1)}%`,
        variants: automation.map(([k]) => k),
        impact: 'medium',
      });
    }

    return differences;
  }

  private generateRecommendation(
    variants: ProcessVariantEntity[],
    differences: VariantComparison['differences'],
  ): string {
    const highImpactCount = differences.filter(d => d.impact === 'high').length;
    const activityDiffs = differences.filter(d => d.type === 'activity').length;
    const sequenceDiffs = differences.filter(d => d.type === 'sequence').length;

    if (highImpactCount > 2) {
      return 'Significant differences detected. Consider consolidating variants and standardizing the process.';
    } else if (activityDiffs > 0) {
      return 'Activity-level differences found. Review variant-specific activities for standardization opportunities.';
    } else if (sequenceDiffs > 0) {
      return 'Sequence variations detected. Analyze if different sequences are necessary or can be unified.';
    } else {
      return 'Variants are relatively similar. Focus optimization on the most frequent variant.';
    }
  }

  async analyzeVariantEvolution(
    modelId: string,
    variantId: string,
    period: { from: Date; to: Date },
  ): Promise<VariantEvolution> {
    const model = await this.modelRepo.findOne({ where: { id: modelId } });
    if (!model) throw new NotFoundException('Process model not found');

    const variant = await this.variantRepo.findOne({ where: { id: variantId, processModelId: modelId } });
    if (!variant) throw new NotFoundException('Variant not found');

    // Get instances in period
    const instances = await this.instanceRepo.find({
      where: {
        processModelId: modelId,
        variantId,
        startTime: Between(period.from, period.to),
      },
      order: { startTime: 'ASC' },
    });

    // Group by time windows (weekly)
    const changes: VariantEvolution['changes'] = [];
    const windowMs = 7 * 86400000; // 1 week
    let windowStart = period.from;

    while (windowStart < period.to) {
      const windowEnd = new Date(Math.min(windowStart.getTime() + windowMs, period.to.getTime()));
      const windowInstances = instances.filter(i =>
        i.startTime >= windowStart && i.startTime < windowEnd
      );

      if (windowInstances.length > 0) {
        const avgDuration = windowInstances.reduce((sum, i) => sum + (i.durationSeconds || 0), 0) / windowInstances.length;
        const complianceRate = windowInstances.filter(i => i.conformanceScore && i.conformanceScore >= 80).length / windowInstances.length * 100;

        // Compare with previous window
        if (changes.length > 0) {
          const prev = changes[changes.length - 1];
          if (Math.abs(avgDuration - prev.metricsAfter.avgDuration) > prev.metricsAfter.avgDuration * 0.2) {
            changes.push({
              date: windowStart,
              changeType: 'metric_shift',
              description: `Average duration changed from ${prev.metricsAfter.avgDuration.toFixed(0)}s to ${avgDuration.toFixed(0)}s`,
              metricsBefore: prev.metricsAfter,
              metricsAfter: { avgDuration, complianceRate },
            });
          }
        }

        changes.push({
          date: windowStart,
          changeType: 'metric_shift',
          description: `Window metrics: avg duration ${avgDuration.toFixed(0)}s, compliance ${complianceRate.toFixed(1)}%`,
          metricsBefore: changes.length > 0 ? changes[changes.length - 1].metricsAfter : { avgDuration, complianceRate },
          metricsAfter: { avgDuration, complianceRate },
        });
      }

      windowStart = windowEnd;
    }

    // Determine trend
    const recentChanges = changes.slice(-4);
    let trend: VariantEvolution['trend'] = 'stable';
    if (recentChanges.length >= 2) {
      const first = recentChanges[0].metricsAfter.avgDuration;
      const last = recentChanges[recentChanges.length - 1].metricsAfter.avgDuration;
      if (last > first * 1.1) trend = 'degrading';
      else if (last < first * 0.9) trend = 'improving';
    }

    return {
      variantId,
      period,
      changes,
      trend,
    };
  }

  async getHappyPath(modelId: string): Promise<ProcessVariantEntity | null> {
    const variants = await this.variantRepo.find({
      where: { processModelId: modelId, isHappyPath: true },
    });
    return variants[0] || null;
  }

  async getVariantStatistics(modelId: string): Promise<{
    totalVariants: number;
    happyPathVariant?: string;
    coverage: number; // % of instances covered by top variants
    topVariants: Array<{
      id: string;
      name: string;
      frequency: number;
      percentage: number;
      avgDuration: number;
      complianceRate: number;
      isHappyPath: boolean;
    }>;
    longTailVariants: number; // variants with < 1% frequency
  }> {
    const variants = (await this.variantRepo.find({ where: { processModelId: modelId } }))
      .sort((a, b) => b.metrics.frequency - a.metrics.frequency);

    const totalInstances = variants.reduce((sum, v) => sum + v.metrics.frequency, 0);
    const topVariants = variants.slice(0, 5).map(v => ({
      id: v.id,
      name: v.name,
      frequency: v.metrics.frequency,
      percentage: v.metrics.percentage,
      avgDuration: v.metrics.avgDuration,
      complianceRate: v.metrics.complianceRate,
      isHappyPath: v.isHappyPath,
    }));

    const coveredInstances = topVariants.reduce((sum, v) => sum + v.frequency, 0);
    const longTailVariants = variants.filter(v => v.metrics.percentage < 1).length;

    return {
      totalVariants: variants.length,
      happyPathVariant: variants.find(v => v.isHappyPath)?.id,
      coverage: totalInstances > 0 ? (coveredInstances / totalInstances) * 100 : 0,
      topVariants,
      longTailVariants,
    };
  }
}
