'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Package,
  RefreshCw,
  ShoppingBag,
  Truck,
} from 'lucide-react';
import { apiErrorMessage, apiGet, apiPatch, apiPost } from '@/lib/api';
import { openRazorpayCheckout } from '@/lib/razorpay';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Toaster, toast } from 'sonner';
import { useAccountKind } from '@/components/account-kind-provider';
import { formatProductPrice } from '@/lib/utils';

interface MarketplaceOrder {
  id: string;
  order_number: string;
  buyer_org_id: string;
  buyer_name: string;
  seller_org_id: string;
  seller_name: string;
  product_name: string;
  product_sku?: string | null;
  quantity: number;
  unit_price: number;
  total_amount: number;
  currency: string;
  status: string;
  payment_method: 'online' | 'cod';
  payment_status: string;
  shipping_address?: { city?: string; country?: string } | null;
  created_at: string;
  seller_note?: string | null;
}

const STATUS_LABELS: Record<string, string> = {
  pending_payment: 'Awaiting payment',
  confirmed: 'Confirmed',
  processing: 'Processing',
  shipped: 'Shipped',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
  refunded: 'Refunded',
};

const statusTone = (status: string) => {
  if (status === 'delivered') return 'border-emerald-200 bg-emerald-50 text-emerald-700';
  if (status === 'cancelled' || status === 'refunded') {
    return 'border-rose-200 bg-rose-50 text-rose-700';
  }
  if (status === 'shipped') return 'border-blue-200 bg-blue-50 text-blue-700';
  if (status === 'processing') return 'border-amber-200 bg-amber-50 text-amber-700';
  if (status === 'pending_payment') {
    return 'border-slate-300 bg-slate-50 text-slate-700';
  }
  return 'border-slate-200 bg-white text-slate-700';
};

const PAGE_SIZE = 20;

