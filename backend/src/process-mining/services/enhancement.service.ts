import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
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
import {
  ProcessAnalyticsEntity,
  AnalyticsType,
  AnalyticsStatus,
} from '../entities/process-analytics.entity';

export interface EnhancementRecommendation {
  id: string;
  type: 'eliminate' | 'automate' | 'parallelize' | 'standardize' | 'simplify' | 'add_control' | 'reduce_handoffs';
  title: string;
  description: string;
  impact: 'high' | 'medium' | 'low';
  effort: 'high' | 'medium' | 'low';
  affectedActivities: string[];
  affectedVariants: string[];
  expectedBenefits: {
    timeReduction?: number; // percentage
    costReduction?: number; // percentage
    qualityImprovement?: number; // percentage
    complianceImprovement?: number; // percentage
  };
  prerequisites: string[];
  risks: string[];
  implementationSteps: string[];
  estimatedROI: number; // months
}

export interface ProcessImprovementPlan {
  modelId: string;
  generatedAt: Date;
  recommendations: EnhancementRecommendation[];
  prioritizedRoadmap: Array<{
    phase: number;
    recommendations: string[];
    estimatedDuration: string;
    dependencies: string[];
  }>;
  totalEstimatedBenefits: {
    timeReduction: number;
    costReduction: number;
    qualityImprovement: number;
  };
}

@Injectable()
export class EnhancementService {
  private readonly logger = new Logger(EnhancementService.name);

