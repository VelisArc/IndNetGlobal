import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AutomationVariableEntity, VariableType, VariableScope } from '../entities/automation-variable.entity';
import { AutomationExecutionEntity } from '../entities/automation-execution.entity';

interface ExecutionContext {
  automation_id: string;
  execution: AutomationExecutionEntity;
  variables: Record<string, any>;
  step_outputs: Record<string, any>;
  global_variables: Record<string, any>;
}

@Injectable()
export class VariableService {
  private readonly logger = new Logger(VariableService.name);

  constructor(
    @InjectRepository(AutomationVariableEntity)
    private readonly variableRepo: Repository<AutomationVariableEntity>,
  ) {}

  async initializeExecutionVariables(
    automationId: string,
    execution: AutomationExecutionEntity,
    inputVariables: Record<string, any>,
  ): Promise<Record<string, any>> {
    // Get automation variables
    const variables = await this.variableRepo.find({
      where: { automation_id: automationId },
    });

    const resolved: Record<string, any> = {};

    // Set default values
    for (const variable of variables) {
      if (variable.default_value !== undefined && variable.default_value !== null) {
        resolved[variable.name] = variable.default_value;
      }
    }

    // Override with input variables
    for (const [key, value] of Object.entries(inputVariables)) {
      resolved[key] = value;
    }

    // Set execution-specific variables
    resolved.execution_id = execution.id;
    resolved.execution_started_at = execution.started_at;
    resolved.automation_id = automationId;

    return resolved;
  }

  async updateExecutionVariables(
    context: ExecutionContext,
    stepOutput: Record<string, any>,
  ): Promise<void> {
    // Update variables based on step output mappings
    // This would be called after each step execution

    const variables = await this.variableRepo.find({
      where: { automation_id: context.automation_id },
    });

    for (const variable of variables) {
      // Check if this variable should be updated from step output
      // In a full implementation, we'd have output mappings per step
    }
  }

  async getVariable(automationId: string, name: string): Promise<AutomationVariableEntity | null> {
    return this.variableRepo.findOne({
      where: { automation_id: automationId, name },
    });
  }

  async setVariable(
    automationId: string,
    name: string,
    value: any,
    scope: VariableScope = VariableScope.EXECUTION,
  ): Promise<AutomationVariableEntity> {
    let variable = await this.getVariable(automationId, name);

    if (!variable) {
      variable = this.variableRepo.create({
        automation_id: automationId,
        name,
        variable_type: this.inferType(value),
        scope,
        current_value: value,
      });
    } else {
      variable.current_value = value;
    }

    return this.variableRepo.save(variable);
  }

  async getVariables(automationId: string, scope?: VariableScope): Promise<AutomationVariableEntity[]> {
    const where: any = { automation_id: automationId };
    if (scope) where.scope = scope;
    return this.variableRepo.find({ where });
  }

  async resolveVariableReferences(
    input: Record<string, any>,
    context: ExecutionContext,
  ): Promise<Record<string, any>> {
    const resolved: Record<string, any> = {};

    for (const [key, value] of Object.entries(input)) {
      resolved[key] = this.resolveValue(value, context);
    }

    return resolved;
  }

  private resolveValue(value: any, context: ExecutionContext): any {
    if (typeof value === 'string') {
      // Handle {{variable}} syntax
      return value.replace(/\{\{([^}]+)\}\}/g, (match, path) => {
        const resolved = this.getVariableValue(path.trim(), context);
        return resolved !== undefined ? String(resolved) : match;
      });
    }

    if (Array.isArray(value)) {
      return value.map((v) => this.resolveValue(v, context));
    }

    if (typeof value === 'object' && value !== null) {
      const resolved: Record<string, any> = {};
      for (const [k, v] of Object.entries(value)) {
        resolved[k] = this.resolveValue(v, context);
      }
      return resolved;
    }

    return value;
  }

  private getVariableValue(path: string, context: ExecutionContext): any {
    const parts = path.split('.');
    let current: any = context;

    for (const part of parts) {
      if (current === undefined || current === null) return undefined;
      current = current[part];
    }

    return current;
  }

  private inferType(value: any): VariableType {
    if (typeof value === 'boolean') return VariableType.BOOLEAN;
    if (typeof value === 'number') return VariableType.NUMBER;
    if (Array.isArray(value)) return VariableType.ARRAY;
    if (typeof value === 'object' && value !== null) return VariableType.OBJECT;
    if (value instanceof Date) return VariableType.DATE;
    return VariableType.STRING;
  }

  async validateVariable(
    variable: AutomationVariableEntity,
    value: any,
  ): Promise<{ valid: boolean; errors: string[] }> {
    const errors: string[] = [];

    // Type validation
    if (!this.validateType(variable.variable_type, value)) {
      errors.push(`Value type mismatch: expected ${variable.variable_type}`);
    }

    // Custom validation rules
    if (variable.validation) {
      const validation = variable.validation;

      if (validation.required && (value === undefined || value === null || value === '')) {
        errors.push('Value is required');
      }

      if (validation.min_length !== undefined && typeof value === 'string' && value.length < validation.min_length) {
        errors.push(`Minimum length is ${validation.min_length}`);
      }

      if (validation.max_length !== undefined && typeof value === 'string' && value.length > validation.max_length) {
        errors.push(`Maximum length is ${validation.max_length}`);
      }

      if (validation.min !== undefined && typeof value === 'number' && value < validation.min) {
        errors.push(`Minimum value is ${validation.min}`);
      }

      if (validation.max !== undefined && typeof value === 'number' && value > validation.max) {
        errors.push(`Maximum value is ${validation.max}`);
      }

      if (validation.pattern !== undefined && typeof value === 'string') {
        const regex = new RegExp(validation.pattern);
        if (!regex.test(value)) {
          errors.push(`Value does not match pattern: ${validation.pattern}`);
        }
      }

      if (validation.enum !== undefined && Array.isArray(validation.enum)) {
        if (!validation.enum.includes(value)) {
          errors.push(`Value must be one of: ${validation.enum.join(', ')}`);
        }
      }
    }

    return { valid: errors.length === 0, errors };
  }

  private validateType(expectedType: VariableType, value: any): boolean {
    if (value === undefined || value === null) return true; // Null/undefined handled by required validation

    switch (expectedType) {
      case VariableType.STRING:
        return typeof value === 'string';
      case VariableType.NUMBER:
        return typeof value === 'number' && !isNaN(value);
      case VariableType.BOOLEAN:
        return typeof value === 'boolean';
      case VariableType.OBJECT:
        return typeof value === 'object' && value !== null && !Array.isArray(value);
      case VariableType.ARRAY:
        return Array.isArray(value);
      case VariableType.DATE:
        return value instanceof Date || (typeof value === 'string' && !isNaN(Date.parse(value)));
      default:
        return true;
    }
  }
}