import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ProcessModel } from '../entities/process-model.entity';
import { ProcessInstance } from '../entities/process-instance.entity';
import { ProcessEvent } from '../entities/process-event.entity';
import { ProcessVariant } from '../entities/process-variant.entity';
import { ProcessMetric } from '../entities/process-metric.entity';
import { ProcessAlert } from '../entities/process-alert.entity';

export interface EnhancementRequest {
  organizationId: string;
  processModelId: string;
  enhancementType: 'bottleneck' | 'rework' | 'automation' | 'compliance' | 'resource' | 'cost' | 'time' | 'quality';
  parameters?: EnhancementParameters;
}

export interface EnhancementParameters {
  threshold?: number;
  minFrequency?: number;
  maxSuggestions?: number;
  includeROI?: boolean;
  costModel?: CostModel;
}

export interface CostModel {
  resourceCostPerHour: Record<string, number>;
  automationCost: number;
  automationSavings: number;
  errorCost: number;
  delayCostPerHour: number;
}

export interface EnhancementResult {
  suggestions: EnhancementSuggestion[];
  impactAnalysis: ImpactAnalysis;
  roadmap: EnhancementRoadmap;
}

export interface EnhancementSuggestion {
  id: string;
  type: 'remove' | 'add' | 'modify' | 'automate' | 'parallelize' | 'outsource' | 'standardize' | 'monitor';
  title: string;
  description: string;
  priority: 'low' | 'medium' | 'high' | 'critical';
  category: 'time' | 'cost' | 'quality' | 'compliance' | 'resource' | 'risk';
  affectedActivities: string[];
  affectedVariants: string[];
  estimatedImpact: ImpactEstimate;
  implementationEffort: EffortEstimate;
  prerequisites: string[];
  risks: Risk[];
  kpis: KPI[];
}

export interface ImpactEstimate {
  timeReduction: number;
  costReduction: number;
  qualityImprovement: number;
  complianceImprovement: number;
  resourceOptimization: number;
  confidence: number;
}

export interface EffortEstimate {
  complexity: 'low' | 'medium' | 'high' | 'very_high';
  duration: string;
  resources: string[];
  dependencies: string[];
  cost: number;
}

export interface Risk {
  risk: string;
  likelihood: 'low' | 'medium' | 'high';
  impact: 'low' | 'medium' | 'high' | 'critical';
  mitigation: string;
}

export interface KPI {
  name: string;
  currentValue: number;
  targetValue: number;
  unit: string;
  measurementFrequency: string;
}

export interface ImpactAnalysis {
  totalTimeReduction: number;
  totalCostReduction: number;
  totalQualityImprovement: number;
  affectedCases: number;
  affectedVariants: number;
  roi: number;
  paybackPeriod: string;
}

export interface EnhancementRoadmap {
  phases: RoadmapPhase[];
  totalDuration: string;
  totalCost: number;
  totalBenefit: number;
}

export interface RoadmapPhase {
  phase: number;
  name: string;
  suggestions: string[];
  duration: string;
  cost: number;
  benefit: number;
  dependencies: number[];
}

export interface BottleneckAnalysis {
  bottlenecks: Bottleneck[];
  criticalPath: string[];
  resourceBottlenecks: ResourceBottleneck[];
}

export interface Bottleneck {
  activity: string;
  avgDuration: number;
  maxDuration: number;
  frequency: number;
  impact: number;
  type: 'processing' | 'waiting' | 'handover' | 'decision' | 'resource';
  causes: string[];
}

export interface ResourceBottleneck {
  resource: string;
  utilization: number;
  queueLength: number;
  avgWaitTime: number;
  affectedActivities: string[];
}

export interface ReworkAnalysis {
  reworkPatterns: ReworkPattern[];
  reworkRate: number;
  reworkCost: number;
  rootCauses: ReworkRootCause[];
}

export interface ReworkPattern {
  pattern: string;
  frequency: number;
  avgExtraTime: number;
  avgExtraCost: number;
  activities: string[];
}

