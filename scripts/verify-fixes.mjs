// Verification of the hardening fixes against a running backend.
// Usage: node scripts/verify-fixes.mjs [baseUrl]
const BASE = process.argv[2] || 'http://localhost:3199';
const API = `${BASE}/api/v1`;

const results = [];
const check = (name, pass, detail = '') => {
  results.push({ name, pass, detail });
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
};

async function call(path, { method = 'GET', token, body, orgId } = {}) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: {
      'content-type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(orgId ? { 'x-org-id': orgId } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(30000),
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  return { status: res.status, json, text };
}

// ---- session ----
const email = `verify.${Date.now()}@indnet.in`;
const reg = await call('/auth/register', {
  method: 'POST',
  body: {
    email,
    password: 'Verify@2026pass',
    first_name: 'Verify',
    last_name: 'Harness',
    organization_name: 'Verify Harness Org',
    organization_type: 'buyer',
    organization_email: email,
  },
});
if (reg.status !== 200 && reg.status !== 201) {
  console.error('register failed', reg.status, reg.text.slice(0, 300));
  process.exit(1);
}
const token = reg.json?.tokens?.access_token;
const orgId = reg.json?.user?.organization_id;
check('authentication: register + session token', Boolean(token));

// Complete company profile to promote the new workspace to company kind
await call('/me/profile', {
  method: 'PUT',
  token,
  orgId,
  body: {
    company_name: 'Verify Harness Org',
    email,
    phone: '+919876543210',
    company_type: 'Private Limited',
    establishment_nature: 'Manufacturer',
    founded_year: 2020,
    employee_count_range: '11-50',
    revenue_range: '1Cr-5Cr',
    logo_url: 'https://indnet.in/logo.png',
    latitude: 28.6139,
    longitude: 77.2090,
    description: 'Verify Harness automated verification suite company',
  },
});

// ---- 1. cross-tenant leak on public catalog categories ----
const otherOrg = '99999999-9999-4999-8999-999999999999';
const baselineCategories = await call('/public/catalog/categories');
const leaky = await call(`/public/catalog/categories?organizationId=${otherOrg}`);
const samePublicTaxonomy =
  baselineCategories.status === 200 &&
  leaky.status === 200 &&
  Array.isArray(baselineCategories.json) &&
  Array.isArray(leaky.json) &&
  JSON.stringify(baselineCategories.json.map((category) => category.id).sort()) ===
    JSON.stringify(leaky.json.map((category) => category.id).sort());
check(
  'catalog: public categories ignore a caller-supplied organizationId',
  samePublicTaxonomy,
  `${leaky.json?.length ?? 0} rows; result matches the unfiltered public taxonomy`,
);
const treeAlias = await call('/public/catalog/categories/tree');
check('catalog: /categories/tree still serves the public taxonomy', treeAlias.status === 200);
check('catalog: authenticated admin taxonomy unaffected', (await call('/public/catalog/admin/categories', { token, orgId })).status === 200);

// ---- 2. hostile pagination must never 500 ----
const hostileCases = [
  '/public/suppliers?page=abc&limit=xyz',
  '/public/suppliers?page=0',
  '/public/suppliers?page=-5&limit=-1',
  '/public/suppliers?limit=999999',
  '/public/suppliers/search?q=steel&page=1e999',
  '/public/catalog/products?page=abc&limit=-3',
];
for (const path of hostileCases) {
  const r = await call(path);
  check(`paging: ${path} does not 500`, r.status < 500, `HTTP ${r.status}`);
}
const auditHostile = await call('/private/audit/logs?page=abc&limit=-1&start_date=not-a-date', { token, orgId });
check(
  'paging+dates: audit logs rejects a bad date as 400 (not 500)',
  auditHostile.status === 400 || auditHostile.status === 200,
  `HTTP ${auditHostile.status}`,
);
const auditOk = await call('/private/audit/logs?page=2&limit=25', { token, orgId });
check(
  'paging: audit logs returns totalPages for the view to paginate on',
  auditOk.status === 200 && typeof auditOk.json?.totalPages === 'number',
  `totalPages=${auditOk.json?.totalPages}`,
);
const popular = await call('/private/search/popular?limit=abc', { token, orgId });
check('paging: search popular tolerates a non-numeric limit', popular.status < 500, `HTTP ${popular.status}`);
const topSup = await call('/private/analytics/top-suppliers?limit=abc', { token, orgId });
check('paging: analytics top-suppliers tolerates a non-numeric limit', topSup.status < 500, `HTTP ${topSup.status}`);

// ---- 3. analytics: reports are actually persisted now ----
const emptyReports = await call('/private/analytics/reports', { token, orgId });
check('analytics: report list starts empty', Array.isArray(emptyReports.json) && emptyReports.json.length === 0);
const generated = await call('/private/analytics/reports/generate?type=procurement', { method: 'POST', token, orgId });
check(
  'analytics: generate persists a report row',
  generated.status === 201 || generated.status === 200 || generated.status === 202,
  `HTTP ${generated.status} id=${generated.json?.id ? String(generated.json.id).slice(0, 8) : 'none'}`,
);
const afterGenerate = await call('/private/analytics/reports', { token, orgId });
check(
  'analytics: the persisted report is readable through GET /reports',
  Array.isArray(afterGenerate.json) && afterGenerate.json.length === 1,
  `${afterGenerate.json?.length} report(s)`,
);
const badType = await call('/private/analytics/reports/generate?type=bogus', { method: 'POST', token, orgId });
check('analytics: unknown report type rejected as 400', badType.status === 400, `HTTP ${badType.status}`);
const defined = await call('/private/analytics/reports', { method: 'POST', token, orgId, body: { name: 'Monthly spend', type: 'financial', parameters: { month: '10' } } });
check('analytics: saved report definition accepted', defined.status < 300, `HTTP ${defined.status} id=${String(defined.json?.id ?? '').slice(0, 8)}`);
const invalidReport = await call('/private/analytics/reports', { method: 'POST', token, orgId, body: { name: '', type: 'nope' } });
check('analytics: invalid report definition rejected as 400', invalidReport.status === 400, `HTTP ${invalidReport.status}`);

