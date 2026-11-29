'use client';

import React, { useEffect, useState } from 'react';
import { ShoppingCart, XCircle, Eye, FileText, Truck, Plus, FileCheck2 } from 'lucide-react';
import { apiGet, apiPost } from '@/lib/api';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge, getStatusBadge } from '@/components/ui/badge';
import { Modal } from '@/components/ui/modal';
import { ConfirmationDialog } from '@/components/ui/confirmation-dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { ProgressBar } from '@/components/ui/progress-bar';
import { Stepper } from '@/components/ui/stepper';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/ui/empty-state';
import { Toaster, toast } from 'sonner';
import type { PurchaseOrder } from '@/lib/types';

const formatMoney = (amount: number | string | undefined | null, currency = 'INR') => {
  const numericAmount = Number(amount || 0);
  try {
    return new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : 'en-US', {
      style: 'currency',
      currency,
      maximumFractionDigits: 2,
    }).format(numericAmount);
  } catch {
    return `${currency} ${numericAmount.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
  }
};

const statusSteps = [
  { id: 'pending_acknowledgement', label: 'Issued' },
  { id: 'acknowledged', label: 'Acknowledged' },
  { id: 'processing', label: 'Processing' },
  { id: 'shipped', label: 'Shipped' },
  { id: 'received', label: 'Received' },
  { id: 'closed', label: 'Closed' },
];

const terminalStatuses = ['cancelled', 'closed', 'received', 'rejected'];

export default function OrdersPage() {
  const [orders, setOrders] = useState<PurchaseOrder[]>([]);
  const [contracts, setContracts] = useState<any[]>([]);
  const [tab, setTab] = useState<'orders' | 'contracts'>('orders');
  const [loading, setLoading] = useState(true);
  const [selectedPO, setSelectedPO] = useState<PurchaseOrder | null>(null);
  const [threeWayMatch, setThreeWayMatch] = useState<any>(null);
  const [confirmCancelPONumber, setConfirmCancelPONumber] = useState<string | null>(null);
  const [rejectPOId, setRejectPOId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [contractModal, setContractModal] = useState(false);
  const [releaseContract, setReleaseContract] = useState<any | null>(null);
  const [releaseQuantities, setReleaseQuantities] = useState<Record<string, string>>({});
  const [releaseDeliveryDate, setReleaseDeliveryDate] = useState('');
  const [savingContract, setSavingContract] = useState(false);
  const [contractForm, setContractForm] = useState({
    title: '',
    supplier_name: '',
    currency: 'INR',
    start_date: new Date().toISOString().slice(0, 10),
    end_date: new Date(Date.now() + 180 * 86400000).toISOString().slice(0, 10),
    committed_amount: '500000',
    payment_terms: 'Net 30',
    notes: '',
    sku: '',
    component_name: '',
    unit: 'pcs',
    contracted_unit_price: '',
    min_order_qty: '1',
  });

  const fetchOrders = async () => {
    try {
      const [poRes, contractRes] = await Promise.allSettled([
        apiGet<PurchaseOrder[]>('/private/procurement/purchase-orders'),
        apiGet<any[]>('/private/procurement/contracts'),
      ]);
      if (poRes.status === 'fulfilled' && Array.isArray(poRes.value)) {
        setOrders(poRes.value);
      } else {
        toast.error('Failed to load purchase orders');
      }
      if (contractRes.status === 'fulfilled' && Array.isArray(contractRes.value)) {
        setContracts(contractRes.value);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOrders();
  }, []);

  const cancelPO = (poId: string) => {
    setConfirmCancelPONumber(poId);
  };

  const confirmCancelPO = async () => {
    const poId = confirmCancelPONumber;
    if (!poId) return;
    setConfirmCancelPONumber(null);
    try {
      await apiPost(`/private/procurement/purchase-orders/${poId}/cancel`, {
        reason: 'Cancelled from purchase order workspace',
      });
      toast.success('Order cancelled');
      fetchOrders();
    } catch {
      toast.error('Failed to cancel purchase order');
    }
  };

  const acknowledgeOrder = async (
    poId: string,
    acknowledged: boolean,
    reasonOverride?: string,
  ) => {
    let reason: string | undefined;
    if (!acknowledged) {
      if (reasonOverride === undefined) {
        setRejectPOId(poId);
        setRejectReason('');
        return;
      }
      reason = reasonOverride.trim() || 'Rejected by supplier';
    }
    try {
      await apiPost(`/private/procurement/purchase-orders/${poId}/acknowledge`, {
        acknowledged,
        ...(reason ? { reason } : {}),
      });
      toast.success(
        acknowledged ? 'Purchase order acknowledged' : 'Purchase order rejected',
      );
      setRejectPOId(null);
      setRejectReason('');
      setSelectedPO(null);
      fetchOrders();
    } catch (err: any) {
      toast.error(
        err?.response?.data?.message ||
          `Failed to ${acknowledged ? 'acknowledge' : 'reject'} purchase order`,
      );
    }
  };

  const runThreeWayMatch = async (poId: string) => {
    try {
      const result = await apiGet<any>(`/private/procurement/purchase-orders/${poId}/three-way-match`);
      setThreeWayMatch(result);
      toast.success(result.matched ? '3-way match passed' : '3-way match found discrepancies');
    } catch {
      toast.error('Failed to run 3-way match');
    }
  };

  const generateInvoiceFromPo = async (
    poId: string,
    basis: 'ordered' | 'net_received' = 'net_received',
  ) => {
    try {
      const created = await apiPost<any>(`/private/payment/invoices/from-po/${poId}`, {
        basis,
        issue: true,
      });
      toast.success(`Invoice ${created.invoice_number} created and issued`);
      await runThreeWayMatch(poId);
    } catch (err: any) {
      toast.error(
        err?.response?.data?.message || 'Failed to generate invoice from PO',
      );
    }
  };

  const currentStep = (status: string) => {
    if (status === 'draft') return 0;
    const idx = statusSteps.findIndex((step) => step.id === status);
    return idx >= 0 ? idx : 0;
  };

  const createContract = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingContract(true);
    try {
      await apiPost('/private/procurement/contracts', {
        title: contractForm.title.trim(),
        supplier_name: contractForm.supplier_name.trim(),
        currency: contractForm.currency,
        start_date: contractForm.start_date,
        end_date: contractForm.end_date,
        committed_amount: Number(contractForm.committed_amount),
        payment_terms: contractForm.payment_terms.trim() || undefined,
        notes: contractForm.notes.trim() || undefined,
        status: 'active',
        items: [
          {
            sku: contractForm.sku.trim(),
            component_name: contractForm.component_name.trim(),
            unit: contractForm.unit.trim() || 'pcs',
            contracted_unit_price: Number(contractForm.contracted_unit_price),
            min_order_qty: Number(contractForm.min_order_qty || 1),
          },
        ],
      });
      toast.success('Rate contract created and activated');
      setContractModal(false);
      await fetchOrders();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Could not create rate contract');
    } finally {
      setSavingContract(false);
    }
  };

  const issuePoFromContract = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!releaseContract) return;
    const lines = (releaseContract.items || [])
      .map((item: any) => ({
        sku: item.sku,
        quantity: Number(releaseQuantities[item.sku] || 0),
      }))
      .filter((l: any) => l.quantity > 0);
    if (!lines.length) {
      toast.error('Enter a quantity for at least one contracted SKU');
      return;
    }
    setSavingContract(true);
    try {
      const res = await apiPost<{ contract: any; purchase_order: PurchaseOrder }>(
        `/private/procurement/contracts/${releaseContract.id}/create-po`,
        {
          lines,
          ...(releaseDeliveryDate ? { delivery_date: releaseDeliveryDate } : {}),
        },
      );
      toast.success(`Issued PO ${res.purchase_order.po_number} from contract`);
      setReleaseContract(null);
      setReleaseQuantities({});
      setTab('orders');
      await fetchOrders();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Could not issue PO from contract');
    } finally {
      setSavingContract(false);
    }
  };

  const toggleContractStatus = async (contract: any, nextStatus: string) => {
    try {
      await apiPost(`/private/procurement/contracts/${contract.id}/status`, {
        status: nextStatus,
      });
      toast.success(`Contract marked ${nextStatus}`);
      await fetchOrders();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Could not update contract status');
    }
  };

  return (
    <div className="space-y-6">
      <Toaster position="top-right" />
      <ConfirmationDialog
        isOpen={!!confirmCancelPONumber}
        onClose={() => setConfirmCancelPONumber(null)}
        onConfirm={() => void confirmCancelPO()}
        title="Cancel this purchase order?"
        message="The supplier will be notified and this order cannot be reopened. Approved steps and recorded receipts stay in the audit trail."
        confirmLabel="Cancel order"
      />
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="text-2xl font-bold text-text">Purchase Orders & Rate Contracts</h2>
          <p className="mt-1 text-sm text-text-muted">Track supplier acknowledgement, 3-way match readiness, and standing rate contracts.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant={tab === 'orders' ? 'primary' : 'outline'}
            onClick={() => setTab('orders')}
          >
            Purchase Orders ({orders.length})
          </Button>
          <Button
            variant={tab === 'contracts' ? 'primary' : 'outline'}
            onClick={() => setTab('contracts')}
            leftIcon={<FileCheck2 className="h-4 w-4" />}
          >
            Rate Contracts ({contracts.length})
          </Button>
          {tab === 'contracts' && (
            <Button onClick={() => setContractModal(true)} leftIcon={<Plus className="h-4 w-4" />}>
              New Rate Contract
            </Button>
          )}
        </div>
      </div>

      {tab === 'contracts' ? (
        contracts.length === 0 ? (
          <EmptyState
            icon={<FileCheck2 className="h-8 w-8 text-text-light" />}
            title="No standing rate contracts"
            description="Lock contracted unit pricing, order quantity minimums, and spend ceilings with your regular suppliers."
            action={{
              label: 'Create Rate Contract',
              onClick: () => setContractModal(true),
            }}
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {contracts.map((c) => {
              const committed = Number(c.committed_amount || 0);
              const consumed = Number(c.consumed_amount || 0);
              const pct = committed > 0 ? Math.min(100, Math.round((consumed / committed) * 100)) : 0;
              return (
                <Card key={c.id} className="space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-primary-600">{c.contract_number}</span>
                        {getStatusBadge(c.status)}
                      </div>
                      <h3 className="mt-1 font-semibold text-text">{c.title}</h3>
                      <p className="text-xs text-text-muted">
                        {c.supplier_name} · Valid {c.start_date} → {c.end_date}
                      </p>
                    </div>
                    <div className="text-right text-xs">
                      <p className="text-text-muted">Utilized</p>
                      <p className="font-bold text-text">
                        {formatMoney(consumed, c.currency)} / {formatMoney(committed, c.currency)}
                      </p>
                    </div>
                  </div>
                  <ProgressBar value={pct} max={100} variant="primary" />
                  <div className="rounded-lg bg-slate-50 p-2.5 text-xs">
                    <p className="font-semibold text-text-muted mb-1">Contracted SKUs ({(c.items || []).length})</p>
                    <div className="space-y-1">
                      {(c.items || []).slice(0, 4).map((line: any, idx: number) => (
                        <div key={idx} className="flex justify-between">
                          <span>{line.sku} · {line.component_name}</span>
                          <span className="font-medium">{formatMoney(line.contracted_unit_price, c.currency)} / {line.unit}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="flex flex-wrap justify-end gap-2 pt-1">
                    {c.status === 'active' ? (
                      <>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => void toggleContractStatus(c, 'suspended')}
                        >
                          Suspend
                        </Button>
                        <Button
                          size="sm"
                          onClick={() => {
                            const init: Record<string, string> = {};
                            (c.items || []).forEach((it: any) => {
                              init[it.sku] = String(it.min_order_qty || 1);
                            });
                            setReleaseQuantities(init);
                            setReleaseDeliveryDate('');
                            setReleaseContract(c);
                          }}
                        >
                          Issue PO from Contract
                        </Button>
                      </>
                    ) : c.status !== 'terminated' ? (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => void toggleContractStatus(c, 'active')}
                      >
                        Activate
                      </Button>
                    ) : null}
                  </div>
                </Card>
              );
            })}
          </div>
        )
      ) : loading ? (
        <div className="space-y-4">
          {[1, 2, 3].map((item) => (
            <Card key={item}>
              <Skeleton variant="text" className="mb-3 w-1/3" />
              <Skeleton variant="text" className="w-1/2" />
            </Card>
          ))}
        </div>
      ) : orders.length === 0 ? (
        <EmptyState
          icon={<ShoppingCart className="h-8 w-8 text-text-light" />}
          title="No purchase orders"
          description="Accepted quotes generate purchase orders here with acknowledgement and delivery tracking."
        />
      ) : (
        <div className="space-y-4">
          {orders.map((po) => {
            const expectedDelivery = (po as any).expected_delivery_date || po.delivery_date;
            return (
              <Card key={po.id} hover>
                <div className="flex items-center justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <div className="mb-1 flex flex-wrap items-center gap-2">
                      <h3 className="font-semibold text-text">{po.po_number}</h3>
                      {getStatusBadge(po.status)}
                      {(po as any).supplier_name && <Badge>{(po as any).supplier_name}</Badge>}
                    </div>
                    <div className="flex flex-wrap items-center gap-4 text-xs text-text-muted">
                      <span className="font-bold text-text">Total: {formatMoney(po.total_amount, po.currency)}</span>
                      {(po as any).tax_details?.gst_amount && <span>GST: {formatMoney((po as any).tax_details.gst_amount, po.currency)}</span>}
                      <span>{po.order_items?.length || 0} items</span>
                      <span>Expected Delivery: <strong>{expectedDelivery ? new Date(expectedDelivery).toLocaleDateString() : 'Not committed'}</strong></span>
                    </div>
                  </div>
                  <div className="ml-4 flex shrink-0 items-center gap-2">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setSelectedPO(po);
                        setThreeWayMatch(null);
                      }}
                      leftIcon={<Eye className="h-3 w-3" />}
                    >
                      Track
                    </Button>
                    {po.viewer === 'supplier' &&
                      po.status === 'pending_acknowledgement' && (
                        <>
                          <Button
                            size="sm"
                            onClick={() => acknowledgeOrder(po.id, true)}
                          >
                            Acknowledge
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => acknowledgeOrder(po.id, false)}
                          >
                            Reject
                          </Button>
                        </>
                      )}
                    {po.viewer !== 'supplier' &&
                      !terminalStatuses.includes(po.status) && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => cancelPO(po.id)}
                          leftIcon={<XCircle className="h-3 w-3 text-danger-500" />}
                        >
                          Cancel
                        </Button>
                      )}
                  </div>
                </div>
                <div className="mt-3">
                  <ProgressBar value={currentStep(po.status)} max={statusSteps.length - 1} variant="primary" />
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Modal isOpen={!!selectedPO} onClose={() => setSelectedPO(null)} title={`Order ${selectedPO?.po_number || ''}`} size="lg">
        {selectedPO && (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xl font-bold text-text">{formatMoney(selectedPO.total_amount, selectedPO.currency)}</p>
                <p className="text-sm text-text-muted">{selectedPO.currency} | Created {new Date(selectedPO.created_at).toLocaleDateString()}</p>
              </div>
              {getStatusBadge(selectedPO.status)}
            </div>

            <div>
              <div className="mb-2 flex items-center justify-between">
                <h4 className="font-semibold text-text">Order Timeline</h4>
                <span className="text-xs font-bold text-amber-600">Driven by supplier acknowledgement and receipt events</span>
              </div>
              <Stepper
                steps={statusSteps.map((step, index) => ({
                  ...step,
                  status: currentStep(selectedPO.status) > index ? 'completed' : currentStep(selectedPO.status) === index ? 'current' : 'upcoming',
                }))}
                currentStep={currentStep(selectedPO.status)}
              />
            </div>

            {selectedPO.order_items && selectedPO.order_items.length > 0 && (
              <div>
                <h4 className="mb-3 font-semibold text-text">Items</h4>
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border">
                      <th className="py-2 text-left font-medium text-text-muted">Description</th>
                      <th className="py-2 text-right font-medium text-text-muted">Qty</th>
                      <th className="py-2 text-right font-medium text-text-muted">Unit Price</th>
                      <th className="py-2 text-right font-medium text-text-muted">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selectedPO.order_items.map((item: any, index: number) => (
                      <tr key={item.id || index} className="border-b border-border">
                        <td className="py-2 text-text">{item.component_name || item.description || `Item ${index + 1}`}</td>
                        <td className="py-2 text-right text-text">{item.quantity}</td>
                        <td className="py-2 text-right text-text">{formatMoney(item.unit_price, selectedPO.currency)}</td>
                        <td className="py-2 text-right text-text">{formatMoney(item.total_price || item.quantity * item.unit_price || 0, selectedPO.currency)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* SCM PO Value Calculations breakdown */}
            {selectedPO.tax_details && (
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-2 text-xs">
                <h4 className="font-semibold text-text mb-2 text-sm">Financial Details</h4>
                <div className="space-y-1.5">
                  <div className="flex justify-between text-text-muted">
                    <span>Subtotal:</span>
                    <span className="font-medium text-text">{formatMoney(selectedPO.tax_details.subtotal, selectedPO.currency)}</span>
                  </div>
                  {Number(selectedPO.tax_details.shipping_cost) > 0 && (
                    <div className="flex justify-between text-text-muted">
                      <span>Shipping Cost:</span>
                      <span className="font-medium text-text">{formatMoney(selectedPO.tax_details.shipping_cost, selectedPO.currency)}</span>
                    </div>
                  )}
                  {Number(selectedPO.tax_details.tax_amount) > 0 && (
                    <div className="flex justify-between text-text-muted">
                      <span>GST / Tax:</span>
                      <span className="font-medium text-text">{formatMoney(selectedPO.tax_details.tax_amount, selectedPO.currency)}</span>
                    </div>
                  )}
                  {Number(selectedPO.tax_details.discounts) > 0 && (
                    <div className="flex justify-between text-text-muted">
                      <span>Discounts:</span>
                      <span className="font-medium text-success-650">- {formatMoney(selectedPO.tax_details.discounts, selectedPO.currency)}</span>
                    </div>
                  )}
                  <div className="flex justify-between font-bold text-text border-t border-border pt-2 text-sm mt-2">
                    <span>Total Order Value:</span>
                    <span>{formatMoney(selectedPO.total_amount, selectedPO.currency)}</span>
                  </div>
                </div>
              </div>
            )}

            <div className="flex flex-wrap justify-end gap-3 border-t border-border pt-4">
              {selectedPO.viewer === 'supplier' &&
                selectedPO.status === 'pending_acknowledgement' && (
                  <>
                    <Button
                      onClick={() => acknowledgeOrder(selectedPO.id, true)}
                    >
                      Acknowledge order
                    </Button>
                    <Button
                      variant="outline"
                      onClick={() => acknowledgeOrder(selectedPO.id, false)}
                    >
                      Reject order
                    </Button>
                  </>
                )}
              {selectedPO.viewer !== 'supplier' && (
                <>
                  <Button
                    variant="outline"
                    onClick={() => generateInvoiceFromPo(selectedPO.id, 'net_received')}
                  >
                    Invoice Net Received
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => generateInvoiceFromPo(selectedPO.id, 'ordered')}
                  >
                    Invoice Ordered
                  </Button>
                  <Button variant="outline" onClick={() => runThreeWayMatch(selectedPO.id)} leftIcon={<FileText className="h-4 w-4" />}>Run 3-way Match</Button>
                </>
              )}
            </div>

            {threeWayMatch && (
              <div className={`rounded-md border p-3 text-xs ${threeWayMatch.matched ? 'border-success-200 bg-success-50 text-success-700' : 'border-warning-200 bg-warning-50 text-warning-700'}`}>
                <p className="flex items-center gap-2 font-bold">
                  <Truck className="h-4 w-4" />
                  {threeWayMatch.matched ? 'Matched: PO, receipts and invoices agree' : 'Discrepancies found'}
                </p>
                {threeWayMatch.summary && (
                  <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {[
                      ['Ordered', threeWayMatch.summary.ordered_quantity],
                      ['Received', threeWayMatch.summary.received_quantity],
                      ['Returned', threeWayMatch.summary.returned_quantity],
                      ['Net received', threeWayMatch.summary.net_received_quantity],
                      ['PO value', threeWayMatch.summary.po_total],
                      ['Invoiced (net)', threeWayMatch.summary.net_invoice_total],
                      ['Invoices', threeWayMatch.summary.invoice_count],
                      ['Open return credits', threeWayMatch.summary.unreconciled_credit_returns ?? 0],
                    ].map(([label, value]) => (
                      <div key={String(label)} className="rounded bg-white/60 px-2 py-1">
                        <p className="opacity-70">{label}</p>
                        <p className="mt-1 font-semibold">{typeof value === 'number' ? value.toLocaleString(undefined, { maximumFractionDigits: 4 }) : value}</p>
                      </div>
                    ))}
                  </div>
                )}
                {Array.isArray(threeWayMatch.line_matches) && threeWayMatch.line_matches.length > 0 && (
                  <div className="mt-3 overflow-x-auto rounded border border-black/10 bg-white/80">
                    <table className="w-full text-left text-[11px]">
                      <thead className="border-b border-black/10 bg-white/60">
                        <tr>
                          <th className="px-2 py-1.5">Line item</th>
                          <th className="px-2 py-1.5 text-right">Ordered</th>
                          <th className="px-2 py-1.5 text-right">Net rec.</th>
                          <th className="px-2 py-1.5 text-right">Invoiced</th>
                          <th className="px-2 py-1.5 text-right">PO price</th>
                          <th className="px-2 py-1.5 text-right">Inv price</th>
                          <th className="px-2 py-1.5">Match</th>
                        </tr>
                      </thead>
                      <tbody>
                        {threeWayMatch.line_matches.map((line: any) => (
                          <tr key={line.order_item_id} className="border-t border-black/5">
                            <td className="px-2 py-1.5 font-medium">{line.component_name}</td>
                            <td className="px-2 py-1.5 text-right">{line.ordered}</td>
                            <td className="px-2 py-1.5 text-right">{line.net_received}</td>
                            <td className="px-2 py-1.5 text-right">{line.invoiced_quantity ?? 'Doc-level'}</td>
                            <td className="px-2 py-1.5 text-right">{formatMoney(line.po_unit_price, selectedPO.currency)}</td>
                            <td className="px-2 py-1.5 text-right">{line.invoiced_unit_price != null ? formatMoney(line.invoiced_unit_price, selectedPO.currency) : '—'}</td>
                            <td className="px-2 py-1.5 capitalize">{String(line.line_status || '').replace(/_/g, ' ')}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                {(threeWayMatch.discrepancies || []).length > 0 && (
                  <ul className="mt-3 space-y-1">
                    {threeWayMatch.discrepancies.map((item: any, index: number) => (
                      <li key={index} className="rounded bg-white/60 px-2 py-1">
                        <span className="font-semibold">
                          {item.type === 'UNDER_RECEIPT'
                            ? 'Under receipt'
                            : item.type === 'OVER_RECEIPT'
                              ? 'Over receipt'
                              : item.type === 'MISSING_INVOICE'
                                ? 'Missing invoice'
                                : item.type === 'PRICE_VARIANCE'
                                  ? 'Price / value variance'
                                  : item.type === 'LINE_QTY_VARIANCE'
                                    ? 'Line quantity variance'
                                    : item.type === 'LINE_PRICE_VARIANCE'
                                      ? 'Line price variance'
                                      : item.type === 'RETURN_CREDIT_PENDING'
                                        ? 'Unreconciled return credit'
                                        : item.type}
                        </span>
                        {item.type === 'UNDER_RECEIPT' || item.type === 'OVER_RECEIPT'
                          ? ` — ${item.component_name || 'line'}: ordered ${item.ordered}, net received ${item.received} (legacy ${item.legacy_received} + inbound ${item.inbound_received} − returned ${item.returned}), variance ${item.variance}`
                          : item.type === 'MISSING_INVOICE'
                            ? ` — no supplier invoice recorded against a PO value of ${item.ordered}`
                            : item.type === 'PRICE_VARIANCE'
                              ? ` — PO ${item.ordered}, invoiced ${item.invoiced}, variance ${item.variance} (tolerance ${item.tolerance})`
                              : item.type === 'LINE_QTY_VARIANCE'
                                ? ` — ${item.component_name}: net received ${item.received}, invoiced ${item.invoiced}, variance ${item.variance}`
                                : item.type === 'LINE_PRICE_VARIANCE'
                                  ? ` — ${item.component_name}: PO unit price ${item.po_unit_price}, invoiced ${item.invoiced_unit_price}`
                                  : item.message
                                    ? ` — ${item.message}`
                                    : ''}
                      </li>
                    ))}
                  </ul>
                )}
                {threeWayMatch.invoices?.length > 0 && (
                  <p className="mt-2 opacity-80">
                    Invoices counted: {threeWayMatch.invoices.map((invoice: any) => `${invoice.invoice_number} (${invoice.type})`).join(', ')}
                  </p>
                )}
              </div>
            )}
          </div>
        )}
      </Modal>

      <Modal
        isOpen={!!rejectPOId}
        onClose={() => {
          setRejectPOId(null);
          setRejectReason('');
        }}
        title="Reject purchase order"
        size="sm"
      >
        <div className="space-y-3">
          <p className="text-sm text-text-muted">
            Tell the buyer why this order cannot be fulfilled. The reason is
            recorded in the order history and shown to their team.
          </p>
          <Textarea
            label="Rejection reason"
            value={rejectReason}
            onChange={(event) => setRejectReason(event.target.value)}
            placeholder="Out of stock, price mismatch, delivery window unavailable…"
            maxLength={500}
            rows={3}
          />
          <div className="flex justify-end gap-3">
            <Button
              variant="outline"
              onClick={() => {
                setRejectPOId(null);
                setRejectReason('');
              }}
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              disabled={!rejectReason.trim()}
              onClick={() =>
                rejectPOId
                  ? void acknowledgeOrder(rejectPOId, false, rejectReason)
                  : undefined
              }
            >
              Reject order
            </Button>
          </div>
        </div>
      </Modal>

      <Modal
        isOpen={contractModal}
        onClose={() => setContractModal(false)}
        title="Create Standing Rate Contract"
        size="lg"
      >
        <form onSubmit={(e) => void createContract(e)} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label="Contract title"
              required
              value={contractForm.title}
              onChange={(e) => setContractForm({ ...contractForm, title: e.target.value })}
              placeholder="FY26 Fasteners Annual Rate Contract"
            />
            <Input
              label="Supplier name"
              required
              value={contractForm.supplier_name}
              onChange={(e) => setContractForm({ ...contractForm, supplier_name: e.target.value })}
              placeholder="Precision Industrial Supplies"
            />
            <Input
              label="Valid from"
              type="date"
              required
              value={contractForm.start_date}
              onChange={(e) => setContractForm({ ...contractForm, start_date: e.target.value })}
            />
            <Input
              label="Valid until"
              type="date"
              required
              value={contractForm.end_date}
              onChange={(e) => setContractForm({ ...contractForm, end_date: e.target.value })}
            />
            <Input
              label="Committed spend ceiling"
              type="number"
              min="1"
              step="0.01"
              required
              value={contractForm.committed_amount}
              onChange={(e) => setContractForm({ ...contractForm, committed_amount: e.target.value })}
            />
            <Input
              label="Payment terms"
              value={contractForm.payment_terms}
              onChange={(e) => setContractForm({ ...contractForm, payment_terms: e.target.value })}
              placeholder="Net 30"
            />
          </div>
          <div className="rounded-lg border border-border p-3 space-y-3">
            <p className="text-xs font-semibold text-text-muted uppercase">Primary contracted item</p>
            <div className="grid gap-3 sm:grid-cols-4">
              <Input
                label="SKU"
                required
                value={contractForm.sku}
                onChange={(e) => setContractForm({ ...contractForm, sku: e.target.value })}
                placeholder="BOLT-M8"
              />
              <Input
                label="Component name"
                required
                value={contractForm.component_name}
                onChange={(e) => setContractForm({ ...contractForm, component_name: e.target.value })}
                placeholder="SS304 Hex Bolt M8"
              />
              <Input
                label="Unit price"
                type="number"
                step="0.01"
                min="0.01"
                required
                value={contractForm.contracted_unit_price}
                onChange={(e) => setContractForm({ ...contractForm, contracted_unit_price: e.target.value })}
              />
              <Input
                label="Min order qty"
                type="number"
                min="1"
                value={contractForm.min_order_qty}
                onChange={(e) => setContractForm({ ...contractForm, min_order_qty: e.target.value })}
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setContractModal(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={savingContract}>
              {savingContract ? 'Saving…' : 'Create & Activate Contract'}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={!!releaseContract}
        onClose={() => setReleaseContract(null)}
        title={`Issue PO · ${releaseContract?.contract_number || ''}`}
        size="md"
      >
        {releaseContract && (
          <form onSubmit={(e) => void issuePoFromContract(e)} className="space-y-4">
            <p className="text-xs text-text-muted">
              Unit prices are locked to {releaseContract.supplier_name}&apos;s active contract ceiling.
            </p>
            <div className="space-y-2">
              {(releaseContract.items || []).map((item: any) => (
                <div key={item.sku} className="flex items-center justify-between gap-3 rounded-lg border border-border p-3 text-sm">
                  <div>
                    <p className="font-medium">{item.sku} · {item.component_name}</p>
                    <p className="text-xs text-text-muted">
                      {formatMoney(item.contracted_unit_price, releaseContract.currency)} / {item.unit}
                      {item.min_order_qty ? ` · Min ${item.min_order_qty}` : ''}
                    </p>
                  </div>
                  <input
                    type="number"
                    min={0}
                    className="w-28 rounded-lg border border-border px-2.5 py-1.5 text-sm text-right"
                    value={releaseQuantities[item.sku] || ''}
                    onChange={(e) =>
                      setReleaseQuantities({
                        ...releaseQuantities,
                        [item.sku]: e.target.value,
                      })
                    }
                  />
                </div>
              ))}
            </div>
            <Input
              label="Requested delivery date (optional)"
              type="date"
              value={releaseDeliveryDate}
              onChange={(e) => setReleaseDeliveryDate(e.target.value)}
            />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setReleaseContract(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={savingContract}>
                {savingContract ? 'Issuing PO…' : 'Issue Compliant PO'}
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
