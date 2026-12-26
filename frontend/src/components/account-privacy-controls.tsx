'use client';

import { useState } from 'react';
import { apiGet, apiPost, apiErrorMessage } from '@/lib/api';
import { useAuthStore } from '@/stores/auth-store';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';

export function AccountPrivacyControls() {
  const logout = useAuthStore(state => state.logout);
  const [confirmation, setConfirmation] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  async function run(action: () => Promise<void>) {
    setBusy(true); setMessage('');
    try { await action(); }
    catch (error) { setMessage(apiErrorMessage(error, 'Account privacy action failed')); }
    finally { setBusy(false); }
  }
  async function exportData() {
    const data = await apiGet('/auth/gdpr/export');
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    const link = document.createElement('a'); link.href = url; link.download = 'account-data.json';
    document.body.appendChild(link); link.click(); link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return <Card className="space-y-3">
    <CardTitle>Account privacy</CardTitle>
    <p className="text-sm text-text-muted">Download your account and security information or request account anonymization. Business and audit records are retained.</p>
    <div className="flex flex-wrap gap-2">
      <Button variant="outline" disabled={busy} onClick={() => void run(exportData)}>Download account data</Button>
      <Button variant="outline" disabled={busy} onClick={() => void run(async () => {
        await apiPost('/auth/gdpr/delete/request'); setSent(true); setMessage('A confirmation code was sent to your verified email.');
      })}>Send deletion confirmation</Button>
    </div>
    {sent && <form className="space-y-3" onSubmit={event => {
      event.preventDefault();
      if (!window.confirm('Permanently anonymize your account and revoke its access?')) return;
      void run(async () => {
        await apiPost('/auth/gdpr/delete', { confirmation: confirmation.trim(), ...(code ? { mfa_code: code } : {}) });
        setConfirmation(''); setCode(''); await logout(); window.location.assign('/');
      });
    }}>
      <Input label="Email confirmation code" type="password" autoComplete="off" value={confirmation} onChange={e => setConfirmation(e.target.value)} required />
      <Input label="Authenticator code, if enabled" autoComplete="one-time-code" value={code} onChange={e => setCode(e.target.value)} />
      <Button type="submit" disabled={busy || !confirmation.trim()}>Anonymize account</Button>
    </form>}
    {message && <p role="status" className="text-sm">{message}</p>}
  </Card>;
}
