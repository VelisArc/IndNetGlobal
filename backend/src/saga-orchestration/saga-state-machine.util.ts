import {
  SagaStatus,
  StepStatus,
  SagaStepDefinition,
  SagaStepResult,
} from './saga-orchestration-enums';

/**
 * Pure helpers for saga state machine transitions, step dependency resolution,
 * and context variable mapping. Kept free of framework dependencies so the
 * transition logic can be unit tested in isolation.
 */
export class SagaStateMachine {
  /**
   * Determine which steps are eligible to run given completed step names and
   * their dependency declarations.
   */
  static eligibleSteps(
    definition: any,
    completed: string[],
    failed: string[],
  ): SagaStepDefinition[] {
    const completedSet = new Set(completed);
    const failedSet = new Set(failed);
    return definition.steps.filter((step: SagaStepDefinition) => {
      if (completedSet.has(step.stepName)) return false;
      if (!step.dependsOn || step.dependsOn.length === 0) return true;
      // All dependencies must be completed. A failed non-optional dependency
      // blocks the step; an optional dependency does not.
      return step.dependsOn.every((dep: string) => {
        if (failedSet.has(dep)) {
          const depDef = definition.steps.find((s: SagaStepDefinition) => s.stepName === dep);
          return !depDef?.optional;
        }
        return completedSet.has(dep);
      });
    });
  }

  /**
   * Compute the overall saga status from step statuses.
   */
  static overallStatus(
    steps: any[],
    autoCompensateOnFailure: boolean,
  ): SagaStatus {
    if (!steps || steps.length === 0) return SagaStatus.PENDING;
    const hasFailed = steps.some((s) => s.status === StepStatus.FAILED);
    const hasRunning = steps.some(
      (s) => s.status === StepStatus.RUNNING || s.status === StepStatus.RETRYING,
    );
    const allCompleted = steps.every(
      (s) =>
        s.status === StepStatus.COMPLETED ||
        s.status === StepStatus.SKIPPED,
    );
    const allDone = steps.every(
      (s) =>
        s.status === StepStatus.COMPLETED ||
        s.status === StepStatus.SKIPPED ||
        s.status === StepStatus.FAILED ||
        s.status === StepStatus.COMPENSATED,
    );

    if (hasFailed && autoCompensateOnFailure && !allDone) return SagaStatus.COMPENSATING;
    if (hasFailed && allDone) return SagaStatus.COMPENSATED;
    if (hasFailed) return SagaStatus.FAILED;
    if (allCompleted) return SagaStatus.COMPLETED;
    if (hasRunning) return SagaStatus.RUNNING;
    return SagaStatus.PENDING;
  }

  /**
   * Map raw step output into saga context variables using outputMapping.
   */
  static applyOutputMapping(
    context: Record<string, unknown>,
    step: SagaStepDefinition,
    output: Record<string, unknown>,
  ): Record<string, unknown> {
    const next = { ...context };
    if (!step.outputMapping) return next;
    for (const [outputField, contextPath] of Object.entries(
      step.outputMapping,
    )) {
      if (output[outputField] !== undefined) {
        SagaStateMachine.setPath(next, contextPath, output[outputField]);
      }
    }
    return next;
  }

  /**
   * Map saga context variables into step input using inputMapping.
   */
  static applyInputMapping(
    context: Record<string, unknown>,
    step: SagaStepDefinition,
    baseInput: Record<string, unknown>,
  ): Record<string, unknown> {
    const input = { ...baseInput };
    if (!step.inputMapping) return input;
    for (const [contextPath, inputField] of Object.entries(
      step.inputMapping,
    )) {
      const value = SagaStateMachine.getPath(context, contextPath);
      if (value !== undefined) input[inputField] = value;
    }
    return input;
  }

  private static getPath(obj: Record<string, unknown>, path: string): unknown {
    const parts = path.split('.');
    let cur: any = obj;
    for (const part of parts) {
      if (cur == null || typeof cur !== 'object') return undefined;
      cur = cur[part];
    }
    return cur;
  }

  private static setPath(
    obj: Record<string, unknown>,
    path: string,
    value: unknown,
  ): void {
    const parts = path.split('.');
    let cur: any = obj;
    for (let i = 0; i < parts.length - 1; i++) {
      if (!cur[parts[i]] || typeof cur[parts[i]] !== 'object')
        cur[parts[i]] = {};
      cur = cur[parts[i]];
    }
    cur[parts[parts.length - 1]] = value;
  }

  /**
   * Build an idempotency key for a step from the context path if declared.
   */
  static buildIdempotencyKey(
    step: SagaStepDefinition,
    context: Record<string, unknown>,
    sagaId: string,
  ): string | undefined {
    if (!step.idempotencyKeyPath) return undefined;
    const value = SagaStateMachine.getPath(context, step.idempotencyKeyPath);
    if (value == null) return undefined;
    return `saga:${sagaId}:step:${step.stepName}:${value}`;
  }

  static resultToStatus(result: SagaStepResult): StepStatus {
    switch (result) {
      case SagaStepResult.SUCCESS:
        return StepStatus.COMPLETED;
      case SagaStepResult.FAILURE:
        return StepStatus.FAILED;
      case SagaStepResult.SKIPPED:
        return StepStatus.SKIPPED;
    }
    return StepStatus.FAILED;
  }
}
