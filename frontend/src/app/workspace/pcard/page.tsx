'use client';

import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/data-table';
import { CreditCard, RefreshCw, ShieldAlert, FileText, Plus, Activity, TrendingUp } from 'lucide-react';

const money = (v: any) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(Number(v || 0));

const statusVariant = (s: string): 'default' | 'secondary' | 'destructive' | 'outline' => {
  if (['active', 'posted', 'reconciled', 'resolved'].includes(s)) return 'default';
  if (['pending', 'frozen', 'open', 'acknowledged'].includes(s)) return 'secondary';
  if (['disputed', 'waived', 'closed'].includes(s)) return 'destructive';
  return 'outline';
};

export default function PcardPage() {
  const [tab, setTab] = useState('overview');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [overview, setOverview] = useState<any>({});
  const [programs, setPrograms] = useState<any[]>([]);
  const [cards, setCards] = useState<any[]>([]);
  const [transactions, setTransactions] = useState<any[]>([]);
  const [rules, setRules] = useState<any[]>([]);
  const [violations, setViolations] = useState<any[]>([]);
  const [statements, setStatements] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [merchants, setMerchants] = useState<any[]>([]);
  const [utilization, setUtilization] = useState<any[]>([]);
  const [programForm, setProgramForm] = useState({ name: '', currency: 'INR', statement_cycle_day: '1' });
  const [cardForm, setCardForm] = useState({
    program_id: '', cardholder_name: '', card_number: '', monthly_limit: '', per_txn_limit: '',
  });
  const [txnForm, setTxnForm] = useState({
    card_id: '', merchant_name: '', merchant_mcc: '', amount: '', txn_at: '',
  });
  const [ruleForm, setRuleForm] = useState({
    name: '', rule_type: 'per_txn_cap', limit: '', mcc: '', severity: 'block',
  });

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const paths = [
        '/private/pcard/analytics/overview',
        '/private/pcard/programs?limit=50',
        '/private/pcard/cards?limit=100',
        '/private/pcard/transactions?limit=100',
        '/private/pcard/rules',
        '/private/pcard/violations?limit=100',
        '/private/pcard/statements?limit=100',
        '/private/pcard/analytics/categories',
        '/private/pcard/analytics/merchants?limit=10',
        '/private/pcard/analytics/limit-utilization',
      ];
      const results = await Promise.allSettled(paths.map((p) => api.get(p)));
      const data = results.map((r) => (r.status === 'fulfilled' ? r.value.data : null));
      setOverview(data[0]?.items ?? data[0] ?? {});
      setPrograms(data[1]?.items ?? []);
      setCards(data[2]?.items ?? []);
      setTransactions(data[3]?.items ?? []);
      setRules(Array.isArray(data[4]) ? data[4] : data[4]?.items ?? []);
      setViolations(data[5]?.items ?? []);
      setStatements(data[6]?.items ?? []);
      setCategories(Array.isArray(data[7]) ? data[7] : []);
      setMerchants(Array.isArray(data[8]) ? data[8] : []);
      setUtilization(Array.isArray(data[9]) ? data[9] : []);
      if (data[1]?.items?.[0]) {
        setProgramForm((f) => ({ ...f }));
        setCardForm((f) => ({ ...f, program_id: f.program_id || data[1].items[0].id }));
        setTxnForm((f) => ({ ...f, card_id: f.card_id || data[2]?.items?.[0]?.id || '' }));
      }
    } catch (e: any) {
      setError(e?.response?.data?.message || 'Unable to load P-Card data');
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { void load(); }, [load]);

  const post = async (path: string, body: any, message: string) => {
    try {
      await api.post(`/private/pcard/${path}`, body);
      await load();
      alert(message);
    } catch (e: any) {
      alert(e?.response?.data?.message || 'Request failed');
    }
  };

  const createProgram = () => post('programs', programForm, 'Program created');
  const createCard = () => post('cards', {
    ...cardForm,
    monthly_limit: cardForm.monthly_limit ? Number(cardForm.monthly_limit) : undefined,
    per_txn_limit: cardForm.per_txn_limit ? Number(cardForm.per_txn_limit) : undefined,
  }, 'Card issued');
  const importTxn = () => post('transactions/import', {
    transactions: [{
      ...txnForm,
      amount: Number(txnForm.amount),
      txn_at: txnForm.txn_at || undefined,
    }],
  }, 'Transaction imported');
  const createRule = () => {
    const config: Record<string, any> = {};
    if (ruleForm.rule_type === 'per_txn_cap') config.amount = Number(ruleForm.limit);
    else if (ruleForm.rule_type === 'monthly_cap') config.amount = Number(ruleForm.limit);
    else if (ruleForm.rule_type === 'mcc_blocklist') config.mccs = ruleForm.mcc.split(',').map((s) => s.trim()).filter(Boolean);
    else config.merchants = ruleForm.mcc.split(',').map((s) => s.trim()).filter(Boolean);
    return post('rules', {
      name: ruleForm.name, rule_type: ruleForm.rule_type, config, severity: ruleForm.severity,
    }, 'Policy rule created');
  };

  if (loading) return <div className="p-8 text-muted-foreground">Loading P-Card workspace…</div>;

  return (
    <div className="space-y-6 p-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Procurement Cards</h1>
          <p className="text-sm text-muted-foreground">
            Card programs, live policy controls, transaction reconciliation and maverick-spend analytics
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => void load()}>
          <RefreshCw className="mr-2 h-4 w-4" /> Refresh
        </Button>
      </div>
      {error && <div className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">{error}</div>}

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm">Active Cards</CardTitle></CardHeader>
          <CardContent className="text-2xl font-bold">{overview.active_cards ?? 0}</CardContent></Card>
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm">Period Spend</CardTitle></CardHeader>
          <CardContent className="text-2xl font-bold">{money(overview.period_spend)}</CardContent></Card>
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm">Lifetime Spend</CardTitle></CardHeader>
          <CardContent className="text-2xl font-bold">{money(overview.lifetime_spend)}</CardContent></Card>
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm">Open Violations</CardTitle></CardHeader>
          <CardContent className="text-2xl font-bold text-destructive">{overview.open_violations ?? 0}</CardContent></Card>
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm">Limit Used</CardTitle></CardHeader>
          <CardContent className="text-2xl font-bold">{Number(overview.average_limit_utilization_pct || 0).toFixed(1)}%</CardContent></Card>
      </div>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="flex flex-wrap">
          <TabsTrigger value="overview"><Activity className="mr-1 h-4 w-4" />Overview</TabsTrigger>
          <TabsTrigger value="programs">Programs</TabsTrigger>
          <TabsTrigger value="cards"><CreditCard className="mr-1 h-4 w-4" />Cards</TabsTrigger>
          <TabsTrigger value="transactions">Transactions</TabsTrigger>
          <TabsTrigger value="rules">Policy Rules</TabsTrigger>
          <TabsTrigger value="violations"><ShieldAlert className="mr-1 h-4 w-4" />Violations</TabsTrigger>
          <TabsTrigger value="statements"><FileText className="mr-1 h-4 w-4" />Statements</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <Card><CardHeader><CardTitle className="text-base">Spend by Category</CardTitle></CardHeader>
              <CardContent>
                <Table><TableHeader><TableRow><TableHead>Category</TableHead><TableHead>Txns</TableHead><TableHead className="text-right">Amount</TableHead></TableRow></TableHeader>
                  <TableBody>{categories.map((c, i) => (
                    <TableRow key={i}><TableCell>{c.category}</TableCell><TableCell>{c.txn_count}</TableCell><TableCell className="text-right">{money(c.amount)}</TableCell></TableRow>
                  ))}</TableBody></Table>
              </CardContent></Card>
            <Card><CardHeader><CardTitle className="text-base">Top Merchants</CardTitle></CardHeader>
              <CardContent>
                <Table><TableHeader><TableRow><TableHead>Merchant</TableHead><TableHead>Txns</TableHead><TableHead className="text-right">Amount</TableHead></TableRow></TableHeader>
                  <TableBody>{merchants.map((m, i) => (
                    <TableRow key={i}><TableCell>{m.merchant_name}</TableCell><TableCell>{m.txn_count}</TableCell><TableCell className="text-right">{money(m.amount)}</TableCell></TableRow>
                  ))}</TableBody></Table>
              </CardContent></Card>
          </div>
          <Card><CardHeader><CardTitle className="text-base">Card Limit Utilization</CardTitle></CardHeader>
            <CardContent>
              <Table><TableHeader><TableRow><TableHead>Card</TableHead><TableHead>Limit</TableHead><TableHead>Spent</TableHead><TableHead>Available</TableHead><TableHead>Used %</TableHead></TableRow></TableHeader>
                <TableBody>{utilization.map((u) => (
                  <TableRow key={u.card_id}><TableCell>{u.cardholder_name} ({u.card_number_masked})</TableCell><TableCell>{money(u.monthly_limit)}</TableCell><TableCell>{money(u.period_spend)}</TableCell><TableCell>{money(u.available)}</TableCell><TableCell>{Number(u.utilization_pct).toFixed(1)}%</TableCell></TableRow>
                ))}</TableBody></Table>
            </CardContent></Card>
        </TabsContent>

        <TabsContent value="programs" className="space-y-4">
          <Card><CardHeader><CardTitle className="text-base">Create Program</CardTitle></CardHeader>
            <CardContent className="flex flex-wrap gap-2">
              <Input placeholder="Program name" className="max-w-xs" value={programForm.name} onChange={(e) => setProgramForm({ ...programForm, name: e.target.value })} />
              <Input placeholder="Currency" className="w-28" value={programForm.currency} onChange={(e) => setProgramForm({ ...programForm, currency: e.target.value })} />
              <Input type="number" min={1} max={28} placeholder="Cycle day" className="w-32" value={programForm.statement_cycle_day} onChange={(e) => setProgramForm({ ...programForm, statement_cycle_day: e.target.value })} />
              <Button onClick={createProgram}><Plus className="mr-2 h-4 w-4" />Create</Button>
            </CardContent></Card>
          <Card><CardHeader><CardTitle className="text-base">Programs</CardTitle></CardHeader>
            <CardContent>
              <Table><TableHeader><TableRow><TableHead>Name</TableHead><TableHead>Network</TableHead><TableHead>Currency</TableHead><TableHead>Cycle</TableHead><TableHead>Status</TableHead></TableRow></TableHeader>
                <TableBody>{programs.map((p) => (
                  <TableRow key={p.id}><TableCell>{p.name}</TableCell><TableCell>{p.card_network}</TableCell><TableCell>{p.currency}</TableCell><TableCell>Day {p.statement_cycle_day}</TableCell><TableCell><Badge variant={statusVariant(p.status)}>{p.status}</Badge></TableCell></TableRow>
                ))}</TableBody></Table>
            </CardContent></Card>
        </TabsContent>

        <TabsContent value="cards" className="space-y-4">
          <Card><CardHeader><CardTitle className="text-base">Issue Card</CardTitle></CardHeader>
            <CardContent className="flex flex-wrap gap-2">
              <Select value={cardForm.program_id} onValueChange={(v) => setCardForm({ ...cardForm, program_id: v })}>
                <SelectTrigger className="w-56"><SelectValue placeholder="Program" /></SelectTrigger>
                <SelectContent>{programs.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}</SelectContent>
              </Select>
              <Input placeholder="Cardholder" className="max-w-xs" value={cardForm.cardholder_name} onChange={(e) => setCardForm({ ...cardForm, cardholder_name: e.target.value })} />
              <Input placeholder="Card number" className="max-w-xs" value={cardForm.card_number} onChange={(e) => setCardForm({ ...cardForm, card_number: e.target.value })} />
              <Input type="number" placeholder="Monthly limit" className="w-36" value={cardForm.monthly_limit} onChange={(e) => setCardForm({ ...cardForm, monthly_limit: e.target.value })} />
              <Input type="number" placeholder="Per txn cap" className="w-36" value={cardForm.per_txn_limit} onChange={(e) => setCardForm({ ...cardForm, per_txn_limit: e.target.value })} />
              <Button onClick={createCard}><Plus className="mr-2 h-4 w-4" />Issue</Button>
            </CardContent></Card>
          <Card><CardHeader><CardTitle className="text-base">Cards</CardTitle></CardHeader>
            <CardContent>
              <Table><TableHeader><TableRow><TableHead>Holder</TableHead><TableHead>Number</TableHead><TableHead>Monthly Limit</TableHead><TableHead>Per-Txn</TableHead><TableHead>Status</TableHead><TableHead /></TableRow></TableHeader>
                <TableBody>{cards.map((c) => (
                  <TableRow key={c.id}>
                    <TableCell>{c.cardholder_name}</TableCell><TableCell>{c.card_number_masked}</TableCell>
                    <TableCell>{money(c.monthly_limit)}</TableCell><TableCell>{money(c.per_txn_limit)}</TableCell>
                    <TableCell><Badge variant={statusVariant(c.status)}>{c.status}</Badge></TableCell>
                    <TableCell className="space-x-1">
                      <Button size="sm" variant="outline" onClick={() => void post(`cards/${c.id}/status`, { status: c.status === 'frozen' ? 'active' : 'frozen' }, 'Card status updated')}>
                        {c.status === 'frozen' ? 'Unfreeze' : 'Freeze'}
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}</TableBody></Table>
            </CardContent></Card>
        </TabsContent>

        <TabsContent value="transactions" className="space-y-4">
          <Card><CardHeader><CardTitle className="text-base">Import Transaction</CardTitle></CardHeader>
            <CardContent className="flex flex-wrap gap-2">
              <Select value={txnForm.card_id} onValueChange={(v) => setTxnForm({ ...txnForm, card_id: v })}>
                <SelectTrigger className="w-56"><SelectValue placeholder="Card" /></SelectTrigger>
                <SelectContent>{cards.map((c) => <SelectItem key={c.id} value={c.id}>{c.cardholder_name} ({c.card_number_masked})</SelectItem>)}</SelectContent>
              </Select>
              <Input placeholder="Merchant" className="max-w-xs" value={txnForm.merchant_name} onChange={(e) => setTxnForm({ ...txnForm, merchant_name: e.target.value })} />
              <Input placeholder="MCC" className="w-24" value={txnForm.merchant_mcc} onChange={(e) => setTxnForm({ ...txnForm, merchant_mcc: e.target.value })} />
              <Input type="number" placeholder="Amount" className="w-32" value={txnForm.amount} onChange={(e) => setTxnForm({ ...txnForm, amount: e.target.value })} />
              <Button onClick={importTxn}><Plus className="mr-2 h-4 w-4" />Import</Button>
            </CardContent></Card>
          <Card><CardHeader><CardTitle className="text-base">Transactions</CardTitle></CardHeader>
            <CardContent>
              <Table><TableHeader><TableRow><TableHead>Date</TableHead><TableHead>Merchant</TableHead><TableHead>Category</TableHead><TableHead>Amount</TableHead><TableHead>Status</TableHead><TableHead>Match</TableHead></TableRow></TableHeader>
                <TableBody>{transactions.slice(0, 100).map((t) => (
                  <TableRow key={t.id}>
                    <TableCell>{new Date(t.txn_at).toLocaleDateString()}</TableCell>
                    <TableCell>{t.merchant_name}</TableCell><TableCell>{t.category}</TableCell>
                    <TableCell>{money(t.amount_base)}</TableCell>
                    <TableCell><Badge variant={statusVariant(t.status)}>{t.status}</Badge></TableCell>
                    <TableCell>{(t.purchase_order_id || t.invoice_id) ? <Badge>Linked</Badge> : <Badge variant="secondary">Maverick</Badge>}</TableCell>
                  </TableRow>
                ))}</TableBody></Table>
            </CardContent></Card>
        </TabsContent>

        <TabsContent value="rules" className="space-y-4">
          <Card><CardHeader><CardTitle className="text-base">Create Policy Rule</CardTitle></CardHeader>
            <CardContent className="flex flex-wrap gap-2">
              <Input placeholder="Rule name" className="max-w-xs" value={ruleForm.name} onChange={(e) => setRuleForm({ ...ruleForm, name: e.target.value })} />
              <Select value={ruleForm.rule_type} onValueChange={(v) => setRuleForm({ ...ruleForm, rule_type: v })}>
                <SelectTrigger className="w-48"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="per_txn_cap">Per-transaction cap</SelectItem>
                  <SelectItem value="monthly_cap">Monthly cap</SelectItem>
                  <SelectItem value="mcc_blocklist">MCC blocklist</SelectItem>
                  <SelectItem value="merchant_blocklist">Merchant blocklist</SelectItem>
                  <SelectItem value="velocity">Velocity limit</SelectItem>
                  <SelectItem value="split_txn">Split-transaction detection</SelectItem>
                </SelectContent>
              </Select>
              <Input placeholder="Cap / comma-separated values" className="max-w-xs" value={ruleForm.limit || ruleForm.mcc} onChange={(e) => setRuleForm({ ...ruleForm, limit: e.target.value, mcc: e.target.value })} />
              <Select value={ruleForm.severity} onValueChange={(v) => setRuleForm({ ...ruleForm, severity: v })}>
                <SelectTrigger className="w-32"><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="block">Block</SelectItem><SelectItem value="warning">Warning</SelectItem></SelectContent>
              </Select>
              <Button onClick={createRule}><Plus className="mr-2 h-4 w-4" />Add</Button>
            </CardContent></Card>
          <Card><CardHeader><CardTitle className="text-base">Active Rules</CardTitle></CardHeader>
            <CardContent>
              <Table><TableHeader><TableRow><TableHead>Name</TableHead><TableHead>Type</TableHead><TableHead>Severity</TableHead><TableHead>Active</TableHead></TableRow></TableHeader>
                <TableBody>{rules.map((r) => (
                  <TableRow key={r.id}><TableCell>{r.name}</TableCell><TableCell>{r.rule_type}</TableCell><TableCell><Badge variant={r.severity === 'block' ? 'destructive' : 'secondary'}>{r.severity}</Badge></TableCell><TableCell>{r.is_active ? 'Yes' : 'No'}</TableCell></TableRow>
                ))}</TableBody></Table>
            </CardContent></Card>
        </TabsContent>

        <TabsContent value="violations">
          <Card><CardHeader><CardTitle className="text-base">Policy Violations</CardTitle></CardHeader>
            <CardContent>
              <Table><TableHeader><TableRow><TableHead>Description</TableHead><TableHead>Type</TableHead><TableHead>Severity</TableHead><TableHead>Status</TableHead><TableHead /></TableRow></TableHeader>
                <TableBody>{violations.map((v) => (
                  <TableRow key={v.id}>
                    <TableCell className="max-w-md">{v.description}</TableCell><TableCell>{v.rule_type}</TableCell>
                    <TableCell><Badge variant={v.severity === 'block' ? 'destructive' : 'secondary'}>{v.severity}</Badge></TableCell>
                    <TableCell><Badge variant={statusVariant(v.status)}>{v.status}</Badge></TableCell>
                    <TableCell><Button size="sm" variant="outline" onClick={() => void post(`violations/${v.id}/resolve`, { status: 'resolved', notes: 'Reviewed in workspace' }, 'Violation resolved')}>Resolve</Button></TableCell>
                  </TableRow>
                ))}</TableBody></Table>
            </CardContent></Card>
        </TabsContent>

        <TabsContent value="statements">
          <Card><CardHeader><CardTitle className="text-base">Statements</CardTitle></CardHeader>
            <CardContent>
              <Table><TableHeader><TableRow><TableHead>Card</TableHead><TableHead>Period</TableHead><TableHead>Spend</TableHead><TableHead>Closing</TableHead><TableHead>Status</TableHead><TableHead /></TableRow></TableHeader>
                <TableBody>{statements.map((s) => (
                  <TableRow key={s.id}>
                    <TableCell>{cards.find((c) => c.id === s.card_id)?.cardholder_name || s.card_id.slice(0, 8)}</TableCell>
                    <TableCell>{s.period_start} → {s.period_end}</TableCell>
                    <TableCell>{money(s.spend)}</TableCell><TableCell>{money(s.closing_balance)}</TableCell>
                    <TableCell><Badge variant={statusVariant(s.status)}>{s.status}</Badge></TableCell>
                    <TableCell><Button size="sm" variant="outline" onClick={() => void post(`statements/${s.id}/reconcile`, {}, 'Statement reconciled')}>Reconcile</Button></TableCell>
                  </TableRow>
                ))}</TableBody></Table>
            </CardContent></Card>
        </TabsContent>
      </Tabs>
      <p className="flex items-center gap-2 text-xs text-muted-foreground"><TrendingUp className="h-3 w-3" />P-Card data is tenant-scoped and all mutations are audit logged.</p>
    </div>
  );

}
