'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle,
  Clock,
  CreditCard,
  FileSignature,
  List,
  Lock,
  Watch,
} from '@/components/icons/lucide-fallback';
import { apiErrorMessage, apiGet, apiPost } from '@/lib/api';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Modal } from '@/components/ui/modal';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { EmptyState } from '@/components/ui/empty-state';
import { Toaster, toast } from 'sonner';
import { PageHeader } from '@/components/ui/page-header';

type Tab = 'agreements' | 'milestones' | 'delivery-verifications' | 'payments' | 'smart-contracts' | 'metrics';

interface Agreement {
  id: string;
  agreement_number: string;
  total_amount: number;
  currency?: string;
  status?: string;
  supplier_id?: string;
  buyer_id?: string;
  created_at?: string;
}

interface Milestone {
  id: string;
  agreement_id: string;
  milestone_name: string;
  amount: number;
  currency?: string;
  status?: string;
  due_date?: string;
  created_at?: string;
}

interface DeliveryVerification {
  id: string;
  agreement_id?: string;
  shipment_id?: string;
  source?: string;
  status?: string;
  verified_by?: string;
  created_at?: string;
}

interface Payment {
  id: string;
  agreement_id?: string;
  milestone_id?: string;
  amount: number;
  currency?: string;
  method?: string;
  status?: string;
  created_at?: string;
}

interface SmartContract {
  id: string;
  agreement_id?: string;
  network: string;
  contract_address: string;
  deployment_tx?: string;
  created_at?: string;
}

