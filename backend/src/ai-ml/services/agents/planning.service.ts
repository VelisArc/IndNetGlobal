import { Injectable, Logger } from '@nestjs/common';
import { LLMService } from '../llm.service';
import { ToolRegistryService, ToolDefinition } from './tool-registry.service';
import { MemoryService, ProceduralMemory } from './memory.service';
import { ConfigService } from '@nestjs/config';
import { LLMModel, MessageRole } from '../../entities/llm-conversation.entity';

export interface ExecutionPlan {
  id: string;
  steps: PlanStep[];
  estimatedDuration: number;
  estimatedCost: number;
  riskLevel: 'low' | 'medium' | 'high';
  requiresApproval: boolean;
  fallbackPlans: FallbackPlan[];
  metadata: PlanMetadata;
}

export interface PlanStep {
  id: string;
  description: string;
  tool: string;
  parameters: Record<string, any>;
  dependsOn: string[];
  estimatedDuration: number;
  estimatedCost: number;
  riskLevel: 'low' | 'medium' | 'high';
  requiresApproval: boolean;
  retryPolicy: RetryPolicy;
  fallback?: PlanStep;
  metadata: StepMetadata;
}

export interface FallbackPlan {
  triggerCondition: string;
  steps: PlanStep[];
  estimatedDuration: number;
}

export interface RetryPolicy {
  maxRetries: number;
  backoffMs: number;
  backoffMultiplier: number;
  retryableErrors: string[];
}

export interface StepMetadata {
  parallelizable: boolean;
  criticalPath: boolean;
  resources: string[];
  assumptions: string[];
  cacheable?: boolean;
  cacheTtl?: number;
}

export interface PlanMetadata {
  createdAt: Date;
  createdBy: string;
  confidence: number;
  assumptions: string[];
  constraints: string[];
  successCriteria: string[];
  updatedAt?: Date;
}

export interface PlanningContext {
  agentId: string;
  organizationId: string;
  userId: string;
  task: string;
  input: any;
  availableTools: ToolDefinition[];
  memory: any;
  budget?: { allocated: number; spent: number };
  guardrails: any;
  deadline?: Date;
}

@Injectable()
export class PlanningService {
  private readonly logger = new Logger(PlanningService.name);
  private planCache: Map<string, ExecutionPlan> = new Map();

  constructor(
    private readonly llmService: LLMService,
    private readonly toolRegistry: ToolRegistryService,
    private readonly memoryService: MemoryService,
    private readonly configService: ConfigService,
  ) {}

  async createPlan(
    agent: any,
    context: ExecutionContext,
    memory: any,
  ): Promise<ExecutionPlan> {
    const planningContext: PlanningContext = {
      agentId: agent.id,
      organizationId: context.organizationId,
      userId: context.userId,
      task: context.input?.task || 'Execute autonomous task',
      input: context.input,
      availableTools: this.toolRegistry.getAllTools().filter(t =>
        context.availableTools.includes(t.definition.name)
      ).map(t => t.definition),
      memory,
      budget: context.budget,
      guardrails: this.getAgentGuardrails(agent),
      deadline: context.metadata?.deadline ? new Date(context.metadata.deadline) : undefined,
    };

    // Check for existing procedural memory that matches
    const relevantProcedures = memory.procedural.filter(p =>
      this.taskMatchesProcedure(planningContext.task, p.procedure)
    );

    if (relevantProcedures.length > 0) {
      // Adapt best matching procedure
      const bestProcedure = relevantProcedures.sort((a, b) => b.successRate - a.successRate)[0];
      return this.adaptProcedure(planningContext, bestProcedure);
    }

    // Generate new plan using LLM
    return this.generatePlanWithLLM(planningContext, agent);
  }

  private async generatePlanWithLLM(
    context: PlanningContext,
    agent: any,
  ): Promise<ExecutionPlan> {
    const systemPrompt = this.buildPlanningSystemPrompt(agent, context);
    const userPrompt = this.buildPlanningPrompt(context);

    const response = await this.llmService.chatCompletion({
      organizationId: context.organizationId,
      userId: context.userId,
      messages: [
        { role: MessageRole.SYSTEM, content: systemPrompt },
        { role: MessageRole.USER, content: userPrompt },
      ],
      model: LLMModel.GPT_4O,
      temperature: 0.2,
      maxTokens: 4000,
      response_format: { type: 'json_object' },
    });

    const plan = this.parsePlanResponse(response.content);
    return this.validateAndEnrichPlan(plan, context);
  }

