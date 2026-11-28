import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository, InjectDataSource } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { LLMService } from '../llm.service';
import { RAGService } from '../rag/rag.service';
import { AgentService } from '../agents/agent.service';
import { AuditService } from '../../../audit/audit.service';
import { NotificationService } from '../../../notifications/services/notification.service';
import { AiAgentEntity, AgentStatus, AgentType } from '../../entities/agent/ai-agent.entity';
import { AiAgentStepEntity, AgentStepType, AgentStepStatus } from '../../entities/agent/ai-agent-step.entity';
import { AiAgentExecutionEntity, AgentExecutionStatus } from '../../entities/agent/ai-agent-execution.entity';
import { MessageRole } from '../../entities/llm-conversation.entity';

export interface WorkflowTemplate {
  id: string;
  name: string;
  description: string;
  category: WorkflowCategory;
  version: string;
  tags: string[];
  steps: WorkflowTemplateStep[];
  variables: WorkflowVariable[];
  triggers: WorkflowTrigger[];
  estimated_duration_minutes: number;
  complexity: 'simple' | 'medium' | 'complex';
}

export interface WorkflowTemplateStep {
  step_id: string;
  name: string;
  description: string;
  type: AgentStepType;
  config: Record<string, any>;
  input_mapping: Record<string, any>;
  output_mapping: Record<string, any>;
  depends_on: string[];
  is_parallel: boolean;
  parallel_group_id?: string;
  order_index: number;
  estimated_duration_minutes: number;
  required_roles: string[];
  timeout_minutes?: number;
  retry_config?: {
    max_retries?: number;
    retry_delay_seconds?: number;
    backoff_multiplier?: number;
    retry_on?: string[];
  };
  conditions?: Record<string, any>;
}

export interface WorkflowVariable {
  name: string;
  type: 'string' | 'number' | 'boolean' | 'object' | 'array' | 'date';
  description: string;
  required: boolean;
  default_value?: any;
  validation?: Record<string, any>;
  sensitive: boolean;
}

export interface WorkflowTrigger {
  type: 'manual' | 'scheduled' | 'event' | 'webhook' | 'threshold';
  config: Record<string, any>;
  description: string;
}

export enum WorkflowCategory {
  PROCUREMENT = 'procurement',
  INVENTORY = 'inventory',
  SUPPLIER_ONBOARDING = 'supplier_onboarding',
  QUOTE_MANAGEMENT = 'quote_management',
  ORDER_PROCESSING = 'order_processing',
  INVOICE_PROCESSING = 'invoice_processing',
  QUALITY_CONTROL = 'quality_control',
  COMPLIANCE = 'compliance',
  REPORTING = 'reporting',
  CUSTOM = 'custom',
}

export interface WorkflowInstance {
  id: string;
  template_id: string;
  name: string;
  status: WorkflowInstanceStatus;
  variables: Record<string, any>;
  current_step: number;
  total_steps: number;
  started_at: Date;
  completed_at?: Date;
  created_by: string;
  organization_id: string;
  execution_log: WorkflowExecutionLog[];
}

export enum WorkflowInstanceStatus {
  DRAFT = 'draft',
  PENDING = 'pending',
  RUNNING = 'running',
  PAUSED = 'paused',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
  REQUIRES_APPROVAL = 'requires_approval',
}

export interface WorkflowExecutionLog {
  step_id: string;
  step_name: string;
  status: AgentStepStatus;
  started_at: Date;
  completed_at?: Date;
  input: Record<string, any>;
  output: Record<string, any>;
  error?: string;
  executed_by?: string;
}

export interface WorkflowBuilderRequest {
  organization_id: string;
  name: string;
  description: string;
  category: WorkflowCategory;
  trigger: WorkflowTrigger;
  steps: WorkflowBuilderStep[];
  variables: WorkflowVariable[];
  settings?: WorkflowSettings;
}

export interface WorkflowBuilderStep {
  step_id: string;
  name: string;
  description: string;
  type: AgentStepType;
  config: Record<string, any>;
  input_mapping: Record<string, any>;
  output_mapping: Record<string, any>;
  depends_on: string[];
  is_parallel: boolean;
  parallel_group_id?: string;
  order_index: number;
  required_roles: string[];
  conditions?: Record<string, any>;
  timeout_minutes?: number;
  retry_config?: RetryConfig;
}

export interface RetryConfig {
  max_retries: number;
  retry_delay_seconds: number;
  backoff_multiplier: number;
  retry_on: string[];
}

export interface WorkflowSettings {
  require_approval: boolean;
  approval_roles: string[];
  timeout_minutes: number;
  notify_on_completion: boolean;
  notify_on_failure: boolean;
  notification_channels: string[];
  audit_level: 'basic' | 'detailed' | 'full';
}

