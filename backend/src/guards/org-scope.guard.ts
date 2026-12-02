import {
  Injectable,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { IS_PUBLIC_KEY } from '../auth/decorators/public.decorator';

@Injectable()
export class OrgScopeGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    // @Public routes (e.g. tokenised e-signature links) must bypass tenant
    // scoping as well as JWT auth. Without this the class-level guard stack
    // made publicly reachable endpoints unusable.
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest();
    const user = request.user;

    if (!user) {
      throw new ForbiddenException('Missing organization context');
    }

    // Platform owners operate across tenants and legacy super-admin accounts
    // retain that access while their stored role is upgraded.
    if (user.role === 'owner' || user.role === 'super_admin') return true;

    if (!user.organization_id) {
      throw new ForbiddenException('Missing organization context');
    }

    const orgIdFromHeader = request.headers['x-org-id'];

    if (orgIdFromHeader && orgIdFromHeader !== user.organization_id) {
      throw new ForbiddenException(
        'Organization mismatch: x-org-id does not match JWT organization',
      );
    }

    return true;
  }
}

export { OrgScopeGuard as OrganizationScopeGuard };
