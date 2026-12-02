'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Plus,
  RefreshCw,
  Shield,
  Database,
  Link,
  FileText,
  BarChart3,
  Clock,
  AlertCircle,
  CheckCircle,
  X,
  Search,
  Copy,
  Download,
  Upload,
} from '@/components/icons/lucide-fallback';
import { Toaster, toast } from 'sonner';
import { apiGet, apiPost, apiErrorMessage } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTrigger } from '@/components/ui/dialog';
import { DialogTitle } from '@/components/ui/dialog';

type EdiProtocol = 'x12' | 'edifact';
type EdiPartnerStatus = 'active' | 'inactive' | 'pending' | 'suspended';
type EdiDirection = 'inbound' | 'outbound';
type EdiInterchangeStatus = 'received' | 'processing' | 'processed' | 'failed' | 'acknowledged';
type EdiTransactionStatus = 'pending' | 'mapped' | 'internal_created' | 'failed';

interface EdiPartner {
  id: string;
  organizationId: string;
  partnerCode: string;
  name: string;
  contactName?: string | null;
  contactEmail?: string | null;
  protocol: EdiProtocol;
  senderId: string;
  receiverId: string;
  status: EdiPartnerStatus;
  createdAt: string;
  updatedAt: string;
}

interface EdiInterchange {
  id: string;
  organizationId: string;
  partnerId: string;
  partnerName?: string;
  direction: EdiDirection;
  protocol: string;
  controlNumber: string;
  status: EdiInterchangeStatus;
  receivedAt?: string | null;
  processedAt?: string | null;
  ackSent: boolean;
  createdAt: string;
}

interface EdiTransaction {
  id: string;
  interchangeId: string;
  transactionType: string;
  transactionControlNumber: string;
  status: EdiTransactionStatus;
  createdAt: string;
}

interface EdiStats {
  totalPartners: number;
  activePartners: number;
  totalInterchanges: number;
  pendingInterchanges: number;
  failedInterchanges: number;
  totalTransactions: number;
}

const STATUS_BADGE: Record<string, { label: string; variant: string }> = {
  active: { label: 'Active', variant: 'default' },
  inactive: { label: 'Inactive', variant: 'secondary' },
  pending: { label: 'Pending', variant: 'warning' },
  suspended: { label: 'Suspended', variant: 'destructive' },
  received: { label: 'Received', variant: 'default' },
  processing: { label: 'Processing', variant: 'warning' },
  processed: { label: 'Processed', variant: 'default' },
  failed: { label: 'Failed', variant: 'destructive' },
  acknowledged: { label: 'Acknowledged', variant: 'default' },
  pending_tx: { label: 'Pending', variant: 'secondary' },
  mapped: { label: 'Mapped', variant: 'default' },
  internal_created: { label: 'Internal Created', variant: 'default' },
};

const STATUS_ICON: Record<string, typeof CheckCircle> = {
  active: CheckCircle,
  inactive: X,
  pending: Clock,
  suspended: AlertCircle,
  received: FileText,
  processing: RefreshCw,
  processed: CheckCircle,
  failed: AlertCircle,
  acknowledged: Shield,
};

