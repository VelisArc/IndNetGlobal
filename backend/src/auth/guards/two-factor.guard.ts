import {
  Injectable,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';

const TWO_FA_KEY = 'require_2fa';

@Injectable()
export class TwoFactorGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const require2FA = this.reflector.getAllAndOverride<boolean>(TWO_FA_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (!require2FA) {
      return true;
    }

    const request = context.switchToHttp().getRequest();
    const user = request.user;

    if (!user) {
      throw new ForbiddenException('Missing user context');
    }

    if (!user.mfa_verified) {
      throw new ForbiddenException('2FA verification required');
    }

    return true;
  }
}
