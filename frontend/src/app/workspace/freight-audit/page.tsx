'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Banknote,
  ClipboardCheck,
  Download,
  FileWarning,
  Plus,
  Receipt,
  RefreshCw,
  Scale,
  Truck,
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

type Tab =
  | 'overview'
  | 'rate_cards'
  | 'invoices'
  | 'findings'
  | 'payment_runs'
  | 'timeline';

type Action =
  | 'rate_card'
  | 'rate_card_edit'
  | 'invoice'
  | 'audit'
  | 'invoice_status'
  | 'resolve_finding'
  | 'payment_run'
  | 'post_run'
  | 'pay_run';

const MODES = ['ftl', 'ltl', 'parcel', 'ocean', 'air', 'rail'];
const INVOICE_STATUSES = ['approved', 'disputed', 'rejected'];
const FINDING_STATUSES = ['accepted', 'waived', 'resolved'];

const num = (value: unknown, fallback = 0) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const money = (value: unknown) =>
  num(value).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const tone = (status: string): any => {
  if (['approved', 'paid', 'active', 'resolved'].includes(status)) return 'default';
  if (['pending', 'audited', 'draft', 'posted'].includes(status)) return 'secondary';
  if (['disputed', 'medium', 'info'].includes(status)) return 'outline';
  if (['rejected', 'high', 'open', 'duplicate'].includes(status)) return 'destructive';
  return 'outline';
};

interface Form {
  [key: string]: string;
}

const emptyForm = (): Form => ({
  carrier: '',
  origin: '',
  destination: '',
  mode: 'ltl',
  base_rate: '0',
  per_kg_rate: '0',
  min_charge: '0',
  fuel_surcharge_pct: '0',
  currency: 'USD',
  effective_from: '',
  effective_to: '',
  status: 'active',
  invoice_number: '',
  shipment_ref: '',
  weight_kg: '0',
  billed_amount: '0',
  fuel_surcharge: '0',
  accessorials_total: '0',
  invoice_date: '',
  notes: '',
  tolerance_pct: '5',
  tolerance_abs: '0',
  finding_status: 'resolved',
  detail: '',
  invoice_ids: '',
});

