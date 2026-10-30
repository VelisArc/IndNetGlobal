'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bell,
  Building2,
  Mail,
  Megaphone,
  Radio,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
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
  toneFor,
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

interface Recipient {
  id: string;
  first_name: string | null;
  last_name: string | null;
  email: string;
  role: string;
  organization_id: string;
  organization_name: string;
  organization_type: string | null;
  verified: boolean;
  plan: string;
}

interface RecipientResponse {
  items: Recipient[];
  total: number;
  page: number;
  limit: number;
}

interface OrgOption {
  id: string;
  name?: string;
}

const roleLabel = (role?: string | null) =>
  String(role || '')
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (letter) => letter.toUpperCase()) || 'Member';

const recipientName = (recipient: Recipient) =>
  `${recipient.first_name || ''} ${recipient.last_name || ''}`.trim() ||
  recipient.email;

const audienceLabel = (audience?: string | null) =>
  ({
    all: 'All organizations',
    buyers: 'Buyers only',
    suppliers: 'Suppliers & manufacturers',
    verified: 'Verified organizations',
    custom: 'Selected recipients',
  })[String(audience || 'all')] || roleLabel(audience);

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const fieldClass =
  'h-8 w-full border border-slate-200 bg-white px-2 text-[11px] text-slate-700 outline-none focus:border-slate-400';

const CHANNEL_OPTIONS = [
  { value: 'both', label: 'In-App + Email' },
  { value: 'in_app', label: 'In-App only' },
  { value: 'email', label: 'Email only' },
];

