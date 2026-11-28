import { forwardRef, Inject, Injectable, Logger } from '@nestjs/common';
import { InjectRepository, InjectDataSource } from '@nestjs/typeorm';
import { Repository, DataSource, DeepPartial } from 'typeorm';
import { AutomationEntity, AutomationStatus } from '../entities/automation.entity';
import { AutomationStepEntity, AutomationStepType, AutomationStepStatus } from '../entities/automation-step.entity';
import { AutomationExecutionEntity, ExecutionStatus } from '../entities/automation-execution.entity';
import { AutomationLogEntity, LogLevel, LogCategory } from '../entities/automation-log.entity';
import { AutomationVariableEntity } from '../entities/automation-variable.entity';
import { ActionService } from './action.service';
import { ConditionService } from './condition.service';
import { VariableService } from './variable.service';
import { AutomationService } from '../automation.service';
import { NotificationService } from '../../notifications/services/notification.service';

export interface ExecutionContext {
  automation: AutomationEntity;
  execution: AutomationExecutionEntity;
  automation_id: string;
  execution_id: string;
  organization_id: string;
  variables: Record<string, any>;
  step_outputs: Record<string, any>;
  global_variables: Record<string, any>;
  execution_variables: Record<string, any>;
}

interface StepExecutionResult {
  success: boolean;
  output?: Record<string, any>;
  error?: string;
  duration_ms: number;
  logs: Array<{ level: LogLevel; category: LogCategory; message: string; context?: Record<string, any> }>;
}

