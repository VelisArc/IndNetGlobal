import {
  Injectable,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
} from '@nestjs/common';

@Injectable()
export class OrgScopeGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();
    const user = request.user;

    if (!user || !user.organization_id) {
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
