import {
  Injectable,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Inject,
  UnauthorizedException,
  Logger,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from '../../iam/entities/user.entity';

@Injectable()
export class LockoutGuard implements CanActivate {
  private readonly logger = new Logger(LockoutGuard.name);

  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const user = request.user as User;

    if (!user) {
      throw new UnauthorizedException('Missing user context');
    }

    const dbUser = await this.userRepository.findOne({
      where: { id: user.id },
      select: ['locked_until', 'failed_login_attempts'],
    });

    if (!dbUser) {
      throw new UnauthorizedException('User not found');
    }

    if (dbUser.locked_until) {
      const lockedUntil = new Date(dbUser.locked_until);
      if (lockedUntil > new Date()) {
        const minutesLeft = Math.ceil(
          (lockedUntil.getTime() - Date.now()) / 60000,
        );
        this.logger.warn(
          `Account locked: ${user.email}, ${minutesLeft} minutes remaining`,
        );
        throw new ForbiddenException(
          `Account temporarily locked. Try again in ${minutesLeft} minutes`,
        );
      }
    }

    return true;
  }
}
