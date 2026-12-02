/**
 * @deprecated This repository is no longer used. All auth data access is
 * handled directly by AuthService, SessionService, and TOTPService.
 * Marked for removal in a future cleanup pass.
 */
import {
  Injectable,
  UnauthorizedException,
  NotFoundException,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, LessThan } from 'typeorm';
import { JwtService } from '@nestjs/jwt';
import * as speakeasy from 'speakeasy';
import * as QRCode from 'qrcode';

import { appConfig } from '../../config/app.config';
import { hashPassword, verifyPassword } from '../../utils/hash.util';
import { Session } from '../entities/session.entity';
import { Invitation } from '../entities/invitation.entity';
import { EmailVerification } from '../entities/email-verification.entity';
import { PasswordReset } from '../entities/password-reset.entity';
import { validateEmail } from '../../utils/validation.util';

export interface AuthResult {
  user: {
    id: string;
    email: string;
    organization_id: string;
    role: string;
    first_name?: string;
    last_name?: string;
    phone?: string;
    requires2FA: boolean;
  };
  tokens: {
    access_token: string;
    refresh_token: string;
    expires_in: number;
    token_type: 'Bearer';
  };
  sessionId: string;
}

@Injectable()
export class AuthRepository {
  private readonly logger = new Logger(AuthRepository.name);

  constructor(
    @InjectRepository(Session)
    private readonly sessionRepo: Repository<Session>,
    @InjectRepository(Invitation)
    private readonly invitationRepo: Repository<Invitation>,
    @InjectRepository(EmailVerification)
    private readonly emailVerificationRepo: Repository<EmailVerification>,
    @InjectRepository(PasswordReset)
    private readonly passwordResetRepo: Repository<PasswordReset>,
  ) {}

  async createSession(data: {
    user_id: string;
    organization_id: string;
    token_hash: string;
    device_type?: string;
    device_info?: string;
    ip_address?: string;
    user_agent?: string;
    location?: string;
    expires_at: Date;
  }): Promise<Session> {
    const session = this.sessionRepo.create(data);
    return this.sessionRepo.save(session);
  }

  async findSessionByTokenHash(hash: string): Promise<Session | undefined> {
    return this.sessionRepo.findOne({
      where: { token_hash: hash, is_active: true },
    });
  }

  async findSessionById(id: string): Promise<Session | undefined> {
    return this.sessionRepo.findOne({ where: { id } });
  }

  async getUserSessions(userId: string): Promise<Session[]> {
    return this.sessionRepo.find({
      where: { user_id: userId, is_active: true },
      order: { created_at: 'DESC' },
    });
  }

  async revokeSession(id: string): Promise<void> {
    await this.sessionRepo.update(id, { is_active: false });
  }

  async revokeAllUserSessions(
    userId: string,
    exceptSessionId?: string,
  ): Promise<void> {
    const where: any = { user_id: userId, is_active: true };
    if (exceptSessionId) {
      where.id = exceptSessionId;
    }
    await this.sessionRepo.update(where, { is_active: false });
  }

  async revokeAllSessionsExcept(
    userId: string,
    sessionId: string,
  ): Promise<void> {
    await this.sessionRepo.update(
      { user_id: userId, id: sessionId, is_active: true },
      { is_active: false },
    );
  }

  async cleanupExpiredSessions(): Promise<number> {
    const result = await this.sessionRepo.delete({
      expires_at: LessThan(new Date()),
    });
    return result.affected || 0;
  }

  async createInvitation(data: {
    organization_id: string;
    invited_by_user_id: string;
    email: string;
    role: string;
    team_id?: string;
    token: string;
    expires_at: Date;
  }): Promise<Invitation> {
    const invite = this.invitationRepo.create(data);
    return this.invitationRepo.save(invite);
  }

  async findInvitationByToken(token: string): Promise<Invitation | undefined> {
    return this.invitationRepo.findOne({ where: { token, status: 'pending' } });
  }

  async findInvitationById(id: string): Promise<Invitation | undefined> {
    return this.invitationRepo.findOne({ where: { id } });
  }

  async updateInvitation(
    id: string,
    data: Partial<Invitation>,
  ): Promise<Invitation> {
    await this.invitationRepo.update(id, data);
    const updated = await this.invitationRepo.findOne({ where: { id } });
    return updated;
  }

  async deleteInvitation(id: string): Promise<void> {
    await this.invitationRepo.delete(id);
  }

  async findPendingInvitation(
    organizationId: string,
    email: string,
  ): Promise<Invitation | undefined> {
    return this.invitationRepo.findOne({
      where: { organization_id: organizationId, email, status: 'pending' },
    });
  }

  async createEmailVerification(data: {
    user_id: string;
    email: string;
    token: string;
    expires_at: Date;
  }): Promise<EmailVerification> {
    const entry = this.emailVerificationRepo.create(data);
    return this.emailVerificationRepo.save(entry);
  }

  async findEmailVerificationByToken(
    token: string,
  ): Promise<EmailVerification | undefined> {
    return this.emailVerificationRepo.findOne({
      where: { token, is_verified: false },
    });
  }

  async markEmailVerified(id: string, verified_at: Date): Promise<void> {
    await this.emailVerificationRepo.update(id, {
      is_verified: true,
      verified_at: verified_at,
    });
  }

  async deleteUserEmailVerifications(userId: string): Promise<void> {
    await this.emailVerificationRepo.delete({ user_id: userId });
  }

  async createPasswordReset(data: {
    user_id: string;
    token: string;
    expires_at: Date;
  }): Promise<PasswordReset> {
    const entry = this.passwordResetRepo.create(data);
    return this.passwordResetRepo.save(entry);
  }

  async findPasswordResetByToken(
    token: string,
  ): Promise<PasswordReset | undefined> {
    return this.passwordResetRepo.findOne({ where: { token, is_used: false } });
  }

  async markPasswordResetUsed(id: string, used_at: Date): Promise<void> {
    await this.passwordResetRepo.update(id, { is_used: true, used_at: used_at });
  }

  async deleteUserPasswordResets(userId: string): Promise<void> {
    await this.passwordResetRepo.delete({ user_id: userId });
  }
}
