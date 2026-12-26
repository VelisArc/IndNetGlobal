import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../lib/env.mjs';
import { ApiClient } from '../lib/client.mjs';

const ZERO_UUID = '00000000-0000-4000-8000-000000000000';

const PARAM_VALUES = {
  id: ZERO_UUID,
  userId: ZERO_UUID,
  targetOrgId: ZERO_UUID,
  orderId: ZERO_UUID,
  orgId: ZERO_UUID,
  productId: ZERO_UUID,
  imageId: ZERO_UUID,
  messageId: ZERO_UUID,
  conversationId: ZERO_UUID,
  shipmentId: ZERO_UUID,
  blanketPoId: ZERO_UUID,
  supplierId: ZERO_UUID,
  blueprintId: ZERO_UUID,
  bomItemId: ZERO_UUID,
  rfqId: ZERO_UUID,
  itemId: ZERO_UUID,
  warehouseId: ZERO_UUID,
  transferId: ZERO_UUID,
  approvalId: ZERO_UUID,
  version: '1',
  type: 'product',
  resource: 'orders',
  status: 'new',
  emoji: 'like',
  slug: 'qa',
  name: 'qa',
};

const SKIP_PREFIXES = [
  '/api/v1/private/admin',
  '/api/v1/internal',
  '/api/v1/metrics',
  '/api/v1/subscription/checkout',
  '/api/v1/private/analytics/export',
  '/api/v1/private/audit/export',
  '/api/v1/webhooks',
];

// Routes that intentionally answer 403 for a full workspace key: account
// verification and payment gateway provider configurations are platform-only,
// and contact details are readable only for organisations the workspace is
// actually connected to (the sweep uses a placeholder id).
const EXPECTED_FORBIDDEN = [
  /^\/api\/v1\/private\/api-keys(\/.*)?$/,
  /^\/api\/v1\/verifications(\/.*)?$/,
  /^\/api\/v1\/private\/payment\/gateway\/providers(\/.*)?$/,
  /^\/api\/v1\/private\/iam\/connections\/[^/]+\/contacts$/,
];

function fillParams(route) {
  return route.replace(/:([A-Za-z0-9_]+)/g, (_, name) => PARAM_VALUES[name] || ZERO_UUID);
}

export default {
  id: '02-route-sweep',
  title: 'broad GET reachability across the route inventory',
  async run(ctx) {
    const inventory = JSON.parse(
      fs.readFileSync(path.join(ROOT, 'scripts', 'backend-routes.json'), 'utf8'),
    );

    const authenticated = inventory.filter(
      (route) =>
        route.method === 'GET' &&
        !route.pub &&
        !SKIP_PREFIXES.some((prefix) => route.path.startsWith(prefix)),
    );
    const publicRoutes = inventory.filter(
      (route) =>
        route.method === 'GET' &&
        route.pub &&
        !route.path.startsWith('/api/v1/webhooks') &&
        !route.path.startsWith('/api/v1/internal'),
    );

    const anon = new ApiClient({
      baseUrl: ctx.config.apiBase,
      apiKey: '',
      timeoutMs: ctx.config.timeoutMs,
    });

    const serverErrors = [];
    const unauthorized = [];
    const forbidden = [];
    const clientErrors = [];
    const exercised = [];
    let ok = 0;

    for (const route of authenticated) {
      const target = fillParams(route.path);
      let res = await ctx.ws.get(target, { retry: 2 });
      // A dropped connection or a deploy window is not a server defect; the
      // client retries GETs once before flagging, so the sweep stays about the
      // API rather than the network.
      exercised.push({ route: route.path, target, status: res.status, ms: res.ms });

      if (res.status === 0 || res.status >= 500) {
        serverErrors.push({ route: route.path, target, status: res.status, body: res.text.slice(0, 300) });
      } else if (res.status === 401) {
        unauthorized.push({ route: route.path, target, status: res.status });
      } else if (res.status === 403) {
        forbidden.push({ route: route.path, target, status: res.status });
      } else if (res.status >= 400) {
        clientErrors.push({ route: route.path, target, status: res.status });
      } else {
        ok += 1;
      }
    }

    let publicOk = 0;
    const publicErrors = [];
    for (const route of publicRoutes) {
      const target = fillParams(route.path);
      const res = await anon.get(target, { retry: 1 });
      exercised.push({ route: route.path, target, status: res.status, ms: res.ms, public: true });
      if (res.status === 0 || res.status >= 500) {
        publicErrors.push({ route: route.path, target, status: res.status, body: res.text.slice(0, 300) });
      } else if (res.status < 400) {
        publicOk += 1;
      }
    }

    const mutating = inventory.filter(
      (route) =>
        route.method !== 'GET' &&
        !route.path.startsWith('/api/v1/private/admin') &&
        !route.path.startsWith('/api/v1/webhooks'),
    ).length;
    const adminGated = inventory.filter((route) => route.path.startsWith('/api/v1/private/admin')).length;

    const expectedForbidden = forbidden.filter((entry) =>
      EXPECTED_FORBIDDEN.some((pattern) => pattern.test(entry.route)),
    );
    const unexpectedForbidden = forbidden.filter(
      (entry) =>
        !EXPECTED_FORBIDDEN.some((pattern) => pattern.test(entry.route)),
    );

    ctx.coverage.routeSweep = {
      authenticatedRoutes: authenticated.length,
      publicRoutes: publicRoutes.length,
      exercised: exercised.length,
      ok,
      publicOk,
      serverErrors: serverErrors.length,
      unauthorized: unauthorized.length,
      forbidden: forbidden.length,
      expectedForbidden: expectedForbidden.length,
      unexpectedForbidden: unexpectedForbidden.length,
      clientErrors: clientErrors.length,
      mutatingRoutes: mutating,
      adminGated,
      serverErrorDetails: serverErrors.slice(0, 40),
      unauthorizedDetails: unauthorized.slice(0, 20),
      expectedForbiddenDetails: expectedForbidden.slice(0, 20),
      forbiddenDetails: unexpectedForbidden.slice(0, 40),
      publicErrorDetails: publicErrors.slice(0, 20),
    };

    await ctx.test('authenticated GET sweep has no 5xx or 401', async () => {
      ctx.expect(
        serverErrors.length === 0 && unauthorized.length === 0,
        `${serverErrors.length} server errors, ${unauthorized.length} auth failures of ${authenticated.length} routes`,
      );
      return `${authenticated.length} routes · ${ok} ok · ${clientErrors.length} expected 4xx · ${forbidden.length} scope-gated`;
    });

    await ctx.test('public GET sweep has no 5xx', async () => {
      ctx.expect(
        publicErrors.length === 0,
        `${publicErrors.length} server errors of ${publicRoutes.length} public routes`,
      );
      return `${publicRoutes.length} public routes · ${publicOk} ok`;
    });

    for (const failure of [...serverErrors, ...publicErrors].slice(0, 10)) {
      ctx.warn(`sweep ${failure.status} ${failure.route}`, failure.body);
    }

    for (const gate of unexpectedForbidden.slice(0, 8)) {
      ctx.warn(
        `scope-gated ${gate.route}`,
        ctx.config.workspaceKind === 'personal'
          ? 'Company module — denied for a personal workspace'
          : 'Workspace key lacks this scope or role',
      );
    }
  },
};
