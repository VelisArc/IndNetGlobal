import { BadRequestException } from '@nestjs/common';
import { Role } from '../auth/dto/login.dto';
import {
  AutomationAction,
  AutomationCondition,
  AutomationConditionGroup,
  AutomationOperator,
  AUTOMATION_ACTION_TYPES,
  AUTOMATION_OPERATORS,
} from './entities/automation-rule.entity';

/**
 * Condition/action DSL for the workspace automation engine.
 *
 * Conditions are plain data (stored as JSON on the rule), evaluated against the
 * event context object:
 *
 *   { all: [ { field: 'data.total_amount', op: 'gte', value: 100000 } ] }
 *
 * Supported fields resolve dotted paths against the context, which always
 * contains `event` (type, occurred_at) and `data` (the domain event payload).
 * Example: `data.po_number`, `data.supplier_name`, `event.type`.
 */

const MAX_DEPTH = 5;
const MAX_CONDITIONS = 25;
const MAX_ACTIONS = 10;
const FIELD_PATTERN = /^[A-Za-z0-9_.\-[\]]{1,120}$/;
const TASK_PRIORITIES = ['low', 'normal', 'high', 'critical'];
const CHANNELS = ['in_app', 'email', 'both'];
const WORKSPACE_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
  Role.APPROVER,
  Role.FINANCE_VIEWER,
  Role.PRODUCT_DESIGNER,
  Role.VIEWER,
];

/** Read a dotted path (`data.totals.grand_total`, `items[0].sku`). */
export function resolvePath(context: unknown, path: string): unknown {
  if (typeof path !== 'string' || !path.trim()) return undefined;
  const segments = path
    .replace(/\[(\d+)\]/g, '.$1')
    .split('.')
    .map((segment) => segment.trim())
    .filter((segment) => segment.length > 0);
  if (!segments.length) return undefined;

  let current: any = context;
  for (const segment of segments) {
    if (current === null || current === undefined) return undefined;
    if (typeof current !== 'object') return undefined;
    current = current[segment];
  }
  return current;
}

function isMissing(value: unknown): boolean {
  return value === undefined || value === null || value === '';
}

function toComparable(value: unknown): { text: string; number: number } {
  if (typeof value === 'number') {
    return { text: String(value), number: value };
  }
  if (typeof value === 'boolean') {
    return { text: String(value), number: value ? 1 : 0 };
  }
  const text = value === null || value === undefined ? '' : String(value);
  const parsed = Number(text);
  return {
    text,
    number: Number.isFinite(parsed) && text.trim() !== '' ? parsed : Number.NaN,
  };
}

function compare(
  left: unknown,
  right: unknown,
): number | null {
  const a = toComparable(left);
  const b = toComparable(right);
  if (!Number.isNaN(a.number) && !Number.isNaN(b.number)) {
    if (a.number < b.number) return -1;
    if (a.number > b.number) return 1;
    return 0;
  }
  if (a.text < b.text) return -1;
  if (a.text > b.text) return 1;
  return 0;
}

function isConditionGroup(
  node: AutomationCondition | AutomationConditionGroup,
): node is AutomationConditionGroup {
  return (
    typeof node === 'object' &&
    node !== null &&
    (Array.isArray((node as AutomationConditionGroup).all) ||
      Array.isArray((node as AutomationConditionGroup).any))
  );
}

export function evaluateCondition(
  condition: AutomationCondition,
  context: unknown,
): boolean {
  if (!condition || typeof condition !== 'object') return false;
  const { field, op } = condition;
  if (!field || !op) return false;
  const actual = resolvePath(context, field);
  const expected = condition.value;

  switch (op) {
    case 'exists':
      return !isMissing(actual);
    case 'not_exists':
      return isMissing(actual);
    case 'truthy':
      return Boolean(actual) && actual !== 'false' && actual !== '0';
    case 'falsy':
      return !actual || actual === 'false' || actual === '0';
    case 'eq':
      if (Array.isArray(actual) || Array.isArray(expected)) {
        return JSON.stringify(actual) === JSON.stringify(expected);
      }
      return compare(actual, expected) === 0;
    case 'neq':
      if (Array.isArray(actual) || Array.isArray(expected)) {
        return JSON.stringify(actual) !== JSON.stringify(expected);
      }
      return compare(actual, expected) !== 0;
    case 'in':
      return Array.isArray(expected)
        ? expected.some((option) => compare(actual, option) === 0)
        : false;
    case 'not_in':
      return Array.isArray(expected)
        ? !expected.some((option) => compare(actual, option) === 0)
        : true;
    case 'gt':
    case 'gte':
    case 'lt':
    case 'lte': {
      const result = compare(actual, expected);
      if (result === null) return false;
      if (op === 'gt') return result > 0;
      if (op === 'gte') return result >= 0;
      if (op === 'lt') return result < 0;
      return result <= 0;
    }
    case 'contains': {
      if (Array.isArray(actual)) {
        return actual.some((item) => compare(item, expected) === 0);
      }
      return toComparable(actual).text
        .toLowerCase()
        .includes(toComparable(expected).text.toLowerCase());
    }
    case 'not_contains': {
      if (Array.isArray(actual)) {
        return !actual.some((item) => compare(item, expected) === 0);
      }
      return !toComparable(actual).text
        .toLowerCase()
        .includes(toComparable(expected).text.toLowerCase());
    }
    case 'starts_with':
      return toComparable(actual).text
        .toLowerCase()
        .startsWith(toComparable(expected).text.toLowerCase());
    case 'ends_with':
      return toComparable(actual).text
        .toLowerCase()
        .endsWith(toComparable(expected).text.toLowerCase());
    default:
      return false;
  }
}

