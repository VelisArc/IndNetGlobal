import { PNG_1X1, formFile, tag } from '../lib/fixtures.mjs';

export default {
  id: '08-chat',
  title: 'direct messages, attachments, reactions, pins and reports',
  async run(ctx) {
    let conversationId = null;
    let partnerId = null;
    let messageId = null;
    let attachmentMessageId = null;
    let reportId = null;

    ctx.cleanup('delete QA chat messages', async () => {
      if (attachmentMessageId) await ctx.ws.del(`/private/chat/messages/${attachmentMessageId}`);
      if (messageId) await ctx.ws.del(`/private/chat/messages/${messageId}`);
    });

    await ctx.test('resolve direct conversation', async () => {
      if (ctx.supplier) {
        const me = await ctx.supplier.get('/auth/me');
        partnerId = me.body?.id || null;
      }
      if (!partnerId) {
        const me = await ctx.ws.get('/auth/me');
        const users = await ctx.ws.get('/private/iam/users');
        const list = Array.isArray(users.body) ? users.body : users.body?.users || [];
        partnerId = list.find((user) => user.id !== me.body?.id)?.id || null;
      }
      ctx.expect(!!partnerId, 'no partner user available for a DM');

      // Direct messaging is only allowed between organisations that are
      // connected or have exchanged an inquiry. Reuse an inquiry created by an
      // earlier suite in this run; only create one when none exists. A free
      // plan caps inquiries, so blindly creating one here made the whole chat
      // suite fail once procurement had consumed the quota.
      if (ctx.config.supplierOrgId) {
        let eligible = null;
        const existing = await ctx.ws.get('/inquiries?as=buyer');
        const inquiries = Array.isArray(existing.body)
          ? existing.body
          : existing.body?.items || [];
        eligible =
          inquiries.find(
            (inquiry) => inquiry.supplier_org_id === ctx.config.supplierOrgId,
          ) || null;
        if (!eligible) {
          const eligibility = await ctx.ws.post('/inquiries', {
            supplier_org_id: ctx.config.supplierOrgId,
            subject: tag(ctx.marker, 'chat eligibility'),
            message: 'QA chat eligibility fixture — enables DM for this run.',
            quantity: 1,
            metadata: { qa_marker: ctx.marker },
          });
          const eligibilityBody = ctx.data(
            eligibility,
            'chat eligibility inquiry',
          );
          if (eligibilityBody?.id) {
            ctx.dbRow('inquiries', eligibilityBody.id);
          }
        }
      }

      const res = await ctx.ws.post(`/private/chat/dm/${partnerId}`, {});
      const body = ctx.data(res, 'open DM');
      conversationId = body?.id;
      ctx.expect(!!conversationId, 'conversation id missing', res);
      ctx.state.chatConversationId = conversationId;
    });

    await ctx.test('conversation and message history', async () => {
      const conversation = await ctx.ws.get(`/private/chat/conversations/${conversationId}`);
      ctx.expectStatus(conversation, 200, 'conversation details');
      const messages = await ctx.ws.get(`/private/chat/conversations/${conversationId}/messages`);
      ctx.expect(Array.isArray(messages.body), 'message history is not an array', messages);
    });

    await ctx.test('send, edit and search message', async () => {
      const content = tag(ctx.marker, 'hello');
      const send = await ctx.ws.post(`/private/chat/conversations/${conversationId}/messages`, {
        content,
        message_type: 'text',
      });
      const body = ctx.data(send, 'send message');
      messageId = body?.id;
      ctx.expect(!!messageId, 'message id missing', send);
      ctx.expect(body.content === content, 'message content mismatch', send);
      ctx.dbRow('chat_messages', messageId);

      const edit = await ctx.ws.put(`/private/chat/messages/${messageId}`, {
        content: `${content}-edited`,
      });
      const edited = ctx.data(edit, 'edit message');
      ctx.expect(edited.content.endsWith('-edited'), 'message not edited', edit);

      const search = await ctx.ws.get('/private/chat/search/messages', {
        query: { q: ctx.marker },
      });
      const found = ctx.data(search, 'search messages');
      const list = Array.isArray(found) ? found : found?.messages || [];
      ctx.expect(list.some((item) => item.id === messageId), 'sent message not searchable', search);
    });

    await ctx.test('reactions round-trip', async () => {
      const add = await ctx.ws.post(`/private/chat/messages/${messageId}/reactions`, {
        emoji: 'like',
      });
      ctx.expectStatus(add, [200, 201], 'add reaction');
      const remove = await ctx.ws.del(`/private/chat/messages/${messageId}/reactions/like`);
      ctx.expectStatus(remove, [200, 204], 'remove reaction');
    });

    await ctx.test('read receipts and read status', async () => {
      const receipts = await ctx.ws.get(`/private/chat/messages/${messageId}/read-receipts`);
      ctx.expectStatus(receipts, 200, 'read receipts');
      const status = await ctx.ws.get(`/private/chat/conversations/${conversationId}/read-status`);
      ctx.expectStatus(status, 200, 'read status');
      const read = await ctx.ws.post(
        `/private/chat/conversations/${conversationId}/messages/read`,
        {},
      );
      ctx.expectStatus(read, [200, 201], 'mark read');
    });

    await ctx.test('typing indicator', async () => {
      const set = await ctx.ws.post(`/private/chat/conversations/${conversationId}/typing`, {});
      ctx.expectStatus(set, [200, 201], 'set typing');
      const get = await ctx.ws.get(`/private/chat/conversations/${conversationId}/typing`);
      ctx.expectStatus(get, 200, 'get typing');
    });

    await ctx.test('upload and send attachment', async () => {
      const upload = await ctx.ws.post('/private/chat/upload', undefined, {
        form: formFile(PNG_1X1, 'qa-chat.png', 'image/png'),
      });
      const meta = ctx.data(upload, 'chat upload');
      ctx.expect(!!meta.file_url, 'file_url missing', upload);

      const send = await ctx.ws.post(`/private/chat/conversations/${conversationId}/messages`, {
        content: tag(ctx.marker, 'image'),
        message_type: 'image',
        attachments: [meta],
      });
      const body = ctx.data(send, 'send attachment message');
      attachmentMessageId = body?.id;
      ctx.expect(!!attachmentMessageId, 'attachment message id missing', send);
      ctx.expect(Array.isArray(body.attachments) && body.attachments.length === 1, 'attachments not persisted', send);
      ctx.dbRow('chat_messages', attachmentMessageId);

      const list = await ctx.ws.get(`/private/chat/messages/${attachmentMessageId}/attachments`);
      const attachments = ctx.data(list, 'message attachments');
      ctx.expect(Array.isArray(attachments) && attachments.length === 1, 'attachment list empty', list);
    });

    await ctx.test('pin and unpin message', async () => {
      const pin = await ctx.ws.post(
        `/private/chat/conversations/${conversationId}/pinned-messages`,
        { message_id: messageId },
      );
      ctx.expectStatus(pin, [200, 201], 'pin message');
      const list = await ctx.ws.get(
        `/private/chat/conversations/${conversationId}/pinned-messages`,
      );
      ctx.expectStatus(list, 200, 'pinned list');
      const unpin = await ctx.ws.del(
        `/private/chat/conversations/${conversationId}/pinned-messages/${messageId}`,
      );
      ctx.expectStatus(unpin, [200, 204], 'unpin message');
    });

    await ctx.test('archive and unarchive conversation', async () => {
      const archive = await ctx.ws.post(
        `/private/chat/conversations/${conversationId}/archive`,
        {},
      );
      ctx.expectStatus(archive, [200, 201], 'archive');
      const unarchive = await ctx.ws.post(
        `/private/chat/conversations/${conversationId}/unarchive`,
        {},
      );
      ctx.expectStatus(unarchive, [200, 201], 'unarchive');
    });

    await ctx.test('chat notification preferences and list', async () => {
      const prefs = await ctx.ws.get('/private/chat/notifications/preferences');
      const before = ctx.data(prefs, 'chat notification prefs');
      const update = await ctx.ws.put('/private/chat/notifications/preferences', before || {});
      ctx.expectStatus(update, 200, 'update chat prefs');
      const list = await ctx.ws.get('/private/chat/notifications');
      ctx.expectStatus(list, 200, 'chat notifications');
    });

    await ctx.test('report conversation', async () => {
      const res = await ctx.ws.post(
        `/private/chat/conversations/${conversationId}/report`,
        { reason: 'spam', details: `${ctx.marker} QA report — safe to delete` },
      );
      if (
        res.status === 400 &&
        String(res.body?.message || '').includes('already have a pending report')
      ) {
        // A prior interrupted run left an unresolved report for the same
        // conversation. The API is correctly idempotent; treat it as satisfied
        // instead of failing the suite. This must run before ctx.data(), which
        // throws on non-2xx responses.
        return 'existing pending report reused';
      }
      const body = ctx.data(res, 'report conversation');
      reportId = body?.id;
      ctx.expect(!!reportId, 'report id missing', res);
      ctx.dbRow('chat_reports', reportId);
    });

    await ctx.test('delete QA messages', async () => {
      const first = await ctx.ws.del(`/private/chat/messages/${attachmentMessageId}`);
      ctx.expectStatus(first, [200, 204], 'delete attachment message');
      attachmentMessageId = null;
      const second = await ctx.ws.del(`/private/chat/messages/${messageId}`);
      ctx.expectStatus(second, [200, 204], 'delete text message');
      messageId = null;
    });
  },
};
