'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { KeyRound, Copy, Download, RefreshCw, ShieldCheck, Trash2, Pencil, RotateCw, Pause, Play } from 'lucide-react';
import { toast } from 'sonner';
import { apiDelete, apiGet, apiPatch, apiPost } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { useAuthStore } from '@/stores/auth-store';
import { formatRoleLabel } from '@/lib/role-labels';

type Template = { id: string; name: string; description: string; recommended: boolean; scopes: string[] };
type ApiKeyRecord = { id: string; name: string; key_prefix: string; template_id: string; scopes: string[]; expires_at: string; revoked_at?: string | null; disabled_at?: string | null; last_used_at?: string | null; created_at: string; is_active: boolean; is_expired?: boolean };
type UsagePolicy = { version: string; title: string; rules: Array<{ id: string; title: string; detail: string; enforcement: string }> };
type TemplateResponse = { templates: Template[]; available_scopes: string[]; usage_policy?: UsagePolicy };
type RevealedSecret = { value: string; id: string; name: string; key_prefix: string; scopes: string[]; expires_at: string; created_at: string };

const labels: Record<string, string> = {
  'products:read': 'View products', 'products:write': 'Manage products', 'suppliers:read': 'View suppliers', 'suppliers:write': 'Manage supplier records',
  'connections:read': 'View connections', 'connections:write': 'Manage connections', 'inquiries:read': 'View inquiries',
  'inquiries:write': 'Manage inquiries', 'quotes:read': 'View quotes', 'quotes:write': 'Manage quotes',
  'orders:read': 'View orders', 'orders:write': 'Manage orders', 'inventory:read': 'View inventory',
  'inventory:write': 'Manage inventory', 'shipments:read': 'View shipments', 'shipments:write': 'Manage shipments',
  'documents:read': 'View documents', 'documents:write': 'Manage documents', 'analytics:read': 'View analytics',
  'payments:read': 'View payments', 'payments:write': 'Manage payment operations', 'feedback:write': 'Submit feedback', 'organizations:read': 'View organizations',
  'organizations:write': 'Manage organizations', 'users:read': 'View users', 'users:write': 'Manage users',
  'teams:read': 'View teams', 'teams:write': 'Manage teams', 'catalog:read': 'View platform catalog',
  'catalog:write': 'Manage platform catalog', 'feedback:read': 'View feedback', 'audit:read': 'View workspace or platform audit log',
  'ecosystem:read': 'View ecosystem', 'ecosystem:write': 'Manage ecosystem', 'configuration:read': 'View configuration',
  'configuration:write': 'Manage configuration', 'billing:read': 'View billing', 'billing:write': 'Manage billing',
  'account:read': 'View account', 'account:write': 'Manage account', 'profile:read': 'View company profile', 'profile:write': 'Manage company profile',
  'team:read': 'View workspace team', 'team:write': 'Manage workspace team', 'settings:read': 'View settings', 'settings:write': 'Manage settings',
  'favorites:read': 'View saved items', 'favorites:write': 'Manage saved items', 'geo:read': 'View location data', 'geo:write': 'Manage location data',
  'chat:read': 'View messages', 'chat:write': 'Manage messages', 'notifications:read': 'View notifications', 'notifications:write': 'Manage notifications',
  'assistant:read': 'Use AI insights', 'subscription:read': 'View subscription', 'subscription:write': 'Manage subscription',
};

function reportApiError(error: any, fallback: string) {
  if (error?.code === 'ERR_CANCELED') return;
  toast.error(error?.response?.data?.message || fallback);
}

