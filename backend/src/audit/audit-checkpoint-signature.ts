import { createHmac, timingSafeEqual } from 'node:crypto';
import { ServiceUnavailableException } from '@nestjs/common';
import type { AuditIntegrityCheckpoint } from './entities/audit-integrity-checkpoint.entity';

export type AuditAuthenticationStatus = 'unsigned' | 'valid' | 'invalid' | 'key_unavailable';

/** Keys live in the deployment secret store and must survive rotation for verification. */
function keyring(): { keys: Map<string, string>; active: string | undefined } | null {
  const raw = process.env.AUDIT_CHECKPOINT_KEYS;
  const active = process.env.AUDIT_CHECKPOINT_ACTIVE_KEY;
  if (!raw && !active) return null;
  try {
    const parsed: unknown = JSON.parse(raw || '');
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error();
    const entries = Object.entries(parsed);
    if (!entries.length || entries.length > 32 || entries.some(([id, key]) =>
      !/^[A-Za-z0-9_-]{1,64}$/.test(id) || typeof key !== 'string' ||
      Buffer.byteLength(key, 'utf8') < 32 || key === process.env.JWT_SECRET ||
      key === process.env.JWT_REFRESH_SECRET)) throw new Error();
    return { keys: new Map(entries as [string, string][]), active };
  } catch {
    throw new ServiceUnavailableException('Audit checkpoint signing configuration is invalid');
  }
}

function payload(checkpoint: AuditIntegrityCheckpoint, keyId: string): string {
  const date = (value: Date | null) => value ? new Date(value).toISOString() : null;
  // An array gives the signed fields a fixed order and unambiguous framing.
  return JSON.stringify([
    'indnet-audit-checkpoint-v1', keyId, checkpoint.id, checkpoint.organization_id,
    date(checkpoint.range_start), date(checkpoint.range_end), Number(checkpoint.total_logs),
    checkpoint.checksum, checkpoint.checksum_version, checkpoint.created_by || null,
    date(checkpoint.created_at),
  ]);
}

export function signAuditCheckpoint(checkpoint: AuditIntegrityCheckpoint) {
  const ring = keyring();
  if (!ring) return null;
  const key = ring.active && ring.keys.get(ring.active);
  if (!ring.active || !key) throw new ServiceUnavailableException('Audit checkpoint active signing key is unavailable');
  return {
    signature_key_id: ring.active,
    signature_mac: createHmac('sha256', key).update(payload(checkpoint, ring.active)).digest('hex'),
  };
}

export function authenticateAuditCheckpoint(checkpoint: AuditIntegrityCheckpoint): AuditAuthenticationStatus {
  if (checkpoint.checksum_version < 3)
    return checkpoint.signature_key_id || checkpoint.signature_mac ? 'invalid' : 'unsigned';
  if (checkpoint.checksum_version !== 3 || !checkpoint.signature_key_id ||
      !/^[a-f0-9]{64}$/.test(checkpoint.signature_mac || '')) return 'invalid';
  let key: string | undefined;
  try { key = keyring()?.keys.get(checkpoint.signature_key_id); }
  catch { return 'key_unavailable'; }
  if (!key) return 'key_unavailable';
  try {
    const expected = createHmac('sha256', key).update(payload(checkpoint, checkpoint.signature_key_id)).digest();
    return timingSafeEqual(expected, Buffer.from(checkpoint.signature_mac!, 'hex')) ? 'valid' : 'invalid';
  } catch { return 'invalid'; }
}

/** Portable evidence for independently controlled storage. The MAC is not a key. */
export function auditCheckpointEvidence(checkpoint: AuditIntegrityCheckpoint) {
  return {
    format: 'indnet-audit-checkpoint-v1',
    id: checkpoint.id, organization_id: checkpoint.organization_id,
    range_start: checkpoint.range_start, range_end: checkpoint.range_end,
    total_logs: Number(checkpoint.total_logs), checksum: checkpoint.checksum,
    checksum_version: checkpoint.checksum_version, created_by: checkpoint.created_by || null,
    created_at: checkpoint.created_at, signature_key_id: checkpoint.signature_key_id || null,
    signature_mac: checkpoint.signature_mac || null,
    signed_payload: checkpoint.checksum_version === 3 && checkpoint.signature_key_id
      ? payload(checkpoint, checkpoint.signature_key_id) : null,
  };
}