export interface GeneratedWorkflow {
  template: WorkflowTemplate;
  agent_config: Partial<AiAgentEntity>;
  steps: Partial<AiAgentStepEntity>[];
  explanation: string;
  estimated_savings: {
    time_hours_per_month: number;
    cost_reduction_pct: number;
  };
}

@Injectable()
export class WorkflowBuilderService {
  private readonly logger = new Logger(WorkflowBuilderService.name);

  constructor(
    @InjectRepository(AiAgentEntity)
    private readonly agentRepo: Repository<AiAgentEntity>,
    @InjectRepository(AiAgentStepEntity)
    private readonly stepRepo: Repository<AiAgentStepEntity>,
    @InjectRepository(AiAgentExecutionEntity)
    private readonly executionRepo: Repository<AiAgentExecutionEntity>,
    @InjectDataSource() private readonly ds: DataSource,
    private readonly llmService: LLMService,
    private readonly ragService: RAGService,
    private readonly agentService: AgentService,
    private readonly auditService: AuditService,
    private readonly notificationService: NotificationService,
  ) {}

  // ============================================================
  // AI-Powered Workflow Generation
  // ============================================================

  async generateWorkflow(
    organizationId: string,
    request: {
      process_name: string;
      description: string;
      trigger_type: 'manual' | 'scheduled' | 'event' | 'webhook';
      trigger_config?: Record<string, any>;
      category?: WorkflowCategory;
      requirements?: string[];
      constraints?: string[];
      integrations?: string[];
    },
  ): Promise<GeneratedWorkflow> {
    const modelConfig = await this.llmService.getDefaultModel(organizationId, 'chat');
    if (!modelConfig) throw new Error('No default model configured');

    // Get relevant context from knowledge base
    let context = '';
    if (request.category) {
      const kbResult = await this.ragService.queryWithContext(
        organizationId,
        `workflow best practices ${request.category} ${request.process_name}`,
        [], // Would use relevant KB IDs
      );
      context = kbResult.answer;
    }

    const prompt = `Design a comprehensive workflow for: ${request.process_name}

DESCRIPTION: ${request.description}
CATEGORY: ${request.category || 'custom'}
TRIGGER: ${request.trigger_type} ${JSON.stringify(request.trigger_config || {})}
REQUIREMENTS: ${request.requirements?.join(', ') || 'None specified'}
CONSTRAINTS: ${request.constraints?.join(', ') || 'None specified'}
INTEGRATIONS: ${request.integrations?.join(', ') || 'None specified'}

CONTEXT FROM KNOWLEDGE BASE:
${context}

Create a detailed workflow template with:
1. Steps with proper ordering and dependencies
2. Step configurations for each type (LLM_CALL, TOOL_CALL, CONDITION, APPROVAL, NOTIFICATION, DATA_FETCH, DATA_TRANSFORM, API_CALL, HUMAN_TASK, WAIT)
3. Input/output mappings for data flow
4. Variables needed
5. Error handling and retry logic
5. Approval points
6. Notifications

Return JSON:
{
  "template": {
    "name": "string",
    "description": "string",
    "category": "string",
    "version": "1.0.0",
    "tags": ["string"],
    "steps": [
      {
        "step_id": "string",
        "name": "string",
        "description": "string",
        "type": "LLM_CALL|TOOL_CALL|CONDITION|APPROVAL|NOTIFICATION|DATA_FETCH|DATA_TRANSFORM|API_CALL|HUMAN_TASK|WAIT",
        "config": {},
        "input_mapping": {},
        "output_mapping": {},
        "depends_on": ["step_id"],
        "is_parallel": false,
        "parallel_group_id": "string|null",
        "order_index": 0,
        "estimated_duration_minutes": 0,
        "required_roles": ["string"],
        "conditions": {},
        "timeout_minutes": 30,
        "retry_config": {"max_retries": 3, "retry_delay_seconds": 60, "backoff_multiplier": 2, "retry_on": ["timeout", "error"]}
      }
    ],
    "variables": [
      {"name": "string", "type": "string|number|boolean|object|array|date", "description": "string", "required": true, "default_value": null, "validation": {}, "sensitive": false}
    ],
    "triggers": [{"type": "string", "config": {}, "description": "string"}],
    "estimated_duration_minutes": 0,
    "complexity": "simple|medium|complex"
  },
  "agent_config": {
    "name": "string",
    "description": "string",
    "type": "WORKFLOW_AUTOMATION",
    "trigger_type": "EVENT",
    "trigger_config": {},
    "configuration": {},
    "capabilities": {"workflow_generation": true, "process_mining": true},
    "goals": {},
    "constraints": {},
    "tools": {},
    "llm_model": "gpt-4o",
    "llm_provider": "openai",
    "llm_parameters": {"temperature": 0.3, "max_tokens": 4096},
    "system_prompt": "string",
    "max_iterations": 20,
    "timeout_seconds": 1800,
    "requires_approval": false,
    "approval_config": {}
  },
  "steps": [],
  "explanation": "string",
  "estimated_savings": {"time_hours_per_month": 0, "cost_reduction_pct": 0}
}`;

    const response = await this.llmService.chatCompletion(modelConfig, {
      model: modelConfig.model_id,
      messages: [
        { role: MessageRole.SYSTEM, content: 'You are an expert workflow designer for B2B procurement automation. Create detailed, production-ready workflows.' },
        { role: MessageRole.USER, content: prompt },
      ],
      temperature: 0.3,
      max_tokens: 4000,
    });

    try {
      const result = JSON.parse(response.content);

      // Validate and enhance
      const validated = this.validateAndEnhanceWorkflow(result, request);

      return validated;
    } catch (error) {
      throw new Error(`Failed to generate workflow: ${error.message}`);
    }
  }

