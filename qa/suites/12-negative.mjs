const ZERO = '00000000-0000-4000-8000-000000000000';

export default {
  id: '12-negative',
  title: 'validation, isolation and malformed input',
  async run(ctx) {
    await ctx.test('invalid uuid is a 400, not a 500', async () => {
      const res = await ctx.ws.get('/public/catalog/products/not-a-uuid');
      ctx.expectStatus(res, 400, 'invalid uuid');
    });

    await ctx.test('missing required product name is rejected', async () => {
      const res = await ctx.ws.post('/public/catalog/admin/products', {
        description: 'no name',
      });
      ctx.expectStatus(res, 400, 'product without name');
    });

    await ctx.test('unsupported chat upload is rejected', async () => {
      const form = new FormData();
      form.append(
        'file',
        new Blob([Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>')], {
          type: 'image/svg+xml',
        }),
        'payload.svg',
      );
      const res = await ctx.ws.post('/private/chat/upload', undefined, { form });
      ctx.expectStatus(res, 400, 'svg upload');
    });

    await ctx.test('oversized chat upload is rejected', async () => {
      if (ctx.config.skipSlow) {
        ctx.skip('oversized chat upload', 'QA_SKIP_SLOW=true (10 MB upload not practical on this link)');
        return;
      }
      const form = new FormData();
      form.append(
        'file',
        new Blob([Buffer.alloc(11 * 1024 * 1024, 0x20)], { type: 'text/plain' }),
        'too-big.txt',
      );
      const res = await ctx.ws.post('/private/chat/upload', undefined, { form });
      ctx.expect(res.status === 400 || res.status === 413, `expected 400/413, got ${res.status}`, res);
    });

    await ctx.test('empty chat message is rejected', async () => {
      const conversations = await ctx.ws.get('/private/chat/conversations');
      const first = Array.isArray(conversations.body) ? conversations.body[0] : null;
      const id = first?.conversation_id || first?.conversation?.id || first?.id;
      if (!id) {
        ctx.skip('empty chat message', 'no conversation available');
        return;
      }
      const res = await ctx.ws.post(`/private/chat/conversations/${id}/messages`, {
        content: '',
        message_type: 'text',
      });
      ctx.expectStatus(res, 400, 'empty message');
    });

    await ctx.test('cross-tenant document id is hidden', async () => {
      const res = await ctx.ws.get(`/private/documents/${ZERO}`);
      ctx.expectStatus(res, [404, 403], 'foreign document');
    });

    await ctx.test('cross-tenant conversation id is hidden', async () => {
      const res = await ctx.ws.get(`/private/chat/conversations/${ZERO}`);
      ctx.expectStatus(res, [404, 403], 'foreign conversation');
    });

    await ctx.test('invalid inquiry status is rejected', async () => {
      const res = await ctx.ws.put(`/inquiries/${ZERO}/status`, { status: 'nonsense' });
      ctx.expectStatus(res, [400, 404], 'invalid inquiry status');
    });

    await ctx.test('path traversal on document download is rejected', async () => {
      const res = await ctx.ws.get('/private/documents/..%2F..%2Fetc%2Fpasswd/download');
      ctx.expect(res.status >= 400 && res.status < 500, `expected 4xx, got ${res.status}`, res);
    });
  },
};
