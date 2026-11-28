import { Injectable, Logger } from '@nestjs/common';

export interface ConditionContext {
  variables: Record<string, any>;
  step_outputs: Record<string, any>;
  global_variables: Record<string, any>;
  execution_variables: Record<string, any>;
}

interface ConditionRule {
  field: string;
  operator: 'eq' | 'ne' | 'gt' | 'gte' | 'lt' | 'lte' | 'contains' | 'not_contains' | 'in' | 'not_in' | 'starts_with' | 'ends_with' | 'is_empty' | 'is_not_empty' | 'regex';
  value?: any;
  case_sensitive?: boolean;
}

interface ConditionGroup {
  operator: 'AND' | 'OR' | 'NOT';
  rules: (ConditionRule | ConditionGroup)[];
}

@Injectable()
export class ConditionService {
  private readonly logger = new Logger(ConditionService.name);

  async evaluate(
    conditions: Record<string, any> | ConditionGroup,
    context: ConditionContext,
  ): Promise<boolean> {
    if (!conditions || Object.keys(conditions).length === 0) {
      return true; // No conditions = always true
    }

    // Handle simple rule format: { field: 'x', operator: 'eq', value: 'y' }
    if (this.isSimpleRule(conditions)) {
      return this.evaluateRule(conditions as ConditionRule, context);
    }

    // Handle group format: { operator: 'AND', rules: [...] }
    if (this.isConditionGroup(conditions)) {
      return this.evaluateGroup(conditions as ConditionGroup, context);
    }

    // Handle legacy format: { rules: [...] }
    if (conditions.rules && Array.isArray(conditions.rules)) {
      const operator = conditions.operator || 'AND';
      return this.evaluateGroup({ operator: operator as 'AND' | 'OR' | 'NOT', rules: conditions.rules }, context);
    }

    // Handle key-value pairs (implicit AND)
    return this.evaluateKeyValueConditions(conditions, context);
  }

  private isSimpleRule(obj: any): boolean {
    return obj && typeof obj === 'object' && obj.field && obj.operator;
  }

  private isConditionGroup(obj: any): boolean {
    return obj && typeof obj === 'object' && obj.operator && Array.isArray(obj.rules);
  }

  private evaluateKeyValueConditions(conditions: Record<string, any>, context: ConditionContext): boolean {
    for (const [key, expectedValue] of Object.entries(conditions)) {
      const actualValue = this.getValue(key, context);

      if (Array.isArray(expectedValue)) {
        if (!expectedValue.includes(actualValue)) return false;
      } else if (typeof expectedValue === 'object' && expectedValue !== null) {
        // Support operators in value
        if (expectedValue.eq !== undefined && actualValue !== expectedValue.eq) return false;
        if (expectedValue.ne !== undefined && actualValue === expectedValue.ne) return false;
        if (expectedValue.gt !== undefined && actualValue <= expectedValue.gt) return false;
        if (expectedValue.gte !== undefined && actualValue < expectedValue.gte) return false;
        if (expectedValue.lt !== undefined && actualValue >= expectedValue.lt) return false;
        if (expectedValue.lte !== undefined && actualValue > expectedValue.lte) return false;
        if (expectedValue.contains !== undefined && !String(actualValue).includes(String(expectedValue.contains))) return false;
        if (expectedValue.not_contains !== undefined && String(actualValue).includes(String(expectedValue.not_contains))) return false;
        if (expectedValue.in !== undefined && !expectedValue.in.includes(actualValue)) return false;
        if (expectedValue.not_in !== undefined && expectedValue.not_in.includes(actualValue)) return false;
        if (expectedValue.starts_with !== undefined && !String(actualValue).startsWith(String(expectedValue.starts_with))) return false;
        if (expectedValue.ends_with !== undefined && !String(actualValue).endsWith(String(expectedValue.ends_with))) return false;
        if (expectedValue.regex !== undefined && !new RegExp(expectedValue.regex).test(String(actualValue))) return false;
        if (expectedValue.is_empty !== undefined) {
          const isEmpty = actualValue === undefined || actualValue === null || actualValue === '' || (Array.isArray(actualValue) && actualValue.length === 0);
          if (expectedValue.is_empty !== isEmpty) return false;
        }
      } else {
        if (actualValue !== expectedValue) return false;
      }
    }

    return true;
  }

