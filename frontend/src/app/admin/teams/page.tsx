'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Download, ExternalLink, Mail, Pencil, RefreshCw, Search, UserPlus, Users2, X } from '@/components/icons/lucide-fallback';
import { apiDelete, apiGet, apiPatch, apiPost } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { Pagination } from '@/components/ui/pagination';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/ui/empty-state';
import { Toaster, toast } from 'sonner';
import { useAuthStore } from '@/stores/auth-store';
import { canManageCustomerTeams } from '@/lib/admin-access';
import { downloadAdminCsv, fetchAdminPage } from '@/lib/admin-csv';
import {
  AdminPageHeader,
  AdminTableHead,
  AdminTableShell,
  StatusPill,
  ToneChip,
  errorMessage,
  formatDate,
} from '@/components/admin/admin-ui';

interface AdminTeam {
  id: string;
  name: string;
  description?: string | null;
  is_active: boolean;
  organization_id: string;
  organization_name?: string | null;
  lead_user_id?: string | null;
  member_count: number;
  created_at: string;
}

const fieldClass =
  'w-full border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-slate-400';

export default function AdminTeamsPage() {
  const currentUser = useAuthStore((state) => state.user);
  const canManageTeams = canManageCustomerTeams(currentUser?.role);
  const [items, setItems] = useState<AdminTeam[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [orgFilter, setOrgFilter] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);

  const [editing, setEditing] = useState<AdminTeam | null>(null);
  const [form, setForm] = useState({ name: '', description: '', is_active: true });
  const [saving, setSaving] = useState(false);
  const [inviteTeam, setInviteTeam] = useState<AdminTeam | null>(null);
  const [invitations, setInvitations] = useState<any[]>([]);
  const [loadingInvitations, setLoadingInvitations] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState('viewer');
  const [inviting, setInviting] = useState(false);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [chooseTeamOpen, setChooseTeamOpen] = useState(false);
  const [selectedInviteTeamId, setSelectedInviteTeamId] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), limit: '25' });
      if (appliedSearch) params.set('q', appliedSearch);
      if (orgFilter.trim()) params.set('organization_id', orgFilter.trim());
      const data = await apiGet<any>(`/private/admin/teams?${params.toString()}`);
      setItems(data.teams ?? []);
      setTotal(data.total ?? 0);
      setTotalPages(data.totalPages ?? 1);
    } catch (err) {
      toast.error(errorMessage(err, 'Failed to load teams'));
    } finally {
      setLoading(false);
    }
  }, [page, appliedSearch, orgFilter]);

  useEffect(() => {
    void load();
  }, [load, refreshKey]);

  const openEdit = (team: AdminTeam) => {
    setEditing(team);
    setForm({ name: team.name, description: team.description ?? '', is_active: team.is_active });
  };

  const saveEdit = async () => {
    if (!editing) return;
    setSaving(true);
    try {
      await apiPatch(`/private/admin/teams/${editing.id}`, {
        name: form.name,
        description: form.description,
        is_active: form.is_active,
      });
      toast.success('Team updated');
      setEditing(null);
      setRefreshKey((k) => k + 1);
    } catch (err) {
      toast.error(errorMessage(err, 'Failed to update team'));
    } finally {
      setSaving(false);
    }
  };

  const openInvitations = async (team: AdminTeam) => {
    setInviteTeam(team);
    setInviteEmail('');
    setLoadingInvitations(true);
    try {
      const result = await apiGet<{ invitations: any[] }>(`/private/admin/teams/${team.id}/invitations`);
      setInvitations(result.invitations || []);
    } catch (err) {
      setInvitations([]);
      toast.error(errorMessage(err, 'Could not load team invitations'));
    } finally {
      setLoadingInvitations(false);
    }
  };

  const sendInvitation = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!inviteTeam || !inviteEmail.trim()) return;
    setInviting(true);
    try {
      await apiPost(`/private/admin/teams/${inviteTeam.id}/invitations`, {
        email: inviteEmail.trim(),
        role: inviteRole,
      });
      toast.success(`Invitation created for ${inviteEmail.trim()}`);
      setInviteEmail('');
      const result = await apiGet<{ invitations: any[] }>(`/private/admin/teams/${inviteTeam.id}/invitations`);
      setInvitations(result.invitations || []);
      setRefreshKey((key) => key + 1);
    } catch (err) {
      toast.error(errorMessage(err, 'Failed to invite team member'));
    } finally {
      setInviting(false);
    }
  };

  const revokeInvitation = async (invitationId: string) => {    if (!inviteTeam) return;
    setRevokingId(invitationId);
    try {
      await apiDelete(`/private/admin/teams/${inviteTeam.id}/invitations/${invitationId}`);
      setInvitations((current) => current.filter((invitation) => invitation.id !== invitationId));
      toast.success('Invitation revoked');
    } catch (err) {
      toast.error(errorMessage(err, 'Failed to revoke invitation'));
    } finally {
      setRevokingId(null);
    }
  };

  const exportTeams = async () => {
    setExporting(true);
    try {
      const count = await downloadAdminCsv<AdminTeam>({
        filename: `indnet-teams-${new Date().toISOString().slice(0, 10)}.csv`,
        columns: [
          { label: 'Team ID', value: (row) => row.id },
          { label: 'Team', value: (row) => row.name },
          { label: 'Description', value: (row) => row.description },
          { label: 'Organization', value: (row) => row.organization_name },
          { label: 'Organization ID', value: (row) => row.organization_id },
          { label: 'Lead user ID', value: (row) => row.lead_user_id },
          { label: 'Members', value: (row) => row.member_count },
          { label: 'Status', value: (row) => (row.is_active ? 'active' : 'deactivated') },
          { label: 'Created', value: (row) => row.created_at },
        ],
        fetchPage: (requestedPage, limit) => fetchAdminPage<AdminTeam>(
          '/private/admin/teams',
          { q: appliedSearch || undefined, organization_id: orgFilter.trim() || undefined },
          requestedPage,
          limit,
          'teams',
        ),
      });
      toast.success(`Exported ${count.toLocaleString()} teams`);
    } catch (error) {
      toast.error(errorMessage(error, 'Could not export teams'));
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-4">
      <Toaster position="top-right" richColors />
      <AdminPageHeader
        title="Team Management"
        description={`${total.toLocaleString('en-IN')} teams across the platform. Invite members into a company team and manage pending invitations here.`}
        action={
          <div className="flex gap-2">
            {canManageTeams && <Button size="sm" className="!rounded-none" onClick={() => { setSelectedInviteTeamId(''); setChooseTeamOpen(true); }}>
              <UserPlus className="mr-1 h-3.5 w-3.5" /> Invite member
            </Button>}
            <Button size="sm" variant="outline" className="!rounded-none" disabled={exporting} onClick={() => void exportTeams()}>
              <Download className="mr-1 h-3.5 w-3.5" /> {exporting ? 'Exporting…' : 'Export CSV'}
            </Button>
            <Button size="sm" variant="outline" className="!rounded-none" onClick={() => setRefreshKey((k) => k + 1)}>
              <RefreshCw className="mr-1 h-3.5 w-3.5" /> Refresh
            </Button>
          </div>
        }
      />

      <div className="flex flex-wrap items-center gap-2 border border-slate-200 bg-white p-3">
        <div className="relative min-w-[220px] flex-1">
          <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
          <input
            className={`${fieldClass} pl-8`}
            placeholder="Search teams by name…"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                setAppliedSearch(search.trim());
                setPage(1);
              }
            }}
          />
        </div>
        <input
          className={`${fieldClass} max-w-[260px]`}
          placeholder="Filter by organization id (uuid)…"
          value={orgFilter}
          onChange={(event) => setOrgFilter(event.target.value)}
        />
        <Button
          size="sm"
          className="!rounded-none"
          onClick={() => {
            setAppliedSearch(search.trim());
            setPage(1);
          }}
        >
          Apply
        </Button>
      </div>

      {loading ? (
        <div className="space-y-2">
          {[1, 2, 3, 4, 5].map((i) => (
            <Skeleton key={i} variant="card" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={<Users2 className="h-8 w-8 text-slate-300" />}
          title="No teams found"
          description="Teams created inside workspaces appear here for platform oversight."
        />
      ) : (
        <>
          <AdminTableShell>
            <table className="w-full text-left text-xs">
              <AdminTableHead>
                <th className="p-3 pl-4">Team</th>
                <th className="p-3">Organization</th>
                <th className="p-3">Members</th>
                <th className="p-3">Status</th>
                <th className="p-3">Created</th>
                <th className="p-3 pr-4 text-right">Actions</th>
              </AdminTableHead>
              <tbody className="divide-y divide-slate-100">
                {items.map((team) => (
                  <tr key={team.id} className="hover:bg-slate-50/60">
                    <td className="p-3 pl-4">
                      <div className="flex items-center gap-2">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center !rounded-none border border-violet-200 bg-violet-50 text-violet-700">
                          <Users2 className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                          <p className="truncate font-bold text-slate-900">{team.name}</p>
                          {team.description && (
                            <p className="max-w-[320px] truncate text-[10px] text-slate-400">{team.description}</p>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="p-3">
                      {team.organization_name ? (
                        <Link
                          href={`/admin/organizations/view?id=${team.organization_id}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-semibold text-blue-700 hover:underline"
                        >
                          {team.organization_name}
                          <ExternalLink className="h-3 w-3" />
                        </Link>
                      ) : (
                        <span className="text-slate-400">{String(team.organization_id).slice(0, 8)}…</span>
                      )}
                    </td>
                    <td className="p-3">
                      <ToneChip tone={team.member_count > 0 ? 'blue' : 'slate'}>{team.member_count} members</ToneChip>
                    </td>
                    <td className="p-3">
                      <StatusPill status={team.is_active ? 'active' : 'deactivated'} />
                    </td>
                    <td className="p-3 text-slate-500">{formatDate(team.created_at)}</td>
                    <td className="p-3 pr-4 text-right">
                      <div className="flex justify-end gap-1.5">
                        {canManageTeams && <>
                          <Button size="sm" variant="outline" className="!rounded-none" disabled={!team.is_active} onClick={() => void openInvitations(team)}>
                            <UserPlus className="mr-1 h-3 w-3" /> Invite member
                          </Button>
                          <Button size="sm" variant="outline" className="!rounded-none" onClick={() => openEdit(team)}>
                            <Pencil className="mr-1 h-3 w-3" /> Edit
                          </Button>
                        </>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </AdminTableShell>
          <div className="flex items-center justify-between text-[11px] text-slate-500">
            <span className="font-semibold tabular-nums">
              Page {page} of {totalPages} · {total.toLocaleString('en-IN')} teams
            </span>
            <Pagination currentPage={page} totalPages={totalPages} onPageChange={setPage} />
          </div>
        </>
      )}

      <Modal isOpen={!!editing} onClose={() => setEditing(null)} title={`Edit team — ${editing?.name ?? ''}`} size="md">
        <div className="space-y-3">
          <label className="block text-[11px] font-bold text-slate-600">
            Name
            <input
              className={`${fieldClass} mt-1`}
              value={form.name}
              onChange={(event) => setForm({ ...form, name: event.target.value })}
            />
          </label>
          <label className="block text-[11px] font-bold text-slate-600">
            Description
            <textarea
              className={`${fieldClass} mt-1 min-h-[64px]`}
              value={form.description}
              onChange={(event) => setForm({ ...form, description: event.target.value })}
            />
          </label>
          <label className="flex items-center gap-2 text-[11px] font-bold text-slate-600">
            <input
              type="checkbox"
              checked={form.is_active}
              onChange={(event) => setForm({ ...form, is_active: event.target.checked })}
            />
            Team is active
          </label>
        </div>
        <div className="mt-5 flex justify-end gap-2 border-t border-slate-100 pt-3">
          <Button variant="outline" size="sm" className="!rounded-none" onClick={() => setEditing(null)}>
            Cancel
          </Button>
          <Button size="sm" className="!rounded-none" isLoading={saving} onClick={saveEdit}>
            Save changes
          </Button>
        </div>
      </Modal>

      {canManageTeams && <Modal isOpen={chooseTeamOpen} onClose={() => setChooseTeamOpen(false)} title="Choose a company team" size="md">
        <p className="mb-3 text-xs text-slate-500">Select the workspace team this person should join. Their company role will be set as part of the invitation.</p>
        <label className="block text-[11px] font-bold text-slate-600">Company team
          <select className={`${fieldClass} mt-1`} value={selectedInviteTeamId} onChange={(event) => setSelectedInviteTeamId(event.target.value)}>
            <option value="">Select a team</option>
            {items.filter((team) => team.is_active).map((team) => <option key={team.id} value={team.id}>{team.name} — {team.organization_name || 'Company'}</option>)}
          </select>
        </label>
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="outline" size="sm" className="!rounded-none" onClick={() => setChooseTeamOpen(false)}>Cancel</Button>
          <Button size="sm" className="!rounded-none" disabled={!selectedInviteTeamId} onClick={() => {
            const team = items.find((item) => item.id === selectedInviteTeamId);
            if (!team) return;
            setChooseTeamOpen(false);
            void openInvitations(team);
          }}><UserPlus className="mr-1 h-3.5 w-3.5" /> Continue</Button>
        </div>
      </Modal>}

      {canManageTeams && <Modal isOpen={!!inviteTeam} onClose={() => setInviteTeam(null)} title={`Invite member — ${inviteTeam?.name ?? 'team'}`} size="lg">
        <form onSubmit={sendInvitation} className="space-y-4">
          <p className="text-xs text-slate-500">Invite a member into <strong>{inviteTeam?.organization_name || 'this organization'}</strong>. The invitation email will assign them to this team.</p>
          <div className="grid gap-3 sm:grid-cols-[1fr_220px_auto] sm:items-end">
            <label className="block text-[11px] font-bold text-slate-600">Email address<input type="email" required className={`${fieldClass} mt-1`} value={inviteEmail} onChange={(event) => setInviteEmail(event.target.value)} placeholder="name@company.com" /></label>
            <label className="block text-[11px] font-bold text-slate-600">Workspace role<select className={`${fieldClass} mt-1`} value={inviteRole} onChange={(event) => setInviteRole(event.target.value)}><option value="viewer">Viewer</option><option value="procurement_manager">Procurement manager</option><option value="approver">Approver</option><option value="finance_viewer">Finance viewer</option><option value="product_designer">Product designer</option><option value="org_admin">Organization admin</option></select></label>
            <Button type="submit" size="sm" className="!rounded-none" isLoading={inviting}><Mail className="mr-1 h-3.5 w-3.5" /> Send invite</Button>
          </div>
        </form>
        <div className="mt-5 border-t border-slate-100 pt-4">
          <h3 className="mb-2 text-[10px] font-bold uppercase tracking-wider text-slate-500">Pending invitations</h3>
          {loadingInvitations ? <Skeleton variant="card" className="h-16" /> : invitations.length === 0 ? <p className="py-4 text-center text-[11px] text-slate-400">No pending invitations for this team.</p> : (
            <div className="divide-y divide-slate-100 border border-slate-200">
              {invitations.map((invitation) => <div key={invitation.id} className="flex items-center justify-between gap-3 px-3 py-2.5"><div className="min-w-0"><p className="truncate text-xs font-bold text-slate-800">{invitation.email}</p><p className="text-[10px] text-slate-500">{invitation.role.replace(/_/g, ' ')} · Expires {formatDate(invitation.expires_at)}</p></div><Button type="button" size="sm" variant="outline" className="!rounded-none border-rose-200 text-rose-700" isLoading={revokingId === invitation.id} onClick={() => void revokeInvitation(invitation.id)}><X className="mr-1 h-3 w-3" /> Revoke</Button></div>)}
            </div>
          )}
        </div>
      </Modal>}
    </div>
  );
}
