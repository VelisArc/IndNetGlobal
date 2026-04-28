import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { IamService } from '../../iam/iam.service.js';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly iamService: IamService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const authorization = request.headers.authorization as string | undefined;
    const token = authorization?.startsWith('Bearer ') ? authorization.slice(7) : authorization;

    if (!token) {
      throw new UnauthorizedException('Authentication required');
    }

    const user = await this.iamService.getUserFromToken(token);
    if (!user) {
      throw new UnauthorizedException('Invalid or expired token');
    }

    request.user = {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      organizationId: user.organization?.id,
      teamId: user.team?.id,
    };

    return true;
  }
}
