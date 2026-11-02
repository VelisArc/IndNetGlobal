import { ApiKeyService } from './api-key.service';

/**
 * Platform administration and workspace operations are deliberately separate
 * namespaces. A workspace owner holds every workspace scope but must never be
 * able to reach the verification queue (or any other platform scope) with a
 * workspace key, and vice versa.
 */
describe('ApiKeyService scope separation', () => {
  it('grants the platform verification scopes to platform owners', () => {
    expect(
      ApiKeyService.roleCanUseScope('platform', 'owner', 'verifications:read'),
    ).toBe(true);
    expect(
      ApiKeyService.roleCanUseScope('platform', 'owner', 'verifications:write'),
    ).toBe(true);
  });

  it('never grants platform scopes to a workspace key', () => {
    expect(
      ApiKeyService.roleCanUseScope('workspace', 'owner', 'verifications:read'),
    ).toBe(false);
    expect(
      ApiKeyService.roleCanUseScope('workspace', 'owner', 'organizations:read'),
    ).toBe(false);
  });

  it('still grants workspace scopes to workspace owners', () => {
    expect(
      ApiKeyService.roleCanUseScope('workspace', 'owner', 'products:read'),
    ).toBe(true);
    expect(
      ApiKeyService.roleCanUseScope('workspace', 'viewer', 'products:write'),
    ).toBe(false);
  });
});
