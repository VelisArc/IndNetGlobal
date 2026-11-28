import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AgentExecutionEntity } from '../entities/agent-execution.entity';
import { AiAgentEntity } from '../entities/ai-agent.entity';

export interface DecisionContext {
  organizationId: string;
  agentId: string;
  executionId: string;
  currentState: Record<string, any>;
  availableActions: string[];
  constraints: Record<string, any>;
  goals: Array<{ name: string; weight: number; target?: any }>;
  history: Array<{ action: string; outcome: any; timestamp: Date }>;
}

export interface DecisionOption {
  action: string;
  parameters: Record<string, any>;
  predictedOutcome: Record<string, any>;
  confidence: number;
  reasoning: string;
  risks: Array<{ risk: string; likelihood: number; impact: number }>;
  benefits: Array<{ benefit: string; likelihood: number; impact: number }>;
}

export interface DecisionResult {
  decisionId: string;
  chosenOption: DecisionOption;
  allOptions: DecisionOption[];
  reasoning: string;
  requiresApproval: boolean;
  approvalReason?: string;
}

@Injectable()
export class DecisionEngineService {
  private readonly logger = new Logger(DecisionEngineService.name);

  constructor(
    @InjectRepository(AgentExecutionEntity)
    private readonly executionRepo: Repository<AgentExecutionEntity>,
  ) {}

