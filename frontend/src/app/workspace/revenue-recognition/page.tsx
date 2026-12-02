'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { Toaster, toast } from 'sonner';
import { apiGet, apiPost, apiErrorMessage } from '@/lib/api';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { Modal, ModalContent, ModalDescription, ModalFooter, ModalHeader, ModalTitle } from '@/components/ui/modal';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import {
  FileText,
  Plus,
  RefreshCw,
  Trash2,
  Play,
  Clock,
  DollarSign,
  TrendingUp,
} from 'lucide-react';

const CONTRACT_TYPES = [
  { value: 'sale_of_goods', label: 'Sale of Goods' },
  { value: 'sale_of_services', label: 'Sale of Services' },
  { value: 'subscription', label: 'Subscription' },
  { value: 'license', label: 'License' },
  { value: 'maintenance', label: 'Maintenance' },
  { value: 'support', label: 'Support' },
  { value: 'combination', label: 'Combination' },
  { value: 'other', label: 'Other' },
];

const CONTRACT_STATUSES = [
  { value: 'draft', label: 'Draft' },
  { value: 'active', label: 'Active' },
  { value: 'completed', label: 'Completed' },
  { value: 'suspended', label: 'Suspended' },
  { value: 'terminated', label: 'Terminated' },
  { value: 'expired', label: 'Expired' },
];

const RECOGNITION_METHODS = [
  { value: 'point_in_time', label: 'Point in Time' },
  { value: 'over_time', label: 'Over Time' },
  { value: 'straight_line', label: 'Straight Line' },
  { value: 'milestone', label: 'Milestone' },
];

function formatMoney(n: number | string | undefined | null, currency = 'INR') {
  const v = Number(n || 0);
  try {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency,
      maximumFractionDigits: 2,
    }).format(v);
  } catch {
    return `${currency} ${v.toLocaleString('en-IN')}`;
  }
}

