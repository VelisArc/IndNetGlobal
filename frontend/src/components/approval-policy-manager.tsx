'use client';

import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { apiDelete, apiErrorMessage, apiGet, apiPost } from '@/lib/api';
import { useAuthStore } from '@/stores/auth-store';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';

type Policy = {
  id: string;
  name: string;
  rules: { min_amount?: number; max_amount?: number; currency?: string; required_approvers?: number };
};

export function ApprovalPolicyManager() {
  const role = useAuthStore(state => state.user?.role);
  const allowed = ['owner', 'super_admin', 'workspace_owner', 'org_admin'].includes(role || '');
  const [policies, setPolicies] = useState<Policy[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [name, setName] = useState('');
  const [minimum, setMinimum] = useState('');
  const [maximum, setMaximum] = useState('');
  const [currency, setCurrency] = useState('INR');
  const [approvers, setApprovers] = useState(2);

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try { setPolicies(await apiGet<Policy[]>('/private/procurement/approval-policies')); }
    catch (e) { setError(apiErrorMessage(e, 'Could not load approval policies')); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { if (allowed) void load(); }, [allowed, load]);
  if (!allowed) return null;

  async function create(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setError('');
    try {
      await apiPost('/private/procurement/approval-policies', {
        name: name.trim(),
        rules: { min_amount: Number(minimum), max_amount: maximum ? Number(maximum) : undefined, currency, required_approvers: approvers },
      });
      setName(''); setMinimum(''); setMaximum('');
      toast.success('Approval policy created');
      await load();
    } catch (e) { setError(apiErrorMessage(e, 'Could not create approval policy')); }
    finally { setBusy(false); }
  }

  async function deactivate(id: string) {
    if (!window.confirm('Deactivate this approval policy for future purchase orders?')) return;
    setBusy(true); setError('');
    try {
      await apiDelete(`/private/procurement/approval-policies/${id}`);
      toast.success('Approval policy deactivated');
      await load();
    } catch (e) { setError(apiErrorMessage(e, 'Could not deactivate approval policy')); }
    finally { setBusy(false); }
  }

  const field = 'rounded-lg border border-border bg-white px-3 py-2 text-sm';
  return (
    <Card className="space-y-4">
      <div>
        <CardTitle>Purchase order approval policies</CardTitle>
        <p className="mt-1 text-sm text-text-muted">Matching purchase orders require the configured number of approvals before supplier acknowledgement.</p>
      </div>
      {error && <div role="alert" className="text-sm text-red-700">{error} <Button variant="ghost" size="sm" onClick={() => void load()}>Reload</Button></div>}
      {loading ? <p className="text-sm">Loading policies…</p> : policies.length === 0 ? <p className="text-sm text-text-muted">No active policies.</p> : policies.map(policy => (
        <div key={policy.id} className="flex items-center justify-between gap-3 border-t border-border pt-3">
          <div><strong className="text-sm">{policy.name}</strong><p className="text-xs text-text-muted">
            {policy.rules?.currency || 'Any currency'} · {policy.rules?.min_amount ?? 0} to {policy.rules?.max_amount ?? 'no maximum'} · {policy.rules?.required_approvers ?? 1} approver(s)
          </p></div>
          <Button variant="outline" size="sm" disabled={busy} onClick={() => void deactivate(policy.id)}>Deactivate</Button>
        </div>
      ))}
      <form onSubmit={create} className="flex flex-wrap items-end gap-3 border-t border-border pt-4">
        <label className="grid gap-1 text-xs">Policy name<input className={field} required maxLength={200} value={name} onChange={e => setName(e.target.value)} /></label>
        <label className="grid gap-1 text-xs">Minimum amount<input className={field} required type="number" min="0" step="0.01" value={minimum} onChange={e => setMinimum(e.target.value)} /></label>
        <label className="grid gap-1 text-xs">Maximum amount<input className={field} type="number" min={minimum || '0'} step="0.01" value={maximum} onChange={e => setMaximum(e.target.value)} /></label>
        <label className="grid gap-1 text-xs">Currency<select className={field} value={currency} onChange={e => setCurrency(e.target.value)}>{['INR', 'USD', 'EUR', 'GBP', 'AED'].map(c => <option key={c}>{c}</option>)}</select></label>
        <label className="grid gap-1 text-xs">Approvers<select className={field} value={approvers} onChange={e => setApprovers(Number(e.target.value))}><option value={1}>One</option><option value={2}>Two distinct approvers</option></select></label>
        <Button type="submit" disabled={busy || !name.trim()}>Create policy</Button>
      </form>
    </Card>
  );
}
