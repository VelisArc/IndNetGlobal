'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { ShieldCheck, Mail, BarChart3, Clock, Plus, RefreshCw, FileText } from '@/components/icons/lucide-fallback';
import { apiErrorMessage } from '@/lib/api';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Modal } from '@/components/ui/modal';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { Toaster, toast } from 'sonner';
import { ediListPartners, ediCreatePartner, ediListTransactions, ediCreateTransaction, ediListMessages, ediCreateMessage, ediGetDashboard } from '@/lib/api';

const STANDARDS = ['x12', 'edifact', 'tradacoms', 'odette'];
const DIRECTIONS = ['inbound', 'outbound'];
const TYPES = ['purchase_order', 'invoice', 'asn', 'functional_ack', 'payment_order', 'remittance_advice', 'inventory_query', 'shipping_schedule'];

interface Dashboard {
  total_partners: number;
  active_partners: number;
  total_transactions: number;
  inbound: number;
  outbound: number;
  pending_messages: number;
  failed_messages: number;
  by_status: Record<string, number>;
  by_type: Record<string, number>;
}

export default function EdiGatewayPage() {
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [partners, setPartners] = useState<any[]>([]);
  const [transactions, setTransactions] = useState<any[]>([]);
  const [messages, setMessages] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'overview' | 'partners' | 'transactions' | 'messages'>('overview');

  const [showPartnerModal, setShowPartnerModal] = useState(false);
  const [partnerForm, setPartnerForm] = useState({ partner_code: '', partner_name: '', standard: 'x12', sender_id: '', receiver_id: '' });
  const [showTransactionModal, setShowTransactionModal] = useState(false);
  const [txnForm, setTxnForm] = useState({ direction: 'outbound', transaction_type: 'purchase_order', standard: 'x12', control_number: '', raw_payload: '' });
  const [showMessageModal, setShowMessageModal] = useState(false);
  const [msgForm, setMsgForm] = useState({ standard: 'x12', message_reference: '', content: '' });

  const loadAll = useCallback(async () => {
    try {
      const [d, p, t, m] = await Promise.all([
        ediGetDashboard('org-1'),
        ediListPartners('org-1'),
        ediListTransactions('org-1', { limit: 50 }),
        ediListMessages('org-1', { limit: 50 }),
      ]);
      setDashboard(d);
      setPartners(p);
      setTransactions(t?.data || []);
      setMessages(m?.data || []);
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Could not load EDI data'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void loadAll(); }, [loadAll]);

  const statCards = [
    { label: 'Trading Partners', value: dashboard?.total_partners ?? 0, icon: ShieldCheck },
    { label: 'Active Partners', value: dashboard?.active_partners ?? 0, icon: ShieldCheck },
    { label: 'Total Transactions', value: dashboard?.total_transactions ?? 0, icon: BarChart3 },
    { label: 'Pending Messages', value: dashboard?.pending_messages ?? 0, icon: Clock },
  ];

  const createPartner = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await ediCreatePartner('org-1', { ...partnerForm, supported_transaction_types: [], is_primary: false });
      toast.success('Partner created');
      setShowPartnerModal(false);
      setPartnerForm({ partner_code: '', partner_name: '', standard: 'x12', sender_id: '', receiver_id: '' });
      await loadAll();
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Could not create partner'));
    }
  };

  const createTransaction = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await ediCreateTransaction('org-1', { ...txnForm });
      toast.success('Transaction created');
      setShowTransactionModal(false);
      setTxnForm({ direction: 'outbound', transaction_type: 'purchase_order', standard: 'x12', control_number: '', raw_payload: '' });
      await loadAll();
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Could not create transaction'));
    }
  };

  const createMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await ediCreateMessage('org-1', { ...msgForm });
      toast.success('Message created');
      setShowMessageModal(false);
      setMsgForm({ standard: 'x12', message_reference: '', content: '' });
      await loadAll();
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Could not create message'));
    }
  };

  return (
    <div className="space-y-6 p-6">
      <Toaster />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">EDI Gateway</h1>
          <p className="text-sm text-slate-500">
            Electronic Data Interchange for B2B documents — X12, EDIFACT, TRADACOMS and ODETTE. Exchange
            purchase orders, invoices, ASNs and remittance advice with trading partners.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => void loadAll()}>
            <RefreshCw className="h-4 w-4" /> Refresh
          </Button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {statCards.map((card) => (
          <Card key={card.label} className="p-4">
            <div className="flex items-center justify-between">
              <span className="text-sm text-slate-500">{card.label}</span>
              <card.icon className="h-4 w-4 text-slate-400" />
            </div>
            <div className="mt-2 text-2xl font-semibold tabular-nums">{card.value}</div>
          </Card>
        ))}
      </div>

      <div className="flex flex-wrap gap-2">
        {(['overview', 'partners', 'transactions', 'messages'] as const).map((item) => (
          <Button key={item} size="sm" variant={tab === item ? 'primary' : 'outline'} onClick={() => setTab(item)}>
            {item.charAt(0).toUpperCase() + item.slice(1)}
          </Button>
        ))}
      </div>

      {loading ? (
        <div className="space-y-3">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
        </div>
      ) : tab === 'overview' ? (
        <div className="grid gap-4 md:grid-cols-3">
          <Card className="p-5">
            <h3 className="mb-3 font-medium">Transactions by Status</h3>
            <div className="space-y-2 text-sm">
              {Object.entries(dashboard?.by_status || {}).map(([status, count]) => (
                <div key={status} className="flex justify-between gap-2">
                  <span className="text-slate-600">{status.replace('_', ' ')}</span>
                  <span className="font-semibold tabular-nums">{count}</span>
                </div>
              ))}
              {Object.keys(dashboard?.by_status || {}).length === 0 && <p className="text-sm text-slate-400">No transactions yet.</p>}
            </div>
          </Card>
          <Card className="p-5">
            <h3 className="mb-3 font-medium">Transactions by Type</h3>
            <div className="space-y-2 text-sm">
              {Object.entries(dashboard?.by_type || {}).map(([type, count]) => (
                <div key={type} className="flex justify-between gap-2">
                  <span className="text-slate-600">{type.replace('_', ' ')}</span>
                  <span className="font-semibold tabular-nums">{count}</span>
                </div>
              ))}
              {Object.keys(dashboard?.by_type || {}).length === 0 && <p className="text-sm text-slate-400">No transactions yet.</p>}
            </div>
          </Card>
          <Card className="p-5">
            <h3 className="mb-3 font-medium">Direction</h3>
            <div className="space-y-2 text-sm">
              <div className="flex justify-between gap-2"><span className="text-slate-600">Inbound</span><span className="font-semibold tabular-nums">{dashboard?.inbound ?? 0}</span></div>
              <div className="flex justify-between gap-2"><span className="text-slate-600">Outbound</span><span className="font-semibold tabular-nums">{dashboard?.outbound ?? 0}</span></div>
            </div>
          </Card>
        </div>
      ) : null}

      {tab === 'partners' && (
        <div className="space-y-3">
          <div className="flex justify-between items-end">
            <h2 className="text-lg font-semibold">Trading Partners</h2>
            <Button onClick={() => setShowPartnerModal(true)}><Plus className="h-4 w-4" /> New Partner</Button>
          </div>
          {partners.length === 0 ? (
            <EmptyState icon={<ShieldCheck className="h-8 w-8" />} title="No trading partners" description="Add a trading partner to begin exchanging EDI documents." />
          ) : (
            <Card className="overflow-hidden">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-[9px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="px-3 py-2 text-left">Partner Code</th>
                    <th className="px-3 py-2 text-left">Name</th>
                    <th className="px-3 py-2 text-left">Standard</th>
                    <th className="px-3 py-2 text-left">Status</th>
                    <th className="px-3 py-2 text-left">Transaction Types</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {partners.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50/50">
                      <td className="px-3 py-2 font-mono text-[11px]">{p.partner_code}</td>
                      <td className="px-3 py-2">{p.partner_name}</td>
                      <td className="px-3 py-2 text-[11px]">{p.standard.toUpperCase()}</td>
                      <td className="px-3 py-2"><Badge variant={p.is_active ? 'default' : 'secondary'}>{p.is_active ? 'Active' : 'Inactive'}</Badge></td>
                      <td className="px-3 py-2 text-[11px] text-slate-500">{p.supported_transaction_types?.join(', ') || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          )}
        </div>
      )}

      {tab === 'transactions' && (
        <div className="space-y-3">
          <div className="flex justify-between items-end">
            <h2 className="text-lg font-semibold">EDI Transactions</h2>
            <Button onClick={() => setShowTransactionModal(true)}><Plus className="h-4 w-4" /> New Transaction</Button>
          </div>
          {transactions.length === 0 ? (
            <EmptyState icon={<FileText className="h-8 w-8" />} title="No transactions" description="Ingest or create an EDI transaction to get started." />
          ) : (
            <Card className="overflow-hidden">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-[9px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="px-3 py-2 text-left">Control #</th>
                    <th className="px-3 py-2 text-left">Type</th>
                    <th className="px-3 py-2 text-left">Direction</th>
                    <th className="px-3 py-2 text-left">Status</th>
                    <th className="px-3 py-2 text-left">Standard</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {transactions.map((t) => (
                    <tr key={t.id} className="hover:bg-slate-50/50">
                      <td className="px-3 py-2 font-mono text-[11px]">{t.control_number || '—'}</td>
                      <td className="px-3 py-2 text-[11px]">{t.transaction_type}</td>
                      <td className="px-3 py-2 text-[11px]">{t.direction}</td>
                      <td className="px-3 py-2"><Badge variant={t.status === 'accepted' ? 'default' : t.status === 'error' ? 'destructive' : 'secondary'}>{t.status}</Badge></td>
                      <td className="px-3 py-2 text-[11px]">{t.standard}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          )}
        </div>
      )}

      {tab === 'messages' && (
        <div className="space-y-3">
          <div className="flex justify-between items-end">
            <h2 className="text-lg font-semibold">EDI Messages</h2>
            <Button onClick={() => setShowMessageModal(true)}><Plus className="h-4 w-4" /> New Message</Button>
          </div>
          {messages.length === 0 ? (
            <EmptyState icon={<Mail className="h-8 w-8" />} title="No messages" description="Create an EDI message for outbound transmission." />
          ) : (
            <Card className="overflow-hidden">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-[9px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="px-3 py-2 text-left">Reference</th>
                    <th className="px-3 py-2 text-left">Standard</th>
                    <th className="px-3 py-2 text-left">Status</th>
                    <th className="px-3 py-2 text-left">Created</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {messages.map((m) => (
                    <tr key={m.id} className="hover:bg-slate-50/50">
                      <td className="px-3 py-2 font-mono text-[11px]">{m.message_reference || '—'}</td>
                      <td className="px-3 py-2 text-[11px]">{m.standard}</td>
                      <td className="px-3 py-2"><Badge variant={m.status === 'sent' || m.status === 'received' ? 'default' : 'secondary'}>{m.status}</Badge></td>
                      <td className="px-3 py-2 text-[11px] text-slate-500">{new Date(m.created_at).toLocaleDateString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          )}
        </div>
      )}

      <Modal isOpen={showPartnerModal} onClose={() => setShowPartnerModal(false)} title="New EDI Trading Partner" size="lg">
        <form onSubmit={createPartner} className="space-y-3">
          <Input label="Partner code" value={partnerForm.partner_code} onChange={(e) => setPartnerForm({ ...partnerForm, partner_code: e.target.value })} required />
          <Input label="Partner name" value={partnerForm.partner_name} onChange={(e) => setPartnerForm({ ...partnerForm, partner_name: e.target.value })} required />
          <Select label="Standard" value={partnerForm.standard} onChange={(e) => setPartnerForm({ ...partnerForm, standard: e.target.value })}>
            {STANDARDS.map((s) => <option key={s} value={s}>{s.toUpperCase()}</option>)}
          </Select>
          <Input label="Sender ID (optional)" value={partnerForm.sender_id} onChange={(e) => setPartnerForm({ ...partnerForm, sender_id: e.target.value })} />
          <Input label="Receiver ID (optional)" value={partnerForm.receiver_id} onChange={(e) => setPartnerForm({ ...partnerForm, receiver_id: e.target.value })} />
          <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
            <Button type="button" variant="ghost" onClick={() => setShowPartnerModal(false)}>Cancel</Button>
            <Button type="submit" variant="primary">Create Partner</Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={showTransactionModal} onClose={() => setShowTransactionModal(false)} title="New EDI Transaction" size="lg">
        <form onSubmit={createTransaction} className="space-y-3">
          <Select label="Direction" value={txnForm.direction} onChange={(e) => setTxnForm({ ...txnForm, direction: e.target.value })}>
            {DIRECTIONS.map((d) => <option key={d} value={d}>{d}</option>)}
          </Select>
          <Select label="Transaction Type" value={txnForm.transaction_type} onChange={(e) => setTxnForm({ ...txnForm, transaction_type: e.target.value })}>
            {TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
          </Select>
          <Select label="Standard" value={txnForm.standard} onChange={(e) => setTxnForm({ ...txnForm, standard: e.target.value })}>
            {STANDARDS.map((s) => <option key={s} value={s}>{s.toUpperCase()}</option>)}
          </Select>
          <Input label="Control number (optional)" value={txnForm.control_number} onChange={(e) => setTxnForm({ ...txnForm, control_number: e.target.value })} />
          <Textarea label="Raw EDI payload (optional)" value={txnForm.raw_payload} onChange={(e) => setTxnForm({ ...txnForm, raw_payload: e.target.value })} rows={4} />
          <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
            <Button type="button" variant="ghost" onClick={() => setShowTransactionModal(false)}>Cancel</Button>
            <Button type="submit" variant="primary">Create Transaction</Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={showMessageModal} onClose={() => setShowMessageModal(false)} title="New EDI Message" size="lg">
        <form onSubmit={createMessage} className="space-y-3">
          <Select label="Standard" value={msgForm.standard} onChange={(e) => setMsgForm({ ...msgForm, standard: e.target.value })}>
            {STANDARDS.map((s) => <option key={s} value={s}>{s.toUpperCase()}</option>)}
          </Select>
          <Input label="Message reference (optional)" value={msgForm.message_reference} onChange={(e) => setMsgForm({ ...msgForm, message_reference: e.target.value })} />
          <Textarea label="Content" value={msgForm.content} onChange={(e) => setMsgForm({ ...msgForm, content: e.target.value })} rows={6} required />
          <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
            <Button type="button" variant="ghost" onClick={() => setShowMessageModal(false)}>Cancel</Button>
            <Button type="submit" variant="primary">Create Message</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
