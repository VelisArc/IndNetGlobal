'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  Brain,
  CheckCircle2,
  FileSignature,
  FileText,
  ListChecks,
  Plus,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Wallet,
} from '@/components/icons/lucide-fallback';
import { apiErrorMessage, apiGet, apiPatch, apiPost } from '@/lib/api';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { Select } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';

const BASE = '/private/generative-contract-intelligence';

const CONTRACT_TYPES = [
  { value: 'msa', label: 'Master Service Agreement' },
  { value: 'nda', label: 'NDA' },
  { value: 'sow', label: 'Statement of Work' },
  { value: 'purchase_agreement', label: 'Purchase Agreement' },
  { value: 'supplier_agreement', label: 'Supplier Agreement' },
  { value: 'service_agreement', label: 'Service Agreement' },
  { value: 'license_agreement', label: 'License Agreement' },
  { value: 'partnership_agreement', label: 'Partnership Agreement' },
  { value: 'employment_agreement', label: 'Employment Agreement' },
  { value: 'consulting_agreement', label: 'Consulting Agreement' },
  { value: 'lease_agreement', label: 'Lease Agreement' },
  { value: 'loan_agreement', label: 'Loan Agreement' },
  { value: 'insurance_policy', label: 'Insurance Policy' },
  { value: 'custom', label: 'Custom' },
];

const CONTRACT_STATUSES = [
  'draft',
  'under_review',
  'negotiation',
  'approved',
  'signed',
  'active',
  'expired',
  'terminated',
  'archived',
  'rejected',
];

const RISK_LEVELS = ['critical', 'high', 'medium', 'low', 'negligible'];

const ANALYSIS_TYPES = [
  { value: 'full', label: 'Full' },
  { value: 'risk', label: 'Risk' },
  { value: 'compliance', label: 'Compliance' },
  { value: 'benchmark', label: 'Benchmark' },
  { value: 'negotiation_prep', label: 'Negotiation prep' },
];

type TabId = 'contracts' | 'obligations' | 'clauses';

interface Contract {
  id: string;
  contractNumber: string;
  title: string;
  contractType: string;
  status: string;
  counterpartyName: string;
  counterpartyContact: Record<string, any> | null;
  ourEntityName: string;
  description: string | null;
  effectiveDate: string | null;
  expirationDate: string | null;
  autoRenewal: boolean;
  renewalNoticeDays: number;
  governingLaw: string | null;
  jurisdiction: string | null;
  currency: string;
  totalValue: number | null;
  paymentTerms: string | null;
  riskLevel: string;
  riskScore: number;
  aiAnalysis: Record<string, any> | null;
  tags: string[];
  createdAt: string;
}

interface Obligation {
  id: string;
  contractId: string;
  title: string;
  description: string;
  obligationType: string;
  partyResponsible: string;
  frequency: string | null;
  dueDate: string | null;
  status: string;
  reminderDaysBefore: number;
  createdAt: string;
}

interface ClauseLibraryEntry {
  id: string;
  clauseType: string;
  title: string;
  content: string;
  description: string | null;
  riskLevel: string;
  isStandard: boolean;
  isFallback: boolean;
  jurisdiction: string | null;
}

interface Template {
  id: string;
  name: string;
  description: string | null;
  contractType: string;
  aiGenerationPrompt: string | null;
  isSystem: boolean;
}

const money = (v: number | null | undefined) =>
  v === null || v === undefined
    ? '-'
    : new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 }).format(v);

const riskTone = (risk: string) => {
  if (['critical', 'high'].includes(risk)) return 'danger';
  if (risk === 'medium') return 'warning';
  return 'success';
};

const statusTone = (status: string) => {
  if (['active', 'signed', 'approved', 'completed'].includes(status)) return 'success';
  if (['terminated', 'rejected', 'expired', 'cancelled'].includes(status)) return 'danger';
  if (['under_review', 'negotiation', 'pending', 'in_progress', 'overdue'].includes(status)) return 'warning';
  return 'default';
};

const pretty = (s: string | null | undefined) => (s || '').replace(/_/g, ' ');

