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
} from '../entities/process-instance.entity';
import {
  ProcessEventEntity,
} from '../entities/process-event.entity';
import {
  ProcessVariantEntity,
} from '../entities/process-variant.entity';

export enum AutomationType {
  RPA = 'rpa',
  AI_ML = 'ai_ml',
  WORKFLOW = 'workflow',
  INTEGRATION = 'integration',
  CHATBOT = 'chatbot',
  DOCUMENT_PROCESSING = 'document_processing',
  DECISION_AUTOMATION = 'decision_automation',
}

export interface AutomationCandidate {
  id: string;
  activityId: string;
  activityName: string;
  variantIds: string[];
  automationType: AutomationType;
  automationPotential: number; // 0-100
  frequency: number;
  avgDuration: number;
  manualEffortHours: number;
  errorRate: number;
  complexity: 'low' | 'medium' | 'high';
  estimatedAnnualSavings: number;
  estimatedImplementationCost: number;
  roiMonths: number;
  prerequisites: string[];
  risks: string[];
  recommendedTools: string[];
  businessCase: {
    problemStatement: string;
    solution: string;
    benefits: string[];
    assumptions: string[];
  };
}

export interface AutomationPortfolio {
  modelId: string;
  generatedAt: Date;
  candidates: AutomationCandidate[];
  summary: {
    totalCandidates: number;
    byType: Record<AutomationType, number>;
    byComplexity: Record<string, number>;
    totalAnnualSavings: number;
    totalImplementationCost: number;
    avgROI: number;
    quickWins: number; // low complexity, high potential
  };
  roadmap: Array<{
    phase: number;
    name: string;
    candidates: string[];
    estimatedDuration: string;
    dependencies: string[];
  }>;
}

@Injectable()
export class AutomationDiscoveryService {
  private readonly logger = new Logger(AutomationDiscoveryService.name);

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

  async discoverAutomationOpportunities(modelId: string): Promise<AutomationPortfolio> {
    const model = await this.modelRepo.findOne({ where: { id: modelId } });
    if (!model) throw new NotFoundException('Process model not found');

    const variants = await this.variantRepo.find({ where: { processModelId: modelId } });
    const instances = await this.instanceRepo.find({ where: { processModelId: modelId } });

    const candidates: AutomationCandidate[] = [];

    // Analyze each variant for automation opportunities
    for (const variant of variants) {
      const variantCandidates = await this.analyzeVariantForAutomation(model, variant, instances);
      candidates.push(...variantCandidates);
    }

    // Cross-variant analysis
    const crossVariantCandidates = await this.analyzeCrossVariantAutomation(model, variants, instances);
    candidates.push(...crossVariantCandidates);

    // Prioritize
    const prioritized = this.prioritizeCandidates(candidates);

    // Build portfolio
    const portfolio = this.buildPortfolio(modelId, prioritized);

    this.eventEmitter.emit('process_mining.automation_discovered', {
      modelId,
      candidateCount: prioritized.length
    });

    return portfolio;
  }

  private async analyzeVariantForAutomation(
    model: ProcessModelEntity,
    variant: ProcessVariantEntity,
    instances: ProcessInstanceEntity[],
  ): Promise<AutomationCandidate[]> {
    const candidates: AutomationCandidate[] = [];

    // Filter instances for this variant
    const variantInstances = instances.filter(i => i.variantId === variant.id);

    for (const activity of variant.path.activities) {
      const activityInstances = variantInstances.filter(i =>
        i.timeline?.activities?.some(a => a.activityId === activity.activityId)
      );

      if (activityInstances.length === 0) continue;

      // Calculate automation potential
      const potential = this.calculateAutomationPotential(activity, activityInstances, variant);

      if (potential > 30) { // Threshold
        const candidate = this.createAutomationCandidate(
          activity,
          variant,
          activityInstances,
          potential,
        );
        candidates.push(candidate);
      }
    }

    return candidates;
  }