  private buildPlanningSystemPrompt(agent: any, context: PlanningContext): string {
    return `You are an expert AI planner for ${agent.name}, an autonomous agent in the IndNetGlobal B2B procurement platform.

Your job is to create detailed, executable plans for complex tasks. Plans must be:
1. Specific and actionable - each step maps to a concrete tool call
2. Realistic - respect time, cost, and resource constraints
3. Safe - include approval gates for high-risk actions
4. Resilient - include fallback strategies
5. Efficient - minimize unnecessary steps

AVAILABLE TOOLS:
${context.availableTools.map(t => `- ${t.name}: ${t.description} (risk: ${t.riskLevel}, cost: ₹${t.estimatedCost}, approval: ${t.requiresApproval})`).join('\n')}

GUARDRAILS:
- Max spend per action: ₹${context.guardrails.maxSpendPerAction}
- Max spend per execution: ₹${context.guardrails.maxSpendPerExecution}
- Require approval above: ₹${context.guardrails.requireApprovalAbove}
- Require human for: ${context.guardrails.requireHumanFor.join(', ') || 'None'}

OUTPUT FORMAT (JSON):
{
  "id": "plan_<uuid>",
  "steps": [
    {
      "id": "step_1",
      "description": "Clear description of what this step accomplishes",
      "tool": "tool_name",
      "parameters": { "param1": "value1" },
      "dependsOn": [],
      "estimatedDuration": 5000,
      "estimatedCost": 100,
      "riskLevel": "low",
      "requiresApproval": false,
      "retryPolicy": { "maxRetries": 2, "backoffMs": 1000, "backoffMultiplier": 2, "retryableErrors": ["timeout", "rate_limit"] },
      "fallback": { ... },
      "metadata": { "parallelizable": false, "criticalPath": true, "resources": [], "assumptions": [] }
    }
  ],
  "estimatedDuration": 30000,
  "estimatedCost": 500,
  "riskLevel": "medium",
  "requiresApproval": true,
  "fallbackPlans": [
    { "triggerCondition": "primary_tool_fails", "steps": [...], "estimatedDuration": 15000 }
  ],
  "metadata": {
    "createdAt": "2024-01-01T00:00:00Z",
    "createdBy": "agent_id",
    "confidence": 0.85,
    "assumptions": ["assumption1"],
    "constraints": ["constraint1"],
    "successCriteria": ["criteria1"]
  }
}

PRINCIPLES:
- Break complex tasks into atomic, tool-executable steps
- Identify dependencies between steps for parallelization
- Always include error handling and retry logic
- Prefer existing proven procedures over novel approaches
- Consider budget and time constraints
- Plan for partial failure scenarios`;
  }

  private buildPlanningPrompt(context: PlanningContext): string {
    return `TASK: ${context.task}

INPUT DATA:
${JSON.stringify(context.input, null, 2)}

MEMORY CONTEXT:
- Recent successful procedures: ${context.memory.procedural?.length || 0}
- Relevant semantic knowledge: ${context.memory.semantic?.length || 0}
- Recent episodic experiences: ${context.memory.episodic?.length || 0}

CONSTRAINTS:
- Budget: ₹${context.budget?.allocated || 'unlimited'} (spent: ₹${context.budget?.spent || 0})
- Deadline: ${context.deadline?.toISOString() || 'none'}
- Available tools: ${context.availableTools.length}

Create a comprehensive execution plan. Consider:
1. What is the optimal sequence of tool calls?
2. Which steps can run in parallel?
3. Where are approval gates needed?
4. What are the fallback strategies?
5. What assumptions am I making?
6. How will I verify success at each step?`;
  }

  private parsePlanResponse(content: string): ExecutionPlan {
    try {
      return JSON.parse(content);
    } catch (error) {
      this.logger.error('Failed to parse plan response', error);
      throw new Error('Invalid plan format from LLM');
    }
  }