  private validateAndEnhanceWorkflow(
    result: any,
    request: any,
  ): GeneratedWorkflow {
    // Ensure required fields
    const template: WorkflowTemplate = {
      id: `wf_${Date.now()}`,
      name: result.template?.name || request.process_name,
      description: result.template?.description || request.description,
      category: result.template?.category || request.category || WorkflowCategory.CUSTOM,
      version: result.template?.version || '1.0.0',
      tags: result.template?.tags || [request.category || 'custom'],
      steps: result.template?.steps || [],
      variables: result.template?.variables || [],
      triggers: result.template?.triggers || [{
        type: request.trigger_type,
        config: request.trigger_config || {},
        description: `Trigger: ${request.trigger_type}`,
      }],
      estimated_duration_minutes: result.template?.estimated_duration_minutes ||
        result.template?.steps?.reduce((sum: number, s: any) => sum + (s.estimated_duration_minutes || 5), 0) || 30,
      complexity: result.template?.complexity || 'medium',
    };

    // Validate steps
    for (const step of template.steps) {
      step.step_id = step.step_id || `step_${step.order_index}`;
      step.type = step.type || AgentStepType.LLM_CALL;
      step.depends_on = step.depends_on || [];
      step.input_mapping = step.input_mapping || {};
      step.output_mapping = step.output_mapping || {};
      step.config = step.config || {};
      step.required_roles = step.required_roles || ['procurement_manager'];
      step.timeout_minutes = step.timeout_minutes || 30;
      step.retry_config = step.retry_config || {
        max_retries: 3,
        retry_delay_seconds: 60,
        backoff_multiplier: 2,
        retry_on: ['timeout', 'error'],
      };
    }

    // Validate variables
    for (const variable of template.variables) {
      variable.type = variable.type || 'string';
      variable.required = variable.required ?? true;
      variable.sensitive = variable.sensitive ?? false;
    }

    const agentConfig = result.agent_config || {
      name: `${template.name} Agent`,
      description: `Automated agent for ${template.name}`,
      type: AgentType.WORKFLOW_AUTOMATION,
    };

    return {
      template,
      agent_config: agentConfig,
      steps: template.steps.map(s => ({
        agent_id: '', // Will be set when agent is created
        step_id: s.step_id,
        name: s.name,
        description: s.description,
        step_type: s.type,
        order_index: s.order_index,
        config: s.config,
        input_mapping: s.input_mapping,
        output_mapping: s.output_mapping,
        conditions: s.conditions || {},
        depends_on: s.depends_on,
        is_parallel: s.is_parallel,
        parallel_group_id: s.parallel_group_id,
        max_retries: s.retry_config?.max_retries || 3,
        timeout_seconds: (s.timeout_minutes || 30) * 60,
        continue_on_failure: false,
        fallback_config: {},
      })),
      explanation: result.explanation || `Generated workflow for ${request.process_name}`,
      estimated_savings: result.estimated_savings || {
        time_hours_per_month: template.estimated_duration_minutes * 4 / 60, // Assume 4 runs/month
        cost_reduction_pct: 15,
      },
    };
  }

  // ============================================================
  // Deploy Workflow as Agent
  // ============================================================

