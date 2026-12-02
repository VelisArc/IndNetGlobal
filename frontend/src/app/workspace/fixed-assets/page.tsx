'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Building2,
  Plus,
  RefreshCw,
  Trash2,
  Play,
  CheckCircle2,
  RotateCcw,
  ArrowRightLeft,
  AlertTriangle,
  TrendingDown,
  Boxes,
} from '@/components/icons/lucide-fallback';
import { apiGet, apiPatch, apiPost, apiErrorMessage } from '@/lib/api';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Modal } from '@/components/ui/modal';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { Toaster, toast } from 'sonner';

type Tab = 'register' | 'runs';

const STATUS_OPTIONS = [
  { value: 'active', label: 'Active' },
  { value: 'under_construction', label: 'Under construction' },
  { value: 'idle', label: 'Idle' },
  { value: 'impaired', label: 'Impaired' },
  { value: 'disposed', label: 'Disposed' },
  { value: 'written_off', label: 'Written off' },
];

const METHOD_OPTIONS = [
  { value: 'straight_line', label: 'Straight line' },
  { value: 'declining_balance', label: 'Declining balance' },
  { value: 'units_of_production', label: 'Units of production' },
  { value: 'none', label: 'Not depreciable' },
];

const STATUS_TONE = (status: string): 'success' | 'warning' | 'danger' | 'default' => {
  if (status === 'active') return 'success';
  if (status === 'impaired' || status === 'idle') return 'warning';
  if (status === 'disposed' || status === 'written_off' || status === 'under_construction') return 'danger';
  return 'default';
};

const money = (value: unknown): string => {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return '—';
  return amount.toLocaleString('en-IN', { maximumFractionDigits: 2 });
};

const percent = (value: unknown): string => {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return '—';
  return `${(amount * 100).toFixed(1)}%`;
};

const pct = (value: unknown): string => {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return '—';
  return `${amount.toFixed(1)}%`;
};

function currentPeriod(): string {
  const now = new Date();
  return `${now.getFullYear()}-${`${now.getMonth() + 1}`.padStart(2, '0')}`;
}

