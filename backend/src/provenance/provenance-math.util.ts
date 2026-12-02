import { createHash } from 'crypto';

/**
 * Pure cryptography helpers for the provenance ledger.
 *
 * The ledger is an append-only hash chain (the same construction used by
 * permissioned blockchains) with Merkle roots for batch attestation. Every
 * function here is deterministic and side-effect free so chain verification can
 * run on any replica and produce byte-identical hashes. No external chain or
 * token is involved — "blockchain-style" means verifiable, tamper-evident data
 * structures, not a cryptocurrency.
 */

/** Deterministic JSON serialisation: object keys sorted, undefined dropped. */
export function canonicalJson(value: unknown): string {
  if (value === undefined || value === null) return 'null';
  if (typeof value === 'string') return JSON.stringify(value);
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) {
      throw new Error('canonicalJson: non-finite number is not allowed');
    }
    return String(value);
  }
  if (value instanceof Date) return JSON.stringify(value.toISOString());
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalJson(item)).join(',')}]`;
  }
  if (typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(([key, v]) => `${JSON.stringify(key)}:${canonicalJson(v)}`);
    return `{${entries.join(',')}}`;
  }
  throw new Error('canonicalJson: unsupported value type');
}

/** SHA-256 digest as lowercase hex. */
export function sha256Hex(input: string): string {
  return createHash('sha256').update(input, 'utf8').digest('hex');
}

/** The deterministic hash used to start every asset chain. */
export const GENESIS_HASH = '0'.repeat(64);

export interface EventHashInput {
  sequence: number;
  previous_hash: string;
  event_type: string;
  asset_id: string;
  organization_id: string;
  occurred_at: string;
  payload: unknown;
}

/** Compute the hash of one ledger event from its predecessor and its content. */
export function hashEvent(input: EventHashInput): string {
  return sha256Hex(
    canonicalJson({
      v: 1,
      sequence: input.sequence,
      previous_hash: input.previous_hash,
      event_type: input.event_type,
      asset_id: input.asset_id,
      organization_id: input.organization_id,
      occurred_at: input.occurred_at,
      payload: input.payload ?? null,
    }),
  );
}

export interface ChainEventForVerification {
  sequence: number;
  previous_hash: string;
  event_hash: string;
}

export interface ChainVerification {
  valid: boolean;
  checked: number;
  firstInvalidSequence: number | null;
  issues: string[];
}

/**
 * Verify a complete chain: hashes must link, sequences must be gapless and
 * unique, and the first event must reference the genesis hash.
 */
export function verifyChain(events: ChainEventForVerification[]): ChainVerification {
  const issues: string[] = [];
  const sorted = [...events].sort((a, b) => a.sequence - b.sequence);
  let previousHash = GENESIS_HASH;
  let expectedSequence = 1;
  let firstInvalidSequence: number | null = null;

  for (const event of sorted) {
    let eventValid = true;
    if (event.sequence !== expectedSequence) {
      issues.push(
        `Sequence ${event.sequence}: expected ${expectedSequence} (gap or duplicate)`,
      );
      eventValid = false;
    }
    if (event.previous_hash !== previousHash) {
      issues.push(`Sequence ${event.sequence}: broken link to previous hash`);
      eventValid = false;
    }
    // Full hash recomputation requires the original event fields; callers that
    // hold them should use verifyDetailedChain. Here we check chain structure.
    if (!eventValid && firstInvalidSequence === null) {
      firstInvalidSequence = event.sequence;
    }
    previousHash = event.event_hash;
    expectedSequence = event.sequence + 1;
  }

  return {
    valid: issues.length === 0,
    checked: sorted.length,
    firstInvalidSequence,
    issues,
  };
}

export interface DetailedChainEvent extends ChainEventForVerification {
  event_type: string;
  asset_id: string;
  organization_id: string;
  occurred_at: string;
  payload: unknown;
}

/** Full verification including recomputation of every event hash. */
export function verifyDetailedChain(events: DetailedChainEvent[]): ChainVerification {
  const issues: string[] = [];
  const sorted = [...events].sort((a, b) => a.sequence - b.sequence);
  let previousHash = GENESIS_HASH;
  let expectedSequence = 1;
  let firstInvalidSequence: number | null = null;

  for (const event of sorted) {
    let eventValid = true;
    if (event.sequence !== expectedSequence) {
      issues.push(
        `Sequence ${event.sequence}: expected ${expectedSequence} (gap or duplicate)`,
      );
      eventValid = false;
    }
    if (event.previous_hash !== previousHash) {
      issues.push(`Sequence ${event.sequence}: broken link to previous hash`);
      eventValid = false;
    }
    const recomputed = hashEvent({
      sequence: event.sequence,
      previous_hash: event.previous_hash,
      event_type: event.event_type,
      asset_id: event.asset_id,
      organization_id: event.organization_id,
      occurred_at:
        typeof event.occurred_at === 'string'
          ? event.occurred_at
          : String(event.occurred_at),
      payload: event.payload,
    });
    if (recomputed !== event.event_hash) {
      issues.push(`Sequence ${event.sequence}: event hash does not match content`);
      eventValid = false;
    }
    if (!eventValid && firstInvalidSequence === null) {
      firstInvalidSequence = event.sequence;
    }
    previousHash = event.event_hash;
    expectedSequence = event.sequence + 1;
  }

  return {
    valid: issues.length === 0,
    checked: sorted.length,
    firstInvalidSequence,
    issues,
  };
}

/** Build the Merkle layers of a leaf set (leaves are hex hashes). */
export function buildMerkleLayers(leaves: string[]): string[][] {
  if (leaves.length === 0) return [[]];
  let layer = leaves.map((leaf) => leaf.toLowerCase());
  const layers: string[][] = [layer];
  while (layer.length > 1) {
    const next: string[] = [];
    for (let i = 0; i < layer.length; i += 2) {
      const left = layer[i];
      const right = layer[i + 1] ?? left;
      next.push(sha256Hex(left + right));
    }
    layer = next;
    layers.push(layer);
  }
  return layers;
}

/** Merkle root of a set of event hashes. Empty input yields a zero root. */
export function computeMerkleRoot(leaves: string[]): string {
  const layers = buildMerkleLayers(leaves);
  return layers[layers.length - 1][0] ?? GENESIS_HASH;
}

/** Verify an inclusion proof: pairs are sibling hashes ordered left-to-right. */
export function verifyMerkleProof(
  leaf: string,
  proof: string[],
  root: string,
  index: number,
): boolean {
  if (!Number.isInteger(index) || index < 0 || proof.length > 64) return false;
  let current = leaf.toLowerCase();
  let position = index;
  for (const sibling of proof) {
    const pair =
      position % 2 === 0 ? current + sibling.toLowerCase() : sibling.toLowerCase() + current;
    current = sha256Hex(pair);
    position = Math.floor(position / 2);
  }
  return current === root.toLowerCase();
}

/** Deterministic public verification token for a certificate. */
export function certificateToken(organization_id: string, certificate_number: string): string {
  return sha256Hex(
    canonicalJson({
      organization_id: organization_id,
      certificate_number: certificate_number,
      v: 1,
    }),
  ).slice(0, 32);
}

/** Normalise a payload into a stable, JSON-serialisable object. */
export function normalisePayload(payload: unknown): Record<string, unknown> {
  if (payload === null || payload === undefined) return {};
  if (typeof payload === 'object' && !Array.isArray(payload)) {
    return payload as Record<string, unknown>;
  }
  return { value: payload };
}
