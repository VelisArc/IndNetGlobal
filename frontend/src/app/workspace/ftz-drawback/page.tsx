'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  RefreshCw,
  Landmark,
  Package,
  Receipt,
  Percent,
  Plus,
  Loader2,
  AlertTriangle,
  TrendingUp,
  ArrowRightLeft,
} from '@/components/icons/lucide-fallback';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { Toaster, toast } from 'sonner';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Modal, ModalHeader, ModalTitle, ModalContent, ModalFooter } from '@/components/ui/modal';
import { apiErrorMessage } from '@/lib/api';
import {
  ftzDrawbackApi,
  type FtzSummary,
  type FtzSite,
  type FtzAdmission,
  type FtzInventory,
  type DrawbackClaim,
  type DrawbackLine,
  type DrawbackRate,
} from '@/lib/ftz-drawback';

const SITE_STATUSES = ['active', 'suspended', 'closed'];
const INVENTORY_STATUSES = [
  'privileged_foreign',
  'nonprivileged_foreign',
  'domestic',
  'zone_restricted',
];
const ADMISSION_STATUSES = ['admitted', 'in_zone', 'removed', 'exported', 'scrapped'];
const RELEASE_STATUSES = ['removed', 'exported', 'scrapped'];
const CLAIM_TYPES = [
  'direct_identification',
  'substitution',
  'manufacturing',
  'rejected_merchandise',
  'unused_merchandise',
];
const CLAIM_STATUSES = [
  'draft',
  'filed',
  'under_review',
  'approved',
  'paid',
  'denied',
  'liquidated',
];
const RATE_SOURCES = ['column 1 general', 'column 1 special'];

type Tab = 'board' | 'sites' | 'admissions' | 'inventory' | 'claims' | 'rates';

const TABS: Array<{ key: Tab; label: string }> = [
  { key: 'board', label: 'Board' },
  { key: 'sites', label: 'Zone Sites' },
  { key: 'admissions', label: 'Admissions' },
  { key: 'inventory', label: 'In-Zone Inventory' },
  { key: 'claims', label: 'Drawback Claims' },
  { key: 'rates', label: 'Duty Rates' },
];

function fmtDate(value?: string | null): string {
  if (!value) return '—';
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? String(value) : d.toLocaleDateString();
}

