/**
 * Format-preserving masking and deterministic tokenisation helpers.
 * Pure functions only: no I/O, no randomness. Given the same organisation salt
 * and version, a value always maps to the same token so joins remain possible
 * without storing the plaintext in logs or exports.
 */

import { createHash, createHmac } from 'node:crypto';

export type PiiKind = 'email' | 'phone' | 'card' | 'aadhaar' | 'pan' | 'generic';
export type MaskStrategy = 'mask' | 'tokenize' | 'redact';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_RE = /^(?:\+?91[- ]?)?[6-9]\d{9}$/;
const AADHAAR_RE = /^\d{12}$/;
const PAN_RE = /^[A-Z]{5}\d{4}[A-Z]$/;
const CARD_RE = /^\d{13,19}$/;

/** Detect the PII kinds present in a free-text value. */
export function detectPii(value: unknown): PiiKind[] {
  if (typeof value !== 'string') return ['generic'];
  const text = value.trim();
  const kinds: PiiKind[] = [];
  if (EMAIL_RE.test(text)) kinds.push('email');
  if (PHONE_RE.test(text.replace(/[\s()-]/g, ''))) kinds.push('phone');
  if (AADHAAR_RE.test(text)) kinds.push('aadhaar');
  if (PAN_RE.test(text)) kinds.push('pan');
  if (CARD_RE.test(text) && luhnValid(text)) kinds.push('card');
  return kinds.length ? kinds : ['generic'];
}

/** Luhn checksum used to avoid treating arbitrary digit strings as card data. */
export function luhnValid(value: string): boolean {
  const digits = value.replace(/\D/g, '');
  if (digits.length < 13 || digits.length > 19) return false;
  let sum = 0;
  let double = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let digit = digits.charCodeAt(i) - 48;
    if (double) { digit *= 2; if (digit > 9) digit -= 9; }
    sum += digit;
    double = !double;
  }
  return sum % 10 === 0;
}

/** Keep a human-readable hint while hiding the identifying part. */
export function maskValue(value: string, kind: PiiKind): string {
  const text = String(value ?? '');
  if (!text) return '';
  switch (kind) {
    case 'email': {
      const [local, domain] = text.split('@');
      if (!domain) return '*'.repeat(Math.min(8, text.length));
      const head = local.slice(0, Math.min(2, local.length));
      // A fixed-length mask avoids leaking the length of the hidden local part.
      return `${head}${'*'.repeat(4)}@${domain}`;
    }
    case 'phone':
      return `${text.slice(0, 2)}${'*'.repeat(Math.max(2, text.length - 4))}${text.slice(-2)}`;
    case 'card':
      return `${text.slice(0, 4)}${'*'.repeat(Math.max(4, text.length - 8))}${text.slice(-4)}`;
    case 'aadhaar':
      return `********${text.slice(-4)}`;
    case 'pan':
      return `${text.slice(0, 2)}****${text.slice(-3)}`;
    default:
      return text.length <= 2 ? '*'.repeat(text.length) : `${text[0]}${'*'.repeat(text.length - 2)}${text[text.length - 1]}`;
  }
}

/**
 * Deterministic, keyed token. The token is a truncated HMAC-SHA256 digest with
 * a version prefix, so rotating the version produces a new namespace without
 * exposing the plaintext or allowing token reversal by guessing.
 */
export function deterministicToken(value: string, salt: string, version = 1): string {
  const digest = createHmac('sha256', salt).update(`${version}:${value}`).digest('hex');
  return `tok_v${version}_${digest.slice(0, 24)}`;
}

/** One-way fingerprint used to detect duplicate plaintext values safely. */
export function valueFingerprint(value: string, salt: string): string {
  return createHash('sha256').update(`${salt}:${value}`).digest('hex').slice(0, 32);
}

/** Apply a configured strategy to one field value. */
export function protectValue(
  value: unknown,
  kind: PiiKind,
  strategy: MaskStrategy,
  salt: string,
  version = 1,
): { value: string; token?: string; fingerprint?: string; strategy: MaskStrategy } {
  const text = typeof value === 'string' ? value : String(value ?? '');
  if (strategy === 'redact') return { value: '[REDACTED]', strategy };
  if (strategy === 'tokenize') {
    return {
      value: deterministicToken(text, salt, version),
      token: deterministicToken(text, salt, version),
      fingerprint: valueFingerprint(text, salt),
      strategy,
    };
  }
  return { value: maskValue(text, kind), strategy };
}

/** Recursively select string fields from an object using dotted field paths. */
export function selectFields(payload: Record<string, any>, paths: string[]): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const path of paths) {
    const parts = path.split('.');
    let cursor: any = payload;
    for (const part of parts) {
      if (cursor === null || typeof cursor !== 'object') { cursor = undefined; break; }
      cursor = cursor[part];
    }
    if (cursor !== undefined) out[path] = cursor;
  }
  return out;
}

/** Immutable deep clone with selected fields replaced by their protected values. */
export function applyProtectedFields(
  payload: Record<string, any>,
  replacements: Record<string, string>,
): Record<string, any> {
  const clone: Record<string, any> = JSON.parse(JSON.stringify(payload ?? {}));
  for (const [path, replacement] of Object.entries(replacements)) {
    const parts = path.split('.');
    let cursor: any = clone;
    for (let i = 0; i < parts.length - 1; i++) {
      if (cursor === null || typeof cursor !== 'object') break;
      if (cursor[parts[i]] === undefined || cursor[parts[i]] === null) break;
      cursor = cursor[parts[i]];
    }
    if (cursor && typeof cursor === 'object' && parts.length) cursor[parts[parts.length - 1]] = replacement;
  }
  return clone;
}
