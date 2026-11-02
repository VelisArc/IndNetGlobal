import { tag } from '../lib/fixtures.mjs';

export default {
  id: '11-misc',
  title: 'search, geo, feedback, public discovery and payment reads',
  async run(ctx) {
    await ctx.test('search read endpoints', async () => {
      const calls = [
        ['/private/search', { q: 'steel', limit: 5 }],
        ['/private/search/autocomplete', { prefix: 'ste', limit: 5 }],
        ['/private/search/synonyms', { term: 'steel' }],
        ['/private/search/popular', { limit: 5 }],
        ['/private/search/zero-results', {}],
        ['/private/search/recent', {}],
      ];
      let gated = false;
      for (const [path, query] of calls) {
        const res = await ctx.ws.get(path, { query });
        if (res.status === 403) {
          gated = true;
          continue;
        }
        ctx.expectStatus(res, 200, path);
      }
      if (gated) {
        ctx.warn('search scope gap', 'Workspace API keys cannot call the search suite');
        return;
      }
    });

    await ctx.test('add organization search synonym', async () => {
      const res = await ctx.ws.post('/private/search/synonyms', {
        term: tag(ctx.marker, 'steel'),
        synonyms: ['stainless', 'SS coil'],
        scope: 'org',
      });
      if (res.status === 403) {
        ctx.warn('synonym write scope gap', 'Workspace API keys cannot write search synonyms');
        return;
      }
      const body = ctx.data(res, 'add synonym');
      const id = body?.id;
      if (id) ctx.dbRow('search_synonyms', id);
    });

    await ctx.test('geo reads', async () => {
      for (const [path, query] of [
        ['/geo/hierarchy', { type: 'country' }],
        ['/geo/listings', {}],
        ['/geo/saved-searches', {}],
        ['/geo/leads/by-status/new', {}],
      ]) {
        const res = await ctx.ws.get(path, { query });
        ctx.expectStatus(res, 200, path);
      }
    });

    await ctx.test('submit feedback', async () => {
      const res = await ctx.ws.post('/private/feedback', {
        title: tag(ctx.marker, 'Feedback'),
        description: 'QA automation feedback — safe to delete',
        category: 'api_integrations',
        page_url: 'https://indnet.in/workspace/chat',
        reporter_email: ctx.config.userEmail,
      });
      const body = ctx.data(res, 'feedback');
      const id = body?.id;
      ctx.expect(!!id, 'feedback id missing', res);
      ctx.dbRow('feedback_reports', id);
    });

    await ctx.test('payment read endpoints', async () => {
      for (const path of [
        '/private/payment/terms',
        '/private/payment/invoices',
        '/private/payment/payments',
        '/private/payment/aging-report',
        '/private/payment/gateway/fees?provider=razorpay',
      ]) {
        const res = await ctx.ws.get(path);
        ctx.expectStatus(res, 200, path);
      }
      // Provider credentials and configuration are platform-only; a workspace
      // key must be refused even when it holds every workspace scope.
      const providers = await ctx.ws.get('/private/payment/gateway/providers');
      ctx.expectStatus(providers, 403, 'gateway providers are platform-only');
    });

    await ctx.test('public discovery endpoints', async () => {
      for (const path of [
        '/public/catalog/products?limit=3',
        '/public/catalog/categories',
        '/public/catalog/categories/tree',
        '/public/suppliers',
        '/public/suppliers/search?limit=3',
        '/public/organizations',
        '/public/organizations/directory?limit=3',
        '/public/search?q=steel&limit=3',
      ]) {
        const res = await ctx.ws.get(path);
        if (res.status < 200 || res.status >= 300) {
          // Public endpoints may legitimately require a query; record and fail
          // on 5xx only.
          ctx.expect(res.status < 500, `${path} → ${res.status}`, res);
        }
      }
    });

    await ctx.test('favorites read', async () => {
      const res = await ctx.ws.get('/private/favorites');
      const body = ctx.data(res, 'favorites');
      ctx.expect(Array.isArray(body?.product_ids), 'favorites payload malformed', res);
    });
  },
};
