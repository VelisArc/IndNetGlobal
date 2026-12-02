'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Banknote,
  RefreshCw,
  ShieldCheck,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { apiGet, apiPost, apiPatch, apiErrorMessage } from '@/lib/api';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { Toaster, toast } from 'sonner';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

type Pool = {
  id: string;
  code: string;
  name: string;
  poolType: string;
  status: string;
  baseCurrency: string;
  targetBalance: number;
  currentBalance?: number;
  autoSweep: boolean;
  createdAt: string;
};

type Account = {
  id: string;
  bankName: string;
  accountNumber: string;
  currency: string;
  accountRole: string;
  currentBalance: number;
  targetBalance: number;
};

type SweepCandidate = {
  accountId: string;
  accountNumber: string;
  bankName: string;
  currency: string;
  direction: string;
  amount: number;
  reason: string;
};

type LiquidityRow = {
  currency: string;
  totalBalance: number;
  availableBalance: number;
  accountCount: number;
};

const POOL_TYPES = [
  { label: 'Physical Concentration', value: 'physical' },
  { label: 'Notional Pooling', value: 'notional' },
];
const STATUSES = [
  { label: 'Active', value: 'active' },
  { label: 'Suspended', value: 'suspended' },
  { label: 'Closed', value: 'closed' },
];

function statusBadge(status: string) {
  const tone = status === 'active' ? 'default' : status === 'suspended' ? 'outline' : 'destructive';
  return <Badge variant={tone as any}>{status}</Badge>;
}

