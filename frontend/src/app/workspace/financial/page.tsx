'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Card, CardHeader, CardTitle, CardContent, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Modal } from '@/components/ui/modal';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Textarea } from '@/components/ui/textarea';
import { apiGet, apiPost } from '@/lib/api';
import {
  DollarSign, RefreshCw, Plus, Search, Filter, ChevronDown, ChevronUp,
  MoreHorizontal, Settings, Play, Pause, RotateCcw, Trash2, Edit, Eye,
  Download, Upload, Cloud, Server, Zap, Shield, Link, Unlink, Wrench,
  Monitor, Activity, Loader2, CheckCircle, AlertCircle, XCircle, Clock,
  FileCheck, FileX, FileQuestion, Search as SearchIcon, Zap as ZapIcon,
  Brain, Cpu, Layers, Box, Check, X, AlertTriangle, Info, BarChart,
  ChevronRight, ChevronLeft, Expand, Minimize, Copy, Clipboard,
  TrendingUp, TrendingDown, PieChart, Receipt, CreditCard, Banknote,
  Calculator, FileText, UserCheck, Building2, ArrowRightLeft, Calendar
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';

interface Invoice {
  id: string;
  invoice_number: string;
  supplier_id: string;
  supplier_name: string;
  status: 'draft' | 'pending' | 'approved' | 'rejected' | 'paid' | 'overdue' | 'cancelled';
  type: 'purchase' | 'sales' | 'credit' | 'debit';
  subtotal: number;
  tax_amount: number;
  total_amount: number;
  currency: string;
  invoice_date: string;
  due_date: string;
  paid_date?: string;
  po_number?: string;
  line_items: InvoiceLineItem[];
  created_at: string;
  updated_at: string;
}

interface InvoiceLineItem {
  id: string;
  description: string;
  quantity: number;
  unit_price: number;
  tax_rate: number;
  total: number;
}

interface Payment {
  id: string;
  payment_number: string;
  invoice_id?: string;
  invoice_number?: string;
  supplier_id: string;
  supplier_name: string;
  amount: number;
  currency: string;
  method: 'bank_transfer' | 'upi' | 'card' | 'cash' | 'cheque' | 'razorpay' | 'other';
  status: 'pending' | 'processing' | 'completed' | 'failed' | 'refunded' | 'cancelled';
  reference?: string;
  paid_at?: string;
  created_at: string;
}

interface JournalEntry {
  id: string;
  entry_number: string;
  date: string;
  description: string;
  reference?: string;
  lines: JournalEntryLine[];
  status: 'draft' | 'posted' | 'reversed';
  total_debit: number;
  total_credit: number;
  created_at: string;
}

interface JournalEntryLine {
  account_id: string;
  account_name: string;
  account_code: string;
  debit: number;
  credit: number;
  description?: string;
}

interface Budget {
  id: string;
  name: string;
  period_start: string;
  period_end: string;
  department?: string;
  cost_center?: string;
  total_amount: number;
  spent_amount: number;
  committed_amount: number;
  available_amount: number;
  status: 'draft' | 'active' | 'exceeded' | 'closed';
  lines: BudgetLine[];
  created_at: string;
}

interface BudgetLine {
  category: string;
  allocated: number;
  spent: number;
  committed: number;
  available: number;
}

interface BankAccount {
  id: string;
  name: string;
  account_number: string;
  bank_name: string;
  branch?: string;
  ifsc?: string;
  swift?: string;
  type: 'current' | 'savings' | 'credit' | 'loan';
  currency: string;
  balance: number;
  available_balance: number;
  status: 'active' | 'inactive' | 'closed';
  is_primary: boolean;
  created_at: string;
}

interface FinancialAccount {
  id: string;
  code: string;
  name: string;
  type: 'asset' | 'liability' | 'equity' | 'revenue' | 'expense';
  parent_id?: string;
  is_active: boolean;
  balance: number;
  description?: string;
}

interface TaxRate {
  id: string;
  name: string;
  rate: number;
  type: 'gst' | 'vat' | 'service_tax' | 'customs' | 'tds' | 'other';
  applicable_on: 'purchase' | 'sales' | 'both';
  hsn_sac_code?: string;
  is_active: boolean;
  effective_from: string;
  effective_to?: string;
}

const statusColors = {
  draft: 'bg-slate-100 text-slate-700',
  pending: 'bg-amber-100 text-amber-700',
  approved: 'bg-blue-100 text-blue-700',
  rejected: 'bg-red-100 text-red-700',
  paid: 'bg-emerald-100 text-emerald-700',
  overdue: 'bg-red-100 text-red-700',
  cancelled: 'bg-slate-100 text-slate-500',
  processing: 'bg-blue-100 text-blue-700',
  completed: 'bg-emerald-100 text-emerald-700',
  failed: 'bg-red-100 text-red-700',
  refunded: 'bg-purple-100 text-purple-700',
  posted: 'bg-emerald-100 text-emerald-700',
  reversed: 'bg-amber-100 text-amber-700',
  active: 'bg-emerald-100 text-emerald-700',
  exceeded: 'bg-red-100 text-red-700',
  closed: 'bg-slate-100 text-slate-500',
  inactive: 'bg-slate-100 text-slate-500',
};

const typeColors = {
  purchase: 'bg-blue-100 text-blue-700',
  sales: 'bg-emerald-100 text-emerald-700',
  credit: 'bg-purple-100 text-purple-700',
  debit: 'bg-orange-100 text-orange-700',
};

const paymentMethodIcons: Record<string, React.ComponentType<{ className?: string }>> = {
  bank_transfer: Building2,
  upi: Smartphone,
  card: CreditCard,
  cash: Banknote,
  cheque: FileText,
  razorpay: Zap,
  other: Settings,
};

import { Smartphone } from 'lucide-react';

const inr = (n: number) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(n || 0);

export default function FinancialPage() {
  const [activeTab, setActiveTab] = useState<'invoices' | 'payments' | 'journal' | 'budgets' | 'accounts' | 'bank' | 'tax'>('invoices');
  const [loading, setLoading] = useState(false);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [journalEntries, setJournalEntries] = useState<JournalEntry[]>([]);
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [accounts, setAccounts] = useState<FinancialAccount[]>([]);
  const [bankAccounts, setBankAccounts] = useState<BankAccount[]>([]);
  const [taxRates, setTaxRates] = useState<TaxRate[]>([]);
  const [selectedInvoice, setSelectedInvoice] = useState<Invoice | null>(null);
  const [selectedPayment, setSelectedPayment] = useState<Payment | null>(null);
  const [selectedJournal, setSelectedJournal] = useState<JournalEntry | null>(null);
  const [selectedBudget, setSelectedBudget] = useState<Budget | null>(null);
  const [selectedAccount, setSelectedAccount] = useState<FinancialAccount | null>(null);
  const [selectedBank, setSelectedBank] = useState<BankAccount | null>(null);
  const [selectedTax, setSelectedTax] = useState<TaxRate | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [filters, setFilters] = useState({ status: '', type: '' });
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [createType, setCreateType] = useState<'invoice' | 'payment' | 'journal' | 'budget' | 'account' | 'bank' | 'tax'>('invoice');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [invoicesRes, paymentsRes, journalRes, budgetsRes, accountsRes, bankRes, taxRes] = await Promise.allSettled([
        apiGet('/private/financial/invoices?organization_id=current&limit=100'),
        apiGet('/private/financial/payments?organization_id=current&limit=100'),
        apiGet('/private/financial/journal-entries?organization_id=current&limit=100'),
        apiGet('/private/financial/budgets?organization_id=current&limit=100'),
        apiGet('/private/financial/accounts?organization_id=current&limit=100'),
        apiGet('/private/financial/bank-accounts?organization_id=current&limit=100'),
        apiGet('/private/financial/tax-rates?organization_id=current&limit=100'),
      ]);

      if (invoicesRes.status === 'fulfilled') setInvoices(invoicesRes.value.items || []);
      if (paymentsRes.status === 'fulfilled') setPayments(paymentsRes.value.items || []);
      if (journalRes.status === 'fulfilled') setJournalEntries(journalRes.value.items || []);
      if (budgetsRes.status === 'fulfilled') setBudgets(budgetsRes.value.items || []);
      if (accountsRes.status === 'fulfilled') setAccounts(accountsRes.value.items || []);
      if (bankRes.status === 'fulfilled') setBankAccounts(bankRes.value.items || []);
      if (taxRes.status === 'fulfilled') setTaxRates(taxRes.value.items || []);
    } catch (error) {
      console.error('Failed to load financial data:', error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreate = async (data: any) => {
    try {
      let endpoint = '';
      switch (createType) {
        case 'invoice':
          endpoint = '/private/financial/invoices';
          break;
        case 'payment':
          endpoint = '/private/financial/payments';
          break;
        case 'journal':
          endpoint = '/private/financial/journal-entries';
          break;
        case 'budget':
          endpoint = '/private/financial/budgets';
          break;
        case 'account':
          endpoint = '/private/financial/accounts';
          break;
        case 'bank':
          endpoint = '/private/financial/bank-accounts';
          break;
        case 'tax':
          endpoint = '/private/financial/tax-rates';
          break;
      }
      await apiPost(endpoint, { ...data, organization_id: 'current' });
      setShowCreateModal(false);
      loadData();
    } catch (error) {
      console.error('Failed to create:', error);
      alert('Failed to create. Please try again.');
    }
  };

  const filteredInvoices = invoices.filter(i =>
    i.invoice_number.toLowerCase().includes(searchQuery.toLowerCase()) ||
    i.supplier_name.toLowerCase().includes(searchQuery.toLowerCase())
  ).filter(i => {
    if (filters.status && i.status !== filters.status) return false;
    if (filters.type && i.type !== filters.type) return false;
    return true;
  });

  const totalReceivable = invoices.filter(i => i.type === 'sales' && (i.status === 'approved' || i.status === 'pending' || i.status === 'overdue')).reduce((sum, i) => sum + i.total_amount, 0);
  const totalPayable = invoices.filter(i => i.type === 'purchase' && (i.status === 'approved' || i.status === 'pending' || i.status === 'overdue')).reduce((sum, i) => sum + i.total_amount, 0);
  const overdueAmount = invoices.filter(i => i.status === 'overdue').reduce((sum, i) => sum + i.total_amount, 0);
  const totalBankBalance = bankAccounts.filter(b => b.status === 'active').reduce((sum, b) => sum + b.available_balance, 0);

  const paymentStatusCounts = payments.reduce((acc, p) => {
    acc[p.status] = (acc[p.status] || 0) + 1;
    return acc;
  }, {} as Record<string, number>);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Financial Management</h1>
          <p className="text-slate-500">Invoices, payments, journal entries, budgets & banking</p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={() => loadData()} disabled={loading}>
            <RefreshCw className={cn('h-4 w-4 mr-2', loading && 'animate-spin')} /> Refresh
          </Button>
          <Button onClick={() => {
            const typeMap: Record<string, any> = {
              invoices: 'invoice',
              payments: 'payment',
              journal: 'journal',
              budgets: 'budget',
              accounts: 'account',
              bank: 'bank',
              tax: 'tax',
            };
            setCreateType(typeMap[activeTab] || 'invoice');
            setShowCreateModal(true);
          }}>
            <Plus className="h-4 w-4 mr-2" /> New {activeTab === 'journal' ? 'Entry' : activeTab.slice(0, -1).charAt(0).toUpperCase() + activeTab.slice(1, -1)}
          </Button>
        </div>
      </div>

      {/* Financial Summary Cards */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Total Receivable" value={inr(totalReceivable)} icon={<ArrowRightLeft className="h-5 w-5" />} color="text-emerald-600" />
        <StatCard label="Total Payable" value={inr(totalPayable)} icon={<ArrowRightLeft className="h-5 w-5" />} color="text-red-600" />
        <StatCard label="Overdue Amount" value={inr(overdueAmount)} icon={<AlertTriangle className="h-5 w-5" />} color="text-red-600" />
        <StatCard label="Bank Balance" value={inr(totalBankBalance)} icon={<Building2 className="h-5 w-5" />} color="text-blue-600" />
      </div>

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <TabsList className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-7">
          <TabsTrigger value="invoices"><Receipt className="h-4 w-4 mr-2" />Invoices</TabsTrigger>
          <TabsTrigger value="payments"><CreditCard className="h-4 w-4 mr-2" />Payments</TabsTrigger>
          <TabsTrigger value="journal"><FileText className="h-4 w-4 mr-2" />Journal</TabsTrigger>
          <TabsTrigger value="budgets"><Calculator className="h-4 w-4 mr-2" />Budgets</TabsTrigger>
          <TabsTrigger value="accounts"><Building2 className="h-4 w-4 mr-2" />Chart of Accounts</TabsTrigger>
          <TabsTrigger value="bank"><Banknote className="h-4 w-4 mr-2" />Bank Accounts</TabsTrigger>
          <TabsTrigger value="tax"><FileText className="h-4 w-4 mr-2" />Tax Rates</TabsTrigger>
        </TabsList>

        {/* Invoices Tab */}
        <TabsContent value="invoices" className="space-y-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle>Invoices ({filteredInvoices.length})</CardTitle>
              <div className="flex items-center gap-2">
                <Select value={filters.type} onValueChange={v => setFilters({...filters, type: v})}>
                  <SelectTrigger className="w-40"><SelectValue placeholder="All Types" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="">All Types</SelectItem>
                    <SelectItem value="purchase">Purchase</SelectItem>
                    <SelectItem value="sales">Sales</SelectItem>
                    <SelectItem value="credit">Credit Note</SelectItem>
                    <SelectItem value="debit">Debit Note</SelectItem>
                  </SelectContent>
                </Select>
                <Select value={filters.status} onValueChange={v => setFilters({...filters, status: v})}>
                  <SelectTrigger className="w-40"><SelectValue placeholder="All Status" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="">All Status</SelectItem>
                    <SelectItem value="draft">Draft</SelectItem>
                    <SelectItem value="pending">Pending</SelectItem>
                    <SelectItem value="approved">Approved</SelectItem>
                    <SelectItem value="rejected">Rejected</SelectItem>
                    <SelectItem value="paid">Paid</SelectItem>
                    <SelectItem value="overdue">Overdue</SelectItem>
                    <SelectItem value="cancelled">Cancelled</SelectItem>
                  </SelectContent>
                </Select>
                <Input placeholder="Search invoices..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)} className="w-64" />
              </div>
            </CardHeader>
            <CardContent>
              <ScrollArea className="h-[600px]">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Invoice #</TableHead>
                      <TableHead>Supplier</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Invoice Date</TableHead>
                      <TableHead>Due Date</TableHead>
                      <TableHead className="text-right">Subtotal</TableHead>
                      <TableHead className="text-right">Tax</TableHead>
                      <TableHead className="text-right">Total</TableHead>
                      <TableHead>PO Ref</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredInvoices.map(invoice => (
                      <TableRow key={invoice.id} onClick={() => setSelectedInvoice(invoice)} className="cursor-pointer hover:bg-slate-50">
                        <TableCell className="font-medium">{invoice.invoice_number}</TableCell>
                        <TableCell>{invoice.supplier_name}</TableCell>
                        <TableCell><Badge className={cn(typeColors[invoice.type])}>{invoice.type}</Badge></TableCell>
                        <TableCell>
                          <Badge className={cn(statusColors[invoice.status])}>
                            {invoice.status === 'overdue' && <AlertCircle className="h-3 w-3 mr-1" />}
                            {invoice.status === 'paid' && <CheckCircle className="h-3 w-3 mr-1" />}
                            {invoice.status}
                          </Badge>
                        </TableCell>
                        <TableCell>{format(new Date(invoice.invoice_date), 'MMM dd, yyyy')}</TableCell>
                        <TableCell className={invoice.status === 'overdue' ? 'text-red-600 font-medium' : ''}>
                          {format(new Date(invoice.due_date), 'MMM dd, yyyy')}
                        </TableCell>
                        <TableCell className="text-right font-mono">{inr(invoice.subtotal)}</TableCell>
                        <TableCell className="text-right font-mono">{inr(invoice.tax_amount)}</TableCell>
                        <TableCell className="text-right font-bold font-mono">{inr(invoice.total_amount)}</TableCell>
                        <TableCell>{invoice.po_number || '-'}</TableCell>
                        <TableCell>
                          <Button variant="ghost" size="icon" onClick={e => { e.stopPropagation(); setSelectedInvoice(invoice); }}><Eye className="h-4 w-4" /></Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </ScrollArea>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Payments Tab */}
        <TabsContent value="payments" className="space-y-4">
          <Card>
            <CardHeader><CardTitle>Payments ({payments.length})</CardTitle></CardHeader>
            <CardContent>
              <ScrollArea className="h-[600px]">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Payment #</TableHead>
                      <TableHead>Invoice</TableHead>
                      <TableHead>Supplier</TableHead>
                      <TableHead>Amount</TableHead>
                      <TableHead>Method</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Reference</TableHead>
                      <TableHead>Paid At</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {payments.map(payment => {
                      const MethodIcon = paymentMethodIcons[payment.method] || Settings;
                      return (
                        <TableRow key={payment.id} onClick={() => setSelectedPayment(payment)} className="cursor-pointer hover:bg-slate-50">
                          <TableCell className="font-medium">{payment.payment_number}</TableCell>
                          <TableCell>{payment.invoice_number || '-'}</TableCell>
                          <TableCell>{payment.supplier_name}</TableCell>
                          <TableCell className="font-mono font-bold">{inr(payment.amount)}</TableCell>
                          <TableCell>
                            <Badge variant="outline" className="flex items-center gap-1">
                              <MethodIcon className="h-3 w-3" />
                              {payment.method.replace('_', ' ')}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            <Badge className={cn(statusColors[payment.status])}>
                              {payment.status === 'completed' && <CheckCircle className="h-3 w-3 mr-1" />}
                              {payment.status === 'failed' && <XCircle className="h-3 w-3 mr-1" />}
                              {payment.status === 'processing' && <Loader2 className="h-3 w-3 mr-1 animate-spin" />}
                              {payment.status}
                            </Badge>
                          </TableCell>
                          <TableCell className="font-mono text-sm">{payment.reference || '-'}</TableCell>
                          <TableCell>{payment.paid_at ? format(new Date(payment.paid_at), 'MMM dd, HH:mm') : '-'}</TableCell>
                          <TableCell>
                            <Button variant="ghost" size="icon" onClick={e => { e.stopPropagation(); setSelectedPayment(payment); }}><Eye className="h-4 w-4" /></Button>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </ScrollArea>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Journal Entries Tab */}
        <TabsContent value="journal" className="space-y-4">
          <Card>
            <CardHeader><CardTitle>Journal Entries ({journalEntries.length})</CardTitle></CardHeader>
            <CardContent>
              <ScrollArea className="h-[600px]">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Entry #</TableHead>
                      <TableHead>Date</TableHead>
                      <TableHead>Description</TableHead>
                      <TableHead>Reference</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Total Debit</TableHead>
                      <TableHead className="text-right">Total Credit</TableHead>
                      <TableHead>Lines</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {journalEntries.map(entry => (
                      <TableRow key={entry.id} onClick={() => setSelectedJournal(entry)} className="cursor-pointer hover:bg-slate-50">
                        <TableCell className="font-medium">{entry.entry_number}</TableCell>
                        <TableCell>{format(new Date(entry.date), 'MMM dd, yyyy')}</TableCell>
                        <TableCell className="max-w-xs truncate">{entry.description}</TableCell>
                        <TableCell>{entry.reference || '-'}</TableCell>
                        <TableCell><Badge className={cn(statusColors[entry.status])}>{entry.status}</Badge></TableCell>
                        <TableCell className="text-right font-mono">{inr(entry.total_debit)}</TableCell>
                        <TableCell className="text-right font-mono">{inr(entry.total_credit)}</TableCell>
                        <TableCell>{entry.lines.length}</TableCell>
                        <TableCell>
                          <Button variant="ghost" size="icon" onClick={e => { e.stopPropagation(); setSelectedJournal(entry); }}><Eye className="h-4 w-4" /></Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </ScrollArea>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Budgets Tab */}
        <TabsContent value="budgets" className="space-y-4">
          <Card>
            <CardHeader><CardTitle>Budgets ({budgets.length})</CardTitle></CardHeader>
            <CardContent>
              <ScrollArea className="h-[600px]">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Budget</TableHead>
                      <TableHead>Period</TableHead>
                      <TableHead>Department</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Allocated</TableHead>
                      <TableHead className="text-right">Spent</TableHead>
                      <TableHead className="text-right">Committed</TableHead>
                      <TableHead className="text-right">Available</TableHead>
                      <TableHead>Utilization</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {budgets.map(budget => {
                      const utilization = budget.total_amount > 0 ? ((budget.spent_amount + budget.committed_amount) / budget.total_amount * 100).toFixed(1) : '0';
                      return (
                        <TableRow key={budget.id} onClick={() => setSelectedBudget(budget)} className="cursor-pointer hover:bg-slate-50">
                          <TableCell className="font-medium">{budget.name}</TableCell>
                          <TableCell>{format(new Date(budget.period_start), 'MMM dd')} - {format(new Date(budget.period_end), 'MMM dd, yyyy')}</TableCell>
                          <TableCell>{budget.department || budget.cost_center || '-'}</TableCell>
                          <TableCell><Badge className={cn(statusColors[budget.status])}>{budget.status}</Badge></TableCell>
                          <TableCell className="text-right font-mono">{inr(budget.total_amount)}</TableCell>
                          <TableCell className="text-right font-mono">{inr(budget.spent_amount)}</TableCell>
                          <TableCell className="text-right font-mono">{inr(budget.committed_amount)}</TableCell>
                          <TableCell className="text-right font-mono">{inr(budget.available_amount)}</TableCell>
                          <TableCell>
                            <div className="w-32 h-2 bg-slate-200 rounded-full overflow-hidden">
                              <div className="h-full bg-violet-600" style={{ width: `${Math.min(parseFloat(utilization), 100)}%` }} />
                            </div>
                          </TableCell>
                          <TableCell>
                            <Button variant="ghost" size="icon" onClick={e => { e.stopPropagation(); setSelectedBudget(budget); }}><Eye className="h-4 w-4" /></Button>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </ScrollArea>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Chart of Accounts Tab */}
        <TabsContent value="accounts" className="space-y-4">
          <Card>
            <CardHeader><CardTitle>Chart of Accounts ({accounts.length})</CardTitle></CardHeader>
            <CardContent>
              <ScrollArea className="h-[600px]">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Code</TableHead>
                      <TableHead>Name</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead>Parent</TableHead>
                      <TableHead className="text-right">Balance</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {accounts.map(account => {
                      const typeColors = {
                        asset: 'bg-blue-100 text-blue-700',
                        liability: 'bg-red-100 text-red-700',
                        equity: 'bg-purple-100 text-purple-700',
                        revenue: 'bg-emerald-100 text-emerald-700',
                        expense: 'bg-orange-100 text-orange-700',
                      };
                      return (
                        <TableRow key={account.id} onClick={() => setSelectedAccount(account)} className="cursor-pointer hover:bg-slate-50">
                          <TableCell className="font-mono font-medium">{account.code}</TableCell>
                          <TableCell className="font-medium">{account.name}</TableCell>
                          <TableCell><Badge className={cn(typeColors[account.type])}>{account.type}</Badge></TableCell>
                          <TableCell>{account.parent_id || '-'}</TableCell>
                          <TableCell className="text-right font-mono">{inr(account.balance)}</TableCell>
                          <TableCell><Badge variant={account.is_active ? 'default' : 'secondary'}>{account.is_active ? 'Active' : 'Inactive'}</Badge></TableCell>
                          <TableCell>
                            <Button variant="ghost" size="icon" onClick={e => { e.stopPropagation(); setSelectedAccount(account); }}><Eye className="h-4 w-4" /></Button>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </ScrollArea>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Bank Accounts Tab */}
        <TabsContent value="bank" className="space-y-4">
          <Card>
            <CardHeader><CardTitle>Bank Accounts ({bankAccounts.length})</CardTitle></CardHeader>
            <CardContent>
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {bankAccounts.map(bank => (
                  <BankAccountCard key={bank.id} bank={bank} onClick={() => setSelectedBank(bank)} />
                ))}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tax Rates Tab */}
        <TabsContent value="tax" className="space-y-4">
          <Card>
            <CardHeader><CardTitle>Tax Rates ({taxRates.length})</CardTitle></CardHeader>
            <CardContent>
              <ScrollArea className="h-[600px]">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Name</TableHead>
                      <TableHead>Rate</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead>Applicable On</TableHead>
                      <TableHead>HSN/SAC</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Effective</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {taxRates.map(tax => (
                      <TableRow key={tax.id} onClick={() => setSelectedTax(tax)} className="cursor-pointer hover:bg-slate-50">
                        <TableCell className="font-medium">{tax.name}</TableCell>
                        <TableCell className="font-mono font-bold">{tax.rate}%</TableCell>
                        <TableCell><Badge variant="outline">{tax.type.toUpperCase()}</Badge></TableCell>
                        <TableCell><Badge variant="outline">{tax.applicable_on}</Badge></TableCell>
                        <TableCell>{tax.hsn_sac_code || '-'}</TableCell>
                        <TableCell><Badge variant={tax.is_active ? 'default' : 'secondary'}>{tax.is_active ? 'Active' : 'Inactive'}</Badge></TableCell>
                        <TableCell>{format(new Date(tax.effective_from), 'MMM dd, yyyy')}{tax.effective_to ? ` - ${format(new Date(tax.effective_to), 'MMM dd, yyyy')}` : ''}</TableCell>
                        <TableCell>
                          <Button variant="ghost" size="icon" onClick={e => { e.stopPropagation(); setSelectedTax(tax); }}><Eye className="h-4 w-4" /></Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </ScrollArea>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Detail Modals */}
      {selectedInvoice && <InvoiceDetailModal invoice={selectedInvoice} onClose={() => setSelectedInvoice(null)} />}
      {selectedPayment && <PaymentDetailModal payment={selectedPayment} onClose={() => setSelectedPayment(null)} />}
      {selectedJournal && <JournalDetailModal journal={selectedJournal} onClose={() => setSelectedJournal(null)} />}
      {selectedBudget && <BudgetDetailModal budget={selectedBudget} onClose={() => setSelectedBudget(null)} />}
      {selectedAccount && <AccountDetailModal account={selectedAccount} onClose={() => setSelectedAccount(null)} />}
      {selectedBank && <BankDetailModal bank={selectedBank} onClose={() => setSelectedBank(null)} />}
      {selectedTax && <TaxDetailModal tax={selectedTax} onClose={() => setSelectedTax(null)} />}

      {/* Create Modal */}
      {showCreateModal && <CreateModal type={createType} onClose={() => setShowCreateModal(false)} onSubmit={handleCreate} />}
    </div>
  );
}

// Helper Components
function StatCard({ label, value, icon, color }: { label: string; value: string | number | React.ReactNode; icon: React.ReactNode; color?: string }) {
  return (
    <Card>
      <CardContent className="p-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm text-slate-500">{label}</p>
            <p className={`text-2xl font-bold ${color || 'text-slate-900'}`}>{typeof value === 'string' || typeof value === 'number' ? value : ''}</p>
            {typeof value === 'object' && value}
          </div>
          <div className="p-2 bg-emerald-100 rounded-lg">{icon}</div>
        </div>
      </CardContent>
    </Card>
  );
}

function BankAccountCard({ bank, onClick }: { bank: BankAccount; onClick: () => void }) {
  const typeLabels = { current: 'Current', savings: 'Savings', credit: 'Credit', loan: 'Loan' };
  return (
    <Card className="hover:shadow-lg transition-shadow cursor-pointer h-full" onClick={onClick}>
      <CardContent className="p-4">
        <div className="flex items-start justify-between mb-3">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-100">
              <Building2 className="h-6 w-6 text-blue-600" />
            </div>
            <div>
              <h4 className="font-medium text-slate-900">{bank.name}</h4>
              <p className="text-xs text-slate-500">{bank.bank_name}</p>
            </div>
          </div>
          {bank.is_primary && <Badge variant="default" className="text-xs">Primary</Badge>}
        </div>

        <div className="space-y-2 mb-3">
          <p className="text-sm text-slate-600"><strong>A/c:</strong> {bank.account_number}</p>
          {bank.ifsc && <p className="text-sm text-slate-600"><strong>IFSC:</strong> {bank.ifsc}</p>}
          {bank.swift && <p className="text-sm text-slate-600"><strong>SWIFT:</strong> {bank.swift}</p>}
        </div>

        <div className="flex items-center gap-2 mb-3">
          <Badge className={cn(
            bank.type === 'current' ? 'bg-blue-100 text-blue-700' :
            bank.type === 'savings' ? 'bg-emerald-100 text-emerald-700' :
            bank.type === 'credit' ? 'bg-purple-100 text-purple-700' : 'bg-orange-100 text-orange-700'
          )}>{typeLabels[bank.type]}</Badge>
          <Badge variant="outline" className="text-xs">{bank.currency}</Badge>
        </div>

        <div className="flex items-center justify-between pt-3 border-t">
          <div>
            <p className="text-xs text-slate-500">Available Balance</p>
            <p className="text-xl font-bold text-slate-900">{inr(bank.available_balance)}</p>
          </div>
          <Badge variant={bank.status === 'active' ? 'default' : 'secondary'}>{bank.status}</Badge>
        </div>
      </CardContent>
    </Card>
  );
}

// Detail Modals
function InvoiceDetailModal({ invoice, onClose }: { invoice: Invoice; onClose: () => void }) {
  return (
    <Modal isOpen={true} onClose={onClose} size="xl">
      <div className="space-y-6">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-violet-100">
              <Receipt className="h-6 w-6 text-violet-600" />
            </div>
            <div>
              <h2 className="text-2xl font-bold">{invoice.invoice_number}</h2>
              <p className="text-slate-500">{invoice.supplier_name}</p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 rounded hover:bg-slate-100"><X className="h-5 w-5" /></button>
        </div>

        <Tabs defaultValue="overview" className="space-y-4">
          <TabsList>
            <TabsTrigger value="overview">Overview</TabsTrigger>
            <TabsTrigger value="lines">Line Items</TabsTrigger>
            <TabsTrigger value="payments">Payments</TabsTrigger>
          </TabsList>

          <TabsContent value="overview" className="space-y-6">
            <div className="grid gap-4 md:grid-cols-4">
              <StatCard label="Status" value={<Badge className={cn(statusColors[invoice.status])}>{invoice.status}</Badge>} icon={<Activity className="h-5 w-5" />} />
              <StatCard label="Type" value={<Badge className={cn(typeColors[invoice.type])}>{invoice.type}</Badge>} icon={<FileText className="h-5 w-5" />} />
              <StatCard label="Invoice Date" value={format(new Date(invoice.invoice_date), 'MMM dd, yyyy')} icon={<Calendar className="h-5 w-5" />} />
              <StatCard label="Due Date" value={format(new Date(invoice.due_date), 'MMM dd, yyyy')} icon={<Clock className="h-5 w-5" />} />
            </div>

            <div className="grid gap-4 md:grid-cols-3">
              <StatCard label="Subtotal" value={inr(invoice.subtotal)} icon={<DollarSign className="h-5 w-5" />} />
              <StatCard label="Tax" value={inr(invoice.tax_amount)} icon={<Calculator className="h-5 w-5" />} />
              <StatCard label="Total" value={inr(invoice.total_amount)} icon={<DollarSign className="h-5 w-5" />} color="text-violet-600" />
            </div>

            <Card>
              <CardHeader><CardTitle>Details</CardTitle></CardHeader>
              <CardContent className="space-y-2">
                <p><strong>PO Reference:</strong> {invoice.po_number || 'N/A'}</p>
                <p><strong>Currency:</strong> {invoice.currency}</p>
                {invoice.paid_date && <p><strong>Paid Date:</strong> {format(new Date(invoice.paid_date), 'MMM dd, yyyy')}</p>}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="lines" className="space-y-4">
            <Card>
              <CardHeader><CardTitle>Line Items ({invoice.line_items.length})</CardTitle></CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Description</TableHead>
                      <TableHead className="text-right">Qty</TableHead>
                      <TableHead className="text-right">Unit Price</TableHead>
                      <TableHead className="text-right">Tax %</TableHead>
                      <TableHead className="text-right">Total</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {invoice.line_items.map((item, i) => (
                      <TableRow key={i}>
                        <TableCell className="font-medium">{item.description}</TableCell>
                        <TableCell className="text-right font-mono">{item.quantity}</TableCell>
                        <TableCell className="text-right font-mono">{inr(item.unit_price)}</TableCell>
                        <TableCell className="text-right font-mono">{item.tax_rate}%</TableCell>
                        <TableCell className="text-right font-bold font-mono">{inr(item.total)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="payments" className="space-y-4">
            <p className="text-slate-500 text-center py-8">Payment history for this invoice</p>
          </TabsContent>
        </Tabs>
      </div>
    </Modal>
  );
}

function PaymentDetailModal({ payment, onClose }: { payment: Payment; onClose: () => void }) {
  const MethodIcon = paymentMethodIcons[payment.method] || Settings;
  return (
    <Modal isOpen={true} onClose={onClose} size="lg">
      <div className="space-y-6">
        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-2xl font-bold">{payment.payment_number}</h2>
            <p className="text-slate-500">{payment.supplier_name}</p>
          </div>
          <button onClick={onClose} className="p-2 rounded hover:bg-slate-100"><X className="h-5 w-5" /></button>
        </div>

        <div className="grid gap-4 md:grid-cols-4">
          <StatCard label="Amount" value={inr(payment.amount)} icon={<DollarSign className="h-5 w-5" />} color="text-emerald-600" />
          <StatCard label="Method" value={<Badge variant="outline" className="flex items-center gap-1"><MethodIcon className="h-3 w-3" />{payment.method.replace('_', ' ')}</Badge>} icon={<CreditCard className="h-5 w-5" />} />
          <StatCard label="Status" value={<Badge className={cn(statusColors[payment.status])}>{payment.status}</Badge>} icon={<Activity className="h-5 w-5" />} />
          <StatCard label="Reference" value={payment.reference || 'N/A'} icon={<FileText className="h-5 w-5" />} />
        </div>

        <Card>
          <CardHeader><CardTitle>Details</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            {payment.invoice_number && <p><strong>Invoice:</strong> {payment.invoice_number}</p>}
            <p><strong>Currency:</strong> {payment.currency}</p>
            {payment.paid_at && <p><strong>Paid At:</strong> {format(new Date(payment.paid_at), 'MMM dd, yyyy HH:mm')}</p>}
          </CardContent>
        </Card>
      </div>
    </Modal>
  );
}

function JournalDetailModal({ journal, onClose }: { journal: JournalEntry; onClose: () => void }) {
  return (
    <Modal isOpen={true} onClose={onClose} size="xl">
      <div className="space-y-6">
        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-2xl font-bold">{journal.entry_number}</h2>
            <p className="text-slate-500">{format(new Date(journal.date), 'MMM dd, yyyy')}</p>
          </div>
          <button onClick={onClose} className="p-2 rounded hover:bg-slate-100"><X className="h-5 w-5" /></button>
        </div>

        <div className="grid gap-4 md:grid-cols-4">
          <StatCard label="Status" value={<Badge className={cn(statusColors[journal.status])}>{journal.status}</Badge>} icon={<Activity className="h-5 w-5" />} />
          <StatCard label="Total Debit" value={inr(journal.total_debit)} icon={<ArrowRightLeft className="h-5 w-5" />} color="text-red-600" />
          <StatCard label="Total Credit" value={inr(journal.total_credit)} icon={<ArrowRightLeft className="h-5 w-5" />} color="text-emerald-600" />
          <StatCard label="Balanced" value={journal.total_debit === journal.total_credit ? 'Yes' : 'No'} icon={journal.total_debit === journal.total_credit ? <CheckCircle className="h-5 w-5 text-emerald-600" /> : <XCircle className="h-5 w-5 text-red-600" />} />
        </div>

        <Card>
          <CardHeader><CardTitle>Journal Lines ({journal.lines.length})</CardTitle></CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Account</TableHead>
                  <TableHead>Code</TableHead>
                  <TableHead className="text-right">Debit</TableHead>
                  <TableHead className="text-right">Credit</TableHead>
                  <TableHead>Description</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {journal.lines.map((line, i) => (
                  <TableRow key={i}>
                    <TableCell className="font-medium">{line.account_name}</TableCell>
                    <TableCell className="font-mono">{line.account_code}</TableCell>
                    <TableCell className="text-right font-mono text-red-600">{line.debit > 0 ? inr(line.debit) : '-'}</TableCell>
                    <TableCell className="text-right font-mono text-emerald-600">{line.credit > 0 ? inr(line.credit) : '-'}</TableCell>
                    <TableCell>{line.description || '-'}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        {journal.reference && (
          <Card>
            <CardHeader><CardTitle>Reference</CardTitle></CardHeader>
            <CardContent><p>{journal.reference}</p></CardContent>
          </Card>
        )}
      </div>
    </Modal>
  );
}

function BudgetDetailModal({ budget, onClose }: { budget: Budget; onClose: () => void }) {
  const utilization = budget.total_amount > 0 ? ((budget.spent_amount + budget.committed_amount) / budget.total_amount * 100).toFixed(1) : '0';
  return (
    <Modal isOpen={true} onClose={onClose} size="xl">
      <div className="space-y-6">
        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-2xl font-bold">{budget.name}</h2>
            <p className="text-slate-500">{format(new Date(budget.period_start), 'MMM dd, yyyy')} - {format(new Date(budget.period_end), 'MMM dd, yyyy')}</p>
          </div>
          <button onClick={onClose} className="p-2 rounded hover:bg-slate-100"><X className="h-5 w-5" /></button>
        </div>

        <div className="grid gap-4 md:grid-cols-4">
          <StatCard label="Status" value={<Badge className={cn(statusColors[budget.status])}>{budget.status}</Badge>} icon={<Activity className="h-5 w-5" />} />
          <StatCard label="Allocated" value={inr(budget.total_amount)} icon={<DollarSign className="h-5 w-5" />} />
          <StatCard label="Utilization" value={`${utilization}%`} icon={<TrendingUp className="h-5 w-5" />} color={parseFloat(utilization) > 80 ? 'text-red-600' : 'text-violet-600'} />
          <StatCard label="Available" value={inr(budget.available_amount)} icon={<Calculator className="h-5 w-5" />} />
        </div>

        <Card>
          <CardHeader className="flex items-center justify-between"><CardTitle>Budget Lines</CardTitle><Badge>{budget.lines.length} categories</Badge></CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Category</TableHead>
                  <TableHead className="text-right">Allocated</TableHead>
                  <TableHead className="text-right">Spent</TableHead>
                  <TableHead className="text-right">Committed</TableHead>
                  <TableHead className="text-right">Available</TableHead>
                  <TableHead>Utilization</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {budget.lines.map((line, i) => {
                  const lineUtil = line.allocated > 0 ? ((line.spent + line.committed) / line.allocated * 100).toFixed(1) : '0';
                  return (
                    <TableRow key={i}>
                      <TableCell className="font-medium">{line.category}</TableCell>
                      <TableCell className="text-right font-mono">{inr(line.allocated)}</TableCell>
                      <TableCell className="text-right font-mono">{inr(line.spent)}</TableCell>
                      <TableCell className="text-right font-mono">{inr(line.committed)}</TableCell>
                      <TableCell className="text-right font-mono">{inr(line.available)}</TableCell>
                      <TableCell>
                        <div className="w-32 h-2 bg-slate-200 rounded-full overflow-hidden">
                          <div className="h-full bg-violet-600" style={{ width: `${Math.min(parseFloat(lineUtil), 100)}%` }} />
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>
    </Modal>
  );
}

function AccountDetailModal({ account, onClose }: { account: FinancialAccount; onClose: () => void }) {
  const typeColors = {
    asset: 'bg-blue-100 text-blue-700',
    liability: 'bg-red-100 text-red-700',
    equity: 'bg-purple-100 text-purple-700',
    revenue: 'bg-emerald-100 text-emerald-700',
    expense: 'bg-orange-100 text-orange-700',
  };
  return (
    <Modal isOpen={true} onClose={onClose} size="lg">
      <div className="space-y-6">
        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-2xl font-bold">{account.code} - {account.name}</h2>
            <p className="text-slate-500">{account.type}</p>
          </div>
          <button onClick={onClose} className="p-2 rounded hover:bg-slate-100"><X className="h-5 w-5" /></button>
        </div>

        <div className="grid gap-4 md:grid-cols-4">
          <StatCard label="Type" value={<Badge className={cn(typeColors[account.type])}>{account.type}</Badge>} icon={<Building2 className="h-5 w-5" />} />
          <StatCard label="Balance" value={inr(account.balance)} icon={<DollarSign className="h-5 w-5" />} color={account.balance < 0 ? 'text-red-600' : 'text-emerald-600'} />
          <StatCard label="Status" value={<Badge variant={account.is_active ? 'default' : 'secondary'}>{account.is_active ? 'Active' : 'Inactive'}</Badge>} icon={<Activity className="h-5 w-5" />} />
          <StatCard label="Parent" value={account.parent_id || 'Root'} icon={<Link className="h-5 w-5" />} />
        </div>

        {account.description && (
          <Card>
            <CardHeader><CardTitle>Description</CardTitle></CardHeader>
            <CardContent><p className="text-slate-600">{account.description}</p></CardContent>
          </Card>
        )}
      </div>
    </Modal>
  );
}

function BankDetailModal({ bank, onClose }: { bank: BankAccount; onClose: () => void }) {
  const typeLabels = { current: 'Current', savings: 'Savings', credit: 'Credit', loan: 'Loan' };
  return (
    <Modal isOpen={true} onClose={onClose} size="lg">
      <div className="space-y-6">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-100">
              <Building2 className="h-6 w-6 text-blue-600" />
            </div>
            <div>
              <h2 className="text-2xl font-bold">{bank.name}</h2>
              <p className="text-slate-500">{bank.bank_name}</p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 rounded hover:bg-slate-100"><X className="h-5 w-5" /></button>
        </div>

        <div className="grid gap-4 md:grid-cols-4">
          <StatCard label="Account #" value={bank.account_number} icon={<FileText className="h-5 w-5" />} />
          <StatCard label="Type" value={typeLabels[bank.type]} icon={<Building2 className="h-5 w-5" />} />
          <StatCard label="Balance" value={inr(bank.available_balance)} icon={<DollarSign className="h-5 w-5" />} color="text-blue-600" />
          <StatCard label="Status" value={<Badge variant={bank.status === 'active' ? 'default' : 'secondary'}>{bank.status}</Badge>} icon={<Activity className="h-5 w-5" />} />
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <Card>
            <CardHeader><CardTitle>Details</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {bank.branch && <p><strong>Branch:</strong> {bank.branch}</p>}
              {bank.ifsc && <p><strong>IFSC:</strong> {bank.ifsc}</p>}
              {bank.swift && <p><strong>SWIFT:</strong> {bank.swift}</p>}
              <p><strong>Currency:</strong> {bank.currency}</p>
              <p><strong>Primary:</strong> {bank.is_primary ? 'Yes' : 'No'}</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>Actions</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              <Button variant="outline" className="w-full">View Statement</Button>
              <Button variant="outline" className="w-full">Reconcile</Button>
              {bank.is_primary && <Button variant="outline" className="w-full">Set as Secondary</Button>}
            </CardContent>
          </Card>
        </div>
      </div>
    </Modal>
  );
}

function TaxDetailModal({ tax, onClose }: { tax: TaxRate; onClose: () => void }) {
  return (
    <Modal isOpen={true} onClose={onClose} size="lg">
      <div className="space-y-6">
        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-2xl font-bold">{tax.name}</h2>
            <p className="text-slate-500">{tax.rate}% {tax.type.toUpperCase()}</p>
          </div>
          <button onClick={onClose} className="p-2 rounded hover:bg-slate-100"><X className="h-5 w-5" /></button>
        </div>

        <div className="grid gap-4 md:grid-cols-4">
          <StatCard label="Rate" value={`${tax.rate}%`} icon={<Calculator className="h-5 w-5" />} color="text-violet-600" />
          <StatCard label="Type" value={<Badge variant="outline">{tax.type.toUpperCase()}</Badge>} icon={<FileText className="h-5 w-5" />} />
          <StatCard label="Applicable On" value={<Badge variant="outline">{tax.applicable_on}</Badge>} icon={<Receipt className="h-5 w-5" />} />
          <StatCard label="Status" value={<Badge variant={tax.is_active ? 'default' : 'secondary'}>{tax.is_active ? 'Active' : 'Inactive'}</Badge>} icon={<Activity className="h-5 w-5" />} />
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <Card>
            <CardHeader><CardTitle>Details</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {tax.hsn_sac_code && <p><strong>HSN/SAC Code:</strong> {tax.hsn_sac_code}</p>}
              <p><strong>Effective From:</strong> {format(new Date(tax.effective_from), 'MMM dd, yyyy')}</p>
              {tax.effective_to && <p><strong>Effective To:</strong> {format(new Date(tax.effective_to), 'MMM dd, yyyy')}</p>}
            </CardContent>
          </Card>
        </div>
      </div>
    </Modal>
  );
}

function CreateModal({ type, onClose, onSubmit }: { type: string; onClose: () => void; onSubmit: (data: any) => void }) {
  const [formData, setFormData] = useState<any>({});
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    await onSubmit(formData);
    setSubmitting(false);
  };

  const fields: Record<string, any[]> = {
    invoice: [
      { name: 'invoice_number', label: 'Invoice Number', type: 'text', required: true },
      { name: 'supplier_id', label: 'Supplier ID', type: 'text', required: true },
      { name: 'supplier_name', label: 'Supplier Name', type: 'text', required: true },
      { name: 'type', label: 'Type', type: 'select', options: ['purchase', 'sales', 'credit', 'debit'], required: true },
      { name: 'invoice_date', label: 'Invoice Date', type: 'date', required: true, default: new Date().toISOString().split('T')[0] },
      { name: 'due_date', label: 'Due Date', type: 'date', required: true },
      { name: 'subtotal', label: 'Subtotal', type: 'number', required: true, step: '0.01' },
      { name: 'tax_amount', label: 'Tax Amount', type: 'number', required: true, step: '0.01' },
      { name: 'total_amount', label: 'Total Amount', type: 'number', required: true, step: '0.01' },
      { name: 'currency', label: 'Currency', type: 'select', options: ['INR', 'USD', 'EUR'], default: 'INR' },
      { name: 'po_number', label: 'PO Number (optional)', type: 'text' },
    ],
    payment: [
      { name: 'payment_number', label: 'Payment Number', type: 'text', required: true },
      { name: 'invoice_id', label: 'Invoice ID (optional)', type: 'text' },
      { name: 'supplier_id', label: 'Supplier ID', type: 'text', required: true },
      { name: 'supplier_name', label: 'Supplier Name', type: 'text', required: true },
      { name: 'amount', label: 'Amount', type: 'number', required: true, step: '0.01' },
      { name: 'currency', label: 'Currency', type: 'select', options: ['INR', 'USD', 'EUR'], default: 'INR' },
      { name: 'method', label: 'Method', type: 'select', options: ['bank_transfer', 'upi', 'card', 'cash', 'cheque', 'razorpay', 'other'], required: true },
      { name: 'reference', label: 'Reference', type: 'text' },
    ],
    journal: [
      { name: 'entry_number', label: 'Entry Number', type: 'text', required: true },
      { name: 'date', label: 'Date', type: 'date', required: true, default: new Date().toISOString().split('T')[0] },
      { name: 'description', label: 'Description', type: 'text', required: true },
      { name: 'reference', label: 'Reference', type: 'text' },
      { name: 'lines', label: 'Lines (JSON)', type: 'textarea', required: true, placeholder: '[{"account_id":"...","account_name":"...","account_code":"...","debit":1000,"credit":0,"description":"..."}]' },
    ],
    budget: [
      { name: 'name', label: 'Budget Name', type: 'text', required: true },
      { name: 'period_start', label: 'Period Start', type: 'date', required: true },
      { name: 'period_end', label: 'Period End', type: 'date', required: true },
      { name: 'department', label: 'Department (optional)', type: 'text' },
      { name: 'cost_center', label: 'Cost Center (optional)', type: 'text' },
      { name: 'total_amount', label: 'Total Amount', type: 'number', required: true, step: '0.01' },
      { name: 'lines', label: 'Lines (JSON)', type: 'textarea', required: true, placeholder: '[{"category":"...","allocated":10000,"spent":0,"committed":0}]' },
    ],
    account: [
      { name: 'code', label: 'Account Code', type: 'text', required: true },
      { name: 'name', label: 'Account Name', type: 'text', required: true },
      { name: 'type', label: 'Type', type: 'select', options: ['asset', 'liability', 'equity', 'revenue', 'expense'], required: true },
      { name: 'parent_id', label: 'Parent Account ID (optional)', type: 'text' },
      { name: 'description', label: 'Description', type: 'textarea' },
    ],
    bank: [
      { name: 'name', label: 'Account Name', type: 'text', required: true },
      { name: 'account_number', label: 'Account Number', type: 'text', required: true },
      { name: 'bank_name', label: 'Bank Name', type: 'text', required: true },
      { name: 'branch', label: 'Branch', type: 'text' },
      { name: 'ifsc', label: 'IFSC', type: 'text' },
      { name: 'swift', label: 'SWIFT', type: 'text' },
      { name: 'type', label: 'Type', type: 'select', options: ['current', 'savings', 'credit', 'loan'], required: true },
      { name: 'currency', label: 'Currency', type: 'select', options: ['INR', 'USD', 'EUR'], default: 'INR' },
      { name: 'is_primary', label: 'Primary Account', type: 'checkbox', default: false },
    ],
    tax: [
      { name: 'name', label: 'Tax Name', type: 'text', required: true },
      { name: 'rate', label: 'Rate (%)', type: 'number', required: true, step: '0.01' },
      { name: 'type', label: 'Type', type: 'select', options: ['gst', 'vat', 'service_tax', 'customs', 'tds', 'other'], required: true },
      { name: 'applicable_on', label: 'Applicable On', type: 'select', options: ['purchase', 'sales', 'both'], required: true },
      { name: 'hsn_sac_code', label: 'HSN/SAC Code', type: 'text' },
      { name: 'effective_from', label: 'Effective From', type: 'date', required: true, default: new Date().toISOString().split('T')[0] },
      { name: 'effective_to', label: 'Effective To (optional)', type: 'date' },
    ],
  };

  const typeFields = fields[type] || [];

  return (
    <Modal isOpen={true} onClose={onClose} size="lg">
      <form onSubmit={handleSubmit} className="space-y-4 max-h-[80vh] overflow-y-auto">
        <h2 className="text-xl font-bold">Create {type.charAt(0).toUpperCase() + type.slice(1)}</h2>
        {typeFields.map(field => (
          <div key={field.name} className="space-y-1">
            <label className="block text-sm font-medium">{field.label}{field.required && <span className="text-red-500 ml-1">*</span>}</label>
            {field.type === 'select' ? (
              <Select value={formData[field.name] || field.default || ''} onValueChange={v => setFormData({...formData, [field.name]: v})}>
                <SelectTrigger><SelectValue placeholder={field.placeholder || `Select ${field.label}`} /></SelectTrigger>
                <SelectContent>
                  {field.options?.map((opt: string) => <SelectItem key={opt} value={opt}>{opt}</SelectItem>)}
                </SelectContent>
              </Select>
            ) : field.type === 'textarea' ? (
              <Textarea value={formData[field.name] || ''} onChange={e => setFormData({...formData, [field.name]: e.target.value})} rows={4} placeholder={field.placeholder} />
            ) : field.type === 'checkbox' ? (
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={formData[field.name] || field.default || false} onChange={e => setFormData({...formData, [field.name]: e.target.checked})} className="h-4 w-4" />
                <span className="text-sm">{field.label}</span>
              </label>
            ) : (
              <Input type={field.type || 'text'} value={formData[field.name] || field.default || ''} onChange={e => setFormData({...formData, [field.name]: e.target.value})} placeholder={field.placeholder} />
            )}
          </div>
        ))}
        <div className="flex justify-end gap-2 pt-4 border-t">
          <Button type="button" variant="outline" onClick={onClose} disabled={submitting}>Cancel</Button>
          <Button type="submit" disabled={submitting}>{submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Create'}</Button>
        </div>
      </form>
    </Modal>
  );
}