  private validateAndEnrichPlan(plan: ExecutionPlan, context: PlanningContext): ExecutionPlan {
    // Validate all tools exist
    for (const step of plan.steps) {
      const tool = this.toolRegistry.getTool(step.tool);
      if (!tool) {
        throw new Error(`Tool ${step.tool} not found in registry`);
      }

      // Enrich with tool metadata
      step.estimatedCost = tool.definition.estimatedCost;
      step.riskLevel = tool.definition.riskLevel;
      step.requiresApproval = tool.definition.requiresApproval;

      // Check guardrails
      if (step.estimatedCost > context.guardrails.maxSpendPerAction) {
        step.requiresApproval = true;
        step.riskLevel = 'high';
      }
    }

    // Recalculate totals
    plan.estimatedCost = plan.steps.reduce((sum, s) => sum + s.estimatedCost, 0);
    plan.estimatedDuration = this.calculateCriticalPathDuration(plan.steps);
    plan.riskLevel = this.calculateOverallRisk(plan.steps);
    plan.requiresApproval = plan.steps.some(s => s.requiresApproval) || plan.estimatedCost > context.guardrails.requireApprovalAbove;

    // Add metadata
    plan.metadata = {
      createdAt: new Date(),
      createdBy: context.agentId,
      confidence: 0.8,
      assumptions: plan.metadata?.assumptions || [],
      constraints: plan.metadata?.constraints || [],
      successCriteria: plan.metadata?.successCriteria || [],
    };

    return plan;
  }

  private calculateCriticalPathDuration(steps: PlanStep[]): number {
    // Simple critical path calculation
    const stepMap = new Map(steps.map(s => [s.id, s]));
    const durations = new Map<string, number>();

    for (const step of steps) {
      const depDurations = step.dependsOn.map(d => durations.get(d) || 0);
      const maxDepDuration = Math.max(...depDurations, 0);
      durations.set(step.id, maxDepDuration + step.estimatedDuration);
    }

    return Math.max(...durations.values(), 0);
  }

  private calculateOverallRisk(steps: PlanStep[]): 'low' | 'medium' | 'high' {
    const highRisk = steps.filter(s => s.riskLevel === 'high').length;
    const mediumRisk = steps.filter(s => s.riskLevel === 'medium').length;

    if (highRisk > 0) return 'high';
    if (mediumRisk > 2) return 'high';
    if (mediumRisk > 0) return 'medium';
    return 'low';
  }

