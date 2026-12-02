'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Clock, Copy, DollarSign, RefreshCw, ShieldCheck, X } from '@/components/icons/lucide-fallback';
import { Toaster, toast } from 'sonner';
import { apiGet, apiErrorMessage } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

type AccountStatus = 'active' | 'frozen' | 'closed';
type AccountType = 'checking' | 'savings' | 'credit' | 'wallet';

interface MultiCurrencyAccount {
  id: string;
  account_name: string;
  account_type: AccountType;
  currency: string;
  balance: number;
  blocked_balance: number;
  status: AccountStatus;
  bank_name?: string | null;
  account_number?: string | null;
  created_at: string;
}

interface FxRate {
  id: string;
  base_currency: string;
  target_currency: string;
  rate: number;
  source: string;
  effective_at: string;
  created_at: string;
}

interface TaxRule {
  id: string;
  tax_type: string;
  tax_name: string;
  rate: number;
  applicable_from: string;
  applicable_to?: string | null;
  status: string;
  created_at: string;
}

interface DunningRule {
  id: string;
  rule_name: string;
  days_past_due_threshold: number;
  escalation_level: number;
  channel: string;
  message_template?: string | null;
  status: string;
  created_at: string;
}

interface AgingBucket {
  id: string;
  aging_type: string;
  bucket_name: string;
  min_days: number;
  max_days?: number | null;
  created_at: string;
}

interface DashboardStats {
  total_accounts: number;
  total_balance: number;
  by_currency: Record<string, number>;
  active_accounts: number;
  blocked_balance: number;
}

const STATUS_LABELS: Record<string, { label: string; color: string }> = {
  active: { label: 'Active', color: 'bg-emerald-100 text-emerald-700' },
  frozen: { label: 'Frozen', color: 'bg-amber-100 text-amber-700' },
  closed: { label: 'Closed', color: 'bg-slate-100 text-slate-500' },
};

const formatMoney = (value: number, currency = 'INR') => {
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency, minimumFractionDigits: 2 }).format(value);
};

const formatDate = (value?: string | null) => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
};

