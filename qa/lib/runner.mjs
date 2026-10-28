import { compact } from './client.mjs';

export class Context {
  constructor({ config, ws, platform, supplier, shared }) {
    this.config = config;
    this.ws = ws;
    this.platform = platform;
    this.supplier = supplier;
    this.shared = shared;
    this.state = shared.state;
    this.marker = config.marker;
    this.results = shared.results;
    this.cleanups = shared.cleanups;
    this.dbCleanup = shared.dbCleanup;
    this.coverage = shared.coverage;
    this.suite = null;
    this.currentTest = null;
  }

  setSuite(suite) {
    this.suite = suite;
  }

  async test(name, fn) {
    const started = Date.now();
    try {
      const detail = await fn();
      this.results.push({
        suite: this.suite.id,
        name,
        status: 'pass',
        ms: Date.now() - started,
        detail: typeof detail === 'string' ? detail : undefined,
      });
      process.stdout.write('.');
      return true;
    } catch (error) {
      const status =
        error?.response?.status ||
        (error?.name === 'AbortError' ? 'TIMEOUT' : undefined);
      this.results.push({
        suite: this.suite.id,
        name,
        status: 'fail',
        ms: Date.now() - started,
        httpStatus: status,
        detail: compact(error?.message || error, 700),
        requestId: error?.response?.requestId,
      });
      process.stdout.write('F');
      return false;
    }
  }

  skip(name, reason) {
    this.results.push({
      suite: this.suite.id,
      name,
      status: 'skip',
      ms: 0,
      detail: reason,
    });
    process.stdout.write('s');
  }

  warn(name, detail) {
    this.results.push({
      suite: this.suite.id,
      name,
      status: 'warn',
      ms: 0,
      detail: compact(detail, 700),
    });
    process.stdout.write('w');
  }

  expectStatus(response, expected, label = 'status') {
    const allowed = Array.isArray(expected) ? expected : [expected];
    if (!allowed.includes(response.status)) {
      const error = new Error(
        `${label}: expected ${allowed.join('/')} but got ${response.status} — ${compact(response.body, 400)}`,
      );
      error.response = response;
      throw error;
    }
    return response;
  }

  expectOk(response, label = 'request') {
    if (response.status < 200 || response.status >= 300) {
      const error = new Error(
        `${label}: expected 2xx but got ${response.status} — ${compact(response.body, 400)}`,
      );
      error.response = response;
      throw error;
    }
    return response;
  }

  expect(condition, message, response) {
    if (!condition) {
      const error = new Error(message);
      if (response) error.response = response;
      throw error;
    }
  }

  /** Register a cleanup step; executed in reverse order before reporting. */
  cleanup(name, fn) {
    this.cleanups.push({ name, fn, suite: this.suite?.id });
  }

  /** Record a row that has no delete API; emitted to cleanup.sql. */
  dbRow(table, id) {
    if (!table || !id) return;
    this.dbCleanup.push({ table, id, suite: this.suite?.id });
  }

  data(response, label = 'response') {
    if (!response || response.status < 200 || response.status >= 300) {
      const error = new Error(
        `${label}: ${response?.status} — ${compact(response?.body, 400)}`,
      );
      if (response) error.response = response;
      throw error;
    }
    return response.body;
  }
}

export async function runSuites({ suites, config, ws, platform, supplier }) {
  const shared = {
    state: {},
    results: [],
    cleanups: [],
    dbCleanup: [],
    coverage: { routeSweep: null, workflows: {} },
  };
  const ctx = new Context({ config, ws, platform, supplier, shared });

  for (const suite of suites) {
    if (suite.requires === 'platform' && !platform) {
      ctx.setSuite(suite);
      ctx.skip('platform suites', 'QA_PLATFORM_API_KEY not configured');
      continue;
    }
    if (suite.requires === 'workspace' && !ws) {
      ctx.setSuite(suite);
      ctx.skip('workspace suites', 'QA_API_KEY not configured');
      continue;
    }

    ctx.setSuite(suite);
    process.stdout.write(`\n${suite.id} ${suite.title} `);
    const started = Date.now();
    try {
      await suite.run(ctx);
    } catch (error) {
      ctx.results.push({
        suite: suite.id,
        name: 'suite crashed',
        status: 'fail',
        ms: Date.now() - started,
        detail: compact(error?.stack || error?.message || error, 1200),
      });
      process.stdout.write('X');
    }
  }

  // Cleanups run regardless of failures, so a broken assertion never leaks
  // fixtures into production.
  for (const item of [...shared.cleanups].reverse()) {
    try {
      await item.fn();
      shared.results.push({
        suite: 'cleanup',
        name: item.name,
        status: 'pass',
        ms: 0,
      });
    } catch (error) {
      shared.results.push({
        suite: 'cleanup',
        name: item.name,
        status: 'fail',
        ms: 0,
        detail: compact(error?.message || error, 500),
      });
    }
  }

  return shared;
}
