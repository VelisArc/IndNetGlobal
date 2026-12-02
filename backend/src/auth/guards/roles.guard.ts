import {
  Injectable,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ROLES_KEY } from '../decorators/roles.decorator';

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<string[]>(
      ROLES_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (!requiredRoles || requiredRoles.length === 0) {
      return true;
    }

    const request = context.switchToHttp().getRequest();
    const user = request.user;

    if (!user) {
      throw new ForbiddenException('Missing authenticated user context');
    }

    const canonicalRole = (role: string) =>
      role === 'super_admin'
        ? 'owner'
        : role === 'workspace_owner' || role === 'admin'
          ? 'org_admin'
          : role === 'system_admin'
            ? 'platform_admin'
            : role;
    const userRole = canonicalRole(String(user.role || ''));
    // The platform owner holds every workspace capability as well as every
    // platform one. Without this, the owner account is locked out of ordinary
    // workspace screens (teams, suppliers, analytics) because those list only
    // org-level roles.
    if (userRole === 'owner') {
      return true;
    }
    if (
      !requiredRoles.some(
        (requiredRole) => canonicalRole(requiredRole) === userRole,
      )
    ) {
      throw new ForbiddenException('Insufficient role permissions');
    }

    return true;
  }
}