export function evaluateConditions(
  group: AutomationConditionGroup | undefined | null,
  context: unknown,
  depth = 0,
): boolean {
  // An empty condition block matches everything: "when this event happens".
  if (!group || typeof group !== 'object') return true;
  if (depth > MAX_DEPTH) return false;

  const { all, any } = group;
  const hasAll = Array.isArray(all) && all.length > 0;
  const hasAny = Array.isArray(any) && any.length > 0;

  if (!hasAll && !hasAny) return true;

  if (hasAll) {
    const allMatch = (all as Array<
      AutomationCondition | AutomationConditionGroup
    >).every((node) =>
      isConditionGroup(node)
        ? evaluateConditions(node, context, depth + 1)
        : evaluateCondition(node, context),
    );
    if (!allMatch) return false;
  }

  if (hasAny) {
    const anyMatch = (any as Array<
      AutomationCondition | AutomationConditionGroup
    >).some((node) =>
      isConditionGroup(node)
        ? evaluateConditions(node, context, depth + 1)
        : evaluateCondition(node, context),
    );
    if (!anyMatch) return false;
  }

  return true;
}

/**
 * Replace `{{data.path}}` placeholders with values from the event context.
 * Unknown paths resolve to an empty string so a notification still reads
 * naturally, and output is bounded to avoid unbounded database writes.
 */
export function renderTemplate(
  template: unknown,
  context: unknown,
  maxLength = 2000,
): string {
  if (template === undefined || template === null) return '';
  const text = String(template);
  const rendered = text.replace(/\{\{\s*([^}]+?)\s*\}\}/g, (_match, path) => {
    const value = resolvePath(context, String(path).trim());
    if (value === undefined || value === null) return '';
    if (typeof value === 'object') {
      try {
        return JSON.stringify(value);
      } catch {
        return '';
      }
    }
    return String(value);
  });
  return rendered.slice(0, maxLength);
}

function validateConditionNode(
  node: AutomationCondition | AutomationConditionGroup,
  path: string,
  depth: number,
  counter: { count: number },
): void {
  if (depth > MAX_DEPTH) {
    throw new BadRequestException(`${path} is nested too deeply (max ${MAX_DEPTH})`);
  }
  counter.count += 1;
  if (counter.count > MAX_CONDITIONS) {
    throw new BadRequestException(
      `A rule may contain at most ${MAX_CONDITIONS} conditions`,
    );
  }
  if (!node || typeof node !== 'object' || Array.isArray(node)) {
    throw new BadRequestException(`${path} must be a condition or condition group`);
  }

  if (isConditionGroup(node)) {
    const branches = (node as AutomationConditionGroup);
    const validBranches =
      Array.isArray(branches.all) || Array.isArray(branches.any);
    if (!validBranches) {
      throw new BadRequestException(
        `${path} must contain "all" or "any" condition arrays`,
      );
    }
    for (const key of ['all', 'any'] as const) {
      const branch = branches[key];
      if (!Array.isArray(branch)) continue;
      if (branch.length === 0) {
        throw new BadRequestException(`${path}.${key} must not be empty`);
      }
      branch.forEach((child, index) =>
        validateConditionNode(child, `${path}.${key}[${index}]`, depth + 1, counter),
      );
    }
    return;
  }

  const condition = node as AutomationCondition;
  const field = String(condition.field || '');
  if (!FIELD_PATTERN.test(field)) {
    throw new BadRequestException(
      `${path}.field must be a dotted data path (for example data.total_amount)`,
    );
  }
  if (!AUTOMATION_OPERATORS.includes(condition.op)) {
    throw new BadRequestException(
      `${path}.op must be one of: ${AUTOMATION_OPERATORS.join(', ')}`,
    );
  }
  const needsValue = !['exists', 'not_exists', 'truthy', 'falsy'].includes(
    condition.op,
  );
  if (needsValue && condition.value === undefined) {
    throw new BadRequestException(`${path}.value is required for op ${condition.op}`);
  }
  if (condition.value !== undefined) {
    const serialized =
      typeof condition.value === 'string'
        ? condition.value
        : JSON.stringify(condition.value) || '';
    if (serialized.length > 500) {
      throw new BadRequestException(`${path}.value is too long`);
    }
  }
}

