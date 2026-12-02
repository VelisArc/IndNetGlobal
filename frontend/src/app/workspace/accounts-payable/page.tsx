'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  BadgeDollarSign,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Copy,
  FileText,
  Landmark,
  Plus,
  RefreshCw,
  Send,
  ShieldCheck,
  Wallet,
} from '@/components/icons/lucide-fallback';
import { apiGet, apiPost, apiPatch, apiErrorMessage } from '@/lib/api';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Modal } from '@/components/ui/modal';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { Toaster, toast } from 'sonner';

type Tab = 'overview' | 'invoices' | 'payment-runs' | 'aging' | 'duplicates' | 'events';

type Action =
  | 'invoice'
  | 'submit'
  | 'approve'
  | 'reject'
  | 'hold'
  | 'release'
  | 'match'
  | 'run'
  | 'run_approve'
  | 'run_pay'
  | 'run_cancel'
  | 'early';

const today = () => new Date().toISOString().slice(0, 10);
const num = (value: unknown, fallback = 0) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const tone = (status: string): any => {
  if (['approved', 'paid', 'matched', 'active'].includes(status)) return 'default';
  if (['draft', 'pending_approval', 'scheduled', 'tolerance'].includes(status)) return 'secondary';
  if (['due_soon', 'on_hold'].includes(status)) return 'outline';
  if (['rejected', 'overdue', 'mismatch', 'unmatched', 'cancelled'].includes(status)) return 'destructive';
  return 'outline';
};

interface Form {
  [key: string]: string;
}

const emptyForm = (): Form => ({
  vendor_ref: '',
  vendor_name: '',
  invoice_number: '',
  invoice_date: today(),
  due_date: '',
  currency: 'USD',
  payment_terms: 'net 30',
  po_ref: '',
  receipt_ref: '',
  tax_rate: '0',
  early_discount_pct: '0',
  early_discount_days: '0',
  early_discount_net_days: '0',
  notes: '',
  lines: '[]',
  reason: '',
  status: 'on_hold',
  quantity_tolerance_pct: '0',
  amount_tolerance_pct: '0',
  name: '',
  scheduled_date: today(),
  invoice_ids: '[]',
  invoice_total: '1000',
  discount_pct: '2',
  discount_days: '10',
  net_days: '30',
  cost_of_capital_pct: '12',
});

