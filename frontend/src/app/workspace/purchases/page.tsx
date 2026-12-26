'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  MapPin,
  Package,
  RefreshCw,
  RotateCcw,
  Scale,
  Send,
  ShoppingBag,
  Truck,
  X,
} from 'lucide-react';
import { apiErrorMessage, apiGet, apiPatch, apiPost } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Skeleton } from '@/components/ui/skeleton';
import { ConfirmationDialog } from '@/components/ui/confirmation-dialog';
import { Toaster, toast } from 'sonner';
import { useAccountKind } from '@/components/account-kind-provider';
import { formatProductPrice } from '@/lib/utils';

interface MarketplaceOrder {
  id: string;
  order_number: string;
  buyer_org_id: string;
  buyer_name: string;
  buyer_email?: string | null;
  buyer_phone?: string | null;
  seller_org_id: string;
  seller_name: string;
  product_name: string;
  product_sku?: string | null;
  variant_name?: string | null;
  variant_id?: string | null;
  quantity: number;
  unit_price: number;
  subtotal?: number;
  shipping_amount?: number;
  total_amount: number;
  currency: string;
  status: string;
  shipping_mode?: 'self' | 'third_party';
  payment_method: 'online' | 'cod';
  payment_status: string;
  payment_provider?: string | null;
  seller_payment?: {
    upi_id?: string | null;
    link?: string | null;
    notes?: string | null;
  } | null;
  shipping_address?: {
    name?: string;
    phone?: string;
    address_line_1?: string;
    address_line_2?: string;
    city?: string;
    state?: string;
    country?: string;
    pin_code?: string;
  } | null;
  shipping_provider_name?: string | null;
  shipping_tracking_number?: string | null;
  notes?: string | null;
  created_at: string;
  seller_note?: string | null;
}

interface ShippingPlace {
  name?: string;
  phone?: string;
  address_line_1?: string;
  city?: string;
  state?: string;
  country?: string;
  pin_code?: string;
}

interface VariantReturnHistory {
  eligible: boolean;
  returned: number;
  remaining: number;
  items: { id: string; quantity: number; reason: string; created_at: string }[];
  pages: number;
}

interface PendingVariantReturn {
  request_id: string;
  quantity: number;
  reason: string;
}

interface ShippingRequest {
  id: string;
  order_id: string;
  seller_org_id: string;
  provider_org_id?: string | null;
  provider_name?: string | null;
  pickup_address?: ShippingPlace | null;
  delivery_address?: ShippingPlace | null;
  distance_km?: number | null;
  status: 'requested' | 'quoted' | 'accepted' | 'rejected' | 'cancelled';
  quote_amount?: number | null;
  currency?: string | null;
  eta_days?: number | null;
  tracking_number?: string | null;
  quote_note?: string | null;
  seller_note?: string | null;
  order?: {
    id: string;
    order_number: string;
    product_name: string;
    quantity: number;
    currency: string;
    subtotal: number;
    shipping_amount: number;
    total_amount: number;
    status: string;
    payment_method: string;
    payment_status: string;
    buyer_name: string;
    seller_name: string;
    shipping_address?: ShippingPlace | null;
  } | null;
}

interface ShippingPartner {
  org_id: string;
  name: string;
  city?: string | null;
  country?: string | null;
}

const STATUS_LABELS: Record<string, string> = {
  awaiting_shipping_quote: 'Shipping quote pending',
  pending_payment: 'Awaiting payment',
  confirmed: 'Confirmed',
  processing: 'Processing',
  shipped: 'Shipped',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
  refunded: 'Refunded',
};

const statusTone = (status: string) => {
  if (status === 'delivered' || status === 'accepted') {
    return 'border-emerald-200 bg-emerald-50 text-emerald-700';
  }
  if (status === 'cancelled' || status === 'refunded' || status === 'rejected') {
    return 'border-rose-200 bg-rose-50 text-rose-700';
  }
  if (status === 'shipped') return 'border-blue-200 bg-blue-50 text-blue-700';
  if (status === 'processing') return 'border-amber-200 bg-amber-50 text-amber-700';
  if (status === 'pending_payment' || status === 'awaiting_shipping_quote') {
    return 'border-slate-300 bg-slate-50 text-slate-700';
  }
  return 'border-slate-200 bg-white text-slate-700';
};

const SHIPPING_STATUS_LABELS: Record<string, string> = {
  requested: 'Quote requested',
  quoted: 'Quote received',
  accepted: 'Accepted',
  rejected: 'Declined',
  cancelled: 'Cancelled',
};

const placeLine = (place?: {
  city?: string;
  state?: string;
  country?: string;
} | null) =>
  place ? [place.city, place.state, place.country].filter(Boolean).join(', ') : '';

const PAGE_SIZE = 20;