function validateAction(action: AutomationAction, path: string): void {
  if (!AUTOMATION_ACTION_TYPES.includes(action?.type)) {
    throw new BadRequestException(
      `${path}.type must be one of: ${AUTOMATION_ACTION_TYPES.join(', ')}`,
    );
  }
  const requireText = (field: string, max = 500) => {
    const value = (action as any)[field];
    if (typeof value !== 'string' || !value.trim()) {
      throw new BadRequestException(`${path}.${field} is required`);
    }
    if (value.length > max) {
      throw new BadRequestException(`${path}.${field} must be at most ${max} characters`);
    }
  };

  switch (action.type) {
    case 'notify_roles': {
      requireText('title', 300);
      requireText('body', 2000);
      const roles = Array.isArray(action.roles) ? action.roles : [];
      const invalid = roles.filter(
        (role) => !WORKSPACE_ROLES.includes(role as Role),
      );
      if (!roles.length || invalid.length) {
        throw new BadRequestException(
          `${path}.roles must contain workspace roles (for example owner, procurement_manager)`,
        );
      }
      if (action.channel && !CHANNELS.includes(action.channel)) {
        throw new BadRequestException(`${path}.channel must be in_app, email or both`);
      }
      if (action.priority && !['low', 'normal', 'high'].includes(action.priority)) {
        throw new BadRequestException(`${path}.priority must be low, normal or high`);
      }
      break;
    }
    case 'notify_user': {
      requireText('title', 300);
      requireText('body', 2000);
      if (!action.user_id) {
        throw new BadRequestException(`${path}.user_id is required`);
      }
      if (action.channel && !CHANNELS.includes(action.channel)) {
        throw new BadRequestException(`${path}.channel must be in_app, email or both`);
      }
      break;
    }
    case 'create_operations_task': {
      requireText('title', 300);
      if (
        action.description !== undefined &&
        String(action.description).length > 4000
      ) {
        throw new BadRequestException(`${path}.description is too long`);
      }
      if (action.priority && !TASK_PRIORITIES.includes(action.priority)) {
        throw new BadRequestException(
          `${path}.priority must be one of: ${TASK_PRIORITIES.join(', ')}`,
        );
      }
      const hours = Number(action.due_in_hours ?? 0);
      if (!Number.isFinite(hours) || hours < 0 || hours > 8760) {
        throw new BadRequestException(`${path}.due_in_hours must be between 0 and 8760`);
      }
      break;
    }
    case 'emit_webhook':
      break;
    default:
      break;
  }
}

export interface NormalizedRule {
  conditions: AutomationConditionGroup;
  actions: AutomationAction[];
}

/**
 * Validate and normalize the rule payload coming from untrusted request bodies.
 * Returns the canonical structures to persist, or throws a precise 400.
 */
export function normalizeRuleDefinition(raw: {
  conditions?: unknown;
  actions?: unknown;
}): NormalizedRule {
  const rawConditions =
    raw.conditions && typeof raw.conditions === 'object'
      ? (raw.conditions as AutomationConditionGroup)
      : { all: [] };
  const counter = { count: 0 };
  validateConditionNode(rawConditions, 'conditions', 0, counter);

  if (!Array.isArray(raw.actions) || raw.actions.length === 0) {
    throw new BadRequestException('A rule needs at least one action');
  }
  if (raw.actions.length > MAX_ACTIONS) {
    throw new BadRequestException(`A rule may contain at most ${MAX_ACTIONS} actions`);
  }
  const actions: AutomationAction[] = raw.actions.map((action, index) => {
    if (!action || typeof action !== 'object' || Array.isArray(action)) {
      throw new BadRequestException(`actions[${index}] must be an object`);
    }
    validateAction(action as AutomationAction, `actions[${index}]`);
    return action as AutomationAction;
  });

  return {
    conditions: rawConditions,
    actions,
  };
}