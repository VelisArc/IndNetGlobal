import {
  Injectable,
  UnauthorizedException,
  BadRequestException,
  NotFoundException,
  ConflictException,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, MoreThan, LessThan } from 'typeorm';
import { JwtService } from '@nestjs/jwt';
import { v4 as uuidv4 } from 'uuid';
import * as crypto from 'crypto';
import * as speakeasy from 'speakeasy';

import { appConfig } from '../../config/app.config';
import {
  hashPassword,
  verifyPassword,
  generateToken,
  generateOTP,
} from '../../utils/hash.util';
import { JwtUtil, JwtPayload, JwtTokenPair } from '../../utils/jwt.util';
import { PlatformFlagsService } from '../../platform-flags/platform-flags.service';
import { User } from '../../iam/entities/user.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { Session } from '../entities/session.entity';
import { Invitation } from '../entities/invitation.entity';
import { EmailVerification } from '../entities/email-verification.entity';
import { PasswordReset } from '../entities/password-reset.entity';
import { validateEmail, validatePhone } from '../../utils/validation.util';
import { EmailService } from './email.service';
import { BackupCodeEntity, RecentLoginAttemptEntity } from '../entities/security.entity';
import { AuditLog } from '../../audit/entities/audit-log.entity';
import {
  isPlatformStaffRole,
  PLATFORM_ORGANIZATION_ID,
} from '../../admin/platform-team.constants';
import { EntitlementsService } from '../../entitlements/entitlements.service';

/**
 * Email-sending guard rails. Every outbound transactional mail is tied to an
 * address; without a cooldown an attacker can use registration, resend and
 * forgot-password as an email bomb aimed at a victim's inbox.
 */
const EMAIL_SEND_COOLDOWN_MS = 60 * 1000;
const EMAIL_SEND_HOURLY_LIMIT = 5;

