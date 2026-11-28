'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  GitBranch,
  Play,
  Square,
  Circle,
  Diamond,
  Hexagon,
  ArrowRight,
  Plus,
  Eye,
  Edit,
  Trash2,
  Download,
  Upload,
  Search,
  Filter,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  RefreshCw,
  Zap,
  Database,
  Users,
  Settings,
  BarChart2,
  Clock,
  AlertTriangle,
  CheckCircle,
  XCircle,
  PauseCircle,
  RotateCcw,
  FileText,
  Code,
  Share2,
  Copy,
  Trash,
  Archive,
} from 'lucide-react';
import { apiGet, apiPost, apiPut, apiDelete } from '@/lib/api';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge, getStatusBadge } from '@/components/ui/badge';
import { Modal } from '@/components/ui/modal';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Toaster, toast } from 'sonner';

const dateLabel = (value?: string | null) =>
  value ? new Date(value).toLocaleDateString('en-US', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';

const dateTimeLabel = (value?: string | null) =>
  value ? new Date(value).toLocaleString('en-US', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';

const CATEGORIES = [
  { value: 'procurement', label: 'Procurement' },
  { value: 'sales', label: 'Sales' },
  { value: 'finance', label: 'Finance' },
  { value: 'hr', label: 'HR' },
  { value: 'operations', label: 'Operations' },
  { value: 'compliance', label: 'Compliance' },
  { value: 'it', label: 'IT' },
  { value: 'custom', label: 'Custom' },
];

const DEFINITION_STATUSES = [
  { value: 'draft', label: 'Draft' },
  { value: 'published', label: 'Published' },
  { value: 'deprecated', label: 'Deprecated' },
  { value: 'archived', label: 'Archived' },
];

const INSTANCE_STATUSES = [
  { value: 'pending', label: 'Pending' },
  { value: 'running', label: 'Running' },
  { value: 'waiting', label: 'Waiting' },
  { value: 'completed', label: 'Completed' },
  { value: 'failed', label: 'Failed' },
  { value: 'cancelled', label: 'Cancelled' },
  { value: 'suspended', label: 'Suspended' },
];

const TASK_STATUSES = [
  { value: 'created', label: 'Created' },
  { value: 'assigned', label: 'Assigned' },
  { value: 'claimed', label: 'Claimed' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'completed', label: 'Completed' },
  { value: 'failed', label: 'Failed' },
  { value: 'cancelled', label: 'Cancelled' },
  { value: 'escalated', label: 'Escalated' },
  { value: 'delegated', label: 'Delegated' },
];

const NODE_TYPES = [
  { value: 'start', label: 'Start', icon: Circle },
  { value: 'end', label: 'End', icon: Square },
  { value: 'task', label: 'Task', icon: FileText },
  { value: 'user_task', label: 'User Task', icon: Users },
  { value: 'service_task', label: 'Service Task', icon: Zap },
  { value: 'script_task', label: 'Script Task', icon: Code },
  { value: 'business_rule_task', label: 'Business Rule', icon: Settings },
  { value: 'manual_task', label: 'Manual Task', icon: Users },
  { value: 'receive_task', label: 'Receive Task', icon: ExternalLink },
  { value: 'send_task', label: 'Send Task', icon: Share2 },
  { value: 'exclusive_gateway', label: 'Exclusive Gateway', icon: Diamond },
  { value: 'inclusive_gateway', label: 'Inclusive Gateway', icon: Hexagon },
  { value: 'parallel_gateway', label: 'Parallel Gateway', icon: GitBranch },
  { value: 'event_based_gateway', label: 'Event Gateway', icon: Zap },
  { value: 'sub_process', label: 'Sub Process', icon: FileText },
  { value: 'call_activity', label: 'Call Activity', icon: ExternalLink },
  { value: 'timer_event', label: 'Timer Event', icon: Clock },
  { value: 'message_event', label: 'Message Event', icon: ExternalLink },
  { value: 'signal_event', label: 'Signal Event', icon: Zap },
  { value: 'error_event', label: 'Error Event', icon: AlertTriangle },
  { value: 'escalation_event', label: 'Escalation Event', icon: AlertTriangle },
  { value: 'compensation_event', label: 'Compensation Event', icon: RotateCcw },
];

const getStatusVariant = (status: string) => {
  const variants: Record<string, 'success' | 'warning' | 'danger' | 'info' | 'secondary'> = {
    draft: 'secondary',
    published: 'success',
    deprecated: 'warning',
    archived: 'secondary',
    pending: 'info',
    running: 'success',
    waiting: 'warning',
    completed: 'success',
    failed: 'danger',
    cancelled: 'danger',
    suspended: 'warning',
    created: 'secondary',
    assigned: 'info',
    claimed: 'info',
    in_progress: 'success',
    escalated: 'danger',
    delegated: 'warning',
  };
  return variants[status] || 'secondary';
};

const getNodeIcon = (type: string) => {
  const nodeType = NODE_TYPES.find((n) => n.value === type);
  return nodeType?.icon || FileText;
};

export default function WorkflowOrchestrationPage() {
  const [activeTab, setActiveTab] = useState<
    'dashboard' | 'definitions' | 'instances' | 'tasks' | 'templates' | 'deployments'
  >('dashboard');

  // Definitions State
  const [definitions, setDefinitions] = useState<any[]>([]);
  const [definitionsLoading, setDefinitionsLoading] = useState(true);
  const [defTotal, setDefTotal] = useState(0);
  const [defPage, setDefPage] = useState(1);
  const [defLimit] = useState(20);
  const [defFilters, setDefFilters] = useState({
    category: '',
    status: '',
    search: '',
  });

  // Instances State
  const [instances, setInstances] = useState<any[]>([]);
  const [instancesLoading, setInstancesLoading] = useState(true);
  const [instTotal, setInstTotal] = useState(0);
  const [instPage, setInstPage] = useState(1);
  const [instLimit] = useState(20);
  const [instFilters, setInstFilters] = useState({
    status: '',
    workflow_definition_id: '',
  });

  // Tasks State
  const [tasks, setTasks] = useState<any[]>([]);
  const [tasksLoading, setTasksLoading] = useState(true);
  const [tasksTotal, setTasksTotal] = useState(0);
  const [tasksPage, setTasksPage] = useState(1);
  const [tasksLimit] = useState(20);
  const [tasksFilters, setTasksFilters] = useState({
    status: '',
    assigned_to_id: '',
  });

  // Templates State
  const [templates, setTemplates] = useState<any[]>([]);
  const [templatesLoading, setTemplatesLoading] = useState(true);
  const [tempTotal, setTempTotal] = useState(0);
  const [tempPage, setTempPage] = useState(1);
  const [tempLimit] = useState(20);
  const [tempFilters, setTempFilters] = useState({
    category: '',
    is_active: '',
  });

  // Dashboard State
  const [dashboardLoading, setDashboardLoading] = useState(true);
  const [dashboardData, setDashboardData] = useState<any>(null);

  // Modals
  const [createDefModal, setCreateDefModal] = useState(false);
  const [createInstModal, setCreateInstModal] = useState(false);
  const [createTempModal, setCreateTempModal] = useState(false);
  const [viewDefModal, setViewDefModal] = useState<any | null>(null);
  const [viewInstModal, setViewInstModal] = useState<any | null>(null);
  const [signalInstModal, setSignalInstModal] = useState<any | null>(null);

  // Forms
  const [defForm, setDefForm] = useState({
    key: '',
    name: '',
    description: '',
    category: 'procurement',
  });

  const [instForm, setInstForm] = useState({
    workflow_definition_id: '',
    business_key: '',
    name: '',
  });

  const [tempForm, setTempForm] = useState({
    template_key: '',
    name: '',
    description: '',
    category: 'procurement',
  });

  const [signalForm, setSignalForm] = useState({
    signal_name: '',
    payload: '',
  });

  const [saving, setSaving] = useState(false);

  const mapDefinition = (definition: any) => ({
    ...definition,
    category: definition.configuration?.category || 'general',
    created_at: definition.createdAt,
    published_at: definition.publishedAt,
    created_by: definition.createdBy,
    nodes: definition.diagramJson?.nodes || [],
  });

  const mapInstance = (instance: any) => ({
    ...instance,
    instance_number: instance.id?.slice(0, 8) || instance.id,
    workflow_definition: instance.workflow,
    name: instance.variables?.name,
    business_key: instance.businessKey,
    started_at: instance.startedAt,
    completed_at: instance.completedAt,
    duration_ms: instance.startedAt && instance.completedAt
      ? new Date(instance.completedAt).getTime() - new Date(instance.startedAt).getTime()
      : undefined,
    error: instance.configuration?.error,
    execution_logs: instance.executionLogs || [],
    tasks: instance.tasks || [],
  });

  const mapTask = (task: any) => ({
    ...task,
    task_number: task.id?.slice(0, 8) || task.id,
    node_id: task.definitionKey,
    priority: task.configuration?.priority ?? 50,
    assigned_to: task.assignee,
    due_date: task.dueDate,
    claimed_at: task.claimedAt,
    completed_at: task.completedAt,
  });

  // Fetch functions
  const fetchDefinitions = async (page = 1, reset = false) => {
    setDefinitionsLoading(true);
    try {
      const params = new URLSearchParams({
        limit: defLimit.toString(),
        page: page.toString(),
      });
      if (defFilters.status) params.append('status', defFilters.status);
      if (defFilters.search) params.append('search', defFilters.search);

      const response = await apiGet<any>(`/workflow-orchestration/definitions?${params}`);
      const items = (response.data || []).map(mapDefinition);
      if (reset) setDefinitions(items);
      else setDefinitions((prev) => [...prev, ...items]);
      setDefTotal(response.total);
      setDefPage(page);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to load definitions');
    } finally {
      setDefinitionsLoading(false);
    }
  };

  const fetchInstances = async (page = 1, reset = false) => {
    setInstancesLoading(true);
    try {
      const params = new URLSearchParams({
        limit: instLimit.toString(),
        page: page.toString(),
      });
      if (instFilters.status) params.append('status', instFilters.status);
      if (instFilters.workflow_definition_id) params.append('workflowId', instFilters.workflow_definition_id);

      const response = await apiGet<any>(`/workflow-orchestration/instances?${params}`);
      const items = (response.data || []).map(mapInstance);
      if (reset) setInstances(items);
      else setInstances((prev) => [...prev, ...items]);
      setInstTotal(response.total);
      setInstPage(page);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to load instances');
    } finally {
      setInstancesLoading(false);
    }
  };

  const fetchTasks = async (page = 1, reset = false) => {
    setTasksLoading(true);
    try {
      const params = new URLSearchParams({
        limit: tasksLimit.toString(),
        page: page.toString(),
      });
      if (tasksFilters.status) params.append('status', tasksFilters.status);
      if (tasksFilters.assigned_to_id) params.append('assigneeId', tasksFilters.assigned_to_id);

      const response = await apiGet<any>(`/workflow-orchestration/tasks?${params}`);
      const items = (response.data || []).map(mapTask);
      if (reset) setTasks(items);
      else setTasks((prev) => [...prev, ...items]);
      setTasksTotal(response.total);
      setTasksPage(page);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to load tasks');
    } finally {
      setTasksLoading(false);
    }
  };

  const fetchTemplates = async (page = 1, reset = false) => {
    setTemplatesLoading(true);
    try {
      const params = new URLSearchParams({
        limit: tempLimit.toString(),
        page: page.toString(),
      });
      if (tempFilters.category) params.append('category', tempFilters.category);
      if (tempFilters.is_active) params.append('is_active', tempFilters.is_active);

      const response = await apiGet<any>(`/workflow-orchestration/templates?${params}`);
      if (reset) setTemplates(response.data || []);
      else setTemplates((prev) => [...prev, ...(response.data || [])]);
      setTempTotal(response.total);
      setTempPage(page);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to load templates');
    } finally {
      setTemplatesLoading(false);
    }
  };

  const fetchDashboard = async () => {
    setDashboardLoading(true);
    try {
      const data = await apiGet<any>('/workflow-orchestration/dashboard/summary');
      setDashboardData(data);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to load dashboard');
    } finally {
      setDashboardLoading(false);
    }
  };

  useEffect(() => {
    switch (activeTab) {
      case 'definitions':
        fetchDefinitions(1, true);
        break;
      case 'instances':
        fetchInstances(1, true);
        break;
      case 'tasks':
        fetchTasks(1, true);
        break;
      case 'templates':
        fetchTemplates(1, true);
        break;
      case 'dashboard':
        fetchDashboard();
        break;
    }
  }, [activeTab]);

  // Actions
  const createDefinition = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!defForm.key || !defForm.name) {
      toast.error('Key and Name are required');
      return;
    }
    setSaving(true);
    try {
      await apiPost('/workflow-orchestration/definitions', {
        ...defForm,
        bpmnXml: '<definitions xmlns="http://www.omg.org/spec/BPMN/20100524/MODEL" id="WorkflowDefinitions" targetNamespace="https://indnet.in/workflows"><process id="workflow_process" isExecutable="true"><startEvent id="StartEvent_1"/><sequenceFlow id="Flow_1" sourceRef="StartEvent_1" targetRef="EndEvent_1"/><endEvent id="EndEvent_1"/></process></definitions>',
        configuration: { category: defForm.category },
      });
      toast.success('Workflow definition created');
      setCreateDefModal(false);
      resetDefForm();
      fetchDefinitions(1, true);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to create definition');
    } finally {
      setSaving(false);
    }
  };

  const publishDefinition = async (id: string) => {
    try {
      await apiPost(`/workflow-orchestration/definitions/${id}/publish`, {});
      toast.success('Workflow published');
      fetchDefinitions(defPage);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to publish workflow');
    }
  };

  const createInstance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!instForm.workflow_definition_id) {
      toast.error('Select a workflow definition');
      return;
    }
    setSaving(true);
    try {
      const instance = await apiPost('/workflow-orchestration/instances', {
        workflowId: instForm.workflow_definition_id,
        businessKey: instForm.business_key || undefined,
        variables: instForm.name ? { name: instForm.name } : {},
      });
      toast.success('Workflow instance started');
      setCreateInstModal(false);
      resetInstForm();
      fetchInstances(1, true);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to create instance');
    } finally {
      setSaving(false);
    }
  };

  const startInstance = async (id: string) => {
    try {
      await apiPost(`/workflow-orchestration/instances/${id}/start`, {});
      toast.success('Instance started');
      fetchInstances(instPage);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to start instance');
    }
  };

  const cancelInstance = async (id: string) => {
    const reason = prompt('Reason for cancellation:');
    if (!reason) return;
    try {
      await apiPost(`/workflow-orchestration/instances/${id}/terminate`, { reason });
      toast.success('Instance cancelled');
      fetchInstances(instPage);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to cancel instance');
    }
  };

  const updateTask = async (taskId: string, action: 'claim' | 'complete' | 'delegate' | 'escalate') => {
    try {
      if (action === 'claim') {
        await apiPost(`/workflow-orchestration/tasks/${taskId}/claim`, {});
      } else if (action === 'complete') {
        await apiPost(`/workflow-orchestration/tasks/${taskId}/complete`, { outputVariables: {} });
      } else {
        const targetId = prompt(action === 'delegate' ? 'Assignee user ID:' : 'Escalation target user ID:')?.trim();
        if (!targetId) return;
        const reason = prompt('Reason (optional):')?.trim();
        const path = action === 'delegate' ? 'delegate' : 'escalate';
        const body = action === 'delegate'
          ? { newAssigneeId: targetId, reason: reason || undefined }
          : { escalationTargetId: targetId, reason: reason || undefined };
        await apiPost(`/workflow-orchestration/tasks/${taskId}/${path}`, body);
      }
      toast.success(`Task ${action === 'claim' ? 'claimed' : action === 'complete' ? 'completed' : `${action}d`}`);
      fetchTasks(tasksPage, true);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || `Failed to ${action} task`);
    }
  };

  const signalInstance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!signalInstModal || !signalForm.signal_name) {
      toast.error('Signal name is required');
      return;
    }
    setSaving(true);
    try {
      let payload = {};
      if (signalForm.payload) {
        try {
          payload = JSON.parse(signalForm.payload);
        } catch {
          toast.error('Invalid JSON payload');
          setSaving(false);
          return;
        }
      }
      await apiPost(`/workflow-orchestration/instances/${signalInstModal.id}/signal`, {
        signal_name: signalForm.signal_name,
        payload,
      });
      toast.success('Signal sent');
      setSignalInstModal(null);
      setSignalForm({ signal_name: '', payload: '' });
      fetchInstances(instPage);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to send signal');
    } finally {
      setSaving(false);
    }
  };

  const createTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tempForm.template_key || !tempForm.name) {
      toast.error('Key and Name are required');
      return;
    }
    setSaving(true);
    try {
      await apiPost('/workflow-orchestration/templates', tempForm);
      toast.success('Template created');
      setCreateTempModal(false);
      resetTempForm();
      fetchTemplates(1, true);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to create template');
    } finally {
      setSaving(false);
    }
  };

  const viewDefinition = async (def: any) => {
    try {
      const detail = await apiGet<any>(`/workflow-orchestration/definitions/${def.id}`);
      setViewDefModal(mapDefinition(detail));
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to load definition');
    }
  };

  const viewInstance = async (inst: any) => {
    try {
      const detail = await apiGet<any>(`/workflow-orchestration/instances/${inst.id}`);
      setViewInstModal(mapInstance(detail));
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to load instance');
    }
  };

  const openSignalModal = (inst: any) => {
    setSignalInstModal(inst);
    setSignalForm({ signal_name: '', payload: '' });
  };

  // Helpers
  const resetDefForm = () => {
    setDefForm({
      key: '',
      name: '',
      description: '',
      category: 'procurement',
    });
  };

  const resetInstForm = () => {
    setInstForm({
      workflow_definition_id: '',
      business_key: '',
      name: '',
    });
  };

  const resetTempForm = () => {
    setTempForm({
      template_key: '',
      name: '',
      description: '',
      category: 'procurement',
    });
  };

  // Render functions
  const renderDashboard = () => (
    <div className="space-y-6">
      <Toaster position="top-right" />
      <div>
        <h2 className="text-2xl font-bold text-text">Workflow Orchestration Dashboard</h2>
        <p className="mt-1 text-sm text-text-muted">Monitor BPMN workflows, instances, tasks, and performance metrics</p>
      </div>

      {dashboardLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {[1, 2, 3, 4, 5].map((i) => (
            <Card key={i} className="p-5">
              <Skeleton variant="text" className="mb-2 w-1/3" />
              <Skeleton variant="text" className="w-2/3" />
            </Card>
          ))}
        </div>
      ) : dashboardData ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {[
              { label: 'Definitions', value: dashboardData.totals?.definitions || 0, icon: GitBranch, color: 'text-blue-500' },
              { label: 'Instances', value: dashboardData.totals?.instances || 0, icon: Play, color: 'text-green-500' },
              { label: 'Tasks', value: dashboardData.totals?.tasks || 0, icon: FileText, color: 'text-purple-500' },
              { label: 'My Tasks', value: dashboardData.my_tasks || 0, icon: Users, color: 'text-orange-500' },
              { label: 'Running', value: dashboardData.running_instances || 0, icon: Zap, color: 'text-cyan-500' },
            ].map((stat) => (
              <Card key={stat.label} className="p-5">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">{stat.label}</p>
                    <p className="mt-1 text-2xl font-bold text-text">{stat.value}</p>
                  </div>
                  <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-slate-50">
                    <stat.icon className={`h-5 w-5 ${stat.color}`} />
                  </div>
                </div>
              </Card>
            ))}
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <div className="p-5 border-b">
                <h3 className="font-semibold text-text">Instance Status</h3>
              </div>
              <div className="p-5 space-y-3">
                {dashboardData.instance_statuses?.map((s: any) => (
                  <div key={s.status} className="flex items-center justify-between">
                    <span className="capitalize text-text-muted">{s.status.replace(/_/g, ' ')}</span>
                    <Badge variant={getStatusVariant(s.status)}>{s.count}</Badge>
                  </div>
                ))}
              </div>
            </Card>

            <Card>
              <div className="p-5 border-b">
                <h3 className="font-semibold text-text">Task Status</h3>
              </div>
              <div className="p-5 space-y-3">
                {dashboardData.task_statuses?.map((s: any) => (
                  <div key={s.status} className="flex items-center justify-between">
                    <span className="capitalize text-text-muted">{s.status.replace(/_/g, ' ')}</span>
                    <Badge variant={getStatusVariant(s.status)}>{s.count}</Badge>
                  </div>
                ))}
                <div className="pt-2 border-t">
                  <span className="text-text-muted">Overdue Tasks</span>
                  <Badge variant={dashboardData.overdue_tasks > 0 ? 'danger' : 'success'}>
                    {dashboardData.overdue_tasks || 0}
                  </Badge>
                </div>
              </div>
            </Card>

            <Card className="lg:col-span-2">
              <div className="p-5 border-b">
                <h3 className="font-semibold text-text">Performance</h3>
              </div>
              <div className="p-5 grid gap-4 sm:grid-cols-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">Avg Completion Time</p>
                  <p className="mt-1 text-xl font-bold text-text">
                    {dashboardData.avg_completion_time_ms
                      ? `${(dashboardData.avg_completion_time_ms / 1000 / 60).toFixed(1)} min`
                      : '—'}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">Definitions This Month</p>
                  <p className="mt-1 text-xl font-bold text-text">{dashboardData.totals?.definitions || 0}</p>
                </div>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">Instances This Month</p>
                  <p className="mt-1 text-xl font-bold text-text">{dashboardData.totals?.instances || 0}</p>
                </div>
              </div>
            </Card>
          </div>
        </>
      ) : (
        <EmptyState icon={<GitBranch className="h-8 w-8 text-text-light" />} title="No dashboard data" description="No workflow data available yet." />
      )}
    </div>
  );

  const renderDefinitions = () => (
    <div className="space-y-6">
      <Toaster position="top-right" />
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="text-2xl font-bold text-text">Workflow Definitions</h2>
          <p className="mt-1 text-sm text-text-muted">Design and manage BPMN workflow definitions</p>
        </div>
        <div className="flex gap-2">
          <Button onClick={() => { resetTempForm(); setCreateTempModal(true); }} leftIcon={<FileText className="h-4 w-4" />}>
            From Template
          </Button>
          <Button onClick={() => { resetDefForm(); setCreateDefModal(true); }} leftIcon={<Plus className="h-4 w-4" />}>
            New Definition
          </Button>
        </div>
      </div>

      <Card className="p-4">
        <div className="flex flex-wrap gap-4">
          <Select
            placeholder="All Categories"
            value={defFilters.category}
            options={CATEGORIES}
            onChange={(e) => setDefFilters({ ...defFilters, category: e.target.value })}
            className="w-40"
          />
          <Select
            placeholder="All Statuses"
            value={defFilters.status}
            options={DEFINITION_STATUSES}
            onChange={(e) => setDefFilters({ ...defFilters, status: e.target.value })}
            className="w-40"
          />
          <Input
            placeholder="Search..."
            value={defFilters.search}
            onChange={(e) => setDefFilters({ ...defFilters, search: e.target.value })}
            leftIcon={<Search className="h-4 w-4" />}
            className="w-64"
          />
        </div>
      </Card>

      {definitionsLoading && definitions.length === 0 ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <Card key={i}>
              <Skeleton variant="text" className="mb-2 w-1/3" />
              <Skeleton variant="text" className="w-2/3" />
            </Card>
          ))}
        </div>
      ) : definitions.length === 0 ? (
        <EmptyState
          icon={<GitBranch className="h-8 w-8 text-text-light" />}
          title="No workflow definitions"
          description="Create a workflow definition to start designing BPMN processes."
        />
      ) : (
        <div className="space-y-4">
          {definitions.map((def) => (
            <Card key={def.id} hover>
              <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <div className="min-w-0 flex-1">
                  <div className="mb-1 flex flex-wrap items-center gap-2">
                    <h3 className="font-semibold text-text">{def.name}</h3>
                    <Badge variant="secondary">{def.key}</Badge>
                    <Badge variant="info">v{def.version}</Badge>
                    <Badge variant={getStatusVariant(def.status)}>{def.status}</Badge>
                    <Badge variant="secondary">{def.category}</Badge>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-text-muted">
                    <span>Nodes: <strong className="text-text">{def.nodes?.length || 0}</strong></span>
                    <span>Created: {dateLabel(def.created_at)}</span>
                    {def.published_at && <span>Published: {dateLabel(def.published_at)}</span>}
                    <span>By: {def.created_by?.name || def.created_by?.email || '—'}</span>
                  </div>
                  {def.description && <p className="mt-1 truncate text-xs text-text-muted">{def.description}</p>}
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <Button variant="ghost" size="sm" onClick={() => viewDefinition(def)} leftIcon={<Eye className="h-3 w-3" />}>
                    View
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => {}} leftIcon={<Edit className="h-3 w-3" />}>
                    Edit
                  </Button>
                  {def.status === 'draft' && (
                    <Button variant="outline" size="sm" onClick={() => publishDefinition(def.id)} leftIcon={<Play className="h-3 w-3" />}>
                      Publish
                    </Button>
                  )}
                  {def.status === 'published' && (
                    <Button variant="outline" size="sm" onClick={() => {}} leftIcon={<ExternalLink className="h-3 w-3" />}>
                      Deploy
                    </Button>
                  )}
                  <Button variant="ghost" size="sm" leftIcon={<Download className="h-3 w-3" />}>Export</Button>
                  {def.status === 'draft' && (
                    <Button variant="ghost" size="sm" leftIcon={<Trash2 className="h-3 w-3" />} className="text-red-600 hover:bg-red-50">
                      Delete
                    </Button>
                  )}
                </div>
              </div>
            </Card>
          ))}

          {definitions.length < defTotal && (
            <div className="text-center py-4">
              <Button variant="outline" onClick={() => fetchDefinitions(defPage + 1)} isLoading={definitionsLoading}>
                Load More ({definitions.length} / {defTotal})
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );

  const renderInstances = () => (
    <div className="space-y-6">
      <Toaster position="top-right" />
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="text-2xl font-bold text-text">Workflow Instances</h2>
          <p className="mt-1 text-sm text-text-muted">Monitor running, completed, and failed workflow instances</p>
        </div>
        <Button onClick={() => { resetInstForm(); setCreateInstModal(true); }} leftIcon={<Plus className="h-4 w-4" />}>
          Start Instance
        </Button>
      </div>

      <Card className="p-4">
        <div className="flex flex-wrap gap-4">
          <Select
            placeholder="All Statuses"
            value={instFilters.status}
            options={INSTANCE_STATUSES}
            onChange={(e) => setInstFilters({ ...instFilters, status: e.target.value })}
            className="w-40"
          />
        </div>
      </Card>

      {instancesLoading && instances.length === 0 ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <Card key={i}>
              <Skeleton variant="text" className="mb-2 w-1/3" />
              <Skeleton variant="text" className="w-2/3" />
            </Card>
          ))}
        </div>
      ) : instances.length === 0 ? (
        <EmptyState
          icon={<Play className="h-8 w-8 text-text-light" />}
          title="No workflow instances"
          description="Start a workflow instance from a published definition."
        />
      ) : (
        <div className="space-y-4">
          {instances.map((inst) => (
            <Card key={inst.id} hover className={inst.status === 'failed' ? 'border-red-200' : ''}>
              <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <div className="min-w-0 flex-1">
                  <div className="mb-1 flex flex-wrap items-center gap-2">
                    <h3 className="font-semibold text-text">{inst.instance_number}</h3>
                    <Badge variant="secondary">{inst.workflow_definition?.key}</Badge>
                    <Badge variant={getStatusVariant(inst.status)}>{inst.status}</Badge>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-text-muted">
                    {inst.name && <span><strong className="text-text">{inst.name}</strong></span>}
                    {inst.business_key && <span>Business Key: <strong className="text-text">{inst.business_key}</strong></span>}
                    <span>Started: {dateTimeLabel(inst.started_at)}</span>
                    {inst.completed_at && <span>Completed: {dateTimeLabel(inst.completed_at)}</span>}
                    {inst.duration_ms && <span>Duration: {(inst.duration_ms / 1000 / 60).toFixed(1)} min</span>}
                    {inst.error && <span className="text-red-600">Error: {inst.error.message}</span>}
                  </div>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <Button variant="ghost" size="sm" onClick={() => viewInstance(inst)} leftIcon={<Eye className="h-3 w-3" />}>
                    View
                  </Button>
                  {inst.status === 'pending' && (
                    <Button variant="outline" size="sm" onClick={() => startInstance(inst.id)} leftIcon={<Play className="h-3 w-3" />}>
                      Start
                    </Button>
                  )}
                  {['running', 'paused'].includes(inst.status) && (
                    <Button variant="outline" size="sm" onClick={() => openSignalModal(inst)} leftIcon={<Zap className="h-3 w-3" />}>
                      Signal
                    </Button>
                  )}
                  {['running', 'paused', 'pending'].includes(inst.status) && (
                    <Button variant="ghost" size="sm" onClick={() => cancelInstance(inst.id)} leftIcon={<XCircle className="h-3 w-3" />} className="text-red-600 hover:bg-red-50">
                      Cancel
                    </Button>
                  )}
                  {inst.status === 'failed' && (
                    <Button variant="outline" size="sm" onClick={() => startInstance(inst.id)} leftIcon={<RotateCcw className="h-3 w-3" />}>
                      Retry
                    </Button>
                  )}
                </div>
              </div>
            </Card>
          ))}

          {instances.length < instTotal && (
            <div className="text-center py-4">
              <Button variant="outline" onClick={() => fetchInstances(instPage + 1)} isLoading={instancesLoading}>
                Load More ({instances.length} / {instTotal})
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );

  const renderTasks = () => (
    <div className="space-y-6">
      <Toaster position="top-right" />
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="text-2xl font-bold text-text">Workflow Tasks</h2>
          <p className="mt-1 text-sm text-text-muted">Manage user tasks, service tasks, and task assignments</p>
        </div>
      </div>

      <Card className="p-4">
        <div className="flex flex-wrap gap-4">
          <Select
            placeholder="All Statuses"
            value={tasksFilters.status}
            options={TASK_STATUSES}
            onChange={(e) => setTasksFilters({ ...tasksFilters, status: e.target.value })}
            className="w-40"
          />
        </div>
      </Card>

      {tasksLoading && tasks.length === 0 ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <Card key={i}>
              <Skeleton variant="text" className="mb-2 w-1/3" />
              <Skeleton variant="text" className="w-2/3" />
            </Card>
          ))}
        </div>
      ) : tasks.length === 0 ? (
        <EmptyState
          icon={<FileText className="h-8 w-8 text-text-light" />}
          title="No tasks"
          description="Tasks will appear when workflow instances reach user task nodes."
        />
      ) : (
        <div className="space-y-4">
          {tasks.map((task) => (
            <Card key={task.id} hover>
              <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <div className="min-w-0 flex-1">
                  <div className="mb-1 flex flex-wrap items-center gap-2">
                    <h3 className="font-semibold text-text">{task.name}</h3>
                    <Badge variant="secondary">{task.task_number}</Badge>
                    <Badge variant={getStatusVariant(task.status)}>{task.status.replace(/_/g, ' ')}</Badge>
                    <Badge variant="info">{task.priority}</Badge>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-text-muted">
                    <span>Instance: <strong className="text-text">{task.instance?.instance_number}</strong></span>
                    <span>Node: {task.node_id}</span>
                    <span>Assigned: <strong className="text-text">{task.assigned_to?.name || task.assigned_to?.email || 'Unassigned'}</strong></span>
                    {task.due_date && <span>Due: {dateTimeLabel(task.due_date)}</span>}
                    {task.claimed_at && <span>Claimed: {dateTimeLabel(task.claimed_at)}</span>}
                    {task.completed_at && <span>Completed: {dateTimeLabel(task.completed_at)}</span>}
                  </div>
                  {task.description && <p className="mt-1 truncate text-xs text-text-muted">{task.description}</p>}
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  {['pending', 'assigned'].includes(task.status) && (
                    <Button variant="primary" size="sm" onClick={() => updateTask(task.id, 'claim')} leftIcon={<CheckCircle className="h-3 w-3" />}>
                      Claim
                    </Button>
                  )}
                  {task.status === 'in_progress' && (
                    <Button variant="primary" size="sm" onClick={() => updateTask(task.id, 'complete')} leftIcon={<Square className="h-3 w-3" />}>
                      Complete
                    </Button>
                  )}
                  {task.status === 'in_progress' && (
                    <Button variant="outline" size="sm" onClick={() => updateTask(task.id, 'delegate')} leftIcon={<Users className="h-3 w-3" />}>Delegate</Button>
                  )}
                  {['pending', 'assigned', 'in_progress'].includes(task.status) && (
                    <Button variant="ghost" size="sm" onClick={() => updateTask(task.id, 'escalate')} leftIcon={<AlertTriangle className="h-3 w-3" />}>Escalate</Button>
                  )}
                </div>
              </div>
            </Card>
          ))}

          {tasks.length < tasksTotal && (
            <div className="text-center py-4">
              <Button variant="outline" onClick={() => fetchTasks(tasksPage + 1)} isLoading={tasksLoading}>
                Load More ({tasks.length} / {tasksTotal})
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );

  const renderTemplates = () => (
    <div className="space-y-6">
      <Toaster position="top-right" />
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="text-2xl font-bold text-text">Workflow Templates</h2>
          <p className="mt-1 text-sm text-text-muted">Reusable workflow templates for common business processes</p>
        </div>
        <Button onClick={() => { resetTempForm(); setCreateTempModal(true); }} leftIcon={<Plus className="h-4 w-4" />}>
          New Template
        </Button>
      </div>

      <Card className="p-4">
        <div className="flex flex-wrap gap-4">
          <Select
            placeholder="All Categories"
            value={tempFilters.category}
            options={CATEGORIES}
            onChange={(e) => setTempFilters({ ...tempFilters, category: e.target.value })}
            className="w-40"
          />
          <Select
            placeholder="All Statuses"
            value={tempFilters.is_active}
            options={[
              { value: 'true', label: 'Active' },
              { value: 'false', label: 'Inactive' },
            ]}
            onChange={(e) => setTempFilters({ ...tempFilters, is_active: e.target.value })}
            className="w-40"
          />
        </div>
      </Card>

      {templatesLoading && templates.length === 0 ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <Card key={i}>
              <Skeleton variant="text" className="mb-2 w-1/3" />
              <Skeleton variant="text" className="w-2/3" />
            </Card>
          ))}
        </div>
      ) : templates.length === 0 ? (
        <EmptyState
          icon={<FileText className="h-8 w-8 text-text-light" />}
          title="No templates"
          description="Create templates to standardize workflow creation."
        />
      ) : (
        <div className="space-y-4">
          {templates.map((temp) => (
            <Card key={temp.id} hover>
              <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <div className="min-w-0 flex-1">
                  <div className="mb-1 flex flex-wrap items-center gap-2">
                    <h3 className="font-semibold text-text">{temp.name}</h3>
                    <Badge variant="secondary">{temp.template_key}</Badge>
                    <Badge variant="info">{temp.category}</Badge>
                    <Badge variant={temp.is_active ? 'success' : 'secondary'}>{temp.is_active ? 'Active' : 'Inactive'}</Badge>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-text-muted">
                    {temp.description && <span className="truncate max-w-xs">{temp.description}</span>}
                    <span>Created: {dateLabel(temp.created_at)}</span>
                  </div>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <Button variant="outline" size="sm" onClick={() => {}} leftIcon={<Plus className="h-3 w-3" />}>
                    Create Workflow
                  </Button>
                  <Button variant="ghost" size="sm" leftIcon={<Edit className="h-3 w-3" />}>Edit</Button>
                  <Button variant="ghost" size="sm" leftIcon={<Download className="h-3 w-3" />}>Export</Button>
                </div>
              </div>
            </Card>
          ))}

          {templates.length < tempTotal && (
            <div className="text-center py-4">
              <Button variant="outline" onClick={() => fetchTemplates(tempPage + 1)} isLoading={templatesLoading}>
                Load More ({templates.length} / {tempTotal})
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-3xl font-bold text-text">Workflow Orchestration</h1>
          <p className="mt-1 text-sm text-text-muted">BPMN-based process automation, workflow design, and execution monitoring</p>
        </div>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
        <TabsList className="grid w-full grid-cols-3">
          <TabsTrigger value="dashboard">Dashboard</TabsTrigger>
          <TabsTrigger value="definitions">Definitions</TabsTrigger>
          <TabsTrigger value="instances">Instances</TabsTrigger>
        </TabsList>
        <TabsList className="grid w-full grid-cols-3">
          <TabsTrigger value="tasks">Tasks</TabsTrigger>
          <TabsTrigger value="templates">Templates</TabsTrigger>
          <TabsTrigger value="deployments">Deployments</TabsTrigger>
        </TabsList>

        <TabsContent value="dashboard">{renderDashboard()}</TabsContent>
        <TabsContent value="definitions">{renderDefinitions()}</TabsContent>
        <TabsContent value="instances">{renderInstances()}</TabsContent>
        <TabsContent value="tasks">{renderTasks()}</TabsContent>
        <TabsContent value="templates">{renderTemplates()}</TabsContent>
        <TabsContent value="deployments">
          <div className="space-y-6">
            <Toaster position="top-right" />
            <div>
              <h2 className="text-2xl font-bold text-text">Deployments</h2>
              <p className="mt-1 text-sm text-text-muted">Manage workflow deployments and versions</p>
            </div>
            <EmptyState icon={<ExternalLink className="h-8 w-8 text-text-light" />} title="No deployments" description="Deploy published workflows to make them executable." />
          </div>
        </TabsContent>
      </Tabs>

      {/* Modals */}
      <Modal isOpen={createDefModal} onClose={() => setCreateDefModal(false)} title="Create Workflow Definition" size="lg">
        <form onSubmit={createDefinition} className="space-y-4">
          <Input label="Key" value={defForm.key} onChange={(e) => setDefForm({ ...defForm, key: e.target.value })} required placeholder="e.g., purchase_order_approval" />
          <Input label="Name" value={defForm.name} onChange={(e) => setDefForm({ ...defForm, name: e.target.value })} required />
          <Input label="Description" value={defForm.description} onChange={(e) => setDefForm({ ...defForm, description: e.target.value })} />
          <Select
            label="Category"
            required
            value={defForm.category}
            options={CATEGORIES}
            onChange={(e) => setDefForm({ ...defForm, category: e.target.value })}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setCreateDefModal(false)}>Cancel</Button>
            <Button type="submit" isLoading={saving}>Create Definition</Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={createInstModal} onClose={() => setCreateInstModal(false)} title="Start Workflow Instance" size="lg">
        <form onSubmit={createInstance} className="space-y-4">
          <Select
            label="Workflow Definition"
            required
            placeholder="Select a published workflow"
            value={instForm.workflow_definition_id}
            options={definitions.filter((d) => d.status === 'published').map((d) => ({ value: d.id, label: `${d.name} (${d.key} v${d.version})` }))}
            onChange={(e) => setInstForm({ ...instForm, workflow_definition_id: e.target.value })}
          />
          <Input label="Business Key (Optional)" value={instForm.business_key} onChange={(e) => setInstForm({ ...instForm, business_key: e.target.value })} placeholder="e.g., PO-12345" />
          <Input label="Instance Name (Optional)" value={instForm.name} onChange={(e) => setInstForm({ ...instForm, name: e.target.value })} />
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setCreateInstModal(false)}>Cancel</Button>
            <Button type="submit" isLoading={saving}>Create & Start</Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={createTempModal} onClose={() => setCreateTempModal(false)} title="Create Workflow Template" size="lg">
        <form onSubmit={createTemplate} className="space-y-4">
          <Input label="Template Key" value={tempForm.template_key} onChange={(e) => setTempForm({ ...tempForm, template_key: e.target.value })} required placeholder="e.g., standard_approval" />
          <Input label="Name" value={tempForm.name} onChange={(e) => setTempForm({ ...tempForm, name: e.target.value })} required />
          <Input label="Description" value={tempForm.description} onChange={(e) => setTempForm({ ...tempForm, description: e.target.value })} />
          <Select
            label="Category"
            required
            value={tempForm.category}
            options={CATEGORIES}
            onChange={(e) => setTempForm({ ...tempForm, category: e.target.value })}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setCreateTempModal(false)}>Cancel</Button>
            <Button type="submit" isLoading={saving}>Create Template</Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={!!viewDefModal} onClose={() => setViewDefModal(null)} title={`Workflow: ${viewDefModal?.name}`} size="xl">
        {viewDefModal && (
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">Key</p>
                <p className="font-mono text-sm text-text">{viewDefModal.key}</p>
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">Version</p>
                <p className="font-mono text-sm text-text">v{viewDefModal.version}</p>
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">Status</p>
                <Badge variant={getStatusVariant(viewDefModal.status)}>{viewDefModal.status}</Badge>
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">Category</p>
                <p className="font-medium text-text capitalize">{viewDefModal.category}</p>
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">Nodes</p>
                <p className="font-medium text-text">{viewDefModal.nodes?.length || 0}</p>
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">Published</p>
                <p className="font-medium text-text">{viewDefModal.published_at ? dateTimeLabel(viewDefModal.published_at) : '—'}</p>
              </div>
            </div>

            <div>
              <h4 className="mb-3 font-semibold text-text">BPMN Nodes</h4>
              <div className="space-y-2">
                {viewDefModal.nodes?.map((node: any) => {
                  const Icon = getNodeIcon(node.node_type);
                  return (
                    <Card key={node.id} className="p-3 flex items-center gap-3">
                      <div className="flex h-8 w-8 items-center justify-center rounded bg-slate-100">
                        <Icon className="h-4 w-4 text-text-muted" />
                      </div>
                      <div className="flex-1">
                        <p className="font-medium">{node.name}</p>
                        <p className="text-xs text-text-muted">{node.node_id} · {node.node_type}</p>
                      </div>
                      <Badge variant="secondary">{node.node_type}</Badge>
                    </Card>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </Modal>

      <Modal isOpen={!!viewInstModal} onClose={() => setViewInstModal(null)} title={`Instance: ${viewInstModal?.instance_number}`} size="xl">
        {viewInstModal && (
          <Tabs defaultValue="overview" className="space-y-4">
            <TabsList className="grid w-full grid-cols-4">
              <TabsTrigger value="overview">Overview</TabsTrigger>
              <TabsTrigger value="executions">Executions</TabsTrigger>
              <TabsTrigger value="tasks">Tasks</TabsTrigger>
              <TabsTrigger value="variables">Variables</TabsTrigger>
            </TabsList>

            <TabsContent value="overview">
              <div className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-3">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">Status</p>
                    <Badge variant={getStatusVariant(viewInstModal.status)} className="text-base px-3 py-1">{viewInstModal.status}</Badge>
                  </div>
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">Definition</p>
                    <p className="font-medium text-text">{viewInstModal.workflow_definition?.name}</p>
                  </div>
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">Business Key</p>
                    <p className="font-mono text-sm text-text">{viewInstModal.business_key || '—'}</p>
                  </div>
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">Started</p>
                    <p className="font-medium text-text">{viewInstModal.started_at ? dateTimeLabel(viewInstModal.started_at) : '—'}</p>
                  </div>
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">Completed</p>
                    <p className="font-medium text-text">{viewInstModal.completed_at ? dateTimeLabel(viewInstModal.completed_at) : '—'}</p>
                  </div>
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">Duration</p>
                    <p className="font-medium text-text">{viewInstModal.duration_ms ? `${(viewInstModal.duration_ms / 1000 / 60).toFixed(1)} min` : '—'}</p>
                  </div>
                  {viewInstModal.error && (
                    <div className="sm:col-span-3">
                      <p className="text-xs font-semibold uppercase tracking-wide text-red-600">Error</p>
                      <p className="text-sm text-red-600 font-mono">{viewInstModal.error.message}</p>
                    </div>
                  )}
                </div>
              </div>
            </TabsContent>

            <TabsContent value="executions">
              <div className="space-y-2">
                {viewInstModal.executions?.map((exec: any) => (
                  <Card key={exec.id} className="p-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <Badge variant={getStatusVariant(exec.status)}>{exec.status}</Badge>
                        <div>
                          <p className="font-medium">{exec.node_id}</p>
                          <p className="text-xs text-text-muted">{exec.node_type}</p>
                        </div>
                      </div>
                      <div className="text-right text-xs text-text-muted">
                        <p>{exec.started_at ? dateTimeLabel(exec.started_at) : '—'}</p>
                        {exec.duration_ms && <p>{(exec.duration_ms / 1000).toFixed(2)}s</p>}
                      </div>
                    </div>
                  </Card>
                ))}
              </div>
            </TabsContent>

            <TabsContent value="tasks">
              <div className="space-y-2">
                {viewInstModal.tasks?.map((task: any) => (
                  <Card key={task.id} className="p-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <Badge variant={getStatusVariant(task.status)}>{task.status.replace(/_/g, ' ')}</Badge>
                        <div>
                          <p className="font-medium">{task.name}</p>
                          <p className="text-xs text-text-muted">{task.task_number}</p>
                        </div>
                      </div>
                      <div className="text-right text-xs text-text-muted">
                        <p>Assigned: {task.assigned_to?.name || '—'}</p>
                        {task.due_date && <p>Due: {dateTimeLabel(task.due_date)}</p>}
                      </div>
                    </div>
                  </Card>
                ))}
              </div>
            </TabsContent>

            <TabsContent value="variables">
              <div className="space-y-2">
                {Object.entries(viewInstModal.variables || {}).map(([key, value]) => (
                  <Card key={key} className="p-3">
                    <div className="flex items-center justify-between">
                      <code className="font-medium text-text">{key}</code>
                      <pre className="text-xs text-text-muted max-w-md overflow-auto">{JSON.stringify(value, null, 2)}</pre>
                    </div>
                  </Card>
                ))}
              </div>
            </TabsContent>
          </Tabs>
        )}
      </Modal>

      <Modal isOpen={!!signalInstModal} onClose={() => setSignalInstModal(null)} title={`Signal Instance: ${signalInstModal?.instance_number}`} size="lg">
        <form onSubmit={signalInstance} className="space-y-4">
          <Input label="Signal Name" value={signalForm.signal_name} onChange={(e) => setSignalForm({ ...signalForm, signal_name: e.target.value })} required placeholder="e.g., approval_received" />
          <Input
            label="Payload (JSON)"
            value={signalForm.payload}
            onChange={(e) => setSignalForm({ ...signalForm, payload: e.target.value })}
            placeholder='{"approved": true, "comment": "Approved by manager"}'
            className="min-h-[80px]"
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setSignalInstModal(null)}>Cancel</Button>
            <Button type="submit" isLoading={saving}>Send Signal</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
