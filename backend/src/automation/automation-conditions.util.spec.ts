import {
  evaluateCondition,
  evaluateConditions,
  normalizeRuleDefinition,
  renderTemplate,
} from './automation-conditions.util';
import { AutomationAction } from './entities/automation-rule.entity';
import { BadRequestException } from '@nestjs/common';

describe('automation condition evaluation', () => {
  const ctx = {
    event: { type: 'po.created', organization_id: 'org-1' },
    data: {
      po_number: 'PO-20261129-0001',
      supplier_name: 'Acme Corp',
      total_amount: 500000,
      status: 'pending_acknowledgement',
      items: [
        { sku: 'ABC-123', quantity: 10, unit_price: 50000 },
      ],
    },
  };

  it('evaluates basic comparisons', () => {
    expect(
      evaluateCondition({ field: 'data.total_amount', op: 'gte', value: 100000 }, ctx),
    ).toBe(true);
    expect(
      evaluateCondition({ field: 'data.total_amount', op: 'lt', value: 100000 }, ctx),
    ).toBe(false);
    expect(
      evaluateCondition({ field: 'data.supplier_name', op: 'eq', value: 'Acme Corp' }, ctx),
    ).toBe(true);
    expect(
      evaluateCondition({ field: 'data.supplier_name', op: 'neq', value: 'Other Corp' }, ctx),
    ).toBe(true);
  });

  it('evaluates existence checks', () => {
    expect(
      evaluateCondition({ field: 'data.po_number', op: 'exists' }, ctx),
    ).toBe(true);
    expect(
      evaluateCondition({ field: 'data.missing_field', op: 'not_exists' }, ctx),
    ).toBe(true);
    expect(
      evaluateCondition({ field: 'data.missing_field', op: 'exists' }, ctx),
    ).toBe(false);
  });

  it('evaluates truthy/falsy', () => {
    expect(
      evaluateCondition({ field: 'data.status', op: 'truthy' }, ctx),
    ).toBe(true);
    expect(
      evaluateCondition({ field: 'data.nonexistent', op: 'falsy' }, ctx),
    ).toBe(true);
  });

  it('evaluates array contains for scalar values', () => {
    const scalarCtx = {
      event: { type: 'test' },
      data: { tags: ['urgent', 'procurement', 'high-value'] },
    };
    expect(
      evaluateCondition({ field: 'data.tags', op: 'contains', value: 'urgent' }, scalarCtx),
    ).toBe(true);
    expect(
      evaluateCondition({ field: 'data.tags', op: 'not_contains', value: 'low-priority' }, scalarCtx),
    ).toBe(true);
  });

  it('evaluates array contains for objects by JSON stringify', () => {
    // contains uses JSON.stringify comparison for objects
    expect(
      evaluateCondition({ field: 'data.items', op: 'contains', value: { sku: 'ABC-123', quantity: 10, unit_price: 50000 } }, ctx),
    ).toBe(true);
  });

  it('evaluates string contains/starts_with/ends_with', () => {
    expect(
      evaluateCondition({ field: 'data.po_number', op: 'contains', value: 'PO-2026' }, ctx),
    ).toBe(true);
    expect(
      evaluateCondition({ field: 'data.po_number', op: 'starts_with', value: 'PO-' }, ctx),
    ).toBe(true);
    expect(
      evaluateCondition({ field: 'data.po_number', op: 'ends_with', value: '0001' }, ctx),
    ).toBe(true);
  });

  it('evaluates all/any condition groups', () => {
    const group = {
      all: [
        { field: 'data.total_amount', op: 'gte', value: 100000 },
        { field: 'data.supplier_name', op: 'eq', value: 'Acme Corp' },
      ],
    };
    expect(evaluateConditions(group, ctx)).toBe(true);

    const anyGroup = {
      any: [
        { field: 'data.total_amount', op: 'lt', value: 1000 },
        { field: 'data.supplier_name', op: 'eq', value: 'Acme Corp' },
      ],
    };
    expect(evaluateConditions(anyGroup, ctx)).toBe(true);

    const anyFalse = {
      any: [
        { field: 'data.total_amount', op: 'lt', value: 1000 },
        { field: 'data.supplier_name', op: 'eq', value: 'Other Corp' },
      ],
    };
    expect(evaluateConditions(anyFalse, ctx)).toBe(false);
  });

  it('evaluates nested all/any groups', () => {
    const nested = {
      all: [
        { field: 'data.total_amount', op: 'gte', value: 100000 },
        {
          any: [
            { field: 'data.supplier_name', op: 'eq', value: 'Acme Corp' },
            { field: 'data.status', op: 'eq', value: 'draft' },
          ],
        },
      ],
    };
    expect(evaluateConditions(nested, ctx)).toBe(true);
  });

  it('empty condition group matches everything', () => {
    expect(evaluateConditions({ all: [] }, ctx)).toBe(true);
    expect(evaluateConditions({ any: [] }, ctx)).toBe(true);
    expect(evaluateConditions(undefined as any, ctx)).toBe(true);
  });
});