export interface AuthResult {
  user: {
    id: string;
    email: string;
    organization_id: string;
    role: string;
    first_name?: string;
    last_name?: string;
    phone?: string;
    country_code?: string;
    address_line?: string;
    city?: string;
    country?: string;
    email_verified?: boolean;
    requires2FA: boolean;
  };
  tokens: JwtTokenPair;
  sessionId: string;
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    @InjectRepository(Organization)
    private readonly organizationRepository: Repository<Organization>,
    @InjectRepository(Session)
    private readonly sessionRepository: Repository<Session>,
    @InjectRepository(Invitation)
    private readonly invitationRepository: Repository<Invitation>,
    @InjectRepository(EmailVerification)
    private readonly emailVerificationRepository: Repository<EmailVerification>,
    @InjectRepository(PasswordReset)
    private readonly passwordResetRepository: Repository<PasswordReset>,
    @InjectRepository(BackupCodeEntity)
    private readonly backupCodeRepository: Repository<BackupCodeEntity>,
    @InjectRepository(AuditLog)
    private readonly auditLogRepository: Repository<AuditLog>,
    @InjectRepository(RecentLoginAttemptEntity)
    private readonly loginAttemptRepository: Repository<RecentLoginAttemptEntity>,
    private readonly jwtUtil: JwtUtil,
    private readonly emailService: EmailService,
    private readonly platformFlags: PlatformFlagsService,
    private readonly entitlements: EntitlementsService,
  ) {}

  // ------------------------------------------------------
  // Registration
  // ------------------------------------------------------

  async register(dto: {
    email: string;
    password: string;
    first_name: string;
    last_name: string;
    organization_name?: string;
    organization_type?: string;
    organization_email?: string;
    phone?: string;
    country_code?: string;
    address_line_1?: string;
    city?: string;
    country?: string;
    invitation_token?: string;
  }): Promise<AuthResult> {
    // Check existing user
    const existingUser = await this.userRepository.findOne({
      where: { email: dto.email.toLowerCase() },
    });
    if (existingUser) {
      throw new ConflictException('Email already registered');
    }

    let organization: Organization;
    // Public self-service registration always creates an organisation admin.
    // Roles can only be assigned by consuming a valid invitation.
    let role = 'workspace_owner';
    let acceptedInvitation: Invitation | null = null;

    // Handle invitation
    if (dto.invitation_token) {
      const invitation = await this.invitationRepository.findOne({
        where: { token: dto.invitation_token, status: 'pending' },
      });

      if (!invitation) {
        throw new BadRequestException('Invalid or expired invitation');
      }

      if (new Date() > new Date(invitation.expires_at)) {
        throw new BadRequestException('Invitation has expired');
      }

      if (invitation.email.toLowerCase() !== dto.email.toLowerCase()) {
        throw new BadRequestException('Email does not match invitation');
      }

      organization = await this.organizationRepository.findOne({
        where: { id: invitation.organization_id },
      });

      if (!organization) {
        throw new NotFoundException('Organization not found');
      }

      role = this.normalizeInvitationRole(invitation);
      // Consume the invitation only after the user row has been created, so a
      // failed registration does not permanently burn a valid invite.
      acceptedInvitation = invitation;
    } else {
      if (dto.organization_name && dto.organization_name.trim()) {
        // Full company registration: user provided org name
        organization = this.organizationRepository.create({
          name: dto.organization_name,
          type: dto.organization_type || 'Buyer',
          email: dto.organization_email || dto.email,
          phone: dto.phone,
          status: 'draft',
          verification_status: 'unverified',
        });
        await this.organizationRepository.save(organization);

        // Create company profile. Placeholders are translated for SQLite
        // because positional `$n` syntax is Postgres-only.
        const profileId = uuidv4();
        await this.runRawQuery(
          `INSERT INTO company_profiles (id, org_id, company_name, status) VALUES ($1, $2, $3, 'draft')`,
          [profileId, organization.id, dto.organization_name],
        ).catch((err) => {
          this.logger.error(`Failed to create company profile: ${err.message}`);
        });
      } else {
        // Personal user account: no company yet
        // User will create company later via Ecosystem Profile > Business Identity
        organization = this.organizationRepository.create({
          name: `${dto.first_name} ${dto.last_name} (Personal)`,
          type: 'personal',
          email: dto.email,
          phone: dto.phone || null,
          address: this.cleanContactField(dto.address_line_1, 255),
          city: this.cleanContactField(dto.city, 100),
          country: this.cleanContactField(dto.country, 100),
          status: 'personal',
          verification_status: 'unverified',
        });
        await this.organizationRepository.save(organization);
      }
    }

    // Create user
    const passwordHash = await hashPassword(dto.password);
    const user = this.userRepository.create({
      email: dto.email.toLowerCase(),
      password_hash: passwordHash,
      organization_id: organization.id,
      first_name: dto.first_name,
      last_name: dto.last_name,
      phone: this.cleanContactField(dto.phone, 30),
      country_code: this.cleanContactField(dto.country_code, 10),
      address_line: this.cleanContactField(dto.address_line_1, 255),
      city: this.cleanContactField(dto.city, 100),
      country: this.cleanContactField(dto.country, 100),
      role,
      email_verified: false,
      phone_verified: false,
      status: 'active',
      last_login_at: new Date(),
    });
    const savedUser = await this.userRepository.save(user);

    if (acceptedInvitation) {
      acceptedInvitation.status = 'accepted';
      acceptedInvitation.accepted_at = new Date();
      await this.invitationRepository.save(acceptedInvitation);
    }

    // Create session and tokens
    const sessionId = uuidv4();
    const tokenPair = this.jwtUtil.generateTokenPair({
      sub: savedUser.id,
      email: savedUser.email,
      organization_id: savedUser.organization_id,
      role: savedUser.role,
      session_id: sessionId,
    });

    await this.persistSession(savedUser, sessionId, tokenPair.access_token);

    // Always send the verification mail so the account starts with a verified
    // contact path. The sign-in gate stays behind the platform flag, but the
    // email itself is no longer conditional: a fresh account should be able to
    // prove ownership immediately. Best-effort: registration must not fail
    // because the mail provider is down.
    if (!acceptedInvitation) {
      void this.sendEmailVerification(savedUser).catch((err) => {
        this.logger.warn(
          `Failed to send verification email: ${err?.message || err}`,
        );
      });
    }

    return {
      user: {
        id: savedUser.id,
        email: savedUser.email,
        organization_id: savedUser.organization_id,
        role: savedUser.role,
        first_name: savedUser.first_name || undefined,
        last_name: savedUser.last_name || undefined,
        phone: savedUser.phone || undefined,
        country_code: savedUser.country_code || undefined,
        address_line: savedUser.address_line || undefined,
        city: savedUser.city || undefined,
        country: savedUser.country || undefined,
        email_verified: !!savedUser.email_verified,
        requires2FA: !!savedUser.totp_secret,
      },
      tokens: tokenPair,
      sessionId,
    };
  }

  // ------------------------------------------------------
  // Login
  // ------------------------------------------------------

  async login(
    email: string,
    password: string,
    mfaToken?: string,
    options: {
      rememberMe?: boolean;
      ipAddress?: string;
      userAgent?: string;
    } = {},
  ): Promise<AuthResult> {
    const user = await this.userRepository
      .createQueryBuilder('user')
      .addSelect('user.password_hash')
      .addSelect('user.totp_secret')
      .leftJoinAndSelect('user.organization', 'organization')
      .where('user.email = :email', { email: email.toLowerCase() })
      .getOne();

    if (!user) {
      throw new UnauthorizedException('Invalid credentials');
    }

    if (user.status === 'suspended') {
      throw new UnauthorizedException('Account suspended');
    }

    if (user.status === 'deactivated') {
      throw new UnauthorizedException('Account deactivated');
    }

    // Optional policy flag: when enabled, unverified accounts cannot sign in.
    if (
      !user.email_verified &&
      (await this.platformFlags.isEnabled('require_email_verification'))
    ) {
      throw new UnauthorizedException(
        'Please verify your email address before signing in.',
      );
    }

    // A suspended/deactivated tenant must not keep minting sessions even if
    // an individual user row is still active.
    if (
      user.organization &&
      ['suspended', 'deactivated', 'disabled'].includes(
        user.organization.status,
      )
    ) {
      throw new UnauthorizedException('Organization is not active');
    }

    // Check lockout
    if (user.locked_until) {
      const lockedUntil = new Date(user.locked_until);
      if (lockedUntil > new Date()) {
        const minutesLeft = Math.ceil(
          (lockedUntil.getTime() - Date.now()) / 60000,
        );
        throw new UnauthorizedException(
          `Account locked. Try again in ${minutesLeft} minutes`,
        );
      }
    }

    if (!(await verifyPassword(password, user.password_hash))) {
      // Increment failed attempts
      user.failed_login_attempts = (user.failed_login_attempts || 0) + 1;
      if (user.failed_login_attempts >= appConfig.maxLoginAttempts) {
        user.locked_until = new Date(
          Date.now() + appConfig.lockoutDurationMinutes * 60 * 1000,
        );
        this.logger.warn(
          `Account locked due to too many failed attempts: ${user.email}`,
        );
      }
      await this.userRepository.save(user);
      await this.logAuthEvent(user, 'auth.login_failed', options);
      throw new UnauthorizedException('Invalid credentials');
    }

    // Verify 2FA. Failed TOTP attempts count towards the same lockout as
    // wrong passwords, otherwise a stolen password could brute-force TOTP.
    if (user.totp_secret) {
      if (!mfaToken) {
        return { requires2FA: true } as any;
      }

      const totpVerified = speakeasy.totp.verify({
        secret: user.totp_secret,
        encoding: 'base32',
        token: mfaToken,
        window: 2,
      });
      // A lost authenticator must not lock the account out permanently:
      // one-time backup codes are accepted as the second factor too.
      const verified =
        totpVerified || (await this.consumeBackupCode(user.id, mfaToken));

      if (!verified) {
        user.failed_login_attempts = (user.failed_login_attempts || 0) + 1;
        if (user.failed_login_attempts >= appConfig.maxLoginAttempts) {
          user.locked_until = new Date(
            Date.now() + appConfig.lockoutDurationMinutes * 60 * 1000,
          );
          this.logger.warn(
            `Account locked due to repeated 2FA failures: ${user.email}`,
          );
        }
        await this.userRepository.save(user);
        throw new UnauthorizedException('Invalid 2FA code');
      }
    }

    // Reset failed attempts only after every authentication factor succeeded.
    user.failed_login_attempts = 0;
    user.locked_until = null;
    user.last_login_at = new Date();
    if (options.ipAddress) user.last_login_ip = options.ipAddress;
    const savedUser = await this.userRepository.save(user);

    // Create new session. "Remember me" extends the refresh/session lifetime
    // without changing the short-lived access token.
    const sessionId = uuidv4();
    const refreshExpiresIn = options.rememberMe
      ? process.env.JWT_REMEMBER_EXPIRES_IN || '30d'
      : appConfig.jwtRefreshExpiresIn;
    const tokenPair = this.jwtUtil.generateTokenPair(
      {
        sub: savedUser.id,
        email: savedUser.email,
        organization_id: savedUser.organization_id,
        role: savedUser.role,
        session_id: sessionId,
      },
      { session_id: sessionId, refresh_expires_in: refreshExpiresIn },
    );

    await this.persistSession(
      savedUser,
      sessionId,
      tokenPair.access_token,
      {
        ipAddress: options.ipAddress,
        userAgent: options.userAgent,
      },
      refreshExpiresIn,
    );

    await this.logAuthEvent(savedUser, 'auth.login', options);

    return {
      user: {
        id: savedUser.id,
        email: savedUser.email,
        organization_id: savedUser.organization_id,
        role: savedUser.role,
        first_name: savedUser.first_name || undefined,
        last_name: savedUser.last_name || undefined,
        phone: savedUser.phone || undefined,
        country_code: savedUser.country_code || undefined,
        address_line: savedUser.address_line || undefined,
        city: savedUser.city || undefined,
        country: savedUser.country || undefined,
        email_verified: !!savedUser.email_verified,
        requires2FA: !!savedUser.totp_secret,
      },
      tokens: tokenPair,
      sessionId,
    };
  }

  // ------------------------------------------------------
  // Token Refresh
  // ------------------------------------------------------

  async refreshToken(refreshToken: string): Promise<{
    access_token: string;
    refresh_token: string;
    expires_in: number;
    token_type: 'Bearer';
    sessionId: string;
  }> {
    let payload: JwtPayload;
    try {
      payload = this.jwtUtil.verifyRefreshToken(refreshToken);
    } catch {
      throw new UnauthorizedException('Invalid refresh token');
    }

    const user = await this.userRepository.findOne({
      where: { id: payload.sub },
      relations: ['organization'],
    });
    if (!user || user.status !== 'active') {
      throw new UnauthorizedException('User not found or inactive');
    }
    if (
      user.organization &&
      ['suspended', 'deactivated', 'disabled'].includes(
        user.organization.status,
      )
    ) {
      throw new UnauthorizedException('Organization is not active');
    }

    // A refresh token is only valid while its session is active. This makes
    // logout, password change and explicit revocation actually revoke refresh
    // tokens, and detects replay of an already-rotated token.
    if (!payload.session_id) {
      throw new UnauthorizedException(
        'Refresh token is not bound to a session',
      );
    }

    const currentSession = await this.sessionRepository.findOne({
      where: { id: payload.session_id, user_id: user.id },
    });

    if (!currentSession || !currentSession.is_active) {
      throw new UnauthorizedException('Refresh token has been revoked');
    }

    if (
      currentSession.expires_at &&
      new Date(currentSession.expires_at) < new Date()
    ) {
      await this.sessionRepository.update(
        { id: currentSession.id, user_id: user.id },
        { is_active: false },
      );
      throw new UnauthorizedException('Refresh token has expired');
    }

    // Rotate refresh token. Preserve whatever lifetime remains on the current
    // session so "remember me" survives rotation instead of silently falling
    // back to the default 7-day window.
    const newSessionId = uuidv4();
    const remainingSeconds = currentSession.expires_at
      ? Math.floor(
          (new Date(currentSession.expires_at).getTime() - Date.now()) / 1000,
        )
      : 0;
    const refreshExpiresIn =
      remainingSeconds > 0
        ? `${remainingSeconds}s`
        : appConfig.jwtRefreshExpiresIn;
    const newTokenPair = this.jwtUtil.generateTokenPair(
      {
        sub: user.id,
        email: user.email,
        organization_id: user.organization_id,
        role: user.role,
        session_id: newSessionId,
      },
      { session_id: newSessionId, refresh_expires_in: refreshExpiresIn },
    );

    // Consume the old session atomically. Two tabs refreshing at the same time
    // must not both mint a new session from one refresh token; the loser is a
    // replay and is rejected.
    const consumed = await this.sessionRepository.update(
      { id: payload.session_id, user_id: user.id, is_active: true },
      { is_active: false },
    );
    if (!consumed.affected) {
      throw new UnauthorizedException('Refresh token has been revoked');
    }

    await this.persistSession(
      user,
      newSessionId,
      newTokenPair.access_token,
      {
        ipAddress: currentSession.ip_address,
        userAgent: currentSession.user_agent,
      },
      refreshExpiresIn,
    );

    return {
      access_token: newTokenPair.access_token,
      refresh_token: newTokenPair.refresh_token,
      expires_in: this.parseExpiry(appConfig.jwtExpiresIn),
      token_type: 'Bearer',
      sessionId: newSessionId,
    };
  }

  // ------------------------------------------------------
  // Logout
  // ------------------------------------------------------

  async logout(userId: string, sessionId?: string): Promise<void> {
    if (sessionId) {
      // Scope by user_id as well, otherwise a client could log out another
      // user's session by guessing/knowing its id.
      await this.sessionRepository.update(
        { id: sessionId, user_id: userId },
        { is_active: false },
      );
    } else {
      await this.sessionRepository.update(
        { user_id: userId },
        { is_active: false },
      );
    }
  }

  // ------------------------------------------------------
  // Logout All
  // ------------------------------------------------------

  async logoutAll(userId: string): Promise<void> {
    await this.sessionRepository.update(
      { user_id: userId },
      { is_active: false },
    );
  }

  // ------------------------------------------------------
  // Forgot Password
  // ------------------------------------------------------

  async forgotPassword(email: string): Promise<{ message: string }> {
    const user = await this.userRepository.findOne({
      where: { email: email.toLowerCase() },
    });

    if (!user) {
      // Don't reveal user existence
      this.logger.warn(`forgotPassword: no user found for ${email}`);
      return {
        message:
          'If an account with this email exists, a reset code has been sent.',
      };
    }

    // Anti-abuse: a reset request inside the cooldown, or too many in an hour,
    // must not trigger another email. The response stays generic so this guard
    // cannot be used to enumerate accounts.
    const lastReset = await this.passwordResetRepository.findOne({
      where: { user_id: user.id },
      order: { created_at: 'DESC' },
    });
    if (
      lastReset &&
      Date.now() - new Date(lastReset.created_at).getTime() <
        EMAIL_SEND_COOLDOWN_MS
    ) {
      this.logger.warn(
        `forgotPassword: cooldown active for ${user.email}; email suppressed`,
      );
      return {
        message:
          'If an account with this email exists, a reset code has been sent.',
      };
    }
    const recentResetCount = await this.passwordResetRepository.count({
      where: {
        user_id: user.id,
        created_at: MoreThan(new Date(Date.now() - 60 * 60 * 1000)),
      },
    });
    if (recentResetCount >= EMAIL_SEND_HOURLY_LIMIT) {
      this.logger.warn(
        `forgotPassword: hourly email limit reached for ${user.email}; email suppressed`,
      );
      return {
        message:
          'If an account with this email exists, a reset code has been sent.',
      };
    }

    // Delete existing reset codes
    await this.passwordResetRepository.delete({ user_id: user.id });

    // Generate 6-digit OTP
    const otp = generateOTP();
    const resetEntry = this.passwordResetRepository.create({
      user_id: user.id,
      token: otp,
      expires_at: new Date(
        Date.now() + appConfig.passwordResetTokenExpiryMinutes * 60 * 1000,
      ),
    });
    await this.passwordResetRepository.save(resetEntry);

    this.logger.log(
      `forgotPassword: generated OTP for ${user.email} (user_id=${user.id})`,
    );

    // Send email with OTP
    const sent = await this.emailService
      .sendPasswordResetEmail(user.email, otp)
      .catch((err) => {
        this.logger.error(
          `forgotPassword: send threw exception: ${err.message}`,
        );
        return false;
      });

    this.logger.log(
      `forgotPassword: email send result for ${user.email} = ${sent ? 'SENT' : 'FAILED'}`,
    );

    if (!sent) {
      this.logger.error(
        `forgotPassword: email FAILED for ${user.email}. Check Render logs for Resend error details above.`,
      );
    }

    return {
      message:
        'If an account with this email exists, a reset code has been sent.',
    };
  }

  // ------------------------------------------------------
  // Verify OTP (returns short-lived reset JWT)
  // ------------------------------------------------------

  async verifyOtp(
    email: string,
    otp: string,
  ): Promise<{ valid: boolean; reset_token: string; expires_in: number }> {
    const user = await this.userRepository.findOne({
      where: { email: email.toLowerCase() },
    });

    if (!user) {
      throw new BadRequestException('Invalid or expired reset code');
    }

    // Load the newest unused entry so that wrong guesses can be counted even
    // when the supplied OTP does not match.
    const resetEntry = await this.passwordResetRepository.findOne({
      where: { user_id: user.id, is_used: false },
      order: { created_at: 'DESC' },
    });

    if (!resetEntry) {
      throw new BadRequestException('Invalid or expired reset code');
    }

    if ((resetEntry.attempts || 0) >= 5) {
      resetEntry.is_used = true;
      resetEntry.used_at = new Date();
      await this.passwordResetRepository.save(resetEntry);
      throw new BadRequestException(
        'Too many invalid attempts. Request a new reset code.',
      );
    }

    if (resetEntry.token !== otp) {
      resetEntry.attempts = (resetEntry.attempts || 0) + 1;
      if (resetEntry.attempts >= 5) {
        resetEntry.is_used = true;
        resetEntry.used_at = new Date();
      }
      await this.passwordResetRepository.save(resetEntry);
      throw new BadRequestException('Invalid or expired reset code');
    }

    if (new Date() > new Date(resetEntry.expires_at)) {
      throw new BadRequestException('Reset code has expired');
    }

    // Mark the OTP as used after a successful verification. The JWT (reset_token)
    // is the single source of truth for the reset session; the OTP itself is
    // single-use. This prevents an attacker who intercepted the OTP from
    // minting multiple JWTs before the user completes the flow.
    const resetJti = uuidv4();
    resetEntry.is_used = true;
    resetEntry.used_at = new Date();
    resetEntry.reset_jti = resetJti;
    resetEntry.reset_jti_used = false;
    await this.passwordResetRepository.save(resetEntry);

    const resetToken = this.jwtUtil.generateResetToken(
      user.id,
      user.email,
      resetJti,
    );

    return { valid: true, reset_token: resetToken, expires_in: 600 };
  }

  // ------------------------------------------------------
  // Reset Password (consumes reset JWT)
  // ------------------------------------------------------

  async resetPassword(
    email: string,
    resetToken: string,
    newPassword: string,
  ): Promise<{ message: string }> {
    let payload: {
      sub: string;
      email: string;
      type: string;
      jti: string;
    };
    try {
      payload = this.jwtUtil.verifyResetToken(resetToken);
    } catch (err) {
      throw new BadRequestException('Invalid or expired reset session');
    }

    if (payload.type !== 'password-reset' || !payload.jti) {
      throw new BadRequestException('Invalid reset session');
    }

    if (payload.email.toLowerCase() !== email.toLowerCase()) {
      throw new BadRequestException('Email does not match reset session');
    }

    const resetRecord = await this.passwordResetRepository.findOne({
      where: {
        user_id: payload.sub,
        reset_jti: payload.jti,
        reset_jti_used: false,
      },
    });

    if (!resetRecord) {
      throw new BadRequestException('This reset session has already been used');
    }

    const fullUser = await this.userRepository
      .createQueryBuilder('user')
      .addSelect('user.password_hash')
      .where('user.id = :id', { id: payload.sub })
      .getOne();
    if (!fullUser) {
      throw new NotFoundException('User not found');
    }

    if (await verifyPassword(newPassword, fullUser.password_hash)) {
      throw new BadRequestException('Cannot reuse a previous password');
    }

    const passwordHash = await hashPassword(newPassword);
    fullUser.password_hash = passwordHash;
    fullUser.failed_login_attempts = 0;
    fullUser.locked_until = null;

    await this.userRepository.save(fullUser);

    // Consume the reset session token (one-time use).
    resetRecord.reset_jti_used = true;
    await this.passwordResetRepository.save(resetRecord);

    // Mark all reset codes for this user as used
    await this.passwordResetRepository.update(
      { user_id: fullUser.id, is_used: false },
      { is_used: true, used_at: new Date() },
    );

    // Invalidate all sessions
    await this.sessionRepository.update(
      { user_id: fullUser.id },
      { is_active: false },
    );

    this.logger.log(
      `Password reset successful for user ${fullUser.id} (${fullUser.email})`,
    );

    return { message: 'Password reset successful' };
  }

  // ------------------------------------------------------
  // Email Verification
  // ------------------------------------------------------

  async sendEmailVerification(user: User): Promise<void> {
    // Per-address cooldown and hourly cap: resend must not become an email
    // bomb. Silently skip (the caller returns a generic message) instead of
    // signalling that the address is rate-limited.
    const lastVerification = await this.emailVerificationRepository.findOne({
      where: { user_id: user.id },
      order: { created_at: 'DESC' },
    });
    if (
      lastVerification &&
      Date.now() - new Date(lastVerification.created_at).getTime() <
        EMAIL_SEND_COOLDOWN_MS
    ) {
      this.logger.warn(
        `Verification email cooldown active for ${user.email}; skipped`,
      );
      return;
    }
    const hourlyCount = await this.emailVerificationRepository.count({
      where: {
        user_id: user.id,
        created_at: MoreThan(new Date(Date.now() - 60 * 60 * 1000)),
      },
    });
    if (hourlyCount >= EMAIL_SEND_HOURLY_LIMIT) {
      this.logger.warn(
        `Verification email hourly limit reached for ${user.email}; skipped`,
      );
      return;
    }

    // Keep previously issued links alive until they expire. Deleting them on
    // every resend turned the mail already sitting in the inbox into an
    // "invalid or expired" dead end.
    await this.emailVerificationRepository.delete({
      user_id: user.id,
      expires_at: LessThan(new Date()),
    });

    const token = uuidv4();
    const verification = this.emailVerificationRepository.create({
      user_id: user.id,
      email: user.email,
      token,
      expires_at: new Date(
        Date.now() + appConfig.emailVerificationTokenExpiryMinutes * 60 * 1000,
      ),
    });
    await this.emailVerificationRepository.save(verification);

    // Send verification email
    await this.emailService
      .sendVerificationEmail(user.email, token)
      .catch((err) => {
        this.logger.error(`Failed to send verification email: ${err.message}`);
      });
  }

  async verifyEmail(token: string): Promise<void> {
    // Find by token alone: a link that has already been consumed should read
    // as success for an verified account, not as an invalid link.
    const verification = await this.emailVerificationRepository.findOne({
      where: { token },
    });

    if (!verification) {
      throw new BadRequestException('Invalid or expired verification token');
    }

    const user = await this.userRepository.findOne({
      where: { id: verification.user_id },
    });

    if (verification.is_verified && user?.email_verified) {
      return;
    }

    if (new Date() > new Date(verification.expires_at)) {
      throw new BadRequestException('Verification token has expired');
    }

    verification.is_verified = true;
    verification.verified_at = new Date();
    await this.emailVerificationRepository.save(verification);

    if (user && !user.email_verified) {
      user.email_verified = true;
      await this.userRepository.save(user);
    }
  }

  async resendOTP(email: string): Promise<{ message: string }> {
    const user = await this.userRepository.findOne({
      where: { email: email.toLowerCase() },
    });

    if (user) {
      await this.sendEmailVerification(user);
    }

    return { message: 'Verification email sent if account exists' };
  }

  // ------------------------------------------------------
  // Two-factor authentication is implemented by TOTPService so that the
  // secret is never persisted before the user proves possession of the
  // authenticator. Do not add a second, weaker implementation here.
  // ------------------------------------------------------

  // ------------------------------------------------------
  // Invitations
  // ------------------------------------------------------

  async inviteMember(
    organizationId: string,
    invitedByUserId: string,
    dto: {
      email: string;
      role: string;
      team_id?: string;
      message?: string;
    },
  ): Promise<Invitation> {
    // Check if user already exists
    const existingUser = await this.userRepository.findOne({
      where: { email: dto.email.toLowerCase() },
    });
    if (existingUser) {
      // Check if they're already in the organization
      if (existingUser.organization_id === organizationId) {
        throw new ConflictException(
          'User is already a member of this organization',
        );
      }
      // Register/accept-invite both refuse an existing email, so creating the
      // invitation would email a link that can never be redeemed. Tell the
      // admin up front instead of leaving a permanent dead end.
      throw new ConflictException(
        'This email already belongs to an existing account. Ask the person to sign in and request access to this organization.',
      );
    }

    // Check existing pending invitation
    const existingInvite = await this.invitationRepository.findOne({
      where: {
        organization_id: organizationId,
        email: dto.email.toLowerCase(),
        status: 'pending',
      },
    });
    if (existingInvite) {
      throw new ConflictException(
        'An invitation already exists for this email',
      );
    }

    // Pending invitations consume a seat so a free plan cannot queue more
    // people than it can ever accept.
    await this.entitlements.assertCanInvite(organizationId);

    const token = uuidv4();
    const expiresAt = new Date();
    expiresAt.setDate(
      expiresAt.getDate() + appConfig.invitationTokenExpiryDays,
    );

    const invitation = this.invitationRepository.create({
      organization_id: organizationId,
      invited_by_user_id: invitedByUserId,
      email: dto.email.toLowerCase(),
      role: dto.role,
      team_id: dto.team_id,
      token,
      status: 'pending',
      expires_at: expiresAt,
    });

    return this.invitationRepository.save(invitation).then(async (saved) => {
      // Send invitation email
      const org = await this.organizationRepository.findOne({
        where: { id: organizationId },
      });
      const orgName = org?.name || 'Organization';
      await this.emailService
        .sendInvitationEmail(dto.email, token, orgName)
        .catch((err) => {
          this.logger.error(`Failed to send invitation email: ${err.message}`);
        });
      return saved;
    });
  }

  async revokeInvitation(
    invitationId: string,
    organizationId: string,
  ): Promise<void> {
    const invitation = await this.invitationRepository.findOne({
      where: {
        id: invitationId,
        organization_id: organizationId,
        status: 'pending',
      },
    });

    if (!invitation) {
      throw new NotFoundException('Invitation not found');
    }

    await this.invitationRepository.delete(invitationId);
  }

  async getPendingInvitations(organizationId: string): Promise<Invitation[]> {
    return this.invitationRepository.find({
      where: { organization_id: organizationId, status: 'pending' },
      order: { created_at: 'DESC' },
    });
  }

  // ------------------------------------------------------
  // Session Management
  // ------------------------------------------------------

  async getUserSessions(userId: string): Promise<Session[]> {
    return this.sessionRepository.find({
      where: { user_id: userId, is_active: true },
      order: { created_at: 'DESC' },
    });
  }

  async revokeSession(sessionId: string, userId: string): Promise<void> {
    const session = await this.sessionRepository.findOne({
      where: { id: sessionId, user_id: userId },
    });

    if (!session) {
      throw new NotFoundException('Session not found');
    }

    await this.sessionRepository.remove(session);
  }

  // ------------------------------------------------------
  // Accept Invitation
  // ------------------------------------------------------

  async acceptInvite(dto: {
    token: string;
    password: string;
    first_name: string;
    last_name: string;
    phone?: string;
  }): Promise<AuthResult> {
    const invitation = await this.invitationRepository.findOne({
      where: { token: dto.token, status: 'pending' },
    });

    if (!invitation) {
      throw new BadRequestException('Invalid or expired invitation');
    }

    if (new Date() > new Date(invitation.expires_at)) {
      throw new BadRequestException('Invitation has expired');
    }

    // Check if user already exists
    const existingUser = await this.userRepository.findOne({
      where: { email: invitation.email.toLowerCase() },
    });

    if (existingUser) {
      throw new ConflictException('User with this email already exists');
    }

    const organization = await this.organizationRepository.findOne({
      where: { id: invitation.organization_id },
    });

    if (!organization) {
      throw new NotFoundException('Organization not found');
    }

    // Create user first; the invite is only consumed once the account exists.
    const passwordHash = await hashPassword(dto.password);
    const user = this.userRepository.create({
      email: invitation.email.toLowerCase(),
      password_hash: passwordHash,
      organization_id: invitation.organization_id,
      first_name: dto.first_name,
      last_name: dto.last_name,
      phone: dto.phone || null,
      role: this.normalizeInvitationRole(invitation),
      email_verified: true,
      phone_verified: false,
      status: 'active',
      last_login_at: new Date(),
    });
    const savedUser = await this.userRepository.save(user);

    invitation.status = 'accepted';
    invitation.accepted_at = new Date();
    await this.invitationRepository.save(invitation);

    // Create session and tokens
    const sessionId = uuidv4();
    const tokenPair = this.jwtUtil.generateTokenPair({
      sub: savedUser.id,
      email: savedUser.email,
      organization_id: savedUser.organization_id,
      role: savedUser.role,
      session_id: sessionId,
    });

    await this.persistSession(savedUser, sessionId, tokenPair.access_token);

    return {
      user: {
        id: savedUser.id,
        email: savedUser.email,
        organization_id: savedUser.organization_id,
        role: savedUser.role,
        first_name: savedUser.first_name || undefined,
        last_name: savedUser.last_name || undefined,
        phone: savedUser.phone || undefined,
        requires2FA: false,
      },
      tokens: tokenPair,
      sessionId,
    };
  }

  // ------------------------------------------------------
  // Change Password
  // ------------------------------------------------------

  // ------------------------------------------------------
  // Update Profile
  // ------------------------------------------------------

  async updateProfile(
    userId: string,
    dto: {
      first_name?: string;
      last_name?: string;
      phone?: string;
      country_code?: string;
      address_line?: string;
      city?: string;
      country?: string;
      department?: string;
      avatar_url?: string;
      locations?: any[];
    },
  ): Promise<any> {
    const user = await this.userRepository.findOne({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');
    if (dto.first_name !== undefined) user.first_name = dto.first_name;
    if (dto.last_name !== undefined) user.last_name = dto.last_name;
    if (dto.phone !== undefined) user.phone = dto.phone;
    if (dto.country_code !== undefined) user.country_code = dto.country_code;
    if (dto.address_line !== undefined) {
      user.address_line = this.cleanContactField(dto.address_line, 255);
    }
    if (dto.city !== undefined) {
      user.city = this.cleanContactField(dto.city, 100);
    }
    if (dto.country !== undefined) {
      user.country = this.cleanContactField(dto.country, 100);
    }
    if (dto.department !== undefined) user.department = dto.department;
    if (dto.avatar_url !== undefined) user.avatar_url = dto.avatar_url;
    if (dto.locations !== undefined) user.locations = dto.locations;
    await this.userRepository.save(user);
    return {
      message: 'Profile updated',
      user: {
        id: user.id,
        first_name: user.first_name,
        last_name: user.last_name,
        email: user.email,
        phone: user.phone,
        country_code: user.country_code,
        address_line: user.address_line,
        city: user.city,
        country: user.country,
        email_verified: user.email_verified,
        department: user.department,
        role: user.role,
        organization_id: user.organization_id,
        avatar_url: user.avatar_url,
        locations: user.locations,
      },
    };
  }

  // ------------------------------------------------------
  // Update Address
  // ------------------------------------------------------

  async updateAddress(
    userId: string,
    dto: { address_line?: string; city?: string; country?: string },
  ): Promise<any> {
    const user = await this.userRepository.findOne({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');
    if (dto.address_line !== undefined) user.address_line = dto.address_line;
    if (dto.city !== undefined) user.city = dto.city;
    if (dto.country !== undefined) user.country = dto.country;
    await this.userRepository.save(user);
    return {
      message: 'Address updated',
      user: {
        id: user.id,
        first_name: user.first_name,
        last_name: user.last_name,
        email: user.email,
        phone: user.phone,
        department: user.department,
        role: user.role,
        organization_id: user.organization_id,
        address_line: user.address_line,
        city: user.city,
        country: user.country,
      },
    };
  }

  async changePassword(
    userId: string,
    currentPassword: string,
    newPassword: string,
    currentSessionId?: string,
  ): Promise<{ message: string }> {
    const user = await this.userRepository
      .createQueryBuilder('user')
      .addSelect('user.password_hash')
      .where('user.id = :id', { id: userId })
      .getOne();
    if (!user) {
      throw new NotFoundException('User not found');
    }

    if (!(await verifyPassword(currentPassword, user.password_hash))) {
      throw new UnauthorizedException('Current password is incorrect');
    }

    if (currentPassword === newPassword) {
      throw new BadRequestException(
        'New password must be different from current password',
      );
    }

    user.password_hash = await hashPassword(newPassword);
    await this.userRepository.save(user);

    // Invalidate every other session. The device that performed the change
    // stays signed in, otherwise the UI would immediately bounce to /login.
    if (currentSessionId) {
      await this.sessionRepository
        .createQueryBuilder()
        .update()
        .set({ is_active: false })
        .where('user_id = :userId', { userId })
        .andWhere('id != :currentSessionId', { currentSessionId })
        .execute();
    } else {
      await this.sessionRepository.update(
        { user_id: userId },
        { is_active: false },
      );
    }

    return { message: 'Password changed successfully' };
  }

  // ------------------------------------------------------
  // Helpers
  // ------------------------------------------------------

  /** Trim and bound a contact field collected at registration. */
  private cleanContactField(value: unknown, max: number): string | null {
    if (typeof value !== 'string') return null;
    const trimmed = value.trim().slice(0, max);
    return trimmed || null;
  }

  /** Record an authentication event for the tenant login-history view. */
  private async logAuthEvent(
    user: Pick<User, 'id' | 'organization_id' | 'email'>,
    action: 'auth.login' | 'auth.login_failed',
    options: { ipAddress?: string; userAgent?: string } = {},
  ): Promise<void> {
    try {
      await this.auditLogRepository.save(
        this.auditLogRepository.create({
          organization_id: user.organization_id,
          actor_user_id: user.id,
          action,
          resource_type: 'user',
          resource_id: user.id,
          metadata: { email: user.email },
          ip_address: options.ipAddress || null,
          user_agent: options.userAgent || null,
        } as any),
      );
      await this.loginAttemptRepository.save(
        this.loginAttemptRepository.create({
          user_id: user.id,
          success: action === 'auth.login',
          timestamp: new Date(),
          ip: options.ipAddress || 'unknown',
          user_agent: options.userAgent || null,
        }),
      );
    } catch (err) {
      this.logger.warn(
        `Failed to record ${action} for ${user.email}: ${(err as Error).message}`,
      );
    }
  }

  /**
   * Consume a one-time backup code. Codes are stored as sha256(normalised
   * "XXXX-XXXX" form); plaintext rows issued before hashing are migrated on
   * first use by deleting them.
   */
  private async consumeBackupCode(
    userId: string,
    code: string,
  ): Promise<boolean> {
    const compact = String(code || '')
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '');
    if (!compact || compact.length > 40) return false;
    const normalized = compact.match(/.{1,4}/g)?.join('-') || compact;
    const hash = crypto.createHash('sha256').update(normalized).digest('hex');
    const hashed = await this.backupCodeRepository.delete({
      user_id: userId,
      code: hash,
    });
    if ((hashed.affected || 0) > 0) return true;
    const legacy = await this.backupCodeRepository.delete({
      user_id: userId,
      code: normalized,
    });
    return (legacy.affected || 0) > 0;
  }

  private normalizeAssignableRole(role?: string): string {
    const allowed = new Set([
      'org_admin',
      'procurement_manager',
      'approver',
      'finance_viewer',
      'product_designer',
      'viewer',
    ]);
    return role && allowed.has(role) ? role : 'viewer';
  }

  private normalizeInvitationRole(invitation: Invitation): string {
    if (
      invitation.organization_id === PLATFORM_ORGANIZATION_ID &&
      isPlatformStaffRole(invitation.role)
    ) {
      return invitation.role;
    }
    return this.normalizeAssignableRole(invitation.role);
  }

  /** Driver-aware raw query: rewrites Postgres `$n` placeholders for SQLite. */
  private async runRawQuery(sql: string, params: any[] = []): Promise<any> {
    const isSqlite =
      this.userRepository.manager.connection.options.type === 'better-sqlite3';
    if (!isSqlite) return this.userRepository.query(sql, params);

    const bound: any[] = [];
    const converted = sql.replace(/\$(\d+)/g, (_match, index: string) => {
      bound.push(params[Number(index) - 1]);
      return '?';
    });
    return this.userRepository.query(converted, bound);
  }

  private async persistSession(
    user: Pick<User, 'id' | 'organization_id'>,
    sessionId: string,
    accessToken: string,
    context: { ipAddress?: string; userAgent?: string } = {},
    refreshExpiresIn: string = appConfig.jwtRefreshExpiresIn,
  ): Promise<void> {
    const session = this.sessionRepository.create({
      id: sessionId,
      user_id: user.id,
      organization_id: user.organization_id,
      token_hash: crypto.createHash('sha256').update(accessToken).digest('hex'),
      ip_address: context.ipAddress,
      user_agent: context.userAgent,
      // The session lives as long as the refresh token; the access token has
      // its own (shorter) expiry inside the JWT.
      expires_at: this.getExpiryDate(refreshExpiresIn),
    });
    await this.sessionRepository.save(session);
    await this.enforceSessionLimit(user.id, sessionId);
  }

  /**
   * Keeps at most `maxSessionsPerUser` active sessions by revoking the oldest
   * ones. The freshly created session is always preserved.
   */
  private async enforceSessionLimit(
    userId: string,
    currentSessionId: string,
  ): Promise<void> {
    const max = Math.max(1, appConfig.maxSessionsPerUser);
    const activeSessions = await this.sessionRepository.find({
      where: { user_id: userId, is_active: true },
      order: { created_at: 'DESC' },
    });
    if (activeSessions.length <= max) return;

    const toRevoke = activeSessions
      .filter((session) => session.id !== currentSessionId)
      .slice(max - 1)
      .map((session) => session.id);

    if (toRevoke.length > 0) {
      await this.sessionRepository.update(
        { id: In(toRevoke), user_id: userId },
        { is_active: false },
      );
    }
  }

  async findUser(id: string): Promise<User | undefined> {
    return this.userRepository.findOne({
      where: { id },
      relations: ['organization', 'team'],
    });
  }

  async findUserByEmail(email: string): Promise<User | undefined> {
    return this.userRepository.findOne({
      where: { email: email.toLowerCase() },
      relations: ['organization'],
    });
  }

  private parseExpiry(expiry: string): number {
    const match = expiry.match(/(\d+)([smhd])/);
    if (!match) return 900;
    const num = parseInt(match[1], 10);
    switch (match[2]) {
      case 's':
        return num;
      case 'm':
        return num * 60;
      case 'h':
        return num * 3600;
      case 'd':
        return num * 86400;
      default:
        return 900;
    }
  }

  private getExpiryDate(expiry: string): Date {
    return new Date(Date.now() + this.parseExpiry(expiry) * 1000);
  }
}
