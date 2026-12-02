'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  CheckCircle2,
  Clock,
  Copy,
  RefreshCw,
  ShieldAlert,
  X,
} from '@/components/icons/lucide-fallback';
import { Toaster, toast } from 'sonner';
import { anomalyCreateRule, apiGet, apiErrorMessage } from '@/lib/api';
import {
  anomalyListRules,
  anomalyListRecords,
  anomalyRunDetection,
  anomalyResolveRecord,
  anomalyGetDashboard,
  anomalySubmitFeedback,
  anomalyToggleRule,
  AnomalyDetectionRule,
  AnomalyRecord,
  AnomalyDashboard,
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

const SEVERITY_LABELS: Record<string, { label: string; color: string }> = {
  critical: { label: 'Critical', color: 'bg-red-100 text-red-700 border border-red-200' },
  high: { label: 'High', color: 'bg-orange-100 text-orange-700 border border-orange-200' },
  medium: { label: 'Medium', color: 'bg-amber-100 text-amber-700 border border-amber-200' },
  low: { label: 'Low', color: 'bg-emerald-100 text-emerald-700 border border-emerald-200' },
};

const STATUS_LABELS: Record<string, { label: string; color: string }> = {
  open: { label: 'Open', color: 'bg-slate-100 text-slate-700 border border-slate-200' },
  investigating: { label: 'Investigating', color: 'bg-blue-100 text-blue-700 border border-blue-200' },
  resolved_legitimate: { label: 'Legitimate', color: 'bg-blue-50 text-blue-700 border border-blue-200' },
  resolved_false_positive: { label: 'False Positive', color: 'bg-emerald-50 text-emerald-700 border border-emerald-200' },
  resolved_true_positive: { label: 'True Positive', color: 'bg-red-50 text-red-700 border border-red-200' },
  dismissed: { label: 'Dismissed', color: 'bg-slate-50 text-slate-500 border border-slate-200' },
};

const METHOD_LABELS: Record<string, string> = {
  statistical_zscore: 'Statistical Z-Score',
  statistical_iqr: 'Statistical IQR',
  threshold_fixed: 'Fixed Threshold',
  percentile_threshold: 'Percentile Threshold',
  time_series_forecast: 'Time Series Forecast',
  benford_law: "Benford's Law",
  ml_isolation_forest: 'Isolation Forest (ML)',
};

const ENTITY_LABELS: Record<string, string> = {
  invoice: 'Invoice',
  purchase_order: 'Purchase Order',
  payment: 'Payment',
  expense: 'Expense',
  transaction: 'Transaction',
  contract: 'Contract',
  supplier: 'Supplier',
  inventory: 'Inventory',
};

interface RuleFormData {
  rule_name: string;
  description: string;
  entity_type: string;
  detection_method: string;
  severity: string;
  status: string;
  parameters: string;
}

function parseMoney(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return '—';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

export default function AnomalyDetectionPage() {
  const orgId = typeof localStorage !== 'undefined'
    ? localStorage.getItem('organization_id') || ''
    : '';

  const [dashboard, setDashboard] = useState<AnomalyDashboard | null>(null);
  const [rules, setRules] = useState<AnomalyDetectionRule[]>([]);
  const [anomalies, setAnomalies] = useState<AnomalyRecord[]>([]);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 20,
    total: 0,
    total_pages: 1,
  });
  const [loading, setLoading] = useState(true);
  const [ruleLoading, setRuleLoading] = useState(false);
  const [detectLoading, setDetectLoading] = useState(false);
  const [openRuleDialog, setOpenRuleDialog] = useState(false);
  const [ruleForm, setRuleForm] = useState<RuleFormData>({
    rule_name: '',
    description: '',
    entity_type: 'invoice',
    detection_method: 'statistical_zscore',
    severity: 'medium',
    status: 'active',
    parameters: '{}',
  });
  const [entityFilter, setEntityFilter] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [severityFilter, setSeverityFilter] = useState<string>('');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [dashRes, rulesRes, anomaliesRes] = await Promise.all([
        anomalyGetDashboard(orgId),
        anomalyListRules(orgId, { entity_type: entityFilter || undefined, status: statusFilter || undefined, severity: severityFilter || undefined }),
        anomalyListRecords(orgId, {
          entity_type: entityFilter || undefined,
          status: statusFilter || undefined,
          severity: severityFilter || undefined,
          page: pagination.page,
          limit: pagination.limit,
        }),
      ]);
      setDashboard(dashRes);
      setRules(Array.isArray(rulesRes) ? rulesRes : []);
      setAnomalies(Array.isArray(anomaliesRes.data) ? anomaliesRes.data : []);
      setPagination((prev) => ({
        ...prev,
        total: anomaliesRes.total,
        total_pages: anomaliesRes.total_pages,
      }));
    } catch (caught) {
      setError(apiErrorMessage(caught, 'Could not load anomaly detection data.'));
      toast.error(apiErrorMessage(caught, 'Failed to load data'));
    } finally {
      setLoading(false);
    }
  }, [orgId, entityFilter, statusFilter, severityFilter, pagination.page, pagination.limit]);

  useEffect(() => { void load(); }, [load]);

  const severityOrder: Record<string, number> = { critical: 0, high: 1, medium: 2, low: 3 };
  const rulesBySeverity = useMemo(() => {
    return [...rules].sort((a, b) => (severityOrder[a.severity] || 99) - (severityOrder[b.severity] || 99));
  }, [rules]);

  const handleCreateRule = async () => {
    let parameters: Record<string, any> = {};
    try {
      parameters = ruleForm.parameters ? JSON.parse(ruleForm.parameters) : {};
    } catch {
      toast.error('Parameters must be valid JSON');
      return;
    }
    setRuleLoading(true);
    try {
      await anomalyCreateRule(orgId, {
        rule_name: ruleForm.rule_name,
        description: ruleForm.description || undefined,
        entity_type: ruleForm.entity_type,
        detection_method: ruleForm.detection_method,
        severity: ruleForm.severity,
        status: ruleForm.status,
        parameters,
      });
      toast.success('Detection rule created');
      setOpenRuleDialog(false);
      setRuleForm({
        rule_name: '',
        description: '',
        entity_type: 'invoice',
        detection_method: 'statistical_zscore',
        severity: 'medium',
        status: 'active',
        parameters: '{}',
      });
      void load();
    } catch (caught) {
      toast.error(apiErrorMessage(caught, 'Failed to create rule'));
    } finally {
      setRuleLoading(false);
    }
  };

  const handleRunDetection = async () => {
    setDetectLoading(true);
    try {
      const result = await anomalyRunDetection(orgId, {
        entity_type: entityFilter || undefined,
        lookback_days: 90,
      });
      toast.success(
        `Detection complete: ${result.anomalies_detected || 0} anomalies found across ${result.rules_evaluated || 0} rules`,
      );
      void load();
    } catch (caught) {
      toast.error(apiErrorMessage(caught, 'Detection run failed'));
    } finally {
      setDetectLoading(false);
    }
  };

  const handleResolve = async (id: string, status: string) => {
    try {
      await anomalyResolveRecord(orgId, id, { status });
      toast.success(`Anomaly marked as ${status}`);
      void load();
    } catch (caught) {
      toast.error(apiErrorMessage(caught, 'Failed to resolve anomaly'));
    }
  };

  const handleToggleRule = async (id: string, status: string) => {
    try {
      await anomalyToggleRule(orgId, id, status === 'active' ? 'inactive' : 'active');
      toast.success(`Rule ${status === 'active' ? 'deactivated' : 'activated'}`);
      void load();
    } catch (caught) {
      toast.error(apiErrorMessage(caught, 'Failed to toggle rule'));
    }
  };

  const handleSubmitFeedback = async (anomalyId: string, feedbackType: string) => {
    try {
      await anomalySubmitFeedback(orgId, { anomaly_id: anomalyId, feedback_type: feedbackType });
      toast.success(`Feedback recorded: ${feedbackType}`);
      void load();
    } catch (caught) {
      toast.error(apiErrorMessage(caught, 'Failed to submit feedback'));
    }
  };

  const severityCount = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const a of anomalies) counts[a.severity] = (counts[a.severity] || 0) + 1;
    return counts;
  }, [anomalies]);

  return (
    <div className="space-y-5">
      <Toaster position="top-right" richColors />

      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-slate-900">AI Anomaly & Fraud Detection</h1>
          <p className="mt-1 max-w-3xl text-sm text-slate-500">
            Statistical, rules-based and ML-powered anomaly detection across invoices,
            purchase orders, payments, expenses, contracts and supplier transactions.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() => void load()}
            disabled={loading}
            leftIcon={<RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />}
          >
            Refresh
          </Button>
          <Button
            size="sm"
            onClick={handleRunDetection}
            disabled={detectLoading}
            leftIcon={<ShieldAlert className="h-3.5 w-3.5" />}
          >
            Run Detection
          </Button>
        </div>
      </header>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          {error}
        </div>
      )}

      {/* Dashboard cards */}
      {dashboard && (
        <div className="grid gap-3 sm:grid-cols-4">
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">Total Anomalies</p>
                  <p className="mt-1 text-2xl font-semibold text-slate-900">{dashboard.total_anomalies}</p>
                </div>
                <div className="p-2 rounded bg-slate-100">
                  <Bell className="h-5 w-5 text-slate-500" />
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">Open</p>
                  <p className="mt-1 text-2xl font-semibold text-slate-900">{dashboard.open_anomalies}</p>
                </div>
                <div className="p-2 rounded bg-slate-100">
                  <Clock className="h-5 w-5 text-slate-500" />
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">Critical</p>
                  <p className="mt-1 text-2xl font-semibold text-red-700">{dashboard.critical_anomalies}</p>
                </div>
                <div className="p-2 rounded bg-red-50">
                  <ShieldAlert className="h-5 w-5 text-red-500" />
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">Detection Rules</p>
                  <p className="mt-1 text-2xl font-semibold text-slate-900">{rules.length}</p>
                </div>
                <div className="p-2 rounded bg-slate-100">
                  <CheckCircle2 className="h-5 w-5 text-slate-500" />
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Filters + actions */}
      <div className="flex flex-wrap items-end justify-between gap-3 sm:items-center">
        <div className="flex flex-wrap items-center gap-3">
          <Label htmlFor="entity-filter" className="text-[10px] font-medium text-slate-500 uppercase">
            Entity Type
          </Label>
          <Select
            value={entityFilter}
            onValueChange={(v) => {
              setEntityFilter(v);
              setPagination((p) => ({ ...p, page: 1 }));
            }}
          >
            <SelectTrigger id="entity-filter" className="w-40">
              <SelectValue placeholder="All entities" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="">All</SelectItem>
              {Object.entries(ENTITY_LABELS).map(([key, label]) => (
                <SelectItem key={key} value={key}>{label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select
            value={statusFilter}
            onValueChange={(v) => {
              setStatusFilter(v);
              setPagination((p) => ({ ...p, page: 1 }));
            }}
          >
            <SelectTrigger className="w-36">
              <SelectValue placeholder="All statuses" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="">All</SelectItem>
              {Object.entries(STATUS_LABELS).map(([key, label]) => (
                <SelectItem key={key} value={key}>{label.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select
            value={severityFilter}
            onValueChange={(v) => {
              setSeverityFilter(v);
              setPagination((p) => ({ ...p, page: 1 }));
            }}
          >
            <SelectTrigger className="w-36">
              <SelectValue placeholder="All severities" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="">All</SelectItem>
              {Object.entries(SEVERITY_LABELS).map(([key, label]) => (
                <SelectItem key={key} value={key}>{label.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <Button
          onClick={() => setOpenRuleDialog(true)}
          leftIcon={<ArrowRight className="h-3.5 w-3.5" />}
        >
          Add Detection Rule
        </Button>
      </div>

      {/* Recent anomalies table */}
      <section className="border border-slate-200 rounded-lg bg-white p-5">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm font-semibold text-slate-900">Detected Anomalies</h2>
          <p className="text-[10px] text-slate-500">
            {pagination.total} anomalies across {rulesBySeverity.length} active rules
          </p>
        </div>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="text-[10px] font-medium text-slate-500">Reference</TableHead>
                <TableHead className="text-[10px] font-medium text-slate-500">Type</TableHead>
                <TableHead className="text-[10px] font-medium text-slate-500">Anomaly</TableHead>
                <TableHead className="text-[10px] font-medium text-slate-500 text-right">Score</TableHead>
                <TableHead className="text-[10px] font-medium text-slate-500">Severity</TableHead>
                <TableHead className="text-[10px] font-medium text-slate-500">Status</TableHead>
                <TableHead className="text-[10px] font-medium text-slate-500 text-right">Detected</TableHead>
                <TableHead className="text-[10px] font-medium text-slate-500 text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {anomalies.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} className="pb-8 text-center text-slate-400 text-xs">
                    No anomalies detected yet. Create a detection rule and run detection.
                  </TableCell>
                </TableRow>
              ) : (
                anomalies.map((a) => (
                  <TableRow key={a.id} className="group hover:bg-slate-50">
                    <TableCell className="pb-3 font-medium text-slate-900 text-xs">
                      {a.entity_reference}
                    </TableCell>
                    <TableCell className="pb-3 text-slate-500 text-xs">
                      {ENTITY_LABELS[a.entity_type] || a.entity_type}
                    </TableCell>
                    <TableCell className="pb-3 text-slate-900 text-xs">
                      {a.anomaly_type.replace(/_/g, ' ')}
                    </TableCell>
                    <TableCell className="pb-3 text-right font-mono text-slate-900 text-xs">
                      {a.anomaly_score.toFixed(1)}
                    </TableCell>
                    <TableCell className="pb-3">
                      <Badge variant="outline" className={SEVERITY_LABELS[a.severity]?.color}>
                        {SEVERITY_LABELS[a.severity]?.label ?? a.severity}
                      </Badge>
                    </TableCell>
                    <TableCell className="pb-3">
                      <Badge variant="outline" className={STATUS_LABELS[a.status]?.color}>
                        {STATUS_LABELS[a.status]?.label ?? a.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="pb-3 text-right text-slate-500 text-xs">
                      {new Date(a.detected_at).toLocaleDateString(undefined, {
                        month: 'short',
                        day: 'numeric',
                      })}
                    </TableCell>
                    <TableCell className="pb-3 text-right">
                      {a.status === 'open' && (
                        <Button size="sm" onClick={() => handleResolve(a.id, 'investigating')} variant="outline" className="h-6 min-w-[70px]">
                          Investigate
                        </Button>
                      )}
                      {a.status === 'open' || a.status === 'investigating' ? (
                        <>
                          <Button size="sm" onClick={() => handleSubmitFeedback(a.id, 'false_positive')} variant="outline" className="h-6 min-w-[60px] p-1" title="False Positive">
                            <X className="h-3 w-3" />
                          </Button>
                          <Button size="sm" onClick={() => handleSubmitFeedback(a.id, 'true_positive')} variant="outline" className="h-6 min-w-[60px] p-1" title="True Positive">
                            <CheckCircle2 className="h-3 w-3" />
                          </Button>
                        </>
                      ) : null}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
        {pagination.total > anomalies.length && (
          <div className="mt-3 flex items-center justify-between text-xs text-slate-500">
            <span>Showing {anomalies.length} of {pagination.total} anomalies</span>
            <div className="flex items-center gap-2">
              <Button size="sm" disabled={pagination.page === 1} onClick={() => setPagination((p) => ({ ...p, page: p.page - 1 }))}>Prev</Button>
              <Button size="sm" disabled={pagination.page >= pagination.total_pages} onClick={() => setPagination((p) => ({ ...p, page: p.page + 1 }))}>Next</Button>
            </div>
          </div>
        )}
      </section>

      {/* Detection rules */}
      <section className="border border-slate-200 rounded-lg bg-white p-5 mt-4">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm font-semibold text-slate-900">Detection Rules</h2>
          <Button size="sm" onClick={() => setOpenRuleDialog(true)}>+ Add Rule</Button>
        </div>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="text-[10px] font-medium text-slate-500">Rule Name</TableHead>
                <TableHead className="text-[10px] font-medium text-slate-500">Entity</TableHead>
                <TableHead className="text-[10px] font-medium text-slate-500">Method</TableHead>
                <TableHead className="text-[10px] font-medium text-slate-500 text-right">Severity</TableHead>
                <TableHead className="text-[10px] font-medium text-slate-500 text-right">Status</TableHead>
                <TableHead className="text-[10px] font-medium text-slate-500 text-right">Evaluations</TableHead>
                <TableHead className="text-[10px] font-medium text-slate-500 text-right">Anomalies</TableHead>
                <TableHead className="text-[10px] font-medium text-slate-500 text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rulesBySeverity.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} className="pb-8 text-center text-slate-400 text-xs">
                    No detection rules configured. Add your first rule to begin detecting anomalies.
                  </TableCell>
                </TableRow>
              ) : (
                rulesBySeverity.map((r) => (
                  <TableRow key={r.id} className="group hover:bg-slate-50">
                    <TableCell className="pb-3 font-medium text-slate-900 text-xs">{r.rule_name}</TableCell>
                    <TableCell className="pb-3 text-slate-500 text-xs">{ENTITY_LABELS[r.entity_type] || r.entity_type}</TableCell>
                    <TableCell className="pb-3 text-slate-500 text-xs">{METHOD_LABELS[r.detection_method] || r.detection_method}</TableCell>
                    <TableCell className="pb-3 text-right">
                      <Badge variant="outline" className={SEVERITY_LABELS[r.severity]?.color}>
                        {SEVERITY_LABELS[r.severity]?.label ?? r.severity}
                      </Badge>
                    </TableCell>
                    <TableCell className="pb-3 text-right">
                      <Badge variant="outline" className={r.status === 'active' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-slate-50 text-slate-500 border border-slate-200'}>
                        {r.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="pb-3 text-right font-mono text-slate-500 text-xs">{r.evaluation_count}</TableCell>
                    <TableCell className="pb-3 text-right font-mono text-slate-500 text-xs">{r.anomaly_count}</TableCell>
                    <TableCell className="pb-3 text-right">
                      <Button
                        size="sm"
                        onClick={() => handleToggleRule(r.id, r.status)}
                        variant="outline"
                        className="h-6 min-w-[64px] p-1"
                      >
                        {r.status === 'active' ? 'Deactivate' : 'Activate'}
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </section>

      {/* Add rule dialog (simple inline panel) */}
      {openRuleDialog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={() => setOpenRuleDialog(false)} />
          <Card className="relative w-full max-w-md mx-4 p-0">
            <CardHeader>
              <CardTitle>Add Detection Rule</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label className="text-xs font-medium text-slate-700">Rule Name</Label>
                  <Input
                    value={ruleForm.rule_name}
                    onChange={(e) => setRuleForm({ ...ruleForm, rule_name: e.target.value })}
                    placeholder="e.g. High-value invoice anomaly"
                  />
                </div>
                <div className="space-y-2">
                  <Label className="text-xs font-medium text-slate-700">Entity Type</Label>
                  <Select value={ruleForm.entity_type} onValueChange={(v) => setRuleForm({ ...ruleForm, entity_type: v })}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select" />
                    </SelectTrigger>
                    <SelectContent>
                      {Object.entries(ENTITY_LABELS).map(([key, label]) => (
                        <SelectItem key={key} value={key}>{label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label className="text-xs font-medium text-slate-700">Detection Method</Label>
                  <Select value={ruleForm.detection_method} onValueChange={(v) => setRuleForm({ ...ruleForm, detection_method: v })}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select" />
                    </SelectTrigger>
                    <SelectContent>
                      {Object.entries(METHOD_LABELS).map(([key, label]) => (
                        <SelectItem key={key} value={key}>{label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label className="text-xs font-medium text-slate-700">Severity</Label>
                  <Select value={ruleForm.severity} onValueChange={(v) => setRuleForm({ ...ruleForm, severity: v })}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select" />
                    </SelectTrigger>
                    <SelectContent>
                      {Object.entries(SEVERITY_LABELS).map(([key, label]) => (
                        <SelectItem key={key} value={key}>{label.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="space-y-2">
                <Label className="text-xs font-medium text-slate-700">Description</Label>
                <Input
                  value={ruleForm.description}
                  onChange={(e) => setRuleForm({ ...ruleForm, description: e.target.value })}
                  placeholder="What this rule detects..."
                />
              </div>
              <div className="space-y-2">
                <Label className="text-xs font-medium text-slate-700">Parameters (JSON)</Label>
                <Input
                  value={ruleForm.parameters}
                  onChange={(e) => setRuleForm({ ...ruleForm, parameters: e.target.value })}
                  placeholder='{"threshold": 10000}'
                />
                <p className="text-[10px] text-slate-500">Method-specific parameters as JSON</p>
              </div>
            </CardContent>
            <div className="border-t border-slate-200 p-4 flex justify-end gap-2">
              <Button size="sm" variant="outline" onClick={() => setOpenRuleDialog(false)}>
                Cancel
              </Button>
              <Button size="sm" onClick={handleCreateRule} disabled={ruleLoading}>
                {ruleLoading ? 'Creating...' : 'Create Rule'}
              </Button>
            </div>
          </Card>
        </div>
      )}

      <p className="text-[11px] text-slate-400">
        Detection uses statistical Z-score, IQR, percentile, fixed-threshold, Benford's
        Law and time-series forecasting. Each detected anomaly can be investigated,
        assigned, and resolved as true/false positive — feedback continuously tunes
        the engine.
      </p>
    </div>
  );
}
