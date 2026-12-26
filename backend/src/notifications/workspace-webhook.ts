import { createHash } from 'crypto';

/** Endpoints are provisioned by operators per organization and never returned to clients. */
export function workspaceWebhook(orgId: string, config = process.env.WORKSPACE_WEBHOOKS_JSON): URL | null {
  if (!orgId || !config) return null;
  try {
    const entries = JSON.parse(config);
    const value = Object.prototype.hasOwnProperty.call(entries, orgId) ? entries[orgId] : null;
    if (typeof value !== 'string') return null;
    return validateWorkspaceWebhook(value);
  } catch { return null; }
}

export function validateWorkspaceWebhook(value: string): URL | null {
  try {
    if (typeof value !== 'string' || value.length > 2048) return null;
    const url = new URL(value);
    const slack = url.hostname === 'hooks.slack.com' && url.pathname.startsWith('/services/');
    const teams = (url.hostname.endsWith('.webhook.office.com') || url.hostname.endsWith('.logic.azure.com')) && url.pathname.length > 1;
    if (url.protocol !== 'https:' || url.username || url.password || url.port || url.hash || (!slack && !teams)) return null;
    return url;
  } catch { return null; }
}

export function webhookFingerprint(url: URL): string {
  return createHash('sha256').update(url.toString()).digest('hex');
}

export function webhookAdminEnabled(user: { role?: string; preferences?: Record<string, any> | null }): boolean {
  return ['org_admin', 'workspace_owner'].includes(user.role || '') && user.preferences?.webhookConsent === true;
}

export async function deliverWorkspaceWebhook(url: URL, title: string, body: string, id: string): Promise<boolean> {
  try {
    const response = await fetch(url, {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(10000),
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ text: `${title}\n${body}\nEvent: ${id}` }),
    });
    return response.ok;
  } catch { return false; }
}
