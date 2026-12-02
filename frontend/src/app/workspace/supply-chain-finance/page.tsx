'use client';

import React, { useEffect, useState, useCallback } from 'react';
import {
  Landmark,
  DollarSign,
  TrendingUp,
  Clock,
  CheckCircle,
  AlertTriangle,
  Lightbulb,
  Plus,
  Play,
  RefreshCw,
  Eye,
  Target,
  BarChart3,
  FileText,
  Percent,
  Calendar,
  ArrowUpRight,
  ArrowDownRight,
  Wallet,
  CreditCard,
  Building2,
  Users,
  Activity,
  Zap,
} from '@/components/icons/lucide-fallback';
import { apiGet, apiPost, apiPut, apiPatch, apiErrorMessage } from '@/lib/api';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Table, TableHeader, TableBody, TableRow, TableCell, TableHead } from '@/components/ui/table';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/ui/empty-state';
import { Toaster, toast } from 'sonner';
import { Modal, ModalContent, ModalDescription, ModalFooter, ModalHeader, ModalTitle } from '@/components/ui/modal';
import { Textarea } from '@/components/ui/textarea';

const STATUS_COLORS: Record<string, string> = {
  draft: 'bg-gray-100 text-gray-800',
  pending_approval: 'bg-yellow-100 text-yellow-800',
  active: 'bg-green-100 text-green-800',
  paused: 'bg-orange-100 text-orange-800',
  expired: 'bg-red-100 text-red-800',
  cancelled: 'bg-gray-100 text-gray-600',
  generated: 'bg-blue-100 text-blue-800',
  sent: 'bg-indigo-100 text-indigo-800',
  viewed: 'bg-purple-100 text-purple-800',
  accepted: 'bg-green-100 text-green-800',
  rejected: 'bg-red-100 text-red-800',
  paid: 'bg-emerald-100 text-emerald-800',
  pending: 'bg-yellow-100 text-yellow-800',
  processing: 'bg-blue-100 text-blue-800',
  completed: 'bg-green-100 text-green-800',
  failed: 'bg-red-100 text-red-800',
  reversed: 'bg-orange-100 text-orange-800',
};

const SEVERITY_COLORS: Record<string, string> = {
  info: 'bg-blue-100 text-blue-800',
  low: 'bg-green-100 text-green-800',
  medium: 'bg-yellow-100 text-yellow-800',
  high: 'bg-orange-100 text-orange-800',
  critical: 'bg-red-100 text-red-800',
};

const tabs = [
  { id: 'overview', label: 'Overview', icon: BarChart3 },
  { id: 'programs', label: 'Programs', icon: Landmark },
  { id: 'offers', label: 'Discount Offers', icon: Percent },
  { id: 'payments', label: 'Early Payments', icon: CreditCard },
  { id: 'factorings', label: 'Factoring', icon: Building2 },
  { id: 'insights', label: 'Working Capital', icon: Lightbulb },
];

const formatCurrency = (value: number) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(value);

interface DashboardStats {
  programs: number;
  activePrograms: number;
  totalOffers: number;
  acceptedOffers: number;
  pendingOffers: number;
  totalPayments: number;
  totalDiscountEarned: number;
  totalPaymentAmount: number;
  avgDaysEarly: number;
  acceptanceRate: number;
  unacknowledgedInsights: number;
  programsByType: Record<string, number>;
  recentPayments: any[];
  topInsights: any[];
}

