import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, In } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { AuditService } from '../../audit/audit.service';
import { WebhooksService } from '../../webhooks/webhooks.service';
import { AiInsightEngineService } from './ai-insight-engine.service';
import { CrossModuleCorrelationService } from './cross-module-correlation.service';
import { PredictiveScenarioService } from './predictive-scenario.service';
import { DecisionRecordEntity, DecisionType, DecisionStatus, DecisionImpact } from '../entities/decision-record.entity';
import { InsightEntity, InsightType, InsightSeverity } from '../entities/insight.entity';
import { PredictiveScenarioEntity, ScenarioType, ScenarioScope } from '../entities/predictive-scenario.entity';
import { ExecutiveBriefingEntity } from '../entities/executive-briefing.entity';
import { IntelligenceHubEntity, IntelligenceModuleType } from '../entities/intelligence-hub.entity';
import { InsightStatus } from '../entities/insight.entity';

interface DecisionContext extends Record<string, any> {
  organization_id: string;
  decision_type: DecisionType;
  scope: string[];
  constraints: Record<string, any>;
  objectives: Array<{ name: string; weight: number; target?: number }>;
  stakeholders: Array<{ user_id: string; role: string; authority: 'decide' | 'consult' | 'inform' }>;
}

interface DecisionOption {
  id: string;
  name: string;
  description: string;
  pros: string[];
  cons: string[];
  estimated_impact: Record<string, number>;
  confidence: number;
  risk_score: number;
  cost_estimate: number;
  timeline_days: number;
  dependencies: string[];
  selected?: boolean;
}

interface DecisionAnalysis {
  recommended_option: string;
  option_scores: Record<string, number>;
  sensitivity_analysis: Record<string, any>;
  risk_assessment: Record<string, any>;
  implementation_roadmap: Array<{ phase: string; actions: string[]; timeline: string; owner: string }>;
  kpis_to_track: string[];
  go_no_go_criteria: string[];
}

@Injectable()
export class DecisionSupportService {
  private readonly logger = new Logger(DecisionSupportService.name);

