'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Banknote,
  CreditCard,
  RefreshCw,
  Plus,
  Download,
  Search,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
} from '@/components/icons/lucide-fallback';
import { apiGet, apiPost, apiErrorMessage } from '@/lib/api';
import { exportCsv } from '@/lib/export-csv';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Modal } from '@/components/ui/modal';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton, SkeletonTable } from '@/components/ui/skeleton';
import { Toaster, toast } from 'sonner';

type BankStatementStatus = 'draft' | 'imported' | 'reconciled' | 'archived';
type TxStatus = 'unreconciled' | 'matched' | 'matched_partial' | 'ignored';

interface BankStatement {
  id: string;
  reference: string;
  account_number: string;
  currency: string;
  statement_date: string;
  opening_balance: number;
  closing_balance: number;
  status: BankStatementStatus;
  transaction_count: number;
  created_at: string;
}

interface BankTransaction {
  id: string;
  transaction_ref: string;
  transaction_date: string;
  type: 'credit' | 'debit';
  amount: number;
  description: string;
  counterparty_name: string;
  cheque_number: string;
  utr_number: string;
  status: TxStatus;
  matched_amount: number;
  match_confidence: number;
  match_reason: string;
}

interface ReconciliationSummary {
  total_statements: number;
  imported_statements: number;
  reconciled_statements: number;
  total_transactions: number;
  total_amount: number;
  matched_transactions: number;
  partial_matches: number;
  unreconciled_transactions: number;
  total_rules: number;
  enabled_rules: number;
  total_sessions: number;
  completed_sessions: number;
}

const STATUS_TONE: Record<BankStatementStatus, 'default' | 'secondary' | 'destructive' | 'success'> = {
  draft: 'default',
  imported: 'secondary',
  reconciled: 'success',
  archived: 'destructive',
};

const TX_TONE: Record<TxStatus, 'default' | 'success' | 'outline' | 'secondary'> = {
  unreconciled: 'outline',
  matched: 'success',
  matched_partial: 'outline',
  ignored: 'secondary',
};

const num = (value: unknown): number => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

const money = (value: unknown): string => {
  const amount = num(value);
  try {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0,
    }).format(amount);
  } catch {
    return `INR ${amount.toLocaleString('en-IN')}`;
  }
};

type TxField =
  | 'transaction_ref'
  | 'transaction_date'
  | 'type'
  | 'amount'
  | 'description'
  | 'counterparty_name'
  | 'counterparty_account'
  | 'cheque_number'
  | 'utr_number';

interface TransactionRowProps {
  index: number;
  tx: BankTransaction;
  onChange: (field: TxField, value: string) => void;
  onRemove: () => void;
}

function TransactionRow({ index, tx, onChange, onRemove }: TransactionRowProps) {
  return (
    <div className="grid gap-2 sm:grid-cols-8 border border-slate-200 p-2 rounded">
      <Input
        label="Ref"
        value={tx.transaction_ref}
        onChange={(e) => onChange('transaction_ref', e.target.value)}
      />
      <Input
        label="Date"
        type="date"
        value={tx.transaction_date}
        onChange={(e) => onChange('transaction_date', e.target.value)}
      />
      <Select
        label="Type"
        value={tx.type}
        onChange={(e) => onChange('type', e.target.value)}
      >
        <option value="credit">Credit</option>
        <option value="debit">Debit</option>
      </Select>
      <Input
        label="Amount"
        type="number"
        step="0.01"
        value={tx.amount}
        onChange={(e) => onChange('amount', e.target.value)}
      />
      <Input
        label="Description"
        value={tx.description}
        onChange={(e) => onChange('description', e.target.value)}
      />
      <Input
        label="Counterparty"
        value={tx.counterparty_name}
        onChange={(e) => onChange('counterparty_name', e.target.value)}
      />
      <Input
        label="UTR"
        value={tx.utr_number}
        onChange={(e) => onChange('utr_number', e.target.value)}
      />
      <Button type="button" variant="outline" size="sm" onClick={onRemove}>
        Remove
      </Button>
    </div>
  );
}

