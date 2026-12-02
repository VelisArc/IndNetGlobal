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
import { spawnSync } from 'node:child_process';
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
import surfaces from './suites/14-surfaces.mjs';
import accountKind from './suites/15-account-kind.mjs';
import negotiation from './suites/16-negotiation.mjs';
import predictiveAnalytics from './suites/17-predictive-analytics.mjs';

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
  surfaces,
  accountKind,
  negotiation,
  predictiveAnalytics,
];

const onlyRaw = process.argv.find((arg) => arg.startsWith('--suite='))?.split('=')[1];
const onlyList = onlyRaw ? onlyRaw.split(',').map((s) => s.trim()) : null;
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

// Company-only suites need a company workspace. The primary QA workspace is
// often a personal account, so detect the kind and skip those suites instead of
// reporting a wave of expected 403s.
const identity = await ws
  .get(`/public/orgs/${encodeURIComponent(config.orgId)}/identity`, { retry: 1 })
  .catch(() => null);
const workspaceKind = identity?.body?.kind === 'company' ? 'company' : 'personal';
config.workspaceKind = workspaceKind;

// Suites that exercise company modules. They cannot run against a personal
// workspace now that the API enforces the account-kind boundary.
const COMPANY_SUITES = new Set([
  '01', '03', '04', '05', '06', '07', '08', '09', '10', '11', '12', '14', '17',
]);
const needsCompany = (suite) =>
  suite.requires === 'company' || COMPANY_SUITES.has(suite.id.slice(0, 2));

const selected = suites.filter((suite) => {
  if (onlyList && !onlyList.some((prefix) => suite.id.startsWith(prefix))) return false;
  if (needsCompany(suite) && workspaceKind !== 'company') return false;
  return true;
});
const skippedByKind = suites.filter(
  (suite) =>
    (!onlyList || onlyList.some((prefix) => suite.id.startsWith(prefix))) &&
    needsCompany(suite) &&
    workspaceKind !== 'company',
);

const startedAt = Date.now();
console.log(`IndNetGlobal QA · ${config.apiBase}`);
console.log(`marker ${config.marker} · ${selected.length} suites · workspace ${workspaceKind}`);
if (skippedByKind.length) {
  console.log(
    `skipped company suites (personal workspace): ${skippedByKind.map((suite) => suite.id).join(', ')}`,
  );
}

const shared = await runSuites({ suites: selected, config, ws, platform, supplier });
shared.platformAvailable = Boolean(platform);
shared.supplierAvailable = Boolean(supplier);

const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const outDir = path.join(ROOT, 'qa', 'reports', stamp);
const { reportPath, payload, cleanupFile } = writeReport({ config, shared, startedAt, outDir });

// Fixtures without a DELETE endpoint leave rows behind. When the database host
// is configured, apply the generated, id-only cleanup script right away so a
// run never leaves QA data in production.
let cleanupError = null;
if (!process.argv.includes('--no-cleanup') && config.sshHost && config.sshKey) {
  const sql = fs.readFileSync(cleanupFile, 'utf8');
  const result = spawnSync(
    'ssh',
    [
      '-i',
      config.sshKey,
      '-o',
      'StrictHostKeyChecking=no',
      config.sshHost,
      `sudo -u postgres psql -d ${config.dbName} -v ON_ERROR_STOP=1 -q`,
    ],
    { input: sql, encoding: 'utf8', timeout: 120000 },
  );
  if (result.status !== 0) {
    cleanupError = (result.stderr || result.stdout || 'cleanup failed').trim();
    console.log(`\ncleanup FAILED: ${cleanupError.split(/\r?\n/).slice(-3).join(' | ')}`);
  } else {
    console.log(`cleanup applied · ${cleanupFile}`);
  }
} else if (!process.argv.includes('--no-cleanup')) {
  console.log(`cleanup skipped (no QA_SSH_HOST/QA_SSH_KEY) · ${cleanupFile}`);
}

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

process.exit(payload.failures.length || cleanupError ? 1 : 0);
