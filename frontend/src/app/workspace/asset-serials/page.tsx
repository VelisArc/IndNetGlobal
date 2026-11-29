'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Boxes,
  ClipboardList,
  Plus,
  QrCode,
  RefreshCw,
  ShieldAlert,
  Warehouse,
} from 'lucide-react';
import {
  apiErrorMessage,
  apiGet,
  apiPost,
} from '@/lib/api';
import { exportCsv } from '@/lib/export-csv';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge, getStatusBadge } from '@/components/ui/badge';
import { Modal } from '@/components/ui/modal';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { Toaster, toast } from 'sonner';

const STATUSES = [
  { value: 'in_stock', label: 'In stock' },
  { value: 'allocated', label: 'Allocated' },
  { value: 'in_service', label: 'In service' },
  { value: 'scrapped', label: 'Scrapped' },
];

const NEXT_STATUSES: Record<string, string[]> = {
  in_stock: ['allocated', 'scrapped'],
  allocated: ['in_stock', 'in_service', 'scrapped'],
  in_service: ['in_stock', 'scrapped'],
  scrapped: [],
};

export default function AssetSerialPage() {
  const [summary, setSummary] = useState<any>(null);
  const [page, setPage] = useState<{ serials: any[]; total: number }>({
    serials: [],
    total: 0,
  });
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'register' | 'fleet' | 'events'>('register');
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [serialModal, setSerialModal] = useState(false);
  const [moveSerial, setMoveSerial] = useState<any | null>(null);
  const [saving, setSaving] = useState(false);

  const [regForm, setRegForm] = useState({
    mode: 'list' as 'list' | 'generate',
    serials: '',
    count: '10',
    prefix: '',
    sku: '',
    item_name: '',
    warehouse_name: '',
    customer_name: '',
    customer_reference: '',
    manufactured_date: '',
    warranty_months: '',
    source: 'manual',
    notes: '',
  });
  const [moveForm, setMoveForm] = useState({
    status: 'allocated',
    holder: '',
    customer_name: '',
    scrap_reason: '',
    notes: '',
  });

  const fetchAll = useCallback(async () => {
    setLoading(true);
    const [sumRes, listRes] = await Promise.allSettled([
      apiGet<any>('/private/asset-serials/summary'),
      apiGet<{ serials: any[]; total: number }>('/private/asset-serials', {
        ...(status ? { status } : {}),
        ...(search ? { q: search } : {}),
        limit: 100,
      }),
    ]);
    if (sumRes.status === 'fulfilled') setSummary(sumRes.value);
    if (listRes.status === 'fulfilled' && listRes.value) {
      setPage({ serials: listRes.value.serials || [], total: listRes.value.total || 0 });
    }
    setLoading(false);
  }, [status, search]);

  useEffect(() => {
    void fetchAll();
  }, [fetchAll]);

  const register = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const body: any = {
        sku: regForm.sku.trim() || undefined,
        item_name: regForm.item_name.trim(),
        warehouse_name: regForm.warehouse_name.trim() || undefined,
        customer_name: regForm.customer_name.trim() || undefined,
        customer_reference: regForm.customer_reference.trim() || undefined,
        manufactured_date: regForm.manufactured_date || undefined,
        warranty_months: regForm.warranty_months
          ? Number(regForm.warranty_months)
          : undefined,
        source: regForm.source,
        notes: regForm.notes.trim() || undefined,
      };
      if (regForm.mode === 'list') {
        body.serials = regForm.serials
          .split(/[\n,;]+/)
          .map((s) => s.trim())
          .filter(Boolean);
      } else {
        body.count = Number(regForm.count);
        body.prefix = regForm.prefix.trim() || undefined;
      }
      const created = await apiPost<any[]>('/private/asset-serials', body);
      toast.success(`${created.length} serial unit(s) registered`);
      setSerialModal(false);
      setRegForm({
        mode: 'list',
        serials: '',
        count: '10',
        prefix: '',
        sku: '',
        item_name: '',
        warehouse_name: '',
        customer_name: '',
        customer_reference: '',
        manufactured_date: '',
        warranty_months: '',
        source: 'manual',
        notes: '',
      });
      await fetchAll();
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to register serial units'));
    } finally {
      setSaving(false);
    }
  };

  const transition = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!moveSerial) return;
    setSaving(true);
    try {
      await apiPost(`/private/asset-serials/${moveSerial.id}/transition`, {
        status: moveForm.status,
        holder: moveForm.holder.trim() || undefined,
        customer_name: moveForm.customer_name.trim() || undefined,
        scrap_reason: moveForm.scrap_reason.trim() || undefined,
        notes: moveForm.notes.trim() || undefined,
      });
      toast.success(`${moveSerial.serial_number} → ${moveForm.status.replace('_', ' ')}`);
      setMoveSerial(null);
      await fetchAll();
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to update serial'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <Toaster position="top-right" />

      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="text-2xl font-bold text-text">Serial & Asset Tracking</h2>
          <p className="mt-1 text-sm text-text-muted">
            Per-unit lifecycle registry — register, allocate, put into service and scrap, with a
            traceable ledger for warranty and field service.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => void fetchAll()} leftIcon={<RefreshCw className="h-4 w-4" />}>
            Refresh
          </Button>
          <Button
            variant="outline"
            onClick={() =>
              exportCsv('asset-serials.csv', [
                ['Serial', 'SKU', 'Item', 'Status', 'Holder', 'Customer', 'Warranty expiry', 'Warehouse', 'Created'],
                ...page.serials.map((s) => [
                  s.serial_number,
                  s.sku || '',
                  s.item_name,
                  s.status,
                  s.current_holder || '',
                  s.customer_name || '',
                  s.warranty_expiry || '',
                  s.warehouse_name || '',
                  s.created_at,
                ]),
              ])
            }
            leftIcon={<ClipboardList className="h-4 w-4" />}
          >
            Export
          </Button>
          <Button onClick={() => setSerialModal(true)} leftIcon={<Plus className="h-4 w-4" />}>
            Register Serials
          </Button>
        </div>
      </div>

      {summary && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <Card className="p-5">
            <p className="text-xs font-semibold uppercase text-text-muted">Units Tracked</p>
            <p className="mt-1 text-2xl font-bold text-text">{summary.total}</p>
            <p className="mt-1 text-xs text-text-muted">across {summary.by_sku?.length || 0} SKUs</p>
          </Card>
          <Card className="p-5">
            <p className="text-xs font-semibold uppercase text-text-muted">In Stock</p>
            <p className="mt-1 text-2xl font-bold text-success-600">{summary.in_stock}</p>
            <p className="mt-1 text-xs text-text-muted">{summary.allocated} allocated</p>
          </Card>
          <Card className="p-5">
            <p className="text-xs font-semibold uppercase text-text-muted">In Service</p>
            <p className="mt-1 text-2xl font-bold text-primary-700">{summary.in_service}</p>
            <p className="mt-1 text-xs text-text-muted">with customers or employees</p>
          </Card>
          <Card className="p-5">
            <p className="text-xs font-semibold uppercase text-text-muted">Warranty Expiring (60d)</p>
            <p className="mt-1 text-2xl font-bold text-amber-600">{summary.warranty_expiring_60d}</p>
            <p className="mt-1 text-xs text-text-muted">renewal pipeline</p>
          </Card>
          <Card className="p-5">
            <p className="text-xs font-semibold uppercase text-text-muted">Scrap Rate</p>
            <p className="mt-1 text-2xl font-bold text-danger-600">{summary.scrap_rate_pct}%</p>
            <p className="mt-1 text-xs text-text-muted">{summary.scrapped} units scrapped</p>
          </Card>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
        <div className="flex flex-wrap gap-2">
          {[
            { id: 'register' as const, label: 'Fleet Register', icon: Boxes },
            { id: 'fleet' as const, label: 'By SKU', icon: Warehouse },
            { id: 'events' as const, label: 'Coverage Signals', icon: ShieldAlert },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition ${
                tab === t.id ? 'bg-primary-600 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <t.icon className="h-4 w-4" />
              {t.label}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            className="rounded-lg border border-border bg-white px-3 py-2 text-sm"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            <option value="">All statuses</option>
            {STATUSES.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
          <input
            className="w-full max-w-xs rounded-lg border border-border bg-white px-3 py-2 text-sm"
            placeholder="Search serial, item, holder…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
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
      ) : tab === 'register' ? (
        page.serials.length === 0 ? (
          <EmptyState
            icon={<QrCode className="h-8 w-8 text-text-light" />}
            title="No serial units registered"
            description="Register production output, purchased units or imported fleets. Serials power warranty registration and service tickets."
            action={{ label: 'Register Serials', onClick: () => setSerialModal(true) }}
          />
        ) : (
          <Card padding={false} className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-sm">
              <thead>
                <tr className="border-b border-border bg-surface-muted text-left text-xs uppercase text-text-muted">
                  <th className="px-4 py-3">Serial</th>
                  <th className="px-4 py-3">Item</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Holder</th>
                  <th className="px-4 py-3">Warranty</th>
                  <th className="px-4 py-3">Source</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {page.serials.map((s) => (
                  <tr key={s.id} className="border-b border-border last:border-0">
                    <td className="px-4 py-3 font-semibold">{s.serial_number}</td>
                    <td className="px-4 py-3">
                      <p className="font-medium">{s.item_name}</p>
                      {s.sku && <p className="text-xs text-text-muted">{s.sku}</p>}
                    </td>
                    <td className="px-4 py-3">{getStatusBadge(s.status)}</td>
                    <td className="px-4 py-3 text-text-muted">
                      {s.current_holder || '—'}
                      {s.customer_name ? <p className="text-xs">{s.customer_name}</p> : null}
                    </td>
                    <td className="px-4 py-3 text-text-muted">
                      {s.warranty_expiry || '—'}
                    </td>
                    <td className="px-4 py-3 text-text-muted capitalize">{s.source}</td>
                    <td className="px-4 py-3 text-right">
                      {(NEXT_STATUSES[s.status] || []).length > 0 && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setMoveForm({
                              status: NEXT_STATUSES[s.status][0],
                              holder: s.current_holder || '',
                              customer_name: s.customer_name || '',
                              scrap_reason: '',
                              notes: '',
                            });
                            setMoveSerial(s);
                          }}
                        >
                          Move
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        )
      ) : tab === 'fleet' ? (
        <Card padding={false} className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-surface-muted text-left text-xs uppercase text-text-muted">
                <th className="px-4 py-3">SKU</th>
                <th className="px-4 py-3 text-right">Units</th>
                <th className="px-4 py-3 text-right">Share of fleet</th>
              </tr>
            </thead>
            <tbody>
              {(summary?.by_sku || []).map((row: any) => (
                <tr key={row.sku} className="border-b border-border last:border-0">
                  <td className="px-4 py-3 font-medium">{row.sku}</td>
                  <td className="px-4 py-3 text-right">{row.count}</td>
                  <td className="px-4 py-3 text-right">
                    {summary.total ? ((row.count / summary.total) * 100).toFixed(1) : '0.0'}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          <Card className="p-5">
            <h3 className="text-sm font-semibold text-text">Fleet health</h3>
            <ul className="mt-3 space-y-2 text-sm text-text-muted">
              <li className="flex justify-between">
                <span>Units with warranty expiring in 60 days</span>
                <span className="font-semibold text-text">{summary?.warranty_expiring_60d ?? 0}</span>
              </li>
              <li className="flex justify-between">
                <span>Scrap rate across the fleet</span>
                <span className="font-semibold text-text">{summary?.scrap_rate_pct ?? 0}%</span>
              </li>
              <li className="flex justify-between">
                <span>Totals registered</span>
                <span className="font-semibold text-text">{summary?.total ?? 0}</span>
              </li>
            </ul>
            <p className="mt-4 text-xs text-text-muted">
              Coverage signals surface renewal and degradation risk for installed bases.
            </p>
          </Card>
          <Card className="p-5">
            <h3 className="text-sm font-semibold text-text">Lifecycle reference</h3>
            <ul className="mt-3 space-y-2 text-sm text-text-muted">
              {STATUSES.map((s) => (
                <li key={s.value} className="flex items-center justify-between gap-3">
                  <Badge variant={s.value === 'scrapped' ? 'danger' : 'default'}>{s.label}</Badge>
                  <span className="text-right">
                    next: {(NEXT_STATUSES[s.value] || []).map((n) => n.replace('_', ' ')).join(', ') || 'terminal'}
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      )}

      <Modal
        isOpen={serialModal}
        onClose={() => setSerialModal(false)}
        title="Register Serial Units"
        size="lg"
      >
        <form onSubmit={register} className="space-y-4">
          <Select
            label="Registration mode"
            value={regForm.mode}
            options={[
              { value: 'list', label: 'Explicit serial numbers' },
              { value: 'generate', label: 'Generate sequential units' },
            ]}
            onChange={(e) => setRegForm({ ...regForm, mode: e.target.value as any })}
          />
          <div className="grid gap-3 sm:grid-cols-2">
            {regForm.mode === 'list' ? (
              <div className="sm:col-span-2">
                <Textarea
                  label="Serial numbers (one per line)"
                  required
                  rows={4}
                  value={regForm.serials}
                  onChange={(e) => setRegForm({ ...regForm, serials: e.target.value })}
                  placeholder={'SN-2026-0001\nSN-2026-0002'}
                />
              </div>
            ) : (
              <>
                <Input
                  label="Units to generate"
                  type="number"
                  min={1}
                  max={500}
                  required
                  value={regForm.count}
                  onChange={(e) => setRegForm({ ...regForm, count: e.target.value })}
                />
                <Input
                  label="Serial prefix"
                  value={regForm.prefix}
                  onChange={(e) => setRegForm({ ...regForm, prefix: e.target.value })}
                  placeholder="MO-2026-"
                />
              </>
            )}
            <Input
              label="SKU"
              value={regForm.sku}
              onChange={(e) => setRegForm({ ...regForm, sku: e.target.value })}
            />
            <Input
              label="Item name"
              required
              value={regForm.item_name}
              onChange={(e) => setRegForm({ ...regForm, item_name: e.target.value })}
            />
            <Input
              label="Warehouse / location"
              value={regForm.warehouse_name}
              onChange={(e) => setRegForm({ ...regForm, warehouse_name: e.target.value })}
            />
            <Select
              label="Source"
              value={regForm.source}
              options={[
                { value: 'manual', label: 'Manual' },
                { value: 'production', label: 'Production output' },
                { value: 'purchase', label: 'Purchase' },
                { value: 'import', label: 'Import' },
              ]}
              onChange={(e) => setRegForm({ ...regForm, source: e.target.value })}
            />
            <Input
              label="Manufactured date"
              type="date"
              value={regForm.manufactured_date}
              onChange={(e) => setRegForm({ ...regForm, manufactured_date: e.target.value })}
            />
            <Input
              label="Warranty months"
              type="number"
              min={0}
              max={120}
              value={regForm.warranty_months}
              onChange={(e) => setRegForm({ ...regForm, warranty_months: e.target.value })}
            />
            <Input
              label="Customer name"
              value={regForm.customer_name}
              onChange={(e) => setRegForm({ ...regForm, customer_name: e.target.value })}
            />
            <Input
              label="Customer reference"
              value={regForm.customer_reference}
              onChange={(e) => setRegForm({ ...regForm, customer_reference: e.target.value })}
            />
          </div>
          <Textarea
            label="Notes"
            rows={2}
            value={regForm.notes}
            onChange={(e) => setRegForm({ ...regForm, notes: e.target.value })}
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setSerialModal(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={saving}>
              Register
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={!!moveSerial}
        onClose={() => setMoveSerial(null)}
        title={`Move Unit · ${moveSerial?.serial_number || ''}`}
        size="md"
      >
        {moveSerial && (
          <form onSubmit={transition} className="space-y-4">
            <Select
              label="Next status"
              value={moveForm.status}
              options={(NEXT_STATUSES[moveSerial.status] || []).map((s) => ({
                value: s,
                label: s.replace('_', ' ').toUpperCase(),
              }))}
              onChange={(e) => setMoveForm({ ...moveForm, status: e.target.value })}
            />
            <Input
              label="Holder / location"
              value={moveForm.holder}
              onChange={(e) => setMoveForm({ ...moveForm, holder: e.target.value })}
            />
            <Input
              label="Customer name"
              value={moveForm.customer_name}
              onChange={(e) => setMoveForm({ ...moveForm, customer_name: e.target.value })}
            />
            {moveForm.status === 'scrapped' && (
              <Input
                label="Scrap reason"
                required
                value={moveForm.scrap_reason}
                onChange={(e) => setMoveForm({ ...moveForm, scrap_reason: e.target.value })}
              />
            )}
            <Textarea
              label="Notes"
              rows={2}
              value={moveForm.notes}
              onChange={(e) => setMoveForm({ ...moveForm, notes: e.target.value })}
            />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setMoveSerial(null)}>
                Cancel
              </Button>
              <Button type="submit" isLoading={saving}>
                Apply Transition
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}