  constructor(
    @InjectRepository(ProcessModelEntity)
    private readonly modelRepo: Repository<ProcessModelEntity>,
    @InjectRepository(ProcessInstanceEntity)
    private readonly instanceRepo: Repository<ProcessInstanceEntity>,
    @InjectRepository(ProcessVariantEntity)
    private readonly variantRepo: Repository<ProcessVariantEntity>,
    @InjectRepository(ProcessAnalyticsEntity)
    private readonly analyticsRepo: Repository<ProcessAnalyticsEntity>,
    private readonly dataSource: DataSource,
    private readonly config: ConfigService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async generateImprovementPlan(modelId: string): Promise<ProcessImprovementPlan> {
    const model = await this.modelRepo.findOne({ where: { id: modelId } });
    if (!model) throw new NotFoundException('Process model not found');

    const variants = await this.variantRepo.find({ where: { processModelId: modelId } });
    const instances = await this.instanceRepo.find({ where: { processModelId: modelId } });

    const recommendations: EnhancementRecommendation[] = [];

    // Analyze each variant for improvement opportunities
    for (const variant of variants) {
      const variantRecommendations = await this.analyzeVariant(model, variant, instances);
      recommendations.push(...variantRecommendations);
    }

    // Cross-variant analysis
    const crossVariantRecommendations = await this.analyzeCrossVariant(model, variants, instances);
    recommendations.push(...crossVariantRecommendations);

    // Prioritize recommendations
    const prioritized = this.prioritizeRecommendations(recommendations);

    // Build roadmap
    const roadmap = this.buildRoadmap(prioritized);

    // Calculate total benefits
    const totalBenefits = this.calculateTotalBenefits(prioritized);

    return {
      modelId,
      generatedAt: new Date(),
      recommendations: prioritized,
      prioritizedRoadmap: roadmap,
      totalEstimatedBenefits: totalBenefits,
    };
  }

  private async analyzeVariant(
    model: ProcessModelEntity,
    variant: ProcessVariantEntity,
    instances: ProcessInstanceEntity[],
  ): Promise<EnhancementRecommendation[]> {
    const recommendations: EnhancementRecommendation[] = [];

    // Check for rework
    if (variant.characteristics?.hasRework) {
      recommendations.push({
        id: `elim_rework_${variant.id}_${Date.now()}`,
        type: 'eliminate',
        title: 'Eliminate Rework Loop',
        description: `Variant "${variant.name}" contains rework activities that increase cycle time and cost.`,
        impact: 'high',
        effort: 'medium',
        affectedActivities: variant.characteristics.uniqueActivities,
        affectedVariants: [variant.id],
        expectedBenefits: {
          timeReduction: 15,
          costReduction: 10,
          qualityImprovement: 20,
        },
        prerequisites: ['Root cause analysis of rework', 'Stakeholder alignment'],
        risks: ['May require process redesign', 'Change management needed'],
        implementationSteps: [
          'Identify specific rework activities',
          'Analyze root causes (quality, communication, system)',
          'Design target process without rework',
          'Pilot with subset of cases',
          'Roll out with monitoring',
        ],
        estimatedROI: 3,
      });
    }

    // Check for long-running activities
    const longActivities = variant.path.activities.filter(a => {
      // In production, check actual durations from instances
      return false; // Placeholder
    });

    // Check for manual activities that could be automated
    if (variant.characteristics?.hasManualIntervention && !variant.characteristics?.hasAutomation) {
      recommendations.push({
        id: `auto_manual_${variant.id}_${Date.now()}`,
        type: 'automate',
        title: 'Automate Manual Activities',
        description: `Variant "${variant.name}" has manual activities that could be automated.`,
        impact: 'high',
        effort: 'medium',
        affectedActivities: variant.characteristics.uniqueActivities,
        affectedVariants: [variant.id],
        expectedBenefits: {
          timeReduction: 40,
          costReduction: 30,
          qualityImprovement: 15,
        },
        prerequisites: ['Activity analysis', 'Technology selection', 'ROI validation'],
        risks: ['Integration complexity', 'Exception handling'],
        implementationSteps: [
          'Identify automatable activities',
          'Select automation technology (RPA, AI, workflow)',
          'Build and test automation',
          'Deploy with human-in-the-loop',
          'Monitor and optimize',
        ],
        estimatedROI: 6,
      });
    }

    // Check for parallelization opportunities
    const parallelizable = this.findParallelizableActivities(variant);
    if (parallelizable.length > 0) {
      recommendations.push({
        id: `parallel_${variant.id}_${Date.now()}`,
        type: 'parallelize',
        title: 'Parallelize Sequential Activities',
        description: `Activities ${parallelizable.join(', ')} can be executed in parallel.`,
        impact: 'medium',
        effort: 'low',
        affectedActivities: parallelizable,
        affectedVariants: [variant.id],
        expectedBenefits: {
          timeReduction: 25,
        },
        prerequisites: ['Dependency analysis', 'Resource availability'],
        risks: ['Resource contention', 'Synchronization complexity'],
        implementationSteps: [
          'Verify no data dependencies',
          'Ensure resource availability',
          'Redesign process flow',
          'Test parallel execution',
          'Monitor for conflicts',
        ],
        estimatedROI: 2,
      });
    }

    // Check for standardization opportunities
    if (variant.metrics.complianceRate < 90) {
      recommendations.push({
        id: `standardize_${variant.id}_${Date.now()}`,
        type: 'standardize',
        title: 'Standardize Process Execution',
        description: `Variant "${variant.name}" has low compliance rate (${variant.metrics.complianceRate.toFixed(1)}%).`,
        impact: 'high',
        effort: 'medium',
        affectedActivities: variant.characteristics.uniqueActivities,
        affectedVariants: [variant.id],
        expectedBenefits: {
          complianceImprovement: 95 - variant.metrics.complianceRate,
          qualityImprovement: 10,
        },
        prerequisites: ['Define standard process', 'Training program'],
        risks: ['Resistance to change', 'Exception handling'],
        implementationSteps: [
          'Document standard operating procedures',
          'Create training materials',
          'Train all process participants',
          'Implement compliance monitoring',
          'Continuous improvement cycle',
        ],
        estimatedROI: 4,
      });
    }

    return recommendations;
  }

  private findParallelizableActivities(variant: ProcessVariantEntity): string[] {
    // Simplified: find activities that don't have data dependencies
    // In production, analyze data flow between activities
    return variant.path.activities
      .filter((a, i) => i > 0 && i < variant.path.activities.length - 1)
      .slice(0, 2)
      .map(a => a.activityName);
  }

  private async analyzeCrossVariant(
    model: ProcessModelEntity,
    variants: ProcessVariantEntity[],
    instances: ProcessInstanceEntity[],
  ): Promise<EnhancementRecommendation[]> {
    const recommendations: EnhancementRecommendation[] = [];

    // Find common activities across variants that could be standardized
    const allActivities = new Map<string, { count: number; variants: string[] }>();
    for (const variant of variants) {
      for (const activity of variant.characteristics?.uniqueActivities || []) {
        if (!allActivities.has(activity)) {
          allActivities.set(activity, { count: 0, variants: [] });
        }
        const data = allActivities.get(activity)!;
        data.count++;
        data.variants.push(variant.id);
      }
    }

    // Activities in many variants but executed differently
    for (const [activity, data] of allActivities) {
      if (data.count > variants.length * 0.5) {
        // Check if execution differs
        recommendations.push({
          id: `standardize_${activity}_${Date.now()}`,
          type: 'standardize',
          title: `Standardize "${activity}" Across Variants`,
          description: `Activity "${activity}" appears in ${data.count} variants with potentially different execution.`,
          impact: 'medium',
          effort: 'medium',
          affectedActivities: [activity],
          affectedVariants: data.variants,
          expectedBenefits: {
            qualityImprovement: 10,
            complianceImprovement: 15,
          },
          prerequisites: ['Cross-variant analysis', 'Stakeholder workshop'],
          risks: ['Variant-specific requirements'],
          implementationSteps: [
            'Compare execution across variants',
            'Design unified approach',
            'Validate with all variant owners',
            'Implement with feature flags',
            'Monitor adoption',
          ],
          estimatedROI: 6,
        });
      }
    }

    // Handoff reduction between activities
    const handoffs = this.analyzeHandoffs(variants);
    if (handoffs.length > 0) {
      recommendations.push({
        id: `reduce_handoffs_${Date.now()}`,
        type: 'reduce_handoffs',
        title: 'Reduce Process Handoffs',
        description: `${handoffs.length} handoff points identified that could be streamlined.`,
        impact: 'medium',
        effort: 'high',
        affectedActivities: handoffs.flatMap(h => [h.from, h.to]),
        affectedVariants: variants.map(v => v.id),
        expectedBenefits: {
          timeReduction: 20,
          qualityImprovement: 15,
        },
        prerequisites: ['Organizational alignment', 'System integration'],
        risks: ['Change management', 'Accountability clarity'],
        implementationSteps: [
          'Map all handoffs',
          'Identify consolidation opportunities',
          'Redesign roles/responsibilities',
          'Implement shared systems',
          'Train on new workflow',
        ],
        estimatedROI: 12,
      });
    }

    return recommendations;
  }

  private analyzeHandoffs(variants: ProcessVariantEntity[]): Array<{ from: string; to: string; frequency: number }> {
    const handoffs = new Map<string, number>();

    for (const variant of variants) {
      for (let i = 0; i < variant.path.activities.length - 1; i++) {
        const from = variant.path.activities[i].activityName;
        const to = variant.path.activities[i + 1].activityName;
        // Check if different resources/roles
        const key = `${from}->${to}`;
        handoffs.set(key, (handoffs.get(key) || 0) + variant.metrics.frequency);
      }
    }

    return Array.from(handoffs.entries())
      .map(([key, frequency]) => {
        const [from, to] = key.split('->');
        return { from, to, frequency };
      })
      .filter(h => h.frequency > 10) // Threshold
      .sort((a, b) => b.frequency - a.frequency);
  }

  private prioritizeRecommendations(recommendations: EnhancementRecommendation[]): EnhancementRecommendation[] {
    // Score based on impact, effort, and ROI
    const impactScores = { high: 3, medium: 2, low: 1 };
    const effortScores = { high: 1, medium: 2, low: 3 }; // Inverted: lower effort = higher score

    return recommendations
      .map(r => ({
        ...r,
        priorityScore: impactScores[r.impact] * effortScores[r.effort] * (12 / Math.max(1, r.estimatedROI)),
      }))
      .sort((a, b) => b.priorityScore - a.priorityScore)
      .map(({ priorityScore, ...r }) => r);
  }

  private buildRoadmap(recommendations: EnhancementRecommendation[]): ProcessImprovementPlan['prioritizedRoadmap'] {
    const phases: ProcessImprovementPlan['prioritizedRoadmap'] = [];
    let currentPhase = 1;
    let phaseRecommendations: string[] = [];
    let phaseEffort = 0;

    for (const rec of recommendations) {
      const effortPoints = { high: 3, medium: 2, low: 1 }[rec.effort];

      if (phaseEffort + effortPoints > 5 && phaseRecommendations.length > 0) {
        phases.push({
          phase: currentPhase++,
          recommendations: phaseRecommendations,
          estimatedDuration: `${phaseEffort * 2} weeks`,
          dependencies: [],
        });
        phaseRecommendations = [];
        phaseEffort = 0;
      }

      phaseRecommendations.push(rec.id);
      phaseEffort += effortPoints;
    }

    if (phaseRecommendations.length > 0) {
      phases.push({
        phase: currentPhase,
        recommendations: phaseRecommendations,
        estimatedDuration: `${phaseEffort * 2} weeks`,
        dependencies: [],
      });
    }

    return phases;
  }

  private calculateTotalBenefits(recommendations: EnhancementRecommendation[]): ProcessImprovementPlan['totalEstimatedBenefits'] {
    // Simplified: average benefits weighted by impact
    const highImpact = recommendations.filter(r => r.impact === 'high').length;
    const mediumImpact = recommendations.filter(r => r.impact === 'medium').length;
    const lowImpact = recommendations.filter(r => r.impact === 'low').length;

    return {
      timeReduction: Math.min(60, highImpact * 15 + mediumImpact * 8 + lowImpact * 3),
      costReduction: Math.min(50, highImpact * 12 + mediumImpact * 6 + lowImpact * 2),
      qualityImprovement: Math.min(40, highImpact * 10 + mediumImpact * 5 + lowImpact * 2),
    };
  }

  // Analytics
  async runAnalytics(
    modelId: string,
    type: AnalyticsType,
    configuration: any,
    createdBy: string,
  ): Promise<ProcessAnalyticsEntity> {
    const model = await this.modelRepo.findOne({ where: { id: modelId } });
    if (!model) throw new NotFoundException('Process model not found');

    const analytics = this.analyticsRepo.create({
      processModelId: modelId,
      type,
      name: `${type} Analysis - ${new Date().toISOString().split('T')[0]}`,
      configuration,
      status: AnalyticsStatus.RUNNING,
      createdBy,
      startedAt: new Date(),
    });

    const saved = await this.analyticsRepo.save(analytics);

    // Run analytics asynchronously
    this.executeAnalyticsAsync(saved.id, type, configuration);

    return saved;
  }

  private async executeAnalyticsAsync(
    analyticsId: string,
    type: AnalyticsType,
    configuration: any,
  ): Promise<void> {
    const analytics = await this.analyticsRepo.findOne({ where: { id: analyticsId } });
    if (!analytics) return;

    try {
      let result: any = {};

      switch (type) {
        case AnalyticsType.PERFORMANCE:
          result = await this.runPerformanceAnalytics(analytics.processModelId, configuration);
          break;
        case AnalyticsType.CONFORMANCE:
          result = await this.runConformanceAnalytics(analytics.processModelId, configuration);
          break;
        case AnalyticsType.VARIANT:
          result = await this.runVariantAnalytics(analytics.processModelId, configuration);
          break;
        case AnalyticsType.BOTTLENECK:
          result = await this.runBottleneckAnalytics(analytics.processModelId, configuration);
          break;
        case AnalyticsType.RESOURCE:
          result = await this.runResourceAnalytics(analytics.processModelId, configuration);
          break;
        case AnalyticsType.TREND:
          result = await this.runTrendAnalytics(analytics.processModelId, configuration);
          break;
        default:
          result = { summary: {}, details: [], insights: [] };
      }

      analytics.result = result;
      analytics.status = AnalyticsStatus.COMPLETED;
      analytics.completedAt = new Date();
      analytics.executionTimeSeconds =
        (analytics.completedAt.getTime() - analytics.startedAt!.getTime()) / 1000;
      analytics.progressPercent = 100;

      await this.analyticsRepo.save(analytics);
      this.eventEmitter.emit('process_mining.analytics_completed', { analyticsId, type });
    } catch (error) {
      this.logger.error(`Analytics ${analyticsId} failed:`, error);
      analytics.status = AnalyticsStatus.FAILED;
      analytics.errorMessage = error.message;
      analytics.completedAt = new Date();
      await this.analyticsRepo.save(analytics);
    }
  }

  private async runPerformanceAnalytics(modelId: string, config: any): Promise<any> {
    // Delegate to PerformanceAnalysisService
    return { summary: {}, details: [], insights: [], charts: [] };
  }

  private async runConformanceAnalytics(modelId: string, config: any): Promise<any> {
    return { summary: {}, details: [], insights: [], charts: [] };
  }

  private async runVariantAnalytics(modelId: string, config: any): Promise<any> {
    return { summary: {}, details: [], insights: [], charts: [] };
  }

  private async runBottleneckAnalytics(modelId: string, config: any): Promise<any> {
    return { summary: {}, details: [], insights: [], charts: [] };
  }

  private async runResourceAnalytics(modelId: string, config: any): Promise<any> {
    return { summary: {}, details: [], insights: [], charts: [] };
  }

  private async runTrendAnalytics(modelId: string, config: any): Promise<any> {
    return { summary: {}, details: [], insights: [], charts: [] };
  }

  async getAnalytics(modelId: string, analyticsId: string): Promise<ProcessAnalyticsEntity> {
    const analytics = await this.analyticsRepo.findOne({ where: { id: analyticsId, processModelId: modelId } });
    if (!analytics) throw new NotFoundException('Analytics not found');
    return analytics;
  }

  async listAnalytics(modelId: string, filters: { type?: AnalyticsType; status?: AnalyticsStatus } = {}): Promise<ProcessAnalyticsEntity[]> {
    const qb = this.analyticsRepo.createQueryBuilder('a').where('a.processModelId = :modelId', { modelId });
    if (filters.type) qb.andWhere('a.type = :type', { type: filters.type });
    if (filters.status) qb.andWhere('a.status = :status', { status: filters.status });
    return qb.orderBy('a.createdAt', 'DESC').getMany();
  }
}
