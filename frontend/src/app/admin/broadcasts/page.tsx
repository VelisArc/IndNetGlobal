'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  CheckCircle,
  Clock,
  Eye,
  Mail,
  Megaphone,
  Radio,
  RefreshCw,
  Send,
  Users,
} from 'lucide-react';
import { apiGet, apiPost } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/ui/empty-state';
import { Toaster, toast } from 'sonner';
import { useAuthStore } from '@/stores/auth-store';
import { canManageCustomerTeams } from '@/lib/admin-access';
import {
  AdminPageHeader,
  AdminTableHead,
  AdminTableShell,
  StatCard,
  StatusPill,
  ToneChip,
  errorMessage,
  formatDate,
} from '@/components/admin/admin-ui';

interface BroadcastRecord {
  id: string;
  title: string;
  message: string;
  priority: string;
  audience: string;
  channel: string;
  sent_by: string;
  author_name?: string;
  recipient_count: number;
  created_at: string;
}

export default function AdminBroadcastsPage() {
  const { user: currentUser } = useAuthStore();
  const readOnly = !canManageCustomerTeams(currentUser?.role);
  const [broadcasts, setBroadcasts] = useState<BroadcastRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);

  // Form State
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [priority, setPriority] = useState('normal');
  const [audience, setAudience] = useState('all');
  const [channel, setChannel] = useState('both');
  const [recipientPreview, setRecipientPreview] = useState<{ org_count: number; estimated_recipients: number }>({
    org_count: 0,
    estimated_recipients: 0,
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [list, count] = await Promise.all([
        apiGet<BroadcastRecord[]>('/private/admin/broadcasts'),
        apiGet<{ org_count: number; estimated_recipients: number }>(
          `/private/admin/broadcasts/audience-count?audience=${audience}`
        ),
      ]);
      setBroadcasts(list || []);
      setRecipientPreview(count);
    } catch (err) {
      toast.error(errorMessage(err, 'Failed to load broadcasts'));
    } finally {
      setLoading(false);
    }
  }, [audience]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleAudienceChange = async (aud: string) => {
    setAudience(aud);
    try {
      const count = await apiGet<{ org_count: number; estimated_recipients: number }>(
        `/private/admin/broadcasts/audience-count?audience=${aud}`
      );
      setRecipientPreview(count);
    } catch {
      // preview error handled silently
    }
  };

  const handleSendBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !message.trim()) {
      toast.error('Title and message are required');
      return;
    }
    if (readOnly) return;

    setSending(true);
    try {
      const res = await apiPost<BroadcastRecord>('/private/admin/broadcasts', {
        title,
        message,
        priority,
        audience,
        channel,
      });
      toast.success(`Broadcast dispatched to ${res.recipient_count} recipients!`);
      setTitle('');
      setMessage('');
      void load();
    } catch (err) {
      toast.error(errorMessage(err, 'Failed to dispatch broadcast'));
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-4">
      <Toaster position="top-right" richColors />

      <AdminPageHeader
        title="Organization Notification Broadcast"
        description="Compose system announcements, maintenance notices, and operational alerts delivered directly into tenant workspaces and notification centers."
        action={
          <Button size="sm" variant="outline" className="!rounded-none" onClick={() => void load()}>
            <RefreshCw className="mr-1 h-3.5 w-3.5" /> Refresh
          </Button>
        }
      />

      {/* KPI Stats */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatCard
          label="Total Broadcasts Sent"
          value={broadcasts.length}
          hint="Historical alerts"
          tone="blue"
          icon={<Megaphone className="h-5 w-5" />}
        />
        <StatCard
          label="Target Audience Reach"
          value={recipientPreview.estimated_recipients}
          hint={`Across ${recipientPreview.org_count} organisations`}
          tone="emerald"
          icon={<Users className="h-5 w-5" />}
        />
        <StatCard
          label="Delivery Channels"
          value="In-App + Email"
          hint="Email requires SMTP configuration"
          tone="indigo"
          icon={<Radio className="h-5 w-5" />}
        />
        <StatCard
          label="Dispatch Mode"
          value="Best effort"
          hint="Per-chunk failures are logged, not retried"
          tone="amber"
          icon={<CheckCircle className="h-5 w-5" />}
        />
      </div>

      {/* Broadcast Composer */}
      {!readOnly && (
        <form onSubmit={handleSendBroadcast} className="border border-slate-200 bg-white p-4 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <Megaphone className="h-4 w-4 text-blue-600" />
              <h3 className="text-sm font-bold text-slate-900">Compose System Broadcast</h3>
            </div>
            <div className="text-[11px] text-slate-500">
              Estimated Reach:{' '}
              <strong className="text-blue-700 tabular-nums">{recipientPreview.estimated_recipients} members</strong> (
              {recipientPreview.org_count} companies)
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1">
              <label className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Target Audience
              </label>
              <select
                value={audience}
                onChange={(e) => handleAudienceChange(e.target.value)}
                className="w-full border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-slate-400"
              >
                <option value="all">All Registered Organizations</option>
                <option value="verified">Verified Organizations Only</option>
                <option value="suppliers">Suppliers & Manufacturers Only</option>
                <option value="buyers">Buyers Only</option>
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Priority Level
              </label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value)}
                className="w-full border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-slate-400"
              >
                <option value="normal">Normal Priority</option>
                <option value="high">High Priority</option>
                <option value="urgent">Urgent / High Priority</option>
                <option value="low">Low Priority Informational</option>
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Delivery Channel
              </label>
              <select
                value={channel}
                onChange={(e) => setChannel(e.target.value)}
                className="w-full border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-slate-400"
              >
                <option value="both">In-App Notification + Email Digest</option>
                <option value="in_app">In-App Notification Only</option>
                <option value="email">Email Broadcast Only</option>
              </select>
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
              Broadcast Headline / Subject
            </label>
            <input
              className="w-full border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-slate-400"
              placeholder="e.g. Scheduled Maintenance Window: Sunday 02:00 UTC"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
            />
          </div>

          <div className="space-y-1">
            <label className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
              Message Content
            </label>
            <textarea
              rows={3}
              className="w-full border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-slate-400"
              placeholder="Write announcement details for all recipients across workspace dashboards..."
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              required
            />
          </div>

          <div className="flex items-center justify-between border-t border-slate-100 pt-3">
            <p className="text-[11px] text-slate-400">
              Dispatches immediately to all matched members with audit tracking.
            </p>
            <Button
              type="submit"
              size="sm"
              className="!rounded-none bg-blue-600 hover:bg-blue-700 text-white"
              isLoading={sending}
            >
              <Send className="mr-1 h-3.5 w-3.5" /> Dispatch Broadcast
            </Button>
          </div>
        </form>
      )}

      {/* Broadcast History Table */}
      <div className="space-y-2">
        <h3 className="text-sm font-bold text-slate-900">Broadcast Dispatch History</h3>
        {loading ? (
          <div className="space-y-2">
            {[1, 2, 3].map((i) => (
              <Skeleton key={i} variant="card" className="h-16" />
            ))}
          </div>
        ) : broadcasts.length === 0 ? (
          <EmptyState
            icon={<Bell className="h-8 w-8 text-slate-300" />}
            title="No broadcasts dispatched yet"
            description="Use the composer above to publish announcements to organizations."
          />
        ) : (
          <AdminTableShell>
            <table className="w-full text-left text-xs">
              <AdminTableHead>
                <th className="p-3 pl-4">Subject & Message</th>
                <th className="p-3">Audience</th>
                <th className="p-3">Priority</th>
                <th className="p-3">Channel</th>
                <th className="p-3">Recipients</th>
                <th className="p-3">Author</th>
                <th className="p-3 pr-4 text-right">Dispatched</th>
              </AdminTableHead>
              <tbody className="divide-y divide-slate-100">
                {broadcasts.map((b) => (
                  <tr key={b.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="p-3 pl-4 max-w-sm">
                      <p className="font-bold text-slate-900">{b.title}</p>
                      <p className="text-[11px] text-slate-500 line-clamp-1 mt-0.5">{b.message}</p>
                    </td>
                    <td className="p-3">
                      <ToneChip tone="blue" className="capitalize">
                        {b.audience}
                      </ToneChip>
                    </td>
                    <td className="p-3">
                      <StatusPill status={b.priority} />
                    </td>
                    <td className="p-3 capitalize text-slate-600 font-medium">
                      {b.channel.replace('_', ' ')}
                    </td>
                    <td className="p-3 font-semibold text-slate-800 tabular-nums">
                      {b.recipient_count}
                    </td>
                    <td className="p-3 text-slate-600">{b.author_name || 'Admin'}</td>
                    <td className="p-3 pr-4 text-right text-slate-500 tabular-nums">
                      {formatDate(b.created_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </AdminTableShell>
        )}
      </div>
    </div>
  );
}