export default function BankReconciliationPage() {
  const [summary, setSummary] = useState<ReconciliationSummary | null>(null);
  const [statements, setStatements] = useState<BankStatement[]>([]);
  const [transactions, setTransactions] = useState<BankTransaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'statements' | 'transactions' | 'rules'>('statements');
  const [statementModal, setStatementModal] = useState(false);
  const [matchModal, setMatchModal] = useState(false);
  const [ruleModal, setRuleModal] = useState(false);
  const [selectedStatement, setSelectedStatement] = useState<BankStatement | null>(null);
  const [saving, setSaving] = useState(false);
  const [filterStatus, setFilterStatus] = useState('');
  const [search, setSearch] = useState('');

  const emptyStatement = {
    reference: '',
    account_number: '',
    currency: 'INR',
    statement_date: '',
    opening_balance: '0',
    closing_balance: '0',
    transactions: [
      {
        id: '',
        transaction_ref: '',
        transaction_date: '',
        type: 'credit' as const,
        amount: '0',
        description: '',
        counterparty_name: '',
        counterparty_account: '',
        cheque_number: '',
        utr_number: '',
        status: 'unreconciled' as const,
        matched_amount: 0,
        match_confidence: 0,
        match_reason: '',
      },
    ],
  };
  const [form, setForm] = useState(emptyStatement);

  const loadAll = useCallback(async () => {
    try {
      const [sumRes, stmtRes] = await Promise.all([
        apiGet<ReconciliationSummary>('/private/bank-reconciliation/summary'),
        apiGet<BankStatement[]>(`/private/bank-reconciliation/statements`),
      ]);
      setSummary(sumRes || null);
      const list = Array.isArray(stmtRes) ? stmtRes : [];
      const filtered = list.filter((s) => {
        if (filterStatus && s.status !== filterStatus) return false;
        if (search) {
          const q = search.toLowerCase();
          return (
            s.reference.toLowerCase().includes(q) ||
            s.account_number.toLowerCase().includes(q)
          );
        }
        return true;
      });
      setStatements(filtered);
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Could not load bank statements'));
    } finally {
      setLoading(false);
    }
  }, [filterStatus, search]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const addTransaction = () => {
    setForm((prev) => ({
      ...prev,
      transactions: [
        ...prev.transactions,
        {
          transaction_ref: '',
          transaction_date: '',
          type: 'credit' as const,
          amount: '0',
          description: '',
          counterparty_name: '',
          counterparty_account: '',
          cheque_number: '',
          utr_number: '',
          id: '',
          status: 'unreconciled' as const,
          matched_amount: 0,
          match_confidence: 0,
          match_reason: '',
        },
      ],
    }));
  };

  const removeTransaction = (index: number) => {
    setForm((prev) => ({
      ...prev,
      transactions: prev.transactions.filter((_, i) => i !== index),
    }));
  };

  const updateTxField = (index: number, field: TxField, value: string) => {
    setForm((prev) => ({
      ...prev,
      transactions: prev.transactions.map((t, i) =>
        i === index ? { ...t, [field]: value } : t
      ),
    }));
  };

  const importStatement = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    try {
      const txs = form.transactions.map((t) => ({
        transaction_ref: t.transaction_ref,
        transaction_date: t.transaction_date,
        type: t.type,
        amount: Number(t.amount) || 0,
        description: t.description,
        counterparty_name: t.counterparty_name,
        counterparty_account: t.counterparty_account,
        cheque_number: t.cheque_number,
        utr_number: t.utr_number,
      }));
      await apiPost('/private/bank-reconciliation/statements', {
        reference: form.reference,
        account_number: form.account_number,
        currency: form.currency,
        statement_date: form.statement_date,
        opening_balance: Number(form.opening_balance) || 0,
        closing_balance: Number(form.closing_balance) || 0,
        transactions: txs,
      });
      toast.success('Bank statement imported');
      setStatementModal(false);
      setForm(emptyStatement);
      await loadAll();
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to import bank statement'));
    } finally {
      setSaving(false);
    }
  };

  const autoReconcile = async (statementId: string) => {
    setSaving(true);
    try {
      const res: any = await apiPost(`/private/bank-reconciliation/statements/${statementId}/reconcile`, {});
      toast.success(
        `Reconciliation complete: ${res.matched_transactions || 0} matched, ₹${res.matched_amount || 0}`
      );
      await loadAll();
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Auto-reconciliation failed'));
    } finally {
      setSaving(false);
    }
  };

  const manualMatch = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    try {
      await apiPost('/private/bank-reconciliation/matches', {
        bank_transaction_id: '',
        matched_document_id: '',
        matched_document_type: 'invoice',
        matched_document_number: '',
        matched_amount: 0,
        match_reason: '',
      });
      toast.success('Transaction matched');
      setMatchModal(false);
      await loadAll();
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to match transaction'));
    } finally {
      setSaving(false);
    }
  };

  const createRule = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    try {
      await apiPost('/private/bank-reconciliation/rules', {
        rule_name: '',
        description: '',
        match_type: 'exact_amount',
        action: 'auto_match',
        amount_tolerance: 0,
        priority: 0,
      });
      toast.success('Reconciliation rule created');
      setRuleModal(false);
      await loadAll();
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to create rule'));
    } finally {
      setSaving(false);
    }
  };

  const exportReport = () => {
    if (!transactions.length && !statements.length) {
      toast.error('No data to export');
      return;
    }
    exportCsv('bank-reconciliation.csv', [
      ['Reference', 'Account', 'Status', 'Opening Balance', 'Closing Balance', 'Date'],
      ...statements.map((s) => [
        s.reference,
        s.account_number,
        s.status,
        s.opening_balance,
        s.closing_balance,
        s.statement_date,
      ]),
    ]);
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-12 w-full" />
        <SkeletonTable rows={6} />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <Toaster position="top-right" />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Bank Reconciliation</h1>
          <p className="mt-1 text-sm text-slate-500">
            Import bank statements, auto-match transactions against invoices,
            and manage reconciliation rules.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" leftIcon={<RefreshCw className="h-4 w-4" />} onClick={loadAll}>
            Refresh
          </Button>
          <Button variant="outline" leftIcon={<Download className="h-4 w-4" />} onClick={exportReport}>
            Export CSV
          </Button>
          <Button onClick={() => setStatementModal(true)} leftIcon={<Plus className="h-4 w-4" />}>
            Import Statement
          </Button>
        </div>
      </div>

      {summary && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {[
            { label: 'Statements', value: summary.total_statements, icon: Banknote },
            { label: 'Imported', value: summary.imported_statements, icon: CreditCard },
            { label: 'Reconciled', value: summary.reconciled_statements, icon: CheckCircle2 },
            { label: 'Transactions', value: summary.total_transactions, icon: Search },
            { label: 'Unreconciled', value: summary.unreconciled_transactions, icon: AlertCircle },
          ].map((kpi) => (
            <Card key={kpi.label} className="p-4">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{kpi.label}</p>
              <p className="mt-1 text-xl font-bold tabular-nums text-slate-900">{kpi.value}</p>
            </Card>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div className="flex flex-wrap gap-2">
          {[['statements', 'Statements'], ['transactions', 'Transactions'], ['rules', 'Rules'] as const].map(
            ([key, label]) => (
              <button
                key={key}
                onClick={() => setTab(key as 'statements' | 'transactions' | 'rules')}
                className={`px-3 py-1.5 text-xs font-bold uppercase tracking-wider rounded-none ${
                  tab === key ? 'bg-slate-900 text-white' : 'border border-slate-200 text-slate-500 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            )
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <Select label="Status" value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)}>
            <option value="">All statuses</option>
            {[
              'draft',
              'imported',
              'reconciled',
              'archived',
            ].map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </Select>
          <Input
            placeholder="Search reference, account…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-64"
          />
        </div>
      </div>

      {tab === 'statements' ? (
        <div className="space-y-3">
          {statements.length === 0 ? (
            <EmptyState
              icon={<Banknote className="h-8 w-8" />}
              title="No bank statements yet"
              description="Import a bank statement to begin reconciliation."
              action={
                <Button onClick={() => setStatementModal(true)} leftIcon={<Plus className="h-4 w-4" />}>
                  Import Statement
                </Button>
              }
            />
          ) : (
            <Card className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-[9px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="px-4 py-3 text-left">Reference</th>
                    <th className="px-4 py-3 text-left">Account</th>
                    <th className="px-4 py-3 text-left">Status</th>
                    <th className="px-4 py-3 text-right">Opening</th>
                    <th className="px-4 py-3 text-right">Closing</th>
                    <th className="px-4 py-3 text-left">Date</th>
                    <th className="px-4 py-3 text-right">Transactions</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {statements.map((s) => (
                    <tr key={s.id}>
                      <td className="px-4 py-3 font-medium">{s.reference}</td>
                      <td className="px-4 py-3 text-text-muted">{s.account_number}</td>
                      <td className="px-4 py-3">
                        <Badge variant={STATUS_TONE[s.status] || 'default'}>{s.status}</Badge>
                      </td>
                      <td className="px-4 py-3 text-right">{money(s.opening_balance)}</td>
                      <td className="px-4 py-3 text-right">{money(s.closing_balance)}</td>
                      <td className="px-4 py-3 text-text-muted">{s.statement_date}</td>
                      <td className="px-4 py-3 text-right">{s.transaction_count}</td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex justify-end gap-1">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setSelectedStatement(s);
                              autoReconcile(s.id);
                            }}
                          >
                            Reconcile
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          )}
        </div>
      ) : null}

      {tab === 'transactions' ? (
        <div className="space-y-3">
          <EmptyState
            icon={<CreditCard className="h-8 w-8" />}
            title="Transaction view"
            description="Open a statement to see its transactions and match them against invoices."
          />
        </div>
      ) : null}

      {tab === 'rules' ? (
        <div className="space-y-3">
          <EmptyState
            icon={<Search className="h-8 w-8" />}
            title="Reconciliation rules"
            description="Create rules to auto-match bank transactions based on amount, UTR, cheque, or counterparty name."
            action={
              <Button onClick={() => setRuleModal(true)} leftIcon={<Plus className="h-4 w-4" />}>
                Create Rule
              </Button>
            }
          />
        </div>
      ) : null}

      {/* Import Statement Modal */}
      <Modal
        isOpen={statementModal}
        onClose={() => setStatementModal(false)}
        title="Import Bank Statement"
        size="lg"
      >
        <form onSubmit={importStatement} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label="Statement Reference"
              value={form.reference}
              onChange={(e) => setForm({ ...form, reference: e.target.value })}
              required
            />
            <Input
              label="Account Number"
              value={form.account_number}
              onChange={(e) => setForm({ ...form, account_number: e.target.value })}
              required
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label="Statement Date"
              type="date"
              value={form.statement_date}
              onChange={(e) => setForm({ ...form, statement_date: e.target.value })}
              required
            />
            <Input
              label="Currency"
              value={form.currency}
              onChange={(e) => setForm({ ...form, currency: e.target.value })}
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label="Opening Balance"
              type="number"
              step="0.01"
              value={form.opening_balance}
              onChange={(e) => setForm({ ...form, opening_balance: e.target.value })}
            />
            <Input
              label="Closing Balance"
              type="number"
              step="0.01"
              value={form.closing_balance}
              onChange={(e) => setForm({ ...form, closing_balance: e.target.value })}
            />
          </div>
          <div className="border-t border-slate-200 pt-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3">Transactions</h4>
            <div className="space-y-2">
              {form.transactions.map((tx, index) => (
                <TransactionRow
                  key={index}
                  index={index}
                  tx={tx as any}
                  onChange={(field, value) => updateTxField(index, field, value)}
                  onRemove={() => removeTransaction(index)}
                />
              ))}
              <Button type="button" variant="outline" size="sm" onClick={addTransaction}>
                + Add Transaction
              </Button>
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setStatementModal(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" isLoading={saving}>
              Import Statement
            </Button>
          </div>
        </form>
      </Modal>

      {/* Match Transaction Modal */}
      <Modal
        isOpen={matchModal}
        onClose={() => setMatchModal(false)}
        title="Match Transaction"
        size="md"
      >
        <form onSubmit={manualMatch} className="space-y-4">
          <Input label="Bank Transaction ID" required />
          <Input label="Document ID" required />
          <Select label="Document Type" required>
            <option value="invoice">Invoice</option>
            <option value="payment">Payment</option>
            <option value="purchase_order">Purchase Order</option>
          </Select>
          <Input label="Document Number" required />
          <Input label="Matched Amount" type="number" step="0.01" required />
          <Textarea label="Match Reason" rows={2} />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setMatchModal(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" isLoading={saving}>
              Match
            </Button>
          </div>
        </form>
      </Modal>

      {/* Create Rule Modal */}
      <Modal
        isOpen={ruleModal}
        onClose={() => setRuleModal(false)}
        title="Create Reconciliation Rule"
        size="md"
      >
        <form onSubmit={createRule} className="space-y-4">
          <Input label="Rule Name" required />
          <Textarea label="Description" rows={2} />
          <div className="grid gap-3 sm:grid-cols-2">
            <Select label="Match Type" required>
              <option value="exact_amount">Exact Amount</option>
              <option value="amount_tolerance">Amount Tolerance</option>
              <option value="utr">UTR Number</option>
              <option value="cheque">Cheque Number</option>
              <option value="counterparty_name">Counterparty Name</option>
              <option value="reference_contains">Reference Contains</option>
            </Select>
            <Select label="Action" required>
              <option value="auto_match">Auto Match</option>
              <option value="suggest_match">Suggest Match</option>
              <option value="ignore">Ignore</option>
            </Select>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Input label="Amount Tolerance" type="number" step="0.01" />
            <Input label="Priority" type="number" />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setRuleModal(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" isLoading={saving}>
              Create Rule
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
