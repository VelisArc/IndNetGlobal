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
