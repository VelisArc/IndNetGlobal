'use client';

import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/data-table';
import { BadgeDollarSign, RefreshCw, Plus, TrendingUp, Users, Wallet } from 'lucide-react';

const money = (v: any) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(Number(v || 0));

const statusVariant = (s: string): 'default' | 'secondary' | 'destructive' | 'outline' => {
  if (['paid', 'accepted'].includes(s)) return 'default';
  if (['offered'].includes(s)) return 'secondary';
  if (['declined', 'expired'].includes(s)) return 'destructive';
  return 'outline';
};

export default function DynamicDiscountingPage() {
  const [tab, setTab] = useState('overview');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [summary, setSummary] = useState<any>({});
  const [programs, setPrograms] = useState<any[]>([]);
  const [offers, setOffers] = useState<any[]>([]);
  const [suppliers, setSuppliers] = useState<any[]>([]);
  const [payments, setPayments] = useState<any[]>([]);
  const [forecast, setForecast] = useState<any>({});
  const [programForm, setProgramForm] = useState({
    name: '', currency: 'INR', min_annualized_return: '15', min_discount_pct: '0.5',
    max_discount_pct: '5', min_days_early: '1', max_days_early: '90', budget: '',
  });
  const [offerForm, setOfferForm] = useState({
    program_id: '', supplier_id: '', supplier_name: '', invoice_number: '',
    invoice_amount: '', invoice_date: '', due_date: '',
  });

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const paths = [
        '/private/dynamic-discounting/analytics/summary',
        '/private/dynamic-discounting/programs?limit=50',
        '/private/dynamic-discounting/offers?limit=100',
        '/private/dynamic-discounting/analytics/by-supplier',
        '/private/dynamic-discounting/payments?limit=100',
        '/private/dynamic-discounting/analytics/cash-forecast?days=30',
      ];
      const results = await Promise.allSettled(paths.map((p) => api.get(p)));
      const data = results.map((r) => (r.status === 'fulfilled' ? r.value.data : null));
      setSummary(data[0] || {});
      setPrograms(data[1]?.items ?? []);
      setOffers(data[2]?.items ?? []);
      setSuppliers(Array.isArray(data[3]) ? data[3] : []);
      setPayments(data[4]?.items ?? []);
      setForecast(data[5] || {});
      if (!offerForm.program_id && data[1]?.items?.[0]) {
        setOfferForm((f) => ({ ...f, program_id: data[1].items[0].id }));
      }
    } catch (e: any) {
      setError(e?.response?.data?.message || 'Unable to load discounting data');
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { void load(); }, [load]);

  const post = async (path: string, body: any, message: string) => {
    try {
      await api.post(`/private/dynamic-discounting/${path}`, body);
      await load();
      alert(message);
    } catch (e: any) {
      alert(e?.response?.data?.message || 'Request failed');
    }
  };

  const createProgram = () => post('programs', {
    ...programForm,
    min_annualized_return: Number(programForm.min_annualized_return),
    min_discount_pct: Number(programForm.min_discount_pct),
    max_discount_pct: Number(programForm.max_discount_pct),
    min_days_early: Number(programForm.min_days_early),
    max_days_early: Number(programForm.max_days_early),
    budget: programForm.budget ? Number(programForm.budget) : undefined,
  }, 'Discount program created');

  const generateOffers = () => post('offers/generate', {
    program_id: offerForm.program_id,
    invoices: [{
      supplier_id: offerForm.supplier_id || undefined,
      supplier_name: offerForm.supplier_name || undefined,
      invoice_number: offerForm.invoice_number,
      invoice_amount: Number(offerForm.invoice_amount),
      invoice_date: offerForm.invoice_date || new Date().toISOString().slice(0, 10),
      due_date: offerForm.due_date,
    }],
  }, 'Offers generated');

  if (loading) return <div className="p-8 text-muted-foreground">Loading dynamic discounting…</div>;

  return (
    <div className="space-y-6 p-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Dynamic Discounting</h1>
          <p className="text-sm text-muted-foreground">
            Turn early payments into measurable savings with supplier discount offers
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => void load()}>
          <RefreshCw className="mr-2 h-4 w-4" /> Refresh
        </Button>
      </div>
      {error && <div className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">{error}</div>}

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm">Potential Savings</CardTitle></CardHeader>
          <CardContent className="text-2xl font-bold">{money(summary.potential_savings)}</CardContent></Card>
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm">Realised Savings</CardTitle></CardHeader>
          <CardContent className="text-2xl font-bold text-green-600">{money(summary.realized_savings)}</CardContent></Card>
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm">Acceptance Rate</CardTitle></CardHeader>
          <CardContent className="text-2xl font-bold">{Number(summary.acceptance_rate_pct || 0).toFixed(1)}%</CardContent></Card>
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm">Avg APR</CardTitle></CardHeader>
          <CardContent className="text-2xl font-bold">{Number(summary.avg_effective_apr || 0).toFixed(1)}%</CardContent></Card>
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm">30-Day Cash Need</CardTitle></CardHeader>
          <CardContent className="text-2xl font-bold">{money(forecast.committed_cash)}</CardContent></Card>
      </div>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="flex flex-wrap">
          <TabsTrigger value="overview"><TrendingUp className="mr-1 h-4 w-4" />Overview</TabsTrigger>
          <TabsTrigger value="programs">Programs</TabsTrigger>
          <TabsTrigger value="offers"><BadgeDollarSign className="mr-1 h-4 w-4" />Offers</TabsTrigger>
          <TabsTrigger value="suppliers"><Users className="mr-1 h-4 w-4" />Suppliers</TabsTrigger>
          <TabsTrigger value="payments"><Wallet className="mr-1 h-4 w-4" />Payments</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="space-y-4">
          <div className="grid gap-4 md:grid-cols-3">
            <Card><CardHeader><CardTitle className="text-base">Offers</CardTitle></CardHeader>
              <CardContent className="text-3xl font-bold">{summary.offer_count ?? 0}</CardContent></Card>
            <Card><CardHeader><CardTitle className="text-base">Accepted</CardTitle></CardHeader>
              <CardContent className="text-3xl font-bold">{summary.accepted_count ?? 0}</CardContent></Card>
            <Card><CardHeader><CardTitle className="text-base">Expired / Declined</CardTitle></CardHeader>
              <CardContent className="text-3xl font-bold">{(summary.expired_count || 0) + (summary.declined_count || 0)}</CardContent></Card>
          </div>
          <Card><CardHeader><CardTitle className="text-base">Supplier Participation</CardTitle></CardHeader>
            <CardContent>
              <Table><TableHeader><TableRow><TableHead>Supplier</TableHead><TableHead>Offers</TableHead><TableHead>Accepted</TableHead><TableHead>Rate</TableHead><TableHead>Captured</TableHead></TableRow></TableHeader>
                <TableBody>{suppliers.slice(0, 20).map((s) => (
                  <TableRow key={s.supplier_id}>
                    <TableCell>{s.supplier_name || s.supplier_id.slice(0, 8)}</TableCell>
                    <TableCell>{s.offers_total}</TableCell><TableCell>{s.offers_accepted}</TableCell>
                    <TableCell>{Number(s.acceptance_rate_pct).toFixed(1)}%</TableCell>
                    <TableCell>{money(s.total_discount_captured)}</TableCell>
                  </TableRow>
                ))}</TableBody></Table>
            </CardContent></Card>
        </TabsContent>

        <TabsContent value="programs" className="space-y-4">
          <Card><CardHeader><CardTitle className="text-base">Create Program</CardTitle></CardHeader>
            <CardContent className="flex flex-wrap gap-2">
              <Input placeholder="Program name" className="max-w-xs" value={programForm.name} onChange={(e) => setProgramForm({ ...programForm, name: e.target.value })} />
              <Input type="number" placeholder="Target APR %" className="w-36" value={programForm.min_annualized_return} onChange={(e) => setProgramForm({ ...programForm, min_annualized_return: e.target.value })} />
              <Input type="number" placeholder="Min %" className="w-24" value={programForm.min_discount_pct} onChange={(e) => setProgramForm({ ...programForm, min_discount_pct: e.target.value })} />
              <Input type="number" placeholder="Max %" className="w-24" value={programForm.max_discount_pct} onChange={(e) => setProgramForm({ ...programForm, max_discount_pct: e.target.value })} />
              <Input type="number" placeholder="Budget" className="w-32" value={programForm.budget} onChange={(e) => setProgramForm({ ...programForm, budget: e.target.value })} />
              <Button onClick={createProgram}><Plus className="mr-2 h-4 w-4" />Create</Button>
            </CardContent></Card>
          <Card><CardHeader><CardTitle className="text-base">Programs</CardTitle></CardHeader>
            <CardContent>
              <Table><TableHeader><TableRow><TableHead>Name</TableHead><TableHead>Currency</TableHead><TableHead>Target APR</TableHead><TableHead>Discount Band</TableHead><TableHead>Budget</TableHead><TableHead>Used</TableHead><TableHead>Status</TableHead></TableRow></TableHeader>
                <TableBody>{programs.map((p) => (
                  <TableRow key={p.id}>
                    <TableCell>{p.name}</TableCell><TableCell>{p.currency}</TableCell>
                    <TableCell>{p.min_annualized_return}%</TableCell>
                    <TableCell>{p.min_discount_pct}% – {p.max_discount_pct}%</TableCell>
                    <TableCell>{money(p.budget)}</TableCell><TableCell>{money(p.budget_used)}</TableCell>
                    <TableCell><Badge variant={p.status === 'active' ? 'default' : 'secondary'}>{p.status}</Badge></TableCell>
                  </TableRow>
                ))}</TableBody></Table>
            </CardContent></Card>
        </TabsContent>

        <TabsContent value="offers" className="space-y-4">
          <Card><CardHeader><CardTitle className="text-base">Generate Offer</CardTitle></CardHeader>
            <CardContent className="flex flex-wrap gap-2">
              <Input placeholder="Supplier ID" className="w-40" value={offerForm.supplier_id} onChange={(e) => setOfferForm({ ...offerForm, supplier_id: e.target.value })} />
              <Input placeholder="Supplier name" className="w-44" value={offerForm.supplier_name} onChange={(e) => setOfferForm({ ...offerForm, supplier_name: e.target.value })} />
              <Input placeholder="Invoice #" className="w-36" value={offerForm.invoice_number} onChange={(e) => setOfferForm({ ...offerForm, invoice_number: e.target.value })} />
              <Input type="number" placeholder="Amount" className="w-32" value={offerForm.invoice_amount} onChange={(e) => setOfferForm({ ...offerForm, invoice_amount: e.target.value })} />
              <Input type="date" className="w-40" value={offerForm.due_date} onChange={(e) => setOfferForm({ ...offerForm, due_date: e.target.value })} />
              <Button onClick={generateOffers}><Plus className="mr-2 h-4 w-4" />Generate</Button>
            </CardContent></Card>
          <Card><CardHeader><CardTitle className="text-base">Offers</CardTitle></CardHeader>
            <CardContent>
              <Table><TableHeader><TableRow><TableHead>Invoice</TableHead><TableHead>Supplier</TableHead><TableHead>Amount</TableHead><TableHead>Discount</TableHead><TableHead>APR</TableHead><TableHead>Pay By</TableHead><TableHead>Status</TableHead><TableHead /></TableRow></TableHeader>
                <TableBody>{offers.map((o) => (
                  <TableRow key={o.id}>
                    <TableCell>{o.invoice_number}</TableCell><TableCell>{o.supplier_name || '-'}</TableCell>
                    <TableCell>{money(o.invoice_amount)}</TableCell>
                    <TableCell>{o.discount_pct}% / {money(o.discount_amount)}</TableCell>
                    <TableCell>{o.effective_apr}%</TableCell><TableCell>{o.pay_by_date}</TableCell>
                    <TableCell><Badge variant={statusVariant(o.status)}>{o.status}</Badge></TableCell>
                    <TableCell className="space-x-1">
                      {o.status === 'offered' && <>
                        <Button size="sm" variant="outline" onClick={() => void post(`offers/${o.id}/accept`, {}, 'Offer accepted')}>Accept</Button>
                        <Button size="sm" variant="ghost" onClick={() => void post(`offers/${o.id}/decline`, {}, 'Offer declined')}>Decline</Button>
                      </>}
                      {o.status === 'accepted' && <Button size="sm" variant="outline" onClick={() => void post(`offers/${o.id}/pay`, { method: 'bank_transfer' }, 'Payment recorded')}>Mark Paid</Button>}
                    </TableCell>
                  </TableRow>
                ))}</TableBody></Table>
            </CardContent></Card>
        </TabsContent>

        <TabsContent value="suppliers">
          <Card><CardHeader><CardTitle className="text-base">Supplier Discount Profiles</CardTitle></CardHeader>
            <CardContent>
              <Table><TableHeader><TableRow><TableHead>Supplier</TableHead><TableHead>Offers</TableHead><TableHead>Accepted</TableHead><TableHead>Avg Discount</TableHead><TableHead>Total Captured</TableHead><TableHead>Last Offer</TableHead></TableRow></TableHeader>
                <TableBody>{suppliers.map((s) => (
                  <TableRow key={s.supplier_id}>
                    <TableCell>{s.supplier_name || s.supplier_id.slice(0, 8)}</TableCell>
                    <TableCell>{s.offers_total}</TableCell><TableCell>{s.offers_accepted}</TableCell>
                    <TableCell>{Number(s.avg_discount_pct).toFixed(2)}%</TableCell>
                    <TableCell>{money(s.total_discount_captured)}</TableCell>
                    <TableCell>{s.last_offer_at ? new Date(s.last_offer_at).toLocaleDateString() : '-'}</TableCell>
                  </TableRow>
                ))}</TableBody></Table>
            </CardContent></Card>
        </TabsContent>

        <TabsContent value="payments">
          <Card><CardHeader><CardTitle className="text-base">Discount Captures</CardTitle></CardHeader>
            <CardContent>
              <Table><TableHeader><TableRow><TableHead>Paid At</TableHead><TableHead>Method</TableHead><TableHead>Reference</TableHead><TableHead>Amount Paid</TableHead><TableHead>Savings</TableHead></TableRow></TableHeader>
                <TableBody>{payments.map((p) => (
                  <TableRow key={p.id}>
                    <TableCell>{new Date(p.paid_at).toLocaleString()}</TableCell><TableCell>{p.method}</TableCell>
                    <TableCell>{p.reference || '-'}</TableCell><TableCell>{money(p.amount_paid)}</TableCell>
                    <TableCell className="text-green-600">{money(p.discount_captured)}</TableCell>
                  </TableRow>
                ))}</TableBody></Table>
            </CardContent></Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
