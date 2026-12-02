'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Users,
  Users2,
  ShieldCheck,
  AlertTriangle,
  DollarSign,
  ClipboardList,
  RefreshCw,
  Plus,
  Edit,
  Delete,
  Search,
} from '@/components/icons/lucide-fallback';
import {
  apiGet,
  apiPost,
  apiPut,
  apiPatch,
  apiDelete,
  apiErrorMessage,
} from '@/lib/api';
import { Toaster, toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Modal } from '@/components/ui/modal';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { ModalContent, ModalHeader, ModalTrigger } from '@/components/ui/modal';

type PartnerTier = 'bronze' | 'silver' | 'gold' | 'platinum' | 'diamond';
type PartnerStatus = 'prospect' | 'active' | 'suspended' | 'terminated' | 'onboarding';
type PartnerClassification =
  | 'reseller'
  | 'distributor'
  | 'system_integrator'
  | 'referral_partner'
  | 'consultant'
  | 'affiliate'
  | 'oem';

interface ChannelPartner {
  id: string;
  partnerCode: string;
  name: string;
  legalName?: string;
  classification: PartnerClassification;
  tier: PartnerTier;
  status: PartnerStatus;
  contactName?: string;
  contactEmail?: string;
  contactPhone?: string;
  city?: string;
  state?: string;
  countryCode?: string;
  description?: string;
  lifetimeRevenue: number;
  lifetimeCommission: number;
  commissionRate: number;
  createdAt: string;
}

interface PartnerStats {
  totalPartners: number;
  activePartners: number;
  byTier: Record<string, number>;
  byStatus: Record<string, number>;
  totalLifetimeRevenue: number;
  totalLifetimeCommission: number;
  openDeals: number;
  pendingCommissions: number;
}

const TIER_LABELS: Record<PartnerTier, string> = {
  bronze: 'Bronze',
  silver: 'Silver',
  gold: 'Gold',
  platinum: 'Platinum',
  diamond: 'Diamond',
};

const TIER_BADGE: Record<PartnerTier, string> = {
  bronze: 'secondary',
  silver: 'outline',
  gold: 'warning',
  platinum: 'primary',
  diamond: 'destructive',
};

const STATUS_LABELS: Record<PartnerStatus, string> = {
  prospect: 'Prospect',
  active: 'Active',
  suspended: 'Suspended',
  terminated: 'Terminated',
  onboarding: 'Onboarding',
};

const STATUS_BADGE: Record<PartnerStatus, string> = {
  prospect: 'outline',
  active: 'success',
  suspended: 'warning',
  terminated: 'destructive',
  onboarding: 'secondary',
};

const CLASSIFICATION_LABELS: Record<PartnerClassification, string> = {
  reseller: 'Reseller',
  distributor: 'Distributor',
  system_integrator: 'System Integrator',
  referral_partner: 'Referral Partner',
  consultant: 'Consultant',
  affiliate: 'Affiliate',
  oem: 'OEM',
};

const CURRENCY_FORMATTER = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  minimumFractionDigits: 2,
});