  constructor(
    @InjectRepository(DecisionRecordEntity)
    private readonly decisionRepo: Repository<DecisionRecordEntity>,
    @InjectRepository(InsightEntity)
    private readonly insightRepo: Repository<InsightEntity>,
    @InjectRepository(PredictiveScenarioEntity)
    private readonly scenarioRepo: Repository<PredictiveScenarioEntity>,
    @InjectRepository(ExecutiveBriefingEntity)
    private readonly briefingRepo: Repository<ExecutiveBriefingEntity>,
    @InjectRepository(IntelligenceHubEntity)
    private readonly hubRepo: Repository<IntelligenceHubEntity>,
    private readonly dataSource: DataSource,
    private readonly audit: AuditService,
    private readonly webhooks: WebhooksService,
    private readonly aiInsightEngine: AiInsightEngineService,
    private readonly correlationService: CrossModuleCorrelationService,
    private readonly scenarioService: PredictiveScenarioService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async createDecisionFramework(
    actorId: string,
    context: DecisionContext,
  ): Promise<DecisionRecordEntity> {
    const supportingInsights = await this.gatherSupportingInsights(
      context.organization_id,
      context.scope,
    );

    const decision = await this.decisionRepo.save(
      this.decisionRepo.create({
        organization_id: context.organization_id,
        decision_type: context.decision_type,
        impact_level: this.assessImpactLevel(context),
        title: `Decision: ${context.decision_type} for ${context.scope.join(', ')}`,
        description: `Structured decision framework for ${context.decision_type.toLowerCase()} decision affecting ${context.scope.join(', ')}.`,
        rationale: 'Awaiting analysis',
        context: context,
        options_considered: [],
        supporting_insights: supportingInsights.map((i) => i.id),
        decision_maker: actorId,
        approval_threshold: context.stakeholders.filter((s) => s.authority === 'decide').length,
        kpis_to_track: context.objectives.map((o) => o.name),
        expected_outcome: { objectives: context.objectives },
        risk_assessment: {},
        confidence_score: 0,
        metadata: { framework_version: '1.0', created_via: 'decision_support_service' },
        tags: ['framework', context.decision_type.toLowerCase(), ...context.scope],
        created_by: actorId,
      }),
    );

    await this.audit.log({
      organization_id: context.organization_id,
      actor_user_id: actorId,
      action: 'intelligence.decision.framework_created',
      resource_type: 'decision_record',
      resource_id: decision.id,
      metadata: { decision_type: context.decision_type, scope: context.scope },
    });

    this.eventEmitter.emit('intelligence.decision.framework_created', decision);
    return decision;
  }

  async analyzeDecisionOptions(
    decisionId: string,
    options: DecisionOption[],
  ): Promise<DecisionAnalysis> {
    const decision = await this.decisionRepo.findOne({ where: { id: decisionId } });
    if (!decision) throw new Error('Decision not found');

    const optionScores: Record<string, number> = {};
    const weightedScores: Record<string, number> = {};

    for (const option of options) {
      let score = 0;
      let totalWeight = 0;

      for (const [metric, value] of Object.entries(option.estimated_impact)) {
        const objective = decision.context?.objectives?.find((o) => o.name === metric);
        const weight = objective?.weight || 1;
        score += value * weight;
        totalWeight += weight;
      }

      score = totalWeight > 0 ? score / totalWeight : 0;
      score = score * option.confidence - option.risk_score * 0.3;
      optionScores[option.id] = score;
      weightedScores[option.id] = score;
    }

    const recommendedOption = Object.entries(optionScores).sort((a, b) => b[1] - a[1])[0]?.[0] || options[0]?.id;

    const ctx = (decision.context || {}) as DecisionContext;
    const sensitivityAnalysis = await this.performSensitivityAnalysis(options, ctx);
    const riskAssessment = this.assessOptionRisks(options, ctx);
    const implementationRoadmap = this.generateImplementationRoadmap(options.find((o) => o.id === recommendedOption)!, ctx);
    const kpisToTrack = this.identifyKPIsToTrack(options, ctx);
    const goNoGoCriteria = this.defineGoNoGoCriteria(options, ctx);

    decision.options_considered = options.map((o) => ({
      option: o.name,
      pros: o.pros,
      cons: o.cons,
      score: optionScores[o.id] || 0,
      selected: o.id === recommendedOption,
    }));
    decision.selected_option = recommendedOption;
    decision.confidence_score = optionScores[recommendedOption] || 0;
    decision.risk_assessment = riskAssessment;
    decision.execution_plan = {
      roadmap: implementationRoadmap,
      go_no_go_criteria: goNoGoCriteria,
    };
    decision.rationale = `Selected option "${options.find((o) => o.id === recommendedOption)?.name}" with score ${(optionScores[recommendedOption] || 0).toFixed(2)} based on multi-criteria analysis.`;

    await this.decisionRepo.save(decision);

    return {
      recommended_option: recommendedOption,
      option_scores: optionScores,
      sensitivity_analysis: sensitivityAnalysis,
      risk_assessment: riskAssessment,
      implementation_roadmap: implementationRoadmap,
      kpis_to_track: kpisToTrack,
      go_no_go_criteria: goNoGoCriteria,
    };
  }

  async runDecisionSimulation(
    decisionId: string,
    scenarioParams: Record<string, any>,
  ): Promise<PredictiveScenarioEntity> {
    const decision = await this.decisionRepo.findOne({ where: { id: decisionId } });
    if (!decision) throw new Error('Decision not found');

    const selectedOption = decision.options_considered?.find((o) => o.selected);
    if (!selectedOption) throw new Error('No option selected for simulation');

    const scenario = await this.scenarioService.createScenario(decision.organization_id, {
      name: `Decision Simulation: ${decision.title}`,
      description: `Monte Carlo simulation for decision: ${decision.title}. Selected option: ${selectedOption.option}`,
      scenario_type: ScenarioType.MONTE_CARLO,
      scope: ScenarioScope.CROSS_FUNCTIONAL,
      base_assumptions: { ...decision.context, selected_option: selectedOption },
      variable_parameters: this.extractVariablesFromOptions(decision.options_considered || []),
      objectives: decision.context?.objectives || [],
      constraints: decision.context?.constraints || [],
      iterations: 10000,
      tags: ['decision_simulation', decision.id],
      metadata: { decision_id: decisionId, option: selectedOption.option },
    }, 'system');

    await this.scenarioService.runScenario(scenario.id, { iterations: 10000 });

    return scenario;
  }

  async getDecisionRecommendations(
    organizationId: string,
    moduleType?: IntelligenceModuleType,
  ): Promise<Array<{ decision_id: string; title: string; urgency: number; impact: number; status: DecisionStatus }>> {
    const decisions = await this.decisionRepo.find({
      where: {
        organization_id: organizationId,
        status: In([DecisionStatus.PENDING, DecisionStatus.IN_REVIEW]),
      },
      order: { created_at: 'DESC' },
      take: 50,
    });

    return decisions.map((d) => ({
      decision_id: d.id,
      title: d.title,
      urgency: d.impact_level === DecisionImpact.CRITICAL ? 90 : d.impact_level === DecisionImpact.HIGH ? 70 : 40,
      impact: d.impact_level === DecisionImpact.CRITICAL ? 95 : d.impact_level === DecisionImpact.HIGH ? 75 : 50,
      status: d.status,
    }));
  }

  async evaluateDecisionOutcome(
    decisionId: string,
    actualOutcome: Record<string, any>,
    measuredBy: string,
  ): Promise<DecisionRecordEntity> {
    const decision = await this.decisionRepo.findOne({ where: { id: decisionId } });
    if (!decision) throw new Error('Decision not found');

    decision.actual_outcome = actualOutcome;
    decision.outcome_measured_at = new Date();
    decision.metadata = {
      ...decision.metadata,
      outcome_evaluation: {
        measured_by: measuredBy,
        measured_at: new Date().toISOString(),
        accuracy_vs_expected: this.calculateOutcomeAccuracy(decision.expected_outcome, actualOutcome),
      },
    };

    await this.decisionRepo.save(decision);
    await this.audit.log({
      organization_id: decision.organization_id,
      actor_user_id: measuredBy,
      action: 'intelligence.decision.outcome_evaluated',
      resource_type: 'decision_record',
      resource_id: decision.id,
    });

    return decision;
  }

  async getDecisionAnalytics(organizationId: string): Promise<Record<string, any>> {
    const decisions = await this.decisionRepo.find({ where: { organization_id: organizationId } });

    const byType = decisions.reduce((acc, d) => {
      acc[d.decision_type] = (acc[d.decision_type] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);

    const byStatus = decisions.reduce((acc, d) => {
      acc[d.status] = (acc[d.status] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);

    const byImpact = decisions.reduce((acc, d) => {
      acc[d.impact_level] = (acc[d.impact_level] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);

    const executed = decisions.filter((d) => d.status === DecisionStatus.EXECUTED);
    const outcomeAccuracy = executed.length > 0
      ? executed.reduce((sum, d) => sum + (d.metadata?.outcome_evaluation?.accuracy_vs_expected || 0), 0) / executed.length
      : 0;

    const avgTimeToDecision = decisions
      .filter((d) => d.executed_at)
      .reduce((sum, d) => sum + (new Date(d.executed_at!).getTime() - new Date(d.created_at).getTime()), 0) /
      (decisions.filter((d) => d.executed_at).length || 1);

    return {
      total_decisions: decisions.length,
      by_type: byType,
      by_status: byStatus,
      by_impact: byImpact,
      executed_count: executed.length,
      outcome_accuracy: outcomeAccuracy,
      avg_time_to_execution_days: avgTimeToDecision / (1000 * 60 * 60 * 24),
      pending_decisions: decisions.filter((d) => d.status === DecisionStatus.PENDING).length,
      in_review_decisions: decisions.filter((d) => d.status === DecisionStatus.IN_REVIEW).length,
      overdue_decisions: decisions.filter(
        (d) => d.due_date && new Date(d.due_date) < new Date() && d.status !== DecisionStatus.EXECUTED,
      ).length,
    };
  }

  // ========================================================================
  // PRIVATE HELPER METHODS
  // ========================================================================

  private async gatherSupportingInsights(
    organizationId: string,
    scope: string[],
  ): Promise<InsightEntity[]> {
    const insights = await this.insightRepo.find({
      where: {
        organization_id: organizationId,
        module_type: In(scope),
        status: In([InsightStatus.NEW, InsightStatus.ACKNOWLEDGED]),
        severity: In([InsightSeverity.HIGH, InsightSeverity.CRITICAL, InsightSeverity.MEDIUM]),
      },
      order: { created_at: 'DESC' },
      take: 20,
    });
    return insights;
  }

  private assessImpactLevel(context: DecisionContext): DecisionImpact {
    const scopeSize = context.scope.length;
    const hasFinancialObjective = context.objectives.some((o) =>
      ['revenue', 'cost', 'profit', 'cash_flow', 'budget'].some((k) => o.name.toLowerCase().includes(k)),
    );
    const hasRiskObjective = context.objectives.some((o) =>
      ['risk', 'compliance', 'security', 'safety'].some((k) => o.name.toLowerCase().includes(k)),
    );

    if (hasRiskObjective || scopeSize > 5) return DecisionImpact.CRITICAL;
    if (hasFinancialObjective || scopeSize > 3) return DecisionImpact.HIGH;
    if (scopeSize > 1) return DecisionImpact.MEDIUM;
    return DecisionImpact.LOW;
  }

  private async performSensitivityAnalysis(
    options: DecisionOption[],
    context: DecisionContext,
  ): Promise<Record<string, any>> {
    const analysis: Record<string, any> = {};

    for (const option of options) {
      analysis[option.id] = {
        name: option.name,
        key_drivers: Object.entries(option.estimated_impact)
          .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))
          .slice(0, 5)
          .map(([k, v]) => ({ metric: k, impact: v })),
        confidence_range: {
          low: option.confidence * 0.7,
          high: Math.min(option.confidence * 1.2, 100),
        },
        risk_sensitivity: option.risk_score > 50 ? 'high' : option.risk_score > 25 ? 'medium' : 'low',
        cost_sensitivity: option.cost_estimate > 100000 ? 'high' : option.cost_estimate > 10000 ? 'medium' : 'low',
      };
    }

    return analysis;
  }

  private assessOptionRisks(
    options: DecisionOption[],
    context: DecisionContext,
  ): Record<string, any> {
    const risks: Record<string, any> = {};

    for (const option of options) {
      risks[option.id] = {
        name: option.name,
        overall_risk_score: option.risk_score,
        risk_categories: {
          execution: Math.min(option.risk_score * 0.4 + (option.timeline_days > 90 ? 20 : 0), 100),
          financial: Math.min(option.risk_score * 0.3 + (option.cost_estimate > 500000 ? 30 : 0), 100),
          operational: Math.min(option.risk_score * 0.2 + (option.dependencies.length > 3 ? 15 : 0), 100),
          strategic: Math.min(option.risk_score * 0.1 + (option.confidence < 60 ? 20 : 0), 100),
        },
        key_risks: this.identifyKeyRisks(option, context),
        mitigation_strategies: this.generateMitigationStrategies(option),
      };
    }

    return risks;
  }

  private identifyKeyRisks(option: DecisionOption, context: DecisionContext): string[] {
    const risks: string[] = [];
    if (option.confidence < 60) risks.push('Low confidence in impact estimates');
    if (option.risk_score > 70) risks.push('High inherent risk score');
    if (option.timeline_days > 180) risks.push('Extended timeline increases uncertainty');
    if (option.dependencies.length > 5) risks.push('High dependency complexity');
    if (option.cost_estimate > 1000000) risks.push('Significant capital requirement');
    return risks;
  }

  private generateMitigationStrategies(option: DecisionOption): string[] {
    const strategies: string[] = [];
    if (option.confidence < 60) strategies.push('Conduct pilot or proof-of-concept before full commitment');
    if (option.risk_score > 70) strategies.push('Implement phased rollout with go/no-go gates');
    if (option.timeline_days > 180) strategies.push('Break into smaller milestones with interim reviews');
    if (option.dependencies.length > 5) strategies.push('Map dependency chain and identify critical path');
    if (option.cost_estimate > 1000000) strategies.push('Stage funding with milestone-based releases');
    return strategies;
  }

  private generateImplementationRoadmap(
    option: DecisionOption,
    context: DecisionContext,
  ): Array<{ phase: string; actions: string[]; timeline: string; owner: string }> {
    const phases = [
      {
        phase: 'Planning & Approval',
        actions: [
          'Finalize business case and secure approvals',
          'Assemble implementation team',
          'Define success criteria and KPIs',
          'Communicate to stakeholders',
        ],
        timeline: 'Weeks 1-2',
        owner: context.stakeholders.find((s) => s.authority === 'decide')?.user_id || 'TBD',
      },
      {
        phase: 'Design & Preparation',
        actions: [
          'Detailed solution design',
          'Procurement and resource allocation',
          'Risk mitigation planning',
          'Change management preparation',
        ],
        timeline: 'Weeks 3-6',
        owner: 'Project Lead',
      },
      {
        phase: 'Implementation',
        actions: [
          'Execute core implementation',
          'Integration and testing',
          'User training and adoption',
          'Performance monitoring setup',
        ],
        timeline: `Weeks 7-${Math.ceil(option.timeline_days / 7) + 6}`,
        owner: 'Implementation Team',
      },
      {
        phase: 'Validation & Optimization',
        actions: [
          'Validate against success criteria',
          'Collect feedback and iterate',
          'Optimize based on learnings',
          'Document lessons learned',
        ],
        timeline: `Week ${Math.ceil(option.timeline_days / 7) + 7}-${Math.ceil(option.timeline_days / 7) + 10}`,
        owner: 'Product Owner',
      },
    ];

    return phases;
  }

  private identifyKPIsToTrack(options: DecisionOption[], context: DecisionContext): string[] {
    const kpis = new Set<string>(context.objectives.map((o) => o.name));
    for (const option of options) {
      for (const metric of Object.keys(option.estimated_impact)) {
        kpis.add(metric);
      }
    }
    return Array.from(kpis);
  }

  private defineGoNoGoCriteria(options: DecisionOption[], context: DecisionContext): string[] {
    const criteria: string[] = [];
    const selectedOption = options.find((o) => o.selected);
    if (selectedOption) {
      criteria.push(`Confidence score >= ${Math.max(selectedOption.confidence * 0.8, 50)}`);
      criteria.push(`Risk score <= ${Math.min(selectedOption.risk_score * 1.2, 80)}`);
      criteria.push(`Cost estimate within ${selectedOption.cost_estimate * 1.1}`);
      criteria.push(`Timeline within ${Math.ceil(selectedOption.timeline_days * 1.2)} days`);
    }
    criteria.push('All critical dependencies resolved');
    criteria.push('Stakeholder alignment confirmed');
    return criteria;
  }

  private extractVariablesFromOptions(options: Array<{ pros: string[]; cons: string[]; score: number }>): any[] {
    return options.map((o) => ({
      name: o.pros[0] || o.cons[0] || 'option_score',
      type: 'continuous',
      min: 0,
      max: 100,
    }));
  }

  private calculateOutcomeAccuracy(expected: Record<string, any>, actual: Record<string, any>): number {
    const expectedObjectives = expected?.objectives || [];
    if (!expectedObjectives.length) return 0;

    let totalAccuracy = 0;
    let count = 0;
    for (const obj of expectedObjectives) {
      const actualValue = actual[obj.name];
      if (actualValue !== undefined && obj.target !== undefined) {
        const accuracy = 100 - Math.min(100, Math.abs((actualValue - obj.target) / obj.target) * 100);
        totalAccuracy += Math.max(0, accuracy);
        count++;
      }
    }
    return count > 0 ? totalAccuracy / count : 0;
  }
}