export default function BlockchainEscrowPaymentsPage() {
  const [tab, setTab] = useState<Tab>('metrics');
  const [agreements, setAgreements] = useState<Agreement[]>([]);
  const [milestones, setMilestones] = useState<Milestone[]>([]);
  const [verifications, setVerifications] = useState<DeliveryVerification[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [contracts, setContracts] = useState<SmartContract[]>([]);
  const [metrics, setMetrics] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [newAgreement, setNewAgreement] = useState<{
    agreement_number: string;
    total_amount: number;
    currency: string;
    supplier_id: string;
    buyer_id: string;
  }>({ agreement_number: '', total_amount: 0, currency: 'USD', supplier_id: '', buyer_id: '' });

  const loadMetrics = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiGet<any>('/private/escrow/metrics');
      setMetrics(data);
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to load escrow metrics'));
    } finally {
      setLoading(false);
    }
  }, []);

  const loadAgreements = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiGet<{ data: Agreement[] } | Agreement[]>('/private/escrow/agreements');
      const arr = Array.isArray(data) ? data : data.data ?? [];
      setAgreements(arr);
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to load agreements'));
    } finally {
      setLoading(false);
    }
  }, []);

  const loadMilestones = useCallback(async (agreementId?: string) => {
    setLoading(true);
    try {
      const url = agreementId ? `/private/escrow/agreements/${agreementId}/milestones` : '/private/escrow/agreements/1/milestones';
      const data = await apiGet<{ data: Milestone[] } | Milestone[]>(url);
      const arr = Array.isArray(data) ? data : data.data ?? [];
      setMilestones(arr);
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to load milestones'));
    } finally {
      setLoading(false);
    }
  }, []);

  const loadVerifications = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiGet<{ data: DeliveryVerification[] } | DeliveryVerification[]>('/private/escrow/delivery-verifications');
      const arr = Array.isArray(data) ? data : data.data ?? [];
      setVerifications(arr);
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to load delivery verifications'));
    } finally {
      setLoading(false);
    }
  }, []);

  const loadPayments = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiGet<{ data: Payment[] } | Payment[]>('/private/escrow/payments');
      const arr = Array.isArray(data) ? data : data.data ?? [];
      setPayments(arr);
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to load payments'));
    } finally {
      setLoading(false);
    }
  }, []);

  const loadContracts = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiGet<{ data: SmartContract[] } | SmartContract[]>('/private/escrow/smart-contracts');
      const arr = Array.isArray(data) ? data : data.data ?? [];
      setContracts(arr);
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to load smart contracts'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (tab === 'metrics') loadMetrics();
    if (tab === 'agreements') loadAgreements();
    if (tab === 'milestones') loadMilestones();
    if (tab === 'delivery-verifications') loadVerifications();
    if (tab === 'payments') loadPayments();
    if (tab === 'smart-contracts') loadContracts();
  }, [tab, loadMetrics, loadAgreements, loadMilestones, loadVerifications, loadPayments, loadContracts]);

  const totalFunded = useMemo(() =>
    agreements.reduce((sum, a) => sum + Number(a.total_amount || 0), 0), [agreements]);
  const totalPaid = useMemo(() =>
    payments.reduce((sum, p) => sum + Number(p.amount || 0), 0), [payments]);

  const createAgreement = async () => {
    if (!newAgreement.agreement_number.trim()) return;
    setLoading(true);
    try {
      await apiPost('/private/escrow/agreements', {
        agreement_number: newAgreement.agreement_number.trim(),
        total_amount: newAgreement.total_amount,
        currency: newAgreement.currency,
        supplier_id: newAgreement.supplier_id || undefined,
        buyer_id: newAgreement.buyer_id || undefined,
      });
      setNewAgreement({ agreement_number: '', total_amount: 0, currency: 'USD', supplier_id: '', buyer_id: '' });
      await loadAgreements();
      await loadMetrics();
      toast.success('Agreement created');
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to create agreement'));
    } finally {
      setLoading(false);
    }
  };

  const addMilestone = async (agreementId: string) => {
    const name = window.prompt('Milestone name');
    if (!name) return;
    const amount = Number(window.prompt('Milestone amount'));
    if (!amount) return;
    setLoading(true);
    try {
      await apiPost(`/private/escrow/agreements/${agreementId}/milestones`, {
        milestone_name: name,
        amount,
      });
      await loadMilestones(agreementId);
      toast.success('Milestone added');
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to add milestone'));
    } finally {
      setLoading(false);
    }
  };

  const recordDeliveryVerification = async () => {
    const agreementId = window.prompt('Agreement ID');
    if (!agreementId) return;
    const source = window.prompt('Source (e.g. GPS, sensor, ePOD)');
    if (!source) return;
    setLoading(true);
    try {
      await apiPost('/private/escrow/delivery-verifications', {
        agreement_id: agreementId,
        source,
      });
      await loadVerifications();
      toast.success('Delivery verification recorded');
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to record delivery verification'));
    } finally {
      setLoading(false);
    }
  };

  const recordPayment = async () => {
    const agreementId = window.prompt('Agreement ID');
    if (!agreementId) return;
    const amount = Number(window.prompt('Payment amount'));
    if (!amount) return;
    setLoading(true);
    try {
      await apiPost('/private/escrow/payments', {
        agreement_id: agreementId,
        amount,
      });
      await loadPayments();
      await loadMetrics();
      toast.success('Payment recorded');
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to record payment'));
    } finally {
      setLoading(false);
    }
  };

  const deploySmartContract = async () => {
    const network = window.prompt('Network (e.g. ethereum, polygon)');
    if (!network) return;
    const address = window.prompt('Contract address');
    if (!address) return;
    setLoading(true);
    try {
      await apiPost('/private/escrow/smart-contracts', { network, contract_address: address });
      await loadContracts();
      toast.success('Smart contract deployed');
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to deploy smart contract'));
    } finally {
      setLoading(false);
    }
  };

  const STATUS_VARIANT = (status: string) => {
    switch (status) {
      case 'active': return 'success';
      case 'completed': return 'success';
      case 'pending': return 'default';
      case 'failed': return 'destructive';
      case 'disputed': return 'warning';
      default: return 'outline';
    }
  };

  const openAgreements = useMemo(() =>
    agreements.filter(a => a.status !== 'completed' && a.status !== 'closed'), [agreements]);

  return (
    <div className="space-y-6">
      <Toaster />
      <PageHeader
        title="Blockchain Escrow Payments"
        description="Escrow agreements, milestones, delivery verification, payments and smart contract deployments"
        actions={
          <Button variant="outline" size="sm" onClick={() => setTab('metrics')}>
            Metrics
          </Button>
        }
      />

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-slate-500">Agreements</p>
              <h2 className="text-2xl font-bold text-slate-900">{agreements.length}</h2>
            </div>
            <div className="w-10 h-10 rounded-lg bg-blue-50 flex items-center justify-center text-blue-600">
              <Watch size={20} />
            </div>
          </div>
        </Card>
        <Card className="p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-slate-500">Total Funded</p>
              <h2 className="text-2xl font-bold text-slate-900">{totalFunded.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</h2>
            </div>
            <div className="w-10 h-10 rounded-lg bg-green-50 flex items-center justify-center text-green-600">
              <CreditCard size={20} />
            </div>
          </div>
        </Card>
        <Card className="p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-slate-500">Total Paid</p>
              <h2 className="text-2xl font-bold text-slate-900">{totalPaid.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</h2>
            </div>
            <div className="w-10 h-10 rounded-lg bg-indigo-50 flex items-center justify-center text-indigo-600">
              <Lock size={20} />
            </div>
          </div>
        </Card>
        <Card className="p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-slate-500">Smart Contracts</p>
              <h2 className="text-2xl font-bold text-slate-900">{contracts.length}</h2>
            </div>
            <div className="w-10 h-10 rounded-lg bg-purple-50 flex items-center justify-center text-purple-600">
              <FileSignature size={20} />
            </div>
          </div>
        </Card>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 border-b border-slate-200 mb-4">
        {(['metrics', 'agreements', 'milestones', 'delivery-verifications', 'payments', 'smart-contracts'] as Tab[]).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`px-4 py-2 text-sm font-medium transition-colors ${
              tab === t
                ? 'border-b-2 border-indigo-600 text-indigo-600'
                : 'text-slate-500 hover:text-slate-700 hover:bg-slate-50'
            }`}
          >
            {t === 'metrics' ? 'Metrics' : t === 'agreements' ? 'Agreements' : t === 'milestones' ? 'Milestones' : t === 'delivery-verifications' ? 'Delivery Verification' : t === 'payments' ? 'Payments' : 'Smart Contracts'}
          </button>
        ))}
      </div>

      {/* Metrics Tab */}
      {tab === 'metrics' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <Card className="p-4">
              <h3 className="font-semibold text-slate-900">Total Funded</h3>
              <p className="text-2xl font-bold text-slate-900">{totalFunded.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
              <p className="text-xs text-slate-500 mt-2">Across all escrow agreements</p>
            </Card>
            <Card className="p-4">
              <h3 className="font-semibold text-slate-900">Total Paid</h3>
              <p className="text-2xl font-bold text-slate-900">{totalPaid.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
              <p className="text-xs text-slate-500 mt-2">Released to suppliers</p>
            </Card>
            <Card className="p-4">
              <h3 className="font-semibold text-slate-900">Open Agreements</h3>
              <p className="text-2xl font-bold text-slate-900">{openAgreements.length}</p>
              <p className="text-xs text-slate-500 mt-2">Agreements not yet completed</p>
            </Card>
          </div>
          <div className="mt-4 flex gap-2">
            <Button onClick={loadMetrics} loading={loading} variant="outline" size="sm">Refresh Metrics</Button>
            <Button variant="outline" size="sm" onClick={() => setTab('agreements')}>View Agreements</Button>
          </div>
        </div>
      )}

      {/* Agreements Tab */}
      {tab === 'agreements' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Input placeholder="Agreement number" value={newAgreement.agreement_number} onChange={(e) => setNewAgreement({ ...newAgreement, agreement_number: e.target.value })} />
              <Input type="number" placeholder="Total amount" value={String(newAgreement.total_amount)} onChange={(e) => setNewAgreement({ ...newAgreement, total_amount: Number(e.target.value) || 0 })} />
              <Input placeholder="Supplier ID" value={newAgreement.supplier_id} onChange={(e) => setNewAgreement({ ...newAgreement, supplier_id: e.target.value })} />
              <Input placeholder="Buyer ID" value={newAgreement.buyer_id} onChange={(e) => setNewAgreement({ ...newAgreement, buyer_id: e.target.value })} />
            </div>
            <Button onClick={createAgreement} loading={loading}>Create Agreement</Button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse border border-slate-200">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50">
                  <th className="p-3 text-left text-xs font-semibold text-slate-500">Agreement Number</th>
                  <th className="p-3 text-left text-xs font-semibold text-slate-500">Total Amount</th>
                  <th className="p-3 text-left text-xs font-semibold text-slate-500">Currency</th>
                  <th className="p-3 text-left text-xs font-semibold text-slate-500">Status</th>
                  <th className="p-3 text-left text-xs font-semibold text-slate-500">Created</th>
                  <th className="p-3 text-right text-xs font-semibold text-slate-500">Action</th>
                </tr>
              </thead>
              <tbody>
                {agreements.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-6 text-center text-slate-500">
                      <EmptyState icon={<Lock className="h-6 w-6" />} title="No escrow agreements" description="Create an escrow agreement to hold funds until delivery conditions are met." />
                    </td>
                  </tr>
                ) : (
                  agreements.map((a) => (
                    <tr key={a.id} className="border-b border-slate-100">
                      <td className="p-3 text-xs text-slate-800">{a.agreement_number}</td>
                      <td className="p-3 text-xs text-slate-600">{Number(a.total_amount || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                      <td className="p-3 text-xs text-slate-600">{a.currency || 'USD'}</td>
                      <td className="p-3 text-xs">
                        <Badge variant={STATUS_VARIANT(a.status || 'active')}>{a.status || 'active'}</Badge>
                      </td>
                      <td className="p-3 text-xs text-slate-500">{a.created_at ? new Date(a.created_at).toLocaleDateString() : '-'}</td>
                      <td className="p-3 text-right">
                        <Button size="sm" onClick={() => loadMilestones(a.id)}>Milestones</Button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Milestones Tab */}
      {tab === 'milestones' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-slate-900">Milestones</h3>
            <Button variant="outline" size="sm" onClick={() => setTab('metrics')}>Back to Metrics</Button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse border border-slate-200">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50">
                  <th className="p-3 text-left text-xs font-semibold text-slate-500">Milestone Name</th>
                  <th className="p-3 text-left text-xs font-semibold text-slate-500">Amount</th>
                  <th className="p-3 text-left text-xs font-semibold text-slate-500">Status</th>
                  <th className="p-3 text-left text-xs font-semibold text-slate-500">Due Date</th>
                  <th className="p-3 text-left text-xs font-semibold text-slate-500">Created</th>
                  <th className="p-3 text-right text-xs font-semibold text-slate-500">Action</th>
                </tr>
              </thead>
              <tbody>
                {milestones.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-6 text-center text-slate-500">
                      <EmptyState icon={<FileSignature className="h-6 w-6" />} title="No milestones" description="Add milestones to an escrow agreement to stage fund releases." />
                    </td>
                  </tr>
                ) : (
                  milestones.map((m) => (
                    <tr key={m.id} className="border-b border-slate-100">
                      <td className="p-3 text-xs text-slate-800">{m.milestone_name}</td>
                      <td className="p-3 text-xs text-slate-600">{Number(m.amount || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                      <td className="p-3 text-xs">
                        <Badge variant={STATUS_VARIANT(m.status || 'pending')}>{m.status || 'pending'}</Badge>
                      </td>
                      <td className="p-3 text-xs text-slate-600">{m.due_date || '-'}</td>
                      <td className="p-3 text-xs text-slate-500">{m.created_at ? new Date(m.created_at).toLocaleDateString() : '-'}</td>
                      <td className="p-3 text-right">
                        <Button size="sm" variant="outline" onClick={() => { /* release milestone */ }}>Release</Button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <div className="mt-4">
            <Button variant="outline" size="sm" onClick={() => {
              const aid = window.prompt('Agreement ID to add milestone to');
              if (aid) addMilestone(aid);
            }}>Add Milestone</Button>
          </div>
        </div>
      )}

      {/* Delivery Verifications Tab */}
      {tab === 'delivery-verifications' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-slate-900">Delivery Verifications</h3>
            <Button onClick={recordDeliveryVerification} variant="outline" size="sm">Record Verification</Button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse border border-slate-200">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50">
                  <th className="p-3 text-left text-xs font-semibold text-slate-500">Agreement</th>
                  <th className="p-3 text-left text-xs font-semibold text-slate-500">Shipment</th>
                  <th className="p-3 text-left text-xs font-semibold text-slate-500">Source</th>
                  <th className="p-3 text-left text-xs font-semibold text-slate-500">Status</th>
                  <th className="p-3 text-left text-xs font-semibold text-slate-500">Verified By</th>
                  <th className="p-3 text-left text-xs font-semibold text-slate-500">Created</th>
                </tr>
              </thead>
              <tbody>
                {verifications.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-6 text-center text-slate-500">
                      <EmptyState icon={<CheckCircle className="h-6 w-6" />} title="No delivery verifications" description="Record GPS, sensor or ePOD delivery proofs against escrow agreements." />
                    </td>
                  </tr>
                ) : (
                  verifications.map((v) => (
                    <tr key={v.id} className="border-b border-slate-100">
                      <td className="p-3 text-xs text-slate-600">{v.agreement_id || '-'}</td>
                      <td className="p-3 text-xs text-slate-600">{v.shipment_id || '-'}</td>
                      <td className="p-3 text-xs text-slate-600">{v.source || '-'}</td>
                      <td className="p-3 text-xs">
                        <Badge variant={STATUS_VARIANT(v.status || 'pending')}>{v.status || 'pending'}</Badge>
                      </td>
                      <td className="p-3 text-xs text-slate-600">{v.verified_by || '-'}</td>
                      <td className="p-3 text-xs text-slate-500">{v.created_at ? new Date(v.created_at).toLocaleDateString() : '-'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Payments Tab */}
      {tab === 'payments' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-slate-900">Payments</h3>
            <Button onClick={recordPayment} variant="outline" size="sm">Record Payment</Button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse border border-slate-200">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50">
                  <th className="p-3 text-left text-xs font-semibold text-slate-500">Agreement</th>
                  <th className="p-3 text-left text-xs font-semibold text-slate-500">Amount</th>
                  <th className="p-3 text-left text-xs font-semibold text-slate-500">Method</th>
                  <th className="p-3 text-left text-xs font-semibold text-slate-500">Status</th>
                  <th className="p-3 text-left text-xs font-semibold text-slate-500">Created</th>
                </tr>
              </thead>
              <tbody>
                {payments.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="p-6 text-center text-slate-500">
                      <EmptyState icon={<CreditCard className="h-6 w-6" />} title="No payments" description="Record payments released from escrow agreements." />
                    </td>
                  </tr>
                ) : (
                  payments.map((p) => (
                    <tr key={p.id} className="border-b border-slate-100">
                      <td className="p-3 text-xs text-slate-600">{p.agreement_id || '-'}</td>
                      <td className="p-3 text-xs text-slate-600">{Number(p.amount || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                      <td className="p-3 text-xs text-slate-600">{p.method || '-'}</td>
                      <td className="p-3 text-xs">
                        <Badge variant={STATUS_VARIANT(p.status || 'pending')}>{p.status || 'pending'}</Badge>
                      </td>
                      <td className="p-3 text-xs text-slate-500">{p.created_at ? new Date(p.created_at).toLocaleDateString() : '-'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Smart Contracts Tab */}
      {tab === 'smart-contracts' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-slate-900">Smart Contracts</h3>
            <Button onClick={deploySmartContract} variant="outline" size="sm">Deploy Contract</Button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse border border-slate-200">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50">
                  <th className="p-3 text-left text-xs font-semibold text-slate-500">Network</th>
                  <th className="p-3 text-left text-xs font-semibold text-slate-500">Contract Address</th>
                  <th className="p-3 text-left text-xs font-semibold text-slate-500">Deployment Tx</th>
                  <th className="p-3 text-left text-xs font-semibold text-slate-500">Created</th>
                </tr>
              </thead>
              <tbody>
                {contracts.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="p-6 text-center text-slate-500">
                      <EmptyState icon={<FileSignature className="h-6 w-6" />} title="No smart contracts" description="Deploy smart contracts to automate escrow fund releases on-chain." />
                    </td>
                  </tr>
                ) : (
                  contracts.map((c) => (
                    <tr key={c.id} className="border-b border-slate-100">
                      <td className="p-3 text-xs text-slate-800">{c.network}</td>
                      <td className="p-3 text-xs font-mono text-slate-600">{c.contract_address}</td>
                      <td className="p-3 text-xs font-mono text-slate-600">{c.deployment_tx || '-'}</td>
                      <td className="p-3 text-xs text-slate-500">{c.created_at ? new Date(c.created_at).toLocaleDateString() : '-'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
