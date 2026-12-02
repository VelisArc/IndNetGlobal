'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Banknote,
  CreditCard,
  FileText,
  Link2,
  RefreshCw,
  Send,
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

type BankAccount = {
  id: string;
  bankName: string;
  accountNumber: string;
  iban?: string;
  swiftBic?: string;
  currency: string;
  accountType: string;
  status: string;
  currentBalance: number;
  availableBalance: number;
  defaultAccount: boolean;
};

type PaymentFile = {
  id: string;
  fileName: string;
  status: string;
  paymentCount: number;
  totalAmount: number;
  currency: string;
  sentAt?: string;
  bankReference?: string;
};

type PaymentInstruction = {
  id: string;
  paymentReference: string;
  beneficiaryName: string;
  beneficiaryAccount: string;
  currency: string;
  amount: number;
  valueDate: string;
  status: string;
};

type BankStatement = {
  id: string;
  statementNumber: string;
  statementDate: string;
  openingBalance: number;
  closingBalance: number;
  currency: string;
  status: string;
};

type StatementTransaction = {
  id: string;
  bankReference: string;
  transactionDate: string;
  valueDate: string;
  debitCredit: string;
  amount: number;
  currency: string;
  counterpartyName?: string;
  balanceAfter?: number;
  status: string;
  matchedPaymentId?: string;
};

type Reconciliation = {
  id: string;
  paymentInstructionId: string;
  statementTransactionId: string;
  amountMatched: number;
  status: string;
  reconciledAt: string;
};

const ACCOUNT_TYPES = [
  { label: 'Operating', value: 'operating' },
  { label: 'Savings', value: 'savings' },
  { label: 'Deposit', value: 'deposit' },
  { label: 'Foreign Currency', value: 'foreign_currency' },
];

const ACCOUNT_STATUSES = [
  { label: 'Active', value: 'active' },
  { label: 'Frozen', value: 'frozen' },
  { label: 'Closed', value: 'closed' },
  { label: 'Pending', value: 'pending' },
];

const PAYMENT_STATUSES = [
  { label: 'Draft', value: 'draft' },
  { label: 'Generated', value: 'generated' },
  { label: 'Sent', value: 'sent' },
  { label: 'Acknowledged', value: 'acknowledged' },
  { label: 'Rejected', value: 'rejected' },
];

const INSTRUCTION_STATUSES = [
  { label: 'Draft', value: 'draft' },
  { label: 'Approved', value: 'approved' },
  { label: 'In Payment', value: 'in_payment' },
  { label: 'Executed', value: 'executed' },
  { label: 'Failed', value: 'failed' },
  { label: 'Reversed', value: 'reversed' },
];

function statusBadge(status: string) {
  const map: Record<string, any> = {
    active: 'default',
    frozen: 'destructive',
    closed: 'secondary',
    pending: 'outline',
    generated: 'outline',
    sent: 'default',
    acknowledged: 'default',
    rejected: 'destructive',
    draft: 'secondary',
    approved: 'outline',
    in_payment: 'default',
    executed: 'default',
    failed: 'destructive',
    reversed: 'secondary',
    open: 'outline',
    reconciled: 'default',
    matched: 'default',
    unmatched: 'secondary',
    partial: 'outline',
  };
  return <Badge variant={map[status] || 'outline' as any}>{status}</Badge>;
}

