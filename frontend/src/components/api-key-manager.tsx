'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { KeyRound, Copy, RefreshCw, ShieldCheck, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { apiDelete, apiGet, apiPost } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';

type Template = { id: string; name: string; description: string; recommended: boolean; scopes: string[] };
type ApiKeyRecord = { id: string; name: string; key_prefix: string; template_id: string; scopes: string[]; expires_at: string; revoked_at?: string | null; last_used_at?: string | null; is_active: boolean };
type TemplateResponse = { templates: Template[]; available_scopes: string[] };

const labels: Record<string, string> = {
  'products:read': 'View products', 'products:write': 'Manage products', 'suppliers:read': 'View suppliers',
  'connections:read': 'View connections', 'connections:write': 'Manage connections', 'inquiries:read': 'View inquiries',
  'inquiries:write': 'Manage inquiries', 'quotes:read': 'View quotes', 'quotes:write': 'Manage quotes',
  'orders:read': 'View orders', 'orders:write': 'Manage orders', 'inventory:read': 'View inventory',
  'inventory:write': 'Manage inventory', 'shipments:read': 'View shipments', 'shipments:write': 'Manage shipments',
  'documents:read': 'View documents', 'documents:write': 'Manage documents', 'analytics:read': 'View analytics',
  'payments:read': 'View payments', 'feedback:write': 'Submit feedback', 'organizations:read': 'View organizations',
  'organizations:write': 'Manage organizations', 'users:read': 'View users', 'users:write': 'Manage users',
  'teams:read': 'View teams', 'teams:write': 'Manage teams', 'catalog:read': 'View platform catalog',
  'catalog:write': 'Manage platform catalog', 'feedback:read': 'View feedback', 'audit:read': 'View audit log',
  'ecosystem:read': 'View ecosystem', 'ecosystem:write': 'Manage ecosystem', 'configuration:read': 'View configuration',
  'configuration:write': 'Manage configuration', 'billing:read': 'View billing', 'billing:write': 'Manage billing',
};

