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
} from '@/components/icons/lucide-fallback';
import { apiGet, apiPatch, apiPost } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/ui/empty-state';
import { Toaster, toast } from 'sonner';
import { getAvatarGradient, getFullImageUrl } from '@/lib/utils';
import { useAuthStore } from '@/stores/auth-store';
import { canManageCustomerTeams, canOverrideSubscription } from '@/lib/admin-access';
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
  company_profile: any;
  members: any[];
  teams: any[];
  connections: any[];
  subscription: any;
  finance: { invoices: any[]; transactions: any[]; totals: any };
  commerce: {
    products: number;
    inquiries: number;
    purchase_orders: number;
    recent_products: any[];
    recent_inquiries: any[];
    recent_purchase_orders: any[];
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

export function AdminOrganizationDossierPage({ dossierId }: { dossierId?: string } = {}) {
  const params = useParams<{ id?: string }>();
  const router = useRouter();
  const id = dossierId || params.id || '';

  const [dossier, setDossier] = useState<Dossier | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<TabKey>('overview');
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const currentUser = useAuthStore((state) => state.user);

  // Manual plan override (platform admin only).
  const [overridePlan, setOverridePlan] = useState('enterprise');
  const [overrideStatus, setOverrideStatus] = useState('active');
  const [overrideDays, setOverrideDays] = useState('365');
  const [overrideNotes, setOverrideNotes] = useState('');
  const [overrideBusy, setOverrideBusy] = useState(false);

  const load = useCallback(async () => {
    if (!id) {
      setError('Company identifier is missing from this link');
      setLoading(false);
      return;
    }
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

  const submitOverride = async (event: React.FormEvent) => {
    event.preventDefault();
    const days = Number.parseInt(overrideDays, 10);
    if (!Number.isFinite(days) || days < 1 || days > 3650) {
      toast.error('Duration must be between 1 and 3650 days');
      return;
    }
    setOverrideBusy(true);
    try {
      await apiPost(`/private/admin/organizations/${id}/subscription-override`, {
        plan_id: overridePlan,
        status: overrideStatus,
        expires_in_days: days,
        notes: overrideNotes.trim() || undefined,
      });
      toast.success('Subscription override applied');
      setOverrideNotes('');
      await load();
    } catch (err) {
      toast.error(errorMessage(err, 'Could not override the subscription'));
    } finally {
      setOverrideBusy(false);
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
  const logoUrl = dossier.company_profile?.logo_url || org.logo_url;
  const totals = dossier.finance.totals;

  return (
    <div className="space-y-4">
      <Toaster position="top-right" richColors />

      {/* Identity header */}
      <div className="border border-slate-200 bg-white p-4">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="flex items-start gap-4 min-w-0">
            <button
              onClick={() => router.push('/admin/organizations')}
              className="mt-1 flex h-10 w-10 shrink-0 items-center justify-center !rounded-none border border-slate-200 text-slate-500 hover:bg-slate-50"
              aria-label="Back"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <div className={`relative flex h-14 w-14 shrink-0 items-center justify-center !rounded-none overflow-hidden text-lg font-black text-white border ${getAvatarGradient(org.name)}`}>
              <span aria-hidden="true">{(org.name || '?').charAt(0).toUpperCase()}</span>
              {logoUrl && (
                <img
                  src={getFullImageUrl(logoUrl)}
                  alt={`${org.name} logo`}
                  className="absolute inset-0 h-full w-full bg-white object-contain"
                  onError={(event) => { event.currentTarget.remove(); }}
                />
              )}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="truncate text-xl font-black text-slate-950">{org.name}</h2>
                <Link
                  href={`/admin/organizations/view?id=${org.id}`}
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
            {canManageCustomerTeams(useAuthStore.getState().user?.role) && (
              <>
                <Button
              size="sm"
              variant="outline"
              className="!rounded-none border-emerald-200 text-emerald-700 hover:bg-emerald-50"
              isLoading={busyAction === 'Verify'}
              onClick={() => act(org.verification_status === 'verified' ? 'Remove verification' : 'Verify', { verification_status: org.verification_status === 'verified' ? 'unverified' : 'verified' })}
            >
              {org.verification_status === 'verified' ? <ShieldOff className="mr-1 h-3.5 w-3.5" /> : <ShieldCheck className="mr-1 h-3.5 w-3.5" />} {org.verification_status === 'verified' ? 'Unverify' : 'Verify'}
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
              </>
            )}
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
        <div className="grid gap-4">
        <AdminSectionCard title="Profile & verification" icon={<Globe className="h-4 w-4" />} tone="blue">
          {dossier.company_profile && <>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            <Def label="Company name" value={dossier.company_profile.company_name} />
            <Def label="Company type" value={dossier.company_profile.company_type} />
            <Def label="Legal entity" value={dossier.company_profile.legal_entity_name} />
            <Def label="Establishment nature" value={dossier.company_profile.establishment_nature} />
            <Def label="Registration number" value={dossier.company_profile.registration_number} />
            <Def label="CIN" value={dossier.company_profile.cin_number} />
            <Def label="PAN" value={dossier.company_profile.pan_number} />
            <Def label="GST" value={dossier.company_profile.gst_number} />
            <Def label="IEC" value={dossier.company_profile.iec_code} />
            <Def label="MSME" value={dossier.company_profile.msme_number} />
            <Def label="Founded" value={dossier.company_profile.founded_year} />
            <Def label="Employees" value={dossier.company_profile.employee_count_range} />
            <Def label="Revenue" value={dossier.company_profile.revenue_range} />
            <Def label="Trust score" value={dossier.company_profile.trust_score} />
            <Def label="Premium" value={dossier.company_profile.is_premium ? 'Yes' : 'No'} />
            <Def label="Coordinates" value={[dossier.company_profile.latitude, dossier.company_profile.longitude].filter((v: any) => v != null).join(', ')} />
          </div>
          {(dossier.company_profile.description || dossier.company_profile.business_description) && <p className="mt-3 whitespace-pre-wrap border border-slate-200 bg-slate-50/60 p-3 text-[11px] font-medium text-slate-700">{dossier.company_profile.business_description || dossier.company_profile.description}</p>}
          {Array.isArray(dossier.company_profile.key_products) && dossier.company_profile.key_products.length > 0 && <div className="mt-3"><p className="mb-2 text-[9px] font-bold uppercase tracking-wider text-slate-400">Key products</p><div className="flex flex-wrap gap-1.5">{dossier.company_profile.key_products.map((item: string) => <ToneChip key={item} tone="blue">{item}</ToneChip>)}</div></div>}
          {dossier.company_profile.infrastructure_details && <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4"><Def label="Factories" value={dossier.company_profile.infrastructure_details.factory_count} /><Def label="Warehouses" value={dossier.company_profile.infrastructure_details.warehouse_count} /><Def label="Facility area (sq ft)" value={dossier.company_profile.infrastructure_details.total_area_sqft} /><Def label="R&D / QC" value={`${dossier.company_profile.infrastructure_details.r_and_d_facility ? 'R&D' : ''}${dossier.company_profile.infrastructure_details.r_and_d_facility && dossier.company_profile.infrastructure_details.quality_control_lab ? ' · ' : ''}${dossier.company_profile.infrastructure_details.quality_control_lab ? 'Quality lab' : ''}` || '—'} /></div>}
          </>}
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
            <Def label="Tax ID" value={org.tax_id} />
            <Def label="Registration number" value={org.registration_number} />
            <Def label="Postal code" value={org.pin_code} />
            <Def label="Coordinates" value={[org.latitude, org.longitude].filter((v: any) => v != null).join(', ')} />
          </div>
          {org.description && (
            <p className="mt-3 border border-slate-200 bg-slate-50/60 p-3 text-[11px] font-medium text-slate-700">
              {org.description}
            </p>
          )}
        </AdminSectionCard>
        {dossier.company_profile && <>
          <AdminSectionCard title="Addresses & contacts" icon={<MapPin className="h-4 w-4" />} tone="sky" count={(dossier.company_profile.addresses?.length || 0) + (dossier.company_profile.contacts?.length || 0)}>
            <div className="grid gap-4 xl:grid-cols-2">
              <SimpleTable columns={['Type', 'Address', 'Coordinates', 'Primary', 'Status']} empty="No company addresses." rows={(dossier.company_profile.addresses || []).map((a: any) => [<span key={a.id} className="font-bold">{a.address_type}</span>, <span key={`${a.id}-address`}>{[a.address_line_1, a.address_line_2, a.city, a.state, a.country, a.pin_code].filter(Boolean).join(', ')}</span>, <span key={`${a.id}-geo`}>{[a.latitude, a.longitude].filter((v: any) => v != null).join(', ') || '—'}</span>, <span key={`${a.id}-primary`}>{a.is_primary ? 'Yes' : 'No'}</span>, <StatusPill key={`${a.id}-status`} status={a.is_active ? 'active' : 'deactivated'} />])} />
              <SimpleTable columns={['Contact', 'Role', 'Email', 'Phone', 'Primary']} empty="No company contacts." rows={(dossier.company_profile.contacts || []).map((c: any) => [<span key={c.id} className="font-bold">{[c.first_name, c.last_name].filter(Boolean).join(' ')}</span>, <span key={`${c.id}-role`}>{c.designation || c.contact_type}</span>, <span key={`${c.id}-email`}>{c.email}</span>, <span key={`${c.id}-phone`}>{c.phone || c.mobile || '—'}</span>, <span key={`${c.id}-primary`}>{c.is_primary ? 'Yes' : 'No'}</span>])} />
            </div>
          </AdminSectionCard>
          {(dossier.company_profile.associated_companies || []).length > 0 && <AdminSectionCard title="Associated companies & sites" icon={<Building2 className="h-4 w-4" />} tone="indigo" count={dossier.company_profile.associated_companies.length}><SimpleTable columns={['Company / site', 'Location', 'Coordinates']} empty="No associated locations." rows={dossier.company_profile.associated_companies.map((site: any, index: number) => [<span key={`${site.id || index}-name`} className="font-bold">{site.name || 'Site'}</span>, <span key={`${site.id || index}-location`}>{site.location_name || '—'}</span>, <span key={`${site.id || index}-coordinates`}>{[site.latitude, site.longitude].filter((v: any) => v != null).join(', ') || '—'}</span>])} /></AdminSectionCard>}
          <AdminSectionCard title="Certifications & registered documents" icon={<FileText className="h-4 w-4" />} tone="amber" count={(dossier.company_profile.certifications?.length || 0) + (dossier.company_profile.documents?.length || 0)}>
            <div className="grid gap-4 xl:grid-cols-2">
              <SimpleTable columns={['Certification', 'Number', 'Issuer', 'Expiry', 'Status']} empty="No certifications." rows={(dossier.company_profile.certifications || []).map((c: any) => [<span key={c.id} className="font-bold">{c.certification_type}</span>, <span key={`${c.id}-number`}>{c.certification_number}</span>, <span key={`${c.id}-issuer`}>{c.issuing_body}</span>, <span key={`${c.id}-expiry`}>{formatDate(c.expiry_date)}</span>, <StatusPill key={`${c.id}-status`} status={c.is_active ? 'active' : 'expired'} />])} />
              <SimpleTable columns={['Document', 'Number', 'Verification', 'Expiry', 'Visibility']} empty="No registered company documents." rows={(dossier.company_profile.documents || []).map((d: any) => [<span key={d.id} className="font-bold">{d.document_name}</span>, <span key={`${d.id}-number`}>{d.document_number || '—'}</span>, <StatusPill key={`${d.id}-verification`} status={d.verification_status} />, <span key={`${d.id}-expiry`}>{formatDate(d.expiry_date)}</span>, <span key={`${d.id}-visibility`}>{d.is_public ? 'Public' : 'Private'}</span>])} />
            </div>
          </AdminSectionCard>
          <div className="grid gap-4 xl:grid-cols-2">
            <AdminSectionCard title="Specializations & capabilities" icon={<Boxes className="h-4 w-4" />} tone="violet" count={(dossier.company_profile.product_specializations?.length || 0) + (dossier.company_profile.capabilities?.length || 0)}>
              <div className="grid gap-3 sm:grid-cols-2"><div><p className="mb-2 text-[9px] font-bold uppercase tracking-wider text-slate-400">Product specializations</p><div className="flex flex-wrap gap-1.5">{(dossier.company_profile.product_specializations || []).map((s: any) => <ToneChip key={s.id} tone="blue">{s.name || s.specialization_name || s.category_name || 'Specialization'}</ToneChip>)}</div>{!dossier.company_profile.product_specializations?.length && <p className="text-xs text-slate-400">No specializations recorded.</p>}</div><div><p className="mb-2 text-[9px] font-bold uppercase tracking-wider text-slate-400">Capabilities</p><div className="flex flex-wrap gap-1.5">{(dossier.company_profile.capabilities || []).map((c: any) => <ToneChip key={c.id} tone="sky">{c.name || c.capability_name || c.capability_type || 'Capability'}</ToneChip>)}</div>{!dossier.company_profile.capabilities?.length && <p className="text-xs text-slate-400">No capabilities recorded.</p>}</div></div>
            </AdminSectionCard>
            <AdminSectionCard title="Banking profile (masked)" icon={<Wallet className="h-4 w-4" />} tone="slate" count={dossier.company_profile.bank_details?.length || 0}>
              <SimpleTable columns={['Bank', 'Account holder', 'Account', 'IFSC', 'Type', 'Primary', 'Status']} empty="No bank profile on file." rows={(dossier.company_profile.bank_details || []).map((b: any) => [<span key={b.id} className="font-bold">{b.bank_name}</span>, <span key={`${b.id}-holder`}>{b.account_holder_name || '—'}</span>, <span key={`${b.id}-account`} className="font-mono">{b.account_number_masked || '—'}</span>, <span key={`${b.id}-ifsc`}>{b.ifsc_code}</span>, <span key={`${b.id}-type`}>{b.account_type}</span>, <span key={`${b.id}-primary`}>{b.is_primary ? 'Yes' : 'No'}</span>, <StatusPill key={`${b.id}-status`} status={b.is_active ? 'active' : 'deactivated'} />])} />
            </AdminSectionCard>
          </div>
        </>}
        </div>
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
                  href={`/admin/users/view?id=${m.id}`}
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
                href={`/admin/organizations/view?id=${c.counterparty_id}`}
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
          <AdminSectionCard title="Recent products" icon={<Package className="h-4 w-4" />} tone="emerald" count={dossier.commerce.products}>
            <SimpleTable columns={['Product', 'SKU', 'Category', 'Price', 'MOQ', 'Status', 'Visibility', 'Updated']} empty="No products in the company catalog." rows={dossier.commerce.recent_products.map((p: any) => [<span key={p.id} className="font-bold">{p.name}</span>, <span key={`${p.id}-sku`}>{p.sku || '—'}</span>, <span key={`${p.id}-category`}>{p.category_id || '—'}</span>, <span key={`${p.id}-price`}>{p.base_price == null ? '—' : formatMoney(p.base_price, p.currency || 'INR')}</span>, <span key={`${p.id}-moq`}>{[p.moq, p.moq_unit].filter(Boolean).join(' ') || '—'}</span>, <StatusPill key={`${p.id}-status`} status={p.is_active ? p.status : 'deactivated'} />, <span key={`${p.id}-visibility`}>{p.visibility}</span>, <span key={`${p.id}-updated`}>{formatDateTime(p.updated_at)}</span>])} />
          </AdminSectionCard>
          <div className="grid gap-4 xl:grid-cols-2">
            <AdminSectionCard title="Recent inquiries" icon={<Mail className="h-4 w-4" />} tone="amber" count={dossier.commerce.inquiries}>
              <SimpleTable columns={['Subject', 'Product', 'Direction', 'Quantity', 'Status', 'Updated']} empty="No sourcing inquiries." rows={dossier.commerce.recent_inquiries.map((i: any) => [<span key={i.id} className="font-bold">{i.subject}</span>, <span key={`${i.id}-product`}>{i.product_name || '—'}</span>, <span key={`${i.id}-direction`}>{i.buyer_org_id === org.id ? 'Buyer' : 'Supplier'}</span>, <span key={`${i.id}-quantity`}>{[i.quantity, i.unit].filter(Boolean).join(' ') || '—'}</span>, <StatusPill key={`${i.id}-status`} status={i.status} />, <span key={`${i.id}-updated`}>{formatDateTime(i.updated_at)}</span>])} />
            </AdminSectionCard>
            <AdminSectionCard title="Recent purchase orders" icon={<Wallet className="h-4 w-4" />} tone="indigo" count={dossier.commerce.purchase_orders}>
              <SimpleTable columns={['PO number', 'Supplier', 'Amount', 'Status', 'Delivery', 'Updated']} empty="No purchase orders." rows={dossier.commerce.recent_purchase_orders.map((p: any) => [<span key={p.id} className="font-mono font-bold">{p.po_number}</span>, <span key={`${p.id}-supplier`}>{p.supplier_name || '—'}</span>, <span key={`${p.id}-amount`}>{formatMoney(p.total_amount, p.currency || 'INR')}</span>, <StatusPill key={`${p.id}-status`} status={p.status} />, <span key={`${p.id}-delivery`}>{formatDate(p.expected_delivery_date || p.delivery_date)}</span>, <span key={`${p.id}-updated`}>{formatDateTime(p.updated_at)}</span>])} />
            </AdminSectionCard>
          </div>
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
          {canOverrideSubscription(currentUser?.role) && (
            <AdminSectionCard title="Plan override" icon={<ShieldCheck className="h-4 w-4" />} tone="amber">
              <form onSubmit={submitOverride} className="grid gap-3 md:grid-cols-[150px_150px_140px_1fr_auto] md:items-end">
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Plan
                  <select
                    className="mt-1 w-full border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-900 outline-none focus:border-slate-400"
                    value={overridePlan}
                    onChange={(event) => setOverridePlan(event.target.value)}
                  >
                    <option value="free">Free</option>
                    <option value="premium">Premium</option>
                    <option value="enterprise">Enterprise</option>
                  </select>
                </label>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Status
                  <select
                    className="mt-1 w-full border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-900 outline-none focus:border-slate-400"
                    value={overrideStatus}
                    onChange={(event) => setOverrideStatus(event.target.value)}
                  >
                    <option value="active">Active</option>
                    <option value="trial">Trial</option>
                    <option value="past_due">Past due</option>
                    <option value="pending">Pending</option>
                    <option value="expired">Expired</option>
                    <option value="cancelled">Cancelled</option>
                  </select>
                </label>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Duration (days)
                  <input
                    type="number"
                    min={1}
                    max={3650}
                    className="mt-1 w-full border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-900 outline-none focus:border-slate-400"
                    value={overrideDays}
                    onChange={(event) => setOverrideDays(event.target.value)}
                  />
                </label>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Notes (audit trail)
                  <input
                    className="mt-1 w-full border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-900 outline-none focus:border-slate-400"
                    placeholder="Reason for the override…"
                    value={overrideNotes}
                    onChange={(event) => setOverrideNotes(event.target.value)}
                  />
                </label>
                <Button type="submit" size="sm" className="!rounded-none" isLoading={overrideBusy}>
                  Apply override
                </Button>
              </form>
              <p className="mt-2 text-[10px] text-slate-400">
                The billing window restarts today and plan features/limits are replaced. Every override is written to the audit trail.
              </p>
            </AdminSectionCard>
          )}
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
