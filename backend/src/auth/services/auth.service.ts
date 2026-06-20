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
import { Repository, MoreThan, Between, LessThan } from 'typeorm';
import { JwtService } from '@nestjs/jwt';
import { v4 as uuidv4 } from 'uuid';
import * as crypto from 'crypto';
import * as speakeasy from 'speakeasy';
import * as QRCode from 'qrcode';

import { appConfig } from '../../config/app.config';
import {
  hashPassword,
  verifyPassword,
  generateToken,
  generateOTP,
} from '../../utils/hash.util';
import { JwtUtil, JwtPayload, JwtTokenPair } from '../../utils/jwt.util';
import { User } from '../../iam/entities/user.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { Session } from '../entities/session.entity';
import { Invitation } from '../entities/invitation.entity';
import { EmailVerification } from '../entities/email-verification.entity';
import { PasswordReset } from '../entities/password-reset.entity';
import { Subscription } from '../../subscription/entities/subscription.entity';
import {
  FOUNDING_PRO_TRIAL_DAYS,
  FOUNDING_PRO_TRIAL_EMAIL,
  FOUNDING_PRO_TRIAL_SOURCE,
  PLAN_FEATURES,
  PLAN_LIMITS,
  PREMIUM_MONTHLY_REQUEST_LIMIT,
} from '../../subscription/subscription.constants';
import { validateEmail, validatePhone } from '../../utils/validation.util';
import { EmailService } from './email.service';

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
    @InjectRepository(Subscription)
    private readonly subscriptionRepository: Repository<Subscription>,
    private readonly jwtUtil: JwtUtil,
    private readonly emailService: EmailService,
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
    role?: string;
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
    let role = dto.role || 'org_admin';

    // Handle invitation
    if (dto.invitation_token) {
      const invitation = await this.invitationRepository.findOne({
        where: { token: dto.invitation_token, status: 'pending' },
      });

      if (!invitation) {
        throw new BadRequestException('Invalid or expired invitation');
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

      role = invitation.role;
      invitation.status = 'accepted';
      invitation.accepted_at = new Date();
      await this.invitationRepository.save(invitation);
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

        // Create company profile
        const profileId = uuidv4();
        await this.organizationRepository
          .query(
            `INSERT INTO company_profiles (id, org_id, company_name, status) VALUES ($1, $2, $3, 'draft')`,
            [profileId, organization.id, dto.organization_name],
          )
          .catch((err) => {
            this.logger.error(
              `Failed to create company profile: ${err.message}`,
            );
          });
      } else {
        // Personal user account: no company yet
        // User will create company later via Ecosystem Profile > Business Identity
        organization = this.organizationRepository.create({
          name: `${dto.first_name} ${dto.last_name} (Personal)`,
          type: 'personal',
          email: dto.email,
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
      phone: dto.phone || null,
      role,
      email_verified: false,
      phone_verified: false,
      status: 'active',
      last_login_at: new Date(),
    });
    const savedUser = await this.userRepository.save(user);
    await this.grantFoundingProTrialIfEligible(
      savedUser.email,
      savedUser.organization_id,
    );

    // Create session and tokens
    const sessionId = uuidv4();
    const tokenPair = this.jwtUtil.generateTokenPair({
      sub: savedUser.id,
      email: savedUser.email,
      organization_id: savedUser.organization_id,
      role: savedUser.role,
      session_id: sessionId,
    });

    const session = this.sessionRepository.create({
      id: sessionId,
      user_id: savedUser.id,
      organization_id: savedUser.organization_id,
      token_hash: crypto
        .createHash('sha256')
        .update(tokenPair.access_token)
        .digest('hex'),
      expires_at: this.getExpiryDate(appConfig.jwtExpiresIn),
    });
    await this.sessionRepository.save(session);

    return {
      user: {
        id: savedUser.id,
        email: savedUser.email,
        organization_id: savedUser.organization_id,
        role: savedUser.role,
        first_name: savedUser.first_name || undefined,
        last_name: savedUser.last_name || undefined,
        phone: savedUser.phone || undefined,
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
      throw new UnauthorizedException('Invalid credentials');
    }

    // Reset failed attempts on successful password
    user.failed_login_attempts = 0;
    user.locked_until = null;

    // Verify 2FA
    if (user.totp_secret) {
      if (!mfaToken) {
        await this.userRepository.save(user);
        return { requires2FA: true } as any;
      }

      const verified = speakeasy.totp.verify({
        secret: user.totp_secret,
        encoding: 'base32',
        token: mfaToken,
        window: 2,
      });

      if (!verified) {
        await this.userRepository.save(user);
        throw new UnauthorizedException('Invalid 2FA code');
      }
    }

    user.last_login_at = new Date();
    const savedUser = await this.userRepository.save(user);

    // Create new session
    const sessionId = uuidv4();
    const tokenPair = this.jwtUtil.generateTokenPair({
      sub: savedUser.id,
      email: savedUser.email,
      organization_id: savedUser.organization_id,
      role: savedUser.role,
      session_id: sessionId,
    });

    const session = this.sessionRepository.create({
      id: sessionId,
      user_id: savedUser.id,
      organization_id: savedUser.organization_id,
      token_hash: crypto
        .createHash('sha256')
        .update(tokenPair.access_token)
        .digest('hex'),
      expires_at: this.getExpiryDate(appConfig.jwtExpiresIn),
    });
    await this.sessionRepository.save(session);

    return {
      user: {
        id: savedUser.id,
        email: savedUser.email,
        organization_id: savedUser.organization_id,
        role: savedUser.role,
        first_name: savedUser.first_name || undefined,
        last_name: savedUser.last_name || undefined,
        phone: savedUser.phone || undefined,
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
    });
    if (!user || user.status === 'suspended' || user.status === 'deactivated') {
      throw new UnauthorizedException('User not found or inactive');
    }

    // Rotate refresh token
    const newSessionId = uuidv4();
    const newTokenPair = this.jwtUtil.generateTokenPair({
      sub: user.id,
      email: user.email,
      organization_id: user.organization_id,
      role: user.role,
      session_id: newSessionId,
    });

    if (payload.session_id) {
      await this.sessionRepository.update(
        { id: payload.session_id, user_id: user.id },
        { is_active: false },
      );
    }

    const session = this.sessionRepository.create({
      id: newSessionId,
      user_id: user.id,
      organization_id: user.organization_id,
      token_hash: crypto
        .createHash('sha256')
        .update(newTokenPair.access_token)
        .digest('hex'),
      expires_at: this.getExpiryDate(appConfig.jwtExpiresIn),
    });
    await this.sessionRepository.save(session);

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
      await this.sessionRepository.delete(sessionId);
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

    const resetEntry = await this.passwordResetRepository.findOne({
      where: { user_id: user.id, token: otp, is_used: false },
    });

    if (!resetEntry) {
      throw new BadRequestException('Invalid or expired reset code');
    }

    if (new Date() > new Date(resetEntry.expires_at)) {
      throw new BadRequestException('Reset code has expired');
    }

    // Mark the OTP as used after a successful verification. The JWT (reset_token)
    // is the single source of truth for the reset session; the OTP itself is
    // single-use. This prevents an attacker who intercepted the OTP from
    // minting multiple JWTs before the user completes the flow.
    resetEntry.is_used = true;
    resetEntry.used_at = new Date();
    await this.passwordResetRepository.save(resetEntry);

    const resetToken = this.jwtUtil.generateResetToken(user.id, user.email);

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
    let payload: { sub: string; email: string; type: string };
    try {
      payload = this.jwtUtil.verifyResetToken(resetToken);
    } catch (err) {
      throw new BadRequestException('Invalid or expired reset session');
    }

    if (payload.type !== 'password-reset') {
      throw new BadRequestException('Invalid reset session');
    }

    if (payload.email.toLowerCase() !== email.toLowerCase()) {
      throw new BadRequestException('Email does not match reset session');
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
    // Delete existing verification records
    await this.emailVerificationRepository.delete({ user_id: user.id });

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
    const verification = await this.emailVerificationRepository.findOne({
      where: { token, is_verified: false },
    });

    if (!verification) {
      throw new BadRequestException('Invalid or expired verification token');
    }

    if (new Date() > new Date(verification.expires_at)) {
      throw new BadRequestException('Verification token has expired');
    }

    verification.is_verified = true;
    verification.verified_at = new Date();
    await this.emailVerificationRepository.save(verification);

    const user = await this.userRepository.findOne({
      where: { id: verification.user_id },
    });
    if (user) {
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
  // 2FA Setup
  // ------------------------------------------------------

  async setup2FA(userId: string): Promise<{ secret: string; qrCode: string }> {
    const user = await this.userRepository
      .createQueryBuilder('user')
      .addSelect('user.totp_secret')
      .where('user.id = :id', { id: userId })
      .getOne();
    if (!user) {
      throw new NotFoundException('User not found');
    }

    const secret = speakeasy.generateSecret({
      name: `${appConfig.emailFrom.split('@')[0]} (${user.email})`,
      issuer: 'IndNetGlobal',
    });

    user.totp_secret = secret.base32;
    await this.userRepository.save(user);

    const qrCode = await QRCode.toDataURL(secret.otpauth_url);

    return { secret: secret.base32, qrCode };
  }

  async verify2FA(
    userId: string,
    code: string,
    rememberDevice: boolean = false,
  ): Promise<{ verified: boolean }> {
    const user = await this.userRepository
      .createQueryBuilder('user')
      .addSelect('user.totp_secret')
      .where('user.id = :id', { id: userId })
      .getOne();
    if (!user || !user.totp_secret) {
      throw new BadRequestException('2FA not enabled');
    }

    const verified = speakeasy.totp.verify({
      secret: user.totp_secret,
      encoding: 'base32',
      token: code,
      window: 2,
    });

    return { verified };
  }

  async disable2FA(userId: string): Promise<void> {
    const user = await this.userRepository
      .createQueryBuilder('user')
      .addSelect('user.totp_secret')
      .where('user.id = :id', { id: userId })
      .getOne();
    if (!user) {
      throw new NotFoundException('User not found');
    }

    user.totp_secret = null;
    await this.userRepository.save(user);
  }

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

    // Mark invitation as accepted
    invitation.status = 'accepted';
    invitation.accepted_at = new Date();
    await this.invitationRepository.save(invitation);

    // Create user
    const passwordHash = await hashPassword(dto.password);
    const user = this.userRepository.create({
      email: invitation.email.toLowerCase(),
      password_hash: passwordHash,
      organization_id: invitation.organization_id,
      first_name: dto.first_name,
      last_name: dto.last_name,
      phone: dto.phone || null,
      role: invitation.role,
      email_verified: true,
      phone_verified: false,
      status: 'active',
      last_login_at: new Date(),
    });
    const savedUser = await this.userRepository.save(user);
    await this.grantFoundingProTrialIfEligible(
      savedUser.email,
      savedUser.organization_id,
    );

    // Create session and tokens
    const sessionId = uuidv4();
    const tokenPair = this.jwtUtil.generateTokenPair({
      sub: savedUser.id,
      email: savedUser.email,
      organization_id: savedUser.organization_id,
      role: savedUser.role,
      session_id: sessionId,
    });

    const session = this.sessionRepository.create({
      id: sessionId,
      user_id: savedUser.id,
      organization_id: savedUser.organization_id,
      token_hash: crypto
        .createHash('sha256')
        .update(tokenPair.access_token)
        .digest('hex'),
      expires_at: new Date(
        Date.now() + this.parseExpiry(appConfig.jwtExpiresIn),
      ),
    });
    await this.sessionRepository.save(session);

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
        department: user.department,
        role: user.role,
        organization_id: user.organization_id,
        address_line: user.address_line,
        city: user.city,
        country: user.country,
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

    // Invalidate all other sessions
    await this.sessionRepository.update(
      { user_id: userId },
      { is_active: false },
    );

    return { message: 'Password changed successfully' };
  }

  // ------------------------------------------------------
  // Helpers
  // ------------------------------------------------------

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

  private async grantFoundingProTrialIfEligible(
    email: string,
    organizationId: string,
  ): Promise<void> {
    const normalizedEmail = email.trim().toLowerCase();
    if (normalizedEmail !== FOUNDING_PRO_TRIAL_EMAIL) return;

    const existing = await this.subscriptionRepository.findOne({
      where: { organization_id: organizationId },
    });
    const existingGrant = existing?.billing?.trial_grant;
    if (
      existingGrant?.source === FOUNDING_PRO_TRIAL_SOURCE &&
      existingGrant?.email === FOUNDING_PRO_TRIAL_EMAIL
    ) {
      return;
    }

    if (
      existing &&
      existing.plan !== 'free' &&
      existing.status === 'active' &&
      Number(existing.billing?.amount || 0) > 0
    ) {
      return;
    }

    const now = new Date();
    const trialEndDate = new Date(now);
    trialEndDate.setDate(trialEndDate.getDate() + FOUNDING_PRO_TRIAL_DAYS);
    const periodStart = this.toDateOnly(now);
    const periodEnd = this.toDateOnly(trialEndDate);

    const subscription =
      existing ||
      this.subscriptionRepository.create({
        organization_id: organizationId,
      });
    subscription.plan = 'premium';
    subscription.status = 'trial';
    subscription.start_date = periodStart;
    subscription.end_date = periodEnd;
    subscription.features = PLAN_FEATURES.premium;
    subscription.limits = PLAN_LIMITS.premium;
    subscription.billing = {
      plan_id: 'premium',
      amount: 0,
      currency: 'INR',
      interval: 'monthly',
      next_billing_date: periodEnd,
      purchased_at: now.toISOString(),
      current_period_start: periodStart,
      current_period_end: periodEnd,
      paid_until: periodEnd,
      trial_end: periodEnd,
      trial_grant: {
        source: FOUNDING_PRO_TRIAL_SOURCE,
        email: FOUNDING_PRO_TRIAL_EMAIL,
        granted_at: now.toISOString(),
        duration_days: FOUNDING_PRO_TRIAL_DAYS,
        request_limit_per_month: PREMIUM_MONTHLY_REQUEST_LIMIT,
      },
    };
    subscription.notes =
      'Founding Pro trial: 1Cr requests/month for one month.';
    await this.subscriptionRepository.save(subscription);
    this.logger.log(
      `Founding Pro trial granted for ${normalizedEmail} on organization ${organizationId}`,
    );
  }

  private toDateOnly(date: Date): string {
    return date.toISOString().split('T')[0];
  }
}
