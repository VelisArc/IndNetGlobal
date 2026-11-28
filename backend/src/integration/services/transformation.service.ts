import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { TransformationEntity, TransformationType, TransformationDirection } from '../entities/transformation.entity';

export interface TransformationInput {
  body?: any;
  query?: Record<string, any>;
  headers?: Record<string, string>;
}

export interface TransformationOutput {
  body?: any;
  query?: Record<string, any>;
  headers?: Record<string, string>;
}

export interface MappingRule {
  source: string;
  target: string;
  transform?: 'copy' | 'map' | 'format' | 'calculate' | 'concat' | 'split' | 'conditional' | 'lookup' | 'custom';
  config?: Record<string, any>;
  condition?: Record<string, any>;
}

@Injectable()
export class TransformationService {
  private readonly logger = new Logger(TransformationService.name);

  constructor(
    @InjectRepository(TransformationEntity)
    private readonly transformationRepo: Repository<TransformationEntity>,
  ) {}

  async transform(
    transformation: TransformationEntity,
    input: TransformationInput,
  ): Promise<TransformationOutput> {
    this.logger.debug(`Applying transformation: ${transformation.name} (${transformation.type})`);

    try {
      let output: TransformationOutput = { ...input };

      switch (transformation.type) {
        case TransformationType.MAP:
          output = await this.applyMapping(transformation, input);
          break;
        case TransformationType.FILTER:
          output = await this.applyFilter(transformation, input);
          break;
        case TransformationType.AGGREGATE:
          output = await this.applyAggregation(transformation, input);
          break;
        case TransformationType.FORMAT:
          output = await this.applyFormatting(transformation, input);
          break;
        case TransformationType.ENRICH:
          output = await this.applyEnrichment(transformation, input);
          break;
        case TransformationType.VALIDATE:
          output = await this.applyValidation(transformation, input);
          break;
        case TransformationType.CUSTOM:
          output = await this.applyCustomCode(transformation, input);
          break;
        default:
          this.logger.warn(`Unknown transformation type: ${transformation.type}`);
      }

      // Update execution count
      await this.transformationRepo.update(transformation.id, {
        execution_count: transformation.execution_count + 1,
      });

      return output;
    } catch (error) {
      this.logger.error(`Transformation ${transformation.id} failed:`, error);
      await this.transformationRepo.update(transformation.id, {
        error_count: transformation.error_count + 1,
      });
      throw error;
    }
  }

  private async applyMapping(
    transformation: TransformationEntity,
    input: TransformationInput,
  ): Promise<TransformationOutput> {
    const rules = transformation.mapping_rules?.rules || [];
    const output: TransformationOutput = { body: {}, query: {}, headers: {} };

    for (const rule of rules) {
      if (rule.condition && !(await this.evaluateCondition(rule.condition, input))) {
        continue;
      }

      const sourceValue = this.getValue(input, rule.source);
      let targetValue = sourceValue;

      // Apply transform
      switch (rule.transform) {
        case 'map':
          if (rule.config?.mapping) {
            targetValue = rule.config.mapping[sourceValue] ?? sourceValue;
          }
          break;
        case 'format':
          if (rule.config?.template) {
            targetValue = this.interpolateTemplate(rule.config.template, { value: sourceValue, input });
          }
          break;
        case 'calculate':
          if (rule.config?.expression) {
            targetValue = this.evaluateExpression(rule.config.expression, { value: sourceValue, input });
          }
          break;
        case 'concat':
          if (rule.config?.values) {
            targetValue = rule.config.values.map((v: string) => this.getValue(input, v)).join(rule.config.separator || '');
          }
          break;
        case 'split':
          if (typeof sourceValue === 'string' && rule.config?.delimiter) {
            targetValue = sourceValue.split(rule.config.delimiter);
          }
          break;
        case 'conditional':
          if (rule.config?.conditions) {
            for (const cond of rule.config.conditions) {
              if (await this.evaluateCondition(cond.if, input)) {
                targetValue = cond.then;
                break;
              }
            }
            targetValue = rule.config.default ?? sourceValue;
          }
          break;
        case 'lookup':
          if (rule.config?.lookup_table) {
            targetValue = rule.config.lookup_table[sourceValue] ?? rule.config.default;
          }
          break;
        case 'custom':
          if (rule.config?.function) {
            targetValue = this.executeCustomFunction(rule.config.function, { value: sourceValue, input });
          }
          break;
        default:
          targetValue = sourceValue;
      }

      this.setValue(output, rule.target, targetValue);
    }

    return output;
  }

