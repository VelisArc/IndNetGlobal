'use client';

import React, { useEffect, useState } from 'react';
import {
  Link2,
  Plus,
  Copy,
  Check,
  XCircle,
  RefreshCw,
  MessageSquare,
  Truck,
  FileText,
  History,
} from '@/components/icons/lucide-fallback';
import { apiGet, apiPost, apiErrorMessage } from '@/lib/api';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Modal } from '@/components/ui/modal';
import { Input } from '@/components/ui/input';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { Toaster, toast } from 'sonner';

interface Invite {
  id: string;
  supplier_name: string;
  contact_email: string;
  label: string;
  permissions: string[];
  status: 'active' | 'revoked';
  access_count: number;
  last_accessed_at: string | null;
  created_at: string;
}

interface Asn {
  id: string;
  supplier_name: string;
  po_number: string;
  carrier_name: string;
  tracking_number: string;
  expected_delivery_date: string | null;
  status: string;
  submitted_by: string;
  created_at: string;
}

interface InvoiceRef {
  id: string;
  supplier_name: string;
  invoice_number: string;
  po_number: string;
  amount: number;
  currency: string;
  status: string;
  submitted_by: string;
  created_at: string;
}

interface Message {
  id: string;
  direction: 'supplier' | 'buyer';
  subject: string;
  body: string;
  author: string;
  read_by_buyer: boolean;
  created_at: string;
}

const PERMISSION_LABELS: Record<string, string> = {
  view_purchase_orders: 'View POs',
  acknowledge_purchase_orders: 'Acknowledge POs',
  submit_asn: 'Submit ASNs',
  submit_invoice_reference: 'Submit invoices',
  messages: 'Messages',
};

const ALL_PERMISSIONS = [
  'view_purchase_orders',
  'acknowledge_purchase_orders',
  'submit_asn',
  'submit_invoice_reference',
  'messages',
];