function formatDate(date: string | null | undefined): string {
  if (!date) return '—';
  return new Date(date).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export default function RevenueRecognitionPage() {
  const [summary, setSummary] = useState<any>(null);
  const [contracts, setContracts] = useState<any[]>([]);
  const [performanceObligations, setPerformanceObligations] = useState<any[]>([]);
  const [recognitionSchedules, setRecognitionSchedules] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [summaryLoading, setSummaryLoading] = useState(false);

  const [createContractOpen, setCreateContractOpen] = useState(false);
  const [contractForm, setContractForm] = useState({
    contract_number: '',
    title: '',
    description: '',
    type: 'sale_of_goods' as string,
    customer_id: '',
    customer_name: '',
    total_contract_value: '',
    start_date: '',
    end_date: '',
  });

  const [createPOOpen, setCreatePOOpen] = useState(false);
  const [poForm, setPoForm] = useState({
    contract_id: '' as string,
    obligation_number: '',
    title: '',
    description: '',
    type: 'goods' as string,
    recognition_method: 'point_in_time' as string,
    transaction_price: '',
    standalone_selling_price: '',
    start_date: '',
    end_date: '',
  });

  const [recognizeOpen, setRecognizeOpen] = useState(false);
  const [selectedPO, setSelectedPO] = useState<any>(null);
  const [recognizeForm, setRecognizeForm] = useState({
    recognition_date: new Date().toISOString().slice(0, 10),
    recognized_amount: '',
    invoice_id: '',
    invoice_number: '',
    notes: '',
  });

  const fetchSummary = useCallback(async () => {
    setSummaryLoading(true);
    try {
      const res = await apiGet<any>('/private/revenue-recognition/summary');
      setSummary(res);
    } catch (err: any) {
      toast.error(apiErrorMessage(err, 'Failed to load summary'));
    } finally {
      setSummaryLoading(false);
    }
  }, []);

  const fetchContracts = useCallback(async () => {
    try {
      const res = await apiGet<any[]>('/private/revenue-recognition/contracts');
      setContracts(res || []);
    } catch (err: any) {
      toast.error(apiErrorMessage(err, 'Failed to load contracts'));
    }
  }, []);

  const fetchPerformanceObligations = useCallback(async () => {
    try {
      const res = await apiGet<any[]>('/private/revenue-recognition/performance-obligations');
      setPerformanceObligations(res || []);
    } catch (err: any) {
      toast.error(apiErrorMessage(err, 'Failed to load performance obligations'));
    }
  }, []);

  const fetchRecognitionSchedules = useCallback(async () => {
    try {
      const res = await apiGet<any[]>('/private/revenue-recognition/recognition-schedules');
      setRecognitionSchedules(res || []);
    } catch (err: any) {
      toast.error(apiErrorMessage(err, 'Failed to load recognition schedules'));
    }
  }, []);

  useEffect(() => {
    fetchSummary();
    fetchContracts();
    fetchPerformanceObligations();
    fetchRecognitionSchedules();
  }, [fetchSummary, fetchContracts, fetchPerformanceObligations, fetchRecognitionSchedules]);

  const handleCreateContract = async (e: React.FormEvent) => {
    e.preventDefault();
    setSummaryLoading(true);
    try {
      await apiPost('/private/revenue-recognition/contracts', {
        ...contractForm,
        total_contract_value: Number(contractForm.total_contract_value || 0),
      });
      setCreateContractOpen(false);
      setContractForm({
        contract_number: '',
        title: '',
        description: '',
        type: 'sale_of_goods',
        customer_id: '',
        customer_name: '',
        total_contract_value: '',
        start_date: '',
        end_date: '',
      });
      await fetchContracts();
      await fetchSummary();
      toast.success('Contract created');
    } catch (err: any) {
      toast.error(apiErrorMessage(err, 'Failed to create contract'));
    } finally {
      setSummaryLoading(false);
    }
  };

  const handleActivateContract = async (id: string) => {
    if (!window.confirm('Activate this contract?')) return;
    try {
      await apiPost(`/private/revenue-recognition/contracts/${id}/activate`);
      await fetchContracts();
      await fetchSummary();
      toast.success('Contract activated');
    } catch (err: any) {
      toast.error(apiErrorMessage(err, 'Failed to activate contract'));
    }
  };

  const handleCreatePO = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!poForm.contract_id) {
      toast.error('Select a contract first');
      return;
    }
    setSummaryLoading(true);
    try {
      await apiPost(`/private/revenue-recognition/contracts/${encodeURIComponent(poForm.contract_id)}/performance-obligations`, {
        ...poForm,
        transaction_price: Number(poForm.transaction_price || 0),
        standalone_selling_price: Number(poForm.standalone_selling_price || 0),
      });
      setCreatePOOpen(false);
      setPoForm({
        contract_id: '',
        obligation_number: '',
        title: '',
        description: '',
        type: 'goods',
        recognition_method: 'point_in_time',
        transaction_price: '',
        standalone_selling_price: '',
        start_date: '',
        end_date: '',
      });
      await fetchPerformanceObligations();
      await fetchContracts();
      await fetchSummary();
      toast.success('Performance obligation created');
    } catch (err: any) {
      toast.error(apiErrorMessage(err, 'Failed to create performance obligation'));
    } finally {
      setSummaryLoading(false);
    }
  };

  const handleRecognize = async (e: React.FormEvent) => {
    e.preventDefault();
    setSummaryLoading(true);
    try {
      await apiPost(
        `/api/v1/private/revenue-recognition/performance-obligations/${selectedPO!.id}/recognize`,
        {
          ...recognizeForm,
          recognized_amount: Number(recognizeForm.recognized_amount || 0),
        },
      );
      setRecognizeOpen(false);
      setRecognizeForm({
        recognition_date: new Date().toISOString().slice(0, 10),
        recognized_amount: '',
        invoice_id: '',
        invoice_number: '',
        notes: '',
      });
      await fetchPerformanceObligations();
      await fetchRecognitionSchedules();
      await fetchSummary();
      toast.success('Revenue recognized');
    } catch (err: any) {
      toast.error(apiErrorMessage(err, 'Failed to recognize revenue'));
    } finally {
      setSummaryLoading(false);
    }
  };

  const statusBadge = (status: string) => {
    const variants: Record<string, string> = {
      draft: 'default',
      active: 'success',
      completed: 'secondary',
      suspended: 'warning',
      terminated: 'destructive',
      expired: 'outline',
    };
    return <Badge variant={(variants[status] || 'default') as any}>{status}</Badge>;
  };

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center">
        <Skeleton className="h-8 w-32" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Toaster />
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Revenue Recognition</h1>
          <p className="text-muted-foreground">
            ASC 606 / IFRS 15 compliant revenue contract management, performance
            obligation tracking, and revenue recognition scheduling.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button onClick={() => setCreateContractOpen(true)}>
            <Plus className="mr-2 h-4 w-4" /> Create Contract
          </Button>
          <Button variant="outline" onClick={fetchContracts}>
            <RefreshCw className="mr-2 h-4 w-4" /> Refresh
          </Button>
        </div>
      </div>

      {summary && (
        <div className="grid gap-4 md:grid-cols-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-sm font-medium">Total Contract Value</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{formatMoney(summary.total_contract_value)}</div>
              <div className="text-xs text-muted-foreground">
                {summary.active_contracts} active contracts
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="text-sm font-medium">Recognized Revenue</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{formatMoney(summary.total_recognized_revenue)}</div>
              <div className="text-xs text-muted-foreground">
                {summary.recognized_this_period} this period
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="text-sm font-medium">Deferred Revenue</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{formatMoney(summary.total_deferred_revenue)}</div>
              <div className="text-xs text-muted-foreground">
                {summary.total_unbilled_revenue} unbilled
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="text-sm font-medium">Performance Obligations</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{summary.total_performance_obligations}</div>
              <div className="text-xs text-muted-foreground">
                {summary.total_recognition_events} recognition events
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      <Separator />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle>Revenue Contracts</CardTitle>
              <CardDescription>
                Track customer contracts and their revenue values.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {summaryLoading ? (
                <div className="flex items-center gap-2 py-8">
                  <Skeleton className="h-4 w-24" />
                  <span className="text-sm text-muted-foreground">Loading…</span>
                </div>
              ) : contracts.length === 0 ? (
                <EmptyState
                  title="No contracts yet"
                  description="Create your first revenue contract to begin tracking."
                  action={
                    <Button onClick={() => setCreateContractOpen(true)}>
                      Create Contract
                    </Button>
                  }
                />
              ) : (
                <div className="space-y-2">
                  {contracts.map((c) => (
                    <Card
                      key={c.id}
                      className="hover:shadow-sm transition-shadow border-b border-border/50 last:border-0"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <FileText className="h-4 w-4 text-muted-foreground" />
                          <h3 className="font-semibold">{c.title}</h3>
                          <span className="ml-auto text-xs font-medium">
                            {formatDate(c.created_at)}
                          </span>
                        </div>
                        <div className="flex gap-1">
                          <Badge variant="outline">{c.type}</Badge>
                          {statusBadge(c.status)}
                        </div>
                      </div>
                      {c.customer_name && (
                        <p className="text-sm text-muted-foreground mt-1">
                          {c.customer_name}
                        </p>
                      )}
                      <div className="mt-3 flex items-center justify-between gap-2">
                        <div className="flex flex-col gap-1">
                          <span className="text-xs text-muted-foreground">
                            Contract Value
                          </span>
                          <span className="font-medium">{formatMoney(c.total_contract_value)}</span>
                        </div>
                        <div className="flex flex-col gap-1">
                          <span className="text-xs text-muted-foreground">
                            Recognized
                          </span>
                          <span className="font-medium text-green-600">
                            {formatMoney(c.total_recognized_revenue)}
                          </span>
                        </div>
                        <div className="flex flex-col gap-1">
                          <span className="text-xs text-muted-foreground">
                            Deferred
                          </span>
                          <span className="font-medium text-orange-600">
                            {formatMoney(c.total_deferred_revenue)}
                          </span>
                        </div>
                        <div className="flex gap-1">
                          {c.status === 'draft' && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleActivateContract(c.id)}
                            >
                              <Play className="h-3 w-3 mr-1" /> Activate
                            </Button>
                          )}
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setPoForm({ ...poForm, contract_id: c.id });
                              setCreatePOOpen(true);
                            }}
                          >
                            <Plus className="h-3 w-3 mr-1" /> Add PO
                          </Button>
                        </div>
                      </div>
                    </Card>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="lg:col-span-1">
          <Card>
            <CardHeader>
              <CardTitle>Recent Recognition Events</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <Button
                onClick={() => {
                  setSelectedPO(null);
                  setRecognizeForm({
                    recognition_date: new Date().toISOString().slice(0, 10),
                    recognized_amount: '',
                    invoice_id: '',
                    invoice_number: '',
                    notes: '',
                  });
                  setRecognizeOpen(true);
                }}
                className="w-full"
              >
                <Clock className="mr-2 h-4 w-4" /> Recognize Revenue
              </Button>
              <Separator />
              {recognitionSchedules.length === 0 ? (
                <EmptyState
                  title="No recognition events"
                  description="Recognize revenue from performance obligations."
                  action={null}
                />
              ) : (
                <div className="space-y-2">
                  {recognitionSchedules.slice(0, 6).map((s) => (
                    <Card
                      key={s.id}
                      className="border-b border-border/50 last:border-0 p-2"
                    >
                      <div className="flex justify-between items-start gap-2">
                        <div className="flex-1">
                          <p className="text-xs text-muted-foreground truncate">
                            {s.schedule_number}
                          </p>
                          <p className="text-xs font-medium truncate">
                            {formatMoney(s.recognized_amount)}
                          </p>
                        </div>
                        <Badge variant={s.status === 'recognized' ? 'success' : 'default'}>
                          {s.status}
                        </Badge>
                      </div>
                      <p className="text-xs text-muted-foreground mt-1">
                        {formatDate(s.recognition_date)}
                      </p>
                    </Card>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      <Modal open={createContractOpen} onOpenChange={setCreateContractOpen}>
        <ModalContent>
          <ModalHeader>
            <ModalTitle>Create Revenue Contract</ModalTitle>
            <ModalDescription>
              Define a customer contract for revenue recognition tracking.
            </ModalDescription>
          </ModalHeader>
          <form onSubmit={handleCreateContract} className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-sm font-medium">Contract Number</label>
                <Input
                  value={contractForm.contract_number}
                  onChange={(e) =>
                    setContractForm({ ...contractForm, contract_number: e.target.value })
                  }
                  placeholder="e.g. RC-2026-001"
                />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">Type</label>
                <Select
                  value={contractForm.type}
                  onValueChange={(v) =>
                    setContractForm({ ...contractForm, type: v })
                  }
                >
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {CONTRACT_TYPES.map((t) => (
                      <SelectItem key={t.value} value={t.value}>
                        {t.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Title</label>
              <Input
                value={contractForm.title}
                onChange={(e) =>
                  setContractForm({ ...contractForm, title: e.target.value })
                }
                placeholder="e.g. Annual Maintenance Agreement"
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Description</label>
              <Textarea
                value={contractForm.description}
                onChange={(e) =>
                  setContractForm({ ...contractForm, description: e.target.value })
                }
                placeholder="Optional contract description"
                className="min-h-[100px]"
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-sm font-medium">Customer Name</label>
                <Input
                  value={contractForm.customer_name}
                  onChange={(e) =>
                    setContractForm({ ...contractForm, customer_name: e.target.value })
                  }
                  placeholder="Customer name"
                />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">Total Contract Value</label>
                <Input
                  type="number"
                  value={contractForm.total_contract_value}
                  onChange={(e) =>
                    setContractForm({ ...contractForm, total_contract_value: e.target.value })
                  }
                  placeholder="0.00"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-sm font-medium">Start Date</label>
                <Input type="date" value={contractForm.start_date} onChange={(e) =>
                  setContractForm({ ...contractForm, start_date: e.target.value })} />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">End Date</label>
                <Input type="date" value={contractForm.end_date} onChange={(e) =>
                  setContractForm({ ...contractForm, end_date: e.target.value })} />
              </div>
            </div>
            <ModalFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setCreateContractOpen(false)}
                disabled={summaryLoading}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={summaryLoading}>
                {summaryLoading ? 'Creating…' : 'Create Contract'}
              </Button>
            </ModalFooter>
          </form>
        </ModalContent>
      </Modal>

      <Modal open={createPOOpen} onOpenChange={setCreatePOOpen}>
        <ModalContent>
          <ModalHeader>
            <ModalTitle>Add Performance Obligation</ModalTitle>
            <ModalDescription>
              Define a distinct performance obligation within a contract.
            </ModalDescription>
          </ModalHeader>
          <form onSubmit={handleCreatePO} className="space-y-4">
            <div className="space-y-2">
              <label className="text-sm font-medium">Obligation Number</label>
              <Input
                value={poForm.obligation_number}
                onChange={(e) =>
                  setPoForm({ ...poForm, obligation_number: e.target.value })
                }
                placeholder="e.g. PO-001"
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Title</label>
              <Input
                value={poForm.title}
                onChange={(e) =>
                  setPoForm({ ...poForm, title: e.target.value })
                }
                placeholder="e.g. Hardware Delivery"
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-sm font-medium">Type</label>
                <Select
                  value={poForm.type}
                  onValueChange={(v) => setPoForm({ ...poForm, type: v })}
                >
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {[ 'goods', 'services', 'subscription', 'license', 'maintenance', 'support', 'other' ].map((t) => (
                      <SelectItem key={t} value={t}>{t}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">Recognition Method</label>
                <Select
                  value={poForm.recognition_method}
                  onValueChange={(v) =>
                    setPoForm({ ...poForm, recognition_method: v })
                  }
                >
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {RECOGNITION_METHODS.map((m) => (
                      <SelectItem key={m.value} value={m.value}>
                        {m.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-sm font-medium">Transaction Price</label>
                <Input
                  type="number"
                  value={poForm.transaction_price}
                  onChange={(e) =>
                    setPoForm({ ...poForm, transaction_price: e.target.value })
                  }
                  placeholder="0.00"
                />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">Standalone Selling Price</label>
                <Input
                  type="number"
                  value={poForm.standalone_selling_price}
                  onChange={(e) =>
                    setPoForm({ ...poForm, standalone_selling_price: e.target.value })
                  }
                  placeholder="0.00"
                />
              </div>
            </div>
            <ModalFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setCreatePOOpen(false)}
                disabled={summaryLoading}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={summaryLoading}>
                {summaryLoading ? 'Creating…' : 'Create Obligation'}
              </Button>
            </ModalFooter>
          </form>
        </ModalContent>
      </Modal>

      <Modal open={recognizeOpen} onOpenChange={setRecognizeOpen}>
        <ModalContent>
          <ModalHeader>
            <ModalTitle>
              {selectedPO ? `Recognize Revenue: ${selectedPO.title}` : 'Recognize Revenue'}
            </ModalTitle>
          </ModalHeader>
          <form onSubmit={handleRecognize} className="space-y-4">
            <div className="space-y-2">
              <label className="text-sm font-medium">Performance Obligation</label>
              <Input
                value={selectedPO ? selectedPO.obligation_number : ''}
                readOnly
                className="bg-muted"
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Recognition Date</label>
              <Input
                type="date"
                value={recognizeForm.recognition_date}
                onChange={(e) =>
                  setRecognizeForm({ ...recognizeForm, recognition_date: e.target.value })
                }
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Recognized Amount</label>
              <Input
                type="number"
                value={recognizeForm.recognized_amount}
                onChange={(e) =>
                  setRecognizeForm({ ...recognizeForm, recognized_amount: e.target.value })
                }
                placeholder="0.00"
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Invoice Number</label>
              <Input
                value={recognizeForm.invoice_number}
                onChange={(e) =>
                  setRecognizeForm({ ...recognizeForm, invoice_number: e.target.value })
                }
                placeholder="Optional invoice reference"
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Notes</label>
              <Textarea
                value={recognizeForm.notes}
                onChange={(e) =>
                  setRecognizeForm({ ...recognizeForm, notes: e.target.value })
                }
                placeholder="Reason for recognition"
                className="min-h-[80px]"
              />
            </div>
            <ModalFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setRecognizeOpen(false)}
                disabled={summaryLoading}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={summaryLoading}>
                {summaryLoading ? 'Recognizing…' : 'Recognize Revenue'}
              </Button>
            </ModalFooter>
          </form>
        </ModalContent>
      </Modal>
    </div>
  );
}
