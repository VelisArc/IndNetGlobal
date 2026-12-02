'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Plug, RefreshCw, Plus, ShieldCheck, HardDrive, Upload, BarChart3, Clock, ArrowRight, ArrowLeft } from '@/components/icons/lucide-fallback';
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
import { mftListConnections, mftCreateConnection, mftTestConnection, mftListTransfers, mftCreateTransfer, mftProcessTransfer, mftListMessages, mftCreateMessage, mftGetDashboard } from '@/lib/api';

const PROTOCOLS = ['as2', 'sftp', 'ftp', 'ftps', 'https'];
const DIRECTIONS = ['inbound', 'outbound'];
const TRANSFER_STATUSES = ['queued', 'transferring', 'completed', 'failed', 'cancelled', 'retrying'];

interface Dashboard {
  total_connections: number;
  connected_connections: number;
  by_protocol: Record<string, number>;
  total_transfers: number;
  completed_transfers: number;
  failed_transfers: number;
  queued_transfers: number;
  inbound: number;
  outbound: number;
  total_bytes_transferred: number;
  pending_messages: number;
  by_status: Record<string, number>;
}

export default function MftPage() {
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [connections, setConnections] = useState<any[]>([]);
  const [transfers, setTransfers] = useState<any[]>([]);
  const [messages, setMessages] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'overview' | 'connections' | 'transfers' | 'messages'>('overview');

  const [showConnectionModal, setShowConnectionModal] = useState(false);
  const [connForm, setConnForm] = useState({ endpoint_name: '', protocol: 'sftp', host: '', port: 22, username: '', password: '' });
  const [showTransferModal, setShowTransferModal] = useState(false);
  const [txnForm, setTxnForm] = useState({ connection_id: '', direction: 'outbound', remote_path: '/', file_name: '', file_size: 0, mime_type: '' });
  const [showMessageModal, setShowMessageModal] = useState(false);
  const [msgForm, setMsgForm] = useState({ message_id: '', protocol: 'as2', subject: '', headers: '', body: '' });
  const [testingConn, setTestingConn] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    try {
      const [d, c, t, m] = await Promise.all([
        mftGetDashboard('org-1'),
        mftListConnections('org-1'),
        mftListTransfers('org-1', { limit: 50 }),
        mftListMessages('org-1', { limit: 50 }),
      ]);
      setDashboard(d);
      setConnections(c);
      setTransfers(t?.data || []);
      setMessages(m?.data || []);
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Could not load MFT data'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void loadAll(); }, [loadAll]);

  const statCards = [
    { label: 'Connections', value: dashboard?.total_connections ?? 0, icon: Plug },
    { label: 'Connected', value: dashboard?.connected_connections ?? 0, icon: ShieldCheck },
    { label: 'Total Transfers', value: dashboard?.total_transfers ?? 0, icon: HardDrive },
    { label: 'Pending Messages', value: dashboard?.pending_messages ?? 0, icon: Clock },
  ];

  const createConnection = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await mftCreateConnection('org-1', connForm);
      toast.success('Connection created');
      setShowConnectionModal(false);
      setConnForm({ endpoint_name: '', protocol: 'sftp', host: '', port: 22, username: '', password: '' });
      await loadAll();
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Could not create connection'));
    }
  };

  const createTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await mftCreateTransfer('org-1', txnForm);
      toast.success('Transfer created');
      setShowTransferModal(false);
      setTxnForm({ connection_id: '', direction: 'outbound', remote_path: '/', file_name: '', file_size: 0, mime_type: '' });
      await loadAll();
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Could not create transfer'));
    }
  };

  const createMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await mftCreateMessage('org-1', msgForm);
      toast.success('Message created');
      setShowMessageModal(false);
      setMsgForm({ message_id: '', protocol: 'as2', subject: '', headers: '', body: '' });
      await loadAll();
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Could not create message'));
    }
  };

  const handleTest = async (id: string) => {
    setTestingConn(id);
    try {
      const result = await mftTestConnection('org-1', id);
      toast.success(result.success ? 'Connection test passed' : `Connection test failed: ${result.message}`);
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Could not test connection'));
    } finally {
      setTestingConn(null);
      await loadAll();
    }
  };

  const handleProcess = async (id: string) => {
    try {
      await mftProcessTransfer('org-1', id);
      toast.success('Transfer processed');
      await loadAll();
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Could not process transfer'));
    }
  };

  return (
    <div className="space-y-6 p-6">
      <Toaster />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Managed File Transfer</h1>
          <p className="text-sm text-slate-500">
            Secure file exchange via AS2, SFTP, FTP/FTPS and HTTPS. Manage connections, transfers and messages
            with audit trails, retries and MDN receipts.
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
        {(['overview', 'connections', 'transfers', 'messages'] as const).map((item) => (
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
            <h3 className="mb-3 font-medium">Connections by Protocol</h3>
            <div className="space-y-2 text-sm">
              {Object.entries(dashboard?.by_protocol || {}).map(([proto, count]) => (
                <div key={proto} className="flex justify-between gap-2">
                  <span className="text-slate-600">{proto.toUpperCase()}</span>
                  <span className="font-semibold tabular-nums">{count}</span>
                </div>
              ))}
              {Object.keys(dashboard?.by_protocol || {}).length === 0 && <p className="text-sm text-slate-400">No connections configured.</p>}
            </div>
          </Card>
          <Card className="p-5">
            <h3 className="mb-3 font-medium">Transfer Status</h3>
            <div className="space-y-2 text-sm">
              {Object.entries(dashboard?.by_status || {}).map(([status, count]) => (
                <div key={status} className="flex justify-between gap-2">
                  <span className="text-slate-600">{status}</span>
                  <span className="font-semibold tabular-nums">{count}</span>
                </div>
              ))}
              {Object.keys(dashboard?.by_status || {}).length === 0 && <p className="text-sm text-slate-400">No transfers yet.</p>}
            </div>
          </Card>
          <Card className="p-5">
            <h3 className="mb-3 font-medium">Direction & Volume</h3>
            <div className="space-y-2 text-sm">
              <div className="flex justify-between gap-2"><span className="text-slate-600">Inbound</span><span className="font-semibold tabular-nums">{dashboard?.inbound ?? 0}</span></div>
              <div className="flex justify-between gap-2"><span className="text-slate-600">Outbound</span><span className="font-semibold tabular-nums">{dashboard?.outbound ?? 0}</span></div>
              <div className="flex justify-between gap-2"><span className="text-slate-600">Bytes transferred</span><span className="font-semibold tabular-nums">{(dashboard?.total_bytes_transferred ?? 0).toLocaleString()}</span></div>
            </div>
          </Card>
        </div>
      ) : null}

      {tab === 'connections' && (
        <div className="space-y-3">
          <div className="flex justify-between items-end">
            <h2 className="text-lg font-semibold">Connections</h2>
            <Button onClick={() => setShowConnectionModal(true)}><Plus className="h-4 w-4" /> New Connection</Button>
          </div>
          {connections.length === 0 ? (
            <EmptyState icon={<Plug className="h-8 w-8" />} title="No connections" description="Add an MFT connection to begin secure file transfers." />
          ) : (
            <Card className="overflow-hidden">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-[9px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="px-3 py-2 text-left">Endpoint</th>
                    <th className="px-3 py-2 text-left">Protocol</th>
                    <th className="px-3 py-2 text-left">Host:Port</th>
                    <th className="px-3 py-2 text-left">Status</th>
                    <th className="px-3 py-2 text-left">Transfers</th>
                    <th className="px-3 py-2 text-left">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {connections.map((c) => (
                    <tr key={c.id} className="hover:bg-slate-50/50">
                      <td className="px-3 py-2 font-medium">{c.endpoint_name}</td>
                      <td className="px-3 py-2 text-[11px]">{c.protocol.toUpperCase()}</td>
                      <td className="px-3 py-2 text-[11px] font-mono text-slate-500">{c.host}:{c.port}</td>
                      <td className="px-3 py-2">
                        <Badge variant={c.status === 'connected' ? 'default' : c.status === 'error' ? 'destructive' : 'secondary'}>{c.status}</Badge>
                      </td>
                      <td className="px-3 py-2 text-[11px] tabular-nums">{c.total_transfers} / {c.failed_transfers} failed</td>
                      <td className="px-3 py-2">
                        <Button size="sm" variant="outline" onClick={() => handleTest(c.id)} disabled={testingConn === c.id}>
                          {testingConn === c.id ? 'Testing…' : 'Test'}
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          )}
        </div>
      )}

      {tab === 'transfers' && (
        <div className="space-y-3">
          <div className="flex justify-between items-end">
            <h2 className="text-lg font-semibold">Transfers</h2>
            <Button onClick={() => setShowTransferModal(true)}><Plus className="h-4 w-4" /> New Transfer</Button>
          </div>
          {transfers.length === 0 ? (
            <EmptyState icon={<HardDrive className="h-8 w-8" />} title="No transfers" description="Create a transfer to move files between systems." />
          ) : (
            <Card className="overflow-hidden">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-[9px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="px-3 py-2 text-left">File</th>
                    <th className="px-3 py-2 text-left">Direction</th>
                    <th className="px-3 py-2 text-left">Status</th>
                    <th className="px-3 py-2 text-left">Size</th>
                    <th className="px-3 py-2 text-left">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {transfers.map((t) => (
                    <tr key={t.id} className="hover:bg-slate-50/50">
                      <td className="px-3 py-2 text-[11px]">{t.file_name}</td>
                      <td className="px-3 py-2">
                        {t.direction === 'outbound' ? <ArrowRight className="h-4 w-4 text-slate-600" /> : <ArrowLeft className="h-4 w-4 text-slate-600" />}
                      </td>
                      <td className="px-3 py-2">
                        <Badge variant={t.status === 'completed' ? 'default' : t.status === 'failed' ? 'destructive' : t.status === 'transferring' ? 'secondary' : 'outline'}>{t.status}</Badge>
                      </td>
                      <td className="px-3 py-2 text-[11px] tabular-nums">{(t.file_size / 1024).toFixed(1)} KB</td>
                      <td className="px-3 py-2">
                        {(t.status === 'queued' || t.status === 'retrying') && <Button size="sm" variant="primary" onClick={() => handleProcess(t.id)}>Process</Button>}
                      </td>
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
            <h2 className="text-lg font-semibold">Messages</h2>
            <Button onClick={() => setShowMessageModal(true)}><Plus className="h-4 w-4" /> New Message</Button>
          </div>
          {messages.length === 0 ? (
            <EmptyState icon={<Upload className="h-8 w-8" />} title="No messages" description="Create a message for outbound transmission." />
          ) : (
            <Card className="overflow-hidden">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-[9px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="px-3 py-2 text-left">Message ID</th>
                    <th className="px-3 py-2 text-left">Protocol</th>
                    <th className="px-3 py-2 text-left">Subject</th>
                    <th className="px-3 py-2 text-left">Disposition</th>
                    <th className="px-3 py-2 text-left">Created</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {messages.map((m) => (
                    <tr key={m.id} className="hover:bg-slate-50/50">
                      <td className="px-3 py-2 font-mono text-[11px]">{m.message_id}</td>
                      <td className="px-3 py-2 text-[11px]">{m.protocol}</td>
                      <td className="px-3 py-2 text-[11px]">{m.subject}</td>
                      <td className="px-3 py-2"><Badge variant={m.disposition === 'sent' || m.disposition === 'received' ? 'default' : 'secondary'}>{m.disposition}</Badge></td>
                      <td className="px-3 py-2 text-[11px] text-slate-500">{new Date(m.created_at).toLocaleDateString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          )}
        </div>
      )}

      <Modal isOpen={showConnectionModal} onClose={() => setShowConnectionModal(false)} title="New MFT Connection" size="lg">
        <form onSubmit={createConnection} className="space-y-3">
          <Input label="Endpoint name" value={connForm.endpoint_name} onChange={(e) => setConnForm({ ...connForm, endpoint_name: e.target.value })} required />
          <Select label="Protocol" value={connForm.protocol} onChange={(e) => setConnForm({ ...connForm, protocol: e.target.value })}>
            {PROTOCOLS.map((p) => <option key={p} value={p}>{p.toUpperCase()}</option>)}
          </Select>
          <Input label="Host" value={connForm.host} onChange={(e) => setConnForm({ ...connForm, host: e.target.value })} required />
          <Input label="Port" type="number" value={connForm.port} onChange={(e) => setConnForm({ ...connForm, port: parseInt(e.target.value) || 22 })} required />
          <Input label="Username" value={connForm.username} onChange={(e) => setConnForm({ ...connForm, username: e.target.value })} />
          <Input label="Password" type="password" value={connForm.password} onChange={(e) => setConnForm({ ...connForm, password: e.target.value })} />
          <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
            <Button type="button" variant="ghost" onClick={() => setShowConnectionModal(false)}>Cancel</Button>
            <Button type="submit" variant="primary">Create Connection</Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={showTransferModal} onClose={() => setShowTransferModal(false)} title="New Transfer" size="lg">
        <form onSubmit={createTransfer} className="space-y-3">
          <Select label="Connection" value={txnForm.connection_id} onChange={(e) => setTxnForm({ ...txnForm, connection_id: e.target.value })}>
            <option value="">Select connection</option>
            {connections.map((c) => <option key={c.id} value={c.id}>{c.endpoint_name} ({c.protocol.toUpperCase()})</option>)}
          </Select>
          <Select label="Direction" value={txnForm.direction} onChange={(e) => setTxnForm({ ...txnForm, direction: e.target.value })}>
            {DIRECTIONS.map((d) => <option key={d} value={d}>{d}</option>)}
          </Select>
          <Input label="Remote path" value={txnForm.remote_path} onChange={(e) => setTxnForm({ ...txnForm, remote_path: e.target.value })} required />
          <Input label="File name" value={txnForm.file_name} onChange={(e) => setTxnForm({ ...txnForm, file_name: e.target.value })} required />
          <Input label="File size (bytes)" type="number" value={txnForm.file_size} onChange={(e) => setTxnForm({ ...txnForm, file_size: parseInt(e.target.value) || 0 })} required />
          <Input label="MIME type (optional)" value={txnForm.mime_type} onChange={(e) => setTxnForm({ ...txnForm, mime_type: e.target.value })} />
          <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
            <Button type="button" variant="ghost" onClick={() => setShowTransferModal(false)}>Cancel</Button>
            <Button type="submit" variant="primary">Create Transfer</Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={showMessageModal} onClose={() => setShowMessageModal(false)} title="New Message" size="lg">
        <form onSubmit={createMessage} className="space-y-3">
          <Input label="Message ID" value={msgForm.message_id} onChange={(e) => setMsgForm({ ...msgForm, message_id: e.target.value })} required />
          <Select label="Protocol" value={msgForm.protocol} onChange={(e) => setMsgForm({ ...msgForm, protocol: e.target.value })}>
            {PROTOCOLS.map((p) => <option key={p} value={p}>{p.toUpperCase()}</option>)}
          </Select>
          <Input label="Subject" value={msgForm.subject} onChange={(e) => setMsgForm({ ...msgForm, subject: e.target.value })} required />
          <Input label="Headers (optional)" value={msgForm.headers} onChange={(e) => setMsgForm({ ...msgForm, headers: e.target.value })} />
          <Textarea label="Body (optional)" value={msgForm.body} onChange={(e) => setMsgForm({ ...msgForm, body: e.target.value })} rows={4} />
          <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
            <Button type="button" variant="ghost" onClick={() => setShowMessageModal(false)}>Cancel</Button>
            <Button type="submit" variant="primary">Create Message</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}