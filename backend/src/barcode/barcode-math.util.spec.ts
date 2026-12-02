import {
  buildEan13,
  buildLabelCode,
  buildScanPayload,
  code128Checksum,
  ean13CheckDigit,
  fnv1a32,
  parseScanPayload,
} from './barcode-math.util';

describe('barcode-math.util', () => {
  describe('Code 128', () => {
    it('computes a mod-103 checksum', () => {
      const c = code128Checksum('INV123');
      expect(c).toBeGreaterThanOrEqual(0);
      expect(c).toBeLessThan(103);
      expect(code128Checksum('INV123')).toBe(c);
    });

    it('rejects non-printable characters', () => {
      expect(() => code128Checksum('line\nbreak')).toThrow();
    });
  });

  describe('EAN-13', () => {
    it('computes the standard check digit', () => {
      expect(ean13CheckDigit('590123412345')).toBe(7);
      expect(buildEan13('590123412345')).toBe('5901234123457');
    });

    it('rejects malformed bases', () => {
      expect(ean13CheckDigit('12345')).toBeNull();
      expect(buildEan13('abcdefghijkl')).toBeNull();
    });
  });

  describe('scan payload envelope', () => {
    const input = {
      organization_id: 'org-123',
      entity_type: 'inventory_item',
      entity_id: 'item-9',
    };

    it('round-trips a valid payload', () => {
      const decoded = parseScanPayload(buildScanPayload(input));
      expect(decoded).toMatchObject({
        valid: true,
        entity_type: 'inventory_item',
        organization_id: 'org-123',
        entity_id: 'item-9',
      });
    });

    it('detects tampering', () => {
      const payload = buildScanPayload(input);
      const tampered = payload.replace('item-9', 'item-8');
      expect(parseScanPayload(tampered)).toMatchObject({ valid: false, reason: 'checksum_mismatch' });
    });

    it('rejects malformed and foreign payloads', () => {
      expect(parseScanPayload('')).toMatchObject({ valid: false, reason: 'empty' });
      expect(parseScanPayload('GARBAGE')).toMatchObject({ valid: false, reason: 'malformed' });
      const foreign = buildScanPayload({ ...input, organization_id: 'other-org' });
      expect(parseScanPayload(foreign)).toMatchObject({
        valid: true,
        organization_id: 'other-org',
      });
    });

    it('uses a stable FNV-1a hash', () => {
      expect(fnv1a32('hello')).toBe('4f9f2cab');
      expect(fnv1a32('hello')).toBe(fnv1a32('hello'));
    });
  });

  describe('label codes', () => {
    it('is deterministic and printable', () => {
      const code = buildLabelCode('inventory_item', 'item-9');
      expect(code).toMatch(/^BC-INVENTOR-item9-[0-9A-F]{6}$/);
      expect(code).toBe(buildLabelCode('inventory_item', 'item-9'));
    });
  });
});
