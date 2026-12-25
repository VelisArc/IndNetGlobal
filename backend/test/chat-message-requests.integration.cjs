require('reflect-metadata');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { openIsolatedDatabase } = require('./support/isolated-database.cjs');
const { ChatService } = require('../dist/chat/chat.service');
const { Conversation, Message, ConversationParticipant, ChatNotification, ChatReport } = require('../dist/chat/entities');
const { User } = require('../dist/iam/entities/user.entity');
const { Organization } = require('../dist/iam/entities/organization.entity');
const { OrganizationConnection } = require('../dist/iam/entities/organization-connection.entity');
const { Inquiry } = require('../dist/subscription/entities/subscription.entity');

(async () => {
  const { db, close } = await openIsolatedDatabase({ prefix: 'chat_requests' });
  try {
    const repo = entity => db.getRepository(entity);
    const org = await repo(Organization).save({ name: 'Chat workspace', type: 'Buyer', is_active: true });
    const makeUser = name => repo(User).save({ email: `${name}@example.test`, password_hash: 'unused',
      first_name: name, last_name: 'Test', organization_id: org.id, status: 'active' });
    const sender = await makeUser('sender');
    const recipient = await makeUser('recipient');
    const removed = await makeUser('removed');
    const outsider = await makeUser('outsider');
    const conversation = await repo(Conversation).save({ type: 'group', organization_id: org.id, created_by: sender.id });
    await repo(ConversationParticipant).save([
      { conversation_id: conversation.id, user_id: sender.id, is_active: true },
      { conversation_id: conversation.id, user_id: recipient.id, is_active: true },
      { conversation_id: conversation.id, user_id: removed.id, is_active: false },
    ]);
    const events = [];
    const realtime = { emitNotification() {}, emitNewMessage: (_id, message) => events.push(message.id) };
    const service = new ChatService(realtime, repo(Conversation), repo(Message), repo(ConversationParticipant),
      repo(ChatNotification), repo(ChatReport), repo(User), repo(OrganizationConnection), repo(Inquiry), {}, {});
    const request = { conversationId: conversation.id, senderId: sender.id, content: 'Please review',
      messageType: 'text', clientRequestId: randomUUID() };
    const first = await service.sendMessage(request);
    assert.equal('request_hash' in first, false);
    const retries = db.options.type === 'postgres'
      ? await Promise.all(Array.from({ length: 4 }, () => service.sendMessage(request)))
      : [await service.sendMessage(request)];
    assert.ok(retries.every(message => message.id === first.id));
    await assert.rejects(service.sendMessage({ ...request, content: 'Changed' }), /different content/);
    await assert.rejects(service.sendMessage({ ...request, senderId: outsider.id }), /Conversation not found/);
    await assert.rejects(service.sendMessage({ ...request, clientRequestId: 'invalid' }), /valid UUID/);
    assert.equal(await repo(Message).countBy({ conversation_id: conversation.id }), 1);
    assert.equal(await repo(ChatNotification).countBy({ user_id: recipient.id }), 1);
    assert.equal(await repo(ChatNotification).countBy({ user_id: removed.id }), 0);
    assert.deepEqual(events, [first.id]);
    console.log('Chat message request integration passed');
  } finally { await close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
