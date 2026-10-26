'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Mail, RefreshCw, Shield, UserCog, Users } from 'lucide-react';
import { apiDelete, apiGet, apiPatch, apiPost } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { Skeleton } from '@/components/ui/skeleton';
import { Toaster, toast } from 'sonner';
import { useAuthStore } from '@/stores/auth-store';
import { PLATFORM_ROLE_LABELS } from '@/lib/admin-access';
import {
  AdminPageHeader,
  AdminTableHead,
  AdminTableShell,
  StatusPill,
  errorMessage,
  formatDate,
  formatDateTime,
} from '@/components/admin/admin-ui';

interface PlatformMember {
  id: string;
  email: string;
  first_name: string;
  last_name: string;
  role: string;
  status: string;
  last_login_at?: string | null;
  created_at: string;
}

interface PlatformInvitation {
  id: string;
  email: string;
  role: string;
  expires_at: string;
  created_at: string;
}

interface PlatformRoleOption {
  role: string;
  label: string;
  description: string;
}

const fieldClass = 'w-full border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-slate-400';
const roleLabel = (role: string) => role === 'owner' || role === 'super_admin'
  ? 'Owner'
  : PLATFORM_ROLE_LABELS[role] || role.replace(/_/g, ' ');

export default function PlatformTeamPage() {
  const currentUser = useAuthStore((state) => state.user);
  const [members, setMembers] = useState<PlatformMember[]>([]);
  const [invitations, setInvitations] = useState<PlatformInvitation[]>([]);
  const [roles, setRoles] = useState<PlatformRoleOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshKey, setRefreshKey] = useState(0);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('platform_viewer');
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiGet<{ members: PlatformMember[]; invitations: PlatformInvitation[]; role_details: PlatformRoleOption[] }>(
        '/private/admin/platform-team',
      );
      setMembers(data.members || []);
      setInvitations(data.invitations || []);
      setRoles(data.role_details || []);
    } catch (error) {
      toast.error(errorMessage(error, 'Could not load the IndNet platform team'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load, refreshKey]);

  const invite = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    try {
      await apiPost('/private/admin/platform-team/invitations', { email: email.trim(), role });
      toast.success(`Invitation sent to ${email.trim()}`);
      setInviteOpen(false);
      setEmail('');
      setRefreshKey((key) => key + 1);
    } catch (error) {
      toast.error(errorMessage(error, 'Could not invite this platform team member'));
    } finally {
      setSaving(false);
    }
  };

  const updateMember = async (member: PlatformMember, patch: { role?: string; status?: string }) => {
    if (
      patch.role &&
      (member.role === 'owner' || member.role === 'super_admin') &&
      patch.role !== 'owner' &&
      !window.confirm(`Remove owner access from ${member.email}?`)
    ) return;
    setBusyId(member.id);
    try {
      const updated = await apiPatch<PlatformMember>(`/private/admin/platform-team/${member.id}`, patch);
      setMembers((current) => current.map((item) => item.id === member.id ? { ...item, ...updated } : item));
      toast.success('Platform team access updated. Their active sessions were signed out.');
    } catch (error) {
      toast.error(errorMessage(error, 'Could not update platform team access'));
    } finally {
      setBusyId(null);
    }
  };

  const revokeInvitation = async (invitation: PlatformInvitation) => {
    setBusyId(invitation.id);
    try {
      await apiDelete(`/private/admin/platform-team/invitations/${invitation.id}`);
      setInvitations((current) => current.filter((item) => item.id !== invitation.id));
      toast.success('Platform invitation revoked');
    } catch (error) {
      toast.error(errorMessage(error, 'Could not revoke invitation'));
    } finally {
      setBusyId(null);
    }
  };

  const ownerCount = members.filter((member) => member.role === 'owner' || member.role === 'super_admin').length;

  return (
    <div className="space-y-4">
      <Toaster position="top-right" richColors />
      <AdminPageHeader
        title="IndNet Platform Team"
        description="Assign separate least-privilege roles to IndNet staff. Customer workspace teams and access stay under each company’s control."
        action={<div className="flex gap-2">
          <Button size="sm" variant="outline" className="!rounded-none" onClick={() => setRefreshKey((key) => key + 1)}><RefreshCw className="mr-1 h-3.5 w-3.5" /> Refresh</Button>
          <Button size="sm" className="!rounded-none" onClick={() => setInviteOpen(true)}><Users className="mr-1 h-3.5 w-3.5" /> Invite staff</Button>
        </div>}
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="border border-slate-200 bg-white p-4"><p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Team members</p><p className="mt-1 text-2xl font-bold text-slate-900">{members.length}</p></div>
        <div className="border border-slate-200 bg-white p-4"><p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Owners</p><p className="mt-1 text-2xl font-bold text-slate-900">{ownerCount}</p></div>
        <div className="border border-slate-200 bg-white p-4"><p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Pending invites</p><p className="mt-1 text-2xl font-bold text-slate-900">{invitations.length}</p></div>
      </div>

      {loading ? <div className="space-y-2">{[1, 2, 3].map((item) => <Skeleton key={item} variant="card" />)}</div> : (
        <AdminTableShell>
          <table className="w-full text-left text-xs">
            <AdminTableHead>
              <th className="p-3 pl-4">Member</th><th className="p-3">Access level</th><th className="p-3">Status</th><th className="p-3">Last sign-in</th><th className="p-3">Joined</th><th className="p-3 pr-4">Manage access</th>
            </AdminTableHead>
            <tbody className="divide-y divide-slate-100">
              {members.map((member) => {
                const isSelf = member.id === currentUser?.id;
                const isOwner = member.role === 'owner' || member.role === 'super_admin';
                const isBusy = busyId === member.id;
                return <tr key={member.id} className="hover:bg-slate-50/60">
                  <td className="p-3 pl-4"><p className="font-bold text-slate-900">{member.first_name} {member.last_name}{isSelf && <span className="ml-1 text-[9px] uppercase text-emerald-700">you</span>}</p><p className="text-[10px] text-slate-500">{member.email}</p></td>
                  <td className="p-3"><span className="inline-flex items-center gap-1 border border-slate-200 bg-slate-50 px-2 py-1 font-semibold"><Shield className="h-3 w-3" />{roleLabel(member.role)}</span></td>
                  <td className="p-3"><StatusPill status={member.status} /></td>
                  <td className="p-3 text-slate-500">{formatDateTime(member.last_login_at)}</td>
                  <td className="p-3 text-slate-500">{formatDate(member.created_at)}</td>
                  <td className="p-3 pr-4"><div className="flex items-center gap-2">
                    <select className={fieldClass} value={member.role === 'super_admin' ? 'owner' : member.role} disabled={isSelf || isBusy} onChange={(event) => void updateMember(member, { role: event.target.value })} aria-label={`Change ${member.email} access`}>
                      {isOwner && <option value="owner">Owner</option>}
                      {roles.map((option) => <option key={option.role} value={option.role}>{option.label}</option>)}
                    </select>
                    <Button size="sm" variant="outline" className="!rounded-none" disabled={isSelf || isOwner || isBusy} onClick={() => void updateMember(member, { status: member.status === 'active' ? 'suspended' : 'active' })} leftIcon={<UserCog className="h-3 w-3" />}>{member.status === 'active' ? 'Suspend' : 'Activate'}</Button>
                  </div></td>
                </tr>;
              })}
              {members.length === 0 && <tr><td colSpan={6} className="p-8 text-center text-slate-500">No platform team members found.</td></tr>}
            </tbody>
          </table>
        </AdminTableShell>
      )}

      <section className="border border-slate-200 bg-white">
        <div className="border-b border-slate-100 px-4 py-3"><h2 className="text-xs font-bold uppercase tracking-wider text-slate-700">Pending invitations</h2><p className="mt-1 text-[10px] text-slate-500">Invite links are sent by email and expire automatically.</p></div>
        {invitations.length === 0 ? <p className="p-5 text-center text-[11px] text-slate-400">No pending platform team invitations.</p> : invitations.map((invitation) => <div key={invitation.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-4 py-3 last:border-0"><div><p className="text-xs font-bold text-slate-800">{invitation.email}</p><p className="text-[10px] text-slate-500">{roleLabel(invitation.role)} · expires {formatDate(invitation.expires_at)}</p></div><Button size="sm" variant="outline" className="!rounded-none" disabled={busyId === invitation.id} onClick={() => void revokeInvitation(invitation)}><Mail className="mr-1 h-3 w-3" /> Revoke invite</Button></div>)}
      </section>

      <Modal isOpen={inviteOpen} onClose={() => setInviteOpen(false)} title="Invite to IndNet Platform Team" size="md">
        <form onSubmit={invite} className="space-y-4">
          <p className="text-xs leading-relaxed text-slate-600">Platform staff join a separate internal team. They do not join a customer workspace. Owner access cannot be granted by invitation.</p>
          <label className="block text-[11px] font-bold text-slate-600">Work email<input type="email" required className={`${fieldClass} mt-1`} value={email} onChange={(event) => setEmail(event.target.value)} placeholder="name@indnet.in" /></label>
          <label className="block text-[11px] font-bold text-slate-600">Access level<select className={`${fieldClass} mt-1`} value={role} onChange={(event) => setRole(event.target.value)}>{roles.map((option) => <option key={option.role} value={option.role}>{option.label}</option>)}</select></label>
          <p className="text-[11px] leading-relaxed text-slate-500">{roles.find((option) => option.role === role)?.description}</p>
          <div className="flex justify-end gap-2 border-t border-slate-100 pt-3"><Button type="button" variant="outline" size="sm" onClick={() => setInviteOpen(false)}>Cancel</Button><Button type="submit" size="sm" isLoading={saving}><Mail className="mr-1 h-3.5 w-3.5" /> Send invitation</Button></div>
        </form>
      </Modal>
    </div>
  );
}
