#!/usr/bin/env node
/**
 * Zero-cost uptime probe. Run from cron or a workflow:
 *   node scripts/uptime-check.mjs
 *   node scripts/uptime-check.mjs https://api.indnet.in https://indnet.in
 *
 * Exits 1 when any probe fails so a cron wrapper can alert. Prints one JSON
 * line with the observed status and latency.
 */
const customUrls = process.argv.slice(2).filter((arg) => !arg.startsWith('--'));

const DEFAULT_TARGETS = [
  { name: 'api-health', url: 'https://api.indnet.in/api/v1/health', expect: 200 },
  { name: 'api-ready', url: 'https://api.indnet.in/ready', expect: 200 },
  { name: 'api-alt-health', url: 'https://api.indnetglobal.com/api/v1/health', expect: 200 },
  { name: 'site-health', url: 'https://indnet.in/health', expect: 200 },
  { name: 'site-ready', url: 'https://indnet.in/ready', expect: 200 },
  { name: 'site', url: 'https://indnet.in/', expect: 200 },
  { name: 'site-alt', url: 'https://indnetglobal.com/', expect: 200 },
  { name: 'sitemap', url: 'https://indnet.in/sitemap.xml', expect: 200 },
  { name: 'reviews-route', url: 'https://indnet.in/workspace/reviews', expect: [200, 307, 308] },
];

const targets = customUrls.length
  ? customUrls.map((url, index) => ({
      name: `target-${index + 1}`,
      url,
      expect: 200,
    }))
  : DEFAULT_TARGETS;

const probe = async (target) => {
  const started = Date.now();
  try {
    const response = await fetch(target.url, {
      method: 'GET',
      redirect: 'manual',
      signal: AbortSignal.timeout(25000),
      headers: { 'user-agent': 'indnet-uptime-check/1.0' },
    });
    const expected = Array.isArray(target.expect) ? target.expect : [target.expect];
    return {
      name: target.name,
      url: target.url,
      status: response.status,
      ok: expected.includes(response.status),
      ms: Date.now() - started,
    };
  } catch (error) {
    return {
      name: target.name,
      url: target.url,
      status: 0,
      ok: false,
      ms: Date.now() - started,
      error: error instanceof Error ? error.message : String(error),
    };
  }
};

const results = await Promise.all(targets.map(probe));
const failed = results.filter((result) => !result.ok);
console.log(
  JSON.stringify(
    {
      checked_at: new Date().toISOString(),
      ok: failed.length === 0,
      failed: failed.length,
      results,
    },
    null,
    2,
  ),
);
if (failed.length) process.exitCode = 1;