export default function FixedAssetsPage() {
  const [tab, setTab] = useState<Tab>('register');
  const [period, setPeriod] = useState(currentPeriod);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');

  const [summary, setSummary] = useState<any>(null);
  const [rows, setRows] = useState<any[]>([]);
  const [runs, setRuns] = useState<any[]>([]);
  const [entries, setEntries] = useState<any[]>([]);
  const [entriesFor, setEntriesFor] = useState<any>(null);

  const [assetModal, setAssetModal] = useState(false);
  const [assetForm, setAssetForm] = useState({
    asset_code: '',
    name: '',
    category: 'equipment',
    cost: '',
    salvage_value: '0',
    method: 'straight_line',
    useful_life_months: '60',
    rate_percent: '20',
    capitalized_date: new Date().toISOString().slice(0, 10),
    in_service_date: '',
    custodian: '',
    location: '',
    supplier_name: '',
    total_quantity: '0',
    notes: '',
  });

  const [disposeModal, setDisposeModal] = useState<{ row: any } | null>(null);
  const [disposeForm, setDisposeForm] = useState({ proceeds: '', reason: '' });

  const [movementModal, setMovementModal] = useState<{ row: any } | null>(null);
  const [movementForm, setMovementForm] = useState({ custodian: '', location: '' });

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [summaryData, registerData] = await Promise.all([
        apiGet<any>('/private/fixed-assets/summary'),
        apiGet<any[]>('/private/fixed-assets/register'),
      ]);
      setSummary(summaryData);
      setRows(registerData || []);
    } catch (err: any) {
      toast.error(apiErrorMessage(err, 'Could not load the asset register'));
    } finally {
      setLoading(false);
    }
  }, []);

  const loadRuns = useCallback(async () => {
    try {
      const data = await apiGet<any[]>('/private/fixed-assets/runs');
      setRuns(data || []);
    } catch (err: any) {
      toast.error(apiErrorMessage(err, 'Could not load depreciation runs'));
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (tab === 'runs') void loadRuns();
  }, [tab, loadRuns]);

  const createAsset = async () => {
    setBusy('asset');
    try {
      await apiPost('/private/fixed-assets', {
        ...assetForm,
        cost: Number(assetForm.cost) || 0,
        salvage_value: Number(assetForm.salvage_value) || 0,
        useful_life_months: Number(assetForm.useful_life_months) || 0,
        rate_percent: Number(assetForm.rate_percent) || 0,
        total_quantity: Number(assetForm.total_quantity) || 0,
      });
      toast.success('Asset added to the register');
      setAssetModal(false);
      setAssetForm({
        asset_code: '',
        name: '',
        category: 'equipment',
        cost: '',
        salvage_value: '0',
        method: 'straight_line',
        useful_life_months: '60',
        rate_percent: '20',
        capitalized_date: new Date().toISOString().slice(0, 10),
        in_service_date: '',
        custodian: '',
        location: '',
        supplier_name: '',
        total_quantity: '0',
        notes: '',
      });
      await loadAll();
    } catch (err: any) {
      toast.error(apiErrorMessage(err, 'Could not create the asset'));
    } finally {
      setBusy('');
    }
  };

  const runPeriod = async () => {
    setBusy('run');
    try {
      const result = await apiPost<any>('/private/fixed-assets/runs', { period });
      toast.success(
        `Run created — ${result.generated} asset(s) charged, ${result.skipped} skipped`,
      );
      await Promise.all([loadAll(), loadRuns()]);
    } catch (err: any) {
      toast.error(apiErrorMessage(err, 'Could not run depreciation'));
    } finally {
      setBusy('');
    }
  };

  const postRun = async (runId: string) => {
    setBusy(`post-${runId}`);
    try {
      await apiPost(`/private/fixed-assets/runs/${runId}/post`, {});
      toast.success('Run posted to the ledger');
      await Promise.all([loadAll(), loadRuns()]);
    } catch (err: any) {
      toast.error(apiErrorMessage(err, 'Could not post the run'));
    } finally {
      setBusy('');
    }
  };

  const reverseRun = async (runId: string) => {
    setBusy(`reverse-${runId}`);
    try {
      await apiPost(`/private/fixed-assets/runs/${runId}/reverse`, {});
      toast.success('Run reversed — a mirror run was written');
      await Promise.all([loadAll(), loadRuns()]);
    } catch (err: any) {
      toast.error(apiErrorMessage(err, 'Could not reverse the run'));
    } finally {
      setBusy('');
    }
  };

  const viewEntries = async (run: any) => {
    setBusy(`entries-${run.id}`);
    try {
      const data = await apiGet<any[]>(`/private/fixed-assets/runs/${run.id}/entries`);
      setEntries(data || []);
      setEntriesFor(run);
    } catch (err: any) {
      toast.error(apiErrorMessage(err, 'Could not load the entries'));
    } finally {
      setBusy('');
    }
  };

  const dispose = async () => {
    if (!disposeModal) return;
    setBusy('dispose');
    try {
      await apiPost(`/private/fixed-assets/${disposeModal.row.asset.id}/dispose`, {
        proceeds: Number(disposeForm.proceeds) || 0,
      });
      toast.success('Asset disposed — the remaining book value was recognised');
      setDisposeModal(null);
      setDisposeForm({ proceeds: '', reason: '' });
      await loadAll();
    } catch (err: any) {
      toast.error(apiErrorMessage(err, 'Could not dispose the asset'));
    } finally {
      setBusy('');
    }
  };

  const transfer = async () => {
    if (!movementModal) return;
    setBusy('transfer');
    try {
      await apiPost(`/private/fixed-assets/${movementModal.row.asset.id}/transfer`, {
        ...movementForm,
      });
      toast.success('Custody transferred');
      setMovementModal(null);
      setMovementForm({ custodian: '', location: '' });
      await loadAll();
    } catch (err: any) {
      toast.error(apiErrorMessage(err, 'Could not transfer custody'));
    } finally {
      setBusy('');
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-72" />
        <div className="grid gap-4 md:grid-cols-4">
          {[0, 1, 2, 3].map((key) => (
            <Skeleton key={key} className="h-28" />
          ))}
        </div>
        <Skeleton className="h-64" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Toaster />
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-text">
            <Building2 className="h-6 w-6" /> Fixed Asset Register
          </h1>
          <p className="text-sm text-text-muted">
            Straight-line, declining-balance and units-of-production depreciation with postings,
            reversals, impairment and disposal.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Input
            type="month"
            value={period}
            onChange={(event) => setPeriod(event.target.value)}
            className="w-40"
            aria-label="Depreciation period"
          />
          <Button variant="outline" onClick={() => void loadAll()} leftIcon={<RefreshCw className="h-4 w-4" />}>
            Refresh
          </Button>
          <Button onClick={() => setAssetModal(true)} leftIcon={<Plus className="h-4 w-4" />}>
            New asset
          </Button>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <Card className="p-4">
          <p className="text-xs font-semibold uppercase text-text-muted">Gross cost</p>
          <p className="mt-2 text-2xl font-bold text-text">{money(summary?.gross_cost)}</p>
          <p className="mt-1 text-xs text-text-muted">{summary?.assets ?? 0} asset(s) on register</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-semibold uppercase text-text-muted">Net book value</p>
          <p className="mt-2 text-2xl font-bold text-text">{money(summary?.net_book_value)}</p>
          <p className="mt-1 text-xs text-text-muted">
            {money(summary?.accumulated_depreciation)} depreciated
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-semibold uppercase text-text-muted">Monthly charge</p>
          <p className="mt-2 text-2xl font-bold text-text">{money(summary?.monthly_charge)}</p>
          <p className="mt-1 text-xs text-text-muted">
            {money(summary?.annual_charge)} per year · {summary?.fully_depreciated ?? 0} fully
            depreciated
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-semibold uppercase text-text-muted">Attention</p>
          <p className="mt-2 text-2xl font-bold text-text">
            {(summary?.impaired_assets ?? 0) + (summary?.disposed_assets ?? 0) + (summary?.under_construction ?? 0)}
          </p>
          <p className="mt-1 text-xs text-text-muted">
            {summary?.impaired_assets ?? 0} impaired · {summary?.disposed_assets ?? 0} disposed ·{' '}
            {summary?.under_construction ?? 0} in construction
          </p>
        </Card>
      </div>

      <div className="flex flex-wrap gap-2">
        {([
          { key: 'register', label: 'Register' },
          { key: 'runs', label: 'Depreciation runs' },
        ] as const).map((entry) => (
          <button
            key={entry.key}
            type="button"
            onClick={() => setTab(entry.key)}
            className={`rounded-lg px-3 py-1.5 text-sm font-semibold transition-colors ${
              tab === entry.key
                ? 'bg-primary-500 text-white'
                : 'bg-surface-muted text-text-muted hover:text-text'
            }`}
          >
            {entry.label}
          </button>
        ))}
      </div>

      {tab === 'register' && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Boxes className="h-4 w-4" /> Asset register
            </CardTitle>
            <CardDescription>
              Book value is maintained by the engine, so the register and the ledger cannot diverge.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {rows.length === 0 ? (
              <EmptyState
                icon={<Building2 className="h-8 w-8 text-text-light" />}
                title="No assets on the register"
                description="Capitalise an asset to start accruing depreciation."
                action={{ label: 'New asset', onClick: () => setAssetModal(true) }}
              />
            ) : (
              <div className="overflow-x-auto rounded-xl border border-border">
                <table className="min-w-full divide-y divide-border text-sm">
                  <thead className="bg-surface-muted text-left text-xs font-semibold uppercase text-text-muted">
                    <tr>
                      <th className="px-4 py-3">Code</th>
                      <th className="px-4 py-3">Asset</th>
                      <th className="px-4 py-3">Method</th>
                      <th className="px-4 py-3">Cost</th>
                      <th className="px-4 py-3">Accumulated</th>
                      <th className="px-4 py-3">Book value</th>
                      <th className="px-4 py-3">Monthly</th>
                      <th className="px-4 py-3">Life used</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row) => (
                      <tr key={row.asset.id}>
                        <td className="px-4 py-3 font-mono text-xs text-text-muted">
                          {row.asset.asset_code}
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-medium text-text">{row.asset.name}</p>
                          <p className="text-xs text-text-muted">
                            {row.asset.category} · {row.asset.location || 'no location'}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-text-muted">
                          {METHOD_OPTIONS.find((option) => option.value === row.asset.method)?.label ??
                            row.asset.method}
                        </td>
                        <td className="px-4 py-3 text-text-muted">{money(row.asset.cost)}</td>
                        <td className="px-4 py-3 text-text-muted">
                          {money(row.asset.accumulated_depreciation)}
                        </td>
                        <td className="px-4 py-3 font-semibold text-text">{money(row.asset.book_value)}</td>
                        <td className="px-4 py-3 text-text-muted">{money(row.monthly_charge)}</td>
                        <td className="px-4 py-3 text-text-muted">{percent(row.life_fraction)}</td>
                        <td className="px-4 py-3">
                          <Badge variant={STATUS_TONE(row.asset.status)}>{row.asset.status}</Badge>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex justify-end gap-2">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                setMovementForm({ custodian: row.asset.custodian ?? '', location: row.asset.location ?? '' });
                                setMovementModal({ row });
                              }}
                              leftIcon={<ArrowRightLeft className="h-4 w-4" />}
                            >
                              Transfer
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                setDisposeForm({ proceeds: String(Number(row.asset.book_value) || 0), reason: '' });
                                setDisposeModal({ row });
                              }}
                              leftIcon={<Trash2 className="h-4 w-4" />}
                            >
                              Dispose
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {tab === 'runs' && (
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex flex-wrap items-center justify-between gap-2">
                <span>Run depreciation for {period}</span>
                <Button onClick={() => void runPeriod()} isLoading={busy === 'run'} leftIcon={<Play className="h-4 w-4" />}>
                  Run period
                </Button>
              </CardTitle>
              <CardDescription>
                Each period can be run once. Assets that skip are recorded with a reason instead of
                being silently omitted.
              </CardDescription>
            </CardHeader>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Run history</CardTitle>
              <CardDescription>
                Posting moves a run into the ledger. Reversal writes a mirror run of the opposite
                sign — nothing is edited.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {runs.length === 0 ? (
                <EmptyState
                  icon={<TrendingDown className="h-8 w-8 text-text-light" />}
                  title="No depreciation runs yet"
                  description="Run the current period to generate the first monthly charge."
                />
              ) : (
                <div className="overflow-x-auto rounded-xl border border-border">
                  <table className="min-w-full divide-y divide-border text-sm">
                    <thead className="bg-surface-muted text-left text-xs font-semibold uppercase text-text-muted">
                      <tr>
                        <th className="px-4 py-3">Period</th>
                        <th className="px-4 py-3">Assets</th>
                        <th className="px-4 py-3">Skipped</th>
                        <th className="px-4 py-3">Total</th>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-4 py-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {runs.map((run) => (
                        <tr key={run.id}>
                          <td className="px-4 py-3 font-medium text-text">{run.period}</td>
                          <td className="px-4 py-3 text-text-muted">{run.asset_count}</td>
                          <td className="px-4 py-3 text-text-muted">{run.skipped_count}</td>
                          <td className="px-4 py-3 font-semibold text-text">{money(run.total_amount)}</td>
                          <td className="px-4 py-3">
                            <Badge
                              variant={
                                run.status === 'posted'
                                  ? 'success'
                                  : run.status === 'reversed'
                                    ? 'danger'
                                    : 'warning'
                              }
                            >
                              {run.status}
                            </Badge>
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex justify-end gap-2">
                              <Button
                                size="sm"
                                variant="outline"
                                isLoading={busy === `entries-${run.id}`}
                                onClick={() => void viewEntries(run)}
                              >
                                Entries
                              </Button>
                              {run.status === 'draft' && (
                                <Button
                                  size="sm"
                                  isLoading={busy === `post-${run.id}`}
                                  onClick={() => void postRun(run.id)}
                                  leftIcon={<CheckCircle2 className="h-4 w-4" />}
                                >
                                  Post
                                </Button>
                              )}
                              {run.status === 'posted' && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  isLoading={busy === `reverse-${run.id}`}
                                  onClick={() => void reverseRun(run.id)}
                                  leftIcon={<RotateCcw className="h-4 w-4" />}
                                >
                                  Reverse
                                </Button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>

          {entriesFor && (
            <Card>
              <CardHeader>
                <CardTitle>Entries for {entriesFor.period}</CardTitle>
                <CardDescription>
                  Every asset is listed, including the ones that were skipped, with the reason.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="overflow-x-auto rounded-xl border border-border">
                  <table className="min-w-full divide-y divide-border text-sm">
                    <thead className="bg-surface-muted text-left text-xs font-semibold uppercase text-text-muted">
                      <tr>
                        <th className="px-4 py-3">Code</th>
                        <th className="px-4 py-3">Asset</th>
                        <th className="px-4 py-3">Charge</th>
                        <th className="px-4 py-3">Accumulated after</th>
                        <th className="px-4 py-3">Book after</th>
                        <th className="px-4 py-3">Note</th>
                      </tr>
                    </thead>
                    <tbody>
                      {entries.map((entry) => (
                        <tr key={entry.id}>
                          <td className="px-4 py-3 font-mono text-xs text-text-muted">
                            {entry.asset_code}
                          </td>
                          <td className="px-4 py-3 text-text">{entry.asset_name}</td>
                          <td className="px-4 py-3 font-semibold text-text">{money(entry.amount)}</td>
                          <td className="px-4 py-3 text-text-muted">
                            {money(entry.accumulated_after)}
                          </td>
                          <td className="px-4 py-3 text-text-muted">{money(entry.book_after)}</td>
                          <td className="px-4 py-3 text-text-muted">{entry.skip_reason || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      )}

      <Modal isOpen={assetModal} onClose={() => setAssetModal(false)} title="Capitalise an asset" size="lg">
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            void createAsset();
          }}
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-sm font-medium text-text">Asset code *</label>
              <Input
                required
                value={assetForm.asset_code}
                onChange={(event) => setAssetForm({ ...assetForm, asset_code: event.target.value })}
                placeholder="FA-2026-0001"
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-text">Category</label>
              <Input
                value={assetForm.category}
                onChange={(event) => setAssetForm({ ...assetForm, category: event.target.value })}
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-text">Name *</label>
            <Input
              required
              value={assetForm.name}
              onChange={(event) => setAssetForm({ ...assetForm, name: event.target.value })}
              placeholder="CNC milling machine"
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-sm font-medium text-text">Cost *</label>
              <Input
                required
                type="number"
                min={0}
                step="0.01"
                value={assetForm.cost}
                onChange={(event) => setAssetForm({ ...assetForm, cost: event.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-text">Salvage value</label>
              <Input
                type="number"
                min={0}
                step="0.01"
                value={assetForm.salvage_value}
                onChange={(event) => setAssetForm({ ...assetForm, salvage_value: event.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-text">Method</label>
              <Select
                value={assetForm.method}
                onChange={(event) => setAssetForm({ ...assetForm, method: event.target.value })}
                options={METHOD_OPTIONS}
              />
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-sm font-medium text-text">Life (months)</label>
              <Input
                type="number"
                min={0}
                max={1200}
                value={assetForm.useful_life_months}
                onChange={(event) =>
                  setAssetForm({ ...assetForm, useful_life_months: event.target.value })
                }
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-text">Declining rate %</label>
              <Input
                type="number"
                min={0}
                max={100}
                value={assetForm.rate_percent}
                onChange={(event) => setAssetForm({ ...assetForm, rate_percent: event.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-text">Total quantity</label>
              <Input
                type="number"
                min={0}
                value={assetForm.total_quantity}
                onChange={(event) => setAssetForm({ ...assetForm, total_quantity: event.target.value })}
              />
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-sm font-medium text-text">Capitalised on</label>
              <Input
                type="date"
                value={assetForm.capitalized_date}
                onChange={(event) => setAssetForm({ ...assetForm, capitalized_date: event.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-text">In service on</label>
              <Input
                type="date"
                value={assetForm.in_service_date}
                onChange={(event) => setAssetForm({ ...assetForm, in_service_date: event.target.value })}
              />
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-sm font-medium text-text">Custodian</label>
              <Input
                value={assetForm.custodian}
                onChange={(event) => setAssetForm({ ...assetForm, custodian: event.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-text">Location</label>
              <Input
                value={assetForm.location}
                onChange={(event) => setAssetForm({ ...assetForm, location: event.target.value })}
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-text">Notes</label>
            <Textarea
              rows={2}
              value={assetForm.notes}
              onChange={(event) => setAssetForm({ ...assetForm, notes: event.target.value })}
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" type="button" onClick={() => setAssetModal(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={busy === 'asset'}>
              Capitalise asset
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={disposeModal !== null}
        onClose={() => setDisposeModal(null)}
        title={`Dispose ${disposeModal?.row?.asset?.asset_code ?? ''}`}
        size="md"
      >
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            void dispose();
          }}
        >
          <div className="rounded-xl border border-warning bg-warning/10 p-3 text-sm text-text">
            <p className="flex items-center gap-2 font-semibold">
              <AlertTriangle className="h-4 w-4" /> Remaining book value {money(disposeModal?.row?.asset?.book_value)}
            </p>
            <p className="mt-1 text-xs text-text-muted">
              A loss is recognised against the book value; a gain is recognised when the proceeds
              exceed it.
            </p>
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-text">Sale proceeds</label>
            <Input
              type="number"
              min={0}
              step="0.01"
              value={disposeForm.proceeds}
              onChange={(event) => setDisposeForm({ ...disposeForm, proceeds: event.target.value })}
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" type="button" onClick={() => setDisposeModal(null)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={busy === 'dispose'}>
              Dispose asset
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={movementModal !== null}
        onClose={() => setMovementModal(null)}
        title={`Transfer ${movementModal?.row?.asset?.asset_code ?? ''}`}
        size="md"
      >
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            void transfer();
          }}
        >
          <div>
            <label className="mb-1 block text-sm font-medium text-text">Custodian</label>
            <Input
              value={movementForm.custodian}
              onChange={(event) => setMovementForm({ ...movementForm, custodian: event.target.value })}
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-text">Location</label>
            <Input
              value={movementForm.location}
              onChange={(event) => setMovementForm({ ...movementForm, location: event.target.value })}
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" type="button" onClick={() => setMovementModal(null)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={busy === 'transfer'}>
              Transfer custody
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}