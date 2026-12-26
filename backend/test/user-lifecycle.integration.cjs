require('reflect-metadata');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { openIsolatedDatabase } = require('./support/isolated-database.cjs');
const { IamService } = require('../dist/iam/iam.service');
const { User } = require('../dist/iam/entities/user.entity');
const { Organization } = require('../dist/iam/entities/organization.entity');
const { Team } = require('../dist/iam/entities/team.entity');
const { OrganizationConnection } = require('../dist/iam/entities/organization-connection.entity');
const { ProductConnection } = require('../dist/iam/entities/product-connection.entity');
const { Product } = require('../dist/catalog/entities/product.entity');
const { CompanyProfile } = require('../dist/public-profile/entities/company-profile.entity');
const { Session } = require('../dist/auth/entities/session.entity');
const { ApiKey } = require('../dist/auth/entities/api-key.entity');
const { AuthService } = require('../dist/auth/services/auth.service');
const { JwtUtil } = require('../dist/utils/jwt.util');
const { JwtService } = require('@nestjs/jwt');
const { hashPassword } = require('../dist/utils/hash.util');
const { AuditLog } = require('../dist/audit/entities/audit-log.entity');
const { RecentLoginAttemptEntity } = require('../dist/auth/entities/security.entity');
const { PrivacyDeletionService } = require('../dist/auth/services/privacy-deletion.service');
const { AccountDeletionRequest } = require('../dist/auth/entities/account-deletion-request.entity');
const { TOTPService } = require('../dist/auth/services/totp.service');
const speakeasy = require('speakeasy');

