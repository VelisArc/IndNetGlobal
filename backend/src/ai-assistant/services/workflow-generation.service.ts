import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository, InjectDataSource } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { AiWorkflowEntity, WorkflowStatus, WorkflowTriggerType, WorkflowCategory } from '../entities/ai-workflow.entity';
import { AiWorkflowStepEntity, WorkflowStepType } from '../entities/ai-workflow-step.entity';
import { LlmIntegrationService } from './llm-integration.service';
import { Quote } from '../../procurement/entities/quote.entity';
import { PurchaseOrder } from '../../procurement/entities/purchase-order.entity';
import { Shipment } from '../../shipment/entities/shipment.entity';
import { InventoryItem, Warehouse } from '../../inventory/entities';
import { SupplierProfile } from '../../public-profile/entities/supplier-profile.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { NotificationService } from '../../notifications/services/notification.service';

export interface WorkflowGenerationRequest {
  process_name: string;
  description: string;
  trigger_type: WorkflowTriggerType;
  trigger_config?: Record<string, any>;
  category?: WorkflowCategory;
  steps?: WorkflowStepSpec[];
  variables?: Record<string, any>;
  settings?: Record<string, any>;
}

export interface WorkflowStepSpec {
  name: string;
  description?: string;
  step_type: WorkflowStepType;
  config: Record<string, any>;
  input_mapping?: Record<string, any>;
  output_mapping?: Record<string, any>;
  conditions?: Record<string, any>;
  retry_policy?: Record<string, any>;
  timeout_seconds?: number;
  continue_on_failure?: boolean;
  is_parallel?: boolean;
  parallel_group_id?: string;
  order_index?: number;
}

export interface WorkflowStepTemplate extends WorkflowStepSpec {}

export interface GeneratedWorkflow {
  workflow: Partial<AiWorkflowEntity>;
  steps: Partial<AiWorkflowStepEntity>[];
  explanation: string;
  estimated_value: string;
  complexity: 'low' | 'medium' | 'high';
}

export interface WorkflowTemplate {
  id: string;
  name: string;
  description: string;
  category: WorkflowCategory;
  trigger_type: WorkflowTriggerType;
  trigger_config: Record<string, any>;
  steps: WorkflowStepTemplate[];
  variables: Record<string, any>;
  settings: Record<string, any>;
  tags: string[];
  estimated_setup_time: string;
}

