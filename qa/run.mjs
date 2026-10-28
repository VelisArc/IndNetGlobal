#!/usr/bin/env node
/**
 * IndNetGlobal API QA runner.
 *
 * Usage:
 *   node qa/run.mjs                 # all suites
 *   node qa/run.mjs --suite=03      # suites whose id starts with 03
 *
 * Credentials come from `.qa.env` (untracked) or the process environment:
 *   QA_API_BASE, QA_API_KEY, QA_ORG_ID, QA_USER_EMAIL, QA_PLATFORM_API_KEY
 */
import fs from 'node:fs';
import path from 'node:path';
import { loadConfig, ROOT } from './lib/env.mjs';
import { ApiClient } from './lib/client.mjs';
import { runSuites } from './lib/runner.mjs';
import { writeReport } from './lib/report.mjs';

import preflight from './suites/00-preflight.mjs';
import apiKeys from './suites/01-api-keys.mjs';
import routeSweep from './suites/02-route-sweep.mjs';
import catalog from './suites/03-catalog.mjs';
import procurement from './suites/04-procurement.mjs';
import inventory from './suites/05-inventory.mjs';
import shipments from './suites/06-shipments.mjs';
import documents from './suites/07-documents.mjs';
import chat from './suites/08-chat.mjs';
import insights from './suites/09-insights.mjs';
import account from './suites/10-account.mjs';
import misc from './suites/11-misc.mjs';
import negative from './suites/12-negative.mjs';
import platformSuite from './suites/13-platform.mjs';

const suites = [
  preflight,
  apiKeys,
  routeSweep,
  catalog,
  procurement,
  inventory,
  shipments,
  documents,
  chat,
  insights,
  account,
  misc,
  negative,
  platformSuite,
];

const only = process.argv.find((arg) => arg.startsWith('--suite='))?.split('=')[1];
const selected = only ? suites.filter((suite) => suite.id.startsWith(only)) : suites;

const config = loadConfig();
if (!config.workspaceKey) {
  console.error('QA_API_KEY is missing. Put it in .qa.env (untracked) or the environment.');
  process.exit(2);
}

const ws = new ApiClient({
  baseUrl: config.apiBase,
  apiKey: config.workspaceKey,
  timeoutMs: config.timeoutMs,
  label: 'workspace',
});
const supplier = config.supplierKey
  ? new ApiClient({
      baseUrl: config.apiBase,
      apiKey: config.supplierKey,
      timeoutMs: config.timeoutMs,
      label: 'supplier',
    })
  : null;
const platform = config.platformKey
  ? new ApiClient({
      baseUrl: config.apiBase,
      apiKey: config.platformKey,
      timeoutMs: config.timeoutMs,
      label: 'platform',
    })
  : null;

const startedAt = Date.now();
console.log(`IndNetGlobal QA · ${config.apiBase}`);
console.log(`marker ${config.marker} · ${selected.length} suites`);

const shared = await runSuites({ suites: selected, config, ws, platform, supplier });
shared.platformAvailable = Boolean(platform);
shared.supplierAvailable = Boolean(supplier);

const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const outDir = path.join(ROOT, 'qa', 'reports', stamp);
const { reportPath, payload } = writeReport({ config, shared, startedAt, outDir });

// Keep a stable pointer for tooling.
fs.writeFileSync(path.join(ROOT, 'qa', 'reports', 'latest.json'), JSON.stringify(payload, null, 2));

const { totals } = payload;
console.log('\n');
console.log(
  `pass ${totals.pass} · fail ${totals.fail} · skip ${totals.skip} · warn ${totals.warn} · ${(totals.durationMs / 1000).toFixed(1)}s`,
);
console.log(`report ${reportPath}`);
if (payload.failures.length) {
  console.log('\nFailures:');
  for (const failure of payload.failures) {
    console.log(`  ${failure.suite} / ${failure.name} — ${failure.detail}`);
  }
}

process.exit(payload.failures.length ? 1 : 0);
