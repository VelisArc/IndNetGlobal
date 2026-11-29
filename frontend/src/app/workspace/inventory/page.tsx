'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Warehouse as WarehouseIcon,
  Package,
  AlertTriangle,
  IndianRupee,
  Plus,
  ArrowLeftRight,
  Trash2,
  Boxes,
  Truck,
  Layers,
  BarChart3,
  Lock,
  Download,
  Upload,
} from 'lucide-react';
import { apiDelete, apiGet, apiPost } from '@/lib/api';
import { exportCsv } from '@/lib/export-csv';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge, getStatusBadge } from '@/components/ui/badge';
import { Modal } from '@/components/ui/modal';
import { ConfirmationDialog } from '@/components/ui/confirmation-dialog';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { COUNTRY_NAME_OPTIONS } from '@/lib/country-codes';
import { Toaster, toast } from 'sonner';

const money = (value: number | string | undefined | null, currency = 'INR') => {
  const amount = Number(value || 0);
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

const num = (value: any) => Number(value || 0);
const dateLabel = (value?: string | null) =>
  value ? new Date(value).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';

const movementTypes = [
  { value: 'in', label: 'Stock in' },
  { value: 'out', label: 'Stock out' },
  { value: 'adjustment', label: 'Adjustment' },
  { value: 'return', label: 'Return' },
  { value: 'damage', label: 'Damage' },
  { value: 'transfer', label: 'Transfer' },
];

const emptyWarehouse = { name: '', code: '', city: '', state: '', country: 'India' };
const emptyItem = {
  warehouse_id: '',
  sku: '',
  name: '',
  quantity_on_hand: '0',
  reorder_point: '0',
  reorder_quantity: '0',
  unit_cost: '0',
  unit: 'pcs',
};

export default function InventoryPage() {
  const [warehouses, setWarehouses] = useState<any[]>([]);
  const [items, setItems] = useState<any[]>([]);
  const [lowStock, setLowStock] = useState<any[]>([]);
  const [movements, setMovements] = useState<any[]>([]);
  const [transfers, setTransfers] = useState<any[]>([]);
  const [lots, setLots] = useState<any[]>([]);
  const [valuation, setValuation] = useState<any>(null);
  const [abcReport, setAbcReport] = useState<any[]>([]);
  const [alerts, setAlerts] = useState<{ low_stock: any[]; overstock: any[]; expiring_lots: any[] } | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'items' | 'warehouses' | 'movements' | 'transfers' | 'lots' | 'intelligence'>('items');

  const [warehouseModal, setWarehouseModal] = useState(false);
  const [itemModal, setItemModal] = useState(false);
  const [movementItem, setMovementItem] = useState<any | null>(null);
  const [reserveItem, setReserveItem] = useState<any | null>(null);
  const [reserveForm, setReserveForm] = useState({ mode: 'reserve' as 'reserve' | 'release', quantity: '1', reference: '', reference_type: 'sales_order' });
  const [transferModal, setTransferModal] = useState(false);
  const [transferForm, setTransferForm] = useState({ from_warehouse_id: '', to_warehouse_id: '', item_id: '', quantity: '1', carrier: '', tracking_number: '', notes: '' });
  const [lotModal, setLotModal] = useState(false);
  const [lotForm, setLotForm] = useState({ item_id: '', lot_number: '', batch_number: '', quantity: '1', manufacturing_date: '', expiry_date: '' });
  const [bulkModal, setBulkModal] = useState(false);
  const [bulkWarehouseId, setBulkWarehouseId] = useState('');
  const [bulkText, setBulkText] = useState('SKU-101,Steel Bolt M10,100,25,20');
  const [warehouseForm, setWarehouseForm] = useState({ ...emptyWarehouse });
  const [itemForm, setItemForm] = useState({ ...emptyItem });
  const [movementForm, setMovementForm] = useState({
    movement_type: 'in',
    quantity: '1',
    notes: '',
    destination_warehouse_id: '',
  });
  const [saving, setSaving] = useState(false);

  const fetchAll = async () => {
    const [wh, it, low, mv, tr, lt, val, abc, al] = await Promise.allSettled([
      apiGet<any[]>('/private/inventory/warehouses'),
      apiGet<any[]>('/private/inventory/items'),
      apiGet<any[]>('/private/inventory/items/low-stock'),
      apiGet<any[]>('/private/inventory/movements'),
      apiGet<any[]>('/private/inventory/transfers'),
      apiGet<any[]>('/private/inventory/lots'),
      apiGet<any>('/private/inventory/valuation-report'),
      apiGet<any[]>('/private/inventory/abc-analysis'),
      apiGet<{ low_stock: any[]; overstock: any[]; expiring_lots: any[] }>('/private/inventory/alerts'),
    ]);
    if (wh.status === 'fulfilled' && Array.isArray(wh.value)) setWarehouses(wh.value);
    if (it.status === 'fulfilled' && Array.isArray(it.value)) setItems(it.value);
    if (low.status === 'fulfilled' && Array.isArray(low.value)) setLowStock(low.value);
    if (mv.status === 'fulfilled' && Array.isArray(mv.value)) setMovements(mv.value);
    if (tr.status === 'fulfilled' && Array.isArray(tr.value)) setTransfers(tr.value);
    if (lt.status === 'fulfilled' && Array.isArray(lt.value)) setLots(lt.value);
    if (val.status === 'fulfilled' && val.value) setValuation(val.value);
    if (abc.status === 'fulfilled' && Array.isArray(abc.value)) setAbcReport(abc.value);
    if (al.status === 'fulfilled' && al.value) setAlerts(al.value);
    if ([wh, it].every((r) => r.status === 'rejected')) {
      toast.error('Failed to load inventory');
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchAll();
  }, []);

  const warehouseName = useMemo(() => {
    const map = new Map<string, string>();
    warehouses.forEach((w) => map.set(w.id, w.name));
    return (id: string) => map.get(id) || '—';
  }, [warehouses]);

  const itemName = useMemo(() => {
    const map = new Map<string, string>();
    items.forEach((i) => map.set(i.id, `${i.name} (${i.sku})`));
    return (id: string) => map.get(id) || id?.slice(0, 8) || '—';
  }, [items]);

  const stats = useMemo(() => {
    const totalValue = items.reduce(
      (sum, item) =>
        sum + num(item.quantity_on_hand) * num(item.average_cost || item.unit_cost),
      0,
    );
    return {
      warehouses: warehouses.length,
      skus: items.length,
      low: lowStock.length,
      value: totalValue,
    };
  }, [items, warehouses, lowStock]);

  const createWarehouse = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    try {
      await apiPost('/private/inventory/warehouses', warehouseForm);
      toast.success('Warehouse created');
      setWarehouseModal(false);
      setWarehouseForm({ ...emptyWarehouse });
      await fetchAll();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to create warehouse');
    } finally {
      setSaving(false);
    }
  };

  const createItem = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!itemForm.warehouse_id) {
      toast.error('Select a warehouse first');
      return;
    }
    setSaving(true);
    try {
      await apiPost('/private/inventory/items', {
        ...itemForm,
        quantity_on_hand: Number(itemForm.quantity_on_hand) || 0,
        quantity_available: Number(itemForm.quantity_on_hand) || 0,
        reorder_point: Number(itemForm.reorder_point) || 0,
        reorder_quantity: Number(itemForm.reorder_quantity) || 0,
        unit_cost: Number(itemForm.unit_cost) || 0,
      });
      toast.success('Inventory item created');
      setItemModal(false);
      setItemForm({ ...emptyItem });
      await fetchAll();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to create item');
    } finally {
      setSaving(false);
    }
  };

  const recordMovement = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!movementItem) return;
    const quantity = Number(movementForm.quantity);
    if (!Number.isFinite(quantity) || quantity <= 0) {
      toast.error('Quantity must be greater than zero');
      return;
    }
    setSaving(true);
    try {
      await apiPost('/private/inventory/movements', {
        item_id: movementItem.id,
        movement_type: movementForm.movement_type,
        quantity,
        notes: movementForm.notes || undefined,
        ...(movementForm.movement_type === 'transfer' && movementForm.destination_warehouse_id
          ? { destination_warehouse_id: movementForm.destination_warehouse_id }
          : {}),
      });
      toast.success('Stock movement recorded');
      setMovementItem(null);
      setMovementForm({
        movement_type: 'in',
        quantity: '1',
        notes: '',
        destination_warehouse_id: '',
      });
      await fetchAll();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to record movement');
    } finally {
      setSaving(false);
    }
  };

  const [confirmDeleteItem, setConfirmDeleteItem] = useState<any | null>(null);

  const removeItem = (item: any) => {
    setConfirmDeleteItem(item);
  };

  const confirmRemoveItem = async () => {
    const item = confirmDeleteItem;
    if (!item) return;
    setConfirmDeleteItem(null);
    try {
      await apiDelete(`/private/inventory/items/${item.id}`);
      toast.success('Item deleted');
      await fetchAll();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to delete item');
    }
  };

  const submitReservation = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!reserveItem) return;
    setSaving(true);
    try {
      const qty = Number(reserveForm.quantity);
      if (reserveForm.mode === 'reserve') {
        await apiPost(`/private/inventory/items/${reserveItem.id}/reserve`, {
          quantity: qty,
          reference: reserveForm.reference.trim(),
          reference_type: reserveForm.reference_type,
        });
        toast.success('Stock reserved');
      } else {
        await apiPost(`/private/inventory/items/${reserveItem.id}/release-reservation`, {
          quantity: qty,
          reference: reserveForm.reference.trim(),
        });
        toast.success('Reservation released');
      }
      setReserveItem(null);
      await fetchAll();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Reservation update failed');
    } finally {
      setSaving(false);
    }
  };

  const createTransfer = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    try {
      await apiPost('/private/inventory/transfers', {
        from_warehouse_id: transferForm.from_warehouse_id,
        to_warehouse_id: transferForm.to_warehouse_id,
        items: [{ item_id: transferForm.item_id, quantity: Number(transferForm.quantity) }],
        carrier: transferForm.carrier.trim() || undefined,
        tracking_number: transferForm.tracking_number.trim() || undefined,
        notes: transferForm.notes.trim() || undefined,
      });
      toast.success('Inter-warehouse transfer dispatched (in transit)');
      setTransferModal(false);
      await fetchAll();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to create transfer order');
    } finally {
      setSaving(false);
    }
  };

  const receiveTransfer = async (transferId: string) => {
    setSaving(true);
    try {
      await apiPost(`/private/inventory/transfers/${encodeURIComponent(transferId)}/receive`, {});
      toast.success(`Transfer ${transferId} received at destination warehouse`);
      await fetchAll();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to receive transfer');
    } finally {
      setSaving(false);
    }
  };

  const createLotRecord = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    try {
      await apiPost('/private/inventory/lots', {
        item_id: lotForm.item_id,
        lot_number: lotForm.lot_number.trim(),
        batch_number: lotForm.batch_number.trim() || undefined,
        quantity: Number(lotForm.quantity),
        manufacturing_date: lotForm.manufacturing_date || undefined,
        expiry_date: lotForm.expiry_date || undefined,
      });
      toast.success('Inventory lot recorded');
      setLotModal(false);
      await fetchAll();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to register lot');
    } finally {
      setSaving(false);
    }
  };

  const submitBulkImport = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!bulkWarehouseId) {
      toast.error('Select a target warehouse');
      return;
    }
    const rows = bulkText
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const [sku, name, qty, cost, reorder] = line.split(',').map((s) => s.trim());
        const quantity = Number(qty || 0);
        return {
          sku,
          name: name || sku,
          quantity_on_hand: quantity,
          quantity_available: quantity,
          unit_cost: Number(cost || 0),
          reorder_point: Number(reorder || 0),
        };
      })
      .filter((r) => r.sku);
    if (!rows.length) {
      toast.error('Provide at least one CSV line (SKU,Name,Qty,UnitCost,ReorderPoint)');
      return;
    }
    setSaving(true);
    try {
      await apiPost(`/private/inventory/warehouses/${bulkWarehouseId}/items/bulk`, { items: rows });
      toast.success(`Imported ${rows.length} items`);
      setBulkModal(false);
      await fetchAll();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Bulk import failed');
    } finally {
      setSaving(false);
    }
  };

  const tabs = [
    { id: 'items' as const, label: 'Stock items', icon: Package },
    { id: 'warehouses' as const, label: 'Warehouses', icon: WarehouseIcon },
    { id: 'transfers' as const, label: `Transfers (${transfers.length})`, icon: Truck },
    { id: 'lots' as const, label: `Lots & Expiry (${lots.length})`, icon: Layers },
    { id: 'movements' as const, label: 'Movements', icon: ArrowLeftRight },
    { id: 'intelligence' as const, label: 'ABC & Valuation', icon: BarChart3 },
  ];

  return (
    <div className="space-y-6">
      <Toaster position="top-right" />
      <Link href="/workspace/stock-control" className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white p-4 text-sm hover:border-slate-400"><span><strong>Physical counts & replenishment</strong><span className="ml-2 text-slate-500">Review stock variances and plan your next replenishment.</span></span><span className="font-semibold text-slate-900">Open Stock Control →</span></Link>
      <ConfirmationDialog
        isOpen={!!confirmDeleteItem}
        onClose={() => setConfirmDeleteItem(null)}
        onConfirm={() => void confirmRemoveItem()}
        title="Delete this stock item?"
        message={
          confirmDeleteItem
            ? `${confirmDeleteItem.name} (${confirmDeleteItem.sku}) and its stock history will be removed. This cannot be undone.`
            : ''
        }
        confirmLabel="Delete item"
      />

      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="text-2xl font-bold text-text">Inventory</h2>
          <p className="mt-1 text-sm text-text-muted">
            Warehouses, stock levels, reorder alerts and movement history in one place.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            disabled={!items.length}
            onClick={() =>
              exportCsv('inventory-ledger.csv', [
                ['SKU', 'Name', 'Warehouse', 'On Hand', 'Reserved', 'Available', 'On Order', 'Reorder Point', 'Avg Cost', 'Status'],
                ...items.map((it) => [
                  it.sku,
                  it.name,
                  warehouseName(it.warehouse_id),
                  num(it.quantity_on_hand),
                  num(it.quantity_reserved),
                  num(it.quantity_available),
                  num(it.quantity_on_order),
                  num(it.reorder_point),
                  num(it.average_cost || it.unit_cost),
                  it.status,
                ]),
              ])
            }
            leftIcon={<Download className="h-4 w-4" />}
          >
            Export CSV
          </Button>
          <Button variant="outline" onClick={() => setBulkModal(true)} leftIcon={<Upload className="h-4 w-4" />}>
            Bulk import
          </Button>
          <Button variant="outline" onClick={() => setTransferModal(true)} leftIcon={<Truck className="h-4 w-4" />}>
            New transfer
          </Button>
          <Button variant="outline" onClick={() => setWarehouseModal(true)} leftIcon={<WarehouseIcon className="h-4 w-4" />}>
            Add warehouse
          </Button>
          <Button onClick={() => setItemModal(true)} leftIcon={<Plus className="h-4 w-4" />}>
            Add item
          </Button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: 'Warehouses', value: stats.warehouses, icon: WarehouseIcon },
          { label: 'Active SKUs', value: stats.skus, icon: Boxes },
          { label: 'Low stock', value: stats.low, icon: AlertTriangle },
          {
            label: 'Stock value (MAC)',
            value: money(valuation?.total_on_hand_value ?? stats.value),
            icon: IndianRupee,
            hint:
              valuation?.total_landed_costs_allocated > 0
                ? `Includes ${money(valuation.total_landed_costs_allocated)} landed costs`
                : undefined,
          },
        ].map((stat: any) => (
          <Card key={stat.label} className="p-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">{stat.label}</p>
                <p className="mt-1 text-2xl font-bold text-text">{stat.value}</p>
                {stat.hint && <p className="mt-1 text-[11px] text-text-muted">{stat.hint}</p>}
              </div>
              <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-slate-50 text-slate-700">
                <stat.icon className="h-5 w-5" />
              </div>
            </div>
          </Card>
        ))}
      </div>

      {stats.low > 0 && (
        <div className="flex items-start gap-3 border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <p>
            <strong>{stats.low}</strong> SKU{stats.low === 1 ? '' : 's'} at or below the reorder point.
            Replenish them from the items table.
          </p>
        </div>
      )}

      <div className="flex flex-wrap gap-2 border-b border-border">
        {tabs.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`flex items-center gap-2 border-b-2 px-4 py-2 text-sm font-semibold transition-colors ${
              tab === t.id
                ? 'border-primary-600 text-primary-700'
                : 'border-transparent text-text-muted hover:text-text'
            }`}
          >
            <t.icon className="h-4 w-4" />
            {t.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <Card key={i}>
              <Skeleton variant="text" className="mb-2 w-1/3" />
              <Skeleton variant="text" className="w-2/3" />
            </Card>
          ))}
        </div>
      ) : tab === 'items' ? (
        items.length === 0 ? (
          <EmptyState
            icon={<Package className="h-8 w-8 text-text-light" />}
            title="No inventory items"
            description="Create a warehouse and add your first SKU to start tracking stock."
          />
        ) : (
          <Card padding={false} className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-sm">
              <thead>
                <tr className="border-b border-border bg-surface-muted text-left text-xs uppercase tracking-wide text-text-muted">
                  <th className="px-4 py-3">Item</th>
                  <th className="px-4 py-3">Warehouse</th>
                  <th className="px-4 py-3 text-right">On hand</th>
                  <th className="px-4 py-3 text-right">Reserved</th>
                  <th className="px-4 py-3 text-right">Available</th>
                  <th className="px-4 py-3 text-right">Reorder at</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => {
                  const reorder = num(item.reorder_point);
                  const available = num(item.quantity_available);
                  return (
                    <tr key={item.id} className="border-b border-border last:border-0">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-text">{item.name}</p>
                        <p className="text-xs text-text-muted">SKU {item.sku}</p>
                      </td>
                      <td className="px-4 py-3 text-text-muted">{warehouseName(item.warehouse_id)}</td>
                      <td className="px-4 py-3 text-right font-medium text-text">{num(item.quantity_on_hand)}</td>
                      <td className="px-4 py-3 text-right text-text-muted">{num(item.quantity_reserved)}</td>
                      <td className={`px-4 py-3 text-right font-semibold ${reorder > 0 && available <= reorder ? 'text-amber-600' : 'text-text'}`}>
                        {available}
                      </td>
                      <td className="px-4 py-3 text-right text-text-muted">{reorder}</td>
                      <td className="px-4 py-3">{getStatusBadge(item.status || 'in_stock')}</td>
                      <td className="px-4 py-3">
                        <div className="flex justify-end gap-1">
                          <Button variant="ghost" size="sm" onClick={() => setMovementItem(item)} leftIcon={<ArrowLeftRight className="h-3 w-3" />}>
                            Move
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              setReserveForm({ mode: 'reserve', quantity: '1', reference: '', reference_type: 'sales_order' });
                              setReserveItem(item);
                            }}
                            leftIcon={<Lock className="h-3 w-3" />}
                          >
                            Reserve
                          </Button>
                          <Button variant="ghost" size="sm" onClick={() => removeItem(item)} leftIcon={<Trash2 className="h-3 w-3 text-danger-500" />}>
                            Delete
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Card>
        )
      ) : tab === 'warehouses' ? (
        warehouses.length === 0 ? (
          <EmptyState
            icon={<WarehouseIcon className="h-8 w-8 text-text-light" />}
            title="No warehouses yet"
            description="Add a warehouse to start tracking stock by location."
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {warehouses.map((warehouse) => {
              const count = items.filter((i) => i.warehouse_id === warehouse.id).length;
              return (
                <Card key={warehouse.id} className="p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="font-semibold text-text">{warehouse.name}</h3>
                      <p className="text-xs text-text-muted">Code {warehouse.code}</p>
                    </div>
                    <Badge variant={warehouse.status === 'active' ? 'success' : 'default'}>
                      {warehouse.status || 'active'}
                    </Badge>
                  </div>
                  <p className="mt-3 text-sm text-text-muted">
                    {[warehouse.address, warehouse.city, warehouse.state, warehouse.country].filter(Boolean).join(', ') || 'No address on file'}
                  </p>
                  <p className="mt-3 text-xs font-semibold uppercase tracking-wide text-text-muted">
                    {count} SKU{count === 1 ? '' : 's'} stored
                  </p>
                </Card>
              );
            })}
          </div>
        )
      ) : tab === 'transfers' ? (
        <div className="space-y-4">
          <div className="flex justify-between items-center">
            <p className="text-sm text-text-muted">Track inter-warehouse stock dispatches and receive in-transit transfers atomically.</p>
            <Button size="sm" onClick={() => setTransferModal(true)} leftIcon={<Truck className="h-4 w-4" />}>
              Dispatch transfer
            </Button>
          </div>
          {transfers.length === 0 ? (
            <EmptyState
              icon={<Truck className="h-8 w-8 text-text-light" />}
              title="No inter-warehouse transfers"
              description="Dispatch stock from one warehouse to another with in-transit tracking."
            />
          ) : (
            <div className="space-y-3">
              {transfers.map((tr) => (
                <Card key={tr.transfer_id} className="p-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-text">{tr.transfer_id}</span>
                        <Badge variant={tr.status === 'completed' ? 'success' : 'warning'}>
                          {tr.status === 'completed' ? 'Completed' : 'In transit'}
                        </Badge>
                      </div>
                      <p className="mt-1 text-xs text-text-muted">
                        {tr.from_warehouse_name} → {tr.to_warehouse_name} · {tr.items?.length || 0} line(s) · {tr.total_quantity} total units · {dateLabel(tr.created_at)}
                      </p>
                    </div>
                    {tr.status !== 'completed' && (
                      <Button size="sm" disabled={saving} onClick={() => void receiveTransfer(tr.transfer_id)}>
                        Receive at destination
                      </Button>
                    )}
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>
      ) : tab === 'lots' ? (
        <div className="space-y-4">
          <div className="flex justify-between items-center">
            <p className="text-sm text-text-muted">Lot & batch traceability, manufacturing dates, and shelf-life expiry monitoring.</p>
            <Button size="sm" onClick={() => setLotModal(true)} leftIcon={<Plus className="h-4 w-4" />}>
              Register lot
            </Button>
          </div>
          {lots.length === 0 ? (
            <EmptyState
              icon={<Layers className="h-8 w-8 text-text-light" />}
              title="No lots tracked yet"
              description="Record batch/lot numbers via Inbound Receiving or register a lot directly here."
            />
          ) : (
            <Card padding={false} className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-sm">
                <thead>
                  <tr className="border-b border-border bg-surface-muted text-left text-xs uppercase tracking-wide text-text-muted">
                    <th className="px-4 py-3">Lot / Batch</th>
                    <th className="px-4 py-3">SKU & Item</th>
                    <th className="px-4 py-3">Warehouse</th>
                    <th className="px-4 py-3 text-right">Quantity</th>
                    <th className="px-4 py-3">Expiry</th>
                    <th className="px-4 py-3">Health</th>
                  </tr>
                </thead>
                <tbody>
                  {lots.map((lot) => (
                    <tr key={lot.id} className="border-b border-border last:border-0">
                      <td className="px-4 py-3 font-medium">
                        {lot.lot_number}
                        {lot.batch_number && <span className="block text-xs text-text-muted">Batch {lot.batch_number}</span>}
                      </td>
                      <td className="px-4 py-3">{lot.sku} · {lot.item_name}</td>
                      <td className="px-4 py-3 text-text-muted">{lot.warehouse_name}</td>
                      <td className="px-4 py-3 text-right font-semibold">{num(lot.quantity)}</td>
                      <td className="px-4 py-3 text-text-muted">{dateLabel(lot.expiry_date)}</td>
                      <td className="px-4 py-3">
                        <Badge variant={lot.expiry_status === 'expired' ? 'danger' : lot.expiry_status === 'expiring_soon' ? 'warning' : 'success'}>
                          {lot.expiry_status === 'no_expiry' ? 'No expiry' : lot.expiry_status.replace('_', ' ')}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          )}
        </div>
      ) : tab === 'intelligence' ? (
        <div className="space-y-6">
          {valuation && (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Card className="p-4">
                <p className="text-xs text-text-muted">Total On-Hand Valuation</p>
                <p className="mt-1 text-xl font-bold">{money(valuation.total_on_hand_value)}</p>
              </Card>
              <Card className="p-4">
                <p className="text-xs text-text-muted">Available Stock Value</p>
                <p className="mt-1 text-xl font-bold">{money(valuation.total_available_value)}</p>
              </Card>
              <Card className="p-4">
                <p className="text-xs text-text-muted">Reserved Value</p>
                <p className="mt-1 text-xl font-bold">{money(valuation.total_reserved_value)}</p>
              </Card>
              <Card className="p-4">
                <p className="text-xs text-text-muted">Landed Costs Absorbed</p>
                <p className="mt-1 text-xl font-bold text-primary-700">{money(valuation.total_landed_costs_allocated)}</p>
              </Card>
            </div>
          )}
          {alerts && (
            <div className="grid gap-4 md:grid-cols-3">
              <Card className="p-4">
                <p className="text-xs font-semibold uppercase text-text-muted">Low Stock Alerts</p>
                <p className="mt-1 text-2xl font-bold text-amber-600">{alerts.low_stock.length}</p>
              </Card>
              <Card className="p-4">
                <p className="text-xs font-semibold uppercase text-text-muted">Overstock Alerts</p>
                <p className="mt-1 text-2xl font-bold text-blue-600">{alerts.overstock.length}</p>
              </Card>
              <Card className="p-4">
                <p className="text-xs font-semibold uppercase text-text-muted">Expiring Lots (30d)</p>
                <p className="mt-1 text-2xl font-bold text-red-600">{alerts.expiring_lots.length}</p>
              </Card>
            </div>
          )}
          <Card padding={false} className="overflow-x-auto">
            <div className="border-b border-border px-4 py-3 font-semibold text-sm">ABC Inventory Classification (90-day consumption value)</div>
            {abcReport.length === 0 ? (
              <p className="p-6 text-sm text-text-muted">No inventory movement consumption recorded in the last 90 days.</p>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border bg-surface-muted text-left text-xs uppercase text-text-muted">
                    <th className="px-4 py-2">SKU</th>
                    <th className="px-4 py-2">Item</th>
                    <th className="px-4 py-2">Class</th>
                    <th className="px-4 py-2 text-right">Usage Value</th>
                    <th className="px-4 py-2 text-right">Cumulative %</th>
                  </tr>
                </thead>
                <tbody>
                  {abcReport.slice(0, 25).map((row: any, idx: number) => (
                    <tr key={row.item_id || idx} className="border-b border-border last:border-0">
                      <td className="px-4 py-2 font-medium">{row.sku}</td>
                      <td className="px-4 py-2">{row.name}</td>
                      <td className="px-4 py-2">
                        <Badge variant={row.classification === 'A' ? 'danger' : row.classification === 'B' ? 'warning' : 'default'}>
                          Class {row.classification}
                        </Badge>
                      </td>
                      <td className="px-4 py-2 text-right">{money(row.consumption_value)}</td>
                      <td className="px-4 py-2 text-right">{Number(row.cumulative_percentage || 0).toFixed(1)}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Card>
        </div>
      ) : movements.length === 0 ? (
        <EmptyState
          icon={<ArrowLeftRight className="h-8 w-8 text-text-light" />}
          title="No movements yet"
          description="Stock-in, stock-out and adjustments will appear here with a full audit trail."
        />
      ) : (
        <Card padding={false} className="overflow-x-auto">
          <table className="w-full min-w-[700px] text-sm">
            <thead>
              <tr className="border-b border-border bg-surface-muted text-left text-xs uppercase tracking-wide text-text-muted">
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Item</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3 text-right">Quantity</th>
                <th className="px-4 py-3">Reference</th>
              </tr>
            </thead>
            <tbody>
              {movements.slice(0, 100).map((movement) => (
                <tr key={movement.id} className="border-b border-border last:border-0">
                  <td className="px-4 py-3 text-text-muted">{dateLabel(movement.created_at)}</td>
                  <td className="px-4 py-3 text-text">{itemName(movement.item_id)}</td>
                  <td className="px-4 py-3">
                    <Badge variant={movement.movement_type === 'out' || movement.movement_type === 'damage' ? 'warning' : 'success'}>
                      {movement.movement_type}
                    </Badge>
                  </td>
                  <td className="px-4 py-3 text-right font-medium text-text">{num(movement.quantity)}</td>
                  <td className="px-4 py-3 text-text-muted">{movement.reference || movement.notes || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      <Modal isOpen={warehouseModal} onClose={() => setWarehouseModal(false)} title="Add warehouse" size="md">
        <form onSubmit={createWarehouse} className="space-y-4">
          <Input label="Warehouse name" required value={warehouseForm.name} onChange={(e) => setWarehouseForm({ ...warehouseForm, name: e.target.value })} />
          <Input label="Code" required value={warehouseForm.code} onChange={(e) => setWarehouseForm({ ...warehouseForm, code: e.target.value })} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="City" value={warehouseForm.city} onChange={(e) => setWarehouseForm({ ...warehouseForm, city: e.target.value })} />
            <Input label="State" value={warehouseForm.state} onChange={(e) => setWarehouseForm({ ...warehouseForm, state: e.target.value })} />
          </div>
          <Select
            label="Country"
            value={warehouseForm.country}
            options={COUNTRY_NAME_OPTIONS}
            onChange={(e) => setWarehouseForm({ ...warehouseForm, country: e.target.value })}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setWarehouseModal(false)}>Cancel</Button>
            <Button type="submit" isLoading={saving}>Create warehouse</Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={itemModal} onClose={() => setItemModal(false)} title="Add inventory item" size="md">
        <form onSubmit={createItem} className="space-y-4">
          <Select
            label="Warehouse"
            required
            placeholder="Select warehouse"
            value={itemForm.warehouse_id}
            options={warehouses.map((w) => ({ value: w.id, label: w.name }))}
            onChange={(e) => setItemForm({ ...itemForm, warehouse_id: e.target.value })}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="SKU" required value={itemForm.sku} onChange={(e) => setItemForm({ ...itemForm, sku: e.target.value })} />
            <Input label="Unit" value={itemForm.unit} onChange={(e) => setItemForm({ ...itemForm, unit: e.target.value })} />
          </div>
          <Input label="Item name" required value={itemForm.name} onChange={(e) => setItemForm({ ...itemForm, name: e.target.value })} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Opening quantity" type="number" min={0} value={itemForm.quantity_on_hand} onChange={(e) => setItemForm({ ...itemForm, quantity_on_hand: e.target.value })} />
            <Input label="Unit cost" type="number" min={0} step="0.01" value={itemForm.unit_cost} onChange={(e) => setItemForm({ ...itemForm, unit_cost: e.target.value })} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Reorder point" type="number" min={0} value={itemForm.reorder_point} onChange={(e) => setItemForm({ ...itemForm, reorder_point: e.target.value })} />
            <Input label="Reorder quantity" type="number" min={0} value={itemForm.reorder_quantity} onChange={(e) => setItemForm({ ...itemForm, reorder_quantity: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setItemModal(false)}>Cancel</Button>
            <Button type="submit" isLoading={saving}>Create item</Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={!!movementItem} onClose={() => setMovementItem(null)} title={`Stock movement — ${movementItem?.name || ''}`} size="md">
        <form onSubmit={recordMovement} className="space-y-4">
          <p className="text-sm text-text-muted">
            On hand: <strong className="text-text">{num(movementItem?.quantity_on_hand)}</strong> ·
            Available: <strong className="text-text">{num(movementItem?.quantity_available)}</strong>
          </p>
          <Select
            label="Movement type"
            value={movementForm.movement_type}
            options={movementTypes}
            onChange={(e) => setMovementForm({ ...movementForm, movement_type: e.target.value })}
          />
          <Input
            label="Quantity"
            type="number"
            min={0.0001}
            step="0.0001"
            required
            value={movementForm.quantity}
            onChange={(e) => setMovementForm({ ...movementForm, quantity: e.target.value })}
          />
          {movementForm.movement_type === 'transfer' && (
            <Select
              label="Destination warehouse"
              placeholder="Select destination"
              value={movementForm.destination_warehouse_id}
              options={warehouses.filter((w) => w.id !== movementItem?.warehouse_id).map((w) => ({ value: w.id, label: w.name }))}
              onChange={(e) => setMovementForm({ ...movementForm, destination_warehouse_id: e.target.value })}
            />
          )}
          <Input
            label="Notes"
            value={movementForm.notes}
            onChange={(e) => setMovementForm({ ...movementForm, notes: e.target.value })}
            placeholder="Optional reference or reason"
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setMovementItem(null)}>Cancel</Button>
            <Button type="submit" isLoading={saving}>Record movement</Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={!!reserveItem} onClose={() => setReserveItem(null)} title={`Manage Stock Reservation — ${reserveItem?.sku || ''}`} size="sm">
        <form onSubmit={submitReservation} className="space-y-4">
          <p className="text-xs text-text-muted">
            Available: <strong>{num(reserveItem?.quantity_available)}</strong> · Currently reserved: <strong>{num(reserveItem?.quantity_reserved)}</strong>
          </p>
          <Select
            label="Action"
            value={reserveForm.mode}
            options={[
              { value: 'reserve', label: 'Reserve stock for order' },
              { value: 'release', label: 'Release existing reservation' },
            ]}
            onChange={(e) => setReserveForm({ ...reserveForm, mode: e.target.value as 'reserve' | 'release' })}
          />
          <Input
            label="Quantity"
            type="number"
            min={0.0001}
            step="0.0001"
            required
            value={reserveForm.quantity}
            onChange={(e) => setReserveForm({ ...reserveForm, quantity: e.target.value })}
          />
          <Input
            label="Order / Allocation reference"
            required
            value={reserveForm.reference}
            onChange={(e) => setReserveForm({ ...reserveForm, reference: e.target.value })}
            placeholder="SO-2026-019"
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setReserveItem(null)}>Cancel</Button>
            <Button type="submit" isLoading={saving}>Apply</Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={transferModal} onClose={() => setTransferModal(false)} title="Create Inter-Warehouse Transfer" size="md">
        <form onSubmit={createTransfer} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Select
              label="Source warehouse"
              required
              placeholder="Select source"
              value={transferForm.from_warehouse_id}
              options={warehouses.map((w) => ({ value: w.id, label: w.name }))}
              onChange={(e) => setTransferForm({ ...transferForm, from_warehouse_id: e.target.value, item_id: '' })}
            />
            <Select
              label="Destination warehouse"
              required
              placeholder="Select destination"
              value={transferForm.to_warehouse_id}
              options={warehouses.filter((w) => w.id !== transferForm.from_warehouse_id).map((w) => ({ value: w.id, label: w.name }))}
              onChange={(e) => setTransferForm({ ...transferForm, to_warehouse_id: e.target.value })}
            />
          </div>
          <Select
            label="Item to transfer"
            required
            placeholder="Select item in source warehouse"
            value={transferForm.item_id}
            options={items
              .filter((i) => !transferForm.from_warehouse_id || i.warehouse_id === transferForm.from_warehouse_id)
              .map((i) => ({ value: i.id, label: `${i.sku} · ${i.name} (Avail: ${num(i.quantity_available)})` }))}
            onChange={(e) => setTransferForm({ ...transferForm, item_id: e.target.value })}
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label="Quantity"
              type="number"
              min={0.0001}
              step="0.0001"
              required
              value={transferForm.quantity}
              onChange={(e) => setTransferForm({ ...transferForm, quantity: e.target.value })}
            />
            <Input
              label="Carrier / Tracking"
              value={transferForm.carrier}
              onChange={(e) => setTransferForm({ ...transferForm, carrier: e.target.value })}
              placeholder="Optional carrier ref"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setTransferModal(false)}>Cancel</Button>
            <Button type="submit" isLoading={saving}>Dispatch transfer</Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={lotModal} onClose={() => setLotModal(false)} title="Register Inventory Lot / Batch" size="md">
        <form onSubmit={createLotRecord} className="space-y-4">
          <Select
            label="Inventory item"
            required
            placeholder="Select item"
            value={lotForm.item_id}
            options={items.map((i) => ({ value: i.id, label: `${i.sku} · ${i.name} (${warehouseName(i.warehouse_id)})` }))}
            onChange={(e) => setLotForm({ ...lotForm, item_id: e.target.value })}
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <Input label="Lot number" required value={lotForm.lot_number} onChange={(e) => setLotForm({ ...lotForm, lot_number: e.target.value })} />
            <Input label="Batch number" value={lotForm.batch_number} onChange={(e) => setLotForm({ ...lotForm, batch_number: e.target.value })} />
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <Input label="Quantity" type="number" min={0.0001} step="0.0001" required value={lotForm.quantity} onChange={(e) => setLotForm({ ...lotForm, quantity: e.target.value })} />
            <Input label="Mfg date" type="date" value={lotForm.manufacturing_date} onChange={(e) => setLotForm({ ...lotForm, manufacturing_date: e.target.value })} />
            <Input label="Expiry date" type="date" value={lotForm.expiry_date} onChange={(e) => setLotForm({ ...lotForm, expiry_date: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setLotModal(false)}>Cancel</Button>
            <Button type="submit" isLoading={saving}>Save lot</Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={bulkModal} onClose={() => setBulkModal(false)} title="Bulk Import Inventory Items (CSV)" size="md">
        <form onSubmit={submitBulkImport} className="space-y-4">
          <Select
            label="Target warehouse"
            required
            placeholder="Select warehouse"
            value={bulkWarehouseId}
            options={warehouses.map((w) => ({ value: w.id, label: w.name }))}
            onChange={(e) => setBulkWarehouseId(e.target.value)}
          />
          <div>
            <label className="block text-sm font-medium mb-1">CSV lines (SKU,Name,Quantity,UnitCost,ReorderPoint)</label>
            <textarea
              className="w-full min-h-32 rounded-lg border border-border p-3 font-mono text-xs"
              value={bulkText}
              onChange={(e) => setBulkText(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setBulkModal(false)}>Cancel</Button>
            <Button type="submit" isLoading={saving}>Import items</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
