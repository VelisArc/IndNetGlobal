'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  BadgeCheck,
  FileCheck2,
  RefreshCw,
  ShieldCheck,
  ClipboardList,
} from '@/components/icons/lucide-fallback';
import { apiGet, apiPatch, apiPost, apiErrorMessage } from '@/lib/api';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Modal } from '@/components/ui/modal';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { EmptyState } from '@/components/ui/empty-state';
import { Toaster, toast } from 'sonner';

type Tab = 'overview' | 'codes' | 'assessments' | 'findings' | 'audits';

interface Code {
  id: string;
  version: string;
  title: string;
  status: string;
  clauses: Array<{ id: string; title: string; category: string; mandatory: boolean }>;
  effective_from: string | null;
  created_at: string;
}

interface Assessment {
  id: string;
  supplier_id: string;
  title: string;
  assessment_type: string;
  status: string;
  score: number | string;
  risk_band: string;
  created_at: string;
}

interface Finding {
  id: string;
  supplier_id: string;
  category: string;
  severity: string;
  description: string;
  status: string;
  due_date: string | null;
  created_at: string;
}

interface Audit {
  id: string;
  supplier_id: string;
  audit_type: string;
  status: string;
  scheduled_at: string;
  auditor_name: string | null;
  conclusion: string | null;
}

interface Dashboard {
  codes: { total: number; published: number; draft: number; current_version: string | null };
  acknowledgement: { suppliers: number; acknowledged: number; coverage_percent: number | string };
  assessments: {
    total: number;
    final: number;
    average_score: number;
    by_band: Record<string, number>;
  };
  findings: { total: number; open: number; critical: number; overdue: number };
  audits: { total: number; planned: number; in_progress: number; completed: number };
}

const BAND_TONE: Record<string, 'success' | 'secondary' | 'warning' | 'destructive'> = {
  low: 'success',
  moderate: 'secondary',
  elevated: 'warning',
  high: 'destructive',
  critical: 'destructive',
};

const n = (v: unknown): number => {
  const x = Number(v);
  return Number.isFinite(x) ? x : 0;
};

const shortDate = (v?: string | null) =>
  v ? new Date(v).toISOString().slice(0, 10) : '—';

