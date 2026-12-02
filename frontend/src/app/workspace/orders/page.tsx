'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ShoppingCart,
  Search,
  RefreshCw,
  Plus,
  Edit,
  Truck,
  CheckCircle,
  Package,
  Clock,
  AlertCircle,
  Factory,
} from '@/components/icons/lucide-fallback';
import { apiGet, apiPost, apiPatch, apiErrorMessage } from '@/lib/api';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge, getStatusBadge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Modal, ModalBody, ModalHeader } from '@/components/ui/modal';
import { SkeletonTable } from '@/components/ui/skeleton';
import { Toaster, toast } from 'sonner';
import { ColumnDef, flexRender, getCoreRowModel, getPaginationRowModel, useReactTable } from '@tanstack/react-table';

// ---------------------------------------------------------------- types

const ORDER_STATUSES = ['draft', 'submitted', 'approved', 'confirmed', 'partially_shipped', 'shipped', 'delivered', 'cancelled', 'returned'] as const;
type OrderStatus = (typeof ORDER_STATUSES)[number];

const ORDER_CHANNELS = ['online', 'wholesale', 'retail', 'direct', 'reseller', 'marketplace'] as const;
type OrderChannel = (typeof ORDER_CHANNELS)[number];

interface Order {
  id: string;
  order_number: string;
  status: OrderStatus;
  channel: OrderChannel;
  total_amount: number;
  currency: string;
  customer_name?: string | null;
  customer_id?: string | null;
  shipping_address?: string | null;
  items_count: number;
  created_at: string;
  updated_at: string;
}

interface OrderEvent {
  id: string;
  order_id: string;
  type: string;
  title: string;
  description?: string | null;
  actor_user_id?: string | null;
  actor_user_name?: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
}

interface OrderItem {
  id: string;
  order_id: string;
  product_name: string;
  sku?: string | null;
  quantity: number;
  unit_price: number;
  total_price: number;
}

// ---------------------------------------------------------------- constants

const STATUS_COLORS: Record<OrderStatus, 'default' | 'primary' | 'secondary' | 'success' | 'warning' | 'destructive' | 'outline'> = {
  draft: 'outline',
  submitted: 'outline',
  approved: 'primary',
  confirmed: 'primary',
  partially_shipped: 'warning',
  shipped: 'secondary',
  delivered: 'success',
  cancelled: 'destructive',
  returned: 'destructive',
};

const num = (value: unknown): number => Number(value) || 0;

