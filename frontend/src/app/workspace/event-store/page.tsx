'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Database, Activity, RefreshCw, ShieldCheck, Link, Clock, BarChart3 } from '@/components/icons/lucide-fallback';
import { Toaster, toast } from 'sonner';
import { apiGet, apiPost, apiErrorMessage } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

interface EventView {
  id: string;
  aggregate_type: string;
  aggregate_id: string;
  version: number;
  event_type: string;
  event_name: string;
  payload: Record<string, unknown>;
  metadata: Record<string, unknown>;
  created_at: string;
}

interface SnapshotView {
  id: string;
  aggregate_type: string;
  aggregate_id: string;
  version: number;
  state: Record<string, unknown>;
  event_count: number;
  created_at: string;
}

interface ProjectionView {
  id: string;
  name: string;
  status: string;
  stats: Record<string, unknown>;
  updated_at: string;
}

interface SubscriptionView {
  id: string;
  name: string;
  endpoint: string;
  status: string;
  updated_at: string;
}

interface Analytics {
  total_events: number;
  total_snapshots: number;
  total_projections: number;
  total_subscriptions: number;
  events_by_type: Array<{ event_type: string; count: string }>;
}

export default function EventStorePage() {
  const [analytics, setAnalytics] = useState<Analytics | null>(null);
  const [events, setEvents] = useState<EventView[]>([]);
  const [snapshots, setSnapshots] = useState<SnapshotView[]>([]);
  const [projections, setProjections] = useState<ProjectionView[]>([]);
  const [subscriptions, setSubscriptions] = useState<SubscriptionView[]>([]);
  const [loading, setLoading] = useState(true);
  const [newEvent, setNewEvent] = useState('');
  const [newAggType, setNewAggType] = useState('order');
  const [newAggId, setNewAggId] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [a, e, s, p, sub] = await Promise.allSettled([
        apiGet<Analytics>('/private/event-store/analytics'),
        apiGet<{ events: EventView[]; total: number; has_more: boolean }>(
          '/private/event-store/events?limit=20',
        ),
        apiGet<SnapshotView[]>('/private/event-store/snapshots?limit=20'),
        apiGet<ProjectionView[]>('/private/event-store/projections?limit=20'),
        apiGet<SubscriptionView[]>('/private/event-store/subscriptions?limit=20'),
      ]);
      if (a.status === 'fulfilled') setAnalytics(a.value);
      if (e.status === 'fulfilled') setEvents(e.value.events);
      if (s.status === 'fulfilled') setSnapshots(s.value);
      if (p.status === 'fulfilled') setProjections(p.value);
      if (sub.status === 'fulfilled') setSubscriptions(sub.value);
    } catch {
      // handled per-request below via apiErrorMessage; silent for partial loads
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const appendEvent = async () => {
    if (!newEvent.trim() || !newAggId.trim()) {
      toast.error('Please enter an event type and aggregate id');
      return;
    }
    try {
      await apiPost('/private/event-store/events', {
        organization_id: localStorage.getItem('organization_id'),
        aggregate_type: newAggType,
        aggregate_id: newAggId,
        version: 1,
        event_type: newEvent,
        event_name: newEvent,
        payload: { source: 'ui' },
      });
      toast.success('Event appended to the store');
      setNewEvent('');
      void load();
    } catch (caught) {
      toast.error(apiErrorMessage(caught, 'Failed to append event'));
    }
  };

  const statusColor = (status: string) => {
    switch (status) {
      case 'active': return 'bg-emerald-100 text-emerald-700';
      case 'failed': return 'bg-rose-100 text-rose-700';
      case 'paused': return 'bg-amber-100 text-amber-700';
      default: return 'bg-slate-100 text-slate-500';
    }
  };

  return (
    <div className="space-y-5">
      <Toaster position="top-right" richColors />
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-slate-900">Event Store</h1>
          <p className="mt-1 max-w-3xl text-sm text-slate-500">
            Immutable, append-only event store for event sourcing, CQRS and
            tamper-evident audit trails across the platform.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" onClick={() => void load()} disabled={loading} leftIcon={<RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />}>
            Refresh
          </Button>
        </div>
      </header>

      {analytics && (
        <div className="grid gap-3 sm:grid-cols-4">
          <Card>
            <CardHeader className="p-4"><CardTitle className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">Total Events</CardTitle></CardHeader>
            <CardContent className="p-4"><p className="text-2xl font-semibold text-slate-900">{analytics.total_events}</p></CardContent>
          </Card>
          <Card>
            <CardHeader className="p-4"><CardTitle className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">Snapshots</CardTitle></CardHeader>
            <CardContent className="p-4"><p className="text-2xl font-semibold text-slate-900">{analytics.total_snapshots}</p></CardContent>
          </Card>
          <Card>
            <CardHeader className="p-4"><CardTitle className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">Projections</CardTitle></CardHeader>
            <CardContent className="p-4"><p className="text-2xl font-semibold text-slate-900">{analytics.total_projections}</p></CardContent>
          </Card>
          <Card>
            <CardHeader className="p-4"><CardTitle className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">Subscriptions</CardTitle></CardHeader>
            <CardContent className="p-4"><p className="text-2xl font-semibold text-slate-900">{analytics.total_subscriptions}</p></CardContent>
          </Card>
        </div>
      )}

      <div className="grid gap-4">
        {/* Append event */}
        <section className="border border-slate-200 rounded-lg bg-white p-5 sm:col-span-2 lg:col-span-3">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-slate-900">Append Event</h2>
          </div>
          <div className="grid gap-3 sm:grid-cols-4">
            <div className="col-span-2 sm:col-span-3">
              <Label className="text-[10px] text-slate-500">Event type</Label>
              <Input value={newEvent} onChange={(e) => setNewEvent(e.target.value)} placeholder="e.g. order.created" />
            </div>
            <div>
              <Label className="text-[10px] text-slate-500">Aggregate type</Label>
              <Input value={newAggType} onChange={(e) => setNewAggType(e.target.value)} placeholder="order" />
            </div>
            <div>
              <Label className="text-[10px] text-slate-500">Aggregate id</Label>
              <Input value={newAggId} onChange={(e) => setNewAggId(e.target.value)} placeholder="uuid" />
            </div>
            <div className="flex items-end">
              <Button onClick={appendEvent} disabled={loading || !newEvent.trim() || !newAggId.trim()}>Append</Button>
            </div>
          </div>
          <p className="text-[10px] text-slate-400 mt-2">Each event is immutable and versioned per aggregate.</p>
        </section>

        {/* Analytics / events by type */}
        {analytics && (
          <section className="border border-slate-200 rounded-lg bg-white p-5 sm:col-span-2 lg:col-span-1">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-semibold text-slate-900">Events by Type</h2>
            </div>
            <div className="space-y-2">
              {analytics.events_by_type.slice(0, 6).map((item) => (
                <div key={item.event_type} className="flex justify-between items-center text-sm">
                  <span className="text-slate-600">{item.event_type}</span>
                  <span className="font-medium text-slate-900">{item.count}</span>
                </div>
              ))}
              {analytics.events_by_type.length === 0 && <p className="text-slate-400 text-xs">No events yet</p>}
            </div>
          </section>
        )}
      </div>

      {/* Streams */}
      <section className="border border-slate-200 rounded-lg bg-white p-5">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm font-semibold text-slate-900">Recent Event Stream</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="text-left text-[10px] font-bold text-slate-400 uppercase border-b border-slate-100">
                <th className="p-3">Event</th>
                <th className="p-3">Type</th>
                <th className="p-3">Aggregate</th>
                <th className="p-3">Version</th>
                <th className="p-3">Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {events.map((ev) => (
                <tr key={ev.id} className="hover:bg-slate-50">
                  <td className="p-3 font-medium text-slate-900 truncate max-w-[150px]">{ev.event_name}</td>
                  <td className="p-3 text-slate-500 truncate max-w-[120px]">{ev.event_type}</td>
                  <td className="p-3 text-slate-500 truncate max-w-[120px]">{ev.aggregate_type}</td>
                  <td className="p-3 text-slate-500">{ev.version}</td>
                  <td className="p-3 text-slate-500 text-[10px]">{new Date(ev.created_at).toLocaleString()}</td>
                </tr>
              ))}
              {events.length === 0 && (
                <tr><td colSpan={5} className="p-4 text-center text-slate-400 text-xs">No events yet. Append your first event above.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Projections & subscriptions */}
      <div className="grid gap-4">
        <section className="border border-slate-200 rounded-lg bg-white p-5 sm:col-span-2 lg:col-span-2">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-slate-900">Projections</h2>
          </div>
          <div className="space-y-2">
            {projections.map((proj) => (
              <div key={proj.id} className="p-3 rounded border border-slate-200 bg-slate-50/50">
                <div className="flex justify-between">
                  <div className="font-medium text-slate-900 text-sm">{proj.name}</div>
                  <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[9px] font-semibold ${statusColor(proj.status)}`}>
                    {proj.status}
                  </span>
                </div>
                <div className="text-xs text-slate-500 mt-1">{JSON.stringify(proj.stats || {})}</div>
              </div>
            ))}
            {projections.length === 0 && <p className="text-center text-slate-400 text-xs py-4">No projections</p>}
          </div>
        </section>
        <section className="border border-slate-200 rounded-lg bg-white p-5 sm:col-span-2 lg:col-span-2">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-slate-900">Subscriptions</h2>
          </div>
          <div className="space-y-2">
            {subscriptions.map((sub) => (
              <div key={sub.id} className="p-3 rounded border border-slate-200 bg-slate-50/50">
                <div className="flex justify-between">
                  <div className="font-medium text-slate-900 text-sm truncate max-w-[140px]">{sub.name}</div>
                  <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[9px] font-semibold ${statusColor(sub.status)}`}>
                    {sub.status}
                  </span>
                </div>
                <div className="text-xs text-slate-500 mt-1 truncate">{sub.endpoint}</div>
              </div>
            ))}
            {subscriptions.length === 0 && <p className="text-center text-slate-400 text-xs py-4">No subscriptions</p>}
          </div>
        </section>
      </div>

      <p className="text-[11px] text-slate-400">
        The event store is append-only: events are never mutated or deleted,
        giving you a complete tamper-evident history and the ability to replay
        streams to rebuild any read model.
      </p>
    </div>
  );
}
