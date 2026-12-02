import {
  applyProtectedFields,
  detectPii,
  deterministicToken,
  luhnValid,
  maskValue,
  protectValue,
  selectFields,
  valueFingerprint,
} from './data-protection-math.util';

const SALT = 'org-test-salt';

describe('data protection math', () => {
  describe('PII detection', () => {
    it('detects emails, phones, Aadhaar, PAN and valid cards', () => {
      expect(detectPii('buyer@example.com')).toContain('email');
      expect(detectPii('9876543210')).toContain('phone');
      expect(detectPii('123456789012')).toContain('aadhaar');
      expect(detectPii('ABCDE1234F')).toContain('pan');
      expect(detectPii('4111111111111111')).toContain('card');
    });

    it('rejects invalid card numbers and non-string values', () => {
      expect(luhnValid('4111111111111112')).toBe(false);
      expect(luhnValid('123')).toBe(false);
      expect(detectPii(42)).toEqual(['generic']);
      expect(detectPii('plain text')).toEqual(['generic']);
    });
  });

  describe('format-preserving masking', () => {
    it('masks emails while keeping the domain', () => {
      expect(maskValue('alice@example.com', 'email')).toBe('al****@example.com');
    });

    it('keeps only the last four digits for phone, Aadhaar and card', () => {
      expect(maskValue('9876543210', 'phone')).toMatch(/^\d{2}\*{6}\d{2}$/);
      expect(maskValue('123456789012', 'aadhaar')).toBe('********9012');
      expect(maskValue('4111111111111111', 'card')).toMatch(/^4111\*+1111$/);
    });

    it('redacts generic values safely', () => {
      expect(maskValue('a', 'generic')).toBe('*');
      expect(maskValue('secret', 'generic')).toBe('s****t');
      expect(maskValue('', 'generic')).toBe('');
    });
  });

  describe('deterministic tokens', () => {
    it('is stable for the same value, salt and version', () => {
      const a = deterministicToken('alice@example.com', SALT, 1);
      expect(a).toBe(deterministicToken('alice@example.com', SALT, 1));
      expect(a).toMatch(/^tok_v1_[0-9a-f]{24}$/);
    });

    it('changes with the value, salt and version', () => {
      const base = deterministicToken('alice@example.com', SALT, 1);
      expect(base).not.toBe(deterministicToken('bob@example.com', SALT, 1));
      expect(base).not.toBe(deterministicToken('alice@example.com', 'other', 1));
      expect(base).not.toBe(deterministicToken('alice@example.com', SALT, 2));
    });

    it('fingerprints values one-way', () => {
      expect(valueFingerprint('x', SALT)).toBe(valueFingerprint('x', SALT));
      expect(valueFingerprint('x', SALT)).not.toContain('x');
      expect(valueFingerprint('x', SALT)).not.toBe(valueFingerprint('y', SALT));
    });
  });

  describe('strategies and dotted paths', () => {
    it('applies all three strategies', () => {
      expect(protectValue('alice@example.com', 'email', 'mask', SALT).value).toBe('al****@example.com');
      expect(protectValue('alice@example.com', 'email', 'redact', SALT).value).toBe('[REDACTED]');
      const tokenized = protectValue('alice@example.com', 'email', 'tokenize', SALT);
      expect(tokenized.token).toBe(tokenized.value);
      expect(tokenized.fingerprint).toMatch(/^[0-9a-f]{32}$/);
    });

    it('selects and replaces nested fields immutably', () => {
      const payload = { user: { email: 'alice@example.com', phone: '9876543210' }, keep: 1 };
      const selected = selectFields(payload, ['user.email', 'user.phone', 'missing.path']);
      expect(Object.keys(selected)).toEqual(['user.email', 'user.phone']);
      const masked = applyProtectedFields(payload, { 'user.email': 'al****@example.com' });
      expect(payload.user.email).toBe('alice@example.com');
      expect(masked.user.email).toBe('al****@example.com');
      expect(masked.keep).toBe(1);
    });
  });
});
