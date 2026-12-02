'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Warehouse,
  Search,
  RefreshCw,
  Plus,
  Edit,
  Truck,
  FileText,
  AlertCircle,
  CheckCircle,
  Calculator,
} from '@/components/icons/lucide-fallback';
import { apiGet, apiPost, apiPatch, apiErrorMessage } from '@/lib/api';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge, getStatusBadge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Modal, ModalBody, ModalHeader } from '@/components/ui/modal';
import { SkeletonTable } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/ui/empty-state';
import { Toaster, toast } from 'sonner';
import { ColumnDef, flexRender, getCoreRowModel, getPaginationRowModel, useReactTable } from '@tanstack/react-table';

// ---------------------------------------------------------------- types

const ITEM_STATUSES = ['active', 'inactive', 'out_of_stock', ' discontinued'] as const;
type ItemStatus = (typeof ITEM_STATUSES)[number];

interface Warehouse {
  id: string;
  name: string;
  code: string;
  address?: string | null;
  city?: string | null;
  country?: string | null;
  current_stock_value?: number | null;
  created_at: string;
}

interface InventoryItem {
  id: string;
  sku: string;
  name: string;
  description?: string | null;
  status: ItemStatus;
  quantity_on_hand: number;
  quantity_reserved: number;
  quantity_available: number;
  reorder_level: number;
  unit_price: number;
  total_value: number;
  lot_number?: string | null;
  expiry_date?: string | null;
  warehouse_id?: string | null;
  warehouse_name?: string | null;
  product_id?: string | null;
  created_at: string;
}

interface StockMovement {
  id: string;
  item_id: string;
  warehouse_id: string;
  movement_type: 'inbound' | 'outbound' | 'adjustment' | 'transfer';
  quantity: number;
  reference?: string | null;
  user_id?: string | null;
  user_name?: string | null;
  created_at: string;
}

interface StockAlert {
  id: string;
  item_id: string;
  item_sku: string;
  item_name: string;
  warehouse_id: string;
  warehouse_name: string;
  quantity_on_hand: number;
  reorder_level: number;
  alert_type: 'low_stock' | 'overstock' | 'expired_soon';
  created_at: string;
}

// ---------------------------------------------------------------- constants

