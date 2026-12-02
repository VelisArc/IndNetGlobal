'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  BadgeDollarSign,
  Briefcase,
  CalendarClock,
  FileText,
  History,
  Plus,
  RefreshCw,
  Scale,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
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

type Tab = 'overview' | 'assets' | 'fees' | 'agreements' | 'documents' | 'timeline';

type Action =
  | 'asset'
  | 'asset_status'
  | 'fee'
  | 'pay_fee'
  | 'agreement'
  | 'document'
  | 'royalty'
  | 'terminate';

const ASSET_TYPES = ['patent', 'trademark', 'copyright', 'trade_secret', 'design'];
const ASSET_STATUSES = [
  'draft',
  'pending',
  'granted',
  'active',
  'expired',
  'abandoned',
  'rejected',
];
const FILING_TYPES = [
  'provisional',
  'non_provisional',
  'pct',
  'national_phase',
  'divisional',
  'continuation',
];
const DOCUMENT_TYPES = [
  'specification',
  'claims',
  'drawings',
  'office_action',
  'response',
  'certificate',
  'assignment',
  'license',
];

const num = (value: unknown, fallback = 0) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const money = (value: unknown) =>
  num(value).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const tone = (status: string): any => {
  if (['active', 'granted', 'paid'].includes(status)) return 'default';
  if (['due', 'pending', 'draft'].includes(status)) return 'secondary';
  if (['expiring', 'grace'].includes(status)) return 'outline';
  if (['lapsed', 'expired', 'rejected', 'abandoned', 'terminated'].includes(status)) {
    return 'destructive';
  }
  return 'outline';
};

interface Form {
  [key: string]: string;
}

const emptyForm = (): Form => ({
  docket_number: '',
  type: 'patent',
  title: '',
  country: '',
  jurisdiction: '',
  application_number: '',
  filing_type: 'provisional',
  filing_date: '',
  priority_date: '',
  publication_number: '',
  publication_date: '',
  grant_number: '',
  grant_date: '',
  expiry_date: '',
  status: 'draft',
  inventors: '',
  assignee: '',
  attorney: '',
  attorney_docket: '',
  description: '',
  notes: '',
  asset_id: '',
  fee_number: '1',
  due_date: '',
  amount: '0',
  currency: 'USD',
  grace_period_days: '60',
  paid_amount: '',
  paid_at: '',
  counterparty: '',
  agreement_number: '',
  effective_date: '',
  expiration_date: '',
  territory: '',
  field_of_use: '',
  royalty_rate: '0',
  royalty_basis: '',
  minimum_annual_royalty: '0',
  revenue: '0',
  rate_percent: '',
  document_type: 'specification',
  file_path: '',
  document_date: '',
  page_count: '',
  reason: '',
});

