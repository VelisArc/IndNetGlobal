'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Bell,
  CalendarClock,
  CheckCircle2,
  Coins,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Scale,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  apiDelete,
  apiErrorMessage,
  apiGet,
  apiPatch,
  apiPost,
  apiPut,
} from '@/lib/api';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Modal } from '@/components/ui/modal';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';

const money = (value: number | string | null | undefined, currency = 'INR') => {
  const num = Number(value || 0);
  try {
    return new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : 'en-US', {
      style: 'currency',
      currency,
      maximumFractionDigits: 2,
    }).format(num);
  } catch {
    return `${currency} ${num.toFixed(2)}`;
  }
};

export function PaymentTermsPanel() {
  const [terms, setTerms] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState(false);
  const [form, setForm] = useState({
    name: '',
    type: 'net_30',
    days: '30',
    is_default: false,
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiGet<any[]>('/private/payment/terms');
      setTerms(Array.isArray(data) ? data : []);
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to load payment terms'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiPost('/private/payment/terms', {
        ...form,
        days: Number(form.days) || 0,
      });
      toast.success('Payment term saved');
      setModal(false);
      setForm({ name: '', type: 'net_30', days: '30', is_default: false });
      await load();
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Could not create payment term'));
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-text-muted">
          Standardize buyer and supplier credit windows across invoices and POs.
        </p>
        <Button size="sm" leftIcon={<Plus className="h-4 w-4" />} onClick={() => setModal(true)}>
          Add term
        </Button>
      </div>
      {loading ? (
        <p className="text-sm text-text-muted">Loading payment terms…</p>
      ) : (
        <Card padding={false} className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-surface-muted text-left text-xs uppercase tracking-wide text-text-muted">
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Days</th>
                <th className="px-4 py-3">Default</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {terms.map((t) => (
                <tr key={t.id} className="border-b border-border last:border-0">
                  <td className="px-4 py-3 font-semibold text-text">{t.name}</td>
                  <td className="px-4 py-3 capitalize text-text-muted">{String(t.type || '').replace(/_/g, ' ')}</td>
                  <td className="px-4 py-3">{t.days} days</td>
                  <td className="px-4 py-3">{t.is_default ? <Badge variant="success">Default</Badge> : '—'}</td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-2">
                      {!t.is_default && (
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={async () => {
                            try {
                              await apiPut(`/private/payment/terms/${t.id}`, { is_default: true });
                              toast.success('Updated default term');
                              await load();
                            } catch (err) {
                              toast.error(apiErrorMessage(err, 'Failed to update term'));
                            }
                          }}
                        >
                          Set default
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={async () => {
                          try {
                            await apiDelete(`/private/payment/terms/${t.id}`);
                            toast.success('Payment term removed');
                            await load();
                          } catch (err) {
                            toast.error(apiErrorMessage(err, 'Failed to delete term'));
                          }
                        }}
                        leftIcon={<Trash2 className="h-3.5 w-3.5 text-danger-500" />}
                      >
                        Delete
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
              {!terms.length && (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-text-muted">
                    No payment terms configured yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </Card>
      )}
      <Modal isOpen={modal} onClose={() => setModal(false)} title="Add payment term" size="sm">
        <form onSubmit={create} className="space-y-3">
          <Input label="Name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Net 30" />
          <Select
            label="Term type"
            value={form.type}
            options={[
              { value: 'net_30', label: 'Net 30' },
              { value: 'net_60', label: 'Net 60' },
              { value: 'net_90', label: 'Net 90' },
              { value: 'advance', label: 'Advance' },
              { value: 'cash_on_delivery', label: 'Cash on delivery' },
              { value: 'letter_of_credit', label: 'Letter of credit' },
              { value: 'escrow', label: 'Escrow' },
            ]}
            onChange={(e) => setForm({ ...form, type: e.target.value })}
          />
          <Input label="Days" type="number" min={0} max={3650} required value={form.days} onChange={(e) => setForm({ ...form, days: e.target.value })} />
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={form.is_default} onChange={(e) => setForm({ ...form, is_default: e.target.checked })} />
            Mark as workspace default
          </label>
          <Button type="submit" className="w-full">Save term</Button>
        </form>
      </Modal>
    </div>
  );
}

export function RecurringSchedulesPanel({ invoices }: { invoices: any[] }) {
  const [schedules, setSchedules] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState(false);
  const [form, setForm] = useState({
    template_invoice_id: '',
    frequency: 'monthly',
    start_date: new Date().toISOString().slice(0, 10),
    end_date: '',
    day_of_month: '1',
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiGet<any[]>('/private/payment/invoices/recurring');
      setSchedules(Array.isArray(data) ? data : []);
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to load recurring schedules'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiPost('/private/payment/invoices/recurring', {
        template_invoice_id: form.template_invoice_id,
        frequency: form.frequency,
        start_date: form.start_date,
        end_date: form.end_date || undefined,
        day_of_month: Number(form.day_of_month) || undefined,
      });
      toast.success('Recurring invoice schedule created');
      setModal(false);
      await load();
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Could not create schedule'));
    }
  };

  const standardInvoices = invoices.filter(
    (inv) => (!inv.type || inv.type === 'standard') && !['cancelled', 'refunded'].includes(inv.status),
  );

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-text-muted">
          Automated recurring billing schedules run hourly on the backend.
        </p>
        <Button size="sm" leftIcon={<CalendarClock className="h-4 w-4" />} disabled={!standardInvoices.length} onClick={() => setModal(true)}>
          New schedule
        </Button>
      </div>
      {loading ? (
        <p className="text-sm text-text-muted">Loading recurring schedules…</p>
      ) : (
        <Card padding={false} className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-surface-muted text-left text-xs uppercase tracking-wide text-text-muted">
                <th className="px-4 py-3">Template</th>
                <th className="px-4 py-3">Supplier</th>
                <th className="px-4 py-3">Frequency</th>
                <th className="px-4 py-3">Next run</th>
                <th className="px-4 py-3">Runs</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {schedules.map((s) => (
                <tr key={s.id} className="border-b border-border last:border-0">
                  <td className="px-4 py-3 font-medium">
                    {s.template_invoice?.invoice_number || s.template_invoice_id?.slice(0, 8)}
                    {s.template_invoice && (
                      <p className="text-xs text-text-muted">
                        {money(s.template_invoice.total_amount, s.template_invoice.currency)}
                      </p>
                    )}
                  </td>
                  <td className="px-4 py-3 text-text-muted">{s.supplier_name || '—'}</td>
                  <td className="px-4 py-3 capitalize">{s.frequency}</td>
                  <td className="px-4 py-3 text-text-muted">{s.next_run || '—'}</td>
                  <td className="px-4 py-3">{s.runs_count}</td>
                  <td className="px-4 py-3">
                    <Badge variant={s.is_active ? 'success' : 'default'}>
                      {s.is_active ? 'Active' : 'Paused'}
                    </Badge>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-1">
                      <Button
                        size="sm"
                        variant="ghost"
                        leftIcon={s.is_active ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                        onClick={async () => {
                          try {
                            await apiPatch(`/private/payment/invoices/recurring/${s.id}`, {
                              is_active: !s.is_active,
                            });
                            toast.success(s.is_active ? 'Schedule paused' : 'Schedule resumed');
                            await load();
                          } catch (err) {
                            toast.error(apiErrorMessage(err, 'Failed to update schedule'));
                          }
                        }}
                      >
                        {s.is_active ? 'Pause' : 'Resume'}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={async () => {
                          try {
                            await apiDelete(`/private/payment/invoices/recurring/${s.id}`);
                            toast.success('Schedule deleted');
                            await load();
                          } catch (err) {
                            toast.error(apiErrorMessage(err, 'Failed to delete schedule'));
                          }
                        }}
                        leftIcon={<Trash2 className="h-3.5 w-3.5 text-danger-500" />}
                      >
                        Delete
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
              {!schedules.length && (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-text-muted">
                    No recurring invoice schedules configured yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </Card>
      )}
      <Modal isOpen={modal} onClose={() => setModal(false)} title="Create recurring schedule" size="sm">
        <form onSubmit={create} className="space-y-3">
          <Select
            label="Template invoice"
            required
            value={form.template_invoice_id}
            options={[
              { value: '', label: 'Select invoice…' },
              ...standardInvoices.map((i) => ({
                value: i.id,
                label: `${i.invoice_number} (${money(i.total_amount, i.currency)})`,
              })),
            ]}
            onChange={(e) => setForm({ ...form, template_invoice_id: e.target.value })}
          />
          <Select
            label="Frequency"
            value={form.frequency}
            options={[
              { value: 'weekly', label: 'Weekly' },
              { value: 'monthly', label: 'Monthly' },
              { value: 'quarterly', label: 'Quarterly' },
              { value: 'yearly', label: 'Yearly' },
            ]}
            onChange={(e) => setForm({ ...form, frequency: e.target.value })}
          />
          <Input label="Start date" type="date" required value={form.start_date} onChange={(e) => setForm({ ...form, start_date: e.target.value })} />
          <Input label="End date (optional)" type="date" value={form.end_date} onChange={(e) => setForm({ ...form, end_date: e.target.value })} />
          <Input label="Day of month (1-28)" type="number" min={1} max={28} value={form.day_of_month} onChange={(e) => setForm({ ...form, day_of_month: e.target.value })} />
          <Button type="submit" className="w-full" disabled={!form.template_invoice_id}>Create schedule</Button>
        </form>
      </Modal>
    </div>
  );
}

export function ExchangeRatesPanel() {
  const [rates, setRates] = useState<any[]>([]);
  const [form, setForm] = useState({ from_currency: 'USD', to_currency: 'INR', rate: '' });
  const [conv, setConv] = useState({ amount: '100', from: 'USD', to: 'INR' });
  const [result, setResult] = useState<any>(null);

  const load = useCallback(async () => {
    try {
      const data = await apiGet<any[]>('/private/payment/currency/rates');
      setRates(Array.isArray(data) ? data : []);
    } catch {
      setRates([]);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card className="space-y-4 p-5">
        <div className="flex items-center gap-2 font-semibold text-text">
          <Coins className="h-4 w-4 text-primary-600" />
          Reference Exchange Rates
        </div>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              await apiPut('/private/payment/currency/rates', {
                from_currency: form.from_currency.toUpperCase(),
                to_currency: form.to_currency.toUpperCase(),
                rate: Number(form.rate),
              });
              toast.success('Exchange rate saved');
              setForm({ ...form, rate: '' });
              await load();
            } catch (err) {
              toast.error(apiErrorMessage(err, 'Failed to save exchange rate'));
            }
          }}
          className="grid gap-2 sm:grid-cols-4"
        >
          <Input label="From" maxLength={3} required value={form.from_currency} onChange={(e) => setForm({ ...form, from_currency: e.target.value.toUpperCase() })} />
          <Input label="To" maxLength={3} required value={form.to_currency} onChange={(e) => setForm({ ...form, to_currency: e.target.value.toUpperCase() })} />
          <Input label="Rate" type="number" step="0.000001" min={0.000001} required value={form.rate} onChange={(e) => setForm({ ...form, rate: e.target.value })} />
          <div className="flex items-end">
            <Button type="submit" className="w-full">Save</Button>
          </div>
        </form>
        <div className="overflow-x-auto border border-border">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-surface-muted text-left text-xs uppercase text-text-muted">
                <th className="p-2.5">Pair</th>
                <th className="p-2.5 text-right">Rate</th>
                <th className="p-2.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {rates.map((r) => (
                <tr key={r.id} className="border-t border-border">
                  <td className="p-2.5 font-medium">{r.from_currency} → {r.to_currency}</td>
                  <td className="p-2.5 text-right font-mono">{Number(r.rate)}</td>
                  <td className="p-2.5 text-right">
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={async () => {
                        try {
                          await apiDelete(`/private/payment/currency/rates/${r.id}`);
                          await load();
                        } catch (err) {
                          toast.error(apiErrorMessage(err, 'Failed to remove rate'));
                        }
                      }}
                    >
                      Remove
                    </Button>
                  </td>
                </tr>
              ))}
              {!rates.length && (
                <tr>
                  <td colSpan={3} className="p-4 text-center text-text-muted">
                    No stored FX pairs yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <Card className="space-y-4 p-5">
        <div className="flex items-center gap-2 font-semibold text-text">
          <RefreshCw className="h-4 w-4 text-primary-600" />
          Currency Converter
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <Input label="Amount" type="number" step="0.01" value={conv.amount} onChange={(e) => setConv({ ...conv, amount: e.target.value })} />
          <Input label="From" maxLength={3} value={conv.from} onChange={(e) => setConv({ ...conv, from: e.target.value.toUpperCase() })} />
          <Input label="To" maxLength={3} value={conv.to} onChange={(e) => setConv({ ...conv, to: e.target.value.toUpperCase() })} />
        </div>
        <Button
          onClick={async () => {
            try {
              const res = await apiPost('/private/payment/currency/convert', {
                amount: Number(conv.amount) || 0,
                from: conv.from.toUpperCase(),
                to: conv.to.toUpperCase(),
              });
              setResult(res);
            } catch (err) {
              toast.error(apiErrorMessage(err, 'Conversion failed'));
            }
          }}
        >
          Convert
        </Button>
        {result && (
          <div className="rounded border border-border bg-surface-muted p-4 text-sm">
            <p className="text-text-muted">
              {money(result.amount, result.from)} at rate <strong>{result.rate}</strong>
            </p>
            <p className="mt-1 text-xl font-bold text-text">{money(result.converted, result.to)}</p>
          </div>
        )}
      </Card>
    </div>
  );
}

export function DunningPanel() {
  const [history, setHistory] = useState<any[]>([]);
  const [running, setRunning] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await apiGet<{ items: any[] }>('/private/payment/dunning/history');
      setHistory(Array.isArray(res?.items) ? res.items : []);
    } catch {
      setHistory([]);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const runNow = async () => {
    setRunning(true);
    try {
      const res = await apiPost<{ reminders_sent: number; notified_users: number }>(
        '/private/payment/dunning/run',
        { notify: true },
      );
      toast.success(
        `Dunning logged ${res.reminders_sent} overdue notice(s) and notified ${res.notified_users} user(s)`,
      );
      await load();
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Could not run dunning'));
    } finally {
      setRunning(false);
    }
  };

  return (
    <Card className="space-y-4 p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="flex items-center gap-2 text-sm font-semibold text-text">
            <Bell className="h-4 w-4 text-primary-600" />
            Overdue Dunning &amp; Reminder History
          </h3>
          <p className="text-xs text-text-muted">
            Flags overdue invoices, logs notices permanently, and notifies workspace finance/admin members.
          </p>
        </div>
        <Button size="sm" isLoading={running} onClick={() => void runNow()}>
          Run dunning now
        </Button>
      </div>
      {!history.length ? (
        <p className="text-sm text-text-muted">No dunning runs recorded yet.</p>
      ) : (
        <div className="overflow-x-auto border border-border">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-surface-muted text-left text-xs uppercase text-text-muted">
                <th className="p-2.5">Invoice</th>
                <th className="p-2.5">Level</th>
                <th className="p-2.5">Days Overdue</th>
                <th className="p-2.5 text-right">Amount</th>
                <th className="p-2.5">Notified</th>
                <th className="p-2.5">Logged</th>
              </tr>
            </thead>
            <tbody>
              {history.map((log) => (
                <tr key={log.id} className="border-t border-border">
                  <td className="p-2.5 font-medium">{log.invoice_number}</td>
                  <td className="p-2.5 capitalize">{String(log.level || '').replace(/_/g, ' ')}</td>
                  <td className="p-2.5">{log.days_overdue}d</td>
                  <td className="p-2.5 text-right">{money(log.amount_remaining, log.currency)}</td>
                  <td className="p-2.5">{log.notified_count} users</td>
                  <td className="p-2.5 text-xs text-text-muted">
                    {new Date(log.created_at).toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

export function ReconcilePanel() {
  const [raw, setRaw] = useState('UTR-001,1500.00,2026-12-20,Acme Supply');
  const [result, setResult] = useState<{
    matched: any[];
    ambiguous: any[];
    unmatched: any[];
  } | null>(null);
  const [busy, setBusy] = useState(false);

  const run = async () => {
    const bank_transactions = raw
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const [reference = '', amount = '0', date = '', counterparty = ''] =
          line.split(',').map((s) => s.trim());
        return { reference, amount: Number(amount), date, counterparty };
      })
      .filter((t) => Number.isFinite(t.amount) && t.amount !== 0);

    if (!bank_transactions.length) {
      toast.error('Enter at least one bank line: reference,amount,date,counterparty');
      return;
    }
    setBusy(true);
    try {
      const res = await apiPost<typeof result>('/private/payment/reconcile', {
        bank_transactions,
      });
      setResult(res);
      toast.success('Reconciliation complete');
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Reconciliation failed'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="space-y-4 p-5">
      <div>
        <h3 className="flex items-center gap-2 text-sm font-semibold text-text">
          <Scale className="h-4 w-4 text-primary-600" />
          Bank Statement Reconciliation
        </h3>
        <p className="text-xs text-text-muted">
          Paste CSV lines formatted as <code>reference,amount,YYYY-MM-DD,counterparty</code>.
        </p>
      </div>
      <Textarea rows={5} value={raw} onChange={(e) => setRaw(e.target.value)} />
      <Button isLoading={busy} onClick={() => void run()}>
        Match against recorded payments
      </Button>
      {result && (
        <div className="grid gap-3 md:grid-cols-3">
          <div className="rounded border border-green-200 bg-green-50 p-3 text-sm">
            <p className="flex items-center gap-1 font-semibold text-green-800">
              <CheckCircle2 className="h-4 w-4" /> Matched ({result.matched.length})
            </p>
            {result.matched.map((m, i) => (
              <p key={i} className="mt-1 text-xs text-green-700">
                {m.bank.reference} → {m.transaction.transaction_reference} ({m.match_type})
              </p>
            ))}
          </div>
          <div className="rounded border border-amber-200 bg-amber-50 p-3 text-sm">
            <p className="font-semibold text-amber-800">
              Ambiguous ({result.ambiguous.length})
            </p>
            {result.ambiguous.map((a, i) => (
              <p key={i} className="mt-1 text-xs text-amber-700">
                {a.bank.reference} ({a.candidates.length} candidates)
              </p>
            ))}
          </div>
          <div className="rounded border border-red-200 bg-red-50 p-3 text-sm">
            <p className="font-semibold text-red-800">
              Unmatched ({result.unmatched.length})
            </p>
            {result.unmatched.map((u, i) => (
              <p key={i} className="mt-1 text-xs text-red-700">
                {u.bank.reference}: {u.bank.amount}
              </p>
            ))}
          </div>
        </div>
      )}
    </Card>
  );
}
