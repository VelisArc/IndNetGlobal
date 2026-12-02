'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  BarChart3,
  FileText,
  Megaphone,
  Plus,
  RefreshCw,
  Send,
  Users,
} from '@/components/icons/lucide-fallback';
import { apiGet, apiPost, apiPatch, apiErrorMessage } from '@/lib/api';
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

type Tab = 'overview' | 'segments' | 'campaigns' | 'sends' | 'suppressions';
type Action =
  | 'segment'
  | 'evaluate'
  | 'campaign'
  | 'variant'
  | 'schedule'
  | 'transition'
  | 'launch'
  | 'event'
  | 'suppression';

const CHANNELS = ['email', 'sms', 'whatsapp', 'webhook'];
const OBJECTIVES = ['awareness', 'consideration', 'conversion', 'retention', 'reactivation', 'feedback'];
const STATUSES = ['draft', 'scheduled', 'running', 'paused', 'completed', 'cancelled'];
const EVENT_TYPES = ['delivered', 'bounced', 'failed', 'opened', 'clicked', 'converted', 'unsubscribed', 'complained'];

const tone = (status: string): any => {
  if (['active', 'running', 'completed', 'delivered', 'approved'].includes(status)) return 'default';
  if (['draft', 'scheduled', 'queued', 'paused', 'pending'].includes(status)) return 'secondary';
  if (['bounced', 'failed', 'suppressed', 'cancelled', 'complained'].includes(status)) return 'destructive';
  return 'outline';
};

interface Form {
  [key: string]: string;
}
const emptyForm = (): Form => ({
  name: '',
  entity_type: 'customer',
  rules: '{"logic":"and","rules":[{"field":"tier","op":"eq","value":"gold"}]}',
  records: '[]',
  objective: 'awareness',
  channel: 'email',
  segment_id: '',
  budget: '0',
  currency: 'INR',
  variant_key: 'A',
  subject: '',
  content: '',
  weight: '50',
  scheduled_at: '',
  status: 'running',
  recipients: '[{"address":"buyer@example.com","type":"customer"}]',
  event_type: 'opened',
  revenue: '0',
  address: '',
  reason: '',
});