  private calculateAutomationPotential(
    activity: any,
    instances: ProcessInstanceEntity[],
    variant: ProcessVariantEntity,
  ): number {
    let score = 0;

    // Frequency factor (0-30 points)
    const frequency = instances.length;
    score += Math.min(30, frequency / 10);

    // Duration factor (0-20 points)
    const avgDuration = instances.reduce((sum, i) => {
      const act = i.timeline?.activities?.find(a => a.activityId === activity.activityId);
      return sum + (act?.duration || 0);
    }, 0) / instances.length;
    score += Math.min(20, avgDuration / 1800); // 30 min = 20 points

    // Manual effort factor (0-20 points)
    const manualActivities = instances.filter(i => {
      const act = i.timeline?.activities?.find(a => a.activityId === activity.activityId);
      return act && !this.isAutomated(act);
    }).length;
    const manualRatio = manualActivities / instances.length;
    score += manualRatio * 20;

    // Error rate factor (0-15 points)
    const errorCount = instances.filter(i =>
      i.timeline?.activities?.some(a => a.activityId === activity.activityId && a.status === 'failed')
    ).length;
    const errorRate = errorCount / instances.length;
    score += errorRate * 15;

    // Standardization factor (0-15 points)
    const variantMetrics = variant.metrics;
    const complianceBonus = (variantMetrics.complianceRate / 100) * 15;
    score += complianceBonus;

    return Math.min(100, score);
  }

  private isAutomated(activity: any): boolean {
    // Check if activity is already automated
    return activity.resource?.includes('system') ||
           activity.resource?.includes('bot') ||
           activity.resource?.includes('api');
  }

  private createAutomationCandidate(
    activity: any,
    variant: ProcessVariantEntity,
    instances: ProcessInstanceEntity[],
    potential: number,
  ): AutomationCandidate {
    const frequency = instances.length;
    const avgDuration = instances.reduce((sum, i) => {
      const act = i.timeline?.activities?.find(a => a.activityId === activity.activityId);
      return sum + (act?.duration || 0);
    }, 0) / instances.length;

    const manualEffortHours = (avgDuration / 3600) * frequency / 12; // Monthly hours
    const errorRate = instances.filter(i =>
      i.timeline?.activities?.some(a => a.activityId === activity.activityId && a.status === 'failed')
    ).length / instances.length;

    // Determine automation type
    const automationType = this.determineAutomationType(activity, instances);
    const complexity = this.assessComplexity(activity, instances, automationType);

    // Estimate costs and savings
    const hourlyCost = 25; // $25/hour fully loaded
    const annualManualCost = manualEffortHours * 12 * hourlyCost;
    const automationReduction = potential / 100;
    const estimatedAnnualSavings = annualManualCost * automationReduction * 0.8; // 80% achievable
    const estimatedImplementationCost = this.estimateImplementationCost(automationType, complexity);
    const roiMonths = estimatedImplementationCost / (estimatedAnnualSavings / 12);

    return {
      id: `auto_${activity.activityId}_${variant.id}_${Date.now()}`,
      activityId: activity.activityId,
      activityName: activity.activityName,
      variantIds: [variant.id],
      automationType,
      automationPotential: Math.round(potential),
      frequency,
      avgDuration,
      manualEffortHours: Math.round(manualEffortHours),
      errorRate: Math.round(errorRate * 100),
      complexity,
      estimatedAnnualSavings: Math.round(estimatedAnnualSavings),
      estimatedImplementationCost: Math.round(estimatedImplementationCost),
      roiMonths: Math.round(roiMonths),
      prerequisites: this.getPrerequisites(automationType, complexity),
      risks: this.getRisks(automationType, complexity),
      recommendedTools: this.getRecommendedTools(automationType),
      businessCase: {
        problemStatement: `Manual execution of "${activity.activityName}" consumes ${manualEffortHours.toFixed(0)} hours/month with ${(errorRate * 100).toFixed(1)}% error rate.`,
        solution: `Implement ${automationType} automation for ${activity.activityName}`,
        benefits: [
          `Reduce manual effort by ${(automationReduction * 100).toFixed(0)}%`,
          `Reduce errors by ${(automationReduction * 80).toFixed(0)}%`,
          `Free up ${(manualEffortHours * automationReduction).toFixed(0)} hours/month for value-added work`,
        ],
        assumptions: [
          'Process remains stable',
          'Exception rate < 10%',
          'Integration APIs available',
        ],
      },
    };
  }

