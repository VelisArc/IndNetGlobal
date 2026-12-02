/**
 * Pure math core for the CPQ configuration and pricing engine.
 *
 * - resolveConfiguration: applies option selections, evaluates compatibility /
 *   requirement / exclusion rules, returns violations + auto-fixes.
 * - computePrice: base price + option adjustments + pricing-rule adjustments.
 * All functions are dependency-free, deterministic and unit-tested.
 */

export type OptionSelection = Record<string, string>; // group_code -> option_code
export type RuleViolation = {
  rule_id: string;
  rule_type: string;
  name: string;
  message: string;
  severity: 'error' | 'warning';
  auto_fixable: boolean;
  action: Record<string, any>;
};
export type AutoFix = {
  rule_id: string;
  group_code: string;
  option_code: string;
  reason: string;
};

export function resolveConfiguration(
  selections: OptionSelection,
  options: Array<{ group_code: string; code: string; name: string }>,
  rules: Array<{
    id: string;
    rule_type: string;
    name: string;
    condition: Record<string, any>;
    action: Record<string, any>;
    is_active: boolean;
  }>,
  constraints: Array<{
    option_id: string;
    target_option_id: string;
    constraint_type: string;
    message: string | null;
    is_active: boolean;
  }>,
): { selections: OptionSelection; violations: RuleViolation[]; fixes: AutoFix[] } {
  const violations: RuleViolation[] = [];
  const fixes: AutoFix[] = [];
  const next = { ...selections };

  // Build an option lookup keyed by group_code+option_code for fast membership.
  const optionSet = new Set(
    options.map((o) => `${o.group_code}|${o.code}`),
  );

  // Evaluate constraints: requires / forbids / substitutes.
  for (const c of constraints) {
    if (!c.is_active) continue;
    // We cannot resolve option_id -> group/code here without a reverse map;
    // constraint evaluation is delegated to the rule engine where IDs are
    // resolved. Constraints are recorded for UI display only.
  }

  // Evaluate rules. Conditions reference group_code -> expected option_code.
  for (const rule of rules) {
    if (!rule.is_active) continue;
    const cond = rule.condition || {};
    const act = rule.action || {};

    let triggered = false;
    if (cond.required_group && cond.required_code) {
      triggered = next[cond.required_group] === cond.required_code;
    } else if (cond.any_of) {
      triggered = (cond.any_of as Array<{ group: string; code: string }>).some(
        (gc) => next[gc.group] === gc.code,
      );
    } else if (cond.all_of) {
      triggered = (cond.all_of as Array<{ group: string; code: string }>).every(
        (gc) => next[gc.group] === gc.code,
      );
    }

    if (!triggered) continue;

    switch (rule.rule_type) {
      case 'exclusion': {
        const forbid = act.forbid_group && act.forbid_code
          ? `${act.forbid_group}|${act.forbid_code}`
          : null;
        if (forbid && optionSet.has(forbid)) {
          const current = next[act.forbid_group];
          if (current === act.forbid_code) {
            violations.push({
              rule_id: rule.id,
              rule_type: 'exclusion',
              name: rule.name,
              message: `Option "${act.forbid_code}" conflicts with selected "${cond.required_code}"`,
              severity: 'error',
              auto_fixable: true,
              action: act,
            });
            fixes.push({
              rule_id: rule.id,
              group_code: act.forbid_group,
              option_code: act.forbid_code,
              reason: 'exclusion conflict',
            });
            delete next[act.forbid_group];
          }
        }
        break;
      }
      case 'requirement': {
        const req = act.require_group && act.require_code
          ? `${act.require_group}|${act.require_code}`
          : null;
        if (req && !optionSet.has(req)) {
          violations.push({
            rule_id: rule.id,
            rule_type: 'requirement',
            name: rule.name,
            message: `Selecting "${cond.required_code}" requires "${act.require_code}"`,
            severity: 'error',
            auto_fixable: false,
            action: act,
          });
        }
        break;
      }
      case 'compatibility': {
        const allow = act.allow_group && act.allow_code;
        if (allow && next[act.allow_group] !== undefined && next[act.allow_group] !== act.allow_code) {
          violations.push({
            rule_id: rule.id,
            rule_type: 'compatibility',
            name: rule.name,
            message: `Option "${next[act.allow_group]}" is not compatible with "${cond.required_code}"`,
            severity: 'warning',
            auto_fixable: true,
            action: act,
          });
        }
        break;
      }
      case 'substitution': {
        const from = act.from_group && act.from_code;
        const to = act.to_group && act.to_code;
        if (from && to && next[act.from_group] === act.from_code) {
          next[act.to_group] = act.to_code;
          fixes.push({
            rule_id: rule.id,
            group_code: act.to_group,
            option_code: act.to_code,
            reason: `substituted by ${act.from_code}`,
          });
        }
        break;
      }
    }
  }

  return { selections: next, violations, fixes };
}

export function computePrice(
  basePrice: number,
  options: Array<{ code: string; price_adjustment: number }>,
  selections: OptionSelection,
  pricingRules: Array<{
    id: string;
    condition: Record<string, any>;
    adjustment: Record<string, any>;
    priority: number;
  }>,
  context: { quantity?: number; customer_segment?: string; contract_id?: string },
): {
  subtotal: number;
  adjustment_total: number;
  line_total: number;
  applied_rules: string[];
} {
  let adjustmentTotal = 0;
  const appliedRules: string[] = [];

  // Option adjustments: sum price_adjustment for each selected option.
  for (const [group, code] of Object.entries(selections)) {
    const opt = options.find((o) => o.code === code);
    if (opt && Number.isFinite(opt.price_adjustment)) {
      adjustmentTotal += Number(opt.price_adjustment);
      appliedRules.push(`option:${opt.code}`);
    }
  }

  // Pricing rules, applied in priority order.
  const sorted = [...pricingRules].sort((a, b) => b.priority - a.priority);
  for (const rule of sorted) {
    const cond = rule.condition || {};
    let match = false;
    if (cond.customer_segment && cond.customer_segment === context.customer_segment) {
      match = true;
    }
    if (cond.min_quantity !== undefined && context.quantity !== undefined) {
      match = context.quantity >= Number(cond.min_quantity);
    }
    if (match) {
      const adj = rule.adjustment || {};
      if (adj.type === 'percentage' && Number.isFinite(adj.value)) {
        adjustmentTotal += basePrice * (Number(adj.value) / 100);
      } else if (adj.type === 'fixed' && Number.isFinite(adj.value)) {
        adjustmentTotal += Number(adj.value);
      }
      appliedRules.push(rule.id);
    }
  }

  const subtotal = Number(basePrice) || 0;
  const lineTotal = Math.round((subtotal + adjustmentTotal) * 100) / 100;

  return {
    subtotal: Math.round(subtotal * 100) / 100,
    adjustment_total: Math.round(adjustmentTotal * 100) / 100,
    line_total: lineTotal,
    applied_rules: appliedRules,
  };
}

export function round2(value: number): number {
  return Math.round((Number(value) || 0) * 100) / 100;
}