  async deployWorkflow(
    organizationId: string,
    generatedWorkflow: GeneratedWorkflow,
    actorId: string,
  ): Promise<AiAgentEntity> {
    // Create agent
    const agent = await this.agentService.createAgent({
      organization_id: organizationId,
      name: generatedWorkflow.agent_config.name || generatedWorkflow.template.name,
      description: generatedWorkflow.agent_config.description,
      type: generatedWorkflow.agent_config.type,
      trigger_type: generatedWorkflow.agent_config.trigger_type,
      trigger_config: generatedWorkflow.agent_config.trigger_config,
      configuration: generatedWorkflow.agent_config.configuration,
      capabilities: generatedWorkflow.agent_config.capabilities,
      goals: generatedWorkflow.agent_config.goals,
      constraints: generatedWorkflow.agent_config.constraints,
      tools: generatedWorkflow.agent_config.tools,
      llm_model: generatedWorkflow.agent_config.llm_model,
      llm_provider: generatedWorkflow.agent_config.llm_provider,
      llm_parameters: generatedWorkflow.agent_config.llm_parameters,
      system_prompt: generatedWorkflow.agent_config.system_prompt || this.generateSystemPrompt(generatedWorkflow.template),
      max_iterations: generatedWorkflow.agent_config.max_iterations,
      timeout_seconds: generatedWorkflow.agent_config.timeout_seconds,
      requires_approval: generatedWorkflow.agent_config.requires_approval,
      approval_config: generatedWorkflow.agent_config.approval_config,
    }, actorId);

    // Create steps
    for (const step of generatedWorkflow.steps) {
      await this.stepRepo.save(this.stepRepo.create({
        ...step,
        agent_id: agent.id,
      }));
    }

    // Activate agent
    await this.agentService.activateAgent(organizationId, agent.id, actorId);

    await this.auditService.log({
      organization_id: organizationId,
      actor_id: actorId,
      action: 'workflow_builder.deploy',
      resource_type: 'ai_agent',
      resource_id: agent.id,
      metadata: { template_name: generatedWorkflow.template.name, category: generatedWorkflow.template.category },
    });

    return agent;
  }

  private generateSystemPrompt(template: WorkflowTemplate): string {
    return `You are an AI agent executing the "${template.name}" workflow.
${template.description}

Workflow Steps:
${template.steps.map(s => `${s.order_index + 1}. ${s.name} (${s.type}): ${s.description}`).join('\n')}

Variables:
${template.variables.map(v => `- ${v.name} (${v.type}): ${v.description}`).join('\n')}

Follow the workflow steps in order. Use the available tools to execute each step.
Handle errors gracefully and report progress.`;
  }

  // ============================================================
  // Workflow Templates Library
  // ============================================================

  async getWorkflowTemplates(
    organizationId: string,
    category?: WorkflowCategory,
  ): Promise<WorkflowTemplate[]> {
    // Built-in templates
    const builtInTemplates = this.getBuiltInTemplates();

    // User-created templates (would query database)
    const userTemplates: WorkflowTemplate[] = [];

    let templates = [...builtInTemplates, ...userTemplates];

    if (category) {
      templates = templates.filter(t => t.category === category);
    }

    return templates;
  }

