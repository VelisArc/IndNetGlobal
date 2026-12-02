/** Pure PIM rules: attribute validation, completeness, variants, diffs and channel mapping. */

export interface AttributeRule {
  code: string;
  data_type: 'text' | 'number' | 'boolean' | 'enum' | 'date' | 'url';
  required: boolean;
  allowed_values?: string[] | null;
  validation_regex?: string;
  min_value?: number | null;
  max_value?: number | null;
}

export interface ValidationIssue {
  code: string;
  severity: 'error' | 'warning';
  message: string;
}

export function isEmptyValue(value: unknown): boolean {
  return (
    value === undefined ||
    value === null ||
    (typeof value === 'string' && value.trim() === '') ||
    (Array.isArray(value) && value.length === 0)
  );
}

/** Validate supplied attributes against active definitions. Unknown keys are warnings. */
export function validateAttributes(
  rules: AttributeRule[],
  attributes: Record<string, unknown>,
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const byCode = new Map(rules.map((rule) => [rule.code, rule]));
  for (const rule of rules) {
    const value = attributes?.[rule.code];
    if (isEmptyValue(value)) {
      if (rule.required) {
        issues.push({ code: rule.code, severity: 'error', message: `${rule.code} is required` });
      }
      continue;
    }
    if (rule.data_type === 'number') {
      const numeric = Number(value);
      if (!Number.isFinite(numeric)) {
        issues.push({ code: rule.code, severity: 'error', message: `${rule.code} must be numeric` });
        continue;
      }
      if (rule.min_value != null && numeric < Number(rule.min_value)) {
        issues.push({ code: rule.code, severity: 'error', message: `${rule.code} is below the minimum` });
      }
      if (rule.max_value != null && numeric > Number(rule.max_value)) {
        issues.push({ code: rule.code, severity: 'error', message: `${rule.code} exceeds the maximum` });
      }
      continue;
    }
    if (rule.data_type === 'boolean' && typeof value !== 'boolean' && value !== 'true' && value !== 'false') {
      issues.push({ code: rule.code, severity: 'error', message: `${rule.code} must be boolean` });
    }
    if (rule.data_type === 'enum' && Array.isArray(rule.allowed_values) && !rule.allowed_values.includes(String(value))) {
      issues.push({ code: rule.code, severity: 'error', message: `${rule.code} is not an allowed value` });
    }
    if (rule.data_type === 'date' && Number.isNaN(new Date(String(value)).getTime())) {
      issues.push({ code: rule.code, severity: 'error', message: `${rule.code} must be a valid date` });
    }
    if (rule.data_type === 'url') {
      try {
        const parsed = new URL(String(value));
        if (!['http:', 'https:'].includes(parsed.protocol)) throw new Error('scheme');
      } catch {
        issues.push({ code: rule.code, severity: 'error', message: `${rule.code} must be an http(s) URL` });
      }
    }
    if (rule.validation_regex) {
      try {
        if (!new RegExp(rule.validation_regex).test(String(value))) {
          issues.push({ code: rule.code, severity: 'error', message: `${rule.code} has an invalid format` });
        }
      } catch {
        // An invalid stored regex must never reject every product silently;
        // surface it once as a configuration warning.
        issues.push({ code: rule.code, severity: 'warning', message: `${rule.code} has an invalid validation rule` });
      }
    }
  }
  for (const key of Object.keys(attributes || {})) {
    if (!byCode.has(key) && !isEmptyValue(attributes[key])) {
      issues.push({ code: key, severity: 'warning', message: `${key} is not a governed attribute` });
    }
  }
  return issues;
}

export interface CompletenessInput {
  rules: AttributeRule[];
  attributes: Record<string, unknown>;
  title: string;
  description: string;
  brand: string;
  category_code: string;
  media_count: number;
  translation_locales: string[];
  required_locales?: string[];
}

export interface CompletenessResult {
  score: number;
  grade: string;
  missing: string[];
  checks: number;
  passed: number;
}

/**
 * Weighted completeness across core fields, governed attributes, media and
 * translations. Each check has equal weight so a missing attribute cannot be
 * hidden by a long description.
 */
