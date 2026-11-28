'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { DataTable, ColumnDef } from '@/components/ui/data-table';
import { Modal } from '@/components/ui/modal';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { format } from 'date-fns';
import { api } from '@/lib/api';
import { toast } from 'sonner';
import {
  Plus, Search, Filter, ChevronDown, ChevronUp,
  Brain, Activity, AlertTriangle, CheckCircle,
  XCircle, Clock, BarChart, Shield, FileText,
  RefreshCw, Eye, Edit, Trash2, Download,
  Zap, Globe, Lock, Unlock, History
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
  organizationId: string;
  createdAt: string;
  updatedAt: string;
  deployedAt?: string;
  tags: string[];
  metadata: Record<string, unknown>;
}

interface GovernanceFormData extends Partial<Model> {
  artifactUri?: string;
  metrics?: string[] | Record<string, number>;
  modelId?: string;
  method?: string;
  scope?: string;
  inputData?: Record<string, unknown>;
  sensitiveAttributes?: string[];
}

interface ModelVersion {
  id: string;
  modelId: string;
  version: string;
  artifactUri: string;
  metadata: Record<string, unknown>;
  metrics: Record<string, number>;
  status: 'training' | 'validated' | 'staged' | 'production' | 'archived';
  createdAt: string;
  approvedAt?: string;
  approvedBy?: string;
}