export default function IPPortfolioPage() {
  const [dashboard, setDashboard] = useState<any>(null);
  const [assets, setAssets] = useState<any[]>([]);
  const [fees, setFees] = useState<any[]>([]);
  const [agreements, setAgreements] = useState<any[]>([]);
  const [documents, setDocuments] = useState<any[]>([]);
  const [events, setEvents] = useState<any[]>([]);
  const [expiring, setExpiring] = useState<any[]>([]);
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
      const [d, a, f, ag, doc, e, ex] = await Promise.all([
        apiGet<any>('/private/ip-portfolio/dashboard'),
        apiGet<any>('/private/ip-portfolio/assets?limit=200'),
        apiGet<any>('/private/ip-portfolio/fees?limit=200'),
        apiGet<any[]>('/private/ip-portfolio/agreements'),
        apiGet<any[]>('/private/ip-portfolio/documents'),
        apiGet<any>('/private/ip-portfolio/events?limit=100'),
        apiGet<any[]>('/private/ip-portfolio/expiring?noticeDays=365'),
      ]);
      setDashboard(d);
      setAssets(a?.items || []);
      setFees(f?.items || []);
      setAgreements(ag || []);
      setDocuments(doc || []);
      setEvents(e?.items || []);
      setExpiring(ex || []);
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Unable to load IP portfolio data'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const assetTitle = (id: string) =>
    assets.find((asset) => asset.id === id)?.title || id?.slice(0, 8) || '—';

  const open = async (next: Action, id = '') => {
    setAction(next);
    setTargetId(id);
    setForm(emptyForm());
    setSaving(false);
    if (next === 'agreement' || next === 'fee' || next === 'document' || next === 'royalty') {
      // Pre-fill the asset reference so the operator does not have to hunt for it.
      setForm((current) => ({ ...current, asset_id: id || current.asset_id }));
    }
    if (next === 'royalty') {
      try {
        const agreement = await apiGet<any>(`/private/ip-portfolio/agreements/${id}`);
        setSelected(agreement);
        setForm((current) => ({
          ...current,
          rate_percent: String(agreement?.royaltyRate ?? ''),
          royalty_basis: agreement?.royaltyBasis || '',
          minimum_annual_royalty: String(agreement?.minimumAnnualRoyalty ?? '0'),
        }));
      } catch (error) {
        toast.error(apiErrorMessage(error, 'Unable to load agreement'));
        setAction(null);
      }
    }
  };

  const submit = async () => {
    if (!action) return;
    setSaving(true);
    try {
      switch (action) {
        case 'asset':
          await apiPost('/private/ip-portfolio/assets', {
            docket_number: form.docket_number || undefined,
            type: form.type,
            title: form.title,
            country: form.country || undefined,
            jurisdiction: form.jurisdiction || undefined,
            application_number: form.application_number || undefined,
            filing_type: form.filing_type || undefined,
            filing_date: form.filing_date || undefined,
            priority_date: form.priority_date || undefined,
            publication_number: form.publication_number || undefined,
            publication_date: form.publication_date || undefined,
            grant_number: form.grant_number || undefined,
            grant_date: form.grant_date || undefined,
            expiry_date: form.expiry_date || undefined,
            status: form.status,
            inventors: form.inventors || undefined,
            assignee: form.assignee || undefined,
            attorney: form.attorney || undefined,
            attorney_docket: form.attorney_docket || undefined,
            description: form.description || undefined,
            notes: form.notes || undefined,
          });
          break;
        case 'asset_status':
          await apiPost(`/private/ip-portfolio/assets/${targetId}/status`, {
            status: form.status,
            notes: form.notes || undefined,
          });
          break;
        case 'fee':
          await apiPost('/private/ip-portfolio/fees', {
            asset_id: form.asset_id,
            fee_number: Number(form.fee_number),
            due_date: form.due_date,
            amount: Number(form.amount),
            currency: form.currency,
            grace_period_days: Number(form.grace_period_days),
            notes: form.notes || undefined,
          });
          break;
        case 'pay_fee':
          await apiPost(`/private/ip-portfolio/fees/${targetId}/pay`, {
            paid_amount: form.paid_amount ? Number(form.paid_amount) : undefined,
            paid_at: form.paid_at || undefined,
            notes: form.notes || undefined,
          });
          break;
        case 'agreement':
          await apiPost('/private/ip-portfolio/agreements', {
            asset_id: form.asset_id,
            type: form.type === 'assignment' ? 'assignment' : 'license',
            counterparty: form.counterparty,
            agreement_number: form.agreement_number || undefined,
            effective_date: form.effective_date || undefined,
            expiration_date: form.expiration_date || undefined,
            territory: form.territory || undefined,
            field_of_use: form.field_of_use || undefined,
            royalty_rate: Number(form.royalty_rate),
            royalty_basis: form.royalty_basis || undefined,
            minimum_annual_royalty: Number(form.minimum_annual_royalty),
            notes: form.notes || undefined,
          });
          break;
        case 'terminate':
          await apiPost(
            `/private/ip-portfolio/agreements/${targetId}/terminate`,
            { reason: form.reason },
          );
          break;
        case 'document':
          await apiPost('/private/ip-portfolio/documents', {
            asset_id: form.asset_id,
            type: form.document_type,
            title: form.title,
            file_path: form.file_path || undefined,
            document_date: form.document_date || undefined,
            page_count: form.page_count ? Number(form.page_count) : undefined,
            notes: form.notes || undefined,
          });
          break;
        case 'royalty': {
          const result = await apiPost<any>(
            `/private/ip-portfolio/agreements/${targetId}/royalty`,
            {
              revenue: Number(form.revenue),
              rate_percent: form.rate_percent ? Number(form.rate_percent) : undefined,
              basis: form.royalty_basis || undefined,
              minimum_annual: Number(form.minimum_annual_royalty) || undefined,
            },
          );
          toast.success(
            `Royalty due ${money(result?.royalty)}${
              result?.minimum_applied ? ' (minimum annual applied)' : ''
            }`,
          );
          setAction(null);
          await load();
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

  const assetPicker = (
    <label className="flex flex-col gap-1 text-sm md:col-span-2">
      <span className="text-muted-foreground">Asset</span>
      <Select
        value={form.asset_id}
        onValueChange={(value) => setForm({ ...form, asset_id: value })}
      >
        <option value="">— select an asset —</option>
        {assets.map((asset) => (
          <option key={asset.id} value={asset.id}>
            {asset.docketNumber} · {asset.title}
          </option>
        ))}
      </Select>
    </label>
  );

  const modalFields = (): React.ReactNode => {
    switch (action) {
      case 'asset':
        return (
          <>
            {field('title', 'Title')}
            {field('docket_number', 'Docket number (auto if blank)')}
            {field('type', 'Type', 'select', ASSET_TYPES)}
            {field('status', 'Status', 'select', ASSET_STATUSES)}
            {field('country', 'Country')}
            {field('jurisdiction', 'Jurisdiction')}
            {field('application_number', 'Application number')}
            {field('filing_type', 'Filing type', 'select', FILING_TYPES)}
            {field('filing_date', 'Filing date (YYYY-MM-DD)')}
            {field('priority_date', 'Priority date (YYYY-MM-DD)')}
            {field('publication_number', 'Publication number')}
            {field('publication_date', 'Publication date (YYYY-MM-DD)')}
            {field('grant_number', 'Grant number')}
            {field('grant_date', 'Grant date (YYYY-MM-DD)')}
            {field('expiry_date', 'Expiry date (YYYY-MM-DD)')}
            {field('inventors', 'Inventors')}
            {field('assignee', 'Assignee')}
            {field('attorney', 'Attorney')}
            {field('attorney_docket', 'Attorney docket')}
            {field('description', 'Description', 'textarea')}
            {field('notes', 'Notes', 'textarea')}
          </>
        );
      case 'asset_status':
        return (
          <>
            {field('status', 'New status', 'select', ASSET_STATUSES)}
            {field('notes', 'Notes', 'textarea')}
          </>
        );
      case 'fee':
        return (
          <>
            {assetPicker}
            {field('fee_number', 'Fee number', 'number')}
            {field('due_date', 'Due date (YYYY-MM-DD)')}
            {field('amount', 'Amount', 'number')}
            {field('currency', 'Currency')}
            {field('grace_period_days', 'Grace period (days)', 'number')}
            {field('notes', 'Notes', 'textarea')}
          </>
        );
      case 'pay_fee':
        return (
          <>
            {field('paid_amount', 'Paid amount', 'number')}
            {field('paid_at', 'Paid at (ISO date)')}
            {field('notes', 'Notes', 'textarea')}
          </>
        );
      case 'agreement':
        return (
          <>
            {assetPicker}
            {field('counterparty', 'Counterparty')}
            {field('type', 'Type', 'select', ['license', 'assignment'])}
            {field('agreement_number', 'Agreement number')}
            {field('effective_date', 'Effective date (YYYY-MM-DD)')}
            {field('expiration_date', 'Expiration date (YYYY-MM-DD)')}
            {field('territory', 'Territory')}
            {field('field_of_use', 'Field of use')}
            {field('royalty_rate', 'Royalty rate (%)', 'number')}
            {field('royalty_basis', 'Royalty basis')}
            {field('minimum_annual_royalty', 'Minimum annual royalty', 'number')}
            {field('notes', 'Notes', 'textarea')}
          </>
        );
      case 'terminate':
        return field('reason', 'Termination reason', 'textarea');
      case 'document':
        return (
          <>
            {assetPicker}
            {field('title', 'Document title')}
            {field('document_type', 'Document type', 'select', DOCUMENT_TYPES)}
            {field('file_path', 'File path')}
            {field('document_date', 'Document date (YYYY-MM-DD)')}
            {field('page_count', 'Page count', 'number')}
            {field('notes', 'Notes', 'textarea')}
          </>
        );
      case 'royalty':
        return (
          <>
            {field('revenue', 'Revenue', 'number')}
            {field('rate_percent', 'Rate % (defaults to agreement)', 'number')}
            {field('royalty_basis', 'Basis')}
            {field('minimum_annual_royalty', 'Minimum annual', 'number')}
          </>
        );
      default:
        return null;
    }
  };

  const modalTitle: Record<Action, string> = {
    asset: 'Docket a new IP asset',
    asset_status: 'Change asset status',
    fee: 'Schedule a maintenance fee',
    pay_fee: 'Record a maintenance fee payment',
    agreement: 'Record a licence or assignment',
    terminate: 'Terminate agreement',
    document: 'Attach a document',
    royalty: 'Calculate royalty obligation',
  };

  const tabs: { id: Tab; label: string; icon: React.ReactNode }[] = [
    { id: 'overview', label: 'Overview', icon: <Sparkles className="h-4 w-4" /> },
    { id: 'assets', label: 'Assets', icon: <Briefcase className="h-4 w-4" /> },
    { id: 'fees', label: 'Maintenance Fees', icon: <CalendarClock className="h-4 w-4" /> },
    { id: 'agreements', label: 'Agreements', icon: <Scale className="h-4 w-4" /> },
    { id: 'documents', label: 'Documents', icon: <FileText className="h-4 w-4" /> },
    { id: 'timeline', label: 'Timeline', icon: <History className="h-4 w-4" /> },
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
          <h1 className="text-2xl font-semibold">IP Portfolio</h1>
          <p className="text-sm text-muted-foreground">
            Docketed patents, trademarks and copyrights with maintenance fee
            schedules, licence economics and a full audit timeline.
          </p>
        </div>
        <Button variant="outline" onClick={() => void load()}>
          <RefreshCw className="mr-2 h-4 w-4" /> Refresh
        </Button>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
        <Card className="p-4">
          <p className="text-xs text-muted-foreground">Docketed assets</p>
          <p className="text-xl font-semibold">{num(dashboard?.assets?.total)}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-muted-foreground">Expiring within a year</p>
          <p className="text-xl font-semibold">{num(dashboard?.assets?.expiring)}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-muted-foreground">Fees outstanding</p>
          <p className="text-xl font-semibold">{num(dashboard?.fees?.due) + num(dashboard?.fees?.grace)}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-muted-foreground">Lapsed fees</p>
          <p className="text-xl font-semibold text-destructive">
            {num(dashboard?.fees?.lapsed)}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-muted-foreground">Active agreements</p>
          <p className="text-xl font-semibold">{num(dashboard?.agreements?.active)}</p>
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
              <p className="mb-2 text-xs text-muted-foreground">Portfolio mix</p>
              <ul className="space-y-1 text-sm">
                {Object.entries(dashboard?.assets?.by_type || {}).map(([key, value]) => (
                  <li key={key}>
                    {key}: {String(value)}
                  </li>
                ))}
                {!Object.keys(dashboard?.assets?.by_type || {}).length && (
                  <li>No assets docketed</li>
                )}
              </ul>
            </Card>
            <Card className="p-3">
              <p className="mb-2 text-xs text-muted-foreground">Lifecycle status</p>
              <ul className="space-y-1 text-sm">
                {Object.entries(dashboard?.assets?.by_status || {}).map(([key, value]) => (
                  <li key={key}>
                    {key}: {String(value)}
                  </li>
                ))}
                {!Object.keys(dashboard?.assets?.by_status || {}).length && (
                  <li>No status breakdown</li>
                )}
              </ul>
            </Card>
            <Card className="p-3">
              <p className="mb-2 text-xs text-muted-foreground">Fee exposure</p>
              <ul className="space-y-1 text-sm">
                <li>Due: {num(dashboard?.fees?.due)}</li>
                <li>Grace: {num(dashboard?.fees?.grace)}</li>
                <li>Paid: {num(dashboard?.fees?.paid)}</li>
                <li>Lapsed: {num(dashboard?.fees?.lapsed)}</li>
                <li className="font-medium">
                  Outstanding: {money(dashboard?.fees?.outstanding_amount)}
                </li>
              </ul>
            </Card>
            <Card className="p-3">
              <p className="mb-2 text-xs text-muted-foreground">Royalty commitments</p>
              <ul className="space-y-1 text-sm">
                <li>Active agreements: {num(dashboard?.agreements?.active)}</li>
                <li className="font-medium">
                  Minimum annual: {money(dashboard?.agreements?.committed_minimum_royalty)}
                </li>
                <li>Documents on file: {num(dashboard?.documents)}</li>
              </ul>
            </Card>
          </div>
        )}

        {tab === 'assets' && (
          <div className="space-y-4">
            <div className="flex flex-wrap justify-end gap-2">
              <Button size="sm" variant="outline" onClick={() => void open('fee')}>
                <CalendarClock className="mr-2 h-3 w-3" /> Schedule fee
              </Button>
              <Button size="sm" variant="outline" onClick={() => void open('document')}>
                <FileText className="mr-2 h-3 w-3" /> Attach document
              </Button>
              <Button size="sm" variant="outline" onClick={() => void open('agreement')}>
                <Scale className="mr-2 h-3 w-3" /> Add agreement
              </Button>
              <Button size="sm" onClick={() => void open('asset')}>
                <Plus className="mr-2 h-3 w-3" /> Docket asset
              </Button>
            </div>
            {table(
              ['Docket', 'Title', 'Type', 'Application', 'Filed', 'Expires', 'Band', 'Status', 'Actions'],
              assets.map((row) => [
                <td className="p-2 font-mono" key="docket">
                  {row.docketNumber}
                </td>,
                <td className="p-2" key="title">
                  {row.title}
                </td>,
                <td className="p-2" key="type">
                  {row.type}
                </td>,
                <td className="p-2 font-mono" key="app">
                  {row.applicationNumber || '—'}
                </td>,
                <td className="p-2" key="filed">
                  {row.filingDate || '—'}
                </td>,
                <td className="p-2" key="expires">
                  {row.expiryDate || '—'}
                </td>,
                <td className="p-2" key="band">
                  <Badge variant={tone(row.expiry_band)}>{row.expiry_band}</Badge>
                </td>,
                <td className="p-2" key="status">
                  <Badge variant={tone(row.status)}>{row.status}</Badge>
                </td>,
                <td className="p-2" key="actions">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => void open('asset_status', row.id)}
                  >
                    Status
                  </Button>
                </td>,
              ]),
            )}
          </div>
        )}

        {tab === 'fees' && (
          <div className="space-y-4">
            <div className="flex justify-end">
              <Button size="sm" onClick={() => void open('fee')}>
                <Plus className="mr-2 h-3 w-3" /> Schedule fee
              </Button>
            </div>
            {table(
              ['Asset', 'Fee #', 'Due', 'Amount', 'Grace', 'Status', 'Computed', 'Actions'],
              fees.map((row) => [
                <td className="p-2" key="asset">
                  {assetTitle(row.assetId)}
                </td>,
                <td className="p-2" key="number">
                  {row.feeNumber}
                </td>,
                <td className="p-2" key="due">
                  {row.dueDate}
                </td>,
                <td className="p-2" key="amount">
                  {money(row.amount)} {row.currency}
                </td>,
                <td className="p-2" key="grace">
                  {row.gracePeriodDays}d
                </td>,
                <td className="p-2" key="status">
                  <Badge variant={tone(row.status)}>{row.status}</Badge>
                </td>,
                <td className="p-2" key="computed">
                  <Badge variant={tone(row.computed_status)}>{row.computed_status}</Badge>
                </td>,
                <td className="p-2" key="actions">
                  {row.status !== 'paid' && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => void open('pay_fee', row.id)}
                    >
                      Pay
                    </Button>
                  )}
                </td>,
              ]),
            )}
          </div>
        )}

        {tab === 'agreements' && (
          <div className="space-y-4">
            <div className="flex justify-end">
              <Button size="sm" onClick={() => void open('agreement')}>
                <Plus className="mr-2 h-3 w-3" /> Add agreement
              </Button>
            </div>
            {table(
              ['Asset', 'Counterparty', 'Type', 'Effective', 'Expires', 'Rate %', 'Min annual', 'Status', 'Actions'],
              agreements.map((row) => [
                <td className="p-2" key="asset">
                  {assetTitle(row.assetId)}
                </td>,
                <td className="p-2" key="counterparty">
                  {row.counterparty}
                </td>,
                <td className="p-2" key="type">
                  {row.type}
                </td>,
                <td className="p-2" key="effective">
                  {row.effectiveDate || '—'}
                </td>,
                <td className="p-2" key="expires">
                  {row.expirationDate || '—'}
                </td>,
                <td className="p-2" key="rate">
                  {row.royaltyRate ?? '—'}
                </td>,
                <td className="p-2" key="minimum">
                  {money(row.minimumAnnualRoyalty)}
                </td>,
                <td className="p-2" key="status">
                  <Badge variant={tone(row.status)}>{row.status}</Badge>
                </td>,
                <td className="p-2" key="actions">
                  <div className="flex gap-1">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => void open('royalty', row.id)}
                    >
                      <BadgeDollarSign className="mr-1 h-3 w-3" /> Royalty
                    </Button>
                    {row.status === 'active' && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => void open('terminate', row.id)}
                      >
                        Terminate
                      </Button>
                    )}
                  </div>
                </td>,
              ]),
            )}
          </div>
        )}

        {tab === 'documents' && (
          <div className="space-y-4">
            <div className="flex justify-end">
              <Button size="sm" onClick={() => void open('document')}>
                <Plus className="mr-2 h-3 w-3" /> Attach document
              </Button>
            </div>
            {table(
              ['Asset', 'Title', 'Type', 'Date', 'Pages', 'File'],
              documents.map((row) => [
                <td className="p-2" key="asset">
                  {assetTitle(row.assetId)}
                </td>,
                <td className="p-2" key="title">
                  {row.title}
                </td>,
                <td className="p-2" key="type">
                  {row.type}
                </td>,
                <td className="p-2" key="date">
                  {row.documentDate || '—'}
                </td>,
                <td className="p-2" key="pages">
                  {row.pageCount ?? '—'}
                </td>,
                <td className="p-2 font-mono text-xs" key="file">
                  {row.filePath || '—'}
                </td>,
              ]),
            )}
          </div>
        )}

        {tab === 'timeline' && (
          <div className="space-y-2">
            {expiring.length > 0 && (
              <Card className="p-3">
                <p className="mb-2 text-xs text-muted-foreground">
                  Expiry watchlist — {expiring.length} asset(s) inside 365 days
                </p>
                <ul className="space-y-1 text-sm">
                  {expiring.slice(0, 8).map((asset: any) => (
                    <li key={asset.id}>
                      <ShieldCheck className="mr-1 inline h-3 w-3" />
                      {asset.docketNumber} · {asset.title} — expires {asset.expiryDate} (
                      {asset.expiry_band})
                    </li>
                  ))}
                </ul>
              </Card>
            )}
            {events.length === 0 ? (
              <EmptyState
                title="No timeline events"
                description="Portfolio actions will appear here."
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
