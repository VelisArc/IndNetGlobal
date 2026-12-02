'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Banknote,
  BarChart3,
  BookOpen,
  Briefcase,
  ClipboardList,
  Coins,
  LayoutGrid,
  Plus,
  RefreshCw,
  ShieldAlert,
  TrendingUp,
} from '@/components/icons/lucide-fallback';
import { apiGet, apiPost, apiPatch, apiErrorMessage } from '@/lib/api';
import { Card } from '@/components/ui/card';
import { CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Modal } from '@/components/ui/modal';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { SelectTrigger, SelectValue, SelectItem } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { EmptyState } from '@/components/ui/empty-state';
import { Toaster, toast } from 'sonner';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { SelectContent } from '@/components/ui/select';

const ACCOUNT_TYPES = [
  'asset',
  'liability',
  'equity',
  'revenue',
  'expense',
  'cost_of_goods_sold',
];
const ENTRY_STATUSES = ['draft', 'posted', 'reversed', 'voided'];
const ENTRY_SOURCES = ['manual', 'ap_invoice', 'ar_invoice', 'payment', 'adjustment', 'closing', 'system'];
const PERIOD_STATUSES = ['open', 'closing', 'closed', 'locked'];

type Tab = 'dashboard' | 'accounts' | 'entries' | 'periods' | 'reports';
type Action = 'account' | 'period' | 'entry' | 'post' | 'reverse' | 'close_period';

const today = () => new Date().toISOString().slice(0, 10);
const num = (value: unknown, fallback = 0) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};
const money = (value: unknown) => num(value).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const emptyForm = () => ({
  code: '',
  name: '',
  description: '',
  account_type: 'asset',
  normal_balance: 'debit',
  status: 'active',
  parent_id: '',
  is_posting_allowed: 'false',
  opening_balance: '0',
  currency_code: 'INR',
  entry_date: today(),
  posting_date: today(),
  reference: '',
  description: '',
  source: 'manual',
  source_document: '',
  source_document_id: '',
  lines: JSON.stringify([{ account_id: '', side: 'debit' as const, amount: '', line_no: 1, memo: '', transaction_date: today() }]),
  period_code: '',
  start_date: today(),
  end_date: today(),
  period_status: 'open',
  note: '',
  reason: '',
});

const statusBadge = (status: string) => {
  const map: Record<string, string> = {
    draft: 'secondary', posted: 'default', reversed: 'outline', voided: 'destructive',
    open: 'default', closing: 'outline', closed: 'default', locked: 'destructive',
    active: 'default', inactive: 'outline', deprecated: 'destructive',
  };
  return map[status] ?? 'outline';
};