export default function BankPaymentHubPage() {
  const [accounts, setAccounts] = useState<BankAccount[]>([]);
  const [files, setFiles] = useState<PaymentFile[]>([]);
  const [instructions, setInstructions] = useState<PaymentInstruction[]>([]);
  const [statements, setStatements] = useState<BankStatement[]>([]);
  const [transactions, setTransactions] = useState<StatementTransaction[]>([]);
  const [reconciliations, setReconciliations] = useState<Reconciliation[]>([]);
  const [dashboard, setDashboard] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [activeStatementId, setActiveStatementId] = useState<string>('');
  const [accForm, setAccForm] = useState<any>({
    bankName: '',
    accountNumber: '',
    iban: '',
    swiftBic: '',
    currency: 'INR',
    accountType: 'operating',
    status: 'active',
    currentBalance: '',
    availableBalance: '',
    defaultAccount: false,
  });
  const [fileForm, setFileForm] = useState<any>({
    bankAccountId: '',
    fileName: '',
    paymentInstructionIds: [] as string[],
  });
  const [instrForm, setInstrForm] = useState<any>({
    paymentReference: '',
    beneficiaryName: '',
    beneficiaryAccount: '',
    beneficiaryIban: '',
    beneficiarySwift: '',
    currency: 'INR',
    amount: '',
    valueDate: new Date().toISOString().slice(0, 10),
    remittanceInfo: '',
  });
  const [stmtForm, setStmtForm] = useState<any>({
    bankAccountId: '',
    statementNumber: '',
    statementDate: new Date().toISOString().slice(0, 10),
    openingBalance: '',
    closingBalance: '',
    currency: 'INR',
  });
  const [txnForm, setTxnForm] = useState<any>({
    statementId: '',
    bankReference: '',
    transactionDate: new Date().toISOString().slice(0, 10),
    valueDate: new Date().toISOString().slice(0, 10),
    debitCredit: 'CRDT',
    amount: '',
    currency: 'INR',
    counterpartyName: '',
    balanceAfter: '',
  });
  const [openAcc, setOpenAcc] = useState(false);
  const [openFile, setOpenFile] = useState(false);
  const [openInstr, setOpenInstr] = useState(false);
  const [openStmt, setOpenStmt] = useState(false);
  const [openTxn, setOpenTxn] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [dashRes, accRes, fileRes, instrRes, stmtRes, recRes] = await Promise.all([
        apiGet<any>('/api/v1/private/bank-payment-hub/dashboard'),
        apiGet<{ items: BankAccount[] }>('/api/v1/private/bank-payment-hub/bank-accounts'),
        apiGet<PaymentFile[]>('/api/v1/private/bank-payment-hub/payment-files'),
        apiGet<{ items: PaymentInstruction[] }>('/api/v1/private/bank-payment-hub/payment-instructions'),
        apiGet<BankStatement[]>('/api/v1/private/bank-payment-hub/bank-statements'),
        apiGet<Reconciliation[]>('/api/v1/private/bank-payment-hub/reconciliations'),
      ]);
      setDashboard(dashRes);
      setAccounts(accRes.items ?? []);
      setFiles(fileRes ?? []);
      setInstructions(instrRes.items ?? []);
      setStatements(stmtRes ?? []);
      setReconciliations(recRes ?? []);
    } catch (error) {
      toast.error(apiErrorMessage(error));
    } finally {
      setLoading(false);
    }
  }, []);

  const loadTransactions = useCallback(async (statementId: string) => {
    try {
      const txns = await apiGet<StatementTransaction[]>(`/api/v1/private/bank-payment-hub/bank-statements/${statementId}/transactions`);
      setTransactions(txns ?? []);
      setActiveStatementId(statementId);
    } catch (error) {
      toast.error(apiErrorMessage(error));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleCreateAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiPost('/api/v1/private/bank-payment-hub/bank-accounts', {
        ...accForm,
        currentBalance: Number(accForm.currentBalance) || 0,
        availableBalance: Number(accForm.availableBalance) || 0,
        defaultAccount: accForm.defaultAccount,
      });
      setOpenAcc(false);
      setAccForm({ bankName: '', accountNumber: '', iban: '', swiftBic: '', currency: 'INR', accountType: 'operating', status: 'active', currentBalance: '', availableBalance: '', defaultAccount: false });
      toast.success('Bank account created');
      load();
    } catch (error) {
      toast.error(apiErrorMessage(error));
    }
  };

  const handleCreateInstruction = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiPost('/api/v1/private/bank-payment-hub/payment-instructions', {
        ...instrForm,
        amount: Number(instrForm.amount),
      });
      setOpenInstr(false);
      setInstrForm({ paymentReference: '', beneficiaryName: '', beneficiaryAccount: '', beneficiaryIban: '', beneficiarySwift: '', currency: 'INR', amount: '', valueDate: new Date().toISOString().slice(0, 10), remittanceInfo: '' });
      toast.success('Payment instruction created');
      load();
    } catch (error) {
      toast.error(apiErrorMessage(error));
    }
  };

  const handleGenerateFile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fileForm.paymentInstructionIds.length) {
      toast.error('Select at least one payment');
      return;
    }
    try {
      await apiPost('/api/v1/private/bank-payment-hub/payment-files/generate', fileForm);
      setOpenFile(false);
      setFileForm({ bankAccountId: '', fileName: '', paymentInstructionIds: [] });
      toast.success('Payment file generated');
      load();
    } catch (error) {
      toast.error(apiErrorMessage(error));
    }
  };

  const handleSendFile = async (fileId: string) => {
    try {
      await apiPost(`/api/v1/private/bank-payment-hub/payment-files/${fileId}/send`, {});
      toast.success('File sent to bank');
      load();
    } catch (error) {
      toast.error(apiErrorMessage(error));
    }
  };

  const handleCreateStatement = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiPost('/api/v1/private/bank-payment-hub/bank-statements', {
        ...stmtForm,
        openingBalance: Number(stmtForm.openingBalance),
        closingBalance: Number(stmtForm.closingBalance),
      });
      setOpenStmt(false);
      setStmtForm({ bankAccountId: '', statementNumber: '', statementDate: new Date().toISOString().slice(0, 10), openingBalance: '', closingBalance: '', currency: 'INR' });
      toast.success('Bank statement created');
      load();
    } catch (error) {
      toast.error(apiErrorMessage(error));
    }
  };

  const handleCreateTransaction = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiPost(`/api/v1/private/bank-payment-hub/bank-statements/${txnForm.statementId}/transactions`, {
        ...txnForm,
        amount: Number(txnForm.amount),
        balanceAfter: Number(txnForm.balanceAfter),
      });
      setOpenTxn(false);
      setTxnForm({ statementId: '', bankReference: '', transactionDate: new Date().toISOString().slice(0, 10), valueDate: new Date().toISOString().slice(0, 10), debitCredit: 'CRDT', amount: '', currency: 'INR', counterpartyName: '', balanceAfter: '' });
      toast.success('Transaction added');
      loadTransactions(txnForm.statementId);
    } catch (error) {
      toast.error(apiErrorMessage(error));
    }
  };

  const handleAutoReconcile = async () => {
    if (!activeStatementId) return;
    try {
      await apiPost(`/api/v1/private/bank-payment-hub/reconciliation/auto?statementId=${activeStatementId}`, {});
      toast.success('Auto-reconciliation complete');
      load();
      loadTransactions(activeStatementId);
    } catch (error) {
      toast.error(apiErrorMessage(error));
    }
  };

  const draftInstructions = instructions.filter((i) => i.status === 'draft');

  return (
    <div className="space-y-4">
      <Toaster />
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">Bank Payment Hub</h1>
          <p className="text-muted-foreground">Manage bank accounts, generate payment files, ingest statements & reconcile.</p>
        </div>
        <div className="flex gap-2">
          <Button onClick={() => setOpenAcc(true)}>New Bank Account</Button>
          <Button onClick={() => setOpenStmt(true)}>New Statement</Button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card className="p-4">
          <div className="flex items-center gap-2">
            <Wallet className="h-5 w-5" />
            <span className="text-xs font-medium text-muted-foreground">Total Balance</span>
          </div>
          <div className="text-2xl font-bold mt-1">
            {dashboard?.totalBalance?.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) || '0.00'}
          </div>
          <Badge variant="outline" className="mt-2">{dashboard?.bankAccountCount || 0} accounts</Badge>
        </Card>
        <Card className="p-4">
          <div className="flex items-center gap-2">
            <FileText className="h-5 w-5" />
            <span className="text-xs font-medium text-muted-foreground">Pending Files</span>
          </div>
          <div className="text-2xl font-bold mt-1">{dashboard?.generatedFiles || 0}</div>
          <Badge variant="outline" className="mt-2">{dashboard?.sentFiles || 0} sent</Badge>
        </Card>
        <Card className="p-4">
          <div className="flex items-center gap-2">
            <Send className="h-5 w-5" />
            <span className="text-xs font-medium text-muted-foreground">Total File Amount</span>
          </div>
          <div className="text-2xl font-bold mt-1">
            {dashboard?.totalFileAmount?.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) || '0.00'}
          </div>
          <Badge variant="outline" className="mt-2">outbound</Badge>
        </Card>
        <Card className="p-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5" />
            <span className="text-xs font-medium text-muted-foreground">Reconciled</span>
          </div>
          <div className="text-2xl font-bold mt-1">{dashboard?.reconciledCount || 0}</div>
          <Badge variant="outline" className="mt-2">{dashboard?.statementCount || 0} statements</Badge>
        </Card>
      </div>

      <Tabs defaultValue="accounts" className="space-y-4">
        <TabsList>
          <TabsTrigger value="accounts">Bank Accounts</TabsTrigger>
          <TabsTrigger value="payments">Payments</TabsTrigger>
          <TabsTrigger value="statements">Statements</TabsTrigger>
          <TabsTrigger value="reconciliation">Reconciliation</TabsTrigger>
        </TabsList>

        <TabsContent value="accounts">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <Card>
              <div className="p-4">
                <h2 className="font-semibold mb-3">Create Bank Account</h2>
                <form onSubmit={handleCreateAccount} className="space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <Input placeholder="Bank name" value={accForm.bankName} onChange={(e) => setAccForm({ ...accForm, bankName: e.target.value })} />
                    <Input placeholder="Account number" value={accForm.accountNumber} onChange={(e) => setAccForm({ ...accForm, accountNumber: e.target.value })} />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <Input placeholder="IBAN" value={accForm.iban} onChange={(e) => setAccForm({ ...accForm, iban: e.target.value })} />
                    <Input placeholder="SWIFT/BIC" value={accForm.swiftBic} onChange={(e) => setAccForm({ ...accForm, swiftBic: e.target.value })} />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <Select value={accForm.currency} onValueChange={(v) => setAccForm({ ...accForm, currency: v })}>
                      {[['INR','INR'],['USD','USD'],['EUR','EUR'],['GBP','GBP']].map(([v,l]) => <Select.Item key={v} value={v}>{l}</Select.Item>)}
                    </Select>
                    <Select value={accForm.accountType} onValueChange={(v) => setAccForm({ ...accForm, accountType: v })}>
                      {ACCOUNT_TYPES.map((o) => <Select.Item key={o.value} value={o.value}>{o.label}</Select.Item>)}
                    </Select>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <Select value={accForm.status} onValueChange={(v) => setAccForm({ ...accForm, status: v })}>
                      {ACCOUNT_STATUSES.map((o) => <Select.Item key={o.value} value={o.value}>{o.label}</Select.Item>)}
                    </Select>
                    <Input type="number" step="0.01" placeholder="Current balance" value={accForm.currentBalance} onChange={(e) => setAccForm({ ...accForm, currentBalance: e.target.value })} />
                  </div>
                  <div className="flex items-center gap-2">
                    <input type="checkbox" checked={accForm.defaultAccount} onChange={(e) => setAccForm({ ...accForm, defaultAccount: e.target.checked })} />
                    <label className="text-sm">Default account</label>
                  </div>
                  <div className="flex justify-end gap-2">
                    <Button type="button" variant="outline" onClick={() => setOpenAcc(false)}>Cancel</Button>
                    <Button type="submit">Create</Button>
                  </div>
                </form>
              </div>
            </Card>

            <Card>
              <div className="overflow-x-auto p-4">
                {accounts.length === 0 ? <EmptyState /> : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Bank</TableHead>
                        <TableHead>Account</TableHead>
                        <TableHead>IBAN</TableHead>
                        <TableHead>Currency</TableHead>
                        <TableHead>Type</TableHead>
                        <TableHead className="text-right">Balance</TableHead>
                        <TableHead className="text-right">Available</TableHead>
                        <TableHead>Status</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {accounts.map((a) => (
                        <TableRow key={a.id}>
                          <TableCell>{a.bankName}</TableCell>
                          <TableCell className="font-mono text-sm">{a.accountNumber}</TableCell>
                          <TableCell className="font-mono text-xs">{a.iban || '—'}</TableCell>
                          <TableCell>{a.currency}</TableCell>
                          <TableCell>{a.accountType}</TableCell>
                          <TableCell className="text-right">{a.currentBalance.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</TableCell>
                          <TableCell className="text-right">{a.availableBalance.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</TableCell>
                          <TableCell>{statusBadge(a.status)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </div>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="payments">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <Card>
              <div className="p-4">
                <h2 className="font-semibold mb-3">Create Payment Instruction</h2>
                <form onSubmit={handleCreateInstruction} className="space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <Input placeholder="Payment reference" value={instrForm.paymentReference} onChange={(e) => setInstrForm({ ...instrForm, paymentReference: e.target.value })} />
                    <Input placeholder="Beneficiary name" value={instrForm.beneficiaryName} onChange={(e) => setInstrForm({ ...instrForm, beneficiaryName: e.target.value })} />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <Input placeholder="Beneficiary account" value={instrForm.beneficiaryAccount} onChange={(e) => setInstrForm({ ...instrForm, beneficiaryAccount: e.target.value })} />
                    <Input placeholder="Beneficiary IBAN" value={instrForm.beneficiaryIban} onChange={(e) => setInstrForm({ ...instrForm, beneficiaryIban: e.target.value })} />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <Select value={instrForm.currency} onValueChange={(v) => setInstrForm({ ...instrForm, currency: v })}>
                      {[['INR','INR'],['USD','USD'],['EUR','EUR'],['GBP','GBP']].map(([v,l]) => <Select.Item key={v} value={v}>{l}</Select.Item>)}
                    </Select>
                    <Input type="number" step="0.01" placeholder="Amount" value={instrForm.amount} onChange={(e) => setInstrForm({ ...instrForm, amount: e.target.value })} />
                  </div>
                  <Input type="date" value={instrForm.valueDate} onChange={(e) => setInstrForm({ ...instrForm, valueDate: e.target.value })} />
                  <Textarea placeholder="Remittance info" value={instrForm.remittanceInfo} onChange={(e) => setInstrForm({ ...instrForm, remittanceInfo: e.target.value })} />
                  <div className="flex justify-end gap-2">
                    <Button type="button" variant="outline" onClick={() => setOpenInstr(false)}>Cancel</Button>
                    <Button type="submit">Create</Button>
                  </div>
                </form>
              </div>
            </Card>

            <Card>
              <div className="p-4">
                <h2 className="font-semibold mb-3">Generate Payment File</h2>
                <form onSubmit={handleGenerateFile} className="space-y-3">
                  <Select value={fileForm.bankAccountId} onValueChange={(v) => setFileForm({ ...fileForm, bankAccountId: v })}>
                    <Select.Item value="" disabled>Select account</Select.Item>
                    {accounts.map((a) => <Select.Item key={a.id} value={a.id}>{a.bankName} — {a.accountNumber} ({a.currency})</Select.Item>)}
                  </Select>
                  <Input placeholder="File name (e.g. PAY001)" value={fileForm.fileName} onChange={(e) => setFileForm({ ...fileForm, fileName: e.target.value })} />
                  <div className="space-y-1">
                    <p className="text-sm font-medium">Select draft payments</p>
                    {draftInstructions.map((i) => (
                      <label key={i.id} className="flex items-center gap-2 cursor-pointer">
                        <input type="checkbox" checked={fileForm.paymentInstructionIds.includes(i.id)} onChange={(e) => setFileForm({ ...fileForm, paymentInstructionIds: e.target.checked ? [...fileForm.paymentInstructionIds, i.id] : fileForm.paymentInstructionIds.filter((id: string) => id !== i.id) })} />
                        <span className="text-sm">{i.paymentReference} — {i.beneficiaryName} — {i.amount} {i.currency}</span>
                      </label>
                    ))}
                    {draftInstructions.length === 0 && <p className="text-muted-foreground text-sm">No draft payments available</p>}
                  </div>
                  <div className="flex justify-end gap-2">
                    <Button type="button" variant="outline" onClick={() => setOpenFile(false)}>Cancel</Button>
                    <Button type="submit" disabled={!fileForm.paymentInstructionIds.length}>Generate</Button>
                  </div>
                </form>
              </div>
            </Card>
          </div>

          <Card>
            <div className="p-4 flex items-center gap-2 justify-between">
              <h2 className="font-semibold">Payment Files</h2>
            </div>
            <div className="overflow-x-auto p-4">
              {files.length === 0 ? <EmptyState /> : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>File</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Payments</TableHead>
                      <TableHead className="text-right">Total</TableHead>
                      <TableHead>Currency</TableHead>
                      <TableHead>Bank Ref</TableHead>
                      <TableHead>Sent At</TableHead>
                      <TableHead>Action</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {files.map((f) => (
                      <TableRow key={f.id}>
                        <TableCell className="font-mono">{f.fileName}</TableCell>
                        <TableCell>{statusBadge(f.status)}</TableCell>
                        <TableCell className="text-right">{f.paymentCount}</TableCell>
                        <TableCell className="text-right">{f.totalAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</TableCell>
                        <TableCell>{f.currency}</TableCell>
                        <TableCell>{f.bankReference || '—'}</TableCell>
                        <TableCell>{f.sentAt ? f.sentAt.slice(0,16).replace('T',' ') : '—'}</TableCell>
                        <TableCell>
                          {f.status === 'generated' && <Button size="sm" onClick={() => handleSendFile(f.id)}>Send</Button>}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </div>
          </Card>

          <Card>
            <div className="overflow-x-auto p-4">
              <h2 className="font-semibold p-4">Payment Instructions</h2>
              {instructions.length === 0 ? <EmptyState /> : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Reference</TableHead>
                      <TableHead>Beneficiary</TableHead>
                      <TableHead>Account</TableHead>
                      <TableHead>Currency</TableHead>
                      <TableHead className="text-right">Amount</TableHead>
                      <TableHead>Value Date</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {instructions.map((i) => (
                      <TableRow key={i.id}>
                        <TableCell className="font-mono">{i.paymentReference}</TableCell>
                        <TableCell>{i.beneficiaryName}</TableCell>
                        <TableCell className="font-mono text-sm">{i.beneficiaryAccount}</TableCell>
                        <TableCell>{i.currency}</TableCell>
                        <TableCell className="text-right">{i.amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</TableCell>
                        <TableCell>{i.valueDate.slice(0,10)}</TableCell>
                        <TableCell>{statusBadge(i.status)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </div>
          </Card>
        </TabsContent>

        <TabsContent value="statements">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <Card>
              <div className="p-4">
                <h2 className="font-semibold mb-3">Create Bank Statement</h2>
                <form onSubmit={handleCreateStatement} className="space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <Select value={stmtForm.bankAccountId} onValueChange={(v) => setStmtForm({ ...stmtForm, bankAccountId: v })}>
                      <Select.Item value="" disabled>Select account</Select.Item>
                      {accounts.map((a) => <Select.Item key={a.id} value={a.id}>{a.bankName} — {a.accountNumber}</Select.Item>)}
                    </Select>
                    <Input placeholder="Statement number" value={stmtForm.statementNumber} onChange={(e) => setStmtForm({ ...stmtForm, statementNumber: e.target.value })} />
                  </div>
                  <Input type="date" value={stmtForm.statementDate} onChange={(e) => setStmtForm({ ...stmtForm, statementDate: e.target.value })} />
                  <div className="grid grid-cols-2 gap-3">
                    <Input type="number" step="0.01" placeholder="Opening balance" value={stmtForm.openingBalance} onChange={(e) => setStmtForm({ ...stmtForm, openingBalance: e.target.value })} />
                    <Input type="number" step="0.01" placeholder="Closing balance" value={stmtForm.closingBalance} onChange={(e) => setStmtForm({ ...stmtForm, closingBalance: e.target.value })} />
                  </div>
                  <Select value={stmtForm.currency} onValueChange={(v) => setStmtForm({ ...stmtForm, currency: v })}>
                    {[['INR','INR'],['USD','USD'],['EUR','EUR'],['GBP','GBP']].map(([v,l]) => <Select.Item key={v} value={v}>{l}</Select.Item>)}
                  </Select>
                  <div className="flex justify-end gap-2">
                    <Button type="button" variant="outline" onClick={() => setOpenStmt(false)}>Cancel</Button>
                    <Button type="submit">Create</Button>
                  </div>
                </form>
              </div>
            </Card>

            <Card>
              <div className="overflow-x-auto p-4">
                <h2 className="font-semibold mb-3">Statements</h2>
                {statements.length === 0 ? <EmptyState /> : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Number</TableHead>
                        <TableHead>Date</TableHead>
                        <TableHead className="text-right">Opening</TableHead>
                        <TableHead className="text-right">Closing</TableHead>
                        <TableHead>Currency</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Action</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {statements.map((s) => (
                        <TableRow key={s.id} onClick={() => loadTransactions(s.id)} className="cursor-pointer hover:bg-muted/50">
                          <TableCell className="font-mono">{s.statementNumber}</TableCell>
                          <TableCell>{s.statementDate.slice(0,10)}</TableCell>
                          <TableCell className="text-right">{s.openingBalance.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</TableCell>
                          <TableCell className="text-right">{s.closingBalance.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</TableCell>
                          <TableCell>{s.currency}</TableCell>
                          <TableCell>{statusBadge(s.status)}</TableCell>
                          <TableCell><Button size="sm" onClick={(e) => { e.stopPropagation(); loadTransactions(s.id); }}>View</Button></TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </div>
            </Card>
          </div>

          <Card>
            <div className="p-4">
              <h2 className="font-semibold mb-3">Statement Transactions {activeStatementId && <span className="text-muted-foreground ml-2">({transactions.length} rows)</span>}</h2>
              <form onSubmit={handleCreateTransaction} className="space-y-3 mb-4">
                <input type="hidden" value={activeStatementId} onChange={(e) => setTxnForm({ ...txnForm, statementId: e.target.value })} />
                <div className="grid grid-cols-2 gap-3">
                  <Input placeholder="Bank reference" value={txnForm.bankReference} onChange={(e) => setTxnForm({ ...txnForm, bankReference: e.target.value })} />
                  <Select value={txnForm.debitCredit} onValueChange={(v) => setTxnForm({ ...txnForm, debitCredit: v })}>
                    <Select.Item value="DBIT">Debit</Select.Item>
                    <Select.Item value="CRDT">Credit</Select.Item>
                  </Select>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <Input type="date" value={txnForm.transactionDate} onChange={(e) => setTxnForm({ ...txnForm, transactionDate: e.target.value })} />
                  <Input type="date" value={txnForm.valueDate} onChange={(e) => setTxnForm({ ...txnForm, valueDate: e.target.value })} />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <Input type="number" step="0.01" placeholder="Amount" value={txnForm.amount} onChange={(e) => setTxnForm({ ...txnForm, amount: e.target.value })} />
                  <Input placeholder="Counterparty name" value={txnForm.counterpartyName} onChange={(e) => setTxnForm({ ...txnForm, counterpartyName: e.target.value })} />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <Input type="number" step="0.01" placeholder="Balance after" value={txnForm.balanceAfter} onChange={(e) => setTxnForm({ ...txnForm, balanceAfter: e.target.value })} />
                </div>
                <div className="flex justify-end gap-2">
                  <Button type="submit" disabled={!activeStatementId}>Add Transaction</Button>
                </div>
              </form>
              <div className="overflow-x-auto">
                {transactions.length === 0 ? <EmptyState /> : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Bank Ref</TableHead>
                        <TableHead>Date</TableHead>
                        <TableHead>Type</TableHead>
                        <TableHead className="text-right">Amount</TableHead>
                        <TableHead className="text-right">Balance</TableHead>
                        <TableHead>Counterparty</TableHead>
                        <TableHead>Status</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {transactions.map((t) => (
                        <TableRow key={t.id}>
                          <TableCell className="font-mono text-sm">{t.bankReference}</TableCell>
                          <TableCell>{t.transactionDate.slice(0,10)}</TableCell>
                          <TableCell>{t.debitCredit}</TableCell>
                          <TableCell className="text-right">{t.amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</TableCell>
                          <TableCell className="text-right">{(t.balanceAfter ?? 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</TableCell>
                          <TableCell>{t.counterpartyName || '—'}</TableCell>
                          <TableCell>{statusBadge(t.status)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </div>
            </div>
          </Card>
        </TabsContent>

        <TabsContent value="reconciliation">
          <Card>
            <div className="p-4 flex items-center gap-2 justify-between">
              <h2 className="font-semibold">Auto-Reconcile</h2>
              <Button onClick={handleAutoReconcile} disabled={!activeStatementId}>
                <RefreshCw className="h-4 w-4 mr-1" />
                Run Auto-Match
              </Button>
            </div>
            <p className="px-4 pb-4 text-sm text-muted-foreground">
              Matches statement transactions to payment instructions by amount, date proximity and counterparty name.
            </p>
          </Card>

          <Card>
            <div className="overflow-x-auto p-4">
              <h2 className="font-semibold mb-3">Reconciliation Log</h2>
              {reconciliations.length === 0 ? <EmptyState /> : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Payment</TableHead>
                      <TableHead>Statement Txn</TableHead>
                      <TableHead className="text-right">Amount</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Reconciled At</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {reconciliations.map((r) => (
                      <TableRow key={r.id}>
                        <TableCell className="font-mono text-sm">{r.paymentInstructionId.slice(0,8)}</TableCell>
                        <TableCell className="font-mono text-sm">{r.statementTransactionId.slice(0,8)}</TableCell>
                        <TableCell className="text-right">{r.amountMatched.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</TableCell>
                        <TableCell>{statusBadge(r.status)}</TableCell>
                        <TableCell>{r.reconciledAt.slice(0,16).replace('T',' ')}</TableCell>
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