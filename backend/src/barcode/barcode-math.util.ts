/**
 * Pure barcode helpers. Checksums are real (Code 128 mod-103, EAN-13 mod-10),
 * and the payload envelope carries an FNV-1a checksum so a scanned string can
 * be verified before it is trusted as a lookup key.
 */

const CODE_B_MIN = 32;
const CODE_B_MAX = 126;

/** Code 128 checksum for Code B text, using START B (value 104). */
export function code128Checksum(text: string): number {
  const value = 104; // START B
  let sum = value;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code < CODE_B_MIN || code > CODE_B_MAX) {
      throw new Error('code128 only supports printable ASCII (32-126)');
    }
    sum += (i + 1) * (code - CODE_B_MIN);
  }
  return sum % 103;
}

/** Standard EAN-13 check digit from the first 12 digits. */
export function ean13CheckDigit(twelveDigits: string): number | null {
  if (!/^\d{12}$/.test(twelveDigits)) return null;
  let sum = 0;
  for (let i = 0; i < 12; i++) {
    const digit = Number(twelveDigits[i]);
    sum += i % 2 === 0 ? digit : digit * 3;
  }
  return (10 - (sum % 10)) % 10;
}

/** 32-bit FNV-1a hash as 8 hex characters. */
export function fnv1a32(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

const PREFIX = 'INDNET1';
const SEPARATOR = '|';

export interface ScanPayloadInput {
  organization_id: string;
  entity_type: string;
  entity_id: string;
}

/** Build a tamper-evident, machine-parsable scan payload. */
export function buildScanPayload(input: ScanPayloadInput): string {
  const fields = [
    PREFIX,
    input.entity_type,
    input.organization_id,
    input.entity_id,
  ];
  const body = fields.join(SEPARATOR);
  return `${body}${SEPARATOR}${fnv1a32(body)}`;
}

export interface DecodedScan {
  valid: boolean;
  entity_type: string | null;
  organization_id: string | null;
  entity_id: string | null;
  reason?: string;
}

/** Parse and verify a scanned payload without throwing. */
export function parseScanPayload(raw: string): DecodedScan {
  const empty: DecodedScan = {
    valid: false,
    entity_type: null,
    organization_id: null,
    entity_id: null,
  };
  if (typeof raw !== 'string' || !raw.trim()) return { ...empty, reason: 'empty' };
  const parts = raw.trim().split(SEPARATOR);
  if (parts.length !== 5) return { ...empty, reason: 'malformed' };
  const [prefix, entityType, orgId, entityId, checksum] = parts;
  if (prefix !== PREFIX) return { ...empty, reason: 'unsupported_prefix' };
  const body = [prefix, entityType, orgId, entityId].join(SEPARATOR);
  if (fnv1a32(body) !== checksum.toLowerCase()) return { ...empty, reason: 'checksum_mismatch' };
  return {
    valid: true,
    entity_type: entityType,
    organization_id: orgId,
    entity_id: entityId,
  };
}

/** Deterministic short code for a label, safe to print on small labels. */
export function buildLabelCode(entityType: string, entityId: string): string {
  const type = entityType.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8) || 'ITEM';
  const id = String(entityId).replace(/[^A-Za-z0-9]/g, '').slice(0, 10);
  return `BC-${type}-${id}-${fnv1a32(`${entityType}:${entityId}`).slice(0, 6).toUpperCase()}`;
}

/** Human-readable EAN-13 from a numeric base, with a real check digit. */
export function buildEan13(base12: string): string | null {
  const digit = ean13CheckDigit(base12);
  return digit === null ? null : `${base12}${digit}`;
}
