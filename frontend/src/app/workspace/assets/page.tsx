'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Package,
  Search,
  RefreshCw,
  ChevronDown,
  Plus,
  Edit,
  Trash2,
  AlertCircle,
  CheckCircle,
  XCircle,
} from '@/components/icons/lucide-fallback';
import { apiGet, apiPost, apiPatch, apiDelete, apiErrorMessage } from '@/lib/api';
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

const ASSET_STATUSES = ['active', 'inactive', 'maintenance', 'broken', 'retired'] as const;
type AssetStatus = (typeof ASSET_STATUSES)[number];

const ASSET_TYPES = ['equipment', 'furniture', 'vehicle', 'tool', 'machinery', 'building', 'other'] as const;
type AssetType = (typeof ASSET_TYPES)[number];

interface Asset {
  id: string;
  facility_id: string;
  facility_name?: string;
  name: string;
  code: string;
  description?: string | null;
  asset_type: AssetType;
  status: AssetStatus;
  serial_number?: string | null;
  location?: string | null;
  purchase_date?: string | null;
  purchase_price?: number | null;
  warranty_end_date?: string | null;
  assigned_to?: string | null;
  next_maintenance_date?: string | null;
  created_at: string;
}

// ---------------------------------------------------------------- constants

const TYPE_BADGE_TONE: Record<AssetType, 'default' | 'primary' | 'secondary' | 'success' | 'destructive' | 'outline'> = {
  equipment: 'primary',
  furniture: 'secondary',
  vehicle: 'outline',
  tool: 'success',
  machinery: 'destructive',
  building: 'default',
  other: 'outline',
};