export default function SupplyChainFinancePage() {
  const [activeTab, setActiveTab] = useState('overview');
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [programs, setPrograms] = useState<any[]>([]);
  const [offers, setOffers] = useState<any[]>([]);
  const [payments, setPayments] = useState<any[]>([]);
  const [factorings, setFactorings] = useState<any[]>([]);
  const [insights, setInsights] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [createProgramOpen, setCreateProgramOpen] = useState(false);
  const [programForm, setProgramForm] = useState({ name: '', description: '', type: 'dynamic_discounting', fundingModel: 'buyer_funded', currency: 'INR' });

  const fetchDashboard = useCallback(async () => {
    try { setStats(await apiGet<DashboardStats>('/private/supply-chain-finance/dashboard')); }
    catch (e) { console.error('Failed to load dashboard:', e); }
  }, []);
  const fetchPrograms = useCallback(async () => {
    try { const d = await apiGet<{data: any[]}>('/private/supply-chain-finance/programs', { page: 1, pageSize: 50 }); setPrograms(d.data || []); }
    catch (e) { console.error('Failed to load programs:', e); }
  }, []);
  const fetchOffers = useCallback(async () => {
    try { const d = await apiGet<{data: any[]}>('/private/supply-chain-finance/offers', { page: 1, pageSize: 50 }); setOffers(d.data || []); }
    catch (e) { console.error('Failed to load offers:', e); }
  }, []);
  const fetchPayments = useCallback(async () => {
    try { const d = await apiGet<{data: any[]}>('/private/supply-chain-finance/payments', { page: 1, pageSize: 50 }); setPayments(d.data || []); }
    catch (e) { console.error('Failed to load payments:', e); }
  }, []);
  const fetchFactorings = useCallback(async () => {
    try { const d = await apiGet<{data: any[]}>('/private/supply-chain-finance/factorings'); setFactorings(d.data || []); }
    catch (e) { console.error('Failed to load factorings:', e); }
  }, []);
  const fetchInsights = useCallback(async () => {
    try { const d = await apiGet<{data: any[]}>('/private/supply-chain-finance/insights'); setInsights(d.data || []); }
    catch (e) { console.error('Failed to load insights:', e); }
  }, []);

  useEffect(() => { loadAllData(); }, []);
  const loadAllData = async () => {
    setLoading(true);
    try { await Promise.all([fetchDashboard(), fetchPrograms(), fetchOffers(), fetchPayments(), fetchFactorings(), fetchInsights()]); }
    finally { setLoading(false); }
  };

  const handleCreateProgram = async () => {
    setActionLoading('createProgram');
    try {
      await apiPost('/private/supply-chain-finance/programs', programForm);
      toast.success('Program created successfully');
      setCreateProgramOpen(false);
      setProgramForm({ name: '', description: '', type: 'dynamic_discounting', fundingModel: 'buyer_funded', currency: 'INR' });
      fetchPrograms(); fetchDashboard();
    } catch (e: any) { toast.error(apiErrorMessage(e, 'Failed to create program')); }
    finally { setActionLoading(null); }
  };

  const handleActivateProgram = async (id: string) => {
    setActionLoading('activate');
    try {
      await apiPatch(`/private/supply-chain-finance/programs/${id}/activate`, {});
      toast.success('Program activated'); fetchPrograms(); fetchDashboard();
    } catch (e: any) { toast.error(apiErrorMessage(e, 'Failed to activate')); }
    finally { setActionLoading(null); }
  };

  const handleAcceptOffer = async (id: string) => {
    setActionLoading('acceptOffer');
    try {
      await apiPatch(`/private/supply-chain-finance/offers/${id}/accept`, {});
      toast.success('Offer accepted'); fetchOffers(); fetchPayments(); fetchDashboard();
    } catch (e: any) { toast.error(apiErrorMessage(e, 'Failed to accept offer')); }
    finally { setActionLoading(null); }
  };

  const handleCompletePayment = async (id: string) => {
    setActionLoading('completePayment');
    try {
      await apiPatch(`/private/supply-chain-finance/payments/${id}/complete`, { method: 'bank_transfer', reference: `PAY-${Date.now()}` });
      toast.success('Payment completed'); fetchPayments(); fetchDashboard();
    } catch (e: any) { toast.error(apiErrorMessage(e, 'Failed to complete payment')); }
    finally { setActionLoading(null); }
  };

  const handleAcknowledgeInsight = async (id: string) => {
    try { await apiPatch(`/private/supply-chain-finance/insights/${id}/acknowledge`, {}); toast.success('Insight acknowledged'); fetchInsights(); fetchDashboard(); }
    catch (e: any) { toast.error(apiErrorMessage(e, 'Failed to acknowledge')); }
  };

  const renderOverview = () => (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card><CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2"><CardTitle className="text-sm font-medium">Active Programs</CardTitle><Landmark className="h-4 w-4 text-muted-foreground" /></CardHeader><CardContent><div className="text-2xl font-bold">{stats?.activePrograms || 0}<span className="text-sm text-muted-foreground"> / {stats?.programs || 0}</span></div><p className="text-xs text-muted-foreground">Supply chain finance programs</p></CardContent></Card>
        <Card><CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2"><CardTitle className="text-sm font-medium">Discount Earned</CardTitle><DollarSign className="h-4 w-4 text-muted-foreground" /></CardHeader><CardContent><div className="text-2xl font-bold text-green-600">{formatCurrency(stats?.totalDiscountEarned || 0)}</div><p className="text-xs text-muted-foreground">From early payments</p></CardContent></Card>
        <Card><CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2"><CardTitle className="text-sm font-medium">Acceptance Rate</CardTitle><Target className="h-4 w-4 text-muted-foreground" /></CardHeader><CardContent><div className="text-2xl font-bold">{(stats?.acceptanceRate || 0).toFixed(1)}%</div><p className="text-xs text-muted-foreground">Of generated offers</p></CardContent></Card>
        <Card><CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2"><CardTitle className="text-sm font-medium">Avg Days Early</CardTitle><Clock className="h-4 w-4 text-muted-foreground" /></CardHeader><CardContent><div className="text-2xl font-bold">{(stats?.avgDaysEarly || 0).toFixed(0)} days</div><p className="text-xs text-muted-foreground">Payment acceleration</p></CardContent></Card>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card><CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2"><CardTitle className="text-sm font-medium">Total Offers</CardTitle><Percent className="h-4 w-4 text-muted-foreground" /></CardHeader><CardContent><div className="text-2xl font-bold">{stats?.totalOffers || 0}</div><p className="text-xs text-muted-foreground">{stats?.pendingOffers || 0} pending</p></CardContent></Card>
        <Card><CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2"><CardTitle className="text-sm font-medium">Early Payments</CardTitle><CreditCard className="h-4 w-4 text-muted-foreground" /></CardHeader><CardContent><div className="text-2xl font-bold">{stats?.totalPayments || 0}</div><p className="text-xs text-muted-foreground">Processed</p></CardContent></Card>
        <Card><CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2"><CardTitle className="text-sm font-medium">Payment Volume</CardTitle><Wallet className="h-4 w-4 text-muted-foreground" /></CardHeader><CardContent><div className="text-2xl font-bold">{formatCurrency(stats?.totalPaymentAmount || 0)}</div><p className="text-xs text-muted-foreground">Total disbursed</p></CardContent></Card>
        <Card><CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2"><CardTitle className="text-sm font-medium">Capital Insights</CardTitle><Lightbulb className="h-4 w-4 text-muted-foreground" /></CardHeader><CardContent><div className="text-2xl font-bold text-orange-600">{stats?.unacknowledgedInsights || 0}</div><p className="text-xs text-muted-foreground">Awaiting review</p></CardContent></Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Programs by Type</CardTitle><CardDescription>Distribution of finance programs</CardDescription></CardHeader>
          <CardContent>
            <div className="space-y-3">
              {Object.entries(stats?.programsByType || {}).map(([type, count]) => (
                <div key={type} className="flex items-center justify-between p-3 rounded-lg border border-border">
                  <span className="font-medium capitalize">{type.replace(/_/g, ' ')}</span>
                  <Badge>{count as number}</Badge>
                </div>
              ))}
              {Object.keys(stats?.programsByType || {}).length === 0 && <p className="text-sm text-muted-foreground text-center py-4">No programs configured</p>}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Quick Actions</CardTitle><CardDescription>Common supply chain finance actions</CardDescription></CardHeader>
          <CardContent>
            <div className="flex flex-wrap gap-3">
              <Button variant="outline" leftIcon={<Plus className="h-4 w-4" />} onClick={() => setCreateProgramOpen(true)}>New Program</Button>
              <Button variant="outline" leftIcon={<Percent className="h-4 w-4" />} onClick={() => toast.info('Select an active program to generate offers')}>Generate Offers</Button>
              <Button variant="outline" leftIcon={<Lightbulb className="h-4 w-4" />} onClick={() => toast.info('Working capital analysis runs weekly')}>Analyze Capital</Button>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader><CardTitle>Recent Early Payments</CardTitle><CardDescription>Latest accelerated payments</CardDescription></CardHeader>
        <CardContent>
          {stats?.recentPayments?.length ? (
            <Table>
              <TableHeader><TableRow><TableHead>Supplier</TableHead><TableHead>Amount</TableHead><TableHead>Discount</TableHead><TableHead>Days Early</TableHead><TableHead>Status</TableHead></TableRow></TableHeader>
              <TableBody>
                {stats.recentPayments.map((p) => (
                  <TableRow key={p.id}>
                    <TableCell className="font-medium">{p.supplierName || 'N/A'}</TableCell>
                    <TableCell>{formatCurrency(p.paymentAmount)}</TableCell>
                    <TableCell className="text-green-600">{formatCurrency(p.discountAmount)}</TableCell>
                    <TableCell>{p.daysEarly}</TableCell>
                    <TableCell><Badge className={STATUS_COLORS[p.status]}>{p.status}</Badge></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : <p className="text-sm text-muted-foreground text-center py-4">No early payments yet</p>}
        </CardContent>
      </Card>
    </div>
  );

  const renderPrograms = () => (
    <div className="space-y-4">
      <div className="flex items-center justify-between"><h3 className="text-lg font-semibold">Finance Programs</h3><Button leftIcon={<Plus className="h-3.5 w-3.5" />} onClick={() => setCreateProgramOpen(true)}>New Program</Button></div>
      {programs.length === 0 ? <EmptyState icon={<Landmark className="h-8 w-8 text-muted-foreground" />} title="No programs yet" description="Create a supply chain finance program" /> : (
        <Table>
          <TableHeader><TableRow><TableHead>Name</TableHead><TableHead>Type</TableHead><TableHead>Funding</TableHead><TableHead>Status</TableHead><TableHead>Currency</TableHead><TableHead>Start Date</TableHead><TableHead>Action</TableHead></TableRow></TableHeader>
          <TableBody>
            {programs.map((p) => (
              <TableRow key={p.id}>
                <TableCell className="font-medium">{p.name}</TableCell>
                <TableCell><Badge variant="secondary">{p.type?.replace(/_/g, ' ')}</Badge></TableCell>
                <TableCell>{p.fundingModel?.replace(/_/g, ' ')}</TableCell>
                <TableCell><Badge className={STATUS_COLORS[p.status]}>{p.status}</Badge></TableCell>
                <TableCell>{p.currency}</TableCell>
                <TableCell>{p.startDate ? new Date(p.startDate).toLocaleDateString() : 'N/A'}</TableCell>
                <TableCell>{p.status === 'draft' && <Button variant="outline" size="sm" onClick={() => handleActivateProgram(p.id)} disabled={actionLoading === 'activate'}>Activate</Button>}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );

  const renderOffers = () => (
    <div className="space-y-4">
      <h3 className="text-lg font-semibold">Discount Offers</h3>
      {offers.length === 0 ? <EmptyState icon={<Percent className="h-8 w-8 text-muted-foreground" />} title="No offers yet" description="Generate offers from an active program" /> : (
        <Table>
          <TableHeader><TableRow><TableHead>Invoice</TableHead><TableHead>Supplier</TableHead><TableHead>Amount</TableHead><TableHead>Discount</TableHead><TableHead>Rate</TableHead><TableHead>Days Early</TableHead><TableHead>Status</TableHead><TableHead>Action</TableHead></TableRow></TableHeader>
          <TableBody>
            {offers.map((o) => (
              <TableRow key={o.id}>
                <TableCell className="font-medium">{o.invoiceNumber}</TableCell>
                <TableCell>{o.supplierName || 'N/A'}</TableCell>
                <TableCell>{formatCurrency(o.invoiceAmount)}</TableCell>
                <TableCell className="text-green-600">{formatCurrency(o.discountAmount)}</TableCell>
                <TableCell>{o.discountRate}%</TableCell>
                <TableCell>{o.earlyPaymentDays}</TableCell>
                <TableCell><Badge className={STATUS_COLORS[o.status]}>{o.status}</Badge></TableCell>
                <TableCell>{(o.status === 'sent' || o.status === 'viewed') && <Button variant="outline" size="sm" onClick={() => handleAcceptOffer(o.id)} disabled={actionLoading === 'acceptOffer'}>Accept</Button>}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );

  const renderPayments = () => (
    <div className="space-y-4">
      <h3 className="text-lg font-semibold">Early Payments</h3>
      {payments.length === 0 ? <EmptyState icon={<CreditCard className="h-8 w-8 text-muted-foreground" />} title="No payments yet" description="Accept a discount offer to create a payment" /> : (
        <Table>
          <TableHeader><TableRow><TableHead>Supplier</TableHead><TableHead>Invoice</TableHead><TableHead>Payment Amount</TableHead><TableHead>Discount</TableHead><TableHead>Days Early</TableHead><TableHead>Status</TableHead><TableHead>Action</TableHead></TableRow></TableHeader>
          <TableBody>
            {payments.map((p) => (
              <TableRow key={p.id}>
                <TableCell className="font-medium">{p.supplierName || 'N/A'}</TableCell>
                <TableCell>{p.invoiceId?.slice(0, 8)}...</TableCell>
                <TableCell>{formatCurrency(p.paymentAmount)}</TableCell>
                <TableCell className="text-green-600">{formatCurrency(p.discountAmount)}</TableCell>
                <TableCell>{p.daysEarly}</TableCell>
                <TableCell><Badge className={STATUS_COLORS[p.status]}>{p.status}</Badge></TableCell>
                <TableCell>{p.status === 'pending' && <Button variant="outline" size="sm" onClick={() => handleCompletePayment(p.id)} disabled={actionLoading === 'completePayment'}>Complete</Button>}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );

  const renderFactorings = () => (
    <div className="space-y-4">
      <h3 className="text-lg font-semibold">Factoring Arrangements</h3>
      {factorings.length === 0 ? <EmptyState icon={<Building2 className="h-8 w-8 text-muted-foreground" />} title="No arrangements yet" description="Set up a factoring arrangement" /> : (
        <Table>
          <TableHeader><TableRow><TableHead>Name</TableHead><TableHead>Factor</TableHead><TableHead>Type</TableHead><TableHead>Status</TableHead><TableHead>Facility Limit</TableHead><TableHead>Utilized</TableHead></TableRow></TableHeader>
          <TableBody>
            {factorings.map((f) => (
              <TableRow key={f.id}>
                <TableCell className="font-medium">{f.name}</TableCell>
                <TableCell>{f.factorName || 'N/A'}</TableCell>
                <TableCell><Badge variant="secondary">{f.type?.replace(/_/g, ' ')}</Badge></TableCell>
                <TableCell><Badge className={STATUS_COLORS[f.status]}>{f.status}</Badge></TableCell>
                <TableCell>{formatCurrency(f.facilityLimit)}</TableCell>
                <TableCell>{formatCurrency(f.utilizedAmount)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );

  const renderInsights = () => (
    <div className="space-y-4">
      <h3 className="text-lg font-semibold">Working Capital Insights</h3>
      {insights.length === 0 ? <EmptyState icon={<Lightbulb className="h-8 w-8 text-muted-foreground" />} title="No insights yet" description="Working capital insights are generated weekly" /> : (
        <div className="space-y-3">
          {insights.map((i) => (
            <Card key={i.id} hover className="p-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="flex items-start gap-3">
                  <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${SEVERITY_COLORS[i.severity] || 'bg-gray-100'}`}><Lightbulb className="h-5 w-5" /></div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h4 className="font-semibold">{i.title}</h4>
                      <Badge className={SEVERITY_COLORS[i.severity]}>{i.severity}</Badge>
                      <Badge variant="secondary">{i.type?.replace(/_/g, ' ')}</Badge>
                    </div>
                    <p className="text-sm text-muted-foreground">{i.description}</p>
                    <p className="text-xs text-muted-foreground">Impact: {formatCurrency(i.financialImpact)} • Confidence: {i.confidence}%</p>
                  </div>
                </div>
                {!i.acknowledged && <Button variant="outline" size="sm" onClick={() => handleAcknowledgeInsight(i.id)}>Acknowledge</Button>}
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );

  return (
    <div className="p-6 space-y-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Supply Chain Finance</h1>
          <p className="text-muted-foreground">Dynamic discounting, early payment programs, and working capital optimization</p>
        </div>
        <Button variant="outline" leftIcon={<RefreshCw className="h-4 w-4" />} onClick={loadAllData} disabled={loading}>{loading ? 'Refreshing...' : 'Refresh'}</Button>
      </div>
      <Toaster position="top-right" />
      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
        <TabsList className="grid w-full grid-cols-6">
          {tabs.map((tab) => <TabsTrigger key={tab.id} value={tab.id} className="gap-2"><tab.icon className="h-4 w-4" />{tab.label}</TabsTrigger>)}
        </TabsList>
        <TabsContent value="overview" className="mt-4">{renderOverview()}</TabsContent>
        <TabsContent value="programs" className="mt-4">{renderPrograms()}</TabsContent>
        <TabsContent value="offers" className="mt-4">{renderOffers()}</TabsContent>
        <TabsContent value="payments" className="mt-4">{renderPayments()}</TabsContent>
        <TabsContent value="factorings" className="mt-4">{renderFactorings()}</TabsContent>
        <TabsContent value="insights" className="mt-4">{renderInsights()}</TabsContent>
      </Tabs>

      {createProgramOpen && (
        <Modal open={createProgramOpen} onOpenChange={setCreateProgramOpen}>
          <ModalContent className="max-w-xl">
            <ModalHeader><ModalTitle>Create Finance Program</ModalTitle><ModalDescription>Configure a new supply chain finance program</ModalDescription></ModalHeader>
            <div className="grid gap-4 py-4">
              <div><label className="text-sm font-medium">Name *</label><Input value={programForm.name} onChange={(e) => setProgramForm({...programForm, name: e.target.value})} placeholder="Program name" /></div>
              <div><label className="text-sm font-medium">Description</label><Textarea value={programForm.description} onChange={(e) => setProgramForm({...programForm, description: e.target.value})} placeholder="Description" rows={3} /></div>
              <div className="grid gap-2 sm:grid-cols-2">
                <div><label className="text-sm font-medium">Type</label><Select value={programForm.type} onValueChange={(v) => setProgramForm({...programForm, type: v})}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>
                  <SelectItem value="dynamic_discounting">Dynamic Discounting</SelectItem><SelectItem value="early_payment">Early Payment</SelectItem><SelectItem value="supply_chain_finance">Supply Chain Finance</SelectItem><SelectItem value="reverse_factoring">Reverse Factoring</SelectItem><SelectItem value="invoice_financing">Invoice Financing</SelectItem>
                </SelectContent></Select></div>
                <div><label className="text-sm font-medium">Funding Model</label><Select value={programForm.fundingModel} onValueChange={(v) => setProgramForm({...programForm, fundingModel: v})}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>
                  <SelectItem value="buyer_funded">Buyer Funded</SelectItem><SelectItem value="supplier_funded">Supplier Funded</SelectItem><SelectItem value="bank_funded">Bank Funded</SelectItem><SelectItem value="fintech_funded">Fintech Funded</SelectItem><SelectItem value="hybrid">Hybrid</SelectItem>
                </SelectContent></Select></div>
              </div>
            </div>
            <ModalFooter><Button variant="outline" onClick={() => setCreateProgramOpen(false)}>Cancel</Button><Button onClick={handleCreateProgram} disabled={actionLoading === 'createProgram'}>{actionLoading === 'createProgram' ? 'Creating...' : 'Create Program'}</Button></ModalFooter>
          </ModalContent>
        </Modal>
      )}
    </div>
  );
}