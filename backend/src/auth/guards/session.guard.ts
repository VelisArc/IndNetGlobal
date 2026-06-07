import {
  Injectable,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
} from '@nestjs/common';
import { SessionService } from '../services/session.service';
import { JwtUser } from '../types/auth.types';

@Injectable()
export class SessionGuard implements CanActivate {
  constructor(private readonly sessionService: SessionService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const sessionId = request.headers['x-session-id'];
    const user = request.user as JwtUser;

    if (!sessionId || !user) {
      throw new ForbiddenException('Missing session context');
    }

    const isValid = await this.sessionService.validateSession(sessionId);
    if (!isValid) {
      throw new ForbiddenException('Session expired or invalid');
    }

    return true;
  }
}
