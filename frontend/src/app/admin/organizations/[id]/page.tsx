'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import {
  Activity,
  ArrowLeft,
  Boxes,
  Building2,
  ExternalLink,
  FileText,
  Globe,
  Mail,
  MapPin,
  Monitor,
  Network,
  Package,
  Phone,
  Power,
  ShieldCheck,
  ShieldOff,
  Truck,
  Users,
  Users2,
  Wallet,
} from 'lucide-react';
import { apiGet, apiPatch } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/ui/empty-state';
import { Toaster, toast } from 'sonner';
import { getAvatarGradient } from '@/lib/utils';
import {
  AdminSectionCard,
  Def,
  IconTile,
  SimpleTable,
  StatusPill,
  ToneChip,
  errorMessage,
  formatDate,
  formatDateTime,
  formatMoney,
  toneFor,
} from '@/components/admin/admin-ui';

interface Dossier {
  organization: any;
  members: any[];
  teams: any[];
  connections: any[];
  subscription: any;
  finance: { invoices: any[]; transactions: any[]; totals: any };
  commerce: {
    products: number;
    inquiries: number;
    purchase_orders: number;
    shipments: { total: number; recent: any[] };
    inventory: { items: number; low_stock: number };
  };
  documents: { total: number; recent: any[] };
  geo_listings: number;
  sessions: any[];
  activity: any[];
}

const TABS = [
  { key: 'overview', label: 'Overview', icon: Building2 },
  { key: 'profile', label: 'Profile', icon: Globe },
  { key: 'team', label: 'Team', icon: Users2 },
  { key: 'ecosystem', label: 'Ecosystem', icon: Network },
  { key: 'commerce', label: 'Commerce', icon: Package },
  { key: 'billing', label: 'Billing', icon: Wallet },
  { key: 'documents', label: 'Documents', icon: FileText },
  { key: 'activity', label: 'Activity', icon: Activity },
  { key: 'sessions', label: 'Sessions', icon: Monitor },
] as const;

type TabKey = (typeof TABS)[number]['key'];

