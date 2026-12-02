'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  RefreshCw,
  Scale,
  FileText,
  ShieldCheck,
  Wallet,
  Gavel,
  History,
  Plus,
  Loader2,
  AlertTriangle,
  Clock,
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
  freightClaimsApi,
  type FreightClaimsSummary,
  type FreightClaim,
  type ClaimActivity,
  type ClaimEvidence,
  type ClaimReserve,
  type ClaimSettlement,
  type ClaimDenial,
} from '@/lib/freight-claims';

const CLAIM_TYPES = [
  'damage',
  'shortage',
  'loss',
  'delay',
  'temperature',
  'refusal',
  'contamination',
];
const CLAIM_STATUSES = [
  'draft',
  'submitted',
  'acknowledged',
  'investigating',
  'settled',
  'denied',
  'withdrawn',
];
const EVIDENCE_TYPES = [
  'pod',
  'osd_report',
  'inspection',
  'photo',
  'temperature_log',
  'correspondence',
  'invoice',
  'packing_list',
];
const ACTIVITY_TYPES = [
  'note',
  'status',
  'filing',
  'evidence',
  'reserve',
  'settlement',
  'denial',
  'appeal',
  'assignment',
  'correspondence',
  'payment',
];
const SETTLEMENT_METHODS = ['full', 'partial', 'compromise', 'write_off'];
const DENIAL_REASON_CODES = [
  'liability_waived',
  'late_filing',
  'insufficient_evidence',
  'act_of_god',
  'packaging_defect',
  'carrier_negligence_rebutted',
  'other',
];
const AGING_BUCKETS = ['0_30', '31_60', '61_90', 'over_90'];

type Tab = 'board' | 'claims' | 'evidence' | 'reserves' | 'settlements' | 'denials' | 'activity';

const TABS: Array<{ key: Tab; label: string }> = [
  { key: 'board', label: 'Board' },
  { key: 'claims', label: 'Claims' },
  { key: 'evidence', label: 'Evidence' },
  { key: 'reserves', label: 'Reserves' },
  { key: 'settlements', label: 'Settlements' },
  { key: 'denials', label: 'Denials & Appeals' },
  { key: 'activity', label: 'Activity' },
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
  if (['settled', 'approved', 'overturned', 'valid', 'verified', 'active'].includes(status)) return 'default';
  if (['submitted', 'acknowledged', 'investigating', 'filed', 'in_progress', 'pending'].includes(status))
    return 'secondary';
  if (['denied', 'withdrawn', 'failed', 'expired', 'invalid_flow', 'invalid_duration', 'voided'].includes(status))
    return 'destructive';
  return 'outline';
}