  private getBuiltInTemplates(): WorkflowTemplate[] {
    return [
      {
        id: 'template_po_approval',
        name: 'Purchase Order Approval Workflow',
        description: 'Multi-level approval workflow for purchase orders with amount-based routing',
        category: WorkflowCategory.PROCUREMENT,
        version: '1.0.0',
        tags: ['procurement', 'approval', 'purchase-order'],
        steps: [
          {
            step_id: 'validate_po',
            name: 'Validate PO Data',
            description: 'Check PO completeness and compliance',
            type: AgentStepType.DATA_FETCH,
            config: { query: 'SELECT * FROM purchase_orders WHERE id = {{po_id}}' },
            input_mapping: { po_id: '{{input.po_id}}' },
            output_mapping: { po_data: 'result' },
            depends_on: [],
            is_parallel: false,
            order_index: 0,
            estimated_duration_minutes: 2,
            required_roles: ['procurement_manager'],
          },
          {
            step_id: 'check_budget',
            name: 'Budget Check',
            description: 'Verify budget availability',
            type: AgentStepType.TOOL_CALL,
            config: { tool_name: 'check_budget', arguments_mapping: { cost_center_id: '{{po_data.cost_center_id}}', amount: '{{po_data.total_amount}}' } },
            input_mapping: { cost_center_id: '{{po_data.cost_center_id}}', amount: '{{po_data.total_amount}}' },
            output_mapping: { budget_ok: 'result.available', remaining: 'result.remaining' },
            depends_on: ['validate_po'],
            is_parallel: false,
            order_index: 1,
            estimated_duration_minutes: 1,
            required_roles: ['finance_viewer'],
          },
          {
            step_id: 'route_approval',
            name: 'Route for Approval',
            description: 'Determine approval chain based on amount',
            type: AgentStepType.CONDITION,
            config: {
              rules: [
                { field: 'po_data.total_amount', operator: 'less_than', value: 100000, then: 'single_approval' },
                { field: 'po_data.total_amount', operator: 'less_than', value: 1000000, then: 'dual_approval' },
                { field: 'po_data.total_amount', operator: 'greater_than_equal', value: 1000000, then: 'triple_approval' },
              ],
            },
            input_mapping: { total_amount: '{{po_data.total_amount}}' },
            output_mapping: { approval_path: 'result' },
            depends_on: ['check_budget'],
            is_parallel: false,
            order_index: 2,
            estimated_duration_minutes: 1,
            required_roles: ['procurement_manager'],
          },
          // ... more steps would be defined
        ],
        variables: [
          { name: 'po_id', type: 'string', description: 'Purchase Order ID', required: true, sensitive: false },
          { name: 'requester_id', type: 'string', description: 'Requester User ID', required: true, sensitive: false },
        ],
        triggers: [
          { type: 'event', config: { event: 'po_created' }, description: 'Triggered when PO is created' },
        ],
        estimated_duration_minutes: 30,
        complexity: 'medium',
      },
      {
        id: 'template_supplier_onboarding',
        name: 'Supplier Onboarding Workflow',
        description: 'End-to-end supplier qualification and onboarding process',
        category: WorkflowCategory.SUPPLIER_ONBOARDING,
        version: '1.0.0',
        tags: ['supplier', 'onboarding', 'qualification'],
        steps: [
          {
            step_id: 'collect_info',
            name: 'Collect Supplier Information',
            description: 'Gather company details, certifications, capabilities',
            type: AgentStepType.HUMAN_TASK,
            config: { task_type: 'form', form_template: 'supplier_registration' },
            input_mapping: { supplier_email: '{{input.supplier_email}}' },
            output_mapping: { supplier_data: 'result.form_data' },
            depends_on: [],
            is_parallel: false,
            order_index: 0,
            estimated_duration_minutes: 60,
            required_roles: ['procurement_manager'],
          },
          {
            step_id: 'verify_certifications',
            name: 'Verify Certifications',
            description: 'Check validity of ISO, quality, and compliance certifications',
            type: AgentStepType.TOOL_CALL,
            config: { tool_name: 'verify_certifications', arguments_mapping: { certifications: '{{supplier_data.certifications}}' } },
            input_mapping: { certifications: '{{supplier_data.certifications}}' },
            output_mapping: { certifications_valid: 'result.all_valid', details: 'result.details' },
            depends_on: ['collect_info'],
            is_parallel: false,
            order_index: 1,
            estimated_duration_minutes: 30,
            required_roles: ['compliance'],
          },
          {
            step_id: 'risk_assessment',
            name: 'Risk Assessment',
            description: 'Evaluate financial, operational, and geopolitical risk',
            type: AgentStepType.TOOL_CALL,
            config: { tool_name: 'assess_supplier_risk', arguments_mapping: { supplier_data: '{{supplier_data}}' } },
            input_mapping: { supplier_data: '{{supplier_data}}' },
            output_mapping: { risk_score: 'result.overall_score', risk_level: 'result.risk_level', factors: 'result.factors' },
            depends_on: ['verify_certifications'],
            is_parallel: false,
            order_index: 2,
            estimated_duration_minutes: 15,
            required_roles: ['procurement_manager', 'risk_analyst'],
          },
          {
            step_id: 'approval_gate',
            name: 'Approval Gate',
            description: 'Risk-based approval decision',
            type: AgentStepType.CONDITION,
            config: {
              rules: [
                { field: 'risk_level', operator: 'equals', value: 'low', then: 'auto_approve' },
                { field: 'risk_level', operator: 'equals', value: 'medium', then: 'manager_approval' },
                { field: 'risk_level', operator: 'in', value: ['high', 'critical'], then: 'senior_approval' },
              ],
            },
            input_mapping: { risk_level: '{{risk_level}}' },
            output_mapping: { approval_required: 'result', approver_role: 'result.approver_role' },
            depends_on: ['risk_assessment'],
            is_parallel: false,
            order_index: 3,
            estimated_duration_minutes: 5,
            required_roles: ['procurement_manager'],
          },
        ],
        variables: [
          { name: 'supplier_email', type: 'string', description: 'Supplier contact email', required: true, sensitive: false },
          { name: 'category_ids', type: 'array', description: 'Product categories', required: true, sensitive: false },
        ],
        triggers: [
          { type: 'manual', config: {}, description: 'Manual trigger for new supplier' },
        ],
        estimated_duration_minutes: 120,
        complexity: 'complex',
      },
      {
        id: 'template_invoice_processing',
        name: 'Invoice Processing & 3-Way Match',
        description: 'Automated invoice verification with PO and GRN matching',
        category: WorkflowCategory.INVOICE_PROCESSING,
        version: '1.0.0',
        tags: ['invoice', 'three-way-match', 'accounts-payable'],
        steps: [
          {
            step_id: 'extract_invoice',
            name: 'Extract Invoice Data',
            description: 'OCR and LLM-based data extraction',
            type: AgentStepType.TOOL_CALL,
            config: { tool_name: 'extract_invoice_data', arguments_mapping: { document_id: '{{input.document_id}}' } },
            input_mapping: { document_id: '{{input.document_id}}' },
            output_mapping: { invoice_data: 'result' },
            depends_on: [],
            is_parallel: false,
            order_index: 0,
            estimated_duration_minutes: 2,
            required_roles: ['finance_viewer'],
          },
          {
            step_id: 'match_po',
            name: 'Match Purchase Order',
            description: 'Find and validate matching PO',
            type: AgentStepType.TOOL_CALL,
            config: { tool_name: 'match_invoice_to_po', arguments_mapping: { invoice_data: '{{invoice_data}}' } },
            input_mapping: { invoice_data: '{{invoice_data}}' },
            output_mapping: { po_match: 'result' },
            depends_on: ['extract_invoice'],
            is_parallel: false,
            order_index: 1,
            estimated_duration_minutes: 1,
            required_roles: ['finance_viewer'],
          },
          {
            step_id: 'match_grn',
            name: 'Match Goods Receipt',
            description: 'Verify goods were received',
            type: AgentStepType.TOOL_CALL,
            config: { tool_name: 'match_invoice_to_grn', arguments_mapping: { invoice_data: '{{invoice_data}}', po_id: '{{po_match.po_id}}' } },
            input_mapping: { invoice_data: '{{invoice_data}}', po_id: '{{po_match.po_id}}' },
            output_mapping: { grn_match: 'result' },
            depends_on: ['match_po'],
            is_parallel: false,
            order_index: 2,
            estimated_duration_minutes: 1,
            required_roles: ['finance_viewer'],
          },
          {
            step_id: 'verify_prices',
            name: 'Verify Prices',
            description: 'Compare invoice prices with PO',
            type: AgentStepType.TOOL_CALL,
            config: { tool_name: 'verify_prices', arguments_mapping: { invoice_data: '{{invoice_data}}', po_id: '{{po_match.po_id}}' } },
            input_mapping: { invoice_data: '{{invoice_data}}', po_id: '{{po_match.po_id}}' },
            output_mapping: { price_verification: 'result' },
            depends_on: ['match_po'],
            is_parallel: true,
            parallel_group_id: 'verification',
            order_index: 3,
            estimated_duration_minutes: 1,
            required_roles: ['finance_viewer'],
          },
          {
            step_id: 'verify_quantities',
            name: 'Verify Quantities',
            description: 'Compare invoice quantities with PO and GRN',
            type: AgentStepType.TOOL_CALL,
            config: { tool_name: 'verify_quantities', arguments_mapping: { invoice_data: '{{invoice_data}}', po_id: '{{po_match.po_id}}', grn_id: '{{grn_match.grn_id}}' } },
            input_mapping: { invoice_data: '{{invoice_data}}', po_id: '{{po_match.po_id}}', grn_id: '{{grn_match.grn_id}}' },
            output_mapping: { quantity_verification: 'result' },
            depends_on: ['match_grn'],
            is_parallel: true,
            parallel_group_id: 'verification',
            order_index: 4,
            estimated_duration_minutes: 1,
            required_roles: ['finance_viewer'],
          },
          {
            step_id: 'decision',
            name: 'Approval Decision',
            description: 'Determine if invoice can be approved',
            type: AgentStepType.CONDITION,
            config: {
              rules: [
                { field: 'price_verification.verified', operator: 'equals', value: true, then: 'check_qty' },
                { field: 'price_verification.verified', operator: 'equals', value: false, then: 'reject' },
              ],
              nested: {
                check_qty: [
                  { field: 'quantity_verification.verified', operator: 'equals', value: true, then: 'approve' },
                  { field: 'quantity_verification.verified', operator: 'equals', value: false, then: 'review' },
                ],
              },
            },
            input_mapping: { price_verification: '{{price_verification}}', quantity_verification: '{{quantity_verification}}' },
            output_mapping: { decision: 'result' },
            depends_on: ['verify_prices', 'verify_quantities'],
            is_parallel: false,
            order_index: 5,
            estimated_duration_minutes: 1,
            required_roles: ['finance_manager'],
          },
        ],
        variables: [
          { name: 'document_id', type: 'string', description: 'Invoice document ID', required: true, sensitive: false },
        ],
        triggers: [
          { type: 'event', config: { event: 'invoice_uploaded' }, description: 'Triggered when invoice is uploaded' },
        ],
        estimated_duration_minutes: 10,
        complexity: 'medium',
      },
    ];
  }

