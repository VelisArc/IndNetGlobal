import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const API_BASE = String(process.env.QA_API_BASE || '').trim();
if (!API_BASE) {
  console.error('ERROR: Set QA_API_BASE explicitly (e.g. http://localhost:3001/api/v1).');
  process.exit(1);
}
if (/^https?:\/\/(?:www\.)?(?:api\.)?(?:indnet\.in|indnetglobal\.com)\b/i.test(API_BASE) && !process.argv.includes('--allow-prod')) {
  console.error('REFUSING TO RUN against production without --allow-prod.');
  process.exit(1);
}

async function request(url, options = {}) {
  const res = await fetch(url, {
    ...options,
    headers: {
      'content-type': 'application/json',
      ...options.headers,
    },
  });
  const text = await res.text();
  let data = null;
  try {
    data = JSON.parse(text);
  } catch {
    data = text;
  }
  return { status: res.status, ok: res.ok, data };
}

const ALL_SCOPES = [
  'products:read','products:write','suppliers:read','suppliers:write','connections:read','connections:write','inquiries:read','inquiries:write','quotes:read','quotes:write','orders:read','orders:write','inventory:read','inventory:write','shipments:read','shipments:write','documents:read','documents:write','analytics:read','analytics:write','payments:read','payments:write','feedback:write','account:read','account:write','profile:read','profile:write','team:read','team:write','settings:read','settings:write','favorites:read','favorites:write','geo:read','geo:write','chat:read','chat:write','notifications:read','notifications:write','assistant:read','audit:read','subscription:read','subscription:write'
];

async function provisionAccount(roleType, label) {
  const timestamp = Date.now() + Math.floor(Math.random() * 1000);
  const email = `qa.${label}.${timestamp}@indnet.in`;
  const password = `Qa!${crypto.randomBytes(18).toString('base64url')}`;

  console.log(`[${label}] Registering ${roleType}: ${email}...`);
  const reg = await request(`${API_BASE}/auth/register`, {
    method: 'POST',
    body: JSON.stringify({
      email,
      password,
      first_name: 'QA',
      last_name: label.toUpperCase(),
      organization_name: `QA ${label.toUpperCase()} Org ${timestamp}`,
      organization_type: roleType,
      organization_email: email,
    }),
  });

  if (!reg.ok) {
    throw new Error(`[${label}] Registration failed: ${reg.status} ${JSON.stringify(reg.data)}`);
  }

  const token = reg.data.tokens?.access_token;
  const orgId = reg.data.user?.organization_id;
  const userId = reg.data.user?.id;
  console.log(`[${label}] Registered orgId=${orgId}, userId=${userId}`);

  console.log(`[${label}] Promoting to company kind...`);
  const prof = await request(`${API_BASE}/me/profile`, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${token}`,
      'x-org-id': orgId,
    },
    body: JSON.stringify({
      company_name: `QA ${label.toUpperCase()} Corp ${timestamp}`,
      email,
      phone: '+919876543210',
      company_type: 'Private Limited',
      establishment_nature: roleType === 'supplier' ? 'Manufacturer' : 'Trader',
      founded_year: 2020,
      employee_count_range: '11-50',
      revenue_range: '1Cr-5Cr',
      logo_url: 'https://indnet.in/logo.png',
      latitude: 28.6139,
      longitude: 77.2090,
      description: `QA automated ${label} organization`,
    }),
  });

  if (!prof.ok) {
    throw new Error(`[${label}] Profile update failed: ${prof.status} ${JSON.stringify(prof.data)}`);
  }

  console.log(`[${label}] Completing user contact details for ProfileCompleteGuard...`);
  const userProf = await request(`${API_BASE}/auth/update-profile`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'x-org-id': orgId,
    },
    body: JSON.stringify({
      phone: '+919876543210',
      country_code: '+91',
      address_line: '42 Central Industrial Corridor',
      city: 'Mumbai',
      country: 'India',
    }),
  });

  if (!userProf.ok) {
    throw new Error(`[${label}] User profile update failed: ${userProf.status} ${JSON.stringify(userProf.data)}`);
  }

  console.log(`[${label}] Creating API key...`);
  const keyRes = await request(`${API_BASE}/private/api-keys`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'x-org-id': orgId,
    },
    body: JSON.stringify({
      name: `QA-${label}-Key-${timestamp}`,
      template_id: 'custom',
      scopes: ALL_SCOPES,
      expires_in_days: 90,
    }),
  });

  if (!keyRes.ok) {
    throw new Error(`[${label}] API key creation failed: ${keyRes.status} ${JSON.stringify(keyRes.data)}`);
  }

  return {
    email,
    token,
    orgId,
    userId,
    apiKey: keyRes.data.api_key,
  };
}

async function main() {
  console.log(`Bootstrapping QA buyer & supplier sessions against ${API_BASE}...`);

  const buyer = await provisionAccount('buyer', 'buyer');
  const supplier = await provisionAccount('supplier', 'supplier');

  const envPath = path.join(process.cwd(), '.qa.env');
  let currentEnv = fs.existsSync(envPath) ? fs.readFileSync(envPath, 'utf8') : '';

  const updates = {
    QA_API_BASE: API_BASE,
    QA_API_KEY: buyer.apiKey,
    QA_ORG_ID: buyer.orgId,
    QA_USER_EMAIL: buyer.email,
    QA_SUPPLIER_API_KEY: supplier.apiKey,
    QA_SUPPLIER_ORG_ID: supplier.orgId,
    QA_SUPPLIER_EMAIL: supplier.email,
  };

  for (const [k, v] of Object.entries(updates)) {
    const re = new RegExp(`^${k}=.*$`, 'm');
    if (re.test(currentEnv)) {
      currentEnv = currentEnv.replace(re, `${k}=${v}`);
    } else {
      currentEnv += `\n${k}=${v}`;
    }
  }

  fs.writeFileSync(envPath, currentEnv.trim() + '\n', { encoding: 'utf8', mode: 0o600 });
  console.log('Successfully provisioned fresh QA buyer and supplier credentials!');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