export default function EdiPage() {
  const [partners, setPartners] = useState<EdiPartner[]>([]);
  const [interchanges, setInterchanges] = useState<EdiInterchange[]>([]);
  const [transactions, setTransactions] = useState<EdiTransaction[]>([]);
  const [stats, setStats] = useState<EdiStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  /* Forms */
  const [openAddPartner, setOpenAddPartner] = useState(false);
  const [partnerForm, setPartnerForm] = useState({
    partnerCode: '',
    name: '',
    contactName: '',
    contactEmail: '',
    protocol: 'x12' as EdiProtocol,
    senderId: '',
    receiverId: '',
    status: 'pending' as EdiPartnerStatus,
  });
  const [openParse, setOpenParse] = useState(false);
  const [parsePayload, setParsePayload] = useState('');
  const [openGenerate, setOpenGenerate] = useState(false);
  const [genTransactionType, setGenTransactionType] = useState('850');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [pRes, iRes, tRes, sRes] = await Promise.all([
        apiGet<{ data: EdiPartner[]; total: number }>('/private/edi/partners?limit=50'),
        apiGet<{ data: EdiInterchange[]; total: number }>('/private/edi/interchanges?limit=50'),
        apiGet<{ data: EdiTransaction[]; total: number }>('/private/edi/transactions?limit=50'),
        apiGet<EdiStats>('/private/edi/stats'),
      ]);
      setPartners(Array.isArray(pRes?.data) ? pRes.data : []);
      setInterchanges(Array.isArray(iRes?.data) ? iRes.data : []);
      setTransactions(Array.isArray(tRes?.data) ? tRes.data : []);
      setStats(sRes);
    } catch (caught) {
      setError(apiErrorMessage(caught, 'Could not load EDI data.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const handleCreatePartner = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiPost<EdiPartner>('/private/edi/partners', partnerForm);
      setOpenAddPartner(false);
      setPartnerForm({
        partnerCode: '', name: '', contactName: '', contactEmail: '',
        protocol: 'x12', senderId: '', receiverId: '', status: 'pending',
      });
      void load();
      toast.success('EDI partner created');
    } catch (caught) {
      toast.error(apiErrorMessage(caught, 'Failed to create partner.'));
    }
  };

  const handleParse = async () => {
    try {
      const res = await apiPost<{ interchangeId: string; controlNumber: string; transactionCount: number }>(
        '/private/edi/parse',
        { partnerId: partners[0]?.id || '', protocol: 'x12', payload: parsePayload, autoAck: true },
      );
      setOpenParse(false);
      setParsePayload('');
      void load();
      toast.success(`Parsed ${res.transactionCount} transactions (control ${res.controlNumber})`);
    } catch (caught) {
      toast.error(apiErrorMessage(caught, 'Failed to parse EDI payload.'));
    }
  };

  const handleGenerate = async () => {
    try {
      const res = await apiPost<{ interchangeId: string; controlNumber: string; payload: string }>(
        '/private/edi/generate',
        {
          partnerId: partners[0]?.id || '',
          protocol: 'x12',
          transactionType: genTransactionType as any,
          controlNumber: `CTL${Date.now()}`,
          senderId: partners[0]?.senderId || '',
          receiverId: partners[0]?.receiverId || '',
          transactionSet: 'PO1*1*1*EA*100.00*PE*VP*BP~',
        },
      );
      setOpenGenerate(false);
      void load();
      toast.success(`Generated EDI payload (control ${res.controlNumber})`);
    } catch (caught) {
      toast.error(apiErrorMessage(caught, 'Failed to generate EDI payload.'));
    }
  };

  const byProtocol = useMemo(() => {
    const tally: Record<string, number> = {};
    for (const p of partners) tally[p.protocol] = (tally[p.protocol] || 0) + 1;
    return tally;
  }, [partners]);

  const byDirection = useMemo(() => {
    const tally: Record<string, number> = {};
    for (const i of interchanges) tally[i.direction] = (tally[i.direction] || 0) + 1;
    return tally;
  }, [interchanges]);

  return (
    <div className="space-y-5">
      <Toaster position="top-right" richColors />

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-red-800 text-sm">
          {error}
        </div>
      )}

      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-slate-900">EDI Engine</h1>
          <p className="mt-1 max-w-3xl text-sm text-slate-500">
            X12 &amp; EDIFACT electronic data interchange: trading partners, inbound/outbound
            interchanges, transaction mapping and 997/999 acknowledgments.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" onClick={() => void load()} disabled={loading} leftIcon={<RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />}>
            Refresh
          </Button>
        </div>
      </header>

      {stats && (
        <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <Card>
            <CardContent className="p-4">
              <p className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">Trading Partners</p>
              <p className="mt-1 text-2xl font-semibold text-slate-900">{stats.totalPartners}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">Active Partners</p>
              <p className="mt-1 text-2xl font-semibold text-emerald-700">{stats.activePartners}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">Interchanges</p>
              <p className="mt-1 text-2xl font-semibold text-slate-900">{stats.totalInterchanges}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">Pending</p>
              <p className="mt-1 text-2xl font-semibold text-amber-700">{stats.pendingInterchanges}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">Failed</p>
              <p className="mt-1 text-2xl font-semibold text-red-700">{stats.failedInterchanges}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">Transactions</p>
              <p className="mt-1 text-2xl font-semibold text-slate-900">{stats.totalTransactions}</p>
            </CardContent>
          </Card>
        </div>
      )}

      <div className="grid gap-4">
        {/* Partners */}
        <section className="border border-slate-200 rounded-lg bg-white p-5 lg:col-span-2">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Trading Partners</h2>
              <p className="text-xs text-slate-500">X12 / EDIFACT endpoints</p>
            </div>
            <DialogTrigger asChild>
              <Button size="sm" variant="outline" onClick={() => setOpenAddPartner(true)} leftIcon={<Plus className="h-3.5 w-3.5" />}>
                Add Partner
              </Button>
            </DialogTrigger>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-[10px] uppercase text-slate-500">
                  <th className="pb-2 font-semibold text-slate-900">Code</th>
                  <th className="pb-2 font-semibold text-slate-900">Name</th>
                  <th className="pb-2 font-semibold text-slate-900">Protocol</th>
                  <th className="pb-2 font-semibold text-slate-900">Sender ID</th>
                  <th className="pb-2 font-semibold text-slate-900">Status</th>
                </tr>
              </thead>
              <tbody>
                {partners.map((p) => (
                  <tr key={p.id} className="border-b border-slate-100 hover:bg-slate-50">
                    <td className="py-3 font-medium text-slate-900">{p.partnerCode}</td>
                    <td className="py-3 text-slate-800">{p.name}</td>
                    <td className="py-3 text-slate-600">{p.protocol.toUpperCase()}</td>
                    <td className="py-3 text-slate-600 truncate max-w-[120px]">{p.senderId}</td>
                    <td className="py-3">
                      <Badge variant={STATUS_BADGE[p.status]?.variant ?? 'secondary'}>{STATUS_BADGE[p.status]?.label ?? p.status}</Badge>
                    </td>
                  </tr>
                ))}
                {partners.length === 0 && (
                  <tr><td colSpan={5} className="py-4 text-center text-slate-400 text-xs">No trading partners</td></tr>
                )}
              </tbody>
            </table>
          </div>
          {partners.length > 0 && (
            <div className="mt-3 flex gap-2">
              <span className="text-xs text-slate-500">By protocol: </span>
              {Object.entries(byProtocol).map(([proto, count]) => (
                <span key={proto} className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 text-[10px] text-slate-700">
                  {proto.toUpperCase()}: {count}
                </span>
              ))}
            </div>
          )}
        </section>

        {/* Interchanges */}
        <section className="border border-slate-200 rounded-lg bg-white p-5 lg:col-span-3">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-slate-900">Interchanges</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-[10px] uppercase text-slate-500">
                  <th className="pb-2 font-semibold text-slate-900">Control #</th>
                  <th className="pb-2 font-semibold text-slate-900">Partner</th>
                  <th className="pb-2 font-semibold text-slate-900">Direction</th>
                  <th className="pb-2 font-semibold text-slate-900">Status</th>
                  <th className="pb-2 font-semibold text-slate-900">Ack</th>
                  <th className="pb-2 font-semibold text-slate-900">Received</th>
                </tr>
              </thead>
              <tbody>
                {interchanges.map((i) => (
                  <tr key={i.id} className="border-b border-slate-100 hover:bg-slate-50">
                    <td className="py-3 font-medium text-slate-900 truncate">{i.controlNumber}</td>
                    <td className="py-3 text-slate-800 truncate max-w-[140px]">{i.partnerName || i.partnerId}</td>
                    <td className="py-3 text-slate-600 capitalize">{i.direction}</td>
                    <td className="py-3">
                      <Badge variant={STATUS_BADGE[i.status]?.variant ?? 'secondary'}>{STATUS_BADGE[i.status]?.label ?? i.status}</Badge>
                    </td>
                    <td className="py-3">
                      <Badge variant={i.ackSent ? 'default' : 'secondary'}>{i.ackSent ? 'Sent' : 'Pending'}</Badge>
                    </td>
                    <td className="py-3 text-slate-600 text-xs">{i.receivedAt ? new Date(i.receivedAt).toLocaleDateString() : '—'}</td>
                  </tr>
                ))}
                {interchanges.length === 0 && (
                  <tr><td colSpan={6} className="py-4 text-center text-slate-400 text-xs">No interchanges</td></tr>
                )}
              </tbody>
            </table>
          </div>
          {interchanges.length > 0 && (
            <div className="mt-3 flex gap-2">
              <span className="text-xs text-slate-500">By direction: </span>
              {Object.entries(byDirection).map(([dir, count]) => (
                <span key={dir} className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 text-[10px] text-slate-700">
                  {dir}: {count}
                </span>
              ))}
            </div>
          )}
        </section>

        {/* Transactions */}
        <section className="border border-slate-200 rounded-lg bg-white p-5 lg:col-span-2">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-slate-900">Recent Transactions</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-[10px] uppercase text-slate-500">
                  <th className="pb-2 font-semibold text-slate-900">Type</th>
                  <th className="pb-2 font-semibold text-slate-900">Control #</th>
                  <th className="pb-2 font-semibold text-slate-900">Status</th>
                  <th className="pb-2 font-semibold text-slate-900">Created</th>
                </tr>
              </thead>
              <tbody>
                {transactions.map((t) => (
                  <tr key={t.id} className="border-b border-slate-100 hover:bg-slate-50">
                    <td className="py-3 font-medium text-slate-900">{t.transactionType}</td>
                    <td className="py-3 text-slate-800 truncate max-w-[140px]">{t.transactionControlNumber}</td>
                    <td className="py-3">
                      <Badge variant={STATUS_BADGE[`${t.status}_tx`]?.variant ?? 'secondary'}>{t.status.replace('_', ' ')}</Badge>
                    </td>
                    <td className="py-3 text-slate-600 text-xs">{new Date(t.createdAt).toLocaleDateString()}</td>
                  </tr>
                ))}
                {transactions.length === 0 && (
                  <tr><td colSpan={4} className="py-4 text-center text-slate-400 text-xs">No transactions</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <div className="grid gap-4 mt-4">
        {/* Parse */}
        <section className="border border-slate-200 rounded-lg bg-white p-5 lg:col-span-2">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-slate-900">Parse Inbound EDI</h2>
          </div>
          <div className="space-y-3">
            <Textarea
              value={parsePayload}
              onChange={(e) => setParsePayload(e.target.value)}
              placeholder="Paste X12 or EDIFACT payload here…"
              className="h-48 font-mono text-xs"
              disabled={loading}
            />
            <div className="flex items-center gap-2">
              <Select
                value="x12"
                onValueChange={() => {}}
                disabled
              >
                <Select.Trigger className="w-32">
                  <Select.Value>X12 / EDIFACT</Select.Value>
                </Select.Trigger>
                <Select.Content>
                  <Select.Item value="x12">X12</Select.Item>
                  <Select.Item value="edifact">EDIFACT</Select.Item>
                </Select.Content>
              </Select>
              <Button size="sm" onClick={handleParse} disabled={loading || !parsePayload.trim()} leftIcon={<Upload className="h-3.5 w-3.5" />}>
                Parse
              </Button>
            </div>
            <p className="text-[10px] text-slate-400">Parses interchange control number and transaction count; emits optional 997 acknowledgment.</p>
          </div>
        </section>

        {/* Generate */}
        <section className="border border-slate-200 rounded-lg bg-white p-5 lg:col-span-2">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-slate-900">Generate Outbound EDI</h2>
          </div>
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <Label className="text-[10px] font-medium text-slate-500">Transaction Type</Label>
              <Select value={genTransactionType} onValueChange={setGenTransactionType}>
                <Select.Trigger className="w-40">
                  <Select.Value>{genTransactionType}</Select.Value>
                </Select.Trigger>
                <Select.Content>
                  <Select.Item value="850">850 Purchase Order</Select.Item>
                  <Select.Item value="810">810 Invoice</Select.Item>
                  <Select.Item value="856">856 Ship Notice</Select.Item>
                  <Select.Item value="997">997 Acknowledgment</Select.Item>
                </Select.Content>
              </Select>
            </div>
            <Button size="sm" onClick={handleGenerate} disabled={loading || !partners.length} leftIcon={<Download className="h-3.5 w-3.5" />}>
              Generate Payload
            </Button>
            <p className="text-[10px] text-slate-400">Generates an X12 interchange payload for the first available trading partner.</p>
          </div>
        </section>
      </div>

      {/* Add Partner Dialog */}
      <Dialog open={openAddPartner} onOpenChange={setOpenAddPartner}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add Trading Partner</DialogTitle>
            <DialogDescription>Register an X12 or EDIFACT trading partner for EDI exchange.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreatePartner} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Partner Code</Label>
                <Input value={partnerForm.partnerCode} onChange={(e) => setPartnerForm({...partnerForm, partnerCode: e.target.value})} required />
              </div>
              <div className="space-y-2">
                <Label>Name</Label>
                <Input value={partnerForm.name} onChange={(e) => setPartnerForm({...partnerForm, name: e.target.value})} required />
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label>Protocol</Label>
                <Select value={partnerForm.protocol} onValueChange={(v) => setPartnerForm({...partnerForm, protocol: v as EdiProtocol})}>
                  <Select.Trigger>
                    <Select.Value>{partnerForm.protocol.toUpperCase()}</Select.Value>
                  </Select.Trigger>
                  <Select.Content>
                    <Select.Item value="x12">X12</Select.Item>
                    <Select.Item value="edifact">EDIFACT</Select.Item>
                  </Select.Content>
                </Select>
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label>Sender ID</Label>
                <Input value={partnerForm.senderId} onChange={(e) => setPartnerForm({...partnerForm, senderId: e.target.value})} required />
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label>Receiver ID</Label>
                <Input value={partnerForm.receiverId} onChange={(e) => setPartnerForm({...partnerForm, receiverId: e.target.value})} required />
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label>Contact Email</Label>
                <Input type="email" value={partnerForm.contactEmail} onChange={(e) => setPartnerForm({...partnerForm, contactEmail: e.target.value})} />
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label>Status</Label>
                <Select value={partnerForm.status} onValueChange={(v) => setPartnerForm({...partnerForm, status: v as EdiPartnerStatus})}>
                  <Select.Trigger>
                    <Select.Value>{partnerForm.status}</Select.Value>
                  </Select.Trigger>
                  <Select.Content>
                    <Select.Item value="pending">Pending</Select.Item>
                    <Select.Item value="active">Active</Select.Item>
                    <Select.Item value="inactive">Inactive</Select.Item>
                  </Select.Content>
                </Select>
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpenAddPartner(false)}>Cancel</Button>
              <Button type="submit">Create Partner</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <p className="text-[11px] text-slate-400">
        EDI Engine supports X12 (850/810/856/997) and EDIFACT parsing, payload generation,
        field mapping and 997/999 acknowledgments per trading partner.
      </p>
    </div>
  );
}
