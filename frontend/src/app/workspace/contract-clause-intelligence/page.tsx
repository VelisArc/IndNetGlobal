'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  ChevronDown,
  ChevronRight,
  Clock,
  Copy,
  RefreshCw,
  ShieldAlert,
  X,
} from 'lucide-react';
import { Toaster, toast } from 'sonner';
import { apiErrorMessage } from '@/lib/api';
import {
  cciListClauses,
  cciGetClause,
  cciReviewClause,
  cciExtractClauses,
  cciListExtractions,
  cciListTemplates,
  cciGetDashboard,
  cciGetContractSummary,
  ContractClause,
  ContractClauseDashboard,
  ClauseExtractionResult,
} from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';

const CATEGORY_LABELS: Record<string, string> = {
  payment_terms: 'Payment Terms',
  termination: 'Termination',
  confidentiality: 'Confidentiality',
  liability: 'Liability',
  indemnification: 'Indemnification',
  warranty: 'Warranty',
  ip_ownership: 'IP Ownership',
  sla: 'Service Level',
  non_compete: 'Non-Compete',
  governing_law: 'Governing Law',
  dispute_resolution: 'Dispute Resolution',
  force_majeure: 'Force Majeure',
  assignment: 'Assignment',
  pricing: 'Pricing',
  delivery: 'Delivery',
  acceptance: 'Acceptance',
  audit_rights: 'Audit Rights',
  data_protection: 'Data Protection',
};

const RISK_LABELS: Record<string, { label: string; color: string }> = {
  critical: { label: 'Critical', color: 'bg-red-100 text-red-700 border border-red-200' },
  high: { label: 'High', color: 'bg-orange-100 text-orange-700 border border-orange-200' },
  medium: { label: 'Medium', color: 'bg-amber-100 text-amber-700 border border-amber-200' },
  low: { label: 'Low', color: 'bg-emerald-100 text-emerald-700 border border-emerald-200' },
};

const STATUS_LABELS: Record<string, { label: string; color: string }> = {
  detected: { label: 'Detected', color: 'bg-slate-100 text-slate-700 border border-slate-200' },
  reviewed: { label: 'Reviewed', color: 'bg-blue-100 text-blue-700 border border-blue-200' },
  approved: { label: 'Approved', color: 'bg-emerald-50 text-emerald-700 border border-emerald-200' },
  rejected: { label: 'Rejected', color: 'bg-red-50 text-red-700 border border-red-200' },
  needs_revision: { label: 'Needs Revision', color: 'bg-orange-50 text-orange-700 border border-orange-200' },
};

function truncate(text: string, len = 120): string {
  if (!text) return '';
  return text.length > len ? text.slice(0, len) + '…' : text;
}

const BAR_COLORS: Record<string, string> = {
  critical: '#ef4444',
  high: '#f97316',
  medium: '#d97706',
  low: '#10b981',
};
function barColor(key: string): string {
  return BAR_COLORS[key] || '#64748b';
}

