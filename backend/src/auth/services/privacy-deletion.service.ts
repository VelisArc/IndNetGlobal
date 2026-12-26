import {
  ConflictException, Injectable, ServiceUnavailableException, UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import * as speakeasy from 'speakeasy';
import { In, Repository } from 'typeorm';
import { User } from '../../iam/entities/user.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { WORKSPACE_OWNER_ROLES, setUserLifecycleStatus } from '../../iam/user-lifecycle';
import { AuditService } from '../../audit/audit.service';
import { coordinatedTransaction } from '../../utils/database-transaction';
import { appConfig } from '../../config/app.config';
import { EmailService } from './email.service';
import { PasswordReset } from '../entities/password-reset.entity';
import { EmailVerification } from '../entities/email-verification.entity';
import { Session } from '../entities/session.entity';
import {
  BackupCodeEntity, RecentLoginAttemptEntity, SuspiciousActivityEntity, UserDeviceEntity,
} from '../entities/security.entity';

const TTL_MS = 10 * 60_000;
type Confirmation = { user: string; version: number; email: string; expires: number; nonce: string };

/** Email possession and, when enabled, the current authenticator authorize anonymization. */
@Injectable()
export class PrivacyDeletionService {
  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    private readonly email: EmailService,
    private readonly audit: AuditService,
  ) {}

  private signature(payload: string) {
    const key = createHmac('sha256', appConfig.jwtSecret).update('indnet:privacy-deletion:v1').digest();
    return createHmac('sha256', key).update(payload).digest('base64url');
  }

  private emailHash(email: string) {
    return createHash('sha256').update(email.trim().toLowerCase()).digest('hex');
  }

  private readConfirmation(token: unknown): Confirmation {
    const invalid = () => new UnauthorizedException('Invalid or expired deletion confirmation');
    if (typeof token !== 'string' || token.length > 1500) throw invalid();
    const parts = token.split('.');
    if (parts.length !== 2) throw invalid();
    const expected = Buffer.from(this.signature(parts[0]));
    const supplied = Buffer.from(parts[1]);
    if (expected.length !== supplied.length || !timingSafeEqual(expected, supplied)) throw invalid();
    try {
      const data = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8')) as Confirmation;
      if (!data || typeof data.user !== 'string' || !Number.isSafeInteger(data.version) ||
          typeof data.email !== 'string' || !Number.isFinite(data.expires) || data.expires <= Date.now()) throw invalid();
      return data;
    } catch { throw invalid(); }
  }

  async request(userId: string) {
    const user = await this.users.findOne({ where: { id: userId, status: 'active' } });
    if (!user?.email_verified || !user.email)
      throw new ConflictException('A verified email is required. Contact workspace support for assistance.');
    if (!this.email.getConfig().configured)
      throw new ServiceUnavailableException('Confirmation email is unavailable');
    const data: Confirmation = {
      user: user.id, version: user.credential_version, email: this.emailHash(user.email),
      expires: Date.now() + TTL_MS, nonce: randomBytes(24).toString('base64url'),
    };
    const payload = Buffer.from(JSON.stringify(data)).toString('base64url');
    const token = payload + '.' + this.signature(payload);
    const sent = await this.email.send({
      to: user.email, subject: 'Confirm your IndNetGlobal account deletion',
      text: 'Your account deletion confirmation expires in 10 minutes. Enter this code in account settings only if you requested deletion.\n\n' + token,
    });
    if (!sent) throw new ServiceUnavailableException('Confirmation email could not be sent');
    return { sent: true, expires_in_seconds: TTL_MS / 1000 };
  }

  async confirm(userId: string, token: unknown, mfaCode?: unknown) {
    const confirmation = this.readConfirmation(token);
    if (confirmation.user !== userId) throw new UnauthorizedException('Invalid deletion confirmation');
    return coordinatedTransaction(this.users.manager, async manager => {
      const repo = manager.getRepository(User);
      const initial = await repo.findOne({ where: { id: userId } });
      if (!initial) throw new UnauthorizedException('Account unavailable');
      const org = manager.getRepository(Organization).createQueryBuilder('org')
        .where('org.id = :id', { id: initial.organization_id });
      if (manager.connection.options.type === 'postgres') org.setLock('pessimistic_write');
      if (!await org.getOne()) throw new ConflictException('Workspace unavailable');
      const query = repo.createQueryBuilder('u').addSelect('u.totp_secret').where('u.id = :id', { id: userId });
      if (manager.connection.options.type === 'postgres') query.setLock('pessimistic_write');
      const user = await query.getOne();
      if (!user || user.status !== 'active' || user.organization_id !== initial.organization_id ||
          user.credential_version !== confirmation.version || !user.email_verified ||
          this.emailHash(user.email) !== confirmation.email || confirmation.expires <= Date.now())
        throw new UnauthorizedException('Invalid or expired deletion confirmation');
      if (user.totp_secret && (typeof mfaCode !== 'string' || !/^\d{6}$/.test(mfaCode) ||
          !speakeasy.totp.verify({ secret: user.totp_secret, encoding: 'base32', token: mfaCode, window: 1 })))
        throw new UnauthorizedException('A valid authenticator code is required');
      if (WORKSPACE_OWNER_ROLES.includes(user.role)) {
        const owners = await repo.count({ where: {
          organization_id: user.organization_id, status: 'active', role: In(WORKSPACE_OWNER_ROLES),
        } });
        if (owners <= 1) throw new ConflictException('Transfer workspace ownership before deleting the last owner');
      }
      const revoked = await setUserLifecycleStatus(manager, user.id, 'deactivated');
      await manager.getRepository(Session).update({ user_id: userId }, {
        token_hash: randomBytes(48).toString('hex'), device_type: null, device_info: null,
        ip_address: null, user_agent: null, location: null,
      });
      await repo.update(user.id, {
        email: 'deleted-' + user.id + '@anonymized.invalid', first_name: 'Deleted', last_name: 'User',
        phone: null, avatar_url: null, country_code: null, team_id: null, department: null,
        address_line: null, city: null, country: null, language: null, timezone: null,
        last_login_ip: null, last_login_at: null, locked_until: null, failed_login_attempts: 0,
        email_verified: false, phone_verified: false, oauth_provider_id: null,
        totp_secret: null, totp_pending_secret: null, totp_enabled_at: null, recovery_codes: null,
        preferences: null, device_history: null, locations: null, password_hash: randomBytes(48).toString('hex'),
      });
      await manager.getRepository(UserDeviceEntity).delete({ user_id: userId });
      await manager.getRepository(BackupCodeEntity).delete({ user_id: userId });
      await manager.getRepository(RecentLoginAttemptEntity).delete({ user_id: userId });
      await manager.getRepository(SuspiciousActivityEntity).delete({ user_id: userId });
      await manager.getRepository(PasswordReset).delete({ user_id: userId });
      await manager.getRepository(EmailVerification).delete({ user_id: userId });
      await this.audit.log({
        organization_id: user.organization_id, actor_user_id: userId, action: 'gdpr.delete',
        resource_type: 'user', resource_id: userId, metadata: { ...revoked, anonymized: true },
      }, manager);
      return { deleted: true, anonymized: true };
    });
  }
}
