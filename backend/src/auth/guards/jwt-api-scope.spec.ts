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

  it('requires platform payment scopes for gateway refund reviews', () => {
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