  private async applyFilter(
    transformation: TransformationEntity,
    input: TransformationInput,
  ): Promise<TransformationOutput> {
    const conditions = transformation.conditions || {};

    // For arrays, filter elements
    if (Array.isArray(input.body)) {
      const filtered = input.body.filter((item) => this.evaluateCondition(conditions, { ...input, body: item }));
      return { ...input, body: filtered };
    }

    // For objects, conditionally include
    if (await this.evaluateCondition(conditions, input)) {
      return input;
    }

    // Return empty if condition not met
    return { body: null, query: {}, headers: {} };
  }

  private async applyAggregation(
    transformation: TransformationEntity,
    input: TransformationInput,
  ): Promise<TransformationOutput> {
    const config = transformation.mapping_rules?.aggregation;
    if (!config || !Array.isArray(input.body)) {
      return input;
    }

    const { group_by, operations } = config;
    const groups = new Map<string, any[]>();

    // Group items
    for (const item of input.body) {
      const groupKey = group_by.map((field: string) => this.getValue({ body: item }, field)).join('|');
      if (!groups.has(groupKey)) groups.set(groupKey, []);
      groups.get(groupKey)!.push(item);
    }

    // Apply aggregations
    const results: any[] = [];
    for (const [groupKey, items] of groups) {
      const result: Record<string, any> = {};

      // Add group by fields
      for (const field of group_by) {
        result[field] = this.getValue({ body: items[0] }, field);
      }

      // Apply operations
      for (const op of operations) {
        const values = items.map((item) => this.getValue({ body: item }, op.field)).filter((v) => v != null);

        switch (op.operation) {
          case 'count':
            result[op.target] = values.length;
            break;
          case 'sum':
            result[op.target] = values.reduce((a, b) => Number(a) + Number(b), 0);
            break;
          case 'avg':
            result[op.target] = values.reduce((a, b) => Number(a) + Number(b), 0) / values.length;
            break;
          case 'min':
            result[op.target] = Math.min(...values.map(Number));
            break;
          case 'max':
            result[op.target] = Math.max(...values.map(Number));
            break;
          case 'first':
            result[op.target] = values[0];
            break;
          case 'last':
            result[op.target] = values[values.length - 1];
            break;
        }
      }

      results.push(result);
    }

    return { ...input, body: results };
  }

  private async applyFormatting(
    transformation: TransformationEntity,
    input: TransformationInput,
  ): Promise<TransformationOutput> {
    const rules = transformation.mapping_rules?.format_rules || [];
    const output = { ...input };

    for (const rule of rules) {
      const value = this.getValue(output, rule.source);
      let formatted = value;

      switch (rule.format) {
        case 'date':
          if (value) {
            const date = new Date(value);
            formatted = date.toISOString().split('T')[0]; // YYYY-MM-DD
          }
          break;
        case 'datetime':
          if (value) {
            formatted = new Date(value).toISOString();
          }
          break;
        case 'timestamp':
          if (value) {
            formatted = new Date(value).getTime();
          }
          break;
        case 'currency':
          if (typeof value === 'number') {
            formatted = value.toLocaleString('en-IN', { style: 'currency', currency: rule.currency || 'INR' });
          }
          break;
        case 'number':
          if (typeof value === 'number') {
            formatted = value.toLocaleString('en-IN', {
              minimumFractionDigits: rule.decimals || 0,
              maximumFractionDigits: rule.decimals || 2,
            });
          }
          break;
        case 'uppercase':
          formatted = String(value).toUpperCase();
          break;
        case 'lowercase':
          formatted = String(value).toLowerCase();
          break;
        case 'trim':
          formatted = String(value).trim();
          break;
        case 'mask':
          formatted = this.maskValue(String(value), rule.mask_char || '*', rule.visible_chars || 4);
          break;
        case 'template':
          if (rule.template) {
            formatted = this.interpolateTemplate(rule.template, { value, input: output });
          }
          break;
      }

      this.setValue(output, rule.target || rule.source, formatted);
    }

    return output;
  }

  private async applyEnrichment(
    transformation: TransformationEntity,
    input: TransformationInput,
  ): Promise<TransformationOutput> {
    // Enrichment would add data from external sources
    // For now, return input as-is
    return input;
  }

