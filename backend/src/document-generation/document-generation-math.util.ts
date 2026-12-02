/**
 * Pure helpers for template-based document generation and merge.
 * No Nest, TypeORM or database imports live here.
 */

export type TemplateStatus = 'draft' | 'active' | 'archived';
export type DocumentStatus = 'draft' | 'final' | 'void';

const PLACEHOLDER = /\{\{\s*([\w.-]+)\s*\}\}/g;

export function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/** Unique placeholder keys referenced by a template, in first-seen order. */
export function extractPlaceholders(content: string): string[] {
  const seen = new Set<string>();
  const order: string[] = [];
  const text = String(content || '');
  let match: RegExpExecArray | null;
  PLACEHOLDER.lastIndex = 0;
  while ((match = PLACEHOLDER.exec(text)) !== null) {
    const key = match[1];
    if (!seen.has(key)) {
      seen.add(key);
      order.push(key);
    }
  }
  return order;
}

export interface MergeValidation {
  missing: string[];
  extra: string[];
  complete: boolean;
  coverage_pct: number;
}

/**
 * Validate a payload against a template's placeholders. A key is "missing" when
 * the template needs it but the payload has no usable (non-empty) value; "extra"
 * when the payload supplies a key the template never references.
 */
export function validatePlaceholders(
  content: string,
  payload: Record<string, unknown>,
): MergeValidation {
  const required = extractPlaceholders(content);
  const data = payload || {};
  const missing: string[] = [];
  for (const key of required) {
    const value = data[key];
    if (value === undefined || value === null || String(value).trim() === '') {
      missing.push(key);
    }
  }
  const extra = Object.keys(data).filter((key) => !required.includes(key));
  const present = required.length - missing.length;
  return {
    missing,
    extra,
    complete: missing.length === 0,
    coverage_pct: required.length > 0 ? round2((present / required.length) * 100) : 100,
  };
}

/** Render a template by substituting {{key}} with payload values. */
export function mergeContent(
  content: string,
  payload: Record<string, unknown>,
  options: { missing_marker?: string } = {},
): string {
  const data = payload || {};
  const marker = options.missing_marker === undefined ? '' : options.missing_marker;
  return String(content || '').replace(PLACEHOLDER, (_full, key: string) => {
    const value = data[key];
    if (value === undefined || value === null) return marker;
    return String(value);
  });
}

/** Server-side document number: stable, sortable and unique per sequence. */
export function documentNumber(
  prefix: string,
  sequence: number,
  date: Date | string,
): string {
  const stamp = new Date(date).toISOString().slice(0, 10).replace(/-/g, '');
  return `${String(prefix || 'DOC').toUpperCase()}-${stamp}-${String(
    Math.max(0, Math.trunc(sequence)),
  ).padStart(6, '0')}`;
}

/** Lowercase, dash-separated slug suitable for filenames and anchors. */
export function slugify(value: string): string {
  return String(value || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

/** Escape the five HTML-significant characters for safe rendering. */
export function escapeHtml(value: unknown): string {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export interface TemplateStatsInput {
  status: string;
  version: number;
}

export interface TemplateStats {
  total: number;
  active: number;
  draft: number;
  archived: number;
  max_version: number;
}

/** Catalogue statistics across a tenant's templates. */
export function templateStats(templates: TemplateStatsInput[]): TemplateStats {
  const rows = templates || [];
  return {
    total: rows.length,
    active: rows.filter((row) => row.status === 'active').length,
    draft: rows.filter((row) => row.status === 'draft').length,
    archived: rows.filter((row) => row.status === 'archived').length,
    max_version: rows.reduce((max, row) => Math.max(max, Number(row.version) || 0), 0),
  };
}