export default function CashPoolingPage() {
  const [pools, setPools] = useState<Pool[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [liquidity, setLiquidity] = useState<LiquidityRow[]>([]);
  const [candidates, setCandidates] = useState<SweepCandidate[]>([]);
  const [activePoolId, setActivePoolId] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState<any>({
    code: '',
    name: '',
    poolType: 'physical',
    baseCurrency: 'INR',
    targetBalance: '',
    minimumBalance: '',
    maximumBalance: '',
    sweepThreshold: '',
    sweepFrequency: 'daily',
    autoSweep: 'false',
    interestAllocation: 'false',
    notes: '',
  });
  const [openCreate, setOpenCreate] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [poolsRes, liqRes] = await Promise.all([
        apiGet<{ items: Pool[] }>('/api/v1/private/cash-pooling/pools'),
        apiGet<LiquidityRow[]>('/api/v1/private/cash-pooling/liquidity'),
      ]);
      setPools(poolsRes.items ?? []);
      setLiquidity(liqRes ?? []);
      if (poolsRes.items?.[0] && !activePoolId) {
        setActivePoolId(poolsRes.items[0].id);
        loadPoolAccounts(poolsRes.items[0].id);
      }
    } catch (error) {
      toast.error(apiErrorMessage(error));
    } finally {
      setLoading(false);
    }
  }, [activePoolId]);

  const loadPoolAccounts = async (poolId: string) => {
    try {
      const res = await apiGet<Account[]>(`/api/v1/private/cash-pooling/pools/${poolId}/accounts`);
      setAccounts(res ?? []);
      const candRes = await apiGet<{ candidates: SweepCandidate[] }>(
        `/api/v1/private/cash-pooling/sweeps/compute-candidates?poolId=${poolId}`,
      );
      setCandidates(candRes.candidates ?? []);
    } catch (error) {
      toast.error(apiErrorMessage(error));
    }
  };

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (activePoolId) loadPoolAccounts(activePoolId);
  }, [activePoolId, loadPoolAccounts]);

  const handleCreatePool = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiPost('/api/v1/private/cash-pooling/pools', {
        ...form,
        targetBalance: Number(form.targetBalance) || 0,
        minimumBalance: Number(form.minimumBalance) || 0,
        maximumBalance: Number(form.maximumBalance) || 0,
        sweepThreshold: Number(form.sweepThreshold) || 0,
        autoSweep: form.autoSweep === 'true',
        interestAllocation: form.interestAllocation === 'true',
      });
      setOpenCreate(false);
      setForm({ code: '', name: '', poolType: 'physical', baseCurrency: 'INR', targetBalance: '', minimumBalance: '', maximumBalance: '', sweepThreshold: '', sweepFrequency: 'daily', autoSweep: 'false', interestAllocation: 'false', notes: '' });
      toast.success('Cash pool created');
      load();
    } catch (error) {
      toast.error(apiErrorMessage(error));
    }
  };

  const handleSetStatus = async (id: string, status: string) => {
    try {
      await apiPatch(`/api/v1/private/cash-pooling/pools/${id}/status`, { status });
      toast.success(`Pool status set to ${status}`);
      load();
    } catch (error) {
      toast.error(apiErrorMessage(error));
    }
  };

  return (
    <div className="space-y-4">
      <Toaster />
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">Cash Pooling &amp; Liquidity</h1>
          <p className="text-muted-foreground">Concentrate balances, sweep liquidity and forecast cash across pools.</p>
        </div>
        <Button onClick={() => setOpenCreate(true)}>New Pool</Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card className="p-4">
          <div className="flex items-center gap-2">
            <Wallet className="h-5 w-5" />
            <span className="text-xs font-medium text-muted-foreground">Total Liquidity</span>
          </div>
          <div className="text-2xl font-bold mt-1">
            {liquidity.reduce((s, r) => s + r.totalBalance, 0).toLocaleString(undefined, {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            })}
          </div>
          <Badge variant="outline" className="mt-2">{liquidity.length} currencies</Badge>
        </Card>
        <Card className="p-4">
          <div className="flex items-center gap-2">
            <TrendingUp className="h-5 w-5" />
            <span className="text-xs font-medium text-muted-foreground">Active Pools</span>
          </div>
          <div className="text-2xl font-bold mt-1">{pools.filter((p) => p.status === 'active').length}</div>
          <Badge variant="outline" className="mt-2">{pools.length} total</Badge>
        </Card>
        <Card className="p-4">
          <div className="flex items-center gap-2">
            <Banknote className="h-5 w-5" />
            <span className="text-xs font-medium text-muted-foreground">Pending Sweeps</span>
          </div>
          <div className="text-2xl font-bold mt-1">{candidates.length}</div>
          <Badge variant="outline" className="mt-2">candidates</Badge>
        </Card>
        <Card className="p-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5" />
            <span className="text-xs font-medium text-muted-foreground">Accounts</span>
          </div>
          <div className="text-2xl font-bold mt-1">{accounts.length}</div>
          <Badge variant="outline" className="mt-2">pool members</Badge>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <div className="p-4 flex items-center gap-2">
            <ShieldCheck className="h-4 w-4" />
            <h2 className="font-semibold">Liquidity by Currency</h2>
          </div>
          <div className="overflow-x-auto p-4">
            {loading ? (
              <div className="h-32 flex items-center justify-center"><Skeleton className="h-8 w-32" /></div>
            ) : liquidity.length === 0 ? (
              <EmptyState />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Currency</TableHead>
                    <TableHead className="text-right">Total Balance</TableHead>
                    <TableHead className="text-right">Available</TableHead>
                    <TableHead className="text-right">Accounts</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {liquidity.map((r) => (
                    <TableRow key={r.currency}>
                      <TableCell>{r.currency}</TableCell>
                      <TableCell className="text-right">{r.totalBalance.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</TableCell>
                      <TableCell className="text-right">{r.availableBalance.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</TableCell>
                      <TableCell className="text-right">{r.accountCount}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </div>
        </Card>

        <Card>
          <div className="p-4 flex items-center gap-2">
            <RefreshCw className="h-4 w-4" />
            <h2 className="font-semibold">Sweep Candidates</h2>
          </div>
          <div className="overflow-x-auto p-4">
            {candidates.length === 0 ? (
              <p className="text-muted-foreground text-sm">Select an active pool to compute sweep candidates.</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Account</TableHead>
                    <TableHead className="text-right">Amount</TableHead>
                    <TableHead>Direction</TableHead>
                    <TableHead>Reason</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {candidates.map((c) => (
                    <TableRow key={c.accountId}>
                      <TableCell>{c.bankName} {c.accountNumber}</TableCell>
                      <TableCell className="text-right">{c.amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</TableCell>
                      <TableCell>{c.direction}</TableCell>
                      <TableCell className="text-sm">{c.reason}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card>
          <div className="p-4 flex items-center gap-2">
            <Banknote className="h-4 w-4" />
            <h2 className="font-semibold">Pools</h2>
          </div>
          <div className="overflow-x-auto p-4">
            {pools.length === 0 ? (
              <EmptyState />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Code</TableHead>
                    <TableHead>Name</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead className="text-right">Target</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Auto Sweep</TableHead>
                    <TableHead className="text-right">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pools.map((p) => (
                    <TableRow key={p.id} onClick={() => setActivePoolId(p.id)} className="cursor-pointer hover:bg-muted/50">
                      <TableCell className="font-mono">{p.code}</TableCell>
                      <TableCell>{p.name}</TableCell>
                      <TableCell>{p.poolType}</TableCell>
                      <TableCell className="text-right">{p.targetBalance.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</TableCell>
                      <TableCell>{statusBadge(p.status)}</TableCell>
                      <TableCell className="text-right">{p.autoSweep ? 'Yes' : 'No'}</TableCell>
                      <TableCell className="text-right">
                        <Button size="sm" onClick={(e) => { e.stopPropagation(); handleSetStatus(p.id, p.status === 'active' ? 'suspended' : 'active'); }}>
                          {p.status === 'active' ? 'Suspend' : 'Activate'}
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </div>
        </Card>

        <Card>
          <div className="p-4 flex items-center gap-2">
            <Wallet className="h-4 w-4" />
            <h2 className="font-semibold">Pool Accounts</h2>
          </div>
          <div className="overflow-x-auto p-4">
            {accounts.length === 0 ? (
              <p className="text-muted-foreground text-sm">Select a pool to view its accounts.</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Bank</TableHead>
                    <TableHead>Account</TableHead>
                    <TableHead>Currency</TableHead>
                    <TableHead>Role</TableHead>
                    <TableHead className="text-right">Balance</TableHead>
                    <TableHead className="text-right">Target</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {accounts.map((a) => (
                    <TableRow key={a.id}>
                      <TableCell>{a.bankName}</TableCell>
                      <TableCell className="font-mono text-sm">{a.accountNumber}</TableCell>
                      <TableCell>{a.currency}</TableCell>
                      <TableCell>{a.accountRole}</TableCell>
                      <TableCell className="text-right">{a.currentBalance.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</TableCell>
                      <TableCell className="text-right">{a.targetBalance.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </div>
        </Card>

        <Card>
          <div className="p-4">
            <h2 className="font-semibold mb-3">Create Cash Pool</h2>
            <form onSubmit={handleCreatePool} className="space-y-3" disabled={openCreate && false}>
              <div className="grid grid-cols-2 gap-3">
                <Input placeholder="Pool code (e.g. INR-MAIN)" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} />
                <Input placeholder="Pool name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Select value={form.poolType} onValueChange={(v) => setForm({ ...form, poolType: v })}>
                  {POOL_TYPES.map((o) => (
                    <Select.Item key={o.value} value={o.value}>{o.label}</Select.Item>
                  ))}
                </Select>
                <Select value={form.baseCurrency} onValueChange={(v) => setForm({ ...form, baseCurrency: v })}>
                  {[['INR', 'Indian Rupee'], ['USD', 'US Dollar'], ['EUR', 'Euro'], ['GBP', 'British Pound']].map(([v, l]) => (
                    <Select.Item key={v} value={v}>{l}</Select.Item>
                  ))}
                </Select>
              </div>
              <Input type="number" placeholder="Target balance" value={form.targetBalance} onChange={(e) => setForm({ ...form, targetBalance: e.target.value })} />
              <Input type="number" placeholder="Sweep threshold" value={form.sweepThreshold} onChange={(e) => setForm({ ...form, sweepThreshold: e.target.value })} />
              <div className="flex items-center gap-2">
                <input type="checkbox" checked={form.autoSweep === 'true'} onChange={(e) => setForm({ ...form, autoSweep: e.target.checked ? 'true' : 'false' })} />
                <label className="text-sm">Auto sweep</label>
              </div>
              <Textarea placeholder="Notes" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setOpenCreate(false)} disabled={loading}>Cancel</Button>
                <Button type="submit" disabled={loading} className="w-full">{loading ? 'Creating...' : 'Create Pool'}</Button>
              </div>
            </form>
          </div>
        </Card>
      </div>
    </div>
  );
}
