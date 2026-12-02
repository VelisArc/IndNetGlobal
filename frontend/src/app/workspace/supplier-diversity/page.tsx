'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  Award,
  BadgeCheck,
  Building2,
  CalendarClock,
  ChartNoAxesCombined,
  FileCheck2,
  Plus,
  RefreshCw,
  ShieldCheck,
  Target,
} from '@/components/icons/lucide-fallback';
import { apiDelete, apiErrorMessage, apiGet, apiPatch, apiPost } from '@/lib/api';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { Select } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';

const BASE = '/api/v1/private/supplier-diversity';

const CATEGORIES = [
  'minority_owned',
  'women_owned',
  'veteran_owned',
  'disabled_owned',
  'lgbtq_owned',
  'tribal_owned',
  'small_business',
  'micro_business',
  'socially_disadvantaged',
  'student_owned',
];

const CERTIFICATION_TYPES = [
  'minority_business_enterprise',
  'women_business_enterprise',
  'veteran_business_enterprise',
  'disabled_business_enterprise',
  'small_business_enterprise',
  'small_disadvantaged_business',
  'tribal_business',
  'lgbtq_business',
  'green_business',
  'local_content',
  'custom',
];

interface Summary {
  total_profiles: number;
  verified_profiles: number;
  active_profiles: number;
  total_certifications: number;
  expiring_certifications: number;
  expired_certifications: number;
  active_goals: number;
  goals_achieved: number;
  diverse_spend_percentage: number;
  diverse_spend: number;
  average_diversity_score: number;
}

interface Profile {
  id: string;
  profile_code: string;
  supplier_name: string;
  supplier_code: string;
  categories: string[];
  ownership_percentage: number;
  country: string;
  state: string;
  verification_status: string;
  diversity_score: number;
  status: string;
  certification_expires_on: string | null;
  evidence_reference: string;
}

interface Certification {
  id: string;
  profile_id: string;
  certification_type: string;
  certificate_number: string;
  issuing_body: string;
  issue_date: string;
  expiry_date: string;
  verification_status: string;
  scope: string;
}

interface Goal {
  id: string;
  period_key: string;
  period_type: string;
  category: string;
  target_percentage: number;
  actual_percentage: number;
  total_spend_amount: number;
  diversity_spend_amount: number;
  gap_amount: number;
  status: string;
  calculated_at: string | null;
}

interface Forecast {
  goal_id: string;
  period_key: string;
  elapsed_fraction: number;
  volatility: number;
  spend: { total_spend: number; diverse_spend: number; diverse_percentage: number };
  forecast: {
    projected_percentage: number;
    low_percentage: number;
    high_percentage: number;
    target_gap_percentage: number;
    risk: string;
    confidence: number;
  };
  recommended_actions: string[];
  generated_at: string;
}

interface Tender {
  id: string;
  requirement_name: string;
  rfx_id: string | null;
  min_participation_percentage: number;
  target_award_percentage: number;
  participation_percentage: number;
  award_percentage: number;
  enforce_on_award: boolean;
  status: string;
  waiver_reason: string;
}

interface Assessment {
  id: string;
  profile_id: string;
  assessment_date: string;
  overall_score: number;
  score_band: string;
  criteria_scores: Record<string, number>;
  gaps: Array<{ label: string; detail: string }>;
}

interface Dashboard {
  summary: Summary;
  top_profiles: Array<{ id: string; supplier_name: string; diversity_score: number; verification_status: string }>;
  upcoming_expiries: Array<{ id: string; certificate_number: string; expiry_date: string; state: string }>;
  goal_trend: Array<{ period_key: string; target_percentage: number; actual_percentage: number }>;
  goal_trend_slope: number;
  band_distribution: Record<string, number>;
}

type TabId = 'overview' | 'profiles' | 'certifications' | 'goals' | 'tenders' | 'assessments';

function statusTone(status: string): 'success' | 'warning' | 'danger' | 'info' | 'default' {
  if (status === 'verified' || status === 'achieved' || status === 'active') return 'success';
  if (status === 'pending' || status === 'expiring' || status === 'at_risk' || status === 'draft') return 'warning';
  if (status === 'expired' || status === 'rejected' || status === 'missed' || status === 'suspended') return 'danger';
  if (status === 'waived' || status === 'closed') return 'info';
  return 'default';
}