export default function AdminOrganizationDossierPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const id = params.id;

  const [dossier, setDossier] = useState<Dossier | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<TabKey>('overview');
  const [busyAction, setBusyAction] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiGet<Dossier>(`/private/admin/organizations/${id}/dossier`);
      setDossier(data);
      setError(null);
    } catch (err) {
      setError(errorMessage(err, 'Failed to load organisation dossier'));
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
      await apiPatch(`/private/admin/organizations/${id}`, body);
      toast.success(`${label} applied`);
      await load();
    } catch (err) {
      toast.error(errorMessage(err, `${label} failed`));
    } finally {
      setBusyAction(null);
    }
  };

  const memberNameById = useMemo(
    () => new Map((dossier?.members ?? []).map((m: any) => [m.id, m.name])),
    [dossier],
  );

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton variant="card" className="h-28" />
        {[1, 2, 3].map((i) => (
          <Skeleton key={i} variant="card" />
        ))}
      </div>
    );
  }

  if (error || !dossier) {
    return (
      <EmptyState
        icon={<Building2 className="h-8 w-8 text-slate-300" />}
        title={error || 'Organisation not found'}
        description="The dossier could not be loaded. It may have been removed."
        action={{
          label: 'Back to organizations',
          onClick: () => router.push('/admin/organizations'),
        }}
      />
    );
  }

  const org = dossier.organization;
  const totals = dossier.finance.totals;

  return (
    <div className="space-y-4">
      <Toaster position="top-right" richColors />

      {/* Identity header */}
      <div className="border border-slate-200 bg-white p-4">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="flex items-start gap-4 min-w-0">
            <button
              onClick={() => router.back()}
              className="mt-1 flex h-10 w-10 shrink-0 items-center justify-center !rounded-none border border-slate-200 text-slate-500 hover:bg-slate-50"
              aria-label="Back"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <div
              className={`flex h-14 w-14 shrink-0 items-center justify-center !rounded-none text-lg font-black text-white border ${getAvatarGradient(org.name)}`}
            >
              {(org.name || '?').charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="truncate text-xl font-black text-slate-950">{org.name}</h2>
                <Link
                  href={`/admin/organizations/${org.id}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-slate-400 hover:text-slate-600"
                  title="Open in new tab"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                </Link>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <ToneChip tone={toneFor(org.type)}>{org.type}</ToneChip>
                <StatusPill status={org.status} />
                <StatusPill status={org.verification_status} />
                {dossier.subscription && (
                  <ToneChip tone={toneFor(dossier.subscription.plan)}>
                    {dossier.subscription.plan} plan
                  </ToneChip>
                )}
              </div>
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[10px] font-semibold text-slate-500">
                {(org.city || org.state) && (
                  <span className="flex items-center gap-1">
                    <MapPin className="h-3 w-3" /> {[org.city, org.state, org.country].filter(Boolean).join(', ')}
                  </span>
                )}
                {org.email && (
                  <span className="flex items-center gap-1">
                    <Mail className="h-3 w-3" /> {org.email}
                  </span>
                )}
                {org.phone && (
                  <span className="flex items-center gap-1">
                    <Phone className="h-3 w-3" /> {org.phone}
                  </span>
                )}
                {org.website && (
                  <span className="flex items-center gap-1">
                    <Globe className="h-3 w-3" /> {org.website}
                  </span>
                )}
                <span>Joined {formatDate(org.created_at)}</span>
              </div>
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            <Button
              size="sm"
              variant="outline"
              className="!rounded-none border-emerald-200 text-emerald-700 hover:bg-emerald-50"
              isLoading={busyAction === 'Verify'}
              onClick={() => act('Verify', { verification_status: 'verified', status: 'verified' })}
            >
              <ShieldCheck className="mr-1 h-3.5 w-3.5" /> Verify
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="!rounded-none border-amber-200 text-amber-700 hover:bg-amber-50"
              isLoading={busyAction === 'Reject'}
              onClick={() => act('Reject', { verification_status: 'rejected' })}
            >
              <ShieldOff className="mr-1 h-3.5 w-3.5" /> Reject
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="!rounded-none border-rose-200 text-rose-700 hover:bg-rose-50"
              isLoading={busyAction === 'Suspend'}
              onClick={() => act('Suspend', { status: 'suspended', is_active: false })}
            >
              <Power className="mr-1 h-3.5 w-3.5" /> Suspend
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="!rounded-none border-rose-300 text-rose-800 hover:bg-rose-50"
              isLoading={busyAction === 'Block'}
              onClick={() => act('Block', { status: 'blocked', is_active: false })}
            >
              <ShieldOff className="mr-1 h-3.5 w-3.5" /> Block
            </Button>
            <Button
              size="sm"
              className="!rounded-none"
              isLoading={busyAction === 'Activate'}
              onClick={() => act('Activate', { status: 'active', is_active: true })}
            >
              <Power className="mr-1 h-3.5 w-3.5" /> Activate
            </Button>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-1 border-b border-slate-200 bg-white px-2">
        {TABS.map((entry) => {
          const active = tab === entry.key;
          const Icon = entry.icon;
          return (
            <button
              key={entry.key}
              onClick={() => setTab(entry.key)}
              className={`flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-[11px] font-bold transition-colors ${
                active
                  ? 'border-slate-900 text-slate-900'
                  : 'border-transparent text-slate-400 hover:text-slate-600'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {entry.label}
            </button>
          );
        })}
      </div>

      {tab === 'overview' && (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[
            { label: 'Members', value: dossier.members.length, icon: <Users className="h-4 w-4" />, tone: 'blue' },
            { label: 'Teams', value: dossier.teams.length, icon: <Users2 className="h-4 w-4" />, tone: 'violet' },
            { label: 'Ecosystem links', value: dossier.connections.length, icon: <Network className="h-4 w-4" />, tone: 'sky' },
            { label: 'Products', value: dossier.commerce.products, icon: <Package className="h-4 w-4" />, tone: 'emerald' },
            { label: 'Inquiries', value: dossier.commerce.inquiries, icon: <Mail className="h-4 w-4" />, tone: 'amber' },
            { label: 'Purchase orders', value: dossier.commerce.purchase_orders, icon: <FileText className="h-4 w-4" />, tone: 'indigo' },
            { label: 'Shipments', value: dossier.commerce.shipments.total, icon: <Truck className="h-4 w-4" />, tone: 'rose' },
            { label: 'Documents', value: dossier.documents.total, icon: <FileText className="h-4 w-4" />, tone: 'slate' },
          ].map((stat) => (
            <div key={stat.label} className="flex items-center gap-3 border border-slate-200 bg-white p-4">
              <IconTile tone={stat.tone}>{stat.icon}</IconTile>
              <div>
                <p className="text-[9px] font-bold uppercase tracking-wider text-slate-400">{stat.label}</p>
                <p className="text-xl font-black text-slate-900 tabular-nums">{stat.value.toLocaleString('en-IN')}</p>
              </div>
            </div>
          ))}
          <div className="flex items-center gap-3 border border-emerald-200 bg-emerald-50/50 p-4">
            <IconTile tone="emerald"><Wallet className="h-4 w-4" /></IconTile>
            <div>
              <p className="text-[9px] font-bold uppercase tracking-wider text-emerald-700">Completed payments</p>
              <p className="text-xl font-black text-emerald-800 tabular-nums">{formatMoney(totals.completed_amount)}</p>
            </div>
          </div>
          <div className="flex items-center gap-3 border border-amber-200 bg-amber-50/50 p-4">
            <IconTile tone="amber"><Wallet className="h-4 w-4" /></IconTile>
            <div>
              <p className="text-[9px] font-bold uppercase tracking-wider text-amber-700">Pending payments</p>
              <p className="text-xl font-black text-amber-800 tabular-nums">{formatMoney(totals.pending_amount)}</p>
            </div>
          </div>
          <div className="flex items-center gap-3 border border-slate-200 bg-white p-4">
            <IconTile tone="sky"><Boxes className="h-4 w-4" /></IconTile>
            <div>
              <p className="text-[9px] font-bold uppercase tracking-wider text-slate-400">Inventory items</p>
              <p className="text-xl font-black text-slate-900 tabular-nums">
                {dossier.commerce.inventory.items}
                {dossier.commerce.inventory.low_stock > 0 && (
                  <span className="ml-1 text-[10px] font-bold text-rose-600">
                    ({dossier.commerce.inventory.low_stock} low)
                  </span>
                )}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3 border border-slate-200 bg-white p-4">
            <IconTile tone="violet"><Globe className="h-4 w-4" /></IconTile>
            <div>
              <p className="text-[9px] font-bold uppercase tracking-wider text-slate-400">Geo listings</p>
              <p className="text-xl font-black text-slate-900 tabular-nums">{dossier.geo_listings}</p>
            </div>
          </div>
        </div>
      )}

      {tab === 'profile' && (
        <AdminSectionCard title="Profile & verification" icon={<Globe className="h-4 w-4" />} tone="blue">
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            <Def label="Legal name" value={org.name} />
            <Def label="Type" value={org.type} />
            <Def label="Status" value={<StatusPill status={org.status} />} />
            <Def label="Verification" value={<StatusPill status={org.verification_status} />} />
            <Def label="Email" value={org.email} />
            <Def label="Phone" value={org.phone} />
            <Def label="Website" value={org.website} />
            <Def label="Location" value={[org.city, org.state, org.country].filter(Boolean).join(', ')} />
            <Def label="Active" value={org.is_active ? 'Yes' : 'No'} />
            <Def label="Created" value={formatDateTime(org.created_at)} />
            <Def label="Last update" value={formatDateTime(org.updated_at)} />
          </div>
          {org.description && (
            <p className="mt-3 border border-slate-200 bg-slate-50/60 p-3 text-[11px] font-medium text-slate-700">
              {org.description}
            </p>
          )}
        </AdminSectionCard>
      )}

      {tab === 'team' && (
        <div className="grid gap-4 xl:grid-cols-2">
          <AdminSectionCard title="Teams" icon={<Users2 className="h-4 w-4" />} tone="violet" count={dossier.teams.length}>
            <SimpleTable
              columns={['Team', 'Members', 'Lead', 'Status', 'Created']}
              empty="No teams created yet."
              rows={dossier.teams.map((t: any) => [
                <span key={t.id} className="font-bold text-slate-800">{t.name}</span>,
                <span key={`${t.id}-c`} className="tabular-nums">{t.member_count}</span>,
                <span key={`${t.id}-l`}>{t.lead_user_id ? (memberNameById.get(t.lead_user_id) ?? '—') : '—'}</span>,
                <ToneChip key={`${t.id}-s`} tone={t.is_active ? 'emerald' : 'rose'}>
                  {t.is_active ? 'Active' : 'Disabled'}
                </ToneChip>,
                <span key={`${t.id}-d`}>{formatDate(t.created_at)}</span>,
              ])}
            />
          </AdminSectionCard>
          <AdminSectionCard title="Members" icon={<Users className="h-4 w-4" />} tone="blue" count={dossier.members.length}>
            <SimpleTable
              columns={['Name', 'Email', 'Role', 'Team', 'Status', '']}
              empty="No members found."
              rows={dossier.members.map((m: any) => [
                <Link
                  key={m.id}
                  href={`/admin/users/${m.id}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1.5 font-bold text-slate-800 hover:text-blue-700"
                >
                  <span
                    className={`flex h-6 w-6 shrink-0 items-center justify-center !rounded-none text-[9px] font-black text-white border ${getAvatarGradient(m.name)}`}
                  >
                    {(m.name || '?').charAt(0).toUpperCase()}
                  </span>
                  {m.name}
                  <ExternalLink className="h-3 w-3 text-slate-300" />
                </Link>,
                <span key={`${m.id}-e`} className="text-slate-500">{m.email}</span>,
                <ToneChip key={`${m.id}-r`} tone={toneFor(m.role)}>{m.role.replace(/_/g, ' ')}</ToneChip>,
                <span key={`${m.id}-t`}>{m.team_name ?? '—'}</span>,
                <StatusPill key={`${m.id}-s`} status={m.status} />,
                <span key={`${m.id}-v`} className={m.email_verified ? 'text-emerald-600 font-bold' : 'text-slate-400'}>
                  {m.email_verified ? '✓ verified' : 'unverified'}
                </span>,
              ])}
            />
          </AdminSectionCard>
        </div>
      )}

      {tab === 'ecosystem' && (
        <AdminSectionCard
          title="Ecosystem connections"
          icon={<Network className="h-4 w-4" />}
          tone="sky"
          count={dossier.connections.length}
        >
          <SimpleTable
            columns={['Counterparty', 'Direction', 'Status', 'Connected', 'Last update']}
            empty="This organisation has no ecosystem connections."
            rows={dossier.connections.map((c: any) => [
              <Link
                key={c.id}
                href={`/admin/organizations/${c.counterparty_id}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-1 font-bold text-slate-800 hover:text-blue-700"
              >
                {c.counterparty_name}
                <ExternalLink className="h-3 w-3 text-slate-300" />
              </Link>,
              <ToneChip key={`${c.id}-d`} tone={c.direction === 'outgoing' ? 'violet' : 'sky'}>
                {c.direction}
              </ToneChip>,
              <StatusPill key={`${c.id}-s`} status={c.status} />,
              <span key={`${c.id}-c`}>{formatDateTime(c.created_at)}</span>,
              <span key={`${c.id}-u`}>{formatDateTime(c.updated_at)}</span>,
            ])}
          />
        </AdminSectionCard>
      )}

      {tab === 'commerce' && (
        <div className="grid gap-4">
          <AdminSectionCard
            title="Recent shipments"
            icon={<Truck className="h-4 w-4" />}
            tone="rose"
            count={dossier.commerce.shipments.total}
          >
            <SimpleTable
              columns={['Tracking', 'Carrier', 'Status', 'Mode', 'Route', 'Shipped', 'ETA']}
              empty="No shipments recorded."
              rows={dossier.commerce.shipments.recent.map((s: any) => [
                <span key={s.id} className="font-mono font-bold text-slate-800">{s.tracking_number}</span>,
                <span key={`${s.id}-c`}>{s.carrier}</span>,
                <ToneChip key={`${s.id}-s`} tone={toneFor(s.status)}>{s.status.replace(/_/g, ' ')}</ToneChip>,
                <span key={`${s.id}-m`}>{s.transport_mode}</span>,
                <span key={`${s.id}-r`} className="text-slate-500">
                  {s.origin_country} → {s.destination_country}
                </span>,
                <span key={`${s.id}-sh`}>{formatDateTime(s.shipped_at)}</span>,
                <span key={`${s.id}-e`}>{formatDateTime(s.estimated_delivery)}</span>,
              ])}
            />
          </AdminSectionCard>
          <div className="grid gap-4 sm:grid-cols-3">
            <AdminSectionCard title="Catalog" icon={<Package className="h-4 w-4" />} tone="emerald">
              <div className="grid grid-cols-2 gap-2">
                <Def label="Products" value={dossier.commerce.products} />
                <Def label="Geo listings" value={dossier.geo_listings} />
              </div>
            </AdminSectionCard>
            <AdminSectionCard title="Sourcing" icon={<Mail className="h-4 w-4" />} tone="amber">
              <div className="grid grid-cols-2 gap-2">
                <Def label="Inquiries" value={dossier.commerce.inquiries} />
                <Def label="Purchase orders" value={dossier.commerce.purchase_orders} />
              </div>
            </AdminSectionCard>
            <AdminSectionCard title="Inventory" icon={<Boxes className="h-4 w-4" />} tone="sky">
              <div className="grid grid-cols-2 gap-2">
                <Def label="Items" value={dossier.commerce.inventory.items} />
                <Def
                  label="Low stock"
                  value={
                    <span className={dossier.commerce.inventory.low_stock > 0 ? 'text-rose-600' : ''}>
                      {dossier.commerce.inventory.low_stock}
                    </span>
                  }
                />
              </div>
            </AdminSectionCard>
          </div>
        </div>
      )}

      {tab === 'billing' && (
        <div className="grid gap-4">
          <AdminSectionCard title="Subscription" icon={<Wallet className="h-4 w-4" />} tone="violet">
            {dossier.subscription ? (
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                <Def label="Plan" value={<ToneChip tone={toneFor(dossier.subscription.plan)}>{dossier.subscription.plan}</ToneChip>} />
                <Def label="Status" value={<StatusPill status={dossier.subscription.status} />} />
                <Def label="Start" value={formatDate(dossier.subscription.start_date)} />
                <Def label="End" value={formatDate(dossier.subscription.end_date)} />
                {dossier.subscription.limits && (
                  <>
                    <Def label="Max products" value={dossier.subscription.limits.max_products ?? '—'} />
                    <Def label="Max inquiries" value={dossier.subscription.limits.max_inquiries ?? '—'} />
                    <Def label="Max team" value={dossier.subscription.limits.max_team_members ?? '—'} />
                    <Def label="Max storage MB" value={dossier.subscription.limits.max_storage_mb ?? '—'} />
                  </>
                )}
                {dossier.subscription.usage && (
                  <>
                    <Def label="Used products" value={dossier.subscription.usage.products ?? '—'} />
                    <Def label="Used inquiries" value={dossier.subscription.usage.inquiries ?? '—'} />
                    <Def label="Used team" value={dossier.subscription.usage.team_members ?? '—'} />
                    <Def label="Used storage MB" value={dossier.subscription.usage.storage_mb ?? '—'} />
                  </>
                )}
              </div>
            ) : (
              <p className="py-2 text-[11px] italic text-slate-400">No subscription record.</p>
            )}
          </AdminSectionCard>
          <div className="grid gap-4 xl:grid-cols-2">
            <AdminSectionCard title="Transactions" icon={<Wallet className="h-4 w-4" />} tone="emerald" count={totals.transaction_count}>
              <SimpleTable
                columns={['Reference', 'Amount', 'Method', 'Type', 'Status', 'Date']}
                empty="No payment transactions."
                rows={dossier.finance.transactions.map((t: any) => [
                  <span key={t.id} className="font-mono text-slate-700">{t.transaction_reference}</span>,
                  <span key={`${t.id}-a`} className="font-bold tabular-nums">{formatMoney(t.amount, t.currency)}</span>,
                  <span key={`${t.id}-m`}>{t.payment_method.replace(/_/g, ' ')}</span>,
                  <span key={`${t.id}-t`}>{t.transaction_type}</span>,
                  <StatusPill key={`${t.id}-s`} status={t.status} />,
                  <span key={`${t.id}-d`}>{formatDate(t.payment_date || t.created_at)}</span>,
                ])}
              />
            </AdminSectionCard>
            <AdminSectionCard title="Invoices" icon={<FileText className="h-4 w-4" />} tone="blue" count={totals.invoice_count}>
              <SimpleTable
                columns={['Number', 'Type', 'Supplier', 'Date', 'Status']}
                empty="No invoices."
                rows={dossier.finance.invoices.map((i: any) => [
                  <span key={i.id} className="font-mono font-bold text-slate-800">{i.invoice_number}</span>,
                  <span key={`${i.id}-t`}>{i.type.replace(/_/g, ' ')}</span>,
                  <span key={`${i.id}-s`}>{i.supplier_name ?? '—'}</span>,
                  <span key={`${i.id}-d`}>{formatDate(i.invoice_date)}</span>,
                  <StatusPill key={`${i.id}-st`} status={i.status} />,
                ])}
              />
            </AdminSectionCard>
          </div>
        </div>
      )}

      {tab === 'documents' && (
        <AdminSectionCard title="Documents" icon={<FileText className="h-4 w-4" />} tone="slate" count={dossier.documents.total}>
          <SimpleTable
            columns={['Name', 'Type', 'Status', 'Size', 'Expires', 'Created']}
            empty="No documents uploaded."
            rows={dossier.documents.recent.map((d: any) => [
              <span key={d.id} className="font-bold text-slate-800">{d.name}</span>,
              <ToneChip key={`${d.id}-t`} tone={toneFor(d.type)}>{d.type}</ToneChip>,
              <StatusPill key={`${d.id}-s`} status={d.status} />,
              <span key={`${d.id}-sz`} className="tabular-nums">{Number(d.file_size_mb || 0).toFixed(1)} MB</span>,
              <span key={`${d.id}-e`}>{formatDate(d.expires_at)}</span>,
              <span key={`${d.id}-c`}>{formatDate(d.created_at)}</span>,
            ])}
          />
        </AdminSectionCard>
      )}

      {tab === 'activity' && (
        <AdminSectionCard title="Recent activity (audit trail)" icon={<Activity className="h-4 w-4" />} tone="amber" count={dossier.activity.length}>
          <SimpleTable
            columns={['Action', 'Resource', 'Actor', 'IP', 'When']}
            empty="No recorded activity."
            rows={dossier.activity.map((a: any) => [
              <span key={a.id} className="font-mono font-bold text-slate-700">{a.action}</span>,
              <span key={`${a.id}-r`} className="text-slate-500">
                {a.resource_type} · {String(a.resource_id ?? '').slice(0, 8)}
              </span>,
              <span key={`${a.id}-a`}>{memberNameById.get(a.actor_user_id) ?? (a.actor_user_id ? `${String(a.actor_user_id).slice(0, 8)}…` : 'system')}</span>,
              <span key={`${a.id}-i`} className="font-mono text-slate-400">{a.ip_address ?? '—'}</span>,
              <span key={`${a.id}-w`}>{formatDateTime(a.created_at)}</span>,
            ])}
          />
        </AdminSectionCard>
      )}

      {tab === 'sessions' && (
        <AdminSectionCard title="Active sessions (device monitoring)" icon={<Monitor className="h-4 w-4" />} tone="sky" count={dossier.sessions.length}>
          <SimpleTable
            columns={['User', 'Device', 'IP', 'Location', 'Last activity', 'Expires']}
            empty="No active sessions — nothing is logged in for this organisation."
            rows={dossier.sessions.map((s: any) => [
              <span key={s.id} className="font-bold text-slate-800">
                {memberNameById.get(s.user_id) ?? `${String(s.user_id).slice(0, 8)}…`}
              </span>,
              <span key={`${s.id}-d`}>{s.device_info || s.device_type || 'Unknown device'}</span>,
              <span key={`${s.id}-i`} className="font-mono text-slate-500">{s.ip_address ?? '—'}</span>,
              <span key={`${s.id}-l`}>{s.location ?? '—'}</span>,
              <span key={`${s.id}-a`}>{formatDateTime(s.last_activity_at)}</span>,
              <span key={`${s.id}-e`}>{formatDateTime(s.expires_at)}</span>,
            ])}
          />
        </AdminSectionCard>
      )}
    </div>
  );
}
