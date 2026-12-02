import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PERMISSIONS_KEY } from '../../guards/permissions.decorator';

const REPORTING_ROLE_GRANTS: Record<string, ReadonlySet<string>> = {
  workspace_owner: new Set(['reporting:read', 'reporting:write', 'reporting:execute']),
  owner: new Set(['reporting:read', 'reporting:write', 'reporting:execute']),
  super_admin: new Set(['reporting:read', 'reporting:write', 'reporting:execute']),
  org_admin: new Set(['reporting:read', 'reporting:write', 'reporting:execute']),
  procurement_manager: new Set(['reporting:read', 'reporting:write', 'reporting:execute']),
  approver: new Set(['reporting:read', 'reporting:execute']),
  product_designer: new Set(['reporting:read', 'reporting:execute']),
  finance_viewer: new Set(['reporting:read', 'reporting:execute']),
  viewer: new Set(['reporting:read', 'reporting:execute']),
};

/** Enforces the reporting permission metadata while honoring JWT and API-key grants. */
@Injectable()
export class ReportingPermissionsGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const required = this.reflector.getAllAndOverride<string[]>(PERMISSIONS_KEY, [
      context.getHandler(),
      context.getClass(),
    ]) || [];
    if (required.length === 0) return true;

    const request = context.switchToHttp().getRequest();
    const user = request.user;
    if (!user) throw new ForbiddenException('Missing authenticated user context');

    const role = user.role === 'workspace_owner' ? 'org_admin' : String(user.role || '');
    const roleGrants = REPORTING_ROLE_GRANTS[role] || new Set<string>();
    const claims = new Set<string>([
      ...(Array.isArray(user.permissions) ? user.permissions : []),
      ...(Array.isArray(request.apiKeyContext?.scopes) ? request.apiKeyContext.scopes : []),
    ]);

    const granted = required.every((permission) => {
      if (roleGrants.has(permission) || claims.has(permission)) return true;
      const analyticsEquivalent = permission.replace(/^reporting:/, 'analytics:');
      if (claims.has(analyticsEquivalent)) return true;
      if (permission === 'reporting:read' || permission === 'reporting:execute') {
        return claims.has('analytics:write');
      }
      return false;
    });
    if (!granted) throw new ForbiddenException('Insufficient reporting permissions');
    return true;
  }
}