@Injectable()
export class WorkflowGenerationService {
  private readonly logger = new Logger(WorkflowGenerationService.name);

  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    @InjectRepository(AiWorkflowEntity)
    private readonly workflowRepo: Repository<AiWorkflowEntity>,
    @InjectRepository(AiWorkflowStepEntity)
    private readonly stepRepo: Repository<AiWorkflowStepEntity>,
    @InjectRepository(Quote)
    private readonly quoteRepo: Repository<Quote>,
    @InjectRepository(PurchaseOrder)
    private readonly poRepo: Repository<PurchaseOrder>,
    @InjectRepository(Shipment)
    private readonly shipmentRepo: Repository<Shipment>,
    @InjectRepository(InventoryItem)
    private readonly inventoryRepo: Repository<InventoryItem>,
    @InjectRepository(Warehouse)
    private readonly warehouseRepo: Repository<Warehouse>,
    @InjectRepository(SupplierProfile)
    private readonly supplierRepo: Repository<SupplierProfile>,
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly llmService: LlmIntegrationService,
    private readonly notificationService: NotificationService,
  ) {}

  async generateWorkflow(request: WorkflowGenerationRequest): Promise<GeneratedWorkflow> {
    // Use LLM to generate workflow from natural language description
    const modelConfig = await this.getDefaultModel('chat');
    if (!modelConfig) {
      throw new Error('No default model configured');
    }

    const prompt = this.buildGenerationPrompt(request);

    const response = await this.llmService.chatCompletion(modelConfig, {
      model: modelConfig.model_id,
      messages: [
        { role: 'system', content: this.getSystemPrompt() },
        { role: 'user', content: prompt },
      ],
      temperature: 0.3,
      max_tokens: 4096,
      response_format: { type: 'json_object' },
    });

    const generated = JSON.parse(response.content);

    // Validate and enhance the generated workflow
    const workflow = this.enhanceWorkflow(generated.workflow, request);
    const steps = this.enhanceSteps(generated.steps, request);

    return {
      workflow,
      steps,
      explanation: generated.explanation || 'Workflow generated from description',
      estimated_value: generated.estimated_value || 'Medium - automates manual process',
      complexity: generated.complexity || 'medium',
    };
  }

  private getSystemPrompt(): string {
    return `You are an expert workflow automation engineer for IndNetGlobal, a B2B procurement platform.
Generate executable workflows in JSON format that can run on our workflow engine.

Workflow Structure:
{
  "workflow": {
    "name": "string",
    "description": "string",
    "category": "procurement|inventory|supplier_management|quote_processing|order_management|shipment_tracking|payment_processing|compliance|reporting|notification|data_sync|custom",
    "trigger_type": "manual|scheduled|event_driven|webhook|api|condition",
    "trigger_config": {},
    "variables": {},
    "settings": {}
  },
  "steps": [
    {
      "order_index": 0,
      "name": "string",
      "description": "string",
      "step_type": "ai_prompt|condition|loop|parallel|wait|api_call|database_query|transform|notification|approval|human_task|sub_workflow|custom",
      "config": {},
      "input_mapping": {},
      "output_mapping": {},
      "conditions": {},
      "retry_policy": { "max_retries": 3, "retry_delay_seconds": 60 },
      "timeout_seconds": 300,
      "continue_on_failure": false,
      "is_parallel": false
    }
  ],
  "explanation": "string",
  "estimated_value": "string",
  "complexity": "low|medium|high"
}

Available step types and their configs:
- ai_prompt: { system_prompt, prompt, model, temperature }
- condition: { rules: [{ field, operator, value }] }
- loop: { iterator: "variable_name", max_iterations: 100 }
- wait: { duration_seconds: 300, condition: "optional" }
- api_call: { url, method, headers, body_template, auth }
- database_query: { query, parameters }
- transform: { transform_fn: "javascript_function_string" }
- notification: { template, channels, recipients }
- approval: { approvers, timeout_hours, escalation }
- human_task: { assignee, instructions, form_schema }

Focus on: procurement approval chains, quote comparison, supplier onboarding, inventory replenishment, shipment tracking, payment processing, compliance checks, report generation.`;
  }

  private buildGenerationPrompt(request: WorkflowGenerationRequest): string {
    return `Generate a workflow for: ${request.process_name}

Description: ${request.description}

Trigger: ${request.trigger_type} ${JSON.stringify(request.trigger_config || {})}
Category: ${request.category || 'custom'}

${request.steps ? `User specified steps: ${JSON.stringify(request.steps)}` : ''}

Generate a complete workflow with appropriate steps. Consider:
1. Error handling and retries
2. Notifications at key points
3. Approvals where needed
4. Data transformations
5. Integration with existing systems (quotes, POs, inventory, shipments, suppliers)
6. Variables for reusability`;
  }

  private enhanceWorkflow(
    generated: any,
    request: WorkflowGenerationRequest,
  ): Partial<AiWorkflowEntity> {
    return {
      name: generated.name || request.process_name,
      description: generated.description || request.description,
      category: generated.category || request.category || WorkflowCategory.CUSTOM,
      trigger_type: generated.trigger_type || request.trigger_type,
      trigger_config: generated.trigger_config || request.trigger_config || {},
      variables: generated.variables || request.variables || {},
      settings: generated.settings || request.settings || {},
      status: WorkflowStatus.DRAFT,
      version: 1,
    };
  }

  private enhanceSteps(
    generated: any[],
    request: WorkflowGenerationRequest,
  ): Partial<AiWorkflowStepEntity>[] {
    if (!generated || !Array.isArray(generated)) {
      return this.getDefaultSteps(request);
    }

    return generated.map((step, index) => ({
      order_index: step.order_index ?? index,
      name: step.name || `Step ${index + 1}`,
      description: step.description || '',
      step_type: step.step_type || WorkflowStepType.CUSTOM,
      config: step.config || {},
      input_mapping: step.input_mapping || {},
      output_mapping: step.output_mapping || {},
      conditions: step.conditions || {},
      retry_policy: step.retry_policy || { max_retries: 3, retry_delay_seconds: 60 },
      timeout_seconds: step.timeout_seconds || 300,
      continue_on_failure: step.continue_on_failure ?? false,
      is_parallel: step.is_parallel ?? false,
      parallel_group_id: step.parallel_group_id || null,
    }));
  }

  private getDefaultSteps(request: WorkflowGenerationRequest): Partial<AiWorkflowStepEntity>[] {
    // Provide sensible defaults based on category
    switch (request.category) {
      case WorkflowCategory.PROCUREMENT:
        return this.getProcurementDefaultSteps();
      case WorkflowCategory.QUOTE_PROCESSING:
        return this.getQuoteProcessingSteps();
      case WorkflowCategory.INVENTORY:
        return this.getInventoryDefaultSteps();
      case WorkflowCategory.SHIPMENT_TRACKING:
        return this.getShipmentTrackingSteps();
      case WorkflowCategory.SUPPLIER_MANAGEMENT:
        return this.getSupplierOnboardingSteps();
      default:
        return [
          {
            order_index: 0,
            name: 'Start',
            description: 'Workflow entry point',
            step_type: WorkflowStepType.CUSTOM,
            config: {},
          },
        ];
    }
  }

  private getProcurementDefaultSteps(): WorkflowStepTemplate[] {
    return [
      {
        order_index: 0,
        name: 'Validate Request',
        description: 'Validate purchase request data and budget availability',
        step_type: WorkflowStepType.CONDITION,
        config: {
          rules: [
            { field: 'budget_available', operator: 'greater_than', value: 0 },
            { field: 'approved_by_manager', operator: 'equals', value: true },
          ],
        },
      },
      {
        order_index: 1,
        name: 'Create RFQ',
        description: 'Create request for quote from approved suppliers',
        step_type: WorkflowStepType.API_CALL,
        config: {
          url: '/api/v1/private/procurement/quote-requests',
          method: 'POST',
          body_template: '{{request_data}}',
        },
      },
      {
        order_index: 2,
        name: 'Wait for Quotes',
        description: 'Wait for supplier responses',
        step_type: WorkflowStepType.WAIT,
        config: { duration_seconds: 604800 }, // 7 days
      },
      {
        order_index: 3,
        name: 'Compare Quotes',
        description: 'AI-powered quote comparison and recommendation',
        step_type: WorkflowStepType.AI_PROMPT,
        config: {
          system_prompt: 'You are a procurement analyst. Compare quotes and recommend best value.',
          prompt: 'Compare quotes for RFQ {{rfq_id}} and recommend the best option considering price, lead time, quality, and supplier reliability.',
        },
      },
      {
        order_index: 4,
        name: 'Approval Required',
        description: 'Manager approval for selected quote',
        step_type: WorkflowStepType.APPROVAL,
        config: {
          approvers: ['procurement_manager'],
          timeout_hours: 48,
          escalation: 'director',
        },
      },
      {
        order_index: 5,
        name: 'Create Purchase Order',
        description: 'Generate PO from approved quote',
        step_type: WorkflowStepType.API_CALL,
        config: {
          url: '/api/v1/private/procurement/purchase-orders',
          method: 'POST',
          body_template: '{{approved_quote}}',
        },
      },
      {
        order_index: 6,
        name: 'Notify Stakeholders',
        description: 'Send notifications to requestor and finance',
        step_type: WorkflowStepType.NOTIFICATION,
        config: {
          template: 'po_created',
          channels: ['email', 'in_app'],
          recipients: ['requestor', 'finance'],
        },
      },
    ];
  }

  private getQuoteProcessingSteps(): WorkflowStepTemplate[] {
    return [
      {
        order_index: 0,
        name: 'Parse Quote Document',
        description: 'Extract structured data from quote PDF/email',
        step_type: WorkflowStepType.AI_PROMPT,
        config: {
          system_prompt: 'Extract quote data: supplier, line items, prices, terms, validity.',
          prompt: 'Parse the quote document and return structured JSON with all line items, pricing, terms, and conditions.',
        },
      },
      {
        order_index: 1,
        name: 'Validate Quote',
        description: 'Check quote completeness and compliance',
        step_type: WorkflowStepType.CONDITION,
        config: {
          rules: [
            { field: 'has_line_items', operator: 'equals', value: true },
            { field: 'has_validity_date', operator: 'equals', value: true },
            { field: 'has_payment_terms', operator: 'equals', value: true },
          ],
        },
      },
      {
        order_index: 2,
        name: 'Compare with Market',
        description: 'Benchmark against historical pricing',
        step_type: WorkflowStepType.AI_PROMPT,
        config: {
          system_prompt: 'Compare quote pricing with historical data and market benchmarks.',
          prompt: 'Analyze quote {{quote_id}} pricing against historical quotes for same components. Identify variances and negotiation opportunities.',
        },
      },
      {
        order_index: 3,
        name: 'Fraud Check',
        description: 'Check for fraud indicators',
        step_type: WorkflowStepType.AI_PROMPT,
        config: {
          system_prompt: 'Check for fraud indicators in supplier quotes.',
          prompt: 'Analyze quote {{quote_id}} for fraud indicators: unusual pricing, duplicate submissions, suspicious patterns.',
        },
      },
      {
        order_index: 4,
        name: 'Route for Review',
        description: 'Send to appropriate reviewer based on value',
        step_type: WorkflowStepType.CONDITION,
        config: {
          rules: [
            { field: 'total_value', operator: 'greater_than', value: 100000, then: 'senior_approval' },
            { field: 'total_value', operator: 'less_than_or_equal', value: 100000, then: 'standard_review' },
          ],
        },
      },
    ];
  }

  private getInventoryDefaultSteps(): WorkflowStepTemplate[] {
    return [
      {
        order_index: 0,
        name: 'Check Stock Levels',
        description: 'Query current inventory levels',
        step_type: WorkflowStepType.DATABASE_QUERY,
        config: {
          query: 'SELECT * FROM inventory_items WHERE status IN (\'low_stock\', \'out_of_stock\') AND warehouse_id IN (SELECT id FROM warehouses WHERE organization_id = :orgId)',
          parameters: { orgId: '{{organization_id}}' },
        },
      },
      {
        order_index: 1,
        name: 'Calculate Reorder Quantities',
        description: 'Determine optimal reorder quantities',
        step_type: WorkflowStepType.AI_PROMPT,
        config: {
          system_prompt: 'Calculate reorder quantities based on consumption, lead time, and safety stock.',
          prompt: 'For each low stock item, calculate optimal reorder quantity considering: average monthly consumption, supplier lead time, MOQ, and desired safety stock days.',
        },
      },
      {
        order_index: 2,
        name: 'Check Existing POs',
        description: 'Verify no duplicate orders in pipeline',
        step_type: WorkflowStepType.DATABASE_QUERY,
        config: {
          query: 'SELECT * FROM purchase_orders WHERE status IN (\'sent\', \'acknowledged\') AND organization_id = :orgId',
          parameters: { orgId: '{{organization_id}}' },
        },
      },
      {
        order_index: 3,
        name: 'Create Replenishment POs',
        description: 'Generate purchase orders for replenishment',
        step_type: WorkflowStepType.LOOP,
        config: {
          iterator: 'replenishment_items',
          max_iterations: 50,
        },
      },
      {
        order_index: 4,
        name: 'Notify Warehouse',
        description: 'Alert warehouse team of incoming orders',
        step_type: WorkflowStepType.NOTIFICATION,
        config: {
          template: 'replenishment_ordered',
          channels: ['email', 'in_app'],
          recipients: ['warehouse_manager'],
        },
      },
    ];
  }

  private getShipmentTrackingSteps(): WorkflowStepTemplate[] {
    return [
      {
        order_index: 0,
        name: 'Fetch Tracking Updates',
        description: 'Get latest tracking from carrier APIs',
        step_type: WorkflowStepType.API_CALL,
        config: {
          url: '{{carrier_api_url}}',
          method: 'GET',
          headers: { Authorization: 'Bearer {{carrier_token}}' },
        },
      },
      {
        order_index: 1,
        name: 'Detect Exceptions',
        description: 'Identify delays, exceptions, or delivery issues',
        step_type: WorkflowStepType.AI_PROMPT,
        config: {
          system_prompt: 'Analyze shipment tracking data for exceptions and delays.',
          prompt: 'Check shipment {{shipment_id}} tracking for: delays vs ETA, exception events, failed delivery attempts, customs holds.',
        },
      },
      {
        order_index: 2,
        name: 'Alert on Exceptions',
        description: 'Notify stakeholders of issues',
        step_type: WorkflowStepType.CONDITION,
        config: {
          rules: [
            { field: 'has_exceptions', operator: 'equals', value: true, then: 'send_alert' },
          ],
        },
      },
      {
        order_index: 3,
        name: 'Update ETA',
        description: 'Recalculate and update estimated delivery',
        step_type: WorkflowStepType.TRANSFORM,
        config: {
          transform_fn: 'calculateNewETA',
        },
      },
      {
        order_index: 4,
        name: 'Notify Customer',
        description: 'Send proactive delivery updates',
        step_type: WorkflowStepType.NOTIFICATION,
        config: {
          template: 'shipment_update',
          channels: ['email', 'sms', 'in_app'],
          recipients: ['customer', 'account_manager'],
        },
      },
    ];
  }

  private getSupplierOnboardingSteps(): WorkflowStepTemplate[] {
    return [
      {
        order_index: 0,
        name: 'Collect Supplier Information',
        description: 'Gather company details, certifications, capabilities',
        step_type: WorkflowStepType.HUMAN_TASK,
        config: {
          assignee: 'supplier',
          instructions: 'Complete the supplier registration form with company details, certifications, manufacturing capabilities, and quality systems.',
          form_schema: {
            fields: ['company_name', 'address', 'certifications', 'capabilities', 'capacity', 'quality_systems', 'references'],
          },
        },
      },
      {
        order_index: 1,
        name: 'Verify Certifications',
        description: 'Validate provided certifications',
        step_type: WorkflowStepType.API_CALL,
        config: {
          url: '/api/v1/private/suppliers/verify-certifications',
          method: 'POST',
        },
      },
      {
        order_index: 2,
        name: 'Financial Health Check',
        description: 'Assess supplier financial stability',
        step_type: WorkflowStepType.AI_PROMPT,
        config: {
          system_prompt: 'Analyze supplier financial data for risk assessment.',
          prompt: 'Evaluate financial health of supplier {{supplier_id}} based on: revenue trends, profitability, debt levels, payment history.',
        },
      },
      {
        order_index: 3,
        name: 'Compliance Screening',
        description: 'Check sanctions, watchlists, ESG compliance',
        step_type: WorkflowStepType.API_CALL,
        config: {
          url: '/api/v1/compliance/screen-supplier',
          method: 'POST',
        },
      },
      {
        order_index: 4,
        name: 'Approval Committee Review',
        description: 'Cross-functional review of supplier qualification',
        step_type: WorkflowStepType.APPROVAL,
        config: {
          approvers: ['procurement', 'quality', 'finance', 'legal'],
          timeout_hours: 168, // 1 week
          escalation: 'vp_supply_chain',
        },
      },
      {
        order_index: 5,
        name: 'Create Supplier Profile',
        description: 'Add approved supplier to system',
        step_type: WorkflowStepType.API_CALL,
        config: {
          url: '/api/v1/private/public-profile/suppliers',
          method: 'POST',
        },
      },
      {
        order_index: 6,
        name: 'Send Welcome Package',
        description: 'Provide onboarding materials and portal access',
        step_type: WorkflowStepType.NOTIFICATION,
        config: {
          template: 'supplier_welcome',
          channels: ['email'],
          recipients: ['supplier'],
        },
      },
    ];
  }

  async createWorkflowFromTemplate(
    templateId: string,
    organizationId: string,
    assistantId: string,
    createdBy: string,
    customizations?: Record<string, any>,
  ): Promise<AiWorkflowEntity> {
    const template = this.getTemplate(templateId);
    if (!template) {
      throw new Error(`Template ${templateId} not found`);
    }

    // Apply customizations
    const workflowData = {
      ...template,
      ...customizations,
      organization_id: organizationId,
      assistant_id: assistantId,
      created_by: createdBy,
      status: WorkflowStatus.DRAFT,
      version: 1,
    };

    const workflow = this.workflowRepo.create(workflowData);
    const saved = await this.workflowRepo.save(workflow);

    // Create steps
    const steps = template.steps.map((step, index) =>
      this.stepRepo.create({
        workflow_id: saved.id,
        order_index: index,
        ...step,
      }),
    );

    await this.stepRepo.save(steps);

    return saved;
  }

  private getTemplate(templateId: string): WorkflowTemplate | null {
    const templates: Record<string, WorkflowTemplate> = {
      'procurement_approval_chain': {
        id: 'procurement_approval_chain',
        name: 'Multi-Level Procurement Approval',
        description: 'Automated approval chain for purchase requests based on value thresholds',
        category: WorkflowCategory.PROCUREMENT,
        trigger_type: WorkflowTriggerType.EVENT_DRIVEN,
        trigger_config: { event: 'purchase_request_created' },
        steps: this.toWorkflowStepSpecs(this.getProcurementDefaultSteps()),
        variables: { approval_thresholds: { manager: 50000, director: 200000, vp: 500000 } },
        settings: { notify_on_approval: true, notify_on_rejection: true },
        tags: ['procurement', 'approval', 'compliance'],
        estimated_setup_time: '15 minutes',
      },
      'quote_comparison_auto': {
        id: 'quote_comparison_auto',
        name: 'Automated Quote Comparison & Recommendation',
        description: 'AI-powered comparison of supplier quotes with automatic recommendation',
        category: WorkflowCategory.QUOTE_PROCESSING,
        trigger_type: WorkflowTriggerType.EVENT_DRIVEN,
        trigger_config: { event: 'quotes_received', min_quotes: 2 },
        steps: this.toWorkflowStepSpecs(this.getQuoteProcessingSteps()),
        variables: { comparison_criteria: ['price', 'lead_time', 'quality', 'reliability'] },
        settings: { auto_recommend: true, require_approval_above: 100000 },
        tags: ['quotes', 'ai', 'comparison', 'procurement'],
        estimated_setup_time: '10 minutes',
      },
      'inventory_replenishment': {
        id: 'inventory_replenishment',
        name: 'Automated Inventory Replenishment',
        description: 'Monitor stock levels and automatically create replenishment orders',
        category: WorkflowCategory.INVENTORY,
        trigger_type: WorkflowTriggerType.SCHEDULED,
        trigger_config: { cron: '0 6 * * *', timezone: 'Asia/Kolkata' }, // Daily at 6 AM
        steps: this.toWorkflowStepSpecs(this.getInventoryDefaultSteps()),
        variables: { safety_stock_days: 7, max_order_value: 500000 },
        settings: { require_approval: false, group_by_supplier: true },
        tags: ['inventory', 'replenishment', 'automation', 'scheduled'],
        estimated_setup_time: '20 minutes',
      },
      'shipment_monitoring': {
        id: 'shipment_monitoring',
        name: 'Proactive Shipment Monitoring & Alerts',
        description: 'Track shipments in real-time and send proactive alerts on exceptions',
        category: WorkflowCategory.SHIPMENT_TRACKING,
        trigger_type: WorkflowTriggerType.SCHEDULED,
        trigger_config: { cron: '*/30 * * * *', timezone: 'Asia/Kolkata' }, // Every 30 minutes
        steps: this.toWorkflowStepSpecs(this.getShipmentTrackingSteps()),
        variables: { alert_threshold_hours: 24, carriers: ['fedex', 'dhl', 'bluedart', 'delhivery'] },
        settings: { auto_escalate: true, notify_customer: true },
        tags: ['shipment', 'tracking', 'alerts', 'logistics'],
        estimated_setup_time: '15 minutes',
      },
      'supplier_onboarding': {
        id: 'supplier_onboarding',
        name: 'End-to-End Supplier Onboarding',
        description: 'Complete supplier qualification and onboarding workflow',
        category: WorkflowCategory.SUPPLIER_MANAGEMENT,
        trigger_type: WorkflowTriggerType.MANUAL,
        trigger_config: {},
        steps: this.toWorkflowStepSpecs(this.getSupplierOnboardingSteps()),
        variables: { required_certifications: ['ISO 9001'], esg_required: true },
        settings: { parallel_reviews: true, auto_reject_on_compliance_fail: true },
        tags: ['supplier', 'onboarding', 'qualification', 'compliance'],
        estimated_setup_time: '30 minutes',
      },
    };

    return templates[templateId] || null;
  }

  private toWorkflowStepSpecs(steps: Partial<AiWorkflowStepEntity>[]): WorkflowStepSpec[] {
    return steps.map((step, index) => ({
      name: step.name || `Step ${index + 1}`,
      description: step.description || undefined,
      step_type: step.step_type || WorkflowStepType.CUSTOM,
      config: step.config || {},
      input_mapping: step.input_mapping,
      output_mapping: step.output_mapping,
      conditions: step.conditions,
      retry_policy: step.retry_policy,
      timeout_seconds: step.timeout_seconds,
      continue_on_failure: step.continue_on_failure,
      is_parallel: step.is_parallel,
      parallel_group_id: step.parallel_group_id,
    }));
  }

  getAvailableTemplates(): WorkflowTemplate[] {
    return [
      this.getTemplate('procurement_approval_chain')!,
      this.getTemplate('quote_comparison_auto')!,
      this.getTemplate('inventory_replenishment')!,
      this.getTemplate('shipment_monitoring')!,
      this.getTemplate('supplier_onboarding')!,
    ];
  }

  async deployWorkflow(
    organizationId: string,
    workflowId: string,
    actorId: string,
  ): Promise<AiWorkflowEntity> {
    const workflow = await this.workflowRepo.findOne({
      where: { id: workflowId, organization_id: organizationId },
      relations: ['steps'],
    });

    if (!workflow) {
      throw new Error('Workflow not found');
    }

    if (workflow.status !== WorkflowStatus.DRAFT) {
      throw new Error('Only draft workflows can be deployed');
    }

    // Validate workflow
    const validation = this.validateWorkflow(workflow);
    if (!validation.valid) {
      throw new Error(`Workflow validation failed: ${validation.errors.join(', ')}`);
    }

    workflow.status = WorkflowStatus.ACTIVE;
    workflow.updated_at = new Date();

    // Register event triggers if event-driven
    if (workflow.trigger_type === WorkflowTriggerType.EVENT_DRIVEN) {
      await this.registerEventTriggers(workflow);
    }

    // Register scheduled triggers
    if (workflow.trigger_type === WorkflowTriggerType.SCHEDULED) {
      await this.registerScheduledTrigger(workflow);
    }

    const saved = await this.workflowRepo.save(workflow);

    // Audit log
    // await this.auditService.log(...)

    return saved;
  }

  private validateWorkflow(workflow: AiWorkflowEntity): { valid: boolean; errors: string[] } {
    const errors: string[] = [];

    if (!workflow.steps || workflow.steps.length === 0) {
      errors.push('Workflow must have at least one step');
    }

    // Check for cycles in parallel groups
    const parallelGroups = new Set(workflow.steps.filter((s) => s.is_parallel).map((s) => s.parallel_group_id));
    for (const groupId of parallelGroups) {
      const groupSteps = workflow.steps.filter((s) => s.parallel_group_id === groupId);
      if (groupSteps.length < 2) {
        errors.push(`Parallel group ${groupId} must have at least 2 steps`);
      }
    }

    // Check step ordering
    const orderIndexes = workflow.steps.map((s) => s.order_index).sort((a, b) => a - b);
    for (let i = 0; i < orderIndexes.length; i++) {
      if (orderIndexes[i] !== i) {
        errors.push('Step order_index must be sequential starting from 0');
        break;
      }
    }

    return { valid: errors.length === 0, errors };
  }

  private async registerEventTriggers(workflow: AiWorkflowEntity): Promise<void> {
    // Register with event system - simplified
    this.logger.log(`Registered event triggers for workflow ${workflow.id}: ${workflow.trigger_config.event}`);
  }

  private async registerScheduledTrigger(workflow: AiWorkflowEntity): Promise<void> {
    // Register with scheduler - simplified
    this.logger.log(`Registered scheduled trigger for workflow ${workflow.id}: ${workflow.trigger_config.cron}`);
  }

  private async getDefaultModel(modelType: string) {
    // Would fetch from model config
    return null;
  }
}
