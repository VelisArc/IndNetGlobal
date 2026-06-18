import {
  Injectable,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
} from '@nestjs/common';
import { Repository } from 'typeorm';
import { InjectRepository } from '@nestjs/typeorm';
import { Session } from '../entities/session.entity';
import { JwtUser } from '../types/auth.types';

@Injectable()
export class SessionGuard implements CanActivate {
  constructor(
    @InjectRepository(Session)
    private readonly sessionRepo: Repository<Session>,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const sessionId = request.headers['x-session-id'];
    const user = request.user as JwtUser;

    if (!sessionId || !user) {
      throw new ForbiddenException('Missing session context');
    }

    const session = await this.sessionRepo.findOne({
      where: { id: sessionId, is_active: true },
    });
    if (!session) {
      throw new ForbiddenException('Session expired or invalid');
    }
    if (session.expires_at && new Date(session.expires_at) < new Date()) {
      await this.sessionRepo.update(sessionId, { is_active: false });
      throw new ForbiddenException('Session expired or invalid');
    }
    if (session.user_id !== user.id) {
      throw new ForbiddenException('Session does not belong to this user');
    }

    return true;
  }
}
