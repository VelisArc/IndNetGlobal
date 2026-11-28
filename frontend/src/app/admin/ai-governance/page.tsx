'use client';

import { useState, useEffect, useCallback } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { DataTable, ColumnDef } from '@/components/ui/data-table';
import { Modal } from '@/components/ui/modal';
import { format } from 'date-fns';
import { api } from '@/lib/api';
import { toast } from 'sonner';
import {
  Plus, Search, Filter, ChevronDown, ChevronUp,
  Brain, Activity, AlertTriangle, CheckCircle,
  XCircle, Clock, BarChart, Shield, FileText,
  RefreshCw, Eye, Edit, Trash2, Download,
  Zap, Globe, Lock, Unlock, History,
  Building2, Users
} from 'lucide-react';

const API_BASE = '/private/ai-governance';

interface Model {
  id: string;
  name: string;
  description: string;
  framework: string;
  taskType: string;
  status: 'draft' | 'pending_approval' | 'approved' | 'deployed' | 'deprecated' | 'archived';
  version: string;
  ownerId: string;
  ownerName: string;
  organizationId: string;
  organizationName: string;
  createdAt: string;
  updatedAt: string;
  deployedAt?: string;
  tags: string[];
  metadata: Record<string, unknown>;
}

interface MonitoringAlert {
  id: string;
  modelId: string;
  modelName: string;
  organizationId: string;
  organizationName: string;
  alertType: 'data_drift' | 'concept_drift' | 'performance_degradation' | 'latency_anomaly' | 'error_rate_anomaly' | 'throughput_anomaly' | 'resource_exhaustion';
  severity: 'info' | 'low' | 'medium' | 'high' | 'critical';
  message: string;
  metricName?: string;
  currentValue?: number;
  threshold?: number;
  status: 'active' | 'acknowledged' | 'resolved' | 'dismissed';
  detectedAt: string;
  acknowledgedAt?: string;
  resolvedAt?: string;
}

interface ExplainabilityReport {
  id: string;
  modelId: string;
  modelName: string;
  organizationId: string;
  organizationName: string;
  method: 'shap_tree' | 'shap_kernel' | 'shap_deep' | 'shap_gradient' | 'lime' | 'integrated_gradients' | 'permutation' | 'counterfactual' | 'anchors' | 'prototypes';
  scope: 'global' | 'local' | 'cohort';
  status: 'pending' | 'running' | 'completed' | 'failed';
  inputData?: Record<string, unknown>;
  results?: Record<string, unknown>;
  createdAt: string;
  completedAt?: string;
}

interface FairnessReport {
  id: string;
  modelId: string;
  modelName: string;
  organizationId: string;
  organizationName: string;
  metrics: ('demographic_parity' | 'equal_opportunity' | 'equalized_odds' | 'calibration' | 'individual_fairness' | 'counterfactual_fairness' | 'disparate_impact' | 'statistical_parity' | 'fpr_parity' | 'fnr_parity' | 'ppv_parity' | 'npv_parity' | 'accuracy_parity')[];
  status: 'pending' | 'running' | 'completed' | 'failed';
  sensitiveAttributes: string[];
  results?: Record<string, unknown>;
  mitigationRecommendations?: string[];
  createdAt: string;
  completedAt?: string;
}

interface AuditLog {
  id: string;
  modelId: string;
  modelName: string;
  organizationId: string;
  organizationName: string;
  action: 'create' | 'update' | 'deploy' | 'rollback' | 'approve' | 'reject' | 'archive' | 'explainability_generated' | 'fairness_audited' | 'drift_detected' | 'compliance_assessed';
  actorId: string;
  actorName: string;
  beforeState?: Record<string, unknown>;
  afterState?: Record<string, unknown>;
  metadata?: Record<string, unknown>;
  createdAt: string;
}

interface ComplianceAssessment {
  id: string;
  modelId: string;
  modelName: string;
  organizationId: string;
  organizationName: string;
  framework: 'gdpr' | 'sox' | 'iso27001' | 'nist' | 'eu_ai_act' | 'custom';
  status: 'pending' | 'running' | 'compliant' | 'non_compliant' | 'partial';
  requirements: Array<{
    id: string;
    description: string;
    status: 'pass' | 'fail' | 'partial' | 'not_applicable';
    evidence?: string;
  }>;
  score: number;
  findings: string[];
  recommendations: string[];
  createdAt: string;
  completedAt?: string;
}