  // ============================================================
  // Workflow Instance Management
  // ============================================================

  async createWorkflowInstance(
    organizationId: string,
    templateId: string,
    variables: Record<string, any>,
    createdBy: string,
  ): Promise<WorkflowInstance> {
    const template = (await this.getWorkflowTemplates(organizationId)).find(t => t.id === templateId);
    if (!template) throw new NotFoundException('Template not found');

    // Validate required variables
    for (const variable of template.variables) {
      if (variable.required && !(variable.name in variables)) {
        throw new BadRequestException(`Required variable missing: ${variable.name}`);
      }
      // Apply defaults
      if (!(variable.name in variables) && variable.default_value !== undefined) {
        variables[variable.name] = variable.default_value;
      }
    }

    const instance: WorkflowInstance = {
      id: `wfi_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      template_id: templateId,
      name: `${template.name} - ${new Date().toISOString().split('T')[0]}`,
      status: WorkflowInstanceStatus.PENDING,
      variables,
      current_step: 0,
      total_steps: template.steps.length,
      started_at: new Date(),
      created_by: createdBy,
      organization_id: organizationId,
      execution_log: [],
    };

    // Save to database (would use a workflow_instances table)
    // await this.workflowInstanceRepo.save(instance);

    await this.auditService.log({
      organization_id: organizationId,
      actor_id: createdBy,
      action: 'workflow_builder.instance.create',
      resource_type: 'workflow_instance',
      resource_id: instance.id,
      metadata: { template_id: templateId, name: instance.name },
    });

    return instance;
  }

  async executeWorkflowInstance(
    instanceId: string,
    organizationId: string,
  ): Promise<WorkflowInstance> {
    // This would execute the workflow using the agent system
    // Simplified implementation
    return {
      id: instanceId,
      template_id: '',
      name: '',
      status: WorkflowInstanceStatus.RUNNING,
      variables: {},
      current_step: 0,
      total_steps: 0,
      started_at: new Date(),
      created_by: '',
      organization_id: organizationId,
      execution_log: [],
    };
  }

  async getWorkflowInstance(
    organizationId: string,
    instanceId: string,
  ): Promise<WorkflowInstance> {
    // Would query database
    throw new NotFoundException('Workflow instance not found');
  }

  async listWorkflowInstances(
    organizationId: string,
    status?: WorkflowInstanceStatus,
    page = 1,
    limit = 20,
  ): Promise<{ items: WorkflowInstance[]; total: number }> {
    // Would query database
    return { items: [], total: 0 };
  }

  // ============================================================
  // Process Mining / Discovery
  // ============================================================

  async discoverProcesses(
    organizationId: string,
    options: {
      start_date: Date;
      end_date: Date;
      min_frequency?: number;
      event_types?: string[];
    },
  ): Promise<DiscoveredProcess[]> {
    // Analyze audit logs and activity events to discover repeated patterns
    const events = await this.ds.query(`
      SELECT
        ae.action,
        ae.resource_type,
        ae.actor_id,
        ae.created_at,
        ae.metadata
      FROM activity_events ae
      WHERE ae.organization_id = $1
        AND ae.created_at BETWEEN $2 AND $3
        ${options.event_types ? `AND ae.action = ANY($4)` : ''}
      ORDER BY ae.actor_id, ae.created_at
    `, [organizationId, options.start_date, options.end_date, options.event_types].filter(Boolean));

    // Group by actor and find sequences
    const sequences = this.extractSequences(events);

    // Find frequent patterns
    const patterns = this.findFrequentPatterns(sequences, options.min_frequency || 5);

    // Convert to discovered processes
    return patterns.map((pattern, index) => ({
      id: `discovered_${index}`,
      name: `Discovered Process ${index + 1}`,
      description: `Automatically discovered from ${pattern.count} executions`,
      steps: pattern.sequence.map((action, i) => ({
        step_id: `step_${i}`,
        name: action,
        type: this.inferStepType(action),
        frequency: pattern.count,
        avg_duration_minutes: pattern.avg_duration,
        actors: pattern.actors,
      })),
      frequency: pattern.count,
      actors: pattern.actors,
      avg_duration_minutes: pattern.avg_duration,
      automation_potential: this.assessAutomationPotential(pattern),
      suggested_category: this.suggestCategory(pattern),
    }));
  }

  private extractSequences(events: any[]): any[][] {
    const byActor = new Map<string, any[]>();
    for (const event of events) {
      if (!byActor.has(event.actor_id)) byActor.set(event.actor_id, []);
      byActor.get(event.actor_id)!.push(event);
    }

    const sequences: any[][] = [];
    for (const [actor, actorEvents] of byActor) {
      // Group into sessions (events within 30 minutes)
      let currentSession: any[] = [];
      let lastTime: Date | null = null;

      for (const event of actorEvents) {
        const eventTime = new Date(event.created_at);
        if (lastTime && (eventTime.getTime() - lastTime.getTime()) > 30 * 60 * 1000) {
          if (currentSession.length > 1) sequences.push(currentSession);
          currentSession = [];
        }
        currentSession.push(event.action);
        lastTime = eventTime;
      }
      if (currentSession.length > 1) sequences.push(currentSession);
    }

    return sequences;
  }

  private findFrequentPatterns(sequences: any[][], minFrequency: number): any[] {
    const patternCounts = new Map<string, { count: number; sequences: any[]; durations: number[]; actors: Set<string> }>();

    for (const seq of sequences) {
      const key = seq.join(' > ');
      if (!patternCounts.has(key)) {
        patternCounts.set(key, { count: 0, sequences: [], durations: [], actors: new Set() });
      }
      const entry = patternCounts.get(key)!;
      entry.count++;
      entry.sequences.push(seq);
    }

    // Filter by frequency and calculate stats
    const patterns: any[] = [];
    for (const [key, data] of patternCounts) {
      if (data.count >= minFrequency) {
        const sequence = key.split(' > ');
        patterns.push({
          sequence,
          count: data.count,
          avg_duration: 30, // Would calculate from timestamps
          actors: Array.from(data.actors),
        });
      }
    }

    return patterns.sort((a, b) => b.count - a.count);
  }

  private inferStepType(action: string): AgentStepType {
    if (action.includes('approve') || action.includes('review')) return AgentStepType.APPROVAL;
    if (action.includes('create') || action.includes('generate')) return AgentStepType.LLM_CALL;
    if (action.includes('send') || action.includes('notify')) return AgentStepType.NOTIFICATION;
    if (action.includes('fetch') || action.includes('get') || action.includes('query')) return AgentStepType.DATA_FETCH;
    if (action.includes('calculate') || action.includes('transform')) return AgentStepType.DATA_TRANSFORM;
    if (action.includes('call') || action.includes('api')) return AgentStepType.API_CALL;
    return AgentStepType.HUMAN_TASK;
  }

  private assessAutomationPotential(pattern: any): 'high' | 'medium' | 'low' {
    const manualSteps = pattern.sequence.filter((s: string) =>
      s.includes('manual') || s.includes('review') || s.includes('approve')
    ).length;
    const totalSteps = pattern.sequence.length;
    const automationRatio = 1 - (manualSteps / totalSteps);

    if (automationRatio > 0.7 && pattern.count > 20) return 'high';
    if (automationRatio > 0.4 && pattern.count > 10) return 'medium';
    return 'low';
  }

  private suggestCategory(pattern: any): WorkflowCategory {
    const actions = pattern.sequence.join(' ').toLowerCase();
    if (actions.includes('purchase') || actions.includes('po') || actions.includes('order')) return WorkflowCategory.PROCUREMENT;
    if (actions.includes('invoice') || actions.includes('payment') || actions.includes('pay')) return WorkflowCategory.INVOICE_PROCESSING;
    if (actions.includes('supplier') || actions.includes('vendor') || actions.includes('onboard')) return WorkflowCategory.SUPPLIER_ONBOARDING;
    if (actions.includes('quote') || actions.includes('rfq')) return WorkflowCategory.QUOTE_MANAGEMENT;
    if (actions.includes('inventory') || actions.includes('stock') || actions.includes('warehouse')) return WorkflowCategory.INVENTORY;
    return WorkflowCategory.CUSTOM;
  }
}

export interface DiscoveredProcess {
  id: string;
  name: string;
  description: string;
  steps: Array<{
    step_id: string;
    name: string;
    type: AgentStepType;
    frequency: number;
    avg_duration_minutes: number;
    actors: string[];
  }>;
  frequency: number;
  actors: string[];
  avg_duration_minutes: number;
  automation_potential: 'high' | 'medium' | 'low';
  suggested_category: WorkflowCategory;
}