const STATUS_BADGE_TONE: Record<AssetStatus, 'default' | 'primary' | 'secondary' | 'success' | 'destructive' | 'outline'> = {
  active: 'success',
  inactive: 'outline',
  maintenance: 'destructive',
  broken: 'destructive',
  retired: 'outline',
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

const toAssetStatus = (value: string): AssetStatus => ({
  in_use: 'active',
  available: 'inactive',
  maintenance: 'maintenance',
  lost: 'broken',
  retired: 'retired',
}[value] as AssetStatus) || 'inactive';

const fromAssetStatus = (value: AssetStatus) => ({
  active: 'in_use',
  inactive: 'available',
  maintenance: 'maintenance',
  broken: 'lost',
  retired: 'retired',
}[value]);

const assetFromApi = (row: any): Asset => ({
  id: row.id,
  facility_id: row.facilityId ?? row.facility_id ?? '',
  facility_name: row.facility?.name,
  name: row.name ?? '',
  code: row.assetTag ?? row.asset_tag ?? '',
  description: row.description ?? null,
  asset_type: ASSET_TYPES.includes(row.category) ? row.category : 'equipment',
  status: toAssetStatus(row.status ?? 'available'),
  serial_number: row.serialNumber ?? row.serial_number ?? null,
  location: row.locationNotes ?? row.location_notes ?? null,
  purchase_date: row.purchaseDate ?? row.purchase_date ?? null,
  purchase_price: row.purchaseCost == null ? null : num(row.purchaseCost),
  warranty_end_date: row.warrantyExpiry ?? row.warranty_expiry ?? null,
  assigned_to: row.assignedTo ?? row.assigned_to ?? null,
  next_maintenance_date: row.nextMaintenanceDue ?? row.next_maintenance_due ?? null,
  created_at: row.createdAt ?? row.created_at ?? new Date(0).toISOString(),
});

// ---------------------------------------------------------------- page

export default function AssetsPage() {
  const [summary, setSummary] = useState<{
    total_assets: number;
    active_assets: number;
    maintenance_assets: number;
    total_value: number;
  } | null>(null);
  const [assets, setAssets] = useState<Asset[]>([]);
  const [facilities, setFacilities] = useState<Array<{ id: string; name: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');

  const [assetModalOpen, setAssetModalOpen] = useState(false);
  const [editingAsset, setEditingAsset] = useState<Asset | null>(null);
  const [assetForm, setAssetForm] = useState({
    facility_id: '',
    name: '',
    code: '',
    description: '',
    asset_type: 'equipment' as AssetType,
    status: 'active' as AssetStatus,
    serial_number: '',
    location: '',
    purchase_date: '',
    purchase_price: '',
    warranty_end_date: '',
    assigned_to: '',
  });

  const loadAll = useCallback(async () => {
    try {
      const [facilitiesRes, assetsRes] = await Promise.all([
        apiGet<Array<{ id: string; name: string }>>('/private/facilities'),
        apiGet<any[]>('/private/facilities/assets'),
      ]);
      const facilityRows = Array.isArray(facilitiesRes) ? facilitiesRes : [];
      const assetRows = Array.isArray(assetsRes) ? assetsRes.map(assetFromApi) : [];
      setFacilities(facilityRows);
      setAssets(assetRows);
      setAssetForm((current) => current.facility_id || !facilityRows.length
        ? current
        : { ...current, facility_id: facilityRows[0].id });
      setSummary({
        total_assets: assetRows.length,
        active_assets: assetRows.filter((asset) => asset.status === 'active').length,
        maintenance_assets: assetRows.filter((asset) => asset.status === 'maintenance').length,
        total_value: assetRows.reduce((total, asset) => total + num(asset.purchase_price), 0),
      });
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Could not load assets data'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  // Asset modal handling
  const handleAssetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingAsset) {
        await apiPatch(`/private/facilities/assets/${editingAsset.id}`, {
          facility_id: assetForm.facility_id,
          asset_tag: assetForm.code,
          name: assetForm.name,
          description: assetForm.description,
          category: assetForm.asset_type,
          status: fromAssetStatus(assetForm.status),
          serialNumber: assetForm.serial_number,
          locationNotes: assetForm.location,
          purchaseDate: assetForm.purchase_date || undefined,
          purchaseCost: assetForm.purchase_price || undefined,
          warrantyExpiry: assetForm.warranty_end_date || undefined,
          assignedTo: assetForm.assigned_to,
        });
        toast.success('Asset updated successfully');
      } else {
        await apiPost('/private/facilities/assets', {
          facility_id: assetForm.facility_id,
          asset_tag: assetForm.code,
          name: assetForm.name,
          description: assetForm.description,
          category: assetForm.asset_type,
          status: fromAssetStatus(assetForm.status),
          serialNumber: assetForm.serial_number,
          locationNotes: assetForm.location,
          purchaseDate: assetForm.purchase_date || undefined,
          purchaseCost: assetForm.purchase_price || undefined,
          warrantyExpiry: assetForm.warranty_end_date || undefined,
          assignedTo: assetForm.assigned_to,
        });
        toast.success('Asset created successfully');
      }
      setAssetModalOpen(false);
      setEditingAsset(null);
      setAssetForm({
        facility_id: facilities[0]?.id || '',
        name: '',
        code: '',
        description: '',
        asset_type: 'equipment',
        status: 'active',
        serial_number: '',
        location: '',
        purchase_date: '',
        purchase_price: '',
        warranty_end_date: '',
        assigned_to: '',
      });
      await loadAll();
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Could not save asset'));
    }
  };

  const openAssetModal = (asset?: Asset) => {
    if (asset) {
      setEditingAsset(asset);
      setAssetForm({
        facility_id: asset.facility_id,
        name: asset.name,
        code: asset.code,
        description: asset.description || '',
        asset_type: asset.asset_type,
        status: asset.status,
        serial_number: asset.serial_number || '',
        location: asset.location || '',
        purchase_date: asset.purchase_date ? asset.purchase_date.split('T')[0] : '',
        purchase_price: asset.purchase_price?.toString() || '',
        warranty_end_date: asset.warranty_end_date ? asset.warranty_end_date.split('T')[0] : '',
        assigned_to: asset.assigned_to || '',
      });
    } else {
      setEditingAsset(null);
      setAssetForm({
        facility_id: facilities[0]?.id || '',
        name: '',
        code: '',
        description: '',
        asset_type: 'equipment',
        status: 'active',
        serial_number: '',
        location: '',
        purchase_date: '',
        purchase_price: '',
        warranty_end_date: '',
        assigned_to: '',
      });
    }
    setAssetModalOpen(true);
  };

  const handleDeleteAsset = async (id: string) => {
    try {
      await apiDelete(`/private/facilities/assets/${id}`);
      toast.success('Asset retired and archived');
      await loadAll();
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Could not delete asset'));
    }
  };

  // Filtered data
  const filteredAssets = useMemo(() => {
    return assets.filter(a => {
      const matchesSearch = a.name.toLowerCase().includes(search.toLowerCase()) ||
                           a.code.toLowerCase().includes(search.toLowerCase()) ||
                           (a.serial_number && a.serial_number.toLowerCase().includes(search.toLowerCase()));
      const matchesStatus = statusFilter ? a.status === statusFilter : a.status !== 'retired';
      const matchesType = !typeFilter || a.asset_type === typeFilter;
      return matchesSearch && matchesStatus && matchesType;
    });
  }, [assets, search, statusFilter, typeFilter]);

  // Columns
  const columns: ColumnDef<Asset>[] = useMemo(() => [
    {
      accessorKey: 'code',
      header: 'Code',
      cell: ({ getValue }) => (
        <span className="font-mono text-xs text-slate-600">{getValue<string>()}</span>
      ),
    },
    {
      accessorKey: 'name',
      header: 'Name',
      cell: ({ getValue }) => <span className="font-medium text-slate-900">{getValue<string>()}</span>,
    },
    {
      accessorKey: 'asset_type',
      header: 'Type',
      cell: ({ getValue }) => {
        const type = getValue<AssetType>();
        return (
          <Badge variant={TYPE_BADGE_TONE[type] || 'outline'}>
            {type.replace('_', ' ')}
          </Badge>
        );
      },
    },
    {
      accessorKey: 'status',
      header: 'Status',
      cell: ({ getValue }) => {
        const status = getValue<AssetStatus>();
        const Icon = status === 'active' ? CheckCircle : status === 'maintenance' ? AlertCircle : XCircle;
        return (
          <Badge variant={STATUS_BADGE_TONE[status] || 'outline'}>
            <Icon className="h-3 w-3 mr-1" />
            {status}
          </Badge>
        );
      },
    },
    {
      accessorKey: 'location',
      header: 'Location',
      cell: ({ getValue }) => <span className="text-slate-500 text-sm">{getValue<string | null>() || '-'}</span>,
    },
    {
      accessorKey: 'purchase_price',
      header: 'Value',
      cell: ({ getValue }) => (
        <span className="font-medium text-slate-900">
          {getValue<number | null>() ? money(getValue<number | null>()) : '-'}
        </span>
      ),
    },
    {
      accessorKey: 'next_maintenance_date',
      header: 'Next Maintenance',
      cell: ({ getValue }) => (
        <span className="text-slate-500 text-sm">{dateLabel(getValue<string | null>())}</span>
      ),
    },
    {
      id: 'actions',
      header: '',
      cell: ({ row }) => (
        <div className="flex gap-2">
          <Button variant="ghost" size="sm" onClick={() => openAssetModal(row.original)}>
            <Edit className="h-4 w-4" />
          </Button>
          <Button variant="ghost" size="sm" onClick={() => handleDeleteAsset(row.original.id)}>
            <Trash2 className="h-4 w-4 text-red-500" />
          </Button>
        </div>
      ),
    },
  ], []);

  const table = useReactTable({
    data: filteredAssets,
    columns,
    getCoreRowModel: getCoreRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
  });

  // Loading state
  if (loading) {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold text-slate-900">Facility Assets</h1>
        </div>
        <SkeletonTable rows={6} />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-slate-900">Facility Assets</h1>
        <Button variant="outline" size="sm" onClick={loadAll}>
          <RefreshCw className="h-4 w-4 mr-2" />
          Refresh
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: 'Total Assets', value: summary?.total_assets ?? 0 },
          { label: 'Active Assets', value: summary?.active_assets ?? 0 },
          { label: 'Needs Maintenance', value: summary?.maintenance_assets ?? 0 },
          { label: 'Total Value', value: summary?.total_value ?? 0 },
        ].map((kpi) => (
          <Card key={kpi.label} className="!rounded-none border-slate-200 bg-white p-3 shadow-none">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              {kpi.label}
            </p>
            <p className="mt-1 text-xl font-bold tabular-nums text-slate-900">
              {typeof kpi.value === 'number' && kpi.label === 'Total Value' ? money(kpi.value) : kpi.value}
            </p>
          </Card>
        ))}
      </div>

      <div className="flex gap-3">
        <div className="flex-1 min-w-64">
          <Input
            placeholder="Search assets by name, code, or serial number..."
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
          {(['active', 'inactive', 'maintenance', 'broken', 'retired'] as AssetStatus[]).map(status => (
            <option key={status} value={status}>
              {status.charAt(0).toUpperCase() + status.slice(1)}
            </option>
          ))}
        </Select>
        <Select
          placeholder="Filter by type..."
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
        >
          <option value="">All Types</option>
          {(['equipment', 'furniture', 'vehicle', 'tool', 'machinery', 'building', 'other'] as AssetType[]).map(type => (
            <option key={type} value={type}>
              {type.replace('_', ' ').charAt(0).toUpperCase() + type.replace('_', ' ').slice(1)}
            </option>
          ))}
        </Select>
      </div>

      <Card className="!rounded-none border-slate-200 bg-white shadow-none">
        <div className="p-4 flex justify-end">
          <Button size="sm" onClick={() => openAssetModal()}>
            <Plus className="h-4 w-4 mr-2" />
            Add Asset
          </Button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-[9px] font-bold uppercase tracking-wider text-slate-500">
                <th className="px-3 py-2 text-left">Code</th>
                <th className="px-3 py-2 text-left">Name</th>
                <th className="px-3 py-2 text-left">Type</th>
                <th className="px-3 py-2 text-left">Status</th>
                <th className="px-3 py-2 text-left">Location</th>
                <th className="px-3 py-2 text-left">Value</th>
                <th className="px-3 py-2 text-left">Next Maintenance</th>
                <th className="px-3 py-2 text-left"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredAssets.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-3 py-4 text-center text-slate-500">
                    No assets found
                  </td>
                </tr>
              ) : (
                table.getRowModel().rows.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50">
                    {row.getVisibleCells().map((cell) => (
                      <td key={cell.id} className="px-3 py-2">
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Asset Modal */}
      <Modal
        isOpen={assetModalOpen}
        onClose={() => {
          setAssetModalOpen(false);
          setEditingAsset(null);
        }}
        title={editingAsset ? 'Edit Asset' : 'New Asset'}
        size="lg"
      >
        <form onSubmit={handleAssetSubmit}>
          <ModalHeader>{editingAsset ? 'Edit Asset' : 'New Asset'}</ModalHeader>
          <ModalBody>
            <div className="space-y-3">
              <Select
                label="Facility"
                value={assetForm.facility_id}
                onChange={(e) => setAssetForm({ ...assetForm, facility_id: e.target.value })}
                required
              >
                <option value="">Select a facility</option>
                {facilities.map((facility) => (
                  <option key={facility.id} value={facility.id}>{facility.name}</option>
                ))}
              </Select>
              <Input
                label="Code"
                name="code"
                value={assetForm.code}
                onChange={(e) => setAssetForm({ ...assetForm, code: e.target.value })}
                required
                placeholder="e.g., AST-001"
              />
              <Input
                label="Name"
                name="name"
                value={assetForm.name}
                onChange={(e) => setAssetForm({ ...assetForm, name: e.target.value })}
                required
                placeholder="Asset name"
              />
              <Input
                label="Description"
                name="description"
                value={assetForm.description}
                onChange={(e) => setAssetForm({ ...assetForm, description: e.target.value })}
                multiline
                rows={2}
                placeholder="Asset description"
              />
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Select
                  label="Asset Type"
                  value={assetForm.asset_type}
                  onChange={(e) => setAssetForm({ ...assetForm, asset_type: e.target.value as AssetType })}
                >
                  {ASSET_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {type.replace('_', ' ')}
                    </option>
                  ))}
                </Select>
                <Select
                  label="Status"
                  value={assetForm.status}
                  onChange={(e) => setAssetForm({ ...assetForm, status: e.target.value as AssetStatus })}
                >
                  {ASSET_STATUSES.map((status) => (
                    <option key={status} value={status}>
                      {status.charAt(0).toUpperCase() + status.slice(1)}
                    </option>
                  ))}
                </Select>
              </div>
              <Input
                label="Serial Number"
                name="serial_number"
                value={assetForm.serial_number}
                onChange={(e) => setAssetForm({ ...assetForm, serial_number: e.target.value })}
                placeholder="Manufacturer serial number"
              />
              <Input
                label="Location"
                name="location"
                value={assetForm.location}
                onChange={(e) => setAssetForm({ ...assetForm, location: e.target.value })}
                placeholder="Current location / room"
              />
              <Input
                label="Purchase Date"
                name="purchase_date"
                type="date"
                value={assetForm.purchase_date}
                onChange={(e) => setAssetForm({ ...assetForm, purchase_date: e.target.value })}
              />
              <Input
                label="Purchase Price"
                name="purchase_price"
                type="number"
                value={assetForm.purchase_price}
                onChange={(e) => setAssetForm({ ...assetForm, purchase_price: e.target.value })}
                placeholder="0.00"
              />
              <Input
                label="Warranty End Date"
                name="warranty_end_date"
                type="date"
                value={assetForm.warranty_end_date}
                onChange={(e) => setAssetForm({ ...assetForm, warranty_end_date: e.target.value })}
              />
              <Input
                label="Assigned To"
                name="assigned_to"
                value={assetForm.assigned_to}
                onChange={(e) => setAssetForm({ ...assetForm, assigned_to: e.target.value })}
                placeholder="Assigned employee/user"
              />
            </div>
          </ModalBody>
          <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
            <Button type="button" variant="ghost" onClick={() => setAssetModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              {editingAsset ? 'Update Asset' : 'Create Asset'}
            </Button>
          </div>
        </form>
      </Modal>

      <Toaster position="top-right" />
    </div>
  );
}
