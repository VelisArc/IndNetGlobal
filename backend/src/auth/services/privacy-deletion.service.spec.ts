import {
  BadRequestException,
  ConflictException,
  HttpException,
  UnauthorizedException,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import { hashPassword } from '../../utils/hash.util';
import {
  DAY_MS,
  GRACE_PERIOD_DAYS,
  RETENTION_DAYS_AFTER_DELETION,
  PrivacyDeletionService,
} from './privacy-deletion.service';
import { User } from '../../iam/entities/user.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { Session } from '../entities/session.entity';
import { ApiKey } from '../entities/api-key.entity';
import { AccountDeletionRequest } from '../entities/account-deletion-request.entity';
import {
  BackupCodeEntity,
  RecentLoginAttemptEntity,
  SuspiciousActivityEntity,
  UserDeviceEntity,
} from '../entities/security.entity';
import { PasswordReset } from '../entities/password-reset.entity';
import { EmailVerification } from '../entities/email-verification.entity';
import { RegistrationOtp } from '../entities/registration-otp.entity';
import { Team } from '../../iam/entities/team.entity';
import { AuditLog } from '../../audit/entities/audit-log.entity';

describe('PrivacyDeletionService (OTP + 30d Deactivation + 180d Retention Lifecycle)', () => {
  let ds: DataSource;
  let service: PrivacyDeletionService;
  let sentEmails: Array<{ kind: string; to: string; otp?: string }>;
  let emailConfigured = true;
  let passwordHash: string;

  beforeAll(async () => {
    passwordHash = await hashPassword('StrongPass123');
    ds = new DataSource({
      type: 'better-sqlite3',
      database: ':memory:',
      synchronize: true,
      entities: [
        Organization,
        Team,
        User,
        Session,
        ApiKey,
        AccountDeletionRequest,
        UserDeviceEntity,
        BackupCodeEntity,
        RecentLoginAttemptEntity,
        SuspiciousActivityEntity,
        PasswordReset,
        EmailVerification,
        RegistrationOtp,
        AuditLog,
      ],
    });
    await ds.initialize();
  });

  afterAll(async () => {
    await ds.destroy();
  });

  beforeEach(async () => {
    await ds.synchronize(true);
    sentEmails = [];
    emailConfigured = true;

    const emailMock: any = {
      getConfig: () => ({ configured: emailConfigured }),
      sendAccountDeletionOtpEmail: async (to: string, otp: string) => {
        sentEmails.push({ kind: 'deletion_otp', to, otp });
        return true;
      },
      sendAccountDeactivatedEmail: async (to: string) => {
        sentEmails.push({ kind: 'deactivated', to });
        return true;
      },
      sendAccountReactivationOtpEmail: async (to: string, otp: string) => {
        sentEmails.push({ kind: 'reactivation_otp', to, otp });
        return true;
      },
      sendAccountReactivatedEmail: async (to: string) => {
        sentEmails.push({ kind: 'reactivated', to });
        return true;
      },
      sendAccountDeletionAppliedEmail: async (to: string) => {
        sentEmails.push({ kind: 'deletion_applied', to });
        return true;
      },
      sendAccountRestoredBySupportEmail: async (to: string) => {
        sentEmails.push({ kind: 'restored_by_support', to });
        return true;
      },
      sendAccountGraceEndingReminderEmail: async (to: string) => {
        sentEmails.push({ kind: 'grace_reminder', to });
        return true;
      },
      sendAccountPurgeReminderEmail: async (to: string) => {
        sentEmails.push({ kind: 'purge_reminder', to });
        return true;
      },
    };

    const auditMock: any = {
      log: async (entry: any, manager?: any) => {
        const repo = (manager || ds.manager).getRepository(AuditLog);
        await repo.save(
          repo.create({
            organization_id: entry.organization_id,
            actor_user_id: entry.actor_user_id || null,
            action: entry.action,
            resource_type: entry.resource_type,
            resource_id: entry.resource_id,
            metadata: entry.metadata || {},
          }),
        );
      },
    };

    const jwtUtilMock: any = {
      generateTokenPair: (payload: any) => ({
        access_token: `access-${payload.sub}-${payload.session_id}`,
        refresh_token: `refresh-${payload.sub}-${payload.session_id}`,
        expires_in: 900,
        token_type: 'Bearer',
      }),
    };

    service = new PrivacyDeletionService(
      ds.getRepository(User),
      ds.getRepository(Organization),
      ds.getRepository(AccountDeletionRequest),
      emailMock,
      auditMock,
      jwtUtilMock,
    );
  });

  async function seedUser(overrides: Partial<User> = {}, orgType = 'personal') {
    const org = await ds.getRepository(Organization).save(
      ds.getRepository(Organization).create({
        name: orgType === 'personal' ? 'Solo User (Personal)' : 'Acme Corp',
        type: orgType,
        status: orgType === 'personal' ? 'personal' : 'active',
        verification_status: 'unverified',
      }),
    );
    const user = await ds.getRepository(User).save(
      ds.getRepository(User).create({
        email: 'member@example.com',
        password_hash: passwordHash,
        first_name: 'Mangal',
        last_name: 'Mahato',
        role: 'workspace_owner',
        organization_id: org.id,
        email_verified: true,
        status: 'active',
        credential_version: 1,
        ...overrides,
      }),
    );
    await ds.getRepository(Session).save(
      ds.getRepository(Session).create({
        user_id: user.id,
        organization_id: org.id,
        token_hash: 'hash-1',
        is_active: true,
      }),
    );
    await ds.getRepository(ApiKey).save(
      ds.getRepository(ApiKey).create({
        owner_user_id: user.id,
        organization_id: org.id,
        name: 'Test Key',
        template_id: 'custom',
        key_prefix: 'ing_test',
        secret_hash: `secret-${Math.random().toString(36).slice(2)}`,
        key_scope: 'workspace',
        scopes: ['settings:read'],
      }),
    );
    return { org, user };
  }

  it('rejects deletion OTP request when email is unverified', async () => {
    const { user } = await seedUser({ email_verified: false });
    await expect(service.requestDeletionOtp(user.id)).rejects.toBeInstanceOf(ConflictException);
    expect(sentEmails).toHaveLength(0);
  });

  it('blocks sole owner of a multi-member company org from deleting without transfer', async () => {
    const { org, user } = await seedUser({}, 'company');
    await ds.getRepository(User).save(
      ds.getRepository(User).create({
        email: 'teammate@example.com',
        password_hash: passwordHash,
        first_name: 'Team',
        last_name: 'Member',
        role: 'viewer',
        organization_id: org.id,
        email_verified: true,
        status: 'active',
      }),
    );
    await expect(service.requestDeletionOtp(user.id)).rejects.toThrow(/Transfer workspace ownership/i);
  });

  it('allows solo personal owner to request OTP, verifies attempts/cooldown, deactivates cleanly, and preserves data', async () => {
    const { org, user } = await seedUser();
    const res = await service.requestDeletionOtp(user.id, { reason: 'Temporary break' });
    expect(res.sent).toBe(true);
    expect(res.grace_period_days).toBe(GRACE_PERIOD_DAYS);
    expect(res.retention_days_after_deletion).toBe(RETENTION_DAYS_AFTER_DELETION);

    // Cooldown enforced immediately.
    await expect(service.requestDeletionOtp(user.id)).rejects.toBeInstanceOf(HttpException);

    const otp = sentEmails[0].otp!;
    expect(otp).toMatch(/^\d{6}$/);

    // Wrong OTP is rejected and does not deactivate account.
    await expect(
      service.confirmDeletion(user.id, { otp: otp === '000000' ? '111111' : '000000' }),
    ).rejects.toBeInstanceOf(UnauthorizedException);

    const stillActive = await ds.getRepository(User).findOneByOrFail({ id: user.id });
    expect(stillActive.status).toBe('active');

    // Correct OTP deactivates account and revokes sessions/keys WITHOUT wiping user PII.
    const confirmed = await service.confirmDeletion(user.id, { otp, reason: 'Temporary break' });
    expect(confirmed.deactivated).toBe(true);
    expect(confirmed.anonymized).toBe(false);

    const updatedUser = await ds.getRepository(User).findOneByOrFail({ id: user.id });
    expect(updatedUser.status).toBe('deactivated');
    expect(updatedUser.email).toBe('member@example.com');
    expect(updatedUser.first_name).toBe('Mangal');
    expect(updatedUser.credential_version).toBe(2);
    expect(updatedUser.scheduled_deletion_at).toBeTruthy();
    expect(updatedUser.permanent_purge_at).toBeTruthy();

    const updatedOrg = await ds.getRepository(Organization).findOneByOrFail({ id: org.id });
    expect(updatedOrg.status).toBe('deactivated');

    const activeSessions = await ds.getRepository(Session).count({
      where: { user_id: user.id, is_active: true },
    });
    expect(activeSessions).toBe(0);

    const activeKeys = await ds.getRepository(ApiKey).find({ where: { owner_user_id: user.id } });
    expect(activeKeys.every((k) => k.revoked_at !== null)).toBe(true);
  });

  it('allows self-service OTP reactivation within 30 days and restores solo workspace', async () => {
    const { org, user } = await seedUser();
    await service.requestDeletionOtp(user.id);
    await service.confirmDeletion(user.id, { otp: sentEmails[0].otp! });

    // Bad password fails generically without sending OTP.
    await expect(
      service.requestReactivationOtp('member@example.com', 'WrongPass999'),
    ).rejects.toThrow('Invalid credentials');

    // Valid password sends reactivation OTP.
    const reactReq = await service.requestReactivationOtp('member@example.com', 'StrongPass123');
    expect(reactReq.sent).toBe(true);
    const reactOtp = sentEmails.find((e) => e.kind === 'reactivation_otp')!.otp!;

    const auth = await service.confirmReactivation('member@example.com', 'StrongPass123', reactOtp);
    expect(auth.tokens.access_token).toBeTruthy();

    const restoredUser = await ds.getRepository(User).findOneByOrFail({ id: user.id });
    expect(restoredUser.status).toBe('active');
    expect(restoredUser.deletion_requested_at).toBeNull();
    expect(restoredUser.scheduled_deletion_at).toBeNull();
    expect(restoredUser.permanent_purge_at).toBeNull();

    const restoredOrg = await ds.getRepository(Organization).findOneByOrFail({ id: org.id });
    expect(restoredOrg.status).toBe('personal');
  });

  it('refuses self-reactivation for admin-deactivated accounts', async () => {
    const { user } = await seedUser();
    await ds.query('UPDATE iam_users SET status = ? WHERE id = ?', ['deactivated', user.id]);
    await expect(
      service.requestReactivationOtp('member@example.com', 'StrongPass123'),
    ).rejects.toMatchObject({ response: expect.objectContaining({ code: 'ACCOUNT_DEACTIVATED_BY_ADMIN' }) });
  });

  it('applies deletion after 30 days, blocks self-reactivation, retains data for 180 days, supports recovery, and purges only after 180 days', async () => {
    const { org, user } = await seedUser();
    await service.requestDeletionOtp(user.id);
    await service.confirmDeletion(user.id, { otp: sentEmails[0].otp! });

    // At day 15: deletion must NOT apply, purge must NOT run.
    const day15 = new Date(Date.now() + 15 * DAY_MS);
    expect(await service.applyScheduledDeletions(day15)).toBe(0);
    expect(await service.purgeExpiredDeletedUsers(day15)).toBe(0);

    // At day 31: deletion applies (`status = 'deleted'`), data still retained for 180 days.
    const day31 = new Date(Date.now() + 31 * DAY_MS);
    expect(await service.applyScheduledDeletions(day31)).toBe(1);

    const afterApply = await ds.getRepository(User).findOneByOrFail({ id: user.id });
    expect(afterApply.status).toBe('deleted');
    expect(afterApply.email).toBe('member@example.com');
    expect(afterApply.deletion_applied_at).toBeTruthy();

    // Self-reactivation is now blocked.
    await expect(
      service.requestReactivationOtp('member@example.com', 'StrongPass123'),
    ).rejects.toMatchObject({ response: expect.objectContaining({ code: 'ACCOUNT_DELETED' }) });

    // At day 31 + 179 days: MUST NOT purge yet.
    const day209 = new Date(day31.getTime() + 179 * DAY_MS);
    expect(await service.purgeExpiredDeletedUsers(day209)).toBe(0);
    expect(await ds.getRepository(User).findOneBy({ id: user.id })).toBeTruthy();

    // Support CAN restore even after 30 days while inside the 180-day window.
    const restored = await service.restoreAccountBySupport(
      user.id,
      { id: 'support-1', organization_id: 'platform-org' },
      'Verified KYC over support ticket #42',
    );
    expect(restored.restored).toBe(true);
    expect((await ds.getRepository(User).findOneByOrFail({ id: user.id })).status).toBe('active');
    expect((await ds.getRepository(Organization).findOneByOrFail({ id: org.id })).status).toBe('personal');

    // Now test actual permanent purge after 180 full days post-deletion.
    const oldApplied = new Date(Date.now() - 181 * DAY_MS);
    const oldPurge = new Date(Date.now() - 1 * DAY_MS);
    await ds.query(
      `UPDATE iam_users SET status = 'deleted', deletion_requested_at = ?, deactivated_at = ?, scheduled_deletion_at = ?, deletion_applied_at = ?, permanent_purge_at = ? WHERE id = ?`,
      [
        oldApplied.toISOString(),
        oldApplied.toISOString(),
        oldApplied.toISOString(),
        oldApplied.toISOString(),
        oldPurge.toISOString(),
        user.id,
      ],
    );
    expect(await service.purgeExpiredDeletedUsers(new Date())).toBe(1);
    expect(await ds.getRepository(User).findOneBy({ id: user.id })).toBeNull();
    expect(await ds.getRepository(Organization).findOneBy({ id: org.id })).toBeNull();
    expect(await ds.getRepository(AccountDeletionRequest).count({ where: { user_id: user.id } })).toBe(0);

    const purgeAudit = await ds.getRepository(AuditLog).findOne({
      where: { action: 'account.permanently_purged', resource_id: user.id },
    });
    expect(purgeAudit).toBeTruthy();
  });

  it('rejects malformed OTP format', async () => {
    const { user } = await seedUser();
    await expect(service.confirmDeletion(user.id, { otp: 'abc' })).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('sends grace (<=5d) and final purge (<=10d) lifecycle reminders exactly once', async () => {
    const { user } = await seedUser();
    await service.requestDeletionOtp(user.id);
    await service.confirmDeletion(user.id, { otp: sentEmails[0].otp! });

    // Too early (day 10): no reminder sent.
    const day10 = new Date(Date.now() + 10 * DAY_MS);
    expect(await service.sendLifecycleReminders(day10)).toBe(0);

    // Day 26 (4 days left in 30d grace): grace reminder fires once.
    const day26 = new Date(Date.now() + 26 * DAY_MS);
    expect(await service.sendLifecycleReminders(day26)).toBe(1);
    expect(sentEmails.some((e) => e.kind === 'grace_reminder')).toBe(true);
    expect(await service.sendLifecycleReminders(day26)).toBe(0);

    // Day 31: apply deletion -> starts 180d retention.
    const day31 = new Date(Date.now() + 31 * DAY_MS);
    expect(await service.applyScheduledDeletions(day31)).toBe(1);

    // Too early in 180d window (day 31 + 100): no purge reminder.
    expect(await service.sendLifecycleReminders(new Date(day31.getTime() + 100 * DAY_MS))).toBe(0);

    // Final 10 days (day 31 + 175): purge reminder fires once.
    const day206 = new Date(day31.getTime() + 175 * DAY_MS);
    expect(await service.sendLifecycleReminders(day206)).toBe(1);
    expect(sentEmails.some((e) => e.kind === 'purge_reminder')).toBe(true);
    expect(await service.sendLifecycleReminders(day206)).toBe(0);
  });
});