  private evaluateGroup(group: ConditionGroup, context: ConditionContext): boolean {
    const { operator, rules } = group;

    switch (operator) {
      case 'AND':
        return rules.every((rule) => this.evaluateRuleOrGroup(rule, context));
      case 'OR':
        return rules.some((rule) => this.evaluateRuleOrGroup(rule, context));
      case 'NOT':
        return rules.every((rule) => !this.evaluateRuleOrGroup(rule, context));
      default:
        this.logger.warn(`Unknown condition operator: ${operator}`);
        return false;
    }
  }

  private evaluateRuleOrGroup(rule: ConditionRule | ConditionGroup, context: ConditionContext): boolean {
    if (this.isConditionGroup(rule)) {
      return this.evaluateGroup(rule as ConditionGroup, context);
    }
    return this.evaluateRule(rule as ConditionRule, context);
  }

  private evaluateRule(rule: ConditionRule, context: ConditionContext): boolean {
    const { field, operator, value, case_sensitive = false } = rule;
    const actualValue = this.getValue(field, context);

    const compareValues = (a: any, b: any): boolean => {
      if (case_sensitive === false && typeof a === 'string' && typeof b === 'string') {
        return a.toLowerCase() === b.toLowerCase();
      }
      return a === b;
    };

    switch (operator) {
      case 'eq':
        return compareValues(actualValue, value);
      case 'ne':
        return !compareValues(actualValue, value);
      case 'gt':
        return this.compare(actualValue, value) > 0;
      case 'gte':
        return this.compare(actualValue, value) >= 0;
      case 'lt':
        return this.compare(actualValue, value) < 0;
      case 'lte':
        return this.compare(actualValue, value) <= 0;
      case 'contains':
        return String(actualValue).includes(String(value));
      case 'not_contains':
        return !String(actualValue).includes(String(value));
      case 'in':
        return Array.isArray(value) && value.some((v) => compareValues(actualValue, v));
      case 'not_in':
        return Array.isArray(value) && !value.some((v) => compareValues(actualValue, v));
      case 'starts_with':
        return String(actualValue).startsWith(String(value));
      case 'ends_with':
        return String(actualValue).endsWith(String(value));
      case 'is_empty':
        return actualValue === undefined || actualValue === null || actualValue === '' || (Array.isArray(actualValue) && actualValue.length === 0);
      case 'is_not_empty':
        return actualValue !== undefined && actualValue !== null && actualValue !== '' && (!Array.isArray(actualValue) || actualValue.length > 0);
      case 'regex':
        try {
          return new RegExp(value).test(String(actualValue));
        } catch {
          return false;
        }
      default:
        this.logger.warn(`Unknown condition operator: ${operator}`);
        return false;
    }
  }

  private compare(a: any, b: any): number {
    // Handle date comparison
    if (a instanceof Date && b instanceof Date) {
      return a.getTime() - b.getTime();
    }
    if (a instanceof Date && typeof b === 'string') {
      return a.getTime() - new Date(b).getTime();
    }
    if (typeof a === 'string' && b instanceof Date) {
      return new Date(a).getTime() - b.getTime();
    }

    // Handle numeric comparison
    const numA = Number(a);
    const numB = Number(b);
    if (!isNaN(numA) && !isNaN(numB)) {
      return numA - numB;
    }

    // String comparison
    return String(a).localeCompare(String(b));
  }

  private getValue(path: string, context: ConditionContext): any {
    // Support paths like: variables.varName, step_outputs.stepId.field, execution.variables.varName, global.variables.varName
    const parts = path.split('.');
    let current: any = context;

    for (const part of parts) {
      if (current === undefined || current === null) return undefined;
      current = current[part];
    }

    return current;
  }

  // Helper to build condition objects
  static buildRule(field: string, operator: ConditionRule['operator'], value?: any): ConditionRule {
    return { field, operator, value };
  }

  static buildGroup(operator: 'AND' | 'OR' | 'NOT', rules: (ConditionRule | ConditionGroup)[]): ConditionGroup {
    return { operator, rules };
  }

  static and(...rules: (ConditionRule | ConditionGroup)[]): ConditionGroup {
    return { operator: 'AND', rules };
  }

  static or(...rules: (ConditionRule | ConditionGroup)[]): ConditionGroup {
    return { operator: 'OR', rules };
  }

  static not(...rules: (ConditionRule | ConditionGroup)[]): ConditionGroup {
    return { operator: 'NOT', rules };
  }
}