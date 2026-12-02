'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Banknote,
  Briefcase,
  ClipboardList,
  FileText,
  Plus,
  RefreshCw,
  Send,
  TrendingUp,
} from 'lucide-react';
import { apiGet, apiPost, apiDelete, apiErrorMessage } from '@/lib/api';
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

type Tab = 'overview' | 'mandates' | 'banks' | 'runs' | 'payments' | 'files' | 'events';
type Action =
  | 'mandate'
  | 'bank'
  | 'run'
  | 'payment'
  | 'file'
  | 'submit-run'
  | 'approve-run'
  | 'release-run'
  | 'execute-run'
  | 'confirm-payment'
  | 'reject-payment'
  | 'transmit-file'
  | 'ack-file'
  | 'detail-run'
  | 'detail-payment';

const FREQUENCIES = ['monthly', 'quarterly', 'annual', 'on_demand'];
const PURPOSES = ['invoice', 'salary', 'vendor', 'utility', 'tax', 'loan', 'dividend', 'other'];
const PROTOCOLS = ['EBICS', 'SWIFT', 'H2H', 'API', 'MANUAL'];
const today = () => new Date().toISOString().slice(0, 10);

const num = (value: unknown, fallback = 0) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const money = (value: unknown, currency = 'INR') =>
  `${currency} ${num(value).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

const tone = (status: string): any => {
  if (['approved', 'released', 'executed', 'completed', 'confirmed', 'posted', 'acknowledged'].includes(status)) return 'default';
  if (['draft', 'scheduled', 'submitted_for_approval', 'generated', 'transmitted'].includes(status)) return 'secondary';
  if (['rejected', 'failed'].includes(status)) return 'destructive';
  return 'outline';
};

interface Form {
  [key: string]: string;
}

const emptyForm = (): Form => ({
  mandate_code: '',
  beneficiary_name: '',
  beneficiary_account: '',
  beneficiary_bank: '',
  beneficiary_bic_swift: '',
  beneficiary_iban: '',
  currency: 'INR',
  amount: '0',
  payment_frequency: 'on_demand',
  purpose: 'vendor',
  reference_template: '',
  notes: '',

  bank_code: '',
  bank_name: '',
  bic_swift: '',
  our_iban: '',
  protocol: 'MANUAL',
  endpoint_url: '',
  credentials_ref: '',

  run_currency: 'INR',
  bank_profile_id: '',
  run_notes: '',

  payment_beneficiary_name: '',
  payment_beneficiary_account: '',
  payment_beneficiary_bank: '',
  payment_beneficiary_bic_swift: '',
  payment_beneficiary_iban: '',
  payment_amount: '0',
  payment_currency: 'INR',
  payment_purpose: 'vendor',
  payment_reference: '',
  payment_end_to_end_id: '',
  payment_mandated_execution_date: today(),
  payment_bank_profile_id: '',
  payment_notes: '',

  confirmation_reference: '',
  rejection_reason: '',
  file_name: '',
  transmit_notes: '',
  cancel_reason: '',
});

export default function TreasuryPaymentFactoryPage() {
  const [dashboard, setDashboard] = useState<any>(null);
  const [mandates, setMandates] = useState<any[]>([]);
  const [banks, setBanks] = useState<any[]>([]);
  const [runs, setRuns] = useState<any[]>([]);
  const [payments, setPayments] = useState<any[]>([]);
  const [files, setFiles] = useState<any[]>([]);
  const [events, setEvents] = useState<any[]>([]);
  const [tab, setTab] = useState<Tab>('overview');
  const [loading, setLoading] = useState(true);
  const [action, setAction] = useState<Action | null>(null);
  const [targetId, setTargetId] = useState('');
  const [form, setForm] = useState<Form>(emptyForm());
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [d, m, b, r, p, f, e] = await Promise.all([
        apiGet<any>('/private/treasury-payment-factory/dashboard'),
        apiGet<any>('/private/treasury-payment-factory/mandates?limit=50'),
        apiGet<any>('/private/treasury-payment-factory/bank-profiles?limit=50'),
        apiGet<any>('/private/treasury-payment-factory/runs?limit=50'),
        apiGet<any>('/private/treasury-payment-factory/payments?limit=100'),
        apiGet<any>('/private/treasury-payment-factory/files?limit=50'),
        apiGet<any[]>('/private/treasury-payment-factory/events'),
      ]);
      setDashboard(d);
      setMandates(m?.items || []);
      setBanks(b?.items || []);
      setRuns(r?.items || []);
      setPayments(p?.items || []);
      setFiles(f?.items || []);
      setEvents(e || []);
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Unable to load treasury data'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const open = (next: Action, id = '') => {
    setAction(next);
    setTargetId(id);
    setForm(emptyForm());
    setSaving(false);
    if (next === 'detail-run' || next === 'detail-payment') {
      // load detail handled inline in modal
    }
  };

  const submit = async () => {
    if (!action) return;
    setSaving(true);
    try {
      switch (action) {
        case 'mandate': {
          await apiPost('/private/treasury-payment-factory/mandates', {
            mandate_code: form.mandate_code,
            beneficiary_name: form.beneficiary_name,
            beneficiary_account: form.beneficiary_account || undefined,
            beneficiary_bank: form.beneficiary_bank || undefined,
            beneficiary_bic_swift: form.beneficiary_bic_swift || undefined,
            beneficiary_iban: form.beneficiary_iban || undefined,
            currency: form.currency,
            amount: Number(form.amount) || undefined,
            payment_frequency: form.payment_frequency,
            purpose: form.purpose,
            reference_template: form.reference_template || undefined,
            notes: form.notes || undefined,
          });
          break;
        }
        case 'bank': {
          await apiPost('/private/treasury-payment-factory/bank-profiles', {
            bank_code: form.bank_code,
            bank_name: form.bank_name,
            bic_swift: form.bic_swift || undefined,
            our_iban: form.our_iban || undefined,
            protocol: form.protocol,
            endpoint_url: form.endpoint_url || undefined,
            credentials_ref: form.credentials_ref || undefined,
            notes: form.notes || undefined,
          });
          break;
        }
        case 'run': {
          await apiPost('/private/treasury-payment-factory/runs', {
            currency: form.run_currency,
            bank_profile_id: form.bank_profile_id || undefined,
            notes: form.run_notes || undefined,
          });
          break;
        }
        case 'payment': {
          await apiPost(`/private/treasury-payment-factory/runs/${targetId}/payments`, {
            beneficiary_name: form.payment_beneficiary_name,
            beneficiary_account: form.payment_beneficiary_account || undefined,
            beneficiary_bank: form.payment_beneficiary_bank || undefined,
            beneficiary_bic_swift: form.payment_beneficiary_bic_swift || undefined,
            beneficiary_iban: form.payment_beneficiary_iban || undefined,
            amount: Number(form.payment_amount),
            currency: form.payment_currency,
            purpose: form.payment_purpose,
            payment_reference: form.payment_reference || undefined,
            end_to_end_id: form.payment_end_to_end_id || undefined,
            mandated_execution_date: form.payment_mandated_execution_date || undefined,
            bank_profile_id: form.payment_bank_profile_id || undefined,
            notes: form.payment_notes || undefined,
          });
          break;
        }
        case 'submit-run': {
          await apiPost(`/private/treasury-payment-factory/runs/${targetId}/submit-for-approval`, {});
          break;
        }
        case 'approve-run': {
          await apiPost(`/private/treasury-payment-factory/runs/${targetId}/approve`, {});
          break;
        }
        case 'release-run': {
          await apiPost(`/private/treasury-payment-factory/runs/${targetId}/release`, {});
          break;
        }
        case 'execute-run': {
          await apiPost(`/private/treasury-payment-factory/runs/${targetId}/execute`, {});
          break;
        }
        case 'confirm-payment': {
          await apiPost(`/private/treasury-payment-factory/payments/${targetId}/confirm`, {
            confirmation_reference: form.confirmation_reference,
          });
          break;
        }
        case 'reject-payment': {
          await apiPost(`/private/treasury-payment-factory/payments/${targetId}/reject`, {
            rejection_reason: form.rejection_reason,
          });
          break;
        }
        case 'file': {
          await apiPost(`/private/treasury-payment-factory/runs/${targetId}/files`, {
            file_name: form.file_name || undefined,
          });
          break;
        }
        case 'transmit-file': {
          await apiPost(`/private/treasury-payment-factory/files/${targetId}/transmit`, {});
          break;
        }
        case 'ack-file': {
          await apiPost(`/private/treasury-payment-factory/files/${targetId}/acknowledge`, {
            acknowledgement_reference: form.confirmation_reference,
          });
          break;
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
    type: 'text' | 'number' | 'select' | 'textarea' | 'date' = 'text',
    options: string[] = [],
  ) => (
    <label className="flex flex-col gap-1 text-sm" key={key}>
      <span className="text-muted-foreground">{label}</span>
      {type === 'select' ? (
        <Select value={form[key]} onValueChange={(value) => setForm({ ...form, [key]: value })}>
          <option value="">— select —</option>
          {options.map((option) => (
            <option key={option} value={option}>{option}</option>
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

  const mandateName = (id: string) =>
    mandates.find((m) => m.id === id)?.mandateCode || id?.slice(0, 8) || '—';
  const bankName = (id: string) =>
    banks.find((b) => b.id === id)?.bankCode || id?.slice(0, 8) || '—';
  const runName = (id: string) =>
    runs.find((r) => r.id === id)?.runNumber || id?.slice(0, 8) || '—';

  const modalFields = (): React.ReactNode => {
    switch (action) {
      case 'mandate':
        return (
          <>
            {field('mandate_code', 'Mandate code')}
            {field('beneficiary_name', 'Beneficiary name')}
            {field('beneficiary_account', 'Beneficiary account')}
            {field('beneficiary_bank', 'Beneficiary bank')}
            {field('beneficiary_bic_swift', 'BIC / SWIFT')}
            {field('beneficiary_iban', 'IBAN')}
            {field('currency', 'Currency', 'text')}
            {field('amount', 'Amount (optional)', 'number')}
            {field('payment_frequency', 'Frequency', 'select', FREQUENCIES)}
            {field('purpose', 'Purpose', 'select', PURPOSES)}
            {field('reference_template', 'Reference template')}
            {field('notes', 'Notes', 'textarea')}
          </>
        );
      case 'bank':
        return (
          <>
            {field('bank_code', 'Bank code')}
            {field('bank_name', 'Bank name')}
            {field('bic_swift', 'BIC / SWIFT')}
            {field('our_iban', 'Our IBAN')}
            {field('protocol', 'Protocol', 'select', PROTOCOLS)}
            {field('endpoint_url', 'Endpoint URL')}
            {field('credentials_ref', 'Credentials reference')}
            {field('notes', 'Notes', 'textarea')}
          </>
        );
      case 'run':
        return (
          <>
            {field('run_currency', 'Currency', 'text')}
            {field('bank_profile_id', 'Bank profile', 'select', banks.map((b) => b.bankCode))}
            {field('run_notes', 'Notes', 'textarea')}
          </>
        );
      case 'payment':
        return (
          <>
            <div className="md:col-span-2 text-sm text-muted-foreground">
              Adding to run {runName(targetId)}
            </div>
            {field('payment_beneficiary_name', 'Beneficiary name')}
            {field('payment_beneficiary_account', 'Beneficiary account')}
            {field('payment_beneficiary_bank', 'Beneficiary bank')}
            {field('payment_beneficiary_bic_swift', 'BIC / SWIFT')}
            {field('payment_beneficiary_iban', 'IBAN')}
            {field('payment_amount', 'Amount', 'number')}
            {field('payment_currency', 'Currency', 'text')}
            {field('payment_purpose', 'Purpose', 'select', PURPOSES)}
            {field('payment_reference', 'Payment reference')}
            {field('payment_end_to_end_id', 'End-to-end ID')}
            {field('payment_mandated_execution_date', 'Execution date', 'date')}
            {field('payment_bank_profile_id', 'Bank profile', 'select', banks.map((b) => b.bankCode))}
            {field('payment_notes', 'Notes', 'textarea')}
          </>
        );
      case 'confirm-payment':
        return (
          <>
            <div className="md:col-span-2 text-sm text-muted-foreground">
              Payment {targetId.slice(0, 8)}
            </div>
            {field('confirmation_reference', 'Confirmation reference', 'text')}
          </>
        );
      case 'reject-payment':
        return (
          <>
            <div className="md:col-span-2 text-sm text-muted-foreground">
              Payment {targetId.slice(0, 8)}
            </div>
            {field('rejection_reason', 'Rejection reason', 'textarea')}
          </>
        );
      case 'file':
        return (
          <>
            <div className="md:col-span-2 text-sm text-muted-foreground">
              Generating file for run {runName(targetId)}
            </div>
            {field('file_name', 'File name (optional)')}
          </>
        );
      case 'transmit-file':
        return (
          <>
            <div className="md:col-span-2 text-sm text-muted-foreground">
              File {targetId.slice(0, 8)}
            </div>
          </>
        );
      case 'ack-file':
        return (
          <>
            <div className="md:col-span-2 text-sm text-muted-foreground">
              File {targetId.slice(0, 8)}
            </div>
            {field('confirmation_reference', 'Acknowledgement reference', 'text')}
          </>
        );
      default:
        return null;
    }
  };


  const modalTitle: Record<Action, string> = {
    mandate: 'New mandate',
    bank: 'New bank profile',
    run: 'New payment run',
    payment: 'Add payment to run',
    file: 'Generate payment file',
    'submit-run': 'Submit run for approval',
    'approve-run': 'Approve run',
    'release-run': 'Release run',
    'execute-run': 'Execute run',
    'confirm-payment': 'Confirm payment',
    'reject-payment': 'Reject payment',
    'transmit-file': 'Transmit file',
    'ack-file': 'Acknowledge file',
    'detail-run': 'Run details',
    'detail-payment': 'Payment details',
  };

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
                <EmptyState title="No records yet" description="Create a record to get started." />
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

  const tabs: { id: Tab; label: string; icon: React.ReactNode }[] = [
    { id: 'overview', label: 'Overview', icon: <Activity className="h-4 w-4" /> },
    { id: 'mandates', label: 'Mandates', icon: <ClipboardList className="h-4 w-4" /> },
    { id: 'banks', label: 'Bank Profiles', icon: <Briefcase className="h-4 w-4" /> },
    { id: 'runs', label: 'Runs', icon: <Send className="h-4 w-4" /> },
    { id: 'payments', label: 'Payments', icon: <Banknote className="h-4 w-4" /> },
    { id: 'files', label: 'Files', icon: <FileText className="h-4 w-4" /> },
    { id: 'events', label: 'Timeline', icon: <TrendingUp className="h-4 w-4" /> },
  ];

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

  return (
    <div className="space-y-6 p-6">
      <Toaster />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Treasury Payment Factory</h1>
          <p className="text-sm text-muted-foreground">
            Multi-bank payment execution: mandates, approval workflow, ISO 20022 pain.001 files,
            transmission and confirmation tracking.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => void load()}>
            <RefreshCw className="mr-2 h-4 w-4" /> Refresh
          </Button>
          <Button variant="outline" onClick={() => void open('bank')}>
            <Briefcase className="mr-2 h-4 w-4" /> Bank profile
          </Button>
          <Button variant="outline" onClick={() => void open('mandate')}>
            <ClipboardList className="mr-2 h-4 w-4" /> Mandate
          </Button>
          <Button onClick={() => void open('run')}>
            <Plus className="mr-2 h-4 w-4" /> New run
          </Button>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-6">
        <Card className="p-4">
          <p className="text-xs text-muted-foreground">Runs</p>
          <p className="text-xl font-semibold">{dashboard?.runs?.total || 0}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-muted-foreground">Payments</p>
          <p className="text-xl font-semibold">{dashboard?.payments?.total || 0}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-muted-foreground">Total value</p>
          <p className="text-xl font-semibold">{money(dashboard?.payments?.totalAmount)}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-muted-foreground">Confirmed</p>
          <p className="text-xl font-semibold">{dashboard?.confirmed_payments || 0}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-muted-foreground">Pending</p>
          <p className="text-xl font-semibold">{dashboard?.pending_payments || 0}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-muted-foreground">Failed / rejected</p>
          <p className="text-xl font-semibold">{dashboard?.failed_payments || 0}</p>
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
          <div className="grid gap-4 md:grid-cols-2">
            <Card className="p-3">
              <p className="mb-2 text-xs text-muted-foreground">Run status distribution</p>
              <ul className="space-y-1 text-sm">
                {Object.entries(dashboard?.runs || {})
                  .filter(([key]) => key !== 'total')
                  .map(([key, value]) => (
                    <li key={key} className="flex items-center justify-between">
                      <span>{key.replace(/_/g, ' ')}</span>
                      <Badge variant={tone(key)}>{String(value)}</Badge>
                    </li>
                  ))}
              </ul>
            </Card>
            <Card className="p-3">
              <p className="mb-2 text-xs text-muted-foreground">Payment status distribution</p>
              <ul className="space-y-1 text-sm">
                {Object.entries(dashboard?.payments || {})
                  .filter(([key]) => key !== 'total' && key !== 'totalAmount')
                  .map(([key, value]) => (
                    <li key={key} className="flex items-center justify-between">
                      <span>{key.replace(/_/g, ' ')}</span>
                      <Badge variant={tone(key)}>{String(value)}</Badge>
                    </li>
                  ))}
              </ul>
            </Card>
            <Card className="p-3">
              <p className="mb-2 text-xs text-muted-foreground">File status</p>
              <ul className="space-y-1 text-sm">
                {Object.entries(dashboard?.files || {})
                  .filter(([key]) => key !== 'total')
                  .map(([key, value]) => (
                    <li key={key} className="flex items-center justify-between">
                      <span>{key}</span>
                      <Badge variant={tone(key)}>{String(value)}</Badge>
                    </li>
                  ))}
              </ul>
            </Card>
            <Card className="p-3">
              <p className="mb-2 text-xs text-muted-foreground">Bank connectivity</p>
              <ul className="space-y-1 text-sm">
                {banks.length === 0 ? (
                  <li className="text-muted-foreground">No bank profiles configured</li>
                ) : (
                  banks.map((bank) => (
                    <li key={bank.id} className="flex items-center justify-between">
                      <span>{bank.bankCode} · {bank.bankName}</span>
                      <Badge variant="outline">{bank.protocol}</Badge>
                    </li>
                  ))
                )}
              </ul>
            </Card>
          </div>
        )}

        {tab === 'mandates' && (
          table(
            ['Code', 'Beneficiary', 'Account / IBAN', 'Bank', 'BIC', 'Amount', 'Currency', 'Frequency', 'Purpose', 'Active', 'Actions'],
            mandates.map((row) => [
              <td className="p-2 font-mono" key="code">{row.mandateCode}</td>,
              <td className="p-2" key="name">{row.beneficiaryName}</td>,
              <td className="p-2 font-mono text-xs" key="acct">
                {row.beneficiaryIban || row.beneficiaryAccount || '—'}
              </td>,
              <td className="p-2" key="bank">{row.beneficiaryBank || '—'}</td>,
              <td className="p-2 font-mono text-xs" key="bic">{row.beneficiaryBicSwift || '—'}</td>,
              <td className="p-2" key="amount">{row.amount ? money(row.amount, row.currency) : '—'}</td>,
              <td className="p-2" key="ccy">{row.currency}</td>,
              <td className="p-2" key="freq"><Badge variant="outline">{row.paymentFrequency}</Badge></td>,
              <td className="p-2" key="purpose">{row.purpose || '—'}</td>,
              <td className="p-2" key="active">
                <Badge variant={row.isActive ? 'default' : 'outline'}>{row.isActive ? 'active' : 'inactive'}</Badge>
              </td>,
              <td className="p-2" key="actions">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => void apiDelete(`/private/treasury-payment-factory/mandates/${row.id}`)
                    .then(() => load())
                    .catch((error) => toast.error(apiErrorMessage(error, 'Unable to delete mandate')))}
                >
                  Delete
                </Button>
              </td>,
            ]),
          )
        )}

        {tab === 'banks' && (
          table(
            ['Code', 'Bank name', 'BIC / SWIFT', 'Our IBAN', 'Protocol', 'Endpoint', 'Active', 'Actions'],
            banks.map((row) => [
              <td className="p-2 font-mono" key="code">{row.bankCode}</td>,
              <td className="p-2" key="name">{row.bankName}</td>,
              <td className="p-2 font-mono text-xs" key="bic">{row.bicSwift || '—'}</td>,
              <td className="p-2 font-mono text-xs" key="iban">{row.ourIban || '—'}</td>,
              <td className="p-2" key="protocol"><Badge variant="outline">{row.protocol}</Badge></td>,
              <td className="p-2 max-w-[220px] truncate text-xs" key="endpoint">{row.endpointUrl || '—'}</td>,
              <td className="p-2" key="active">
                <Badge variant={row.isActive ? 'default' : 'outline'}>{row.isActive ? 'active' : 'inactive'}</Badge>
              </td>,
              <td className="p-2" key="actions">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => void apiDelete(`/private/treasury-payment-factory/bank-profiles/${row.id}`)
                    .then(() => load())
                    .catch((error) => toast.error(apiErrorMessage(error, 'Unable to delete bank profile')))}
                >
                  Delete
                </Button>
              </td>,
            ]),
          )
        )}

        {tab === 'runs' && (
          table(
            ['Run', 'Status', 'Payments', 'Amount', 'Currency', 'Bank', 'Approved', 'Released', 'Executed', 'Actions'],
            runs.map((row) => [
              <td className="p-2 font-mono" key="run">{row.runNumber}</td>,
              <td className="p-2" key="status"><Badge variant={tone(row.status)}>{row.status.replace(/_/g, ' ')}</Badge></td>,
              <td className="p-2" key="count">{row.totalCount}</td>,
              <td className="p-2" key="amount">{money(row.totalAmount, row.currency)}</td>,
              <td className="p-2" key="ccy">{row.currency}</td>,
              <td className="p-2" key="bank">{row.bankProfileId ? bankName(row.bankProfileId) : '—'}</td>,
              <td className="p-2 text-xs" key="approved">
                {row.approvedAt ? new Date(row.approvedAt).toLocaleDateString() : '—'}
              </td>,
              <td className="p-2 text-xs" key="released">
                {row.releasedAt ? new Date(row.releasedAt).toLocaleDateString() : '—'}
              </td>,
              <td className="p-2 text-xs" key="executed">
                {row.executedAt ? new Date(row.executedAt).toLocaleDateString() : '—'}
              </td>,
              <td className="p-2" key="actions">
                <div className="flex flex-wrap gap-1">
                  {row.status === 'draft' && (
                    <>
                      <Button size="sm" variant="outline" onClick={() => void open('payment', row.id)}>Add payment</Button>
                      <Button size="sm" variant="outline" onClick={() => void open('submit-run', row.id)}>Submit</Button>
                    </>
                  )}
                  {row.status === 'submitted_for_approval' && (
                    <Button size="sm" variant="outline" onClick={() => void open('approve-run', row.id)}>Approve</Button>
                  )}
                  {row.status === 'approved' && (
                    <>
                      <Button size="sm" variant="outline" onClick={() => void open('release-run', row.id)}>Release</Button>
                      <Button size="sm" variant="outline" onClick={() => void open('file', row.id)}>Generate file</Button>
                    </>
                  )}
                  {row.status === 'released' && (
                    <>
                      <Button size="sm" variant="outline" onClick={() => void open('execute-run', row.id)}>Execute</Button>
                      <Button size="sm" variant="outline" onClick={() => void open('file', row.id)}>Generate file</Button>
                    </>
                  )}
                </div>
              </td>,
            ]),
          )
        )}

        {tab === 'payments' && (
          table(
            ['Payment', 'Run', 'Status', 'Beneficiary', 'Account / IBAN', 'Amount', 'Currency', 'Purpose', 'Reference', 'Exec date', 'Confirmation', 'Actions'],
            payments.map((row) => [
              <td className="p-2 font-mono" key="number">{row.paymentNumber}</td>,
              <td className="p-2 font-mono text-xs" key="run">{row.runId ? runName(row.runId) : '—'}</td>,
              <td className="p-2" key="status"><Badge variant={tone(row.status)}>{row.status.replace(/_/g, ' ')}</Badge></td>,
              <td className="p-2" key="name">{row.beneficiaryName}</td>,
              <td className="p-2 font-mono text-xs" key="acct">{row.beneficiaryIban || row.beneficiaryAccount || '—'}</td>,
              <td className="p-2" key="amount">{money(row.amount, row.currency)}</td>,
              <td className="p-2" key="ccy">{row.currency}</td>,
              <td className="p-2" key="purpose">{row.purpose || '—'}</td>,
              <td className="p-2 font-mono text-xs" key="ref">{row.paymentReference || '—'}</td>,
              <td className="p-2 text-xs" key="date">{row.mandatedExecutionDate || '—'}</td>,
              <td className="p-2 font-mono text-xs" key="conf">{row.confirmationReference || '—'}</td>,
              <td className="p-2" key="actions">
                <div className="flex flex-wrap gap-1">
                  {['executed', 'released'].includes(row.status) && (
                    <Button size="sm" variant="outline" onClick={() => void open('confirm-payment', row.id)}>Confirm</Button>
                  )}
                  {['scheduled', 'submitted_for_approval', 'approved', 'executing'].includes(row.status) && (
                    <Button size="sm" variant="outline" onClick={() => void open('reject-payment', row.id)}>Reject</Button>
                  )}
                </div>
              </td>,
            ]),
          )
        )}

        {tab === 'files' && (
          table(
            ['File name', 'Run', 'Status', 'Records', 'Total', 'Transmitted', 'Acknowledged', 'Actions'],
            files.map((row) => [
              <td className="p-2 font-mono text-xs" key="name">{row.fileName}</td>,
              <td className="p-2 font-mono text-xs" key="run">{runName(row.runId)}</td>,
              <td className="p-2" key="status"><Badge variant={tone(row.status)}>{row.status}</Badge></td>,
              <td className="p-2" key="records">{row.recordCount}</td>,
              <td className="p-2" key="total">{money(row.totalAmount)}</td>,
              <td className="p-2 text-xs" key="transmitted">
                {row.transmittedAt ? new Date(row.transmittedAt).toLocaleString() : '—'}
              </td>,
              <td className="p-2 text-xs" key="acknowledged">
                {row.acknowledgedAt ? new Date(row.acknowledgedAt).toLocaleString() : '—'}
              </td>,
              <td className="p-2" key="actions">
                <div className="flex flex-wrap gap-1">
                  {row.status === 'generated' && (
                    <Button size="sm" variant="outline" onClick={() => void open('transmit-file', row.id)}>Transmit</Button>
                  )}
                  {row.status === 'transmitted' && (
                    <Button size="sm" variant="outline" onClick={() => void open('ack-file', row.id)}>Acknowledge</Button>
                  )}
                </div>
              </td>,
            ]),
          )
        )}

        {tab === 'events' && (
          <div className="space-y-2">
            {events.length === 0 ? (
              <EmptyState title="No lifecycle events" description="Treasury actions will appear here." />
            ) : (
              events.map((event) => (
                <Card className="flex items-center justify-between p-3 text-sm" key={event.id}>
                  <div>
                    <p className="font-medium">{event.action}</p>
                    <p className="text-xs text-muted-foreground">{event.detail || '—'}</p>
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
            <Button variant="outline" onClick={() => setAction(null)}>Cancel</Button>
            <Button onClick={() => void submit()} disabled={saving}>
              {saving ? 'Saving…' : 'Submit'}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