  private async applyValidation(
    transformation: TransformationEntity,
    input: TransformationInput,
  ): Promise<TransformationOutput> {
    const rules = transformation.conditions?.validation_rules || [];
    const errors: string[] = [];

    for (const rule of rules) {
      const value = this.getValue(input, rule.field);

      switch (rule.type) {
        case 'required':
          if (value === undefined || value === null || value === '') {
            errors.push(`${rule.field} is required`);
          }
          break;
        case 'type':
          if (!this.validateType(value, rule.expected_type)) {
            errors.push(`${rule.field} must be of type ${rule.expected_type}`);
          }
          break;
        case 'range':
          if (typeof value === 'number') {
            if (rule.min !== undefined && value < rule.min) {
              errors.push(`${rule.field} must be >= ${rule.min}`);
            }
            if (rule.max !== undefined && value > rule.max) {
              errors.push(`${rule.field} must be <= ${rule.max}`);
            }
          }
          break;
        case 'pattern':
          if (typeof value === 'string' && rule.pattern) {
            const regex = new RegExp(rule.pattern);
            if (!regex.test(value)) {
              errors.push(`${rule.field} does not match pattern ${rule.pattern}`);
            }
          }
          break;
        case 'enum':
          if (rule.values && !rule.values.includes(value)) {
            errors.push(`${rule.field} must be one of: ${rule.values.join(', ')}`);
          }
          break;
      }
    }

    if (errors.length > 0) {
      throw new Error(`Validation failed: ${errors.join('; ')}`);
    }

    return input;
  }

  private async applyCustomCode(
    transformation: TransformationEntity,
    input: TransformationInput,
  ): Promise<TransformationOutput> {
    const code = transformation.custom_code?.function;
    if (!code) {
      this.logger.warn('Custom transformation has no code');
      return input;
    }

    try {
      // In production, use a safe sandbox like vm2
      const fn = new Function('input', 'utils', 'return ' + code);
      const result = fn(input, {
        getValue: (path: string) => this.getValue(input, path),
        setValue: (path: string, value: any) => this.setValue(input, path, value),
        formatDate: (date: Date, format: string) => date.toISOString(),
        generateId: () => Math.random().toString(36).substr(2, 9),
      });

      return result || input;
    } catch (error) {
      this.logger.error('Custom transformation code failed:', error);
      throw error;
    }
  }

  private getValue(obj: any, path: string): any {
    if (!path) return obj;
    return path.split('.').reduce((current, key) => current?.[key], obj);
  }

  private setValue(obj: any, path: string, value: any): void {
    const parts = path.split('.');
    const last = parts.pop()!;
    const target = parts.reduce((current, key) => {
      if (!(key in current)) current[key] = {};
      return current[key];
    }, obj);
    target[last] = value;
  }

  private async evaluateCondition(condition: Record<string, any>, input: TransformationInput): Promise<boolean> {
    if (!condition) return true;

    // Simple condition evaluation
    for (const [key, expected] of Object.entries(condition)) {
      const actual = this.getValue(input, key);

      if (typeof expected === 'object' && expected !== null) {
        if (expected.eq !== undefined && actual !== expected.eq) return false;
        if (expected.ne !== undefined && actual === expected.ne) return false;
        if (expected.gt !== undefined && actual <= expected.gt) return false;
        if (expected.lt !== undefined && actual >= expected.lt) return false;
        if (expected.contains !== undefined && !String(actual).includes(String(expected.contains))) return false;
        if (expected.in !== undefined && !expected.in.includes(actual)) return false;
      } else {
        if (actual !== expected) return false;
      }
    }

    return true;
  }

  private evaluateExpression(expression: string, context: Record<string, any>): any {
    try {
      // Simple expression evaluation - in production use a safe evaluator
      const fn = new Function('value', 'input', 'return ' + expression);
      return fn(context.value, context.input);
    } catch {
      return null;
    }
  }

  private executeCustomFunction(fnString: string, context: Record<string, any>): any {
    try {
      const fn = new Function('value', 'input', 'return ' + fnString);
      return fn(context.value, context.input);
    } catch {
      return null;
    }
  }

  private validateType(value: any, expectedType: string): boolean {
    switch (expectedType) {
      case 'string':
        return typeof value === 'string';
      case 'number':
        return typeof value === 'number' && !isNaN(value);
      case 'boolean':
        return typeof value === 'boolean';
      case 'array':
        return Array.isArray(value);
      case 'object':
        return typeof value === 'object' && value !== null && !Array.isArray(value);
      case 'date':
        return value instanceof Date || (typeof value === 'string' && !isNaN(Date.parse(value)));
      default:
        return true;
    }
  }

  private interpolateTemplate(template: string, context: Record<string, any>): string {
    return template.replace(/\{\{([^}]+)\}\}/g, (match, path) => {
      const value = this.getValue(context, path.trim());
      return value !== undefined ? String(value) : match;
    });
  }

  private maskValue(value: string, maskChar: string, visibleChars: number): string {
    if (value.length <= visibleChars) return maskChar.repeat(value.length);
    return value.slice(0, visibleChars) + maskChar.repeat(value.length - visibleChars);
  }
}