export default function FreightClaimsPage() {
  const [tab, setTab] = useState<Tab>('board');
  const [loading, setLoading] = useState(true);
  const [summary, setSummary] = useState<FreightClaimsSummary | null>(null);
  const [claims, setClaims] = useState<FreightClaim[]>([]);
  const [activity, setActivity] = useState<ClaimActivity[]>([]);
  const [evidence, setEvidence] = useState<ClaimEvidence[]>([]);
  const [reserves, setReserves] = useState<ClaimReserve[]>([]);
  const [settlements, setSettlements] = useState<ClaimSettlement[]>([]);
  const [denials, setDenials] = useState<ClaimDenial[]>([]);
  const [selectedClaim, setSelectedClaim] = useState<FreightClaim | null>(null);

  const [busy, setBusy] = useState<string | null>(null);
  const [claimOpen, setClaimOpen] = useState(false);
  const [evidenceOpen, setEvidenceOpen] = useState(false);
  const [reserveOpen, setReserveOpen] = useState(false);
  const [settlementOpen, setSettlementOpen] = useState(false);
  const [denialOpen, setDenialOpen] = useState(false);
  const [activityOpen, setActivityOpen] = useState(false);

  const [claimForm, setClaimForm] = useState<any>({
    carrier_name: '',
    carrier_scac: '',
    shipment_ref: '',
    bol_number: '',
    pro_number: '',
    claim_type: 'damage',
    incident_date: '',
    claimed_amount: 0,
    currency: 'USD',
    description: '',
    assigned_name: '',
    osd_notation: false,
    packaging_defect: false,
    seal_intact: true,
    carrier_fault_evidence: false,
  });
  const [evidenceForm, setEvidenceForm] = useState<any>({
    evidence_type: 'pod',
    description: '',
    reference_url: '',
    file_name: '',
    collected_by: '',
    collected_at: '',
  });
  const [reserveForm, setReserveForm] = useState<any>({
    amount: 0,
    currency: 'USD',
    reason: '',
  });
  const [settlementForm, setSettlementForm] = useState<any>({
    settled_amount: 0,
    settlement_date: '',
    method: 'full',
    authority: '',
    reference: '',
    currency: 'USD',
    notes: '',
  });
  const [denialForm, setDenialForm] = useState<any>({
    reason_code: 'liability_waived',
    reason_detail: '',
    denial_date: '',
    appeal_deadline: '',
  });
  const [activityForm, setActivityForm] = useState<any>({
    activity_type: 'note',
    summary: '',
    detail: '',
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [s, cl] = await Promise.all([
        freightClaimsApi.summary().catch(() => null),
        freightClaimsApi.listClaims(),
      ]);
      setSummary(s);
      setClaims(cl ?? []);
    } catch (err: any) {
      toast.error(apiErrorMessage(err, 'Failed to load freight claim data'));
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

  /** Loads every sub-ledger of a claim into the flat arrays the tabs render. */
  const openClaim = useCallback(async (claim: FreightClaim) => {
    setSelectedClaim(claim);
    setBusy('claim-detail');
    try {
      const [act, ev, rs, st, dn] = await Promise.all([
        freightClaimsApi.listActivity(claim.id).catch(() => []),
        freightClaimsApi.listEvidence(claim.id).catch(() => []),
        freightClaimsApi.listReserves(claim.id).catch(() => []),
        freightClaimsApi.listSettlements(claim.id).catch(() => []),
        freightClaimsApi.listDenials(claim.id).catch(() => []),
      ]);
      setActivity(act ?? []);
      setEvidence(ev ?? []);
      setReserves(rs ?? []);
      setSettlements(st ?? []);
      setDenials(dn ?? []);
    } catch (err: any) {
      toast.error(apiErrorMessage(err, 'Failed to load claim detail'));
    } finally {
      setBusy(null);
    }
  }, []);

  const handleCreateClaim = () =>
    run('claim', () => freightClaimsApi.createClaim(claimForm), 'Cargo claim created').finally(() =>
      setClaimOpen(false),
    );

  const handleCreateEvidence = () => {
    if (!selectedClaim) return;
    return run(
      'evidence',
      () => freightClaimsApi.addEvidence(selectedClaim.id, evidenceForm),
      'Evidence attached',
    ).finally(() => {
      setEvidenceOpen(false);
      if (selectedClaim) openClaim(selectedClaim);
    });
  };

  const handleCreateReserve = () => {
    if (!selectedClaim) return;
    return run(
      'reserve',
      () => freightClaimsApi.addReserve(selectedClaim.id, reserveForm),
      'Reserve posted',
    ).finally(() => {
      setReserveOpen(false);
      if (selectedClaim) openClaim(selectedClaim);
    });
  };

  const handleCreateSettlement = () => {
    if (!selectedClaim) return;
    return run(
      'settlement',
      () => freightClaimsApi.addSettlement(selectedClaim.id, settlementForm),
      'Settlement recorded',
    ).finally(() => {
      setSettlementOpen(false);
      if (selectedClaim) openClaim(selectedClaim);
    });
  };

  const handleCreateDenial = () => {
    if (!selectedClaim) return;
    return run(
      'denial',
      () => freightClaimsApi.addDenial(selectedClaim.id, denialForm),
      'Denial recorded',
    ).finally(() => {
      setDenialOpen(false);
      if (selectedClaim) openClaim(selectedClaim);
    });
  };

  const handleCreateActivity = () => {
    if (!selectedClaim) return;
    return run(
      'activity',
      () => freightClaimsApi.addActivity(selectedClaim.id, activityForm),
      'Activity logged',
    ).finally(() => {
      setActivityOpen(false);
      if (selectedClaim) openClaim(selectedClaim);
    });
  };

  const handleClaimStatus = (claim: FreightClaim, status: string) =>
    run(`claim-${claim.id}`, () => freightClaimsApi.setClaimStatus(claim.id, { status }), `Claim ${status}`);

  const handleFileAppeal = (denial: ClaimDenial) =>
    run(
      `appeal-${denial.id}`,
      () => freightClaimsApi.fileAppeal(denial.id, { appeal_notes: '' }),
      'Appeal filed',
    ).then(() => {
      if (selectedClaim) openClaim(selectedClaim);
    });

  const handleDecideAppeal = (denial: ClaimDenial, decision: 'overturned' | 'upheld') =>
    run(
      `appeal-decide-${denial.id}`,
      () => freightClaimsApi.decideAppeal(denial.id, { decision }),
      `Appeal ${decision}`,
    ).then(() => {
      if (selectedClaim) openClaim(selectedClaim);
    });

  const openClaimModal = (claim: FreightClaim) => {
    setSelectedClaim(claim);
    openClaim(claim);
  };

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
            <Scale className="h-6 w-6" /> Freight Claims
          </h1>
          <p className="text-sm text-muted-foreground">
            Cargo claims against carriers, evidence files, loss reserves, settlements, denials and appeal tracking.
          </p>
        </div>
        <Button variant="outline" onClick={load}>
          <RefreshCw className="h-4 w-4 mr-2" /> Refresh
        </Button>
      </div>

      {summary && (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <Card>
              <CardContent className="p-4">
                <div className="text-xs text-muted-foreground">Open claims</div>
                <div className="text-2xl font-bold">{summary.totals?.open ?? 0}</div>
                <div className="text-xs text-muted-foreground">
                  {summary.totals?.claims ?? 0} total
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="text-xs text-muted-foreground">Claimed value</div>
                <div className="text-2xl font-bold">{fmtMoney(summary.money?.claimed)}</div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="text-xs text-muted-foreground">Recovered</div>
                <div className="text-2xl font-bold text-green-700">
                  {fmtMoney(summary.money?.recovered)}
                </div>
                <div className="text-xs text-muted-foreground">
                  {summary.money?.recovery_rate ?? 0}% recovery rate
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="text-xs text-muted-foreground">Net exposure</div>
                <div className="text-2xl font-bold">{fmtMoney(summary.money?.net_exposure)}</div>
                <div className="text-xs text-muted-foreground">
                  {summary.money?.settlement_ratio ?? 0}% settled vs claimed
                </div>
              </CardContent>
            </Card>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <Card>
              <CardContent className="p-4">
                <div className="text-xs text-muted-foreground">Late filings</div>
                <div className="text-2xl font-bold text-destructive">
                  {summary.totals?.late_filings ?? 0}
                </div>
                <div className="text-xs text-muted-foreground">
                  {summary.risk?.claims_at_risk ?? 0} claims at risk within 30 days
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="text-xs text-muted-foreground">Claims at risk</div>
                <div className="text-2xl font-bold">{summary.risk?.claims_at_risk ?? 0}</div>
                <div className="text-xs text-muted-foreground">
                  {Object.entries(summary.risk?.late_filing_counts ?? {})
                    .map(([risk, count]) => `${risk}:${count}`)
                    .join('  ') || '—'}
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="text-xs text-muted-foreground">Denials & appeals</div>
                <div className="text-2xl font-bold">{summary.totals?.denied ?? 0}</div>
                <div className="text-xs text-muted-foreground">
                  {summary.totals?.appeals_open ?? 0} appeals open
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="text-xs text-muted-foreground">Damage ratio</div>
                <div className="text-2xl font-bold">
                  {(summary.damage_ratio ?? 0).toFixed(2)}
                </div>
                <div className="text-xs text-muted-foreground">recovered ÷ claimed</div>
              </CardContent>
            </Card>
          </div>

          {Array.isArray(summary.top_carriers) && summary.top_carriers.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4" /> Carrier exposure
                </CardTitle>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Carrier</TableHead>
                      <TableHead>Open exposure</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {summary.top_carriers.map((row) => (
                      <TableRow key={row.carrier_name}>
                        <TableCell className="font-medium">{row.carrier_name}</TableCell>
                        <TableCell>{fmtMoney(row.exposure)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          )}

          {Array.isArray(summary.settlements?.by_method) && summary.settlements.by_method.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Gavel className="h-4 w-4" /> Settlements by method
                </CardTitle>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Method</TableHead>
                      <TableHead>Count</TableHead>
                      <TableHead>Amount</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {summary.settlements.by_method.map((row) => (
                      <TableRow key={row.method}>
                        <TableCell className="font-medium">
                          <Badge variant="outline">{row.method}</Badge>
                        </TableCell>
                        <TableCell>{row.count}</TableCell>
                        <TableCell>{fmtMoney(row.amount)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          )}
        </>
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

      {tab === 'claims' && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <FileText className="h-4 w-4" /> Cargo Claims
            </CardTitle>
            <Button size="sm" onClick={() => setClaimOpen(true)}>
              <Plus className="h-4 w-4 mr-1" /> New Claim
            </Button>
          </CardHeader>
          <CardContent>
            {claims.length === 0 ? (
              <EmptyState title="No freight claims" description="Open a claim against a carrier for a load incident." />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Claim</TableHead>
                    <TableHead>Carrier</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Claimed</TableHead>
                    <TableHead>Recovered</TableHead>
                    <TableHead>Deadline</TableHead>
                    <TableHead>Priority</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {claims.map((claim) => (
                    <TableRow key={claim.id}>
                      <TableCell className="font-medium">
                        {claim.claim_number}
                        <div className="text-xs text-muted-foreground">
                          {claim.bol_number || claim.pro_number || claim.shipment_ref}
                        </div>
                      </TableCell>
                      <TableCell>
                        {claim.carrier_name}
                        <div className="text-xs text-muted-foreground">{claim.carrier_scac}</div>
                      </TableCell>
                      <TableCell className="text-xs">{claim.claim_type}</TableCell>
                      <TableCell>{fmtMoney(claim.claimed_amount, claim.currency)}</TableCell>
                      <TableCell className="text-green-700">
                        {fmtMoney(claim.recovered_amount, claim.currency)}
                      </TableCell>
                      <TableCell>
                        {fmtDate(claim.filing_deadline)}
                        {claim.late_filing && (
                          <Badge variant="destructive" className="ml-2">
                            late
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell>
                        <Badge variant={statusVariant(claim.priority)}>{claim.priority}</Badge>
                      </TableCell>
                      <TableCell>
                        <Badge variant={statusVariant(claim.status)}>{claim.status}</Badge>
                      </TableCell>
                      <TableCell>
                        <div className="flex gap-1 flex-wrap">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => openClaimModal(claim)}
                            disabled={busy === 'claim-detail'}
                          >
                            Open
                          </Button>
                          {claim.status === 'draft' && (
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={busy === `submit-${claim.id}`}
                              onClick={() =>
                                run(
                                  `submit-${claim.id}`,
                                  () => freightClaimsApi.submitClaim(claim.id, {}),
                                  'Claim submitted to the carrier',
                                )
                              }
                            >
                              Submit
                            </Button>
                          )}
                          {claim.status === 'submitted' && (
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={busy === `ack-${claim.id}`}
                              onClick={() =>
                                run(
                                  `ack-${claim.id}`,
                                  () => freightClaimsApi.acknowledgeClaim(claim.id, {}),
                                  'Carrier acknowledged the claim',
                                )
                              }
                            >
                              Acknowledge
                            </Button>
                          )}
                          <select
                            className="border rounded p-1 text-xs"
                            value={claim.status}
                            disabled={busy === `claim-${claim.id}`}
                            onChange={(e) => handleClaimStatus(claim, e.target.value)}
                          >
                            {CLAIM_STATUSES.map((s) => (
                              <option key={s} value={s}>
                                {s}
                              </option>
                            ))}
                          </select>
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

      {tab === 'evidence' && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4" /> Evidence
            </CardTitle>
            <Button
              size="sm"
              onClick={() => setEvidenceOpen(true)}
              disabled={!selectedClaim}
            >
              <Plus className="h-4 w-4 mr-1" /> Attach Evidence
            </Button>
          </CardHeader>
          <CardContent>
            {!selectedClaim ? (
              <EmptyState title="Select a claim" description="Open a claim from the Claims tab to manage its evidence." />
            ) : evidence.length === 0 ? (
              <EmptyState title="No evidence" description="Attach proof of delivery, inspection reports and correspondence." />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Type</TableHead>
                    <TableHead>Description</TableHead>
                    <TableHead>File</TableHead>
                    <TableHead>Collected</TableHead>
                    <TableHead>Verified</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {evidence.map((item) => (
                    <TableRow key={item.id}>
                      <TableCell>
                        <Badge variant="outline">{item.evidence_type}</Badge>
                      </TableCell>
                      <TableCell className="max-w-[280px] truncate">{item.description || '—'}</TableCell>
                      <TableCell className="text-xs">{item.file_name || item.reference_url || '—'}</TableCell>
                      <TableCell>{fmtDate(item.collected_at)}</TableCell>
                      <TableCell>
                        <Badge variant={item.verified ? 'default' : 'secondary'}>
                          {item.verified ? 'verified' : 'pending'}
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

      {tab === 'reserves' && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <Wallet className="h-4 w-4" /> Loss Reserves
            </CardTitle>
            <Button size="sm" onClick={() => setReserveOpen(true)} disabled={!selectedClaim}>
              <Plus className="h-4 w-4 mr-1" /> Post Reserve
            </Button>
          </CardHeader>
          <CardContent>
            {!selectedClaim ? (
              <EmptyState title="Select a claim" description="Open a claim from the Claims tab to manage its reserves." />
            ) : reserves.length === 0 ? (
              <EmptyState title="No reserves" description="Post a reserve against the expected carrier liability." />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Reserve</TableHead>
                    <TableHead>Seq</TableHead>
                    <TableHead>Amount</TableHead>
                    <TableHead>Adequacy</TableHead>
                    <TableHead>Reason</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {reserves.map((reserve) => (
                    <TableRow key={reserve.id}>
                      <TableCell className="font-medium">{reserve.reserve_number}</TableCell>
                      <TableCell>{reserve.sequence_number}</TableCell>
                      <TableCell>{fmtMoney(reserve.amount, reserve.currency)}</TableCell>
                      <TableCell>{reserve.adequacy_pct}%</TableCell>
                      <TableCell className="max-w-[260px] truncate">{reserve.reason || '—'}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      )}

      {tab === 'settlements' && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <Gavel className="h-4 w-4" /> Settlements
            </CardTitle>
            <Button size="sm" onClick={() => setSettlementOpen(true)} disabled={!selectedClaim}>
              <Plus className="h-4 w-4 mr-1" /> Record Settlement
            </Button>
          </CardHeader>
          <CardContent>
            {!selectedClaim ? (
              <EmptyState title="Select a claim" description="Open a claim from the Claims tab to manage settlements." />
            ) : settlements.length === 0 ? (
              <EmptyState title="No settlements" description="Record the carrier settlement that closes the claim." />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Settlement</TableHead>
                    <TableHead>Amount</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead>Method</TableHead>
                    <TableHead>Authority</TableHead>
                    <TableHead>Reference</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {settlements.map((settlement) => (
                    <TableRow key={settlement.id}>
                      <TableCell className="font-medium">{settlement.settlement_number}</TableCell>
                      <TableCell>{fmtMoney(settlement.settled_amount, settlement.currency)}</TableCell>
                      <TableCell>{fmtDate(settlement.settlement_date)}</TableCell>
                      <TableCell>
                        <Badge variant="outline">{settlement.method}</Badge>
                      </TableCell>
                      <TableCell>{settlement.authority || '—'}</TableCell>
                      <TableCell className="text-xs">{settlement.reference || '—'}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      )}

      {tab === 'denials' && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <Gavel className="h-4 w-4" /> Denials & Appeals
            </CardTitle>
            <Button size="sm" onClick={() => setDenialOpen(true)} disabled={!selectedClaim}>
              <Plus className="h-4 w-4 mr-1" /> Record Denial
            </Button>
          </CardHeader>
          <CardContent>
            {!selectedClaim ? (
              <EmptyState title="Select a claim" description="Open a claim from the Claims tab to manage denials." />
            ) : denials.length === 0 ? (
              <EmptyState title="No denials" description="Record a carrier denial and track the appeal outcome." />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Denial</TableHead>
                    <TableHead>Reason</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead>Appeal deadline</TableHead>
                    <TableHead>Appeal</TableHead>
                    <TableHead>Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {denials.map((denial) => (
                    <TableRow key={denial.id}>
                      <TableCell className="font-medium">{denial.denial_number}</TableCell>
                      <TableCell>
                        <Badge variant="destructive">{denial.reason_code}</Badge>
                        <div className="text-xs text-muted-foreground mt-1 max-w-[220px] truncate">
                          {denial.reason_detail}
                        </div>
                      </TableCell>
                      <TableCell>{fmtDate(denial.denial_date)}</TableCell>
                      <TableCell>{fmtDate(denial.appeal_deadline)}</TableCell>
                      <TableCell>
                        <Badge variant={statusVariant(denial.appeal_status)}>{denial.appeal_status}</Badge>
                      </TableCell>
                      <TableCell>
                        <div className="flex gap-1">
                          {denial.appeal_status === 'none' && (
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={busy === `appeal-${denial.id}`}
                              onClick={() => handleFileAppeal(denial)}
                            >
                              Appeal
                            </Button>
                          )}
                          {denial.appeal_status === 'filed' && (
                            <>
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={busy === `appeal-decide-${denial.id}`}
                                onClick={() => handleDecideAppeal(denial, 'overturned')}
                              >
                                Overturn
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                disabled={busy === `appeal-decide-${denial.id}`}
                                onClick={() => handleDecideAppeal(denial, 'upheld')}
                              >
                                Uphold
                              </Button>
                            </>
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

      {tab === 'activity' && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <History className="h-4 w-4" /> Activity Timeline
            </CardTitle>
            <Button size="sm" onClick={() => setActivityOpen(true)} disabled={!selectedClaim}>
              <Plus className="h-4 w-4 mr-1" /> Log Entry
            </Button>
          </CardHeader>
          <CardContent>
            {!selectedClaim ? (
              <EmptyState title="Select a claim" description="Open a claim from the Claims tab to view its timeline." />
            ) : activity.length === 0 ? (
              <EmptyState title="No activity" description="Log correspondence, filings and payments against the claim." />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Type</TableHead>
                    <TableHead>Summary</TableHead>
                    <TableHead>Detail</TableHead>
                    <TableHead>When</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {activity.map((entry) => (
                    <TableRow key={entry.id}>
                      <TableCell>
                        <Badge variant="outline">{entry.activity_type}</Badge>
                      </TableCell>
                      <TableCell className="font-medium">{entry.summary}</TableCell>
                      <TableCell className="max-w-[320px] truncate text-xs">{entry.detail || '—'}</TableCell>
                      <TableCell>{fmtDate(entry.created_at)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      )}

      {/* Claim modal */}
      <Modal open={claimOpen} onOpenChange={setClaimOpen}>
        <ModalHeader>
          <ModalTitle>New Cargo Claim</ModalTitle>
        </ModalHeader>
        <ModalContent className="space-y-3">
          <Input
            placeholder="Carrier name"
            value={claimForm.carrier_name}
            onChange={(e) => setClaimForm({ ...claimForm, carrier_name: e.target.value })}
          />
          <Input
            placeholder="Carrier SCAC"
            value={claimForm.carrier_scac}
            onChange={(e) => setClaimForm({ ...claimForm, carrier_scac: e.target.value })}
          />
          <Input
            placeholder="Shipment reference"
            value={claimForm.shipment_ref}
            onChange={(e) => setClaimForm({ ...claimForm, shipment_ref: e.target.value })}
          />
          <Input
            placeholder="BOL number"
            value={claimForm.bol_number}
            onChange={(e) => setClaimForm({ ...claimForm, bol_number: e.target.value })}
          />
          <Input
            placeholder="Pro number"
            value={claimForm.pro_number}
            onChange={(e) => setClaimForm({ ...claimForm, pro_number: e.target.value })}
          />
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
            type="date"
            placeholder="Incident date"
            value={claimForm.incident_date}
            onChange={(e) => setClaimForm({ ...claimForm, incident_date: e.target.value })}
          />
          <div className="grid grid-cols-2 gap-2">
            <Input
              type="number"
              placeholder="Claimed amount"
              value={claimForm.claimed_amount}
              onChange={(e) => setClaimForm({ ...claimForm, claimed_amount: e.target.value })}
            />
            <Input
              placeholder="Currency"
              value={claimForm.currency}
              onChange={(e) => setClaimForm({ ...claimForm, currency: e.target.value })}
            />
          </div>
          <Input
            placeholder="Assigned to (name)"
            value={claimForm.assigned_name}
            onChange={(e) => setClaimForm({ ...claimForm, assigned_name: e.target.value })}
          />
          <Input
            placeholder="Description"
            value={claimForm.description}
            onChange={(e) => setClaimForm({ ...claimForm, description: e.target.value })}
          />
          <div className="border-t pt-2 space-y-1">
            <div className="text-xs text-muted-foreground">
              Carrier liability is scored server-side from these facts.
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={!!claimForm.osd_notation}
                onChange={(e) => setClaimForm({ ...claimForm, osd_notation: e.target.checked })}
              />
              Original signed delivery exception on the BOL
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={!!claimForm.packaging_defect}
                onChange={(e) => setClaimForm({ ...claimForm, packaging_defect: e.target.checked })}
              />
              Packaging defect
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={!!claimForm.seal_intact}
                onChange={(e) => setClaimForm({ ...claimForm, seal_intact: e.target.checked })}
              />
              Seal intact
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={!!claimForm.carrier_fault_evidence}
                onChange={(e) =>
                  setClaimForm({ ...claimForm, carrier_fault_evidence: e.target.checked })
                }
              />
              Evidence of carrier fault
            </label>
          </div>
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

      {/* Evidence modal */}
      <Modal open={evidenceOpen} onOpenChange={setEvidenceOpen}>
        <ModalHeader>
          <ModalTitle>
            Attach Evidence{selectedClaim ? ` — ${selectedClaim.claim_number}` : ''}
          </ModalTitle>
        </ModalHeader>
        <ModalContent className="space-y-3">
          <select
            className="w-full border rounded p-2"
            value={evidenceForm.evidence_type}
            onChange={(e) => setEvidenceForm({ ...evidenceForm, evidence_type: e.target.value })}
          >
            {EVIDENCE_TYPES.map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
          <Input
            placeholder="Description"
            value={evidenceForm.description}
            onChange={(e) => setEvidenceForm({ ...evidenceForm, description: e.target.value })}
          />
          <Input
            placeholder="Reference URL"
            value={evidenceForm.reference_url}
            onChange={(e) => setEvidenceForm({ ...evidenceForm, reference_url: e.target.value })}
          />
          <Input
            placeholder="File name"
            value={evidenceForm.file_name}
            onChange={(e) => setEvidenceForm({ ...evidenceForm, file_name: e.target.value })}
          />
          <Input
            placeholder="Collected by"
            value={evidenceForm.collected_by}
            onChange={(e) => setEvidenceForm({ ...evidenceForm, collected_by: e.target.value })}
          />
          <Input
            type="date"
            placeholder="Collected at"
            value={evidenceForm.collected_at}
            onChange={(e) => setEvidenceForm({ ...evidenceForm, collected_at: e.target.value })}
          />
        </ModalContent>
        <ModalFooter>
          <Button variant="outline" onClick={() => setEvidenceOpen(false)}>
            Cancel
          </Button>
          <Button onClick={handleCreateEvidence} disabled={busy === 'evidence'}>
            {busy === 'evidence' && <Loader2 className="h-4 w-4 mr-2 animate-spin" />} Attach
          </Button>
        </ModalFooter>
      </Modal>

      {/* Reserve modal */}
      <Modal open={reserveOpen} onOpenChange={setReserveOpen}>
        <ModalHeader>
          <ModalTitle>Post Reserve</ModalTitle>
        </ModalHeader>
        <ModalContent className="space-y-3">
          <Input
            type="number"
            placeholder="Amount"
            value={reserveForm.amount}
            onChange={(e) => setReserveForm({ ...reserveForm, amount: e.target.value })}
          />
          <Input
            placeholder="Currency"
            value={reserveForm.currency}
            onChange={(e) => setReserveForm({ ...reserveForm, currency: e.target.value })}
          />
          <Input
            placeholder="Reason"
            value={reserveForm.reason}
            onChange={(e) => setReserveForm({ ...reserveForm, reason: e.target.value })}
          />
        </ModalContent>
        <ModalFooter>
          <Button variant="outline" onClick={() => setReserveOpen(false)}>
            Cancel
          </Button>
          <Button onClick={handleCreateReserve} disabled={busy === 'reserve'}>
            {busy === 'reserve' && <Loader2 className="h-4 w-4 mr-2 animate-spin" />} Post
          </Button>
        </ModalFooter>
      </Modal>

      {/* Settlement modal */}
      <Modal open={settlementOpen} onOpenChange={setSettlementOpen}>
        <ModalHeader>
          <ModalTitle>Record Settlement</ModalTitle>
        </ModalHeader>
        <ModalContent className="space-y-3">
          <Input
            type="number"
            placeholder="Settled amount"
            value={settlementForm.settled_amount}
            onChange={(e) => setSettlementForm({ ...settlementForm, settled_amount: e.target.value })}
          />
          <Input
            type="date"
            placeholder="Settlement date"
            value={settlementForm.settlement_date}
            onChange={(e) => setSettlementForm({ ...settlementForm, settlement_date: e.target.value })}
          />
          <select
            className="w-full border rounded p-2"
            value={settlementForm.method}
            onChange={(e) => setSettlementForm({ ...settlementForm, method: e.target.value })}
          >
            {SETTLEMENT_METHODS.map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
          <Input
            placeholder="Authority"
            value={settlementForm.authority}
            onChange={(e) => setSettlementForm({ ...settlementForm, authority: e.target.value })}
          />
          <Input
            placeholder="Reference"
            value={settlementForm.reference}
            onChange={(e) => setSettlementForm({ ...settlementForm, reference: e.target.value })}
          />
          <Input
            placeholder="Currency"
            value={settlementForm.currency}
            onChange={(e) => setSettlementForm({ ...settlementForm, currency: e.target.value })}
          />
          <Input
            placeholder="Notes"
            value={settlementForm.notes}
            onChange={(e) => setSettlementForm({ ...settlementForm, notes: e.target.value })}
          />
        </ModalContent>
        <ModalFooter>
          <Button variant="outline" onClick={() => setSettlementOpen(false)}>
            Cancel
          </Button>
          <Button onClick={handleCreateSettlement} disabled={busy === 'settlement'}>
            {busy === 'settlement' && <Loader2 className="h-4 w-4 mr-2 animate-spin" />} Record
          </Button>
        </ModalFooter>
      </Modal>

      {/* Denial modal */}
      <Modal open={denialOpen} onOpenChange={setDenialOpen}>
        <ModalHeader>
          <ModalTitle>Record Denial</ModalTitle>
        </ModalHeader>
        <ModalContent className="space-y-3">
          <select
            className="w-full border rounded p-2"
            value={denialForm.reason_code}
            onChange={(e) => setDenialForm({ ...denialForm, reason_code: e.target.value })}
          >
            {DENIAL_REASON_CODES.map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
          <Input
            placeholder="Reason detail"
            value={denialForm.reason_detail}
            onChange={(e) => setDenialForm({ ...denialForm, reason_detail: e.target.value })}
          />
          <Input
            type="date"
            placeholder="Denial date"
            value={denialForm.denial_date}
            onChange={(e) => setDenialForm({ ...denialForm, denial_date: e.target.value })}
          />
          <Input
            type="date"
            placeholder="Appeal deadline"
            value={denialForm.appeal_deadline}
            onChange={(e) => setDenialForm({ ...denialForm, appeal_deadline: e.target.value })}
          />
        </ModalContent>
        <ModalFooter>
          <Button variant="outline" onClick={() => setDenialOpen(false)}>
            Cancel
          </Button>
          <Button onClick={handleCreateDenial} disabled={busy === 'denial'}>
            {busy === 'denial' && <Loader2 className="h-4 w-4 mr-2 animate-spin" />} Record
          </Button>
        </ModalFooter>
      </Modal>

      {/* Activity modal */}
      <Modal open={activityOpen} onOpenChange={setActivityOpen}>
        <ModalHeader>
          <ModalTitle>Log Activity</ModalTitle>
        </ModalHeader>
        <ModalContent className="space-y-3">
          <select
            className="w-full border rounded p-2"
            value={activityForm.activity_type}
            onChange={(e) => setActivityForm({ ...activityForm, activity_type: e.target.value })}
          >
            {ACTIVITY_TYPES.map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
          <Input
            placeholder="Summary"
            value={activityForm.summary}
            onChange={(e) => setActivityForm({ ...activityForm, summary: e.target.value })}
          />
          <Input
            placeholder="Detail"
            value={activityForm.detail}
            onChange={(e) => setActivityForm({ ...activityForm, detail: e.target.value })}
          />
        </ModalContent>
        <ModalFooter>
          <Button variant="outline" onClick={() => setActivityOpen(false)}>
            Cancel
          </Button>
          <Button onClick={handleCreateActivity} disabled={busy === 'activity'}>
            {busy === 'activity' && <Loader2 className="h-4 w-4 mr-2 animate-spin" />} Log
          </Button>
        </ModalFooter>
      </Modal>

      {summary && (summary.totals?.late_filings ?? 0) > 0 && tab === 'board' && (
        <Card className="border-destructive/50">
          <CardContent className="p-4 flex items-center gap-3">
            <AlertTriangle className="h-5 w-5 text-destructive" />
            <div className="text-sm">
              <span className="font-medium">{summary.totals?.late_filings ?? 0}</span> claims are past the contractual
              filing deadline and may be denied on that basis.
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