export default function ChannelPartnerPage() {
  const [loading, setLoading] = useState(true);
  const [partners, setPartners] = useState<ChannelPartner[]>([]);
  const [stats, setStats] = useState<PartnerStats | null>(null);
  const [search, setSearch] = useState('');
  const [tierFilter, setTierFilter] = useState<PartnerTier | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<PartnerStatus | 'all'>('all');
  const [classificationFilter, setClassificationFilter] = useState<
    PartnerClassification | 'all'
  >('all');

  const [openModal, setOpenModal] = useState(false);
  const [modalMode, setModalMode] = useState<'create' | 'edit'>('create');
  const [editingPartner, setEditingPartner] = useState<ChannelPartner | null>(null);
  const [busy, setBusy] = useState(false);

  const [form, setForm] = useState({
    partnerCode: '',
    name: '',
    legalName: '',
    classification: 'reseller' as PartnerClassification,
    tier: 'bronze' as PartnerTier,
    status: 'prospect' as PartnerStatus,
    contactName: '',
    contactEmail: '',
    contactPhone: '',
    address: '',
    city: '',
    state: '',
    postalCode: '',
    countryCode: '',
    taxId: '',
    websiteUrl: '',
    description: '',
    commissionRate: '',
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [partnersRes, statsRes] = await Promise.all([
        apiGet<ChannelPartner[]>('/private/channel-partner/partners'),
        apiGet<PartnerStats>('/private/channel-partner/partners/stats'),
      ]);
      setPartners(Array.isArray(partnersRes) ? partnersRes : []);
      setStats(statsRes || null);
    } catch (caught) {
      toast.error(apiErrorMessage(caught, 'Failed to load channel partners.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    return partners.filter((p) => {
      const s = search.toLowerCase();
      const matchesSearch =
        p.name.toLowerCase().includes(s) ||
        p.partnerCode.toLowerCase().includes(s) ||
        (p.contactName?.toLowerCase().includes(s) ?? false) ||
        (p.contactEmail?.toLowerCase().includes(s) ?? false);
      const matchesTier = tierFilter === 'all' || p.tier === tierFilter;
      const matchesStatus = statusFilter === 'all' || p.status === statusFilter;
      const matchesClassification =
        classificationFilter === 'all' ||
        p.classification === classificationFilter;
      return matchesSearch && matchesTier && matchesStatus && matchesClassification;
    });
  }, [partners, search, tierFilter, statusFilter, classificationFilter]);

  const createPartner = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    try {
      const created = await apiPost<ChannelPartner>(
        '/private/channel-partner/partners',
        {
          ...form,
          commissionRate: form.commissionRate ? Number(form.commissionRate) : 0,
        },
      );
      toast.success(`Partner ${created.name} registered`);
      setOpenModal(false);
      setForm({
        partnerCode: '',
        name: '',
        legalName: '',
        classification: 'reseller',
        tier: 'bronze',
        status: 'prospect',
        contactName: '',
        contactEmail: '',
        contactPhone: '',
        address: '',
        city: '',
        state: '',
        postalCode: '',
        countryCode: '',
        taxId: '',
        websiteUrl: '',
        description: '',
        commissionRate: '',
      });
      await load();
    } catch (error: unknown) {
      toast.error(apiErrorMessage(error, 'Failed to register channel partner.'));
    } finally {
      setBusy(false);
    }
  };

  const updatePartnerStatus = async (
    id: string,
    status: PartnerStatus,
  ) => {
    setBusy(true);
    try {
      await apiPut<ChannelPartner>(`/private/channel-partner/partners/${id}`, {
        status,
      });
      toast.success(`Partner status updated to ${STATUS_LABELS[status]}`);
      await load();
    } catch (error: unknown) {
      toast.error(apiErrorMessage(error, 'Failed to update partner status.'));
    } finally {
      setBusy(false);
    }
  };

  const deletePartner = async (id: string, name: string) => {
    if (!window.confirm(`Delete partner "${name}"? This cannot be undone.`)) return;
    setBusy(true);
    try {
      await apiDelete(`/private/channel-partner/partners/${id}`);
      toast.success(`Partner "${name}" deleted`);
      await load();
    } catch (error: unknown) {
      toast.error(apiErrorMessage(error, 'Failed to delete partner.'));
    } finally {
      setBusy(false);
    }
  };

  const resetForm = () => {
    setForm({
      partnerCode: '',
      name: '',
      legalName: '',
      classification: 'reseller',
      tier: 'bronze',
      status: 'prospect',
      contactName: '',
      contactEmail: '',
      contactPhone: '',
      address: '',
      city: '',
      state: '',
      postalCode: '',
      countryCode: '',
      taxId: '',
      websiteUrl: '',
      description: '',
      commissionRate: '',
    });
    setEditingPartner(null);
    setModalMode('create');
  };

  if (loading) {
    return (
      <div className="p-6 space-y-6">
        <Toaster position="top-right" />
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="text-2xl font-bold text-text">Channel Partners</h2>
            <p className="mt-1 text-sm text-text-muted">
              Manage resellers, distributors, system integrators and referral partners.
            </p>
          </div>
          <div className="flex gap-2">
            <Button disabled leftIcon={<RefreshCw className="h-4 w-4" />}>
              Loading…
            </Button>
          </div>
        </div>
        <Skeleton className="h-96 w-full rounded-lg" />
      </div>
    );
  }

  return (
    <div className="space-y-6 p-6">
      <Toaster position="top-right" />

      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="text-2xl font-bold text-text">Channel Partners</h2>
          <p className="mt-1 text-sm text-text-muted">
            Manage resellers, distributors, system integrators and referral partners.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            onClick={() => { resetForm(); setOpenModal(true); }}
            leftIcon={<Plus className="h-4 w-4" />}
            disabled={busy}
          >
            Register Partner
          </Button>
          <Button
            variant="outline"
            onClick={() => void load()}
            leftIcon={<RefreshCw className="h-4 w-4" />}
            disabled={busy}
          >
            Refresh
          </Button>
        </div>
      </div>

      {stats && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-sm font-normal text-text-muted">Total Partners</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-text">{stats.totalPartners}</div>
              <div className="text-xs text-text-muted">
                {stats.activePartners} active
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="text-sm font-normal text-text-muted">Lifetime Revenue</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-text">
                {CURRENCY_FORMATTER.format(stats.totalLifetimeRevenue)}
              </div>
              <div className="text-xs text-text-muted">
                {stats.totalLifetimeCommission ? CURRENCY_FORMATTER.format(stats.totalLifetimeCommission) : '$0.00'}
                commission
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="text-sm font-normal text-text-muted">Open Deals</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-text">{stats.openDeals}</div>
              <div className="text-xs text-text-muted">
                {stats.pendingCommissions ? CURRENCY_FORMATTER.format(stats.pendingCommissions) : '$0.00'}
                pending commission
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      <div className="flex flex-col lg:flex-row gap-4">
        <div className="lg:w-1/3 space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-sm font-bold text-text">Filters</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <label className="text-xs font-semibold text-text-muted uppercase">Search</label>
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Partner name, code, email…"
                />
              </div>
              <div className="space-y-2">
                <label className="text-xs font-semibold text-text-muted uppercase">Tier</label>
                <Select
                  value={tierFilter}
                  onValueChange={(value) => setTierFilter(value as PartnerTier | 'all')}
                >
                  <Select.Trigger>
                    <Select.Value placeholder="All tiers" />
                  </Select.Trigger>
                  <Select.Content>
                    <Select.Item key="all" value="all">All tiers</Select.Item>
                    {(['bronze', 'silver', 'gold', 'platinum', 'diamond'] as const).map((t) => (
                      <Select.Item key={t} value={t}>
                        {TIER_LABELS[t]}
                      </Select.Item>
                    ))}
                  </Select.Content>
                </Select>
              </div>
              <div className="space-y-2">
                <label className="text-xs font-semibold text-text-muted uppercase">Status</label>
                <Select
                  value={statusFilter}
                  onValueChange={(value) => setStatusFilter(value as PartnerStatus | 'all')}
                >
                  <Select.Trigger>
                    <Select.Value placeholder="All statuses" />
                  </Select.Trigger>
                  <Select.Content>
                    <Select.Item key="all" value="all">All statuses</Select.Item>
                    {([
                      'prospect',
                      'active',
                      'suspended',
                      'terminated',
                      'onboarding',
                    ] as const).map((s) => (
                      <Select.Item key={s} value={s}>
                        {STATUS_LABELS[s]}
                      </Select.Item>
                    ))}
                  </Select.Content>
                </Select>
              </div>
              <div className="space-y-2">
                <label className="text-xs font-semibold text-text-muted uppercase">Classification</label>
                <Select
                  value={classificationFilter}
                  onValueChange={(value) =>
                    setClassificationFilter(value as PartnerClassification | 'all')
                  }
                >
                  <Select.Trigger>
                    <Select.Value placeholder="All classifications" />
                  </Select.Trigger>
                  <Select.Content>
                    <Select.Item key="all" value="all">All classifications</Select.Item>
                    {([
                      'reseller',
                      'distributor',
                      'system_integrator',
                      'referral_partner',
                      'consultant',
                      'affiliate',
                      'oem',
                    ] as const).map((c) => (
                      <Select.Item key={c} value={c}>
                        {CLASSIFICATION_LABELS[c]}
                      </Select.Item>
                    ))}
                  </Select.Content>
                </Select>
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="flex-1">
          <div className="rounded-lg border border-slate-200 bg-white">
            <CardContent className="px-6 py-4">
              <div className="flex flex-wrap items-center gap-2 mb-4">
                <Search className="h-4 w-4 text-text-muted" />
                <span className="text-sm text-text-muted">
                  {filtered.length} partner{filtered.length !== 1 ? 's' : ''} found
                </span>
              </div>
              {filtered.length === 0 ? (
                <EmptyState
                  title="No partners found"
                  description={
                    search || tierFilter !== 'all' || statusFilter !== 'all' ||
                    classificationFilter !== 'all'
                      ? 'Try adjusting your filters.'
                      : "No channel partners registered yet. Register your first partner to get started."
                  }
                  action={
                    <Button onClick={() => { resetForm(); setOpenModal(true); }}>
                      Register Partner
                    </Button>
                  }
                />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-100">
                        <th className="pb-3 font-semibold text-text-muted">Partner Code</th>
                        <th className="pb-3 font-semibold text-text-muted">Name</th>
                        <th className="pb-3 font-semibold text-text-muted">Classification</th>
                        <th className="pb-3 font-semibold text-text-muted">Tier</th>
                        <th className="pb-3 font-semibold text-text-muted">Status</th>
                        <th className="pb-3 font-semibold text-text-muted">Contact</th>
                        <th className="pb-3 font-semibold text-text-muted">Revenue</th>
                        <th className="pb-3 font-semibold text-text-muted text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filtered.map((p) => (
                        <tr key={p.id} className="border-b border-slate-100 hover:bg-slate-50/50">
                          <td className="py-3 font-mono text-xs text-text">{p.partnerCode}</td>
                          <td className="py-3 font-medium text-text">{p.name}</td>
                          <td className="py-3 text-xs text-text-muted">
                            {CLASSIFICATION_LABELS[p.classification]}
                          </td>
                          <td className="py-3">
                            <Badge variant={TIER_BADGE[p.tier]}>
                              {TIER_LABELS[p.tier]}
                            </Badge>
                          </td>
                          <td className="py-3">
                            <Badge variant={STATUS_BADGE[p.status]}>
                              {STATUS_LABELS[p.status]}
                            </Badge>
                          </td>
                          <td className="py-3 text-sm text-text-muted">
                            {p.contactName || '—'}
                            <br />
                            {p.contactEmail || '—'}
                          </td>
                          <td className="py-3 text-sm text-text">
                            {CURRENCY_FORMATTER.format(p.lifetimeRevenue)}
                          </td>
                          <td className="py-3 text-right">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => updatePartnerStatus(
                                p.id,
                                p.status === 'active' ? 'suspended' : 'active',
                              )}
                              disabled={busy}
                            >
                              {p.status === 'active' ? 'Suspend' : 'Activate'}
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                setEditingPartner(p);
                                setModalMode('edit');
                                setForm({
                                  partnerCode: p.partnerCode,
                                  name: p.name,
                                  legalName: p.legalName || '',
                                  classification: p.classification,
                                  tier: p.tier,
                                  status: p.status,
                                  contactName: p.contactName || '',
                                  contactEmail: p.contactEmail || '',
                                  contactPhone: p.contactPhone || '',
                                  address: '',
                                  city: p.city || '',
                                  state: p.state || '',
                                  postalCode: '',
                                  countryCode: p.countryCode || '',
                                  taxId: '',
                                  websiteUrl: '',
                                  description: p.description || '',
                                  commissionRate: String(p.commissionRate),
                                });
                                setOpenModal(true);
                              }}
                            >
                              <Edit className="h-3 w-3" />
                            </Button>
                            <Button
                              size="sm"
                              variant="destructive"
                              onClick={() => deletePartner(p.id, p.name)}
                              disabled={busy}
                            >
                              <Delete className="h-3 w-3" />
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </div>
        </div>
      </div>

      <Modal open={openModal} onOpenChange={setOpenModal} size="lg">
        <ModalTrigger asChild>
          <Button disabled={busy} onClick={() => { resetForm(); setOpenModal(true); }}>
            {modalMode === 'create' ? 'Register Partner' : 'Edit Partner'}
          </Button>
        </ModalTrigger>

        <ModalContent>
          <ModalHeader>
            {modalMode === 'create' ? 'Register Channel Partner' : 'Edit Channel Partner'}
          </ModalHeader>
          <form onSubmit={createPartner} className="space-y-4 p-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-xs font-semibold text-text-muted uppercase">Partner Code *</label>
                <Input
                  required
                  value={form.partnerCode}
                  onChange={(e) => setForm({ ...form, partnerCode: e.target.value })}
                  placeholder="e.g. PARTNER-001"
                  disabled={busy}
                />
              </div>
              <div className="space-y-2">
                <label className="text-xs font-semibold text-text-muted uppercase">Partner Name *</label>
                <Input
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="e.g. Acme Distribution"
                  disabled={busy}
                />
              </div>
              <div className="space-y-2">
                <label className="text-xs font-semibold text-text-muted uppercase">Legal Name</label>
                <Input
                  value={form.legalName}
                  onChange={(e) => setForm({ ...form, legalName: e.target.value })}
                  placeholder="e.g. Acme Distribution Ltd."
                  disabled={busy}
                />
              </div>
              <div className="space-y-2">
                <label className="text-xs font-semibold text-text-muted uppercase">Classification *</label>
                <Select
                  required
                  value={form.classification}
                  onValueChange={(value) =>
                    setForm({ ...form, classification: value as PartnerClassification })
                  }
                  disabled={busy}
                >
                  <Select.Trigger>
                    <Select.Value placeholder="Select classification" />
                  </Select.Trigger>
                  <Select.Content>
                    {([
                      'reseller',
                      'distributor',
                      'system_integrator',
                      'referral_partner',
                      'consultant',
                      'affiliate',
                      'oem',
                    ] as const).map((c) => (
                      <Select.Item key={c} value={c}>
                        {CLASSIFICATION_LABELS[c]}
                      </Select.Item>
                    ))}
                  </Select.Content>
                </Select>
              </div>
              <div className="space-y-2">
                <label className="text-xs font-semibold text-text-muted uppercase">Tier *</label>
                <Select
                  required
                  value={form.tier}
                  onValueChange={(value) => setForm({ ...form, tier: value as PartnerTier })}
                  disabled={busy}
                >
                  <Select.Trigger>
                    <Select.Value placeholder="Select tier" />
                  </Select.Trigger>
                  <Select.Content>
                    {(['bronze', 'silver', 'gold', 'platinum', 'diamond'] as const).map((t) => (
                      <Select.Item key={t} value={t}>{TIER_LABELS[t]}</Select.Item>
                    ))}
                  </Select.Content>
                </Select>
              </div>
              <div className="space-y-2">
                <label className="text-xs font-semibold text-text-muted uppercase">Status *</label>
                <Select
                  required
                  value={form.status}
                  onValueChange={(value) => setForm({ ...form, status: value as PartnerStatus })}
                  disabled={busy}
                >
                  <Select.Trigger>
                    <Select.Value placeholder="Select status" />
                  </Select.Trigger>
                  <Select.Content>
                    {([
                      'prospect',
                      'active',
                      'suspended',
                      'terminated',
                      'onboarding',
                    ] as const).map((s) => (
                      <Select.Item key={s} value={s}>{STATUS_LABELS[s]}</Select.Item>
                    ))}
                  </Select.Content>
                </Select>
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-semibold text-text-muted uppercase">Contact Information</label>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="space-y-2">
                  <label className="text-xs font-semibold text-text-muted uppercase">Contact Name</label>
                  <Input
                    value={form.contactName}
                    onChange={(e) => setForm({ ...form, contactName: e.target.value })}
                    disabled={busy}
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-xs font-semibold text-text-muted uppercase">Contact Email</label>
                  <Input
                    type="email"
                    value={form.contactEmail}
                    onChange={(e) => setForm({ ...form, contactEmail: e.target.value })}
                    disabled={busy}
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-xs font-semibold text-text-muted uppercase">Contact Phone</label>
                  <Input
                    value={form.contactPhone}
                    onChange={(e) => setForm({ ...form, contactPhone: e.target.value })}
                    disabled={busy}
                  />
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-semibold text-text-muted uppercase">Commission Rate (%)</label>
              <Input
                type="number"
                step="0.01"
                value={form.commissionRate}
                onChange={(e) => setForm({ ...form, commissionRate: e.target.value })}
                placeholder="e.g. 5.00"
                disabled={busy}
              />
              <p className="text-[10px] text-text-muted">
                Commission rate applied to deal registrations.
              </p>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-semibold text-text-muted uppercase">Description</label>
              <Textarea
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                rows={3}
                placeholder="Partner description, notes, special terms…"
                disabled={busy}
              />
            </div>

            <div className="flex justify-end gap-2 pt-4">
              <Button
                type="button"
                variant="outline"
                onClick={() => setOpenModal(false)}
                disabled={busy}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={busy}>
                {busy ? 'Saving…' : 'Save Partner'}
              </Button>
            </div>
          </form>
        </ModalContent>
      </Modal>
    </div>
  );
}