export default function CampaignsPage() {
  const [summary, setSummary] = useState<any>(null);
  const [segments, setSegments] = useState<any[]>([]);
  const [campaigns, setCampaigns] = useState<any[]>([]);
  const [sends, setSends] = useState<any[]>([]);
  const [suppressions, setSuppressions] = useState<any[]>([]);
  const [report, setReport] = useState<any>(null);
  const [tab, setTab] = useState<Tab>('overview');
  const [loading, setLoading] = useState(true);
  const [action, setAction] = useState<Action | null>(null);
  const [targetId, setTargetId] = useState('');
  const [form, setForm] = useState<Form>(emptyForm());
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [s, seg, camp, snd, sup] = await Promise.all([
        apiGet<any>('/private/campaigns/summary'),
        apiGet<any[]>('/private/campaigns/segments'),
        apiGet<any[]>('/private/campaigns/campaigns'),
        apiGet<any[]>('/private/campaigns/sends'),
        apiGet<any[]>('/private/campaigns/suppressions'),
      ]);
      setSummary(s);
      setSegments(seg || []);
      setCampaigns(camp || []);
      setSends(snd || []);
      setSuppressions(sup || []);
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Unable to load campaigns'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const open = (next: Action, id = '') => {
    setAction(next);
    setTargetId(id);
    setForm(emptyForm());
    setSaving(false);
  };

  const parseJson = (value: string, label: string) => {
    try {
      return JSON.parse(value);
    } catch {
      throw new Error(`${label} must be valid JSON`);
    }
  };

  const submit = async () => {
    if (!action) return;
    setSaving(true);
    try {
      switch (action) {
        case 'segment':
          await apiPost('/private/campaigns/segments', {
            name: form.name,
            entity_type: form.entity_type,
            rules: parseJson(form.rules, 'Rules'),
          });
          break;
        case 'evaluate': {
          const result = await apiPost<any>(`/private/campaigns/segments/${targetId}/evaluate`, {
            records: parseJson(form.records, 'Records'),
            limit: 50,
          });
          toast.info(`Matched ${result.matched} of ${result.evaluated} records`);
          break;
        }
        case 'campaign':
          await apiPost('/private/campaigns/campaigns', {
            name: form.name,
            objective: form.objective,
            channel: form.channel,
            segment_id: form.segment_id || undefined,
            budget: Number(form.budget),
            currency: form.currency,
          });
          break;
        case 'variant':
          await apiPost(`/private/campaigns/campaigns/${targetId}/variants`, {
            variant_key: form.variant_key,
            subject: form.subject,
            content: form.content,
            weight: Number(form.weight),
          });
          break;
        case 'schedule':
          await apiPost(`/private/campaigns/campaigns/${targetId}/schedule`, {
            scheduled_at: form.scheduled_at || undefined,
          });
          break;
        case 'transition':
          await apiPost(`/private/campaigns/campaigns/${targetId}/transition`, {
            status: form.status,
          });
          break;
        case 'launch': {
          const result = await apiPost<any>(`/private/campaigns/campaigns/${targetId}/launch`, {
            recipients: parseJson(form.recipients, 'Recipients'),
          });
          toast.info(`Queued ${result.queued}, suppressed ${result.suppressed}`);
          break;
        }
        case 'event':
          await apiPost(`/private/campaigns/sends/${targetId}/events`, {
            event_type: form.event_type,
            revenue: Number(form.revenue),
          });
          break;
        case 'suppression':
          await apiPost('/private/campaigns/suppressions', {
            address: form.address,
            channel: form.channel,
            reason: form.reason,
          });
          break;
      }
      toast.success('Campaign action completed');
      setAction(null);
      await load();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Campaign action failed'));
    } finally {
      setSaving(false);
    }
  };

  const showReport = async (id: string) => {
    try {
      setReport(await apiGet<any>(`/private/campaigns/campaigns/${id}/report`));
      toast.success('A/B report loaded');
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Unable to load report'));
    }
  };

  const field = (
    key: string,
    label: string,
    type: 'text' | 'number' | 'select' | 'textarea' = 'text',
    options: string[] = [],
  ) => (
    <label className="flex flex-col gap-1 text-sm" key={key}>
      <span className="text-muted-foreground">{label}</span>
      {type === 'select' ? (
        <Select value={form[key]} onValueChange={(value) => setForm({ ...form, [key]: value })}>
          {options.map((option) => (
            <option key={option} value={option}>{option}</option>
          ))}
        </Select>
      ) : type === 'textarea' ? (
        <Textarea value={form[key]} onChange={(event) => setForm({ ...form, [key]: event.target.value })} />
      ) : (
        <Input type={type} value={form[key]} onChange={(event) => setForm({ ...form, [key]: event.target.value })} />
      )}
    </label>
  );

  const modalFields = (): React.ReactNode => {
    switch (action) {
      case 'segment':
        return (
          <>
            {field('name', 'Segment name')}
            {field('entity_type', 'Entity type', 'select', ['customer', 'supplier', 'lead', 'contact'])}
            {field('rules', 'Rules (JSON)', 'textarea')}
          </>
        );
      case 'evaluate':
        return field('records', 'Records (JSON array)', 'textarea');
      case 'campaign':
        return (
          <>
            {field('name', 'Campaign name')}
            {field('objective', 'Objective', 'select', OBJECTIVES)}
            {field('channel', 'Channel', 'select', CHANNELS)}
            {field('segment_id', 'Segment ID (optional UUID)')}
            {field('budget', 'Budget', 'number')}
            {field('currency', 'Currency')}
          </>
        );
      case 'variant':
        return (
          <>
            {field('variant_key', 'Variant key')}
            {field('subject', 'Subject')}
            {field('content', 'Content', 'textarea')}
            {field('weight', 'Weight (1-100)', 'number')}
          </>
        );
      case 'schedule':
        return field('scheduled_at', 'Schedule at (ISO date, optional)');
      case 'transition':
        return field('status', 'New status', 'select', STATUSES);
      case 'launch':
        return field('recipients', 'Recipients (JSON array)', 'textarea');
      case 'event':
        return (
          <>
            {field('event_type', 'Event type', 'select', EVENT_TYPES)}
            {field('revenue', 'Revenue', 'number')}
          </>
        );
      case 'suppression':
        return (
          <>
            {field('address', 'Address')}
            {field('channel', 'Channel', 'select', CHANNELS)}
            {field('reason', 'Reason')}
          </>
        );
      default:
        return null;
    }
  };

  const modalTitle: Record<Action, string> = {
    segment: 'New audience segment',
    evaluate: 'Evaluate segment',
    campaign: 'New campaign',
    variant: 'Add A/B variant',
    schedule: 'Schedule campaign',
    transition: 'Change campaign status',
    launch: 'Launch campaign',
    event: 'Record engagement event',
    suppression: 'Add suppression',
  };

  const tabs: { id: Tab; label: string; icon: React.ReactNode }[] = [
    { id: 'overview', label: 'Overview', icon: <Activity className="h-4 w-4" /> },
    { id: 'segments', label: 'Segments', icon: <Users className="h-4 w-4" /> },
    { id: 'campaigns', label: 'Campaigns', icon: <Megaphone className="h-4 w-4" /> },
    { id: 'sends', label: 'Sends', icon: <Send className="h-4 w-4" /> },
    { id: 'suppressions', label: 'Suppressions', icon: <FileText className="h-4 w-4" /> },
  ];

  return (
    <div className="flex flex-col gap-6 p-6">
      <Toaster position="top-right" />
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Campaigns</h1>
          <p className="text-muted-foreground text-sm">
            Rule-based audiences, A/B variants, send ledger and engagement attribution.
          </p>
        </div>
        <Button variant="outline" onClick={() => void load()} disabled={loading}>
          <RefreshCw className="mr-2 h-4 w-4" /> Refresh
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-4 md:grid-cols-5">
        {[
          ['Campaigns', summary?.campaign_count],
          ['Segments', summary?.segment_count],
          ['Sends', summary?.total_sends],
          ['Delivery rate', summary ? `${summary.rates?.delivery_rate ?? 0}%` : '—'],
          ['Conversion rate', summary ? `${summary.rates?.conversion_rate ?? 0}%` : '—'],
        ].map(([label, value]) => (
          <Card className="p-4" key={String(label)}>
            <div className="text-muted-foreground text-xs">{label}</div>
            {loading ? <Skeleton className="mt-2 h-6 w-20" /> : <div className="mt-1 text-lg font-semibold">{String(value ?? '—')}</div>}
          </Card>
        ))}
      </div>

      <div className="flex flex-wrap gap-2">
        {tabs.map((item) => (
          <Button key={item.id} variant={tab === item.id ? 'default' : 'outline'} onClick={() => setTab(item.id)}>
            {item.icon}
            <span className="ml-2">{item.label}</span>
          </Button>
        ))}
      </div>

      {loading ? (
        <Skeleton className="h-64 w-full" />
      ) : (
        <>
          {tab === 'overview' && (
            <div className="grid gap-4 md:grid-cols-2">
              <Card className="p-4">
                <h3 className="font-medium">Campaign status</h3>
                <div className="mt-3 flex flex-wrap gap-2">
                  {Object.entries(summary?.by_status ?? {}).map(([key, value]) => (
                    <Badge key={key} variant={tone(key)}>{key}: {String(value)}</Badge>
                  ))}
                </div>
              </Card>
              <Card className="p-4">
                <h3 className="font-medium">Engagement funnel</h3>
                <p className="text-muted-foreground mt-3 text-sm">
                  Delivered {summary?.rates?.delivered ?? 0} · Opened {summary?.rates?.opened ?? 0} ·
                  Clicked {summary?.rates?.clicked ?? 0} · Converted {summary?.rates?.converted ?? 0}
                </p>
                <p className="mt-2 text-sm">Revenue attributed: {summary?.rates?.total_revenue ?? 0}</p>
              </Card>
              {report && (
                <Card className="p-4 md:col-span-2">
                  <div className="flex items-center justify-between">
                    <h3 className="font-medium">A/B report — {report.campaign_name}</h3>
                    <Badge variant="secondary">Winner: {report.winner?.winner ?? 'insufficient data'}</Badge>
                  </div>
                  <div className="mt-3 overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead className="text-muted-foreground text-left">
                        <tr><th className="p-2">Variant</th><th>Delivered</th><th>Opened</th><th>Converted</th><th>Revenue</th></tr>
                      </thead>
                      <tbody>
                        {(report.winner?.stats ?? []).map((v: any) => (
                          <tr key={v.variant_key} className="border-t">
                            <td className="p-2">{v.variant_key}</td>
                            <td>{v.delivered}</td><td>{v.opened}</td><td>{v.converted}</td><td>{v.revenue}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </Card>
              )}
            </div>
          )}

          {tab === 'segments' && (
            <Card className="p-4">
              <div className="mb-4 flex justify-between">
                <h3 className="font-medium">Audience segments</h3>
                <Button size="sm" onClick={() => open('segment')}><Plus className="mr-2 h-4 w-4" /> New segment</Button>
              </div>
              {segments.length === 0 ? (
                <EmptyState title="No segments" description="Define a rule-based audience to target." />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="text-muted-foreground text-left">
                      <tr><th className="p-2">Name</th><th>Entity</th><th>Last match</th><th>Status</th><th /></tr>
                    </thead>
                    <tbody>
                      {segments.map((s) => (
                        <tr key={s.id} className="border-t">
                          <td className="p-2">{s.name}</td>
                          <td>{s.entity_type}</td>
                          <td>{s.last_count}</td>
                          <td><Badge variant={tone(s.status)}>{s.status}</Badge></td>
                          <td className="p-2 text-right">
                            <Button size="sm" variant="outline" onClick={() => open('evaluate', s.id)}>
                              <BarChart3 className="mr-1 h-3 w-3" /> Evaluate
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          )}

          {tab === 'campaigns' && (
            <Card className="p-4">
              <div className="mb-4 flex justify-between">
                <h3 className="font-medium">Campaigns</h3>
                <Button size="sm" onClick={() => open('campaign')}><Plus className="mr-2 h-4 w-4" /> New campaign</Button>
              </div>
              {campaigns.length === 0 ? (
                <EmptyState title="No campaigns" description="Create a campaign and add variants." />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="text-muted-foreground text-left">
                      <tr>
                        <th className="p-2">Campaign</th><th>Channel</th><th>Objective</th>
                        <th>Status</th><th className="text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {campaigns.map((c) => (
                        <tr key={c.id} className="border-t">
                          <td className="p-2">{c.name}</td>
                          <td>{c.channel}</td>
                          <td>{c.objective}</td>
                          <td><Badge variant={tone(c.status)}>{c.status}</Badge></td>
                          <td className="p-2">
                            <div className="flex justify-end gap-1">
                              <Button size="sm" variant="outline" onClick={() => open('variant', c.id)}>Variant</Button>
                              <Button size="sm" variant="outline" onClick={() => open('schedule', c.id)}>Schedule</Button>
                              <Button size="sm" variant="outline" onClick={() => open('launch', c.id)}>Launch</Button>
                              <Button size="sm" variant="outline" onClick={() => open('transition', c.id)}>Status</Button>
                              <Button size="sm" variant="outline" onClick={() => void showReport(c.id)}>Report</Button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          )}

          {tab === 'sends' && (
            <Card className="p-4">
              <h3 className="mb-4 font-medium">Recipient sends</h3>
              {sends.length === 0 ? (
                <EmptyState title="No sends" description="Launch a campaign to create sends." />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="text-muted-foreground text-left">
                      <tr><th className="p-2">Address</th><th>Variant</th><th>Status</th><th>Sent</th><th /></tr>
                    </thead>
                    <tbody>
                      {sends.slice(0, 100).map((s) => (
                        <tr key={s.id} className="border-t">
                          <td className="p-2">{s.recipient_address}</td>
                          <td>{s.variant_key || '—'}</td>
                          <td><Badge variant={tone(s.status)}>{s.status}</Badge></td>
                          <td>{s.sent_at ? new Date(s.sent_at).toLocaleDateString() : '—'}</td>
                          <td className="p-2 text-right">
                            <Button size="sm" variant="outline" onClick={() => open('event', s.id)}>Log event</Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          )}

          {tab === 'suppressions' && (
            <Card className="p-4">
              <div className="mb-4 flex justify-between">
                <h3 className="font-medium">Suppression list</h3>
                <Button size="sm" onClick={() => open('suppression')}><Plus className="mr-2 h-4 w-4" /> Add address</Button>
              </div>
              {suppressions.length === 0 ? (
                <EmptyState title="No suppressions" description="Unsubscribed and bounced addresses appear here." />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="text-muted-foreground text-left">
                      <tr><th className="p-2">Address</th><th>Channel</th><th>Reason</th></tr>
                    </thead>
                    <tbody>
                      {suppressions.map((s) => (
                        <tr key={s.id} className="border-t">
                          <td className="p-2">{s.address}</td>
                          <td>{s.channel}</td>
                          <td>{s.reason}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          )}
        </>
      )}

      <Modal open={action !== null} onClose={() => setAction(null)} title={action ? modalTitle[action] : ''}>
        <div className="flex flex-col gap-4">
          {modalFields()}
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setAction(null)}>Cancel</Button>
            <Button onClick={() => void submit()} disabled={saving}>{saving ? 'Working…' : 'Submit'}</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
