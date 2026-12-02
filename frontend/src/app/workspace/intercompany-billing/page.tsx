'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Landmark,
  RefreshCw,
  Plus,
  FileSpreadsheet,
  Calculator,
  Scale,
  ArrowLeftRight,
  CheckCircle2,
  Wallet,
} from '@/components/icons/lucide-fallback';
import { apiGet, apiPost, apiPatch, apiPut, apiErrorMessage } from '@/lib/api';
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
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

interface IcSummary {
  agreements: number;
  active_agreements: number;
  transactions: number;
  confirmed_transactions: number;
  transfer_total: number;
  margin_total: number;
  margin_pct: number;
  unsettled_margin: number;
}

interface IcAgreement {
  id: string;
  code: string;
  name: string;
  seller_entity: string;
  buyer_entity: string;
  pricing_method: string;
  markup_pct: number;
  tax_pct: number;
  currency: string;
  status: string;
  effective_from: string | null;
  effective_to: string | null;
}

interface IcTransaction {
  id: string;
  transaction_number: string;
  seller_entity: string;
  buyer_entity: string;
  sku: string;
  quantity: number;
  cost_amount: number;
  transfer_price: number;
  margin_amount: number;
  total_amount: number;
  transaction_date: string;
  status: string;
  settlement_id: string | null;
}

interface IcSettlement {
  id: string;
  settlement_number: string;
  period: string;
  transaction_count: number;
  transfer_total: number;
  margin_total: number;
  total_amount: number;
  status: string;
}

interface IcElimination {
  id: string;
  elimination_type: string;
  transaction_number: string;
  amount: number;
  unrealised_pct: number;
  currency: string;
}

interface QuoteResult {
  pricing_method: string;
  unit_price: number;
  line_cost: number;
  line_price: number;
  tax_amount: number;
  line_total: number;
  margin_amount: number;
  margin_pct: number;
  below_floor: boolean;
}

const STATUS_VARIANT: Record<string, 'default' | 'secondary' | 'destructive' | 'outline'> = {
  draft: 'outline',
  active: 'default',
  confirmed: 'default',
  suspended: 'secondary',
  terminated: 'destructive',
  settled: 'default',
  paid: 'default',
  disputed: 'destructive',
  cancelled: 'secondary',
  eliminated: 'secondary',
};

