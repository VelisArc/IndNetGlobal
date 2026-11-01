import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from '../../iam/entities/user.entity';

/**
 * Buying and sending a request need a reachable buyer. The account itself is
 * created with only a name, email and password, so the contact block is
 * collected lazily at the first commercial action instead of during sign-up.
 */
@Injectable()
export class ProfileCompleteGuard implements CanActivate {
  constructor(
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const userId = request.user?.id;
    if (!userId) return true;

    const user = await this.userRepo.findOne({
      where: { id: userId },
      select: ['id', 'phone', 'address_line', 'city', 'country'],
    });
    if (!user) return true;

    const missing: string[] = [];
    if (!String(user.phone || '').trim()) missing.push('phone number');
    if (!String(user.address_line || '').trim()) missing.push('street address');
    if (!String(user.city || '').trim()) missing.push('city');
    if (!String(user.country || '').trim()) missing.push('country');

    if (missing.length) {
      throw new ForbiddenException({
        statusCode: 403,
        error: 'Forbidden',
        code: 'PROFILE_REQUIRED',
        message:
          'Complete your profile with a phone number and delivery address before buying a product or sending a request.',
        missing,
      });
    }
    return true;
  }
}
