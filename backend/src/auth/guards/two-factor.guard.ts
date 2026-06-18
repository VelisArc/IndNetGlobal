import {
  Injectable,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from '../../iam/entities/user.entity';

const TWO_FA_KEY = 'require_2fa';

@Injectable()
export class TwoFactorGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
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

    const dbUser = await this.userRepo.findOne({
      where: { id: user.id },
      select: ['id', 'totp_secret', 'totp_enabled_at'],
    });

    if (!dbUser || !dbUser.totp_secret || !dbUser.totp_enabled_at) {
      throw new ForbiddenException('2FA verification required');
    }

    return true;
  }
}
