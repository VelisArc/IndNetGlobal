'use client';

import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  FileText,
  Clock,
  AlertCircle,
  CheckCircle2,
  RefreshCw,
  Plus,
  Save,
  ArrowLeft,
  ExternalLink,
} from '@/components/icons/lucide-fallback';
import {
  apiGet,
  apiPost,
  apiPut,
  apiDelete,
  apiErrorMessage,
} from '@/lib/api';
import * as contractRenewal from '@/lib/contract-renewal';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import {
  SelectTrigger,
  SelectContent,
  SelectItem,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useAuthStore } from '@/stores/auth-store';
import { toast } from 'sonner';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

function statusVariant(status: string) {
  switch (status) {
    case 'draft': return 'default';
    case 'under_review': return 'info';
    case 'quoted': return 'warning';
    case 'approved': return 'success';
    case 'renewed': return 'success';
    case 'auto_renewed': return 'success';
    case 'expired': return 'danger';
    case 'cancelled': return 'danger';
    default: return 'default';
  }
}

function severityVariant(severity: string) {
  switch (severity) {
    case 'critical': return 'danger';
    case 'high': return 'warning';
    case 'medium': return 'info';
    case 'low': return 'default';
    default: return 'default';
  }
}

const RENEWAL_STATUSES = [
  'draft', 'under_review', 'quoted', 'approved', 'renewed', 'expired', 'cancelled', 'auto_renewed',
];
const RENEWAL_TYPES = ['auto', 'manual', 'negotiate'];

