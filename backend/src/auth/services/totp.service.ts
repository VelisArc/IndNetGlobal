import {
  Injectable,
  Logger,
  NotFoundException,
  UnauthorizedException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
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

  constructor(
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(Session)
    private readonly sessionRepo: Repository<Session>,
    private readonly emailService: EmailService,
    private readonly cryptoService: CryptoService,
  ) {}

  /**
   * Start enrolling a user in TOTP. The secret is stored as *pending* and is
   * deliberately not honoured by login until verifyAndEnable() succeeds.
   * Persisting the pending secret (instead of an in-memory map) means an
   * enrollment survives restarts and works across multiple API instances.
   */
  async enableAndGetSecret(userId: string): Promise<TOTPConfig> {
    const user = await this.userRepo
      .createQueryBuilder('user')
      .addSelect(['user.totp_secret', 'user.totp_pending_secret'])
      .where('user.id = :id', { id: userId })
      .getOne();
    if (!user) throw new NotFoundException('User not found');
    if (user.totp_secret) throw new BadRequestException('2FA already enabled');

    const secret = speakeasy.generateSecret({
      name: `IndNetGlobal (${user.email})`,
      issuer: 'IndNetGlobal',
      length: 32,
    });

    const started = await this.userRepo.update(
      { id: userId, totp_secret: IsNull() },
      {
        totp_pending_secret: secret.base32,
      },
    );
    if (started.affected !== 1) throw new ConflictException('2FA settings changed. Please retry.');

    const qrCode = await QRCode.toDataURL(secret.otpauth_url);

    return { secret: secret.base32, otpauthUrl: secret.otpauth_url, qrCode };
  }

  async verifyAndEnable(
    userId: string,
    token: string,
  ): Promise<{ verified: boolean }> {
    const user = await this.userRepo
      .createQueryBuilder('user')
      .addSelect(['user.totp_secret', 'user.totp_pending_secret'])
      .where('user.id = :id', { id: userId })
      .getOne();
    if (!user) throw new NotFoundException('User not found');

    // Prefer a pending enrollment secret. Fall back to an already-enabled
    // secret so this endpoint also works as a "verify current code" check.
    const secret = user.totp_pending_secret || user.totp_secret;
    if (!secret) {
      throw new BadRequestException('Start 2FA setup before verifying a code');
    }

    const verified = speakeasy.totp.verify({
      secret,
      encoding: 'base32',
      token,
      window: 2,
    });

    if (verified && user.totp_pending_secret) {
      const enabled = await this.userRepo.update(
        { id: userId, totp_secret: IsNull(), totp_pending_secret: user.totp_pending_secret },
        {
          totp_secret: user.totp_pending_secret,
          totp_enabled_at: new Date(),
          totp_pending_secret: null,
        },
      );
      if (enabled.affected !== 1) throw new ConflictException('2FA setup changed. Please retry.');
      this.logger.log(`2FA enabled for user ${userId}`);
    }

    return { verified };
  }

  async getStatus(
    userId: string,
  ): Promise<{ enabled: boolean; enabled_at: Date | null; pending: boolean }> {
    const user = await this.userRepo
      .createQueryBuilder('user')
      .addSelect(['user.totp_secret', 'user.totp_pending_secret'])
      .where('user.id = :id', { id: userId })
      .getOne();
    if (!user) throw new NotFoundException('User not found');

    return {
      enabled: !!user.totp_secret,
      enabled_at: user.totp_enabled_at || null,
      pending: !user.totp_secret && !!user.totp_pending_secret,
    };
  }

  async disable(userId: string, code?: string): Promise<void> {
    const user = await this.userRepo
      .createQueryBuilder('user')
      .addSelect(['user.totp_secret', 'user.totp_pending_secret'])
      .where('user.id = :id', { id: userId })
      .getOne();
    if (!user) throw new NotFoundException('User not found');

    if (!user.totp_secret && !user.totp_pending_secret) {
      throw new BadRequestException('2FA is not enabled');
    }

    // A pending (never confirmed) enrollment can be cancelled without a code.
    if (user.totp_secret) {
      if (!code) {
        throw new BadRequestException(
          'A valid 2FA code is required to disable 2FA',
        );
      }

      const verified = speakeasy.totp.verify({
        secret: user.totp_secret,
        encoding: 'base32',
        token: code,
        window: 2,
      });
      if (!verified) {
        throw new UnauthorizedException('Invalid 2FA code');
      }
    }

    // `totp_secret` is select:false, so assigning null on a partially-loaded
    // entity would be skipped by TypeORM. Use an explicit update instead.
    const disabled = await this.userRepo.update(
      user.totp_secret
        ? { id: userId, totp_secret: user.totp_secret }
        : { id: userId, totp_secret: IsNull(), totp_pending_secret: user.totp_pending_secret },
      {
        totp_secret: null,
        totp_enabled_at: null,
        totp_pending_secret: null,
      },
    );
    if (disabled.affected !== 1) throw new ConflictException('2FA settings changed. Please retry.');
    this.logger.log(`2FA disabled for user ${userId}`);
  }

  async verifySetupCode(userId: string, code: string): Promise<boolean> {
    const user = await this.userRepo
      .createQueryBuilder('user')
      .addSelect(['user.totp_secret', 'user.totp_pending_secret'])
      .where('user.id = :id', { id: userId })
      .getOne();
    const secret = user?.totp_pending_secret || user?.totp_secret;
    if (!secret) return false;

    return speakeasy.totp.verify({
      secret,
      encoding: 'base32',
      token: code,
      window: 2,
    });
  }
}
