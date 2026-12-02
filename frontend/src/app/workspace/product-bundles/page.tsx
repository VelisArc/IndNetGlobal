'use client';

import { useState, useEffect, useCallback } from 'react';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { apiGet, apiPost } from '@/lib/api';
import { Skeleton } from '@/components/ui/skeleton';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/form';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Select } from '@/components/ui/select';
import { Modal } from '@/components/ui/modal';
import { Plus } from 'lucide-react';
import { toast } from 'sonner';

interface BundleDefinition {
  id: string;
  bundle_code: string;
  name: string;
  description?: string;
  bundle_type: string;
  status: string;
  is_published: boolean;
  min_quantity: number;
  max_quantity?: number;
  bundle_price?: number;
  discount_value: number;
  components: Array<{
    id: string;
    component_product_id: string;
    component_name: string;
    component_sku?: string;
    requirement: string;
    default_quantity: number;
    min_quantity: number;
    max_quantity?: number;
    sort_order: number;
    is_substitutable: boolean;
  }>;
  created_at: string;
  updated_at: string;
}

interface BundleStats {
  total_bundles: number;
  active_bundles: number;
  draft_bundles: number;
  published_bundles: number;
  total_orders: number;
  total_revenue: number;
  avg_order_value: number;
}

export default function ProductBundlesPage() {
  const [bundles, setBundles] = useState<BundleDefinition[]>([]);
  const [stats, setStats] = useState<BundleStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [search, setSearch] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({ bundle_code: '', name: '', description: '', bundle_type: 'fixed', bundle_price: '0', discount_value: '0' });

  const fetchBundles = useCallback(async () => {
    const params: Record<string, string> = {};
    if (statusFilter) params.status = statusFilter;
    if (typeFilter) params.bundle_type = typeFilter;
    if (search) params.search = search;

    try {
      const res: any = await apiGet('/private/bundles', params);
      setBundles(res.bundles || []);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to load bundles');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, typeFilter, search]);

  const fetchStats = useCallback(async () => {
    try {
      const res: any = await apiGet('/private/bundles/stats');
      setStats(res);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to load stats');
    }
  }, []);

  useEffect(() => {
    fetchBundles();
    fetchStats();
  }, [fetchBundles, fetchStats]);

  const statuses = Array.from(new Set(bundles.map((b) => b.status)));
  const types = Array.from(new Set(bundles.map((b) => b.bundle_type)));

  if (loading) {
    return (
      <div className="p-6">
        <div className="flex items-center justify-between mb-6">
          <h1 className="text-2xl font-bold">Product Bundles</h1>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <Card key={i}>
              <CardContent className="h-24 flex items-center justify-center">
                <Skeleton className="w-full h-8" />
              </CardContent>
            </Card>
          ))}
        </div>
        <div className="mt-6">
          <Skeleton className="h-64 w-full" />
        </div>
      </div>
    );
  }

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold">Product Bundles & Kits</h1>
          <p className="text-muted-foreground">
            Create fixed, mix-and-match, and configurable product bundles
          </p>
        </div>
        <Button onClick={() => setCreateOpen(true)}>
          <Plus size={18} />
          Create Bundle
        </Button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-medium">Total Bundles</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {stats?.total_bundles || 0}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-medium">Active Bundles</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {stats?.active_bundles || 0}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-medium">Published</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {stats?.published_bundles || 0}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-medium">Total Revenue</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {'₹' + (stats?.total_revenue || 0).toLocaleString()}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Filters */}
      <Card className="mb-6">
        <CardContent className="p-4">
          <div className="flex flex-wrap gap-4 items-end">
            <div className="flex-1 min-w-[200px]">
              <Label>Status</Label>
              <Select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                options={statuses.map((s) => ({ value: s, label: s }))}
                placeholder="All statuses"
              />
            </div>
            <div className="flex-1 min-w-[200px]">
              <Label>Bundle Type</Label>
              <Select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
                options={types.map((t) => ({ value: t, label: t }))}
                placeholder="All types"
              />
            </div>
            <div className="flex-1 min-w-[240px]">
              <Label>Search</Label>
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search bundles..."
              />
            </div>
            <Button
              onClick={fetchBundles}
              className="ml-2 h-10"
            >
              Apply
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Bundle Table */}
      <Card>
        <CardHeader>
          <CardTitle>Bundle Definitions</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Code</TableHead>
                  <TableHead>Name</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Published</TableHead>
                  <TableHead>Price</TableHead>
                  <TableHead>Discount</TableHead>
                  <TableHead>Components</TableHead>
                  <TableHead>Updated</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {bundles.map((b) => (
                  <TableRow key={b.id}>
                    <TableCell>{b.bundle_code}</TableCell>
                    <TableCell>{b.name}</TableCell>
                    <TableCell>
                      <Badge variant="secondary">{b.bundle_type}</Badge>
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline">{b.status}</Badge>
                    </TableCell>
                    <TableCell>
                      {b.is_published ? 'Yes' : 'No'}
                    </TableCell>
                    <TableCell>
                      {b.bundle_price ? '₹' + b.bundle_price.toLocaleString() : '-'}
                    </TableCell>
                    <TableCell>
                      {b.discount_value > 0 ? b.discount_value + '%' : '-'}
                    </TableCell>
                    <TableCell>{b.components.length}</TableCell>
                    <TableCell>
                      {new Date(b.updated_at).toLocaleDateString()}
                    </TableCell>
                  </TableRow>
                ))}
                {bundles.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={9} className="text-center text-muted-foreground">
                      No bundles found
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create Product Bundle">
        <div className="space-y-3">
          <Input placeholder="Bundle code (e.g. BND-001)" value={form.bundle_code} onChange={(e) => setForm({ ...form, bundle_code: e.target.value })} />
          <Input placeholder="Bundle name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <Input placeholder="Description" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          <div className="grid grid-cols-2 gap-3">
            <Input placeholder="Price" type="number" value={form.bundle_price} onChange={(e) => setForm({ ...form, bundle_price: e.target.value })} />
            <Input placeholder="Discount (%)" type="number" value={form.discount_value} onChange={(e) => setForm({ ...form, discount_value: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button
              disabled={creating || !form.bundle_code.trim() || !form.name.trim()}
              onClick={async () => {
                setCreating(true);
                try {
                  await apiPost('/private/bundles', {
                    ...form,
                    bundle_price: Number(form.bundle_price) || 0,
                    discount_value: Number(form.discount_value) || 0,
                  });
                  toast.success('Bundle created');
                  setCreateOpen(false);
                  setForm({ bundle_code: '', name: '', description: '', bundle_type: 'fixed', bundle_price: '0', discount_value: '0' });
                  await Promise.all([fetchBundles(), fetchStats()]);
                } catch (err: any) {
                  toast.error(err?.message || 'Failed to create bundle');
                } finally {
                  setCreating(false);
                }
              }}
            >
              {creating ? 'Saving...' : 'Create Bundle'}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
