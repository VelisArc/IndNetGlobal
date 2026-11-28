import { forwardRef, Inject, Injectable, Logger } from '@nestjs/common';
import { InjectRepository, InjectDataSource } from '@nestjs/typeorm';
import { Repository, DataSource, In } from 'typeorm';
import { AutomationEntity, AutomationStatus } from '../entities/automation.entity';
import { AutomationStepEntity, AutomationStepType, AutomationStepStatus } from '../entities/automation-step.entity';
import { AutomationExecutionEntity, ExecutionStatus, ExecutionTrigger } from '../entities/automation-execution.entity';
import { AutomationLogEntity, LogLevel, LogCategory } from '../entities/automation-log.entity';
import { AutomationVariableEntity } from '../entities/automation-variable.entity';
import { WorkflowEngineService } from './workflow-engine.service';
import { VariableService } from './variable.service';
import { AutomationService } from '../automation.service';
import { EventEmitter2 } from '@nestjs/event-emitter';

interface ExecutionContext {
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
export class AutomationExecutionService {
  private readonly logger = new Logger(AutomationExecutionService.name);
  private runningExecutions = new Map<string, AbortController>();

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
    @Inject(forwardRef(() => WorkflowEngineService))
    private readonly workflowEngine: WorkflowEngineService,
    private readonly variableService: VariableService,
    @Inject(forwardRef(() => AutomationService))
    private readonly automationService: AutomationService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async execute(
    automation: AutomationEntity,
    input: Record<string, any> = {},
    triggeredBy?: string,
    triggerSource: ExecutionTrigger = ExecutionTrigger.MANUAL,
    triggerData?: Record<string, any>,
  ): Promise<AutomationExecutionEntity> {
    // Create execution record
    const execution = this.executionRepo.create({
      automation_id: automation.id,
      triggered_by: triggeredBy,
      trigger_source: triggerSource,
      trigger_data: triggerData || {},
      input_variables: input,
      status: ExecutionStatus.PENDING,
    });

    const savedExecution = await this.executionRepo.save(execution);

    // Initialize variables
    const variables = await this.variableService.initializeExecutionVariables(
      automation.id,
      savedExecution,
      input,
    );

    // Add trigger data to variables
    variables.trigger = triggerData;
    variables.trigger_source = triggerSource;

    // Create execution context
    const context: ExecutionContext = {
      automation,
      execution: savedExecution,
      automation_id: automation.id,
      execution_id: savedExecution.id,
      organization_id: automation.organization_id,
      variables,
      step_outputs: {},
      global_variables: await this.getGlobalVariables(automation.organization_id),
      execution_variables: variables,
    };

    // Track running execution
    const abortController = new AbortController();
    this.runningExecutions.set(savedExecution.id, abortController);

    try {
      // Update execution status
      await this.updateExecutionStatus(savedExecution.id, ExecutionStatus.RUNNING, {
        started_at: new Date(),
      });

      // Emit started event
      this.eventEmitter.emit('automation.execution.started', {
        execution_id: savedExecution.id,
        automation_id: automation.id,
        trigger_source: triggerSource,
      });

      // Get steps in order
      const steps = await this.stepRepo.find({
        where: { automation_id: automation.id },
        order: { order_index: 'ASC' },
      });

      if (steps.length === 0) {
        throw new Error('Automation has no steps');
      }

      // Execute steps sequentially (with parallel support)
      let completedSteps = 0;
      let failedSteps = 0;
      let skippedSteps = 0;

      for (let i = 0; i < steps.length; i++) {
        // Check for abort
        if (abortController.signal.aborted) {
          throw new Error('Execution cancelled');
        }

        const step = steps[i];

        // Update current step index
        await this.executionRepo.update(savedExecution.id, { current_step_index: i });

        // Execute step
        const stepResult = await this.executeStepWithRetry(step, context);

        // Log step result
        await this.logStepResult(savedExecution.id, step.id, stepResult);

        if (stepResult.success) {
          completedSteps++;
          // Update step outputs in context
          context.step_outputs[step.id] = stepResult.output || {};
          context.step_outputs[step.name] = stepResult.output || {};

          // Update variables from step output
          await this.variableService.updateExecutionVariables(context, stepResult.output || {});
        } else {
          failedSteps++;

          // Handle failure
          if (!step.continue_on_failure) {
            throw new Error(`Step ${step.name} failed: ${stepResult.error}`);
          } else {
            skippedSteps++;
            this.logger.warn(`Step ${step.name} failed but continue_on_failure is true`);
          }
        }

        // Update execution progress
        await this.executionRepo.update(savedExecution.id, {
          completed_steps: completedSteps,
          failed_steps: failedSteps,
          skipped_steps: skippedSteps,
        });
      }

      // All steps completed successfully
      await this.completeExecution(savedExecution.id, {
        status: ExecutionStatus.COMPLETED,
        completed_at: new Date(),
        output_variables: context.variables,
      });

      this.eventEmitter.emit('automation.execution.completed', {
        execution_id: savedExecution.id,
        automation_id: automation.id,
        completed_steps: completedSteps,
        failed_steps: failedSteps,
      });

      return this.getExecution(savedExecution.id);
    } catch (error) {
      // Handle execution failure
      await this.handleExecutionFailure(savedExecution.id, error);

      this.eventEmitter.emit('automation.execution.failed', {
        execution_id: savedExecution.id,
        automation_id: automation.id,
        error: error.message,
      });

      throw error;
    } finally {
      this.runningExecutions.delete(savedExecution.id);
    }
  }

