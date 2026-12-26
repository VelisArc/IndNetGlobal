const crypto = require('crypto');
const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

if (!process.argv.includes('--allow-live-db')) {
  console.error('REFUSING TO RUN: pass --allow-live-db explicitly and supply QA_*_USER_ID / QA_*_ORG_ID env vars.');
  process.exit(1);
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function requireEnvUuid(name) {
  const value = String(process.env[name] || '').trim();
  if (!UUID_RE.test(value)) {
    throw new Error(`Environment variable ${name} must be a valid UUID`);
  }
  return value;
}

const DB_NAME = String(process.env.QA_DB_NAME || 'indnetglobal').trim();
if (!/^[a-zA-Z_][a-zA-Z0-9_-]*$/.test(DB_NAME)) {
  throw new Error('Invalid QA_DB_NAME');
}

function makeAndInsert(scope, userId, orgId, name) {
  const secret = 'indnet_' + scope + '_' + crypto.randomBytes(48).toString('base64url');
  const prefix = secret.slice(0, 12);
  const hash = crypto.createHash('sha256').update(secret).digest('hex');
  const scopes = JSON.stringify(scope === 'platform' ? [
    'organizations:read','users:read','audit:read','analytics:read','feedback:read',
  ] : [
    'products:read','inquiries:read','quotes:read','orders:read','inventory:read','analytics:read','audit:read',
  ]);
  const query = `INSERT INTO api_keys (id, owner_user_id, organization_id, key_scope, name, template_id, key_prefix, secret_hash, scopes, expires_at, created_at, updated_at) VALUES (gen_random_uuid(), '${userId}', '${orgId}', '${scope}', '${name.replace(/'/g, "''")}', 'custom', '${prefix}', '${hash}', '${scopes.replace(/'/g, "''")}', NOW() + interval '90 days', NOW(), NOW());\n`;
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'indnet-qa-key-'));
  const tmpFile = path.join(tmpDir, 'insert.sql');
  try {
    fs.writeFileSync(tmpFile, query, { mode: 0o600 });
    execFileSync('sudo', ['-u', 'postgres', 'psql', '-v', 'ON_ERROR_STOP=1', '-d', DB_NAME, '-f', tmpFile], { stdio: 'inherit' });
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
  return secret;
}

const outPath = path.resolve(process.env.QA_KEYS_OUT || path.join(process.cwd(), '.qa-keys.env'));
const p = makeAndInsert('platform', requireEnvUuid('QA_PLATFORM_USER_ID'), requireEnvUuid('QA_PLATFORM_ORG_ID'), 'QA-Platform-Key-Live');
const w = makeAndInsert('workspace', requireEnvUuid('QA_BUYER_USER_ID'), requireEnvUuid('QA_BUYER_ORG_ID'), 'QA-Buyer-Key-Live');
const s = makeAndInsert('workspace', requireEnvUuid('QA_SUPPLIER_USER_ID'), requireEnvUuid('QA_SUPPLIER_ORG_ID'), 'QA-Supplier-Key-Live');

fs.writeFileSync(
  outPath,
  `QA_PLATFORM_API_KEY=${p}\nQA_API_KEY=${w}\nQA_SUPPLIER_API_KEY=${s}\n`,
  { mode: 0o600 },
);
console.log(`QA keys generated and written with mode 0600 to ${outPath}`);