export interface ReworkRootCause {
  cause: string;
  frequency: number;
  impact: number;
  category: 'quality' | 'communication' | 'process' | 'system' | 'human';
}

export interface AutomationOpportunity {
  activity: string;
  automationPotential: number;
  frequency: number;
  avgDuration: number;
  complexity: 'low' | 'medium' | 'high';
  roi: number;
  tools: string[];
  prerequisites: string[];
}

export interface ComplianceGapAnalysis {
  gaps: ComplianceGap[];
  riskScore: number;
  remediationPlan: RemediationStep[];
}

export interface ComplianceGap {
  regulation: string;
  requirement: string;
  gap: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  affectedActivities: string[];
  evidence: string[];
}

export interface RemediationStep {
  step: string;
  priority: number;
  effort: string;
  owner: string;
  dueDate: Date;
  dependencies: string[];
}

@Injectable()
export class ProcessEnhancementService {
  private readonly logger = new Logger(ProcessEnhancementService.name);

  constructor(
    @InjectRepository(ProcessModel)
    private readonly modelRepo: Repository<ProcessModel>,
    @InjectRepository(ProcessInstance)
    private readonly instanceRepo: Repository<ProcessInstance>,
    @InjectRepository(ProcessEvent)
    private readonly eventRepo: Repository<ProcessEvent>,
    @InjectRepository(ProcessVariant)
    private readonly variantRepo: Repository<ProcessVariant>,
    @InjectRepository(ProcessMetric)
    private readonly metricRepo: Repository<ProcessMetric>,
    @InjectRepository(ProcessAlert)
    private readonly alertRepo: Repository<ProcessAlert>,
  ) {}

  async generateEnhancements(request: EnhancementRequest): Promise<EnhancementResult> {
    const model = await this.modelRepo.findOne({ where: { id: request.processModelId } });
    if (!model) throw new Error('Process model not found');

    const suggestions: EnhancementSuggestion[] = [];

    switch (request.enhancementType) {
      case 'bottleneck':
        suggestions.push(...await this.identifyBottleneckImprovements(model, request.parameters));
        break;
      case 'rework':
        suggestions.push(...await this.identifyReworkReductions(model, request.parameters));
        break;
      case 'automation':
        suggestions.push(...await this.identifyAutomationOpportunities(model, request.parameters));
        break;
      case 'compliance':
        suggestions.push(...await this.identifyComplianceImprovements(model, request.parameters));
        break;
      case 'resource':
        suggestions.push(...await this.identifyResourceOptimizations(model, request.parameters));
        break;
      case 'cost':
        suggestions.push(...await this.identifyCostReductions(model, request.parameters));
        break;
      case 'time':
        suggestions.push(...await this.identifyTimeReductions(model, request.parameters));
        break;
      case 'quality':
        suggestions.push(...await this.identifyQualityImprovements(model, request.parameters));
        break;
    }

    const impactAnalysis = this.computeImpactAnalysis(suggestions);
    const roadmap = this.generateRoadmap(suggestions);

    return { suggestions, impactAnalysis, roadmap };
  }