const money = (value: unknown, currency = 'INR'): string => {
  const amount = num(value);
  try {
    return new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : 'en-US', {
      style: 'currency',
      currency,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${currency} ${amount.toLocaleString('en-IN')}`;
  }
};

const dateLabel = (value?: string | null): string => {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '-';
  return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

const datetimeLabel = (value?: string | null): string => {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '-';
  return date.toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
};

// ---------------------------------------------------------------- page

export default function OrdersPage() {
  const [summary, setSummary] = useState<{
    total_orders: number;
    pending_orders: number;
    shipped_orders: number;
    delivered_orders: number;
    total_revenue: number;
  } | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [orderEvents, setOrderEvents] = useState<Record<string, OrderEvent[]>>({});
  const [orderItems, setOrderItems] = useState<Record<string, OrderItem[]>>({});
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [channelFilter, setChannelFilter] = useState('');
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [eventsModalOpen, setEventsModalOpen] = useState(false);
  const [itemsModalOpen, setItemsModalOpen] = useState(false);

  const loadAll = useCallback(async () => {
    try {
      const [summaryRes, ordersRes] = await Promise.all([
        apiGet<{
          total_orders: number;
          pending_orders: number;
          shipped_orders: number;
          delivered_orders: number;
          total_revenue: number;
        }>('/private/order-management/summary'),
        apiGet<Order[]>('/private/order-management/orders'),
      ]);
      setSummary(summaryRes || null);
      setOrders(Array.isArray(ordersRes) ? ordersRes : []);
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Could not load order data'));
    } finally {
      setLoading(false);
    }
  }, []);

  const loadOrderEvents = useCallback(async (orderId: string) => {
    if (!orderEvents[orderId]) {
      try {
        const events = await apiGet<OrderEvent[]>(`/private/order-management/orders/${orderId}/events`);
        setOrderEvents(prev => ({ ...prev, [orderId]: Array.isArray(events) ? events : [] }));
      } catch (err) {
        toast.error(apiErrorMessage(err, 'Could not load order events'));
      }
    }
  }, [orderEvents]);

  const loadOrderItems = useCallback(async (orderId: string) => {
    if (!orderItems[orderId]) {
      try {
        const items = await apiGet<OrderItem[]>(`/private/order-management/orders/${orderId}/items`);
        setOrderItems(prev => ({ ...prev, [orderId]: Array.isArray(items) ? items : [] }));
      } catch (err) {
        toast.error(apiErrorMessage(err, 'Could not load order items'));
      }
    }
  }, [orderItems]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  // Open order details modal
  const openOrderDetails = async (order: Order) => {
    setSelectedOrder(order);
    setEventsModalOpen(true);
    await loadOrderEvents(order.id);
    await loadOrderItems(order.id);
  };

  // Filtered data
  const filteredOrders = useMemo(() => {
    return orders.filter(o => {
      const matchesSearch = o.order_number.toLowerCase().includes(search.toLowerCase()) ||
                           (o.customer_name && o.customer_name.toLowerCase().includes(search.toLowerCase()));
      const matchesStatus = !statusFilter || o.status === statusFilter;
      const matchesChannel = !channelFilter || o.channel === channelFilter;
      return matchesSearch && matchesStatus && matchesChannel;
    });
  }, [orders, search, statusFilter, channelFilter]);

  // Columns
  const columns: ColumnDef<Order>[] = useMemo(() => [
    {
      accessorKey: 'order_number',
      header: 'Order #',
      cell: ({ getValue }) => (
        <span className="font-mono text-xs text-slate-600">{getValue<string>()}</span>
      ),
    },
    {
      accessorKey: 'customer_name',
      header: 'Customer',
      cell: ({ getValue }) => <span className="text-slate-900">{getValue<string | null>() || '-'}</span>,
    },
    {
      accessorKey: 'channel',
      header: 'Channel',
      cell: ({ getValue }) => (
        <Badge variant="outline" className="font-mono text-xs">
          {getValue<OrderChannel>().replace('_', ' ')}
        </Badge>
      ),
    },
    {
      accessorKey: 'status',
      header: 'Status',
      cell: ({ getValue }) => {
        const status = getValue<OrderStatus>();
        return (
          <Badge
            variant={STATUS_COLORS[status] || 'outline'}
            className={status === 'shipped' || status === 'delivered' ? 'animate-pulse' : undefined}
          >
            {status.replace('_', ' ')}
          </Badge>
        );
      },
    },
    {
      accessorKey: 'total_amount',
      header: 'Total',
      cell: ({ getValue }) => (
        <span className="font-medium text-slate-900">
          {money(getValue<number>())}
        </span>
      ),
    },
    {
      accessorKey: 'created_at',
      header: 'Created',
      cell: ({ getValue }) => <span className="text-slate-500 text-sm">{dateLabel(getValue<string>())}</span>,
    },
    {
      id: 'actions',
      header: '',
      cell: ({ row }) => (
        <Button
          variant="ghost"
          size="sm"
          onClick={() => openOrderDetails(row.original)}
        >
          <Package className="h-4 w-4" />
        </Button>
      ),
    },
  ], []);

  const table = useReactTable({
    data: filteredOrders,
    columns,
    getCoreRowModel: getCoreRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
  });

  // Loading state
  if (loading) {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold text-slate-900">Order Management</h1>
        </div>
        <SkeletonTable rows={6} />
      </div>
    );
  }

  // Empty state
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-slate-900">Order Management</h1>
        <Button variant="outline" size="sm" onClick={loadAll}>
          <RefreshCw className="h-4 w-4 mr-2" />
          Refresh
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: 'Total Orders', value: summary?.total_orders ?? 0, icon: ShoppingCart },
          { label: 'Pending', value: summary?.pending_orders ?? 0, icon: Clock },
          { label: 'Shipped', value: summary?.shipped_orders ?? 0, icon: Truck },
          { label: 'Delivered', value: summary?.delivered_orders ?? 0, icon: CheckCircle },
        ].map((kpi) => (
          <Card key={kpi.label} className="!rounded-none border-slate-200 bg-white p-3 shadow-none">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              {kpi.label}
            </p>
            <p className="mt-1 text-xl font-bold tabular-nums text-slate-900">{kpi.value}</p>
          </Card>
        ))}
      </div>

      <div className="flex gap-3">
        <div className="flex-1 min-w-64">
          <Input
            placeholder="Search by order number or customer..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            leftIcon={<Search className="h-4 w-4" />}
          />
        </div>
        <Select
          placeholder="Filter by status..."
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <option value="">All Statuses</option>
          {(['draft', 'submitted', 'approved', 'confirmed', 'partially_shipped', 'shipped', 'delivered', 'cancelled', 'returned'] as OrderStatus[]).map(status => (
            <option key={status} value={status}>
              {status.replace('_', ' ').charAt(0).toUpperCase() + status.replace('_', ' ').slice(1)}
            </option>
          ))}
        </Select>
        <Select
          placeholder="Filter by channel..."
          value={channelFilter}
          onChange={(e) => setChannelFilter(e.target.value)}
        >
          <option value="">All Channels</option>
          {(['online', 'wholesale', 'retail', 'direct', 'reseller', 'marketplace'] as OrderChannel[]).map(channel => (
            <option key={channel} value={channel}>
              {channel.replace('_', ' ').charAt(0).toUpperCase() + channel.replace('_', ' ').slice(1)}
            </option>
          ))}
        </Select>
      </div>

      <Card className="!rounded-none border-slate-200 bg-white shadow-none">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-[9px] font-bold uppercase tracking-wider text-slate-500">
                <th className="px-3 py-2 text-left">Order #</th>
                <th className="px-3 py-2 text-left">Customer</th>
                <th className="px-3 py-2 text-left">Channel</th>
                <th className="px-3 py-2 text-left">Status</th>
                <th className="px-3 py-2 text-left">Total</th>
                <th className="px-3 py-2 text-left">Created</th>
                <th className="px-3 py-2 text-left"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredOrders.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-3 py-4 text-center text-slate-500">
                    No orders found
                  </td>
                </tr>
              ) : (
                table.getRowModel().getRows().map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50">
                    {table.getAllColumns().map((column) => (
                      <td key={column.id} className="px-3 py-2">
                        {flexRender(column.columnDef, row.getCellContext())}
                      </td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Order Details Modal */}
      <Modal
        isOpen={eventsModalOpen}
        onClose={() => {
          setEventsModalOpen(false);
          setSelectedOrder(null);
        }}
        title={selectedOrder?.order_number || 'Order Details'}
        size="xl"
      >
        {selectedOrder && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Card className="!rounded-none border-slate-200 bg-white p-3">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Status</p>
                <Badge variant={STATUS_COLORS[selectedOrder.status] || 'outline'}>
                  {selectedOrder.status.replace('_', ' ')}
                </Badge>
              </Card>
              <Card className="!rounded-none border-slate-200 bg-white p-3">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Channel</p>
                <p className="mt-1 text-sm font-medium text-slate-900">
                  {selectedOrder.channel.replace('_', ' ')}
                </p>
              </Card>
              <Card className="!rounded-none border-slate-200 bg-white p-3">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Items</p>
                <p className="mt-1 text-xl font-bold tabular-nums text-slate-900">
                  {orderItems[selectedOrder.id]?.length ?? 0}
                </p>
              </Card>
              <Card className="!rounded-none border-slate-200 bg-white p-3">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Total</p>
                <p className="mt-1 text-xl font-bold tabular-nums text-slate-900">
                  {money(selectedOrder.total_amount)}
                </p>
              </Card>
            </div>

            <div>
              <h4 className="text-sm font-bold text-slate-900 mb-2">Customer Details</h4>
              <p className="text-slate-600">{selectedOrder.customer_name || 'N/A'}</p>
              {selectedOrder.shipping_address && (
                <p className="text-sm text-slate-500 mt-1">{selectedOrder.shipping_address}</p>
              )}
            </div>

            <div>
              <h4 className="text-sm font-bold text-slate-900 mb-2">Order Events</h4>
              <div className="space-y-2 max-h-60 overflow-y-auto">
                {(orderEvents[selectedOrder.id] || []).map((event) => (
                  <div key={event.id} className="p-3 bg-slate-50 rounded border-l-4 border-blue-200">
                    <div className="flex items-start gap-3">
                      <div className="p-1 bg-blue-100 rounded-full">
                        <Clock className="h-4 w-4 text-blue-600" />
                      </div>
                      <div className="flex-1">
                        <p className="font-medium text-slate-900">{event.title}</p>
                        <p className="text-sm text-slate-500">
                          {datetimeLabel(event.created_at)}
                          {event.actor_user_name && ` by ${event.actor_user_name}`}
                        </p>
                        {event.description && (
                          <p className="text-sm text-slate-600 mt-1">{event.description}</p>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
                {(orderEvents[selectedOrder.id] || []).length === 0 && (
                  <p className="text-slate-500 text-sm py-4 text-center">No events recorded</p>
                )}
              </div>
            </div>
          </div>
        )}
      </Modal>

      <Toaster position="top-right" />
    </div>
  );
}