export default function GenerativeContractIntelligencePage() {
  const [tab, setTab] = useState<TabId>('contracts');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [contracts, setContracts] = useState<Contract[]>([]);
  const [obligations, setObligations] = useState<Obligation[]>([]);
  const [clauseLibrary, setClauseLibrary] = useState<ClauseLibraryEntry[]>([]);
  const [templates, setTemplates] = useState<Template[]>([]);

  const [statusFilter, setStatusFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [riskFilter, setRiskFilter] = useState('all');
  const [search, setSearch] = useState('');

  const [detailContract, setDetailContract] = useState<Contract | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const [autoModal, setAutoModal] = useState(false);
  const [autoForm, setAutoForm] = useState({
    contractType: 'supplier_agreement',
    prompt: '',
    counterpartyName: '',
    ourEntityName: '',
    jurisdiction: '',
    governingLaw: '',
  });

  const [manualModal, setManualModal] = useState(false);
  const [manualForm, setManualForm] = useState({
    title: '',
    contractType: 'supplier_agreement',
    counterpartyName: '',
    ourEntityName: '',
    description: '',
    governingLaw: '',
    jurisdiction: '',
    currency: 'USD',
    totalValue: '',
    paymentTerms: 'Net 30',
    effectiveDate: '',
    expirationDate: '',
    autoRenewal: false,
    renewalNoticeDays: '30',
    templateId: '',
  });

  const [clauseModal, setClauseModal] = useState(false);
  const [clauseForm, setClauseForm] = useState({
    clauseType: 'payment_terms',
    title: '',
    content: '',
    description: '',
    riskLevel: 'low',
    jurisdiction: '',
    isStandard: false,
  });

  const tabs = useMemo(
    () => [
      { id: 'contracts', label: 'Contracts', icon: <FileText size={14} /> },
      { id: 'obligations', label: 'Obligations', icon: <ListChecks size={14} /> },
      { id: 'clauses', label: 'Clause Library', icon: <ShieldAlert size={14} /> },
    ],
    [],
  );

  const loadContracts = useCallback(async () => {
    const params = new URLSearchParams({ limit: '200' });
    if (statusFilter !== 'all') params.set('status', statusFilter);
    if (typeFilter !== 'all') params.set('contractType', typeFilter);
    if (riskFilter !== 'all') params.set('riskLevel', riskFilter);
    if (search.trim()) params.set('search', search.trim());
    const data = await apiGet<{ contracts: Contract[]; total: number }>(`${BASE}/contracts?${params.toString()}`);
    setContracts(data?.contracts || []);
  }, [statusFilter, typeFilter, riskFilter, search]);

  const loadObligations = useCallback(async () => {
    const data = await apiGet<Obligation[]>(`${BASE}/obligations`);
    setObligations(Array.isArray(data) ? data : []);
  }, []);

  const loadClauses = useCallback(async () => {
    const data = await apiGet<ClauseLibraryEntry[]>(`${BASE}/clause-library`);
    setClauseLibrary(Array.isArray(data) ? data : []);
  }, []);

  const loadTemplates = useCallback(async () => {
    const data = await apiGet<Template[]>(`${BASE}/templates`);
    setTemplates(Array.isArray(data) ? data : []);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      await Promise.all([loadContracts(), loadObligations(), loadClauses(), loadTemplates()]);
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to load contract intelligence workspace'));
    } finally {
      setLoading(false);
    }
  }, [loadContracts, loadObligations, loadClauses, loadTemplates]);

  useEffect(() => {
    void load();
  }, [load]);

  const openContract = async (contract: Contract) => {
    setDetailContract(contract);
    setDetailLoading(true);
    try {
      const detail = await apiGet<Contract>(`${BASE}/contracts/${contract.id}`);
      setDetailContract(detail);
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to load contract detail'));
    } finally {
      setDetailLoading(false);
    }
  };

  const runAction = async (fn: () => Promise<void>, successMessage: string) => {
    setBusy(true);
    try {
      await fn();
      toast.success(successMessage);
      await load();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Action failed'));
    } finally {
      setBusy(false);
    }
  };

  const generateContract = async () => {
    if (!autoForm.prompt.trim() || !autoForm.counterpartyName.trim() || !autoForm.ourEntityName.trim()) {
      toast.error('Prompt, counterparty name and our entity name are all required');
      return;
    }
    await runAction(async () => {
      const body: Record<string, any> = {
        contractType: autoForm.contractType,
        prompt: autoForm.prompt.trim(),
        counterpartyName: autoForm.counterpartyName.trim(),
        ourEntityName: autoForm.ourEntityName.trim(),
      };
      if (autoForm.jurisdiction.trim()) body.jurisdiction = autoForm.jurisdiction.trim();
      if (autoForm.governingLaw.trim()) body.governingLaw = autoForm.governingLaw.trim();
      await apiPost(`${BASE}/contracts/generate`, body);
      setAutoModal(false);
      setAutoForm({
        contractType: 'supplier_agreement',
        prompt: '',
        counterpartyName: '',
        ourEntityName: '',
        jurisdiction: '',
        governingLaw: '',
      });
    }, 'Contract generated');
  };

  const createContract = async () => {
    if (!manualForm.title.trim() || !manualForm.counterpartyName.trim() || !manualForm.ourEntityName.trim()) {
      toast.error('Title, counterparty and our entity name are required');
      return;
    }
    await runAction(async () => {
      const body: Record<string, any> = {
        title: manualForm.title.trim(),
        contractType: manualForm.contractType,
        counterpartyName: manualForm.counterpartyName.trim(),
        ourEntityName: manualForm.ourEntityName.trim(),
        description: manualForm.description || undefined,
        governingLaw: manualForm.governingLaw || undefined,
        jurisdiction: manualForm.jurisdiction || undefined,
        currency: manualForm.currency,
        paymentTerms: manualForm.paymentTerms || undefined,
        autoRenewal: manualForm.autoRenewal,
        renewalNoticeDays: Number(manualForm.renewalNoticeDays) || 30,
      };
      if (manualForm.totalValue.trim()) body.totalValue = Number(manualForm.totalValue);
      if (manualForm.effectiveDate) body.effectiveDate = manualForm.effectiveDate;
      if (manualForm.expirationDate) body.expirationDate = manualForm.expirationDate;
      if (manualForm.templateId.trim()) body.templateId = manualForm.templateId.trim();
      await apiPost(`${BASE}/contracts`, body);
      setManualModal(false);
      setManualForm({
        title: '',
        contractType: 'supplier_agreement',
        counterpartyName: '',
        ourEntityName: '',
        description: '',
        governingLaw: '',
        jurisdiction: '',
        currency: 'USD',
        totalValue: '',
        paymentTerms: 'Net 30',
        effectiveDate: '',
        expirationDate: '',
        autoRenewal: false,
        renewalNoticeDays: '30',
        templateId: '',
      });
    }, 'Contract created');
  };

  const analyzeContract = async (contractId: string, analysisType: string) => {
    setBusy(true);
    try {
      await apiPost(`${BASE}/contracts/${contractId}/analyze`, { analysisType });
      toast.success('AI analysis started');
      // The analysis job runs asynchronously; refresh the contract to pick up results.
      await new Promise((resolve) => setTimeout(resolve, 1500));
      await openContract(contracts.find((c) => c.id === contractId) as Contract);
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Analysis failed to start'));
    } finally {
      setBusy(false);
    }
  };

  const submitForApproval = async (contractId: string) => {
    await runAction(async () => {
      await apiPost(`${BASE}/contracts/${contractId}/submit-approval`, {});
    }, 'Submitted for approval');
  };

  const completeObligation = async (obligation: Obligation) => {
    await runAction(async () => {
      await apiPatch(`${BASE}/obligations/${obligation.id}/complete`, {
        evidence: { source: 'workspace', completed_via: 'obligations_tab' },
      });
    }, 'Obligation completed');
  };

  const createClause = async () => {
    if (!clauseForm.title.trim() || !clauseForm.content.trim()) {
      toast.error('Clause title and content are required');
      return;
    }
    await runAction(async () => {
      await apiPost(`${BASE}/clause-library`, {
        clauseType: clauseForm.clauseType,
        title: clauseForm.title.trim(),
        content: clauseForm.content.trim(),
        description: clauseForm.description || undefined,
        riskLevel: clauseForm.riskLevel,
        jurisdiction: clauseForm.jurisdiction || undefined,
        isStandard: clauseForm.isStandard,
      });
      setClauseModal(false);
      setClauseForm({
        clauseType: 'payment_terms',
        title: '',
        content: '',
        description: '',
        riskLevel: 'low',
        jurisdiction: '',
        isStandard: false,
      });
    }, 'Clause added to library');
  };

  const renderContracts = () => (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <Input
          className="w-56"
          placeholder="Search title / counterparty"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="w-40">
          <option value="all">All statuses</option>
          {CONTRACT_STATUSES.map((s) => <option key={s} value={s}>{pretty(s)}</option>)}
        </Select>
        <Select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} className="w-44">
          <option value="all">All types</option>
          {CONTRACT_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
        </Select>
        <Select value={riskFilter} onChange={(e) => setRiskFilter(e.target.value)} className="w-40">
          <option value="all">All risk</option>
          {RISK_LEVELS.map((r) => <option key={r} value={r}>{pretty(r)}</option>)}
        </Select>
        <Button variant="outline" onClick={() => void loadContracts()} disabled={loading}>
          <RefreshCw size={14} className="mr-2" /> Refresh
        </Button>
        <Button onClick={() => setManualModal(true)}>
          <Plus size={14} className="mr-2" /> New contract
        </Button>
        <Button variant="outline" onClick={() => setAutoModal(true)}>
          <Sparkles size={14} className="mr-2" /> AI generate
        </Button>
      </div>

      {loading ? (
        <Skeleton className="h-64 w-full" />
      ) : contracts.length === 0 ? (
        <EmptyState
          title="No contracts found"
          description="Generate one from a natural-language prompt or create it manually."
          action={<Button onClick={() => setAutoModal(true)}>AI generate</Button>}
        />
      ) : (
        <Card className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs uppercase tracking-wide text-slate-500">
                <th className="px-4 py-3">Number</th>
                <th className="px-4 py-3">Title</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Counterparty</th>
                <th className="px-4 py-3">Risk</th>
                <th className="px-4 py-3 text-right">Value</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {contracts.map((contract) => (
                <tr key={contract.id} className="border-t border-slate-100">
                  <td className="px-4 py-3 font-medium">{contract.contractNumber}</td>
                  <td className="px-4 py-3">{contract.title}</td>
                  <td className="px-4 py-3">{pretty(contract.contractType)}</td>
                  <td className="px-4 py-3">
                    <Badge tone={statusTone(contract.status)}>{pretty(contract.status)}</Badge>
                  </td>
                  <td className="px-4 py-3">{contract.counterpartyName}</td>
                  <td className="px-4 py-3">
                    <Badge tone={riskTone(contract.riskLevel)}>{pretty(contract.riskLevel)}</Badge>
                  </td>
                  <td className="px-4 py-3 text-right">
                    {contract.currency} {money(contract.totalValue)}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex justify-end gap-1">
                      <Button size="sm" variant="ghost" onClick={() => void openContract(contract)}>Open</Button>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={busy}
                        onClick={() => void analyzeContract(contract.id, 'full')}
                      >
                        <Brain size={12} className="mr-1" /> Analyze
                      </Button>
                      {contract.status === 'draft' && (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={busy}
                          onClick={() => void submitForApproval(contract.id)}
                        >
                          approve
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );

  const renderContractDetail = () => {
    if (!detailContract) return null;
    const analysis = detailContract.aiAnalysis || {};
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-lg font-semibold">
              {detailContract.contractNumber} — {detailContract.title}
            </h3>
            <p className="text-sm text-slate-500">
              {pretty(detailContract.contractType)} &middot; {pretty(detailContract.status)} &middot;{' '}
              {detailContract.currency} {money(detailContract.totalValue)}
            </p>
          </div>
          <div className="flex gap-2">
            {detailContract.status === 'draft' && (
              <Button size="sm" variant="outline" disabled={busy} onClick={() => void submitForApproval(detailContract.id)}>
                Submit for approval
              </Button>
            )}
            <Button size="sm" variant="ghost" onClick={() => setDetailContract(null)}>Close</Button>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Card className="p-3">
            <div className="text-xs uppercase text-slate-500">Risk level</div>
            <div className="text-lg font-semibold">
              <Badge tone={riskTone(detailContract.riskLevel)}>{pretty(detailContract.riskLevel)}</Badge>
            </div>
          </Card>
          <Card className="p-3">
            <div className="text-xs uppercase text-slate-500">Risk score</div>
            <div className="text-lg font-semibold">{detailContract.riskScore}</div>
          </Card>
          <Card className="p-3">
            <div className="text-xs uppercase text-slate-500">Effective</div>
            <div className="text-sm font-medium">
              {detailContract.effectiveDate ? new Date(detailContract.effectiveDate).toLocaleDateString() : '-'}
            </div>
          </Card>
          <Card className="p-3">
            <div className="text-xs uppercase text-slate-500">Expires</div>
            <div className="text-sm font-medium">
              {detailContract.expirationDate ? new Date(detailContract.expirationDate).toLocaleDateString() : '-'}
            </div>
          </Card>
        </div>

        <Card className="p-4">
          <CardTitle className="mb-3 text-sm">AI analysis</CardTitle>
          {detailLoading ? (
            <Skeleton className="h-24 w-full" />
          ) : !analysis.summary ? (
            <EmptyState
              title="No analysis yet"
              description="Run an AI analysis to extract key terms, risks, compliance gaps and negotiation points."
              action={<Button size="sm" disabled={busy} onClick={() => void analyzeContract(detailContract.id, 'full')}>Run analysis</Button>}
            />
          ) : (
            <div className="space-y-4">
              <p className="text-sm text-slate-700">{analysis.summary}</p>

              {analysis.keyTerms?.length > 0 && (
                <div>
                  <div className="text-xs uppercase text-slate-500">Key terms</div>
                  <ul className="mt-1 space-y-1 text-sm">
                    {analysis.keyTerms.map((t: any, idx: number) => (
                      <li key={idx} className="flex items-start gap-2">
                        <Badge tone={riskTone(t.risk)}>{pretty(t.risk)}</Badge>
                        <span>
                          <span className="font-medium">{t.clause}:</span> {t.term}
                          {t.notes ? <span className="text-slate-500"> — {t.notes}</span> : null}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {analysis.missingClauses?.length > 0 && (
                <div>
                  <div className="text-xs uppercase text-slate-500">Missing clauses</div>
                  <div className="mt-1 flex flex-wrap gap-1">
                    {analysis.missingClauses.map((c: string) => (
                      <Badge key={c} tone="warning">{pretty(c)}</Badge>
                    ))}
                  </div>
                </div>
              )}

              {analysis.unusualClauses?.length > 0 && (
                <div>
                  <div className="text-xs uppercase text-slate-500">Unusual clauses</div>
                  <ul className="mt-1 space-y-1 text-sm">
                    {analysis.unusualClauses.map((c: any, idx: number) => (
                      <li key={idx} className="flex items-start gap-2">
                        <Badge tone={riskTone(c.risk)}>{pretty(c.risk)}</Badge>
                        <span>{c.description}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {analysis.complianceGaps?.length > 0 && (
                <div>
                  <div className="text-xs uppercase text-slate-500">Compliance gaps</div>
                  <ul className="mt-1 space-y-1 text-sm">
                    {analysis.complianceGaps.map((g: any, idx: number) => (
                      <li key={idx} className="flex items-start gap-2">
                        <Badge tone={riskTone(g.severity)}>{pretty(g.severity)}</Badge>
                        <span><span className="font-medium">{g.regulation}:</span> {g.gap}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {analysis.negotiationPoints?.length > 0 && (
                <div>
                  <div className="text-xs uppercase text-slate-500">Negotiation points</div>
                  <ul className="mt-1 space-y-1 text-sm">
                    {analysis.negotiationPoints.map((p: any, idx: number) => (
                      <li key={idx} className="flex items-start gap-2">
                        <Badge tone={p.priority === 'high' ? 'danger' : p.priority === 'medium' ? 'warning' : 'default'}>
                          {pretty(p.priority)}
                        </Badge>
                        <span><span className="font-medium">{p.clause}:</span> {p.suggestion}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </Card>
      </div>
    );
  };

  const renderObligations = () => {
    const open = obligations.filter((o) => o.status !== 'completed' && o.status !== 'cancelled');
    const overdue = obligations.filter(
      (o) => o.dueDate && new Date(o.dueDate) < new Date() && o.status !== 'completed',
    );
    return (
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <Card className="p-3">
            <div className="text-xs uppercase text-slate-500">Total obligations</div>
            <div className="text-lg font-semibold">{obligations.length}</div>
          </Card>
          <Card className="p-3">
            <div className="text-xs uppercase text-slate-500">Open</div>
            <div className="text-lg font-semibold">{open.length}</div>
          </Card>
          <Card className="p-3">
            <div className="text-xs uppercase text-slate-500">Past due</div>
            <div className="text-lg font-semibold text-red-600">{overdue.length}</div>
          </Card>
        </div>

        {obligations.length === 0 ? (
          <EmptyState title="No obligations" description="Obligations appear once a contract is analysed." />
        ) : (
          <Card className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs uppercase tracking-wide text-slate-500">
                  <th className="px-4 py-3">Title</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Responsible</th>
                  <th className="px-4 py-3">Frequency</th>
                  <th className="px-4 py-3">Due</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {obligations.map((obligation) => {
                  const isOverdue =
                    obligation.dueDate &&
                    new Date(obligation.dueDate) < new Date() &&
                    obligation.status !== 'completed';
                  return (
                    <tr key={obligation.id} className="border-t border-slate-100">
                      <td className="px-4 py-3">
                        <div className="font-medium">{obligation.title}</div>
                        <div className="text-xs text-slate-500">{obligation.description}</div>
                      </td>
                      <td className="px-4 py-3">{pretty(obligation.obligationType)}</td>
                      <td className="px-4 py-3">{pretty(obligation.partyResponsible)}</td>
                      <td className="px-4 py-3">{pretty(obligation.frequency)}</td>
                      <td className="px-4 py-3">
                        {obligation.dueDate ? (
                          <span className={isOverdue ? 'text-red-600' : ''}>
                            {new Date(obligation.dueDate).toLocaleDateString()}
                          </span>
                        ) : '-'}
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={isOverdue ? 'danger' : statusTone(obligation.status)}>
                          {isOverdue ? 'overdue' : pretty(obligation.status)}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-right">
                        {obligation.status !== 'completed' && (
                          <Button size="sm" variant="outline" disabled={busy} onClick={() => void completeObligation(obligation)}>
                            <CheckCircle2 size={12} className="mr-1" /> complete
                          </Button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Card>
        )}
      </div>
    );
  };

  const renderClauses = () => (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-500">
          Reusable clauses so legal can assemble agreements from approved language.
          {templates.length > 0 && ` ${templates.length} template${templates.length === 1 ? '' : 's'} available.`}
        </p>
        <Button onClick={() => setClauseModal(true)}>
          <Plus size={14} className="mr-2" /> Add clause
        </Button>
      </div>

      {clauseLibrary.length === 0 ? (
        <EmptyState
          title="Clause library is empty"
          description="Add standard payment, liability, confidentiality and dispute clauses for reuse."
          action={<Button onClick={() => setClauseModal(true)}>Add clause</Button>}
        />
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {clauseLibrary.map((clause) => (
            <Card key={clause.id} className="p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-semibold">{clause.title}</div>
                  <div className="text-xs uppercase text-slate-500">{pretty(clause.clauseType)}</div>
                </div>
                <div className="flex gap-1">
                  <Badge tone={riskTone(clause.riskLevel)}>{pretty(clause.riskLevel)}</Badge>
                  {clause.isStandard && <Badge tone="success">Standard</Badge>}
                  {clause.isFallback && <Badge tone="warning">Fallback</Badge>}
                </div>
              </div>
              <p className="mt-2 line-clamp-4 text-sm text-slate-600">{clause.content}</p>
              {clause.description && (
                <p className="mt-2 text-xs text-slate-500">{clause.description}</p>
              )}
              {clause.jurisdiction && (
                <p className="mt-2 text-xs text-slate-400">Jurisdiction: {clause.jurisdiction}</p>
              )}
            </Card>
          ))}
        </div>
      )}

      {templates.length > 0 && (
        <Card className="p-4">
          <CardTitle className="mb-3 text-sm">Templates</CardTitle>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {templates.map((template) => (
              <div key={template.id} className="rounded-lg border border-slate-100 p-3 text-sm">
                <div className="font-medium">{template.name}</div>
                <div className="text-xs text-slate-500">
                  {pretty(template.contractType)}
                  {template.isSystem ? ' · system' : ''}
                </div>
                {template.description && <p className="mt-1 text-slate-600">{template.description}</p>}
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">Generative Contract Intelligence</h1>
          <p className="text-sm text-slate-500">
            AI-drafted contracts, clause analysis, obligations tracking, approvals and a reusable clause library.
          </p>
        </div>
        <Button variant="outline" onClick={() => void load()} disabled={loading}>
          <RefreshCw size={14} className="mr-2" /> Refresh
        </Button>
      </div>

      <Tabs tabs={tabs} activeTab={tab} onChange={(id) => setTab(id as TabId)} />

      {detailContract ? renderContractDetail() : (
        <>
          {tab === 'contracts' && renderContracts()}
          {tab === 'obligations' && renderObligations()}
          {tab === 'clauses' && renderClauses()}
        </>
      )}

      <Modal open={autoModal} onClose={() => setAutoModal(false)} title="Generate contract with AI">
        <div className="grid gap-3">
          <div>
            <label className="text-xs uppercase text-slate-500">Contract type</label>
            <Select
              value={autoForm.contractType}
              onChange={(e) => setAutoForm({ ...autoForm, contractType: e.target.value })}
            >
              {CONTRACT_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
            </Select>
          </div>
          <div>
            <label className="text-xs uppercase text-slate-500">Counterparty name *</label>
            <Input
              value={autoForm.counterpartyName}
              onChange={(e) => setAutoForm({ ...autoForm, counterpartyName: e.target.value })}
            />
          </div>
          <div>
            <label className="text-xs uppercase text-slate-500">Our entity name *</label>
            <Input
              value={autoForm.ourEntityName}
              onChange={(e) => setAutoForm({ ...autoForm, ourEntityName: e.target.value })}
            />
          </div>
          <div>
            <label className="text-xs uppercase text-slate-500">Prompt *</label>
            <Textarea
              rows={5}
              value={autoForm.prompt}
              onChange={(e) => setAutoForm({ ...autoForm, prompt: e.target.value })}
              placeholder="e.g. 12-month raw-material supply agreement with quarterly volume commitment of 5,000 units, Net 60 payment, FCA Mumbai, 2% late-payment penalty."
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="text-xs uppercase text-slate-500">Jurisdiction</label>
              <Input
                value={autoForm.jurisdiction}
                onChange={(e) => setAutoForm({ ...autoForm, jurisdiction: e.target.value })}
              />
            </div>
            <div>
              <label className="text-xs uppercase text-slate-500">Governing law</label>
              <Input
                value={autoForm.governingLaw}
                onChange={(e) => setAutoForm({ ...autoForm, governingLaw: e.target.value })}
              />
            </div>
          </div>
        </div>
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setAutoModal(false)}>Cancel</Button>
          <Button disabled={busy} onClick={() => void generateContract()}>
            <Sparkles size={14} className="mr-2" /> Generate
          </Button>
        </div>
      </Modal>

      <Modal open={manualModal} onClose={() => setManualModal(false)} title="New contract">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="text-xs uppercase text-slate-500">Title *</label>
            <Input
              value={manualForm.title}
              onChange={(e) => setManualForm({ ...manualForm, title: e.target.value })}
            />
          </div>
          <div>
            <label className="text-xs uppercase text-slate-500">Type</label>
            <Select
              value={manualForm.contractType}
              onChange={(e) => setManualForm({ ...manualForm, contractType: e.target.value })}
            >
              {CONTRACT_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
            </Select>
          </div>
          <div>
            <label className="text-xs uppercase text-slate-500">Template</label>
            <Select
              value={manualForm.templateId}
              onChange={(e) => setManualForm({ ...manualForm, templateId: e.target.value })}
            >
              <option value="">None</option>
              {templates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </Select>
          </div>
          <div>
            <label className="text-xs uppercase text-slate-500">Counterparty *</label>
            <Input
              value={manualForm.counterpartyName}
              onChange={(e) => setManualForm({ ...manualForm, counterpartyName: e.target.value })}
            />
          </div>
          <div>
            <label className="text-xs uppercase text-slate-500">Our entity *</label>
            <Input
              value={manualForm.ourEntityName}
              onChange={(e) => setManualForm({ ...manualForm, ourEntityName: e.target.value })}
            />
          </div>
          <div>
            <label className="text-xs uppercase text-slate-500">Currency</label>
            <Input
              value={manualForm.currency}
              onChange={(e) => setManualForm({ ...manualForm, currency: e.target.value })}
            />
          </div>
          <div>
            <label className="text-xs uppercase text-slate-500">Total value</label>
            <Input
              type="number"
              value={manualForm.totalValue}
              onChange={(e) => setManualForm({ ...manualForm, totalValue: e.target.value })}
            />
          </div>
          <div>
            <label className="text-xs uppercase text-slate-500">Payment terms</label>
            <Input
              value={manualForm.paymentTerms}
              onChange={(e) => setManualForm({ ...manualForm, paymentTerms: e.target.value })}
            />
          </div>
          <div>
            <label className="text-xs uppercase text-slate-500">Effective date</label>
            <Input
              type="date"
              value={manualForm.effectiveDate}
              onChange={(e) => setManualForm({ ...manualForm, effectiveDate: e.target.value })}
            />
          </div>
          <div>
            <label className="text-xs uppercase text-slate-500">Expiration date</label>
            <Input
              type="date"
              value={manualForm.expirationDate}
              onChange={(e) => setManualForm({ ...manualForm, expirationDate: e.target.value })}
            />
          </div>
          <div>
            <label className="text-xs uppercase text-slate-500">Governing law</label>
            <Input
              value={manualForm.governingLaw}
              onChange={(e) => setManualForm({ ...manualForm, governingLaw: e.target.value })}
            />
          </div>
          <div>
            <label className="text-xs uppercase text-slate-500">Jurisdiction</label>
            <Input
              value={manualForm.jurisdiction}
              onChange={(e) => setManualForm({ ...manualForm, jurisdiction: e.target.value })}
            />
          </div>
          <div className="sm:col-span-2">
            <label className="text-xs uppercase text-slate-500">Description</label>
            <Textarea
              value={manualForm.description}
              onChange={(e) => setManualForm({ ...manualForm, description: e.target.value })}
            />
          </div>
        </div>
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setManualModal(false)}>Cancel</Button>
          <Button disabled={busy} onClick={() => void createContract()}>Create contract</Button>
        </div>
      </Modal>

      <Modal open={clauseModal} onClose={() => setClauseModal(false)} title="Add clause to library">
        <div className="grid gap-3">
          <div>
            <label className="text-xs uppercase text-slate-500">Clause type</label>
            <Select
              value={clauseForm.clauseType}
              onChange={(e) => setClauseForm({ ...clauseForm, clauseType: e.target.value })}
            >
              {[
                'payment_terms',
                'termination',
                'delivery',
                'warranties',
                'indemnification',
                'limitation_of_liability',
                'confidentiality',
                'intellectual_property',
                'data_protection',
                'force_majeure',
                'dispute_resolution',
                'governing_law',
                'compliance',
                'service_levels',
                'custom',
              ].map((c) => <option key={c} value={c}>{pretty(c)}</option>)}
            </Select>
          </div>
          <div>
            <label className="text-xs uppercase text-slate-500">Title *</label>
            <Input
              value={clauseForm.title}
              onChange={(e) => setClauseForm({ ...clauseForm, title: e.target.value })}
            />
          </div>
          <div>
            <label className="text-xs uppercase text-slate-500">Risk level</label>
            <Select
              value={clauseForm.riskLevel}
              onChange={(e) => setClauseForm({ ...clauseForm, riskLevel: e.target.value })}
            >
              {RISK_LEVELS.map((r) => <option key={r} value={r}>{pretty(r)}</option>)}
            </Select>
          </div>
          <div>
            <label className="text-xs uppercase text-slate-500">Content *</label>
            <Textarea
              rows={6}
              value={clauseForm.content}
              onChange={(e) => setClauseForm({ ...clauseForm, content: e.target.value })}
            />
          </div>
          <div>
            <label className="text-xs uppercase text-slate-500">Description</label>
            <Input
              value={clauseForm.description}
              onChange={(e) => setClauseForm({ ...clauseForm, description: e.target.value })}
            />
          </div>
          <div>
            <label className="text-xs uppercase text-slate-500">Jurisdiction</label>
            <Input
              value={clauseForm.jurisdiction}
              onChange={(e) => setClauseForm({ ...clauseForm, jurisdiction: e.target.value })}
            />
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={clauseForm.isStandard}
              onChange={(e) => setClauseForm({ ...clauseForm, isStandard: e.target.checked })}
            />
            Standard clause (preferred default)
          </label>
        </div>
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setClauseModal(false)}>Cancel</Button>
          <Button disabled={busy} onClick={() => void createClause()}>
            <FileSignature size={14} className="mr-2" /> Add clause
          </Button>
        </div>
      </Modal>

      <p className="flex items-center gap-2 text-xs text-slate-400">
        <Wallet size={12} /> Contract value is informational; payment execution stays in the payments module.
      </p>
    </div>
  );
}