export default function ContractRenewalPage() {
  const [orgId] = useState(() => {
    if (typeof window !== 'undefined') return localStorage.getItem('organization_id') || '';
    return '';
  });
  const searchParams = useSearchParams();
  const [renewals, setRenewals] = useState<contractRenewal.ContractRenewal[]>([]);
  const [renewalsTotal, setRenewalsTotal] = useState(0);
  const [alerts, setAlerts] = useState<contractRenewal.ExpiryAlert[]>([]);
  const [dashboard, setDashboard] = useState<contractRenewal.ContractRenewalDashboard | null>(null);
  const [loading, setLoading] = useState(false);
  const [openCreate, setOpenCreate] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [openAlerts, setOpenAlerts] = useState(false);
  const [scanLoading, setScanLoading] = useState(false);

  const createForm = {
    contract_name: '',
    counter_party: '',
    current_expiry_date: '',
    renewal_date: '',
    renewal_type: 'manual' as const,
    notice_period_days: '',
    current_value: '',
    renewal_value: '',
    currency: 'INR',
    renewal_notes: '',
    notified_user_ids: '',
  };

  const load = async () => {
    if (!orgId) return;
    setLoading(true);
    try {
      const [r, a, d] = await Promise.all([
        contractRenewal.crListRenewals(orgId, { page: 1, limit: 50 }),
        contractRenewal.crListExpiryAlerts(orgId, { status: 'open', page: 1, limit: 20 }),
        contractRenewal.crGetDashboard(orgId),
      ]);
      setRenewals(r.data);
      setRenewalsTotal(r.total);
      setAlerts(a.data);
      setDashboard(d);
    } catch (err: any) {
      toast.error(apiErrorMessage(err, 'Failed to load contract renewals'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, [orgId]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orgId) return;
    setLoading(true);
    try {
      await contractRenewal.crCreateRenewal(orgId, {
        ...createForm,
        notice_period_days: createForm.notice_period_days ? Number(createForm.notice_period_days) : undefined,
        current_value: createForm.current_value ? Number(createForm.current_value) : undefined,
        renewal_value: createForm.renewal_value ? Number(createForm.renewal_value) : undefined,
        current_expiry_date: createForm.current_expiry_date || undefined,
        renewal_date: createForm.renewal_date || undefined,
        notified_user_ids: createForm.notified_user_ids
          ? createForm.notified_user_ids.split(',').map((s) => s.trim()).filter(Boolean)
          : undefined,
      });
      setOpenCreate(false);
      toast.success('Contract renewal created');
      load();
    } catch (err: any) {
      toast.error(apiErrorMessage(err, 'Failed to create renewal'));
    } finally {
      setLoading(false);
    }
  };

  const handleTransition = async (id: string, status: string) => {
    if (!orgId) return;
    try {
      await contractRenewal.crTransitionRenewal(orgId, id, { status });
      toast.success(`Renewal moved to ${status}`);
      load();
    } catch (err: any) {
      toast.error(apiErrorMessage(err, 'Transition failed'));
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('Delete this contract renewal?')) return;
    if (!orgId) return;
    try {
      await contractRenewal.crDeleteRenewal(orgId, id);
      toast.success('Renewal deleted');
      load();
    } catch (err: any) {
      toast.error(apiErrorMessage(err, 'Delete failed'));
    }
  };

  const handleScan = async () => {
    if (!orgId) return;
    setScanLoading(true);
    try {
      const res = await contractRenewal.crScanExpiries(orgId, 90);
      toast.success(`Expiry scan complete: ${res.scanned} scanned, ${res.alerts_created} alerts`);
      load();
    } catch (err: any) {
      toast.error(apiErrorMessage(err, 'Scan failed'));
    } finally {
      setScanLoading(false);
    }
  };

  const handleAcknowledge = async (id: string) => {
    if (!orgId) return;
    try {
      await contractRenewal.crAcknowledgeAlert(orgId, id);
      toast.success('Alert acknowledged');
      load();
    } catch (err: any) {
      toast.error(apiErrorMessage(err, 'Acknowledge failed'));
    }
  };

  const handleResolve = async (id: string) => {
    if (!orgId) return;
    try {
      await contractRenewal.crResolveAlert(orgId, id, { note: '' });
      toast.success('Alert resolved');
      load();
    } catch (err: any) {
      toast.error(apiErrorMessage(err, 'Resolve failed'));
    }
  };

  if (!orgId) {
    return <div className="p-6">No organization context.</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Contract Renewals &amp; Expiry</h1>
          <p className="text-text-muted">Track contract expirations, manage renewals, and act on expiry alerts before contracts lapse.</p>
        </div>
        <div className="flex gap-2">
          <Button onClick={handleScan} disabled={scanLoading} size="sm">
            {scanLoading ? 'Scanning...' : <><RefreshCw className="mr-2 h-4 w-4" />Scan for Expiries</>}
          </Button>
          <Button onClick={() => setOpenCreate(true)} size="sm">
            <Plus className="mr-2 h-4 w-4" /> New Renewal
          </Button>
        </div>
      </div>

      {/* Dashboard summary cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card className="p-4">
          <div className="text-text-muted text-sm">Total Renewals</div>
          <div className="text-2xl font-bold">{dashboard?.total_renewals ?? 0}</div>
        </Card>
        <Card className="p-4">
          <div className="text-text-muted text-sm">Open Expiry Alerts</div>
          <div className="text-2xl font-bold">{dashboard?.open_alerts ?? 0}</div>
        </Card>
        <Card className="p-4">
          <div className="text-text-muted text-sm">Critical Alerts</div>
          <div className="text-2xl font-bold text-danger-700">{dashboard?.critical_alerts ?? 0}</div>
        </Card>
        <Card className="p-4">
          <div className="text-text-muted text-sm">Expiring in 30 Days</div>
          <div className="text-2xl font-bold">{dashboard?.expiring_soon ?? 0}</div>
        </Card>
      </div>

      {/* Renewals list */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2">
          <Card>
            <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 border-b pb-4 mb-4">
              <h2 className="text-lg font-semibold">Renewals</h2>
              <div className="flex gap-2">
                <Input placeholder="Search contracts…" className="w-64" />
                <Select defaultValue="status" onValueChange={(v) => { /* filter handled client-side */ }}>
                  <SelectTrigger className="w-36">
                    <SelectValue placeholder="All statuses" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All statuses</SelectItem>
                    {RENEWAL_STATUSES.map((s) => (
                      <SelectItem key={s} value={s}>{s.replace(/_/g, ' ')}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHeaderCell>Contract</TableHeaderCell>
                    <TableHeaderCell>Counter-party</TableHeaderCell>
                    <TableHeaderCell>Expires</TableHeaderCell>
                    <TableHeaderCell>Renewal Date</TableHeaderCell>
                    <TableHeaderCell>Status</TableHeaderCell>
                    <TableHeaderCell>Value</TableHeaderCell>
                    <TableHeaderCell className="text-right">Actions</TableHeaderCell>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading ? (
                    <TableRow><TableCell colSpan={7} className="text-center py-8">Loading…</TableCell></TableRow>
                  ) : renewals.length === 0 ? (
                    <TableRow><TableCell colSpan={7} className="text-center py-8">No contract renewals yet.</TableCell></TableRow>
                  ) : (
                    renewals.map((r) => (
                      <TableRow key={r.id}>
                        <TableCell className="font-medium">{r.contract_name}</TableCell>
                        <TableCell>{r.counter_party || '—'}</TableCell>
                        <TableCell>{r.current_expiry_date ? new Date(r.current_expiry_date).toLocaleDateString() : '—'}</TableCell>
                        <TableCell>{r.renewal_date ? new Date(r.renewal_date).toLocaleDateString() : '—'}</TableCell>
                        <TableCell><Badge variant={statusVariant(r.renewal_status)}>{r.renewal_status.replace(/_/g, ' ')}</Badge></TableCell>
                        <TableCell>{r.renewal_value != null ? `${r.currency} ${Number(r.renewal_value).toLocaleString()}` : '—'}</TableCell>
                        <TableCell className="text-right">
                          <div className="flex gap-1">
                            {r.renewal_status !== 'draft' && (
                              <Button variant="outline" size="sm" onClick={() => handleTransition(r.id, 'approved')} disabled={loading}>Approve</Button>
                            )}
                            {r.renewal_status === 'approved' && (
                              <Button variant="outline" size="sm" onClick={() => handleTransition(r.id, 'renewed')} disabled={loading}>Renew</Button>
                            )}
                            <Button variant="outline" size="sm" onClick={() => handleDelete(r.id)}>Delete</Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </Card>
        </div>

        <div className="lg:col-span-1 space-y-6">
          {/* Expiry alerts */}
          <Card>
            <div className="flex items-center gap-2 mb-3">
              <AlertCircle className="h-5 w-5" />
              <h2 className="text-lg font-semibold">Expiry Alerts</h2>
            </div>
            <div className="space-y-3 max-h-[400px] overflow-y-auto">
              {alerts.length === 0 ? (
                <div className="text-text-muted text-sm text-center py-4">No open alerts.</div>
              ) : (
                alerts.map((a) => (
                  <div key={a.id} className="p-3 border rounded-lg bg-surface-muted/50">
                    <div className="flex justify-between items-start">
                      <div className="flex-1">
                        <div className="flex gap-1 text-xs">
                          <Badge variant={severityVariant(a.severity)}>{a.severity}</Badge>
                          <Badge variant="default">{a.alert_type.replace(/_/g, ' ')}</Badge>
                        </div>
                        <div className="font-medium text-sm">{a.contract_name}</div>
                        <div className="text-xs text-text-muted">{a.message}</div>
                      </div>
                      <div className="flex gap-1">
                        <Button variant="outline" size="sm" onClick={() => handleAcknowledge(a.id)} disabled={loading}>
                          Ack
                        </Button>
                        <Button variant="outline" size="sm" onClick={() => handleResolve(a.id)} disabled={loading}>
                          Resolve
                        </Button>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
            <Button variant="outline" size="sm" onClick={() => setOpenAlerts(true)} className="w-full">
              Manage All Alerts
            </Button>
          </Card>

          {/* Quick create */}
          <Card>
            <Dialog open={openCreate} onOpenChange={setOpenCreate}>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>New Contract Renewal</DialogTitle>
                  <DialogDescription>Register a contract to track its expiry and renewal.</DialogDescription>
                </DialogHeader>
                <form onSubmit={handleCreate} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <label className="text-xs font-medium text-text-muted">Contract Name</label>
                      <Input value={createForm.contract_name} onChange={(e) => { createForm.contract_name = e.target.value; }} required />
                    </div>
                    <div className="space-y-2">
                      <label className="text-xs font-medium text-text-muted">Counter-party</label>
                      <Input value={createForm.counter_party} onChange={(e) => { createForm.counter_party = e.target.value; }} />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <label className="text-xs font-medium text-text-muted">Current Expiry Date</label>
                      <Input type="date" value={createForm.current_expiry_date} onChange={(e) => { createForm.current_expiry_date = e.target.value; }} />
                    </div>
                    <div className="space-y-2">
                      <label className="text-xs font-medium text-text-muted">Renewal Date</label>
                      <Input type="date" value={createForm.renewal_date} onChange={(e) => { createForm.renewal_date = e.target.value; }} />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <label className="text-xs font-medium text-text-muted">Renewal Type</label>
                      <Select value={createForm.renewal_type} onValueChange={(v) => { createForm.renewal_type = v; }}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          {RENEWAL_TYPES.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <label className="text-xs font-medium text-text-muted">Currency</label>
                      <Input value={createForm.currency} onChange={(e) => { createForm.currency = e.target.value; }} />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <label className="text-xs font-medium text-text-muted">Renewal Value</label>
                      <Input type="number" value={createForm.renewal_value} onChange={(e) => { createForm.renewal_value = e.target.value; }} />
                    </div>
                    <div className="space-y-2">
                      <label className="text-xs font-medium text-text-muted">Notice Period (days)</label>
                      <Input type="number" value={createForm.notice_period_days} onChange={(e) => { createForm.notice_period_days = e.target.value; }} />
                    </div>
                  </div>
                  <div className="space-y-2">
                    <label className="text-xs font-medium text-text-muted">Notes</label>
                    <Textarea value={createForm.renewal_notes} onChange={(e) => { createForm.renewal_notes = e.target.value; }} />
                  </div>
                  <DialogFooter>
                    <Button type="button" variant="outline" onClick={() => setOpenCreate(false)}>Cancel</Button>
                    <Button type="submit" disabled={loading}><Save className="mr-2 h-4 w-4" />Create Renewal</Button>
                  </DialogFooter>
                </form>
              </DialogContent>
            </Dialog>
          </Card>
        </div>
      </section>
    </div>
  );
}

function TableHeaderCell({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return <th className={`text-left text-xs font-medium text-text-muted ${className}`}>{children}</th>;
}