  private adaptProcedure(context: PlanningContext, procedure: ProceduralMemory): ExecutionPlan {
    this.logger.log(`Adapting procedure: ${procedure.procedure}`);

    const steps: PlanStep[] = procedure.steps.map((step, index) => ({
      id: `step_${index + 1}`,
      description: step.description,
      tool: step.tool,
      parameters: step.parameters,
      dependsOn: step.dependsOn,
      estimatedDuration: step.estimatedDuration,
      estimatedCost: this.toolRegistry.getTool(step.tool)?.definition.estimatedCost || 100,
      riskLevel: this.toolRegistry.getTool(step.tool)?.definition.riskLevel || 'low',
      requiresApproval: this.toolRegistry.getTool(step.tool)?.definition.requiresApproval || false,
      retryPolicy: { maxRetries: 2, backoffMs: 1000, backoffMultiplier: 2, retryableErrors: ['timeout', 'rate_limit'] },
      metadata: { parallelizable: false, criticalPath: true, resources: [], assumptions: [] },
    }));

    return {
      id: `plan_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      steps,
      estimatedDuration: procedure.avgDuration,
      estimatedCost: steps.reduce((sum, s) => sum + s.estimatedCost, 0),
      riskLevel: 'low',
      requiresApproval: false,
      fallbackPlans: [],
      metadata: {
        createdAt: new Date(),
        createdBy: context.agentId,
        confidence: procedure.successRate,
        assumptions: ['Adapted from proven procedure'],
        constraints: [],
        successCriteria: ['Complete all steps successfully'],
      },
    };
  }

  private taskMatchesProcedure(task: string, procedure: string): boolean {
    const taskLower = task.toLowerCase();
    const procLower = procedure.toLowerCase();

    // Simple keyword matching - in production use embeddings
    const taskKeywords = taskLower.split(/\s+/).filter(w => w.length > 3);
    const procKeywords = procLower.split(/\s+/).filter(w => w.length > 3);

    const matches = taskKeywords.filter(k => procKeywords.includes(k)).length;
    return matches >= 2 || taskLower.includes(procLower) || procLower.includes(taskLower);
  }

  private getAgentGuardrails(agent: any): any {
    return {
      maxSpendPerAction: agent.toolConfig?.guardrails?.maxSpendPerAction || 10000,
      maxSpendPerExecution: agent.toolConfig?.guardrails?.maxSpendPerExecution || 50000,
      requireApprovalAbove: agent.toolConfig?.guardrails?.requireApprovalAbove || 5000,
      requireHumanFor: agent.toolConfig?.guardrails?.requireHumanFor || [],
    };
  }

  async updatePlan(
    planId: string,
    updates: Partial<ExecutionPlan>,
    context: PlanningContext,
  ): Promise<ExecutionPlan> {
    const plan = this.planCache.get(planId);
    if (!plan) throw new Error(`Plan ${planId} not found`);

    const updated = { ...plan, ...updates };
    updated.metadata = { ...plan.metadata, ...updates.metadata, updatedAt: new Date() };

    this.planCache.set(planId, updated);
    return this.validateAndEnrichPlan(updated, context);
  }

  async getPlan(planId: string): Promise<ExecutionPlan | null> {
    return this.planCache.get(planId) || null;
  }

  async optimizePlan(plan: ExecutionPlan, context: PlanningContext): Promise<ExecutionPlan> {
    // Identify parallelizable steps
    const optimized = this.parallelizeSteps(plan);

    // Remove redundant steps
    const deduped = this.deduplicateSteps(optimized);

    // Add caching hints
    const withCaching = this.addCachingHints(deduped, context);

    return this.validateAndEnrichPlan(withCaching, context);
  }

  private parallelizeSteps(plan: ExecutionPlan): ExecutionPlan {
    const steps = [...plan.steps];
    const stepMap = new Map(steps.map(s => [s.id, s]));

    // Mark steps as parallelizable if no dependencies and independent resources
    for (const step of steps) {
      const deps = step.dependsOn.map(id => stepMap.get(id));
      const hasBlockingDep = deps.some(d => d && d.metadata.criticalPath);

      if (step.dependsOn.length === 0 || !hasBlockingDep) {
        // Check if resources conflict with other parallelizable steps
        const resourceConflict = steps.some(s =>
          s !== step &&
          s.metadata.parallelizable &&
          this.resourcesConflict(step.metadata.resources, s.metadata.resources)
        );

        step.metadata.parallelizable = !resourceConflict;
      }
    }

    return { ...plan, steps };
  }

  private resourcesConflict(resources1: string[], resources2: string[]): boolean {
    // Check for conflicting resources (e.g., same API rate limit, same database table)
    const conflicts = [
      ['api_rate_limit', 'api_rate_limit'],
      ['database_write', 'database_write'],
      ['external_api', 'external_api'],
    ];

    for (const [r1, r2] of conflicts) {
      if (resources1.includes(r1) && resources2.includes(r2)) return true;
    }
    return false;
  }

  private deduplicateSteps(plan: ExecutionPlan): ExecutionPlan {
    const seen = new Map<string, PlanStep>();
    const uniqueSteps: PlanStep[] = [];

    for (const step of plan.steps) {
      const key = `${step.tool}:${JSON.stringify(step.parameters)}`;
      if (!seen.has(key)) {
        seen.set(key, step);
        uniqueSteps.push(step);
      } else {
        // Merge dependencies
        const existing = seen.get(key)!;
        existing.dependsOn = [...new Set([...existing.dependsOn, ...step.dependsOn])];
      }
    }

    return { ...plan, steps: uniqueSteps };
  }

  private addCachingHints(plan: ExecutionPlan, context: PlanningContext): ExecutionPlan {
    // Add cache hints for idempotent operations
    for (const step of plan.steps) {
      const tool = this.toolRegistry.getTool(step.tool);
      if (tool && ['query_knowledge_base', 'check_stock', 'get_financial_report', 'search_web'].includes(step.tool)) {
        step.metadata = { ...step.metadata, cacheable: true, cacheTtl: 300000 };
      }
    }
    return plan;
  }
}

// Need to import ExecutionContext
interface ExecutionContext {
  organizationId: string;
  userId: string;
  agentId: string;
  input: any;
  metadata?: Record<string, any>;
  availableTools: string[];
  budget?: { allocated: number; spent: number };
  parentExecutionId?: string;
}