export default function PurchasesPage() {
  const { isPersonal } = useAccountKind();
  const [tab, setTab] = useState<'buyer' | 'seller'>('buyer');
  const [orders, setOrders] = useState<MarketplaceOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [highlightId, setHighlightId] = useState('');

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const id = params.get('order');
    if (id) setHighlightId(id);
    if (params.get('tab') === 'seller') setTab('seller');
  }, []);

  useEffect(() => {
    if (isPersonal && tab === 'seller') setTab('buyer');
  }, [isPersonal, tab]);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await apiGet<{
        items: MarketplaceOrder[];
        totalPages: number;
      }>('/private/marketplace/orders', {
        role: tab,
        page,
        limit: PAGE_SIZE,
      });
      setOrders(data.items || []);
      setTotalPages(Math.max(1, data.totalPages || 1));
    } catch (error) {
      const message = apiErrorMessage(
        error,
        'Could not load your purchases',
      );
      setLoadError(message);
      setOrders([]);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  }, [tab, page]);

  useEffect(() => {
    void load();
  }, [load]);

  const payNow = async (order: MarketplaceOrder) => {
    setBusyId(order.id);
    try {
      const payment = await apiPost<{
        key_id: string;
        order_id: string;
        amount: number;
        currency: string;
        name: string;
        description: string;
        prefill?: Record<string, string>;
      }>(`/private/marketplace/orders/${order.id}/pay`);
      await openRazorpayCheckout(payment, async (response) => {
        await apiPost(
          `/private/marketplace/orders/${order.id}/verify`,
          response,
        );
      });
      toast.success('Payment received');
      await load();
    } catch (error) {
      toast.error(
        apiErrorMessage(error, 'Payment could not be completed'),
      );
    } finally {
      setBusyId(null);
    }
  };

  const cancelOrder = async (order: MarketplaceOrder) => {
    setBusyId(order.id);
    try {
      await apiPost(`/private/marketplace/orders/${order.id}/cancel`);
      toast.success('Order cancelled');
      await load();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Could not cancel the order'));
    } finally {
      setBusyId(null);
    }
  };

  const updateStatus = async (order: MarketplaceOrder, status: string) => {
    setBusyId(order.id);
    try {
      await apiPatch(`/private/marketplace/orders/${order.id}/status`, {
        status,
      });
      toast.success(`Order marked ${status}`);
      await load();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Could not update the order'));
    } finally {
      setBusyId(null);
    }
  };

  const tabs = useMemo(
    () =>
      isPersonal
        ? [{ id: 'buyer' as const, label: 'My purchases' }]
        : [
            { id: 'buyer' as const, label: 'My purchases' },
            { id: 'seller' as const, label: 'Orders received' },
          ],
    [isPersonal],
  );

  return (
    <div className="w-full space-y-3">
      <Toaster position="top-right" />

      <div className="flex flex-col gap-3 border-b border-slate-200/80 pb-3 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-base font-bold tracking-tight text-text">
            One-time purchases
          </h1>
          <p className="mt-0.5 max-w-2xl text-[11px] leading-relaxed text-slate-500">
            Buy a listed product directly without a quote or connection. Every
            order keeps the product, price, buyer and seller snapshot.
          </p>
        </div>
        <Button
          size="sm"
          variant="outline"
          className="h-8 !rounded-none text-[11px]"
          onClick={() => void load()}
          leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
        >
          Refresh
        </Button>
      </div>

      <div className="flex items-center gap-1 border-b border-slate-200">
        {tabs.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => {
              setTab(item.id);
              setPage(1);
            }}
            className={`border-b-2 px-3 py-2 text-[11px] font-bold uppercase tracking-wider transition-colors ${
              tab === item.id
                ? 'border-slate-900 text-slate-900'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="space-y-2">
          {[1, 2, 3].map((key) => (
            <Skeleton key={key} variant="card" />
          ))}
        </div>
      ) : loadError ? (
        <div className="border border-slate-200 bg-white p-8 text-center">
          <AlertTriangle className="mx-auto h-5 w-5 text-slate-400" />
          <p className="mt-2 text-xs font-semibold text-slate-800">
            Purchases unavailable
          </p>
          <p className="mx-auto mt-1 max-w-sm text-[11px] leading-relaxed text-slate-500">
            {loadError}
          </p>
          <Button
            variant="outline"
            size="sm"
            className="mt-3 !rounded-none text-[11px]"
            onClick={() => void load()}
            leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
          >
            Retry
          </Button>
        </div>
      ) : orders.length === 0 ? (
        <div className="border border-dashed border-slate-200 bg-white/75 p-10 text-center">
          <ShoppingBag className="mx-auto h-5 w-5 text-slate-300" />
          <p className="mt-2 text-xs font-semibold text-slate-700">
            {tab === 'buyer' ? 'No purchases yet' : 'No orders received yet'}
          </p>
          <p className="mx-auto mt-1 max-w-sm text-[11px] leading-relaxed text-slate-500">
            {tab === 'buyer'
              ? 'Use Buy Now on any listed product to place a one-time order.'
              : 'Orders for your listed products will appear here.'}
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {orders.map((order) => {
            const isBusy = busyId === order.id;
            const counterparty =
              tab === 'buyer' ? order.seller_name : order.buyer_name;
            return (
              <div
                key={order.id}
                className={`border bg-white p-3 ${
                  highlightId === order.id
                    ? 'border-slate-900'
                    : 'border-slate-200'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        {order.order_number}
                      </span>
                      <span
                        className={`border px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider ${statusTone(order.status)}`}
                      >
                        {STATUS_LABELS[order.status] || order.status}
                      </span>
                      <span className="border border-slate-200 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-slate-500">
                        {order.payment_method === 'cod'
                          ? 'Pay on delivery'
                          : order.payment_status === 'paid'
                            ? 'Paid online'
                            : 'Online'}
                      </span>
                    </div>
                    <h2 className="mt-1 truncate text-sm font-semibold text-slate-900">
                      {order.product_name}
                    </h2>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      {tab === 'buyer' ? 'Seller' : 'Buyer'}: {counterparty}
                      {order.product_sku ? ` · ${order.product_sku}` : ''}
                      {order.shipping_address?.city
                        ? ` · ${order.shipping_address.city}`
                        : ''}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-bold text-slate-900">
                      {formatProductPrice(
                        order.total_amount,
                        order.currency,
                      )}
                    </p>
                    <p className="text-[10px] text-slate-500">
                      {order.quantity} ×{' '}
                      {formatProductPrice(order.unit_price, order.currency)}
                    </p>
                    <p className="mt-0.5 text-[10px] text-slate-400">
                      {new Date(order.created_at).toLocaleDateString()}
                    </p>
                  </div>
                </div>

                <div className="mt-2 flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-2">
                  {tab === 'buyer' &&
                    order.status === 'pending_payment' && (
                      <>
                        <Button
                          size="sm"
                          className="!rounded-none text-[10px]"
                          onClick={() => void payNow(order)}
                          isLoading={isBusy}
                        >
                          Pay now
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          className="!rounded-none text-[10px]"
                          onClick={() => void cancelOrder(order)}
                          disabled={isBusy}
                        >
                          Cancel
                        </Button>
                      </>
                    )}
                  {tab === 'buyer' &&
                    order.status === 'confirmed' &&
                    order.payment_status !== 'paid' && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="!rounded-none text-[10px]"
                        onClick={() => void cancelOrder(order)}
                        disabled={isBusy}
                      >
                        Cancel
                      </Button>
                    )}
                  {tab === 'seller' && order.status === 'confirmed' && (
                    <>
                      <Button
                        size="sm"
                        className="!rounded-none text-[10px]"
                        onClick={() => void updateStatus(order, 'processing')}
                        isLoading={isBusy}
                        leftIcon={<Package className="h-3 w-3" />}
                      >
                        Start processing
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="!rounded-none text-[10px]"
                        onClick={() => void updateStatus(order, 'cancelled')}
                        disabled={isBusy}
                      >
                        Cancel
                      </Button>
                    </>
                  )}
                  {tab === 'seller' && order.status === 'processing' && (
                    <Button
                      size="sm"
                      className="!rounded-none text-[10px]"
                      onClick={() => void updateStatus(order, 'shipped')}
                      isLoading={isBusy}
                      leftIcon={<Truck className="h-3 w-3" />}
                    >
                      Mark shipped
                    </Button>
                  )}
                  {tab === 'seller' && order.status === 'shipped' && (
                    <Button
                      size="sm"
                      className="!rounded-none text-[10px]"
                      onClick={() => void updateStatus(order, 'delivered')}
                      isLoading={isBusy}
                    >
                      Mark delivered
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {totalPages > 1 && (
        <div className="flex items-center justify-end gap-2 text-[11px] text-slate-500">
          <Button
            size="sm"
            variant="outline"
            className="!rounded-none text-[10px]"
            disabled={page <= 1 || loading}
            onClick={() => setPage((current) => Math.max(1, current - 1))}
          >
            Previous
          </Button>
          <span>
            Page {page} of {totalPages}
          </span>
          <Button
            size="sm"
            variant="outline"
            className="!rounded-none text-[10px]"
            disabled={page >= totalPages || loading}
            onClick={() => setPage((current) => current + 1)}
          >
            Next
          </Button>
        </div>
      )}
    </div>
  );
}
