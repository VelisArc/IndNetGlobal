'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  ChevronDown,
  CreditCard,
  Plus,
  RefreshCw,
  TrendingUp,
  Wallet as WalletIcon,
} from 'lucide-react';
import { Toaster, toast } from 'sonner';
import { apiDelete, apiErrorMessage, apiGet, apiPost } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Input } from '@/components/ui/input';

interface WalletTransaction {
  id: string;
  type: 'credit' | 'debit' | 'refund' | 'adjust' | 'expire';
  status: 'pending' | 'completed' | 'reversed' | 'failed';
  amount_minor_units: number;
  balance_after_minor_units: number;
  reference_type?: string | null;
  reference_id?: string | null;
  description?: string | null;
  created_at?: string | null;
}

interface CustomerWallet {
  id: string;
  currency: string;
  status: string;
  balance_minor_units: number;
  pending_minor_units: number;
  lifetime_credited_minor_units: number;
  lifetime_debited_minor_units: number;
  created_at?: string | null;
}

const formatMoney = (minorUnits: number | string | undefined | null, currency = 'INR') => {
  const amount = Number(minorUnits || 0) / 100;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
};

const typeLabel = (type: string) => {
  switch (type) {
    case 'credit': return 'Credit';
    case 'debit': return 'Debit';
    case 'refund': return 'Refund';
    case 'adjust': return 'Adjustment';
    case 'expire': return 'Expiry';
    default: return type;
  }
};

