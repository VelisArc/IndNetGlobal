import {
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { createHash, createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import * as speakeasy from 'speakeasy';
import { EntityManager, In, IsNull, LessThan, MoreThan, Not, Repository } from 'typeorm';
import { v4 as uuidv4 } from 'uuid';
import { User } from '../../iam/entities/user.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { WORKSPACE_OWNER_ROLES, lockLifecycleUser, setUserLifecycleStatus } from '../../iam/user-lifecycle';
import { AuditService } from '../../audit/audit.service';
import { coordinatedTransaction } from '../../utils/database-transaction';
import { verifyPassword } from '../../utils/hash.util';
import { JwtUtil } from '../../utils/jwt.util';
import { appConfig } from '../../config/app.config';
import { EmailService } from './email.service';
import { PasswordReset } from '../entities/password-reset.entity';
import { EmailVerification } from '../entities/email-verification.entity';
import { Session } from '../entities/session.entity';
import { RegistrationOtp } from '../entities/registration-otp.entity';
import { ApiKey } from '../entities/api-key.entity';
import {
  AccountDeletionPurpose,
  AccountDeletionRequest,
} from '../entities/account-deletion-request.entity';
import {
  BackupCodeEntity,
  RecentLoginAttemptEntity,
  SuspiciousActivityEntity,
  UserDeviceEntity,
} from '../entities/security.entity';
import { AuthResult } from './auth.service';

export const DAY_MS = 86_400_000;
export const GRACE_PERIOD_DAYS = 30;
export const RETENTION_DAYS_AFTER_DELETION = 180;
export const OTP_TTL_MS = 10 * 60_000;
export const OTP_COOLDOWN_MS = 60_000;
export const OTP_HOURLY_LIMIT = 5;
export const MAX_OTP_ATTEMPTS = 5;

const PLATFORM_OWNER_ROLES = ['owner', 'super_admin'];

export interface RequestMeta {
  ip?: string;
  userAgent?: string;
}

export function maskEmailAddress(email: string): string {
  const clean = String(email || '').trim();
  const at = clean.indexOf('@');
  if (at <= 0) return '***';
  const local = clean.slice(0, at);
  const domain = clean.slice(at + 1);
  const visible = local.length <= 2 ? local[0] : local.slice(0, 2);
  return `${visible}${'*'.repeat(Math.max(local.length - visible.length, 2))}@${domain}`;
}

export function generateSixDigitOtp(): string {
  return String(randomInt(100000, 1000000));
}

function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * DAY_MS);
}

/**
 * Full OTP-verified account deletion lifecycle:
 *  1. Request deletion -> sends 6-digit OTP to verified email.
 *  2. Confirm OTP (+ 2FA if enabled) -> immediately deactivates account,
 *     revokes sessions & API keys, blocks all access, preserves data.
 *  3. Days 1–30: user may self-reactivate on /login via email OTP.
 *  4. Day 30: scheduled sweep marks status = 'deleted', locks self-reactivation,
 *     starts 180-day Customer Support recovery retention window.
 *  5. After 180 days post-deletion: scheduled sweep permanently purges personal
 *     account data from the database.
 */
