'use client';

import React, { useEffect, useState } from 'react';
import { ShoppingCart, XCircle, Eye, FileText, Truck } from 'lucide-react';
import { apiGet, apiPost } from '@/lib/api';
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
  const [threeWayMatch, setThreeWayMatch] = useState<any>(null);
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
    try {
      const result = await apiGet<any>(`/private/procurement/purchase-orders/${poId}/three-way-match`);
      setThreeWayMatch(result);
      toast.success(result.matched ? '3-way match passed' : '3-way match found discrepancies');
    } catch {
      toast.error('Failed to run 3-way match');
    }
  };

  const currentStep = (status: string) => {
    if (status === 'draft') return 0;
    const idx = statusSteps.findIndex((step) => step.id === status);
    return idx >= 0 ? idx : 0;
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
          <h2 className="text-2xl font-bold text-text">Purchase Orders</h2>
          <p className="mt-1 text-sm text-text-muted">Track supplier acknowledgement, fulfilment, delivery and 3-way match readiness.</p>
        </div>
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
                <Button variant="outline" onClick={() => runThreeWayMatch(selectedPO.id)} leftIcon={<FileText className="h-4 w-4" />}>Run 3-way Match</Button>
              )}
            </div>

            {threeWayMatch && (
              <div className={`rounded-md border p-3 text-xs ${threeWayMatch.matched ? 'border-success-200 bg-success-50 text-success-700' : 'border-warning-200 bg-warning-50 text-warning-700'}`}>
                <p className="flex items-center gap-2 font-bold">
                  <Truck className="h-4 w-4" />
                  {threeWayMatch.matched ? 'Matched' : 'Discrepancies found'}
                </p>
                {(threeWayMatch.discrepancies || []).length > 0 && (
                  <ul className="mt-2 space-y-1">
                    {threeWayMatch.discrepancies.map((item: any, index: number) => (
                      <li key={index}>{item.type}: ordered {item.ordered}, received {item.received}, variance {item.variance}</li>
                    ))}
                  </ul>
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
    </div>
  );
}
