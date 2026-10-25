import {
  getClientIp,
  normalizeClientAddress,
} from './request-client.util';

describe('request client utilities', () => {
  const originalTrust = process.env.TRUST_PROXY_HEADERS;

  afterEach(() => {
    if (originalTrust === undefined) {
      delete process.env.TRUST_PROXY_HEADERS;
    } else {
      process.env.TRUST_PROXY_HEADERS = originalTrust;
    }
  });

  it('ignores spoofable proxy headers by default', () => {
    delete process.env.TRUST_PROXY_HEADERS;
    expect(
      getClientIp({
        headers: {
          'cf-connecting-ip': '203.0.113.40',
          'x-forwarded-for': '203.0.113.40, 198.51.100.10',
        },
        ip: '198.51.100.10',
      }),
    ).toBe('198.51.100.10');
  });

  it('prefers Cloudflare client IP when proxy headers are trusted', () => {
    process.env.TRUST_PROXY_HEADERS = 'true';
    expect(
      getClientIp({
        headers: {
          'cf-connecting-ip': '203.0.113.40',
          'x-forwarded-for': '203.0.113.40, 198.51.100.10',
        },
        ip: '198.51.100.10',
      }),
    ).toBe('203.0.113.40');
  });

  it('falls back to the first forwarded address when trusted', () => {
    process.env.TRUST_PROXY_HEADERS = 'true';
    expect(
      getClientIp({
        headers: {
          'x-forwarded-for': '203.0.113.50, 198.51.100.10',
        },
        ip: '198.51.100.10',
      }),
    ).toBe('203.0.113.50');
  });

  it('normalizes IPv4-mapped IPv6 and port suffixes', () => {
    expect(normalizeClientAddress('::ffff:203.0.113.60')).toBe('203.0.113.60');
    expect(normalizeClientAddress('203.0.113.70:54420')).toBe('203.0.113.70');
  });
});