export function ApiKeyManager({ scope }: { scope: 'workspace' | 'platform' }) {
  const base = scope === 'workspace' ? '/private/api-keys' : '/private/admin/api-keys';
  const [templates, setTemplates] = useState<Template[]>([]);
  const [availableScopes, setAvailableScopes] = useState<string[]>([]);
  const [keys, setKeys] = useState<ApiKeyRecord[]>([]);
  const [templateId, setTemplateId] = useState('');
  const [name, setName] = useState('');
  const [expiry, setExpiry] = useState(90);
  const [scopes, setScopes] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [revealedKey, setRevealedKey] = useState('');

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
    setSaving(true);
    try {
      const created = await apiPost<ApiKeyRecord & { api_key: string }>(base, {
        name, template_id: templateId || 'custom', scopes, expires_in_days: expiry,
      });
      setRevealedKey(created.api_key);
      toast.success('API key created. Copy it now; it is shown only once.');
      setTemplateId('');
      setScopes([]);
      setName('');
      await load();
    } catch (error: any) { toast.error(error?.response?.data?.message || 'Could not create API key'); }
    finally { setSaving(false); }
  };

  const revoke = async (key: ApiKeyRecord) => {
    if (!window.confirm(`Revoke “${key.name}”? Any integrations using it will stop working.`)) return;
    try {
      await apiDelete(`${base}/${key.id}`);
      toast.success('API key revoked');
      await load();
    } catch (error: any) { toast.error(error?.response?.data?.message || 'Could not revoke API key'); }
  };

  const copy = async (value: string) => {
    try { await navigator.clipboard.writeText(value); toast.success('Copied to clipboard'); }
    catch { toast.error('Clipboard access is unavailable; copy the key manually'); }
  };

  return <div className="space-y-5">
    <div className="border border-slate-200 bg-white p-5">
      <div className="mb-4 flex items-start gap-3"><div className="rounded-md bg-blue-50 p-2 text-blue-700"><KeyRound className="h-5 w-5" /></div><div><h2 className="font-bold text-slate-900">Create an API key</h2><p className="mt-1 text-xs text-slate-500">Choose a task template. Permissions are limited by your {scope === 'workspace' ? 'workspace' : 'platform'} role.</p></div></div>
      <form onSubmit={createKey} className="space-y-4">
        <div className="grid gap-3 md:grid-cols-2">
          <label className="text-xs font-semibold text-slate-700">Suggested use case<select value={templateId} onChange={(event) => selectTemplate(event.target.value)} className="mt-1 w-full border border-slate-200 bg-white p-2.5 text-sm"><option value="">Custom permissions</option>{templates.map((item) => <option key={item.id} value={item.id}>{item.name}{item.recommended ? ' · Recommended' : ''}</option>)}</select></label>
          <label className="text-xs font-semibold text-slate-700">Key name<Input value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g. Product sync assistant" className="mt-1" maxLength={120} /></label>
        </div>
        {selectedTemplate && <p className="-mt-2 text-xs text-slate-500">{selectedTemplate.description}</p>}
        <div className="grid gap-3 md:grid-cols-2"><label className="text-xs font-semibold text-slate-700">Expires after<select value={expiry} onChange={(event) => setExpiry(Number(event.target.value))} className="mt-1 w-full border border-slate-200 bg-white p-2.5 text-sm"><option value={30}>30 days</option><option value={90}>90 days</option><option value={180}>180 days</option><option value={365}>365 days</option></select></label><div className="flex items-end text-xs text-slate-500"><ShieldCheck className="mr-1.5 h-4 w-4 text-emerald-600" />Keys are stored hashed and can be revoked at any time.</div></div>
        <fieldset className="border border-slate-200 p-3"><legend className="px-1 text-xs font-bold text-slate-700">Permissions ({scopes.length})</legend><div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{availableScopes.map((item) => <label key={item} className="flex items-center gap-2 text-xs text-slate-700"><input type="checkbox" checked={scopes.includes(item)} onChange={(event) => { setTemplateId(''); setScopes((current) => event.target.checked ? [...current, item] : current.filter((value) => value !== item)); }} />{labels[item] || item}</label>)}</div></fieldset>
        <Button size="sm" type="submit" disabled={saving || loading}>{saving ? 'Creating…' : 'Create API key'}</Button>
      </form>
    </div>
    <div className="border border-slate-200 bg-white">
      <div className="flex items-center justify-between border-b border-slate-200 p-4"><div><h2 className="font-bold text-slate-900">API keys</h2><p className="mt-1 text-xs text-slate-500">Secrets are never shown again after creation.</p></div><Button size="sm" variant="outline" onClick={() => void load()} leftIcon={<RefreshCw className="h-3.5 w-3.5" />}>Refresh</Button></div>
      {loading ? <p className="p-6 text-sm text-slate-500">Loading keys…</p> : keys.length === 0 ? <p className="p-6 text-sm text-slate-500">No API keys created yet.</p> : <div className="divide-y divide-slate-100">{keys.map((key) => <div key={key.id} className="flex flex-col justify-between gap-3 p-4 md:flex-row md:items-center"><div><div className="flex items-center gap-2"><p className="text-sm font-bold text-slate-900">{key.name}</p><span className={`text-[10px] font-bold uppercase ${key.is_active ? 'text-emerald-700' : 'text-slate-400'}`}>{key.is_active ? 'Active' : 'Inactive'}</span></div><p className="mt-1 font-mono text-xs text-slate-500">{key.key_prefix}•••••••• · expires {new Date(key.expires_at).toLocaleDateString()}</p><p className="mt-1 text-xs text-slate-500">{key.scopes.map((item) => labels[item] || item).join(' · ')}</p></div>{key.is_active && <Button size="sm" variant="outline" onClick={() => void revoke(key)} leftIcon={<Trash2 className="h-3.5 w-3.5" />}>Revoke</Button>}</div>)}</div>}
    </div>
    <Modal isOpen={!!revealedKey} onClose={() => setRevealedKey('')} title="Copy your API key" size="md"><div className="space-y-4"><p className="text-sm text-slate-600">This secret is shown once. Copy it to your integration now and store it securely.</p><div className="break-all border border-amber-200 bg-amber-50 p-3 font-mono text-xs">{revealedKey}</div><Button size="sm" onClick={() => void copy(revealedKey)} leftIcon={<Copy className="h-4 w-4" />}>Copy API key</Button></div></Modal>
  </div>;
}
