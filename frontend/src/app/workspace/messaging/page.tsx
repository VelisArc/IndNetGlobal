'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  MessageSquare,
  Send,
  Settings2,
  ShieldCheck,
  Wifi,
} from 'lucide-react';
import { apiErrorMessage, apiGet, apiPost } from '@/lib/api';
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

const CHANNEL_OPTIONS = [
  { value: 'whatsapp', label: 'WhatsApp Business' },
  { value: 'sms', label: 'SMS' },
];

const PROVIDER_OPTIONS: Record<string, { value: string; label: string }[]> = {
  whatsapp: [
    { value: 'meta_cloud', label: 'Meta Cloud API' },
    { value: 'gupshup', label: 'Gupshup' },
  ],
  sms: [
    { value: 'twilio', label: 'Twilio' },
    { value: 'msg91', label: 'MSG91' },
  ],
};

export default function MessagingPage() {
  const [summary, setSummary] = useState<any>(null);
  const [templates, setTemplates] = useState<any[]>([]);
  const [sends, setSends] = useState<any[]>([]);
  const [channels, setChannels] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'sends' | 'templates' | 'channels'>('sends');
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [templateModal, setTemplateModal] = useState(false);
  const [channelModal, setChannelModal] = useState(false);
  const [sendModal, setSendModal] = useState<any | null>(null);
  const [saving, setSaving] = useState(false);

  const [templateForm, setTemplateForm] = useState({
    name: '',
    channel: 'sms',
    category: 'transactional',
    subject: '',
    body: '',
  });
  const [channelForm, setChannelForm] = useState({
    channel: 'sms',
    provider: 'twilio',
    sender_id: '',
    daily_cap: '2000',
    credentials: '',
  });
  const [sendForm, setSendForm] = useState({ recipient: '', variables: '{}' });

  const fetchAll = useCallback(async () => {
    setLoading(true);
    const [sumRes, templateRes, channelRes, sendRes] = await Promise.allSettled([
      apiGet<any>('/private/messaging/summary'),
      apiGet<any[]>('/private/messaging/templates'),
      apiGet<any[]>('/private/messaging/channels'),
      apiGet<{ sends: any[] }>('/private/messaging/sends', {
        ...(status ? { status } : {}),
        ...(search ? { q: search } : {}),
        limit: 100,
      }),
    ]);
    if (sumRes.status === 'fulfilled') setSummary(sumRes.value);
    if (templateRes.status === 'fulfilled') setTemplates(templateRes.value || []);
    if (channelRes.status === 'fulfilled') setChannels(channelRes.value || []);
    if (sendRes.status === 'fulfilled' && sendRes.value) setSends(sendRes.value.sends || []);
    setLoading(false);
  }, [status, search]);

  useEffect(() => {
    void fetchAll();
  }, [fetchAll]);

  const saveTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiPost('/private/messaging/templates', {
        name: templateForm.name.trim(),
        channel: templateForm.channel,
        category: templateForm.category,
        subject: templateForm.subject.trim() || undefined,
        body: templateForm.body,
      });
      toast.success('Template saved');
      setTemplateModal(false);
      await fetchAll();
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to save the template'));
    } finally {
      setSaving(false);
    }
  };

  const saveChannel = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      let credentials: Record<string, string> | undefined;
      try {
        credentials = JSON.parse(channelForm.credentials || '{}');
      } catch {
        credentials = undefined;
      }
      await apiPost('/private/messaging/channels', {
        channel: channelForm.channel,
        provider: channelForm.provider,
        sender_id: channelForm.sender_id.trim(),
        daily_cap: Number(channelForm.daily_cap),
        ...(credentials ? { credentials } : {}),
      });
      toast.success('Channel configuration saved (credentials encrypted)');
      setChannelModal(false);
      await fetchAll();
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to save the channel'));
    } finally {
      setSaving(false);
    }
  };

  const sendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sendModal) return;
    setSaving(true);
    try {
      let variables: Record<string, string> = {};
      try {
        variables = JSON.parse(sendForm.variables || '{}');
      } catch {
        toast.error('Variables must be a valid JSON object');
        setSaving(false);
        return;
      }
      const result = await apiPost<any>(
        `/private/messaging/templates/${encodeURIComponent(sendModal.name)}/send`,
        {
          channel: sendModal.channel,
          recipient: sendForm.recipient.trim(),
          variables,
        },
      );
      toast.success(
        result.status === 'sent'
          ? `Message sent via ${result.provider}`
          : `Message recorded as ${result.status}${
              result.error ? ` (${result.error})` : ''
            }`,
      );
      setSendModal(null);
      setSendForm({ recipient: '', variables: '{}' });
      await fetchAll();
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to send'));
    } finally {
      setSaving(false);
    }
  };

  const retrySend = async (id: string) => {
    setSaving(true);
    try {
      await apiPost(`/private/messaging/sends/${id}/retry`, {});
      toast.success('Delivery retried');
      await fetchAll();
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Retry failed'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <Toaster position="top-right" />

      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="text-2xl font-bold text-text">Messaging — WhatsApp & SMS</h2>
          <p className="mt-1 text-sm text-text-muted">
            Encrypted provider credentials, reusable templates with placeholders, and a delivery
            ledger that records skipped sends with the reason instead of dropping them.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            onClick={() =>
              exportCsv('message-sends.csv', [
                ['Recipient', 'Channel', 'Provider', 'Template', 'Status', 'Attempts', 'Error', 'Sent at'],
                ...sends.map((s) => [
                  s.recipient,
                  s.channel,
                  s.provider || '',
                  s.template_name,
                  s.status,
                  s.attempts,
                  s.error || '',
                  s.sent_at || '',
                ]),
              ])
            }
            leftIcon={<ShieldCheck className="h-4 w-4" />}
          >
            Export Ledger
          </Button>
          <Button
            variant="outline"
            onClick={() => setTemplateModal(true)}
            leftIcon={<MessageSquare className="h-4 w-4" />}
          >
            New Template
          </Button>
          <Button
            variant="outline"
            onClick={() => setChannelModal(true)}
            leftIcon={<Settings2 className="h-4 w-4" />}
          >
            Configure Channel
          </Button>
        </div>
      </div>

      {summary && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card className="p-5">
            <p className="text-xs font-semibold uppercase text-text-muted">Messages Sent</p>
            <p className="mt-1 text-2xl font-bold text-text">{summary.sends?.sent || 0}</p>
            <p className="mt-1 text-xs text-text-muted">{summary.sends?.today || 0} today</p>
          </Card>
          <Card className="p-5">
            <p className="text-xs font-semibold uppercase text-text-muted">Success Rate</p>
            <p className="mt-1 text-2xl font-bold text-success-600">
              {summary.sends?.success_rate_pct ?? '—'}
              {summary.sends?.success_rate_pct !== null && summary.sends?.success_rate_pct !== undefined
                ? '%'
                : ''}
            </p>
            <p className="mt-1 text-xs text-text-muted">
              {summary.sends?.failed || 0} failed · {summary.sends?.skipped || 0} skipped
            </p>
          </Card>
          <Card className="p-5">
            <p className="text-xs font-semibold uppercase text-text-muted">Active Channels</p>
            <p className="mt-1 text-2xl font-bold text-primary-700">
              {(summary.by_channel || []).filter((c: any) => c.is_active).length}
            </p>
            <p className="mt-1 text-xs text-text-muted">
              {(summary.by_channel || []).filter((c: any) => c.credentials_configured).length} with
              credentials
            </p>
          </Card>
          <Card className="p-5">
            <p className="text-xs font-semibold uppercase text-text-muted">Templates</p>
            <p className="mt-1 text-2xl font-bold text-text">{templates.length}</p>
            <p className="mt-1 text-xs text-text-muted">reusable bodies</p>
          </Card>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
        <div className="flex flex-wrap gap-2">
          {[
            { id: 'sends' as const, label: `Delivery Ledger (${sends.length})`, icon: Send },
            { id: 'templates' as const, label: `Templates (${templates.length})`, icon: MessageSquare },
            { id: 'channels' as const, label: `Channels (${channels.length})`, icon: Wifi },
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
            {['queued', 'sent', 'delivered', 'failed', 'skipped'].map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <input
            className="w-full max-w-xs rounded-lg border border-border bg-white px-3 py-2 text-sm"
            placeholder="Search recipient or template…"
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
      ) : tab === 'sends' ? (
        sends.length === 0 ? (
          <EmptyState
            icon={<Send className="h-8 w-8 text-text-light" />}
            title="No messages sent yet"
            description="Configure a channel and a template, then send. Sends without provider credentials are recorded as skipped with the reason."
          />
        ) : (
          <Card padding={false} className="overflow-x-auto">
            <table className="w-full min-w-[860px] text-sm">
              <thead>
                <tr className="border-b border-border bg-surface-muted text-left text-xs uppercase text-text-muted">
                  <th className="px-4 py-3">Recipient</th>
                  <th className="px-4 py-3">Channel</th>
                  <th className="px-4 py-3">Template</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Attempts</th>
                  <th className="px-4 py-3">Detail</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {sends.map((s) => (
                  <tr key={s.id} className="border-b border-border last:border-0">
                    <td className="px-4 py-3 font-semibold">{s.recipient}</td>
                    <td className="px-4 py-3 capitalize">{s.channel}</td>
                    <td className="px-4 py-3 text-text-muted">{s.template_name}</td>
                    <td className="px-4 py-3">{getStatusBadge(s.status)}</td>
                    <td className="px-4 py-3 text-right">{s.attempts}</td>
                    <td className="px-4 py-3 text-text-muted">
                      {s.error ? (
                        <span className="text-danger-600">{s.error}</span>
                      ) : s.provider_message_id ? (
                        <span className="font-mono text-xs">{s.provider_message_id}</span>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {(s.status === 'failed' || s.status === 'skipped') && (
                        <Button size="sm" variant="outline" onClick={() => retrySend(s.id)}>
                          Retry
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        )
      ) : tab === 'templates' ? (
        templates.length === 0 ? (
          <EmptyState
            icon={<MessageSquare className="h-8 w-8 text-text-light" />}
            title="No templates"
            description="Create a reusable body with {{placeholders}}; the send endpoint validates every variable before dispatch."
            action={{ label: 'New Template', onClick: () => setTemplateModal(true) }}
          />
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {templates.map((t) => (
              <Card key={t.id} className="p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="font-semibold text-text">{t.name}</h3>
                      <Badge variant="default">{t.channel}</Badge>
                      {!t.is_active && <Badge variant="warning">disabled</Badge>}
                    </div>
                    <p className="mt-2 whitespace-pre-wrap text-sm text-text-muted">{t.body}</p>
                  </div>
                  <Button
                    size="sm"
                    onClick={() => {
                      setSendForm({
                        recipient: '',
                        variables: JSON.stringify(
                          Object.fromEntries((t.variables || []).map((v: string) => [v, ''])),
                          null,
                          2,
                        ),
                      });
                      setSendModal(t);
                    }}
                  >
                    Send
                  </Button>
                </div>
                <p className="mt-2 text-xs text-text-muted">
                  Variables: {(t.variables || []).join(', ') || 'none'}
                </p>
              </Card>
            ))}
          </div>
        )
      ) : (
        <Card padding={false} className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-sm">
            <thead>
              <tr className="border-b border-border bg-surface-muted text-left text-xs uppercase text-text-muted">
                <th className="px-4 py-3">Channel</th>
                <th className="px-4 py-3">Provider</th>
                <th className="px-4 py-3">Sender</th>
                <th className="px-4 py-3">Credentials</th>
                <th className="px-4 py-3">Daily cap</th>
                <th className="px-4 py-3">Used today</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {channels.map((c) => (
                <tr key={c.id} className="border-b border-border last:border-0">
                  <td className="px-4 py-3 font-semibold capitalize">{c.channel}</td>
                  <td className="px-4 py-3 text-text-muted">{c.provider}</td>
                  <td className="px-4 py-3 text-text-muted">{c.sender_id || '—'}</td>
                  <td className="px-4 py-3">
                    {c.credentials_configured ? (
                      <Badge variant="success">encrypted</Badge>
                    ) : (
                      <Badge variant="warning">missing</Badge>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">{c.daily_cap}</td>
                  <td className="px-4 py-3 text-right">{c.used_today}</td>
                  <td className="px-4 py-3 text-right">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={async () => {
                        try {
                          const res = await apiPost<any>(
                            `/private/messaging/channels/${c.channel}/test`,
                            {},
                          );
                          toast.success(res.result);
                        } catch (err) {
                          toast.error(apiErrorMessage(err, 'Channel test failed'));
                        }
                      }}
                    >
                      Test
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      <Modal
        isOpen={templateModal}
        onClose={() => setTemplateModal(false)}
        title="New Message Template"
        size="lg"
      >
        <form onSubmit={saveTemplate} className="space-y-4">
          <Input
            label="Template name"
            required
            value={templateForm.name}
            onChange={(e) => setTemplateForm({ ...templateForm, name: e.target.value })}
            placeholder="po-created"
          />
          <div className="grid gap-3 sm:grid-cols-3">
            <Select
              label="Channel"
              value={templateForm.channel}
              options={CHANNEL_OPTIONS}
              onChange={(e) => setTemplateForm({ ...templateForm, channel: e.target.value })}
            />
            <Select
              label="Category"
              value={templateForm.category}
              options={[
                { value: 'transactional', label: 'Transactional' },
                { value: 'marketing', label: 'Marketing' },
              ]}
              onChange={(e) => setTemplateForm({ ...templateForm, category: e.target.value })}
            />
            <Input
              label="Subject"
              value={templateForm.subject}
              onChange={(e) => setTemplateForm({ ...templateForm, subject: e.target.value })}
            />
          </div>
          <Textarea
            label="Body (supports {{placeholders}})"
            required
            rows={4}
            value={templateForm.body}
            onChange={(e) => setTemplateForm({ ...templateForm, body: e.target.value })}
            placeholder="Hi {{name}}, your order {{order_number}} is confirmed for INR {{amount}}."
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setTemplateModal(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={saving}>
              Save Template
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={channelModal}
        onClose={() => setChannelModal(false)}
        title="Configure Messaging Channel"
        size="lg"
      >
        <form onSubmit={saveChannel} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Select
              label="Channel"
              value={channelForm.channel}
              options={CHANNEL_OPTIONS}
              onChange={(e) =>
                setChannelForm({
                  ...channelForm,
                  channel: e.target.value,
                  provider:
                    PROVIDER_OPTIONS[e.target.value]?.[0]?.value || channelForm.provider,
                })
              }
            />
            <Select
              label="Provider"
              value={channelForm.provider}
              options={PROVIDER_OPTIONS[channelForm.channel] || []}
              onChange={(e) => setChannelForm({ ...channelForm, provider: e.target.value })}
            />
            <Input
              label="Sender id / number"
              value={channelForm.sender_id}
              onChange={(e) => setChannelForm({ ...channelForm, sender_id: e.target.value })}
              placeholder="+91 90000 00000 or TXNID"
            />
            <Input
              label="Daily cap"
              type="number"
              min={1}
              value={channelForm.daily_cap}
              onChange={(e) => setChannelForm({ ...channelForm, daily_cap: e.target.value })}
            />
          </div>
          <Textarea
            label="Provider credentials (JSON)"
            rows={4}
            value={channelForm.credentials}
            onChange={(e) => setChannelForm({ ...channelForm, credentials: e.target.value })}
            placeholder={'{\n  "access_token": "…",\n  "phone_number_id": "…"\n}'}
          />
          <p className="rounded-lg bg-surface-muted p-3 text-xs text-text-muted">
            Credentials are stored AES-256-GCM encrypted and never returned by the API. A channel
            without credentials records sends as <strong>skipped</strong> with the reason — no
            message is ever faked.
          </p>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setChannelModal(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={saving}>
              Save Channel
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={!!sendModal}
        onClose={() => setSendModal(null)}
        title={`Send · ${sendModal?.name || ''}`}
        size="md"
      >
        {sendModal && (
          <form onSubmit={sendMessage} className="space-y-4">
            <Input
              label="Recipient phone"
              required
              value={sendForm.recipient}
              onChange={(e) => setSendForm({ ...sendForm, recipient: e.target.value })}
              placeholder="+91 98765 43210"
            />
            <Textarea
              label="Template variables (JSON)"
              rows={6}
              value={sendForm.variables}
              onChange={(e) => setSendForm({ ...sendForm, variables: e.target.value })}
            />
            <p className="text-xs text-text-muted">
              Rendered body: {sendModal.body}
            </p>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setSendModal(null)}>
                Cancel
              </Button>
              <Button type="submit" isLoading={saving}>
                Send Message
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}