const MODEL_STATUSES = ['draft', 'pending_approval', 'approved', 'deployed', 'deprecated', 'archived'];
const ALERT_STATUSES = ['active', 'acknowledged', 'resolved', 'dismissed'];
const REPORT_STATUSES = ['pending', 'running', 'completed', 'failed'];
const COMPLIANCE_STATUSES = ['pending', 'running', 'compliant', 'non_compliant', 'partial'];

function formatDate(dateStr: string) {
  return format(new Date(dateStr), 'MMM dd, yyyy HH:mm');
}

function StatusBadge({ status, type }: { status: string; type: 'model' | 'alert' | 'report' | 'compliance' }) {
  const configs: Record<string, { bg: string; text: string; icon: React.ReactNode }> = {
    draft: { bg: 'bg-gray-100 text-gray-700', text: 'Draft', icon: <FileText className="w-3 h-3" /> },
    pending_approval: { bg: 'bg-yellow-100 text-yellow-700', text: 'Pending Approval', icon: <Clock className="w-3 h-3" /> },
    approved: { bg: 'bg-green-100 text-green-700', text: 'Approved', icon: <CheckCircle className="w-3 h-3" /> },
    deployed: { bg: 'bg-blue-100 text-blue-700', text: 'Deployed', icon: <Zap className="w-3 h-3" /> },
    deprecated: { bg: 'bg-orange-100 text-orange-700', text: 'Deprecated', icon: <AlertTriangle className="w-3 h-3" /> },
    archived: { bg: 'bg-gray-100 text-gray-500', text: 'Archived', icon: <XCircle className="w-3 h-3" /> },
    active: { bg: 'bg-red-100 text-red-700', text: 'Active', icon: <AlertTriangle className="w-3 h-3" /> },
    acknowledged: { bg: 'bg-yellow-100 text-yellow-700', text: 'Acknowledged', icon: <Clock className="w-3 h-3" /> },
    resolved: { bg: 'bg-green-100 text-green-700', text: 'Resolved', icon: <CheckCircle className="w-3 h-3" /> },
    dismissed: { bg: 'bg-gray-100 text-gray-500', text: 'Dismissed', icon: <XCircle className="w-3 h-3" /> },
    pending: { bg: 'bg-gray-100 text-gray-700', text: 'Pending', icon: <Clock className="w-3 h-3" /> },
    running: { bg: 'bg-blue-100 text-blue-700', text: 'Running', icon: <Activity className="w-3 h-3" /> },
    completed: { bg: 'bg-green-100 text-green-700', text: 'Completed', icon: <CheckCircle className="w-3 h-3" /> },
    failed: { bg: 'bg-red-100 text-red-700', text: 'Failed', icon: <XCircle className="w-3 h-3" /> },
    compliant: { bg: 'bg-green-100 text-green-700', text: 'Compliant', icon: <Shield className="w-3 h-3" /> },
    non_compliant: { bg: 'bg-red-100 text-red-700', text: 'Non-Compliant', icon: <AlertTriangle className="w-3 h-3" /> },
    partial: { bg: 'bg-yellow-100 text-yellow-700', text: 'Partial', icon: <AlertTriangle className="w-3 h-3" /> },
    not_applicable: { bg: 'bg-gray-100 text-gray-500', text: 'N/A', icon: <XCircle className="w-3 h-3" /> },
  };
  const config = configs[status] || { bg: 'bg-gray-100 text-gray-700', text: status, icon: <FileText className="w-3 h-3" /> };
  return (
    <Badge className={`${config.bg} gap-1`} variant="outline">
      {config.icon} {config.text}
    </Badge>
  );
}