(async () => {
  const { db, close } = await openIsolatedDatabase({ prefix: 'user_lifecycle' });
  try {
    const repo = e => db.getRepository(e);
    const org = await repo(Organization).save({ name: 'Identity workspace', type: 'Buyer' });
    const other = await repo(Organization).save({ name: 'Other workspace', type: 'Buyer' });
    const makeUser = (email, role) => repo(User).save({ email, role, organization_id: org.id,
      first_name: 'Test', last_name: 'Member', password_hash: 'unused', status: 'active', email_verified: true });
    const owner = await makeUser('owner@example.test', 'workspace_owner');
    const member = await makeUser('member@example.test', 'procurement_manager');
    await repo(User).update(member.id, { password_hash: await hashPassword('Test-password-123!') });
    const jwt = new JwtUtil(new JwtService());
    const auth = new AuthService(repo(User), repo(Organization), repo(Session), {}, {}, {}, {}, {},
      repo(AuditLog), repo(RecentLoginAttemptEntity), jwt, {}, { isEnabled: async () => false }, {});
    const firstLogin = await auth.login(member.email, 'Test-password-123!');
    assert.equal(jwt.verifyAccessToken(firstLogin.tokens.access_token).credential_version, 1);
    const stale = await repo(User).findOneBy({ id: member.id });
    await repo(Session).save({ user_id: member.id, organization_id: org.id, token_hash: 'test' });
    await repo(ApiKey).save({ owner_user_id: member.id, organization_id: org.id, key_scope: 'workspace',
      name: 'Test key', template_id: 'test', key_prefix: 'test', secret_hash: randomUUID(), scopes: [] });
    const events = [];
    const audit = { log: async (event, manager) => { assert.ok(manager); events.push(event); } };
    const makeService = auditService => new IamService(repo(User), repo(Organization), repo(Team),
      repo(OrganizationConnection), repo(ProductConnection), repo(Product), repo(CompanyProfile), auditService, {}, {}, {});
    const service = makeService(audit);
    const suspended = await service.updateUser(member.id, { status: 'suspended', reason: 'Access review' }, owner.id, org.id, 'owner');
    assert.equal(suspended.status, 'suspended'); assert.equal(suspended.credential_version, 2);
    assert.equal(await repo(Session).countBy({ user_id: member.id, is_active: true }), 0);
    assert.ok((await repo(ApiKey).findOneBy({ owner_user_id: member.id })).revoked_at);
    assert.equal(events[0].metadata.reason, 'Access review');
    stale.first_name = 'Updated'; await repo(User).save(stale);
    const protectedState = await repo(User).findOneBy({ id: member.id });
    assert.equal(protectedState.status, 'suspended'); assert.equal(protectedState.credential_version, 2);
    const active = await service.updateUser(member.id, { status: 'active' }, owner.id, org.id, 'owner');
    assert.equal(active.credential_version, 3);
    await assert.rejects(auth.refreshToken(firstLogin.tokens.refresh_token), /revoked/i);
    const newLogin = await auth.login(member.email, 'Test-password-123!');
    assert.equal(jwt.verifyAccessToken(newLogin.tokens.access_token).credential_version, 3);
    const refreshed = await auth.refreshToken(newLogin.tokens.refresh_token);
    assert.equal(jwt.verifyAccessToken(refreshed.access_token).credential_version, 3);
    await assert.rejects(service.updateUser(member.id, { status: 'suspended' }, randomUUID(), other.id, 'org_admin'), /not found/i);
    await assert.rejects(service.updateUser(owner.id, { status: 'suspended' }, randomUUID(), org.id, 'owner'), /last active/i);
    await assert.rejects(service.updateUser(owner.id, { role: 'viewer' }, owner.id, org.id, 'owner'), /own role/i);
    const failing = makeService({ log: async () => { throw new Error('Audit unavailable'); } });
    await assert.rejects(failing.updateUser(member.id, { status: 'suspended' }, owner.id, org.id, 'owner'), /Audit unavailable/);
    assert.equal((await repo(User).findOneBy({ id: member.id })).status, 'active');
    await service.deleteUser(member.id, owner.id, org.id, 'owner');
    assert.equal((await repo(User).findOneBy({ id: member.id })).status, 'deactivated');
    const sentOtps = [];
    const privacyAuditEvents = [];
    const privacyAudit = { log: async (event, manager) => { privacyAuditEvents.push({ event, hasManager: Boolean(manager) }); } };
    const privacy = new PrivacyDeletionService(
      repo(User),
      repo(Organization),
      repo(AccountDeletionRequest),
      {
        getConfig: () => ({ configured: true }),
        sendAccountDeletionOtpEmail: async (_to, otp) => { sentOtps.push(otp); return true; },
        sendAccountDeactivatedEmail: async () => true,
        sendAccountReactivationOtpEmail: async (_to, otp) => { sentOtps.push(otp); return true; },
        sendAccountReactivatedEmail: async () => true,
        sendAccountDeletionAppliedEmail: async () => true,
        sendAccountRestoredBySupportEmail: async () => true,
      },
      privacyAudit,
      jwt,
    );
    const privacyUser = await makeUser('privacy@example.test', 'viewer');
    await assert.rejects(privacy.request(owner.id), /Transfer workspace ownership/i);
    const secret = speakeasy.generateSecret().base32;
    await repo(User).update(privacyUser.id, { totp_secret: secret, address_line: 'Private address' });
    await repo(Session).save({ user_id: privacyUser.id, organization_id: org.id, token_hash: 'privacy-session' });
    await privacy.request(privacyUser.id);
    const otp = sentOtps.pop();
    assert.match(otp, /^\d{6}$/);
    await assert.rejects(privacy.confirm(owner.id, otp));
    await assert.rejects(privacy.confirm(privacyUser.id, otp === '000000' ? '111111' : '000000'));
    await assert.rejects(privacy.confirm(privacyUser.id, otp, '00000'));
    const code = speakeasy.totp({ secret, encoding: 'base32' });
    const confirmed = await privacy.confirm(privacyUser.id, otp, code);
    assert.equal(confirmed.deactivated, true);
    assert.equal(confirmed.anonymized, false);
    assert.ok(privacyAuditEvents.some(e => e.event.action === 'account.deletion_confirmed' && e.hasManager));
    const deactivated = await repo(User).createQueryBuilder('u').addSelect('u.totp_secret')
      .where('u.id = :id', { id: privacyUser.id }).getOneOrFail();
    assert.equal(deactivated.status, 'deactivated');
    assert.equal(deactivated.address_line, 'Private address');
    assert.ok(deactivated.scheduled_deletion_at);
    assert.ok(deactivated.permanent_purge_at);
    assert.equal(await repo(Session).countBy({ user_id: privacyUser.id, is_active: true }), 0);
    await assert.rejects(privacy.confirm(privacyUser.id, otp, code));
    // A cancellation racing with confirmation must never clear an enabled factor.
    const factorUser = await makeUser('factor@example.test', 'viewer');
    const pendingSecret = speakeasy.generateSecret().base32;
    await repo(User).update(factorUser.id, { totp_pending_secret: pendingSecret });
    const users = repo(User);
    const racingUsers = Object.create(users);
    racingUsers.update = async (criteria, changes) => {
      await users.update(factorUser.id, { totp_secret: pendingSecret, totp_pending_secret: null });
      return users.update(criteria, changes);
    };
    const racingFactor = new TOTPService(racingUsers, {}, {}, {});
    await assert.rejects(racingFactor.disable(factorUser.id), /settings changed/i);
    const factors = new TOTPService(users, {}, {}, {});
    assert.equal((await factors.getStatus(factorUser.id)).enabled, true);
    await factors.disable(factorUser.id, speakeasy.totp({ secret: pendingSecret, encoding: 'base32' }));
    assert.equal((await factors.getStatus(factorUser.id)).enabled, false);
    console.log('User lifecycle integration passed');
  } finally { await close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
