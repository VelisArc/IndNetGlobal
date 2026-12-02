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
import { Separator } from '@/components/ui/separator';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Select } from '@/components/ui/select';
import { Modal } from '@/components/ui/modal';
import { Plus } from 'lucide-react';
import { toast } from 'sonner';

interface CustomerProfile {
  id: string;
  customer_code: string;
  external_id?: string;
  first_name?: string;
  last_name?: string;
  email?: string;
  phone?: string;
  company?: string;
  segment: string;
  tier: string;
  lifecycle_stage: string;
  total_spend: number;
  order_count: number;
  avg_order_value: number;
  customer_lifetime_value: number;
  churn_risk_score: number;
  tags: string[];
  created_at: string;
  updated_at: string;
}

interface CustomerStats {
  total_customers: number;
  by_segment: Record<string, number>;
  by_tier: Record<string, number>;
  total_spend: number;
  avg_clv: number;
  avg_churn_risk: number;
  new_this_month: number;
  at_risk_count: number;
}

export default function CustomerDataPlatformPage() {
  const [customers, setCustomers] = useState<CustomerProfile[]>([]);
  const [stats, setStats] = useState<CustomerStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [segmentFilter, setSegmentFilter] = useState('');
  const [tierFilter, setTierFilter] = useState('');
  const [search, setSearch] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({ customer_code: '', first_name: '', last_name: '', email: '', company: '', segment: 'enterprise', tier: 'gold' });

  const fetchCustomers = useCallback(async () => {
    const params: Record<string, string> = {};
    if (segmentFilter) params.segment = segmentFilter;
    if (tierFilter) params.tier = tierFilter;
    if (search) params.search = search;

    try {
      const res: any = await apiGet('/private/cdp/customers', params);
      setCustomers(res.customers || []);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to load customers');
    } finally {
      setLoading(false);
    }
  }, [segmentFilter, tierFilter, search]);

  const fetchStats = useCallback(async () => {
    try {
      const res: any = await apiGet('/private/cdp/stats');
      setStats(res);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to load stats');
    }
  }, []);

  useEffect(() => {
    fetchCustomers();
    fetchStats();
  }, [fetchCustomers, fetchStats]);

  const segments = Array.from(new Set(customers.map((c) => c.segment)));
  const tiers = Array.from(new Set(customers.map((c) => c.tier)));

  if (loading) {
    return (
      <div className="p-6">
        <div className="flex items-center justify-between mb-6">
          <h1 className="text-2xl font-bold">Customer Data Platform</h1>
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
          <h1 className="text-2xl font-bold">Customer Data Platform</h1>
          <p className="text-muted-foreground">
            Unified customer profiles, segmentation, and behavioral insights
          </p>
        </div>
        <Button onClick={() => setCreateOpen(true)}>
          <Plus size={18} />
          Add Customer
        </Button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-medium">Total Customers</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {stats?.total_customers || 0}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-medium">Total Spend</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {'₹' + (stats?.total_spend || 0).toLocaleString()}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-medium">Avg CLV</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {'₹' + (stats?.avg_clv || 0).toLocaleString()}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-medium">At Risk</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-destructive">
              {stats?.at_risk_count || 0}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Filters */}
      <Card className="mb-6">
        <CardContent className="p-4">
          <div className="flex flex-wrap gap-4 items-end">
            <div className="flex-1 min-w-[200px]">
              <Label>Segment</Label>
              <Select
                value={segmentFilter}
                onChange={(e) => setSegmentFilter(e.target.value)}
                options={segments.map((s) => ({ value: s, label: s }))}
                placeholder="All segments"
              />
            </div>
            <div className="flex-1 min-w-[200px]">
              <Label>Tier</Label>
              <Select
                value={tierFilter}
                onChange={(e) => setTierFilter(e.target.value)}
                options={tiers.map((t) => ({ value: t, label: t }))}
                placeholder="All tiers"
              />
            </div>
            <div className="flex-1 min-w-[240px]">
              <Label>Search</Label>
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search customers..."
              />
            </div>
            <Button
              onClick={fetchCustomers}
              className="ml-2 h-10"
            >
              Apply
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Customer Table */}
      <Card>
        <CardHeader>
          <CardTitle>Customer Profiles</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Code</TableHead>
                  <TableHead>Name</TableHead>
                  <TableHead>Company</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Segment</TableHead>
                  <TableHead>Tier</TableHead>
                  <TableHead>LTV</TableHead>
                  <TableHead>Churn Risk</TableHead>
                  <TableHead>Orders</TableHead>
                  <TableHead>Updated</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {customers.map((c) => (
                  <TableRow key={c.id}>
                    <TableCell>{c.customer_code}</TableCell>
                    <TableCell>
                      {c.first_name || ''} {c.last_name || ''}
                    </TableCell>
                    <TableCell>{c.company || '-'}</TableCell>
                    <TableCell>{c.email || '-'}</TableCell>
                    <TableCell>
                      <Badge variant="secondary">{c.segment}</Badge>
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline">{c.tier}</Badge>
                    </TableCell>
                    <TableCell>
                      {'₹' + (c.customer_lifetime_value || 0).toLocaleString()}
                    </TableCell>
                    <TableCell>
                      {c.churn_risk_score}%
                    </TableCell>
                    <TableCell>{c.order_count}</TableCell>
                    <TableCell>
                      {new Date(c.updated_at).toLocaleDateString()}
                    </TableCell>
                  </TableRow>
                ))}
                {customers.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={10} className="text-center text-muted-foreground">
                      No customers found
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Add Customer Profile">
        <div className="space-y-3">
          <Input placeholder="Customer code (e.g. CUST-101)" value={form.customer_code} onChange={(e) => setForm({ ...form, customer_code: e.target.value })} />
          <div className="grid grid-cols-2 gap-3">
            <Input placeholder="First name" value={form.first_name} onChange={(e) => setForm({ ...form, first_name: e.target.value })} />
            <Input placeholder="Last name" value={form.last_name} onChange={(e) => setForm({ ...form, last_name: e.target.value })} />
          </div>
          <Input placeholder="Email" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          <Input placeholder="Company" value={form.company} onChange={(e) => setForm({ ...form, company: e.target.value })} />
          <div className="grid grid-cols-2 gap-3">
            <Input placeholder="Segment" value={form.segment} onChange={(e) => setForm({ ...form, segment: e.target.value })} />
            <Input placeholder="Tier" value={form.tier} onChange={(e) => setForm({ ...form, tier: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button
              disabled={creating || !form.customer_code.trim()}
              onClick={async () => {
                setCreating(true);
                try {
                  await apiPost('/private/cdp/customers', form);
                  toast.success('Customer added');
                  setCreateOpen(false);
                  setForm({ customer_code: '', first_name: '', last_name: '', email: '', company: '', segment: 'enterprise', tier: 'gold' });
                  await Promise.all([fetchCustomers(), fetchStats()]);
                } catch (err: any) {
                  toast.error(err?.message || 'Failed to add customer');
                } finally {
                  setCreating(false);
                }
              }}
            >
              {creating ? 'Saving...' : 'Create Customer'}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
