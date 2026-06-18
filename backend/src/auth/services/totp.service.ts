import {
  Injectable,
  Logger,
  NotFoundException,
  UnauthorizedException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as speakeasy from 'speakeasy';
import * as QRCode from 'qrcode';

import { User } from '../../iam/entities/user.entity';
import { Session } from '../entities/session.entity';
import { EmailService } from './email.service';
import { CryptoService } from './crypto.service';

export interface TOTPConfig {
  secret: string;
  otpauthUrl: string;
  qrCode: string;
}

@Injectable()
export class TOTPService {
  private readonly logger = new Logger(TOTPService.name);
  private readonly pendingSecrets = new Map<
    string,
    { secret: string; otpauthUrl: string }
  >();

  constructor(
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(Session)
    private readonly sessionRepo: Repository<Session>,
    private readonly emailService: EmailService,
    private readonly cryptoService: CryptoService,
  ) {}

  async enableAndGetSecret(userId: string): Promise<TOTPConfig> {
    const user = await this.userRepo.findOne({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');
    if (user.totp_secret) throw new BadRequestException('2FA already enabled');

    const secret = speakeasy.generateSecret({
      name: `IndNetGlobal (${user.email})`,
      issuer: 'IndNetGlobal',
      length: 32,
    });

    this.pendingSecrets.set(userId, {
      secret: secret.base32,
      otpauthUrl: secret.otpauth_url,
    });

    const qrCode = await QRCode.toDataURL(secret.otpauth_url);

    return { secret: secret.base32, otpauthUrl: secret.otpauth_url, qrCode };
  }

  async verifyAndEnable(
    userId: string,
    token: string,
  ): Promise<{ verified: boolean }> {
    const pending = this.pendingSecrets.get(userId);
    let secret: string;

    if (pending) {
      secret = pending.secret;
    } else {
      const user = await this.userRepo
        .createQueryBuilder('user')
        .addSelect('user.totp_secret')
        .where('user.id = :id', { id: userId })
        .getOne();
      if (!user || !user.totp_secret)
        throw new BadRequestException('2FA not enabled');
      secret = user.totp_secret;
    }

    const verified = speakeasy.totp.verify({
      secret,
      encoding: 'base32',
      token,
      window: 2,
    });

    if (verified && pending) {
      const user = await this.userRepo.findOne({ where: { id: userId } });
      if (user) {
        user.totp_secret = pending.secret;
        user.totp_enabled_at = new Date();
        await this.userRepo.save(user);
      }
      this.pendingSecrets.delete(userId);
    }

    return { verified };
  }

  async disable(userId: string): Promise<void> {
    const user = await this.userRepo.findOne({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');

    user.totp_secret = undefined;
    user.totp_enabled_at = undefined;
    await this.userRepo.save(user);
    this.logger.log(`2FA disabled for user ${userId}`);
  }

  async verifySetupCode(userId: string, code: string): Promise<boolean> {
    const user = await this.userRepo.findOne({ where: { id: userId } });
    if (!user || !user.totp_secret) return false;

    return speakeasy.totp.verify({
      secret: user.totp_secret,
      encoding: 'base32',
      token: code,
      window: 2,
    });
  }
}