export default function PortalPage() {
  const [summary, setSummary] = useState<any>(null);
  const [invites, setInvites] = useState<Invite[]>([]);
  const [asns, setAsns] = useState<Asn[]>([]);
  const [invoices, setInvoices] = useState<InvoiceRef[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'invites' | 'asns' | 'invoices' | 'messages'>('invites');
  const [createOpen, setCreateOpen] = useState(false);
  const [revealedToken, setRevealedToken] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const [form, setForm] = useState({
    supplier_name: '',
    contact_email: '',
    label: '',
    permissions: ALL_PERMISSIONS as string[],
  });

  const fetchAll = async () => {
    try {
      const [sumRes, invRes, asnRes, invcRes, msgRes] = await Promise.all([
        apiGet<any>('/private/portal/summary'),
        apiGet<Invite[]>('/private/portal/invites'),
        apiGet<Asn[]>('/private/portal/asns'),
        apiGet<InvoiceRef[]>('/private/portal/invoice-references'),
        apiGet<Message[]>('/private/portal/messages'),
      ]);
      setSummary(sumRes);
      setInvites(Array.isArray(invRes) ? invRes : []);
      setAsns(Array.isArray(asnRes) ? asnRes : []);
      setInvoices(Array.isArray(invcRes) ? invcRes : []);
      setMessages(Array.isArray(msgRes) ? msgRes : []);
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Could not load the supplier portal'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchAll();
  }, []);

  const createInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiPost<any>('/private/portal/invites', {
        supplier_name: form.supplier_name.trim(),
        contact_email: form.contact_email.trim() || undefined,
        label: form.label.trim() || undefined,
        permissions: form.permissions,
      });
      setRevealedToken(res.token || null);
      setCopied(false);
      setCreateOpen(false);
      setForm({ supplier_name: '', contact_email: '', label: '', permissions: ALL_PERMISSIONS });
      toast.success('Supplier portal link created');
      await fetchAll();
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Could not create the invite'));
    }
  };

  const revoke = async (invite: Invite) => {
    if (!window.confirm(`Revoke the portal link for ${invite.supplier_name}?`)) return;
    try {
      await apiPost(`/private/portal/invites/${invite.id}/revoke`, {});
      toast.success('Portal link revoked');
      await fetchAll();
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Could not revoke the invite'));
    }
  };

  const regenerate = async (invite: Invite) => {
    if (!window.confirm(`Issue a new link for ${invite.supplier_name}? The old link stops working.`)) return;
    try {
      const res = await apiPost<any>(`/private/portal/invites/${invite.id}/regenerate`, {});
      setRevealedToken(res.token || null);
      setCopied(false);
      toast.success('New portal link issued');
      await fetchAll();
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Could not regenerate the link'));
    }
  };

  const confirmAsn = async (asn: Asn) => {
    try {
      await apiPost(`/private/portal/asns/${asn.id}/confirm`, {});
      toast.success('ASN confirmed');
      await fetchAll();
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Could not confirm the ASN'));
    }
  };

  const reviewInvoice = async (invoice: InvoiceRef, accept: boolean) => {
    try {
      await apiPost(
        `/private/portal/invoice-references/${invoice.id}/${accept ? 'accept' : 'reject'}`,
        { notes: accept ? 'Accepted' : 'Rejected' },
      );
      toast.success(accept ? 'Invoice reference accepted' : 'Invoice reference rejected');
      await fetchAll();
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Could not review the invoice reference'));
    }
  };

  const replyToSupplier = async (invite: Invite) => {
    const subject = window.prompt(`Reply subject for ${invite.supplier_name}:`);
    if (!subject) return;
    const body = window.prompt('Message:');
    if (!body) return;
    try {
      await apiPost('/private/portal/messages', {
        invite_id: invite.id,
        subject,
        body,
      });
      toast.success('Message sent');
      await fetchAll();
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Could not send the message'));
    }
  };

  const copyLink = async () => {
    if (!revealedToken) return;
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    try {
      await navigator.clipboard.writeText(`${origin}/portal/${revealedToken}`);
      setCopied(true);
      toast.success('Portal link copied');
    } catch {
      toast.error('Could not copy the link');
    }
  };

  const tabCounts: Record<string, number> = {
    invites: invites.length,
    asns: asns.length,
    invoices: invoices.length,
    messages: messages.length,
  };

  if (loading) return <Skeleton className="h-96 w-full" />;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Supplier Portal</h1>
        <p className="mt-1 text-sm text-slate-500">
          Give suppliers a scoped, tokenised view of their purchase orders. They can
          acknowledge POs, submit advance shipping notices and invoice references, and
          message your team — without a workspace account.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: 'Active links', value: summary?.invites?.active ?? 0 },
          { label: 'Pending ASNs', value: summary?.pending_asns ?? 0 },
          { label: 'Invoice references', value: summary?.pending_invoice_references ?? 0 },
          { label: 'Unread messages', value: summary?.unread_supplier_messages ?? 0 },
        ].map((kpi) => (
          <Card key={kpi.label} className="!rounded-none border-slate-200 bg-white p-3 shadow-none">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              {kpi.label}
            </p>
            <p className="mt-1 text-xl font-bold tabular-nums text-slate-900">{kpi.value}</p>
          </Card>
        ))}
      </div>

      {revealedToken ? (
        <Card className="!rounded-none border-emerald-300 bg-emerald-50 p-3 shadow-none">
          <p className="text-sm font-bold text-emerald-800">New supplier portal link</p>
          <p className="mt-1 text-[11px] text-emerald-700">
            Copy it now — the full token is shown only once.
          </p>
          <div className="mt-2 flex gap-2">
            <Input readOnly value={`${typeof window !== 'undefined' ? window.location.origin : ''}/portal/${revealedToken}`} className="font-mono text-xs" />
            <Button variant="outline" onClick={copyLink} leftIcon={copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}>
              {copied ? 'Copied' : 'Copy'}
            </Button>
          </div>
        </Card>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        {([
          ['invites', 'Supplier links'],
          ['asns', 'Advance shipping'],
          ['invoices', 'Invoice references'],
          ['messages', 'Messages'],
        ] as const).map(([key, label]) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className={`px-3 py-1.5 text-xs font-bold uppercase tracking-wider ${
              tab === key ? 'bg-slate-900 text-white' : 'border border-slate-200 text-slate-500 hover:text-slate-900'
            } rounded-none`}
          >
            {label} ({tabCounts[key]})
          </button>
        ))}
        <Button className="ml-auto" variant="primary" onClick={() => setCreateOpen(true)} leftIcon={<Plus className="h-4 w-4" />}>
          New supplier link
        </Button>
      </div>

      {tab === 'invites' ? (
        invites.length === 0 ? (
          <EmptyState
            icon={<Link2 className="h-8 w-8" />}
            title="No supplier links yet"
            description="Create a scoped portal link for a supplier to start receiving acknowledgements."
          />
        ) : (
          <Card className="!rounded-none border-slate-200 bg-white shadow-none">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-[9px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="px-3 py-2 text-left">Supplier</th>
                    <th className="px-3 py-2 text-left">Permissions</th>
                    <th className="px-3 py-2 text-left">Status</th>
                    <th className="px-3 py-2 text-left">Accesses</th>
                    <th className="px-3 py-2 text-left">Last seen</th>
                    <th className="px-3 py-2 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {invites.map((invite) => (
                    <tr key={invite.id}>
                      <td className="px-3 py-2">
                        <p className="font-semibold text-slate-900">{invite.supplier_name}</p>
                        <p className="text-[11px] text-slate-500">
                          {invite.contact_email || invite.label || 'portal link'}
                        </p>
                      </td>
                      <td className="px-3 py-2">
                        <div className="flex flex-wrap gap-1">
                          {invite.permissions.map((p) => (
                            <Badge key={p} variant="secondary">
                              {PERMISSION_LABELS[p] || p}
                            </Badge>
                          ))}
                        </div>
                      </td>
                      <td className="px-3 py-2">
                        <Badge variant={invite.status === 'active' ? 'success' : 'secondary'}>
                          {invite.status}
                        </Badge>
                      </td>
                      <td className="px-3 py-2 tabular-nums text-slate-900">{invite.access_count}</td>
                      <td className="px-3 py-2 text-slate-500">
                        {invite.last_accessed_at
                          ? new Date(invite.last_accessed_at).toLocaleString('en-IN')
                          : '—'}
                      </td>
                      <td className="px-3 py-2 text-right">
                        <div className="flex justify-end gap-1">
                          <Button size="sm" variant="ghost" onClick={() => replyToSupplier(invite)} leftIcon={<MessageSquare className="h-3.5 w-3.5" />}>
                            Message
                          </Button>
                          <Button size="sm" variant="ghost" onClick={() => regenerate(invite)} leftIcon={<RefreshCw className="h-3.5 w-3.5" />}>
                            Reissue
                          </Button>
                          {invite.status === 'active' ? (
                            <Button size="sm" variant="ghost" onClick={() => revoke(invite)} leftIcon={<XCircle className="h-3.5 w-3.5" />}>
                              Revoke
                            </Button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )
      ) : null}

      {tab === 'asns' ? (
        asns.length === 0 ? (
          <EmptyState
            icon={<Truck className="h-8 w-8" />}
            title="No advance shipping notices"
            description="Supplier-submitted ASNs appear here for confirmation."
          />
        ) : (
          <Card className="!rounded-none border-slate-200 bg-white shadow-none">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-[9px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="px-3 py-2 text-left">Supplier</th>
                    <th className="px-3 py-2 text-left">PO</th>
                    <th className="px-3 py-2 text-left">Carrier / tracking</th>
                    <th className="px-3 py-2 text-left">Expected delivery</th>
                    <th className="px-3 py-2 text-left">Status</th>
                    <th className="px-3 py-2 text-left">Submitted</th>
                    <th className="px-3 py-2 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {asns.map((asn) => (
                    <tr key={asn.id}>
                      <td className="px-3 py-2 font-semibold text-slate-900">{asn.supplier_name}</td>
                      <td className="px-3 py-2 font-mono text-[11px] text-slate-500">{asn.po_number}</td>
                      <td className="px-3 py-2 text-slate-500">
                        {asn.carrier_name || '—'}
                        {asn.tracking_number ? (
                          <span className="block font-mono text-[11px]">{asn.tracking_number}</span>
                        ) : null}
                      </td>
                      <td className="px-3 py-2 text-slate-500">
                        {asn.expected_delivery_date
                          ? new Date(asn.expected_delivery_date).toLocaleDateString('en-IN')
                          : '—'}
                      </td>
                      <td className="px-3 py-2">
                        <Badge variant={asn.status === 'confirmed' ? 'success' : asn.status === 'submitted' ? 'secondary' : 'destructive'}>
                          {asn.status}
                        </Badge>
                      </td>
                      <td className="px-3 py-2 text-slate-500">{new Date(asn.created_at).toLocaleDateString('en-IN')}</td>
                      <td className="px-3 py-2 text-right">
                        {asn.status === 'submitted' ? (
                          <Button size="sm" variant="primary" onClick={() => confirmAsn(asn)}>
                            Confirm
                          </Button>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )
      ) : null}

      {tab === 'invoices' ? (
        invoices.length === 0 ? (
          <EmptyState
            icon={<FileText className="h-8 w-8" />}
            title="No invoice references"
            description="Supplier-submitted invoice references appear here for review."
          />
        ) : (
          <Card className="!rounded-none border-slate-200 bg-white shadow-none">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-[9px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="px-3 py-2 text-left">Supplier</th>
                    <th className="px-3 py-2 text-left">Invoice</th>
                    <th className="px-3 py-2 text-left">PO</th>
                    <th className="px-3 py-2 text-right">Amount</th>
                    <th className="px-3 py-2 text-left">Status</th>
                    <th className="px-3 py-2 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {invoices.map((invoice) => (
                    <tr key={invoice.id}>
                      <td className="px-3 py-2 font-semibold text-slate-900">{invoice.supplier_name}</td>
                      <td className="px-3 py-2 font-mono text-[11px] text-slate-500">{invoice.invoice_number}</td>
                      <td className="px-3 py-2 font-mono text-[11px] text-slate-500">{invoice.po_number || '—'}</td>
                      <td className="px-3 py-2 text-right tabular-nums text-slate-900">
                        {invoice.currency} {Number(invoice.amount).toLocaleString('en-IN')}
                      </td>
                      <td className="px-3 py-2">
                        <Badge
                          variant={
                            invoice.status === 'accepted'
                              ? 'success'
                              : invoice.status === 'rejected'
                                ? 'destructive'
                                : 'secondary'
                          }
                        >
                          {invoice.status}
                        </Badge>
                      </td>
                      <td className="px-3 py-2 text-right">
                        {invoice.status === 'submitted' ? (
                          <div className="flex justify-end gap-1">
                            <Button size="sm" variant="primary" onClick={() => reviewInvoice(invoice, true)}>
                              Accept
                            </Button>
                            <Button size="sm" variant="ghost" onClick={() => reviewInvoice(invoice, false)}>
                              Reject
                            </Button>
                          </div>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )
      ) : null}

      {tab === 'messages' ? (
        messages.length === 0 ? (
          <EmptyState
            icon={<MessageSquare className="h-8 w-8" />}
            title="No messages"
            description="Messages exchanged through supplier portal links appear here."
          />
        ) : (
          <div className="space-y-2">
            {messages.map((message) => (
              <Card
                key={message.id}
                className={`!rounded-none border-slate-200 bg-white p-3 shadow-none ${
                  message.direction === 'supplier' && !message.read_by_buyer ? 'border-l-4 border-l-slate-900' : ''
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-slate-900">{message.subject}</p>
                    <p className="text-[11px] text-slate-500">
                      {message.author} · {message.direction === 'supplier' ? 'Supplier' : 'Your team'} ·{' '}
                      {new Date(message.created_at).toLocaleString('en-IN')}
                    </p>
                  </div>
                  <Badge variant={message.direction === 'supplier' ? 'secondary' : 'outline'}>
                    {message.direction}
                  </Badge>
                </div>
                <p className="mt-2 whitespace-pre-wrap text-xs text-slate-600">{message.body}</p>
              </Card>
            ))}
          </div>
        )
      ) : null}

      <Modal
        isOpen={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create supplier portal link"
        size="lg"
      >
        <form onSubmit={createInvite} className="space-y-3">
          <Input
            label="Supplier name"
            value={form.supplier_name}
            onChange={(e) => setForm({ ...form, supplier_name: e.target.value })}
            required
          />
          <Input
            label="Contact email (optional)"
            type="email"
            value={form.contact_email}
            onChange={(e) => setForm({ ...form, contact_email: e.target.value })}
          />
          <Input
            label="Internal label (optional)"
            value={form.label}
            onChange={(e) => setForm({ ...form, label: e.target.value })}
          />
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Permissions</p>
            <div className="mt-1 space-y-1">
              {ALL_PERMISSIONS.map((permission) => (
                <label key={permission} className="flex items-center gap-2 text-sm text-slate-700">
                  <input
                    type="checkbox"
                    checked={form.permissions.includes(permission)}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        permissions: e.target.checked
                          ? [...form.permissions, permission]
                          : form.permissions.filter((p) => p !== permission),
                      })
                    }
                  />
                  {PERMISSION_LABELS[permission] || permission}
                </label>
              ))}
            </div>
          </div>
          <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
            <Button type="button" variant="ghost" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              Create link
            </Button>
          </div>
        </form>
      </Modal>

      <Toaster position="top-right" />
    </div>
  );
}