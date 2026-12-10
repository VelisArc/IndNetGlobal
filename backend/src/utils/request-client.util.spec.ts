import { getClientIp, normalizeClientAddress } from './request-client.util';

describe('request client utilities', () => {
  it('uses the address resolved by the HTTP adapter', () => {
    const request = {
      headers: { 'x-forwarded-for': '198.51.100.10' },
      ip: '203.0.113.40',
      socket: { remoteAddress: '127.0.0.1' },
    };
    expect(getClientIp(request)).toBe('203.0.113.40');
  });

  it('uses the transport address when the adapter supplies no usable IP', () => {
    expect(getClientIp({ ip: 'unavailable', socket: { remoteAddress: '::1' } })).toBe('::1');
    expect(getClientIp({})).toBe('unknown-client');
  });

  it('normalizes mapped addresses, port suffixes and IPv6 notation', () => {
    expect(normalizeClientAddress('::ffff:203.0.113.60')).toBe('203.0.113.60');
    expect(normalizeClientAddress('203.0.113.70:54420')).toBe('203.0.113.70');
    expect(normalizeClientAddress('[2001:0db8:0:0::1]:443')).toBe('2001:db8::1');
    expect(normalizeClientAddress('999.0.0.1')).toBeUndefined();
  });
});
