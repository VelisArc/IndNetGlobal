'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import {
  Activity,
  ArrowLeft,
  ExternalLink,
  Mail,
  Monitor,
  Phone,
  Power,
  RotateCcw,
  ShieldOff,
  Trash2,
  User as UserIcon,
  Users2,
} from 'lucide-react';
import { apiDelete, apiGet, apiPatch, apiPost } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/ui/empty-state';
import { Toaster, toast } from 'sonner';
import { getAvatarGradient, getFullImageUrl } from '@/lib/utils';
import { useAuthStore } from '@/stores/auth-store';
import { canManageUserStatus } from '@/lib/admin-access';
import {
  AdminSectionCard,
  Def,
  SimpleTable,
  StatusPill,
  ToneChip,
  errorMessage,
  formatDate,
  formatDateTime,
  toneFor,
} from '@/components/admin/admin-ui';

interface UserDossier {
  user: any;
  organization: any;
  team: any;
  sessions: any[];
  activity: any[];
  deletion_requests?: any[];
}

export function AdminUserDossierPage({ dossierId }: { dossierId?: string } = {}) {
  const params = useParams<{ id?: string }>();
  const router = useRouter();
  const id = dossierId || params.id || '';

  const [dossier, setDossier] = useState<UserDossier | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!id) {
      setError('User identifier is missing from this link');
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const data = await apiGet<UserDossier>(`/private/admin/users/${id}/dossier`);
      setDossier(data);
      setError(null);
    } catch (err) {
      setError(errorMessage(err, 'Failed to load user dossier'));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  const act = async (label: string, body: Record<string, any>) => {
    setBusyAction(label);
    try {
      await apiPatch(`/private/admin/users/${id}`, body);
      toast.success(`${label} applied`);
      await load();
    } catch (err) {
      toast.error(errorMessage(err, `${label} failed`));
    } finally {
      setBusyAction(null);
    }
  };

  const restoreAccount = async () => {
    const note = window.prompt(
      'Restore this account and cancel pending deletion/purge? Enter optional support note:',
      'Customer identity verified via support ticket',
    );
    if (note === null) return;
    setBusyAction('Restore');
    try {
      await apiPost(`/private/admin/users/${id}/restore`, { note });
      toast.success('Account restored by Customer Support');
      await load();
    } catch (err) {
      toast.error(errorMessage(err, 'Restore failed'));
    } finally {
      setBusyAction(null);
    }
  };

  const revokeSession = async (sessionId: string) => {
    setBusyAction(sessionId);
    try {
      await apiDelete(`/private/admin/users/${id}/sessions/${sessionId}`);
      toast.success('User session revoked');
      await load();
    } catch (err) {
      toast.error(errorMessage(err, 'Could not revoke user session'));
    } finally {
      setBusyAction(null);
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton variant="card" className="h-28" />
        <Skeleton variant="card" />
      </div>
    );
  }

  if (error || !dossier) {
    return (
      <EmptyState
        icon={<UserIcon className="h-8 w-8 text-slate-300" />}
        title={error || 'User not found'}
        description="The user dossier could not be loaded."
        action={{ label: 'Back to users', onClick: () => router.push('/admin/users') }}
      />
    );
  }

  const user = dossier.user;

  return (
    <div className="space-y-4">
      <Toaster position="top-right" richColors />

      <div className="border border-slate-200 bg-white p-4">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="flex items-start gap-4 min-w-0">
            <button
              onClick={() => router.push('/admin/users')}
              className="mt-1 flex h-10 w-10 shrink-0 items-center justify-center !rounded-none border border-slate-200 text-slate-500 hover:bg-slate-50"
              aria-label="Back"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <div className={`flex h-14 w-14 shrink-0 items-center justify-center !rounded-none overflow-hidden text-lg font-black text-white border ${getAvatarGradient(user.name)}`}>
              {user.avatar_url ? <img src={getFullImageUrl(user.avatar_url)} alt="Profile" className="h-full w-full object-cover" /> : (user.name || '?').charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="truncate text-xl font-black text-slate-950">{user.name}</h2>
                <Link
                  href={`/admin/users/view?id=${user.id}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-slate-400 hover:text-slate-600"
                  title="Open in new tab"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                </Link>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <ToneChip tone={toneFor(user.role)}>{user.role.replace(/_/g, ' ')}</ToneChip>
                <StatusPill status={user.status} />
                {user.email_verified && (
                  <ToneChip tone="emerald">
                    <Mail className="h-3 w-3" /> email verified
                  </ToneChip>
                )}
              </div>
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[10px] font-semibold text-slate-500">
                <span className="flex items-center gap-1"><Mail className="h-3 w-3" /> {user.email}</span>
                {user.phone && (
                  <span className="flex items-center gap-1">
                    <Phone className="h-3 w-3" /> {user.country_code ?? ''} {user.phone}
                  </span>
                )}
                <span>Joined {formatDate(user.created_at)}</span>
              </div>
            </div>
          </div>
          <div className="flex shrink-0 gap-2">
            {canManageUserStatus(useAuthStore.getState().user?.role) && (
              <>
                {(user.status === 'deleted' || user.deletion_requested_at || user.scheduled_deletion_at) && (
                  <Button
                    size="sm"
                    variant="outline"
                    className="!rounded-none border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100"
                    isLoading={busyAction === 'Restore'}
                    onClick={() => void restoreAccount()}
                  >
                    <RotateCcw className="mr-1 h-3.5 w-3.5" /> Restore Account
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="outline"
                  className="!rounded-none border-emerald-200 text-emerald-700 hover:bg-emerald-50"
                  isLoading={busyAction === 'Activate'}
                  onClick={() => act('Activate', { status: 'active' })}
                >
                  <Power className="mr-1 h-3.5 w-3.5" /> Activate
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="!rounded-none border-amber-200 text-amber-700 hover:bg-amber-50"
                  isLoading={busyAction === 'Suspend'}
                  onClick={() => act('Suspend', { status: 'suspended' })}
                >
                  <ShieldOff className="mr-1 h-3.5 w-3.5" /> Suspend
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="!rounded-none border-rose-200 text-rose-700 hover:bg-rose-50"
                  isLoading={busyAction === 'Deactivate'}
                  onClick={() => act('Deactivate', { status: 'deactivated' })}
                >
                  <ShieldOff className="mr-1 h-3.5 w-3.5" /> Deactivate
                </Button>
              </>
            )}
          </div>
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <AdminSectionCard title="Profile" icon={<UserIcon className="h-4 w-4" />} tone="blue">
          {(!dossier.organization || dossier.organization.type?.toLowerCase() === 'personal') && (
            <div className="mb-3 border border-blue-200 bg-blue-50/50 p-3">
              <p className="text-xs font-bold text-blue-900">Personal user dashboard</p>
              <p className="mt-1 text-[11px] text-blue-800">This user has no company workspace linked. Their profile, access status, sessions and activity remain available here.</p>
            </div>
          )}
          <div className="grid gap-2 sm:grid-cols-2">
            <Def label="First name" value={user.first_name} />
            <Def label="Last name" value={user.last_name} />
            <Def label="Email" value={user.email} />
            <Def label="Phone" value={user.phone} />
            <Def label="Role" value={<ToneChip tone={toneFor(user.role)}>{user.role}</ToneChip>} />
            <Def label="Status" value={<StatusPill status={user.status} />} />
            <Def label="Email verified" value={user.email_verified ? 'Yes' : 'No'} />
            <Def label="Phone verified" value={user.phone_verified ? 'Yes' : 'No'} />
            <Def
              label="Team"
              value={
                dossier.team ? (
                  <ToneChip tone="violet">
                    <Users2 className="h-3 w-3" /> {dossier.team.name}
                  </ToneChip>
                ) : null
              }
            />
            <Def
              label="Organization"
              value={
                dossier.organization ? (
                  <Link
                    href={`/admin/organizations/view?id=${dossier.organization.id}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-bold text-blue-700 hover:underline"
                  >
                    {dossier.organization.name}
                    <ExternalLink className="h-3 w-3" />
                  </Link>
                ) : null
              }
            />
            <Def
              label="Account workspace"
              value={
                dossier.organization
                  ? dossier.organization.type?.toLowerCase() === 'personal'
                    ? 'Personal user dashboard'
                    : 'Company workspace'
                  : 'No company linked — personal user dashboard'
              }
            />
          </div>
        </AdminSectionCard>

        <AdminSectionCard
          title="Active sessions"
          icon={<Monitor className="h-4 w-4" />}
          tone="sky"
          count={dossier.sessions.length}
        >
          <SimpleTable
            columns={['Device', 'IP', 'Location', 'Last activity', 'Expires', 'Action']}
            empty="No active sessions for this user."
            rows={dossier.sessions.map((s: any) => [
              <span key={s.id}>{s.device_info || s.device_type || 'Unknown device'}</span>,
              <span key={`${s.id}-i`} className="font-mono text-slate-500">{s.ip_address ?? '—'}</span>,
              <span key={`${s.id}-l`}>{s.location ?? '—'}</span>,
              <span key={`${s.id}-a`}>{formatDateTime(s.last_activity_at)}</span>,
              <span key={`${s.id}-e`}>{formatDateTime(s.expires_at)}</span>,
              canManageUserStatus(useAuthStore.getState().user?.role) ? (
                <Button key={`${s.id}-revoke`} size="sm" variant="outline" disabled={busyAction === s.id} onClick={() => void revokeSession(s.id)}>
                  <ShieldOff className="mr-1 h-3 w-3" /> Revoke
                </Button>
              ) : (
                <span key={`${s.id}-ro`} className="text-[10px] text-slate-400">Read only</span>
              ),
            ])}
          />
        </AdminSectionCard>
      </div>

      <AdminSectionCard
        title="Account deletion & 180-day recovery lifecycle"
        icon={<Trash2 className="h-4 w-4" />}
        tone="rose"
        count={dossier.deletion_requests?.length || 0}
      >
        <div className="mb-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
          <Def label="Requested" value={formatDateTime(user.deletion_requested_at)} />
          <Def label="Deactivated" value={formatDateTime(user.deactivated_at)} />
          <Def label="30d Deletion Date" value={formatDateTime(user.scheduled_deletion_at)} />
          <Def label="Deletion Applied" value={formatDateTime(user.deletion_applied_at)} />
          <Def label="180d Permanent Purge" value={formatDateTime(user.permanent_purge_at)} />
        </div>
        {user.deletion_reason && (
          <p className="mb-3 border border-rose-200 bg-rose-50/50 px-3 py-2 text-[11px] text-rose-900">
            <strong>User reason:</strong> {user.deletion_reason}
          </p>
        )}
        <SimpleTable
          columns={['Purpose', 'Status', 'Reason', 'Scheduled Delete', '180d Purge', 'Restored', 'Support Note', 'Created']}
          empty="No account deletion or reactivation requests recorded."
          rows={(dossier.deletion_requests || []).map((req: any) => [
            <span key={req.id} className="capitalize font-semibold">{req.purpose}</span>,
            <ToneChip key={`${req.id}-s`} tone={toneFor(req.status)}>{String(req.status || '').replace(/_/g, ' ')}</ToneChip>,
            <span key={`${req.id}-r`} className="text-slate-600">{req.reason || '—'}</span>,
            <span key={`${req.id}-sd`}>{formatDate(req.scheduled_deletion_at)}</span>,
            <span key={`${req.id}-pp`}>{formatDate(req.permanent_purge_at)}</span>,
            <span key={`${req.id}-rs`}>{formatDate(req.restored_at)}</span>,
            <span key={`${req.id}-sn`} className="text-slate-600">{req.support_note || '—'}</span>,
            <span key={`${req.id}-c`}>{formatDateTime(req.created_at)}</span>,
          ])}
        />
      </AdminSectionCard>

      <AdminSectionCard
        title="Recent activity (audit trail)"
        icon={<Activity className="h-4 w-4" />}
        tone="amber"
        count={dossier.activity.length}
      >
        <SimpleTable
          columns={['Action', 'Resource', 'Organization', 'IP', 'When']}
          empty="No recorded activity."
          rows={dossier.activity.map((a: any) => [
            <span key={a.id} className="font-mono font-bold text-slate-700">{a.action}</span>,
            <span key={`${a.id}-r`} className="text-slate-500">
              {a.resource_type} · {String(a.resource_id ?? '').slice(0, 8)}
            </span>,
            <span key={`${a.id}-o`} className="text-slate-500">{String(a.organization_id ?? '').slice(0, 8)}…</span>,
            <span key={`${a.id}-i`} className="font-mono text-slate-400">{a.ip_address ?? '—'}</span>,
            <span key={`${a.id}-w`}>{formatDateTime(a.created_at)}</span>,
          ])}
        />
      </AdminSectionCard>
    </div>
  );
}
