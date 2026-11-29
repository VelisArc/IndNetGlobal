'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  FileSpreadsheet,
  Plus,
  ShoppingCart,
  Wallet,
  Building2,
  CheckCircle2,
  PauseCircle,
  XCircle,
  Eye,
  Trash2,
  ShieldCheck,
  AlertTriangle,
} from 'lucide-react';
import { apiGet, apiPatch, apiPost } from '@/lib/api';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge, getStatusBadge } from '@/components/ui/badge';
import { Modal } from '@/components/ui/modal';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { ProgressBar } from '@/components/ui/progress-bar';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { Toaster, toast } from 'sonner';

const money = (value: number | string | undefined | null, currency = 'INR') => {
  const amount = Number(value || 0);
  try {
    return new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : 'en-US', {
      style: 'currency',
      currency,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${currency} ${amount.toLocaleString('en-IN')}`;
  }
};

const today = () => new Date().toISOString().slice(0, 10);
const nextYear = () => {
  const d = new Date();
  d.setFullYear(d.getFullYear() + 1);
  return d.toISOString().slice(0, 10);
};

interface ContractLineDraft {
  sku: string;
  component_name: string;
  unit: string;
  contracted_unit_price: string;
  min_order_qty: string;
  max_order_qty: string;
  lead_time_days: string;
}

const emptyLine = (): ContractLineDraft => ({
  sku: '',
  component_name: '',
  unit: 'pcs',
  contracted_unit_price: '',
  min_order_qty: '1',
  max_order_qty: '',
  lead_time_days: '7',
});

export default function ContractsPage() {
  const [tab, setTab] = useState<'contracts' | 'budgets' | 'cost-centers'>('contracts');
  const [contracts, setContracts] = useState<any[]>([]);
  const [summary, setSummary] = useState<any>(null);
  const [budgets, setBudgets] = useState<any[]>([]);
  const [costCenters, setCostCenters] = useState<any[]>([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [createContractOpen, setCreateContractOpen] = useState(false);
  const [contractForm, setContractForm] = useState({
    contract_number: '',
    title: '',
    supplier_name: '',
    currency: 'INR',
    start_date: today(),
    end_date: nextYear(),
    committed_amount: '',
    payment_terms: 'Net 30',
    incoterms: 'EXW',
    notes: '',
  });
  const [contractLines, setContractLines] = useState<ContractLineDraft[]>([emptyLine()]);

  const [detailData, setDetailData] = useState<{ contract: any; released_orders: any[] } | null>(null);
  const [releaseContract, setReleaseContract] = useState<any | null>(null);
  const [releaseQty, setReleaseQty] = useState<Record<string, string>>({});
  const [releaseDeliveryDate, setReleaseDeliveryDate] = useState('');
  const [releaseNotes, setReleaseNotes] = useState('');

  const [budgetModalOpen, setBudgetModalOpen] = useState(false);
  const [budgetForm, setBudgetForm] = useState({
    name: '',
    total_amount: '',
    start_date: today(),
    end_date: nextYear(),
    cost_center_id: '',
  });
  const [ccModalOpen, setCcModalOpen] = useState(false);
  const [ccForm, setCcForm] = useState({ name: '', code: '', description: '' });
  const [budgetCheckForm, setBudgetCheckForm] = useState({ amount: '', cost_center_id: '' });
  const [budgetCheckResult, setBudgetCheckResult] = useState<any>(null);

  const fetchAll = async () => {
    try {
      const [c, sum, b, cc] = await Promise.allSettled([
        apiGet<any[]>('/private/procurement/contracts', {
          ...(statusFilter ? { status: statusFilter } : {}),
          ...(query.trim() ? { q: query.trim() } : {}),
        }),
        apiGet<any>('/private/procurement/contracts/summary'),
        apiGet<any[]>('/private/procurement/budgets'),
        apiGet<any[]>('/private/procurement/cost-centers'),
      ]);
      if (c.status === 'fulfilled' && Array.isArray(c.value)) setContracts(c.value);
      if (sum.status === 'fulfilled') setSummary(sum.value);
      if (b.status === 'fulfilled' && Array.isArray(b.value)) setBudgets(b.value);
      if (cc.status === 'fulfilled' && Array.isArray(cc.value)) setCostCenters(cc.value);
    } catch {
      toast.error('Failed to load contracts & budgets');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchAll();
  }, [statusFilter]);

  const costCenterName = useMemo(() => {
    const map = new Map<string, string>();
    costCenters.forEach((cc) => map.set(cc.id, `${cc.code} — ${cc.name}`));
    return (id?: string) => (id ? map.get(id) || id.slice(0, 8) : 'Organization-wide');
  }, [costCenters]);

  const createContract = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanItems = contractLines
      .filter((l) => l.sku.trim() && l.component_name.trim() && Number(l.contracted_unit_price) > 0)
      .map((l) => ({
        sku: l.sku.trim(),
        component_name: l.component_name.trim(),
        unit: l.unit.trim() || 'pcs',
        contracted_unit_price: Number(l.contracted_unit_price),
        ...(l.min_order_qty ? { min_order_qty: Number(l.min_order_qty) } : {}),
        ...(l.max_order_qty ? { max_order_qty: Number(l.max_order_qty) } : {}),
        ...(l.lead_time_days ? { lead_time_days: Number(l.lead_time_days) } : {}),
      }));
    if (!cleanItems.length) {
      toast.error('Add at least one SKU line item with unit price');
      return;
    }
    setSaving(true);
    try {
      await apiPost('/private/procurement/contracts', {
        ...contractForm,
        contract_number: contractForm.contract_number.trim() || undefined,
        committed_amount: Number(contractForm.committed_amount),
        items: cleanItems,
      });
      toast.success('Rate contract created');
      setCreateContractOpen(false);
      setContractForm({
        contract_number: '',
        title: '',
        supplier_name: '',
        currency: 'INR',
        start_date: today(),
        end_date: nextYear(),
        committed_amount: '',
        payment_terms: 'Net 30',
        incoterms: 'EXW',
        notes: '',
      });
      setContractLines([emptyLine()]);
      await fetchAll();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Could not create rate contract');
    } finally {
      setSaving(false);
    }
  };

  const changeContractStatus = async (id: string, status: string) => {
    try {
      await apiPost(`/private/procurement/contracts/${id}/status`, { status });
      toast.success(`Contract marked ${status}`);
      await fetchAll();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Status update failed');
    }
  };

  const openDetail = async (id: string) => {
    try {
      const res = await apiGet<{ contract: any; released_orders: any[] }>(
        `/private/procurement/contracts/${id}`,
      );
      setDetailData(res);
    } catch {
      toast.error('Failed to load contract details');
    }
  };

  const openReleaseModal = (contract: any) => {
    const initial: Record<string, string> = {};
    (contract.items || []).forEach((item: any) => {
      initial[item.sku] = String(item.min_order_qty || '');
    });
    setReleaseQty(initial);
    setReleaseDeliveryDate('');
    setReleaseNotes('');
    setReleaseContract(contract);
  };

  const releaseEstimate = useMemo(() => {
    if (!releaseContract) return 0;
    return (releaseContract.items || []).reduce((sum: number, item: any) => {
      const q = Number(releaseQty[item.sku] || 0);
      return q > 0 ? sum + q * Number(item.contracted_unit_price || 0) : sum;
    }, 0);
  }, [releaseContract, releaseQty]);

  const submitReleasePo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!releaseContract) return;
    const lines = (releaseContract.items || [])
      .map((item: any) => ({
        sku: item.sku,
        quantity: Number(releaseQty[item.sku] || 0),
      }))
      .filter((l: any) => l.quantity > 0);
    if (!lines.length) {
      toast.error('Enter quantity for at least one contracted SKU');
      return;
    }
    setSaving(true);
    try {
      const res = await apiPost<{ purchase_order: any }>(
        `/private/procurement/contracts/${releaseContract.id}/create-po`,
        {
          delivery_date: releaseDeliveryDate || undefined,
          notes: releaseNotes || undefined,
          lines,
        },
      );
      toast.success(`Compliant PO ${res.purchase_order?.po_number || ''} issued`);
      setReleaseContract(null);
      await fetchAll();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to issue PO from contract');
    } finally {
      setSaving(false);
    }
  };

  const createBudget = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiPost('/private/procurement/budgets', {
        name: budgetForm.name,
        total_amount: Number(budgetForm.total_amount),
        start_date: budgetForm.start_date,
        end_date: budgetForm.end_date,
        cost_center_id: budgetForm.cost_center_id || undefined,
      });
      toast.success('Budget created');
      setBudgetModalOpen(false);
      setBudgetForm({ name: '', total_amount: '', start_date: today(), end_date: nextYear(), cost_center_id: '' });
      await fetchAll();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Could not create budget');
    } finally {
      setSaving(false);
    }
  };

  const createCostCenter = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiPost('/private/procurement/cost-centers', ccForm);
      toast.success('Cost center created');
      setCcModalOpen(false);
      setCcForm({ name: '', code: '', description: '' });
      await fetchAll();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Could not create cost center');
    } finally {
      setSaving(false);
    }
  };

  const runBudgetCheck = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiPost<any>('/private/procurement/budgets/check', {
        amount: Number(budgetCheckForm.amount || 0),
        cost_center_id: budgetCheckForm.cost_center_id || undefined,
      });
      setBudgetCheckResult(res);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Budget check failed');
    }
  };

  return (
    <div className="space-y-6">
      <Toaster position="top-right" />
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="text-2xl font-bold text-text">Contracts &amp; Budgets</h2>
          <p className="mt-1 text-sm text-text-muted">
            Standing supplier rate agreements, negotiated SKU price books, cost centers and spend governance.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => setCcModalOpen(true)} leftIcon={<Building2 className="h-4 w-4" />}>
            New cost center
          </Button>
          <Button variant="outline" onClick={() => setBudgetModalOpen(true)} leftIcon={<Wallet className="h-4 w-4" />}>
            New budget
          </Button>
          <Button onClick={() => setCreateContractOpen(true)} leftIcon={<Plus className="h-4 w-4" />}>
            New rate contract
          </Button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          {
            label: 'Active contracts',
            value: summary?.active_contracts ?? contracts.filter((c) => c.status === 'active').length,
            hint: `${summary?.expiring_soon_30d ?? 0} expiring in 30d`,
            icon: FileSpreadsheet,
          },
          {
            label: 'Committed ceiling',
            value: money(summary?.committed_amount ?? 0),
            hint: `${summary?.utilization_pct ?? 0}% utilized`,
            icon: ShieldCheck,
          },
          {
            label: 'Consumed under contracts',
            value: money(summary?.consumed_amount ?? 0),
            hint: `${summary?.contract_pos_issued ?? 0} contract POs issued`,
            icon: ShoppingCart,
          },
          {
            label: 'Active budgets',
            value: budgets.filter((b) => b.status === 'active').length,
            hint: `${costCenters.length} cost centers`,
            icon: Wallet,
          },
        ].map((stat) => (
          <Card key={stat.label} className="p-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">{stat.label}</p>
                <p className="mt-1 text-2xl font-bold text-text">{stat.value}</p>
                <p className="mt-1 text-[11px] text-text-muted">{stat.hint}</p>
              </div>
              <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-slate-50 text-slate-700">
                <stat.icon className="h-5 w-5" />
              </div>
            </div>
          </Card>
        ))}
      </div>

      <div className="flex flex-wrap gap-2 border-b border-border">
        {[
          { id: 'contracts' as const, label: `Rate Contracts (${contracts.length})`, icon: FileSpreadsheet },
          { id: 'budgets' as const, label: `Budgets (${budgets.length})`, icon: Wallet },
          { id: 'cost-centers' as const, label: `Cost Centers (${costCenters.length})`, icon: Building2 },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`flex items-center gap-2 border-b-2 px-4 py-2 text-sm font-semibold transition-colors ${
              tab === t.id ? 'border-primary-600 text-primary-700' : 'border-transparent text-text-muted hover:text-text'
            }`}
          >
            <t.icon className="h-4 w-4" />
            {t.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <Card key={i}>
              <Skeleton variant="text" className="mb-2 w-1/3" />
              <Skeleton variant="text" className="w-2/3" />
            </Card>
          ))}
        </div>
      ) : tab === 'contracts' ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <Input
              placeholder="Search contract #, title or supplier..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && void fetchAll()}
              className="max-w-xs"
            />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-lg border border-border bg-white px-3 py-2 text-sm text-text"
            >
              <option value="">All statuses</option>
              <option value="active">Active</option>
              <option value="draft">Draft</option>
              <option value="suspended">Suspended</option>
              <option value="expired">Expired</option>
              <option value="terminated">Terminated</option>
            </select>
            <Button variant="outline" size="sm" onClick={() => void fetchAll()}>
              Filter
            </Button>
          </div>

          {contracts.length === 0 ? (
            <EmptyState
              icon={<FileSpreadsheet className="h-8 w-8 text-text-light" />}
              title="No rate contracts yet"
              description="Lock negotiated SKU pricing and spend caps with recurring suppliers to release compliant POs in one click."
            />
          ) : (
            <div className="space-y-4">
              {contracts.map((rc) => {
                const committed = Number(rc.committed_amount || 0);
                const consumed = Number(rc.consumed_amount || 0);
                const pct = committed > 0 ? Math.min(100, Math.round((consumed / committed) * 100)) : 0;
                return (
                  <Card key={rc.id} hover>
                    <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-bold text-text">{rc.contract_number}</h3>
                          <span className="text-sm font-medium text-text">{rc.title}</span>
                          {getStatusBadge(rc.status)}
                          <Badge>{rc.supplier_name}</Badge>
                        </div>
                        <div className="flex flex-wrap gap-4 text-xs text-text-muted">
                          <span>Validity: <strong>{rc.start_date}</strong> → <strong>{rc.end_date}</strong></span>
                          <span>SKUs covered: <strong>{(rc.items || []).length}</strong></span>
                          {rc.payment_terms && <span>Terms: {rc.payment_terms}</span>}
                          {rc.incoterms && <span>Incoterm: {rc.incoterms}</span>}
                        </div>
                        <div className="pt-1">
                          <div className="mb-1 flex justify-between text-xs">
                            <span className="text-text-muted">
                              Consumed {money(consumed, rc.currency)} of {money(committed, rc.currency)}
                            </span>
                            <span className="font-semibold text-text">{pct}%</span>
                          </div>
                          <ProgressBar value={pct} max={100} variant={pct > 90 ? 'warning' : 'primary'} />
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <Button variant="ghost" size="sm" onClick={() => void openDetail(rc.id)} leftIcon={<Eye className="h-3.5 w-3.5" />}>
                          Details
                        </Button>
                        {rc.status === 'active' && (
                          <Button size="sm" onClick={() => openReleaseModal(rc)} leftIcon={<ShoppingCart className="h-3.5 w-3.5" />}>
                            Issue PO
                          </Button>
                        )}
                        {rc.status === 'draft' && (
                          <Button size="sm" variant="outline" onClick={() => void changeContractStatus(rc.id, 'active')} leftIcon={<CheckCircle2 className="h-3.5 w-3.5" />}>
                            Activate
                          </Button>
                        )}
                        {rc.status === 'active' && (
                          <Button size="sm" variant="outline" onClick={() => void changeContractStatus(rc.id, 'suspended')} leftIcon={<PauseCircle className="h-3.5 w-3.5" />}>
                            Suspend
                          </Button>
                        )}
                        {rc.status === 'suspended' && (
                          <Button size="sm" variant="outline" onClick={() => void changeContractStatus(rc.id, 'active')} leftIcon={<CheckCircle2 className="h-3.5 w-3.5" />}>
                            Resume
                          </Button>
                        )}
                        {rc.status !== 'terminated' && (
                          <Button size="sm" variant="ghost" onClick={() => void changeContractStatus(rc.id, 'terminated')} leftIcon={<XCircle className="h-3.5 w-3.5 text-danger-500" />}>
                            Terminate
                          </Button>
                        )}
                      </div>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      ) : tab === 'budgets' ? (
        <div className="space-y-5">
          <Card className="p-4">
            <form onSubmit={runBudgetCheck} className="flex flex-wrap items-end gap-3">
              <div className="min-w-[180px] flex-1">
                <Input
                  label="Quick Budget Pre-Check Amount"
                  type="number"
                  min={1}
                  placeholder="e.g. 50000"
                  value={budgetCheckForm.amount}
                  onChange={(e) => setBudgetCheckForm({ ...budgetCheckForm, amount: e.target.value })}
                />
              </div>
              <div className="min-w-[200px] flex-1">
                <Select
                  label="Cost Center (optional)"
                  options={[
                    { value: '', label: 'All / Organization-wide' },
                    ...costCenters.map((cc) => ({ value: cc.id, label: `${cc.code} — ${cc.name}` })),
                  ]}
                  value={budgetCheckForm.cost_center_id}
                  onChange={(e) => setBudgetCheckForm({ ...budgetCheckForm, cost_center_id: e.target.value })}
                />
              </div>
              <Button type="submit" variant="outline">Check availability</Button>
              {budgetCheckResult && (
                <Badge variant={budgetCheckResult.available ? 'success' : 'danger'} size="md">
                  {budgetCheckResult.available ? 'Within budget' : 'Exceeds budget'} · Remaining {money(budgetCheckResult.remaining)}
                </Badge>
              )}
            </form>
          </Card>

          {budgets.length === 0 ? (
            <EmptyState
              icon={<Wallet className="h-8 w-8 text-text-light" />}
              title="No budgets configured"
              description="Create fiscal period budgets to enforce PO spend governance."
            />
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {budgets.map((b) => {
                const total = Number(b.total_amount || 0);
                const spent = Number(b.spent_amount || 0);
                const pct = total > 0 ? Math.min(100, Math.round((spent / total) * 100)) : 0;
                return (
                  <Card key={b.id} className="p-5 space-y-3">
                    <div className="flex items-start justify-between">
                      <div>
                        <h3 className="font-bold text-text">{b.name}</h3>
                        <p className="text-xs text-text-muted">{costCenterName(b.cost_center_id)}</p>
                      </div>
                      {getStatusBadge(b.status || 'active')}
                    </div>
                    <div className="flex justify-between text-xs text-text-muted">
                      <span>Period: {b.start_date?.slice(0, 10)} → {b.end_date?.slice(0, 10)}</span>
                      <span>Remaining: <strong className="text-text">{money(Math.max(0, total - spent))}</strong></span>
                    </div>
                    <div>
                      <div className="mb-1 flex justify-between text-xs">
                        <span>Spent {money(spent)} / {money(total)}</span>
                        <span className="font-semibold">{pct}%</span>
                      </div>
                      <ProgressBar value={pct} max={100} variant={pct > 85 ? 'warning' : 'primary'} />
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      ) : costCenters.length === 0 ? (
        <EmptyState
          icon={<Building2 className="h-8 w-8 text-text-light" />}
          title="No cost centers"
          description="Create department or plant cost centers to segment budgets and procurement spend."
        />
      ) : (
        <Card padding={false} className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-surface-muted text-left text-xs uppercase tracking-wide text-text-muted">
                <th className="px-4 py-3">Code</th>
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Description</th>
              </tr>
            </thead>
            <tbody>
              {costCenters.map((cc) => (
                <tr key={cc.id} className="border-b border-border last:border-0">
                  <td className="px-4 py-3 font-semibold text-text">{cc.code}</td>
                  <td className="px-4 py-3 text-text">{cc.name}</td>
                  <td className="px-4 py-3 text-text-muted">{cc.description || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      <Modal isOpen={createContractOpen} onClose={() => setCreateContractOpen(false)} title="Create Standing Rate Contract" size="lg">
        <form onSubmit={createContract} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label="Contract Title"
              required
              value={contractForm.title}
              onChange={(e) => setContractForm({ ...contractForm, title: e.target.value })}
              placeholder="FY26 Fasteners & Alloys Supply"
            />
            <Input
              label="Supplier Name"
              required
              value={contractForm.supplier_name}
              onChange={(e) => setContractForm({ ...contractForm, supplier_name: e.target.value })}
              placeholder="Bharat Precision Metals Pvt Ltd"
            />
            <Input
              label="Contract Number (optional)"
              value={contractForm.contract_number}
              onChange={(e) => setContractForm({ ...contractForm, contract_number: e.target.value })}
              placeholder="Auto-generated if blank"
            />
            <Input
              label="Committed Spend Ceiling"
              type="number"
              min={1}
              step="0.01"
              required
              value={contractForm.committed_amount}
              onChange={(e) => setContractForm({ ...contractForm, committed_amount: e.target.value })}
            />
            <Input
              label="Start Date"
              type="date"
              required
              value={contractForm.start_date}
              onChange={(e) => setContractForm({ ...contractForm, start_date: e.target.value })}
            />
            <Input
              label="End Date"
              type="date"
              required
              value={contractForm.end_date}
              onChange={(e) => setContractForm({ ...contractForm, end_date: e.target.value })}
            />
            <Input
              label="Currency"
              value={contractForm.currency}
              onChange={(e) => setContractForm({ ...contractForm, currency: e.target.value.toUpperCase() })}
            />
            <Input
              label="Payment Terms"
              value={contractForm.payment_terms}
              onChange={(e) => setContractForm({ ...contractForm, payment_terms: e.target.value })}
            />
          </div>

          <div className="space-y-2 border-t border-border pt-3">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-semibold text-text">Contracted SKU Price Book</h4>
              <Button type="button" size="sm" variant="outline" onClick={() => setContractLines([...contractLines, emptyLine()])}>
                Add SKU
              </Button>
            </div>
            {contractLines.map((line, idx) => (
              <div key={idx} className="grid gap-2 rounded-lg border border-border p-3 sm:grid-cols-6">
                <Input
                  placeholder="SKU"
                  required
                  value={line.sku}
                  onChange={(e) => {
                    const next = [...contractLines];
                    next[idx].sku = e.target.value;
                    setContractLines(next);
                  }}
                />
                <Input
                  placeholder="Component name"
                  required
                  className="sm:col-span-2"
                  value={line.component_name}
                  onChange={(e) => {
                    const next = [...contractLines];
                    next[idx].component_name = e.target.value;
                    setContractLines(next);
                  }}
                />
                <Input
                  placeholder="Unit price"
                  type="number"
                  step="0.01"
                  min={0.01}
                  required
                  value={line.contracted_unit_price}
                  onChange={(e) => {
                    const next = [...contractLines];
                    next[idx].contracted_unit_price = e.target.value;
                    setContractLines(next);
                  }}
                />
                <Input
                  placeholder="Min qty"
                  type="number"
                  min={1}
                  value={line.min_order_qty}
                  onChange={(e) => {
                    const next = [...contractLines];
                    next[idx].min_order_qty = e.target.value;
                    setContractLines(next);
                  }}
                />
                <div className="flex items-center gap-1">
                  <Input
                    placeholder="Max qty"
                    type="number"
                    min={1}
                    value={line.max_order_qty}
                    onChange={(e) => {
                      const next = [...contractLines];
                      next[idx].max_order_qty = e.target.value;
                      setContractLines(next);
                    }}
                  />
                  {contractLines.length > 1 && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setContractLines(contractLines.filter((_, i) => i !== idx))}
                    >
                      <Trash2 className="h-4 w-4 text-danger-500" />
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>

          <Textarea
            label="Commercial Notes"
            value={contractForm.notes}
            onChange={(e) => setContractForm({ ...contractForm, notes: e.target.value })}
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setCreateContractOpen(false)}>Cancel</Button>
            <Button type="submit" isLoading={saving}>Create Rate Contract</Button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={!!detailData}
        onClose={() => setDetailData(null)}
        title={`Contract ${detailData?.contract?.contract_number || ''}`}
        size="lg"
      >
        {detailData && (
          <div className="space-y-4 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-bold text-text">{detailData.contract.title}</p>
                <p className="text-xs text-text-muted">{detailData.contract.supplier_name} · {detailData.contract.start_date} to {detailData.contract.end_date}</p>
              </div>
              {getStatusBadge(detailData.contract.status)}
            </div>
            <div>
              <h4 className="mb-2 font-semibold text-text">Contracted Price Book</h4>
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-border text-left text-text-muted">
                    <th className="py-2">SKU</th>
                    <th className="py-2">Description</th>
                    <th className="py-2 text-right">Unit Price</th>
                    <th className="py-2 text-right">MOQ / Max</th>
                    <th className="py-2 text-right">Lead Time</th>
                  </tr>
                </thead>
                <tbody>
                  {(detailData.contract.items || []).map((item: any) => (
                    <tr key={item.sku} className="border-b border-border">
                      <td className="py-2 font-semibold">{item.sku}</td>
                      <td className="py-2">{item.component_name}</td>
                      <td className="py-2 text-right">{money(item.contracted_unit_price, detailData.contract.currency)} / {item.unit}</td>
                      <td className="py-2 text-right">{item.min_order_qty || 1} – {item.max_order_qty || '∞'}</td>
                      <td className="py-2 text-right">{item.lead_time_days ?? '—'}d</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div>
              <h4 className="mb-2 font-semibold text-text">Released Contract POs ({detailData.released_orders.length})</h4>
              {detailData.released_orders.length === 0 ? (
                <p className="text-xs text-text-muted">No purchase orders released under this contract yet.</p>
              ) : (
                <div className="space-y-1.5">
                  {detailData.released_orders.map((po: any) => (
                    <div key={po.id} className="flex items-center justify-between rounded border border-border px-3 py-2 text-xs">
                      <span className="font-semibold text-text">{po.po_number}</span>
                      <span>{money(po.total_amount, po.currency)}</span>
                      {getStatusBadge(po.status)}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      <Modal
        isOpen={!!releaseContract}
        onClose={() => setReleaseContract(null)}
        title={`Issue Compliant PO — ${releaseContract?.contract_number || ''}`}
        size="lg"
      >
        {releaseContract && (
          <form onSubmit={submitReleasePo} className="space-y-4">
            <p className="text-xs text-text-muted">
              Remaining contract ceiling:{' '}
              <strong className="text-text">
                {money(
                  Math.max(0, Number(releaseContract.committed_amount) - Number(releaseContract.consumed_amount)),
                  releaseContract.currency,
                )}
              </strong>
            </p>
            <div className="space-y-2">
              {(releaseContract.items || []).map((item: any) => (
                <div key={item.sku} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border p-3 text-sm">
                  <div>
                    <p className="font-semibold text-text">{item.sku} — {item.component_name}</p>
                    <p className="text-xs text-text-muted">
                      Contracted: {money(item.contracted_unit_price, releaseContract.currency)} · Min {item.min_order_qty || 1}
                      {item.max_order_qty ? ` · Max ${item.max_order_qty}` : ''}
                    </p>
                  </div>
                  <div className="w-32">
                    <Input
                      type="number"
                      min={0}
                      placeholder="Qty"
                      value={releaseQty[item.sku] || ''}
                      onChange={(e) => setReleaseQty({ ...releaseQty, [item.sku]: e.target.value })}
                    />
                  </div>
                </div>
              ))}
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Input
                label="Requested Delivery Date"
                type="date"
                value={releaseDeliveryDate}
                onChange={(e) => setReleaseDeliveryDate(e.target.value)}
              />
              <Input
                label="PO Notes (optional)"
                value={releaseNotes}
                onChange={(e) => setReleaseNotes(e.target.value)}
              />
            </div>
            <div className="flex items-center justify-between rounded-lg bg-slate-50 px-4 py-3 text-sm">
              <span>Estimated Compliant PO Total</span>
              <strong className="text-text">{money(releaseEstimate, releaseContract.currency)}</strong>
            </div>
            {releaseEstimate > Number(releaseContract.committed_amount) - Number(releaseContract.consumed_amount) + 0.01 && (
              <div className="flex items-center gap-2 rounded border border-danger-200 bg-danger-50 p-2 text-xs text-danger-700">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                Order total exceeds remaining contract ceiling.
              </div>
            )}
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setReleaseContract(null)}>Cancel</Button>
              <Button type="submit" isLoading={saving}>Issue Compliant PO</Button>
            </div>
          </form>
        )}
      </Modal>

      <Modal isOpen={budgetModalOpen} onClose={() => setBudgetModalOpen(false)} title="Create Procurement Budget" size="md">
        <form onSubmit={createBudget} className="space-y-4">
          <Input
            label="Budget Name"
            required
            value={budgetForm.name}
            onChange={(e) => setBudgetForm({ ...budgetForm, name: e.target.value })}
            placeholder="FY26 Raw Materials Cap"
          />
          <Input
            label="Total Allocation"
            type="number"
            min={1}
            step="0.01"
            required
            value={budgetForm.total_amount}
            onChange={(e) => setBudgetForm({ ...budgetForm, total_amount: e.target.value })}
          />
          <Select
            label="Cost Center (optional)"
            options={[
              { value: '', label: 'Organization-wide' },
              ...costCenters.map((cc) => ({ value: cc.id, label: `${cc.code} — ${cc.name}` })),
            ]}
            value={budgetForm.cost_center_id}
            onChange={(e) => setBudgetForm({ ...budgetForm, cost_center_id: e.target.value })}
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label="Start Date"
              type="date"
              required
              value={budgetForm.start_date}
              onChange={(e) => setBudgetForm({ ...budgetForm, start_date: e.target.value })}
            />
            <Input
              label="End Date"
              type="date"
              required
              value={budgetForm.end_date}
              onChange={(e) => setBudgetForm({ ...budgetForm, end_date: e.target.value })}
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setBudgetModalOpen(false)}>Cancel</Button>
            <Button type="submit" isLoading={saving}>Create Budget</Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={ccModalOpen} onClose={() => setCcModalOpen(false)} title="Create Cost Center" size="md">
        <form onSubmit={createCostCenter} className="space-y-4">
          <Input
            label="Cost Center Code"
            required
            value={ccForm.code}
            onChange={(e) => setCcForm({ ...ccForm, code: e.target.value })}
            placeholder="PLANT-01"
          />
          <Input
            label="Name"
            required
            value={ccForm.name}
            onChange={(e) => setCcForm({ ...ccForm, name: e.target.value })}
            placeholder="Pune Machining Facility"
          />
          <Textarea
            label="Description"
            value={ccForm.description}
            onChange={(e) => setCcForm({ ...ccForm, description: e.target.value })}
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setCcModalOpen(false)}>Cancel</Button>
            <Button type="submit" isLoading={saving}>Create Cost Center</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
