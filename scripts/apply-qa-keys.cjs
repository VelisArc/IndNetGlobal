const crypto = require('crypto');
const { execSync } = require('child_process');
const fs = require('fs');

function makeAndInsert(scope, userId, orgId, name) {
  const secret = 'indnet_' + scope + '_' + crypto.randomBytes(48).toString('base64url');
  const prefix = secret.slice(0, 24);
  const hash = crypto.createHash('sha256').update(secret).digest('hex');
  const scopes = JSON.stringify(scope === 'platform' ? [
    'organizations:read','organizations:write','users:read','users:write','teams:read','teams:write','catalog:read','catalog:write','payments:read','payments:write','feedback:read','feedback:write','audit:read','ecosystem:read','ecosystem:write','configuration:read','configuration:write','billing:read','billing:write','analytics:read','connections:read','connections:write','chat:read','chat:write','notifications:read','notifications:write','verifications:read','verifications:write'
  ] : [
    'products:read','products:write','suppliers:read','suppliers:write','connections:read','connections:write','inquiries:read','inquiries:write','quotes:read','quotes:write','orders:read','orders:write','inventory:read','inventory:write','shipments:read','shipments:write','documents:read','documents:write','analytics:read','analytics:write','payments:read','payments:write','feedback:write','account:read','account:write','profile:read','profile:write','team:read','team:write','settings:read','settings:write','favorites:read','favorites:write','geo:read','geo:write','chat:read','chat:write','notifications:read','notifications:write','assistant:read','audit:read','subscription:read','subscription:write'
  ]);
  const orgVal = orgId ? "'" + orgId + "'" : 'NULL';
  const query = "INSERT INTO api_keys (id, owner_user_id, organization_id, key_scope, name, template_id, key_prefix, secret_hash, scopes, expires_at, created_at, updated_at) VALUES (gen_random_uuid(), '" + userId + "', " + orgVal + ", '" + scope + "', '" + name + "', 'custom', '" + prefix + "', '" + hash + "', '" + scopes.replace(/'/g, "''") + "', NOW() + interval '365 days', NOW(), NOW());\n";
  fs.writeFileSync('/tmp/insert.sql', query);
  execSync('sudo -u postgres psql -d indnetglobal -f /tmp/insert.sql');
  return secret;
}

const p = makeAndInsert('platform', 'aa43267e-b594-44b0-af6b-e971f9c737a5', null, 'QA-Platform-Key-Live');
const w = makeAndInsert('workspace', 'cacf66ee-d313-439b-923e-7eb57e980d51', '6f356048-ca75-4e00-a7a2-2a0ea17dbbd2', 'QA-Buyer-Key-Live');
const s = makeAndInsert('workspace', 'aa43267e-b594-44b0-af6b-e971f9c737a5', '00000000-0000-4000-8000-000000000001', 'QA-Supplier-Key-Live');

console.log('RESULT_PLATFORM=' + p);
console.log('RESULT_WORKSPACE=' + w);
console.log('RESULT_SUPPLIER=' + s);
