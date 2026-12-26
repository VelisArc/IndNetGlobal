import {
  Injectable,
  UnauthorizedException,
  BadRequestException,
  NotFoundException,
  ConflictException,
  InternalServerErrorException,
  ServiceUnavailableException,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, MoreThan, LessThan, IsNull } from 'typeorm';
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
import { withWorkspaceQuotaLock } from '../../utils/workspace-quota-lock';
import { EmailVerification } from '../entities/email-verification.entity';
import { PasswordReset } from '../entities/password-reset.entity';
import { RegistrationOtp } from '../entities/registration-otp.entity';
import { validateEmail, validatePhone } from '../../utils/validation.util';
import { EmailService } from './email.service';
import {
  BackupCodeEntity,
  RecentLoginAttemptEntity,
} from '../entities/security.entity';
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

/** Sign-up codes are short-lived and the proof issued afterwards slightly longer. */
const REGISTRATION_OTP_TTL_MS = 10 * 60 * 1000;
const REGISTRATION_TOKEN_TTL_SECONDS = 30 * 60;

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
    @InjectRepository(RegistrationOtp)
    private readonly registrationOtpRepository: Repository<RegistrationOtp>,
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
    return this.createAccount({
      ...dto,
      passwordHash: await hashPassword(dto.password),
      // The single-step endpoint still relies on the verification link that
      // is mailed after the account row exists.
      emailVerified: false,
    });
  }

  // ------------------------------------------------------
  // Two-step registration: email code -> contact details -> account
  // ------------------------------------------------------

  /**
   * Step 1. Nothing is created in `users` yet: only a pending row with the
   * hashed password and a hashed 6-digit code. Re-requesting consumes the
   * previous code so exactly one code per inbox can ever be live, and the
   * existing-account check refuses to mail a code for an address that already
   * has an account.
   */
  async startRegistration(
    dto: {
      email: string;
      password: string;
      first_name: string;
      last_name: string;
      invitation_token?: string;
    },
    ipAddress?: string,
  ): Promise<{
    email: string;
    expires_in: number;
    resend_after: number;
    message: string;
  }> {
    const email = this.normalizeEmail(dto.email);
    await this.assertEmailAvailable(email);
    if (dto.invitation_token) {
      await this.assertInvitationUsable(dto.invitation_token, email);
    }

    await this.assertRegistrationMailAllowed(email);
    await this.supersedePendingRegistrations(email);

    const otp = generateOTP();
    const pending = this.registrationOtpRepository.create({
      email,
      otp_hash: this.hashRegistrationOtp(otp),
      password_hash: await hashPassword(dto.password),
      first_name: dto.first_name.trim().slice(0, 100),
      last_name: dto.last_name.trim().slice(0, 100),
      invitation_token: dto.invitation_token || null,
      attempts: 0,
      expires_at: new Date(Date.now() + REGISTRATION_OTP_TTL_MS),
      ip_address: ipAddress ? String(ipAddress).slice(0, 64) : null,
    });
    await this.registrationOtpRepository.save(pending);

    // Concurrent requests: whichever row lands later retires every other live
    // row for this address, so exactly one code stays usable.
    await this.registrationOtpRepository
      .createQueryBuilder()
      .update(RegistrationOtp)
      .set({ consumed_at: new Date() })
      .where('email = :email AND consumed_at IS NULL AND id != :id', {
        email,
        id: pending.id,
      })
      .execute();

    const sent = await this.emailService
      .sendRegistrationOtpEmail(email, otp, dto.first_name)
      .catch((err) => {
        this.logger.error(`Registration code email failed: ${err.message}`);
        return false;
      });
    if (!sent) {
      // The code never reached the user; retire it so it cannot be guessed.
      await this.registrationOtpRepository.delete({ id: pending.id });
      throw new ServiceUnavailableException(
        'We could not send the verification code. Please try again in a moment.',
      );
    }

    return this.registrationCodeResponse(email);
  }

  /** Step 2. Verifies the emailed code and returns the proof for step 3. */
  async verifyRegistrationOtp(
    emailInput: string,
    otp: string,
  ): Promise<{
    verified: boolean;
    registration_token: string;
    expires_in: number;
  }> {
    const email = this.normalizeEmail(emailInput);
    const pending = await this.registrationOtpRepository.findOne({
      where: { email },
      order: { created_at: 'DESC' },
    });

    if (!pending || pending.consumed_at) {
      throw new BadRequestException(
        'Request a new verification code to continue.',
      );
    }

    if (pending.attempts >= 5) {
      throw new HttpException(
        'Too many incorrect attempts. Request a new code.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    if (new Date() > new Date(pending.expires_at)) {
      throw new BadRequestException(
        'This verification code has expired. Request a new one.',
      );
    }

    if (!this.registrationOtpMatches(pending.otp_hash, otp)) {
      // Increment in the database so concurrent guesses cannot overwrite one
      // another or revive a code that was already used or retired.
      await this.registrationOtpRepository
        .createQueryBuilder()
        .update(RegistrationOtp)
        .set({
          attempts: () => 'attempts + 1',
          consumed_at: () => 'CASE WHEN attempts >= 4 THEN CURRENT_TIMESTAMP ELSE consumed_at END',
        })
        .where('id = :id AND consumed_at IS NULL AND verified_at IS NULL AND attempts < 5 AND expires_at > CURRENT_TIMESTAMP', {
          id: pending.id,
        })
        .execute();
      throw new BadRequestException('Incorrect verification code.');
    }

    const verified = await this.registrationOtpRepository
      .createQueryBuilder()
      .update(RegistrationOtp)
      .set({ verified_at: new Date(), attempts: 0 })
      .where('id = :id AND consumed_at IS NULL AND attempts < 5 AND expires_at > CURRENT_TIMESTAMP', {
        id: pending.id,
      })
      .execute();
    if (!verified.affected) {
      throw new BadRequestException('Request a new verification code to continue.');
    }

    return {
      verified: true,
      registration_token: this.jwtUtil.generateRegistrationToken(
        pending.id,
        pending.email,
      ),
      expires_in: REGISTRATION_TOKEN_TTL_SECONDS,
    };
  }

  /** Re-sends step 1's code to the same pending address only. */
  async resendRegistrationOtp(emailInput: string): Promise<{
    email: string;
    expires_in: number;
    resend_after: number;
    message: string;
  }> {
    const email = this.normalizeEmail(emailInput);
    await this.assertEmailAvailable(email);

    const pending = await this.registrationOtpRepository.findOne({
      where: { email },
      order: { created_at: 'DESC' },
    });
    if (!pending || pending.consumed_at) {
      throw new BadRequestException(
        'No pending sign-up for this email. Start again.',
      );
    }

    await this.assertRegistrationMailAllowed(email);

    // A resend is a new code: the old row is retired so only one code is live
    // and the hourly cap keeps counting real mail sends.
    const otp = generateOTP();
    pending.consumed_at = new Date();
    await this.registrationOtpRepository.save(pending);

    const replacement = this.registrationOtpRepository.create({
      email: pending.email,
      otp_hash: this.hashRegistrationOtp(otp),
      password_hash: pending.password_hash,
      first_name: pending.first_name,
      last_name: pending.last_name,
      invitation_token: pending.invitation_token || null,
      attempts: 0,
      expires_at: new Date(Date.now() + REGISTRATION_OTP_TTL_MS),
      ip_address: pending.ip_address || null,
    });
    await this.registrationOtpRepository.save(replacement);

    // Same single-live-code guarantee for concurrent resends.
    await this.registrationOtpRepository
      .createQueryBuilder()
      .update(RegistrationOtp)
      .set({ consumed_at: new Date() })
      .where('email = :email AND consumed_at IS NULL AND id != :id', {
        email,
        id: replacement.id,
      })
      .execute();

    const sent = await this.emailService
      .sendRegistrationOtpEmail(email, otp, pending.first_name)
      .catch((err) => {
        this.logger.error(`Registration code resend failed: ${err.message}`);
        return false;
      });
    if (!sent) {
      await this.registrationOtpRepository.delete({ id: replacement.id });
      throw new ServiceUnavailableException(
        'We could not send the verification code. Please try again in a moment.',
      );
    }

    return this.registrationCodeResponse(email);
  }

  /** Step 3. Creates the account only with a fresh, email-bound token. */
  async completeRegistration(dto: {
    email: string;
    registration_token: string;
    country_code: string;
    phone: string;
    country: string;
    address_line_1: string;
    city: string;
  }): Promise<AuthResult> {
    const email = this.normalizeEmail(dto.email);

    let payload: {
      sub: string;
      email: string;
      type: string;
      jti: string;
    };
    try {
      payload = this.jwtUtil.verifyRegistrationToken(dto.registration_token);
    } catch {
      throw new BadRequestException(
        'Your verification session expired. Verify your email again.',
      );
    }

    if (payload.type !== 'registration' || !payload.sub) {
      throw new BadRequestException('Invalid verification session.');
    }
    if (this.normalizeEmail(payload.email) !== email) {
      throw new BadRequestException(
        'This verification belongs to a different email address.',
      );
    }

    const pending = await this.registrationOtpRepository.findOne({
      where: { id: payload.sub },
    });
    if (
      !pending ||
      pending.consumed_at ||
      !pending.verified_at ||
      this.normalizeEmail(pending.email) !== email
    ) {
      throw new BadRequestException(
        'Verify your email again before creating the account.',
      );
    }

    // Re-check right before the insert: another request may have claimed the
    // address between step 1 and step 3.
    await this.assertEmailAvailable(email);
    if (pending.invitation_token) {
      await this.assertInvitationUsable(pending.invitation_token, email);
    }

    const result = await this.createAccount({
      email,
      passwordHash: pending.password_hash,
      first_name: pending.first_name,
      last_name: pending.last_name,
      invitation_token: pending.invitation_token || undefined,
      country_code: dto.country_code,
      phone: dto.phone,
      country: dto.country,
      address_line_1: dto.address_line_1,
      city: dto.city,
      emailVerified: true,
    });

    pending.consumed_at = new Date();
    await this.registrationOtpRepository.save(pending);

    void this.emailService
      .sendWelcomeEmail(result.user.email, result.user.first_name || 'there')
      .catch((err) => {
        this.logger.warn(`Welcome email failed: ${err?.message || err}`);
      });

    return result;
  }

  private registrationCodeResponse(email: string): {
    email: string;
    expires_in: number;
    resend_after: number;
    message: string;
  } {
    return {
      email,
      expires_in: Math.floor(REGISTRATION_OTP_TTL_MS / 1000),
      resend_after: Math.floor(EMAIL_SEND_COOLDOWN_MS / 1000),
      message: 'Verification code sent',
    };
  }

  private normalizeEmail(email: string): string {
    return String(email || '')
      .trim()
      .toLowerCase();
  }

  private hashRegistrationOtp(otp: string): string {
    return crypto
      .createHmac('sha256', appConfig.jwtSecret)
      .update(String(otp))
      .digest('hex');
  }

  private registrationOtpMatches(storedHash: string, otp: string): boolean {
    const stored = Buffer.from(storedHash || '', 'utf8');
    const supplied = Buffer.from(this.hashRegistrationOtp(otp), 'utf8');
    return (
      stored.length === supplied.length &&
      crypto.timingSafeEqual(stored, supplied)
    );
  }

  private async assertEmailAvailable(email: string): Promise<void> {
    const existingUser = await this.userRepository.findOne({
      where: { email },
    });
    if (existingUser) {
      throw new ConflictException(
        'This email is already registered. Sign in instead or reset your password.',
      );
    }
  }

  private async assertInvitationUsable(
    token: string,
    email: string,
  ): Promise<Invitation> {
    const invitation = await this.invitationRepository.findOne({
      where: { token, status: 'pending' },
    });
    if (!invitation) {
      throw new BadRequestException('Invalid or expired invitation');
    }
    if (new Date() > new Date(invitation.expires_at)) {
      throw new BadRequestException('Invitation has expired');
    }
    if (this.normalizeEmail(invitation.email) !== email) {
      throw new BadRequestException('Email does not match invitation');
    }
    return invitation;
  }

  /**
   * Per-address guard rails on top of the controller's per-IP throttle: no
   * new mail within the cooldown and at most five codes per rolling hour.
   */
  private async assertRegistrationMailAllowed(email: string): Promise<void> {
    const latest = await this.registrationOtpRepository.findOne({
      where: { email },
      order: { created_at: 'DESC' },
    });
    if (latest) {
      const elapsed = Date.now() - new Date(latest.created_at).getTime();
      if (elapsed < EMAIL_SEND_COOLDOWN_MS) {
        const wait = Math.ceil((EMAIL_SEND_COOLDOWN_MS - elapsed) / 1000);
        throw new HttpException(
          `Please wait ${wait}s before requesting another code.`,
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
    }

    const hourlyCount = await this.registrationOtpRepository.count({
      where: {
        email,
        created_at: MoreThan(new Date(Date.now() - 60 * 60 * 1000)),
      },
    });
    if (hourlyCount >= EMAIL_SEND_HOURLY_LIMIT) {
      throw new HttpException(
        'Too many verification codes requested for this email. Please try again later.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }

  private async supersedePendingRegistrations(email: string): Promise<void> {
    // Only one live code per address: everything still open is retired.
    await this.registrationOtpRepository.update(
      { email, consumed_at: IsNull() },
      { consumed_at: new Date() },
    );
    // Keep the hourly counter honest, but do not grow the table forever.
    await this.registrationOtpRepository.delete({
      created_at: LessThan(new Date(Date.now() - 24 * 60 * 60 * 1000)),
    });
  }

  /**
   * Single creation path for every registration entry point. The caller
   * supplies an already-hashed password and whether the address was proven
   * (email code) or still needs a verification link.
   */
  private async createAccount(input: {
    email: string;
    passwordHash: string;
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
    emailVerified: boolean;
  }): Promise<AuthResult> {
    const email = this.normalizeEmail(input.email);

    // Check existing user
    const existingUser = await this.userRepository.findOne({
      where: { email },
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
    if (input.invitation_token) {
      const invitation = await this.assertInvitationUsable(
        input.invitation_token,
        email,
      );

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
      if (input.organization_name && input.organization_name.trim()) {
        // Full company registration: user provided org name
        organization = this.organizationRepository.create({
          name: input.organization_name,
          type: input.organization_type || 'Buyer',
          email: input.organization_email || email,
          phone: input.phone,
          status: 'draft',
          verification_status: 'unverified',
        });
        await this.organizationRepository.save(organization);

        // Create company profile. Placeholders are translated for SQLite
        // because positional `$n` syntax is Postgres-only.
        const profileId = uuidv4();
        await this.runRawQuery(
          `INSERT INTO company_profiles (id, org_id, company_name, status) VALUES ($1, $2, $3, 'draft')`,
          [profileId, organization.id, input.organization_name],
        ).catch((err) => {
          this.logger.error(`Failed to create company profile: ${err.message}`);
        });
      } else {
        // Personal user account: no company yet
        // User will create company later via Ecosystem Profile > Business Identity
        organization = this.organizationRepository.create({
          name: `${input.first_name} ${input.last_name} (Personal)`,
          type: 'personal',
          email,
          phone: input.phone || null,
          address: this.cleanContactField(input.address_line_1, 255),
          city: this.cleanContactField(input.city, 100),
          country: this.cleanContactField(input.country, 100),
          status: 'personal',
          verification_status: 'unverified',
        });
        await this.organizationRepository.save(organization);
      }
    }

    // Create user
    const user = this.userRepository.create({
      email,
      password_hash: input.passwordHash,
      organization_id: organization.id,
      first_name: input.first_name,
      last_name: input.last_name,
      phone: this.cleanContactField(input.phone, 30),
      country_code: this.cleanContactField(input.country_code, 10),
      address_line: this.cleanContactField(input.address_line_1, 255),
      city: this.cleanContactField(input.city, 100),
      country: this.cleanContactField(input.country, 100),
      role,
      email_verified: input.emailVerified,
      phone_verified: false,
      status: 'active',
      last_login_at: new Date(),
    });
    const savedUser = acceptedInvitation
      ? await this.saveInvitedUser(user, acceptedInvitation)
      : await this.userRepository.save(user);

    // Create session and tokens
    const sessionId = uuidv4();
    const tokenPair = this.jwtUtil.generateTokenPair({
      sub: savedUser.id,
      email: savedUser.email,
      organization_id: savedUser.organization_id,
      role: savedUser.role,
      credential_version: savedUser.credential_version ?? 1,
      session_id: sessionId,
    });

    await this.persistSession(savedUser, sessionId, tokenPair.access_token);

    // Accounts created through the single-step endpoint still need to open
    // the mailed link; the wizard has already proven the address with a code.
    // Best-effort: registration must not fail because the mail provider is down.
    if (!acceptedInvitation && !input.emailVerified) {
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

    // Check lockout before password check so repeated guesses stay blocked.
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
      await this.recordFailedLoginAttempt(user, options);
      throw new UnauthorizedException('Invalid credentials');
    }

    // Password matched: only now disclose deactivated/deleted lifecycle state.
    if (
      user.status === 'deleted' ||
      (user.status === 'deactivated' &&
        user.scheduled_deletion_at &&
        new Date(user.scheduled_deletion_at).getTime() <= Date.now())
    ) {
      throw new UnauthorizedException({
        code: 'ACCOUNT_DELETED',
        message:
          'Account deletion has been applied after the 30-day deactivation window. Contact Customer Support to restore your account within the 180-day retention period.',
        can_self_reactivate: false,
        deletion_applied_at: user.deletion_applied_at || user.scheduled_deletion_at || null,
        permanent_purge_at: user.permanent_purge_at || null,
      });
    }

    if (user.status === 'deactivated') {
      if (user.deletion_requested_at && user.scheduled_deletion_at) {
        throw new UnauthorizedException({
          code: 'ACCOUNT_DEACTIVATED',
          message:
            'Your account is deactivated. Verify an OTP to reactivate your account before the 30-day deadline.',
          can_self_reactivate: true,
          email: user.email,
          deletion_requested_at: user.deletion_requested_at,
          scheduled_deletion_at: user.scheduled_deletion_at,
          permanent_purge_at: user.permanent_purge_at || null,
          requires_2fa: Boolean(user.totp_secret),
        });
      }
      throw new UnauthorizedException({
        code: 'ACCOUNT_DEACTIVATED_BY_ADMIN',
        message: 'Account deactivated by an administrator. Contact Customer Support to reactivate.',
        can_self_reactivate: false,
      });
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
      ['suspended', 'deactivated', 'disabled', 'deleted'].includes(
        user.organization.status,
      )
    ) {
      throw new UnauthorizedException('Organization is not active');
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
        await this.recordFailedLoginAttempt(user, options, '2fa_failed');
        throw new UnauthorizedException('Invalid 2FA code');
      }
    }

    // Reset failed attempts only after every authentication factor succeeded.
    user.failed_login_attempts = 0;
    user.locked_until = null;
    user.last_login_at = new Date();
    if (options.ipAddress) user.last_login_ip = options.ipAddress;
    const loginUpdate = await this.userRepository.update(
      { id: user.id, status: 'active', credential_version: user.credential_version ?? 1 },
      { failed_login_attempts: 0, locked_until: null, last_login_at: user.last_login_at,
        ...(options.ipAddress ? { last_login_ip: options.ipAddress } : {}) },
    );
    if (!loginUpdate.affected) throw new UnauthorizedException('Account credentials changed');
    const savedUser = user;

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
        credential_version: savedUser.credential_version ?? 1,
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
    if ((payload.credential_version ?? 1) !== (user.credential_version ?? 1)) {
      throw new UnauthorizedException('Account credentials have been revoked');
    }
    const organizationId = user.organization?.id || user.organization_id;
    if (payload.organization_id !== organizationId) {
      throw new UnauthorizedException('Organization membership mismatch');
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
      where: {
        id: payload.session_id,
        user_id: user.id,
        organization_id: organizationId,
      },
    });

    if (!currentSession || !currentSession.is_active) {
      throw new UnauthorizedException('Refresh token has been revoked');
    }

    const remainingSeconds = currentSession.expires_at
      ? Math.floor((new Date(currentSession.expires_at).getTime() - Date.now()) / 1000)
      : null;
    if (remainingSeconds !== null && remainingSeconds <= 0) {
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
    const refreshExpiresIn =
      remainingSeconds !== null
        ? `${remainingSeconds}s`
        : appConfig.jwtRefreshExpiresIn;
    const newTokenPair = this.jwtUtil.generateTokenPair(
      {
        sub: user.id,
        email: user.email,
        organization_id: organizationId,
        role: user.role,
        credential_version: user.credential_version ?? 1,
        session_id: newSessionId,
      },
      { session_id: newSessionId, refresh_expires_in: refreshExpiresIn },
    );

    // Consume and replace in one transaction. If inserting the replacement
    // fails, the client can retry with its original refresh token.
    await this.sessionRepository.manager.transaction(async (manager) => {
      const sessions = manager.getRepository(Session);
      const consumed = await sessions.update(
        {
          id: currentSession.id,
          user_id: user.id,
          organization_id: organizationId,
          is_active: true,
        },
        { is_active: false },
      );
      if (!consumed.affected) {
        throw new UnauthorizedException('Refresh token has been revoked');
      }
      await sessions.insert({
        id: newSessionId,
        user_id: user.id,
        organization_id: organizationId,
        token_hash: crypto.createHash('sha256').update(newTokenPair.access_token).digest('hex'),
        device_type: currentSession.device_type,
        device_info: currentSession.device_info,
        ip_address: currentSession.ip_address,
        user_agent: currentSession.user_agent,
        location: currentSession.location,
        expires_at: currentSession.expires_at || this.getExpiryDate(refreshExpiresIn),
        last_activity_at: new Date(),
      });
    });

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

  /**
   * Signed-in recovery path for the dashboard banner. The account exists and
   * the mailbox is known from the session, so no caller-supplied address is
   * accepted.
   */
  async resendVerification(
    userId: string,
  ): Promise<{ message: string; verified: boolean }> {
    const user = await this.userRepository.findOne({
      where: { id: userId },
    });
    if (!user) throw new NotFoundException('User not found');
    if (user.email_verified) {
      return { message: 'Email is already verified', verified: true };
    }
    await this.sendEmailVerification(user);
    return {
      message: 'Verification link sent. Check your inbox.',
      verified: false,
    };
  }

  // ------------------------------------------------------
  // Two-factor authentication is implemented by TOTPService so that the
  // secret is never persisted before the user proves possession of the
  // authenticator. Do not add a second, weaker implementation here.
  // ------------------------------------------------------

  // ------------------------------------------------------
  // Invitations
  // ------------------------------------------------------

  private async saveInvitedUser(user: User, invitation: Invitation): Promise<User> {
    return withWorkspaceQuotaLock(this.userRepository.manager, invitation.organization_id, async manager => {
      const invites = manager.getRepository(Invitation);
      const current = await invites.findOne({
        where: { id: invitation.id, organization_id: invitation.organization_id, status: 'pending' },
      });
      if (!current || current.token !== invitation.token ||
          current.email.toLowerCase() !== user.email.toLowerCase() ||
          new Date(current.expires_at).getTime() <= Date.now()) {
        throw new BadRequestException('Invalid or expired invitation');
      }
      // The invite already reserves a seat. Recheck the current plan before consuming it.
      await this.entitlements.assertCanAddTeamMember(invitation.organization_id, 1, manager);
      const saved = await manager.getRepository(User).save(user);
      current.status = 'accepted';
      current.accepted_at = new Date();
      current.accepted_by_user_id = saved.id;
      await invites.save(current);
      return saved;
    });
  }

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
        expires_at: MoreThan(new Date()),
      },
    });
    if (existingInvite) {
      throw new ConflictException(
        'An invitation already exists for this email',
      );
    }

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

    const saved = await withWorkspaceQuotaLock(this.invitationRepository.manager, organizationId, async manager => {
      const invites = manager.getRepository(Invitation);
      const duplicate = await invites.findOne({
        where: { organization_id: organizationId, email: dto.email.toLowerCase(),
          status: 'pending', expires_at: MoreThan(new Date()) },
      });
      if (duplicate) throw new ConflictException('An invitation already exists for this email');
      await this.entitlements.assertCanInvite(organizationId, 1, manager);
      return invites.save(invitation);
    });
    // Send invitation email after reserving the seat in the database.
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
  }

  async revokeInvitation(
    invitationId: string,
    organizationId: string,
  ): Promise<void> {
    await withWorkspaceQuotaLock(this.invitationRepository.manager, organizationId, async manager => {
      const invites = manager.getRepository(Invitation);
      const invitation = await invites.findOne({
        where: { id: invitationId, organization_id: organizationId, status: 'pending' },
      });
      if (!invitation) throw new NotFoundException('Invitation not found');
      await invites.delete(invitationId);
    });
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
    const savedUser = await this.saveInvitedUser(user, invitation);

    // Create session and tokens
    const sessionId = uuidv4();
    const tokenPair = this.jwtUtil.generateTokenPair({
      sub: savedUser.id,
      email: savedUser.email,
      organization_id: savedUser.organization_id,
      role: savedUser.role,
      credential_version: savedUser.credential_version ?? 1,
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

  /** Atomically increment failed login attempts and lock when threshold is hit. */
  private async recordFailedLoginAttempt(
    user: Pick<User, 'id' | 'organization_id' | 'email'>,
    options: { ipAddress?: string; userAgent?: string } = {},
    reason?: string,
  ): Promise<void> {
    const maxAttempts = appConfig.maxLoginAttempts;
    const lockedUntil = new Date(
      Date.now() + appConfig.lockoutDurationMinutes * 60 * 1000,
    );
    await this.userRepository
      .createQueryBuilder()
      .update(User)
      .set({
        failed_login_attempts: () => 'COALESCE(failed_login_attempts, 0) + 1',
        locked_until: () =>
          'CASE WHEN COALESCE(failed_login_attempts, 0) + 1 >= :maxAttempts THEN :lockedUntil ELSE locked_until END',
      })
      .where('id = :id', { id: user.id, maxAttempts, lockedUntil })
      .execute();
    const updated = await this.userRepository.findOne({
      where: { id: user.id },
      select: ['failed_login_attempts'],
    });
    if ((updated?.failed_login_attempts || 0) >= maxAttempts) {
      this.logger.warn(
        `Account locked due to too many failed attempts${reason ? ` (${reason})` : ''}: ${user.email}`,
      );
    }
    await this.logAuthEvent(user, 'auth.login_failed', options);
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