  private async executeStepWithRetry(
    step: AutomationStepEntity,
    context: ExecutionContext,
  ): Promise<StepExecutionResult> {
    const retryPolicy = step.retry_policy || { max_retries: 0, retry_delay_seconds: 60 };
    const maxRetries = retryPolicy.max_retries || 0;
    const retryDelay = retryPolicy.retry_delay_seconds || 60;

    let lastError: Error | null = null;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        const result = await this.workflowEngine.executeStep(step, context);
        if (result.success) {
          return result;
        }
        lastError = new Error(result.error || 'Step failed');
      } catch (error) {
        lastError = error instanceof Error ? error : new Error(String(error));
      }

      if (attempt < maxRetries) {
        this.logger.warn(`Step ${step.name} failed (attempt ${attempt + 1}/${maxRetries + 1}), retrying in ${retryDelay}s: ${lastError.message}`);
        await new Promise((resolve) => setTimeout(resolve, retryDelay * 1000));
      }
    }

    // All retries exhausted
    return {
      success: false,
      error: lastError?.message || 'Max retries exceeded',
      duration_ms: 0,
      logs: [
        { level: LogLevel.ERROR, category: LogCategory.STEP, message: `Step failed after ${maxRetries + 1} attempts: ${lastError?.message}` },
      ],
    };
  }

  private async logStepResult(
    executionId: string,
    stepId: string,
    result: StepExecutionResult,
  ): Promise<void> {
    for (const log of result.logs) {
      await this.automationService.log(
        // We need automation_id - would get from execution
        '', // placeholder
        log.level,
        log.category,
        log.message,
        log.context,
        executionId,
        stepId,
      );
    }
  }

  private async updateExecutionStatus(
    executionId: string,
    status: ExecutionStatus,
    updates: Partial<AutomationExecutionEntity> = {},
  ): Promise<void> {
    await this.executionRepo.update(executionId, { status, ...updates });
  }

  private async completeExecution(
    executionId: string,
    updates: Partial<AutomationExecutionEntity>,
  ): Promise<void> {
    const execution = await this.executionRepo.findOne({ where: { id: executionId } });
    if (execution && execution.started_at) {
      updates.duration_ms = Date.now() - execution.started_at.getTime();
    }
    await this.executionRepo.update(executionId, updates);
  }

  private async handleExecutionFailure(executionId: string, error: Error): Promise<void> {
    const execution = await this.executionRepo.findOne({ where: { id: executionId } });
    if (!execution) return;

    const updates: Partial<AutomationExecutionEntity> = {
      status: ExecutionStatus.FAILED,
      completed_at: new Date(),
      error_message: error.message,
      error_details: { stack: error.stack },
    };

    if (execution.started_at) {
      updates.duration_ms = Date.now() - execution.started_at.getTime();
    }

    await this.executionRepo.update(executionId, updates);
  }

  async cancelExecution(executionId: string): Promise<void> {
    const abortController = this.runningExecutions.get(executionId);
    if (abortController) {
      abortController.abort();
    }

    await this.executionRepo.update(executionId, {
      status: ExecutionStatus.CANCELLED,
      completed_at: new Date(),
    });
  }

  async retryExecution(
    originalExecutionId: string,
    triggeredBy?: string,
  ): Promise<AutomationExecutionEntity> {
    const originalExecution = await this.executionRepo.findOne({
      where: { id: originalExecutionId },
      relations: ['automation'],
    });

    if (!originalExecution) {
      throw new Error('Original execution not found');
    }

    if (originalExecution.status !== ExecutionStatus.FAILED && originalExecution.status !== ExecutionStatus.CANCELLED) {
      throw new Error('Can only retry failed or cancelled executions');
    }

    return this.execute(
      originalExecution.automation,
      originalExecution.input_variables,
      triggeredBy,
      ExecutionTrigger.RETRY,
      { retry_of: originalExecutionId, ...originalExecution.trigger_data },
    );
  }

  async getExecution(executionId: string): Promise<AutomationExecutionEntity> {
    const execution = await this.executionRepo.findOne({
      where: { id: executionId },
      relations: ['automation'],
    });
    if (!execution) throw new Error('Execution not found');
    return execution;
  }

  async getExecutionLogs(executionId: string): Promise<AutomationLogEntity[]> {
    return this.logRepo.find({
      where: { execution_id: executionId },
      order: { created_at: 'ASC' },
    });
  }

  async getRunningExecutions(automationId?: string): Promise<AutomationExecutionEntity[]> {
    const where: any = { status: In([ExecutionStatus.PENDING, ExecutionStatus.RUNNING]) };
    if (automationId) where.automation_id = automationId;

    return this.executionRepo.find({
      where,
      order: { started_at: 'ASC' },
    });
  }

  async cleanupStaleExecutions(maxAgeHours = 24): Promise<number> {
    const cutoff = new Date(Date.now() - maxAgeHours * 3600000);

    const staleExecutions = await this.executionRepo.find({
      where: {
        status: In([ExecutionStatus.PENDING, ExecutionStatus.RUNNING]),
        started_at: { $lt: cutoff } as any, // TypeORM doesn't support $lt directly here
      },
    });

    let cleaned = 0;
    for (const execution of staleExecutions) {
      if (execution.started_at && execution.started_at < cutoff) {
        await this.executionRepo.update(execution.id, {
          status: ExecutionStatus.FAILED,
          completed_at: new Date(),
          error_message: 'Execution timed out - marked as failed by cleanup job',
        });
        cleaned++;
      }
    }

    return cleaned;
  }

  private async getGlobalVariables(organizationId: string): Promise<Record<string, any>> {
    // Fetch organization-level global variables
    // In a full implementation, this would come from a global variables table
    return {
      organization_id: organizationId,
      timezone: 'Asia/Kolkata',
      currency: 'INR',
    };
  }

  isExecutionRunning(executionId: string): boolean {
    return this.runningExecutions.has(executionId);
  }

  getRunningExecutionCount(): number {
    return this.runningExecutions.size;
  }
}