export default function FreightAuditPage() {
  const [dashboard, setDashboard] = useState<any>(null);
  const [rateCards, setRateCards] = useState<any[]>([]);
  const [invoices, setInvoices] = useState<any[]>([]);
  const [findings, setFindings] = useState<any[]>([]);
  const [runs, setRuns] = useState<any[]>([]);
  const [events, setEvents] = useState<any[]>([]);
  const [selectedInvoice, setSelectedInvoice] = useState<any>(null);
  const [tab, setTab] = useState<Tab>('overview');
  const [loading, setLoading] = useState(true);
  const [action, setAction] = useState<Action | null>(null);
  const [targetId, setTargetId] = useState('');
  const [form, setForm] = useState<Form>(emptyForm());
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [d, rc, inv, fnd, run, evt] = await Promise.all([
        apiGet<any>('/private/freight-audit/dashboard'),
        apiGet<any[]>('/private/freight-audit/rate-cards'),
        apiGet<any>('/private/freight-audit/invoices?limit=200'),
        apiGet<any>('/private/freight-audit/findings?limit=200'),
        apiGet<any>('/private/freight-audit/payment-runs?limit=100'),
        apiGet<any>('/private/freight-audit/events?limit=100'),
      ]);
      setDashboard(d);
      setRateCards(rc || []);
      setInvoices(inv?.items || []);
      setFindings(fnd?.items || []);
      setRuns(run?.items || []);
      setEvents(evt?.items || []);
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Unable to load freight audit data'));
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
    if (next === 'audit' || next === 'invoice_status') {
      try {
        setSelectedInvoice(await apiGet<any>(`/private/freight-audit/invoices/${id}`));
      } catch (error) {
        toast.error(apiErrorMessage(error, 'Unable to load invoice'));
        setAction(null);
      }
    }
    if (next === 'rate_card_edit') {
      const card = rateCards.find((row) => row.id === id);
      if (card) {
        setForm({
          ...emptyForm(),
          carrier: card.carrier || '',
          origin: card.origin || '',
          destination: card.destination || '',
          mode: card.mode || 'ltl',
          base_rate: String(card.baseRate ?? 0),
          per_kg_rate: String(card.perKgRate ?? 0),
          min_charge: String(card.minCharge ?? 0),
          fuel_surcharge_pct: String(card.fuelSurchargePct ?? 0),
          currency: card.currency || 'USD',
          effective_from: card.effectiveFrom || '',
          effective_to: card.effectiveTo || '',
          status: card.status || 'active',
        });
      }
    }
  };

  const submit = async () => {
    if (!action) return;
    setSaving(true);
    try {
      switch (action) {
        case 'rate_card':
          await apiPost('/private/freight-audit/rate-cards', {
            carrier: form.carrier,
            origin: form.origin || undefined,
            destination: form.destination || undefined,
            mode: form.mode,
            base_rate: Number(form.base_rate),
            per_kg_rate: Number(form.per_kg_rate),
            min_charge: Number(form.min_charge),
            fuel_surcharge_pct: Number(form.fuel_surcharge_pct),
            currency: form.currency,
            effective_from: form.effective_from || undefined,
            effective_to: form.effective_to || undefined,
          });
          break;
        case 'rate_card_edit':
          await apiPatch(`/private/freight-audit/rate-cards/${targetId}`, {
            carrier: form.carrier,
            origin: form.origin || undefined,
            destination: form.destination || undefined,
            mode: form.mode,
            base_rate: Number(form.base_rate),
            per_kg_rate: Number(form.per_kg_rate),
            min_charge: Number(form.min_charge),
            fuel_surcharge_pct: Number(form.fuel_surcharge_pct),
            currency: form.currency,
            effective_from: form.effective_from || undefined,
            effective_to: form.effective_to || undefined,
            status: form.status,
          });
          break;
        case 'invoice':
          await apiPost('/private/freight-audit/invoices', {
            carrier: form.carrier,
            invoice_number: form.invoice_number,
            shipment_ref: form.shipment_ref || undefined,
            origin: form.origin || undefined,
            destination: form.destination || undefined,
            mode: form.mode,
            weight_kg: Number(form.weight_kg),
            billed_amount: Number(form.billed_amount),
            fuel_surcharge: Number(form.fuel_surcharge),
            accessorials_total: Number(form.accessorials_total),
            invoice_date: form.invoice_date || undefined,
            notes: form.notes || undefined,
          });
          break;
        case 'audit': {
          const result = await apiPost<any>(
            `/private/freight-audit/invoices/${targetId}/audit`,
            {
              tolerance_pct: Number(form.tolerance_pct),
              tolerance_abs: Number(form.tolerance_abs),
            },
          );
          toast.success(
            result?.within_tolerance
              ? `Invoice within tolerance — expected ${money(result?.expected_amount)}`
              : `Variance of ${money(result?.variance_amount)} (${result?.variance_pct}%) raised ${result?.findings?.length || 0} finding(s)`,
          );
          setAction(null);
          await load();
          return;
        }
        case 'invoice_status':
          await apiPost(`/private/freight-audit/invoices/${targetId}/status`, {
            status: form.finding_status,
            notes: form.detail || undefined,
          });
          break;
        case 'resolve_finding':
          await apiPost(`/private/freight-audit/findings/${targetId}/resolve`, {
            status: form.finding_status,
            detail: form.detail || undefined,
          });
          break;
        case 'payment_run': {
          const ids = form.invoice_ids
            .split(/[\s,]+/)
            .map((value) => value.trim())
            .filter(Boolean);
          if (!ids.length) {
            toast.error('Select at least one approved invoice');
            setSaving(false);
            return;
          }
          await apiPost('/private/freight-audit/payment-runs', { invoice_ids: ids });
          break;
        }
        case 'post_run':
          await apiPost(`/private/freight-audit/payment-runs/${targetId}/post`);
          break;
        case 'pay_run':
          await apiPost(`/private/freight-audit/payment-runs/${targetId}/pay`);
          break;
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

  const exportCsv = async () => {
    try {
      const result = await apiGet<any>('/private/freight-audit/invoices/export');
      const blob = new Blob([result?.content || ''], {
        type: result?.mime_type || 'text/csv',
      });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = result?.filename || 'freight-invoices.csv';
      anchor.click();
      URL.revokeObjectURL(url);
      toast.success('Invoice ledger exported');
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Unable to export invoice ledger'));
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
        <Select
          value={form[key]}
          onValueChange={(value) => setForm({ ...form, [key]: value })}
        >
          <option value="">— select —</option>
          {options.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </Select>
      ) : type === 'textarea' ? (
        <Textarea
          value={form[key]}
          onChange={(event) => setForm({ ...form, [key]: event.target.value })}
        />
      ) : (
        <Input
          type={type}
          value={form[key]}
          onChange={(event) => setForm({ ...form, [key]: event.target.value })}
        />
      )}
    </label>
  );

  const modalFields = (): React.ReactNode => {
    switch (action) {
      case 'rate_card':
      case 'rate_card_edit':
        return (
          <>
            {field('carrier', 'Carrier')}
            {field('mode', 'Mode', 'select', MODES)}
            {field('origin', 'Origin')}
            {field('destination', 'Destination')}
            {field('base_rate', 'Base rate', 'number')}
            {field('per_kg_rate', 'Rate per kg', 'number')}
            {field('min_charge', 'Minimum charge', 'number')}
            {field('fuel_surcharge_pct', 'Fuel surcharge %', 'number')}
            {field('currency', 'Currency')}
            {field('effective_from', 'Effective from (YYYY-MM-DD)')}
            {field('effective_to', 'Effective to (YYYY-MM-DD)')}
            {action === 'rate_card_edit' && field('status', 'Status', 'select', ['active', 'inactive'])}
          </>
        );
      case 'invoice':
        return (
          <>
            {field('carrier', 'Carrier')}
            {field('invoice_number', 'Invoice number')}
            {field('shipment_ref', 'Shipment reference')}
            {field('mode', 'Mode', 'select', MODES)}
            {field('origin', 'Origin')}
            {field('destination', 'Destination')}
            {field('weight_kg', 'Weight (kg)', 'number')}
            {field('billed_amount', 'Billed amount', 'number')}
            {field('fuel_surcharge', 'Fuel surcharge', 'number')}
            {field('accessorials_total', 'Accessorials total', 'number')}
            {field('invoice_date', 'Invoice date (YYYY-MM-DD)')}
            {field('notes', 'Notes', 'textarea')}
          </>
        );
      case 'audit':
        return (
          <>
            <div className="md:col-span-2 text-sm text-muted-foreground">
              {selectedInvoice?.carrier} · {selectedInvoice?.invoiceNumber} — billed{' '}
              {money(
                num(selectedInvoice?.billedAmount) + num(selectedInvoice?.fuelSurcharge),
              )}
            </div>
            {field('tolerance_pct', 'Tolerance %', 'number')}
            {field('tolerance_abs', 'Tolerance amount', 'number')}
          </>
        );
      case 'invoice_status':
        return (
          <>
            <div className="md:col-span-2 text-sm text-muted-foreground">
              {selectedInvoice?.carrier} · {selectedInvoice?.invoiceNumber}
            </div>
            {field('finding_status', 'Decision', 'select', INVOICE_STATUSES)}
            {field('detail', 'Notes', 'textarea')}
          </>
        );
      case 'resolve_finding':
        return (
          <>
            {field('finding_status', 'Resolution', 'select', FINDING_STATUSES)}
            {field('detail', 'Detail', 'textarea')}
          </>
        );
      case 'payment_run':
        return (
          <>
            <div className="md:col-span-2 text-sm text-muted-foreground">
              Approved invoices:{' '}
              {invoices.filter((row) => row.status === 'approved').length}
            </div>
            {field(
              'invoice_ids',
              'Invoice IDs (comma or space separated)',
              'textarea',
            )}
          </>
        );
      default:
        return null;
    }
  };

  const modalTitle: Record<Action, string> = {
    rate_card: 'New carrier rate card',
    rate_card_edit: 'Edit rate card',
    invoice: 'Submit a carrier invoice',
    audit: 'Audit invoice against rate card',
    invoice_status: 'Decide on invoice',
    resolve_finding: 'Resolve audit finding',
    payment_run: 'Build a payment run',
    post_run: 'Post payment run',
    pay_run: 'Mark payment run paid',
  };

  const tabs: { id: Tab; label: string; icon: React.ReactNode }[] = [
    { id: 'overview', label: 'Overview', icon: <Scale className="h-4 w-4" /> },
    { id: 'rate_cards', label: 'Rate Cards', icon: <ClipboardCheck className="h-4 w-4" /> },
    { id: 'invoices', label: 'Invoices', icon: <Receipt className="h-4 w-4" /> },
    { id: 'findings', label: 'Findings', icon: <FileWarning className="h-4 w-4" /> },
    { id: 'payment_runs', label: 'Payment Runs', icon: <Banknote className="h-4 w-4" /> },
    { id: 'timeline', label: 'Timeline', icon: <AlertTriangle className="h-4 w-4" /> },
  ];

  const table = (headers: string[], rows: React.ReactNode[]) => (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b text-muted-foreground">
            {headers.map((header) => (
              <th className="p-2 text-left font-medium" key={header}>
                {header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={headers.length}>
                <EmptyState
                  title="No records yet"
                  description="Create a record to get started."
                />
              </td>
            </tr>
          ) : (
            rows.map((row, index) => (
              <tr className="border-b last:border-0" key={index}>
                {row}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );

  if (loading) {
    return (
      <div className="p-6">
        <Toaster />
        <div className="flex items-center gap-2 text-muted-foreground">
          <Skeleton className="h-4 w-32" /> <Skeleton className="h-4 w-64" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 p-6">
      <Toaster />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Freight Audit</h1>
          <p className="text-sm text-muted-foreground">
            Expected freight cost derived from contracted rate cards, exception
            findings, approval decisions and consolidated carrier payment runs.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => void exportCsv()}>
            <Download className="mr-2 h-4 w-4" /> Export CSV
          </Button>
          <Button variant="outline" onClick={() => void load()}>
            <RefreshCw className="mr-2 h-4 w-4" /> Refresh
          </Button>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
        <Card className="p-4">
          <p className="text-xs text-muted-foreground">Invoices audited</p>
          <p className="text-xl font-semibold">{num(dashboard?.invoices?.audited_count)}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-muted-foreground">Awaiting audit</p>
          <p className="text-xl font-semibold">{num(dashboard?.invoices?.pending_count)}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-muted-foreground">Open findings</p>
          <p className="text-xl font-semibold text-destructive">
            {num(dashboard?.findings?.open)}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-muted-foreground">Recoverable</p>
          <p className="text-xl font-semibold">
            {money(dashboard?.findings?.recoverable_amount)}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-muted-foreground">Paid to date</p>
          <p className="text-xl font-semibold">
            {money(dashboard?.payment_runs?.paid_amount)}
          </p>
        </Card>
      </div>

      <div className="flex flex-wrap gap-2">
        {tabs.map((item) => (
          <Button
            key={item.id}
            size="sm"
            variant={tab === item.id ? 'default' : 'outline'}
            onClick={() => setTab(item.id)}
          >
            {item.icon}
            <span className="ml-2">{item.label}</span>
          </Button>
        ))}
      </div>

      <Card className="p-4">
        {tab === 'overview' && (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            <Card className="p-3">
              <p className="mb-2 text-xs text-muted-foreground">Invoice ledger</p>
              <ul className="space-y-1 text-sm">
                <li>Total: {num(dashboard?.invoices?.total)}</li>
                <li>Billed: {money(dashboard?.invoices?.total_billed)}</li>
                <li>Overbilled: {num(dashboard?.invoices?.overbilled_count)}</li>
                <li className="font-medium">
                  Recoverable: {money(dashboard?.invoices?.recoverable_amount)}
                </li>
              </ul>
            </Card>
            <Card className="p-3">
              <p className="mb-2 text-xs text-muted-foreground">Finding severity</p>
              <ul className="space-y-1 text-sm">
                {Object.entries(dashboard?.findings?.by_severity || {}).map(
                  ([key, value]) => (
                    <li key={key}>
                      {key}: {String(value)}
                    </li>
                  ),
                )}
                {!Object.keys(dashboard?.findings?.by_severity || {}).length && (
                  <li>No open findings</li>
                )}
              </ul>
            </Card>
            <Card className="p-3">
              <p className="mb-2 text-xs text-muted-foreground">Rate cards</p>
              <ul className="space-y-1 text-sm">
                <li>Total: {num(dashboard?.rate_cards?.total)}</li>
                <li>Active: {num(dashboard?.rate_cards?.active)}</li>
              </ul>
            </Card>
            <Card className="p-3">
              <p className="mb-2 text-xs text-muted-foreground">Duplicate billing</p>
              {num(dashboard?.duplicates?.groups) > 0 ? (
                <ul className="space-y-1 text-sm">
                  {(dashboard?.duplicates?.invoice_numbers || []).map(
                    (value: string, index: number) => (
                      <li key={index} className="text-destructive">
                        {value}
                      </li>
                    ),
                  )}
                </ul>
              ) : (
                <p className="text-sm">No duplicate invoices detected</p>
              )}
            </Card>
          </div>
        )}

        {tab === 'rate_cards' && (
          <div className="space-y-4">
            <div className="flex justify-end">
              <Button size="sm" onClick={() => void open('rate_card')}>
                <Plus className="mr-2 h-3 w-3" /> New rate card
              </Button>
            </div>
            {table(
              ['Carrier', 'Mode', 'Lane', 'Base', 'Per kg', 'Min', 'Fuel %', 'Effective', 'Status', 'Actions'],
              rateCards.map((row) => [
                <td className="p-2" key="carrier">
                  {row.carrier}
                </td>,
                <td className="p-2" key="mode">
                  {row.mode}
                </td>,
                <td className="p-2" key="lane">
                  {[row.origin, row.destination].filter(Boolean).join(' → ') || 'All lanes'}
                </td>,
                <td className="p-2" key="base">
                  {money(row.baseRate)}
                </td>,
                <td className="p-2" key="perkg">
                  {num(row.perKgRate)}
                </td>,
                <td className="p-2" key="min">
                  {money(row.minCharge)}
                </td>,
                <td className="p-2" key="fuel">
                  {num(row.fuelSurchargePct)}
                </td>,
                <td className="p-2" key="effective">
                  {row.effectiveFrom || '—'}
                </td>,
                <td className="p-2" key="status">
                  <Badge variant={tone(row.status)}>{row.status}</Badge>
                </td>,
                <td className="p-2" key="actions">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => void open('rate_card_edit', row.id)}
                  >
                    Edit
                  </Button>
                </td>,
              ]),
            )}
          </div>
        )}

        {tab === 'invoices' && (
          <div className="space-y-4">
            <div className="flex justify-end">
              <Button size="sm" onClick={() => void open('invoice')}>
                <Plus className="mr-2 h-3 w-3" /> Submit invoice
              </Button>
            </div>
            {table(
              ['Invoice', 'Carrier', 'Mode', 'Weight', 'Billed', 'Expected', 'Variance', 'Status', 'Actions'],
              invoices.map((row) => [
                <td className="p-2 font-mono" key="number">
                  {row.invoiceNumber}
                </td>,
                <td className="p-2" key="carrier">
                  {row.carrier}
                </td>,
                <td className="p-2" key="mode">
                  {row.mode}
                </td>,
                <td className="p-2" key="weight">
                  {num(row.weightKg)} kg
                </td>,
                <td className="p-2" key="billed">
                  {money(row.billedAmount)}
                </td>,
                <td className="p-2" key="expected">
                  {row.expectedAmount == null ? '—' : money(row.expectedAmount)}
                </td>,
                <td className="p-2" key="variance">
                  {row.varianceAmount == null ? (
                    '—'
                  ) : (
                    <span
                      className={
                        num(row.varianceAmount) > 0
                          ? 'font-medium text-destructive'
                          : 'text-muted-foreground'
                      }
                    >
                      {money(row.varianceAmount)}
                    </span>
                  )}
                </td>,
                <td className="p-2" key="status">
                  <Badge variant={tone(row.status)}>{row.status}</Badge>
                </td>,
                <td className="p-2" key="actions">
                  <div className="flex gap-1">
                    {!['approved', 'paid'].includes(row.status) && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => void open('audit', row.id)}
                      >
                        Audit
                      </Button>
                    )}
                    {['audited', 'disputed', 'pending'].includes(row.status) && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => void open('invoice_status', row.id)}
                      >
                        Decide
                      </Button>
                    )}
                  </div>
                </td>,
              ]),
            )}
          </div>
        )}

        {tab === 'findings' && (
          <div className="space-y-4">
            {table(
              ['Invoice', 'Type', 'Severity', 'Expected', 'Billed', 'Variance', 'Status', 'Actions'],
              findings.map((row) => [
                <td className="p-2 font-mono" key="invoice">
                  {invoices.find((inv) => inv.id === row.invoiceId)?.invoiceNumber ||
                    row.invoiceId?.slice(0, 8)}
                </td>,
                <td className="p-2" key="type">
                  {row.type}
                </td>,
                <td className="p-2" key="severity">
                  <Badge variant={tone(row.severity)}>{row.severity}</Badge>
                </td>,
                <td className="p-2" key="expected">
                  {money(row.expectedAmount)}
                </td>,
                <td className="p-2" key="billed">
                  {money(row.billedAmount)}
                </td>,
                <td className="p-2" key="variance">
                  {money(row.varianceAmount)}
                </td>,
                <td className="p-2" key="status">
                  <Badge variant={tone(row.status)}>{row.status}</Badge>
                </td>,
                <td className="p-2" key="actions">
                  {row.status === 'open' && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => void open('resolve_finding', row.id)}
                    >
                      Resolve
                    </Button>
                  )}
                </td>,
              ]),
            )}
          </div>
        )}

        {tab === 'payment_runs' && (
          <div className="space-y-4">
            <div className="flex justify-end">
              <Button size="sm" onClick={() => void open('payment_run')}>
                <Plus className="mr-2 h-3 w-3" /> New payment run
              </Button>
            </div>
            {table(
              ['Run', 'Invoices', 'Total', 'Posted', 'Status', 'Actions'],
              runs.map((row) => [
                <td className="p-2 font-mono" key="run">
                  {row.runNumber}
                </td>,
                <td className="p-2" key="count">
                  {num(row.invoiceCount)}
                </td>,
                <td className="p-2" key="total">
                  {money(row.totalAmount)}
                </td>,
                <td className="p-2" key="posted">
                  {row.postedOn || '—'}
                </td>,
                <td className="p-2" key="status">
                  <Badge variant={tone(row.status)}>{row.status}</Badge>
                </td>,
                <td className="p-2" key="actions">
                  <div className="flex gap-1">
                    {row.status === 'draft' && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => void open('post_run', row.id)}
                      >
                        Post
                      </Button>
                    )}
                    {row.status === 'posted' && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => void open('pay_run', row.id)}
                      >
                        Mark paid
                      </Button>
                    )}
                  </div>
                </td>,
              ]),
            )}
          </div>
        )}

        {tab === 'timeline' && (
          <div className="space-y-2">
            {events.length === 0 ? (
              <EmptyState
                title="No timeline events"
                description="Audit actions will appear here."
              />
            ) : (
              events.map((event) => (
                <Card
                  className="flex items-center justify-between p-3 text-sm"
                  key={event.id}
                >
                  <div>
                    <p className="font-medium">
                      {event.action} · {event.entityType}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {event.detail || '—'}
                    </p>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {new Date(event.createdAt).toLocaleString()}
                  </p>
                </Card>
              ))
            )}
          </div>
        )}
      </Card>

      <Modal
        isOpen={action !== null}
        onClose={() => setAction(null)}
        title={action ? modalTitle[action] : ''}
      >
        <div className="space-y-4">
          <div className="grid gap-3 md:grid-cols-2">{modalFields()}</div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setAction(null)}>
              Cancel
            </Button>
            <Button onClick={() => void submit()} disabled={saving}>
              {saving ? 'Saving…' : 'Submit'}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