function fmtMoney(value?: number | null, currency = 'USD'): string {
  const amount = Number(value) || 0;
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: currency || 'USD',
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${amount.toFixed(2)} ${currency}`;
  }
}

function statusVariant(status: string): 'default' | 'secondary' | 'destructive' | 'outline' {
  if (['active', 'approved', 'paid', 'admitted', 'in_zone', 'exported'].includes(status)) return 'default';
  if (['suspended', 'under_review', 'filed', 'liquidated'].includes(status)) return 'secondary';
  if (['closed', 'denied', 'scrapped', 'removed'].includes(status)) return 'destructive';
  return 'outline';
}

export default function FtzDrawbackPage() {
  const [tab, setTab] = useState<Tab>('board');
  const [loading, setLoading] = useState(true);
  const [summary, setSummary] = useState<FtzSummary | null>(null);
  const [sites, setSites] = useState<FtzSite[]>([]);
  const [admissions, setAdmissions] = useState<FtzAdmission[]>([]);
  const [inventory, setInventory] = useState<FtzInventory[]>([]);
  const [claims, setClaims] = useState<DrawbackClaim[]>([]);
  const [rates, setRates] = useState<DrawbackRate[]>([]);
  const [claimLines, setClaimLines] = useState<DrawbackLine[]>([]);
  const [selectedClaim, setSelectedClaim] = useState<DrawbackClaim | null>(null);
  const [selectedAdmission, setSelectedAdmission] = useState<FtzAdmission | null>(null);

  const [busy, setBusy] = useState<string | null>(null);
  const [siteOpen, setSiteOpen] = useState(false);
  const [admissionOpen, setAdmissionOpen] = useState(false);
  const [claimOpen, setClaimOpen] = useState(false);
  const [lineOpen, setLineOpen] = useState(false);
  const [rateOpen, setRateOpen] = useState(false);
  const [releaseOpen, setReleaseOpen] = useState(false);

  const [siteForm, setSiteForm] = useState<any>({
    zone_number: '',
    site_code: '',
    site_name: '',
    address: '',
    activated_date: '',
    bonded_warehouse: false,
    annual_throughput: 0,
    currency: 'USD',
  });
  const [admissionForm, setAdmissionForm] = useState<any>({
    site_id: '',
    entry_number: '',
    entry_date: '',
    hts_code: '',
    hts_description: '',
    quantity: 0,
    unit_value: 0,
    duty_rate_pct: 0,
    inventory_status: 'nonprivileged_foreign',
  });
  const [claimForm, setClaimForm] = useState<any>({
    claim_type: 'direct_identification',
    statute_ref: '19 USC 1313',
    claim_period_start: '',
    claim_period_end: '',
    import_date: '',
    broker_fee_pct: 0,
    liquidation_reserve_pct: 0,
    notes: '',
  });
  const [lineForm, setLineForm] = useState<any>({
    entry_number: '',
    export_date: '',
    hts_code: '',
    hts_description: '',
    exported_quantity: 0,
    export_value: 0,
  });
  const [rateForm, setRateForm] = useState<any>({
    hts_code: '',
    hts_description: '',
    rate_pct: 0,
    effective_from: '',
    source: 'column 1 general',
  });
  const [releaseForm, setReleaseForm] = useState<any>({
    status: 'removed',
    removed_quantity: 0,
    removal_duty_rate_pct: 0,
    movement_date: '',
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [s, si, ad, inv, cl, rt] = await Promise.all([
        ftzDrawbackApi.summary().catch(() => null),
        ftzDrawbackApi.listSites(),
        ftzDrawbackApi.listAdmissions(),
        ftzDrawbackApi.listInventory(),
        ftzDrawbackApi.listClaims(),
        ftzDrawbackApi.listRates(),
      ]);
      setSummary(s);
      setSites(si ?? []);
      setAdmissions(ad ?? []);
      setInventory(inv ?? []);
      setClaims(cl ?? []);
      setRates(rt ?? []);
    } catch (err: any) {
      toast.error(apiErrorMessage(err, 'Failed to load FTZ & drawback data'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const run = useCallback(
    async (key: string, action: () => Promise<any>, successMessage: string) => {
      setBusy(key);
      try {
        await action();
        await load();
        toast.success(successMessage);
      } catch (err: any) {
        toast.error(apiErrorMessage(err, 'Action failed'));
      } finally {
        setBusy(null);
      }
    },
    [load],
  );

  /** The claim detail endpoint returns the claim plus its export lines. */
  const openClaimLines = useCallback(async (claim: DrawbackClaim) => {
    setSelectedClaim(claim);
    setLineOpen(true);
    setBusy('lines');
    try {
      const detail = await ftzDrawbackApi.getClaim(claim.id);
      setClaimLines(detail?.lines ?? []);
    } catch (err: any) {
      toast.error(apiErrorMessage(err, 'Failed to load claim lines'));
      setClaimLines([]);
    } finally {
      setBusy(null);
    }
  }, []);

  const handleCreateSite = () =>
    run('site', () => ftzDrawbackApi.createSite(siteForm), 'Zone site created').finally(() =>
      setSiteOpen(false),
    );

  const handleCreateAdmission = () =>
    run('admission', () => ftzDrawbackApi.admit(admissionForm), 'Merchandise admitted').finally(() =>
      setAdmissionOpen(false),
    );

  const handleCreateClaim = () =>
    run('claim', () => ftzDrawbackApi.createClaim(claimForm), 'Drawback claim created').finally(() =>
      setClaimOpen(false),
    );

  const handleCreateLine = () => {
    if (!selectedClaim) return;
    return run(
      'line',
      () => ftzDrawbackApi.createClaimLine(selectedClaim.id, lineForm),
      'Export line added',
    ).finally(() => {
      setLineOpen(false);
      if (selectedClaim) openClaimLines(selectedClaim);
    });
  };

  const handleCreateRate = () =>
    run('rate', () => ftzDrawbackApi.createRate(rateForm), 'Duty rate recorded').finally(() =>
      setRateOpen(false),
    );

  const handleRelease = () => {
    if (!selectedAdmission) return;
    return run(
      'release',
      () => ftzDrawbackApi.moveAdmission(selectedAdmission.id, releaseForm),
      'Merchandise released from the zone',
    ).finally(() => setReleaseOpen(false));
  };

  const handleClaimStatus = (claim: DrawbackClaim, status: string, extra?: Record<string, any>) =>
    run(`claim-${claim.id}`, () => ftzDrawbackApi.setClaimStatus(claim.id, { status, ...extra }), `Claim ${status}`);

  const handleSiteStatus = (site: FtzSite, status: string) =>
    run(`site-${site.id}`, () => ftzDrawbackApi.setSiteStatus(site.id, { status }), `Site ${status}`);

  const totalDeferred = inventory.reduce((sum, row) => sum + (Number(row.duty_deferred) || 0), 0);
  const totalRelief = inventory.reduce((sum, row) => sum + (Number(row.duty_relief_removal) || 0), 0);
  const claimedTotal = claims.reduce((sum, row) => sum + (Number(row.claimed_amount) || 0), 0);
  const pendingClaims = claims.filter(
    (row) => row.status === 'filed' || row.status === 'under_review',
  ).length;
  const lateClaims = claims.filter((row) => row.late_filing).length;
  const inZoneValue = inventory.reduce((sum, row) => sum + (Number(row.in_zone_value) || 0), 0);

  if (loading) {
    return (
      <div className="p-6 space-y-4">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6">
      <Toaster />
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <Landmark className="h-6 w-6" /> FTZ & Duty Drawback
          </h1>
          <p className="text-sm text-muted-foreground">
            Foreign-trade zone sites, customs admissions and releases, in-zone inventory and CBP duty-drawback recovery.
          </p>
        </div>
        <Button variant="outline" onClick={load}>
          <RefreshCw className="h-4 w-4 mr-2" /> Refresh
        </Button>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card>
          <CardContent className="p-4">
            <div className="text-xs text-muted-foreground">In-zone value</div>
            <div className="text-2xl font-bold">{fmtMoney(inZoneValue)}</div>
            <div className="text-xs text-muted-foreground">{inventory.length} HTS lines</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-xs text-muted-foreground">Duty deferred</div>
            <div className="text-2xl font-bold">{fmtMoney(totalDeferred)}</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-xs text-muted-foreground">Duty relieved on removal</div>
            <div className="text-2xl font-bold text-green-700">{fmtMoney(totalRelief)}</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-xs text-muted-foreground">Claims in flight</div>
            <div className="text-2xl font-bold">{pendingClaims}</div>
            <div className="text-xs text-muted-foreground">{fmtMoney(claimedTotal)} claimed</div>
          </CardContent>
        </Card>
      </div>

      {lateClaims > 0 && (
        <Card className="border-destructive/50">
          <CardContent className="p-4 flex items-center gap-3">
            <AlertTriangle className="h-5 w-5 text-destructive" />
            <div className="text-sm">
              <span className="font-medium">{lateClaims}</span> drawback claims are past the statutory filing deadline.
            </div>
          </CardContent>
        </Card>
      )}

      <div className="flex gap-2 flex-wrap">
        {TABS.map((item) => (
          <Button
            key={item.key}
            variant={tab === item.key ? 'default' : 'outline'}
            size="sm"
            onClick={() => setTab(item.key)}
          >
            {item.label}
          </Button>
        ))}
      </div>

      {tab === 'sites' && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <Landmark className="h-4 w-4" /> Zone Sites
            </CardTitle>
            <Button size="sm" onClick={() => setSiteOpen(true)}>
              <Plus className="h-4 w-4 mr-1" /> New Site
            </Button>
          </CardHeader>
          <CardContent>
            {sites.length === 0 ? (
              <EmptyState title="No zone sites" description="Register an activated FTZ site to start tracking admissions." />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Zone</TableHead>
                    <TableHead>Site code</TableHead>
                    <TableHead>Name</TableHead>
                    <TableHead>Bonded</TableHead>
                    <TableHead>Annual throughput</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {sites.map((site) => (
                    <TableRow key={site.id}>
                      <TableCell className="font-medium">{site.zone_number}</TableCell>
                      <TableCell>{site.site_code}</TableCell>
                      <TableCell>{site.site_name}</TableCell>
                      <TableCell>{site.bonded_warehouse ? 'Yes' : 'No'}</TableCell>
                      <TableCell>{fmtMoney(site.annual_throughput, site.currency)}</TableCell>
                      <TableCell>
                        <Badge variant={statusVariant(site.status)}>{site.status}</Badge>
                      </TableCell>
                      <TableCell>
                        <select
                          className="border rounded p-1 text-xs"
                          value={site.status}
                          disabled={busy === `site-${site.id}`}
                          onChange={(e) => handleSiteStatus(site, e.target.value)}
                        >
                          {SITE_STATUSES.map((s) => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          ))}
                        </select>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      )}

      {tab === 'admissions' && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <Package className="h-4 w-4" /> Admissions & Releases
            </CardTitle>
            <Button size="sm" onClick={() => setAdmissionOpen(true)}>
              <Plus className="h-4 w-4 mr-1" /> Record Entry
            </Button>
          </CardHeader>
          <CardContent>
            {admissions.length === 0 ? (
              <EmptyState title="No admissions" description="Record merchandise entering the zone to defer duty." />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Number</TableHead>
                    <TableHead>Entry</TableHead>
                    <TableHead>HTS</TableHead>
                    <TableHead>Quantity</TableHead>
                    <TableHead>Value</TableHead>
                    <TableHead>Duty deferred</TableHead>
                    <TableHead>Duty saved</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {admissions.map((row) => (
                    <TableRow key={row.id}>
                      <TableCell className="font-medium">{row.admission_number}</TableCell>
                      <TableCell>
                        {row.entry_number || '—'}
                        <div className="text-xs text-muted-foreground">{fmtDate(row.entry_date)}</div>
                      </TableCell>
                      <TableCell>
                        {row.hts_code}
                        <div className="text-xs text-muted-foreground">{row.inventory_status}</div>
                      </TableCell>
                      <TableCell>
                        {row.removed_quantity} / {row.quantity}
                      </TableCell>
                      <TableCell>{fmtMoney(row.entered_value)}</TableCell>
                      <TableCell>{fmtMoney(row.duty_deferred)}</TableCell>
                      <TableCell className="text-green-700">{fmtMoney(row.duty_saved)}</TableCell>
                      <TableCell>
                        <Badge variant={statusVariant(row.status)}>{row.status}</Badge>
                      </TableCell>
                      <TableCell>
                        {row.status === 'admitted' || row.status === 'in_zone' ? (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setSelectedAdmission(row);
                              setReleaseForm({
                                status: 'removed',
                                removed_quantity: Number(row.quantity) - Number(row.removed_quantity),
                                removal_duty_rate_pct: row.duty_rate_pct,
                                movement_date: '',
                              });
                              setReleaseOpen(true);
                            }}
                          >
                            <ArrowRightLeft className="h-3 w-3 mr-1" /> Release
                          </Button>
                        ) : (
                          '—'
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      )}

      {tab === 'inventory' && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Package className="h-4 w-4" /> In-Zone Inventory
            </CardTitle>
          </CardHeader>
          <CardContent>
            {inventory.length === 0 ? (
              <EmptyState title="No in-zone inventory" description="Inventory balances appear after merchandise is admitted." />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>HTS</TableHead>
                    <TableHead>In-zone qty</TableHead>
                    <TableHead>In-zone value</TableHead>
                    <TableHead>Weighted avg cost</TableHead>
                    <TableHead>Duty deferred</TableHead>
                    <TableHead>Duty relief</TableHead>
                    <TableHead>Duty-free exit savings</TableHead>
                    <TableHead>Last admission</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {inventory.map((row) => (
                    <TableRow key={row.id}>
                      <TableCell className="font-medium">{row.hts_code}</TableCell>
                      <TableCell>{row.in_zone_quantity}</TableCell>
                      <TableCell>{fmtMoney(row.in_zone_value, row.currency)}</TableCell>
                      <TableCell>{fmtMoney(row.weighted_average_cost, row.currency)}</TableCell>
                      <TableCell>{fmtMoney(row.duty_deferred, row.currency)}</TableCell>
                      <TableCell className="text-green-700">
                        {fmtMoney(row.duty_relief_removal, row.currency)}
                      </TableCell>
                      <TableCell className="text-green-700">
                        {fmtMoney(row.duty_free_exit_savings, row.currency)}
                      </TableCell>
                      <TableCell>{fmtDate(row.last_admission_date)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      )}

      {tab === 'claims' && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <Receipt className="h-4 w-4" /> Drawback Claims
            </CardTitle>
            <Button size="sm" onClick={() => setClaimOpen(true)}>
              <Plus className="h-4 w-4 mr-1" /> New Claim
            </Button>
          </CardHeader>
          <CardContent>
            {claims.length === 0 ? (
              <EmptyState title="No drawback claims" description="Create a claim to recover duty paid on exported merchandise." />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Claim</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Period</TableHead>
                    <TableHead>Claimed</TableHead>
                    <TableHead>Net recovery</TableHead>
                    <TableHead>Deadline</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {claims.map((claim) => (
                    <TableRow key={claim.id}>
                      <TableCell className="font-medium">{claim.claim_number}</TableCell>
                      <TableCell className="text-xs">{claim.claim_type}</TableCell>
                      <TableCell>
                        {fmtDate(claim.claim_period_start)} → {fmtDate(claim.claim_period_end)}
                      </TableCell>
                      <TableCell>{fmtMoney(claim.claimed_amount)}</TableCell>
                      <TableCell>{fmtMoney(claim.net_recovery)}</TableCell>
                      <TableCell>
                        {fmtDate(claim.filing_deadline)}
                        {claim.late_filing && (
                          <Badge variant="destructive" className="ml-2">
                            late
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell>
                        <Badge variant={statusVariant(claim.status)}>{claim.status}</Badge>
                      </TableCell>
                      <TableCell>
                        <div className="flex gap-1 flex-wrap">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => openClaimLines(claim)}
                            disabled={busy === 'lines'}
                          >
                            Lines
                          </Button>
                          {claim.status === 'draft' && (
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={busy === `claim-${claim.id}`}
                              onClick={() => handleClaimStatus(claim, 'filed')}
                            >
                              File
                            </Button>
                          )}
                          {claim.status !== 'paid' && claim.status !== 'denied' && (
                            <select
                              className="border rounded p-1 text-xs"
                              value={claim.status}
                              disabled={busy === `claim-${claim.id}`}
                              onChange={(e) => {
                                const next = e.target.value;
                                if (next === 'denied') {
                                  const reason = window.prompt('Denial reason (required by CBP):');
                                  if (!reason || reason.trim().length < 3) {
                                    toast.error('A denial reason of at least 3 characters is required');
                                    return;
                                  }
                                  handleClaimStatus(claim, next, { denied_reason: reason.trim() });
                                  return;
                                }
                                handleClaimStatus(claim, next);
                              }}
                            >
                              {CLAIM_STATUSES.map((s) => (
                                <option key={s} value={s}>
                                  {s}
                                </option>
                              ))}
                            </select>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      )}

      {tab === 'rates' && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <Percent className="h-4 w-4" /> Drawback Rates
            </CardTitle>
            <Button size="sm" onClick={() => setRateOpen(true)}>
              <Plus className="h-4 w-4 mr-1" /> New Rate
            </Button>
          </CardHeader>
          <CardContent>
            {rates.length === 0 ? (
              <EmptyState title="No drawback rates" description="Record the effective rate per HTS code to value export lines." />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>HTS</TableHead>
                    <TableHead>Rate</TableHead>
                    <TableHead>Source</TableHead>
                    <TableHead>Effective from</TableHead>
                    <TableHead>Effective to</TableHead>
                    <TableHead>Active</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rates.map((rate) => (
                    <TableRow key={rate.id}>
                      <TableCell className="font-medium">{rate.hts_code}</TableCell>
                      <TableCell>{rate.rate_pct}%</TableCell>
                      <TableCell>{rate.source}</TableCell>
                      <TableCell>{fmtDate(rate.effective_from)}</TableCell>
                      <TableCell>{rate.effective_to ? fmtDate(rate.effective_to) : '—'}</TableCell>
                      <TableCell>
                        <Badge variant={rate.is_active ? 'default' : 'outline'}>
                          {rate.is_active ? 'active' : 'closed'}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      )}

      {/* Site modal */}
      <Modal open={siteOpen} onOpenChange={setSiteOpen}>
        <ModalHeader>
          <ModalTitle>New Zone Site</ModalTitle>
        </ModalHeader>
        <ModalContent className="space-y-3">
          <Input
            placeholder="Zone number (e.g. 26 or 26B)"
            value={siteForm.zone_number}
            onChange={(e) => setSiteForm({ ...siteForm, zone_number: e.target.value })}
          />
          <Input
            placeholder="Site code"
            value={siteForm.site_code}
            onChange={(e) => setSiteForm({ ...siteForm, site_code: e.target.value })}
          />
          <Input
            placeholder="Site name"
            value={siteForm.site_name}
            onChange={(e) => setSiteForm({ ...siteForm, site_name: e.target.value })}
          />
          <Input
            placeholder="Address"
            value={siteForm.address}
            onChange={(e) => setSiteForm({ ...siteForm, address: e.target.value })}
          />
          <Input
            type="date"
            placeholder="Activated date"
            value={siteForm.activated_date}
            onChange={(e) => setSiteForm({ ...siteForm, activated_date: e.target.value })}
          />
          <Input
            type="number"
            placeholder="Annual throughput"
            value={siteForm.annual_throughput}
            onChange={(e) => setSiteForm({ ...siteForm, annual_throughput: e.target.value })}
          />
          <Input
            placeholder="Currency"
            value={siteForm.currency}
            onChange={(e) => setSiteForm({ ...siteForm, currency: e.target.value })}
          />
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={!!siteForm.bonded_warehouse}
              onChange={(e) => setSiteForm({ ...siteForm, bonded_warehouse: e.target.checked })}
            />
            Bonded warehouse
          </label>
        </ModalContent>
        <ModalFooter>
          <Button variant="outline" onClick={() => setSiteOpen(false)}>
            Cancel
          </Button>
          <Button onClick={handleCreateSite} disabled={busy === 'site'}>
            {busy === 'site' && <Loader2 className="h-4 w-4 mr-2 animate-spin" />} Create
          </Button>
        </ModalFooter>
      </Modal>

      {/* Admission modal */}
      <Modal open={admissionOpen} onOpenChange={setAdmissionOpen}>
        <ModalHeader>
          <ModalTitle>Record Customs Entry</ModalTitle>
        </ModalHeader>
        <ModalContent className="space-y-3">
          <select
            className="w-full border rounded p-2"
            value={admissionForm.site_id}
            onChange={(e) => setAdmissionForm({ ...admissionForm, site_id: e.target.value })}
          >
            <option value="">Select site</option>
            {sites.map((site) => (
              <option key={site.id} value={site.id}>
                {site.zone_number} · {site.site_name}
              </option>
            ))}
          </select>
          <Input
            placeholder="Customs entry number"
            value={admissionForm.entry_number}
            onChange={(e) => setAdmissionForm({ ...admissionForm, entry_number: e.target.value })}
          />
          <Input
            type="date"
            placeholder="Entry date"
            value={admissionForm.entry_date}
            onChange={(e) => setAdmissionForm({ ...admissionForm, entry_date: e.target.value })}
          />
          <Input
            placeholder="HTS code"
            value={admissionForm.hts_code}
            onChange={(e) => setAdmissionForm({ ...admissionForm, hts_code: e.target.value })}
          />
          <Input
            placeholder="HTS description"
            value={admissionForm.hts_description}
            onChange={(e) => setAdmissionForm({ ...admissionForm, hts_description: e.target.value })}
          />
          <div className="grid grid-cols-2 gap-2">
            <Input
              type="number"
              placeholder="Quantity"
              value={admissionForm.quantity}
              onChange={(e) => setAdmissionForm({ ...admissionForm, quantity: e.target.value })}
            />
            <Input
              type="number"
              placeholder="Unit value"
              value={admissionForm.unit_value}
              onChange={(e) => setAdmissionForm({ ...admissionForm, unit_value: e.target.value })}
            />
          </div>
          <Input
            type="number"
            placeholder="Duty rate %"
            value={admissionForm.duty_rate_pct}
            onChange={(e) => setAdmissionForm({ ...admissionForm, duty_rate_pct: e.target.value })}
          />
          <select
            className="w-full border rounded p-2"
            value={admissionForm.inventory_status}
            onChange={(e) => setAdmissionForm({ ...admissionForm, inventory_status: e.target.value })}
          >
            {INVENTORY_STATUSES.map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
        </ModalContent>
        <ModalFooter>
          <Button variant="outline" onClick={() => setAdmissionOpen(false)}>
            Cancel
          </Button>
          <Button
            onClick={handleCreateAdmission}
            disabled={busy === 'admission' || !admissionForm.site_id}
          >
            {busy === 'admission' && <Loader2 className="h-4 w-4 mr-2 animate-spin" />} Record
          </Button>
        </ModalFooter>
      </Modal>

      {/* Release modal */}
      <Modal open={releaseOpen} onOpenChange={setReleaseOpen}>
        <ModalHeader>
          <ModalTitle>
            Release from Zone{selectedAdmission ? ` — ${selectedAdmission.admission_number}` : ''}
          </ModalTitle>
        </ModalHeader>
        <ModalContent className="space-y-3">
          <select
            className="w-full border rounded p-2"
            value={releaseForm.status}
            onChange={(e) => setReleaseForm({ ...releaseForm, status: e.target.value })}
          >
            {RELEASE_STATUSES.map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
          <Input
            type="number"
            placeholder="Released quantity"
            value={releaseForm.removed_quantity}
            onChange={(e) => setReleaseForm({ ...releaseForm, removed_quantity: e.target.value })}
          />
          <Input
            type="number"
            placeholder="Removal duty rate %"
            value={releaseForm.removal_duty_rate_pct}
            onChange={(e) => setReleaseForm({ ...releaseForm, removal_duty_rate_pct: e.target.value })}
          />
          <Input
            type="date"
            placeholder="Movement date"
            value={releaseForm.movement_date}
            onChange={(e) => setReleaseForm({ ...releaseForm, movement_date: e.target.value })}
          />
        </ModalContent>
        <ModalFooter>
          <Button variant="outline" onClick={() => setReleaseOpen(false)}>
            Cancel
          </Button>
          <Button onClick={handleRelease} disabled={busy === 'release'}>
            {busy === 'release' && <Loader2 className="h-4 w-4 mr-2 animate-spin" />} Release
          </Button>
        </ModalFooter>
      </Modal>

      {/* Claim modal */}
      <Modal open={claimOpen} onOpenChange={setClaimOpen}>
        <ModalHeader>
          <ModalTitle>New Drawback Claim</ModalTitle>
        </ModalHeader>
        <ModalContent className="space-y-3">
          <select
            className="w-full border rounded p-2"
            value={claimForm.claim_type}
            onChange={(e) => setClaimForm({ ...claimForm, claim_type: e.target.value })}
          >
            {CLAIM_TYPES.map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
          <Input
            placeholder="Statute reference"
            value={claimForm.statute_ref}
            onChange={(e) => setClaimForm({ ...claimForm, statute_ref: e.target.value })}
          />
          <Input
            type="date"
            placeholder="Import date (sets the filing deadline)"
            value={claimForm.import_date}
            onChange={(e) => setClaimForm({ ...claimForm, import_date: e.target.value })}
          />
          <Input
            type="date"
            placeholder="Claim period start"
            value={claimForm.claim_period_start}
            onChange={(e) => setClaimForm({ ...claimForm, claim_period_start: e.target.value })}
          />
          <Input
            type="date"
            placeholder="Claim period end"
            value={claimForm.claim_period_end}
            onChange={(e) => setClaimForm({ ...claimForm, claim_period_end: e.target.value })}
          />
          <div className="grid grid-cols-2 gap-2">
            <Input
              type="number"
              placeholder="Broker fee %"
              value={claimForm.broker_fee_pct}
              onChange={(e) => setClaimForm({ ...claimForm, broker_fee_pct: e.target.value })}
            />
            <Input
              type="number"
              placeholder="Liquidation reserve %"
              value={claimForm.liquidation_reserve_pct}
              onChange={(e) => setClaimForm({ ...claimForm, liquidation_reserve_pct: e.target.value })}
            />
          </div>
          <Input
            placeholder="Notes"
            value={claimForm.notes}
            onChange={(e) => setClaimForm({ ...claimForm, notes: e.target.value })}
          />
        </ModalContent>
        <ModalFooter>
          <Button variant="outline" onClick={() => setClaimOpen(false)}>
            Cancel
          </Button>
          <Button onClick={handleCreateClaim} disabled={busy === 'claim'}>
            {busy === 'claim' && <Loader2 className="h-4 w-4 mr-2 animate-spin" />} Create
          </Button>
        </ModalFooter>
      </Modal>

      {/* Claim lines modal */}
      <Modal open={lineOpen} onOpenChange={setLineOpen}>
        <ModalHeader>
          <ModalTitle>
            Export Lines{selectedClaim ? ` — ${selectedClaim.claim_number}` : ''}
          </ModalTitle>
        </ModalHeader>
        <ModalContent className="space-y-3">
          {claimLines.length === 0 ? (
            <EmptyState title="No export lines" description="Add exported shipments to build the claim amount." />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Entry</TableHead>
                  <TableHead>Export date</TableHead>
                  <TableHead>HTS</TableHead>
                  <TableHead>Value</TableHead>
                  <TableHead>Rate</TableHead>
                  <TableHead>Drawback</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {claimLines.map((line) => (
                  <TableRow key={line.id}>
                    <TableCell>{line.entry_number || '—'}</TableCell>
                    <TableCell>{fmtDate(line.export_date)}</TableCell>
                    <TableCell>{line.hts_code}</TableCell>
                    <TableCell>{fmtMoney(line.export_value)}</TableCell>
                    <TableCell>{line.drawback_rate_pct}%</TableCell>
                    <TableCell className="font-medium">{fmtMoney(line.drawback_amount)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}

          {selectedClaim?.status === 'draft' && (
            <div className="border-t pt-3 space-y-2">
              <div className="text-sm font-medium">Add export line</div>
              <Input
                placeholder="Import entry number"
                value={lineForm.entry_number}
                onChange={(e) => setLineForm({ ...lineForm, entry_number: e.target.value })}
              />
              <Input
                type="date"
                placeholder="Export date"
                value={lineForm.export_date}
                onChange={(e) => setLineForm({ ...lineForm, export_date: e.target.value })}
              />
              <Input
                placeholder="HTS code"
                value={lineForm.hts_code}
                onChange={(e) => setLineForm({ ...lineForm, hts_code: e.target.value })}
              />
              <Input
                placeholder="HTS description"
                value={lineForm.hts_description}
                onChange={(e) => setLineForm({ ...lineForm, hts_description: e.target.value })}
              />
              <div className="grid grid-cols-2 gap-2">
                <Input
                  type="number"
                  placeholder="Exported quantity"
                  value={lineForm.exported_quantity}
                  onChange={(e) => setLineForm({ ...lineForm, exported_quantity: e.target.value })}
                />
                <Input
                  type="number"
                  placeholder="Export value"
                  value={lineForm.export_value}
                  onChange={(e) => setLineForm({ ...lineForm, export_value: e.target.value })}
                />
              </div>
              <Button onClick={handleCreateLine} disabled={busy === 'line'}>
                {busy === 'line' && <Loader2 className="h-4 w-4 mr-2 animate-spin" />} Add Line
              </Button>
              <p className="text-xs text-muted-foreground">
                The drawback amount is computed server-side from the rate in force on the export date.
              </p>
            </div>
          )}
        </ModalContent>
        <ModalFooter>
          <Button variant="outline" onClick={() => setLineOpen(false)}>
            Close
          </Button>
        </ModalFooter>
      </Modal>

      {/* Rate modal */}
      <Modal open={rateOpen} onOpenChange={setRateOpen}>
        <ModalHeader>
          <ModalTitle>New Drawback Rate</ModalTitle>
        </ModalHeader>
        <ModalContent className="space-y-3">
          <Input
            placeholder="HTS code"
            value={rateForm.hts_code}
            onChange={(e) => setRateForm({ ...rateForm, hts_code: e.target.value })}
          />
          <Input
            placeholder="HTS description"
            value={rateForm.hts_description}
            onChange={(e) => setRateForm({ ...rateForm, hts_description: e.target.value })}
          />
          <Input
            type="number"
            placeholder="Rate %"
            value={rateForm.rate_pct}
            onChange={(e) => setRateForm({ ...rateForm, rate_pct: e.target.value })}
          />
          <Input
            type="date"
            placeholder="Effective from"
            value={rateForm.effective_from}
            onChange={(e) => setRateForm({ ...rateForm, effective_from: e.target.value })}
          />
          <select
            className="w-full border rounded p-2"
            value={rateForm.source}
            onChange={(e) => setRateForm({ ...rateForm, source: e.target.value })}
          >
            {RATE_SOURCES.map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
          <p className="text-xs text-muted-foreground">
            Adding a rate closes the previous window for the same HTS code and source; historical claims keep pointing
            at the rate that was in force.
          </p>
        </ModalContent>
        <ModalFooter>
          <Button variant="outline" onClick={() => setRateOpen(false)}>
            Cancel
          </Button>
          <Button onClick={handleCreateRate} disabled={busy === 'rate'}>
            {busy === 'rate' && <Loader2 className="h-4 w-4 mr-2 animate-spin" />} Create
          </Button>
        </ModalFooter>
      </Modal>

      {summary && tab === 'board' && (
        <>
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <TrendingUp className="h-4 w-4" /> FTZ vs direct import
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-sm">
                <div>
                  <div className="text-xs text-muted-foreground">Direct duty avoided</div>
                  <div className="text-lg font-semibold">{fmtMoney(summary.comparison?.direct_duty)}</div>
                </div>
                <div>
                  <div className="text-xs text-muted-foreground">Duty paid in zone</div>
                  <div className="text-lg font-semibold">{fmtMoney(summary.comparison?.ftz_duty)}</div>
                </div>
                <div>
                  <div className="text-xs text-muted-foreground">Total savings</div>
                  <div className="text-lg font-semibold text-green-700">
                    {fmtMoney(summary.comparison?.total_savings)}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-muted-foreground">Savings rate</div>
                  <div className="text-lg font-semibold">{summary.comparison?.savings_pct ?? 0}%</div>
                </div>
              </div>
              <div className="mt-4 grid grid-cols-2 md:grid-cols-4 gap-3 text-sm">
                <div>
                  <div className="text-xs text-muted-foreground">Zone sites</div>
                  <div className="text-lg font-semibold">
                    {summary.sites?.active ?? 0} / {summary.sites?.total ?? 0} active
                  </div>
                </div>
                <div>
                  <div className="text-xs text-muted-foreground">Throughput utilisation</div>
                  <div className="text-lg font-semibold">{summary.utilisation_pct ?? 0}%</div>
                </div>
                <div>
                  <div className="text-xs text-muted-foreground">Admitted value</div>
                  <div className="text-lg font-semibold">{fmtMoney(summary.duty?.admitted_value)}</div>
                </div>
                <div>
                  <div className="text-xs text-muted-foreground">Paid / liquidated net</div>
                  <div className="text-lg font-semibold">
                    {fmtMoney(summary.drawback?.paid_or_liquidated_net)}
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          {Array.isArray(summary.claim_aging) && summary.claim_aging.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>Claim aging</CardTitle>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Claim</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Aging (days)</TableHead>
                      <TableHead>Bucket</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {summary.claim_aging.map((row) => (
                      <TableRow key={row.claim_number}>
                        <TableCell className="font-medium">{row.claim_number}</TableCell>
                        <TableCell>
                          <Badge variant={statusVariant(row.status)}>{row.status}</Badge>
                        </TableCell>
                        <TableCell>{row.aging_days}</TableCell>
                        <TableCell>{row.bucket}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          )}
        </>
      )}
    </div>
  );
}