  private determineAutomationType(activity: any, instances: ProcessInstanceEntity[]): AutomationType {
    // Check activity characteristics
    const hasDecision = instances.some(i =>
      i.timeline?.activities?.some(a => a.activityId === activity.activityId && a.metadata?.hasDecision)
    );
    const hasDocument = instances.some(i =>
      i.timeline?.activities?.some(a => a.activityId === activity.activityId && a.metadata?.hasDocument)
    );
    const isRepetitive = instances.length > 50;
    const isRuleBased = !hasDecision;

    if (hasDocument) return AutomationType.DOCUMENT_PROCESSING;
    if (hasDecision && isRuleBased) return AutomationType.DECISION_AUTOMATION;
    if (isRepetitive && isRuleBased) return AutomationType.RPA;
    if (hasDecision) return AutomationType.AI_ML;
    return AutomationType.WORKFLOW;
  }

  private assessComplexity(
    activity: any,
    instances: ProcessInstanceEntity[],
    type: AutomationType,
  ): 'low' | 'medium' | 'high' {
    let complexityScore = 0;

    // Number of systems involved
    const systems = new Set<string>();
    for (const instance of instances) {
      const act = instance.timeline?.activities?.find(a => a.activityId === activity.activityId);
      if (act?.metadata?.systems) {
        act.metadata.systems.forEach((s: string) => systems.add(s));
      }
    }
    complexityScore += systems.size * 10;

    // Data complexity
    const hasComplexData = instances.some(i =>
      i.timeline?.activities?.some(a => a.activityId === activity.activityId && a.metadata?.complexData)
    );
    if (hasComplexData) complexityScore += 20;

    // Exception handling
    const exceptionRate = instances.filter(i =>
      i.timeline?.activities?.some(a => a.activityId === activity.activityId && a.status === 'failed')
    ).length / instances.length;
    complexityScore += exceptionRate * 50;

    // Integration points
    const integrations = new Set<string>();
    for (const instance of instances) {
      const act = instance.timeline?.activities?.find(a => a.activityId === activity.activityId);
      if (act?.metadata?.integrations) {
        act.metadata.integrations.forEach((i: string) => integrations.add(i));
      }
    }
    complexityScore += integrations.size * 15;

    if (complexityScore < 30) return 'low';
    if (complexityScore < 60) return 'medium';
    return 'high';
  }

  private estimateImplementationCost(type: AutomationType, complexity: string): number {
    const baseCosts: Record<AutomationType, number> = {
      [AutomationType.RPA]: 15000,
      [AutomationType.AI_ML]: 50000,
      [AutomationType.WORKFLOW]: 25000,
      [AutomationType.INTEGRATION]: 30000,
      [AutomationType.CHATBOT]: 20000,
      [AutomationType.DOCUMENT_PROCESSING]: 35000,
      [AutomationType.DECISION_AUTOMATION]: 40000,
    };

    const complexityMultiplier = { low: 1, medium: 2, high: 4 }[complexity];
    return baseCosts[type] * complexityMultiplier;
  }

  private getPrerequisites(type: AutomationType, complexity: string): string[] {
    const base = ['Process documentation', 'Stakeholder buy-in', 'Test environment'];

    const typeSpecific: Record<AutomationType, string[]> = {
      [AutomationType.RPA]: ['API access to target systems', 'Stable UI/selectors'],
      [AutomationType.AI_ML]: ['Training data', 'ML infrastructure', 'Model governance'],
      [AutomationType.WORKFLOW]: ['Workflow engine', 'Process modeling'],
      [AutomationType.INTEGRATION]: ['API documentation', 'Authentication setup'],
      [AutomationType.CHATBOT]: ['Knowledge base', 'NLP training data'],
      [AutomationType.DOCUMENT_PROCESSING]: ['Document samples', 'OCR accuracy validation'],
      [AutomationType.DECISION_AUTOMATION]: ['Decision rules documentation', 'Exception handling design'],
    };

    const complexitySpecific: Record<string, string[]> = {
      low: [],
      medium: ['Integration testing', 'Exception handling design'],
      high: ['Phased rollout plan', 'Change management', 'Rollback procedures'],
    };

    return [...base, ...typeSpecific[type], ...complexitySpecific[complexity]];
  }