  private async identifyBottleneckImprovements(
    model: ProcessModel,
    params?: EnhancementParameters,
  ): Promise<EnhancementSuggestion[]> {
    const suggestions: EnhancementSuggestion[] = [];
    const bottlenecks = await this.analyzeBottlenecks(model);

    for (const bottleneck of bottlenecks.slice(0, params?.maxSuggestions || 10)) {
      if (bottleneck.type === 'waiting') {
        suggestions.push({
          id: `bottleneck_${bottleneck.activity}_parallelize`,
          type: 'parallelize',
          title: `Parallelize ${bottleneck.activity}`,
          description: `Activity ${bottleneck.activity} has high waiting time. Consider parallel execution with independent activities.`,
          priority: bottleneck.impact > 0.7 ? 'critical' : 'high',
          category: 'time',
          affectedActivities: [bottleneck.activity],
          affectedVariants: [],
          estimatedImpact: {
            timeReduction: bottleneck.avgDuration * 0.3,
            costReduction: 0,
            qualityImprovement: 0,
            complianceImprovement: 0,
            resourceOptimization: 0.1,
            confidence: 0.7,
          },
          implementationEffort: {
            complexity: 'medium',
            duration: '2-4 weeks',
            resources: ['Process Analyst', 'Developer'],
            dependencies: [],
            cost: 10000,
          },
          prerequisites: ['Identify independent activities', 'Verify data dependencies'],
          risks: [{ risk: 'Data inconsistency', likelihood: 'medium', impact: 'high', mitigation: 'Implement proper synchronization' }],
          kpis: [{ name: 'Cycle Time', currentValue: bottleneck.avgDuration, targetValue: bottleneck.avgDuration * 0.7, unit: 'ms', measurementFrequency: 'daily' }],
        });
      }

      if (bottleneck.type === 'resource') {
        suggestions.push({
          id: `bottleneck_${bottleneck.activity}_resource`,
          type: 'add',
          title: `Add resources for ${bottleneck.activity}`,
          description: `Activity ${bottleneck.activity} is resource-constrained. Consider adding capacity or optimizing resource allocation.`,
          priority: bottleneck.impact > 0.7 ? 'critical' : 'high',
          category: 'resource',
          affectedActivities: [bottleneck.activity],
          affectedVariants: [],
          estimatedImpact: {
            timeReduction: bottleneck.avgDuration * 0.4,
            costReduction: 0,
            qualityImprovement: 0,
            complianceImprovement: 0,
            resourceOptimization: 0.3,
            confidence: 0.8,
          },
          implementationEffort: {
            complexity: 'low',
            duration: '1-2 weeks',
            resources: ['Resource Manager'],
            dependencies: [],
            cost: 5000,
          },
          prerequisites: ['Analyze resource utilization', 'Get budget approval'],
          risks: [{ risk: 'Increased cost', likelihood: 'high', impact: 'medium', mitigation: 'Calculate ROI before implementation' }],
          kpis: [{ name: 'Resource Utilization', currentValue: 90, targetValue: 70, unit: '%', measurementFrequency: 'daily' }],
        });
      }
    }

    return suggestions;
  }

  private async identifyReworkReductions(
    model: ProcessModel,
    params?: EnhancementParameters,
  ): Promise<EnhancementSuggestion[]> {
    const suggestions: EnhancementSuggestion[] = [];
    const reworkAnalysis = await this.analyzeRework(model);

    for (const pattern of reworkAnalysis.reworkPatterns.slice(0, params?.maxSuggestions || 5)) {
      suggestions.push({
        id: `rework_${pattern.activities.join('_')}_prevent`,
        type: 'modify',
        title: `Prevent rework in ${pattern.activities.join(', ')}`,
        description: `Rework pattern detected: ${pattern.pattern}. Implement quality checks or automated validation.`,
        priority: pattern.frequency > 10 ? 'high' : 'medium',
        category: 'quality',
        affectedActivities: pattern.activities,
        affectedVariants: [],
        estimatedImpact: {
          timeReduction: pattern.avgExtraTime * pattern.frequency,
          costReduction: pattern.avgExtraCost * pattern.frequency,
          qualityImprovement: 0.2,
          complianceImprovement: 0,
          resourceOptimization: 0.15,
          confidence: 0.75,
        },
        implementationEffort: {
          complexity: 'medium',
          duration: '3-6 weeks',
          resources: ['Quality Engineer', 'Developer'],
          dependencies: [],
          cost: 15000,
        },
        prerequisites: ['Root cause analysis', 'Define quality criteria'],
        risks: [{ risk: 'Process slowdown from checks', likelihood: 'low', impact: 'medium', mitigation: 'Automate validation where possible' }],
        kpis: [{ name: 'Rework Rate', currentValue: pattern.frequency, targetValue: pattern.frequency * 0.3, unit: 'count', measurementFrequency: 'weekly' }],
      });
    }

    return suggestions;
  }