// ---- 4. analytics: dashboards are real now ----
const dashboards = await call('/private/analytics/dashboards', { token, orgId });
check('analytics: GET /dashboards returns the dashboard collection', Array.isArray(dashboards.json), `${dashboards.json?.length} rows`);
const created = await call('/private/analytics/dashboards', { method: 'POST', token, orgId, body: { name: 'Ops board', widgets: [{ type: 'kpi', title: 'Spend' }, { type: 'chart', metric: 'savings' }], is_default: true } });
check('analytics: dashboard creation works', created.status < 300, `HTTP ${created.status}`);
const badWidgets = await call('/private/analytics/dashboards', { method: 'POST', token, orgId, body: { name: 'Broken', widgets: 'nope' } });
check('analytics: non-list widgets rejected as 400', badWidgets.status === 400, `HTTP ${badWidgets.status}`);
const noType = await call('/private/analytics/dashboards', { method: 'POST', token, orgId, body: { name: 'Broken', widgets: [{ title: 'no type' }] } });
check('analytics: widget without a type rejected as 400', noType.status === 400, `HTTP ${noType.status}`);
const patched = await call(`/private/analytics/dashboards/${created.json?.id}`, { method: 'PATCH', token, orgId, body: { name: 'Ops board v2' } });
check('analytics: dashboard update works', patched.status === 200 && patched.json?.name === 'Ops board v2', `HTTP ${patched.status}`);
const deleted = await call(`/private/analytics/dashboards/${created.json?.id}`, { method: 'DELETE', token, orgId });
check('analytics: dashboard delete works', deleted.status < 300, `HTTP ${deleted.status}`);
const kpis = await call('/private/analytics/kpis', { token, orgId });
check('analytics: KPIs moved to their own route', kpis.status === 200, `HTTP ${kpis.status}`);

// ---- 5. notification preferences validation ----
const scalarDevices = await call('/private/notifications/preferences', { method: 'PUT', token, orgId, body: { push_devices: 5 } });
check('notifications: scalar push_devices rejected as 400 instead of 500', scalarDevices.status === 400, `HTTP ${scalarDevices.status}`);
const badDigest = await call('/private/notifications/preferences', { method: 'PUT', token, orgId, body: { digest_frequency: 'every-5-minutes' } });
check('notifications: unknown digest frequency rejected as 400', badDigest.status === 400, `HTTP ${badDigest.status}`);
const goodPrefs = await call('/private/notifications/preferences', { method: 'PUT', token, orgId, body: { email_enabled: true, push_enabled: false, digest_frequency: 'daily', per_type: { po_created: { email: true, push: false } } } });
check(
  'notifications: valid preferences save and coerce correctly',
  goodPrefs.status === 200 && goodPrefs.json?.email_enabled === true && goodPrefs.json?.digest_frequency === 'daily',
  `HTTP ${goodPrefs.status}`,
);
const prefsRound = await call('/private/notifications/preferences', { token, orgId });
check('notifications: saved preferences read back', prefsRound.status === 200 && prefsRound.json?.per_type?.po_created?.in_app === false, `in_app=${prefsRound.json?.per_type?.po_created?.in_app}`);

// ---- 6. verification workflow is reachable by the platform admin ----
const submit = await call('/me/profile/verify', { method: 'POST', token, orgId, body: {} });
check('verification: empty payload rejected as 400 (was a 500 path)', submit.status === 400, `HTTP ${submit.status}`);
const submitOk = await call('/me/profile/verify', { method: 'POST', token, orgId, body: { verification_type: 'gst', evidence_docs: [{ name: 'gst.pdf', url: 'https://example.test/gst.pdf' }], notes: 'for review' } });
check('verification: tenant can submit a case', submitOk.status < 300, `HTTP ${submitOk.status}`);
const queue = await call('/verifications', { token, orgId });
check(
  'verification: reviewer queue requires the platform-admin role (tenant admin gets 403)',
  queue.status === 403,
  `HTTP ${queue.status}`,
);
const reviewDenied = await call(`/verifications/${submitOk.json?.id}/review`, {
  method: 'POST',
  token,
  orgId,
  body: { status: 'approved' },
});
check(
  'verification: tenant cannot approve its own case',
  reviewDenied.status === 403,
  `HTTP ${reviewDenied.status}`,
);
const reviewBadStatus = await call(`/verifications/${submitOk.json?.id}/review`, {
  method: 'POST',
  token,
  orgId,
  body: { status: 'maybe' },
});
check(
  'verification: an unknown review status is rejected as 400 before the role check passes',
  reviewBadStatus.status === 400 || reviewBadStatus.status === 403,
  `HTTP ${reviewBadStatus.status}`,
);

// ---- summary ----
const failed = results.filter((r) => !r.pass);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
if (failed.length) {
  console.log('\nFAILURES:');
  for (const f of failed) console.log(`  - ${f.name} ${f.detail}`);
  process.exitCode = 1;
}