export default function WalletPage() {
  const [wallet, setWallet] = useState<CustomerWallet | null>(null);
  const [transactions, setTransactions] = useState<WalletTransaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [modal, setModal] = useState<'credit' | 'debit' | null>(null);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ amount: '', reference_type: '', reference_id: '', description: '' });

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [w, t] = await Promise.all([
        apiGet<{ data: CustomerWallet }>('/private/wallet/wallets'),
        apiGet<{ data: WalletTransaction[]; total: number }>('/private/wallet/wallets/transactions?page=1&limit=50'),
      ]);
      setWallet(w.data);
      setTransactions(Array.isArray(t.data) ? t.data : []);
    } catch (caught) {
      setError(apiErrorMessage(caught, 'Could not load wallet.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const availableBalance = wallet ? Number(wallet.balance_minor_units || 0) : 0;
  const pendingBalance = wallet ? Number(wallet.pending_minor_units || 0) : 0;

  const openCredit = () => { setForm({ amount: '', reference_type: '', reference_id: '', description: '' }); setModal('credit'); };
  const openDebit = () => { setForm({ amount: '', reference_type: '', reference_id: '', description: '' }); setModal('debit'); };
  const closeModal = () => setModal(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const kind = modal;
    const amount = Number(form.amount);
    if (!amount || amount <= 0) { toast.error('Enter a valid amount'); setBusy(false); return; }
    try {
      if (kind === 'credit') {
        await apiPost(`/private/wallet/wallets/${wallet!.id}/credit`, {
          amount: Math.round(amount * 100),
          reference_type: form.reference_type || undefined,
          reference_id: form.reference_id || undefined,
          description: form.description || undefined,
        });
        toast.success('Wallet credited');
      } else {
        await apiPost(`/private/wallet/wallets/${wallet!.id}/debit`, {
          amount: Math.round(amount * 100),
          reference_type: form.reference_type || undefined,
          reference_id: form.reference_id || undefined,
          description: form.description || undefined,
        });
        toast.success('Wallet debited');
      }
      closeModal();
      void load();
    } catch (caught) {
      toast.error(apiErrorMessage(caught, 'Transaction failed'));
    } finally {
      setBusy(false);
    }
  };

  const currencySymbol = wallet?.currency === 'INR' ? '\u20B9' : wallet?.currency || 'INR';

  if (loading) {
    return (
      <div className="space-y-5">
        <Toaster position="top-right" richColors />
        <div className="space-y-3">
          <Skeleton className="h-12 w-3/4" />
          <Skeleton className="h-32 w-full" />
          {[0, 1, 2].map((i) => <Skeleton key={i} className="h-16 w-full" />)}
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="border border-rose-200 bg-rose-50/60 p-6 text-center">
        <p className="text-sm font-semibold text-rose-900">{error}</p>
        <Button size="sm" variant="outline" onClick={() => void load()}>Try again</Button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <Toaster position="top-right" richColors />

      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-slate-900">Store credit wallet</h1>
          <p className="mt-1 text-sm text-slate-500">
            Your store-credit balance. Credits can be applied at checkout and are
            backed by an immutable, auditable ledger.
          </p>
        </div>
        <div className="flex items-end gap-2">
          <Button size="sm" variant="outline" onClick={() => void load()} disabled={loading}>
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </Button>
        </div>
      </header>

      {!wallet ? (
        <div className="border border-slate-200 bg-white p-6 rounded-xl text-center">
          <CreditCard className="mx-auto h-8 w-8 text-slate-400" />
          <h2 className="mt-3 text-sm font-semibold text-slate-900">No wallet yet</h2>
          <p className="mt-1 text-xs text-slate-500">Create a wallet to start earning and spending store credit.</p>
          <Button className="mt-4" onClick={openCredit}>Initialize wallet</Button>
        </div>
      ) : (
        <>
          <section className="grid gap-4 sm:grid-cols-3">
            <Card className="p-5">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">Available balance</p>
                  <p className="mt-1 text-3xl font-bold text-slate-900">{currencySymbol} {(availableBalance / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
                </div>
                <WalletIcon className="h-8 w-8 text-slate-300" />
              </div>
            </Card>
            <Card className="p-5">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">Pending</p>
                  <p className="mt-1 text-xl font-semibold text-amber-600">{currencySymbol} {(pendingBalance / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
                </div>
                <TrendingUp className="h-8 w-8 text-amber-500" />
              </div>
            </Card>
            <Card className="p-5">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">Lifetime credited</p>
                  <p className="mt-1 text-xl font-semibold text-slate-900">{currencySymbol} {(Number(wallet.lifetime_credited_minor_units || 0) / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
                </div>
                <Plus className="h-8 w-8 text-emerald-500" />
              </div>
            </Card>
          </section>

          <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="col-span-full lg:col-span-3">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-sm font-semibold text-slate-900">Transaction history</h2>
                <Button size="sm" onClick={openCredit}><Plus className="h-3.5 w-3.5" /> Credit</Button>
                <Button size="sm" variant="outline" onClick={openDebit}><Plus className="h-3.5 w-3.5" /> Debit</Button>
              </div>
              <Card>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 text-left text-[11px] font-semibold text-slate-500 uppercase">
                        <th className="pb-3 pr-2">Date</th>
                        <th className="pb-3 pr-2">Type</th>
                        <th className="pb-3 pr-2">Amount</th>
                        <th className="pb-3 pr-2">Balance after</th>
                        <th className="pb-3 pr-2">Description</th>
                        <th className="pb-3 pr-2">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {transactions.length === 0 ? (
                        <tr><td colSpan={6} className="p-4 text-center text-slate-500 text-sm">No transactions yet.</td></tr>
                      ) : (
                        transactions.map((tx) => (
                          <tr key={tx.id} className="border-b border-slate-100 hover:bg-slate-50">
                            <td className="p-3 text-slate-600">{tx.created_at ? new Date(tx.created_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : '—'}</td>
                            <td className="p-3 font-medium text-slate-900">{typeLabel(tx.type)}</td>
                            <td className="p-3 font-medium">
                              {tx.type === 'credit' ? '+' : '–'}{currencySymbol} {(Math.abs(tx.amount_minor_units) / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </td>
                            <td className="p-3 text-slate-600">{currencySymbol} {(tx.balance_after_minor_units / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                            <td className="p-3 text-slate-500 truncate max-w-[160px]" title={tx.description || '-'}>{tx.description || '-'}</td>
                            <td className="p-3">
                              <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium ${
                                tx.status === 'completed' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'
                              }`}>{tx.status}</span>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </Card>
            </div>
            <div className="lg:col-span-1">
              <Card className="p-5">
                <h2 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-3">Details</h2>
                <p className="text-sm text-slate-600 mb-1"><span className="font-medium text-slate-900">Status:</span> {wallet.status}</p>
                <p className="text-sm text-slate-600 mb-1"><span className="font-medium text-slate-900">Currency:</span> {wallet.currency}</p>
                <p className="text-sm text-slate-600"><span className="font-medium text-slate-900">Created:</span> {wallet.created_at ? new Date(wallet.created_at).toLocaleDateString() : '—'}</p>
              </Card>
            </div>
          </section>
        </>
      )}

      {modal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center" onClick={closeModal}>
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={(e) => e.stopPropagation()} />
          <Card className="relative w-full max-w-md mx-auto p-6 bg-white shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-semibold text-slate-900">{modal === 'credit' ? 'Credit wallet' : 'Debit wallet'}</h2>
              <Button size="sm" variant="outline" onClick={closeModal}><ChevronDown className="h-4 w-4" /></Button>
            </div>
            <form onSubmit={submit} className="space-y-3">
              <div className="space-y-2">
                <label htmlFor="amount" className="block text-xs font-medium text-slate-700">Amount ({wallet?.currency || 'INR'})</label>
                <Input id="amount" type="number" step="0.01" min="0" placeholder="0.00" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} disabled={busy} required />
              </div>
              <div className="space-y-2">
                <label htmlFor="reference_type" className="block text-xs font-medium text-slate-700">Reference type</label>
                <Input id="reference_type" placeholder="e.g. order, refund, loyalty" value={form.reference_type} onChange={(e) => setForm({ ...form, reference_type: e.target.value })} disabled={busy} />
              </div>
              <div className="space-y-2">
                <label htmlFor="reference_id" className="block text-xs font-medium text-slate-700">Reference id</label>
                <Input id="reference_id" placeholder="Optional linked record id" value={form.reference_id} onChange={(e) => setForm({ ...form, reference_id: e.target.value })} disabled={busy} />
              </div>
              <div className="space-y-2">
                <label htmlFor="description" className="block text-xs font-medium text-slate-700">Description</label>
                <Input id="description" placeholder="Why is this amount being credited/debited?" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} disabled={busy} />
              </div>
              <div className="flex items-center justify-between gap-3 pt-4 border-t">
                <Button type="button" variant="outline" size="sm" onClick={closeModal} disabled={busy}>Cancel</Button>
                <Button type="submit" size="sm" disabled={busy} className="w-32">{busy ? 'Processing…' : modal === 'credit' ? 'Credit' : 'Debit'}</Button>
              </div>
            </form>
          </Card>
        </div>
      )}
    </div>
  );
}