export default function AdminBroadcastsPage() {
  const { user: currentUser } = useAuthStore();
  const readOnly = !canManageCustomerTeams(currentUser?.role);

  const [broadcasts, setBroadcasts] = useState<BroadcastRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);

  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [priority, setPriority] = useState('normal');
  const [channel, setChannel] = useState('both');
  const [customEmails, setCustomEmails] = useState('');

  const [recipients, setRecipients] = useState<Recipient[]>([]);
  const [recipientsTotal, setRecipientsTotal] = useState(0);
  const [loadingRecipients, setLoadingRecipients] = useState(true);
  const [selected, setSelected] = useState<Record<string, Recipient>>({});
  const [selectAllMatching, setSelectAllMatching] = useState(false);
  const [search, setSearch] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [orgFilter, setOrgFilter] = useState('');
  const [verifiedFilter, setVerifiedFilter] = useState('');
  const [planFilter, setPlanFilter] = useState('');
  const [organizations, setOrganizations] = useState<OrgOption[]>([]);
  const [refreshKey, setRefreshKey] = useState(0);

  const loadHistory = useCallback(async () => {
    setLoading(true);
    try {
      const list = await apiGet<BroadcastRecord[]>('/private/admin/broadcasts');
      setBroadcasts(list || []);
    } catch (err) {
      toast.error(errorMessage(err, 'Failed to load broadcasts'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory, refreshKey]);

  useEffect(() => {
    apiGet<{ items: OrgOption[] }>('/private/admin/organizations', {
      page: 1,
      limit: 100,
    })
      .then((data) => setOrganizations(data.items || []))
      .catch(() => setOrganizations([]));
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoadingRecipients(true);
    apiGet<RecipientResponse>('/private/admin/broadcasts/recipients', {
      search: appliedSearch || undefined,
      role: roleFilter || undefined,
      organization_id: orgFilter || undefined,
      verified: verifiedFilter || undefined,
      plan: planFilter || undefined,
      limit: 200,
    })
      .then((data) => {
        if (cancelled) return;
        setRecipients(data.items || []);
        setRecipientsTotal(data.total || 0);
      })
      .catch((err) => {
        if (cancelled) return;
        toast.error(errorMessage(err, 'Could not load recipients'));
        setRecipients([]);
        setRecipientsTotal(0);
      })
      .finally(() => {
        if (!cancelled) setLoadingRecipients(false);
      });
    return () => {
      cancelled = true;
    };
  }, [appliedSearch, roleFilter, orgFilter, verifiedFilter, planFilter, refreshKey]);

  const selectedList = useMemo(() => Object.values(selected), [selected]);
  const selectedCount = selectedList.length;
  const selectedEmailSet = useMemo(
    () => new Set(selectedList.map((item) => item.email.toLowerCase())),
    [selectedList],
  );
  const customEmailList = useMemo(
    () => [
      ...new Set(
        customEmails
          .split(/[\s,;]+/)
          .map((value) => value.trim().toLowerCase())
          .filter(Boolean),
      ),
    ],
    [customEmails],
  );
  const invalidCustomEmail = customEmailList.find(
    (email) => !EMAIL_PATTERN.test(email),
  );
  const extraCustomEmails = customEmailList.filter(
    (email) => !selectedEmailSet.has(email),
  );
  // When "select every match" is on, the server resolves the audience from the
  // same filters, so the visible page size no longer caps the reach.
  const matchedRecipientCount = selectAllMatching ? recipientsTotal : selectedCount;
  const totalDeliveries =
    matchedRecipientCount + extraCustomEmails.length;
  const inAppConflict = channel === 'in_app' && extraCustomEmails.length > 0;

  const toggleRecipient = (recipient: Recipient) => {
    setSelected((current) => {
      const next = { ...current };
      if (next[recipient.id]) delete next[recipient.id];
      else next[recipient.id] = recipient;
      return next;
    });
  };

  const selectAllFiltered = () => {
    setSelected((current) => {
      const next = { ...current };
      for (const recipient of recipients) next[recipient.id] = recipient;
      return next;
    });
  };

  const clearSelection = () => {
    setSelectAllMatching(false);
    setSelected({});
  };
  const allFilteredSelected =
    selectAllMatching ||
    (recipients.length > 0 &&
      recipients.every((recipient) => Boolean(selected[recipient.id])));
  const toggleAllFiltered = () => {
    if (allFilteredSelected) {
      clearSelection();
      return;
    }
    if (recipientsTotal > recipients.length) {
      // Reaching beyond the loaded page must happen server-side.
      setSelectAllMatching(true);
      setSelected({});
      return;
    }
    selectAllFiltered();
  };

  const handleSend = async (event: React.FormEvent) => {
    event.preventDefault();
    if (readOnly) return;
    if (!title.trim() || !message.trim()) {
      toast.error('Subject and message are required');
      return;
    }
    if (invalidCustomEmail) {
      toast.error(`Invalid email address: ${invalidCustomEmail}`);
      return;
    }
    if (inAppConflict) {
      toast.error('Additional email addresses need an email channel');
      return;
    }
    if (totalDeliveries === 0) {
      toast.error('Select at least one recipient or add an email address');
      return;
    }
    setSending(true);
    try {
      const res = await apiPost<BroadcastRecord>('/private/admin/broadcasts', {
        title,
        message,
        priority,
        channel,
        ...(selectAllMatching
          ? {
              select_all: true,
              recipient_filters: {
                search: appliedSearch || undefined,
                role: roleFilter || undefined,
                organization_id: orgFilter || undefined,
                verified: verifiedFilter || undefined,
                plan: planFilter || undefined,
              },
            }
          : { recipient_ids: selectedList.map((item) => item.id) }),
        custom_emails: customEmailList,
      });
      toast.success(
        `Broadcast dispatched to ${res.recipient_count} recipient${
          res.recipient_count === 1 ? '' : 's'
        }`,
      );
      setTitle('');
      setMessage('');
      setCustomEmails('');
      setSelected({});
      setSelectAllMatching(false);
      setRefreshKey((key) => key + 1);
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
        description="Hand-pick members or filter by role, company, plan and verification, then deliver a platform alert in-app, by email, or both."
        action={
          <Button
            size="sm"
            variant="outline"
            className="!rounded-none"
            onClick={() => setRefreshKey((key) => key + 1)}
          >
            <RefreshCw className="mr-1 h-3.5 w-3.5" /> Refresh
          </Button>
        }
      />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatCard
          label="Total Broadcasts Sent"
          value={broadcasts.length}
          hint="Historical alerts"
          tone="blue"
          icon={<Megaphone className="h-5 w-5" />}
        />
        <StatCard
          label="Selected Recipients"
          value={matchedRecipientCount}
          hint={`${recipientsTotal} members match the filters`}
          tone="emerald"
          icon={<Users className="h-5 w-5" />}
        />
        <StatCard
          label="Additional Emails"
          value={extraCustomEmails.length}
          hint="Outside the member directory"
          tone="indigo"
          icon={<Mail className="h-5 w-5" />}
        />
        <StatCard
          label="Delivery Channels"
          value="In-App + Email"
          hint="One private email per recipient"
          tone="amber"
          icon={<Radio className="h-5 w-5" />}
        />
      </div>

      <div className="grid gap-3 xl:grid-cols-[1.15fr_1fr]">
        {/* Recipient picker */}
        <div className="flex min-h-[460px] flex-col border border-slate-200 bg-white">
          <div className="flex items-center justify-between border-b border-slate-100 px-3 py-2">
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-800">
              <Users className="h-3.5 w-3.5 text-slate-500" /> Select recipients
            </div>
            <ToneChip tone={totalDeliveries > 0 ? 'blue' : 'slate'}>
              {matchedRecipientCount} selected · {totalDeliveries} deliveries
            </ToneChip>
          </div>

          <div className="space-y-2 border-b border-slate-100 p-3">
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 h-3 w-3 -translate-y-1/2 text-slate-400" />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    setAppliedSearch(search.trim());
                  }
                }}
                placeholder="Search name, email or company…"
                className="h-8 w-full border border-slate-200 bg-white pl-7 pr-2 text-[11px] text-slate-700 outline-none focus:border-slate-400"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={roleFilter}
                onChange={(event) => setRoleFilter(event.target.value)}
                className={fieldClass}
                aria-label="Role filter"
              >
                <option value="">All roles</option>
                <option value="owner_admin">Company owners &amp; admins</option>
                <option value="owner">Owner</option>
                <option value="org_admin">Org admin</option>
                <option value="workspace_owner">Workspace owner</option>
                <option value="procurement_manager">Procurement manager</option>
                <option value="approver">Approver</option>
                <option value="finance_viewer">Finance viewer</option>
                <option value="product_designer">Product designer</option>
                <option value="viewer">Viewer</option>
              </select>
              <select
                value={orgFilter}
                onChange={(event) => setOrgFilter(event.target.value)}
                className={fieldClass}
                aria-label="Organization filter"
              >
                <option value="">All organizations</option>
                {organizations.map((org) => (
                  <option key={org.id} value={org.id}>
                    {org.name || org.id}
                  </option>
                ))}
              </select>
              <select
                value={verifiedFilter}
                onChange={(event) => setVerifiedFilter(event.target.value)}
                className={fieldClass}
                aria-label="Verification filter"
              >
                <option value="">Any verification</option>
                <option value="verified">Verified companies</option>
                <option value="unverified">Unverified companies</option>
              </select>
              <select
                value={planFilter}
                onChange={(event) => setPlanFilter(event.target.value)}
                className={fieldClass}
                aria-label="Plan filter"
              >
                <option value="">Any plan</option>
                <option value="paid">Paid plans</option>
                <option value="free">Free plan</option>
                <option value="premium">Premium</option>
                <option value="enterprise">Enterprise</option>
              </select>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
              <span className="text-slate-400">Quick filters:</span>
              <button
                type="button"
                onClick={() =>
                  setRoleFilter(roleFilter === 'owner_admin' ? '' : 'owner_admin')
                }
                className={`border px-2 py-0.5 font-semibold ${
                  roleFilter === 'owner_admin'
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : 'border-slate-200 bg-white text-slate-600 hover:border-slate-400'
                }`}
              >
                Owners &amp; admins
              </button>
              <button
                type="button"
                onClick={() =>
                  setVerifiedFilter(verifiedFilter === 'verified' ? '' : 'verified')
                }
                className={`border px-2 py-0.5 font-semibold ${
                  verifiedFilter === 'verified'
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : 'border-slate-200 bg-white text-slate-600 hover:border-slate-400'
                }`}
              >
                Verified companies
              </button>
              <button
                type="button"
                onClick={() => setPlanFilter(planFilter === 'paid' ? '' : 'paid')}
                className={`border px-2 py-0.5 font-semibold ${
                  planFilter === 'paid'
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : 'border-slate-200 bg-white text-slate-600 hover:border-slate-400'
                }`}
              >
                Paid accounts
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/60 px-3 py-1.5 text-[10px] text-slate-500">
            <label className="flex cursor-pointer items-center gap-2 font-semibold text-slate-700">
              <input
                type="checkbox"
                checked={allFilteredSelected}
                onChange={toggleAllFiltered}
                className="h-3.5 w-3.5 border-slate-300"
              />
              Select all {recipientsTotal} filtered
            </label>
            <div className="flex items-center gap-2">
              <span>
                {recipientsTotal} matching
                {recipientsTotal > recipients.length
                  ? ` · showing ${recipients.length}`
                  : ''}
              </span>
              <span className="text-slate-300">|</span>
              <button
                type="button"
                className="font-semibold text-slate-500 hover:text-slate-800"
                onClick={clearSelection}
              >
                Clear
              </button>
            </div>
          </div>

          {selectAllMatching && (
            <div className="flex items-center justify-between border-b border-blue-100 bg-blue-50 px-3 py-1.5 text-[10px] text-blue-900">
              <span>
                Every one of the {recipientsTotal} members matching the current
                filters will receive this broadcast.
              </span>
              <button
                type="button"
                className="font-semibold text-blue-700 hover:text-blue-900"
                onClick={clearSelection}
              >
                Cancel
              </button>
            </div>
          )}

          <div className="max-h-[360px] flex-1 overflow-y-auto">
            {loadingRecipients ? (
              <div className="space-y-2 p-3">
                {[1, 2, 3, 4].map((key) => (
                  <Skeleton key={key} variant="card" className="h-12" />
                ))}
              </div>
            ) : recipients.length === 0 ? (
              <div className="p-6 text-center text-[11px] text-slate-500">
                No active members match these filters.
              </div>
            ) : (
              <ul className="divide-y divide-slate-100">
                {recipients.map((recipient) => {
                  const checked =
                    selectAllMatching || Boolean(selected[recipient.id]);
                  return (
                    <li key={recipient.id}>
                      <label
                        className={`flex cursor-pointer items-start gap-2 px-3 py-2 transition-colors ${
                          checked ? 'bg-blue-50/50' : 'hover:bg-slate-50'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={selectAllMatching}
                          onChange={() => toggleRecipient(recipient)}
                          className="mt-0.5 h-3.5 w-3.5 shrink-0 border-slate-300 disabled:opacity-70"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex min-w-0 items-center gap-1.5">
                            <p className="truncate text-[11px] font-semibold text-slate-900">
                              {recipientName(recipient)}
                            </p>
                            {recipient.verified && (
                              <ShieldCheck
                                className="h-3 w-3 shrink-0 text-emerald-600"
                                aria-label="Verified company"
                              />
                            )}
                            <ToneChip
                              tone={toneFor(recipient.role)}
                              className="ml-auto shrink-0 !px-1.5 !py-0"
                            >
                              {roleLabel(recipient.role)}
                            </ToneChip>
                          </div>
                          <p className="truncate text-[9px] text-slate-500">
                            {recipient.email}
                          </p>
                          <div className="flex min-w-0 items-center gap-1 text-[9px] text-slate-400">
                            <Building2 className="h-2.5 w-2.5 shrink-0" />
                            <span className="truncate">
                              {recipient.organization_name}
                            </span>
                            <span className="shrink-0">·</span>
                            <span className="shrink-0 capitalize">
                              {recipient.plan} plan
                            </span>
                          </div>
                        </div>
                      </label>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>

        {/* Composer */}
        <form
          onSubmit={handleSend}
          className="flex flex-col space-y-3 border border-slate-200 bg-white p-4"
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-2">
            <div className="flex items-center gap-2">
              <Megaphone className="h-4 w-4 text-blue-600" />
              <h3 className="text-sm font-bold text-slate-900">Compose broadcast</h3>
            </div>
            <ToneChip tone="blue">{totalDeliveries} recipients</ToneChip>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <label className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Priority
              </label>
              <select
                value={priority}
                onChange={(event) => setPriority(event.target.value)}
                className="w-full border border-slate-200 bg-white px-2 py-2 text-[11px] text-slate-900 outline-none focus:border-slate-400"
              >
                <option value="normal">Normal</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
                <option value="low">Low / informational</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Channel
              </label>
              <select
                value={channel}
                onChange={(event) => setChannel(event.target.value)}
                className="w-full border border-slate-200 bg-white px-2 py-2 text-[11px] text-slate-900 outline-none focus:border-slate-400"
              >
                {CHANNEL_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              {channel !== 'in_app' && (
                <p className="text-[9px] leading-snug text-slate-400">
                  Routine mail skips members who turned email off; high and
                  urgent alerts always send.
                </p>
              )}
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
              Subject
            </label>
            <input
              className="w-full border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-slate-400"
              placeholder="e.g. Scheduled maintenance window: Sunday 02:00 UTC"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              required
            />
          </div>

          <div className="space-y-1">
            <label className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
              Message
            </label>
            <textarea
              rows={4}
              className="w-full border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-slate-400"
              placeholder="Write the alert body that reaches the selected members and email addresses…"
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              required
            />
          </div>

          <div className="space-y-1">
            <label className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
              Additional email addresses (optional)
            </label>
            <textarea
              rows={2}
              className="w-full border border-slate-200 bg-white px-3 py-2 text-[11px] text-slate-900 outline-none focus:border-slate-400"
              placeholder="finance@partner.com, ops@vendor.com"
              value={customEmails}
              onChange={(event) => setCustomEmails(event.target.value)}
            />
            <p className="text-[9px] text-slate-400">
              Comma, space or newline separated · {extraCustomEmails.length} extra
            </p>
          </div>

          <div className="space-y-0.5 border border-slate-200 bg-slate-50/70 px-3 py-2 text-[10px] text-slate-600">
            <div className="flex items-center justify-between">
              <span>Recipients from selection</span>
              <span className="font-semibold tabular-nums">{selectedCount}</span>
            </div>
            <div className="flex items-center justify-between">
              <span>Additional email addresses</span>
              <span className="font-semibold tabular-nums">
                {extraCustomEmails.length}
              </span>
            </div>
            <div className="flex items-center justify-between border-t border-slate-200 pt-1 text-slate-800">
              <span className="font-semibold">Total private deliveries</span>
              <span className="font-bold tabular-nums">{totalDeliveries}</span>
            </div>
          </div>

          {invalidCustomEmail && (
            <p className="text-[10px] font-semibold text-rose-600">
              Invalid address: {invalidCustomEmail}
            </p>
          )}
          {inAppConflict && (
            <p className="text-[10px] font-semibold text-rose-600">
              Additional email addresses need the Email or In-App + Email channel.
            </p>
          )}

          <div className="mt-auto flex items-center justify-between border-t border-slate-100 pt-3">
            <p className="max-w-[55%] text-[10px] leading-snug text-slate-400">
              Dispatched immediately with audit logging. Email failures are
              logged per chunk, not retried.
            </p>
            <Button
              type="submit"
              size="sm"
              className="!rounded-none bg-blue-600 text-white hover:bg-blue-700"
              isLoading={sending}
              disabled={
                readOnly ||
                totalDeliveries === 0 ||
                Boolean(invalidCustomEmail) ||
                inAppConflict
              }
            >
              <Send className="mr-1 h-3.5 w-3.5" /> Send to {totalDeliveries}
            </Button>
          </div>
        </form>
      </div>

      {/* History */}
      <div className="space-y-2">
        <h3 className="text-sm font-bold text-slate-900">Broadcast dispatch history</h3>
        {loading ? (
          <div className="space-y-2">
            {[1, 2, 3].map((index) => (
              <Skeleton key={index} variant="card" className="h-16" />
            ))}
          </div>
        ) : broadcasts.length === 0 ? (
          <EmptyState
            icon={<Bell className="h-8 w-8 text-slate-300" />}
            title="No broadcasts dispatched yet"
            description="Select recipients on the left and compose the first platform alert."
          />
        ) : (
          <AdminTableShell>
            <table className="w-full text-left text-xs">
              <AdminTableHead>
                <th className="p-3 pl-4">Subject &amp; message</th>
                <th className="p-3">Audience</th>
                <th className="p-3">Priority</th>
                <th className="p-3">Channel</th>
                <th className="p-3">Recipients</th>
                <th className="p-3">Author</th>
                <th className="p-3 pr-4 text-right">Dispatched</th>
              </AdminTableHead>
              <tbody className="divide-y divide-slate-100">
                {broadcasts.map((broadcast) => (
                  <tr key={broadcast.id} className="transition-colors hover:bg-slate-50/70">
                    <td className="max-w-sm p-3 pl-4">
                      <p className="font-bold text-slate-900">{broadcast.title}</p>
                      <p className="mt-0.5 line-clamp-1 text-[11px] text-slate-500">
                        {broadcast.message}
                      </p>
                    </td>
                    <td className="p-3">
                      <ToneChip tone={broadcast.audience === 'custom' ? 'violet' : 'blue'}>
                        {audienceLabel(broadcast.audience)}
                      </ToneChip>
                    </td>
                    <td className="p-3">
                      <StatusPill status={broadcast.priority} />
                    </td>
                    <td className="p-3 font-medium capitalize text-slate-600">
                      {broadcast.channel.replace('_', ' ')}
                    </td>
                    <td className="p-3 font-semibold tabular-nums text-slate-800">
                      {broadcast.recipient_count}
                    </td>
                    <td className="p-3 text-slate-600">
                      {broadcast.author_name || 'Admin'}
                    </td>
                    <td className="p-3 pr-4 text-right tabular-nums text-slate-500">
                      {formatDate(broadcast.created_at)}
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
