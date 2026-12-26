import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function requireEnvUuid(name) {
  const value = String(process.env[name] || '').trim();
  if (!UUID_RE.test(value)) {
    throw new Error(`Environment variable ${name} must be a valid UUID`);
  }
  return value;
}

function makeKey(scope, userId, orgId, name) {
  const secret = `indnet_${scope}_${crypto.randomBytes(48).toString('base64url')}`;
  const prefix = secret.slice(0, 12);
  const hash = crypto.createHash('sha256').update(secret).digest('hex');
  const scopes = JSON.stringify(scope === 'platform' ? [
    'organizations:read','users:read','audit:read','analytics:read','feedback:read',
  ] : [
    'products:read','inquiries:read','quotes:read','orders:read','inventory:read','analytics:read','audit:read',
  ]);
  const sql = `INSERT INTO api_keys (id, owner_user_id, organization_id, key_scope, name, template_id, key_prefix, secret_hash, scopes, expires_at, created_at, updated_at) VALUES (gen_random_uuid(), '${userId}', '${orgId}', '${scope}', '${name.replace(/'/g, "''")}', 'custom', '${prefix}', '${hash}', '${scopes.replace(/'/g, "''")}', NOW() + interval '90 days', NOW(), NOW());`;
  return { secret, sql };
}

const p = makeKey('platform', requireEnvUuid('QA_PLATFORM_USER_ID'), requireEnvUuid('QA_PLATFORM_ORG_ID'), 'QA-Platform-Key-v2');
const w = makeKey('workspace', requireEnvUuid('QA_BUYER_USER_ID'), requireEnvUuid('QA_BUYER_ORG_ID'), 'QA-Buyer-Key-v2');
const s = makeKey('workspace', requireEnvUuid('QA_SUPPLIER_USER_ID'), requireEnvUuid('QA_SUPPLIER_ORG_ID'), 'QA-Supplier-Key-v2');

const sqlPath = path.resolve(process.env.QA_SQL_OUT || path.join(process.cwd(), '.qa-keys.sql'));
const envPath = path.resolve(process.env.QA_KEYS_OUT || path.join(process.cwd(), '.qa-keys.env'));
fs.writeFileSync(sqlPath, `${p.sql}\n${w.sql}\n${s.sql}\n`, { mode: 0o600 });
fs.writeFileSync(envPath, `QA_PLATFORM_API_KEY=${p.secret}\nQA_API_KEY=${w.secret}\nQA_SUPPLIER_API_KEY=${s.secret}\n`, { mode: 0o600 });
console.log(`Generated QA SQL -> ${sqlPath} (mode 0600) and keys -> ${envPath} (mode 0600)`);