@Injectable()
export class WorkflowEngineService {
  private readonly logger = new Logger(WorkflowEngineService.name);

  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    @InjectRepository(AutomationStepEntity)
    private readonly stepRepo: Repository<AutomationStepEntity>,
    @InjectRepository(AutomationExecutionEntity)
    private readonly executionRepo: Repository<AutomationExecutionEntity>,
    @InjectRepository(AutomationLogEntity)
    private readonly logRepo: Repository<AutomationLogEntity>,
    @InjectRepository(AutomationVariableEntity)
    private readonly variableRepo: Repository<AutomationVariableEntity>,
    private readonly actionService: ActionService,
    private readonly conditionService: ConditionService,
    private readonly variableService: VariableService,
    @Inject(forwardRef(() => AutomationService))
    private readonly automationService: AutomationService,
    private readonly notificationService: NotificationService,
  ) {}

  async executeStep(
    step: AutomationStepEntity,
    context: ExecutionContext,
  ): Promise<StepExecutionResult> {
    const startTime = Date.now();
    const logs: StepExecutionResult['logs'] = [];

    const addLog = (level: LogLevel, category: LogCategory, message: string, contextData?: Record<string, any>) => {
      logs.push({ level, category, message, context: contextData });
    };

    try {
      addLog(LogLevel.INFO, LogCategory.STEP, `Starting step: ${step.name} (${step.step_type})`);

      // Check conditions before execution
      if (step.conditions && Object.keys(step.conditions).length > 0) {
        const conditionMet = await this.conditionService.evaluate(step.conditions, context);
        if (!conditionMet) {
          addLog(LogLevel.INFO, LogCategory.STEP, `Step skipped: conditions not met`);
          return {
            success: true,
            output: {},
            duration_ms: Date.now() - startTime,
            logs,
          };
        }
      }

      // Resolve input mappings
      const resolvedInput = this.resolveInputMapping(step.input_mapping, context);

      // Execute step based on type
      let output: Record<string, any> = {};

      switch (step.step_type) {
        case AutomationStepType.ACTION:
          output = await this.executeAction(step, resolvedInput, context, addLog);
          break;
        case AutomationStepType.CONDITION:
          output = await this.executeCondition(step, resolvedInput, context, addLog);
          break;
        case AutomationStepType.LOOP:
          output = await this.executeLoop(step, resolvedInput, context, addLog);
          break;
        case AutomationStepType.PARALLEL:
          output = await this.executeParallel(step, resolvedInput, context, addLog);
          break;
        case AutomationStepType.WAIT:
          output = await this.executeWait(step, resolvedInput, context, addLog);
          break;
        case AutomationStepType.APPROVAL:
          output = await this.executeApproval(step, resolvedInput, context, addLog);
          break;
        case AutomationStepType.HUMAN_TASK:
          output = await this.executeHumanTask(step, resolvedInput, context, addLog);
          break;
        case AutomationStepType.SUB_AUTOMATION:
          output = await this.executeSubAutomation(step, resolvedInput, context, addLog);
          break;
        case AutomationStepType.TRANSFORM:
          output = await this.executeTransform(step, resolvedInput, context, addLog);
          break;
        case AutomationStepType.NOTIFICATION:
          output = await this.executeNotification(step, resolvedInput, context, addLog);
          break;
        case AutomationStepType.API_CALL:
          output = await this.executeApiCall(step, resolvedInput, context, addLog);
          break;
        case AutomationStepType.DATABASE_QUERY:
          output = await this.executeDatabaseQuery(step, resolvedInput, context, addLog);
          break;
        case AutomationStepType.AI_PROMPT:
          output = await this.executeAiPrompt(step, resolvedInput, context, addLog);
          break;
        default:
          throw new Error(`Unknown step type: ${step.step_type}`);
      }

      // Apply output mapping
      const mappedOutput = this.applyOutputMapping(step.output_mapping, output, context);

      // Update step outputs in context
      context.step_outputs[step.id] = mappedOutput;
      context.step_outputs[step.name] = mappedOutput;

      // Update variables
      await this.variableService.updateExecutionVariables(context, mappedOutput);

      addLog(LogLevel.INFO, LogCategory.STEP, `Step completed: ${step.name}`);

      return {
        success: true,
        output: mappedOutput,
        duration_ms: Date.now() - startTime,
        logs,
      };
    } catch (error) {
      addLog(LogLevel.ERROR, LogCategory.ERROR, `Step failed: ${error.message}`, { error: error.stack });

      return {
        success: false,
        error: error.message,
        duration_ms: Date.now() - startTime,
        logs,
      };
    }
  }

  private resolveInputMapping(
    mapping: Record<string, any>,
    context: ExecutionContext,
  ): Record<string, any> {
    const resolved: Record<string, any> = {};

    for (const [key, value] of Object.entries(mapping)) {
      if (typeof value === 'string' && value.startsWith('{{') && value.endsWith('}}')) {
        // Variable reference
        const varPath = value.slice(2, -2).trim();
        resolved[key] = this.getVariableValue(varPath, context);
      } else if (typeof value === 'object' && value !== null) {
        // Nested object - recursively resolve
        resolved[key] = this.resolveInputMapping(value, context);
      } else {
        // Literal value
        resolved[key] = value;
      }
    }

    return resolved;
  }

  private getVariableValue(path: string, context: ExecutionContext): any {
    // Support paths like: variables.varName, step_outputs.stepId.field, global.variables.globalVar
    const parts = path.split('.');
    let current: any = context;

    for (const part of parts) {
      if (current === undefined || current === null) return undefined;
      current = current[part];
    }

    return current;
  }

  private applyOutputMapping(
    mapping: Record<string, any>,
    output: Record<string, any>,
    context: ExecutionContext,
  ): Record<string, any> {
    const mapped: Record<string, any> = {};

    for (const [key, value] of Object.entries(mapping)) {
      if (typeof value === 'string' && value.startsWith('{{') && value.endsWith('}}')) {
        // Reference to output field
        const outputPath = value.slice(2, -2).trim();
        mapped[key] = this.getNestedValue(output, outputPath);
      } else {
        // Literal or computed value
        mapped[key] = value;
      }
    }

    // If no mapping defined, return full output
    if (Object.keys(mapping).length === 0) {
      return output;
    }

    return mapped;
  }

  private getNestedValue(obj: any, path: string): any {
    return path.split('.').reduce((current, key) => current?.[key], obj);
  }

  private async executeAction(
    step: AutomationStepEntity,
    input: Record<string, any>,
    context: ExecutionContext,
    addLog: (level: LogLevel, category: LogCategory, message: string, contextData?: Record<string, any>) => void,
  ): Promise<Record<string, any>> {
    const actionType = step.config.action_type;

    if (!actionType) {
      throw new Error('Action type not specified in step config');
    }

    addLog(LogLevel.INFO, LogCategory.STEP, `Executing action: ${actionType}`);

    return this.actionService.execute(actionType, input, context);
  }

  private async executeCondition(
    step: AutomationStepEntity,
    input: Record<string, any>,
    context: ExecutionContext,
    addLog: (level: LogLevel, category: LogCategory, message: string, contextData?: Record<string, any>) => void,
  ): Promise<Record<string, any>> {
    const result = await this.conditionService.evaluate(step.conditions, context);

    addLog(LogLevel.INFO, LogCategory.STEP, `Condition evaluated: ${result}`);

    return { condition_result: result };
  }

  private async executeLoop(
    step: AutomationStepEntity,
    input: Record<string, any>,
    context: ExecutionContext,
    addLog: (level: LogLevel, category: LogCategory, message: string, contextData?: Record<string, any>) => void,
  ): Promise<Record<string, any>> {
    const config = step.config;
    const iterator = config.iterator; // Variable name to iterate over
    const maxIterations = config.max_iterations || 100;
    const subSteps = config.steps || [];

    const collection = this.getVariableValue(iterator, context);
    if (!Array.isArray(collection)) {
      throw new Error(`Iterator ${iterator} is not an array`);
    }

    const results: any[] = [];
    const limitedCollection = collection.slice(0, maxIterations);

    for (let i = 0; i < limitedCollection.length; i++) {
      const item = limitedCollection[i];

      // Create iteration context
      const iterationContext = {
        ...context,
        variables: {
          ...context.variables,
          [config.item_variable || 'item']: item,
          [config.index_variable || 'index']: i,
          [config.is_first_variable || 'is_first']: i === 0,
          [config.is_last_variable || 'is_last']: i === limitedCollection.length - 1,
        },
      };

      // Execute sub-steps
      for (const subStep of subSteps) {
        const stepEntity = this.stepRepo.create(subStep as DeepPartial<AutomationStepEntity>);
        const stepResult = await this.executeStep(stepEntity, iterationContext);

        if (!stepResult.success && !step.continue_on_failure) {
          throw new Error(`Loop iteration ${i} failed: ${stepResult.error}`);
        }
      }

      results.push({ index: i, item, outputs: iterationContext.step_outputs });
    }

    return { loop_results: results, iterations: results.length };
  }

  private async executeParallel(
    step: AutomationStepEntity,
    input: Record<string, any>,
    context: ExecutionContext,
    addLog: (level: LogLevel, category: LogCategory, message: string, contextData?: Record<string, any>) => void,
  ): Promise<Record<string, any>> {
    const config = step.config;
    const branches = config.branches || [];

    if (branches.length === 0) {
      addLog(LogLevel.WARNING, LogCategory.STEP, 'Parallel step has no branches');
      return { branch_results: [] };
    }

    addLog(LogLevel.INFO, LogCategory.STEP, `Executing ${branches.length} parallel branches`);

    const branchPromises = branches.map(async (branch: any, index: number) => {
      const branchContext = {
        ...context,
        variables: { ...context.variables, branch_index: index },
      };

      const branchResults: any[] = [];
      for (const subStep of branch.steps || []) {
        const stepEntity = this.stepRepo.create(subStep as DeepPartial<AutomationStepEntity>);
        const stepResult = await this.executeStep(stepEntity, branchContext);

        if (!stepResult.success && !step.continue_on_failure) {
          throw new Error(`Parallel branch ${index} failed: ${stepResult.error}`);
        }

        branchResults.push({ step: subStep.name, output: stepResult.output });
      }

      return { branch_index: index, results: branchResults };
    });

    const branchResults = await Promise.all(branchPromises);

    return { branch_results: branchResults };
  }

  private async executeWait(
    step: AutomationStepEntity,
    input: Record<string, any>,
    context: ExecutionContext,
    addLog: (level: LogLevel, category: LogCategory, message: string, contextData?: Record<string, any>) => void,
  ): Promise<Record<string, any>> {
    const config = step.config;
    let waitMs = config.duration_seconds * 1000 || 0;

    // Support dynamic duration from variables
    if (config.duration_variable) {
      const duration = this.getVariableValue(config.duration_variable, context);
      if (typeof duration === 'number') {
        waitMs = duration * 1000;
      }
    }

    // Support wait until condition
    if (config.until_condition) {
      const startTime = Date.now();
      const maxWait = config.max_wait_seconds * 1000 || 3600000; // 1 hour default
      const pollInterval = config.poll_interval_seconds * 1000 || 5000;

      while (Date.now() - startTime < maxWait) {
        const conditionMet = await this.conditionService.evaluate(config.until_condition, context);
        if (conditionMet) {
          addLog(LogLevel.INFO, LogCategory.STEP, 'Wait condition met');
          return { waited_ms: Date.now() - startTime, condition_met: true };
        }
        await new Promise((resolve) => setTimeout(resolve, pollInterval));
      }

      addLog(LogLevel.WARNING, LogCategory.STEP, 'Wait condition timeout');
      return { waited_ms: maxWait, condition_met: false, timeout: true };
    }

    if (waitMs > 0) {
      addLog(LogLevel.INFO, LogCategory.STEP, `Waiting for ${waitMs}ms`);
      await new Promise((resolve) => setTimeout(resolve, waitMs));
    }

    return { waited_ms: waitMs };
  }

  private async executeApproval(
    step: AutomationStepEntity,
    input: Record<string, any>,
    context: ExecutionContext,
    addLog: (level: LogLevel, category: LogCategory, message: string, contextData?: Record<string, any>) => void,
  ): Promise<Record<string, any>> {
    const config = step.config;

    addLog(LogLevel.INFO, LogCategory.STEP, `Creating approval request`);

    // Create approval record in database
    // This would integrate with the approval system
    const approvalId = `approval_${context.execution.id}_${step.id}`;

    // Notify approvers
    if (config.approvers) {
      await this.notificationService.sendNotification({
        organization_id: context.automation.organization_id,
        user_ids: config.approvers,
        type: 'approval_required',
        title: config.title || `Approval required: ${step.name}`,
        message: config.message || `Approval needed for automation ${context.automation.name}`,
        priority: 'high',
        channels: ['email', 'in_app'],
        metadata: { approval_id: approvalId, execution_id: context.execution.id, step_id: step.id },
      });
    }

    // Wait for approval (in real implementation, this would pause execution)
    // For now, return pending status
    return {
      approval_id: approvalId,
      status: 'pending',
      approvers: config.approvers,
      expires_at: config.timeout_hours ? new Date(Date.now() + config.timeout_hours * 3600000) : null,
    };
  }

  private async executeHumanTask(
    step: AutomationStepEntity,
    input: Record<string, any>,
    context: ExecutionContext,
    addLog: (level: LogLevel, category: LogCategory, message: string, contextData?: Record<string, any>) => void,
  ): Promise<Record<string, any>> {
    const config = step.config;

    addLog(LogLevel.INFO, LogCategory.STEP, `Creating human task`);

    const taskId = `task_${context.execution.id}_${step.id}`;

    // Notify assignee
    if (config.assignee) {
      await this.notificationService.sendNotification({
        organization_id: context.automation.organization_id,
        user_ids: [config.assignee],
        type: 'task_assigned',
        title: config.title || `Task: ${step.name}`,
        message: config.instructions || `Please complete the task for automation ${context.automation.name}`,
        priority: config.priority || 'medium',
        channels: ['email', 'in_app'],
        metadata: { task_id: taskId, execution_id: context.execution.id, step_id: step.id, form_schema: config.form_schema },
      });
    }

    return {
      task_id: taskId,
      status: 'assigned',
      assignee: config.assignee,
      form_schema: config.form_schema,
    };
  }

  private async executeSubAutomation(
    step: AutomationStepEntity,
    input: Record<string, any>,
    context: ExecutionContext,
    addLog: (level: LogLevel, category: LogCategory, message: string, contextData?: Record<string, any>) => void,
  ): Promise<Record<string, any>> {
    const config = step.config;
    const automationId = config.automation_id;

    if (!automationId) {
      throw new Error('Sub-automation ID not specified');
    }

    addLog(LogLevel.INFO, LogCategory.STEP, `Starting sub-automation: ${automationId}`);

    // Execute sub-automation
    const subExecution = await this.automationService.executeAutomation(
      context.automation.organization_id,
      automationId,
      input,
      undefined, // triggered_by
      undefined, // trigger_source
      { parent_execution_id: context.execution.id, parent_step_id: step.id },
    );

    // Wait for completion (simplified - in reality would poll or use callback)
    // For now, return the execution ID
    return {
      sub_execution_id: subExecution.id,
      status: subExecution.status,
    };
  }

  private async executeTransform(
    step: AutomationStepEntity,
    input: Record<string, any>,
    context: ExecutionContext,
    addLog: (level: LogLevel, category: LogCategory, message: string, contextData?: Record<string, any>) => void,
  ): Promise<Record<string, any>> {
    const config = step.config;
    const transformFn = config.transform_fn;

    if (!transformFn) {
      throw new Error('Transform function not specified');
    }

    addLog(LogLevel.INFO, LogCategory.STEP, `Executing transform`);

    try {
      // Execute the transform function
      // In production, would use a safe sandbox (vm2, isolated-vm, etc.)
      // For now, use Function constructor with restricted scope
      const fn = new Function('input', 'context', 'variables', 'step_outputs', 'return ' + transformFn);
      const result = fn(input, context, context.variables, context.step_outputs);

      return result || {};
    } catch (error) {
      throw new Error(`Transform failed: ${error.message}`);
    }
  }

  private async executeNotification(
    step: AutomationStepEntity,
    input: Record<string, any>,
    context: ExecutionContext,
    addLog: (level: LogLevel, category: LogCategory, message: string, contextData?: Record<string, any>) => void,
  ): Promise<Record<string, any>> {
    const config = step.config;

    addLog(LogLevel.INFO, LogCategory.STEP, `Sending notification`);

    await this.notificationService.sendNotification({
      organization_id: context.automation.organization_id,
      user_ids: config.user_ids,
      type: config.type || 'info',
      title: this.interpolateTemplate(config.title, context),
      message: this.interpolateTemplate(config.message, context),
      priority: config.priority || 'medium',
      channels: config.channels || ['in_app'],
      metadata: { execution_id: context.execution.id, step_id: step.id },
    });

    return { sent: true, recipients: config.user_ids?.length || 0 };
  }

  private async executeApiCall(
    step: AutomationStepEntity,
    input: Record<string, any>,
    context: ExecutionContext,
    addLog: (level: LogLevel, category: LogCategory, message: string, contextData?: Record<string, any>) => void,
  ): Promise<Record<string, any>> {
    const config = step.config;

    addLog(LogLevel.INFO, LogCategory.STEP, `Making API call to ${config.url}`);

    // In production, would use HttpService or fetch with proper auth
    // For now, simulate
    return { status: 'success', response: { simulated: true } };
  }

  private async executeDatabaseQuery(
    step: AutomationStepEntity,
    input: Record<string, any>,
    context: ExecutionContext,
    addLog: (level: LogLevel, category: LogCategory, message: string, contextData?: Record<string, any>) => void,
  ): Promise<Record<string, any>> {
    const config = step.config;

    addLog(LogLevel.INFO, LogCategory.STEP, `Executing database query`);

    const query = this.interpolateTemplate(config.query, context);
    const params = config.parameters ? this.resolveInputMapping(config.parameters, context) : {};

    try {
      const result = await this.ds.query(query, Object.values(params));
      return { rows: result, row_count: result.length };
    } catch (error) {
      throw new Error(`Database query failed: ${error.message}`);
    }
  }

  private async executeAiPrompt(
    step: AutomationStepEntity,
    input: Record<string, any>,
    context: ExecutionContext,
    addLog: (level: LogLevel, category: LogCategory, message: string, contextData?: Record<string, any>) => void,
  ): Promise<Record<string, any>> {
    const config = step.config;

    addLog(LogLevel.INFO, LogCategory.STEP, `Executing AI prompt`);

    // Would integrate with AI Assistant module
    // For now, simulate
    return { response: 'AI response would go here', model: config.model || 'gpt-4o' };
  }

  private interpolateTemplate(template: string, context: ExecutionContext): string {
    if (!template) return '';

    return template.replace(/\{\{([^}]+)\}\}/g, (match, path) => {
      const value = this.getVariableValue(path.trim(), context);
      return value !== undefined ? String(value) : match;
    });
  }
}