  private getRisks(type: AutomationType, complexity: string): string[] {
    const baseRisks = ['Process changes break automation', 'Exception handling gaps'];

    const typeRisks: Record<AutomationType, string[]> = {
      [AutomationType.RPA]: ['UI changes break bots', 'Screen resolution issues'],
      [AutomationType.AI_ML]: ['Model drift', 'Bias in decisions', 'Explainability requirements'],
      [AutomationType.WORKFLOW]: ['Workflow engine limitations', 'State management complexity'],
      [AutomationType.INTEGRATION]: ['API version changes', 'Rate limiting', 'Data format changes'],
      [AutomationType.CHATBOT]: ['Misunderstanding user intent', 'Escalation failures'],
      [AutomationType.DOCUMENT_PROCESSING]: ['Poor scan quality', 'Layout variations', 'Handwriting recognition'],
      [AutomationType.DECISION_AUTOMATION]: ['Rule conflicts', 'Regulatory compliance', 'Audit trail'],
    };

    const complexityRisks: Record<string, string[]> = {
      low: [],
      medium: ['Integration complexity', 'Testing coverage'],
      high: ['Project timeline risk', 'Resource availability', 'Change management resistance'],
    };

    return [...baseRisks, ...typeRisks[type], ...complexityRisks[complexity]];
  }

  private getRecommendedTools(type: AutomationType): string[] {
    const tools: Record<AutomationType, string[]> = {
      [AutomationType.RPA]: ['UiPath', 'Automation Anywhere', 'Blue Prism', 'Power Automate Desktop'],
      [AutomationType.AI_ML]: ['Azure ML', 'AWS SageMaker', 'Google Vertex AI', 'Databricks', 'Custom PyTorch/TensorFlow'],
      [AutomationType.WORKFLOW]: ['Camunda', 'Zeebe', 'Temporal', 'Apache Airflow', 'n8n'],
      [AutomationType.INTEGRATION]: ['MuleSoft', 'Apigee', 'Zapier', 'Workato', 'Custom APIs'],
      [AutomationType.CHATBOT]: ['Dialogflow', 'Lex', 'Bot Framework', 'Rasa', 'Custom NLP'],
      [AutomationType.DOCUMENT_PROCESSING]: ['AWS Textract', 'Azure Form Recognizer', 'Google Document AI', 'ABBYY', 'Rossum'],
      [AutomationType.DECISION_AUTOMATION]: ['Drools', 'Camunda DMN', 'OPA', 'Custom Rules Engine'],
    };
    return tools[type];
  }

  private async analyzeCrossVariantAutomation(
    model: ProcessModelEntity,
    variants: ProcessVariantEntity[],
    instances: ProcessInstanceEntity[],
  ): Promise<AutomationCandidate[]> {
    const candidates: AutomationCandidate[] = [];

    // Find activities common across variants
    const activityVariantMap = new Map<string, Set<string>>();
    for (const variant of variants) {
      for (const activity of variant.path.activities) {
        if (!activityVariantMap.has(activity.activityName)) {
          activityVariantMap.set(activity.activityName, new Set());
        }
        activityVariantMap.get(activity.activityName)!.add(variant.id);
      }
    }

    // Activities in multiple variants
    for (const [activityName, variantIds] of activityVariantMap) {
      if (variantIds.size > 1) {
        // Check if execution differs
        const variantsWithActivity = variants.filter(v =>
          v.path.activities.some(a => a.activityName === activityName)
        );

        const totalFrequency = variantsWithActivity.reduce((sum, v) => sum + v.metrics.frequency, 0);
        const avgPotential = variantsWithActivity.reduce((sum, v) => sum + v.metrics.automationRate, 0) / variantsWithActivity.length;

        if (totalFrequency > 20 && avgPotential > 40) {
          candidates.push({
            id: `auto_cross_${activityName.replace(/\s+/g, '_')}_${Date.now()}`,
            activityId: activityName,
            activityName,
            variantIds: Array.from(variantIds),
            automationType: AutomationType.WORKFLOW,
            automationPotential: Math.round(avgPotential + 10), // Bonus for cross-variant
            frequency: totalFrequency,
            avgDuration: variantsWithActivity.reduce((sum, v) => sum + v.metrics.avgDuration, 0) / variantsWithActivity.length,
            manualEffortHours: 0,
            errorRate: 0,
            complexity: 'medium',
            estimatedAnnualSavings: 0,
            estimatedImplementationCost: 0,
            roiMonths: 0,
            prerequisites: ['Cross-variant process alignment'],
            risks: ['Variant-specific requirements conflict'],
            recommendedTools: ['Workflow engine with variant support'],
            businessCase: {
              problemStatement: `Activity "${activityName}" executed differently across ${variantIds.size} variants.`,
              solution: `Standardize and automate "${activityName}" across all variants`,
              benefits: ['Consistent execution', 'Reduced maintenance', 'Shared automation investment'],
              assumptions: ['Variants can be harmonized'],
            },
          });
        }
      }
    }

    return candidates;
  }

