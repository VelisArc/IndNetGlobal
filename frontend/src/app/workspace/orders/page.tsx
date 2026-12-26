'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ShoppingCart, XCircle, Eye, FileText, Truck, Download } from 'lucide-react';
import { apiErrorMessage, apiGet, apiPost } from '@/lib/api';
import { downloadServerCsv } from '@/lib/download-csv';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge, getStatusBadge } from '@/components/ui/badge';
import { Modal } from '@/components/ui/modal';
import { ConfirmationDialog } from '@/components/ui/confirmation-dialog';
import { Textarea } from '@/components/ui/textarea';
import { ProgressBar } from '@/components/ui/progress-bar';
import { Stepper } from '@/components/ui/stepper';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/ui/empty-state';
import { Toaster, toast } from 'sonner';
import type { PurchaseOrder } from '@/lib/types';
import { useAuthStore } from '@/stores/auth-store';
import { PurchaseInvoiceForm } from '@/components/purchase-invoice-form';
import { PoAutomationPanel } from '@/components/po-automation-panel';

type MatchResult = {
  matched: boolean;
  status: 'matched' | 'pending' | 'variance';
  discrepancies: { type: string; message: string; order_item_id?: string }[];
  discrepancy_count: number;
  lines: { order_item_id: string; component_name: string; ordered: number; gross_accepted?: number; returned?: number; accepted: number; rejected: number; invoiced: number }[];
  invoices: { id: string; invoice_number: string; status: string; currency: string; total_amount: number }[];
  credit_notes?: { id: string; invoice_number: string; status: string; currency: string; total_amount: number }[];
  credit_notes_total?: number;
  net_invoiced_amount?: number;
};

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
  const [loading, setLoading] = useState(true);
  const [selectedPO, setSelectedPO] = useState<PurchaseOrder | null>(null);
  const [threeWayMatch, setThreeWayMatch] = useState<MatchResult | null>(null);
  const [checkingMatch, setCheckingMatch] = useState(false);
  const [recordingInvoice, setRecordingInvoice] = useState(false);
  const matchRequest = useRef(0);
  const role = useAuthStore((state) => state.user?.role);
  const canRecordInvoice = ['owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager'].includes(role || '');
  const canMatch = canRecordInvoice || role === 'finance_viewer';
  const [confirmCancelPONumber, setConfirmCancelPONumber] = useState<string | null>(null);
  const [rejectPOId, setRejectPOId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  const fetchOrders = async () => {
    try {
      const data = await apiGet<PurchaseOrder[]>('/private/procurement/purchase-orders');
      setOrders(data);
    } catch {
      toast.error('Failed to load purchase orders');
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
    const request = ++matchRequest.current;
    setCheckingMatch(true);
    try {
      const result = await apiGet<MatchResult>(`/private/procurement/purchase-orders/${poId}/three-way-match`);
      if (request === matchRequest.current) setThreeWayMatch(result);
    } catch (error) {
      if (request === matchRequest.current) toast.error(apiErrorMessage(error, 'Failed to run 3-way match'));
    } finally {
      if (request === matchRequest.current) setCheckingMatch(false);
    }
  };

  const openOrder = (order: PurchaseOrder | null) => {
    matchRequest.current++;
    setCheckingMatch(false);
    setThreeWayMatch(null);
    setSelectedPO(order);
  };

  const currentStep = (status: string) => {
    if (status === 'draft') return 0;
    const idx = statusSteps.findIndex((step) => step.id === status);
    return idx >= 0 ? idx : 0;
  };

  return (
    <div className="space-y-6">
      <Toaster position="top-right" />
      {canRecordInvoice && <PoAutomationPanel />}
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
          <h2 className="text-2xl font-bold text-text">Purchase Orders</h2>
          <p className="mt-1 text-sm text-text-muted">Track supplier acknowledgement, fulfilment, delivery and 3-way match readiness.</p>
        </div>
        <Button
          variant="outline"
          disabled={!orders.length}
          leftIcon={<Download className="h-4 w-4" />}
          onClick={async () => {
            try {
              const res = await downloadServerCsv('/private/procurement/purchase-orders/export', 'purchase-orders.csv');
              toast.success(`Exported ${res.count} purchase order(s)`);
            } catch (err) {
              toast.error(apiErrorMessage(err, 'Export failed'));
            }
          }}
        >
          Export CSV
        </Button>
      </div>

      {loading ? (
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
                      onClick={() => openOrder(po)}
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

      <Modal isOpen={!!selectedPO && !recordingInvoice} onClose={() => openOrder(null)} title={`Order ${selectedPO?.po_number || ''}`} size="lg">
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
              {selectedPO.viewer !== 'supplier' && canMatch && (
                <Button variant="outline" disabled={checkingMatch} onClick={() => void runThreeWayMatch(selectedPO.id)}
                  leftIcon={<FileText className="h-4 w-4" />}>{checkingMatch ? 'Checking…' : 'Run 3-way match'}</Button>
              )}
              {selectedPO.viewer !== 'supplier' && canRecordInvoice && Boolean(selectedPO.order_items?.length) &&
                !['cancelled', 'rejected', 'draft'].includes(selectedPO.status) && (
                  <Button variant="outline" onClick={() => setRecordingInvoice(true)}>Record supplier invoice</Button>
                )}
            </div>

            {threeWayMatch && (
              <div role="status" className={`rounded-md border p-3 text-xs ${threeWayMatch.matched ? 'border-success-200 bg-success-50 text-success-700' : 'border-warning-200 bg-warning-50 text-warning-700'}`}>
                <p className="flex items-center gap-2 font-bold">
                  <Truck className="h-4 w-4" />
                  {threeWayMatch.matched ? 'Order, receipts and invoices match' : threeWayMatch.status === 'pending' ? 'Waiting for evidence' : 'Discrepancies found'}
                </p>
                {(threeWayMatch.discrepancies || []).length > 0 && (
                  <ul className="mt-2 space-y-1">
                    {threeWayMatch.discrepancies.map((item, index) => (
                      <li key={item.type + '-' + index}>{item.message}</li>
                    ))}
                  </ul>
                )}
                {threeWayMatch.discrepancy_count > threeWayMatch.discrepancies.length && (
                  <p className="mt-2">Showing {threeWayMatch.discrepancies.length} of {threeWayMatch.discrepancy_count} findings.</p>
                )}
                {!!threeWayMatch.lines.length && (
                  <div className="mt-3 overflow-x-auto">
                    <table className="w-full text-left">
                      <thead><tr>
                        <th scope="col" className="pr-3">Order line</th>
                        <th scope="col" className="px-2 text-right">Ordered</th>
                        <th scope="col" className="px-2 text-right">Gross Acc.</th>
                        <th scope="col" className="px-2 text-right">Returned</th>
                        <th scope="col" className="px-2 text-right">Net Acc.</th>
                        <th scope="col" className="px-2 text-right">Rejected</th>
                        <th scope="col" className="pl-2 text-right">Billed</th>
                      </tr></thead>
                      <tbody>{threeWayMatch.lines.map((line) => (
                        <tr key={line.order_item_id} className="border-t border-current/10">
                          <th scope="row" className="py-1 pr-3 font-medium">{line.component_name}</th>
                          <td className="px-2 text-right">{line.ordered}</td>
                          <td className="px-2 text-right">{line.gross_accepted ?? line.accepted}</td>
                          <td className="px-2 text-right">{line.returned ?? 0}</td>
                          <td className="px-2 text-right font-semibold">{line.accepted}</td>
                          <td className="px-2 text-right">{line.rejected}</td>
                          <td className="pl-2 text-right">{line.invoiced}</td>
                        </tr>
                      ))}</tbody>
                    </table>
                  </div>
                )}
                {!!threeWayMatch.invoices.length && (
                  <div className="mt-3">
                    <Link href="/workspace/payments" className="font-semibold underline">Open invoices in Payments</Link>
                    <ul className="mt-1 space-y-1">{threeWayMatch.invoices.map((invoice) => (
                      <li key={invoice.id}>{invoice.invoice_number} · {formatMoney(invoice.total_amount, invoice.currency)} · {invoice.status}</li>
                    ))}</ul>
                    {!!threeWayMatch.credit_notes?.length && (
                      <div className="mt-2 border-t border-current/10 pt-2">
                        <p className="font-semibold">Credit notes applied: {formatMoney(threeWayMatch.credit_notes_total, selectedPO.currency)} · Net billed: {formatMoney(threeWayMatch.net_invoiced_amount, selectedPO.currency)}</p>
                        <ul className="mt-1 space-y-0.5">{threeWayMatch.credit_notes.map((cn) => (
                          <li key={cn.id}>{cn.invoice_number} · {formatMoney(cn.total_amount, cn.currency)} · {cn.status}</li>
                        ))}</ul>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </Modal>

      {recordingInvoice && selectedPO && (
        <PurchaseInvoiceForm order={selectedPO} onClose={() => setRecordingInvoice(false)}
          onSaved={() => { setRecordingInvoice(false); void runThreeWayMatch(selectedPO.id); }} />
      )}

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
    </div>
  );
}
