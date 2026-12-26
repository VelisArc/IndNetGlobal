'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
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
  Download,
  Upload,
  BarChart3,
} from 'lucide-react';
import { apiDelete, apiErrorMessage, apiGet, apiPost } from '@/lib/api';
import { downloadServerCsv } from '@/lib/download-csv';
import { BulkImportModal } from '@/components/bulk-import-modal';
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
import { InventoryReservations } from '@/components/inventory-reservations';
import { InventoryLotIssues } from '@/components/inventory-lot-issues';
import { InventoryTransfers } from '@/components/inventory-transfers';
import { InventoryIntelligencePanel } from '@/components/inventory-intelligence-panel';
import { useAuthStore } from '@/stores/auth-store';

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
  const { user } = useAuthStore();
  const canReserve = Boolean(user && ['org_admin', 'procurement_manager', 'owner', 'workspace_owner', 'super_admin'].includes(user.role));
  const [reservationItem, setReservationItem] = useState<{ id: string; name: string } | null>(null);
  const [lotItem, setLotItem] = useState<{ id: string; name: string } | null>(null);
  const [linkedLot, setLinkedLot] = useState<string | undefined>();
  const [warehouses, setWarehouses] = useState<any[]>([]);
  const [items, setItems] = useState<any[]>([]);
  const openedLotLink = useRef(false);
  const [lowStock, setLowStock] = useState<any[]>([]);
  const [movements, setMovements] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'items' | 'warehouses' | 'movements' | 'transfers' | 'intelligence'>('items');

  const [warehouseModal, setWarehouseModal] = useState(false);
  const [itemModal, setItemModal] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [importWarehouseId, setImportWarehouseId] = useState('');
  const [movementItem, setMovementItem] = useState<any | null>(null);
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
    const [wh, it, low, mv] = await Promise.allSettled([
      apiGet<any[]>('/private/inventory/warehouses'),
      apiGet<any[]>('/private/inventory/items'),
      apiGet<any[]>('/private/inventory/items/low-stock'),
      apiGet<any[]>('/private/inventory/movements'),
    ]);
    if (wh.status === 'fulfilled' && Array.isArray(wh.value)) setWarehouses(wh.value);
    if (it.status === 'fulfilled' && Array.isArray(it.value)) setItems(it.value);
    if (low.status === 'fulfilled' && Array.isArray(low.value)) setLowStock(low.value);
    if (mv.status === 'fulfilled' && Array.isArray(mv.value)) setMovements(mv.value);
    if ([wh, it].every((r) => r.status === 'rejected')) {
      toast.error('Failed to load inventory');
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchAll();
  }, []);

  useEffect(() => {
    if (!canReserve || openedLotLink.current || !items.length) return;
    const params = new URLSearchParams(window.location.search);
    const id = params.get('lotItem');
    const item = items.find((entry) => entry.id === id);
    if (item) {
      openedLotLink.current = true;
      setLinkedLot(params.get('lot') || undefined);
      setTab('items');
      setLotItem(item);
    }
  }, [items, canReserve]);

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

  const tabs = [
    { id: 'items' as const, label: 'Stock items', icon: Package },
    { id: 'warehouses' as const, label: 'Warehouses', icon: WarehouseIcon },
    { id: 'movements' as const, label: 'Movements', icon: ArrowLeftRight },
    ...(canReserve ? [{ id: 'transfers' as const, label: 'Transfers', icon: ArrowLeftRight }] : []),
    { id: 'intelligence' as const, label: 'Intelligence', icon: BarChart3 },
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
          {tab !== 'transfers' && <Button
            variant="outline"
            leftIcon={<Download className="h-4 w-4" />}
            onClick={async () => {
              try {
                const url = tab === 'movements' ? '/private/inventory/movements/export' : '/private/inventory/items/export';
                const res = await downloadServerCsv(url, tab === 'movements' ? 'inventory-movements.csv' : 'inventory-items.csv');
                toast.success(`Exported ${res.count} row(s)`);
              } catch (err) {
                toast.error(apiErrorMessage(err, 'Export failed'));
              }
            }}
          >
            Export {tab === 'movements' ? 'Movements' : 'Items'} CSV
          </Button>}
          <Button
            variant="outline"
            disabled={!warehouses.length}
            leftIcon={<Upload className="h-4 w-4" />}
            onClick={() => {
              setImportWarehouseId(warehouses[0]?.id || '');
              setImportOpen(true);
            }}
          >
            Bulk import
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
          { label: 'Stock value', value: money(stats.value), icon: IndianRupee },
        ].map((stat) => (
          <Card key={stat.label} className="p-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">{stat.label}</p>
                <p className="mt-1 text-2xl font-bold text-text">{stat.value}</p>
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
      ) : tab === 'transfers' ? (
        <InventoryTransfers warehouses={warehouses} items={items} onChange={() => void fetchAll()} />
      ) : tab === 'intelligence' ? (
        <InventoryIntelligencePanel />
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
                          {canReserve && <Button variant="ghost" size="sm" onClick={() => setReservationItem(item)}>Reservations</Button>}
                          {canReserve && <Button variant="ghost" size="sm" onClick={() => setLotItem(item)}>Lot issues</Button>}
                          <Button variant="ghost" size="sm" onClick={() => setMovementItem(item)} leftIcon={<ArrowLeftRight className="h-3 w-3" />}>
                            Move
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
      {reservationItem && <InventoryReservations key={reservationItem.id} item={reservationItem}
        onClose={() => setReservationItem(null)} onChange={() => void fetchAll()} />}
      {lotItem && <InventoryLotIssues key={lotItem.id} item={lotItem} initialLotId={linkedLot}
        onClose={() => { setLotItem(null); setLinkedLot(undefined); }} onChange={() => void fetchAll()} />}
      <BulkImportModal
        isOpen={importOpen}
        onClose={() => setImportOpen(false)}
        title="Bulk import inventory items"
        description="Create or update up to 500 SKUs in the selected warehouse. Existing live stock balances are preserved on update."
        templateFilename="inventory-items-template.csv"
        templateCsv={"sku,name,unit_of_measure,quantity_on_hand,unit_cost,selling_price,reorder_point,reorder_quantity,location_zone,location_bin\nSKU-100,Steel Bolt M8,pcs,100,2.50,4.00,25,100,A,BIN-01"}
        validateUrl="/private/inventory/items/import/validate"
        commitUrl="/private/inventory/items/import/commit"
        extraPayload={{ warehouse_id: importWarehouseId, update_existing: true }}
        onCommitted={() => void fetchAll()}
      />
    </div>
  );
}
