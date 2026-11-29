import {
  decryptWebhookSecret,
  encryptWebhookSecret,
  generateWebhookSecret,
  isBlockedIpAddress,
  signWebhookPayload,
  validateWebhookUrl,
  verifyWebhookSignature,
} from './webhook-security.util';

describe('webhook-security.util', () => {
  it('blocks private, loopback, link-local and metadata IP ranges', () => {
    expect(isBlockedIpAddress('127.0.0.1')).toBe(true);
    expect(isBlockedIpAddress('10.0.12.5')).toBe(true);
    expect(isBlockedIpAddress('172.16.0.1')).toBe(true);
    expect(isBlockedIpAddress('172.31.255.255')).toBe(true);
    expect(isBlockedIpAddress('192.168.1.50')).toBe(true);
    expect(isBlockedIpAddress('169.254.169.254')).toBe(true);
    expect(isBlockedIpAddress('::1')).toBe(true);
    expect(isBlockedIpAddress('fe80::1')).toBe(true);
    expect(isBlockedIpAddress('fc00::1')).toBe(true);

    expect(isBlockedIpAddress('8.8.8.8')).toBe(false);
    expect(isBlockedIpAddress('172.32.0.1')).toBe(false);
    expect(isBlockedIpAddress('2606:4700:4700::1111')).toBe(false);
  });

  it('validates webhook URLs and rejects internal/local targets', () => {
    expect(() =>
      validateWebhookUrl('https://erp.example.com/hooks/indnet', {
        requireHttps: true,
      }),
    ).not.toThrow();
    expect(() =>
      validateWebhookUrl('http://erp.example.com/hooks', { requireHttps: true }),
    ).toThrow();
    expect(() =>
      validateWebhookUrl('https://localhost:3000/hook', { requireHttps: true }),
    ).toThrow();
    expect(() =>
      validateWebhookUrl('https://169.254.169.254/latest/meta-data', {
        requireHttps: true,
      }),
    ).toThrow();
    expect(() =>
      validateWebhookUrl('https://user:pass@erp.example.com/hook', {
        requireHttps: true,
      }),
    ).toThrow();
  });

  it('round-trips AES-256-GCM encrypted secrets and verifies HMAC signatures', () => {
    const { secret, prefix } = generateWebhookSecret();
    expect(secret.startsWith('whsec_')).toBe(true);
    expect(prefix).toBe(secret.slice(0, 14));

    const master = 'a-very-strong-master-secret-key-for-tests-123456';
    const ciphertext = encryptWebhookSecret(secret, master);
    expect(ciphertext).not.toContain(secret);
    expect(decryptWebhookSecret(ciphertext, master)).toBe(secret);

    const body = JSON.stringify({ event: 'po.created', total: 12000 });
    const signed = signWebhookPayload(body, secret, 1700000000);
    expect(signed.header).toMatch(/^t=1700000000,v1=[a-f0-9]{64}$/);
    expect(verifyWebhookSignature(body, signed.header, secret)).toBe(true);
    expect(verifyWebhookSignature(`${body} `, signed.header, secret)).toBe(
      false,
    );
  });
});
