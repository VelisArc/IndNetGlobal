'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Calculator,
  DollarSign,
  Flag,
  Link2,
  RefreshCw,
  ShieldCheck,
  Target,
  TrendingUp,
} from '@/components/icons/lucide-fallback';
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

type Exposure = {
  id: string;
  code: string;
  description: string;
  exposureType: string;
  currency: string;
  amount: number;
  hedgedPercent: number;
  status: string;
  dueDate: string;
};

type Hedge = {
  id: string;
  code: string;
  instrumentType: string;
  hedgeType: string;
  currencyPair: string;
  notional: number;
  contractRate: number;
  status: string;
  maturityDate: string;
};

type Relationship = {
  id: string;
  exposureId: string;
  hedgeId: string;
  hedgeRatio: number;
  effectivenessPercent: number;
  effectivenessResult: string;
};

type MtM = {
  id: string;
  hedgeId: string;
  valuationDate: string;
  marketRate: number;
  mtmValue: number;
  unrealizedPl: number;
};

const EXPOSURE_TYPES = [
  { label: 'Receivable', value: 'receivable' },
  { label: 'Payable', value: 'payable' },
  { label: 'Forecast Transaction', value: 'forecast_transaction' },
  { label: 'Foreign Currency Loan', value: 'foreign_currency_loan' },
  { label: 'Net Investment', value: 'net_investment' },
];

const HEDGE_TYPES = [
  { label: 'Cash Flow', value: 'cash_flow' },
  { label: 'Fair Value', value: 'fair_value' },
  { label: 'Net Investment', value: 'net_investment' },
];

const INSTRUMENT_TYPES = [
  { label: 'Forward', value: 'forward' },
  { label: 'Option', value: 'option' },
  { label: 'Swap', value: 'swap' },
  { label: 'Futures', value: 'futures' },
  { label: 'Money Market', value: 'money_market' },
];

const EFFECTIVENESS_RESULTS = [
  { label: 'Effective', value: 'effective' },
  { label: 'Ineffective', value: 'ineffective' },
  { label: 'Watch', value: 'watch' },
];

const STATUSES = [
  { label: 'Open', value: 'open' },
  { label: 'Partially Hedged', value: 'partially_hedged' },
  { label: 'Fully Hedged', value: 'fully_hedged' },
  { label: 'Matured', value: 'matured' },
  { label: 'Closed', value: 'closed' },
];

const HEDGE_STATUSES = [
  { label: 'Open', value: 'open' },
  { label: 'Settled', value: 'settled' },
  { label: 'Matured', value: 'matured' },
  { label: 'Cancelled', value: 'cancelled' },
];

function statusBadge(status: string, isHedge = false) {
  const map: Record<string, any> = {
    open: 'default',
    active: 'default',
    settled: 'default',
    matured: 'secondary',
    cancelled: 'destructive',
    fully_hedged: 'default',
    partially_hedged: 'outline',
    closed: 'destructive',
  };
  return <Badge variant={map[status] || 'outline' as any}>{status.replace('_', ' ')}</Badge>;
}

function effBadge(result: string) {
  const map: Record<string, any> = {
    effective: 'default',
    ineffective: 'destructive',
    watch: 'outline',
  };
  return <Badge variant={map[result] || 'outline' as any}>{result}</Badge>;
}