@Injectable()
export class PrivacyDeletionService {
  private readonly logger = new Logger(PrivacyDeletionService.name);

  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(Organization) private readonly orgs: Repository<Organization>,
    @InjectRepository(AccountDeletionRequest)
    private readonly requests: Repository<AccountDeletionRequest>,
    private readonly email: EmailService,
    private readonly audit: AuditService,
    private readonly jwtUtil: JwtUtil,
  ) {}

  private hashOtp(userId: string, purpose: AccountDeletionPurpose, otp: string): string {
    return createHmac('sha256', appConfig.jwtSecret)
      .update(`indnet:account-lifecycle-otp:v1:${purpose}:${userId}:${String(otp).trim()}`)
      .digest('hex');
  }

  private otpMatches(
    storedHash: string | null | undefined,
    userId: string,
    purpose: AccountDeletionPurpose,
    suppliedOtp: string,
  ): boolean {
    if (!storedHash || !/^\d{6}$/.test(String(suppliedOtp || '').trim())) return false;
    const expected = Buffer.from(storedHash, 'utf8');
    const actual = Buffer.from(this.hashOtp(userId, purpose, suppliedOtp), 'utf8');
    return expected.length === actual.length && timingSafeEqual(expected, actual);
  }

  private cleanText(value: unknown, max: number): string | null {
    if (typeof value !== 'string') return null;
    const trimmed = value.trim();
    return trimmed ? trimmed.slice(0, max) : null;
  }

  private async checkOwnershipConstraint(
    manager: EntityManager,
    user: User,
  ): Promise<{ blocked: boolean; message: string | null; willDeactivateOrg: boolean }> {
    const userRepo = manager.getRepository(User);
    if (PLATFORM_OWNER_ROLES.includes(user.role)) {
      const otherOwners = await userRepo
        .createQueryBuilder('u')
        .where('u.status = :status', { status: 'active' })
        .andWhere('u.id != :id', { id: user.id })
        .andWhere('u.role IN (:...roles)', { roles: PLATFORM_OWNER_ROLES })
        .getCount();
      if (otherOwners === 0) {
        return {
          blocked: true,
          message: 'Transfer platform owner access to another active owner before deleting this account.',
          willDeactivateOrg: false,
        };
      }
      return { blocked: false, message: null, willDeactivateOrg: false };
    }

    const otherActiveMembers = await userRepo
      .createQueryBuilder('u')
      .where('u.organization_id = :orgId', { orgId: user.organization_id })
      .andWhere('u.status = :status', { status: 'active' })
      .andWhere('u.id != :id', { id: user.id })
      .getCount();

    if (otherActiveMembers === 0) {
      return { blocked: false, message: null, willDeactivateOrg: true };
    }

    if (WORKSPACE_OWNER_ROLES.includes(user.role)) {
      const otherActiveOwners = await userRepo
        .createQueryBuilder('u')
        .where('u.organization_id = :orgId', { orgId: user.organization_id })
        .andWhere('u.status = :status', { status: 'active' })
        .andWhere('u.id != :id', { id: user.id })
        .andWhere('u.role IN (:...roles)', { roles: WORKSPACE_OWNER_ROLES })
        .getCount();
      if (otherActiveOwners === 0) {
        return {
          blocked: true,
          message: 'Transfer workspace ownership to another active team member before deleting your account.',
          willDeactivateOrg: false,
        };
      }
    }

    return { blocked: false, message: null, willDeactivateOrg: false };
  }

  private async assertOtpSendAllowed(userId: string, purpose: AccountDeletionPurpose): Promise<void> {
    const latest = await this.requests.findOne({
      where: { user_id: userId, purpose },
      order: { created_at: 'DESC' },
    });
    if (latest) {
      const elapsed = Date.now() - new Date(latest.created_at).getTime();
      if (elapsed < OTP_COOLDOWN_MS) {
        const wait = Math.ceil((OTP_COOLDOWN_MS - elapsed) / 1000);
        throw new HttpException(
          `Please wait ${wait}s before requesting another OTP.`,
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
    }

    const hourlyCount = await this.requests.count({
      where: {
        user_id: userId,
        purpose,
        created_at: MoreThan(new Date(Date.now() - 60 * 60_000)),
      },
    });
    if (hourlyCount >= OTP_HOURLY_LIMIT) {
      throw new HttpException(
        'Too many verification codes requested. Please try again in an hour.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }

  private async supersedePendingOtps(userId: string, purpose: AccountDeletionPurpose): Promise<void> {
    await this.requests.update(
      { user_id: userId, purpose, status: 'otp_sent' },
      { status: 'superseded', otp_hash: null },
    );
  }

  async getDeletionStatus(userId: string) {
    const user = await this.users
      .createQueryBuilder('u')
      .addSelect('u.totp_secret')
      .where('u.id = :id', { id: userId })
      .getOne();
    if (!user) throw new NotFoundException('Account not found');

    const org = await this.orgs.findOne({ where: { id: user.organization_id } });
    const ownership = await this.checkOwnershipConstraint(this.users.manager, user);
    const pendingOtp = await this.requests.findOne({
      where: { user_id: userId, purpose: 'deletion', status: 'otp_sent' },
      order: { created_at: 'DESC' },
    });
    const hasLiveOtp = Boolean(
      pendingOtp?.otp_expires_at && new Date(pendingOtp.otp_expires_at).getTime() > Date.now(),
    );
    const latestRequest = await this.requests.findOne({
      where: { user_id: userId, purpose: 'deletion' },
      order: { created_at: 'DESC' },
    });
    const resendAfterSeconds = latestRequest
      ? Math.max(0, Math.ceil((OTP_COOLDOWN_MS - (Date.now() - new Date(latestRequest.created_at).getTime())) / 1000))
      : 0;

    return {
      status: user.status,
      email_masked: maskEmailAddress(user.email),
      email_verified: Boolean(user.email_verified),
      email_delivery_configured: this.email.getConfig().configured,
      requires_2fa: Boolean(user.totp_secret),
      organization_type: org?.type || null,
      organization_name: org?.name || null,
      will_deactivate_organization: ownership.willDeactivateOrg,
      can_request_deletion:
        user.status === 'active' && Boolean(user.email_verified) && !ownership.blocked,
      blocked_reason: !user.email_verified
        ? 'Verify your email address first so we can send an OTP confirmation.'
        : ownership.blocked
          ? ownership.message
          : null,
      policy: {
        grace_period_days: GRACE_PERIOD_DAYS,
        retention_days_after_deletion: RETENTION_DAYS_AFTER_DELETION,
        otp_ttl_seconds: Math.floor(OTP_TTL_MS / 1000),
      },
      pending_otp: hasLiveOtp
        ? {
            expires_at: pendingOtp!.otp_expires_at,
            expires_in_seconds: Math.max(
              0,
              Math.ceil((new Date(pendingOtp!.otp_expires_at!).getTime() - Date.now()) / 1000),
            ),
            attempts_remaining: Math.max(0, MAX_OTP_ATTEMPTS - (pendingOtp!.otp_attempts || 0)),
          }
        : null,
      resend_after_seconds: resendAfterSeconds,
      deletion_requested_at: user.deletion_requested_at || null,
      deactivated_at: user.deactivated_at || null,
      scheduled_deletion_at: user.scheduled_deletion_at || null,
      deletion_applied_at: user.deletion_applied_at || null,
      permanent_purge_at: user.permanent_purge_at || null,
    };
  }

  /** Backward-compatible alias for `/auth/gdpr/delete/request`. */
  async request(userId: string) {
    return this.requestDeletionOtp(userId);
  }

  async requestDeletionOtp(
    userId: string,
    payload: { reason?: string; feedback?: string } = {},
    meta: RequestMeta = {},
  ) {
    const user = await this.users.findOne({ where: { id: userId, status: 'active' } });
    if (!user) {
      throw new ConflictException('Account is not active.');
    }
    if (!user.email_verified || !user.email) {
      throw new ConflictException(
        'A verified email address is required to verify your deletion request with OTP. Please verify your email in Account Profile first.',
      );
    }

    const ownership = await this.checkOwnershipConstraint(this.users.manager, user);
    if (ownership.blocked) {
      throw new ConflictException(ownership.message);
    }

    if (!this.email.getConfig().configured) {
      throw new ServiceUnavailableException(
        'Verification email service is currently unavailable. Please contact support.',
      );
    }

    await this.assertOtpSendAllowed(user.id, 'deletion');
    await this.supersedePendingOtps(user.id, 'deletion');

    const otp = generateSixDigitOtp();
    const expiresAt = new Date(Date.now() + OTP_TTL_MS);
    const reqRow = this.requests.create({
      user_id: user.id,
      organization_id: user.organization_id,
      email: user.email.toLowerCase(),
      purpose: 'deletion',
      status: 'otp_sent',
      otp_hash: this.hashOtp(user.id, 'deletion', otp),
      otp_attempts: 0,
      otp_expires_at: expiresAt,
      reason: this.cleanText(payload.reason, 255),
      feedback: this.cleanText(payload.feedback, 2000),
      requested_ip: this.cleanText(meta.ip, 64),
      requested_user_agent: this.cleanText(meta.userAgent, 500),
    });
    const saved = await this.requests.save(reqRow);

    // Ensure only one live OTP row exists if concurrent requests raced.
    await this.requests
      .createQueryBuilder()
      .update(AccountDeletionRequest)
      .set({ status: 'superseded', otp_hash: null })
      .where('user_id = :userId AND purpose = :purpose AND status = :status AND id != :id', {
        userId: user.id,
        purpose: 'deletion',
        status: 'otp_sent',
        id: saved.id,
      })
      .execute();

    const sent = await this.email
      .sendAccountDeletionOtpEmail(user.email, otp, user.first_name)
      .catch((err) => {
        this.logger.error(`Account deletion OTP email failed: ${err?.message || err}`);
        return false;
      });
    if (!sent) {
      await this.requests.delete({ id: saved.id });
      throw new ServiceUnavailableException('Could not send OTP email. Please try again in a moment.');
    }

    await this.audit.log({
      organization_id: user.organization_id,
      actor_user_id: user.id,
      action: 'account.deletion_otp_sent',
      resource_type: 'user',
      resource_id: user.id,
      ip_address: meta.ip,
      metadata: { email_masked: maskEmailAddress(user.email) },
    });

    return {
      sent: true,
      email_masked: maskEmailAddress(user.email),
      expires_in_seconds: Math.floor(OTP_TTL_MS / 1000),
      resend_after_seconds: Math.floor(OTP_COOLDOWN_MS / 1000),
      grace_period_days: GRACE_PERIOD_DAYS,
      retention_days_after_deletion: RETENTION_DAYS_AFTER_DELETION,
    };
  }

  /** Backward-compatible alias for `/auth/gdpr/delete`. */
  async confirm(userId: string, token: unknown, mfaCode?: unknown) {
    return this.confirmDeletion(userId, {
      otp: typeof token === 'string' ? token : '',
      mfaCode: typeof mfaCode === 'string' ? mfaCode : undefined,
    });
  }

  async confirmDeletion(
    userId: string,
    payload: { otp: string; mfaCode?: string; reason?: string; feedback?: string },
    meta: RequestMeta = {},
  ) {
    const suppliedOtp = String(payload.otp || '').trim();
    if (!/^\d{6}$/.test(suppliedOtp)) {
      throw new BadRequestException('Enter the 6-digit OTP sent to your email.');
    }

    const now = new Date();
    const outcome = await coordinatedTransaction(this.users.manager, async (manager) => {
      const userRepo = manager.getRepository(User);
      const orgRepo = manager.getRepository(Organization);
      const reqRepo = manager.getRepository(AccountDeletionRequest);

      const initial = await userRepo.findOne({ where: { id: userId } });
      if (!initial) throw new UnauthorizedException('Account unavailable.');

      const orgQuery = orgRepo
        .createQueryBuilder('org')
        .where('org.id = :id', { id: initial.organization_id });
      if (manager.connection.options.type === 'postgres') orgQuery.setLock('pessimistic_write');
      const org = await orgQuery.getOne();
      if (!org) throw new ConflictException('Workspace unavailable.');

      const userQuery = userRepo
        .createQueryBuilder('u')
        .addSelect('u.totp_secret')
        .where('u.id = :id', { id: userId });
      if (manager.connection.options.type === 'postgres') userQuery.setLock('pessimistic_write');
      const user = await userQuery.getOne();
      if (!user || user.status !== 'active' || !user.email_verified) {
        throw new UnauthorizedException('Account is not eligible for deletion.');
      }

      const pending = await reqRepo.findOne({
        where: { user_id: userId, purpose: 'deletion', status: 'otp_sent' },
        order: { created_at: 'DESC' },
      });
      if (!pending || !pending.otp_hash) {
        throw new BadRequestException('No active deletion OTP found. Request a new OTP first.');
      }
      if (pending.otp_expires_at && new Date(pending.otp_expires_at).getTime() <= now.getTime()) {
        await reqRepo.update(pending.id, { status: 'expired', otp_hash: null });
        throw new BadRequestException('This OTP has expired. Request a new one.');
      }
      if ((pending.otp_attempts || 0) >= MAX_OTP_ATTEMPTS) {
        await reqRepo.update(pending.id, { status: 'expired', otp_hash: null });
        throw new HttpException(
          'Too many incorrect OTP attempts. Request a new OTP.',
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }

      if (!this.otpMatches(pending.otp_hash, user.id, 'deletion', suppliedOtp)) {
        const nextAttempts = (pending.otp_attempts || 0) + 1;
        await reqRepo.update(pending.id, {
          otp_attempts: nextAttempts,
          ...(nextAttempts >= MAX_OTP_ATTEMPTS ? { status: 'expired', otp_hash: null } : {}),
        });
        const remaining = Math.max(0, MAX_OTP_ATTEMPTS - nextAttempts);
        throw new UnauthorizedException(
          remaining > 0
            ? `Invalid OTP code. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.`
            : 'Too many incorrect OTP attempts. Request a new OTP.',
        );
      }

      if (user.totp_secret) {
        const code = String(payload.mfaCode || '').trim();
        if (
          !/^\d{6}$/.test(code) ||
          !speakeasy.totp.verify({
            secret: user.totp_secret,
            encoding: 'base32',
            token: code,
            window: 1,
          })
        ) {
          throw new UnauthorizedException('A valid 6-digit authenticator code is required.');
        }
      }

      const ownership = await this.checkOwnershipConstraint(manager, user);
      if (ownership.blocked) {
        throw new ConflictException(ownership.message);
      }

      const scheduledDeletionAt = addDays(now, GRACE_PERIOD_DAYS);
      const permanentPurgeAt = addDays(scheduledDeletionAt, RETENTION_DAYS_AFTER_DELETION);
      const reason = this.cleanText(payload.reason, 255) || pending.reason;
      const feedback = this.cleanText(payload.feedback, 2000) || pending.feedback;

      const revoked = await setUserLifecycleStatus(manager, user.id, 'deactivated');
      const postgres = manager.connection.options.type === 'postgres';
      const p = (i: number) => (postgres ? `$${i}` : '?');
      const d = (val: Date) => (postgres ? val : val.toISOString());
      await manager.query(
        `UPDATE iam_users
         SET deletion_requested_at = ${p(1)},
             deactivated_at = ${p(2)},
             scheduled_deletion_at = ${p(3)},
             deletion_applied_at = NULL,
             permanent_purge_at = ${p(4)},
             deletion_reason = ${p(5)},
             updated_at = CURRENT_TIMESTAMP
         WHERE id = ${p(6)}`,
        [d(now), d(now), d(scheduledDeletionAt), d(permanentPurgeAt), reason, user.id],
      );

      let orgDeactivated = false;
      const orgStatusBefore = org.status;
      if (
        ownership.willDeactivateOrg &&
        !['suspended', 'blocked', 'deactivated', 'deleted'].includes(String(org.status || '').toLowerCase())
      ) {
        await orgRepo.update(org.id, { status: 'deactivated' });
        orgDeactivated = true;
      }

      await reqRepo.update(pending.id, {
        status: 'confirmed_deactivated',
        otp_hash: null,
        otp_verified_at: now,
        reason,
        feedback,
        org_status_before_deletion: orgStatusBefore,
        org_deactivated_with_user: orgDeactivated,
        scheduled_deletion_at: scheduledDeletionAt,
        permanent_purge_at: permanentPurgeAt,
        requested_ip: this.cleanText(meta.ip, 64) || pending.requested_ip,
        requested_user_agent: this.cleanText(meta.userAgent, 500) || pending.requested_user_agent,
      });

      await this.audit.log(
        {
          organization_id: user.organization_id,
          actor_user_id: user.id,
          action: 'account.deletion_confirmed',
          resource_type: 'user',
          resource_id: user.id,
          ip_address: meta.ip,
          metadata: {
            ...revoked,
            otp_verified: true,
            grace_period_days: GRACE_PERIOD_DAYS,
            retention_days_after_deletion: RETENTION_DAYS_AFTER_DELETION,
            scheduled_deletion_at: scheduledDeletionAt.toISOString(),
            permanent_purge_at: permanentPurgeAt.toISOString(),
            org_deactivated_with_user: orgDeactivated,
            reason,
          },
        },
        manager,
      );

      return {
        email: user.email,
        first_name: user.first_name,
        scheduled_deletion_at: scheduledDeletionAt,
        permanent_purge_at: permanentPurgeAt,
      };
    });

    void this.email
      .sendAccountDeactivatedEmail(
        outcome.email,
        outcome.scheduled_deletion_at,
        outcome.permanent_purge_at,
        outcome.first_name,
      )
      .catch((err) => {
        this.logger.warn(`Deactivation confirmation email failed: ${err?.message || err}`);
      });

    return {
      deactivated: true,
      deleted: false,
      anonymized: false,
      status: 'deactivated',
      grace_period_days: GRACE_PERIOD_DAYS,
      retention_days_after_deletion: RETENTION_DAYS_AFTER_DELETION,
      scheduled_deletion_at: outcome.scheduled_deletion_at.toISOString(),
      permanent_purge_at: outcome.permanent_purge_at.toISOString(),
      message:
        'Your account has been deactivated for 30 days. Reactivate anytime within 30 days by signing in and verifying an OTP.',
    };
  }

  private async verifyEligibleForSelfReactivation(email: string, password: string) {
    const normalizedEmail = String(email || '').trim().toLowerCase();
    const user = await this.users
      .createQueryBuilder('u')
      .addSelect('u.password_hash')
      .addSelect('u.totp_secret')
      .leftJoinAndSelect('u.organization', 'organization')
      .where('u.email = :email', { email: normalizedEmail })
      .getOne();

    if (!user || !(await verifyPassword(password, user.password_hash))) {
      throw new UnauthorizedException('Invalid credentials');
    }

    if (user.status === 'active') {
      throw new ConflictException('This account is already active. Please sign in normally.');
    }
    if (user.status === 'suspended') {
      throw new UnauthorizedException('Account suspended. Contact Customer Support.');
    }
    if (
      user.status === 'deleted' ||
      (user.status === 'deactivated' &&
        user.scheduled_deletion_at &&
        new Date(user.scheduled_deletion_at).getTime() <= Date.now())
    ) {
      throw new UnauthorizedException({
        code: 'ACCOUNT_DELETED',
        message:
          'Account deletion has been applied after the 30-day window. Please contact Customer Support to recover your account within the 180-day retention period.',
        can_self_reactivate: false,
        deletion_applied_at: user.deletion_applied_at || user.scheduled_deletion_at || null,
        permanent_purge_at: user.permanent_purge_at || null,
      });
    }
    if (user.status !== 'deactivated' || !user.deletion_requested_at || !user.scheduled_deletion_at) {
      throw new UnauthorizedException({
        code: 'ACCOUNT_DEACTIVATED_BY_ADMIN',
        message: 'This account was deactivated by an administrator. Contact Customer Support to reactivate.',
        can_self_reactivate: false,
      });
    }

    return user;
  }

  async requestReactivationOtp(email: string, password: string, meta: RequestMeta = {}) {
    const user = await this.verifyEligibleForSelfReactivation(email, password);

    if (!this.email.getConfig().configured) {
      throw new ServiceUnavailableException(
        'Verification email service is currently unavailable. Please contact support.',
      );
    }

    await this.assertOtpSendAllowed(user.id, 'reactivation');
    await this.supersedePendingOtps(user.id, 'reactivation');

    const otp = generateSixDigitOtp();
    const expiresAt = new Date(Date.now() + OTP_TTL_MS);
    const saved = await this.requests.save(
      this.requests.create({
        user_id: user.id,
        organization_id: user.organization_id,
        email: user.email.toLowerCase(),
        purpose: 'reactivation',
        status: 'otp_sent',
        otp_hash: this.hashOtp(user.id, 'reactivation', otp),
        otp_attempts: 0,
        otp_expires_at: expiresAt,
        requested_ip: this.cleanText(meta.ip, 64),
        requested_user_agent: this.cleanText(meta.userAgent, 500),
      }),
    );

    const sent = await this.email
      .sendAccountReactivationOtpEmail(user.email, otp, user.first_name)
      .catch((err) => {
        this.logger.error(`Reactivation OTP email failed: ${err?.message || err}`);
        return false;
      });
    if (!sent) {
      await this.requests.delete({ id: saved.id });
      throw new ServiceUnavailableException('Could not send reactivation OTP email. Please try again.');
    }

    return {
      sent: true,
      email_masked: maskEmailAddress(user.email),
      expires_in_seconds: Math.floor(OTP_TTL_MS / 1000),
      resend_after_seconds: Math.floor(OTP_COOLDOWN_MS / 1000),
      requires_2fa: Boolean(user.totp_secret),
    };
  }

  async confirmReactivation(
    email: string,
    password: string,
    otp: string,
    mfaToken?: string,
    meta: RequestMeta = {},
  ): Promise<AuthResult> {
    const suppliedOtp = String(otp || '').trim();
    if (!/^\d{6}$/.test(suppliedOtp)) {
      throw new BadRequestException('Enter the 6-digit reactivation OTP sent to your email.');
    }

    const verifiedUser = await this.verifyEligibleForSelfReactivation(email, password);
    const now = new Date();

    const restored = await coordinatedTransaction(this.users.manager, async (manager) => {
      const userRepo = manager.getRepository(User);
      const orgRepo = manager.getRepository(Organization);
      const reqRepo = manager.getRepository(AccountDeletionRequest);

      const userQuery = userRepo
        .createQueryBuilder('u')
        .addSelect('u.totp_secret')
        .where('u.id = :id', { id: verifiedUser.id });
      if (manager.connection.options.type === 'postgres') userQuery.setLock('pessimistic_write');
      const user = await userQuery.getOne();

      if (
        !user ||
        user.status !== 'deactivated' ||
        !user.deletion_requested_at ||
        !user.scheduled_deletion_at ||
        new Date(user.scheduled_deletion_at).getTime() <= now.getTime()
      ) {
        throw new UnauthorizedException('Account is no longer eligible for self-service reactivation.');
      }

      const pendingOtp = await reqRepo.findOne({
        where: { user_id: user.id, purpose: 'reactivation', status: 'otp_sent' },
        order: { created_at: 'DESC' },
      });
      if (!pendingOtp || !pendingOtp.otp_hash) {
        throw new BadRequestException('No active reactivation OTP found. Request a new OTP first.');
      }
      if (pendingOtp.otp_expires_at && new Date(pendingOtp.otp_expires_at).getTime() <= now.getTime()) {
        await reqRepo.update(pendingOtp.id, { status: 'expired', otp_hash: null });
        throw new BadRequestException('This reactivation OTP has expired. Request a new one.');
      }
      if ((pendingOtp.otp_attempts || 0) >= MAX_OTP_ATTEMPTS) {
        await reqRepo.update(pendingOtp.id, { status: 'expired', otp_hash: null });
        throw new HttpException('Too many incorrect OTP attempts. Request a new OTP.', HttpStatus.TOO_MANY_REQUESTS);
      }

      if (!this.otpMatches(pendingOtp.otp_hash, user.id, 'reactivation', suppliedOtp)) {
        const nextAttempts = (pendingOtp.otp_attempts || 0) + 1;
        await reqRepo.update(pendingOtp.id, {
          otp_attempts: nextAttempts,
          ...(nextAttempts >= MAX_OTP_ATTEMPTS ? { status: 'expired', otp_hash: null } : {}),
        });
        const remaining = Math.max(0, MAX_OTP_ATTEMPTS - nextAttempts);
        throw new UnauthorizedException(
          remaining > 0
            ? `Invalid OTP code. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.`
            : 'Too many incorrect OTP attempts. Request a new OTP.',
        );
      }

      if (user.totp_secret) {
        const code = String(mfaToken || '').trim();
        if (
          !/^\d{6}$/.test(code) ||
          !speakeasy.totp.verify({
            secret: user.totp_secret,
            encoding: 'base32',
            token: code,
            window: 2,
          })
        ) {
          throw new UnauthorizedException('A valid 6-digit authenticator code is required.');
        }
      }

      await reqRepo.update(pendingOtp.id, {
        status: 'cancelled_by_reactivation',
        otp_hash: null,
        otp_verified_at: now,
        restored_at: now,
      });

      const activeDeletion = await reqRepo.findOne({
        where: { user_id: user.id, purpose: 'deletion', status: 'confirmed_deactivated' },
        order: { created_at: 'DESC' },
      });
      if (activeDeletion) {
        await reqRepo.update(activeDeletion.id, {
          status: 'cancelled_by_reactivation',
          restored_at: now,
        });
        if (activeDeletion.org_deactivated_with_user) {
          const restoreOrgStatus = activeDeletion.org_status_before_deletion || 'personal';
          await orgRepo.update(user.organization_id, { status: restoreOrgStatus });
        }
      }

      await setUserLifecycleStatus(manager, user.id, 'active');
      const postgres = manager.connection.options.type === 'postgres';
      const p = (i: number) => (postgres ? `$${i}` : '?');
      const d = (val: Date) => (postgres ? val : val.toISOString());
      await manager.query(
        `UPDATE iam_users
         SET deletion_requested_at = NULL,
             deactivated_at = NULL,
             scheduled_deletion_at = NULL,
             deletion_applied_at = NULL,
             permanent_purge_at = NULL,
             deletion_reason = NULL,
             failed_login_attempts = 0,
             locked_until = NULL,
             last_login_at = ${p(1)},
             updated_at = CURRENT_TIMESTAMP
         WHERE id = ${p(2)}`,
        [d(now), user.id],
      );

      const refreshed = await userRepo.findOneByOrFail({ id: user.id });

      const sessionId = uuidv4();
      const refreshExpiresIn = appConfig.jwtRefreshExpiresIn;
      const tokenPair = this.jwtUtil.generateTokenPair(
        {
          sub: refreshed.id,
          email: refreshed.email,
          organization_id: refreshed.organization_id,
          role: refreshed.role,
          credential_version: refreshed.credential_version ?? 1,
          session_id: sessionId,
        },
        { session_id: sessionId, refresh_expires_in: refreshExpiresIn },
      );

      const sessionRepo = manager.getRepository(Session);
      await sessionRepo.save(
        sessionRepo.create({
          id: sessionId,
          user_id: refreshed.id,
          organization_id: refreshed.organization_id,
          token_hash: createHash('sha256')
            .update(tokenPair.access_token)
            .digest('hex'),
          ip_address: this.cleanText(meta.ip, 100) || undefined,
          user_agent: this.cleanText(meta.userAgent, 500) || undefined,
          is_active: true,
          expires_at: addDays(now, 7),
          last_activity_at: now,
        }),
      );

      await this.audit.log(
        {
          organization_id: refreshed.organization_id,
          actor_user_id: refreshed.id,
          action: 'account.reactivated',
          resource_type: 'user',
          resource_id: refreshed.id,
          ip_address: meta.ip,
          metadata: { otp_verified: true, org_restored: Boolean(activeDeletion?.org_deactivated_with_user) },
        },
        manager,
      );

      return {
        user: {
          id: refreshed.id,
          email: refreshed.email,
          organization_id: refreshed.organization_id,
          role: refreshed.role,
          first_name: refreshed.first_name || undefined,
          last_name: refreshed.last_name || undefined,
          phone: refreshed.phone || undefined,
          country_code: refreshed.country_code || undefined,
          address_line: refreshed.address_line || undefined,
          city: refreshed.city || undefined,
          country: refreshed.country || undefined,
          email_verified: Boolean(refreshed.email_verified),
          requires2FA: Boolean(user.totp_secret),
        },
        tokens: tokenPair,
        sessionId,
      };
    });

    void this.email
      .sendAccountReactivatedEmail(restored.user.email, restored.user.first_name)
      .catch((err) => {
        this.logger.warn(`Account reactivated email failed: ${err?.message || err}`);
      });

    return restored;
  }

  /**
   * Called by Platform Support / Admin to restore a deactivated OR soft-deleted
   * user account before the 180-day permanent database purge runs.
   */
  async restoreAccountBySupport(
    userId: string,
    actor: { id: string; organization_id: string },
    note?: string,
  ) {
    const cleanNote = this.cleanText(note, 1000);
    const now = new Date();

    const restored = await coordinatedTransaction(this.users.manager, async (manager) => {
      const user = await lockLifecycleUser(manager, userId);
      if (!user) throw new NotFoundException('User not found or already permanently purged.');
      if (PLATFORM_OWNER_ROLES.includes(user.role) || String(user.role || '').startsWith('platform_')) {
        throw new BadRequestException('Platform accounts must be managed from Platform Team.');
      }

      const reqRepo = manager.getRepository(AccountDeletionRequest);
      const orgRepo = manager.getRepository(Organization);
      const previousStatus = user.status;

      const activeDeletions = await reqRepo.find({
        where: {
          user_id: user.id,
          purpose: 'deletion',
          status: In(['confirmed_deactivated', 'deletion_applied']),
        },
        order: { created_at: 'DESC' },
      });

      let orgRestored = false;
      for (const reqRow of activeDeletions) {
        await reqRepo.update(reqRow.id, {
          status: 'restored_by_support',
          restored_at: now,
          restored_by_user_id: actor.id,
          support_note: cleanNote,
        });
        if (!orgRestored && reqRow.org_deactivated_with_user) {
          await orgRepo.update(user.organization_id, {
            status: reqRow.org_status_before_deletion || 'personal',
          });
          orgRestored = true;
        }
      }

      await reqRepo.update(
        { user_id: user.id, status: 'otp_sent' },
        { status: 'superseded', otp_hash: null },
      );

      await setUserLifecycleStatus(manager, user.id, 'active');
      const postgres = manager.connection.options.type === 'postgres';
      const p = (i: number) => (postgres ? `$${i}` : '?');
      await manager.query(
        `UPDATE iam_users
         SET deletion_requested_at = NULL,
             deactivated_at = NULL,
             scheduled_deletion_at = NULL,
             deletion_applied_at = NULL,
             permanent_purge_at = NULL,
             deletion_reason = NULL,
             failed_login_attempts = 0,
             locked_until = NULL,
             updated_at = CURRENT_TIMESTAMP
         WHERE id = ${p(1)}`,
        [user.id],
      );

      await this.audit.log(
        {
          organization_id: user.organization_id,
          actor_user_id: actor.id,
          action: 'account.restored_by_support',
          resource_type: 'user',
          resource_id: user.id,
          metadata: {
            previous_status: previousStatus,
            org_restored: orgRestored,
            support_note: cleanNote,
            actor_organization_id: actor.organization_id,
          },
        },
        manager,
      );

      return manager.getRepository(User).findOneByOrFail({ id: user.id });
    });

    void this.email
      .sendAccountRestoredBySupportEmail(restored.email, restored.first_name)
      .catch((err) => {
        this.logger.warn(`Support restore email failed: ${err?.message || err}`);
      });

    return {
      restored: true,
      id: restored.id,
      email: restored.email,
      status: restored.status,
      first_name: restored.first_name,
      last_name: restored.last_name,
      role: restored.role,
      organization_id: restored.organization_id,
    };
  }

  /**
   * Scheduled sweep step 1 (called hourly by RetentionService):
   * After 30 days of deactivation without reactivation, apply deletion (`status = 'deleted'`)
   * and start the 180-day Customer Support recovery retention window.
   * No personal data is removed here.
   */
  async applyScheduledDeletions(now: Date = new Date()): Promise<number> {
    const candidates = await this.users.find({
      where: {
        status: 'deactivated',
        deletion_requested_at: Not(IsNull()),
        scheduled_deletion_at: LessThan(now),
      },
      select: { id: true },
      take: 200,
    });

    let applied = 0;
    for (const candidate of candidates) {
      try {
        const result = await coordinatedTransaction(this.users.manager, async (manager) => {
          const user = await lockLifecycleUser(manager, candidate.id);
          if (
            !user ||
            user.status !== 'deactivated' ||
            !user.deletion_requested_at ||
            !user.scheduled_deletion_at ||
            new Date(user.scheduled_deletion_at).getTime() > now.getTime()
          ) {
            return null;
          }

          const permanentPurgeAt = addDays(now, RETENTION_DAYS_AFTER_DELETION);
          const revoked = await setUserLifecycleStatus(manager, user.id, 'deleted');
          const postgres = manager.connection.options.type === 'postgres';
          const p = (i: number) => (postgres ? `$${i}` : '?');
          const d = (val: Date) => (postgres ? val : val.toISOString());
          await manager.query(
            `UPDATE iam_users
             SET deletion_applied_at = ${p(1)},
                 permanent_purge_at = ${p(2)},
                 updated_at = CURRENT_TIMESTAMP
             WHERE id = ${p(3)}`,
            [d(now), d(permanentPurgeAt), user.id],
          );

          await manager.getRepository(AccountDeletionRequest).update(
            { user_id: user.id, purpose: 'deletion', status: 'confirmed_deactivated' },
            {
              status: 'deletion_applied',
              deletion_applied_at: now,
              permanent_purge_at: permanentPurgeAt,
            },
          );

          await this.audit.log(
            {
              organization_id: user.organization_id,
              actor_user_id: user.id,
              action: 'account.deletion_applied',
              resource_type: 'user',
              resource_id: user.id,
              metadata: {
                ...revoked,
                retention_days_after_deletion: RETENTION_DAYS_AFTER_DELETION,
                permanent_purge_at: permanentPurgeAt.toISOString(),
              },
            },
            manager,
          );

          return { email: user.email, first_name: user.first_name, permanentPurgeAt };
        });

        if (result) {
          applied += 1;
          void this.email
            .sendAccountDeletionAppliedEmail(result.email, result.permanentPurgeAt, result.first_name)
            .catch((err) => {
              this.logger.warn(`Deletion applied email failed: ${err?.message || err}`);
            });
        }
      } catch (err) {
        this.logger.error(
          `Failed applying scheduled deletion for user ${candidate.id}: ${err instanceof Error ? err.message : err}`,
        );
      }
    }
    return applied;
  }

  /**
   * Scheduled sweep step 2 (called hourly by RetentionService):
   * Permanently purge users whose 180-day post-deletion retention window has expired.
   * Double-checks `(now - deletion_applied_at) >= 180 days` so data can never be
   * removed prematurely.
   */
  async purgeExpiredDeletedUsers(now: Date = new Date()): Promise<number> {
    const minCutoff = new Date(now.getTime() - RETENTION_DAYS_AFTER_DELETION * DAY_MS);
    const candidates = await this.users.find({
      where: {
        status: 'deleted',
        deletion_applied_at: LessThan(minCutoff),
        permanent_purge_at: LessThan(now),
      },
      select: { id: true },
      take: 100,
    });

    let purged = 0;
    for (const candidate of candidates) {
      try {
        const didPurge = await coordinatedTransaction(this.users.manager, async (manager) => {
          const user = await lockLifecycleUser(manager, candidate.id);
          if (
            !user ||
            user.status !== 'deleted' ||
            !user.deletion_applied_at ||
            !user.permanent_purge_at
          ) {
            return false;
          }
          const appliedAtMs = new Date(user.deletion_applied_at).getTime();
          const purgeAtMs = new Date(user.permanent_purge_at).getTime();
          if (now.getTime() < purgeAtMs || now.getTime() - appliedAtMs < RETENTION_DAYS_AFTER_DELETION * DAY_MS) {
            return false;
          }

          const postgres = manager.connection.options.type === 'postgres';
          const p = (i: number) => (postgres ? `$${i}` : '?');
          const safeExec = async (sql: string, params: any[]) => {
            try {
              await manager.query(sql, params);
            } catch (error: any) {
              const msg = String(error?.message || '').toLowerCase();
              if (msg.includes('does not exist') || msg.includes('no such table')) return;
              throw error;
            }
          };

          const userId = user.id;
          const userEmail = String(user.email || '').toLowerCase();
          const orgId = user.organization_id;

          await manager.getRepository(Session).delete({ user_id: userId });
          await manager.getRepository(ApiKey).delete({ owner_user_id: userId });
          await manager.getRepository(UserDeviceEntity).delete({ user_id: userId });
          await manager.getRepository(BackupCodeEntity).delete({ user_id: userId });
          await manager.getRepository(RecentLoginAttemptEntity).delete({ user_id: userId });
          await manager.getRepository(SuspiciousActivityEntity).delete({ user_id: userId });
          await manager.getRepository(PasswordReset).delete({ user_id: userId });
          await manager.getRepository(EmailVerification).delete({ user_id: userId });
          await manager.getRepository(AccountDeletionRequest).delete({ user_id: userId });
          if (userEmail) {
            await manager.getRepository(RegistrationOtp).delete({ email: userEmail });
          }

          await safeExec(`DELETE FROM notifications WHERE user_id = ${p(1)}`, [userId]);
          await safeExec(`DELETE FROM chat_drafts WHERE user_id = ${p(1)}`, [userId]);
          await safeExec(`DELETE FROM chat_participants WHERE user_id = ${p(1)}`, [userId]);

          await manager.query(`DELETE FROM iam_users WHERE id = ${p(1)}`, [userId]);

          // Remove orphaned solo personal workspace if it has no remaining users and no commercial records.
          if (orgId) {
            const org = await manager.getRepository(Organization).findOne({ where: { id: orgId } });
            if (org && String(org.type || '').toLowerCase() === 'personal') {
              const remainingUsers = await manager.getRepository(User).count({ where: { organization_id: orgId } });
              if (remainingUsers === 0) {
                const countSafe = async (table: string, col: string) => {
                  try {
                    const rows = await manager.query(
                      `SELECT COUNT(*) AS cnt FROM ${table} WHERE ${col} = ${p(1)}`,
                      [orgId],
                    );
                    return Number(rows?.[0]?.cnt || 0);
                  } catch {
                    return 0;
                  }
                };
                const hasRecords =
                  (await countSafe('purchase_orders', 'organization_id')) > 0 ||
                  (await countSafe('marketplace_orders', 'buyer_org_id')) > 0 ||
                  (await countSafe('invoices', 'organization_id')) > 0 ||
                  (await countSafe('payment_transactions', 'organization_id')) > 0;
                if (!hasRecords) {
                  await safeExec(`DELETE FROM company_profiles WHERE org_id = ${p(1)}`, [orgId]);
                  await safeExec(`DELETE FROM iam_organizations WHERE id = ${p(1)}`, [orgId]);
                }
              }
            }
          }

          await this.audit.log(
            {
              organization_id: orgId,
              actor_user_id: null,
              action: 'account.permanently_purged',
              resource_type: 'user',
              resource_id: userId,
              metadata: {
                retention_days_after_deletion: RETENTION_DAYS_AFTER_DELETION,
                deletion_applied_at: new Date(appliedAtMs).toISOString(),
                purged_at: now.toISOString(),
              },
            },
            manager,
          );

          return true;
        });

        if (didPurge) purged += 1;
      } catch (err) {
        this.logger.error(
          `Failed permanently purging user ${candidate.id}: ${err instanceof Error ? err.message : err}`,
        );
      }
    }
    return purged;
  }

  /**
   * Automated lifecycle reminders (called hourly by RetentionService):
   *  - Grace reminder: sent once when <= 5 days remain in the 30-day deactivation window.
   *  - Final purge warning: sent once when <= 10 days remain in the 180-day recovery window.
   */
  async sendLifecycleReminders(now: Date = new Date()): Promise<number> {
    if (!this.email.getConfig().configured) return 0;
    let sentCount = 0;

    // 1. Grace period ending soon (<= 5 days before 30-day deletion applies)
    const graceWindowEnd = addDays(now, 5);
    const graceRows = await this.requests.find({
      where: {
        purpose: 'deletion',
        status: 'confirmed_deactivated',
        grace_reminder_sent_at: IsNull(),
        scheduled_deletion_at: MoreThan(now),
      },
      take: 100,
    });
    for (const row of graceRows) {
      if (!row.scheduled_deletion_at || new Date(row.scheduled_deletion_at).getTime() > graceWindowEnd.getTime()) {
        continue;
      }
      try {
        const user = await this.users.findOne({ where: { id: row.user_id, status: 'deactivated' } });
        if (!user?.email) continue;
        const daysLeft = Math.max(1, Math.ceil((new Date(row.scheduled_deletion_at).getTime() - now.getTime()) / DAY_MS));
        const purgeDate = row.permanent_purge_at || addDays(new Date(row.scheduled_deletion_at), RETENTION_DAYS_AFTER_DELETION);
        const ok = await this.email.sendAccountGraceEndingReminderEmail(
          user.email,
          new Date(row.scheduled_deletion_at),
          new Date(purgeDate),
          daysLeft,
          user.first_name,
        );
        if (ok) {
          await this.requests.update(row.id, { grace_reminder_sent_at: now });
          await this.audit.log({
            organization_id: user.organization_id,
            actor_user_id: null,
            action: 'account.grace_reminder_sent',
            resource_type: 'user',
            resource_id: user.id,
            metadata: { days_left: daysLeft, scheduled_deletion_at: new Date(row.scheduled_deletion_at).toISOString() },
          });
          sentCount += 1;
        }
      } catch (err) {
        this.logger.warn(`Grace reminder failed for ${row.user_id}: ${err instanceof Error ? err.message : err}`);
      }
    }

    // 2. Final permanent purge notice (<= 10 days before 180-day purge)
    const purgeWindowEnd = addDays(now, 10);
    const purgeRows = await this.requests.find({
      where: {
        purpose: 'deletion',
        status: 'deletion_applied',
        purge_reminder_sent_at: IsNull(),
        permanent_purge_at: MoreThan(now),
      },
      take: 100,
    });
    for (const row of purgeRows) {
      if (!row.permanent_purge_at || new Date(row.permanent_purge_at).getTime() > purgeWindowEnd.getTime()) {
        continue;
      }
      try {
        const user = await this.users.findOne({ where: { id: row.user_id, status: 'deleted' } });
        if (!user?.email) continue;
        const daysLeft = Math.max(1, Math.ceil((new Date(row.permanent_purge_at).getTime() - now.getTime()) / DAY_MS));
        const ok = await this.email.sendAccountPurgeReminderEmail(
          user.email,
          new Date(row.permanent_purge_at),
          daysLeft,
          user.first_name,
        );
        if (ok) {
          await this.requests.update(row.id, { purge_reminder_sent_at: now });
          await this.audit.log({
            organization_id: user.organization_id,
            actor_user_id: null,
            action: 'account.purge_reminder_sent',
            resource_type: 'user',
            resource_id: user.id,
            metadata: { days_left: daysLeft, permanent_purge_at: new Date(row.permanent_purge_at).toISOString() },
          });
          sentCount += 1;
        }
      } catch (err) {
        this.logger.warn(`Purge reminder failed for ${row.user_id}: ${err instanceof Error ? err.message : err}`);
      }
    }

    return sentCount;
  }

  /** Clean up abandoned OTP-only requests older than 30 days. */
  async pruneStaleOtpRows(now: Date = new Date()): Promise<number> {
    const cutoff = new Date(now.getTime() - GRACE_PERIOD_DAYS * DAY_MS);
    const res = await this.requests.delete({
      status: In(['otp_sent', 'expired', 'superseded']),
      created_at: LessThan(cutoff),
    });
    return res.affected || 0;
  }
}
