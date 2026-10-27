import { resolveIntegrationStatus } from './monitoring.util';

describe('resolveIntegrationStatus', () => {
  it('reports the API as healthy only when the request reaches it', () => {
    expect(
      resolveIntegrationStatus('backend', false, 'unavailable', false),
    ).toBe('healthy');
  });

  it('preserves database probe failures', () => {
    expect(
      resolveIntegrationStatus('database', true, 'unavailable', false),
    ).toBe('unavailable');
  });

  it('distinguishes enabled and disabled manual payment workflows from missing credentials', () => {
    expect(
      resolveIntegrationStatus('manual_payments', false, 'unknown', true),
    ).toBe('enabled');
    expect(
      resolveIntegrationStatus('manual_payments', false, 'unknown', false),
    ).toBe('disabled');
  });

  it('does not treat configured third-party credentials as a successful live probe', () => {
    expect(resolveIntegrationStatus('razorpay', true, 'unknown', false)).toBe(
      'configured',
    );
    expect(resolveIntegrationStatus('stripe', false, 'unknown', false)).toBe(
      'not_configured',
    );
  });
});