export default function FxHedgingPage() {
  const [exposures, setExposures] = useState<Exposure[]>([]);
  const [hedges, setHedges] = useState<Hedge[]>([]);
  const [relationships, setRelationships] = useState<Relationship[]>([]);
  const [mtm, setMtm] = useState<MtM[]>([]);
  const [dashboard, setDashboard] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [exposureForm, setExposureForm] = useState<any>({
    code: '',
    description: '',
    exposureType: 'receivable',
    currency: 'USD',
    amount: '',
    functionalAmount: '',
    transactionDate: new Date().toISOString().slice(0, 10),
    dueDate: new Date(Date.now() + 30*86400000).toISOString().slice(0, 10),
    baseCurrency: 'INR',
    spotRate: '83',
  });
  const [hedgeForm, setHedgeForm] = useState<any>({
    code: '',
    hedgeType: 'cash_flow',
    instrumentType: 'forward',
    currencyPair: 'USD/INR',
    notional: '',
    contractRate: '',
    spotRateAtInitiation: '83',
    tradeDate: new Date().toISOString().slice(0, 10),
    maturityDate: new Date(Date.now() + 90*86400000).toISOString().slice(0, 10),
    counterparty: '',
    notes: '',
  });
  const [relForm, setRelForm] = useState<any>({
    exposureId: '',
    hedgeId: '',
    hedgeRatio: '100',
  });
  const [openExposure, setOpenExposure] = useState(false);
  const [openHedge, setOpenHedge] = useState(false);
  const [openRel, setOpenRel] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [dashRes, expRes, hedRes] = await Promise.all([
        apiGet<any>('/api/v1/private/fx-hedging/dashboard'),
        apiGet<{ items: Exposure[] }>('/api/v1/private/fx-hedging/exposures'),
        apiGet<{ items: Hedge[] }>('/api/v1/private/fx-hedging/hedges'),
      ]);
      setDashboard(dashRes);
      setExposures(expRes.items ?? []);
      setHedges(hedRes.items ?? []);
    } catch (error) {
      toast.error(apiErrorMessage(error));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleCreateExposure = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiPost('/api/v1/private/fx-hedging/exposures', {
        ...exposureForm,
        amount: Number(exposureForm.amount),
        functionalAmount: Number(exposureForm.functionalAmount),
        spotRate: Number(exposureForm.spotRate),
      });
      setOpenExposure(false);
      setExposureForm({ code: '', description: '', exposureType: 'receivable', currency: 'USD', amount: '', functionalAmount: '', transactionDate: new Date().toISOString().slice(0, 10), dueDate: new Date(Date.now() + 30*86400000).toISOString().slice(0, 10), baseCurrency: 'INR', spotRate: '83' });
      toast.success('Exposure created');
      load();
    } catch (error) {
      toast.error(apiErrorMessage(error));
    }
  };

  const handleCreateHedge = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiPost('/api/v1/private/fx-hedging/hedges', {
        ...hedgeForm,
        notional: Number(hedgeForm.notional),
        contractRate: Number(hedgeForm.contractRate),
        spotRateAtInitiation: Number(hedgeForm.spotRateAtInitiation),
      });
      setOpenHedge(false);
      setHedgeForm({ code: '', hedgeType: 'cash_flow', instrumentType: 'forward', currencyPair: 'USD/INR', notional: '', contractRate: '', spotRateAtInitiation: '83', tradeDate: new Date().toISOString().slice(0, 10), maturityDate: new Date(Date.now() + 90*86400000).toISOString().slice(0, 10), counterparty: '', notes: '' });
      toast.success('Hedge created');
      load();
    } catch (error) {
      toast.error(apiErrorMessage(error));
    }
  };

  const handleCreateRelationship = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiPost('/api/v1/private/fx-hedging/relationships', {
        exposureId: relForm.exposureId,
        hedgeId: relForm.hedgeId,
        hedgeRatio: Number(relForm.hedgeRatio),
      });
      setOpenRel(false);
      setRelForm({ exposureId: '', hedgeId: '', hedgeRatio: '100' });
      toast.success('Relationship created');
      load();
    } catch (error) {
      toast.error(apiErrorMessage(error));
    }
  };

  const unhedged = exposures.filter((e) => (e.hedgedPercent || 0) < 100);
  const openHedgesList = hedges.filter((h) => h.status === 'open');

  return (
    <div className="space-y-4">
      <Toaster />
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">FX Hedging & Exposure</h1>
          <p className="text-muted-foreground">Track exposures, hedge instruments, effectiveness tests and MTM valuations.</p>
        </div>
        <div className="flex gap-2">
          <Button onClick={() => setOpenExposure(true)}>New Exposure</Button>
          <Button onClick={() => setOpenHedge(true)}>New Hedge</Button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card className="p-4">
          <div className="flex items-center gap-2">
            <Target className="h-5 w-5" />
            <span className="text-xs font-medium text-muted-foreground">Total Exposure</span>
          </div>
          <div className="text-2xl font-bold mt-1">
            {dashboard?.totalExposureAmount?.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) || '0.00'}
          </div>
          <Badge variant="outline" className="mt-2">{exposures.length} exposures</Badge>
        </Card>
        <Card className="p-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5" />
            <span className="text-xs font-medium text-muted-foreground">Fully Hedged</span>
          </div>
          <div className="text-2xl font-bold mt-1">{dashboard?.fullyHedged || 0}</div>
          <Badge variant="outline" className="mt-2">{unhedged.length} need hedging</Badge>
        </Card>
        <Card className="p-4">
          <div className="flex items-center gap-2">
            <Link2 className="h-5 w-5" />
            <span className="text-xs font-medium text-muted-foreground">Open Hedges</span>
          </div>
          <div className="text-2xl font-bold mt-1">{dashboard?.openHedges || 0}</div>
          <Badge variant="outline" className="mt-2">{hedges.length} total</Badge>
        </Card>
        <Card className="p-4">
          <div className="flex items-center gap-2">
            <TrendingUp className="h-5 w-5" />
            <span className="text-xs font-medium text-muted-foreground">Unrealized P&L</span>
          </div>
          <div className="text-2xl font-bold mt-1 text-blue-600">
            {dashboard?.totalUnrealizedPl?.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) || '0.00'}
          </div>
          <Badge variant="outline" className="mt-2">MTM</Badge>
        </Card>
      </div>

      <Tabs defaultValue="exposures" className="space-y-4">
        <TabsList>
          <TabsTrigger value="exposures">Exposures</TabsTrigger>
          <TabsTrigger value="hedges">Hedges</TabsTrigger>
          <TabsTrigger value="relationships">Relationships</TabsTrigger>
          <TabsTrigger value="mtm">Mark-to-Market</TabsTrigger>
        </TabsList>

        <TabsContent value="exposures">
          <Card>
            <div className="p-4">
              <h2 className="font-semibold mb-3">Create Exposure</h2>
              <form onSubmit={handleCreateExposure} className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <Input placeholder="Code (e.g. EXP-USD-001)" value={exposureForm.code} onChange={(e) => setExposureForm({ ...exposureForm, code: e.target.value })} />
                  <Input placeholder="Description" value={exposureForm.description} onChange={(e) => setExposureForm({ ...exposureForm, description: e.target.value })} />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <Select value={exposureForm.exposureType} onValueChange={(v) => setExposureForm({ ...exposureForm, exposureType: v })}>
                    {EXPOSURE_TYPES.map((o) => <Select.Item key={o.value} value={o.value}>{o.label}</Select.Item>)}
                  </Select>
                  <Select value={exposureForm.currency} onValueChange={(v) => setExposureForm({ ...exposureForm, currency: v })}>
                    {[['USD','USD'],['EUR','EUR'],['GBP','GBP'],['JPY','JPY'],['INR','INR']].map(([v,l]) => <Select.Item key={v} value={v}>{l}</Select.Item>)}
                  </Select>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <Input type="number" step="0.01" placeholder="Amount" value={exposureForm.amount} onChange={(e) => setExposureForm({ ...exposureForm, amount: e.target.value })} />
                  <Input type="number" step="0.01" placeholder="Functional amount" value={exposureForm.functionalAmount} onChange={(e) => setExposureForm({ ...exposureForm, functionalAmount: e.target.value })} />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <Input type="date" value={exposureForm.transactionDate} onChange={(e) => setExposureForm({ ...exposureForm, transactionDate: e.target.value })} />
                  <Input type="date" value={exposureForm.dueDate} onChange={(e) => setExposureForm({ ...exposureForm, dueDate: e.target.value })} />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <Input placeholder="Base currency" value={exposureForm.baseCurrency} onChange={(e) => setExposureForm({ ...exposureForm, baseCurrency: e.target.value })} />
                  <Input type="number" step="0.000001" placeholder="Spot rate" value={exposureForm.spotRate} onChange={(e) => setExposureForm({ ...exposureForm, spotRate: e.target.value })} />
                </div>
                <div className="flex justify-end gap-2">
                  <Button type="button" variant="outline" onClick={() => setOpenExposure(false)}>Cancel</Button>
                  <Button type="submit">Create</Button>
                </div>
              </form>
            </div>
          </Card>

          <Card>
            <div className="overflow-x-auto p-4">
              {exposures.length === 0 ? <EmptyState /> : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Code</TableHead>
                      <TableHead>Description</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead>Currency</TableHead>
                      <TableHead className="text-right">Amount</TableHead>
                      <TableHead>Hedged %</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Due Date</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {exposures.map((e) => (
                      <TableRow key={e.id}>
                        <TableCell className="font-mono">{e.code}</TableCell>
                        <TableCell>{e.description}</TableCell>
                        <TableCell>{e.exposureType}</TableCell>
                        <TableCell>{e.currency}</TableCell>
                        <TableCell className="text-right">{e.amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</TableCell>
                        <TableCell>{e.hedgedPercent.toFixed(2)}%</TableCell>
                        <TableCell>{statusBadge(e.status)}</TableCell>
                        <TableCell>{e.dueDate.slice(0,10)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </div>
          </Card>
        </TabsContent>

        <TabsContent value="hedges">
          <Card>
            <div className="p-4">
              <h2 className="font-semibold mb-3">Create Hedge</h2>
              <form onSubmit={handleCreateHedge} className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <Input placeholder="Code (e.g. HED-FWD-001)" value={hedgeForm.code} onChange={(e) => setHedgeForm({ ...hedgeForm, code: e.target.value })} />
                  <Select value={hedgeForm.hedgeType} onValueChange={(v) => setHedgeForm({ ...hedgeForm, hedgeType: v })}>
                    {HEDGE_TYPES.map((o) => <Select.Item key={o.value} value={o.value}>{o.label}</Select.Item>)}
                  </Select>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <Select value={hedgeForm.instrumentType} onValueChange={(v) => setHedgeForm({ ...hedgeForm, instrumentType: v })}>
                    {INSTRUMENT_TYPES.map((o) => <Select.Item key={o.value} value={o.value}>{o.label}</Select.Item>)}
                  </Select>
                  <Select value={hedgeForm.currencyPair} onValueChange={(v) => setHedgeForm({ ...hedgeForm, currencyPair: v })}>
                    {[['USD/INR','USD/INR'],['EUR/INR','EUR/INR'],['GBP/INR','GBP/INR'],['USD/EUR','USD/EUR']].map(([v,l]) => <Select.Item key={v} value={v}>{l}</Select.Item>)}
                  </Select>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <Input type="number" step="0.01" placeholder="Notional" value={hedgeForm.notional} onChange={(e) => setHedgeForm({ ...hedgeForm, notional: e.target.value })} />
                  <Input type="number" step="0.000001" placeholder="Contract rate" value={hedgeForm.contractRate} onChange={(e) => setHedgeForm({ ...hedgeForm, contractRate: e.target.value })} />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <Input type="number" step="0.000001" placeholder="Spot rate at initiation" value={hedgeForm.spotRateAtInitiation} onChange={(e) => setHedgeForm({ ...hedgeForm, spotRateAtInitiation: e.target.value })} />
                  <Input placeholder="Counterparty" value={hedgeForm.counterparty} onChange={(e) => setHedgeForm({ ...hedgeForm, counterparty: e.target.value })} />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <Input type="date" value={hedgeForm.tradeDate} onChange={(e) => setHedgeForm({ ...hedgeForm, tradeDate: e.target.value })} />
                  <Input type="date" value={hedgeForm.maturityDate} onChange={(e) => setHedgeForm({ ...hedgeForm, maturityDate: e.target.value })} />
                </div>
                <Textarea placeholder="Notes" value={hedgeForm.notes} onChange={(e) => setHedgeForm({ ...hedgeForm, notes: e.target.value })} />
                <div className="flex justify-end gap-2">
                  <Button type="button" variant="outline" onClick={() => setOpenHedge(false)}>Cancel</Button>
                  <Button type="submit">Create</Button>
                </div>
              </form>
            </div>
          </Card>

          <Card>
            <div className="overflow-x-auto p-4">
              {hedges.length === 0 ? <EmptyState /> : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Code</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead>Instrument</TableHead>
                      <TableHead>Pair</TableHead>
                      <TableHead className="text-right">Notional</TableHead>
                      <TableHead className="text-right">Contract Rate</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Maturity</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {hedges.map((h) => (
                      <TableRow key={h.id}>
                        <TableCell className="font-mono">{h.code}</TableCell>
                        <TableCell>{h.hedgeType}</TableCell>
                        <TableCell>{h.instrumentType}</TableCell>
                        <TableCell>{h.currencyPair}</TableCell>
                        <TableCell className="text-right">{h.notional.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</TableCell>
                        <TableCell className="text-right">{h.contractRate.toFixed(6)}</TableCell>
                        <TableCell>{statusBadge(h.status, true)}</TableCell>
                        <TableCell>{h.maturityDate.slice(0,10)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </div>
          </Card>
        </TabsContent>

        <TabsContent value="relationships">
          <Card>
            <div className="p-4">
              <h2 className="font-semibold mb-3">Link Exposure to Hedge</h2>
              <form onSubmit={handleCreateRelationship} className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <Select value={relForm.exposureId} onValueChange={(v) => setRelForm({ ...relForm, exposureId: v })}>
                    <Select.Item value="" disabled>Select exposure</Select.Item>
                    {unhedged.map((e) => <Select.Item key={e.id} value={e.id}>{e.code} — {e.description} ({e.currency} {e.amount})</Select.Item>)}
                  </Select>
                  <Select value={relForm.hedgeId} onValueChange={(v) => setRelForm({ ...relForm, hedgeId: v })}>
                    <Select.Item value="" disabled>Select hedge</Select.Item>
                    {openHedgesList.map((h) => <Select.Item key={h.id} value={h.id}>{h.code} — {h.currencyPair} {h.notional}</Select.Item>)}
                  </Select>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <Input type="number" min="0" max="100" placeholder="Hedge ratio %" value={relForm.hedgeRatio} onChange={(e) => setRelForm({ ...relForm, hedgeRatio: e.target.value })} />
                </div>
                <div className="flex justify-end gap-2">
                  <Button type="button" variant="outline" onClick={() => setOpenRel(false)}>Cancel</Button>
                  <Button type="submit" disabled={!relForm.exposureId || !relForm.hedgeId}>Link</Button>
                </div>
              </form>
            </div>
          </Card>

          <Card>
            <div className="overflow-x-auto p-4">
              {relationships.length === 0 ? <EmptyState /> : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Exposure</TableHead>
                      <TableHead>Hedge</TableHead>
                      <TableHead className="text-right">Ratio</TableHead>
                      <TableHead className="text-right">Effectiveness %</TableHead>
                      <TableHead>Result</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {relationships.map((r) => (
                      <TableRow key={r.id}>
                        <TableCell className="font-mono">{r.exposureId.slice(0,8)}</TableCell>
                        <TableCell className="font-mono">{r.hedgeId.slice(0,8)}</TableCell>
                        <TableCell className="text-right">{r.hedgeRatio}%</TableCell>
                        <TableCell className="text-right">{r.effectivenessPercent?.toFixed(2) || '—'}</TableCell>
                        <TableCell>{effBadge(r.effectivenessResult)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </div>
          </Card>
        </TabsContent>

        <TabsContent value="mtm">
          <Card>
            <div className="overflow-x-auto p-4">
              {mtm.length === 0 ? <EmptyState /> : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Hedge</TableHead>
                      <TableHead>Valuation Date</TableHead>
                      <TableHead className="text-right">Market Rate</TableHead>
                      <TableHead className="text-right">MTM Value</TableHead>
                      <TableHead className="text-right">Unrealized P&L</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {mtm.map((m) => (
                      <TableRow key={m.id}>
                        <TableCell className="font-mono">{m.hedgeId.slice(0,8)}</TableCell>
                        <TableCell>{m.valuationDate.slice(0,10)}</TableCell>
                        <TableCell className="text-right">{m.marketRate.toFixed(6)}</TableCell>
                        <TableCell className="text-right">{m.mtmValue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</TableCell>
                        <TableCell className="text-right">{m.unrealizedPl.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </div>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}