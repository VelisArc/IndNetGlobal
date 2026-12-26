import { JwtAuthGuard } from './jwt-auth.guard';

describe('workspace API key scope routing', () => {
  const guard = Object.create(JwtAuthGuard.prototype) as any;
  const scope = (path: string, method = 'GET') =>
    guard.requiredApiScope(`/api/v1/private/${path}`, method, 'workspace');

  it('uses the module scope for search inside chat and the assistant', () => {
    expect(scope('chat/search/messages')).toBe('chat:read');
    expect(scope('assistant/search')).toBe('assistant:read');
    expect(scope('search/suppliers')).toBe('suppliers:read');
    expect(scope('search/products')).toBe('products:read');
  });

  it('does not grant assistant writes through a read-only scope', () => {
    expect(scope('assistant/search', 'POST')).toBeNull();
  });

  it('limits integration keys to event consumption and keeps management session-only', () => {
    expect(scope('integrations/events/claim', 'POST')).toBe('integrations:write');
    expect(scope('integrations/events/settle', 'POST')).toBe('integrations:write');
    expect(scope('integrations/subscriptions')).toBeNull();
    expect(scope('integrations/subscriptions', 'POST')).toBeNull();
    expect(scope('integrations/events/claim')).toBeNull();
  });

  it('keeps analytics, payment and shipment scopes from being shadowed', () => {
    expect(scope('analytics/suppliers/performance')).toBe('analytics:read');
    expect(scope('analytics/inventory')).toBe('analytics:read');
    expect(scope('analytics/top-suppliers')).toBe('analytics:read');
    expect(scope('shipments/id/expedite-quote')).toBe('shipments:read');
    expect(scope('payment/gateway/fees')).toBe('payments:read');
    expect(scope('audit/checkpoints', 'POST')).toBe('audit:write');
    expect(scope('search/synonyms')).toBe('products:read');
    expect(guard.requiredApiScope('/api/v1/orgs/org-id/review', 'POST', 'workspace')).toBe('suppliers:write');
  });

  it('blocks workspace keys from platform payment gateway endpoints', () => {
    for (const [path, method] of [
      ['payment/gateway/providers', 'GET'],
      ['payment/gateway/orders', 'POST'],
      ['payment/gateway/orders/order_123', 'GET'],
      ['payment/gateway/orders/order_123/capture', 'POST'],
      ['payment/gateway/orders/order_123/cancel', 'POST'],
      ['payment/gateway/refunds', 'POST'],
      ['payment/gateway/orders/order_123/refunds', 'GET'],
      ['payment/gateway/orders/order_123/refunds/ref_1/reconcile', 'POST'],
      ['payment/gateway/refund-reviews', 'GET'],
    ]) {
      expect(scope(path, method)).toBeNull();
      expect(guard.isStrictPlatformOnlyPath(`/api/v1/private/${path}`)).toBe(true);
    }
    expect(guard.isStrictPlatformOnlyPath('/api/v1/private/search/synonyms')).toBe(false);
    expect(guard.isPlatformOnlyPath('/api/v1/private/search/synonyms')).toBe(true);
  });
});

describe('platform API key scope routing', () => {
  const guard = Object.create(JwtAuthGuard.prototype) as any;
  const scope = (path: string, method = 'GET', keyScope = 'platform') =>
    guard.requiredApiScope('/api/v1/' + path, method, keyScope);

  it('routes owner coverage and action center to their platform scopes', () => {
    expect(scope('private/admin/capabilities')).toBe('configuration:read');
    expect(scope('private/admin/action-center')).toBe('analytics:read');
    expect(scope('private/admin/capabilities', 'GET', 'workspace')).toBeNull();
  });

  it('requires platform payment scopes for gateway endpoints', () => {
    expect(scope('private/payment/gateway/providers')).toBe('payments:read');
    expect(scope('private/payment/gateway/orders', 'POST')).toBe('payments:write');
    expect(scope('private/payment/gateway/orders/order_123')).toBe('payments:read');
    expect(scope('private/payment/gateway/orders/order_123/capture', 'POST')).toBe('payments:write');
    expect(scope('private/payment/gateway/orders/order_123/cancel', 'POST')).toBe('payments:write');
    expect(scope('private/payment/gateway/refunds', 'POST')).toBe('payments:write');
    expect(scope('private/payment/gateway/orders/order_123/refunds')).toBe('payments:read');
    const path = 'private/payment/gateway/refund-reviews';
    expect(scope(path)).toBe('payments:read');
    expect(scope(path + '/id/review', 'POST')).toBe('payments:write');
    expect(scope(path, 'GET', 'workspace')).toBeNull();
    expect(guard.isPlatformOnlyPath('/api/v1/' + path)).toBe(true);
  });

  it('routes domain scopes and requires a session for key management', () => {
    expect(scope('private/admin/disputes')).toBe('disputes:read');
    expect(scope('private/admin/disputes/id', 'PATCH')).toBe('disputes:write');
    expect(scope('geo/entities', 'POST')).toBe('geo:write');
    expect(scope('admin/trials/expire', 'POST')).toBe('billing:write');
    expect(scope('private/admin/api-keys', 'POST')).toBeNull();
  });
});