describe('template rendering', () => {
  const ctx = {
    event: { type: 'po.created' },
    data: {
      po_number: 'PO-20261129-0001',
      supplier_name: 'Acme Corp',
      total_amount: 500000,
    },
  };

  it('renders simple placeholders', () => {
    expect(renderTemplate('PO {{data.po_number}} created', ctx)).toBe(
      'PO PO-20261129-0001 created',
    );
  });

  it('renders missing paths as empty string', () => {
    expect(renderTemplate('Value: {{data.missing}}', ctx)).toBe('Value: ');
  });

  it('handles nested paths', () => {
    expect(
      renderTemplate('Supplier: {{data.supplier_name}}', ctx),
    ).toBe('Supplier: Acme Corp');
  });

  it('truncates long output', () => {
    const long = 'x'.repeat(3000);
    const result = renderTemplate(long, ctx, 100);
    expect(result.length).toBe(100);
  });
});

describe('normalizeRuleDefinition', () => {
  const validRule = {
    conditions: {
      all: [
        { field: 'data.total_amount', op: 'gte', value: 100000 },
      ],
    },
    actions: [
      { type: 'notify_roles', roles: ['owner'], title: 'Alert', body: 'High value PO' },
    ],
  };

  it('accepts valid rule definition', () => {
    const normalized = normalizeRuleDefinition(validRule);
    expect(normalized.conditions).toEqual(validRule.conditions);
    expect(normalized.actions).toEqual(validRule.actions);
  });

  it('rejects missing actions', () => {
    expect(() => normalizeRuleDefinition({ conditions: {} })).toThrow(
      BadRequestException,
    );
  });

  it('rejects too many actions', () => {
    const manyActions = Array.from({ length: 11 }, (_, i) => ({
      type: 'notify_roles' as const,
      roles: ['owner'],
      title: `Alert ${i}`,
      body: 'Test',
    }));
    expect(() => normalizeRuleDefinition({ conditions: {}, actions: manyActions })).toThrow(
      BadRequestException,
    );
  });

  it('rejects invalid action type', () => {
    expect(() =>
      normalizeRuleDefinition({
        conditions: {},
        actions: [{ type: 'invalid_type', title: 'X', body: 'Y' }],
      }),
    ).toThrow(BadRequestException);
  });

  it('rejects notify_roles without roles', () => {
    expect(() =>
      normalizeRuleDefinition({
        conditions: {},
        actions: [{ type: 'notify_roles', title: 'X', body: 'Y' }],
      }),
    ).toThrow(BadRequestException);
  });

  it('rejects notify_roles with invalid role', () => {
    expect(() =>
      normalizeRuleDefinition({
        conditions: {},
        actions: [{ type: 'notify_roles', roles: ['invalid_role'], title: 'X', body: 'Y' }],
      }),
    ).toThrow(BadRequestException);
  });

  it('rejects create_operations_task without title', () => {
    expect(() =>
      normalizeRuleDefinition({
        conditions: {},
        actions: [{ type: 'create_operations_task', body: 'Test' }],
      }),
    ).toThrow(BadRequestException);
  });

  it('accepts emit_webhook action', () => {
    // emit_webhook is accepted syntactically; runtime checks availability
    const normalized = normalizeRuleDefinition({
      conditions: { all: [{ field: 'data.id', op: 'exists' }] },
      actions: [{ type: 'emit_webhook' }],
    });
    expect(normalized.actions).toHaveLength(1);
  });

  it('validates condition field format', () => {
    expect(() =>
      normalizeRuleDefinition({
        conditions: { all: [{ field: 'invalid field!', op: 'eq', value: 1 }] },
        actions: [{ type: 'notify_roles', roles: ['owner'], title: 'X', body: 'Y' }],
      }),
    ).toThrow(BadRequestException);
  });

  it('validates condition operator', () => {
    expect(() =>
      normalizeRuleDefinition({
        conditions: { all: [{ field: 'data.x', op: 'invalid_op', value: 1 }] },
        actions: [{ type: 'notify_roles', roles: ['owner'], title: 'X', body: 'Y' }],
      }),
    ).toThrow(BadRequestException);
  });

  it('requires value for non-existence operators', () => {
    expect(() =>
      normalizeRuleDefinition({
        conditions: { all: [{ field: 'data.x', op: 'eq' }] },
        actions: [{ type: 'notify_roles', roles: ['owner'], title: 'X', body: 'Y' }],
      }),
    ).toThrow(BadRequestException);
  });
});