export default function AccountsPayablePage() {
  const [dashboard, setDashboard] = useState<any>(null);
  const [invoices, setInvoices] = useState<any[]>([]);
  const [runs, setRuns] = useState<any[]>([]);
  const [aging, setAging] = useState<any>(null);
  const [duplicates, setDuplicates] = useState<any[]>([]);
  const [events, setEvents] = useState<any[]>([]);
  const [selected, setSelected] = useState<any>(null);
  const [tab, setTab] = useState<Tab>('overview');
  const [loading, setLoading] = useState(true);
  const [action, setAction] = useState<Action | null>(null);
  const [targetId, setTargetId] = useState('');
  const [form, setForm] = useState<Form>(emptyForm());
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [d, i, r, a, dup, e] = await Promise.all([
        apiGet<any>('/private/accounts-payable/dashboard'),
        apiGet<any>('/private/accounts-payable/invoices'),
        apiGet<any>('/private/accounts-payable/payment-runs'),
        apiGet<any>('/private/accounts-payable/aging'),
        apiGet<any[]>('/private/accounts-payable/duplicates'),
        apiGet<any>('/private/accounts-payable/events'),
      ]);
      setDashboard(d);
      setInvoices(i?.items || []);
      setRuns(r?.items || []);
      setAging(a);
      setDuplicates(dup || []);
      setEvents(e?.items || []);
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Unable to load payables data'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const open = async (next: Action, id = '') => {
    setAction(next);
    setTargetId(id);
    setForm(emptyForm());
    setSaving(false);
    if (['submit', 'approve', 'reject', 'hold', 'release', 'match'].includes(next) && id) {
      try {
        setSelected(await apiGet<any>(`/private/accounts-payable/invoices/${id}`));
      } catch (error) {
        toast.error(apiErrorMessage(error, 'Unable to load invoice'));
        setAction(null);
      }
    }
  };

  const submit = async () => {
    if (!action) return;
    setSaving(true);
    try {
      switch (action) {
        case 'invoice': {
          const lines = JSON.parse(form.lines);
          if (!Array.isArray(lines) || lines.length === 0) throw new Error('At least one line is required');
          await apiPost('/private/accounts-payable/invoices', {
            vendor_ref: form.vendor_ref,
            vendor_name: form.vendor_name || undefined,
            invoice_number: form.invoice_number,
            invoice_date: form.invoice_date,
            due_date: form.due_date || undefined,
            currency: form.currency,
            payment_terms: form.payment_terms || undefined,
            po_ref: form.po_ref || undefined,
            receipt_ref: form.receipt_ref || undefined,
            tax_rate: Number(form.tax_rate),
            early_discount_pct: Number(form.early_discount_pct),
            early_discount_days: Number(form.early_discount_days),
            early_discount_net_days: Number(form.early_discount_net_days),
            notes: form.notes || undefined,
            lines,
          });
          break;
        }
        case 'submit':
          await apiPost(`/private/accounts-payable/invoices/${targetId}/submit`, {});
          break;
        case 'approve':
          await apiPost(`/private/accounts-payable/invoices/${targetId}/approve`, {});
          break;
        case 'reject':
          await apiPost(`/private/accounts-payable/invoices/${targetId}/reject`, { reason: form.reason });
          break;
        case 'hold':
          await apiPost(`/private/accounts-payable/invoices/${targetId}/hold`, { status: 'on_hold' });
          break;
        case 'release':
          await apiPost(`/private/accounts-payable/invoices/${targetId}/hold`, { status: 'approved' });
          break;
        case 'match': {
          const result = await apiPost<any>(`/private/accounts-payable/invoices/${targetId}/match`, {
            quantity_tolerance_pct: Number(form.quantity_tolerance_pct),
            amount_tolerance_pct: Number(form.amount_tolerance_pct),
          });
          toast.success(`Three-way match: ${result.summary?.status || 'done'}`);
          setAction(null);
          await load();
          return;
        }
        case 'run': {
          const invoice_ids = JSON.parse(form.invoice_ids);
          if (!Array.isArray(invoice_ids) || invoice_ids.length === 0) throw new Error('Select at least one invoice');
          await apiPost('/private/accounts-payable/payment-runs', {
            name: form.name,
            currency: form.currency || undefined,
            scheduled_date: form.scheduled_date || undefined,
            invoice_ids,
          });
          break;
        }
        case 'run_approve':
          await apiPost(`/private/accounts-payable/payment-runs/${targetId}/approve`, {});
          break;
        case 'run_pay':
          await apiPost(`/private/accounts-payable/payment-runs/${targetId}/pay`, {});
          break;
        case 'run_cancel':
          await apiPost(`/private/accounts-payable/payment-runs/${targetId}/cancel`, {});
          break;
        case 'early': {
          const result = await apiPost<any>('/private/accounts-payable/early-payment', {
            invoice_total: Number(form.invoice_total),
            discount_pct: Number(form.discount_pct),
            discount_days: Number(form.discount_days),
            net_days: Number(form.net_days),
            cost_of_capital_pct: Number(form.cost_of_capital_pct),
          });
          toast.success(
            `Effective annual return ${num(result.effective_annual_return_pct)}% · ${
              result.recommend_early ? 'PAY EARLY' : 'pay on due date'
            }`,
          );
          setAction(null);
          return;
        }
      }
      toast.success('Action completed');
      setAction(null);
      await load();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Action failed'));
    } finally {
      setSaving(false);
    }
  };

  const field = (
    key: string,
    label: string,
    type: 'text' | 'number' | 'select' | 'textarea' = 'text',
    options: string[] = [],
  ) => (
    <label className="flex flex-col gap-1 text-sm" key={key}>
      <span className="text-muted-foreground">{label}</span>
      {type === 'select' ? (
        <Select value={form[key]} onValueChange={(value) => setForm({ ...form, [key]: value })}>
          <option value="">— select —</option>
          {options.map((option) => <option key={option} value={option}>{option}</option>)}
        </Select>
      ) : type === 'textarea' ? (
        <Textarea value={form[key]} onChange={(event) => setForm({ ...form, [key]: event.target.value })} />
      ) : (
        <Input type={type} value={form[key]} onChange={(event) => setForm({ ...form, [key]: event.target.value })} />
      )}
    </label>
  );

  const modalFields = (): React.ReactNode => {
    switch (action) {
      case 'invoice':
        return (
          <>
            {field('vendor_ref', 'Vendor reference')}
            {field('vendor_name', 'Vendor name')}
            {field('invoice_number', 'Invoice number')}
            {field('invoice_date', 'Invoice date (YYYY-MM-DD)')}
            {field('due_date', 'Due date (optional)')}
            {field('currency', 'Currency')}
            {field('payment_terms', 'Payment terms')}
            {field('po_ref', 'PO reference')}
            {field('receipt_ref', 'Receipt reference')}
            {field('tax_rate', 'Tax rate (%)', 'number')}
            {field('early_discount_pct', 'Early discount (%)', 'number')}
            {field('early_discount_days', 'Discount days', 'number')}
            {field('early_discount_net_days', 'Net days', 'number')}
            {field('lines', 'Lines (JSON: [{description,quantity,unit_price,ordered_quantity,received_quantity}])', 'textarea')}
          </>
        );
      case 'reject':
        return field('reason', 'Rejection reason', 'textarea');
      case 'match':
        return (
          <>
            <div className="md:col-span-2 text-sm text-muted-foreground">
              Matching {selected?.invoice_number || ''} · {selected?.lines?.length || 0} lines
            </div>
            {field('quantity_tolerance_pct', 'Quantity tolerance (%)', 'number')}
            {field('amount_tolerance_pct', 'Amount tolerance (%)', 'number')}
          </>
        );
      case 'run':
        return (
          <>
            {field('name', 'Run name')}
            {field('currency', 'Currency (optional)')}
            {field('scheduled_date', 'Scheduled date')}
            {field('invoice_ids', 'Approved invoice IDs (JSON array of UUIDs)', 'textarea')}
          </>
        );
      case 'early':
        return (
          <>
            {field('invoice_total', 'Invoice total', 'number')}
            {field('discount_pct', 'Discount (%)', 'number')}
            {field('discount_days', 'Discount days', 'number')}
            {field('net_days', 'Net days', 'number')}
            {field('cost_of_capital_pct', 'Cost of capital (% annual)', 'number')}
          </>
        );
      default:
        return null;
    }
  };

  const modalTitle: Record<Action, string> = {
    invoice: 'New vendor invoice',
    submit: 'Submit for approval',
    approve: 'Approve invoice',
    reject: 'Reject invoice',
    hold: 'Place invoice on hold',
    release: 'Release hold',
    match: 'Run three-way match',
    run: 'Create payment run',
    run_approve: 'Approve payment run',
    run_pay: 'Pay payment run',
    run_cancel: 'Cancel payment run',
    early: 'Early-payment decision',
  };

  const tabs: { id: Tab; label: string; icon: React.ReactNode }[] = [
    { id: 'overview', label: 'Overview', icon: <Activity className="h-4 w-4" /> },
    { id: 'invoices', label: 'Invoices', icon: <FileText className="h-4 w-4" /> },
    { id: 'payment-runs', label: 'Payment Runs', icon: <Wallet className="h-4 w-4" /> },
    { id: 'aging', label: 'Ageing', icon: <CalendarClock className="h-4 w-4" /> },
    { id: 'duplicates', label: 'Duplicates', icon: <Copy className="h-4 w-4" /> },
    { id: 'events', label: 'Timeline', icon: <ClipboardList className="h-4 w-4" /> },
  ];

  const table = (headers: string[], rows: React.ReactNode[]) => (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b text-muted-foreground">
            {headers.map((header) => <th className="p-2 text-left font-medium" key={header}>{header}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr><td colSpan={headers.length}><EmptyState title="No records yet" description="Create a record to get started." /></td></tr>
          ) : rows.map((row, index) => <tr className="border-b last:border-0" key={index}>{row}</tr>)}
        </tbody>
      </table>
    </div>
  );

  if (loading) {
    return (
      <div className="p-6">
        <Toaster />
        <div className="flex items-center gap-2 text-muted-foreground">
          <Skeleton className="h-4 w-24" /> <Skeleton className="h-4 w-48" />
        </div>
      </div>
    );
  }

  const approvedInvoices = invoices.filter((invoice) => invoice.status === 'approved');

  return (
    <div className="space-y-6 p-6">
      <Toaster />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Accounts Payable</h1>
          <p className="text-sm text-muted-foreground">
            Invoice lifecycle, three-way matching, early-payment optimisation, payment runs and ageing.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => void open('early')}>
            <BadgeDollarSign className="mr-2 h-4 w-4" /> Early-payment calc
          </Button>
          <Button variant="outline" onClick={() => void load()}>
            <RefreshCw className="mr-2 h-4 w-4" /> Refresh
          </Button>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
        <Card className="p-4"><p className="text-xs text-muted-foreground">Open invoices</p><p className="text-xl font-semibold">{dashboard?.stats?.open_count || 0}</p></Card>
        <Card className="p-4"><p className="text-xs text-muted-foreground">Open amount</p><p className="text-xl font-semibold">{num(dashboard?.stats?.open_amount)}</p></Card>
        <Card className="p-4"><p className="text-xs text-muted-foreground">Overdue</p><p className="text-xl font-semibold text-destructive">{num(dashboard?.stats?.overdue_amount)}</p></Card>
        <Card className="p-4"><p className="text-xs text-muted-foreground">Due soon</p><p className="text-xl font-semibold">{dashboard?.stats?.due_soon_count || 0}</p></Card>
        <Card className="p-4"><p className="text-xs text-muted-foreground">Pending approval</p><p className="text-xl font-semibold">{dashboard?.stats?.pending_approval_count || 0}</p></Card>
      </div>

      <div className="flex flex-wrap gap-2">
        {tabs.map((item) => (
          <Button key={item.id} size="sm" variant={tab === item.id ? 'default' : 'outline'} onClick={() => setTab(item.id)}>
            {item.icon}<span className="ml-2">{item.label}</span>
          </Button>
        ))}
      </div>

      <Card className="p-4">
        {tab === 'overview' && (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            <Card className="p-3">
              <p className="mb-2 text-xs text-muted-foreground">Invoice states</p>
              <ul className="space-y-1 text-sm">
                <li>Draft: {invoices.filter((i) => i.status === 'draft').length}</li>
                <li>Pending approval: {dashboard?.stats?.pending_approval_count || 0}</li>
                <li>Approved: {invoices.filter((i) => i.status === 'approved').length}</li>
                <li>Scheduled: {dashboard?.stats?.scheduled_count || 0}</li>
                <li>Paid: {dashboard?.stats?.paid_count || 0}</li>
              </ul>
            </Card>
            <Card className="p-3">
              <p className="mb-2 text-xs text-muted-foreground">Payment runs</p>
              <ul className="space-y-1 text-sm">
                <li>Total: {dashboard?.payment_runs?.total || 0}</li>
                <li>Draft: {dashboard?.payment_runs?.draft || 0}</li>
                <li>Approved: {dashboard?.payment_runs?.approved || 0}</li>
                <li>Paid: {dashboard?.payment_runs?.paid || 0}</li>
              </ul>
            </Card>
            <Card className="p-3">
              <p className="mb-2 text-xs text-muted-foreground">Ageing exposure</p>
              <ul className="space-y-1 text-sm">
                {(dashboard?.aging?.buckets || []).map((bucket: any) => (
                  <li key={bucket.bucket}>{bucket.bucket}: {num(bucket.amount)} ({bucket.count})</li>
                ))}
              </ul>
            </Card>
            <Card className="p-3">
              <p className="mb-2 text-xs text-muted-foreground">Controls</p>
              <ul className="space-y-1 text-sm">
                <li>Overdue ratio: {num(dashboard?.aging?.overdue_pct)}%</li>
                <li>Duplicate groups: {duplicates.length}</li>
                <li>Approved for payment: {approvedInvoices.length}</li>
              </ul>
            </Card>
          </div>
        )}

        {tab === 'invoices' && (
          <div className="space-y-4">
            <div className="flex justify-end">
              <Button size="sm" onClick={() => void open('invoice')}><Plus className="mr-2 h-3 w-3" /> New invoice</Button>
            </div>
            {table(
              ['Number', 'Vendor', 'Date', 'Due', 'Currency', 'Total', 'Status', 'Actions'],
              invoices.map((row) => [
                <td className="p-2 font-mono" key="number">{row.invoiceNumber}</td>,
                <td className="p-2" key="vendor">{row.vendorName || row.vendorRef}</td>,
                <td className="p-2" key="date">{row.invoiceDate}</td>,
                <td className="p-2" key="due">{row.dueDate || '—'} {row.due_state === 'overdue' && <Badge variant="destructive">overdue</Badge>}</td>,
                <td className="p-2" key="currency">{row.currency}</td>,
                <td className="p-2" key="total">{num(row.totalAmount)}</td>,
                <td className="p-2" key="status"><Badge variant={tone(row.status)}>{row.status}</Badge></td>,
                <td className="p-2" key="actions">
                  <div className="flex flex-wrap gap-1">
                    {row.status === 'draft' && (
                      <>
                        <Button size="sm" variant="outline" onClick={() => void open('submit', row.id)}>Submit</Button>
                        <Button size="sm" variant="outline" onClick={() => void open('match', row.id)}>Match</Button>
                      </>
                    )}
                    {row.status === 'pending_approval' && (
                      <>
                        <Button size="sm" variant="outline" onClick={() => void open('approve', row.id)}>Approve</Button>
                        <Button size="sm" variant="outline" onClick={() => void open('reject', row.id)}>Reject</Button>
                      </>
                    )}
                    {['draft', 'pending_approval', 'approved'].includes(row.status) && (
                      <Button size="sm" variant="outline" onClick={() => void open('hold', row.id)}>Hold</Button>
                    )}
                    {row.status === 'on_hold' && (
                      <Button size="sm" variant="outline" onClick={() => void open('release', row.id)}>Release</Button>
                    )}
                    {row.status === 'approved' && (
                      <Button size="sm" variant="outline" onClick={() => void open('match', row.id)}>Match</Button>
                    )}
                  </div>
                </td>,
              ]),
            )}
          </div>
        )}

        {tab === 'payment-runs' && (
          <div className="space-y-4">
            <div className="flex justify-end">
              <Button size="sm" onClick={() => void open('run')}><Plus className="mr-2 h-3 w-3" /> New payment run</Button>
            </div>
            {table(
              ['Name', 'Currency', 'Scheduled', 'Invoices', 'Gross', 'Discount', 'Status', 'Actions'],
              runs.map((row) => [
                <td className="p-2" key="name">{row.name}</td>,
                <td className="p-2" key="currency">{row.currency}</td>,
                <td className="p-2" key="scheduled">{row.scheduledDate || '—'}</td>,
                <td className="p-2" key="count">{row.itemCount}</td>,
                <td className="p-2" key="gross">{num(row.totalAmount)}</td>,
                <td className="p-2" key="discount">{num(row.discountTotal)}</td>,
                <td className="p-2" key="status"><Badge variant={tone(row.status)}>{row.status}</Badge></td>,
                <td className="p-2" key="actions">
                  <div className="flex gap-1">
                    {row.status === 'draft' && (
                      <>
                        <Button size="sm" variant="outline" onClick={() => void open('run_approve', row.id)}>Approve</Button>
                        <Button size="sm" variant="outline" onClick={() => void open('run_cancel', row.id)}>Cancel</Button>
                      </>
                    )}
                    {row.status === 'approved' && (
                      <Button size="sm" variant="outline" onClick={() => void open('run_pay', row.id)}>Pay</Button>
                    )}
                    {row.status === 'paid' && <CheckCircle2 className="h-4 w-4 text-emerald-600" />}
                  </div>
                </td>,
              ]),
            )}
          </div>
        )}

        {tab === 'aging' && (
          <div className="space-y-4">
            {aging && (
              <Card className="p-3">
                <p className="mb-2 text-xs text-muted-foreground">
                  Ageing as of {aging.as_of} · overdue {num(aging.overdue_amount)} ({num(aging.overdue_pct)}%)
                </p>
                {table(
                  ['Bucket', 'Invoices', 'Amount'],
                  (aging.buckets || []).map((bucket: any) => [
                    <td className="p-2" key="bucket">{bucket.bucket}</td>,
                    <td className="p-2" key="count">{bucket.count}</td>,
                    <td className="p-2" key="amount">{num(bucket.amount)}</td>,
                  ]),
                )}
              </Card>
            )}
          </div>
        )}

        {tab === 'duplicates' && (
          <div className="space-y-4">
            {duplicates.length === 0 ? (
              <EmptyState title="No duplicate invoices" description="Potential duplicates will appear here." />
            ) : duplicates.map((group, index) => (
              <Card className="p-3" key={index}>
                <p className="mb-2 text-xs text-muted-foreground">Fingerprint: {group.fingerprint}</p>
                <ul className="space-y-1 text-sm">
                  {(group.invoices || []).map((invoice: any) => (
                    <li key={invoice.id}>{invoice.invoiceNumber} · {num(invoice.totalAmount)} · {invoice.status}</li>
                  ))}
                </ul>
              </Card>
            ))}
          </div>
        )}

        {tab === 'events' && (
          <div className="space-y-2">
            {events.length === 0 ? (
              <EmptyState title="No timeline events" description="Payables actions will appear here." />
            ) : events.map((event) => (
              <Card className="flex items-center justify-between p-3 text-sm" key={event.id}>
                <div>
                  <p className="font-medium">{event.action} · {event.entityType}</p>
                  <p className="text-xs text-muted-foreground">{event.detail || '—'}</p>
                </div>
                <p className="text-xs text-muted-foreground">{new Date(event.createdAt).toLocaleString()}</p>
              </Card>
            ))}
          </div>
        )}
      </Card>

      <Modal isOpen={action !== null} onClose={() => setAction(null)} title={action ? modalTitle[action] : ''}>
        <div className="space-y-4">
          <div className="grid gap-3 md:grid-cols-2">{modalFields()}</div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setAction(null)}>Cancel</Button>
            <Button onClick={() => void submit()} disabled={saving}>{saving ? 'Saving…' : 'Submit'}</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}