function pretty(value: string): string {
  return value.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

function percent(value: number): string {
  return `${Number(value || 0).toFixed(1)}%`;
}

export default function SupplierDiversityPage() {
  const [tab, setTab] = useState<TabId>('overview');
  const [loading, setLoading] = useState(true);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [certifications, setCertifications] = useState<Certification[]>([]);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [tenders, setTenders] = useState<Tender[]>([]);
  const [assessments, setAssessments] = useState<Assessment[]>([]);
  const [forecasts, setForecasts] = useState<Record<string, Forecast>>({});
  const [query, setQuery] = useState('');
  const [profileModal, setProfileModal] = useState(false);
  const [certModal, setCertModal] = useState(false);
  const [goalModal, setGoalModal] = useState(false);
  const [tenderModal, setTenderModal] = useState(false);
  const [assessmentProfile, setAssessmentProfile] = useState<Profile | null>(null);
  const [busy, setBusy] = useState(false);

  const [profileForm, setProfileForm] = useState({
    supplier_name: '',
    supplier_code: '',
    ownership_percentage: '51',
    categories: ['women_owned'] as string[],
    country: '',
    state: '',
    evidence_reference: '',
  });
  const [certForm, setCertForm] = useState({
    profile_id: '',
    certification_type: 'women_business_enterprise',
    certificate_number: '',
    issuing_body: '',
    issue_date: '',
    expiry_date: '',
    document_url: '',
  });
  const [goalForm, setGoalForm] = useState({
    period_key: String(new Date().getUTCFullYear()),
    period_type: 'annual',
    target_percentage: '20',
    target_amount: '',
    category: 'all',
  });
  const [tenderForm, setTenderForm] = useState({
    requirement_name: '',
    min_participation_percentage: '25',
    target_award_percentage: '20',
    enforce_on_award: false,
    invited_supplier_ids: '',
    diverse_participant_ids: '',
    diverse_awarded_ids: '',
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [s, d, p, c, g, t, a] = await Promise.all([
        apiGet<Summary>(`${BASE}/summary`),
        apiGet<Dashboard>(`${BASE}/dashboard`),
        apiGet<Profile[]>(`${BASE}/profiles`),
        apiGet<Certification[]>(`${BASE}/certifications`),
        apiGet<Goal[]>(`${BASE}/goals`),
        apiGet<Tender[]>(`${BASE}/tenders`),
        apiGet<Assessment[]>(`${BASE}/assessments`),
      ]);
      setSummary(s);
      setDashboard(d);
      setProfiles(p);
      setCertifications(c);
      setGoals(g);
      setTenders(t);
      setAssessments(a);
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Unable to load supplier diversity data'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const filteredProfiles = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return profiles;
    return profiles.filter(
      (p) =>
        p.supplier_name.toLowerCase().includes(term) ||
        p.profile_code.toLowerCase().includes(term) ||
        p.categories.some((c) => c.includes(term)),
    );
  }, [profiles, query]);

  async function run(action: () => Promise<unknown>, success: string) {
    setBusy(true);
    try {
      await action();
      toast.success(success);
      await load();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Operation failed'));
    } finally {
      setBusy(false);
    }
  }

  function toggleCategory(category: string) {
    setProfileForm((current) => ({
      ...current,
      categories: current.categories.includes(category)
        ? current.categories.filter((c) => c !== category)
        : [...current.categories, category],
    }));
  }

  function openCertModal(profileId?: string) {
    setCertForm((current) => ({ ...current, profile_id: profileId || profiles[0]?.id || '' }));
    setCertModal(true);
  }

  const tabs = [
    { id: 'overview', label: 'Overview' },
    { id: 'profiles', label: 'Supplier Profiles', count: profiles.length },
    { id: 'certifications', label: 'Certifications', count: certifications.length },
    { id: 'goals', label: 'Spend Goals', count: goals.length },
    { id: 'tenders', label: 'Tender Rules', count: tenders.length },
    { id: 'assessments', label: 'Assessments', count: assessments.length },
  ];

  if (loading) {
    return (
      <div className="space-y-4 p-6">
        <Skeleton className="h-10 w-1/3" />
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-6 p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Supplier Diversity</h1>
          <p className="mt-1 text-sm text-slate-500">
            Ownership claims, verified certifications, spend goals and tender participation in one governed programme.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" icon={<RefreshCw className="h-4 w-4" />} onClick={() => void load()} disabled={busy}>
            Refresh
          </Button>
          <Button
            variant="outline"
            icon={<ShieldCheck className="h-4 w-4" />}
            disabled={busy}
            onClick={() =>
              void run(() => apiPost(`${BASE}/certifications/sweep`, {}), 'Certification sweep completed')
            }
          >
            Run expiry sweep
          </Button>
          <Button icon={<Plus className="h-4 w-4" />} onClick={() => setProfileModal(true)}>
            New profile
          </Button>
        </div>
      </div>

      <Tabs tabs={tabs} activeTab={tab} onChange={(id) => setTab(id as TabId)} />

      {tab === 'overview' && (
        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Card>
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Verified suppliers</p>
              <p className="mt-2 text-3xl font-bold text-slate-900">{summary?.verified_profiles ?? 0}</p>
              <p className="mt-1 text-xs text-slate-500">of {summary?.total_profiles ?? 0} registered profiles</p>
            </Card>
            <Card>
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Diverse spend</p>
              <p className="mt-2 text-3xl font-bold text-slate-900">{percent(summary?.diverse_spend_percentage ?? 0)}</p>
              <p className="mt-1 text-xs text-slate-500">across all measured periods</p>
            </Card>
            <Card>
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Certification alerts</p>
              <p className="mt-2 text-3xl font-bold text-slate-900">{summary?.expiring_certifications ?? 0}</p>
              <p className="mt-1 text-xs text-slate-500">{summary?.expired_certifications ?? 0} already expired</p>
            </Card>
            <Card>
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Average score</p>
              <p className="mt-2 text-3xl font-bold text-slate-900">{percent(summary?.average_diversity_score ?? 0)}</p>
              <p className="mt-1 text-xs text-slate-500">{summary?.active_goals ?? 0} active goals</p>
            </Card>
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle><span className="inline-flex items-center gap-2"><Award className="h-4 w-4" />Top diversity scores</span></CardTitle>
              </CardHeader>
              {dashboard?.top_profiles?.length ? (
                <div className="space-y-3">
                  {dashboard.top_profiles.map((p) => (
                    <div key={p.id} className="flex items-center justify-between gap-3 text-sm">
                      <span className="truncate font-medium text-slate-800">{p.supplier_name}</span>
                      <div className="flex items-center gap-2">
                        <Badge tone={statusTone(p.verification_status)}>{pretty(p.verification_status)}</Badge>
                        <span className="w-12 text-right font-semibold tabular-nums">{percent(p.diversity_score)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <EmptyState title="No profiles yet" description="Register a diverse supplier to start scoring." />
              )}
            </Card>
            <Card>
              <CardHeader>
                <CardTitle><span className="inline-flex items-center gap-2"><CalendarClock className="h-4 w-4" />Certifications needing attention</span></CardTitle>
              </CardHeader>
              {dashboard?.upcoming_expiries?.length ? (
                <div className="space-y-3">
                  {dashboard.upcoming_expiries.map((c) => (
                    <div key={c.id} className="flex items-center justify-between gap-3 text-sm">
                      <span className="font-medium text-slate-800">{c.certificate_number}</span>
                      <div className="flex items-center gap-2">
                        <span className="tabular-nums text-slate-500">{c.expiry_date}</span>
                        <Badge tone={statusTone(c.state)}>{pretty(c.state)}</Badge>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <EmptyState title="All certifications current" description="No certificate is close to expiry." />
              )}
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle><span className="inline-flex items-center gap-2"><ChartNoAxesCombined className="h-4 w-4" />Goal attainment trend</span></CardTitle>
            </CardHeader>
            {dashboard?.goal_trend?.length ? (
              <div className="space-y-2">
                {dashboard.goal_trend.map((g) => (
                  <div key={g.period_key} className="grid grid-cols-[90px_1fr_90px] items-center gap-3 text-xs">
                    <span className="font-semibold text-slate-700">{g.period_key}</span>
                    <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-emerald-500"
                        style={{ width: `${Math.min(100, Math.max(0, g.actual_percentage || 0))}%` }}
                      />
                    </div>
                    <span className="text-right tabular-nums text-slate-600">
                      {percent(g.actual_percentage)} / {percent(g.target_percentage)}
                    </span>
                  </div>
                ))}
                <p className="pt-2 text-xs text-slate-500">
                  Twelve-period slope: <span className="font-semibold">{dashboard.goal_trend_slope}</span> percentage points per period.
                </p>
              </div>
            ) : (
              <EmptyState title="No goals configured" description="Create a spend goal to track diverse purchasing." />
            )}
          </Card>
        </div>
      )}

      {tab === 'profiles' && (
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <CardTitle><span className="inline-flex items-center gap-2"><Building2 className="h-4 w-4" />Diverse supplier register</span></CardTitle>
              <Input
                placeholder="Search supplier, code or category"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="w-64"
              />
            </div>
          </CardHeader>
          {filteredProfiles.length ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="py-2">Supplier</th>
                    <th>Categories</th>
                    <th>Ownership</th>
                    <th>Score</th>
                    <th>Verification</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredProfiles.map((p) => (
                    <tr key={p.id}>
                      <td className="py-3">
                        <div className="font-semibold text-slate-800">{p.supplier_name}</div>
                        <div className="text-xs text-slate-500">{p.profile_code}</div>
                      </td>
                      <td className="max-w-[220px]">
                        <div className="flex flex-wrap gap-1">
                          {p.categories.map((c) => <Badge key={c}>{pretty(c)}</Badge>)}
                        </div>
                      </td>
                      <td className="tabular-nums">{percent(p.ownership_percentage)}</td>
                      <td className="font-semibold tabular-nums">{percent(p.diversity_score)}</td>
                      <td><Badge tone={statusTone(p.verification_status)}>{pretty(p.verification_status)}</Badge></td>
                      <td>
                        <div className="flex flex-wrap gap-1">
                          <Button size="sm" variant="outline" onClick={() => openCertModal(p.id)}>Certify</Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setAssessmentProfile(p)}
                          >
                            Assess
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={busy || p.verification_status !== 'pending'}
                            onClick={() =>
                              void run(
                                () => apiPost(`${BASE}/profiles/${p.id}/verify`, {
                                  status: 'verified',
                                  evidence_reference: p.evidence_reference || 'Independent evidence reviewed',
                                }),
                                'Profile verified',
                              )
                            }
                          >
                            Verify
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState
              title="No diverse suppliers registered"
              description="Add a supplier with a verified ownership claim to begin."
              action={{ label: 'New profile', onClick: () => setProfileModal(true) }}
            />
          )}
        </Card>
      )}

      {tab === 'certifications' && (
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <CardTitle><span className="inline-flex items-center gap-2"><FileCheck2 className="h-4 w-4" />Certification ledger</span></CardTitle>
              <Button size="sm" icon={<Plus className="h-4 w-4" />} onClick={() => openCertModal()}>Add certificate</Button>
            </div>
          </CardHeader>
          {certifications.length ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="py-2">Certificate</th>
                    <th>Type</th>
                    <th>Issuing body</th>
                    <th>Validity</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {certifications.map((c) => (
                    <tr key={c.id}>
                      <td className="py-3 font-semibold text-slate-800">{c.certificate_number}</td>
                      <td>{pretty(c.certification_type)}</td>
                      <td>{c.issuing_body || '—'}</td>
                      <td className="tabular-nums text-slate-600">{c.issue_date} → {c.expiry_date}</td>
                      <td><Badge tone={statusTone(c.verification_status)}>{pretty(c.verification_status)}</Badge></td>
                      <td>
                        <div className="flex gap-1">
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={busy || c.verification_status !== 'pending'}
                            onClick={() =>
                              void run(
                                () => apiPost(`${BASE}/certifications/${c.id}/verify`, { status: 'verified' }),
                                'Certificate verified',
                              )
                            }
                          >
                            Verify
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={busy}
                            onClick={() =>
                              void run(
                                () => apiDelete(`${BASE}/certifications/${c.id}`),
                                'Certificate removed',
                              )
                            }
                          >
                            Remove
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState
              title="No certifications recorded"
              description="Attach and independently verify supplier certificates."
              action={{ label: 'Add certificate', onClick: () => openCertModal() }}
            />
          )}
        </Card>
      )}

      {tab === 'goals' && (
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <CardTitle><span className="inline-flex items-center gap-2"><Target className="h-4 w-4" />Diverse spend goals</span></CardTitle>
              <div className="flex gap-2">
                <Button size="sm" variant="outline" icon={<RefreshCw className="h-4 w-4" />} disabled={busy}
                  onClick={() => void run(() => apiPost(`${BASE}/goals/recalculate`, {}), 'Goals recalculated from purchase orders')}>
                  Recalculate all
                </Button>
                <Button size="sm" icon={<Plus className="h-4 w-4" />} onClick={() => setGoalModal(true)}>New goal</Button>
              </div>
            </div>
          </CardHeader>
          {goals.length ? (
            <div className="space-y-3">
              {goals.map((g) => (
                <div key={g.id} className="rounded-lg border border-slate-200 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="font-semibold text-slate-800">{g.period_key} · {pretty(g.category)}</p>
                      <p className="text-xs text-slate-500">
                        Target {percent(g.target_percentage)} · Achieved {percent(g.actual_percentage)} · Gap {g.gap_amount.toFixed(2)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge tone={statusTone(g.status)}>{pretty(g.status)}</Badge>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={busy}
                        onClick={() => void run(() => apiPost(`${BASE}/goals/${g.id}/calculate`, {}), 'Goal recalculated')}
                      >
                        Calculate
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={busy}
                        onClick={() =>
                          void run(async () => {
                            const result = await apiGet<Forecast>(`${BASE}/goals/${g.id}/forecast`);
                            setForecasts((current) => ({ ...current, [g.id]: result }));
                          }, 'Forecast generated')
                        }
                      >
                        Forecast
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={busy || g.status === 'closed'}
                        onClick={() => void run(() => apiPatch(`${BASE}/goals/${g.id}/status`, { status: 'active' }), 'Goal activated')}
                      >
                        Activate
                      </Button>
                    </div>
                  </div>
                  <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-emerald-500"
                      style={{ width: `${Math.min(100, Math.max(0, g.actual_percentage))}%` }}
                    />
                  </div>
                  <p className="mt-2 text-xs text-slate-500">
                    Diverse spend {g.diversity_spend_amount.toFixed(2)} of {g.total_spend_amount.toFixed(2)}
                    {g.calculated_at ? ` · calculated ${new Date(g.calculated_at).toLocaleString()}` : ''}
                  </p>
                  {forecasts[g.id] && (
                    <div className="mt-3 rounded-md border border-slate-200 bg-slate-50 p-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone={statusTone(forecasts[g.id].forecast.risk)}>
                          {pretty(forecasts[g.id].forecast.risk)}
                        </Badge>
                        <span className="text-sm font-semibold text-slate-800">
                          Projected {percent(forecasts[g.id].forecast.projected_percentage)}
                        </span>
                        <span className="text-xs text-slate-500">
                          range {percent(forecasts[g.id].forecast.low_percentage)} – {percent(forecasts[g.id].forecast.high_percentage)}
                        </span>
                        <span className="text-xs text-slate-500">
                          {percent(forecasts[g.id].elapsed_fraction * 100)} of period observed ·
                          volatility {percent(forecasts[g.id].volatility)} ·
                          confidence {percent(forecasts[g.id].forecast.confidence * 100)}
                        </span>
                      </div>
                      <ul className="mt-2 list-inside list-disc text-xs text-slate-600">
                        {forecasts[g.id].recommended_actions.map((action) => <li key={action}>{action}</li>)}
                      </ul>
                    </div>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <EmptyState
              title="No spend goals"
              description="Set a participation target for a period and category."
              action={{ label: 'New goal', onClick: () => setGoalModal(true) }}
            />
          )}
        </Card>
      )}

      {tab === 'tenders' && (
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <CardTitle><span className="inline-flex items-center gap-2"><BadgeCheck className="h-4 w-4" />Tender participation rules</span></CardTitle>
              <Button size="sm" icon={<Plus className="h-4 w-4" />} onClick={() => setTenderModal(true)}>New rule</Button>
            </div>
          </CardHeader>
          {tenders.length ? (
            <div className="space-y-3">
              {tenders.map((t) => (
                <div key={t.id} className="rounded-lg border border-slate-200 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="font-semibold text-slate-800">{t.requirement_name}</p>
                      <p className="text-xs text-slate-500">
                        Participation {percent(t.participation_percentage)} / {percent(t.min_participation_percentage)} ·
                        Award {percent(t.award_percentage)} / {percent(t.target_award_percentage)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {t.enforce_on_award && <Badge tone="info">Enforced on award</Badge>}
                      <Badge tone={statusTone(t.status)}>{pretty(t.status)}</Badge>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={busy || t.status !== 'active'}
                        onClick={() =>
                          void run(
                            () => apiPatch(`${BASE}/tenders/${t.id}/status`, { status: 'waived', reason: 'Approved commercial exception' }),
                            'Requirement waived',
                          )
                        }
                      >
                        Waive
                      </Button>
                    </div>
                  </div>
                  {t.waiver_reason && <p className="mt-2 text-xs text-slate-500">Waiver: {t.waiver_reason}</p>}
                </div>
              ))}
            </div>
          ) : (
            <EmptyState
              title="No tender rules"
              description="Require a minimum diverse participation before an award is released."
              action={{ label: 'New rule', onClick: () => setTenderModal(true) }}
            />
          )}
        </Card>
      )}

      {tab === 'assessments' && (
        <Card>
          <CardHeader>
            <CardTitle><span className="inline-flex items-center gap-2"><ShieldCheck className="h-4 w-4" />Supplier assessments</span></CardTitle>
          </CardHeader>
          {assessments.length ? (
            <div className="space-y-3">
              {assessments.map((a) => (
                <div key={a.id} className="rounded-lg border border-slate-200 p-4">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="font-semibold text-slate-800">{a.assessment_date}</p>
                      <p className="text-xs text-slate-500">Profile {a.profile_id.slice(0, 8)}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge tone={statusTone(a.score_band)}>{pretty(a.score_band)}</Badge>
                      <span className="text-lg font-bold tabular-nums">{percent(a.overall_score)}</span>
                    </div>
                  </div>
                  <div className="mt-3 grid gap-3 sm:grid-cols-4">
                    {Object.entries(a.criteria_scores || {}).map(([key, value]) => (
                      <div key={key} className="rounded bg-slate-50 p-2">
                        <p className="text-xs text-slate-500">{pretty(key)}</p>
                        <p className="font-semibold tabular-nums">{percent(value)}</p>
                      </div>
                    ))}
                  </div>
                  {a.gaps?.length > 0 && (
                    <ul className="mt-3 list-inside list-disc text-xs text-slate-600">
                      {a.gaps.map((gap) => <li key={gap.label}>{gap.label}: {gap.detail}</li>)}
                    </ul>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <EmptyState title="No assessments" description="Score a supplier profile to record an evidence-backed assessment." />
          )}
        </Card>
      )}

      <Modal isOpen={profileModal} onClose={() => setProfileModal(false)} title="Register diverse supplier" size="lg">
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Supplier name" value={profileForm.supplier_name}
              onChange={(e) => setProfileForm({ ...profileForm, supplier_name: e.target.value })} required />
            <Input label="Supplier code" value={profileForm.supplier_code}
              onChange={(e) => setProfileForm({ ...profileForm, supplier_code: e.target.value })} />
            <Input label="Diverse ownership (%)" type="number" min={1} max={100}
              value={profileForm.ownership_percentage}
              onChange={(e) => setProfileForm({ ...profileForm, ownership_percentage: e.target.value })} />
            <Input label="Country" value={profileForm.country}
              onChange={(e) => setProfileForm({ ...profileForm, country: e.target.value })} />
            <Input label="State / region" value={profileForm.state}
              onChange={(e) => setProfileForm({ ...profileForm, state: e.target.value })} />
            <Input label="Evidence reference" value={profileForm.evidence_reference}
              onChange={(e) => setProfileForm({ ...profileForm, evidence_reference: e.target.value })} />
          </div>
          <div>
            <p className="mb-2 text-xs font-semibold text-slate-700">Recognised categories</p>
            <div className="flex flex-wrap gap-2">
              {CATEGORIES.map((category) => (
                <label key={category} className="flex cursor-pointer items-center gap-1.5 rounded border border-slate-200 px-2 py-1 text-xs">
                  <input
                    type="checkbox"
                    checked={profileForm.categories.includes(category)}
                    onChange={() => toggleCategory(category)}
                  />
                  {pretty(category)}
                </label>
              ))}
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setProfileModal(false)}>Cancel</Button>
            <Button disabled={busy} onClick={() =>
              void run(async () => {
                await apiPost(`${BASE}/profiles`, {
                  ...profileForm,
                  ownership_percentage: Number(profileForm.ownership_percentage),
                });
                setProfileModal(false);
                setProfileForm({ ...profileForm, supplier_name: '', supplier_code: '', evidence_reference: '' });
              }, 'Supplier profile registered')
            }>Register</Button>
          </div>
        </div>
      </Modal>

      <Modal isOpen={certModal} onClose={() => setCertModal(false)} title="Add certification" size="lg">
        <div className="space-y-4">
          <Select label="Supplier profile" value={certForm.profile_id}
            onChange={(e) => setCertForm({ ...certForm, profile_id: e.target.value })}
            options={profiles.map((p) => ({ value: p.id, label: p.supplier_name }))} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Select label="Certification type" value={certForm.certification_type}
              onChange={(e) => setCertForm({ ...certForm, certification_type: e.target.value })}
              options={CERTIFICATION_TYPES.map((type) => ({ value: type, label: pretty(type) }))} />
            <Input label="Certificate number" value={certForm.certificate_number}
              onChange={(e) => setCertForm({ ...certForm, certificate_number: e.target.value })} required />
            <Input label="Issuing body" value={certForm.issuing_body}
              onChange={(e) => setCertForm({ ...certForm, issuing_body: e.target.value })} />
            <Input label="Issue date" type="date" value={certForm.issue_date}
              onChange={(e) => setCertForm({ ...certForm, issue_date: e.target.value })} required />
            <Input label="Expiry date" type="date" value={certForm.expiry_date}
              onChange={(e) => setCertForm({ ...certForm, expiry_date: e.target.value })} required />
            <Input label="Document URL" value={certForm.document_url}
              onChange={(e) => setCertForm({ ...certForm, document_url: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setCertModal(false)}>Cancel</Button>
            <Button disabled={busy} onClick={() =>
              void run(async () => {
                await apiPost(`${BASE}/certifications`, certForm);
                setCertModal(false);
                setCertForm({ ...certForm, certificate_number: '', issuing_body: '', issue_date: '', expiry_date: '' });
              }, 'Certificate added — independent verification required')
            }>Add certificate</Button>
          </div>
        </div>
      </Modal>

      <Modal isOpen={goalModal} onClose={() => setGoalModal(false)} title="Create spend goal" size="md">
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Period key" value={goalForm.period_key} helperText="e.g. 2026, 2026-Q2 or 2026-05"
              onChange={(e) => setGoalForm({ ...goalForm, period_key: e.target.value })} required />
            <Select label="Period type" value={goalForm.period_type}
              onChange={(e) => setGoalForm({ ...goalForm, period_type: e.target.value })}
              options={[
                { value: 'annual', label: 'Annual' },
                { value: 'quarterly', label: 'Quarterly' },
                { value: 'monthly', label: 'Monthly' },
              ]} />
            <Input label="Target percentage" type="number" min={0.01} max={100} value={goalForm.target_percentage}
              onChange={(e) => setGoalForm({ ...goalForm, target_percentage: e.target.value })} required />
            <Input label="Target amount (optional)" type="number" min={0} value={goalForm.target_amount}
              onChange={(e) => setGoalForm({ ...goalForm, target_amount: e.target.value })} />
            <Input label="Category" value={goalForm.category} onChange={(e) => setGoalForm({ ...goalForm, category: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setGoalModal(false)}>Cancel</Button>
            <Button disabled={busy} onClick={() =>
              void run(async () => {
                await apiPost(`${BASE}/goals`, {
                  ...goalForm,
                  target_percentage: Number(goalForm.target_percentage),
                  target_amount: goalForm.target_amount ? Number(goalForm.target_amount) : 0,
                });
                setGoalModal(false);
              }, 'Spend goal created')
            }>Create goal</Button>
          </div>
        </div>
      </Modal>

      <Modal isOpen={tenderModal} onClose={() => setTenderModal(false)} title="Create tender participation rule" size="lg">
        <div className="space-y-4">
          <Input label="Requirement name" value={tenderForm.requirement_name}
            onChange={(e) => setTenderForm({ ...tenderForm, requirement_name: e.target.value })} required />
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Minimum participation (%)" type="number" min={0} max={100}
              value={tenderForm.min_participation_percentage}
              onChange={(e) => setTenderForm({ ...tenderForm, min_participation_percentage: e.target.value })} />
            <Input label="Target award share (%)" type="number" min={0} max={100}
              value={tenderForm.target_award_percentage}
              onChange={(e) => setTenderForm({ ...tenderForm, target_award_percentage: e.target.value })} />
          </div>
          <Textarea label="Invited supplier IDs (comma separated)" rows={2} value={tenderForm.invited_supplier_ids}
            onChange={(e) => setTenderForm({ ...tenderForm, invited_supplier_ids: e.target.value })} />
          <Textarea label="Diverse participant IDs (comma separated)" rows={2} value={tenderForm.diverse_participant_ids}
            onChange={(e) => setTenderForm({ ...tenderForm, diverse_participant_ids: e.target.value })} />
          <Textarea label="Diverse awarded IDs (comma separated)" rows={2} value={tenderForm.diverse_awarded_ids}
            onChange={(e) => setTenderForm({ ...tenderForm, diverse_awarded_ids: e.target.value })} />
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" checked={tenderForm.enforce_on_award}
              onChange={(e) => setTenderForm({ ...tenderForm, enforce_on_award: e.target.checked })} />
            Enforce before award release
          </label>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setTenderModal(false)}>Cancel</Button>
            <Button disabled={busy} onClick={() =>
              void run(async () => {
                const ids = (value: string) => value.split(',').map((v) => v.trim()).filter(Boolean);
                await apiPost(`${BASE}/tenders`, {
                  requirement_name: tenderForm.requirement_name,
                  min_participation_percentage: Number(tenderForm.min_participation_percentage),
                  target_award_percentage: Number(tenderForm.target_award_percentage),
                  enforce_on_award: tenderForm.enforce_on_award,
                  invited_supplier_ids: ids(tenderForm.invited_supplier_ids),
                  diverse_participant_ids: ids(tenderForm.diverse_participant_ids),
                  diverse_awarded_ids: ids(tenderForm.diverse_awarded_ids),
                });
                setTenderModal(false);
              }, 'Tender rule created')
            }>Create rule</Button>
          </div>
        </div>
      </Modal>

      <Modal isOpen={Boolean(assessmentProfile)} onClose={() => setAssessmentProfile(null)} title="Assess supplier" size="sm">
        {assessmentProfile && (
          <div className="space-y-4">
            <p className="text-sm text-slate-600">
              Score <span className="font-semibold">{assessmentProfile.supplier_name}</span> against ownership, certification, transparency and supplier-base resilience.
            </p>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setAssessmentProfile(null)}>Cancel</Button>
              <Button disabled={busy} onClick={() =>
                void run(async () => {
                  await apiPost(`${BASE}/assessments`, { profile_id: assessmentProfile.id });
                  setAssessmentProfile(null);
                }, 'Assessment recorded')
              }>Run assessment</Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