export default function PurchasesPage() {
  const { isPersonal } = useAccountKind();
  const [tab, setTab] = useState<'buyer' | 'seller' | 'shipping'>('buyer');
  const [orders, setOrders] = useState<MarketplaceOrder[]>([]);
  const [sentRequests, setSentRequests] = useState<ShippingRequest[]>([]);
  const [incomingRequests, setIncomingRequests] = useState<ShippingRequest[]>([]);
  const [partners, setPartners] = useState<ShippingPartner[]>([]);
  const [requestOrder, setRequestOrder] = useState<MarketplaceOrder | null>(null);
  const [partnerId, setPartnerId] = useState('');
  const [distanceKm, setDistanceKm] = useState('');
  const [requestNote, setRequestNote] = useState('');
  const [partnersLoading, setPartnersLoading] = useState(false);
  const [quoteRequest, setQuoteRequest] = useState<ShippingRequest | null>(null);
  const [quoteAmount, setQuoteAmount] = useState('');
  const [quoteEta, setQuoteEta] = useState('');
  const [quoteDistance, setQuoteDistance] = useState('');
  const [quoteNote, setQuoteNote] = useState('');
  const [quoteTracking, setQuoteTracking] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [highlightId, setHighlightId] = useState('');
  const [highlightRequest, setHighlightRequest] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [refundTarget, setRefundTarget] = useState<MarketplaceOrder | null>(
    null,
  );
  const [refunding, setRefunding] = useState(false);
  const [returnTarget, setReturnTarget] = useState<MarketplaceOrder | null>(null);
  const [returnHistory, setReturnHistory] = useState<VariantReturnHistory | null>(null);
  const [returnPage, setReturnPage] = useState(1);
  const [returnQuantity, setReturnQuantity] = useState('1');
  const [returnReason, setReturnReason] = useState('');
  const [pendingReturn, setPendingReturn] = useState<PendingVariantReturn | null>(null);
  const [returnBusy, setReturnBusy] = useState(false);
  const returnLoadSeq = useRef(0);

  const loadReturnHistory = async (order: MarketplaceOrder, page = 1) => {
    const seq = ++returnLoadSeq.current;
    try {
      const data = await apiGet<VariantReturnHistory>(
        `/private/marketplace/orders/${order.id}/variant-returns`, { page },
      );
      if (seq !== returnLoadSeq.current) return;
      setReturnHistory(data);
      setReturnPage(page);
    } catch (error) {
      if (seq === returnLoadSeq.current)
        toast.error(apiErrorMessage(error, 'Could not load return receipts'));
    }
  };

  const openReturns = (order: MarketplaceOrder) => {
    setReturnTarget(order);
    setReturnHistory(null);
    setReturnPage(1);
    setReturnQuantity('1');
    setReturnReason('');
    const saved = sessionStorage.getItem(`variant-return-${order.id}`);
    let pending: PendingVariantReturn | null = null;
    try { pending = saved ? JSON.parse(saved) : null; } catch { /* Ignore invalid local data. */ }
    setPendingReturn(pending);
    if (pending) {
      setReturnQuantity(String(pending.quantity));
      setReturnReason(pending.reason);
    }
    void loadReturnHistory(order);
  };

  const receiveReturn = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!returnTarget || returnBusy) return;
    const quantity = Number(returnQuantity);
    if (!pendingReturn && (!Number.isSafeInteger(quantity) || quantity < 1 ||
        !returnHistory || quantity > returnHistory.remaining || !returnReason.trim())) {
      toast.error('Enter an available quantity and a reason');
      return;
    }
    const request = pendingReturn || {
      request_id: crypto.randomUUID(), quantity, reason: returnReason.trim(),
    };
    const key = `variant-return-${returnTarget.id}`;
    sessionStorage.setItem(key, JSON.stringify(request));
    setPendingReturn(request);
    setReturnBusy(true);
    try {
      await apiPost(`/private/marketplace/orders/${returnTarget.id}/variant-returns`, request);
      sessionStorage.removeItem(key);
      setPendingReturn(null);
      setReturnTarget(null);
      toast.success('Physical return recorded and stock updated');
      await load();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Return outcome unknown. Retry the same receipt.'));
      await loadReturnHistory(returnTarget);
    } finally { setReturnBusy(false); }
  };

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const id = params.get('order');
    if (id) setHighlightId(id);
    const requestId = params.get('request');
    if (requestId) setHighlightRequest(requestId);
    const requestedTab = params.get('tab');
    if (requestedTab === 'seller') setTab('seller');
    else if (requestedTab === 'shipping') setTab('shipping');
  }, []);

  useEffect(() => {
    if (isPersonal && tab !== 'buyer') setTab('buyer');
  }, [isPersonal, tab]);

  const loadShipping = useCallback(async (isStale?: () => boolean) => {
    const [sent, incoming] = await Promise.all([
      apiGet<{ items: ShippingRequest[] }>(
        '/private/marketplace/shipping-requests',
        { role: 'requester' },
      ),
      apiGet<{ items: ShippingRequest[] }>(
        '/private/marketplace/shipping-requests',
        { role: 'provider' },
      ),
    ]);
    if (isStale?.()) return;
    setSentRequests(sent.items || []);
    setIncomingRequests(incoming.items || []);
  }, []);

  // Request-sequence guard: fast buyer↔seller↔shipping or page switches must
  // never let an earlier slow response render another tab's orders.
  const loadSeqRef = useRef(0);
  const load = useCallback(async () => {
    const seq = ++loadSeqRef.current;
    setLoading(true);
    setLoadError(null);
    try {
      if (tab === 'shipping') {
        await loadShipping(() => seq !== loadSeqRef.current);
        if (seq !== loadSeqRef.current) return;
        setOrders([]);
      } else {
        const data = await apiGet<{
          items: MarketplaceOrder[];
          totalPages: number;
        }>('/private/marketplace/orders', {
          role: tab,
          page,
          limit: PAGE_SIZE,
        });
        if (seq !== loadSeqRef.current) return;
        setOrders(data.items || []);
        setTotalPages(Math.max(1, data.totalPages || 1));
      }
    } catch (error) {
      if (seq !== loadSeqRef.current) return;
      const message = apiErrorMessage(
        error,
        tab === 'shipping'
          ? 'Could not load the shipping desk'
          : 'Could not load your purchases',
      );
      setLoadError(message);
      setOrders([]);
      setSentRequests([]);
      setIncomingRequests([]);
      toast.error(message);
    } finally {
      if (seq === loadSeqRef.current) setLoading(false);
    }
  }, [tab, page, loadShipping]);

  useEffect(() => {
    void load();
  }, [load]);

  const markPaymentReceived = async (order: MarketplaceOrder) => {
    setBusyId(order.id);
    try {
      await apiPost(`/private/marketplace/orders/${order.id}/mark-paid`);
      toast.success('Payment confirmed');
      await load();
    } catch (error) {
      toast.error(
        apiErrorMessage(error, 'Could not confirm the payment'),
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

  const refundOrder = async (order: MarketplaceOrder) => {
    setRefunding(true);
    try {
      await apiPost(`/private/marketplace/orders/${order.id}/refund`, {});
      toast.success('Order refunded');
      setRefundTarget(null);
      await load();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Could not refund the order'));
    } finally {
      setRefunding(false);
    }
  };

  const openShippingRequest = async (order: MarketplaceOrder) => {
    setRequestOrder(order);
    setPartnerId('');
    setDistanceKm('');
    setRequestNote('');
    setPartnersLoading(true);
    try {
      const data = await apiGet<ShippingPartner[]>(
        '/private/marketplace/shipping-partners',
      );
      setPartners(Array.isArray(data) ? data : []);
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Could not load logistics partners'));
      setPartners([]);
    } finally {
      setPartnersLoading(false);
    }
  };

  const submitShippingRequest = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!requestOrder) return;
    if (!partnerId) {
      toast.error('Choose a logistics partner');
      return;
    }
    setBusyId(requestOrder.id);
    try {
      await apiPost(
        `/private/marketplace/orders/${requestOrder.id}/shipping-requests`,
        {
          provider_org_id: partnerId,
          distance_km: distanceKm ? Number(distanceKm) : undefined,
          note: requestNote || undefined,
        },
      );
      toast.success('Shipping request sent to the logistics partner');
      setRequestOrder(null);
      setTab('shipping');
      setPage(1);
      await loadShipping();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Could not send the shipping request'));
    } finally {
      setBusyId(null);
    }
  };

  const openQuote = (request: ShippingRequest) => {
    setQuoteRequest(request);
    setQuoteAmount(
      request.quote_amount != null ? String(request.quote_amount) : '',
    );
    setQuoteEta(request.eta_days != null ? String(request.eta_days) : '');
    setQuoteDistance(
      request.distance_km != null ? String(request.distance_km) : '',
    );
    setQuoteNote(request.quote_note || '');
    setQuoteTracking(request.tracking_number || '');
  };

  const submitQuote = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!quoteRequest) return;
    const amount = Number(quoteAmount);
    if (!(amount > 0)) {
      toast.error('Enter a shipping charge greater than zero');
      return;
    }
    setBusyId(quoteRequest.id);
    try {
      await apiPatch(
        `/private/marketplace/shipping-requests/${quoteRequest.id}/quote`,
        {
          quote_amount: amount,
          eta_days: quoteEta ? Number(quoteEta) : undefined,
          distance_km: quoteDistance ? Number(quoteDistance) : undefined,
          note: quoteNote || undefined,
          tracking_number: quoteTracking || undefined,
        },
      );
      toast.success('Shipping quote sent to the seller');
      setQuoteRequest(null);
      await loadShipping();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Could not send the quote'));
    } finally {
      setBusyId(null);
    }
  };

  const shippingAction = async (
    request: ShippingRequest,
    action: 'accept' | 'reject' | 'cancel' | 'decline',
  ) => {
    setBusyId(request.id);
    try {
      await apiPost(
        `/private/marketplace/shipping-requests/${request.id}/${action}`,
      );
      toast.success(
        action === 'accept'
          ? 'Shipping charge added to the order'
          : action === 'reject'
            ? 'Shipping quote declined'
            : action === 'decline'
              ? 'Pickup declined; the seller has been notified'
              : 'Shipping request cancelled',
      );
      await loadShipping();
    } catch (error) {
      toast.error(
        apiErrorMessage(error, `Could not ${action} the shipping request`),
      );
    } finally {
      setBusyId(null);
    }
  };

  const renderShippingCard = (
    request: ShippingRequest,
    role: 'requester' | 'provider',
  ) => {
    const isBusy = busyId === request.id;
    const order = request.order;
    return (
      <div
        key={request.id}
        className={`border bg-white p-3 ${
          highlightRequest === request.id
            ? 'border-slate-900'
            : 'border-slate-200'
        }`}
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                {order?.order_number || request.order_id.slice(0, 8)}
              </span>
              <span
                className={`border px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider ${statusTone(request.status)}`}
              >
                {SHIPPING_STATUS_LABELS[request.status] || request.status}
              </span>
              <span className="border border-slate-200 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-slate-500">
                {role === 'provider'
                  ? `Seller: ${order?.seller_name || 'Seller'}`
                  : `Partner: ${request.provider_name || 'Not selected'}`}
              </span>
            </div>
            <h2 className="mt-1 truncate text-sm font-semibold text-slate-900">
              {order?.product_name || 'Marketplace order'}
            </h2>
            <p className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3 w-3 text-slate-400" />
                {placeLine(request.pickup_address) || 'Pickup address pending'}
              </span>
              <span>→</span>
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3 w-3 text-slate-400" />
                {placeLine(request.delivery_address) ||
                  placeLine(order?.shipping_address) ||
                  'Delivery address pending'}
              </span>
            </p>
            <p className="mt-0.5 text-[10px] text-slate-400">
              {request.distance_km != null
                ? `${Number(request.distance_km).toFixed(1)} km`
                : 'Distance not set'}
              {request.eta_days != null ? ` · ${request.eta_days} day ETA` : ''}
              {request.quote_note ? ` · ${request.quote_note}` : ''}
              {request.seller_note ? ` · Note: ${request.seller_note}` : ''}
            </p>
          </div>
          <div className="text-right">
            <p className="text-sm font-bold text-slate-900">
              {request.quote_amount != null
                ? formatProductPrice(
                    request.quote_amount,
                    request.currency || order?.currency || 'INR',
                  )
                : 'Quote pending'}
            </p>
            <p className="text-[10px] text-slate-400">Courier charge</p>
          </div>
        </div>

        <div className="mt-2 flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-2">
          {role === 'provider' &&
            (request.status === 'requested' || request.status === 'quoted') && (
              <Button
                size="sm"
                className="!rounded-none text-[10px]"
                onClick={() => openQuote(request)}
                disabled={isBusy}
                leftIcon={<Send className="h-3 w-3" />}
              >
                {request.status === 'quoted' ? 'Update quote' : 'Send quote'}
              </Button>
            )}
          {role === 'provider' &&
            (request.status === 'requested' || request.status === 'quoted') && (
              <Button
                size="sm"
                variant="outline"
                className="!rounded-none text-[10px]"
                onClick={() => void shippingAction(request, 'decline')}
                disabled={isBusy}
                leftIcon={<X className="h-3 w-3" />}
              >
                Decline pickup
              </Button>
            )}
          {role === 'requester' && request.status === 'quoted' && (
            <>
              <Button
                size="sm"
                className="!rounded-none text-[10px]"
                onClick={() => void shippingAction(request, 'accept')}
                isLoading={isBusy}
                leftIcon={<Check className="h-3 w-3" />}
              >
                Accept quote
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="!rounded-none text-[10px]"
                onClick={() => void shippingAction(request, 'reject')}
                disabled={isBusy}
                leftIcon={<X className="h-3 w-3" />}
              >
                Decline
              </Button>
            </>
          )}
          {role === 'requester' &&
            (request.status === 'requested' || request.status === 'quoted') && (
              <Button
                size="sm"
                variant="outline"
                className="!rounded-none text-[10px]"
                onClick={() => void shippingAction(request, 'cancel')}
                disabled={isBusy}
              >
                Withdraw
              </Button>
            )}
        </div>
      </div>
    );
  };

  const tabs = useMemo(() => {
    if (isPersonal) {
      return [{ id: 'buyer' as const, label: 'My purchases' }];
    }
    return [
      { id: 'buyer' as const, label: 'My purchases' },
      { id: 'seller' as const, label: 'Orders received' },
      { id: 'shipping' as const, label: 'Shipping desk' },
    ];
  }, [isPersonal]);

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
      ) : tab === 'shipping' ? (
        <div className="space-y-4">
          <div className="border border-slate-200 bg-slate-50 p-3 text-[11px] leading-relaxed text-slate-600">
            <strong className="text-slate-900">How the shipping desk works.</strong>{' '}
            The seller requests a logistics partner for a third-party order. The
            partner quotes freight for the pickup→delivery distance. Accepting
            the quote adds the charge to the order total; the buyer then pays, or
            the COD total adjusts before delivery.
          </div>

          <section className="space-y-2">
            <h2 className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
              Requests you sent
            </h2>
            {sentRequests.length === 0 ? (
              <p className="border border-dashed border-slate-200 bg-white px-3 py-6 text-center text-[11px] text-slate-500">
                No shipping requests yet. Open a third-party order and choose
                “Request shipping partner”.
              </p>
            ) : (
              sentRequests.map((request) =>
                renderShippingCard(request, 'requester'),
              )
            )}
          </section>

          <section className="space-y-2">
            <h2 className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
              Incoming requests for your company
            </h2>
            {incomingRequests.length === 0 ? (
              <p className="border border-dashed border-slate-200 bg-white px-3 py-6 text-center text-[11px] text-slate-500">
                No companies have asked you to ship an order. Enable “We ship
                orders for other companies” in Business Identity to appear in the
                partner directory.
              </p>
            ) : (
              incomingRequests.map((request) =>
                renderShippingCard(request, 'provider'),
              )
            )}
          </section>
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
            const needsShippingPartner =
              tab === 'seller' &&
              order.shipping_mode === 'third_party' &&
              order.payment_status !== 'paid' &&
              ['awaiting_shipping_quote', 'confirmed', 'processing'].includes(
                order.status,
              );
            // A paid, live order can only be closed by a refund; cancelling
            // would take the buyer's money without returning it.
            const canRefund =
              tab === 'seller' &&
              order.payment_status === 'paid' &&
              !['refunded', 'cancelled'].includes(order.status);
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
                            ? order.payment_provider === 'razorpay'
                              ? 'Paid online'
                              : 'Paid to seller'
                            : 'Payment pending'}
                      </span>
                      <span className="border border-slate-200 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-slate-500">
                        {order.shipping_mode === 'third_party'
                          ? 'Partner shipping'
                          : 'Seller shipping'}
                      </span>
                    </div>
                    <h2 className="mt-1 truncate text-sm font-semibold text-slate-900">
                      {order.product_name}{order.variant_name ? ` · ${order.variant_name}` : ''}
                    </h2>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      {tab === 'buyer' ? 'Seller' : 'Buyer'}: {counterparty}
                      {order.product_sku ? ` · ${order.product_sku}` : ''}
                      {order.shipping_address?.city
                        ? ` · ${order.shipping_address.city}`
                        : ''}
                    </p>
                    <p className="mt-0.5 text-[10px] text-slate-400">
                      Shipping{' '}
                      {Number(order.shipping_amount || 0) > 0
                        ? formatProductPrice(
                            Number(order.shipping_amount),
                            order.currency,
                          )
                        : order.shipping_mode === 'third_party'
                          ? 'quoted by partner'
                          : 'free'}
                      {order.shipping_provider_name
                        ? ` · ${order.shipping_provider_name}`
                        : ''}
                      {order.shipping_tracking_number
                        ? ` · ${order.shipping_tracking_number}`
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

                {tab === 'buyer' &&
                  order.payment_method === 'online' &&
                  order.payment_status !== 'paid' &&
                  order.status === 'pending_payment' && (
                    <div className="mt-2 border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] leading-relaxed text-slate-600">
                      {order.seller_payment?.upi_id ||
                      order.seller_payment?.link ? (
                        <>
                          <p className="font-semibold text-slate-900">
                            Pay {order.seller_name} directly
                          </p>
                          {order.seller_payment.upi_id && (
                            <p className="mt-0.5">
                              UPI ID:{' '}
                              <span className="font-mono font-medium text-slate-900">
                                {order.seller_payment.upi_id}
                              </span>{' '}
                              <button
                                type="button"
                                onClick={() =>
                                  void navigator.clipboard
                                    .writeText(order.seller_payment?.upi_id || '')
                                    .then(() => toast.success('UPI ID copied'))
                                    .catch(() =>
                                      toast.error('Could not copy the UPI ID'),
                                    )
                                }
                                className="font-semibold text-slate-700 underline"
                              >
                                Copy
                              </button>
                            </p>
                          )}
                          {order.seller_payment.link &&
                            /^https?:\/\//i.test(order.seller_payment.link) && (
                            <p className="mt-0.5">
                              <a
                                href={order.seller_payment.link}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="font-semibold text-slate-900 underline"
                              >
                                Open payment link
                              </a>
                            </p>
                          )}
                          {order.seller_payment.notes && (
                            <p className="mt-0.5">{order.seller_payment.notes}</p>
                          )}
                          <p className="mt-1 text-[10px] text-slate-500">
                            The seller confirms receipt and the order moves to
                            processing.
                          </p>
                        </>
                      ) : (
                        <p>
                          No direct payment details were saved for this order.
                          Cancel it and place a new order.
                        </p>
                      )}
                    </div>
                  )}

                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2">
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedId(expandedId === order.id ? null : order.id)
                    }
                    className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-slate-500 transition-colors hover:text-slate-900"
                  >
                    <Truck className="h-3 w-3" />
                    {expandedId === order.id
                      ? 'Hide delivery details'
                      : 'Delivery details'}
                  </button>
                  {expandedId === order.id && (
                    <button
                      type="button"
                      onClick={() => {
                        const address = order.shipping_address;
                        const lines = [
                          address?.name,
                          address?.phone,
                          address?.address_line_1,
                          address?.address_line_2,
                          [address?.city, address?.state, address?.pin_code]
                            .filter(Boolean)
                            .join(', '),
                          address?.country,
                        ].filter(Boolean);
                        void navigator.clipboard
                          .writeText(lines.join('\n'))
                          .then(() => toast.success('Delivery address copied'))
                          .catch(() => toast.error('Could not copy the address'));
                      }}
                      className="text-[10px] font-bold uppercase tracking-wider text-slate-500 transition-colors hover:text-slate-900"
                    >
                      Copy address
                    </button>
                  )}
                </div>

                {expandedId === order.id && (
                  <div className="mt-2 grid gap-3 border border-slate-200 bg-slate-50/60 p-3 text-[11px] leading-relaxed text-slate-600 md:grid-cols-2">
                    <div>
                      <p className="text-[9px] font-bold uppercase tracking-wider text-slate-400">
                        Deliver to
                      </p>
                      <p className="font-semibold text-slate-900">
                        {order.shipping_address?.name || order.buyer_name}
                      </p>
                      {order.shipping_address?.phone && (
                        <p>{order.shipping_address.phone}</p>
                      )}
                      {order.shipping_address?.address_line_1 && (
                        <p>{order.shipping_address.address_line_1}</p>
                      )}
                      {order.shipping_address?.address_line_2 && (
                        <p>{order.shipping_address.address_line_2}</p>
                      )}
                      <p>
                        {[
                          order.shipping_address?.city,
                          order.shipping_address?.state,
                          order.shipping_address?.pin_code,
                        ]
                          .filter(Boolean)
                          .join(', ')}
                      </p>
                      {order.shipping_address?.country && (
                        <p>{order.shipping_address.country}</p>
                      )}
                    </div>
                    <div className="space-y-2">
                      {(order.shipping_provider_name ||
                        order.shipping_tracking_number) && (
                        <div>
                          <p className="text-[9px] font-bold uppercase tracking-wider text-slate-400">
                            Shipping
                          </p>
                          <p>
                            {[order.shipping_provider_name, order.shipping_tracking_number]
                              .filter(Boolean)
                              .join(' · ')}
                          </p>
                        </div>
                      )}
                      {order.notes && (
                        <div>
                          <p className="text-[9px] font-bold uppercase tracking-wider text-slate-400">
                            Buyer notes
                          </p>
                          <p>{order.notes}</p>
                        </div>
                      )}
                      {order.seller_note && (
                        <div>
                          <p className="text-[9px] font-bold uppercase tracking-wider text-slate-400">
                            Seller note
                          </p>
                          <p>{order.seller_note}</p>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                <div className="mt-2 flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-2">
                  {tab === 'buyer' &&
                    order.status === 'awaiting_shipping_quote' && (
                      <span className="text-[10px] text-slate-500">
                        Waiting for the seller to confirm the courier quote.
                      </span>
                    )}
                  {needsShippingPartner && (
                    <Button
                      size="sm"
                      variant="outline"
                      className="!rounded-none text-[10px]"
                      onClick={() => void openShippingRequest(order)}
                      leftIcon={<Truck className="h-3 w-3" />}
                    >
                      Request shipping partner
                    </Button>
                  )}
                  {tab === 'seller' &&
                    ['awaiting_shipping_quote', 'pending_payment'].includes(
                      order.status,
                    ) && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="!rounded-none text-[10px]"
                        onClick={() => void updateStatus(order, 'cancelled')}
                        disabled={isBusy}
                      >
                        Cancel
                      </Button>
                    )}
                  {tab === 'seller' &&
                    order.status === 'pending_payment' &&
                    order.payment_method === 'online' && (
                      <Button
                        size="sm"
                        className="!rounded-none text-[10px]"
                        onClick={() => void markPaymentReceived(order)}
                        isLoading={isBusy}
                        leftIcon={<Check className="h-3 w-3" />}
                      >
                        Mark payment received
                      </Button>
                    )}
                  {tab === 'buyer' &&
                    order.status === 'pending_payment' && (
                      <>
                        <span className="text-[10px] text-slate-500">
                          Pay the seller directly with the details above.
                        </span>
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
                    ['awaiting_shipping_quote', 'confirmed', 'processing'].includes(
                      order.status,
                    ) &&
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
                      {order.payment_status !== 'paid' && (
                        <Button
                          size="sm"
                          variant="outline"
                          className="!rounded-none text-[10px]"
                          onClick={() => void updateStatus(order, 'cancelled')}
                          disabled={isBusy}
                        >
                          Cancel
                        </Button>
                      )}
                    </>
                  )}
                  {tab === 'seller' && order.variant_id &&
                    ['shipped', 'delivered', 'refunded'].includes(order.status) && (
                    <Button size="sm" variant="outline" className="!rounded-none text-[10px]"
                      onClick={() => openReturns(order)} disabled={isBusy}>
                      Physical returns
                    </Button>
                  )}
                  {canRefund && (
                    <Button
                      size="sm"
                      variant="outline"
                      className="!rounded-none text-[10px]"
                      onClick={() => setRefundTarget(order)}
                      disabled={isBusy}
                      leftIcon={<RotateCcw className="h-3 w-3" />}
                    >
                      Refund buyer
                    </Button>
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
                  {['confirmed', 'processing', 'shipped', 'delivered', 'cancelled'].includes(
                    order.status,
                  ) && (
                    <a
                      href={`/workspace/disputes?order=${order.id}`}
                      className="inline-flex h-8 items-center gap-1 border border-slate-200 bg-white px-2 text-[10px] font-semibold text-slate-600 transition-colors hover:border-slate-400 hover:text-slate-900"
                    >
                      <Scale className="h-3 w-3" />
                      Raise dispute
                    </a>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {tab !== 'shipping' && totalPages > 1 && (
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

      <Modal
        isOpen={!!requestOrder}
        onClose={() => setRequestOrder(null)}
        title="Request a shipping partner"
      >
        <form onSubmit={submitShippingRequest} className="space-y-3">
          <p className="text-[11px] leading-relaxed text-slate-500">
            {requestOrder?.product_name} · deliver to{' '}
            {placeLine(requestOrder?.shipping_address) || 'the buyer address'}.
            Pickup defaults to your primary company address.
          </p>
          <div>
            <label className="mb-1 block text-xs font-medium text-text">
              Logistics partner
            </label>
            <select
              value={partnerId}
              onChange={(event) => setPartnerId(event.target.value)}
              className="w-full rounded-md border border-border bg-white px-3 py-2 text-sm text-text outline-none focus:border-primary-500"
              disabled={partnersLoading}
            >
              <option value="">
                {partnersLoading
                  ? 'Loading partners…'
                  : partners.length
                    ? 'Select a shipping company'
                    : 'No logistics partners available'}
              </option>
              {partners.map((partner) => (
                <option key={partner.org_id} value={partner.org_id}>
                  {partner.name}
                  {partner.city ? ` · ${partner.city}` : ''}
                </option>
              ))}
            </select>
            {!partnersLoading && partners.length === 0 && (
              <p className="mt-1 text-[10px] text-slate-500">
                Ask the shipping company to enable “We ship orders for other
                companies” in their Business Identity, then refresh.
              </p>
            )}
          </div>
          <Input
            label="Approximate distance (km)"
            type="number"
            min={0}
            value={distanceKm}
            onChange={(event) => setDistanceKm(event.target.value)}
            placeholder="e.g. 740"
          />
          <Textarea
            label="Pickup instructions"
            value={requestNote}
            onChange={(event) => setRequestNote(event.target.value)}
            placeholder="Ready for pickup, packaging, contact person…"
            maxLength={1000}
          />
          <div className="flex justify-end gap-3">
            <Button
              type="button"
              variant="outline"
              onClick={() => setRequestOrder(null)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              isLoading={!!busyId}
              disabled={!partnerId}
              leftIcon={<Send className="h-4 w-4" />}
            >
              Send request
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={!!quoteRequest}
        onClose={() => setQuoteRequest(null)}
        title="Quote this shipment"
      >
        <form onSubmit={submitQuote} className="space-y-3">
          <p className="text-[11px] leading-relaxed text-slate-500">
            {quoteRequest?.order?.product_name} ·{' '}
            {placeLine(quoteRequest?.pickup_address) || 'Pickup'} →{' '}
            {placeLine(quoteRequest?.delivery_address) || 'Delivery'}
          </p>
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Freight charge"
              type="number"
              min={0}
              step="0.01"
              required
              value={quoteAmount}
              onChange={(event) => setQuoteAmount(event.target.value)}
              placeholder="18500"
            />
            <Input
              label="Distance (km)"
              type="number"
              min={0}
              value={quoteDistance}
              onChange={(event) => setQuoteDistance(event.target.value)}
              placeholder="740"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="ETA (days)"
              type="number"
              min={0}
              value={quoteEta}
              onChange={(event) => setQuoteEta(event.target.value)}
              placeholder="4"
            />
            <Input
              label="Tracking number (optional)"
              value={quoteTracking}
              onChange={(event) => setQuoteTracking(event.target.value)}
              placeholder="LR / docket number"
            />
          </div>
          <Textarea
            label="Quote terms"
            value={quoteNote}
            onChange={(event) => setQuoteNote(event.target.value)}
            placeholder="Includes loading, insurance, GST…"
            maxLength={1000}
          />
          <div className="flex justify-end gap-3">
            <Button
              type="button"
              variant="outline"
              onClick={() => setQuoteRequest(null)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              isLoading={!!busyId}
              leftIcon={<Send className="h-4 w-4" />}
            >
              Send quote
            </Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={!!returnTarget} title="Physical variant returns"
        onClose={() => {
          if (returnBusy) return;
          ++returnLoadSeq.current;
          setReturnTarget(null);
        }}>
        <div className="space-y-3">
          <p className="text-sm text-slate-600">
            {returnTarget?.product_name} · {returnTarget?.order_number}
          </p>
          <p className="text-xs text-slate-500">
            Record only units physically received and approved for resale. This updates
            variant stock and does not issue a refund.
          </p>
          {!returnHistory && <p className="text-sm">Loading receipts…</p>}
          {returnHistory && <>
            <p className="text-sm">{returnHistory.returned} received · {returnHistory.remaining} outstanding</p>
            {!returnHistory.eligible && <p className="text-xs text-amber-700">
              This order has no eligible tracked reservation. Review stock history before adjusting stock.
            </p>}
            <ul className="space-y-1 text-xs text-slate-600">
              {returnHistory.items.map(item => <li key={item.id}>
                {new Date(item.created_at).toLocaleString()} · {item.quantity} units · {item.reason}
              </li>)}
            </ul>
            {returnHistory.pages > 1 && <div className="flex items-center gap-2">
              <Button size="sm" variant="outline" disabled={returnPage <= 1}
                onClick={() => returnTarget && void loadReturnHistory(returnTarget, returnPage - 1)}>Previous</Button>
              <span className="text-xs">{returnPage} / {returnHistory.pages}</span>
              <Button size="sm" variant="outline" disabled={returnPage >= returnHistory.pages}
                onClick={() => returnTarget && void loadReturnHistory(returnTarget, returnPage + 1)}>Next</Button>
            </div>}
            <form onSubmit={receiveReturn} className="space-y-3">
              <Input label="Units received" type="number" min={1} step={1}
                max={returnHistory.remaining} value={returnQuantity} required disabled={!!pendingReturn}
                onChange={event => setReturnQuantity(event.target.value)} />
              <Textarea label="Receipt reference or reason" value={returnReason} required maxLength={2000}
                disabled={!!pendingReturn} onChange={event => setReturnReason(event.target.value)} />
              {pendingReturn && <p className="text-xs text-amber-700">
                An earlier submission may have succeeded. Retry the same receipt to confirm its outcome.
              </p>}
              <Button type="submit" isLoading={returnBusy}
                disabled={!pendingReturn && (!returnHistory.eligible || returnHistory.remaining === 0)}>
                {pendingReturn ? 'Confirm previous submission' : 'Record received stock'}
              </Button>
              {pendingReturn && <Button type="button" variant="outline" disabled={returnBusy}
                onClick={() => {
                  if (!returnTarget || !window.confirm('Discard this retry only after checking the receipt history. A new submission could add stock again. Continue?')) return;
                  sessionStorage.removeItem(`variant-return-${returnTarget.id}`);
                  setPendingReturn(null);
                  setReturnQuantity('1');
                  setReturnReason('');
                }}>Discard retry</Button>}
            </form>
          </>}
        </div>
      </Modal>

      <ConfirmationDialog
        isOpen={!!refundTarget}
        onClose={() => {
          if (!refunding) setRefundTarget(null);
        }}
        onConfirm={() => {
          if (refundTarget) void refundOrder(refundTarget);
        }}
        title="Refund this order?"
        message={`${
          refundTarget
            ? formatProductPrice(refundTarget.total_amount, refundTarget.currency)
            : ''
        } will be recorded as refunded to the buyer for ${
          refundTarget?.product_name || 'this order'
        }. ${
          refundTarget?.payment_method === 'online' &&
          refundTarget?.payment_provider !== 'razorpay'
            ? 'Return the amount directly to the buyer; the platform does not hold this payment.'
            : 'The amount is returned to the buyer’s payment method.'
        } The order is closed and any open shipping request is withdrawn.`}
        confirmLabel="Refund buyer"
        variant="danger"
        isLoading={refunding}
      />
    </div>
  );
}
