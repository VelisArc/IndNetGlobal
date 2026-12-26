require('reflect-metadata');
const assert = require('node:assert/strict');
const { randomUUID, createHash } = require('node:crypto');
const { openIsolatedDatabase } = require('./support/isolated-database.cjs');
const { AccountDataExportService } = require('../dist/auth/services/account-data-export.service');
const { ApiKey } = require('../dist/auth/entities/api-key.entity');
const { WorkspaceSavedSearch } = require('../dist/search/entities/saved-search.entity');
const { Notification } = require('../dist/notifications/entities/notification.entity');
const { ChatMessageDraft } = require('../dist/chat/entities/chat-draft.entity');
const { Conversation, ConversationParticipant, Message } = require('../dist/chat/entities');
const { User } = require('../dist/iam/entities/user.entity');
const { Organization } = require('../dist/iam/entities/organization.entity');

(async () => {
  const { db, close } = await openIsolatedDatabase({ prefix: 'account_export' });
  try {
    const org = await db.getRepository(Organization).save({ name: 'Export workspace', type: 'Buyer' });
    const users = await db.getRepository(User).save(['owner', 'other'].map(name => ({
      email: `${name}@example.test`, first_name: name, last_name: 'Test',
      password_hash: 'test-only', organization_id: org.id,
    })));
    const [owner, other] = users;
    const keys = db.getRepository(ApiKey);
    await keys.save(Array.from({ length: 105 }, (_, i) => ({
      owner_user_id: owner.id, organization_id: org.id, key_scope: 'workspace',
      name: `Key ${i}`, template_id: 'test', key_prefix: `prefix${i}`,
      secret_hash: createHash('sha256').update(`secret${i}`).digest('hex'), scopes: ['read'],
    })));
    await keys.save({ owner_user_id: other.id, key_scope: 'platform', name: 'Other key',
      template_id: 'test', key_prefix: 'other', secret_hash: 'f'.repeat(64), scopes: [] });
    const searches = db.getRepository(WorkspaceSavedSearch);
    await searches.save([org.id, randomUUID()].map((organization_id, i) => ({
      organization_id, user_id: owner.id, name: `Search ${i}`, query: 'steel',
      types: ['product'], fingerprint: String(i).repeat(64),
    })));
    await db.getRepository(Notification).save({ user_id: other.id, type: 'test', title: 'Private', body: 'Other' });
    const conversations = db.getRepository(Conversation);
    const [visible, hidden] = await conversations.save([
      { type: 'direct', organization_id: org.id }, { type: 'direct', organization_id: org.id },
    ]);
    await db.getRepository(ConversationParticipant).save([
      { conversation_id: visible.id, user_id: owner.id, is_active: true },
      { conversation_id: hidden.id, user_id: owner.id, is_active: false },
    ]);
    await db.getRepository(Message).save([visible, hidden].map(c => ({
      conversation_id: c.id, sender_id: owner.id, content: 'Message',
    })));
    await db.getRepository(ChatMessageDraft).save([visible, hidden].map(c => ({
      conversation_id: c.id, user_id: owner.id, content: 'Draft', request_id: randomUUID(),
    })));
    const service = new AccountDataExportService(db);
    const first = await service.records(owner.id, org.id, 'api-keys');
    assert.equal(first.items.length, 100);
    assert.ok(first.next_cursor);
    const last = await service.records(owner.id, org.id, 'api-keys', first.next_cursor);
    assert.equal(last.items.length, 5);
    assert.equal(last.next_cursor, null);
    assert.equal(new Set([...first.items, ...last.items].map(x => x.id)).size, 105);
    for (const key of [...first.items, ...last.items]) {
      assert.equal(key.secret_hash, undefined);
      assert.equal(key.previous_secret_hash, undefined);
      assert.notEqual(key.name, 'Other key');
    }
    assert.equal((await service.records(owner.id, org.id, 'saved-searches')).items.length, 1);
    assert.equal((await service.records(owner.id, org.id, 'notifications')).items.length, 0);
    for (const section of ['chat-messages', 'chat-drafts']) {
      const page = await service.records(owner.id, org.id, section);
      assert.equal(page.items.length, 1);
      assert.equal(page.items[0].conversation_id, visible.id);
    }
    await assert.rejects(service.records(owner.id, org.id, 'unknown'), e => e.status === 400);
    await assert.rejects(service.records(owner.id, org.id, 'api-keys', 'invalid'), e => e.status === 400);
    assert.deepEqual(await service.records(owner.id, '', 'saved-searches'), {
      section: 'saved-searches', items: [], next_cursor: null,
    });
    console.log('Account data export isolation and pagination checks passed');
  } finally { await close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
