'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Monitor,
  MonitorSmartphone,
  LayoutGrid,
  ShoppingBag,
  Plus,
  RefreshCw,
  CheckCircle,
  XCircle,
  Receipt,
  DollarSign,
  CreditCard,
  Search,
  BarChart3,
} from '@/components/icons/lucide-fallback';
import {
  apiGet,
  apiPost,
  apiPatch,
  apiErrorMessage,
} from '@/lib/api';
import { Toaster, toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Modal } from '@/components/ui/modal';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { ModalContent, ModalHeader } from '@/components/ui/modal';

type PosTerminalType = 'counter' | 'mobile' | 'self_service' | 'kiosk';
type PosTerminalStatus = 'active' | 'maintenance' | 'offline' | 'retired';
type PosTransactionStatus = 'draft' | 'completed' | 'voided' | 'refunded';
type PosPaymentMethod = 'cash' | 'card' | 'upi' | 'wallet' | 'cheque' | 'split';

interface PosTerminal {
  id: string;
  terminalCode: string;
  name: string;
  type: PosTerminalType;
  status: PosTerminalStatus;
  location?: string;
  storeName?: string;
  deviceId?: string;
  ipAddress?: string;
  lastHeartbeat?: string;
  createdAt: string;
}

interface PosTransaction {
  id: string;
  transactionNumber: string;
  terminalId: string;
  terminalName?: string;
  terminalCode?: string;
  cashierId: string;
  customerName?: string;
  customerPhone?: string;
  status: PosTransactionStatus;
  subtotal: number;
  taxAmount: number;
  discountAmount: number;
  total: number;
  amountTendered: number;
  changeDue: number;
  paymentMethod: PosPaymentMethod;
  transactionDate: string;
  receiptNumber?: string;
  notes?: string;
  lines?: PosTransactionLine[];
}

interface PosTransactionLine {
  id: string;
  transactionId: string;
  productSku: string;
  productName: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  taxRate: number;
  taxAmount: number;
  discountAmount: number;
}

interface PosStats {
  totalTerminals: number;
  activeTerminals: number;
  totalTransactions: number;
  completedTransactions: number;
  totalRevenue: number;
  totalTax: number;
  totalDiscount: number;
  byStatus: Record<string, number>;
  byPaymentMethod: Record<string, number>;
  todayRevenue: number;
}

interface TerminalStats {
  terminalId: string;
  terminalCode: string;
  terminalName: string;
  transactionCount: number;
  totalRevenue: number;
  lastTransactionAt?: string;
}

const TYPE_LABELS: Record<PosTerminalType, string> = {
  counter: 'Counter',
  mobile: 'Mobile',
  self_service: 'Self Service',
  kiosk: 'Kiosk',
};

const TYPE_ICONS: Record<PosTerminalType, React.ComponentType<any>> = {
  counter: Monitor,
  mobile: MonitorSmartphone,
  self_service: LayoutGrid,
  kiosk: ShoppingBag,
};

const STATUS_LABELS: Record<PosTerminalStatus, string> = {
  active: 'Active',
  maintenance: 'Maintenance',
  offline: 'Offline',
  retired: 'Retired',
};

const STATUS_BADGE: Record<PosTerminalStatus, string> = {
  active: 'success',
  maintenance: 'warning',
  offline: 'secondary',
  retired: 'destructive',
};

const TXN_STATUS_BADGE: Record<PosTransactionStatus, string> = {
  draft: 'secondary',
  completed: 'success',
  voided: 'destructive',
  refunded: 'warning',
};

const CURRENCY_FORMATTER = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  minimumFractionDigits: 2,
});

const DATE_FORMATTER = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
});