export function ApiKeyManager({ scope }: { scope: 'workspace' | 'platform' }) {
  const { user } = useAuthStore();
  const base = scope === 'workspace' ? '/private/api-keys' : '/private/admin/api-keys';
  const [templates, setTemplates] = useState<Template[]>([]);
  const [availableScopes, setAvailableScopes] = useState<string[]>([]);
  const [usagePolicy, setUsagePolicy] = useState<UsagePolicy | null>(null);
  const [acceptedPolicy, setAcceptedPolicy] = useState(false);
  const [keys, setKeys] = useState<ApiKeyRecord[]>([]);
  const [templateId, setTemplateId] = useState('');
  const [name, setName] = useState('');
  const [expiry, setExpiry] = useState(90);
  const [scopes, setScopes] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [revealedSecret, setRevealedSecret] = useState<RevealedSecret | null>(null);
  const [editingKey, setEditingKey] = useState<ApiKeyRecord | null>(null);
  const [editName, setEditName] = useState('');
  const [editScopes, setEditScopes] = useState<string[]>([]);
  const [editExpiryDate, setEditExpiryDate] = useState('');
  const [pendingAction, setPendingAction] = useState<{ kind: 'disable' | 'rotate' | 'revoke'; key: ApiKeyRecord } | null>(null);
  const [actionBusy, setActionBusy] = useState(false);

  const selectedTemplate = useMemo(() => templates.find((item) => item.id === templateId), [templates, templateId]);
  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [templateResult, keyResult] = await Promise.all([
        apiGet<TemplateResponse>(`${base}/templates`), apiGet<ApiKeyRecord[]>(base),
      ]);
      const templateItems = templateResult.templates || [];
      setTemplates(templateItems);
      setAvailableScopes(templateResult.available_scopes || []);
      setUsagePolicy(templateResult.usage_policy || null);
      setKeys(Array.isArray(keyResult) ? keyResult : []);
      if (!templateId && templateItems.length) {
        setTemplateId(templateItems[0].id);
        setScopes(templateItems[0].scopes);
        setName(templateItems[0].name);
      }
    } catch (error: any) {
      toast.error(error?.response?.data?.message || 'Could not load API keys');
    } finally { setLoading(false); }
  }, [base, templateId]);

  useEffect(() => { void load(); }, [load]);

  const selectTemplate = (value: string) => {
    setTemplateId(value);
    const template = templates.find((item) => item.id === value);
    if (template) { setScopes(template.scopes); setName(template.name); }
  };

  const createKey = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!name.trim() || !scopes.length) { toast.error('Add a name and at least one permission'); return; }
    if (scope === 'workspace' && (!usagePolicy || !acceptedPolicy)) { toast.error('Review and accept the workspace API key use policy first'); return; }
    setSaving(true);
    try {
      const created = await apiPost<ApiKeyRecord & { api_key: string }>(base, {
        name, template_id: templateId || 'custom', scopes, expires_in_days: expiry,
        ...(scope === 'workspace' ? { policy_version: usagePolicy?.version } : {}),
      });
      setRevealedSecret({ value: created.api_key, id: created.id, name: created.name, key_prefix: created.key_prefix, scopes: created.scopes, expires_at: created.expires_at, created_at: created.created_at });
      toast.success('API key created. Download and store the key file; the secret is shown only once.');
      setTemplateId('');
      setScopes([]);
      setName('');
      setAcceptedPolicy(false);
      await load();
    } catch (error: any) { reportApiError(error, 'Could not create API key'); }
    finally { setSaving(false); }
  };

  const revoke = async (key: ApiKeyRecord) => scope === 'platform'
    ? executeAction('revoke', key)
    : setPendingAction({ kind: 'revoke', key });

  const openEdit = (key: ApiKeyRecord) => {
    setEditingKey(key);
    setEditName(key.name);
    setEditScopes(key.scopes);
    const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
    setEditExpiryDate(key.expires_at && new Date(key.expires_at) > new Date() ? new Date(key.expires_at).toISOString().slice(0, 10) : tomorrow);
  };

  const saveEdit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!editingKey) return;
    try {
      await apiPatch(`${base}/${editingKey.id}`, { name: editName, scopes: editScopes, expires_at: new Date(`${editExpiryDate}T23:59:59.999Z`).toISOString() });
      toast.success('API key settings updated');
      setEditingKey(null);
      await load();
    } catch (error: any) { reportApiError(error, 'Could not update API key'); }
  };

  const setEnabled = async (key: ApiKeyRecord, enabled: boolean) => {
    if (!enabled && scope === 'workspace') { setPendingAction({ kind: 'disable', key }); return; }
    try {
      await apiPost(`${base}/${key.id}/enable`, { enabled });
      toast.success(enabled ? 'API key enabled' : 'API key disabled');
      await load();
    } catch (error: any) { reportApiError(error, 'Could not change API key status'); }
  };

  const rotate = async (key: ApiKeyRecord) => scope === 'platform'
    ? executeAction('rotate', key)
    : setPendingAction({ kind: 'rotate', key });

  const executeAction = async (kind: 'disable' | 'rotate' | 'revoke', key: ApiKeyRecord) => {
    try {
      if (kind === 'revoke') {
        await apiDelete(`${base}/${key.id}`);
        toast.success('API key revoked');
      } else if (kind === 'disable') {
        await apiPost(`${base}/${key.id}/enable`, { enabled: false });
        toast.success('API key disabled');
      } else {
        const result = await apiPost<ApiKeyRecord & { api_key: string }>(`${base}/${key.id}/rotate`);
        setRevealedSecret({ value: result.api_key, id: result.id, name: result.name, key_prefix: result.key_prefix, scopes: result.scopes, expires_at: result.expires_at, created_at: result.created_at });
        toast.success('API key rotated. Download and store the new key file; the old key is invalid.');
      }
      await load();
    } catch (error: any) { reportApiError(error, 'Could not complete API key action'); }
  };

  const confirmPendingAction = async () => {
    if (!pendingAction) return;
    setActionBusy(true);
    try {
      await executeAction(pendingAction.kind, pendingAction.key);
      setPendingAction(null);
    } finally { setActionBusy(false); }
  };

  const copy = async (value: string) => {
    try { await navigator.clipboard.writeText(value); toast.success('Copied to clipboard'); }
    catch { toast.error('Clipboard access is unavailable; copy the key manually'); }
  };

  const downloadKeyFile = () => {
    if (!revealedSecret) return;
    const metadata = [
      '# IndNetGlobal API key PEM envelope v1',
      `# key-id: ${revealedSecret.id}`,
      `# key-name: ${revealedSecret.name}`,
      `# key-scope: ${scope}`,
      `# permissions: ${revealedSecret.scopes.join(',')}`,
      `# expires-at: ${revealedSecret.expires_at}`,
      '# Decode the PEM payload as UTF-8 and send it in the x-api-key HTTP header.',
      '# This is a bearer API credential. PEM Base64 encoding is not encryption.',
    ].map((line) => line.replace(/[\r\n\x00-\x1f\x7f]/g, ' '));
    const bytes = new TextEncoder().encode(revealedSecret.value);
    let binary = '';
    for (const byte of bytes) binary += String.fromCharCode(byte);
    const encoded = btoa(binary);
    const pemLines = encoded.match(/.{1,64}/g) || [];
    const fileContents = [
      ...metadata,
      '-----BEGIN INDNET API KEY-----',
      ...pemLines,
      '-----END INDNET API KEY-----',
      '',
    ].join('\n');
    const blob = new Blob([fileContents], { type: 'application/x-pem-file' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    const safePrefix = (revealedSecret.key_prefix || 'key').replace(/[^a-zA-Z0-9_-]/g, '');
    anchor.href = url;
    anchor.download = `indnet-${scope}-api-key-${safePrefix}.pem`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast.success('PEM API key file downloaded. Store it securely.');
  };

  return <div className="space-y-5">
    <div className="border border-slate-200 bg-white p-5">
      <div className="mb-4 flex items-start gap-3"><div className="rounded-md bg-blue-50 p-2 text-blue-700"><KeyRound className="h-5 w-5" /></div><div><h2 className="font-bold text-slate-900">Create an API key</h2><p className="mt-1 text-xs text-slate-500">Choose a task template. Permissions are limited by your {scope === 'workspace' ? 'workspace' : 'platform'} role.</p><p className="mt-2 inline-flex items-center gap-1.5 border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-semibold text-slate-700"><ShieldCheck className="h-3.5 w-3.5 text-emerald-700" />Current access: {formatRoleLabel(user?.role)} · {availableScopes.length} available permissions</p></div></div>
      <form onSubmit={createKey} className="space-y-4">
        {scope === 'workspace' && usagePolicy && <section aria-labelledby="workspace-key-policy-title" className="border border-blue-200 bg-blue-50/50 p-4">
          <div className="flex items-start gap-2"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-blue-700" /><div><h3 id="workspace-key-policy-title" className="text-sm font-bold text-slate-900">{usagePolicy.title}</h3><p className="mt-1 text-xs text-slate-600">Version {usagePolicy.version}. These rules apply to every key created for this workspace.</p></div></div>
          <ul className="mt-3 grid gap-3 md:grid-cols-2">{usagePolicy.rules.map((rule) => <li key={rule.id} className="border border-slate-200 bg-white p-3"><p className="text-xs font-bold text-slate-800">{rule.title}</p><p className="mt-1 text-xs leading-5 text-slate-600">{rule.detail}</p><p className="mt-2 text-[10px] font-semibold uppercase tracking-wide text-blue-700">{rule.enforcement}</p></li>)}</ul>
          <label className="mt-3 flex items-start gap-2 border-t border-blue-200 pt-3 text-xs font-medium text-slate-800"><input required type="checkbox" checked={acceptedPolicy} onChange={(event) => setAcceptedPolicy(event.target.checked)} className="mt-0.5" /><span>I have reviewed this policy and will use this workspace key accordingly.</span></label>
        </section>}
        <div className="grid gap-3 md:grid-cols-2">
          <label className="text-xs font-semibold text-slate-700">Suggested use case<select value={templateId} onChange={(event) => selectTemplate(event.target.value)} className="mt-1 w-full border border-slate-200 bg-white p-2.5 text-sm"><option value="">Custom permissions</option>{templates.map((item) => <option key={item.id} value={item.id}>{item.name}{item.recommended ? ' · Recommended' : ''}</option>)}</select></label>
          <label className="text-xs font-semibold text-slate-700">Key name<Input value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g. Product sync assistant" className="mt-1" maxLength={120} /></label>
        </div>
        {selectedTemplate && <p className="-mt-2 text-xs text-slate-500">{selectedTemplate.description}</p>}
        <div className="grid gap-3 md:grid-cols-2"><label className="text-xs font-semibold text-slate-700">Expires after<select value={expiry} onChange={(event) => setExpiry(Number(event.target.value))} className="mt-1 w-full border border-slate-200 bg-white p-2.5 text-sm"><option value={30}>30 days</option><option value={90}>90 days</option><option value={180}>180 days</option><option value={365}>365 days</option></select></label><div className="flex items-end text-xs text-slate-500"><ShieldCheck className="mr-1.5 h-4 w-4 text-emerald-600" />Keys are stored hashed and can be revoked at any time.</div></div>
        <fieldset className="border border-slate-200 p-3"><legend className="px-1 text-xs font-bold text-slate-700">Permissions ({scopes.length})</legend><div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{availableScopes.map((item) => <label key={item} className="flex items-center gap-2 text-xs text-slate-700"><input type="checkbox" checked={scopes.includes(item)} onChange={(event) => { setTemplateId(''); setScopes((current) => event.target.checked ? [...current, item] : current.filter((value) => value !== item)); }} />{labels[item] || item}</label>)}</div></fieldset>
        <Button size="sm" type="submit" disabled={saving || loading || (scope === 'workspace' && (!usagePolicy || !acceptedPolicy))}>{saving ? 'Creating…' : 'Create API key'}</Button>
      </form>
    </div>
    <div className="border border-slate-200 bg-white">
      <div className="flex items-center justify-between border-b border-slate-200 p-4"><div><h2 className="font-bold text-slate-900">API keys</h2><p className="mt-1 text-xs text-slate-500">Secrets are never shown again after creation.</p></div><Button size="sm" variant="outline" onClick={() => void load()} leftIcon={<RefreshCw className="h-3.5 w-3.5" />}>Refresh</Button></div>
      {loading ? <p className="p-6 text-sm text-slate-500">Loading keys…</p> : keys.length === 0 ? <p className="p-6 text-sm text-slate-500">No API keys created yet.</p> : <div className="divide-y divide-slate-100">{keys.map((key) => <div key={key.id} className="flex flex-col justify-between gap-3 p-4 md:flex-row md:items-center"><div><div className="flex items-center gap-2"><p className="text-sm font-bold text-slate-900">{key.name}</p><span className={`text-[10px] font-bold uppercase ${key.is_active ? 'text-emerald-700' : 'text-slate-400'}`}>{key.is_active ? 'Active' : key.revoked_at ? 'Revoked' : key.disabled_at ? 'Disabled' : key.is_expired ? 'Expired' : 'Inactive'}</span></div><p className="mt-1 font-mono text-xs text-slate-500">{key.key_prefix}•••••••• · expires {new Date(key.expires_at).toLocaleDateString()}</p><p className="mt-1 text-xs text-slate-500">{key.scopes.map((item) => labels[item] || item).join(' · ')}</p><p className="mt-1 text-[11px] text-slate-400">Last used: {key.last_used_at ? new Date(key.last_used_at).toLocaleString() : 'Never'} · Created: {new Date((key as any).created_at).toLocaleDateString()}</p></div><div className="flex flex-wrap gap-1.5">{!key.revoked_at && <><Button size="sm" variant="outline" onClick={() => openEdit(key)} leftIcon={<Pencil className="h-3.5 w-3.5" />}>Edit</Button>{!key.is_expired && <Button size="sm" variant="outline" onClick={() => void setEnabled(key, !key.disabled_at)} leftIcon={key.disabled_at ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}>{key.disabled_at ? 'Enable' : 'Disable'}</Button>}<Button size="sm" variant="outline" onClick={() => void rotate(key)} leftIcon={<RotateCw className="h-3.5 w-3.5" />}>Rotate</Button><Button size="sm" variant="outline" onClick={() => void revoke(key)} leftIcon={<Trash2 className="h-3.5 w-3.5" />}>Revoke</Button></>}</div></div>)}</div>}
    </div>
    <Modal isOpen={!!revealedSecret} onClose={() => setRevealedSecret(null)} title="Save your API key" size="md"><div className="space-y-4"><div className="border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950"><p className="font-bold">This secret is shown once.</p><p className="mt-1">Download the PEM file and keep it in a secure password manager or secrets vault. You cannot download this secret again later.</p></div><div className="break-all border border-slate-200 bg-slate-50 p-3 font-mono text-xs">{revealedSecret?.value}</div><div className="flex flex-wrap gap-2"><Button size="sm" onClick={downloadKeyFile} leftIcon={<Download className="h-4 w-4" />}>Download API key (.pem)</Button><Button size="sm" variant="outline" onClick={() => revealedSecret && void copy(revealedSecret.value)} leftIcon={<Copy className="h-4 w-4" />}>Copy API key</Button></div><p className="text-[11px] text-slate-500">The PEM block contains your actual API token encoded as Base64. Decode it to use the <code className="font-mono">x-api-key</code> header. PEM encoding does not encrypt it; this bearer token is not an OpenSSL/TLS private key.</p></div></Modal>
<Modal isOpen={!!editingKey} onClose={() => setEditingKey(null)} title="Edit API key" size="lg"><form onSubmit={saveEdit} className="space-y-4"><label className="block text-xs font-semibold">Key name<Input value={editName} onChange={(event) => setEditName(event.target.value)} maxLength={120} className="mt-1" /></label><label className="block text-xs font-semibold">Expiry date (within 365 days)<input required type="date" min={new Date(Date.now() + 86400000).toISOString().slice(0, 10)} max={new Date(Date.now() + 364 * 86400000).toISOString().slice(0, 10)} value={editExpiryDate} onChange={(event) => setEditExpiryDate(event.target.value)} className="mt-1 w-full border border-slate-200 bg-white p-2 text-sm" /></label><fieldset className="border border-slate-200 p-3"><legend className="px-1 text-xs font-bold">Permissions</legend><div className="grid gap-2 sm:grid-cols-2">{availableScopes.map((item) => <label key={item} className="flex items-center gap-2 text-xs"><input type="checkbox" checked={editScopes.includes(item)} onChange={(event) => setEditScopes((current) => event.target.checked ? [...current, item] : current.filter((value) => value !== item))} />{labels[item] || item}</label>)}</div></fieldset><div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={() => setEditingKey(null)}>Cancel</Button><Button type="submit">Save changes</Button></div></form></Modal>
    <Modal isOpen={!!pendingAction} onClose={() => !actionBusy && setPendingAction(null)} title={pendingAction?.kind === 'revoke' ? 'Revoke API key?' : pendingAction?.kind === 'rotate' ? 'Rotate API key?' : 'Disable API key?'} size="sm"><div className="space-y-4"><div className="border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">{pendingAction?.kind === 'revoke' ? `“${pendingAction.key.name}” will be permanently invalidated. This cannot be undone.` : pendingAction?.kind === 'rotate' ? `The current secret for “${pendingAction.key.name}” will stop working as soon as it is rotated.` : `Requests using “${pendingAction?.key.name}” will stop working until an authorized manager enables it again.`}</div><div className="flex justify-end gap-2"><Button variant="outline" disabled={actionBusy} onClick={() => setPendingAction(null)}>Cancel</Button><Button variant={pendingAction?.kind === 'revoke' ? 'danger' : 'primary'} disabled={actionBusy} onClick={() => void confirmPendingAction()}>{actionBusy ? 'Working…' : pendingAction?.kind === 'revoke' ? 'Revoke key' : pendingAction?.kind === 'rotate' ? 'Rotate key' : 'Disable key'}</Button></div></div></Modal>
  </div>;
}
