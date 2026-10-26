'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  ChevronRight,
  MapPin,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { apiDelete, apiGet, apiPost, apiPut } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Modal } from '@/components/ui/modal';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/ui/empty-state';
import { Toaster, toast } from 'sonner';
import {
  AdminPageHeader,
  AdminTableHead,
  AdminTableShell,
  StatusPill,
  errorMessage,
} from '@/components/admin/admin-ui';

interface GeoEntity {
  id: string;
  type: string;
  name: string;
  parent_id?: string | null;
  code?: string | null;
  center_lat?: number | null;
  center_lng?: number | null;
  is_active: boolean;
  created_at: string;
}

const GEO_TYPES = ['country', 'state', 'district', 'city', 'area', 'pincode', 'parcel'];

const fieldClass =
  'w-full border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-slate-400';

const nextType = (depth: number) => GEO_TYPES[Math.min(depth, GEO_TYPES.length - 1)];

export default function AdminGeoPage() {
  const [path, setPath] = useState<GeoEntity[]>([]);
  const [items, setItems] = useState<GeoEntity[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshKey, setRefreshKey] = useState(0);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<GeoEntity | null>(null);
  const [form, setForm] = useState<Record<string, any>>({});

  const parent = path.length > 0 ? path[path.length - 1] : null;

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiGet<GeoEntity[]>('/geo/hierarchy', parent ? { parentId: parent.id } : undefined);
      setItems(Array.isArray(data) ? data : []);
    } catch (error) {
      toast.error(errorMessage(error, 'Failed to load geo hierarchy'));
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [parent?.id, refreshKey]);

  useEffect(() => {
    load();
  }, [load]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      type: nextType(path.length),
      name: '',
      code: '',
      center_lat: '',
      center_lng: '',
      is_active: true,
    });
    setModalOpen(true);
  };

  const openEdit = (entity: GeoEntity) => {
    setEditing(entity);
    setForm({
      type: entity.type,
      name: entity.name,
      code: entity.code || '',
      center_lat: entity.center_lat ?? '',
      center_lng: entity.center_lng ?? '',
      is_active: entity.is_active,
    });
    setModalOpen(true);
  };

  const saveEntity = async () => {
    if (!String(form.name || '').trim()) {
      toast.error('Location name is required');
      return;
    }
    const lat = form.center_lat === '' ? undefined : Number(form.center_lat);
    const lng = form.center_lng === '' ? undefined : Number(form.center_lng);
    if (lat !== undefined && (!Number.isFinite(lat) || lat < -90 || lat > 90)) {
      toast.error('Latitude must be between -90 and 90');
      return;
    }
    if (lng !== undefined && (!Number.isFinite(lng) || lng < -180 || lng > 180)) {
      toast.error('Longitude must be between -180 and 180');
      return;
    }

    setSaving(true);
    try {
      if (editing) {
        await apiPut(`/geo/entities/${editing.id}`, {
          type: form.type,
          name: String(form.name).trim(),
          code: form.code || null,
          center_lat: lat ?? null,
          center_lng: lng ?? null,
          is_active: form.is_active !== false,
        });
        toast.success('Location updated');
      } else {
        await apiPost('/geo/entities', {
          type: form.type,
          name: String(form.name).trim(),
          parent_id: parent?.id,
          code: form.code || undefined,
          center_lat: lat,
          center_lng: lng,
        });
        toast.success('Location created');
      }
      setModalOpen(false);
      setRefreshKey((key) => key + 1);
    } catch (error) {
      toast.error(errorMessage(error, 'Failed to save location'));
    } finally {
      setSaving(false);
    }
  };

  const removeEntity = async (entity: GeoEntity) => {
    if (!window.confirm(`Delete “${entity.name}”? Child locations and listings must be removed first.`)) {
      return;
    }
    setDeletingId(entity.id);
    try {
      await apiDelete(`/geo/entities/${entity.id}`);
      toast.success('Location deleted');
      setRefreshKey((key) => key + 1);
    } catch (error) {
      toast.error(errorMessage(error, 'Failed to delete location'));
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-4">
      <Toaster position="top-right" />
      <AdminPageHeader
        title="Geo hierarchy"
        description="Countries, states, districts, cities and parcels used by geo-commerce."
        action={
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setRefreshKey((key) => key + 1)}
              leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
              className="!rounded-none"
            >
              Refresh
            </Button>
            <Button
              size="sm"
              onClick={openCreate}
              leftIcon={<Plus className="h-3.5 w-3.5" />}
              className="!rounded-none"
            >
              {parent ? `Add ${nextType(path.length)}` : 'Add country'}
            </Button>
          </div>
        }
      />

      <Card className="!rounded-none border-slate-200 shadow-none" padding={false}>
        <div className="flex flex-wrap items-center gap-1 border-b border-slate-100 p-3 text-[11px] font-bold">
          <button
            type="button"
            onClick={() => setPath([])}
            className={`px-2 py-1 ${path.length === 0 ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'}`}
          >
            World
          </button>
          {path.map((entity, index) => (
            <React.Fragment key={entity.id}>
              <ChevronRight className="h-3 w-3 text-slate-300" />
              <button
                type="button"
                onClick={() => setPath(path.slice(0, index + 1))}
                className={`px-2 py-1 ${
                  index === path.length - 1 ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {entity.name}
              </button>
            </React.Fragment>
          ))}
        </div>

        {loading ? (
          <div className="space-y-2 p-3">
            {[1, 2, 3].map((i) => (
              <Skeleton key={i} variant="card" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <EmptyState
            icon={<MapPin className="h-8 w-8 text-slate-300" />}
            title={parent ? `No child locations under ${parent.name}` : 'No geo hierarchy yet'}
            description={
              parent
                ? 'Add the next level of geography to enable listings here.'
                : 'Start by adding a country. Listings need a geo entity before they can be published.'
            }
            action={{ label: parent ? `Add ${nextType(path.length)}` : 'Add country', onClick: openCreate }}
          />
        ) : (
          <AdminTableShell>
            <table className="w-full text-left text-xs">
              <AdminTableHead>
                <th className="p-3 pl-4">Name</th>
                <th className="p-3">Type</th>
                <th className="p-3">Code</th>
                <th className="p-3">Coordinates</th>
                <th className="p-3">Status</th>
                <th className="p-3 pr-4 text-right">Actions</th>
              </AdminTableHead>
              <tbody className="divide-y divide-slate-100">
                {items.map((entity) => (
                  <tr key={entity.id} className="hover:bg-slate-50/60">
                    <td className="p-3 pl-4">
                      <button
                        type="button"
                        className="text-left font-bold text-slate-900 hover:underline"
                        onClick={() => setPath([...path, entity])}
                      >
                        {entity.name}
                      </button>
                    </td>
                    <td className="p-3 uppercase text-slate-500">{entity.type}</td>
                    <td className="p-3 font-mono text-[11px] text-slate-500">{entity.code || '—'}</td>
                    <td className="p-3 text-[11px] tabular-nums text-slate-500">
                      {entity.center_lat != null && entity.center_lng != null
                        ? `${Number(entity.center_lat).toFixed(3)}, ${Number(entity.center_lng).toFixed(3)}`
                        : '—'}
                    </td>
                    <td className="p-3">
                      <StatusPill status={entity.is_active ? 'active' : 'suspended'} />
                    </td>
                    <td className="p-3 pr-4">
                      <div className="flex items-center justify-end gap-1">
                        <Button
                          size="sm"
                          variant="outline"
                          className="!rounded-none !px-2 !py-1 !text-[10px]"
                          onClick={() => setPath([...path, entity])}
                          leftIcon={<ChevronRight className="h-3 w-3" />}
                        >
                          Open
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          className="!rounded-none !px-2 !py-1 !text-[10px]"
                          onClick={() => openEdit(entity)}
                        >
                          <Pencil className="h-3 w-3" />
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          className="!rounded-none !border-red-200 !px-2 !py-1 !text-[10px] !text-red-600 hover:!bg-red-50"
                          isLoading={deletingId === entity.id}
                          onClick={() => removeEntity(entity)}
                        >
                          <Trash2 className="h-3 w-3" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </AdminTableShell>
        )}
      </Card>

      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit ${editing.name}` : parent ? `Add ${nextType(path.length)} under ${parent.name}` : 'Add country'}
        size="md"
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-[11px] font-bold text-slate-600">
            Name
            <input
              className={`${fieldClass} mt-1`}
              value={form.name || ''}
              onChange={(event) => setForm({ ...form, name: event.target.value })}
            />
          </label>
          <label className="text-[11px] font-bold text-slate-600">
            Type
            <select
              className={`${fieldClass} mt-1`}
              value={form.type || ''}
              onChange={(event) => setForm({ ...form, type: event.target.value })}
            >
              {GEO_TYPES.map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
          </label>
          <label className="text-[11px] font-bold text-slate-600">
            Code (ISO / postal)
            <input
              className={`${fieldClass} mt-1`}
              value={form.code || ''}
              onChange={(event) => setForm({ ...form, code: event.target.value })}
            />
          </label>
          <label className="text-[11px] font-bold text-slate-600">
            Latitude
            <input
              type="number"
              step="any"
              className={`${fieldClass} mt-1`}
              value={form.center_lat ?? ''}
              onChange={(event) => setForm({ ...form, center_lat: event.target.value })}
            />
          </label>
          <label className="text-[11px] font-bold text-slate-600">
            Longitude
            <input
              type="number"
              step="any"
              className={`${fieldClass} mt-1`}
              value={form.center_lng ?? ''}
              onChange={(event) => setForm({ ...form, center_lng: event.target.value })}
            />
          </label>
          {editing && (
            <label className="flex items-center gap-2 text-[11px] font-bold text-slate-600">
              <input
                type="checkbox"
                checked={form.is_active !== false}
                onChange={(event) => setForm({ ...form, is_active: event.target.checked })}
              />
              Active
            </label>
          )}
        </div>
        <div className="mt-5 flex justify-end gap-2 border-t border-slate-100 pt-3">
          <Button variant="outline" size="sm" className="!rounded-none" onClick={() => setModalOpen(false)}>
            Cancel
          </Button>
          <Button size="sm" className="!rounded-none" isLoading={saving} onClick={saveEntity}>
            {editing ? 'Save changes' : 'Create location'}
          </Button>
        </div>
      </Modal>
    </div>
  );
}