export default function EthicalSourcingPage() {
  const [tab, setTab] = useState<Tab>('overview');
  const [loading, setLoading] = useState(true);
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [codes, setCodes] = useState<Code[]>([]);
  const [assessments, setAssessments] = useState<Assessment[]>([]);
  const [findings, setFindings] = useState<Finding[]>([]);
  const [audits, setAudits] = useState<Audit[]>([]);
  const [modal, setModal] = useState<null | 'code' | 'assessment' | 'finding' | 'audit'>(null);

  const [codeForm, setCodeForm] = useState({ version: '', title: '', description: '' });
  const [assessmentForm, setAssessmentForm] = useState({
    supplier_id: '',
    title: '',
    assessment_type: 'onboarding',
    score: '80',
    weight: '1',
  });
  const [findingForm, setFindingForm] = useState({
    supplier_id: '',
    category: 'labor',
    severity: 'major',
    description: '',
    due_date: '',
  });
  const [auditForm, setAuditForm] = useState({
    supplier_id: '',
    audit_type: 'desk',
    scheduled_at: '',
    auditor_name: '',
    scope: '',
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [dash, c, a, f, au] = await Promise.all([
        apiGet<Dashboard>('/private/ethical-sourcing/dashboard'),
        apiGet<Code[]>('/private/ethical-sourcing/codes'),
        apiGet<Assessment[]>('/private/ethical-sourcing/assessments'),
        apiGet<Finding[]>('/private/ethical-sourcing/findings'),
        apiGet<Audit[]>('/private/ethical-sourcing/audits'),
      ]);
      setDashboard(dash);
      setCodes(c ?? []);
      setAssessments(a ?? []);
      setFindings(f ?? []);
      setAudits(au ?? []);
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Unable to load ethical sourcing data'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const run = async (action: () => Promise<unknown>, success: string) => {
    try {
      await action();
      toast.success(success);
      setModal(null);
      await load();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Operation failed'));
    }
  };

  const createCode = () =>
    run(
      () =>
        apiPost('/private/ethical-sourcing/codes', {
          ...codeForm,
          clauses: [
            {
              id: 'labor',
              title: 'Fair labour practices',
              requirement: 'No forced, bonded or child labour; freely chosen employment.',
              category: 'labor',
              mandatory: true,
            },
            {
              id: 'anti_corruption',
              title: 'Anti-corruption',
              requirement: 'Zero tolerance for bribery, kickbacks and facilitation payments.',
              category: 'anti_corruption',
              mandatory: true,
            },
          ],
        }),
      'Draft code created',
    );

  const createAssessment = () =>
    run(
      () =>
        apiPost('/private/ethical-sourcing/assessments', {
          ...assessmentForm,
          dimensions: [
            {
              category: 'labor',
              score: n(assessmentForm.score),
              weight: n(assessmentForm.weight),
            },
          ],
        }),
      'Assessment created',
    );

  const createFinding = () =>
    run(
      () => apiPost('/private/ethical-sourcing/findings', findingForm),
      'Finding raised',
    );

  const createAudit = () =>
    run(
      () =>
        apiPost('/private/ethical-sourcing/audits', {
          ...auditForm,
          scheduled_at: new Date(auditForm.scheduled_at).toISOString(),
        }),
      'Audit planned',
    );

  return (
    <div className="space-y-6 p-6">
      <Toaster richColors />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Ethical Sourcing</h1>
          <p className="text-sm text-muted-foreground">
            Supplier code of conduct, acknowledgements, risk assessments, findings and audits.
          </p>
        </div>
        <Button variant="outline" onClick={() => void load()} disabled={loading}>
          <RefreshCw className={`mr-2 h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </Button>
      </div>

      <div className="flex flex-wrap gap-2">
        {(['overview', 'codes', 'assessments', 'findings', 'audits'] as Tab[]).map((item) => (
          <Button
            key={item}
            size="sm"
            variant={tab === item ? 'primary' : 'outline'}
            onClick={() => setTab(item)}
          >
            {item[0].toUpperCase() + item.slice(1)}
          </Button>
        ))}
      </div>

      {tab === 'overview' && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            icon={<FileCheck2 className="h-5 w-5" />}
            label="Current code"
            value={dashboard?.codes.current_version ?? '—'}
            hint={`${n(dashboard?.codes.published)} published / ${n(dashboard?.codes.total)} total`}
          />
          <StatCard
            icon={<BadgeCheck className="h-5 w-5" />}
            label="Acknowledgement coverage"
            value={`${n(dashboard?.acknowledgement.coverage_percent)}%`}
            hint={`${n(dashboard?.acknowledgement.acknowledged)} of ${n(dashboard?.acknowledgement.suppliers)} suppliers`}
          />
          <StatCard
            icon={<ShieldCheck className="h-5 w-5" />}
            label="Average assessment"
            value={`${n(dashboard?.assessments.average_score)} / 100`}
            hint={`${n(dashboard?.assessments.final)} finalised · ${n(dashboard?.assessments.by_band?.critical)} critical`}
          />
          <StatCard
            icon={<AlertTriangle className="h-5 w-5" />}
            label="Open / overdue findings"
            value={`${n(dashboard?.findings.open)} / ${n(dashboard?.findings.overdue)}`}
            hint={`${n(dashboard?.findings.critical)} critical · ${n(dashboard?.audits.in_progress)} audits running`}
          />
        </div>
      )}

      {tab === 'codes' && (
        <Section
          title="Codes of conduct"
          action={<Button size="sm" onClick={() => setModal('code')}>New code</Button>}
        >
          {codes.length === 0 ? (
            <EmptyState title="No codes yet" description="Create a versioned supplier code of conduct." />
          ) : (
            <div className="space-y-3">
              {codes.map((code) => (
                <Card key={code.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-medium">{code.title}</span>
                      <Badge variant="outline">v{code.version}</Badge>
                      <Badge>{code.status}</Badge>
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {code.clauses.length} clauses · effective {shortDate(code.effective_from)}
                    </p>
                  </div>
                  {code.status === 'draft' && (
                    <Button
                      size="sm"
                      onClick={() =>
                        run(
                          () =>
                            apiPost(`/private/ethical-sourcing/codes/${code.id}/publish`, {}),
                          'Code published',
                        )
                      }
                    >
                      Publish
                    </Button>
                  )}
                </Card>
              ))}
            </div>
          )}
        </Section>
      )}

      {tab === 'assessments' && (
        <Section
          title="Supplier assessments"
          action={<Button size="sm" onClick={() => setModal('assessment')}>New assessment</Button>}
        >
          {assessments.length === 0 ? (
            <EmptyState title="No assessments yet" description="Score a supplier against the code." />
          ) : (
            <div className="space-y-2">
              {assessments.map((item) => (
                <Card key={item.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium">{item.title}</span>
                      <Badge variant={BAND_TONE[item.risk_band] ?? 'secondary'}>{item.risk_band}</Badge>
                      <Badge variant="outline">{item.status}</Badge>
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Supplier {item.supplier_id.slice(0, 8)} · {n(item.score)} / 100 · {shortDate(item.created_at)}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    {item.status === 'draft' && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          run(
                            () =>
                              apiPost(`/private/ethical-sourcing/assessments/${item.id}/submit`, {}),
                            'Submitted for review',
                          )
                        }
                      >
                        Submit
                      </Button>
                    )}
                    {item.status === 'in_review' && (
                      <Button
                        size="sm"
                        onClick={() =>
                          run(
                            () =>
                              apiPost(`/private/ethical-sourcing/assessments/${item.id}/finalize`, {}),
                            'Assessment finalised',
                          )
                        }
                      >
                        Finalise
                      </Button>
                    )}
                  </div>
                </Card>
              ))}
            </div>
          )}
        </Section>
      )}

      {tab === 'findings' && (
        <Section
          title="Non-conformance findings"
          action={<Button size="sm" onClick={() => setModal('finding')}>Raise finding</Button>}
        >
          {findings.length === 0 ? (
            <EmptyState title="No findings" description="Record and remediate supplier non-conformances." />
          ) : (
            <div className="space-y-2">
              {findings.map((item) => (
                <Card key={item.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                  <div className="max-w-2xl">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant={item.severity === 'critical' ? 'destructive' : 'outline'}>
                        {item.severity}
                      </Badge>
                      <Badge>{item.status}</Badge>
                      <span className="text-xs text-muted-foreground">{item.category}</span>
                    </div>
                    <p className="mt-1 text-sm">{item.description}</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Supplier {item.supplier_id.slice(0, 8)} · due {shortDate(item.due_date)}
                    </p>
                  </div>
                  <Select
                    value=""
                    onChange={(event) => {
                      const status = event.target.value;
                      if (!status) return;
                      void run(
                        () =>
                          apiPost(`/private/ethical-sourcing/findings/${item.id}/advance`, {
                            status,
                            root_cause: 'Root cause recorded during remediation review.',
                            corrective_action: 'Corrective action plan agreed with supplier.',
                          }),
                        `Finding moved to ${status}`,
                      );
                    }}
                  >
                    <option value="">Advance…</option>
                    <option value="root_cause">Root cause</option>
                    <option value="corrective_action">Corrective action</option>
                    <option value="verified">Verified</option>
                    <option value="closed">Closed</option>
                    <option value="waived">Waived</option>
                  </Select>
                </Card>
              ))}
            </div>
          )}
        </Section>
      )}

      {tab === 'audits' && (
        <Section
          title="Ethics audits"
          action={<Button size="sm" onClick={() => setModal('audit')}>Plan audit</Button>}
        >
          {audits.length === 0 ? (
            <EmptyState title="No audits" description="Schedule desk, on-site or third-party audits." />
          ) : (
            <div className="space-y-2">
              {audits.map((audit) => (
                <Card key={audit.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium capitalize">{audit.audit_type} audit</span>
                      <Badge>{audit.status}</Badge>
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Supplier {audit.supplier_id.slice(0, 8)} · {shortDate(audit.scheduled_at)} ·{' '}
                      {audit.auditor_name || 'Unassigned'}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    {audit.status === 'planned' && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          run(
                            () =>
                              apiPatch(`/private/ethical-sourcing/audits/${audit.id}`, {
                                status: 'in_progress',
                              }),
                            'Audit started',
                          )
                        }
                      >
                        Start
                      </Button>
                    )}
                    {audit.status === 'in_progress' && (
                      <Button
                        size="sm"
                        onClick={() =>
                          run(
                            () =>
                              apiPatch(`/private/ethical-sourcing/audits/${audit.id}`, {
                                status: 'completed',
                                conclusion: 'Audit completed; findings recorded against the supplier.',
                              }),
                            'Audit completed',
                          )
                        }
                      >
                        Complete
                      </Button>
                    )}
                  </div>
                </Card>
              ))}
            </div>
          )}
        </Section>
      )}

      <Modal isOpen={modal === 'code'} onClose={() => setModal(null)} title="New code of conduct">
        <div className="space-y-3">
          <Input placeholder="Version (e.g. 2026.1)" value={codeForm.version} onChange={(e) => setCodeForm({ ...codeForm, version: e.target.value })} />
          <Input placeholder="Title" value={codeForm.title} onChange={(e) => setCodeForm({ ...codeForm, title: e.target.value })} />
          <Textarea placeholder="Description" value={codeForm.description} onChange={(e) => setCodeForm({ ...codeForm, description: e.target.value })} />
          <Button onClick={() => void createCode()}>Create draft</Button>
        </div>
      </Modal>

      <Modal isOpen={modal === 'assessment'} onClose={() => setModal(null)} title="New supplier assessment">
        <div className="space-y-3">
          <Input placeholder="Supplier ID" value={assessmentForm.supplier_id} onChange={(e) => setAssessmentForm({ ...assessmentForm, supplier_id: e.target.value })} />
          <Input placeholder="Assessment title" value={assessmentForm.title} onChange={(e) => setAssessmentForm({ ...assessmentForm, title: e.target.value })} />
          <Select value={assessmentForm.assessment_type} onChange={(e) => setAssessmentForm({ ...assessmentForm, assessment_type: e.target.value })}>
            <option value="onboarding">Onboarding</option>
            <option value="annual">Annual</option>
            <option value="audit">Audit</option>
            <option value="complaint">Complaint</option>
            <option value="remediation">Remediation</option>
          </Select>
          <Input type="number" placeholder="Labour score (0-100)" value={assessmentForm.score} onChange={(e) => setAssessmentForm({ ...assessmentForm, score: e.target.value })} />
          <Button onClick={() => void createAssessment()}>Create assessment</Button>
        </div>
      </Modal>

      <Modal isOpen={modal === 'finding'} onClose={() => setModal(null)} title="Raise a finding">
        <div className="space-y-3">
          <Input placeholder="Supplier ID" value={findingForm.supplier_id} onChange={(e) => setFindingForm({ ...findingForm, supplier_id: e.target.value })} />
          <Select value={findingForm.category} onChange={(e) => setFindingForm({ ...findingForm, category: e.target.value })}>
            {['labor', 'health_safety', 'environment', 'anti_corruption', 'human_rights', 'data_privacy', 'traceability', 'other'].map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </Select>
          <Select value={findingForm.severity} onChange={(e) => setFindingForm({ ...findingForm, severity: e.target.value })}>
            {['observation', 'minor', 'major', 'critical'].map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </Select>
          <Textarea placeholder="Description" value={findingForm.description} onChange={(e) => setFindingForm({ ...findingForm, description: e.target.value })} />
          <Input type="date" value={findingForm.due_date} onChange={(e) => setFindingForm({ ...findingForm, due_date: e.target.value })} />
          <Button onClick={() => void createFinding()}>Raise finding</Button>
        </div>
      </Modal>

      <Modal isOpen={modal === 'audit'} onClose={() => setModal(null)} title="Plan an audit">
        <div className="space-y-3">
          <Input placeholder="Supplier ID" value={auditForm.supplier_id} onChange={(e) => setAuditForm({ ...auditForm, supplier_id: e.target.value })} />
          <Select value={auditForm.audit_type} onChange={(e) => setAuditForm({ ...auditForm, audit_type: e.target.value })}>
            <option value="desk">Desk</option>
            <option value="onsite">On-site</option>
            <option value="third_party">Third party</option>
          </Select>
          <Input type="datetime-local" value={auditForm.scheduled_at} onChange={(e) => setAuditForm({ ...auditForm, scheduled_at: e.target.value })} />
          <Input placeholder="Auditor name" value={auditForm.auditor_name} onChange={(e) => setAuditForm({ ...auditForm, auditor_name: e.target.value })} />
          <Textarea placeholder="Scope" value={auditForm.scope} onChange={(e) => setAuditForm({ ...auditForm, scope: e.target.value })} />
          <Button onClick={() => void createAudit()}>Plan audit</Button>
        </div>
      </Modal>
    </div>
  );
}

function StatCard({ icon, label, value, hint }: { icon: React.ReactNode; label: string; value: string; hint: string }) {
  return (
    <Card className="p-4">
      <div className="flex items-center gap-2 text-muted-foreground">
        {icon}
        <span className="text-xs font-medium uppercase tracking-wide">{label}</span>
      </div>
      <div className="mt-3 text-2xl font-semibold">{value}</div>
      <div className="mt-1 text-xs text-muted-foreground">{hint}</div>
    </Card>
  );
}

function Section({ title, action, children }: { title: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-lg font-semibold">
          <ClipboardList className="h-5 w-5" /> {title}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}