function formatMoney(value: number | string, currency = 'INR'): string {
  const amount = Number(value) || 0;
  return `${currency} ${amount.toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
}

export default function IntercompanyBillingPage() {
  const [summary, setSummary] = useState<IcSummary | null>(null);
  const [agreements, setAgreements] = useState<IcAgreement[]>([]);
  const [transactions, setTransactions] = useState<IcTransaction[]>([]);
  const [settlements, setSettlements] = useState<IcSettlement[]>([]);
  const [eliminations, setEliminations] = useState<IcElimination[]>([]);
  const [loading, setLoading] = useState(true);
  const [quote, setQuote] = useState<QuoteResult | null>(null);
  const [quoteForm, setQuoteForm] = useState({
    agreement_id: '',
    sku: '',
    quantity: '',
    unit_cost: '',
    unit_market: '',
    transaction_date: new Date().toISOString().slice(0, 10),
  });
  const [settlementPeriod, setSettlementPeriod] = useState(() => new Date().toISOString().slice(0, 7));

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [summaryRow, agreementRows, transactionRows, settlementRows, eliminationRows] = await Promise.all([
        apiGet<IcSummary>('/private/intercompany/summary'),
        apiGet<IcAgreement[]>('/private/intercompany/agreements'),
        apiGet<IcTransaction[]>('/private/intercompany/transactions?limit=100'),
        apiGet<IcSettlement[]>('/private/intercompany/settlements?limit=50'),
        apiGet<IcElimination[]>('/private/intercompany/eliminations?limit=50'),
      ]);
      setSummary(summaryRow);
      setAgreements(Array.isArray(agreementRows) ? agreementRows : []);
      setTransactions(Array.isArray(transactionRows) ? transactionRows : []);
      setSettlements(Array.isArray(settlementRows) ? settlementRows : []);
      setEliminations(Array.isArray(eliminationRows) ? eliminationRows : []);
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to load intercompany billing'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const activeAgreements = useMemo(() => agreements.filter((item) => item.status === 'active'), [agreements]);

  const runQuote = useCallback(async () => {
    try {
      const result = await apiPost<QuoteResult>('/private/intercompany/transactions/quote', {
        ...quoteForm,
        quantity: Number(quoteForm.quantity),
        unit_cost: Number(quoteForm.unit_cost),
        unit_market: quoteForm.unit_market ? Number(quoteForm.unit_market) : undefined,
      });
      setQuote(result);
      if (result.below_floor) {
        toast.error('Computed price is below the configured floor');
      } else {
        toast.success('Price computed');
      }
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Pricing failed'));
    }
  }, [quoteForm]);

  const createTransaction = useCallback(async () => {
    try {
      await apiPost('/private/intercompany/transactions', {
        ...quoteForm,
        quantity: Number(quoteForm.quantity),
        unit_cost: Number(quoteForm.unit_cost),
        unit_market: quoteForm.unit_market ? Number(quoteForm.unit_market) : undefined,
      });
      toast.success('Mirrored transaction created');
      setQuote(null);
      await load();
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Could not create the transaction'));
    }
  }, [quoteForm, load]);

  const confirmTransaction = useCallback(
    async (id: string) => {
      try {
        await apiPut(`/private/intercompany/transactions/${id}/status`, { status: 'confirmed' });
        toast.success('Transaction confirmed');
        await load();
      } catch (err) {
        toast.error(apiErrorMessage(err, 'Confirmation failed'));
      }
    },
    [load],
  );

  const createSettlement = useCallback(async () => {
    try {
      await apiPost('/private/intercompany/settlements', { period: settlementPeriod });
      toast.success(`Settlement created for ${settlementPeriod}`);
      await load();
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Could not create the settlement'));
    }
  }, [settlementPeriod, load]);

  const confirmSettlement = useCallback(
    async (id: string, status: string) => {
      try {
        await apiPut(`/private/intercompany/settlements/${id}/status`, { status });
        toast.success(`Settlement ${status}`);
        await load();
      } catch (err) {
        toast.error(apiErrorMessage(err, 'Settlement update failed'));
      }
    },
    [load],
  );

  const setAgreementStatus = useCallback(
    async (id: string, status: string) => {
      try {
        await apiPut(`/private/intercompany/agreements/${id}/status`, { status });
        toast.success(`Agreement ${status}`);
        await load();
      } catch (err) {
        toast.error(apiErrorMessage(err, 'Agreement update failed'));
      }
    },
    [load],
  );

  if (loading && !summary) {
    return (
      <div className="p-6">
        <Toaster />
        <Skeleton className="h-8 w-64 mb-4" />
        <Skeleton className="h-32 w-full" />
      </div>
    );
  }

  return (
    <div className="p-6">
      <Toaster />
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Intercompany Billing</h1>
          <p className="text-muted-foreground">
            Transfer-pricing agreements, mirrored transactions, period settlements and consolidation eliminations.
          </p>
        </div>
        <Button variant="outline" onClick={load}>
          <RefreshCw size={16} className="mr-2" /> Refresh
        </Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Active agreements</CardDescription>
            <CardTitle className="text-2xl">{summary?.active_agreements ?? 0}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Confirmed transactions</CardDescription>
            <CardTitle className="text-2xl">{summary?.confirmed_transactions ?? 0}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Transfer total</CardDescription>
            <CardTitle className="text-2xl">{formatMoney(summary?.transfer_total ?? 0)}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Unsettled margin</CardDescription>
            <CardTitle className="text-2xl text-amber-600">{formatMoney(summary?.unsettled_margin ?? 0)}</CardTitle>
          </CardHeader>
        </Card>
      </div>

      <Tabs defaultValue="transactions">
        <TabsList>
          <TabsTrigger value="transactions">
            <ArrowLeftRight size={16} className="mr-2" /> Transactions
          </TabsTrigger>
          <TabsTrigger value="agreements">
            <Landmark size={16} className="mr-2" /> Agreements
          </TabsTrigger>
          <TabsTrigger value="settlements">
            <Wallet size={16} className="mr-2" /> Settlements
          </TabsTrigger>
          <TabsTrigger value="eliminations">
            <Scale size={16} className="mr-2" /> Eliminations
          </TabsTrigger>
        </TabsList>

        <TabsContent value="transactions" className="mt-4 space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Price a mirrored sale</CardTitle>
              <CardDescription>
                The agreement's pricing method and per-SKU price rules decide the transfer price.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-1 md:grid-cols-6 gap-3">
              <select
                className="h-10 rounded-md border border-input bg-background px-3 text-sm md:col-span-2"
                value={quoteForm.agreement_id}
                onChange={(event) => setQuoteForm({ ...quoteForm, agreement_id: event.target.value })}
              >
                <option value="">Select an agreement</option>
                {activeAgreements.map((agreement) => (
                  <option key={agreement.id} value={agreement.id}>
                    {agreement.code} · {agreement.seller_entity} → {agreement.buyer_entity}
                  </option>
                ))}
              </select>
              <Input
                placeholder="SKU"
                value={quoteForm.sku}
                onChange={(event) => setQuoteForm({ ...quoteForm, sku: event.target.value })}
              />
              <Input
                type="number"
                placeholder="Qty"
                value={quoteForm.quantity}
                onChange={(event) => setQuoteForm({ ...quoteForm, quantity: event.target.value })}
              />
              <Input
                type="number"
                placeholder="Unit cost"
                value={quoteForm.unit_cost}
                onChange={(event) => setQuoteForm({ ...quoteForm, unit_cost: event.target.value })}
              />
              <Input
                type="number"
                placeholder="Market price"
                value={quoteForm.unit_market}
                onChange={(event) => setQuoteForm({ ...quoteForm, unit_market: event.target.value })}
              />
              <div className="md:col-span-6 flex flex-wrap gap-2">
                <Button variant="outline" onClick={runQuote}>
                  <Calculator size={16} className="mr-2" /> Quote
                </Button>
                <Button onClick={createTransaction}>
                  <Plus size={16} className="mr-2" /> Create transaction
                </Button>
              </div>
              {quote && (
                <div className="md:col-span-6 grid grid-cols-2 md:grid-cols-4 gap-3 rounded-md border p-3 text-sm">
                  <div>
                    <span className="text-muted-foreground">Method</span>
                    <div className="font-medium">{quote.pricing_method}</div>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Unit price</span>
                    <div className="font-medium">{formatMoney(quote.unit_price)}</div>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Line total</span>
                    <div className="font-medium">{formatMoney(quote.line_total)}</div>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Margin</span>
                    <div className="font-medium">
                      {formatMoney(quote.margin_amount)} ({quote.margin_pct}%)
                    </div>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Mirrored transactions</CardTitle>
            </CardHeader>
            <CardContent>
              {transactions.length === 0 ? (
                <EmptyState title="No transactions" description="Create a transaction to mirror a sale between entities." />
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Number</TableHead>
                      <TableHead>Route</TableHead>
                      <TableHead>SKU</TableHead>
                      <TableHead>Transfer</TableHead>
                      <TableHead>Margin</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Action</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {transactions.map((transaction) => (
                      <TableRow key={transaction.id}>
                        <TableCell className="font-mono text-xs">{transaction.transaction_number}</TableCell>
                        <TableCell>
                          {transaction.seller_entity} → {transaction.buyer_entity}
                        </TableCell>
                        <TableCell>
                          {transaction.sku} × {transaction.quantity}
                        </TableCell>
                        <TableCell>{formatMoney(transaction.transfer_price)}</TableCell>
                        <TableCell>{formatMoney(transaction.margin_amount)}</TableCell>
                        <TableCell>
                          <Badge variant={STATUS_VARIANT[transaction.status] || 'secondary'}>{transaction.status}</Badge>
                        </TableCell>
                        <TableCell>
                          {transaction.status === 'draft' && (
                            <Button size="sm" variant="outline" onClick={() => confirmTransaction(transaction.id)}>
                              <CheckCircle2 size={14} className="mr-1" /> Confirm
                            </Button>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="agreements" className="mt-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {agreements.map((agreement) => (
              <Card key={agreement.id}>
                <CardHeader className="pb-2">
                  <div className="flex items-center gap-2">
                    <CardTitle className="text-base">{agreement.code}</CardTitle>
                    <Badge variant={STATUS_VARIANT[agreement.status] || 'secondary'}>{agreement.status}</Badge>
                  </div>
                  <CardDescription>{agreement.name}</CardDescription>
                </CardHeader>
                <CardContent className="text-sm space-y-1">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Entities</span>
                    <span className="font-medium">
                      {agreement.seller_entity} → {agreement.buyer_entity}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Pricing method</span>
                    <span className="font-medium">{agreement.pricing_method}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Markup / tax</span>
                    <span className="font-medium">
                      {agreement.markup_pct}% / {agreement.tax_pct}%
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Window</span>
                    <span className="font-medium">
                      {agreement.effective_from ?? 'open'} → {agreement.effective_to ?? 'open'}
                    </span>
                  </div>
                  <div className="flex gap-2 pt-2">
                    {agreement.status === 'draft' && (
                      <Button size="sm" onClick={() => setAgreementStatus(agreement.id, 'active')}>
                        Activate
                      </Button>
                    )}
                    {agreement.status === 'active' && (
                      <Button size="sm" variant="outline" onClick={() => setAgreementStatus(agreement.id, 'suspended')}>
                        Suspend
                      </Button>
                    )}
                    {agreement.status === 'suspended' && (
                      <Button size="sm" onClick={() => setAgreementStatus(agreement.id, 'active')}>
                        Resume
                      </Button>
                    )}
                    {agreement.status !== 'terminated' && (
                      <Button size="sm" variant="destructive" onClick={() => setAgreementStatus(agreement.id, 'terminated')}>
                        Terminate
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            ))}
            {agreements.length === 0 && (
              <EmptyState title="No agreements" description="Transfer-pricing agreements govern entity-to-entity sales." />
            )}
          </div>
        </TabsContent>

        <TabsContent value="settlements" className="mt-4 space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Create a settlement batch</CardTitle>
              <CardDescription>
                Every confirmed, unsettled transaction of the period is batched and marked settled.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-3">
              <Input
                className="max-w-40"
                placeholder="YYYY-MM"
                value={settlementPeriod}
                onChange={(event) => setSettlementPeriod(event.target.value)}
              />
              <Button onClick={createSettlement}>
                <FileSpreadsheet size={16} className="mr-2" /> Create settlement
              </Button>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Settlement batches</CardTitle>
            </CardHeader>
            <CardContent>
              {settlements.length === 0 ? (
                <EmptyState title="No settlements" description="Settle a period to reconcile intercompany balances." />
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Number</TableHead>
                      <TableHead>Period</TableHead>
                      <TableHead>Transactions</TableHead>
                      <TableHead>Transfer</TableHead>
                      <TableHead>Total</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Action</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {settlements.map((settlement) => (
                      <TableRow key={settlement.id}>
                        <TableCell className="font-mono text-xs">{settlement.settlement_number}</TableCell>
                        <TableCell>{settlement.period}</TableCell>
                        <TableCell>{settlement.transaction_count}</TableCell>
                        <TableCell>{formatMoney(settlement.transfer_total)}</TableCell>
                        <TableCell>{formatMoney(settlement.total_amount)}</TableCell>
                        <TableCell>
                          <Badge variant={STATUS_VARIANT[settlement.status] || 'secondary'}>{settlement.status}</Badge>
                        </TableCell>
                        <TableCell>
                          {settlement.status === 'draft' && (
                            <Button size="sm" variant="outline" onClick={() => confirmSettlement(settlement.id, 'confirmed')}>
                              Confirm
                            </Button>
                          )}
                          {settlement.status === 'confirmed' && (
                            <Button size="sm" onClick={() => confirmSettlement(settlement.id, 'paid')}>
                              Mark paid
                            </Button>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="eliminations" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle>Consolidation eliminations</CardTitle>
              <CardDescription>Intercompany profit still in inventory is reversed on consolidation.</CardDescription>
            </CardHeader>
            <CardContent>
              {eliminations.length === 0 ? (
                <EmptyState title="No eliminations" description="Post an elimination to remove intercompany profit from consolidated results." />
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Type</TableHead>
                      <TableHead>Transaction</TableHead>
                      <TableHead>Amount</TableHead>
                      <TableHead>Unrealised share</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {eliminations.map((elimination) => (
                      <TableRow key={elimination.id}>
                        <TableCell>
                          <Badge variant="outline">{elimination.elimination_type}</Badge>
                        </TableCell>
                        <TableCell className="font-mono text-xs">{elimination.transaction_number || '—'}</TableCell>
                        <TableCell>{formatMoney(elimination.amount, elimination.currency)}</TableCell>
                        <TableCell>{elimination.unrealised_pct}%</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}