export default function FinancialManagementPage() {
  const [accounts, setAccounts] = useState<MultiCurrencyAccount[]>([]);
  const [fxRates, setFxRates] = useState<FxRate[]>([]);
  const [taxRules, setTaxRules] = useState<TaxRule[]>([]);
  const [dunningRules, setDunningRules] = useState<DunningRule[]>([]);
  const [agingBuckets, setAgingBuckets] = useState<AgingBucket[]>([]);
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [accountsRes, fxRes, taxRes, dunningRes, agingRes] = await Promise.all([
        apiGet<MultiCurrencyAccount[]>('/private/financial-management/accounts'),
        apiGet<FxRate[]>('/private/financial-management/fx-rates'),
        apiGet<TaxRule[]>('/private/financial-management/tax-rules'),
        apiGet<DunningRule[]>('/private/financial-management/dunning-rules'),
        apiGet<AgingBucket[]>('/private/financial-management/aging-buckets'),
      ]);
      setAccounts(Array.isArray(accountsRes) ? accountsRes : []);
      setFxRates(Array.isArray(fxRes) ? fxRes : []);
      setTaxRules(Array.isArray(taxRes) ? taxRes : []);
      setDunningRules(Array.isArray(dunningRes) ? dunningRes : []);
      setAgingBuckets(Array.isArray(agingRes) ? agingRes : []);
    } catch (caught) {
      setError(apiErrorMessage(caught, 'Could not load financial data.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const statsMemo = useMemo(() => {
    const totalBalance = accounts.reduce((sum, a) => sum + a.balance, 0);
    const blocked = accounts.reduce((sum, a) => sum + a.blocked_balance, 0);
    const byCurrency: Record<string, number> = {};
    for (const a of accounts) {
      byCurrency[a.currency] = (byCurrency[a.currency] || 0) + a.balance;
    }
    return {
      total_accounts: accounts.length,
      total_balance: totalBalance,
      by_currency: byCurrency,
      active_accounts: accounts.filter((a) => a.status === 'active').length,
      blocked_balance: blocked,
    };
  }, [accounts]);

  return (
    <div className="space-y-5">
      <Toaster position="top-right" richColors />

      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-slate-900">Financial Management</h1>
          <p className="mt-1 max-w-3xl text-sm text-slate-500">
            Multi-currency accounts, FX rates, tax rules, dunning cadence, and aging
            buckets for treasury and receivables control.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" onClick={() => void load()} disabled={loading} leftIcon={<RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />}>
            Refresh
          </Button>
        </div>
      </header>

      {statsMemo && (
        <div className="grid gap-3 sm:grid-cols-4">
          <Card>
            <CardContent className="p-4">
              <p className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">Total Balance</p>
              <p className="mt-1 text-2xl font-semibold text-slate-900">{formatMoney(statsMemo.total_balance)}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">Accounts</p>
              <p className="mt-1 text-2xl font-semibold text-slate-900">{statsMemo.total_accounts}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">Active</p>
              <p className="mt-1 text-2xl font-semibold text-slate-900">{statsMemo.active_accounts}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">Blocked</p>
              <p className="mt-1 text-2xl font-semibold text-slate-900">{formatMoney(statsMemo.blocked_balance)}</p>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Multi-currency accounts */}
      <section className="border border-slate-200 rounded-lg bg-white p-5">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm font-semibold text-slate-900">Multi-Currency Accounts</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100">
                <th className="text-left pb-2 text-[10px] font-medium text-slate-500">Account</th>
                <th className="text-left pb-2 text-[10px] font-medium text-slate-500">Currency</th>
                <th className="text-right pb-2 text-[10px] font-medium text-slate-500">Balance</th>
                <th className="text-right pb-2 text-[10px] font-medium text-slate-500">Blocked</th>
                <th className="text-left pb-2 text-[10px] font-medium text-slate-500">Status</th>
                <th className="text-left pb-2 text-[10px] font-medium text-slate-500">Bank</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {accounts.map((a) => (
                <tr key={a.id} className="group hover:bg-slate-50">
                  <td className="pb-3">
                    <div className="font-medium text-slate-900">{a.account_name}</div>
                    <div className="text-[10px] text-slate-500">{a.account_number || '—'}</div>
                  </td>
                  <td className="pb-3 text-slate-600">{a.currency}</td>
                  <td className="pb-3 text-right font-mono text-slate-900">{formatMoney(a.balance, a.currency)}</td>
                  <td className="pb-3 text-right font-mono text-slate-500">{formatMoney(a.blocked_balance, a.currency)}</td>
                  <td className="pb-3">
                    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold ${STATUS_LABELS[a.status]?.color ?? 'bg-slate-100 text-slate-700'}`}>
                      {STATUS_LABELS[a.status]?.label ?? a.status}
                    </span>
                  </td>
                  <td className="pb-3 text-slate-500">{a.bank_name || '—'}</td>
                </tr>
              ))}
              {accounts.length === 0 && (
                <tr>
                  <td colSpan={6} className="pb-8 text-center text-slate-400 text-xs">No multi-currency accounts yet</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* FX Rates */}
      <section className="border border-slate-200 rounded-lg bg-white p-5 mt-4">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm font-semibold text-slate-900">FX Rates</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100">
                <th className="text-left pb-2 text-[10px] font-medium text-slate-500">Pair</th>
                <th className="text-right pb-2 text-[10px] font-medium text-slate-500">Rate</th>
                <th className="text-left pb-2 text-[10px] font-medium text-slate-500">Source</th>
                <th className="text-left pb-2 text-[10px] font-medium text-slate-500">Effective</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {fxRates.map((r) => (
                <tr key={r.id} className="group hover:bg-slate-50">
                  <td className="pb-3 font-medium text-slate-900">{r.base_currency} → {r.target_currency}</td>
                  <td className="pb-3 text-right font-mono text-slate-900">{r.rate.toFixed(4)}</td>
                  <td className="pb-3 text-slate-500">{r.source}</td>
                  <td className="pb-3 text-slate-500">{formatDate(r.effective_at)}</td>
                </tr>
              ))}
              {fxRates.length === 0 && (
                <tr>
                  <td colSpan={4} className="pb-8 text-center text-slate-400 text-xs">No FX rates configured</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Tax Rules & Dunning */}
      <div className="grid gap-4 mt-4 sm:grid-cols-2">
        <section className="border border-slate-200 rounded-lg bg-white p-5">
          <h2 className="text-sm font-semibold text-slate-900 mb-4">Tax Rules</h2>
          <div className="divide-y divide-slate-100">
            {taxRules.map((t) => (
              <div key={t.id} className="pb-3 last:pb-0">
                <div className="flex justify-between">
                  <div className="font-medium text-slate-900">{t.tax_name}</div>
                  <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold ${t.status === 'active' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-slate-50 text-slate-500 border border-slate-200'}`}>{t.status}</span>
                </div>
                <div className="text-xs text-slate-500 mt-0.5">
                  {t.tax_type} &bull; {t.rate}% &bull; from {formatDate(t.applicable_from)}
                </div>
              </div>
            ))}
            {taxRules.length === 0 && <p className="text-center text-slate-400 text-xs py-4">No tax rules configured</p>}
          </div>
        </section>
        <section className="border border-slate-200 rounded-lg bg-white p-5">
          <h2 className="text-sm font-semibold text-slate-900 mb-4">Dunning Rules</h2>
          <div className="divide-y divide-slate-100">
            {dunningRules.map((d) => (
              <div key={d.id} className="pb-3 last:pb-0">
                <div className="flex justify-between">
                  <div className="font-medium text-slate-900">{d.rule_name}</div>
                  <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold ${d.status === 'active' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-slate-50 text-slate-500 border border-slate-200'}`}>{d.status}</span>
                </div>
                <div className="text-xs text-slate-500 mt-0.5">
                  Escalate after {d.days_past_due_threshold} days &bull; Level {d.escalation_level} &bull; {d.channel}
                </div>
              </div>
            ))}
            {dunningRules.length === 0 && <p className="text-center text-slate-400 text-xs py-4">No dunning rules configured</p>}
          </div>
        </section>
      </div>

      {/* Aging Buckets */}
      <section className="border border-slate-200 rounded-lg bg-white p-5 mt-4">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm font-semibold text-slate-900">Aging Buckets</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100">
                <th className="text-left pb-2 text-[10px] font-medium text-slate-500">Bucket</th>
                <th className="text-left pb-2 text-[10px] font-medium text-slate-500">Days Range</th>
                <th className="text-left pb-2 text-[10px] font-medium text-slate-500">Type</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {agingBuckets.map((b) => (
                <tr key={b.id} className="group hover:bg-slate-50">
                  <td className="pb-3 font-medium text-slate-900">{b.bucket_name}</td>
                  <td className="pb-3 text-slate-500">{b.min_days} – {b.max_days ?? '∞'} days</td>
                  <td className="pb-3 text-slate-500">{b.aging_type}</td>
                </tr>
              ))}
              {agingBuckets.length === 0 && (
                <tr>
                  <td colSpan={3} className="pb-8 text-center text-slate-400 text-xs">No aging buckets configured</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <p className="text-[11px] text-slate-400">
        Multi-currency accounts hold balances in each currency with FX conversion
        support. Tax rules compute withholding/VAT; dunning rules trigger escalation
        based on days past due.
      </p>
    </div>
  );
}
