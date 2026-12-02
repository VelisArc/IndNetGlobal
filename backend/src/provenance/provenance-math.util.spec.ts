import {
  GENESIS_HASH,
  buildMerkleLayers,
  canonicalJson,
  certificateToken,
  computeMerkleRoot,
  hashEvent,
  sha256Hex,
  verifyChain,
  verifyDetailedChain,
  verifyMerkleProof,
} from './provenance-math.util';

describe('provenance math', () => {
  const base = {
    sequence: 1,
    previous_hash: GENESIS_HASH,
    event_type: 'manufactured',
    asset_id: 'asset-1',
    organization_id: 'org-1',
    occurred_at: '2026-11-30T10:00:00.000Z',
    payload: { lot: 'A1', qty: 12 },
  };

  it('serialises objects canonically regardless of key order', () => {
    expect(canonicalJson({ b: 2, a: 1 })).toBe(canonicalJson({ a: 1, b: 2 }));
    expect(canonicalJson({ a: undefined, b: 1 })).toBe('{"b":1}');
    expect(canonicalJson([3, 'x', null])).toBe('[3,"x",null]');
  });

  it('produces deterministic 64-character hashes', () => {
    const a = hashEvent(base);
    const b = hashEvent(base);
    expect(a).toBe(b);
    expect(a).toHaveLength(64);
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(hashEvent({ ...base, payload: { lot: 'A2', qty: 12 } })).not.toBe(a);
  });

  it('links an event chain and detects broken links or gaps', () => {
    const h1 = hashEvent(base);
    const h2 = hashEvent({
      ...base,
      sequence: 2,
      previous_hash: h1,
      event_type: 'shipped',
    });
    const good = verifyChain([
      { sequence: 1, previous_hash: GENESIS_HASH, event_hash: h1 },
      { sequence: 2, previous_hash: h1, event_hash: h2 },
    ]);
    expect(good.valid).toBe(true);
    expect(good.checked).toBe(2);

    const broken = verifyChain([
      { sequence: 1, previous_hash: GENESIS_HASH, event_hash: h1 },
      { sequence: 3, previous_hash: h1, event_hash: h2 },
    ]);
    expect(broken.valid).toBe(false);
    expect(broken.firstInvalidSequence).toBe(3);
  });

  it('recomputes stored hashes in detailed verification', () => {
    const h1 = hashEvent(base);
    const events = [
      {
        ...base,
        previous_hash: GENESIS_HASH,
        event_hash: h1,
      },
    ];
    expect(verifyDetailedChain(events).valid).toBe(true);
    expect(
      verifyDetailedChain([{ ...events[0], event_hash: sha256Hex('tampered') }]).valid,
    ).toBe(false);
  });

  it('computes Merkle roots and verifies inclusion proofs', () => {
    const leaves = ['a', 'b', 'c', 'd'].map(sha256Hex);
    const root = computeMerkleRoot(leaves);
    expect(root).toHaveLength(64);
    expect(computeMerkleRoot(leaves)).toBe(root);

    const layers = buildMerkleLayers(leaves);
    expect(layers[0]).toHaveLength(4);
    expect(layers[1]).toHaveLength(2);
    expect(layers[2]).toHaveLength(1);

    expect(
      verifyMerkleProof(leaves[0], [leaves[1], computeMerkleRoot([leaves[2], leaves[3]])], root, 0),
    ).toBe(true);
    expect(
      verifyMerkleProof(leaves[0], [leaves[2], leaves[3]], root, 0),
    ).toBe(false);
    expect(computeMerkleRoot([])).toBe(GENESIS_HASH);
  });

  it('issues short, deterministic public certificate tokens', () => {
    const first = certificateToken('org-1', 'PRV-20261130-12345');
    expect(first).toHaveLength(32);
    expect(first).toBe(certificateToken('org-1', 'PRV-20261130-12345'));
    expect(first).not.toBe(certificateToken('org-2', 'PRV-20261130-12345'));
  });
});
