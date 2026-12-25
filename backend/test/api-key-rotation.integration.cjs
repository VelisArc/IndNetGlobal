require('reflect-metadata');
const assert = require('node:assert/strict');
const { createHash, randomUUID } = require('node:crypto');
const { openIsolatedDatabase } = require('./support/isolated-database.cjs');
const { ApiKeyService } = require('../dist/auth/services/api-key.service');
const { ApiKey } = require('../dist/auth/entities/api-key.entity');
const { User } = require('../dist/iam/entities/user.entity');
const { Organization } = require('../dist/iam/entities/organization.entity');
const { CompanyProfile } = require('../dist/public-profile/entities/company-profile.entity');
const hash = value => createHash('sha256').update(value).digest('hex');

(async () => {
  const { db, close } = await openIsolatedDatabase({ prefix: 'key_rotation' });
  try {
    const org = await db.getRepository(Organization).save({ name: 'Key test', type: 'Buyer', status: 'active' });
    const user = await db.getRepository(User).save({ organization_id: org.id, email: 'key@example.test',
      first_name: 'Key', last_name: 'Owner', password_hash: 'test', role: 'platform_admin', status: 'active' });
    const repo = db.getRepository(ApiKey);
    const original = 'indnet_platform_' + randomUUID();
    const key = await repo.save(repo.create({ owner_user_id: user.id, organization_id: null, key_scope: 'platform',
      name: 'Test', template_id: 'custom', key_prefix: original.slice(0, 24), secret_hash: hash(original),
      scopes: ['analytics:read'], expires_at: new Date(Date.now() + 3600000) }));
    const service = new ApiKeyService(repo, db.getRepository(User), db.getRepository(Organization),
      db.getRepository(CompanyProfile), { log: async () => {} });
    const actor = { id: user.id, role: 'platform_admin', organization_id: org.id };
    await assert.rejects(service.rotate('platform', key.id, actor, 3601));
    const rotated = await service.rotate('platform', key.id, actor, 900);
    assert.ok(rotated.previous_valid_until);
    assert.equal('previous_secret_hash' in rotated, false);
    assert.ok(await service.authenticate(original));
    assert.ok(await service.authenticate(rotated.api_key));
    await repo.update(key.id, { previous_valid_until: new Date(Date.now() - 1000) });
    assert.equal(await service.authenticate(original), null);
    const next = await service.rotate('platform', key.id, actor, 900);
    assert.equal(await service.authenticate(original), null);
    assert.ok(await service.authenticate(rotated.api_key));
    await service.setEnabled('platform', key.id, actor, false);
    await service.setEnabled('platform', key.id, actor, true);
    assert.equal(await service.authenticate(rotated.api_key), null);
    assert.ok(await service.authenticate(next.api_key));
    await service.revoke('platform', key.id, actor);
    assert.equal(await service.authenticate(next.api_key), null);
    console.log('API key rotation integration passed');
  } finally { await close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