export function completenessScore(input: CompletenessInput): CompletenessResult {
  const checks: Array<{ label: string; ok: boolean }> = [];
  const core: Record<string, string> = {
    title: input.title,
    description: input.description,
    brand: input.brand,
    category_code: input.category_code,
  };
  for (const [label, value] of Object.entries(core)) {
    checks.push({ label, ok: !isEmptyValue(value) });
  }
  checks.push({ label: 'media', ok: Number(input.media_count) > 0 });
  for (const rule of input.rules) {
    checks.push({ label: rule.code, ok: !isEmptyValue(input.attributes?.[rule.code]) });
  }
  const locales = input.required_locales || ['en'];
  for (const locale of locales) {
    checks.push({
      label: `translation:${locale}`,
      ok: (input.translation_locales || []).includes(locale),
    });
  }
  const passed = checks.filter((check) => check.ok).length;
  const score = checks.length === 0 ? 0 : Math.round((passed / checks.length) * 10000) / 100;
  return {
    score,
    grade: qualityGrade(score),
    missing: checks.filter((check) => !check.ok).map((check) => check.label),
    checks: checks.length,
    passed,
  };
}

export function qualityGrade(score: number): string {
  const value = Number(score) || 0;
  if (value >= 90) return 'A';
  if (value >= 80) return 'B';
  if (value >= 70) return 'C';
  if (value >= 60) return 'D';
  if (value >= 40) return 'E';
  return 'F';
}

export interface VariantOption {
  name: string;
  values: string[];
}

export interface VariantResult {
  variants: Array<{ sku: string; options: Record<string, string> }>;
  total: number;
  truncated: boolean;
}

/** Deterministic Cartesian product of option values with a hard safety cap. */
export function buildVariantMatrix(
  options: VariantOption[],
  skuPrefix: string,
  cap = 500,
): VariantResult {
  const clean = options
    .map((option) => ({
      name: String(option.name || '').trim(),
      values: (option.values || []).map((value) => String(value).trim()).filter(Boolean),
    }))
    .filter((option) => option.name && option.values.length > 0);
  if (clean.length === 0) return { variants: [], total: 0, truncated: false };
  const total = clean.reduce((product, option) => product * option.values.length, 1);
  const truncated = total > cap;
  let current: Array<Record<string, string>> = [{}];
  for (const option of clean) {
    const next: Array<Record<string, string>> = [];
    for (const combo of current) {
      for (const value of option.values) {
        if (next.length >= cap) break;
        next.push({ ...combo, [option.name]: value });
      }
      if (next.length >= cap) break;
    }
    current = next;
  }
  const prefix = String(skuPrefix || 'SKU').trim().toUpperCase();
  return {
    variants: current.map((optionSet, index) => ({
      sku: `${prefix}-${String(index + 1).padStart(3, '0')}`,
      options: optionSet,
    })),
    total,
    truncated,
  };
}

export interface FieldChange {
  field: string;
  before: unknown;
  after: unknown;
}

/** Shallow field-level diff for audit change logs. */
export function diffRecords(
  before: Record<string, unknown>,
  after: Record<string, unknown>,
  fields: string[],
): FieldChange[] {
  const changes: FieldChange[] = [];
  for (const field of fields) {
    const oldValue = before?.[field];
    const newValue = after?.[field];
    if (JSON.stringify(oldValue) !== JSON.stringify(newValue)) {
      changes.push({ field, before: oldValue, after: newValue });
    }
  }
  return changes;
}

export interface ChannelMapInput {
  record: Record<string, unknown>;
  attributes: Record<string, unknown>;
  translation?: Record<string, unknown> | null;
  fieldMapping: Record<string, string>;
  requiredAttributes: string[];
  locale: string;
}

export interface ChannelPayloadResult {
  payload: Record<string, unknown>;
  missing: string[];
  ready: boolean;
}

/**
 * Build a channel payload from the governed field map. Missing required
 * attributes block the product instead of being emitted as empty strings.
 */
export function mapChannelPayload(input: ChannelMapInput): ChannelPayloadResult {
  const combined: Record<string, unknown> = {
    ...input.record,
    ...input.attributes,
    title: input.translation?.title || input.record.title,
    description: input.translation?.description || input.record.description,
    locale: input.locale,
  };
  const payload: Record<string, unknown> = {};
  for (const [source, target] of Object.entries(input.fieldMapping || {})) {
    const value = combined[source];
    if (!isEmptyValue(value)) payload[target] = value;
  }
  const missing = (input.requiredAttributes || []).filter((code) =>
    isEmptyValue(combined[code]),
  );
  return { payload, missing, ready: missing.length === 0 };
}