  private async identifyAutomationOpportunities(
    model: ProcessModel,
    params?: EnhancementParameters,
  ): Promise<EnhancementSuggestion[]> {
    const suggestions: EnhancementSuggestion[] = [];
    const opportunities = await this.analyzeAutomationPotential(model);

    for (const opp of opportunities.slice(0, params?.maxSuggestions || 10)) {
      if (opp.automationPotential > 0.7 && opp.roi > 1.5) {
        suggestions.push({
          id: `automation_${opp.activity}`,
          type: 'automate',
          title: `Automate ${opp.activity}`,
          description: `Activity ${opp.activity} has high automation potential (${(opp.automationPotential * 100).toFixed(0)}%). ROI: ${opp.roi.toFixed(1)}x.`,
          priority: opp.roi > 3 ? 'critical' : 'high',
          category: 'cost',
          affectedActivities: [opp.activity],
          affectedVariants: [],
          estimatedImpact: {
            timeReduction: opp.avgDuration * opp.frequency * 0.8,
            costReduction: opp.avgDuration * opp.frequency * params?.costModel?.resourceCostPerHour?.[opp.activity] || 0,
            qualityImprovement: 0.15,
            complianceImprovement: 0.1,
            resourceOptimization: 0.5,
            confidence: opp.automationPotential,
          },
          implementationEffort: {
            complexity: opp.complexity,
            duration: opp.complexity === 'low' ? '2-4 weeks' : opp.complexity === 'medium' ? '1-3 months' : '3-6 months',
            resources: ['Automation Engineer', 'Business Analyst'],
            dependencies: opp.prerequisites,
            cost: opp.complexity === 'low' ? 20000 : opp.complexity === 'medium' ? 50000 : 100000,
          },
          prerequisites: opp.prerequisites,
          risks: [{ risk: 'Automation failure', likelihood: 'medium', impact: 'high', mitigation: 'Implement proper error handling and monitoring' }],
          kpis: [{ name: 'Automation Rate', currentValue: 0, targetValue: 100, unit: '%', measurementFrequency: 'monthly' }],
        });
      }
    }

    return suggestions;
  }

  private async identifyComplianceImprovements(
    model: ProcessModel,
    params?: EnhancementParameters,
  ): Promise<EnhancementSuggestion[]> {
    const suggestions: EnhancementSuggestion[] = [];
    const gaps = await this.analyzeComplianceGaps(model);

    for (const gap of gaps.gaps.slice(0, params?.maxSuggestions || 5)) {
      suggestions.push({
        id: `compliance_${gap.regulation}_${gap.requirement.replace(/\s+/g, '_')}`,
        type: 'add',
        title: `Address ${gap.regulation} compliance: ${gap.requirement}`,
        description: `Compliance gap identified: ${gap.gap}. Severity: ${gap.severity}.`,
        priority: gap.severity === 'critical' ? 'critical' : gap.severity === 'high' ? 'high' : 'medium',
        category: 'compliance',
        affectedActivities: gap.affectedActivities,
        affectedVariants: [],
        estimatedImpact: {
          timeReduction: 0,
          costReduction: 0,
          qualityImprovement: 0,
          complianceImprovement: 1,
          resourceOptimization: 0,
          confidence: 0.9,
        },
        implementationEffort: {
          complexity: 'medium',
          duration: '4-8 weeks',
          resources: ['Compliance Officer', 'Legal', 'Developer'],
          dependencies: [],
          cost: 25000,
        },
        prerequisites: ['Legal review', 'Gap assessment'],
        risks: [{ risk: 'Non-compliance penalties', likelihood: 'high', impact: 'critical', mitigation: 'Prioritize critical gaps' }],
        kpis: [{ name: 'Compliance Score', currentValue: 70, targetValue: 100, unit: '%', measurementFrequency: 'monthly' }],
      });
    }

    return suggestions;
  }

