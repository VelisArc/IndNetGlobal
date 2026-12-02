'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  UserPlus,
  FileText,
  Truck,
  FileEdit,
  RefreshCw,
  Plus,
  Download,
  AlertTriangle,
  ShieldCheck,
} from '@/components/icons/lucide-fallback';
import { apiGet, apiPost, apiPatch, apiErrorMessage } from '@/lib/api';
import { exportCsv } from '@/lib/export-csv';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Modal } from '@/components/ui/modal';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton, SkeletonTable } from '@/components/ui/skeleton';
import { Toaster, toast } from 'sonner';

type UserRole = 'vendor_admin' | 'vendor_user' | 'vendor_viewer';
type UserStatus = 'active' | 'invited' | 'suspended' | 'deactivated';
type InvoiceStatus = 'draft' | 'submitted' | 'under_review' | 'approved' | 'paid' | 'rejected';

interface VendorUser {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
  status: UserStatus;
  supplier_id: string | null;
  login_count: number;
  last_login_at: Date | null;
  created_at: string;
}

interface VendorInvoice {
  id: string;
  invoice_number: string;
  supplier_id: string;
  status: InvoiceStatus;
  invoice_date: string | null;
  due_date: string | null;
  currency: string;
  subtotal: number;
  tax_amount: number;
  grand_total: number;
  po_number: string;
  line_items: Array<{ description: string; quantity: number; unit_price: number; total_amount: number }>;
  invoice_file_url: string;
  rejection_reason: string;
  created_at: string;
}

interface PoAck {
  id: string;
  po_number: string;
  supplier_id: string;
  status: 'pending' | 'acknowledged' | 'rejected';
  acknowledged_date: string | null;
  expected_delivery_date: string | null;
  acknowledgement_notes: string;
  created_at: string;
}

interface CatalogRequest {
  id: string;
  product_name: string;
  supplier_id: string;
  sku: string;
  unit_price: number;
  status: 'draft' | 'submitted' | 'under_review' | 'approved' | 'rejected';
  created_at: string;
}

interface VendorPortalSummary {
  total_portal_users: number;
  active_portal_users: number;
  invited_portal_users: number;
  total_invoices: number;
  submitted_invoices: number;
  approved_invoices: number;
  paid_invoices: number;
  pending_po_acks: number;
  acknowledged_po_acks: number;
  total_catalog_requests: number;
  pending_catalog_requests: number;
}

const USER_STATUS_TONE: Record<UserStatus, 'default' | 'success' | 'outline' | 'destructive' | 'secondary'> = {
  active: 'success',
  invited: 'outline',
  suspended: 'destructive',
  deactivated: 'secondary',
};

const INVOICE_STATUS_TONE: Record<InvoiceStatus, 'default' | 'success' | 'outline' | 'destructive' | 'secondary'> = {
  draft: 'outline',
  submitted: 'secondary',
  under_review: 'outline',
  approved: 'success',
  paid: 'success',
  rejected: 'destructive',
};

const num = (value: unknown): number => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

const money = (value: unknown): string => {
  const amount = num(value);
  try {
    return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(amount);
  } catch {
    return `INR ${amount.toLocaleString('en-IN')}`;
  }
};

