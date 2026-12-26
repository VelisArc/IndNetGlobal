import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

function parseEnvFile(file) {
  if (!fs.existsSync(file)) return {};
  const out = {};
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)$/i);
    if (!match) continue;
    out[match[1]] = match[2].trim().replace(/^['"]|['"]$/g, '');
  }
  return out;
}

export function loadConfig() {
  const fileEnv = parseEnvFile(path.join(ROOT, '.qa.env'));
  const env = { ...fileEnv, ...process.env };

  const apiBase = (env.QA_API_BASE || 'https://api.indnet.in/api/v1').replace(/\/+$/, '');
  const workspaceKey = env.QA_API_KEY || '';
  const platformKey = env.QA_PLATFORM_API_KEY || '';
  // A stable marker prefix makes fixtures easy to spot, but reusing the same
  // full marker every run collides with rows left behind by an interrupted
  // run (the catalog category slug rejects duplicates). Always scope the run.
  const markerPrefix = env.QA_MARKER || `QA-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}`;
  const runToken = `${new Date().toISOString().slice(11, 19).replace(/:/g, '')}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`;
  const marker = `${markerPrefix}-${runToken}`;

  return {
    apiBase,
    workspaceKey,
    platformKey,
    supplierKey: env.QA_SUPPLIER_API_KEY || '',
    workspaceToken: env.QA_WORKSPACE_TOKEN || '',
    supplierToken: env.QA_SUPPLIER_TOKEN || '',
    platformToken: env.QA_PLATFORM_TOKEN || '',
    supplierOrgId: env.QA_SUPPLIER_ORG_ID || '',
    supplierEmail: env.QA_SUPPLIER_EMAIL || '',
    marker,
    orgId: env.QA_ORG_ID || '',
    userEmail: env.QA_USER_EMAIL || '',
    sshHost: env.QA_SSH_HOST || '',
    sshKey: env.QA_SSH_KEY || '',
    dbName: env.QA_DB_NAME || 'indnetglobal',
    timeoutMs: Number(env.QA_TIMEOUT_MS || 30000),
    skipSlow: env.QA_SKIP_SLOW === 'true',
  };
}