  private async identifyResourceOptimizations(
    model: ProcessModel,
    params?: EnhancementParameters,
  ): Promise<EnhancementSuggestion[]> {
    return [];
  }

  private async identifyCostReductions(
    model: ProcessModel,
    params?: EnhancementParameters,
  ): Promise<EnhancementSuggestion[]> {
    return [];
  }

  private async identifyTimeReductions(
    model: ProcessModel,
    params?: EnhancementParameters,
  ): Promise<EnhancementSuggestion[]> {
    return [];
  }

  private async identifyQualityImprovements(
    model: ProcessModel,
    params?: EnhancementParameters,
  ): Promise<EnhancementSuggestion[]> {
    return [];
  }

  private async analyzeBottlenecks(model: ProcessModel): Promise<Bottleneck[]> {
    return [];
  }

  private async analyzeRework(model: ProcessModel): Promise<ReworkAnalysis> {
    return { reworkPatterns: [], reworkRate: 0, reworkCost: 0, rootCauses: [] };
  }

  private async analyzeAutomationPotential(model: ProcessModel): Promise<AutomationOpportunity[]> {
    return [];
  }

  private async analyzeComplianceGaps(model: ProcessModel): Promise<ComplianceGapAnalysis> {
    return { gaps: [], riskScore: 0, remediationPlan: [] };
  }

  private computeImpactAnalysis(suggestions: EnhancementSuggestion[]): ImpactAnalysis {
    const totalTimeReduction = suggestions.reduce((sum, s) => sum + s.estimatedImpact.timeReduction, 0);
    const totalCostReduction = suggestions.reduce((sum, s) => sum + s.estimatedImpact.costReduction, 0);
    const totalQualityImprovement = suggestions.reduce((sum, s) => sum + s.estimatedImpact.qualityImprovement, 0);
    const totalCost = suggestions.reduce((sum, s) => sum + s.implementationEffort.cost, 0);

    return {
      totalTimeReduction,
      totalCostReduction,
      totalQualityImprovement,
      affectedCases: 0,
      affectedVariants: 0,
      roi: totalCost > 0 ? (totalCostReduction + totalTimeReduction * 0.001) / totalCost : 0,
      paybackPeriod: totalCost > 0 ? `${Math.ceil(totalCost / Math.max(totalCostReduction / 12, 1))} months` : 'N/A',
    };
  }

  private generateRoadmap(suggestions: EnhancementSuggestion[]): EnhancementRoadmap {
    const sorted = [...suggestions].sort((a, b) => {
      const priorityOrder = { critical: 4, high: 3, medium: 2, low: 1 };
      return priorityOrder[b.priority] - priorityOrder[a.priority];
    });

    const phases: RoadmapPhase[] = [];
    let phase = 1;
    let remaining = sorted;

    while (remaining.length > 0) {
      const phaseItems = remaining.splice(0, 3);
      phases.push({
        phase: phase++,
        name: `Phase ${phase}: ${phaseItems.map(s => s.type).join(', ')} improvements`,
        suggestions: phaseItems.map(s => s.id),
        duration: phaseItems.reduce((max, s) => {
          const weeks = parseInt(s.implementationEffort.duration);
          return Math.max(max, weeks);
        }, 0) + ' weeks',
        cost: phaseItems.reduce((sum, s) => sum + s.implementationEffort.cost, 0),
        benefit: phaseItems.reduce((sum, s) => sum + s.estimatedImpact.timeReduction + s.estimatedImpact.costReduction, 0),
        dependencies: phase === 1 ? [] : [phase - 1],
      });
    }

    return {
      phases,
      totalDuration: `${phases.reduce((sum, p) => sum + parseInt(p.duration), 0)} weeks`,
      totalCost: phases.reduce((sum, p) => sum + p.cost, 0),
      totalBenefit: phases.reduce((sum, p) => sum + p.benefit, 0),
    };
  }
}