  async makeDecision(
    agent: AiAgentEntity,
    context: DecisionContext
  ): Promise<DecisionResult> {
    // Generate options based on available actions and current state
    const options = await this.generateOptions(agent, context);

    // Score each option
    const scoredOptions = await this.scoreOptions(options, context, agent);

    // Select best option
    const bestOption = this.selectBestOption(scoredOptions, context, agent);

    // Check if approval required
    const requiresApproval = this.requiresApproval(agent, bestOption, context);

    const decisionId = `dec_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

    return {
      decisionId,
      chosenOption: bestOption,
      allOptions: scoredOptions,
      reasoning: this.generateReasoning(bestOption, scoredOptions, context),
      requiresApproval,
      approvalReason: requiresApproval ? this.generateApprovalReason(bestOption, context) : undefined,
    };
  }

  private async generateOptions(
    agent: AiAgentEntity,
    context: DecisionContext
  ): Promise<DecisionOption[]> {
    const options: DecisionOption[] = [];

    // Generate options for each available action
    for (const action of context.availableActions) {
      // Get action parameters schema
      const paramSchemas = this.getActionParameters(action);

      // Generate parameter combinations (simplified)
      const paramCombinations = this.generateParameterCombinations(paramSchemas, context.currentState);

      for (const params of paramCombinations) {
        const option = await this.createOption(action, params, context, agent);
        if (option) {
          options.push(option);
        }
      }
    }

    return options;
  }

  private getActionParameters(action: string): Record<string, any> {
    // Simplified - in reality would fetch from tool registry
    const schemas: Record<string, Record<string, any>> = {
      'create_purchase_order': {
        supplier_id: { type: 'string', required: true },
        items: { type: 'array', required: true },
        delivery_date: { type: 'string', format: 'date', required: false },
        payment_terms: { type: 'string', enum: ['net_30', 'net_60', 'cod'], required: false },
      },
      'search_suppliers': {
        category: { type: 'string', required: false },
        location: { type: 'string', required: false },
        min_rating: { type: 'number', required: false },
        certifications: { type: 'array', required: false },
      },
      'negotiate_terms': {
        quote_id: { type: 'string', required: true },
        target_price: { type: 'number', required: true },
        target_terms: { type: 'object', required: false },
        max_rounds: { type: 'number', default: 3 },
      },
    };

    return schemas[action] || {};
  }

  private generateParameterCombinations(
    schema: Record<string, any>,
    currentState: Record<string, any>
  ): Record<string, any>[] {
    // Simplified - generate reasonable defaults based on context
    const combinations: Record<string, any>[] = [{}];

    for (const [key, def] of Object.entries(schema)) {
      if (def.required) {
        // Try to get from current state
        const value = currentState[key] || this.getDefaultValue(def, currentState);
        for (const combo of combinations) {
          combo[key] = value;
        }
      }
    }

    return combinations;
  }

  private getDefaultValue(def: any, state: Record<string, any>): any {
    if (def.default !== undefined) return def.default;
    if (def.enum && def.enum.length > 0) return def.enum[0];
    if (def.type === 'number') return 0;
    if (def.type === 'boolean') return false;
    if (def.type === 'array') return [];
    return '';
  }

  private async createOption(
    action: string,
    parameters: Record<string, any>,
    context: DecisionContext,
    agent: AiAgentEntity
  ): Promise<DecisionOption | null> {
    // Predict outcome (simplified)
    const predictedOutcome = await this.predictOutcome(action, parameters, context);

    // Calculate confidence based on historical data
    const confidence = this.calculateConfidence(action, parameters, context, agent);

    // Identify risks and benefits
    const risks = this.identifyRisks(action, parameters, context);
    const benefits = this.identifyBenefits(action, parameters, context);

    return {
      action,
      parameters,
      predictedOutcome,
      confidence,
      reasoning: this.generateOptionReasoning(action, parameters, predictedOutcome, risks, benefits),
      risks,
      benefits,
    };
  }

  private async predictOutcome(
    action: string,
    parameters: Record<string, any>,
    context: DecisionContext
  ): Promise<Record<string, any>> {
    // Simplified prediction - in reality would use ML models
    const baseOutcome: Record<string, any> = {
      success: true,
      estimated_time_ms: 1000,
      estimated_cost: 0,
    };

    switch (action) {
      case 'create_purchase_order':
        return {
          ...baseOutcome,
          po_id: `po_${Date.now()}`,
          status: 'draft',
          estimated_delivery: parameters.delivery_date || '2026-12-01',
        };
      case 'search_suppliers':
        return {
          ...baseOutcome,
          suppliers_found: Math.floor(Math.random() * 20) + 5,
          avg_rating: 4.2,
        };
      case 'negotiate_terms':
        return {
          ...baseOutcome,
          rounds_needed: Math.min(parameters.max_rounds || 3, 3),
          estimated_savings_pct: Math.random() * 15 + 5,
        };
      default:
        return baseOutcome;
    }
  }

  private calculateConfidence(
    action: string,
    parameters: Record<string, any>,
    context: DecisionContext,
    agent: AiAgentEntity
  ): number {
    let confidence = 0.7; // Base confidence

    // Increase based on agent experience
    const metrics = agent.performance_metrics;
    if (metrics && metrics.total_executions > 10) {
      confidence += metrics.success_rate * 0.2;
    }

    // Increase based on similar past actions
    const similarActions = context.history.filter(h => h.action === action).length;
    confidence += Math.min(similarActions * 0.05, 0.15);

    // Decrease based on risk level
    const risks = this.identifyRisks(action, parameters, context);
    const highRiskCount = risks.filter(r => r.likelihood * r.impact > 0.5).length;
    confidence -= highRiskCount * 0.1;

    return Math.max(0.1, Math.min(0.99, confidence));
  }

  private identifyRisks(
    action: string,
    parameters: Record<string, any>,
    context: DecisionContext
  ): Array<{ risk: string; likelihood: number; impact: number }> {
    const risks: Array<{ risk: string; likelihood: number; impact: number }> = [];

    // Financial risks
    if (action.includes('purchase') || action.includes('order') || action.includes('payment')) {
      risks.push({
        risk: 'Financial loss due to supplier default or quality issues',
        likelihood: 0.1,
        impact: 0.8,
      });
      risks.push({
        risk: 'Budget overrun',
        likelihood: 0.15,
        impact: 0.6,
      });
    }

    // Operational risks
    if (action.includes('supplier') || action.includes('vendor')) {
      risks.push({
        risk: 'Supplier delivery delay',
        likelihood: 0.2,
        impact: 0.5,
      });
      risks.push({
        risk: 'Quality non-compliance',
        likelihood: 0.15,
        impact: 0.7,
      });
    }

    // Compliance risks
    risks.push({
      risk: 'Regulatory compliance violation',
      likelihood: 0.05,
      impact: 0.9,
    });

    // Data risks
    risks.push({
      risk: 'Data accuracy issues in decision making',
      likelihood: 0.1,
      impact: 0.4,
    });

    return risks;
  }

  private identifyBenefits(
    action: string,
    parameters: Record<string, any>,
    context: DecisionContext
  ): Array<{ benefit: string; likelihood: number; impact: number }> {
    const benefits: Array<{ benefit: string; likelihood: number; impact: number }> = [];

    switch (action) {
      case 'create_purchase_order':
        benefits.push({ benefit: 'Secures required inventory/supplies', likelihood: 0.95, impact: 0.8 });
        benefits.push({ benefit: 'Locks in pricing and terms', likelihood: 0.9, impact: 0.6 });
        break;
      case 'search_suppliers':
        benefits.push({ benefit: 'Discovers better suppliers', likelihood: 0.7, impact: 0.7 });
        benefits.push({ benefit: 'Enables competitive pricing', likelihood: 0.8, impact: 0.6 });
        break;
      case 'negotiate_terms':
        benefits.push({ benefit: 'Reduces procurement costs', likelihood: 0.8, impact: 0.8 });
        benefits.push({ benefit: 'Improves payment terms', likelihood: 0.6, impact: 0.5 });
        break;
      default:
        benefits.push({ benefit: 'Advances procurement workflow', likelihood: 0.7, impact: 0.5 });
    }

    return benefits;
  }

  private async scoreOptions(
    options: DecisionOption[],
    context: DecisionContext,
    agent: AiAgentEntity
  ): Promise<DecisionOption[]> {
    for (const option of options) {
      option.confidence = this.calculateOverallScore(option, context, agent);
    }

    // Sort by score descending
    return options.sort((a, b) => b.confidence - a.confidence);
  }

  private calculateOverallScore(
    option: DecisionOption,
    context: DecisionContext,
    agent: AiAgentEntity
  ): number {
    let score = option.confidence * 0.4; // Base confidence weight

    // Goal alignment
    for (const goal of context.goals) {
      const alignment = this.calculateGoalAlignment(option, goal);
      score += alignment * goal.weight * 0.3;
    }

    // Risk adjustment
    const totalRisk = option.risks.reduce((sum, r) => sum + r.likelihood * r.impact, 0);
    score -= totalRisk * 0.2;

    // Benefit boost
    const totalBenefit = option.benefits.reduce((sum, b) => sum + b.likelihood * b.impact, 0);
    score += totalBenefit * 0.1;

    return Math.max(0, Math.min(1, score));
  }

  private calculateGoalAlignment(option: DecisionOption, goal: { name: string; weight: number; target?: any }): number {
    // Simplified goal alignment calculation
    const outcome = option.predictedOutcome;

    switch (goal.name) {
      case 'minimize_cost':
        if (outcome.estimated_savings_pct) {
          return Math.min(outcome.estimated_savings_pct / 20, 1);
        }
        return 0.5;
      case 'minimize_time':
        if (outcome.estimated_time_ms) {
          return Math.max(0, 1 - outcome.estimated_time_ms / 10000);
        }
        return 0.5;
      case 'maximize_quality':
        if (outcome.avg_rating) {
          return outcome.avg_rating / 5;
        }
        return 0.5;
      case 'ensure_compliance':
        return 0.9; // Most actions maintain compliance
      default:
        return 0.5;
    }
  }

  private selectBestOption(
    options: DecisionOption[],
    context: DecisionContext,
    agent: AiAgentEntity
  ): DecisionOption {
    if (options.length === 0) {
      throw new Error('No valid options available');
    }

    // For autonomous agents, pick highest scored
    if (agent.autonomy_level === 'autonomous') {
      return options[0];
    }

    // For supervised/assisted, may need human input for high-risk decisions
    const bestOption = options[0];
    const riskLevel = bestOption.risks.reduce((sum, r) => sum + r.likelihood * r.impact, 0);

    if (riskLevel > 0.5 && agent.autonomy_level === 'assisted') {
      // In assisted mode, flag for human review but still return best
      this.logger.warn(`High-risk decision flagged for review: ${bestOption.action}`);
    }

    return bestOption;
  }

  private generateReasoning(
    chosen: DecisionOption,
    allOptions: DecisionOption[],
    context: DecisionContext
  ): string {
    const reasons = [
      `Selected "${chosen.action}" with ${(chosen.confidence * 100).toFixed(1)}% confidence.`,
      `Expected outcome: ${JSON.stringify(chosen.predictedOutcome)}.`,
      `Key benefits: ${chosen.benefits.map(b => b.benefit).join(', ')}.`,
    ];

    if (chosen.risks.length > 0) {
      reasons.push(`Identified risks: ${chosen.risks.map(r => r.risk).join('; ')}.`);
    }

    if (allOptions.length > 1) {
      reasons.push(`Evaluated ${allOptions.length} alternatives; next best was "${allOptions[1]?.action}" with ${(allOptions[1]?.confidence * 100 || 0).toFixed(1)}% confidence.`);
    }

    return reasons.join(' ');
  }

  private generateOptionReasoning(
    action: string,
    parameters: Record<string, any>,
    outcome: Record<string, any>,
    risks: Array<{ risk: string; likelihood: number; impact: number }>,
    benefits: Array<{ benefit: string; likelihood: number; impact: number }>
  ): string {
    return `Execute ${action} with parameters ${JSON.stringify(parameters)}. ` +
      `Predicted: ${JSON.stringify(outcome)}. ` +
      `Risks: ${risks.map(r => `${r.risk} (${(r.likelihood * 100).toFixed(0)}% likely, ${(r.impact * 100).toFixed(0)}% impact)`).join('; ')}. ` +
      `Benefits: ${benefits.map(b => `${b.benefit} (${(b.likelihood * 100).toFixed(0)}% likely)`).join('; ')}.`;
  }

  private requiresApproval(
    agent: AiAgentEntity,
    option: DecisionOption,
    context: DecisionContext
  ): boolean {
    // Check agent autonomy level
    if (agent.autonomy_level === 'autonomous') {
      // Still check guardrails
      const guardrails = agent.configuration.guardrails;
      if (guardrails?.require_approval_for?.includes(option.action)) {
        return true;
      }
      return false;
    }

    if (agent.autonomy_level === 'supervised') {
      return true; // Always requires approval in supervised mode
    }

    // Assisted mode - check risk and guardrails
    const riskLevel = option.risks.reduce((sum, r) => sum + r.likelihood * r.impact, 0);
    if (riskLevel > 0.4) return true;

    const guardrails = agent.configuration.guardrails;
    if (guardrails?.require_approval_for?.includes(option.action)) return true;

    return false;
  }

  private generateApprovalReason(option: DecisionOption, context: DecisionContext): string {
    const riskLevel = option.risks.reduce((sum, r) => sum + r.likelihood * r.impact, 0);
    return `Decision requires approval due to ${riskLevel > 0.4 ? 'high risk level' : 'agent autonomy level'}. ` +
      `Action: ${option.action}. ` +
      `Top risk: ${option.risks[0]?.risk || 'None identified'}. ` +
      `Confidence: ${(option.confidence * 100).toFixed(1)}%.`;
  }

  async recordDecision(
    executionId: string,
    decision: DecisionResult
  ): Promise<void> {
    const execution = await this.executionRepo.findOne({ where: { id: executionId } });
    if (!execution) return;

    const decisions = execution.decisions || [];
    decisions.push({
      decision_id: decision.decisionId,
      type: decision.chosenOption.action,
      reasoning: decision.reasoning,
      confidence: decision.chosenOption.confidence,
      options_considered: decision.allOptions.map(o => ({
        option: o.action,
        score: o.confidence,
        reason: o.reasoning,
      })),
      chosen_option: decision.chosenOption.action,
      requires_approval: decision.requiresApproval,
      approved: !decision.requiresApproval,
      approved_by: decision.requiresApproval ? null : 'auto',
      approved_at: decision.requiresApproval ? null : new Date(),
    });

    execution.decisions = decisions;
    await this.executionRepo.save(execution);
  }
}