export default function ContractClauseIntelligencePage() {
  const orgId =
    typeof localStorage !== 'undefined'
      ? localStorage.getItem('organization_id') || ''
      : '';

  const [clauses, setClauses] = useState<ContractClause[]>([]);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 50,
    total: 0,
    total_pages: 1,
  });
  const [dashboard, setDashboard] = useState<ContractClauseDashboard | null>(null);
  const [templates, setTemplates] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [extractLoading, setExtractLoading] = useState(false);
  const [openExtractDialog, setOpenExtractDialog] = useState(false);
  const [extractForm, setExtractForm] = useState({
    contract_id: '',
    contract_name: '',
    contract_text: '',
    method: 'nlp_rule_based',
  });
  const [categoryFilter, setCategoryFilter] = useState<string>('');
  const [riskFilter, setRiskFilter] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [error, setError] = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [clausesRes, dashRes, templatesRes] = await Promise.all([
        cciListClauses(orgId, {
          category: categoryFilter || undefined,
          risk_level: riskFilter || undefined,
          status: statusFilter || undefined,
          page: pagination.page,
          limit: pagination.limit,
        }),
        cciGetDashboard(orgId),
        cciListTemplates(orgId),
      ]);
      setClauses(Array.isArray(clausesRes.data) ? clausesRes.data : []);
      setPagination((p) => ({
        ...p,
        total: clausesRes.total,
        total_pages: clausesRes.total_pages,
      }));
      setDashboard(dashRes);
      setTemplates(Array.isArray(templatesRes) ? templatesRes : []);
    } catch (caught) {
      setError(apiErrorMessage(caught, 'Could not load clause intelligence data.'));
      toast.error(apiErrorMessage(caught, 'Failed to load data'));
    } finally {
      setLoading(false);
    }
  }, [orgId, categoryFilter, riskFilter, statusFilter, pagination.page, pagination.limit]);

  useEffect(() => { void loadAll(); }, [loadAll]);

  const handleExtract = async () => {
    setExtractLoading(true);
    try {
      const result: ClauseExtractionResult = await cciExtractClauses(orgId, {
        contract_id: extractForm.contract_id,
        contract_name: extractForm.contract_name || undefined,
        contract_text: extractForm.contract_text,
        method: extractForm.method,
      });
      toast.success(
        `Extracted ${result.clauses_found} clauses (${result.clauses_high_risk} high risk)`,
      );
      setOpenExtractDialog(false);
      setExtractForm({
        contract_id: '',
        contract_name: '',
        contract_text: '',
        method: 'nlp_rule_based',
      });
      void loadAll();
    } catch (caught) {
      toast.error(apiErrorMessage(caught, 'Clause extraction failed'));
    } finally {
      setExtractLoading(false);
    }
  };

  const handleReview = async (id: string, status: string) => {
    try {
      await cciReviewClause(orgId, id, { status });
      toast.success(`Clause marked as ${status}`);
      void loadAll();
    } catch (caught) {
      toast.error(apiErrorMessage(caught, 'Failed to review clause'));
    }
  };

  const handleViewSummary = async (contractId: string) => {
    try {
      const summary = await cciGetContractSummary(orgId, contractId);
      window.alert(
        `Contract: ${contractId}\n` +
        `Total clauses: ${summary.total_clauses}\n` +
        `High risk: ${summary.high_risk_clauses}\n` +
        `Average risk score: ${summary.average_risk_score}\n` +
        `Unreviewed: ${summary.unreviewed_clauses}`,
      );
    } catch (caught) {
      toast.error(apiErrorMessage(caught, 'Failed to load contract summary'));
    }
  };

  const riskCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const c of clauses) counts[c.risk_level] = (counts[c.risk_level] || 0) + 1;
    return counts;
  }, [clauses]);

  const statusCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const c of clauses) counts[c.status] = (counts[c.status] || 0) + 1;
    return counts;
  }, [clauses]);

  return (
    <div className="space-y-5">
      <Toaster position="top-right" richColors />

      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-slate-900">Contract Clause Intelligence</h1>
          <p className="mt-1 max-w-3xl text-sm text-slate-500">
            NLP-powered clause extraction, risk scoring, and review workflow for
            contracts across payment, liability, termination, IP and data protection.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() => void loadAll()}
            disabled={loading}
            leftIcon={<RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />}
          >
            Refresh
          </Button>
          <Button
            size="sm"
            onClick={() => setOpenExtractDialog(true)}
            leftIcon={<ArrowRight className="h-3.5 w-3.5" />}
          >
            Extract Clauses
          </Button>
        </div>
      </header>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error}</div>
      )}

      {/* Dashboard cards */}
      {dashboard && (
        <div className="grid gap-3 sm:grid-cols-4">
          <Card>
            <CardContent className="p-4">
              <p className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">Total Clauses</p>
              <p className="mt-1 text-2xl font-semibold text-slate-900">{dashboard.total_clauses}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">Critical</p>
              <p className="mt-1 text-2xl font-semibold text-red-700">{dashboard.critical_clauses}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">High Risk</p>
              <p className="mt-1 text-2xl font-semibold text-orange-700">{dashboard.high_risk_clauses}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">Templates</p>
              <p className="mt-1 text-2xl font-semibold text-slate-900">{templates.length}</p>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <Select value={categoryFilter} onValueChange={(v) => { setCategoryFilter(v); setPagination((p) => ({ ...p, page: 1 })); }}>
          <SelectTrigger className="w-48"><SelectValue placeholder="Category" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="">All</SelectItem>
            {Object.entries(CATEGORY_LABELS).map(([k, l]) => <SelectItem key={k} value={k}>{l}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={riskFilter} onValueChange={(v) => { setRiskFilter(v); setPagination((p) => ({ ...p, page: 1 })); }}>
          <SelectTrigger className="w-36"><SelectValue placeholder="Risk level" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="">All</SelectItem>
            {Object.entries(RISK_LABELS).map(([k, l]) => <SelectItem key={k} value={k}>{l.label}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={statusFilter} onValueChange={(v) => { setStatusFilter(v); setPagination((p) => ({ ...p, page: 1 })); }}>
          <SelectTrigger className="w-36"><SelectValue placeholder="Status" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="">All</SelectItem>
            {Object.entries(STATUS_LABELS).map(([k, l]) => <SelectItem key={k} value={k}>{l.label}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>

      {/* Clauses table */}
      <section className="border border-slate-200 rounded-lg bg-white p-5">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm font-semibold text-slate-900">Extracted Clauses</h2>
          <p className="text-[10px] text-slate-500">{clauses.length} of {pagination.total} clauses</p>
        </div>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="text-[10px] font-medium text-slate-500">Contract</TableHead>
                <TableHead className="text-[10px] font-medium text-slate-500">Category</TableHead>
                <TableHead className="text-[10px] font-medium text-slate-500">Clause</TableHead>
                <TableHead className="text-[10px] font-medium text-slate-500 text-right">Risk Score</TableHead>
                <TableHead className="text-[10px] font-medium text-slate-500">Risk Level</TableHead>
                <TableHead className="text-[10px] font-medium text-slate-500">Status</TableHead>
                <TableHead className="text-[10px] font-medium text-slate-500 text-right">Confidence</TableHead>
                <TableHead className="text-[10px] font-medium text-slate-500 text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {clauses.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} className="pb-8 text-center text-slate-400 text-xs">
                    No clauses extracted yet. Extract clauses from a contract to begin.
                  </TableCell>
                </TableRow>
              ) : (
                clauses.map((c) => (
                  <TableRow key={c.id} className="group hover:bg-slate-50">
                    <TableCell className="pb-3 font-medium text-slate-900 text-xs">
                      {c.contract_name || c.contract_id}
                    </TableCell>
                    <TableCell className="pb-3 text-slate-500 text-xs">
                      {CATEGORY_LABELS[c.category] || c.category}
                    </TableCell>
                    <TableCell className="pb-3 text-slate-900 text-xs">
                      {truncate(c.clause_text)}
                    </TableCell>
                    <TableCell className="pb-3 text-right font-mono text-slate-900 text-xs">
                      {c.risk_score}
                    </TableCell>
                    <TableCell className="pb-3">
                      <Badge variant="outline" className={RISK_LABELS[c.risk_level]?.color}>
                        {RISK_LABELS[c.risk_level]?.label ?? c.risk_level}
                      </Badge>
                    </TableCell>
                    <TableCell className="pb-3">
                      <Badge variant="outline" className={STATUS_LABELS[c.status]?.color}>
                        {STATUS_LABELS[c.status]?.label ?? c.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="pb-3 text-right text-slate-500 text-xs">
                      {(c.confidence_score * 100).toFixed(0)}%
                    </TableCell>
                    <TableCell className="pb-3 text-right">
                      <Button
                        size="sm"
                        onClick={() => handleReview(c.id, 'reviewed')}
                        variant="outline"
                        className="h-6 min-w-[56px] p-1"
                        disabled={c.status !== 'detected'}
                      >
                        Review
                      </Button>
                      <Button
                        size="sm"
                        onClick={() => handleViewSummary(c.contract_id)}
                        variant="ghost"
                        className="h-6 p-1 ml-1"
                        title="Contract summary"
                      >
                        <X className="h-3 w-3" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
        {pagination.total > clauses.length && (
          <div className="mt-3 flex items-center justify-between text-xs text-slate-500">
            <span>Showing {clauses.length} of {pagination.total} clauses</span>
            <div className="flex items-center gap-2">
              <Button size="sm" disabled={pagination.page === 1} onClick={() => setPagination((p) => ({ ...p, page: p.page - 1 }))}>Prev</Button>
              <Button size="sm" disabled={pagination.page >= pagination.total_pages} onClick={() => setPagination((p) => ({ ...p, page: p.page + 1 }))}>Next</Button>
            </div>
          </div>
        )}
      </section>

      {/* Risk breakdown mini chart */}
      {dashboard && (
        <section className="border border-slate-200 rounded-lg bg-white p-5 mt-4">
          <CardHeader><CardTitle>Risk Distribution</CardTitle></CardHeader>
          <CardContent className="p-4">
            <div className="grid gap-2 sm:grid-cols-3">
              {[
                { key: 'critical', label: 'Critical', color: 'text-red-700' },
                { key: 'high', label: 'High', color: 'text-orange-700' },
                { key: 'medium', label: 'Medium', color: 'text-amber-700' },
                { key: 'low', label: 'Low', color: 'text-emerald-700' },
              ].map((item) => {
                const count = dashboard.by_risk[item.key] || 0;
                const pct = dashboard.total_clauses > 0 ? Math.round((count / dashboard.total_clauses) * 100) : 0;
                return (
                  <Card key={item.key} className="p-3">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-[10px] font-medium text-slate-500 uppercase">{item.label}</p>
                        <p className="text-xl font-bold {item.color}">{count}</p>
                      </div>
                      <div className="w-12 h-2 bg-slate-100 rounded-full overflow-hidden">
                        <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: barColor(item.key) }}></div>
                      </div>
                    </div>
                    <p className="text-[10px] text-slate-500 mt-1">{pct}% of clauses</p>
                  </Card>
                );
              })}
            </div>
          </CardContent>
        </section>
      )}

      {/* Extract clauses dialog */}
      {openExtractDialog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={() => setOpenExtractDialog(false)} />
          <Card className="relative w-full max-w-lg mx-4 p-0">
            <CardHeader><CardTitle>Extract Clauses from Contract</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label className="text-xs font-medium text-slate-700">Contract ID</Label>
                <Input value={extractForm.contract_id} onChange={(e) => setExtractForm({ ...extractForm, contract_id: e.target.value })} placeholder="e.g. CT-2024-001" />
              </div>
              <div className="space-y-2">
                <Label className="text-xs font-medium text-slate-700">Contract Name (optional)</Label>
                <Input value={extractForm.contract_name} onChange={(e) => setExtractForm({ ...extractForm, contract_name: e.target.value })} placeholder="Master Services Agreement" />
              </div>
              <div className="space-y-2">
                <Label className="text-xs font-medium text-slate-700">Contract Text</Label>
                <textarea
                  className="w-full border border-slate-200 rounded p-3 text-sm text-slate-900 focus:ring-2 focus:ring-blue-500"
                  value={extractForm.contract_text}
                  onChange={(e) => setExtractForm({ ...extractForm, contract_text: e.target.value })}
                  placeholder="Paste the full contract text here for NLP clause extraction..."
                  rows={8}
                />
              </div>
              <div className="space-y-2">
                <Label className="text-xs font-medium text-slate-700">Extraction Method</Label>
                <Select value={extractForm.method} onValueChange={(v) => setExtractForm({ ...extractForm, method: v })}>
                  <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="nlp_rule_based">NLP Rule-Based</SelectItem>
                    <SelectItem value="regex_pattern">Regex Pattern</SelectItem>
                    <SelectItem value="ml_classifier">ML Classifier</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </CardContent>
            <div className="border-t border-slate-200 p-4 flex justify-end gap-2">
              <Button size="sm" variant="outline" onClick={() => setOpenExtractDialog(false)}>Cancel</Button>
              <Button size="sm" onClick={handleExtract} disabled={extractLoading}>{extractLoading ? 'Extracting...' : 'Extract Clauses'}</Button>
            </div>
          </Card>
        </div>
      )}

      <p className="text-[11px] text-slate-400">
        Clause detection covers payment terms, termination, confidentiality, liability,
        indemnification, warranty, IP ownership, SLA, non-compete, governing law,
        dispute resolution, force majeure, assignment, pricing, delivery, acceptance,
        audit rights and data protection. Risk scoring flags absolute terms (unlimited,
        sole discretion, immediately) and adjusts severity accordingly.
      </p>
    </div>
  );
}
