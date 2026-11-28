'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { api } from '@/lib/api';
import {
  Card,
  CardHeader,
  CardTitle,
  CardContent,
  Button,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Tabs,
  TabsList,
  TabsTrigger,
  TabsContent,
  Table,
  TableHeader,
  TableRow,
  TableHead,
  TableBody,
  TableCell,
  Badge,
  Alert,
  AlertTitle,
  AlertDescription,
  Dialog,
  DialogTrigger,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  Label,
  Textarea,
  ScrollArea,
  Separator,
} from '@/components/ui';
import {
  Plus,
  Search,
  Filter,
  Download,
  Settings,
  Play,
  Pause,
  Trash2,
  Eye,
  Edit,
  Copy,
  BarChart2,
  GitBranch,
  AlertTriangle,
  CheckCircle,
  XCircle,
  Clock,
  TrendingUp,
  TrendingDown,
  RefreshCw,
  Loader2,
} from 'lucide-react';
import { format } from 'date-fns';

interface ProcessModel {
  id: string;
  key: string;
  name: string;
  description: string | null;
  type: string;
  status: string;
  version: number;
  total_instances: number;
  running_instances: number;
  completed_instances: number;
  error_instances: number;
  avg_throughput_time: number;
  avg_cycle_time: number;
  completion_rate: number;
  error_rate: number;
  created_at: string;
  updated_at: string;
}

interface EventLogSource {
  id: string;
  name: string;
  columns: Array<{ name: string; databaseName: string }>;
}

interface ProcessInstance {
  id: string;
  correlation_id: string | null;
  business_key: string | null;
  status: string;
  variant_id: string | null;
  duration_ms: number | null;
  started_at: string | null;
  completed_at: string | null;
  process_model: {
    id: string;
    name: string;
    key: string;
  };
}

interface ProcessEvent {
  id: string;
  activity_id: string;
  activity_name: string;
  event_type: string;
  timestamp: string;
  user_id: string | null;
  duration_ms: number | null;
}

interface Variant {
  id: string;
  variant_key: string;
  name: string;
  frequency: number;
  frequency_percentage: number;
  is_happy_path: boolean;
  is_fringe?: boolean;
  status: string;
  avg_duration_ms: number;
  conformance_fitness: number;
  bottlenecks: Array<{
    activity_id: string;
    activity_name: string;
    severity: string;
  }>;
}

interface DashboardData {
  total_instances: number;
  running_instances: number;
  completed_instances: number;
  error_instances: number;
  avg_throughput_time: number;
  avg_cycle_time: number;
  completion_rate: number;
  error_rate: number;
  top_variants: Variant[];
  bottlenecks: Array<{
    activity_id: string;
    activity_name: string;
    avg_wait_time: number;
    severity: string;
  }>;
  rework_activities: Array<{
    activity_id: string;
    activity_name: string;
    rework_count: number;
  }>;
  automation_opportunities: Array<{
    activity_id: string;
    activity_name: string;
    potential: number;
  }>;
  recent_instances: ProcessInstance[];
}

function ProcessMiningPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [activeTab, setActiveTab] = useState('dashboard');
  const [models, setModels] = useState<ProcessModel[]>([]);
  const [instances, setInstances] = useState<ProcessInstance[]>([]);
  const [events, setEvents] = useState<ProcessEvent[]>([]);
  const [variants, setVariants] = useState<Variant[]>([]);
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [eventLogSources, setEventLogSources] = useState<EventLogSource[]>([]);
  const [sourceLoadError, setSourceLoadError] = useState('');
  const [createError, setCreateError] = useState('');
  const [loading, setLoading] = useState(false);
  const [selectedModel, setSelectedModel] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [instanceStatusFilter, setInstanceStatusFilter] = useState('all');
  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const [newModel, setNewModel] = useState({
    name: '',
    description: '',
    type: 'custom',
    event_log_source: '',
    case_id_column: '',
    activity_column: '',
    timestamp_column: '',
    resource_column: '',
  });

  const fetchModels = useCallback(async () => {
    try {
      const response = await api.get('/private/process-mining/models', {
        params: { status: statusFilter !== 'all' ? statusFilter : undefined },
      });
      const items = Array.isArray(response.data) ? response.data : response.data?.items || [];
      setModels(items
        .map((model: any) => ({
          ...model,
          key: `${model.type}-${model.id.slice(0, 8)}`,
          total_instances: model.metrics?.totalInstances ?? model.instances?.length ?? 0,
          running_instances: model.metrics?.activeInstances ?? 0,
          completed_instances: model.metrics?.completedInstances ?? 0,
          error_instances: model.metrics?.errorInstances ?? 0,
          avg_throughput_time: (model.metrics?.avgDuration ?? 0) * 1000,
          avg_cycle_time: (model.metrics?.avgDuration ?? 0) * 1000,
          completion_rate: model.metrics?.totalInstances
            ? model.metrics.completedInstances / model.metrics.totalInstances
            : 0,
          error_rate: model.metrics?.errorRate ?? 0,
          created_at: model.createdAt,
          updated_at: model.updatedAt,
        }))
        .filter((model: ProcessModel) =>
          !searchQuery || model.name.toLowerCase().includes(searchQuery.toLowerCase()) || model.key.toLowerCase().includes(searchQuery.toLowerCase()),
        ));
    } catch (error) {
      console.error('Failed to fetch models:', error);
    }
  }, [searchQuery, statusFilter]);

  useEffect(() => {
    let active = true;
    api.get<EventLogSource[]>('/private/process-mining/sources')
      .then((response) => {
        if (active) setEventLogSources(Array.isArray(response.data) ? response.data : []);
      })
      .catch((error) => {
        if (!active) return;
        setSourceLoadError(error?.response?.data?.message || 'Failed to load available event log sources.');
      });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    void fetchModels();
  }, [fetchModels]);

  const fetchDashboard = async (modelId = selectedModel) => {
    if (!modelId) return;
    try {
      const response = await api.get(`/private/process-mining/models/${modelId}/dashboard`);
      setDashboard(response.data);
    } catch (error) {
      console.error('Failed to fetch dashboard:', error);
    }
  };

  const fetchInstances = async (modelId = selectedModel, status = instanceStatusFilter) => {
    if (!modelId) return;
    try {
      const response = await api.get(`/private/process-mining/models/${modelId}/instances`, {
        params: {
          limit: 50,
          status: ['running', 'completed', 'failed', 'waiting', 'on_hold'].includes(status) ? status : undefined,
        },
      });
      const items = Array.isArray(response.data) ? response.data : response.data?.items || [];
      setInstances(items.map((instance: any) => ({
        ...instance,
        correlation_id: instance.caseId,
        business_key: instance.attributes?.customAttributes?.businessKey || null,
        variant_id: instance.variantId,
        duration_ms: instance.durationSeconds == null ? null : instance.durationSeconds * 1000,
        started_at: instance.startTime,
        completed_at: instance.endTime,
      })));
    } catch (error) {
      console.error('Failed to fetch instances:', error);
    }
  };

  const fetchVariants = async (modelId = selectedModel) => {
    if (!modelId) return;
    try {
      const response = await api.get(`/private/process-mining/models/${modelId}/variants`);
      const items = Array.isArray(response.data) ? response.data : response.data?.items || [];
      setVariants(items.map((variant: any) => ({
        ...variant,
        variant_key: variant.id,
        frequency: variant.metrics?.frequency || 0,
        frequency_percentage: variant.metrics?.percentage || 0,
        is_happy_path: variant.isHappyPath,
        avg_duration_ms: (variant.metrics?.avgDuration || 0) * 1000,
        conformance_fitness: (variant.metrics?.complianceRate || 0) / 100,
        status: variant.isHappyPath ? 'published' : 'discovered',
        bottlenecks: [],
      })));
    } catch (error) {
      console.error('Failed to fetch variants:', error);
    }
  };

  const handleModelSelect = (modelId: string) => {
    setSelectedModel(modelId);
    fetchDashboard(modelId);
    fetchInstances(modelId);
    fetchVariants(modelId);
  };

  const handleCreateModel = async () => {
    setCreateError('');
    if (!newModel.event_log_source || !newModel.case_id_column || !newModel.activity_column || !newModel.timestamp_column) {
      setCreateError('Choose an event source and map the case ID, activity, and timestamp columns.');
      return;
    }
    try {
      await api.post('/private/process-mining/models', {
        name: newModel.name,
        description: newModel.description,
        type: newModel.type,
        event_log_source: newModel.event_log_source,
        case_id_column: newModel.case_id_column,
        activity_column: newModel.activity_column,
        timestamp_column: newModel.timestamp_column,
        resource_column: newModel.resource_column || undefined,
      });
      setShowCreateDialog(false);
      setNewModel({ name: '', description: '', type: 'custom', event_log_source: '', case_id_column: '', activity_column: '', timestamp_column: '', resource_column: '' });
      fetchModels();
    } catch (error) {
      console.error('Failed to create model:', error);
      setCreateError((error as any)?.response?.data?.message || 'Failed to create process model.');
    }
  };

  const selectedEventLogSource = eventLogSources.find((source) => source.id === newModel.event_log_source);
  const columns = selectedEventLogSource?.columns || [];
  const mapSuggestedColumns = (sourceId: string) => {
    const source = eventLogSources.find((candidate) => candidate.id === sourceId);
    const sourceColumns = source?.columns || [];
    const find = (...tokens: string[]) => sourceColumns.find((column) =>
      tokens.some((token) => `${column.name} ${column.databaseName}`.toLowerCase().includes(token)),
    )?.name || '';
    setNewModel({
      ...newModel,
      event_log_source: sourceId,
      case_id_column: find('case', 'correlation', 'business_key'),
      activity_column: find('activity', 'event', 'status'),
      timestamp_column: find('timestamp', 'created_at', 'createdat', 'occurred_at', 'date'),
      resource_column: find('resource', 'actor', 'user_id', 'owner_id'),
    });
    setCreateError('');
  };

  const handlePublishModel = async (modelId: string) => {
    try {
      await api.post(`/private/process-mining/models/${modelId}/publish`);
      fetchModels();
    } catch (error) {
      console.error('Failed to publish model:', error);
    }
  };

  const handleDeleteModel = async (modelId: string) => {
    if (!confirm('Archive this process model? It will remain available in existing reports.')) return;
    try {
      await api.delete(`/private/process-mining/models/${modelId}`);
      fetchModels();
    } catch (error) {
      console.error('Failed to delete model:', error);
    }
  };

  const getStatusBadge = (status: string) => {
    const variants: Record<string, 'default' | 'secondary' | 'destructive' | 'outline'> = {
      draft: 'outline',
      published: 'default',
      discovered: 'secondary',
      deprecated: 'destructive',
    };
    return <Badge variant={variants[status] || 'default'}>{status}</Badge>;
  };

  const getInstanceStatusBadge = (status: string) => {
    const variants: Record<string, 'default' | 'secondary' | 'destructive' | 'outline' | 'success'> = {
      running: 'default',
      completed: 'success',
      cancelled: 'secondary',
      on_hold: 'outline',
      failed: 'destructive',
      waiting: 'secondary',
    };
    return <Badge variant={variants[status] || 'default'}>{status}</Badge>;
  };

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Process Mining</h1>
          <p className="text-muted-foreground">Discover, analyze, and improve your business processes</p>
        </div>
        <Dialog open={showCreateDialog} onOpenChange={(open) => { setShowCreateDialog(open); if (open) setCreateError(''); }}>
          <DialogTrigger asChild>
            <Button><Plus className="mr-2 h-4 w-4" /> New Process Model</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Create Process Model</DialogTitle>
              <DialogDescription>Define a new process model for mining</DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <div>
                <Label>Name</Label>
                <Input value={newModel.name} onChange={e => setNewModel({...newModel, name: e.target.value})} placeholder="Order to Cash" />
              </div>
              <div>
                <Label>Type</Label>
                <Select value={newModel.type} onValueChange={v => setNewModel({...newModel, type: v})}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="purchase_to_pay">Purchase to Pay</SelectItem>
                    <SelectItem value="order_to_cash">Order to Cash</SelectItem>
                    <SelectItem value="procurement">Procurement</SelectItem>
                    <SelectItem value="inventory_management">Inventory Management</SelectItem>
                    <SelectItem value="warehouse_operations">Warehouse Operations</SelectItem>
                    <SelectItem value="transportation">Transportation</SelectItem>
                    <SelectItem value="supplier_onboarding">Supplier Onboarding</SelectItem>
                    <SelectItem value="contract_management">Contract Management</SelectItem>
                    <SelectItem value="quality_control">Quality Control</SelectItem>
                    <SelectItem value="returns_management">Returns Management</SelectItem>
                    <SelectItem value="custom">Custom</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Description</Label>
                <Textarea value={newModel.description} onChange={e => setNewModel({...newModel, description: e.target.value})} />
              </div>
              <div>
                <Label>Event Log Source</Label>
                <Select value={newModel.event_log_source} onValueChange={mapSuggestedColumns}>
                  <SelectTrigger><SelectValue placeholder="Select an organization event table" /></SelectTrigger>
                  <SelectContent>
                    {eventLogSources.map((source) => <SelectItem key={source.id} value={source.id}>{source.name}</SelectItem>)}
                  </SelectContent>
                </Select>
                {sourceLoadError && <p role="alert" className="mt-1 text-xs text-destructive">{sourceLoadError}</p>}
                {!sourceLoadError && eventLogSources.length === 0 && <p className="mt-1 text-xs text-muted-foreground">No organization-scoped event tables are available.</p>}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Case ID Column</Label>
                  <Select value={newModel.case_id_column} onValueChange={v => setNewModel({...newModel, case_id_column: v})} disabled={!selectedEventLogSource}>
                    <SelectTrigger><SelectValue placeholder="Select case ID" /></SelectTrigger>
                    <SelectContent>{columns.map((column) => <SelectItem key={column.name} value={column.name}>{column.name}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>Activity Column</Label>
                  <Select value={newModel.activity_column} onValueChange={v => setNewModel({...newModel, activity_column: v})} disabled={!selectedEventLogSource}>
                    <SelectTrigger><SelectValue placeholder="Select activity" /></SelectTrigger>
                    <SelectContent>{columns.map((column) => <SelectItem key={column.name} value={column.name}>{column.name}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Timestamp Column</Label>
                  <Select value={newModel.timestamp_column} onValueChange={v => setNewModel({...newModel, timestamp_column: v})} disabled={!selectedEventLogSource}>
                    <SelectTrigger><SelectValue placeholder="Select timestamp" /></SelectTrigger>
                    <SelectContent>{columns.map((column) => <SelectItem key={column.name} value={column.name}>{column.name}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>Resource Column (Optional)</Label>
                  <Select value={newModel.resource_column || '__none__'} onValueChange={v => setNewModel({...newModel, resource_column: v === '__none__' ? '' : v})} disabled={!selectedEventLogSource}>
                    <SelectTrigger><SelectValue placeholder="Select resource" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__none__">None</SelectItem>
                      {columns.map((column) => <SelectItem key={column.name} value={column.name}>{column.name}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              {createError && <Alert variant="destructive"><AlertTitle>Could not create model</AlertTitle><AlertDescription>{createError}</AlertDescription></Alert>}
              <div className="flex justify-end space-x-2">
                <Button variant="outline" onClick={() => setShowCreateDialog(false)}>Cancel</Button>
                <Button onClick={handleCreateModel}>Create</Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      <div className="space-y-4">
        <div className="flex items-center space-x-4">
          <Input placeholder="Search models..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)} className="w-64" />
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Status</SelectItem>
              <SelectItem value="draft">Draft</SelectItem>
              <SelectItem value="discovered">Discovered</SelectItem>
              <SelectItem value="published">Published</SelectItem>
              <SelectItem value="deprecated">Deprecated</SelectItem>
            </SelectContent>
          </Select>
          <Button variant="outline" onClick={fetchModels}><RefreshCw className="h-4 w-4" /></Button>
        </div>

        <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
          <TabsList>
            <TabsTrigger value="dashboard">Dashboard</TabsTrigger>
            <TabsTrigger value="models">Models</TabsTrigger>
            <TabsTrigger value="instances">Instances</TabsTrigger>
            <TabsTrigger value="variants">Variants</TabsTrigger>
            <TabsTrigger value="events">Events</TabsTrigger>
            <TabsTrigger value="discovery">Discovery</TabsTrigger>
            <TabsTrigger value="conformance">Conformance</TabsTrigger>
            <TabsTrigger value="enhancement">Enhancement</TabsTrigger>
          </TabsList>

          <TabsContent value="dashboard">
            {selectedModel ? (
              dashboard ? (
                <div className="space-y-6">
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                    <Card>
                      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                        <CardTitle className="text-sm font-medium">Total Instances</CardTitle>
                        <TrendingUp className="h-4 w-4 text-muted-foreground" />
                      </CardHeader>
                      <CardContent>
                        <div className="text-2xl font-bold">{dashboard.total_instances}</div>
                        <p className="text-xs text-muted-foreground">
                          Running: {dashboard.running_instances} | Completed: {dashboard.completed_instances} | Errors: {dashboard.error_instances}
                        </p>
                      </CardContent>
                    </Card>
                    <Card>
                      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                        <CardTitle className="text-sm font-medium">Completion Rate</CardTitle>
                        <CheckCircle className="h-4 w-4 text-muted-foreground" />
                      </CardHeader>
                      <CardContent>
                        <div className="text-2xl font-bold">{(dashboard.completion_rate * 100).toFixed(1)}%</div>
                        <p className="text-xs text-muted-foreground">Error Rate: {(dashboard.error_rate * 100).toFixed(1)}%</p>
                      </CardContent>
                    </Card>
                    <Card>
                      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                        <CardTitle className="text-sm font-medium">Avg Throughput</CardTitle>
                        <Clock className="h-4 w-4 text-muted-foreground" />
                      </CardHeader>
                      <CardContent>
                        <div className="text-2xl font-bold">{Math.round(dashboard.avg_throughput_time / 3600000)}h</div>
                        <p className="text-xs text-muted-foreground">Avg Cycle: {Math.round(dashboard.avg_cycle_time / 3600000)}h</p>
                      </CardContent>
                    </Card>
                    <Card>
                      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                        <CardTitle className="text-sm font-medium">Variants</CardTitle>
                        <GitBranch className="h-4 w-4 text-muted-foreground" />
                      </CardHeader>
                      <CardContent>
                        <div className="text-2xl font-bold">{dashboard.top_variants.length}</div>
                        <p className="text-xs text-muted-foreground">Happy Path: {dashboard.top_variants.find(v => v.is_happy_path)?.name || 'N/A'}</p>
                      </CardContent>
                    </Card>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    <Card>
                      <CardHeader>
                        <CardTitle>Top Variants</CardTitle>
                      </CardHeader>
                      <CardContent>
                        <Table>
                          <TableHeader>
                            <TableRow>
                              <TableHead>Name</TableHead>
                              <TableHead>Frequency</TableHead>
                              <TableHead>Fitness</TableHead>
                              <TableHead>Avg Duration</TableHead>
                              <TableHead>Status</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {dashboard.top_variants.slice(0, 10).map(v => (
                              <TableRow key={v.id}>
                                <TableCell>{v.name} {v.is_happy_path && <CheckCircle className="h-3 w-3 text-green-500 inline" />}</TableCell>
                                <TableCell>{v.frequency} ({v.frequency_percentage.toFixed(1)}%)</TableCell>
                                <TableCell>{(v.conformance_fitness * 100).toFixed(1)}%</TableCell>
                                <TableCell>{Math.round(v.avg_duration_ms / 60000)} min</TableCell>
                                <TableCell>{getStatusBadge(v.status)}</TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      </CardContent>
                    </Card>

                    <Card>
                      <CardHeader>
                        <CardTitle>Bottlenecks & Issues</CardTitle>
                      </CardHeader>
                      <CardContent>
                        <div className="space-y-3">
                          {dashboard.bottlenecks.slice(0, 10).map((b, i) => (
                            <div key={i} className="flex items-center justify-between p-3 bg-muted/50 rounded">
                              <div>
                                <p className="font-medium">{b.activity_name}</p>
                                <p className="text-sm text-muted-foreground">Avg Wait: {Math.round(b.avg_wait_time / 60000)} min</p>
                              </div>
                              <Badge variant={b.severity === 'critical' ? 'destructive' : b.severity === 'high' ? 'default' : 'secondary'}>{b.severity}</Badge>
                            </div>
                          ))}
                          {dashboard.bottlenecks.length === 0 && <p className="text-muted-foreground text-center py-4">No bottlenecks detected</p>}
                        </div>
                      </CardContent>
                    </Card>

                    <Card>
                      <CardHeader>
                        <CardTitle>Rework Activities</CardTitle>
                      </CardHeader>
                      <CardContent>
                        <div className="space-y-3">
                          {dashboard.rework_activities.slice(0, 10).map((r, i) => (
                            <div key={i} className="flex items-center justify-between p-3 bg-muted/50 rounded">
                              <div>
                                <p className="font-medium">{r.activity_name}</p>
                                <p className="text-sm text-muted-foreground">Rework Count: {r.rework_count}</p>
                              </div>
                            </div>
                          ))}
                          {dashboard.rework_activities.length === 0 && <p className="text-muted-foreground text-center py-4">No rework detected</p>}
                        </div>
                      </CardContent>
                    </Card>

                    <Card>
                      <CardHeader>
                        <CardTitle>Automation Opportunities</CardTitle>
                      </CardHeader>
                      <CardContent>
                        <div className="space-y-3">
                          {dashboard.automation_opportunities.slice(0, 10).map((a, i) => (
                            <div key={i} className="flex items-center justify-between p-3 bg-muted/50 rounded">
                              <div>
                                <p className="font-medium">{a.activity_name}</p>
                                <p className="text-sm text-muted-foreground">Potential: {(a.potential * 100).toFixed(0)}%</p>
                              </div>
                              <Badge variant={a.potential > 0.7 ? 'default' : 'secondary'}>{(a.potential * 100).toFixed(0)}%</Badge>
                            </div>
                          ))}
                          {dashboard.automation_opportunities.length === 0 && <p className="text-muted-foreground text-center py-4">No opportunities identified</p>}
                        </div>
                      </CardContent>
                    </Card>

                    <Card>
                      <CardHeader>
                        <CardTitle>Recent Instances</CardTitle>
                      </CardHeader>
                      <CardContent>
                        <Table>
                          <TableHeader>
                            <TableRow>
                              <TableHead>ID</TableHead>
                              <TableHead>Correlation ID</TableHead>
                              <TableHead>Status</TableHead>
                              <TableHead>Duration</TableHead>
                              <TableHead>Started</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {dashboard.recent_instances.slice(0, 10).map(inst => (
                              <TableRow key={inst.id}>
                                <TableCell className="font-mono text-xs">{inst.id.slice(0, 8)}...</TableCell>
                                <TableCell>{inst.correlation_id || '-'}</TableCell>
                                <TableCell>{getInstanceStatusBadge(inst.status)}</TableCell>
                                <TableCell>{inst.duration_ms ? `${Math.round(inst.duration_ms / 60000)} min` : '-'}</TableCell>
                                <TableCell>{inst.started_at ? format(new Date(inst.started_at), 'MMM d, HH:mm') : '-'}</TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      </CardContent>
                    </Card>
                  </div>
                </div>
              ) : (
                <Card>
                  <CardContent className="py-12 text-center">
                    <BarChart2 className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
                    <h3 className="text-lg font-medium">Loading process dashboard</h3>
                    <p className="text-muted-foreground">Refresh the dashboard if process data does not appear.</p>
                  </CardContent>
                </Card>
              )
            ) : (
              <Card>
                <CardContent className="py-12 text-center">
                  <BarChart2 className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
                  <h3 className="text-lg font-medium">Select a process model</h3>
                  <p className="text-muted-foreground">Choose a model from the Models tab to view its dashboard</p>
                </CardContent>
              </Card>
            )}
            </TabsContent>

          <TabsContent value="models">
            <Card>
              <CardHeader>
                <CardTitle>Process Models</CardTitle>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Key</TableHead>
                      <TableHead>Name</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Version</TableHead>
                      <TableHead>Instances</TableHead>
                      <TableHead>Completion</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {models.map(model => (
                      <TableRow key={model.id}>
                        <TableCell className="font-mono">{model.key}</TableCell>
                        <TableCell>{model.name}</TableCell>
                        <TableCell><Badge variant="outline">{model.type}</Badge></TableCell>
                        <TableCell>{getStatusBadge(model.status)}</TableCell>
                        <TableCell>v{model.version}</TableCell>
                        <TableCell>{model.total_instances || 0}</TableCell>
                        <TableCell>
                          <div className="flex items-center space-x-2">
                            <div className="w-24 h-2 bg-muted rounded-full overflow-hidden">
                              <div className="h-full bg-green-500" style={{ width: `${model.completion_rate * 100}%` }} />
                            </div>
                            <span className="text-xs">{(model.completion_rate * 100).toFixed(0)}%</span>
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center space-x-2">
                            <Button variant="ghost" size="icon" onClick={() => handleModelSelect(model.id)}><Eye className="h-4 w-4" /></Button>
                            {['discovered', 'validated'].includes(model.status) && (
                              <Button variant="ghost" size="icon" onClick={() => handlePublishModel(model.id)}><Play className="h-4 w-4" /></Button>
                            )}
                            <Button variant="ghost" size="icon" onClick={() => handleDeleteModel(model.id)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="instances">
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle>Process Instances</CardTitle>
                  <div className="flex items-center space-x-2">
                    <Select value={instanceStatusFilter} onValueChange={(value) => {
                      setInstanceStatusFilter(value);
                      fetchInstances(selectedModel, value);
                    }}>
                      <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All</SelectItem>
                        <SelectItem value="running">Running</SelectItem>
                        <SelectItem value="completed">Completed</SelectItem>
                        <SelectItem value="failed">Failed</SelectItem>
                        <SelectItem value="waiting">Waiting</SelectItem>
                        <SelectItem value="on_hold">On hold</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>ID</TableHead>
                      <TableHead>Model</TableHead>
                      <TableHead>Correlation ID</TableHead>
                      <TableHead>Business Key</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Duration</TableHead>
                      <TableHead>Started</TableHead>
                      <TableHead>Completed</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {instances.map(inst => (
                      <TableRow key={inst.id}>
                        <TableCell className="font-mono text-xs">{inst.id.slice(0, 8)}...</TableCell>
                        <TableCell>{inst.process_model?.name || '-'}</TableCell>
                        <TableCell>{inst.correlation_id || '-'}</TableCell>
                        <TableCell>{inst.business_key || '-'}</TableCell>
                        <TableCell>{getInstanceStatusBadge(inst.status)}</TableCell>
                        <TableCell>{inst.duration_ms ? `${Math.round(inst.duration_ms / 60000)} min` : '-'}</TableCell>
                        <TableCell>{inst.started_at ? format(new Date(inst.started_at), 'MMM d, HH:mm') : '-'}</TableCell>
                        <TableCell>{inst.completed_at ? format(new Date(inst.completed_at), 'MMM d, HH:mm') : '-'}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="variants">
            <Card>
              <CardHeader>
                <CardTitle>Process Variants</CardTitle>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Name</TableHead>
                      <TableHead>Frequency</TableHead>
                      <TableHead>Fitness</TableHead>
                      <TableHead>Avg Duration</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead>Bottlenecks</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {variants.map(v => (
                      <TableRow key={v.id}>
                        <TableCell>
                          <div>
                            <p className="font-medium">{v.name}</p>
                            <p className="text-xs text-muted-foreground">{v.variant_key.slice(0, 16)}...</p>
                            {v.is_happy_path && <Badge variant="success" className="mt-1">Happy Path</Badge>}
                          </div>
                        </TableCell>
                        <TableCell>{v.frequency} ({v.frequency_percentage.toFixed(1)}%)</TableCell>
                        <TableCell>{(v.conformance_fitness * 100).toFixed(1)}%</TableCell>
                        <TableCell>{Math.round(v.avg_duration_ms / 60000)} min</TableCell>
                        <TableCell>{v.is_fringe ? 'Fringe' : v.is_happy_path ? 'Happy Path' : 'Standard'}</TableCell>
                        <TableCell>{v.bottlenecks?.length || 0}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="events">
            <Card>
              <CardHeader>
                <CardTitle>Process Events</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-muted-foreground">Select a process instance to view its event timeline</p>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="discovery">
            <Card>
              <CardHeader>
                <CardTitle>Process Discovery</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-muted-foreground">Automatically discover process models from event logs</p>
                <Button className="mt-4"><Play className="mr-2 h-4 w-4" /> Start Discovery</Button>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="conformance">
            <Card>
              <CardHeader>
                <CardTitle>Conformance Checking</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-muted-foreground">Check conformance of process instances against the model</p>
                <Button className="mt-4"><Play className="mr-2 h-4 w-4" /> Run Conformance Check</Button>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="enhancement">
            <Card>
              <CardHeader>
                <CardTitle>Process Enhancement</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-muted-foreground">Analyze bottlenecks, rework, automation opportunities, and compliance gaps</p>
                <Button className="mt-4"><Play className="mr-2 h-4 w-4" /> Analyze Enhancements</Button>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}

export default ProcessMiningPage;