export default function AdminAIGovernancePage() {
  const [activeTab, setActiveTab] = useState('models');
  const [models, setModels] = useState<Model[]>([]);
  const [alerts, setAlerts] = useState<MonitoringAlert[]>([]);
  const [explainabilityReports, setExplainabilityReports] = useState<ExplainabilityReport[]>([]);
  const [fairnessReports, setFairnessReports] = useState<FairnessReport[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [complianceAssessments, setComplianceAssessments] = useState<ComplianceAssessment[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [orgFilter, setOrgFilter] = useState('');

  const fetchModels = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (searchQuery) params.append('search', searchQuery);
      if (statusFilter) params.append('status', statusFilter);
      if (orgFilter) params.append('organizationId', orgFilter);
      params.append('limit', '100');
      const response = await api.get(`${API_BASE}/models?${params}`);
      setModels(response.data.data || response.data);
    } catch (error) {
      toast.error('Failed to fetch models');
    }
  }, [searchQuery, statusFilter, orgFilter]);

  const fetchAlerts = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (searchQuery) params.append('search', searchQuery);
      if (statusFilter) params.append('status', statusFilter);
      if (orgFilter) params.append('organizationId', orgFilter);
      params.append('limit', '100');
      const response = await api.get(`${API_BASE}/alerts?${params}`);
      setAlerts(response.data.data || response.data);
    } catch (error) {
      toast.error('Failed to fetch alerts');
    }
  }, [searchQuery, statusFilter, orgFilter]);

  const fetchExplainabilityReports = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (searchQuery) params.append('search', searchQuery);
      if (orgFilter) params.append('organizationId', orgFilter);
      params.append('limit', '100');
      const response = await api.get(`${API_BASE}/explainability/reports?${params}`);
      setExplainabilityReports(response.data.data || response.data);
    } catch (error) {
      toast.error('Failed to fetch explainability reports');
    }
  }, [searchQuery, orgFilter]);

  const fetchFairnessReports = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (searchQuery) params.append('search', searchQuery);
      if (orgFilter) params.append('organizationId', orgFilter);
      params.append('limit', '100');
      const response = await api.get(`${API_BASE}/fairness/reports?${params}`);
      setFairnessReports(response.data.data || response.data);
    } catch (error) {
      toast.error('Failed to fetch fairness reports');
    }
  }, [searchQuery, orgFilter]);

  const fetchAuditLogs = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (searchQuery) params.append('search', searchQuery);
      if (orgFilter) params.append('organizationId', orgFilter);
      params.append('limit', '100');
      const response = await api.get(`${API_BASE}/audit/logs?${params}`);
      setAuditLogs(response.data.data || response.data);
    } catch (error) {
      toast.error('Failed to fetch audit logs');
    }
  }, [searchQuery, orgFilter]);

  const fetchComplianceAssessments = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (searchQuery) params.append('search', searchQuery);
      if (statusFilter) params.append('status', statusFilter);
      if (orgFilter) params.append('organizationId', orgFilter);
      params.append('limit', '100');
      const response = await api.get(`${API_BASE}/compliance/assessments?${params}`);
      setComplianceAssessments(response.data.data || response.data);
    } catch (error) {
      toast.error('Failed to fetch compliance assessments');
    }
  }, [searchQuery, statusFilter, orgFilter]);

  useEffect(() => {
    const loadData = async () => {
      setLoading(true);
      await Promise.all([
        fetchModels(),
        fetchAlerts(),
        fetchExplainabilityReports(),
        fetchFairnessReports(),
        fetchAuditLogs(),
        fetchComplianceAssessments(),
      ]);
      setLoading(false);
    };
    loadData();
  }, [fetchModels, fetchAlerts, fetchExplainabilityReports, fetchFairnessReports, fetchAuditLogs, fetchComplianceAssessments]);

  const modelColumns: ColumnDef<Model>[] = [
    { header: 'Name', accessorKey: 'name', cell: ({ row }) => (
      <div>
        <p className="font-medium">{row.getValue('name')}</p>
        <p className="text-sm text-gray-500">{row.getValue('description')?.substring(0, 50)}...</p>
      </div>
    )},
    { header: 'Organization', accessorKey: 'organizationName' },
    { header: 'Framework', accessorKey: 'framework' },
    { header: 'Task Type', accessorKey: 'taskType' },
    { header: 'Version', accessorKey: 'version' },
    { header: 'Status', accessorKey: 'status', cell: ({ row }) => (
      <StatusBadge status={row.getValue('status')} type="model" />
    )},
    { header: 'Owner', accessorKey: 'ownerName' },
    { header: 'Created', accessorKey: 'createdAt', cell: ({ row }) => formatDate(row.getValue('createdAt')) },
    { header: 'Deployed', accessorKey: 'deployedAt', cell: ({ row }) => row.getValue('deployedAt') ? formatDate(row.getValue('deployedAt')) : '-' },
  ];

  const alertColumns: ColumnDef<MonitoringAlert>[] = [
    { header: 'Model', accessorKey: 'modelName' },
    { header: 'Organization', accessorKey: 'organizationName' },
    { header: 'Type', accessorKey: 'alertType', cell: ({ row }) => (
      <Badge variant="outline">{row.getValue('alertType').replace(/_/g, ' ')}</Badge>
    )},
    { header: 'Severity', accessorKey: 'severity', cell: ({ row }) => {
      const sev = row.getValue('severity');
      const colors = { info: 'bg-blue-100 text-blue-700', low: 'bg-green-100 text-green-700', medium: 'bg-yellow-100 text-yellow-700', high: 'bg-orange-100 text-orange-700', critical: 'bg-red-100 text-red-700' };
      return <Badge className={colors[sev as keyof typeof colors]}>{sev}</Badge>;
    }},
    { header: 'Message', accessorKey: 'message' },
    { header: 'Metric', accessorKey: 'metricName' },
    { header: 'Current / Threshold', accessorKey: 'values', cell: ({ row }) => {
      const current = row.getValue('currentValue');
      const threshold = row.getValue('threshold');
      return current !== undefined && threshold !== undefined ? `${current} / ${threshold}` : '-';
    }},
    { header: 'Status', accessorKey: 'status', cell: ({ row }) => (
      <StatusBadge status={row.getValue('status')} type="alert" />
    )},
    { header: 'Detected', accessorKey: 'detectedAt', cell: ({ row }) => formatDate(row.getValue('detectedAt')) },
  ];

  const explainabilityColumns: ColumnDef<ExplainabilityReport>[] = [
    { header: 'Model', accessorKey: 'modelName' },
    { header: 'Organization', accessorKey: 'organizationName' },
    { header: 'Method', accessorKey: 'method' },
    { header: 'Scope', accessorKey: 'scope' },
    { header: 'Status', accessorKey: 'status', cell: ({ row }) => (
      <StatusBadge status={row.getValue('status')} type="report" />
    )},
    { header: 'Created', accessorKey: 'createdAt', cell: ({ row }) => formatDate(row.getValue('createdAt')) },
    { header: 'Completed', accessorKey: 'completedAt', cell: ({ row }) => row.getValue('completedAt') ? formatDate(row.getValue('completedAt')) : '-' },
  ];

  const fairnessColumns: ColumnDef<FairnessReport>[] = [
    { header: 'Model', accessorKey: 'modelName' },
    { header: 'Organization', accessorKey: 'organizationName' },
    { header: 'Metrics', accessorKey: 'metrics', cell: ({ row }) => (
      <div className="flex flex-wrap gap-1">
        {(row.getValue('metrics') as string[]).map(m => (
          <Badge key={m} variant="outline" className="text-xs">{m.replace(/_/g, ' ')}</Badge>
        ))}
      </div>
    )},
    { header: 'Sensitive Attrs', accessorKey: 'sensitiveAttributes', cell: ({ row }) => (
      <div className="flex flex-wrap gap-1">
        {(row.getValue('sensitiveAttributes') as string[]).map(a => (
          <Badge key={a} variant="secondary" className="text-xs">{a}</Badge>
        ))}
      </div>
    )},
    { header: 'Status', accessorKey: 'status', cell: ({ row }) => (
      <StatusBadge status={row.getValue('status')} type="report" />
    )},
    { header: 'Created', accessorKey: 'createdAt', cell: ({ row }) => formatDate(row.getValue('createdAt')) },
  ];

  const auditColumns: ColumnDef<AuditLog>[] = [
    { header: 'Model', accessorKey: 'modelName' },
    { header: 'Organization', accessorKey: 'organizationName' },
    { header: 'Action', accessorKey: 'action' },
    { header: 'Actor', accessorKey: 'actorName' },
    { header: 'Timestamp', accessorKey: 'createdAt', cell: ({ row }) => formatDate(row.getValue('createdAt')) },
  ];

  const complianceColumns: ColumnDef<ComplianceAssessment>[] = [
    { header: 'Model', accessorKey: 'modelName' },
    { header: 'Organization', accessorKey: 'organizationName' },
    { header: 'Framework', accessorKey: 'framework', cell: ({ row }) => row.getValue('framework').toUpperCase() },
    { header: 'Status', accessorKey: 'status', cell: ({ row }) => (
      <StatusBadge status={row.getValue('status')} type="compliance" />
    )},
    { header: 'Score', accessorKey: 'score', cell: ({ row }) => `${row.getValue('score')}%` },
    { header: 'Created', accessorKey: 'createdAt', cell: ({ row }) => formatDate(row.getValue('createdAt')) },
    { header: 'Completed', accessorKey: 'completedAt', cell: ({ row }) => row.getValue('completedAt') ? formatDate(row.getValue('completedAt')) : '-' },
  ];

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">AI Governance (Admin)</h1>
          <p className="text-gray-600">Platform-wide AI/ML model governance, monitoring, and compliance</p>
        </div>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <TabsList className="grid w-full grid-cols-7">
          <TabsTrigger value="models"><Brain className="w-4 h-4 mr-2" /> Models</TabsTrigger>
          <TabsTrigger value="monitoring"><Activity className="w-4 h-4 mr-2" /> Monitoring</TabsTrigger>
          <TabsTrigger value="explainability"><BarChart className="w-4 h-4 mr-2" /> Explainability</TabsTrigger>
          <TabsTrigger value="fairness"><Shield className="w-4 h-4 mr-2" /> Fairness</TabsTrigger>
          <TabsTrigger value="audit"><FileText className="w-4 h-4 mr-2" /> Audit Log</TabsTrigger>
          <TabsTrigger value="compliance"><Lock className="w-4 h-4 mr-2" /> Compliance</TabsTrigger>
          <TabsTrigger value="overview"><Building2 className="w-4 h-4 mr-2" /> Overview</TabsTrigger>
        </TabsList>

        <TabsContent value="models">
          <div className="space-y-4">
            <div className="flex gap-4 flex-wrap">
              <Input placeholder="Search models..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="max-w-md" />
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-48"><SelectValue placeholder="All Statuses" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="">All Statuses</SelectItem>
                  {MODEL_STATUSES.map(s => <SelectItem key={s} value={s}>{s.replace('_', ' ')}</SelectItem>)}
                </SelectContent>
              </Select>
              <Input placeholder="Organization ID..." value={orgFilter} onChange={(e) => setOrgFilter(e.target.value)} className="w-48" />
              <Button variant="outline" onClick={fetchModels}><RefreshCw className="w-4 h-4" /></Button>
            </div>
            {loading ? (
              <div className="flex justify-center py-12">Loading...</div>
            ) : (
              <DataTable columns={modelColumns} data={models} />
            )}
          </div>
        </TabsContent>

        <TabsContent value="monitoring">
          <div className="space-y-4">
            <div className="flex gap-4 flex-wrap">
              <Input placeholder="Search alerts..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="max-w-md" />
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-48"><SelectValue placeholder="All Statuses" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="">All Statuses</SelectItem>
                  {ALERT_STATUSES.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                </SelectContent>
              </Select>
              <Input placeholder="Organization ID..." value={orgFilter} onChange={(e) => setOrgFilter(e.target.value)} className="w-48" />
              <Button variant="outline" onClick={fetchAlerts}><RefreshCw className="w-4 h-4" /></Button>
            </div>
            {loading ? (
              <div className="flex justify-center py-12">Loading...</div>
            ) : (
              <DataTable columns={alertColumns} data={alerts} />
            )}
          </div>
        </TabsContent>

        <TabsContent value="explainability">
          <div className="space-y-4">
            <div className="flex gap-4 flex-wrap">
              <Input placeholder="Search reports..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="max-w-md" />
              <Input placeholder="Organization ID..." value={orgFilter} onChange={(e) => setOrgFilter(e.target.value)} className="w-48" />
              <Button variant="outline" onClick={fetchExplainabilityReports}><RefreshCw className="w-4 h-4" /></Button>
            </div>
            {loading ? (
              <div className="flex justify-center py-12">Loading...</div>
            ) : (
              <DataTable columns={explainabilityColumns} data={explainabilityReports} />
            )}
          </div>
        </TabsContent>

        <TabsContent value="fairness">
          <div className="space-y-4">
            <div className="flex gap-4 flex-wrap">
              <Input placeholder="Search reports..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="max-w-md" />
              <Input placeholder="Organization ID..." value={orgFilter} onChange={(e) => setOrgFilter(e.target.value)} className="w-48" />
              <Button variant="outline" onClick={fetchFairnessReports}><RefreshCw className="w-4 h-4" /></Button>
            </div>
            {loading ? (
              <div className="flex justify-center py-12">Loading...</div>
            ) : (
              <DataTable columns={fairnessColumns} data={fairnessReports} />
            )}
          </div>
        </TabsContent>

        <TabsContent value="audit">
          <div className="space-y-4">
            <div className="flex gap-4 flex-wrap">
              <Input placeholder="Search logs..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="max-w-md" />
              <Input placeholder="Organization ID..." value={orgFilter} onChange={(e) => setOrgFilter(e.target.value)} className="w-48" />
              <Button variant="outline" onClick={fetchAuditLogs}><RefreshCw className="w-4 h-4" /></Button>
            </div>
            {loading ? (
              <div className="flex justify-center py-12">Loading...</div>
            ) : (
              <DataTable columns={auditColumns} data={auditLogs} />
            )}
          </div>
        </TabsContent>

        <TabsContent value="compliance">
          <div className="space-y-4">
            <div className="flex gap-4 flex-wrap">
              <Input placeholder="Search assessments..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="max-w-md" />
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-48"><SelectValue placeholder="All Statuses" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="">All Statuses</SelectItem>
                  {COMPLIANCE_STATUSES.map(s => <SelectItem key={s} value={s}>{s.replace('_', ' ')}</SelectItem>)}
                </SelectContent>
              </Select>
              <Input placeholder="Organization ID..." value={orgFilter} onChange={(e) => setOrgFilter(e.target.value)} className="w-48" />
              <Button variant="outline" onClick={fetchComplianceAssessments}><RefreshCw className="w-4 h-4" /></Button>
            </div>
            {loading ? (
              <div className="flex justify-center py-12">Loading...</div>
            ) : (
              <DataTable columns={complianceColumns} data={complianceAssessments} />
            )}
          </div>
        </TabsContent>

        <TabsContent value="overview">
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium">Total Models</CardTitle>
                  <Brain className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">{models.length}</div>
                  <p className="text-xs text-muted-foreground">Across all organizations</p>
                </CardContent>
              </Card>
              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium">Active Alerts</CardTitle>
                  <Activity className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">{alerts.filter(a => a.status === 'active').length}</div>
                  <p className="text-xs text-muted-foreground">Requires attention</p>
                </CardContent>
              </Card>
              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium">Deployed Models</CardTitle>
                  <Zap className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">{models.filter(m => m.status === 'deployed').length}</div>
                  <p className="text-xs text-muted-foreground">Currently in production</p>
                </CardContent>
              </Card>
              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium">Compliance Score</CardTitle>
                  <Shield className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">
                    {complianceAssessments.length > 0
                      ? Math.round(complianceAssessments.reduce((a, b) => a + b.score, 0) / complianceAssessments.length)
                      : 0}%
                  </div>
                  <p className="text-xs text-muted-foreground">Average across assessments</p>
                </CardContent>
              </Card>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <Card>
                <CardHeader><CardTitle>Models by Status</CardTitle></CardHeader>
                <CardContent>
                  <div className="space-y-2">
                    {MODEL_STATUSES.map(status => {
                      const count = models.filter(m => m.status === status).length;
                      const configs: Record<string, { bg: string; text: string }> = {
                        draft: { bg: 'bg-gray-100 text-gray-700', text: 'Draft' },
                        pending_approval: { bg: 'bg-yellow-100 text-yellow-700', text: 'Pending Approval' },
                        approved: { bg: 'bg-green-100 text-green-700', text: 'Approved' },
                        deployed: { bg: 'bg-blue-100 text-blue-700', text: 'Deployed' },
                        deprecated: { bg: 'bg-orange-100 text-orange-700', text: 'Deprecated' },
                        archived: { bg: 'bg-gray-100 text-gray-500', text: 'Archived' },
                      };
                      const config = configs[status];
                      return (
                        <div key={status} className="flex items-center justify-between">
                          <Badge className={`${config.bg} gap-1`} variant="outline">{config.text}</Badge>
                          <span className="font-medium">{count}</span>
                        </div>
                      );
                    })}
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader><CardTitle>Alerts by Severity</CardTitle></CardHeader>
                <CardContent>
                  <div className="space-y-2">
                    {['critical', 'high', 'medium', 'low', 'info'].map(severity => {
                      const count = alerts.filter(a => a.severity === severity).length;
                      const colors: Record<string, string> = { info: 'bg-blue-100 text-blue-700', low: 'bg-green-100 text-green-700', medium: 'bg-yellow-100 text-yellow-700', high: 'bg-orange-100 text-orange-700', critical: 'bg-red-100 text-red-700' };
                      return (
                        <div key={severity} className="flex items-center justify-between">
                          <Badge className={`${colors[severity]} gap-1`} variant="outline">{severity}</Badge>
                          <span className="font-medium">{count}</span>
                        </div>
                      );
                    })}
                  </div>
                </CardContent>
              </Card>
            </div>

            <Card>
              <CardHeader><CardTitle>Recent Audit Activity</CardTitle></CardHeader>
              <CardContent>
                <DataTable columns={auditColumns} data={auditLogs.slice(0, 10)} />
              </CardContent>
            </Card>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