interface MonitoringAlert {
  id: string;
  modelId: string;
  modelName: string;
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

const FRAMEWORKS = ['TensorFlow', 'PyTorch', 'scikit-learn', 'XGBoost', 'LightGBM', 'Hugging Face', 'ONNX', 'MLflow', 'Custom'];
const TASK_TYPES = ['classification', 'regression', 'clustering', 'nlp', 'computer_vision', 'recommendation', 'forecasting', 'anomaly_detection', 'generative', 'other'];
const MODEL_STATUSES = ['draft', 'pending_approval', 'approved', 'deployed', 'deprecated', 'archived'];
const ALERT_TYPES = ['data_drift', 'concept_drift', 'performance_degradation', 'latency_anomaly', 'error_rate_anomaly', 'throughput_anomaly', 'resource_exhaustion'];
const SEVERITIES = ['info', 'low', 'medium', 'high', 'critical'];
const EXPLAINABILITY_METHODS = ['shap_tree', 'shap_kernel', 'shap_deep', 'shap_gradient', 'lime', 'integrated_gradients', 'permutation', 'counterfactual', 'anchors', 'prototypes'];
const FAIRNESS_METRICS = ['demographic_parity', 'equal_opportunity', 'equalized_odds', 'calibration', 'individual_fairness', 'counterfactual_fairness', 'disparate_impact', 'statistical_parity', 'fpr_parity', 'fnr_parity', 'ppv_parity', 'npv_parity', 'accuracy_parity'];
const COMPLIANCE_FRAMEWORKS = ['gdpr', 'sox', 'iso27001', 'nist', 'eu_ai_act', 'custom'];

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

export default function AIGovernancePage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [activeTab, setActiveTab] = useState('models');
  const [models, setModels] = useState<Model[]>([]);
  const [versions, setVersions] = useState<ModelVersion[]>([]);
  const [alerts, setAlerts] = useState<MonitoringAlert[]>([]);
  const [explainabilityReports, setExplainabilityReports] = useState<ExplainabilityReport[]>([]);
  const [fairnessReports, setFairnessReports] = useState<FairnessReport[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [complianceAssessments, setComplianceAssessments] = useState<ComplianceAssessment[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [selectedModel, setSelectedModel] = useState<Model | null>(null);
  const [showModelModal, setShowModelModal] = useState(false);
  const [showVersionModal, setShowVersionModal] = useState(false);
  const [showExplainabilityModal, setShowExplainabilityModal] = useState(false);
  const [showFairnessModal, setShowFairnessModal] = useState(false);
  const [showComplianceModal, setShowComplianceModal] = useState(false);
  const [editingModel, setEditingModel] = useState<Model | null>(null);
  const [formData, setFormData] = useState<GovernanceFormData>({});

  const fetchModels = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (searchQuery) params.append('search', searchQuery);
      if (statusFilter) params.append('status', statusFilter);
      params.append('limit', '100');
      const response = await api.get(`${API_BASE}/models?${params}`);
      setModels(response.data.data || response.data);
    } catch (error) {
      toast.error('Failed to fetch models');
    }
  }, [searchQuery, statusFilter]);

  const fetchVersions = useCallback(async (modelId?: string) => {
    try {
      const params = new URLSearchParams();
      if (modelId) params.append('modelId', modelId);
      params.append('limit', '100');
      const response = await api.get(`${API_BASE}/models/versions?${params}`);
      setVersions(response.data.data || response.data);
    } catch (error) {
      toast.error('Failed to fetch versions');
    }
  }, []);

  const fetchAlerts = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (searchQuery) params.append('search', searchQuery);
      if (statusFilter) params.append('status', statusFilter);
      params.append('limit', '100');
      const response = await api.get(`${API_BASE}/alerts?${params}`);
      setAlerts(response.data.data || response.data);
    } catch (error) {
      toast.error('Failed to fetch alerts');
    }
  }, [searchQuery, statusFilter]);

  const fetchExplainabilityReports = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (searchQuery) params.append('search', searchQuery);
      params.append('limit', '100');
      const response = await api.get(`${API_BASE}/explainability/reports?${params}`);
      setExplainabilityReports(response.data.data || response.data);
    } catch (error) {
      toast.error('Failed to fetch explainability reports');
    }
  }, [searchQuery]);

  const fetchFairnessReports = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (searchQuery) params.append('search', searchQuery);
      params.append('limit', '100');
      const response = await api.get(`${API_BASE}/fairness/reports?${params}`);
      setFairnessReports(response.data.data || response.data);
    } catch (error) {
      toast.error('Failed to fetch fairness reports');
    }
  }, [searchQuery]);

  const fetchAuditLogs = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (searchQuery) params.append('search', searchQuery);
      params.append('limit', '100');
      const response = await api.get(`${API_BASE}/audit/logs?${params}`);
      setAuditLogs(response.data.data || response.data);
    } catch (error) {
      toast.error('Failed to fetch audit logs');
    }
  }, [searchQuery]);

  const fetchComplianceAssessments = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (searchQuery) params.append('search', searchQuery);
      params.append('limit', '100');
      const response = await api.get(`${API_BASE}/compliance/assessments?${params}`);
      setComplianceAssessments(response.data.data || response.data);
    } catch (error) {
      toast.error('Failed to fetch compliance assessments');
    }
  }, [searchQuery]);

  useEffect(() => {
    const loadData = async () => {
      setLoading(true);
      await Promise.all([
        fetchModels(),
        fetchVersions(),
        fetchAlerts(),
        fetchExplainabilityReports(),
        fetchFairnessReports(),
        fetchAuditLogs(),
        fetchComplianceAssessments(),
      ]);
      setLoading(false);
    };
    loadData();
  }, [fetchModels, fetchVersions, fetchAlerts, fetchExplainabilityReports, fetchFairnessReports, fetchAuditLogs, fetchComplianceAssessments]);

  const handleCreateModel = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingModel) {
        await api.patch(`${API_BASE}/models/${editingModel.id}`, formData);
        toast.success('Model updated successfully');
      } else {
        await api.post(`${API_BASE}/models`, formData);
        toast.success('Model created successfully');
      }
      setShowModelModal(false);
      setEditingModel(null);
      setFormData({});
      fetchModels();
    } catch (error) {
      toast.error(editingModel ? 'Failed to update model' : 'Failed to create model');
    }
  };

  const handleCreateVersion = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post(`${API_BASE}/models/${selectedModel?.id}/versions`, formData);
      toast.success('Version created successfully');
      setShowVersionModal(false);
      setFormData({});
      fetchVersions(selectedModel?.id);
    } catch (error) {
      toast.error('Failed to create version');
    }
  };

  const handleDeployModel = async (modelId: string, versionId: string) => {
    try {
      await api.post(`${API_BASE}/models/${modelId}/deployments`, { versionId });
      toast.success('Model deployed successfully');
      fetchModels();
      fetchVersions(modelId);
    } catch (error) {
      toast.error('Failed to deploy model');
    }
  };

  const handleRunDriftDetection = async (modelId: string) => {
    try {
      await api.post(`${API_BASE}/drift/detect`, { modelId });
      toast.success('Drift detection started');
      fetchAlerts();
    } catch (error) {
      toast.error('Failed to start drift detection');
    }
  };

  const handleGenerateExplainability = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post(`${API_BASE}/explainability/generate`, formData);
      toast.success('Explainability report generation started');
      setShowExplainabilityModal(false);
      setFormData({});
      fetchExplainabilityReports();
    } catch (error) {
      toast.error('Failed to generate explainability report');
    }
  };

  const handleGenerateFairness = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post(`${API_BASE}/fairness/generate`, formData);
      toast.success('Fairness report generation started');
      setShowFairnessModal(false);
      setFormData({});
      fetchFairnessReports();
    } catch (error) {
      toast.error('Failed to generate fairness report');
    }
  };

  const handleRunCompliance = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post(`${API_BASE}/compliance/assessments`, formData);
      toast.success('Compliance assessment started');
      setShowComplianceModal(false);
      setFormData({});
      fetchComplianceAssessments();
    } catch (error) {
      toast.error('Failed to run compliance assessment');
    }
  };

  const handleAcknowledgeAlert = async (alertId: string) => {
    try {
      await api.patch(`${API_BASE}/alerts/${alertId}/acknowledge`);
      toast.success('Alert acknowledged');
      fetchAlerts();
    } catch (error) {
      toast.error('Failed to acknowledge alert');
    }
  };

  const handleResolveAlert = async (alertId: string) => {
    try {
      await api.patch(`${API_BASE}/alerts/${alertId}/resolve`);
      toast.success('Alert resolved');
      fetchAlerts();
    } catch (error) {
      toast.error('Failed to resolve alert');
    }
  };

  const handleEditModel = (model: Model) => {
    setEditingModel(model);
    setFormData({
      name: model.name,
      description: model.description,
      framework: model.framework,
      taskType: model.taskType,
      tags: model.tags,
      metadata: model.metadata,
    });
    setShowModelModal(true);
  };

  const handleDeleteModel = async (modelId: string) => {
    if (!confirm('Are you sure you want to delete this model?')) return;
    try {
      await api.delete(`${API_BASE}/models/${modelId}`);
      toast.success('Model deleted successfully');
      fetchModels();
    } catch (error) {
      toast.error('Failed to delete model');
    }
  };

  const modelColumns: ColumnDef<Model>[] = [
    { header: 'Name', accessorKey: 'name', cell: ({ row }) => (
      <div>
        <p className="font-medium">{row.getValue('name')}</p>
        <p className="text-sm text-gray-500">{row.getValue('description')?.substring(0, 50)}...</p>
      </div>
    )},
    { header: 'Framework', accessorKey: 'framework' },
    { header: 'Task Type', accessorKey: 'taskType' },
    { header: 'Version', accessorKey: 'version' },
    { header: 'Status', accessorKey: 'status', cell: ({ row }) => (
      <StatusBadge status={row.getValue('status')} type="model" />
    )},
    { header: 'Owner', accessorKey: 'ownerId' },
    { header: 'Created', accessorKey: 'createdAt', cell: ({ row }) => formatDate(row.getValue('createdAt')) },
    { header: 'Actions', accessorKey: 'actions', cell: ({ row }) => (
      <div className="flex gap-2">
        <Button variant="ghost" size="icon" onClick={() => handleEditModel(row.original)}>
          <Edit className="w-4 h-4" />
        </Button>
        <Button variant="ghost" size="icon" onClick={() => router.push(`/workspace/ai-governance/models/${row.original.id}`)}>
          <Eye className="w-4 h-4" />
        </Button>
        <Button variant="ghost" size="icon" onClick={() => setSelectedModel(row.original)} disabled={!selectedModel}>
          <Plus className="w-4 h-4" />
        </Button>
        <Button variant="ghost" size="icon" className="text-red-600" onClick={() => handleDeleteModel(row.original.id)}>
          <Trash2 className="w-4 h-4" />
        </Button>
      </div>
    )},
  ];

  const versionColumns: ColumnDef<ModelVersion>[] = [
    { header: 'Version', accessorKey: 'version' },
    { header: 'Status', accessorKey: 'status', cell: ({ row }) => (
      <StatusBadge status={row.getValue('status')} type="model" />
    )},
    { header: 'Metrics', accessorKey: 'metrics', cell: ({ row }) => {
      const metrics = row.getValue('metrics') as Record<string, number>;
      return <div className="text-sm">{Object.entries(metrics).map(([k, v]) => `${k}: ${v}`).join(', ')}</div>;
    }},
    { header: 'Created', accessorKey: 'createdAt', cell: ({ row }) => formatDate(row.getValue('createdAt')) },
    { header: 'Approved', accessorKey: 'approvedAt', cell: ({ row }) => row.getValue('approvedAt') ? formatDate(row.getValue('approvedAt')) : '-' },
    { header: 'Actions', accessorKey: 'actions', cell: ({ row }) => (
      <div className="flex gap-2">
        {row.getValue('status') === 'validated' && selectedModel && (
          <Button variant="outline" size="sm" onClick={() => handleDeployModel(selectedModel.id, row.original.id)}>
            Deploy
          </Button>
        )}
      </div>
    )},
  ];

  const alertColumns: ColumnDef<MonitoringAlert>[] = [
    { header: 'Model', accessorKey: 'modelName' },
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
    { header: 'Actions', accessorKey: 'actions', cell: ({ row }) => (
      <div className="flex gap-2">
        {row.getValue('status') === 'active' && (
          <>
            <Button variant="outline" size="sm" onClick={() => handleAcknowledgeAlert(row.original.id)}>Acknowledge</Button>
            <Button variant="outline" size="sm" onClick={() => handleResolveAlert(row.original.id)}>Resolve</Button>
          </>
        )}
      </div>
    )},
  ];

  const explainabilityColumns: ColumnDef<ExplainabilityReport>[] = [
    { header: 'Model', accessorKey: 'modelName' },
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
    { header: 'Model', accessorKey: 'modelId' },
    { header: 'Action', accessorKey: 'action' },
    { header: 'Actor', accessorKey: 'actorName' },
    { header: 'Timestamp', accessorKey: 'createdAt', cell: ({ row }) => formatDate(row.getValue('createdAt')) },
  ];

  const complianceColumns: ColumnDef<ComplianceAssessment>[] = [
    { header: 'Model', accessorKey: 'modelName' },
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
          <h1 className="text-3xl font-bold">AI Governance</h1>
          <p className="text-gray-600">Model registry, monitoring, explainability, fairness, and compliance</p>
        </div>
        <Button onClick={() => setShowModelModal(true)} disabled={activeTab !== 'models'}>
          <Plus className="w-4 h-4 mr-2" /> New Model
        </Button>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <TabsList className="grid w-full grid-cols-7">
          <TabsTrigger value="models"><Brain className="w-4 h-4 mr-2" /> Models</TabsTrigger>
          <TabsTrigger value="versions"><History className="w-4 h-4 mr-2" /> Versions</TabsTrigger>
          <TabsTrigger value="monitoring"><Activity className="w-4 h-4 mr-2" /> Monitoring</TabsTrigger>
          <TabsTrigger value="explainability"><BarChart className="w-4 h-4 mr-2" /> Explainability</TabsTrigger>
          <TabsTrigger value="fairness"><Shield className="w-4 h-4 mr-2" /> Fairness</TabsTrigger>
          <TabsTrigger value="audit"><FileText className="w-4 h-4 mr-2" /> Audit Log</TabsTrigger>
          <TabsTrigger value="compliance"><Lock className="w-4 h-4 mr-2" /> Compliance</TabsTrigger>
        </TabsList>

        <TabsContent value="models">
          <div className="space-y-4">
            <div className="flex gap-4">
              <Input placeholder="Search models..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="max-w-md" />
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-48"><SelectValue placeholder="All Statuses" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="">All Statuses</SelectItem>
                  {MODEL_STATUSES.map(s => <SelectItem key={s} value={s}>{s.replace('_', ' ')}</SelectItem>)}
                </SelectContent>
              </Select>
              <Button variant="outline" onClick={fetchModels}><RefreshCw className="w-4 h-4" /></Button>
            </div>
            {loading ? (
              <div className="flex justify-center py-12">Loading...</div>
            ) : (
              <DataTable columns={modelColumns} data={models} />
            )}
          </div>
        </TabsContent>

        <TabsContent value="versions">
          <div className="space-y-4">
            <div className="flex gap-4">
              <Select value={selectedModel?.id || ''} onValueChange={(v) => setSelectedModel(models.find(m => m.id === v) || null)}>
                <SelectTrigger className="w-64"><SelectValue placeholder="Select Model" /></SelectTrigger>
                <SelectContent>
                  {models.map(m => <SelectItem key={m.id} value={m.id}>{m.name} (v{m.version})</SelectItem>)}
                </SelectContent>
              </Select>
              {selectedModel && <Button onClick={() => setShowVersionModal(true)}><Plus className="w-4 h-4 mr-2" /> Add Version</Button>}
              <Button variant="outline" onClick={() => { void fetchVersions(); }}><RefreshCw className="w-4 h-4" /></Button>
            </div>
            {loading ? (
              <div className="flex justify-center py-12">Loading...</div>
            ) : (
              <DataTable columns={versionColumns} data={versions} />
            )}
          </div>
        </TabsContent>

        <TabsContent value="monitoring">
          <div className="space-y-4">
            <div className="flex gap-4">
              <Input placeholder="Search alerts..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="max-w-md" />
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-48"><SelectValue placeholder="All Statuses" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="">All Statuses</SelectItem>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="acknowledged">Acknowledged</SelectItem>
                  <SelectItem value="resolved">Resolved</SelectItem>
                  <SelectItem value="dismissed">Dismissed</SelectItem>
                </SelectContent>
              </Select>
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
            <div className="flex gap-4">
              <Input placeholder="Search reports..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="max-w-md" />
              <Button onClick={() => setShowExplainabilityModal(true)}><Plus className="w-4 h-4 mr-2" /> Generate Report</Button>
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
            <div className="flex gap-4">
              <Input placeholder="Search reports..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="max-w-md" />
              <Button onClick={() => setShowFairnessModal(true)}><Plus className="w-4 h-4 mr-2" /> Generate Report</Button>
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
            <div className="flex gap-4">
              <Input placeholder="Search logs..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="max-w-md" />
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
            <div className="flex gap-4">
              <Input placeholder="Search assessments..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="max-w-md" />
              <Button onClick={() => setShowComplianceModal(true)}><Plus className="w-4 h-4 mr-2" /> Run Assessment</Button>
              <Button variant="outline" onClick={fetchComplianceAssessments}><RefreshCw className="w-4 h-4" /></Button>
            </div>
            {loading ? (
              <div className="flex justify-center py-12">Loading...</div>
            ) : (
              <DataTable columns={complianceColumns} data={complianceAssessments} />
            )}
          </div>
        </TabsContent>
      </Tabs>

      {/* Model Modal */}
      <Modal open={showModelModal} onOpenChange={setShowModelModal} title={editingModel ? 'Edit Model' : 'Create Model'}>
        <form onSubmit={handleCreateModel} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label>Name *</Label>
              <Input value={formData.name || ''} onChange={(e) => setFormData({...formData, name: e.target.value})} required />
            </div>
            <div>
              <Label>Framework *</Label>
              <Select value={formData.framework || ''} onValueChange={(v) => setFormData({...formData, framework: v})} required>
                <SelectTrigger><SelectValue placeholder="Select framework" /></SelectTrigger>
                <SelectContent>
                  {FRAMEWORKS.map(f => <SelectItem key={f} value={f}>{f}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Task Type *</Label>
              <Select value={formData.taskType || ''} onValueChange={(v) => setFormData({...formData, taskType: v})} required>
                <SelectTrigger><SelectValue placeholder="Select task type" /></SelectTrigger>
                <SelectContent>
                  {TASK_TYPES.map(t => <SelectItem key={t} value={t}>{t.replace('_', ' ')}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Version</Label>
              <Input value={formData.version || '1.0.0'} onChange={(e) => setFormData({...formData, version: e.target.value})} />
            </div>
          </div>
          <div>
            <Label>Description</Label>
            <Textarea value={formData.description || ''} onChange={(e) => setFormData({...formData, description: e.target.value})} rows={3} />
          </div>
          <div>
            <Label>Tags (comma-separated)</Label>
            <Input value={(formData.tags as string[])?.join(', ') || ''} onChange={(e) => setFormData({...formData, tags: e.target.value.split(',').map(t => t.trim())})} />
          </div>
          <div className="flex justify-end gap-2 pt-4">
            <Button type="button" variant="outline" onClick={() => setShowModelModal(false)}>Cancel</Button>
            <Button type="submit">{editingModel ? 'Update' : 'Create'}</Button>
          </div>
        </form>
      </Modal>

      {/* Version Modal */}
      <Modal open={showVersionModal} onOpenChange={setShowVersionModal} title="Create Model Version" disabled={!selectedModel}>
        <form onSubmit={handleCreateVersion} className="space-y-4">
          <div>
            <Label>Version *</Label>
            <Input value={formData.version || ''} onChange={(e) => setFormData({...formData, version: e.target.value})} required placeholder="e.g., 1.1.0" />
          </div>
          <div>
            <Label>Artifact URI *</Label>
            <Input value={formData.artifactUri || ''} onChange={(e) => setFormData({...formData, artifactUri: e.target.value})} required placeholder="s3://bucket/model.pkl" />
          </div>
          <div>
            <Label>Metrics (JSON)</Label>
            <Textarea value={JSON.stringify(formData.metrics || {}, null, 2)} onChange={(e) => { try { setFormData({...formData, metrics: JSON.parse(e.target.value)}); } catch {} }} rows={4} placeholder='{"accuracy": 0.95, "f1": 0.93}' />
          </div>
          <div className="flex justify-end gap-2 pt-4">
            <Button type="button" variant="outline" onClick={() => setShowVersionModal(false)}>Cancel</Button>
            <Button type="submit">Create Version</Button>
          </div>
        </form>
      </Modal>

      {/* Explainability Modal */}
      <Modal open={showExplainabilityModal} onOpenChange={setShowExplainabilityModal} title="Generate Explainability Report">
        <form onSubmit={handleGenerateExplainability} className="space-y-4">
          <div>
            <Label>Model *</Label>
            <Select value={formData.modelId || ''} onValueChange={(v) => setFormData({...formData, modelId: v})} required>
              <SelectTrigger><SelectValue placeholder="Select model" /></SelectTrigger>
              <SelectContent>
                {models.map(m => <SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>Method *</Label>
            <Select value={formData.method || ''} onValueChange={(v) => setFormData({...formData, method: v})} required>
              <SelectTrigger><SelectValue placeholder="Select method" /></SelectTrigger>
              <SelectContent>
                {EXPLAINABILITY_METHODS.map(m => <SelectItem key={m} value={m}>{m.replace(/_/g, ' ')}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>Scope *</Label>
            <Select value={formData.scope || ''} onValueChange={(v) => setFormData({...formData, scope: v})} required>
              <SelectTrigger><SelectValue placeholder="Select scope" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="global">Global</SelectItem>
                <SelectItem value="local">Local</SelectItem>
                <SelectItem value="cohort">Cohort</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>Input Data (JSON, optional)</Label>
            <Textarea value={JSON.stringify(formData.inputData || {}, null, 2)} onChange={(e) => { try { setFormData({...formData, inputData: JSON.parse(e.target.value)}); } catch {} }} rows={4} />
          </div>
          <div className="flex justify-end gap-2 pt-4">
            <Button type="button" variant="outline" onClick={() => setShowExplainabilityModal(false)}>Cancel</Button>
            <Button type="submit">Generate Report</Button>
          </div>
        </form>
      </Modal>

      {/* Fairness Modal */}
      <Modal open={showFairnessModal} onOpenChange={setShowFairnessModal} title="Generate Fairness Report">
        <form onSubmit={handleGenerateFairness} className="space-y-4">
          <div>
            <Label>Model *</Label>
            <Select value={formData.modelId || ''} onValueChange={(v) => setFormData({...formData, modelId: v})} required>
              <SelectTrigger><SelectValue placeholder="Select model" /></SelectTrigger>
              <SelectContent>
                {models.map(m => <SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>Metrics *</Label>
            <div className="flex flex-wrap gap-2">
              {FAIRNESS_METRICS.map(m => (
                <label key={m} className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={(formData.metrics as string[])?.includes(m) || false} onChange={(e) => setFormData({...formData, metrics: e.target.checked ? [...((formData.metrics as string[]) || []), m] : (formData.metrics as string[])?.filter(x => x !== m) })} />
                  <span className="text-sm">{m.replace(/_/g, ' ')}</span>
                </label>
              ))}
            </div>
          </div>
          <div>
            <Label>Sensitive Attributes *</Label>
            <Input value={formData.sensitiveAttributes?.join(', ') || ''} onChange={(e) => setFormData({...formData, sensitiveAttributes: e.target.value.split(',').map(s => s.trim()).filter(Boolean)})} placeholder="gender, race, age" required />
          </div>
          <div className="flex justify-end gap-2 pt-4">
            <Button type="button" variant="outline" onClick={() => setShowFairnessModal(false)}>Cancel</Button>
            <Button type="submit">Generate Report</Button>
          </div>
        </form>
      </Modal>

      {/* Compliance Modal */}
      <Modal open={showComplianceModal} onOpenChange={setShowComplianceModal} title="Run Compliance Assessment">
        <form onSubmit={handleRunCompliance} className="space-y-4">
          <div>
            <Label>Model *</Label>
            <Select value={formData.modelId || ''} onValueChange={(v) => setFormData({...formData, modelId: v})} required>
              <SelectTrigger><SelectValue placeholder="Select model" /></SelectTrigger>
              <SelectContent>
                {models.map(m => <SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>Framework *</Label>
            <Select value={formData.framework || ''} onValueChange={(v) => setFormData({...formData, framework: v})} required>
              <SelectTrigger><SelectValue placeholder="Select framework" /></SelectTrigger>
              <SelectContent>
                {COMPLIANCE_FRAMEWORKS.map(f => <SelectItem key={f} value={f}>{f.toUpperCase()}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="flex justify-end gap-2 pt-4">
            <Button type="button" variant="outline" onClick={() => setShowComplianceModal(false)}>Cancel</Button>
            <Button type="submit">Run Assessment</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