export default function GeneralLedgerPage() {
  const [stats, setStats] = useState<any>(null);
  const [accounts, setAccounts] = useState<any[]>([]);
  const [entries, setEntries] = useState<any[]>([]);
  const [periods, setPeriods] = useState<any[]>([]);
  const [trialBalance, setTrialBalance] = useState<any>(null);
  const [tab, setTab] = useState<Tab>('dashboard');
  const [loading, setLoading] = useState(true);
  const [action, setAction] = useState<Action | null>(null);
  const [targetId, setTargetId] = useState('');
  const [form, setForm] = useState<any>(emptyForm());
  const [saving, setSaving] = useState(false);
  const [entryLines, setEntryLines] = useState<any[]>([]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [st, ac, en, pe] = await Promise.all([
        apiGet<any>('/private/general-ledger/accounts?limit=5'),
        apiGet<any>('/private/general-ledger/accounts'),
        apiGet<any>('/private/general-ledger/entries'),
        apiGet<any>('/private/general-ledger/periods'),
      ]);
      setAccounts(ac?.items || []);
      setEntries(en?.items || []);
      setPeriods(pe || []);
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Unable to load ledger data'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const loadTrialBalance = async (asOf: string) => {
    try {
      const tb = await apiGet<any>(`/private/general-ledger/trial-balance?asOfDate=${asOf}`);
      setTrialBalance(tb);
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Unable to generate trial balance'));
    }
  };

  const open = (next: Action, id = '') => {
    setAction(next);
    setTargetId(id);
    setForm(emptyForm());
    setSaving(false);
    setEntryLines([]);
    if (next === 'entry') {
      setEntryLines([{ account_id: '', side: 'debit', amount: '', line_no: 1, memo: '', transaction_date: today() }]);
    }
  };

  const addLine = () => {
    setEntryLines([...entryLines, { account_id: '', side: 'debit', amount: '', line_no: entryLines.length + 1, memo: '', transaction_date: today() }]);
  };

  const removeLine = (idx: number) => {
    setEntryLines(entryLines.filter((_, i) => i !== idx));
  };

  const submit = async () => {
    if (!action) return;
    setSaving(true);
    try {
      switch (action) {
        case 'account': {
          await apiPost('/private/general-ledger/accounts', {
            code: form.code,
            name: form.name,
            description: form.description || undefined,
            account_type: form.account_type,
            normal_balance: form.normal_balance,
            parent_id: form.parent_id || undefined,
            is_posting_allowed: form.is_posting_allowed === 'true',
            opening_balance: form.opening_balance || '0',
            currency_code: form.currency_code,
          });
          break;
        }
        case 'period': {
          await apiPost('/private/general-ledger/periods', {
            code: form.period_code,
            start_date: form.start_date,
            end_date: form.end_date,
            status: form.period_status,
            is_adjustment_period: false,
          });
          break;
        }
        case 'entry': {
          const lines = entryLines.map((l, i) => ({
            account_id: l.account_id,
            line_no: l.line_no ?? i + 1,
            side: l.side,
            amount: l.amount,
            memo: l.memo || undefined,
            tracking_category: l.tracking_category || undefined,
            tracking_value: l.tracking_value || undefined,
            transaction_date: l.transaction_date || form.posting_date,
          }));
          await apiPost('/private/general-ledger/entries', {
            entry_date: form.entry_date,
            posting_date: form.posting_date,
            reference: form.reference || undefined,
            description: form.description || undefined,
            source: form.source,
            source_document: form.source_document || undefined,
            source_document_id: form.source_document_id || undefined,
            lines,
          });
          break;
        }
        case 'post': {
          await apiPost(`/private/general-ledger/entries/${targetId}/post`, {
            description: form.description || undefined,
          });
          break;
        }
        case 'reverse': {
          await apiPost(`/private/general-ledger/entries/${targetId}/reverse`, {
            reason: form.reason || undefined,
            reversal_date: form.entry_date || undefined,
          });
          break;
        }
        case 'close_period': {
          await apiPatch(`/private/general-ledger/periods/${targetId}/close`, {
            note: form.note || undefined,
          });
          break;
        }
      }
      setAction(null);
      await load();
      if (action === 'entry' || action === 'account' || action === 'period') toast.success('Saved successfully');
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Operation failed'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <Toaster />
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">General Ledger</h1>
          <p className="text-muted-foreground">Chart of accounts, journal entries, periods &amp; trial balance.</p>
        </div>
        <div className="flex gap-2">
          <Button onClick={() => open('account')}>Account</Button>
          <Button onClick={() => open('period')}>Period</Button>
          <Button onClick={() => open('entry')}>Journal Entry</Button>
        </div>
      </div>

      {tab === 'dashboard' && (
        <>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Total Accounts</CardTitle>
                <Badge variant="outline" className="ml-2">{accounts.length}</Badge>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{accounts.filter((a) => a.isActive).length} active</div>
                <p className="text-xs text-muted-foreground">Chart of accounts</p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Draft Entries</CardTitle>
                <Badge variant="outline" className="ml-2">{entries.filter((e) => e.status === 'draft').length}</Badge>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{entries.filter((e) => e.status === 'posted').length} posted</div>
                <p className="text-xs text-muted-foreground">Journal entries</p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Open Periods</CardTitle>
                <Badge variant="outline" className="ml-2">{periods.filter((p) => p.status === 'open').length}</Badge>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{periods.length}</div>
                <p className="text-xs text-muted-foreground">Accounting periods</p>
              </CardContent>
            </Card>
          </div>
          <div className="mt-6 flex gap-4">
            <Button onClick={() => { loadTrialBalance(today()); setTab('reports'); }}><BarChart3 size={18} className="mr-2" />Trial Balance</Button>
            <Button variant="outline" onClick={() => void load()}>Refresh</Button>
          </div>
        </>
      )}

      {tab === 'accounts' && (
        <div className="flex flex-col">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Code</TableHead>
                  <TableHead>Name</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Balance</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {accounts.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center py-4">
                      <EmptyState title="No accounts" description="Create your first chart of accounts entry." />
                    </TableCell>
                  </TableRow>
                ) : (
                  accounts.map((a) => (
                    <TableRow key={a.id}>
                      <TableCell className="font-mono">{a.code}</TableCell>
                      <TableCell>{a.name}</TableCell>
                      <TableCell>{a.accountType}</TableCell>
                      <TableCell>{money(a.currentBalance)} {a.currencyCode}</TableCell>
                      <TableCell><Badge variant={statusBadge(a.status)}>{a.status}</Badge></TableCell>
                      <TableCell className="text-right">
                        <Button size="sm" onClick={() => { setForm({ ...a, is_posting_allowed: a.isPostingAllowed ? 'true' : 'false', opening_balance: String(a.openingBalance ?? 0) }); open('account', a.id); }}>Edit</Button>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </div>
      )}

      {tab === 'entries' && (
        <div className="flex flex-col">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Entry No.</TableHead>
                  <TableHead>Date</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Debit</TableHead>
                  <TableHead>Credit</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {entries.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center py-4">
                      <EmptyState title="No journal entries" description="Create your first balanced journal entry." />
                    </TableCell>
                  </TableRow>
                ) : (
                  entries.map((e) => (
                    <TableRow key={e.id}>
                      <TableCell className="font-mono">{e.entryNumber}</TableCell>
                      <TableCell>{e.entryDate}</TableCell>
                      <TableCell><Badge variant={statusBadge(e.status)}>{e.status}</Badge></TableCell>
                      <TableCell>{money(e.totalDebit)}</TableCell>
                      <TableCell>{money(e.totalCredit)}</TableCell>
                      <TableCell className="text-right">
                        {e.status === 'draft' && (
                          <Button size="sm" onClick={() => open('post', e.id)}>Post</Button>
                        )}
                        {e.status === 'posted' && (
                          <Button size="sm" onClick={() => open('reverse', e.id)}>Reverse</Button>
                        )}
                        <Button size="sm" variant="outline" onClick={() => { setTab('entries'); }}>View</Button>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </div>
      )}

      {tab === 'periods' && (
        <div className="flex flex-col">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Code</TableHead>
                  <TableHead>Start</TableHead>
                  <TableHead>End</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {periods.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center py-4">
                      <EmptyState title="No periods" description="Create your first accounting period." />
                    </TableCell>
                  </TableRow>
                ) : (
                  periods.map((p) => (
                    <TableRow key={p.id}>
                      <TableCell className="font-mono">{p.code}</TableCell>
                      <TableCell>{p.startDate}</TableCell>
                      <TableCell>{p.endDate}</TableCell>
                      <TableCell><Badge variant={statusBadge(p.status)}>{p.status}</Badge></TableCell>
                      <TableCell className="text-right">
                        {p.status === 'open' && (
                          <Button size="sm" onClick={() => open('close_period', p.id)}>Close</Button>
                        )}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </div>
      )}

      {tab === 'reports' && trialBalance && (
        <div className="flex flex-col gap-4">
          <div className="flex items-center gap-4">
            <Input placeholder="YYYY-MM-DD" value={trialBalance.asOfDate || today()} onChange={(e) => void loadTrialBalance(e.target.value)} />
            <Button onClick={() => loadTrialBalance(today())}>Today</Button>
            {trialBalance.summary && (
              <div className="ml-auto text-right">
                <div className="text-xs text-muted-foreground">Total Debit</div>
                <div className="font-mono font-bold">{money(trialBalance.summary.totalDebit)}</div>
                <div className="text-xs text-muted-foreground mt-1">Total Credit</div>
                <div className={`font-mono font-bold ${trialBalance.summary.balanced ? 'text-green-600' : 'text-red-600'}`}>
                  {money(trialBalance.summary.totalCredit)}
                </div>
                <div className="text-xs mt-1">
                  {trialBalance.summary.balanced ? '✓ Balanced' : `✗ Out of balance by ${money(trialBalance.summary.outOfBalance)}`}
                </div>
              </div>
            )}
          </div>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Code</TableHead>
                  <TableHead>Account</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead className="text-right">Opening</TableHead>
                  <TableHead className="text-right">Debit</TableHead>
                  <TableHead className="text-right">Credit</TableHead>
                  <TableHead className="text-right">Closing</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(trialBalance.lines || []).map((l: any) => (
                  <TableRow key={l.accountId}>
                    <TableCell className="font-mono">{l.accountCode}</TableCell>
                    <TableCell>{l.accountName}</TableCell>
                    <TableCell>{l.accountType}</TableCell>
                    <TableCell className="text-right">{money(l.closingDebit || 0)}</TableCell>
                    <TableCell className="text-right">{money(l.debitTurnover || 0)}</TableCell>
                    <TableCell className="text-right">{money(l.creditTurnover || 0)}</TableCell>
                    <TableCell className="text-right font-bold">{money(l.balance || 0)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </div>
      )}

      {(action === 'account' || action === 'period' || action === 'entry' || action === 'post' || action === 'reverse' || action === 'close_period') && (
        <Modal open={!!action} onOpenChange={(open) => { if (!open) setAction(null); }}>
          <div className="p-4">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold">{action.replace('_', ' ')}</h2>
              <Button size="sm" onClick={() => setAction(null)}>Close</Button>
            </div>
            <form onSubmit={(e) => { e.preventDefault(); void submit(); }}>
              <div className="space-y-3">
                {action === 'account' && (
                  <>
                    <div className="grid grid-cols-2 gap-3">
                      <Input placeholder="Code (e.g. 1100)" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} />
                      <Input placeholder="Account name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
                    </div>
                    <Select
                      value={form.account_type}
                      onValueChange={(v: string) => setForm({ ...form, account_type: v })}
                    >
                      <SelectTrigger><SelectValue placeholder="Account type" /></SelectTrigger>
                      <SelectContent>
                        {ACCOUNT_TYPES.map((t) => (
                          <SelectItem key={t} value={t}>{t}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Textarea placeholder="Description" value={form.description || ''} onChange={(e) => setForm({ ...form, description: e.target.value })} />
                  </>
                )}
                {action === 'period' && (
                  <>
                    <Input placeholder="Period code (e.g. FY2026-12)" value={form.period_code} onChange={(e) => setForm({ ...form, period_code: e.target.value })} />
                    <div className="grid grid-cols-2 gap-3">
                      <Input type="date" value={form.start_date} onChange={(e) => setForm({ ...form, start_date: e.target.value })} />
                      <Input type="date" value={form.end_date} onChange={(e) => setForm({ ...form, end_date: e.target.value })} />
                    </div>
                    <Select value={form.period_status} onValueChange={(v: string) => setForm({ ...form, period_status: v })}>
                      <SelectTrigger><SelectValue placeholder="Status" /></SelectTrigger>
                      <SelectContent>
                        {PERIOD_STATUSES.map((s) => (
                          <SelectItem key={s} value={s}>{s}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Textarea placeholder="Close note" value={form.note || ''} onChange={(e) => setForm({ ...form, note: e.target.value })} />
                  </>
                )}
                {action === 'entry' && (
                  <>
                    <div className="grid grid-cols-2 gap-3">
                      <Input type="date" value={form.entry_date} onChange={(e) => setForm({ ...form, entry_date: e.target.value })} />
                      <Input type="date" value={form.posting_date} onChange={(e) => setForm({ ...form, posting_date: e.target.value })} />
                    </div>
                    <Input placeholder="Reference" value={form.reference || ''} onChange={(e) => setForm({ ...form, reference: e.target.value })} />
                    <Textarea placeholder="Description" value={form.description || ''} onChange={(e) => setForm({ ...form, description: e.target.value })} />
                    <Select value={form.source} onValueChange={(v: string) => setForm({ ...form, source: v })}>
                      <SelectTrigger><SelectValue placeholder="Source" /></SelectTrigger>
                      <SelectContent>
                        {ENTRY_SOURCES.map((s) => (
                          <SelectItem key={s} value={s}>{s}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <div className="border p-3 rounded bg-muted/50 space-y-2">
                      <div className="flex justify-between text-sm font-medium mb-1">Journal Lines</div>
                      {entryLines.map((line, idx) => (
                        <div key={idx} className="flex gap-2">
                          <Input placeholder="Account ID" value={line.account_id} onChange={(e) => { const nl = [...entryLines]; nl[idx].account_id = e.target.value; setEntryLines(nl); }} />
                          <Select value={line.side} onValueChange={(v: string) => { const nl = [...entryLines]; nl[idx].side = v as any; setEntryLines(nl); }}>
                            <SelectTrigger className="w-20"><SelectValue placeholder={line.side} /></SelectTrigger>
                            <SelectContent><SelectItem value="debit">Debit</SelectItem><SelectItem value="credit">Credit</SelectItem></SelectContent>
                          </Select>
                          <Input placeholder="Amount" value={line.amount} onChange={(e) => { const nl = [...entryLines]; nl[idx].amount = e.target.value; setEntryLines(nl); }} />
                          <Button size="sm" onClick={() => removeLine(idx)}>×</Button>
                        </div>
                      ))}
                      <Button type="button" size="sm" onClick={addLine}>+ Add Line</Button>
                      <p className="text-xs text-muted-foreground">Debits must equal credits</p>
                    </div>
                  </>
                )}
                {action === 'post' && (
                  <>
                    <p className="text-sm text-muted-foreground">Post journal entry <span className="font-mono">{targetId}</span>?</p>
                    <Textarea placeholder="Optional description" value={form.description || ''} onChange={(e) => setForm({ ...form, description: e.target.value })} />
                  </>
                )}
                {action === 'reverse' && (
                  <>
                    <p className="text-sm text-muted-foreground">Reverse posted entry <span className="font-mono">{targetId}</span>?</p>
                    <Textarea placeholder="Reason for reversal" value={form.reason || ''} onChange={(e) => setForm({ ...form, reason: e.target.value })} />
                    <Input type="date" placeholder="Reversal date" value={form.entry_date || today()} onChange={(e) => setForm({ ...form, entry_date: e.target.value })} />
                  </>
                )}
                {action === 'close_period' && (
                  <>
                    <p className="text-sm text-muted-foreground">Close accounting period <span className="font-mono">{targetId}</span>?</p>
                    <Textarea placeholder="Note" value={form.note || ''} onChange={(e) => setForm({ ...form, note: e.target.value })} />
                  </>
                )}
              </div>
              <div className="mt-6 flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setAction(null)}>Cancel</Button>
                <Button type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save'}</Button>
              </div>
            </form>
          </div>
        </Modal>
      )}
    </div>
  );
}