export default function VendorPortalPage() {
  const [summary, setSummary] = useState<VendorPortalSummary | null>(null);
  const [users, setUsers] = useState<VendorUser[]>([]);
  const [invoices, setInvoices] = useState<VendorInvoice[]>([]);
  const [poAcks, setPoAcks] = useState<PoAck[]>([]);
  const [catalogRequests, setCatalogRequests] = useState<CatalogRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'users' | 'invoices' | 'po-acks' | 'catalog'>('users');
  const [userModal, setUserModal] = useState(false);
  const [invoiceModal, setInvoiceModal] = useState(false);
  const [poAckModal, setPoAckModal] = useState(false);
  const [catalogModal, setCatalogModal] = useState(false);
  const [saving, setSaving] = useState(false);

  const emptyUser = { email: '', full_name: '', role: 'vendor_user' as UserRole, supplier_id: '' };
  const [userForm, setUserForm] = useState(emptyUser);

  const emptyInvoice = {
    supplier_id: '',
    invoice_number: '',
    invoice_date: '',
    due_date: '',
    currency: 'INR',
    po_number: '',
    line_items: [{ description: '', quantity: '1', unit_price: '0', gst_rate: '18' }],
    invoice_file_url: '',
  };
  const [invoiceForm, setInvoiceForm] = useState(emptyInvoice);

  const loadAll = useCallback(async () => {
    try {
      const [sumRes, userRes, invRes, poRes, catRes] = await Promise.all([
        apiGet<VendorPortalSummary>('/private/vendor-portal/summary'),
        apiGet<VendorUser[]>('/private/vendor-portal/users'),
        apiGet<VendorInvoice[]>('/private/vendor-portal/invoices'),
        apiGet<PoAck[]>('/private/vendor-portal/po-acks'),
        apiGet<CatalogRequest[]>('/private/vendor-portal/catalog-requests'),
      ]);
      setSummary(sumRes || null);
      setUsers(Array.isArray(userRes) ? userRes : []);
      setInvoices(Array.isArray(invRes) ? invRes : []);
      setPoAcks(Array.isArray(poRes) ? poRes : []);
      setCatalogRequests(Array.isArray(catRes) ? catRes : []);
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Could not load vendor portal data'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const inviteUser = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    try {
      await apiPost('/private/vendor-portal/users/invite', {
        email: userForm.email,
        full_name: userForm.full_name,
        role: userForm.role,
        supplier_id: userForm.supplier_id || undefined,
      });
      toast.success('Vendor user invited');
      setUserModal(false);
      setUserForm(emptyUser);
      await loadAll();
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to invite vendor user'));
    } finally {
      setSaving(false);
    }
  };

  const toggleUserStatus = async (user: VendorUser, action: 'activate' | 'deactivate') => {
    setSaving(true);
    try {
      await apiPost(`/private/vendor-portal/users/${user.id}/${action === 'activate' ? 'activate' : 'deactivate'}`);
      toast.success(`User ${action === 'activate' ? 'activated' : 'deactivated'}`);
      await loadAll();
    } catch (err) {
      toast.error(apiErrorMessage(err, `Failed to ${action} user`));
    } finally {
      setSaving(false);
    }
  };

  const submitInvoice = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    try {
      await apiPost('/private/vendor-portal/invoices', {
        supplier_id: invoiceForm.supplier_id,
        invoice_number: invoiceForm.invoice_number,
        invoice_date: invoiceForm.invoice_date || undefined,
        due_date: invoiceForm.due_date || undefined,
        currency: invoiceForm.currency,
        po_number: invoiceForm.po_number,
        line_items: invoiceForm.line_items.map((li) => ({
          description: li.description,
          quantity: Number(li.quantity) || 0,
          unit_price: Number(li.unit_price) || 0,
          gst_rate: Number(li.gst_rate) || 0,
        })),
        invoice_file_url: invoiceForm.invoice_file_url,
      });
      toast.success('Invoice submitted');
      setInvoiceModal(false);
      setInvoiceForm(emptyInvoice);
      await loadAll();
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to submit invoice'));
    } finally {
      setSaving(false);
    }
  };

  const approveInvoice = async (id: string) => {
    setSaving(true);
    try {
      await apiPost(`/private/vendor-portal/invoices/${id}/approve`);
      toast.success('Invoice approved');
      await loadAll();
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to approve invoice'));
    } finally {
      setSaving(false);
    }
  };

  const rejectInvoice = async (id: string) => {
    const reason = window.prompt('Rejection reason:');
    if (!reason) return;
    setSaving(true);
    try {
      await apiPost(`/private/vendor-portal/invoices/${id}/reject`, { reason });
      toast.success('Invoice rejected');
      await loadAll();
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to reject invoice'));
    } finally {
      setSaving(false);
    }
  };

  const acknowledgePo = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    try {
      await apiPost('/private/vendor-portal/po-acks', {});
      toast.success('PO acknowledged');
      setPoAckModal(false);
      await loadAll();
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to acknowledge PO'));
    } finally {
      setSaving(false);
    }
  };

  const submitCatalogRequest = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    try {
      await apiPost('/private/vendor-portal/catalog-requests', {});
      toast.success('Catalog request submitted');
      setCatalogModal(false);
      await loadAll();
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to submit catalog request'));
    } finally {
      setSaving(false);
    }
  };

  const exportUsers = () => {
    if (!users.length) { toast.error('No users to export'); return; }
    exportCsv('vendor-users.csv', [
      ['Email', 'Full Name', 'Role', 'Status', 'Supplier ID'],
      ...users.map((u) => [u.email, u.full_name, u.role, u.status, u.supplier_id || '-']),
    ]);
  };

  const exportInvoices = () => {
    if (!invoices.length) { toast.error('No invoices to export'); return; }
    exportCsv('vendor-invoices.csv', [
      ['Invoice #', 'Status', 'Supplier', 'Grand Total', 'PO #', 'Date'],
      ...invoices.map((i) => [i.invoice_number, i.status, i.supplier_id, i.grand_total, i.po_number, i.invoice_date || '-']),
    ]);
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-12 w-full" />
        <SkeletonTable rows={6} />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <Toaster position="top-right" />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Vendor Self-Service Portal</h1>
          <p className="mt-1 text-sm text-slate-500">
            Manage vendor users, submit invoices, acknowledge POs, and request catalog updates.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" leftIcon={<RefreshCw className="h-4 w-4" />} onClick={loadAll}>Refresh</Button>
          <Button variant="outline" leftIcon={<Download className="h-4 w-4" />} onClick={exportUsers}>Export Users</Button>
          <Button variant="outline" leftIcon={<Download className="h-4 w-4" />} onClick={exportInvoices}>Export Invoices</Button>
          <Button onClick={() => setUserModal(true)} leftIcon={<UserPlus className="h-4 w-4" />}>Invite User</Button>
        </div>
      </div>

      {summary && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {[
            { label: 'Portal Users', value: summary.total_portal_users, icon: ShieldCheck },
            { label: 'Active', value: summary.active_portal_users, icon: ShieldCheck },
            { label: 'Invited', value: summary.invited_portal_users, icon: AlertTriangle },
            { label: 'Invoices', value: summary.total_invoices, icon: FileText },
            { label: 'Pending PO Acks', value: summary.pending_po_acks, icon: Truck },
          ].map((kpi) => (
            <Card key={kpi.label} className="p-4">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{kpi.label}</p>
              <p className="mt-1 text-xl font-bold tabular-nums text-slate-900">{kpi.value}</p>
            </Card>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div className="flex flex-wrap gap-2">
          {[['users', 'Users'], ['invoices', 'Invoices'], ['po-acks', 'PO Ack'], ['catalog', 'Catalog'] as const].map(
            ([key, label]) => (
              <button
                key={key}
                onClick={() => setTab(key as 'users' | 'invoices' | 'po-acks' | 'catalog')}
                className={`px-3 py-1.5 text-xs font-bold uppercase tracking-wider rounded-none ${
                  tab === key ? 'bg-slate-900 text-white' : 'border border-slate-200 text-slate-500 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            )
          )}
        </div>
      </div>

      {tab === 'users' ? (
        <div className="space-y-3">
          {users.length === 0 ? (
            <EmptyState icon={<UserPlus className="h-8 w-8" />} title="No vendor users" description="Invite your first vendor user to the portal." action={<Button onClick={() => setUserModal(true)} leftIcon={<UserPlus className="h-4 w-4" />}>Invite User</Button>} />
          ) : (
            <Card className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-[9px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="px-4 py-3 text-left">Email</th>
                    <th className="px-4 py-3 text-left">Full Name</th>
                    <th className="px-4 py-3 text-left">Role</th>
                    <th className="px-4 py-3 text-left">Status</th>
                    <th className="px-4 py-3 text-left">Supplier</th>
                    <th className="px-4 py-3 text-right">Logins</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {users.map((u) => (
                    <tr key={u.id}>
                      <td className="px-4 py-3 font-medium">{u.email}</td>
                      <td className="px-4 py-3 text-text-muted">{u.full_name}</td>
                      <td className="px-4 py-3 text-text-muted">{u.role}</td>
                      <td className="px-4 py-3"><Badge variant={USER_STATUS_TONE[u.status] || 'default'}>{u.status}</Badge></td>
                      <td className="px-4 py-3 text-text-muted">{u.supplier_id || '-'}</td>
                      <td className="px-4 py-3 text-right">{u.login_count}</td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex justify-end gap-1">
                          {u.status === 'invited' && (
                            <Button size="sm" variant="outline" onClick={() => toggleUserStatus(u, 'activate')}>Activate</Button>
                          )}
                          {u.status === 'active' && (
                            <Button size="sm" variant="outline" onClick={() => toggleUserStatus(u, 'deactivate')}>Deactivate</Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          )}
        </div>
      ) : null}

      {tab === 'invoices' ? (
        <div className="space-y-3">
          {invoices.length === 0 ? (
            <EmptyState icon={<FileText className="h-8 w-8" />} title="No vendor invoices" description="Submit your first vendor invoice." action={<Button onClick={() => setInvoiceModal(true)} leftIcon={<Plus className="h-4 w-4" />}>Submit Invoice</Button>} />
          ) : (
            <Card className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-[9px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="px-4 py-3 text-left">Invoice #</th>
                    <th className="px-4 py-3 text-left">Status</th>
                    <th className="px-4 py-3 text-left">Supplier</th>
                    <th className="px-4 py-3 text-right">Grand Total</th>
                    <th className="px-4 py-3 text-left">PO #</th>
                    <th className="px-4 py-3 text-left">Date</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {invoices.map((inv) => (
                    <tr key={inv.id}>
                      <td className="px-4 py-3 font-medium">{inv.invoice_number}</td>
                      <td className="px-4 py-3"><Badge variant={INVOICE_STATUS_TONE[inv.status] || 'default'}>{inv.status}</Badge></td>
                      <td className="px-4 py-3 text-text-muted">{inv.supplier_id}</td>
                      <td className="px-4 py-3 text-right">{money(inv.grand_total)}</td>
                      <td className="px-4 py-3 text-text-muted">{inv.po_number || '-'}</td>
                      <td className="px-4 py-3 text-text-muted">{inv.invoice_date || '-'}</td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex justify-end gap-1">
                          {inv.status === 'submitted' || inv.status === 'under_review' ? (
                            <>
                              <Button size="sm" variant="primary" onClick={() => approveInvoice(inv.id)}>Approve</Button>
                              <Button size="sm" variant="outline" onClick={() => rejectInvoice(inv.id)}>Reject</Button>
                            </>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          )}
        </div>
      ) : null}

      {tab === 'po-acks' ? (
        <div className="space-y-3">
          {poAcks.length === 0 ? (
            <EmptyState icon={<Truck className="h-8 w-8" />} title="No PO acknowledgements" description="Acknowledge POs sent by your buyers." action={<Button onClick={() => setPoAckModal(true)} leftIcon={<Plus className="h-4 w-4" />}>Acknowledge PO</Button>} />
          ) : (
            <Card className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-[9px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="px-4 py-3 text-left">PO #</th>
                    <th className="px-4 py-3 text-left">Supplier</th>
                    <th className="px-4 py-3 text-left">Status</th>
                    <th className="px-4 py-3 text-left">Expected Delivery</th>
                    <th className="px-4 py-3 text-left">Created</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {poAcks.map((ack) => (
                    <tr key={ack.id}>
                      <td className="px-4 py-3 font-medium">{ack.po_number}</td>
                      <td className="px-4 py-3 text-text-muted">{ack.supplier_id}</td>
                      <td className="px-4 py-3"><Badge variant={ack.status === 'acknowledged' ? 'success' : 'outline'}>{ack.status}</Badge></td>
                      <td className="px-4 py-3 text-text-muted">{ack.expected_delivery_date || '-'}</td>
                      <td className="px-4 py-3 text-text-muted">{ack.created_at}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          )}
        </div>
      ) : null}

      {tab === 'catalog' ? (
        <div className="space-y-3">
          {catalogRequests.length === 0 ? (
            <EmptyState icon={<FileEdit className="h-8 w-8" />} title="No catalog requests" description="Submit catalog update requests for review." action={<Button onClick={() => setCatalogModal(true)} leftIcon={<Plus className="h-4 w-4" />}>Submit Request</Button>} />
          ) : (
            <Card className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-[9px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="px-4 py-3 text-left">Product</th>
                    <th className="px-4 py-3 text-left">SKU</th>
                    <th className="px-4 py-3 text-left">Supplier</th>
                    <th className="px-4 py-3 text-right">Unit Price</th>
                    <th className="px-4 py-3 text-left">Status</th>
                    <th className="px-4 py-3 text-left">Created</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {catalogRequests.map((cr) => (
                    <tr key={cr.id}>
                      <td className="px-4 py-3 font-medium">{cr.product_name}</td>
                      <td className="px-4 py-3 text-text-muted">{cr.sku || '-'}</td>
                      <td className="px-4 py-3 text-text-muted">{cr.supplier_id}</td>
                      <td className="px-4 py-3 text-right">{money(cr.unit_price)}</td>
                      <td className="px-4 py-3"><Badge variant={cr.status === 'approved' ? 'success' : cr.status === 'rejected' ? 'destructive' : 'outline'}>{cr.status}</Badge></td>
                      <td className="px-4 py-3 text-text-muted">{cr.created_at}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          )}
        </div>
      ) : null}

      {/* Invite User Modal */}
      <Modal isOpen={userModal} onClose={() => setUserModal(false)} title="Invite Vendor User" size="md">
        <form onSubmit={inviteUser} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Input label="Email" value={userForm.email} onChange={(e) => setUserForm({ ...userForm, email: e.target.value })} required />
            <Input label="Full Name" value={userForm.full_name} onChange={(e) => setUserForm({ ...userForm, full_name: e.target.value })} required />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Select label="Role" value={userForm.role} onChange={(e) => setUserForm({ ...userForm, role: e.target.value as UserRole })} required>
              <option value="vendor_admin">Vendor Admin</option>
              <option value="vendor_user">Vendor User</option>
              <option value="vendor_viewer">Vendor Viewer</option>
            </Select>
            <Input label="Supplier ID (optional)" value={userForm.supplier_id} onChange={(e) => setUserForm({ ...userForm, supplier_id: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setUserModal(false)}>Cancel</Button>
            <Button type="submit" variant="primary" isLoading={saving}>Invite User</Button>
          </div>
        </form>
      </Modal>

      {/* Submit Invoice Modal */}
      <Modal isOpen={invoiceModal} onClose={() => setInvoiceModal(false)} title="Submit Vendor Invoice" size="lg">
        <form onSubmit={submitInvoice} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Input label="Supplier ID" value={invoiceForm.supplier_id} onChange={(e) => setInvoiceForm({ ...invoiceForm, supplier_id: e.target.value })} required />
            <Input label="Invoice Number" value={invoiceForm.invoice_number} onChange={(e) => setInvoiceForm({ ...invoiceForm, invoice_number: e.target.value })} required />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Input label="Invoice Date" type="date" value={invoiceForm.invoice_date} onChange={(e) => setInvoiceForm({ ...invoiceForm, invoice_date: e.target.value })} />
            <Input label="Due Date" type="date" value={invoiceForm.due_date} onChange={(e) => setInvoiceForm({ ...invoiceForm, due_date: e.target.value })} />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Input label="Currency" value={invoiceForm.currency} onChange={(e) => setInvoiceForm({ ...invoiceForm, currency: e.target.value })} />
            <Input label="PO Number" value={invoiceForm.po_number} onChange={(e) => setInvoiceForm({ ...invoiceForm, po_number: e.target.value })} />
          </div>
          <div className="border-t border-slate-200 pt-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3">Line Items</h4>
            <div className="space-y-2">
              {invoiceForm.line_items.map((li, index) => (
                <div key={index} className="grid gap-2 sm:grid-cols-4 border border-slate-200 p-2 rounded">
                  <Input label="Description" value={li.description} onChange={(e) => setInvoiceForm({ ...invoiceForm, line_items: invoiceForm.line_items.map((l, i) => i === index ? { ...l, description: e.target.value } : l) })} />
                  <Input label="Qty" type="number" value={li.quantity} onChange={(e) => setInvoiceForm({ ...invoiceForm, line_items: invoiceForm.line_items.map((l, i) => i === index ? { ...l, quantity: e.target.value } : l) })} />
                  <Input label="Unit Price" type="number" step="0.01" value={li.unit_price} onChange={(e) => setInvoiceForm({ ...invoiceForm, line_items: invoiceForm.line_items.map((l, i) => i === index ? { ...l, unit_price: e.target.value } : l) })} />
                  <Input label="GST %" type="number" step="0.01" value={li.gst_rate} onChange={(e) => setInvoiceForm({ ...invoiceForm, line_items: invoiceForm.line_items.map((l, i) => i === index ? { ...l, gst_rate: e.target.value } : l) })} />
                </div>
              ))}
              <Button type="button" variant="outline" size="sm" onClick={() => setInvoiceForm({ ...invoiceForm, line_items: [...invoiceForm.line_items, { description: '', quantity: '1', unit_price: '0', gst_rate: '18' }] })}>+ Add Line Item</Button>
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setInvoiceModal(false)}>Cancel</Button>
            <Button type="submit" variant="primary" isLoading={saving}>Submit Invoice</Button>
          </div>
        </form>
      </Modal>

      {/* Acknowledge PO Modal */}
      <Modal isOpen={poAckModal} onClose={() => setPoAckModal(false)} title="Acknowledge Purchase Order" size="md">
        <form onSubmit={acknowledgePo} className="space-y-4">
          <Input label="PO Number" required />
          <Input label="Expected Delivery Date" type="date" />
          <Textarea label="Acknowledgement Notes" rows={2} />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setPoAckModal(false)}>Cancel</Button>
            <Button type="submit" variant="primary" isLoading={saving}>Acknowledge PO</Button>
          </div>
        </form>
      </Modal>

      {/* Catalog Request Modal */}
      <Modal isOpen={catalogModal} onClose={() => setCatalogModal(false)} title="Submit Catalog Update Request" size="md">
        <form onSubmit={submitCatalogRequest} className="space-y-4">
          <Input label="Product Name" required />
          <Input label="SKU" />
          <Input label="Unit Price" type="number" step="0.01" />
          <Textarea label="Description" rows={2} />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setCatalogModal(false)}>Cancel</Button>
            <Button type="submit" variant="primary" isLoading={saving}>Submit Request</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