  private prioritizeCandidates(candidates: AutomationCandidate[]): AutomationCandidate[] {
    return candidates
      .map(c => ({
        ...c,
        priorityScore: c.automationPotential * (1 / (c.roiMonths || 12)) *
          ({ low: 3, medium: 2, high: 1 }[c.complexity]),
      }))
      .sort((a, b) => b.priorityScore - a.priorityScore)
      .map(({ priorityScore, ...c }) => c);
  }

  private buildPortfolio(modelId: string, candidates: AutomationCandidate[]): AutomationPortfolio {
    const byType: Record<AutomationType, number> = {} as any;
    const byComplexity: Record<string, number> = { low: 0, medium: 0, high: 0 };
    let totalSavings = 0;
    let totalCost = 0;
    let quickWins = 0;

    for (const c of candidates) {
      byType[c.automationType] = (byType[c.automationType] || 0) + 1;
      byComplexity[c.complexity]++;
      totalSavings += c.estimatedAnnualSavings;
      totalCost += c.estimatedImplementationCost;
      if (c.complexity === 'low' && c.automationPotential > 60) quickWins++;
    }

    const avgROI = candidates.length > 0
      ? candidates.reduce((sum, c) => sum + c.roiMonths, 0) / candidates.length
      : 0;

    // Build roadmap
    const roadmap = this.buildAutomationRoadmap(candidates);

    return {
      modelId,
      generatedAt: new Date(),
      candidates,
      summary: {
        totalCandidates: candidates.length,
        byType,
        byComplexity,
        totalAnnualSavings: Math.round(totalSavings),
        totalImplementationCost: Math.round(totalCost),
        avgROI: Math.round(avgROI),
        quickWins,
      },
      roadmap,
    };
  }

  private buildAutomationRoadmap(candidates: AutomationCandidate[]): AutomationPortfolio['roadmap'] {
    const phases: AutomationPortfolio['roadmap'] = [];
    let currentPhase = 1;
    let phaseCandidates: string[] = [];
    let phaseCost = 0;
    const maxPhaseCost = 100000; // $100k per phase

    for (const candidate of candidates) {
      if (phaseCost + candidate.estimatedImplementationCost > maxPhaseCost && phaseCandidates.length > 0) {
        phases.push({
          phase: currentPhase++,
          name: `Phase ${currentPhase - 1}`,
          candidates: phaseCandidates,
          estimatedDuration: '3 months',
          dependencies: [],
        });
        phaseCandidates = [];
        phaseCost = 0;
      }

      phaseCandidates.push(candidate.id);
      phaseCost += candidate.estimatedImplementationCost;
    }

    if (phaseCandidates.length > 0) {
      phases.push({
        phase: currentPhase,
        name: `Phase ${currentPhase}`,
        candidates: phaseCandidates,
        estimatedDuration: '3 months',
        dependencies: [],
      });
    }

    return phases;
  }
}
