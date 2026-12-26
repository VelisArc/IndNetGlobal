'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { apiDelete, apiErrorMessage, apiPost, apiPut } from '@/lib/api';

export type WorkspaceWebhookStatus = {
  configured: boolean;
  canManage: boolean;
  canConfigure: boolean;
  source: string;
};

export function WorkspaceWebhookConfig({ status, onChange }: {
  status: WorkspaceWebhookStatus | null;
  onChange: (status: WorkspaceWebhookStatus) => void;
}) {
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  if (!status?.canManage) return null;

  async function save() {
    if (!status) return;
    setBusy(true);
    try {
      const result = await apiPut<Omit<WorkspaceWebhookStatus, 'canManage'>>('/private/settings/webhook', { url: url.trim() });
      onChange({ ...result, canManage: true });
      setUrl('');
      toast.success('Webhook configuration saved');
    } catch (error) { toast.error(apiErrorMessage(error, 'Could not save webhook')); }
    finally { setBusy(false); }
  }

  async function disable() {
    if (!window.confirm('Disable this workspace webhook? Pending deliveries will be skipped.')) return;
    setBusy(true);
    try {
      const result = await apiDelete<Omit<WorkspaceWebhookStatus, 'canManage'>>('/private/settings/webhook');
      onChange({ ...result, canManage: true });
      setUrl('');
      toast.success('Webhook disabled');
    } catch (error) { toast.error(apiErrorMessage(error, 'Could not disable webhook')); }
    finally { setBusy(false); }
  }

  async function rotate() {
    setBusy(true);
    try {
      const result = await apiPost<Omit<WorkspaceWebhookStatus, 'canManage'>>('/private/settings/webhook/rotate-key');
      onChange({ ...result, canManage: true });
      toast.success('Webhook encryption key rotated');
    } catch (error) { toast.error(apiErrorMessage(error, 'Could not rotate webhook key')); }
    finally { setBusy(false); }
  }

  return <div className="space-y-2 text-xs">
    <label className="block font-semibold" htmlFor="workspace-webhook-url">Slack or Teams webhook URL</label>
    <input id="workspace-webhook-url" type="password" autoComplete="new-password" value={url}
      disabled={busy || !status.canConfigure} onChange={event => setUrl(event.target.value)}
      placeholder="https://" className="w-full border border-border bg-surface px-3 py-2" />
    <p className="text-text-muted">{status.canConfigure ? 'The URL is encrypted and will not be displayed again.' : 'An operator must enable webhook encryption before URLs can be managed here.'}</p>
    <div className="flex gap-3">
      <button type="button" disabled={busy || !status.canConfigure || !url.trim()} onClick={() => void save()}
        className="border border-border px-3 py-1.5 disabled:opacity-50">Save endpoint</button>
      {status.source === 'workspace' && <button type="button" disabled={busy || !status.canConfigure} onClick={() => void rotate()}
        className="border border-border px-3 py-1.5 disabled:opacity-50">Rotate encryption key</button>}
      {status.configured && <button type="button" disabled={busy} onClick={() => void disable()}
        className="border border-border px-3 py-1.5 disabled:opacity-50">Disable endpoint</button>}
    </div>
  </div>;
}
