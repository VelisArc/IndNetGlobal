require('reflect-metadata');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { openIsolatedDatabase } = require('./support/isolated-database.cjs');
const { ChatService } = require('../dist/chat/chat.service');
const { RealtimeGateway } = require('../dist/realtime/realtime.gateway');
const { ChatDraftService } = require('../dist/chat/chat-draft.service');
const { ChatUploadOwnership20261229110000 } = require('../dist/migrations/20261229110000-ChatUploadOwnership');
const { Conversation, Message, ConversationParticipant, ChatNotification, ChatReport } = require('../dist/chat/entities');
const { User } = require('../dist/iam/entities/user.entity');
const { Organization } = require('../dist/iam/entities/organization.entity');
const { OrganizationConnection } = require('../dist/iam/entities/organization-connection.entity');
const { Inquiry } = require('../dist/subscription/entities/subscription.entity');

(async () => {
  const { db, close } = await openIsolatedDatabase({
    prefix: 'chat_requests', migrations: [ChatUploadOwnership20261229110000],
  });
  try {
    const repo = entity => db.getRepository(entity);
    const org = await repo(Organization).save({ name: 'Chat workspace', type: 'Buyer', is_active: true });
    const makeUser = name => repo(User).save({ email: `${name}@example.test`, password_hash: 'unused',
      first_name: name, last_name: 'Test', organization_id: org.id, status: 'active' });
    const sender = await makeUser('sender');
    const recipient = await makeUser('recipient');
    const removed = await makeUser('removed');
    const outsider = await makeUser('outsider');
    if (db.options.type === 'postgres') {
      // Legacy direct conversations can contain duplicate pairs. The migration
      // must select one canonical row without deleting either conversation.
      const legacy = await repo(Conversation).save({ type: 'direct', organization_id: org.id,
        created_by: sender.id, created_at: new Date('2020-01-01T00:00:00Z') });
      const duplicate = await repo(Conversation).save({ type: 'direct', organization_id: org.id,
        created_by: sender.id, created_at: new Date('2020-01-02T00:00:00Z') });
      await repo(ConversationParticipant).save([legacy, duplicate].flatMap(c =>
        [sender, recipient].map(user => ({ conversation_id: c.id, user_id: user.id, is_active: true }))));
      const { ChatDirectPairs20261227220000 } = require('../dist/migrations/20261227220000-ChatDirectPairs');
      const runner = db.createQueryRunner();
      try {
        await runner.connect();
        await new ChatDirectPairs20261227220000().up(runner);
      } finally { await runner.release(); }
      const pair = [sender.id, recipient.id].sort().join(':');
      const readPair = id => repo(Conversation).findOneOrFail({
        where: { id }, select: { id: true, direct_pair_key: true },
      });
      assert.equal((await readPair(legacy.id)).direct_pair_key, pair);
      assert.equal((await readPair(duplicate.id)).direct_pair_key, null);
    }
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
    const drafts = new ChatDraftService(db, service);
    await assert.rejects(drafts.get(conversation.id, outsider.id), /membership/);
    const draft = await drafts.save(conversation.id, sender.id, 'Private draft', 0);
    assert.equal((await drafts.get(conversation.id, sender.id)).request_id, draft.request_id);
    assert.equal(await drafts.get(conversation.id, recipient.id), null);
    await assert.rejects(drafts.save(conversation.id, sender.id, 'Stale', 0), e => e.status === 409);
    const revised = await drafts.save(conversation.id, sender.id, 'Updated draft', draft.revision, draft.id);
    await assert.rejects(drafts.remove(conversation.id, sender.id, draft.revision, draft.id), e => e.status === 409);
    await drafts.remove(conversation.id, sender.id, revised.revision, revised.id);
    const replacementDraft = await drafts.save(conversation.id, sender.id, 'New draft', 0);
    await assert.rejects(drafts.remove(conversation.id, sender.id, 1, draft.id), e => e.status === 409);
    await drafts.remove(conversation.id, sender.id, replacementDraft.revision, replacementDraft.id);
    const direct = db.options.type === 'postgres'
      ? await Promise.all([service.getOrCreateDM(sender.id, recipient.id), service.getOrCreateDM(recipient.id, sender.id)])
      : [await service.getOrCreateDM(sender.id, recipient.id), await service.getOrCreateDM(recipient.id, sender.id)];
    assert.equal(direct[0].id, direct[1].id);
    assert.equal(await repo(ConversationParticipant).countBy({ conversation_id: direct[0].id }), 2);
    await assert.rejects(service.addParticipants(direct[0].id, [outsider.id], sender.id), /cannot add participants/);
    await service.leaveConversation(direct[0].id, recipient.id);
    const replacement = await service.getOrCreateDM(sender.id, recipient.id);
    assert.notEqual(replacement.id, direct[0].id);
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
    if (db.options.type === 'postgres') {
      await Promise.all([service.addReaction(first.id, sender.id, '👍'),
        service.addReaction(first.id, recipient.id, '👍')]);
    } else {
      await service.addReaction(first.id, sender.id, '👍');
      await service.addReaction(first.id, recipient.id, '👍');
    }
    await service.addReaction(first.id, recipient.id, '👍');
    let reacted = await repo(Message).findOneByOrFail({ id: first.id });
    assert.equal(reacted.reactions[0].count, 2);
    await assert.rejects(service.addReaction(first.id, outsider.id, '👍'), /Conversation not found/);
    await service.removeReaction(first.id, sender.id, '👍');
    reacted = await repo(Message).findOneByOrFail({ id: first.id });
    assert.deepEqual(reacted.reactions[0].user_ids, [recipient.id]);
    await service.removeReaction(first.id, recipient.id, '👍');
    const ids = [1, 2, 3].map(n => '00000000-0000-4000-8000-00000000000' + n);
    await repo(Message).save(ids.map(id => ({
      id, conversation_id: conversation.id, sender_id: sender.id, content: 'Cursor test',
      message_type: 'text', created_at: new Date('2099-01-01T00:00:00.000Z'),
    })));
    if (db.options.type === 'postgres') {
      await Promise.all([service.pinMessage(conversation.id, ids[0], sender.id),
        service.pinMessage(conversation.id, ids[1], recipient.id)]);
    } else {
      await service.pinMessage(conversation.id, ids[0], sender.id);
      await service.pinMessage(conversation.id, ids[1], recipient.id);
    }
    assert.equal((await service.pinMessage(conversation.id, ids[0], sender.id)).count, 2);
    await assert.rejects(service.unpinMessage(conversation.id, ids[0], outsider.id), /Conversation not found/);
    assert.equal((await service.unpinMessage(conversation.id, ids[0], sender.id)).count, 1);
    await service.markMessagesAsRead(conversation.id, recipient.id, ids[1]);
    assert.equal((await service.getUnreadCount(recipient.id)).total, 1);
    await service.markMessagesAsRead(conversation.id, recipient.id, ids[0]);
    assert.equal((await service.getUnreadCount(recipient.id)).total, 1);
    assert.ok((await service.getReadReceipts(ids[1], sender.id)).some(r => r.user_id === recipient.id));
    assert.ok(!(await service.getReadReceipts(ids[2], sender.id)).some(r => r.user_id === recipient.id));
    await assert.rejects(service.markMessagesAsRead(conversation.id, recipient.id, randomUUID()), /Message not found/);
    await repo(ConversationParticipant).update({ conversation_id: conversation.id, user_id: recipient.id }, { is_active: false });
    await assert.rejects(service.markMessagesAsRead(conversation.id, recipient.id, ids[2]), /Conversation not found/);
    assert.equal((await service.getUnreadCount(recipient.id)).total, 0);
    assert.ok(!(await service.getReadReceipts(ids[1], sender.id)).some(r => r.user_id === recipient.id));
    const upload = await service.registerUpload(sender.id, {
      file_url: '/uploads/chat/' + randomUUID() + '.pdf', file_name: 'review.pdf',
      file_size: 42, mime_type: 'application/pdf',
    });
    const foreign = await service.registerUpload(outsider.id, {
      file_url: '/uploads/chat/' + randomUUID() + '.pdf', file_name: 'private.pdf',
      file_size: 80, mime_type: 'application/pdf',
    });
    await assert.rejects(drafts.save(conversation.id, sender.id, '', 0, undefined, undefined, [foreign]), /Chat upload not found/);
    await assert.rejects(drafts.save(conversation.id, sender.id, '', 0, undefined, undefined, [upload, upload]), /duplicate/);
    const fileDraft = await drafts.save(conversation.id, sender.id, '', 0, undefined, randomUUID(),
      [{ ...upload, file_name: 'spoofed.exe', file_size: 999 }]);
    assert.equal(fileDraft.attachments[0].file_name, 'review.pdf');
    assert.equal(fileDraft.attachments[0].file_size, 42);
    await assert.rejects(drafts.get(conversation.id, recipient.id), /membership/);
    const changed = await drafts.save(conversation.id, sender.id, 'Caption', fileDraft.revision, fileDraft.id,
      fileDraft.request_id, [upload]);
    assert.notEqual(changed.request_id, fileDraft.request_id);
    await assert.rejects(drafts.send(conversation.id, sender.id, fileDraft.id, fileDraft.revision, fileDraft.request_id), e => e.status === 409);
    const sentDraft = await drafts.send(conversation.id, sender.id, changed.id, changed.revision, changed.request_id);
    assert.equal(sentDraft.attachments[0].file_name, 'review.pdf');
    assert.equal(await drafts.get(conversation.id, sender.id), null);
    assert.equal((await drafts.send(conversation.id, sender.id, changed.id, changed.revision, changed.request_id)).id, sentDraft.id);
    await assert.rejects(service.sendMessage({ ...request, clientRequestId: randomUUID(),
      attachments: [foreign] }), /Chat upload not found/);
    const attached = await service.sendMessage({ ...request, clientRequestId: randomUUID(),
      attachments: [{ ...upload, file_name: 'spoofed.exe', file_size: 999 }] });
    assert.equal(attached.attachments[0].file_name, 'review.pdf');
    assert.equal(attached.attachments[0].file_size, 42);
    await assert.rejects(service.addAttachment(first.id, foreign, sender.id), /Chat upload not found/);
    if (db.options.type === 'better-sqlite3') {
      await repo(ConversationParticipant).update({ conversation_id: conversation.id, user_id: recipient.id }, { is_active: true });
      const before = await repo(Message).countBy({ conversation_id: conversation.id });
      await db.query("CREATE TRIGGER fail_chat_notice BEFORE INSERT ON chat_notifications BEGIN SELECT RAISE(ABORT, 'notice failure'); END");
      try {
        await assert.rejects(service.sendMessage({ ...request, clientRequestId: randomUUID() }), /notice failure/);
        assert.equal(await repo(Message).countBy({ conversation_id: conversation.id }), before);
      } finally { await db.query('DROP TRIGGER fail_chat_notice'); }
    }
    // A socket that joined before membership removal must never receive
    // a later confidential event, even if its stale room survives cleanup.
    const roomConversation = await repo(Conversation).save({ type: 'group',
      organization_id: org.id, created_by: sender.id });
    await repo(ConversationParticipant).save([sender, recipient].map(user => ({
      conversation_id: roomConversation.id, user_id: user.id, is_active: true,
      role: user.id === sender.id ? 'admin' : 'member',
    })));
    const gateway = new RealtimeGateway({}, {}, {}, repo(ConversationParticipant));
    const socketEvents = [];
    const evictions = [];
    const broadcast = rooms => ({ emit: (event, payload) => socketEvents.push({ rooms, event, payload }) });
    gateway.server = {
      to: broadcast,
      in: userRoom => ({ socketsLeave: room => evictions.push({ userRoom, room }) }),
    };
    const fakeSocket = id => ({
      user_id: id, rooms: new Set(),
      join(room) { this.rooms.add(room); },
      leave(room) { this.rooms.delete(room); },
      to: broadcast,
      emit(event, payload) { socketEvents.push({ rooms: [], event, payload }); },
    });
    const senderSocket = fakeSocket(sender.id), recipientSocket = fakeSocket(recipient.id),
      outsiderSocket = fakeSocket(outsider.id);
    const join = { conversation_id: roomConversation.id };
    await gateway.handleJoinConversation(join, senderSocket);
    await gateway.handleJoinConversation(join, recipientSocket);
    await gateway.handleJoinConversation(join, outsiderSocket);
    const removedRoom = `conversation:${roomConversation.id}:user:${recipient.id}`;
    const senderRoom = `conversation:${roomConversation.id}:user:${sender.id}`;
    assert.equal(recipientSocket.rooms.has(removedRoom), true);
    assert.equal(outsiderSocket.rooms.size, 0);
    socketEvents.length = 0;
    await gateway.handleLeaveConversation(join, outsiderSocket);
    assert.equal(socketEvents.length, 0);
    const roomService = new ChatService(gateway, repo(Conversation), repo(Message), repo(ConversationParticipant),
      repo(ChatNotification), repo(ChatReport), repo(User), repo(OrganizationConnection), repo(Inquiry), {}, {});
    await roomService.removeParticipant(roomConversation.id, recipient.id, sender.id);
    assert.deepEqual(evictions, [{ userRoom: `user:${recipient.id}`, room: removedRoom }]);
    // The fake recipient is still in the room (simulates delayed cross-node eviction).
    assert.equal(recipientSocket.rooms.has(removedRoom), true);
    await gateway.emitNewMessage(roomConversation.id, { content: 'Private after removal' });
    await gateway.emitMessageUpdated(roomConversation.id, { content: 'Edited' });
    assert.deepEqual(socketEvents.map(event => event.rooms), [[senderRoom], [senderRoom]]);
    await gateway.handleLeaveConversation(join, recipientSocket);
    assert.equal(socketEvents.length, 2);
    await gateway.handleJoinConversation(join, recipientSocket);
    assert.equal(recipientSocket.rooms.size, 0);
    assert.equal(socketEvents.at(-1).event, 'error');

    // More than 100 memberships, an old pinned thread, and an archived
    // thread: ordering/filtering must take place before the page limit.
    const bulk = await repo(Conversation).save(Array.from({ length: 105 }, (_, i) => ({
      type: 'project', organization_id: org.id, created_by: sender.id,
      name: 'Page test ' + i, created_at: new Date(2020, 0, i + 1),
      updated_at: new Date(2020, 0, i + 1),
    })));
    await repo(ConversationParticipant).save(bulk.map((conv, i) => ({
      conversation_id: conv.id, user_id: sender.id, is_active: true,
      is_pinned: i === 0, is_archived: i === 1,
      created_at: new Date(2020, 0, i + 1),
    })));
    const firstPage = await service.getUserConversations(sender.id, 'project', false, 1, 100);
    const secondPage = await service.getUserConversations(sender.id, 'project', false, 2, 100);
    assert.equal(firstPage.length, 100);
    assert.equal(secondPage.length, 4);
    assert.equal(firstPage[0].conversation_id, bulk[0].id);
    assert.equal(new Set([...firstPage, ...secondPage].map(row => row.id)).size, 104);
    const archived = await service.getUserConversations(sender.id, 'project', true, 1, 100);
    assert.deepEqual(archived.map(row => row.conversation_id), [bulk[1].id]);
    console.log('Chat message requests, realtime membership and conversation pagination passed');
  } finally { await close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