export default function PointOfSalePage() {
  const [loading, setLoading] = useState(true);
  const [terminals, setTerminals] = useState<PosTerminal[]>([]);
  const [transactions, setTransactions] = useState<PosTransaction[]>([]);
  const [stats, setStats] = useState<PosStats | null>(null);
  const [terminalStats, setTerminalStats] = useState<TerminalStats[]>([]);
  const [activeTab, setActiveTab] = useState<'terminals' | 'transactions'>('terminals');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<PosTerminalStatus | 'all'>('all');
  const [typeFilter, setTypeFilter] = useState<PosTerminalType | 'all'>('all');

  const [openTerminalModal, setOpenTerminalModal] = useState(false);
  const [terminalForm, setTerminalForm] = useState({
    terminalCode: '',
    name: '',
    type: 'counter' as PosTerminalType,
    status: 'active' as PosTerminalStatus,
    location: '',
    storeName: '',
    deviceId: '',
    ipAddress: '',
  });

  const [openTxnModal, setOpenTxnModal] = useState(false);
  const [txnForm, setTxnForm] = useState({
    terminalId: '',
    customerName: '',
    customerPhone: '',
    paymentMethod: 'cash' as PosPaymentMethod,
    amountTendered: '',
    notes: '',
    lines: [] as Array<{
      productSku: string;
      productName: string;
      quantity: number;
      unitPrice: number;
      taxRate: number;
      discountAmount: number;
    }>,
  });
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [terminalsRes, transactionsRes, statsRes, terminalStatsRes] = await Promise.all([
        apiGet<PosTerminal[]>('/private/point-of-sale/terminals'),
        apiGet<PosTransaction[]>('/private/point-of-sale/transactions'),
        apiGet<PosStats>('/private/point-of-sale/stats'),
        apiGet<TerminalStats[]>('/private/point-of-sale/terminals/stats'),
      ]);
      setTerminals(Array.isArray(terminalsRes) ? terminalsRes : []);
      setTransactions(Array.isArray(transactionsRes) ? transactionsRes : []);
      setStats(statsRes || null);
      setTerminalStats(Array.isArray(terminalStatsRes) ? terminalStatsRes : []);
    } catch (caught) {
      toast.error(apiErrorMessage(caught, 'Failed to load POS data.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const filteredTerminals = useMemo(() => {
    return terminals.filter((t) => {
      const s = search.toLowerCase();
      const matchesSearch =
        t.name.toLowerCase().includes(s) ||
        t.terminalCode.toLowerCase().includes(s) ||
        (t.location?.toLowerCase().includes(s) ?? false) ||
        (t.storeName?.toLowerCase().includes(s) ?? false);
      const matchesStatus = statusFilter === 'all' || t.status === statusFilter;
      const matchesType = typeFilter === 'all' || t.type === typeFilter;
      return matchesSearch && matchesStatus && matchesType;
    });
  }, [terminals, search, statusFilter, typeFilter]);

  const filteredTransactions = useMemo(() => {
    return transactions.filter((t) => {
      const s = search.toLowerCase();
      return (
        t.transactionNumber.toLowerCase().includes(s) ||
        (t.customerName?.toLowerCase().includes(s) ?? false) ||
        (t.receiptNumber?.toLowerCase().includes(s) ?? false)
      );
    });
  }, [transactions, search]);

  const createTerminal = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    try {
      await apiPost<PosTerminal>('/private/point-of-sale/terminals', terminalForm);
      toast.success(`Terminal ${terminalForm.name} registered`);
      setOpenTerminalModal(false);
      setTerminalForm({
        terminalCode: '',
        name: '',
        type: 'counter',
        status: 'active',
        location: '',
        storeName: '',
        deviceId: '',
        ipAddress: '',
      });
      await load();
    } catch (error: unknown) {
      toast.error(apiErrorMessage(error, 'Failed to register terminal.'));
    } finally {
      setBusy(false);
    }
  };

  const createTransaction = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    try {
      const created = await apiPost<PosTransaction>(
        '/private/point-of-sale/transactions',
        {
          ...txnForm,
          amountTendered: Number(txnForm.amountTendered),
          lines: txnForm.lines,
        },
      );
      toast.success(`Transaction ${created.transactionNumber} created`);
      setOpenTxnModal(false);
      setTxnForm({
        terminalId: '',
        customerName: '',
        customerPhone: '',
        paymentMethod: 'cash',
        amountTendered: '',
        notes: '',
        lines: [],
      });
      await load();
    } catch (error: unknown) {
      toast.error(apiErrorMessage(error, 'Failed to create transaction.'));
    } finally {
      setBusy(false);
    }
  };

  const completeTransaction = async (id: string) => {
    setBusy(true);
    try {
      await apiPost<PosTransaction>(`/private/point-of-sale/transactions/${id}/complete`, {});
      toast.success('Transaction completed');
      await load();
    } catch (error: unknown) {
      toast.error(apiErrorMessage(error, 'Failed to complete transaction.'));
    } finally {
      setBusy(false);
    }
  };

  const voidTransaction = async (id: string) => {
    const reason = window.prompt('Reason for voiding:');
    if (!reason) return;
    setBusy(true);
    try {
      await apiPost<PosTransaction>(`/private/point-of-sale/transactions/${id}/void`, {
        voidReason: reason,
      });
      toast.success('Transaction voided');
      await load();
    } catch (error: unknown) {
      toast.error(apiErrorMessage(error, 'Failed to void transaction.'));
    } finally {
      setBusy(false);
    }
  };

  const addLine = () => {
    setTxnForm((prev) => ({
      ...prev,
      lines: [
        ...prev.lines,
        { productSku: '', productName: '', quantity: 1, unitPrice: 0, taxRate: 0, discountAmount: 0 },
      ],
    }));
  };

  const updateLine = (index: number, field: string, value: any) => {
    setTxnForm((prev) => ({
      ...prev,
      lines: prev.lines.map((line, i) =>
        i === index ? { ...line, [field]: value } : line,
      ),
    }));
  };

  const removeLine = (index: number) => {
    setTxnForm((prev) => ({
      ...prev,
      lines: prev.lines.filter((_, i) => i !== index),
    }));
  };

  if (loading) {
    return (
      <div className="p-6 space-y-6">
        <Toaster position="top-right" />
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="text-2xl font-bold text-text">Point of Sale</h2>
            <p className="mt-1 text-sm text-text-muted">
              Terminal management, sales transactions, and daily reconciliation.
            </p>
          </div>
        </div>
        <Skeleton className="h-96 w-full rounded-lg" />
      </div>
    );
  }

  return (
    <div className="space-y-6 p-6">
      <Toaster position="top-right" />

      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="text-2xl font-bold text-text">Point of Sale</h2>
          <p className="mt-1 text-sm text-text-muted">
            Terminal management, sales transactions, and daily reconciliation.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            onClick={() => { setActiveTab('terminals'); setOpenTerminalModal(true); }}
            leftIcon={<Plus className="h-4 w-4" />}
            disabled={busy}
          >
            New Terminal
          </Button>
          <Button
            variant="outline"
            onClick={() => { setActiveTab('transactions'); setOpenTxnModal(true); }}
            leftIcon={<Plus className="h-4 w-4" />}
            disabled={busy}
          >
            New Transaction
          </Button>
          <Button
            variant="outline"
            onClick={() => void load()}
            leftIcon={<RefreshCw className="h-4 w-4" />}
            disabled={busy}
          >
            Refresh
          </Button>
        </div>
      </div>

      {stats && (
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-sm font-normal text-text-muted">Terminals</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-text">{stats.totalTerminals}</div>
              <div className="text-xs text-text-muted">{stats.activeTerminals} active</div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="text-sm font-normal text-text-muted">Today's Revenue</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-text">
                {CURRENCY_FORMATTER.format(stats.todayRevenue)}
              </div>
              <div className="text-xs text-text-muted">
                {stats.completedTransactions} completed today
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="text-sm font-normal text-text-muted">Total Revenue</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-text">
                {CURRENCY_FORMATTER.format(stats.totalRevenue)}
              </div>
              <div className="text-xs text-text-muted">
                Tax: {CURRENCY_FORMATTER.format(stats.totalTax)}
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="text-sm font-normal text-text-muted">Transactions</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-text">{stats.totalTransactions}</div>
              <div className="text-xs text-text-muted">
                {stats.byPaymentMethod?.cash ?? 0} cash, {stats.byPaymentMethod?.card ?? 0} card
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      <div className="flex gap-2 mb-4">
        <Button
          variant={activeTab === 'terminals' ? 'default' : 'outline'}
          onClick={() => setActiveTab('terminals')}
          leftIcon={<Monitor className="h-4 w-4" />}
        >
          Terminals
        </Button>
        <Button
          variant={activeTab === 'transactions' ? 'default' : 'outline'}
          onClick={() => setActiveTab('transactions')}
          leftIcon={<Receipt className="h-4 w-4" />}
        >
          Transactions
        </Button>
      </div>

      {activeTab === 'terminals' && (
        <div className="flex flex-col lg:flex-row gap-4">
          <div className="lg:w-1/3 space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="text-sm font-bold text-text">Filters</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <label className="text-xs font-semibold text-text-muted uppercase">Search</label>
                  <Input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Terminal name, code, location…"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-xs font-semibold text-text-muted uppercase">Status</label>
                  <Select
                    value={statusFilter}
                    onValueChange={(value) => setStatusFilter(value as PosTerminalStatus | 'all')}
                  >
                    <Select.Trigger>
                      <Select.Value placeholder="All statuses" />
                    </Select.Trigger>
                    <Select.Content>
                      <Select.Item key="all" value="all">All statuses</Select.Item>
                      {(['active', 'maintenance', 'offline', 'retired'] as const).map((s) => (
                        <Select.Item key={s} value={s}>{STATUS_LABELS[s]}</Select.Item>
                      ))}
                    </Select.Content>
                  </Select>
                </div>
                <div className="space-y-2">
                  <label className="text-xs font-semibold text-text-muted uppercase">Type</label>
                  <Select
                    value={typeFilter}
                    onValueChange={(value) => setTypeFilter(value as PosTerminalType | 'all')}
                  >
                    <Select.Trigger>
                      <Select.Value placeholder="All types" />
                    </Select.Trigger>
                    <Select.Content>
                      <Select.Item key="all" value="all">All types</Select.Item>
                      {(['counter', 'mobile', 'self_service', 'kiosk'] as const).map((t) => (
                        <Select.Item key={t} value={t}>{TYPE_LABELS[t]}</Select.Item>
                      ))}
                    </Select.Content>
                  </Select>
                </div>
              </CardContent>
            </Card>
          </div>

          <div className="flex-1">
            <div className="rounded-lg border border-slate-200 bg-white">
              <CardContent className="px-6 py-4">
                <div className="flex flex-wrap items-center gap-2 mb-4">
                  <Search className="h-4 w-4 text-text-muted" />
                  <span className="text-sm text-text-muted">
                    {filteredTerminals.length} terminal{filteredTerminals.length !== 1 ? 's' : ''}
                  </span>
                </div>
                {filteredTerminals.length === 0 ? (
                  <EmptyState
                    title="No terminals found"
                    description={
                      search || statusFilter !== 'all' || typeFilter !== 'all'
                        ? 'Try adjusting your filters.'
                        : 'No POS terminals registered yet. Add your first terminal to get started.'
                    }
                    action={
                      <Button onClick={() => setOpenTerminalModal(true)}>Add Terminal</Button>
                    }
                  />
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead>
                        <tr className="border-b border-slate-100">
                          <th className="pb-3 font-semibold text-text-muted">Code</th>
                          <th className="pb-3 font-semibold text-text-muted">Name</th>
                          <th className="pb-3 font-semibold text-text-muted">Type</th>
                          <th className="pb-3 font-semibold text-text-muted">Status</th>
                          <th className="pb-3 font-semibold text-text-muted">Location</th>
                          <th className="pb-3 font-semibold text-text-muted">Last Seen</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredTerminals.map((t) => {
                          const Icon = TYPE_ICONS[t.type] || Monitor;
                          return (
                            <tr key={t.id} className="border-b border-slate-100 hover:bg-slate-50/50">
                              <td className="py-3 font-mono text-xs text-text">{t.terminalCode}</td>
                              <td className="py-3 font-medium text-text">{t.name}</td>
                              <td className="py-3">
                                <span className="flex items-center gap-1">
                                  <Icon className="h-3 w-3 text-text-muted" />
                                  {TYPE_LABELS[t.type]}
                                </span>
                              </td>
                              <td className="py-3">
                                <Badge variant={STATUS_BADGE[t.status]}>
                                  {STATUS_LABELS[t.status]}
                                </Badge>
                              </td>
                              <td className="py-3 text-sm text-text-muted">
                                {t.location || t.storeName || '—'}
                              </td>
                              <td className="py-3 text-sm text-text-muted">
                                {t.lastHeartbeat
                                  ? DATE_FORMATTER.format(new Date(t.lastHeartbeat))
                                  : 'Never'}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'transactions' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2 mb-4">
            <Search className="h-4 w-4 text-text-muted" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search transaction #, customer, receipt…"
              className="w-64"
            />
            <span className="text-sm text-text-muted ml-auto">
              {filteredTransactions.length} transaction{filteredTransactions.length !== 1 ? 's' : ''}
            </span>
          </div>

          <div className="rounded-lg border border-slate-200 bg-white">
            <CardContent className="px-6 py-4">
              {filteredTransactions.length === 0 ? (
                <EmptyState
                  title="No transactions found"
                  description={
                    search
                      ? 'Try adjusting your search.'
                      : 'No transactions recorded yet. Create a new transaction to get started.'
                  }
                  action={
                    <Button onClick={() => setOpenTxnModal(true)}>New Transaction</Button>
                  }
                />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-100">
                        <th className="pb-3 font-semibold text-text-muted">Transaction #</th>
                        <th className="pb-3 font-semibold text-text-muted">Terminal</th>
                        <th className="pb-3 font-semibold text-text-muted">Customer</th>
                        <th className="pb-3 font-semibold text-text-muted">Total</th>
                        <th className="pb-3 font-semibold text-text-muted">Method</th>
                        <th className="pb-3 font-semibold text-text-muted">Status</th>
                        <th className="pb-3 font-semibold text-text-muted">Date</th>
                        <th className="pb-3 font-semibold text-text-muted text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredTransactions.map((t) => (
                        <tr key={t.id} className="border-b border-slate-100 hover:bg-slate-50/50">
                          <td className="py-3 font-mono text-xs text-text">{t.transactionNumber}</td>
                          <td className="py-3 text-sm text-text-muted">
                            {t.terminalCode || t.terminalName || '—'}
                          </td>
                          <td className="py-3 text-sm text-text">
                            {t.customerName || 'Walk-in'}
                            {t.customerPhone && (
                              <span className="text-text-muted ml-2">{t.customerPhone}</span>
                            )}
                          </td>
                          <td className="py-3 font-semibold text-text">
                            {CURRENCY_FORMATTER.format(t.total)}
                          </td>
                          <td className="py-3 text-sm text-text-muted capitalize">{t.paymentMethod}</td>
                          <td className="py-3">
                            <Badge variant={TXN_STATUS_BADGE[t.status]}>
                              {t.status.charAt(0).toUpperCase() + t.status.slice(1)}
                            </Badge>
                          </td>
                          <td className="py-3 text-sm text-text-muted">
                            {DATE_FORMATTER.format(new Date(t.transactionDate))}
                          </td>
                          <td className="py-3 text-right">
                            {t.status === 'draft' && (
                              <>
                                <Button
                                  size="sm"
                                  onClick={() => completeTransaction(t.id)}
                                  disabled={busy}
                                >
                                  <CheckCircle className="h-3 w-3" />
                                </Button>
                                <Button
                                  size="sm"
                                  variant="destructive"
                                  onClick={() => voidTransaction(t.id)}
                                  disabled={busy}
                                >
                                  <XCircle className="h-3 w-3" />
                                </Button>
                              </>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </div>
        </div>
      )}

      <Modal open={openTerminalModal} onOpenChange={setOpenTerminalModal} size="lg">
        <ModalContent>
          <ModalHeader>Register POS Terminal</ModalHeader>
          <form onSubmit={createTerminal} className="space-y-4 p-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-xs font-semibold text-text-muted uppercase">Terminal Code *</label>
                <Input
                  required
                  value={terminalForm.terminalCode}
                  onChange={(e) => setTerminalForm({ ...terminalForm, terminalCode: e.target.value })}
                  placeholder="e.g. POS-001"
                  disabled={busy}
                />
              </div>
              <div className="space-y-2">
                <label className="text-xs font-semibold text-text-muted uppercase">Name *</label>
                <Input
                  required
                  value={terminalForm.name}
                  onChange={(e) => setTerminalForm({ ...terminalForm, name: e.target.value })}
                  placeholder="e.g. Main Counter"
                  disabled={busy}
                />
              </div>
              <div className="space-y-2">
                <label className="text-xs font-semibold text-text-muted uppercase">Type *</label>
                <Select
                  required
                  value={terminalForm.type}
                  onValueChange={(value) => setTerminalForm({ ...terminalForm, type: value as PosTerminalType })}
                  disabled={busy}
                >
                  <Select.Trigger>
                    <Select.Value placeholder="Select type" />
                  </Select.Trigger>
                  <Select.Content>
                    {(['counter', 'mobile', 'self_service', 'kiosk'] as PosTerminalType[]).map((t) => {
                      const Icon = TYPE_ICONS[t];
                      return (
                        <Select.Item key={t} value={t}>
                          <span className="flex items-center gap-2">
                            <Icon className="h-3 w-3" />
                            {TYPE_LABELS[t]}
                          </span>
                        </Select.Item>
                      );
                    })}
                  </Select.Content>
                </Select>
              </div>
              <div className="space-y-2">
                <label className="text-xs font-semibold text-text-muted uppercase">Status *</label>
                <Select
                  required
                  value={terminalForm.status}
                  onValueChange={(value) => setTerminalForm({ ...terminalForm, status: value as PosTerminalStatus })}
                  disabled={busy}
                >
                  <Select.Trigger>
                    <Select.Value placeholder="Select status" />
                  </Select.Trigger>
                  <Select.Content>
                    {(['active', 'maintenance', 'offline', 'retired'] as const).map((s) => (
                      <Select.Item key={s} value={s}>{STATUS_LABELS[s]}</Select.Item>
                    ))}
                  </Select.Content>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-xs font-semibold text-text-muted uppercase">Location</label>
                <Input
                  value={terminalForm.location}
                  onChange={(e) => setTerminalForm({ ...terminalForm, location: e.target.value })}
                  disabled={busy}
                />
              </div>
              <div className="space-y-2">
                <label className="text-xs font-semibold text-text-muted uppercase">Store Name</label>
                <Input
                  value={terminalForm.storeName}
                  onChange={(e) => setTerminalForm({ ...terminalForm, storeName: e.target.value })}
                  disabled={busy}
                />
              </div>
              <div className="space-y-2">
                <label className="text-xs font-semibold text-text-muted uppercase">Device ID</label>
                <Input
                  value={terminalForm.deviceId}
                  onChange={(e) => setTerminalForm({ ...terminalForm, deviceId: e.target.value })}
                  disabled={busy}
                />
              </div>
              <div className="space-y-2">
                <label className="text-xs font-semibold text-text-muted uppercase">IP Address</label>
                <Input
                  value={terminalForm.ipAddress}
                  onChange={(e) => setTerminalForm({ ...terminalForm, ipAddress: e.target.value })}
                  disabled={busy}
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-4">
              <Button type="button" variant="outline" onClick={() => setOpenTerminalModal(false)} disabled={busy}>
                Cancel
              </Button>
              <Button type="submit" disabled={busy}>
                {busy ? 'Saving…' : 'Register Terminal'}
              </Button>
            </div>
          </form>
        </ModalContent>
      </Modal>

      <Modal open={openTxnModal} onOpenChange={setOpenTxnModal} size="lg">
        <ModalContent>
          <ModalHeader>Create Transaction</ModalHeader>
          <form onSubmit={createTransaction} className="space-y-4 p-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-xs font-semibold text-text-muted uppercase">Terminal *</label>
                <Select
                  required
                  value={txnForm.terminalId}
                  onValueChange={(value) => setTxnForm({ ...txnForm, terminalId: value })}
                  disabled={busy}
                >
                  <Select.Trigger>
                    <Select.Value placeholder="Select terminal" />
                  </Select.Trigger>
                  <Select.Content>
                    {terminals.filter(t => t.status === 'active').map((t) => (
                      <Select.Item key={t.id} value={t.id}>{t.terminalCode} - {t.name}</Select.Item>
                    ))}
                  </Select.Content>
                </Select>
              </div>
              <div className="space-y-2">
                <label className="text-xs font-semibold text-text-muted uppercase">Payment Method *</label>
                <Select
                  required
                  value={txnForm.paymentMethod}
                  onValueChange={(value) => setTxnForm({ ...txnForm, paymentMethod: value as PosPaymentMethod })}
                  disabled={busy}
                >
                  <Select.Trigger>
                    <Select.Value placeholder="Select payment method" />
                  </Select.Trigger>
                  <Select.Content>
                    {['cash', 'card', 'upi', 'wallet', 'cheque', 'split'].map((m) => (
                      <Select.Item key={m} value={m}>{m.charAt(0).toUpperCase() + m.slice(1)}</Select.Item>
                    ))}
                  </Select.Content>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-xs font-semibold text-text-muted uppercase">Customer Name</label>
                <Input
                  value={txnForm.customerName}
                  onChange={(e) => setTxnForm({ ...txnForm, customerName: e.target.value })}
                  disabled={busy}
                />
              </div>
              <div className="space-y-2">
                <label className="text-xs font-semibold text-text-muted uppercase">Customer Phone</label>
                <Input
                  value={txnForm.customerPhone}
                  onChange={(e) => setTxnForm({ ...txnForm, customerPhone: e.target.value })}
                  disabled={busy}
                />
              </div>
              <div className="space-y-2">
                <label className="text-xs font-semibold text-text-muted uppercase">Amount Tendered *</label>
                <Input
                  type="number"
                  step="0.01"
                  required
                  value={txnForm.amountTendered}
                  onChange={(e) => setTxnForm({ ...txnForm, amountTendered: e.target.value })}
                  placeholder="0.00"
                  disabled={busy}
                />
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-semibold text-text-muted uppercase">Line Items</label>
              {txnForm.lines.length === 0 ? (
                <Button variant="outline" onClick={addLine} disabled={busy} leftIcon={<Plus className="h-3 w-3" />}>
                  Add First Line Item
                </Button>
              ) : (
                <>
                  {txnForm.lines.map((line, index) => (
                    <div key={index} className="grid grid-cols-12 gap-2 p-3 border border-slate-200 rounded-lg bg-slate-50">
                      <div className="col-span-12 md:col-span-3 space-y-2">
                        <label className="text-[10px] font-semibold text-text-muted uppercase">SKU</label>
                        <Input
                          size="sm"
                          value={line.productSku}
                          onChange={(e) => updateLine(index, 'productSku', e.target.value)}
                          placeholder="SKU"
                        />
                      </div>
                      <div className="col-span-12 md:col-span-3 space-y-2">
                        <label className="text-[10px] font-semibold text-text-muted uppercase">Product Name</label>
                        <Input
                          size="sm"
                          value={line.productName}
                          onChange={(e) => updateLine(index, 'productName', e.target.value)}
                          placeholder="Product"
                        />
                      </div>
                      <div className="col-span-12 md:col-span-2 space-y-2">
                        <label className="text-[10px] font-semibold text-text-muted uppercase">Qty</label>
                        <Input
                          type="number"
                          step="0.001"
                          size="sm"
                          value={line.quantity}
                          onChange={(e) => updateLine(index, 'quantity', Number(e.target.value))}
                          placeholder="1"
                        />
                      </div>
                      <div className="col-span-12 md:col-span-2 space-y-2">
                        <label className="text-[10px] font-semibold text-text-muted uppercase">Unit Price</label>
                        <Input
                          type="number"
                          step="0.01"
                          size="sm"
                          value={line.unitPrice}
                          onChange={(e) => updateLine(index, 'unitPrice', Number(e.target.value))}
                          placeholder="0.00"
                        />
                      </div>
                      <div className="col-span-12 md:col-span-1 space-y-2">
                        <label className="text-[10px] font-semibold text-text-muted uppercase">Tax %</label>
                        <Input
                          type="number"
                          step="0.01"
                          size="sm"
                          value={line.taxRate}
                          onChange={(e) => updateLine(index, 'taxRate', Number(e.target.value))}
                          placeholder="0"
                        />
                      </div>
                      <div className="col-span-12 md:col-span-1 space-y-2">
                        <label className="text-[10px] font-semibold text-text-muted uppercase">Disc.</label>
                        <Input
                          type="number"
                          step="0.01"
                          size="sm"
                          value={line.discountAmount}
                          onChange={(e) => updateLine(index, 'discountAmount', Number(e.target.value))}
                          placeholder="0"
                        />
                      </div>
                      <Button
                        size="sm"
                        variant="destructive"
                        onClick={() => removeLine(index)}
                        className="self-end"
                      >
                        <XCircle className="h-3 w-3" />
                      </Button>
                    </div>
                  ))}
                  <Button variant="outline" onClick={addLine} disabled={busy} leftIcon={<Plus className="h-3 w-3" />}>
                    Add Line Item
                  </Button>
                </>
              )}
            </div>

            <div className="space-y-2">
              <label className="text-xs font-semibold text-text-muted uppercase">Notes</label>
              <Input
                value={txnForm.notes}
                onChange={(e) => setTxnForm({ ...txnForm, notes: e.target.value })}
                placeholder="Optional notes…"
                disabled={busy}
              />
            </div>

            <div className="flex justify-end gap-2 pt-4">
              <Button type="button" variant="outline" onClick={() => setOpenTxnModal(false)} disabled={busy}>
                Cancel
              </Button>
              <Button type="submit" disabled={busy || txnForm.lines.length === 0}>
                {busy ? 'Saving…' : 'Create Transaction'}
              </Button>
            </div>
          </form>
        </ModalContent>
      </Modal>
    </div>
  );
}