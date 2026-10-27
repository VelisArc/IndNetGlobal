'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle,
  Eye,
  MessageSquare,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  UserX,
  X,
} from 'lucide-react';
import { apiGet, apiPatch } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/ui/empty-state';
import { Toaster, toast } from 'sonner';
import { useAuthStore } from '@/stores/auth-store';
import { canManageUserStatus } from '@/lib/admin-access';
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

interface ChatReport {
  id: string;
  reporter_org_id: string;
  reporter_org_name: string;
  reported_org_id: string;
  reported_org_name: string;
  reason: string;
  status: string;
  notes?: string;
  created_at: string;
}

export default function AdminChatModerationPage() {
  const { user: currentUser } = useAuthStore();
  const readOnly = !canManageUserStatus(currentUser?.role);
  const [reports, setReports] = useState<ChatReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiGet<ChatReport[]>('/private/admin/chat-reports');
      setReports(data || []);
    } catch (err) {
      toast.error(errorMessage(err, 'Failed to load chat moderation reports'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleModerate = async (reportId: string, nextStatus: string) => {
    setBusyId(reportId);
    try {
      await apiPatch(`/private/admin/chat-reports/${reportId}`, {
        status: nextStatus,
        notes: `Marked ${nextStatus} by moderator`,
      });
      toast.success(`Report status updated to ${nextStatus}`);
      void load();
    } catch (err) {
      toast.error(errorMessage(err, 'Failed to update report'));
    } finally {
      setBusyId(null);
    }
  };

  const pendingCount = reports.filter((r) => r.status === 'pending').length;

  return (
    <div className="space-y-4">
      <Toaster position="top-right" richColors />

      <AdminPageHeader
        title="Trust & Safety: Moderation Queue"
        description="Review reported B2B conversations and trust & safety flags without exposing end-to-end private conversation messages. Reporter intake is not connected yet, so this queue only shows reports created through the admin API."
        action={
          <Button size="sm" variant="outline" className="!rounded-none" onClick={() => void load()}>
            <RefreshCw className="mr-1 h-3.5 w-3.5" /> Refresh
          </Button>
        }
      />

      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatCard
          label="Total Reports Filed"
          value={reports.length}
          hint="All-time safety flags"
          tone="blue"
          icon={<MessageSquare className="h-5 w-5" />}
        />
        <StatCard
          label="Pending Review"
          value={pendingCount}
          hint={pendingCount > 0 ? 'Requires attention' : 'Queue is clear'}
          tone={pendingCount > 0 ? 'amber' : 'emerald'}
          icon={<AlertTriangle className="h-5 w-5" />}
        />
        <StatCard
          label="Resolved / Action Taken"
          value={reports.filter((r) => r.status === 'resolved').length}
          hint="Enforced violations"
          tone="rose"
          icon={<UserX className="h-5 w-5" />}
        />
        <StatCard
          label="Dismissed / False Alarm"
          value={reports.filter((r) => r.status === 'dismissed').length}
          hint="Cleared reports"
          tone="slate"
          icon={<ShieldCheck className="h-5 w-5" />}
        />
      </div>

      {/* Reports Table */}
      <div className="space-y-2">
        <div className="flex items-center justify-between border-b border-slate-200 pb-2">
          <h3 className="text-sm font-bold text-slate-900">Incident Moderation Queue</h3>
          <span className="text-[11px] text-slate-500">
            Reporter context & metadata exposed without breaching private body encryption.
          </span>
        </div>

        {loading ? (
          <div className="space-y-2">
            {[1, 2, 3].map((i) => (
              <Skeleton key={i} variant="card" className="h-16" />
            ))}
          </div>
        ) : reports.length === 0 ? (
          <EmptyState
            icon={<ShieldCheck className="h-8 w-8 text-slate-300" />}
            title="Moderation queue is clean"
            description="No suspicious activity or chat abuse reports currently pending review."
          />
        ) : (
          <AdminTableShell>
            <table className="w-full text-left text-xs">
              <AdminTableHead>
                <th className="p-3 pl-4">Reporting Party</th>
                <th className="p-3">Reported Entity</th>
                <th className="p-3">Reason / Context</th>
                <th className="p-3">Status</th>
                <th className="p-3">Reported At</th>
                <th className="p-3 pr-4 text-right">Moderation Actions</th>
              </AdminTableHead>
              <tbody className="divide-y divide-slate-100">
                {reports.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="p-3 pl-4 font-semibold text-slate-900">
                      {r.reporter_org_name}
                    </td>
                    <td className="p-3 font-semibold text-rose-800">
                      {r.reported_org_name}
                    </td>
                    <td className="p-3 max-w-sm text-slate-700">
                      <p className="line-clamp-2">{r.reason}</p>
                      {r.notes && (
                        <p className="mt-1 text-[10px] text-slate-400 italic">Notes: {r.notes}</p>
                      )}
                    </td>
                    <td className="p-3">
                      <StatusPill status={r.status} />
                    </td>
                    <td className="p-3 text-slate-500 tabular-nums">
                      {formatDate(r.created_at)}
                    </td>
                    <td className="p-3 pr-4 text-right">
                      {readOnly ? (
                        <span className="text-[10px] text-slate-400">Read only</span>
                      ) : (
                        <div className="flex items-center justify-end gap-1">
                          {r.status !== 'resolved' && (
                            <Button
                              size="sm"
                              variant="outline"
                              className="!rounded-none border-rose-200 text-rose-700 hover:bg-rose-50 h-7 px-2"
                              isLoading={busyId === r.id}
                              onClick={() => handleModerate(r.id, 'resolved')}
                              title="Resolve with warning/action"
                            >
                              <ShieldAlert className="h-3 w-3 mr-1" /> Enforce
                            </Button>
                          )}
                          {r.status !== 'dismissed' && (
                            <Button
                              size="sm"
                              variant="outline"
                              className="!rounded-none text-slate-600 hover:bg-slate-50 h-7 px-2"
                              isLoading={busyId === r.id}
                              onClick={() => handleModerate(r.id, 'dismissed')}
                              title="Dismiss as non-violating"
                            >
                              Dismiss
                            </Button>
                          )}
                          {r.status !== 'pending' && (
                            <Button
                              size="sm"
                              variant="ghost"
                              className="!rounded-none text-slate-400 hover:text-slate-700 h-7 px-2"
                              isLoading={busyId === r.id}
                              onClick={() => handleModerate(r.id, 'pending')}
                            >
                              Reopen
                            </Button>
                          )}
                        </div>
                      )}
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