const STATUS_COLORS: Record<ItemStatus, 'default' | 'primary' | 'secondary' | 'success' | 'warning' | 'destructive' | 'outline'> = {
  active: 'success',
  inactive: 'outline',
  out_of_stock: 'destructive',
  discontinued: 'destructive',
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

// ---------------------------------------------------------------- page

export default function InventoryPage() {
  const [summary, setSummary] = useState<{
    total_items: number;
    active_items: number;
    low_stock_items: number;
    total_value: number;
    total_warehouses: number;
  } | null>(null);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [alerts, setAlerts] = useState<StockAlert[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'dashboard' | 'warehouses' | 'items' | 'movements' | 'alerts'>('dashboard');
  const [search, setSearch] = useState('');
  const [warehouseFilter, setWarehouseFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const loadAll = useCallback(async () => {
    try {
      const [summaryRes, warehousesRes, itemsRes, alertsRes] = await Promise.all([
        apiGet<{
          total_items: number;
          active_items: number;
          low_stock_items: number;
          total_value: number;
        }>('/private/inventory/valuation-report'),
        apiGet<Warehouse[]>('/private/inventory/warehouses'),
        apiGet<InventoryItem[]>('/private/inventory/items'),
        apiGet<StockAlert[]>('/private/inventory/alerts'),
      ]);
      setSummary(summaryRes || null);
      setWarehouses(Array.isArray(warehousesRes) ? warehousesRes : []);
      setItems(Array.isArray(itemsRes) ? itemsRes : []);
      setAlerts(Array.isArray(alertsRes) ? alertsRes : []);
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Could not load inventory data'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  // Filtered data
  const filteredItems = useMemo(() => {
    return items.filter(i => {
      const matchesSearch = i.sku.toLowerCase().includes(search.toLowerCase()) ||
                           i.name.toLowerCase().includes(search.toLowerCase());
      const matchesWarehouse = !warehouseFilter || i.warehouse_id === warehouseFilter;
      const matchesStatus = !statusFilter || i.status === statusFilter;
      return matchesSearch && matchesWarehouse && matchesStatus;
    });
  }, [items, search, warehouseFilter, statusFilter]);

  // Loading state
  if (loading) {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold text-slate-900">Inventory Management</h1>
        </div>
        <SkeletonTable rows={6} />
      </div>
    );
  }

  // Empty state
  if (activeTab === 'dashboard') {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-bold text-slate-900">Inventory Management</h1>
        <p className="text-sm text-slate-500">
          Manage warehouse inventory, stock movements, and stock alerts across your organization.
        </p>

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[
            { label: 'Total Items', value: summary?.total_items ?? 0 },
            { label: 'Active Items', value: summary?.active_items ?? 0 },
            { label: 'Low Stock Alerts', value: summary?.low_stock_items ?? 0 },
            { label: 'Total Inventory Value', value: summary?.total_value ?? 0 },
          ].map((kpi) => (
            <Card key={kpi.label} className="!rounded-none border-slate-200 bg-white p-3 shadow-none">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                {kpi.label}
              </p>
              <p className="mt-1 text-xl font-bold tabular-nums text-slate-900">
                {typeof kpi.value === 'number' && kpi.label === 'Total Inventory Value' ? money(kpi.value) : kpi.value}
              </p>
            </Card>
          ))}
        </div>

        <Card className="!rounded-none border-slate-200 bg-white shadow-none">
          <div className="p-4">
            <h3 className="text-sm font-bold text-slate-900 mb-3">Quick Actions</h3>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              <Button variant="outline" onClick={() => setActiveTab('items')}>
                View Inventory Items
              </Button>
              <Button variant="outline" onClick={() => setActiveTab('alerts')}>
                View Low Stock Alerts
              </Button>
              <Button variant="outline" onClick={() => setActiveTab('warehouses')}>
                Manage Warehouses
              </Button>
            </div>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-slate-900 capitalize">
          {activeTab.replace('-', ' ')}
        </h1>
        <Button variant="outline" size="sm" onClick={loadAll}>
          <RefreshCw className="h-4 w-4 mr-2" />
          Refresh
        </Button>
      </div>

      {activeTab === 'items' && (
        <>
          <div className="flex gap-3">
            <div className="flex-1 min-w-64">
              <Input
                placeholder="Search by SKU or name..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                leftIcon={<Search className="h-4 w-4" />}
              />
            </div>
            <Select
              placeholder="Filter by warehouse..."
              value={warehouseFilter}
              onChange={(e) => setWarehouseFilter(e.target.value)}
            >
              <option value="">All Warehouses</option>
              {warehouses.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </Select>
            <Select
              placeholder="Filter by status..."
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="">All Statuses</option>
              {(['active', 'inactive', 'out_of_stock', ' discontinued'] as ItemStatus[]).map(status => (
                <option key={status} value={status}>
                  {status.replace('_', ' ').charAt(0).toUpperCase() + status.replace('_', ' ').slice(1)}
                </option>
              ))}
            </Select>
          </div>
        </>
      )}

      {activeTab !== 'dashboard' && activeTab !== 'alerts' && (
        <Card className="!rounded-none border-slate-200 bg-white shadow-none">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-[9px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="px-3 py-2 text-left">SKU</th>
                  <th className="px-3 py-2 text-left">Name</th>
                  <th className="px-3 py-2 text-left">Status</th>
                  <th className="px-3 py-2 text-left">On Hand</th>
                  <th className="px-3 py-2 text-left">Available</th>
                  <th className="px-3 py-2 text-left">Value</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {activeTab === 'items' && (
                  filteredItems.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-3 py-4 text-center text-slate-500">
                        No items found
                      </td>
                    </tr>
                  ) : (
                    filteredItems.slice(0, 100).map((item) => (
                      <tr key={item.id} className="hover:bg-slate-50">
                        <td className="px-3 py-2 font-mono text-[11px] text-slate-600">{item.sku}</td>
                        <td className="px-3 py-2 font-medium text-slate-900">{item.name}</td>
                        <td className="px-3 py-2">
                          <Badge variant={STATUS_COLORS[item.status] || 'outline'}>{item.status}</Badge>
                        </td>
                        <td className="px-3 py-2 text-slate-700">{item.quantity_on_hand}</td>
                        <td className="px-3 py-2">{item.quantity_available}</td>
                        <td className="px-3 py-2 font-medium text-slate-900">{money(item.total_value)}</td>
                      </tr>
                    ))
                  )
                )}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <Toaster position="top-right" />
    </div>
  );
}