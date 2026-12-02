'use client';

import { useState, useEffect } from 'react';
import { Layout, Card, Table, Button, Tag, Input, Select, Tabs, Modal, Form, Space, Typography, Row, Col, Statistic, Badge, Alert, Divider, List, Avatar, Popover, Tooltip, Steps, Progress, Switch, Upload, Transfer, Calendar, DatePicker, TimePicker, Slider, Radio, TextArea, InputNumber, Spin, Empty } from 'antd';
import { PlusOutlined, EditOutlined, EyeOutlined, SearchOutlined, DownloadOutlined, ExclamationCircleOutlined, CheckCircleOutlined, ClockCircleOutlined, AlertOutlined, LinkOutlined, UnlinkOutlined, SyncOutlined, DatabaseOutlined, ApiOutlined, CloudOutlined, CodeOutlined, ReloadOutlined, DeleteOutlined, CopyOutlined, SettingOutlined, KeyOutlined, LockOutlined, UnlockOutlined, WifiOutlined, ServerOutlined, FileTextOutlined, LogOutOutlined, MailOutlined, PhoneOutlined, ContainerOutlined, BarcodeOutlined, QrcodeOutlined, SafetyCertificateOutlined, BankOutlined, ShoppingCartOutlined, UserOutlined, TeamOutlined, TruckOutlined, CreditCardOutlined, GlobalOutlined, ThunderboltOutlined, RocketOutlined, BugOutlined, UserAddOutlined, DollarCircleOutlined, CrownOutlined, LockOutlined as LockOutlined2, UnlockOutlined as UnlockOutlined2, LineChartOutlined, PieChartOutlined, AreaChartOutlined, BarChartOutlined, CalculatorOutlined, ExperimentOutlined, RobotOutlined, BrainOutlined, SignalOutlined, TagOutlined } from '@ant-design/icons';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/lib/api-client';
import { format, formatDistanceToNow } from 'date-fns';

const { Title, Text, Paragraph } = Typography;
const { TabPane } = Tabs;
const { Option } = Select;
const { Content } = Layout;

interface MLModel {
  id: string;
  name: string;
  description?: string;
  type: 'classification' | 'regression' | 'clustering' | 'anomaly_detection' | 'forecasting' | 'recommendation' | 'nlp' | 'computer_vision' | 'reinforcement_learning' | 'time_series';
  algorithm: string;
  framework: 'tensorflow' | 'pytorch' | 'scikit_learn' | 'xgboost' | 'lightgbm' | 'prophet' | 'keras' | 'onnx' | 'custom';
  status: 'draft' | 'training' | 'trained' | 'deployed' | 'archived' | 'failed';
  version: string;
  training_data_size: number;
  feature_count: number;
  target_column: string;
  hyperparameters: Record<string, any>;
  metrics: {
    accuracy?: number;
    precision?: number;
    recall?: number;
    f1_score?: number;
    rmse?: number;
    mae?: number;
    r2_score?: number;
    auc_roc?: number;
    custom_metrics?: Record<string, number>;
  };
  training_time_seconds: number;
  model_size_mb: number;
  deployed_at?: string;
  deployed_endpoint?: string;
  tags: string[];
  is_active: boolean;
  created_by: string;
  created_at: string;
  updated_at: string;
}

interface MLPipeline {
  id: string;
  name: string;
  description?: string;
  model_id?: string;
  status: 'draft' | 'running' | 'completed' | 'failed' | 'paused';
  steps: Array<{
    id: string;
    name: string;
    type: 'data_ingestion' | 'preprocessing' | 'feature_engineering' | 'training' | 'evaluation' | 'deployment' | 'monitoring';
    status: 'pending' | 'running' | 'completed' | 'failed' | 'skipped';
    config: Record<string, any>;
    started_at?: string;
    completed_at?: string;
    logs?: string;
  }>;
  schedule?: { cron: string; enabled: boolean };
  last_run_at?: string;
  next_run_at?: string;
  created_by: string;
  created_at: string;
  updated_at: string;
}

interface MLDataset {
  id: string;
  name: string;
  description?: string;
  type: 'training' | 'validation' | 'test' | 'inference' | 'feature_store';
  source: 'upload' | 'database' | 'api' | 's3' | 'gcs' | 'generated';
  format: 'csv' | 'parquet' | 'json' | 'tfrecord' | 'hdf5' | 'numpy';
  size_mb: number;
  row_count: number;
  column_count: number;
  schema: Array<{ name: string; type: string; nullable: boolean; stats?: Record<string, any> }>;
  stats: { missing_values: number; duplicates: number; class_distribution?: Record<string, number> };
  version: string;
  tags: string[];
  is_versioned: boolean;
  parent_dataset_id?: string;
  created_by: string;
  created_at: string;
  updated_at: string;
}

interface MLExperiment {
  id: string;
  name: string;
  description?: string;
  model_type: string;
  status: 'running' | 'completed' | 'failed' | 'stopped';
  objective: 'maximize_accuracy' | 'minimize_loss' | 'maximize_f1' | 'minimize_rmse' | 'custom';
  search_space: Record<string, any>;
  best_params?: Record<string, any>;
  best_score?: number;
  trials_completed: number;
  max_trials: number;
  created_by: string;
  created_at: string;
  updated_at: string;
}

interface MLAnalyticsFilters {
  status?: string;
  type?: string;
  framework?: string;
  search?: string;
  page?: number;
  limit?: number;
}

interface MLModelResponse {
  data: MLModel[];
  total: number;
  page: number;
  limit: number;
}

interface MLPipelineResponse {
  data: MLPipeline[];
  total: number;
  page: number;
  limit: number;
}

interface MLDatasetResponse {
  data: MLDataset[];
  total: number;
  page: number;
  limit: number;
}

interface MLExperimentResponse {
  data: MLExperiment[];
  total: number;
  page: number;
  limit: number;
}

const typeIcons: Record<string, React.ReactNode> = {
  classification: <CalculatorOutlined />,
  regression: <LineChartOutlined />,
  clustering: <PieChartOutlined />,
  anomaly_detection: <SignalOutlined />,
  forecasting: <AreaChartOutlined />,
  recommendation: <RobotOutlined />,
  nlp: <FileTextOutlined />,
  computer_vision: <EyeOutlined />,
  reinforcement_learning: <BrainOutlined />,
  time_series: <AreaChartOutlined />,
};

const statusColors: Record<string, string> = {
  draft: 'default',
  training: 'blue',
  trained: 'green',
  deployed: 'purple',
  archived: 'default',
  failed: 'red',
};

const pipelineStatusColors: Record<string, string> = {
  draft: 'default',
  running: 'blue',
  completed: 'green',
  failed: 'red',
  paused: 'orange',
};

const datasetTypeColors: Record<string, string> = {
  training: 'blue',
  validation: 'green',
  test: 'orange',
  inference: 'purple',
  feature_store: 'cyan',
};

const experimentStatusColors: Record<string, string> = {
  running: 'blue',
  completed: 'green',
  failed: 'red',
  stopped: 'orange',
};

const frameworkColors: Record<string, string> = {
  tensorflow: 'orange',
  pytorch: 'red',
  scikit_learn: 'gold',
  xgboost: 'green',
  lightgbm: 'blue',
  prophet: 'purple',
  keras: 'red',
  onnx: 'blue',
  custom: 'default',
};

export default function MLAnalyticsPage() {
  const [activeTab, setActiveTab] = useState<'models' | 'pipelines' | 'datasets' | 'experiments' | 'deployments' | 'monitoring' | 'feature-store' | 'model-registry'>('models');
  const [modelFilters, setModelFilters] = useState<MLAnalyticsFilters>({ page: 1, limit: 20 });
  const [pipelineFilters, setPipelineFilters] = useState<MLAnalyticsFilters>({ page: 1, limit: 20 });
  const [datasetFilters, setDatasetFilters] = useState<MLAnalyticsFilters>({ page: 1, limit: 20 });
  const [experimentFilters, setExperimentFilters] = useState<MLAnalyticsFilters>({ page: 1, limit: 20 });
  const [selectedModel, setSelectedModel] = useState<MLModel | null>(null);
  const [selectedPipeline, setSelectedPipeline] = useState<MLPipeline | null>(null);
  const [selectedDataset, setSelectedDataset] = useState<MLDataset | null>(null);
  const [selectedExperiment, setSelectedExperiment] = useState<MLExperiment | null>(null);
  const [modalVisible, setModalVisible] = useState(false);
  const [editingItem, setEditingItem] = useState<any>(null);
  const [activeModelTab, setActiveModelTab] = useState('overview');
  const queryClient = useQueryClient();
  const [form] = Form.useForm();

  // ML Models
  const { data: modelsData, isLoading: modelsLoading } = useQuery({
    queryKey: ['ml-models', modelFilters],
    queryFn: async () => {
      const params = new URLSearchParams();
      Object.entries(modelFilters).forEach(([k, v]) => v && params.append(k, String(v)));
      const res = await apiClient.get(`/private/ml-analytics/models?${params}`);
      return res.data as MLModelResponse;
    },
  });

  // Pipelines
  const { data: pipelinesData, isLoading: pipelinesLoading } = useQuery({
    queryKey: ['ml-pipelines', pipelineFilters],
    queryFn: async () => {
      const params = new URLSearchParams();
      Object.entries(pipelineFilters).forEach(([k, v]) => v && params.append(k, String(v)));
      const res = await apiClient.get(`/private/ai-ml-platform/pipelines?${params}`);
      return res.data as MLPipelineResponse;
    },
  });

  // Datasets
  const { data: datasetsData, isLoading: datasetsLoading } = useQuery({
    queryKey: ['ml-datasets', datasetFilters],
    queryFn: async () => {
      const params = new URLSearchParams();
      Object.entries(datasetFilters).forEach(([k, v]) => v && params.append(k, String(v)));
      const res = await apiClient.get(`/private/ai-ml-platform/feature-store/feature-groups?${params}`);
      return res.data as MLDatasetResponse;
    },
  });

  // Experiments
  const { data: experimentsData, isLoading: experimentsLoading } = useQuery({
    queryKey: ['ml-experiments', experimentFilters],
    queryFn: async () => {
      const params = new URLSearchParams();
      Object.entries(experimentFilters).forEach(([k, v]) => v && params.append(k, String(v)));
      const res = await apiClient.get(`/private/ai-ml-platform/experiments?${params}`);
      return res.data as MLExperimentResponse;
    },
  });

  const createMutation = useMutation({
    mutationFn: (data: any) => {
      const endpoint = activeTab === 'models' ? '/private/ml-analytics/models' :
        activeTab === 'pipelines' ? '/private/ai-ml-platform/pipelines' :
        activeTab === 'datasets' ? '/private/ai-ml-platform/feature-store/feature-groups' :
        '/private/ai-ml-platform/experiments';
      return apiClient.post(endpoint, data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [activeTab] });
      setModalVisible(false);
      setEditingItem(null);
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: any }) => {
      const endpoint = activeTab === 'models' ? `/private/ml-analytics/models/${id}` :
        activeTab === 'pipelines' ? `/private/ai-ml-platform/pipelines/${id}` :
        activeTab === 'datasets' ? `/private/ai-ml-platform/feature-store/feature-groups/${id}` :
        `/private/ai-ml-platform/experiments/${id}`;
      return apiClient.put(endpoint, data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [activeTab] });
      setModalVisible(false);
      setEditingItem(null);
    },
  });

  const deployMutation = useMutation({
    mutationFn: (modelId: string) => apiClient.post(`/private/ml-analytics/models/${modelId}/deploy`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ml-models'] });
    },
  });

  const retrainMutation = useMutation({
    mutationFn: (modelId: string) => apiClient.post(`/private/ml-analytics/models/${modelId}/train`, {}),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ml-models'] });
    },
  });

  const runPipelineMutation = useMutation({
    mutationFn: (pipelineId: string) => apiClient.post(`/private/ai-ml-platform/pipelines/${pipelineId}/run`, {}),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ml-pipelines'] });
    },
  });

  const handleNew = () => {
    setEditingItem(null);
    setModalVisible(true);
  };

  const handleEdit = (item: any) => {
    setEditingItem(item);
    setModalVisible(true);
  };

  const handleViewModel = (model: MLModel) => {
    setSelectedModel(model);
    setActiveModelTab('overview');
  };

  const handleViewPipeline = (pipeline: MLPipeline) => {
    setSelectedPipeline(pipeline);
  };

  const handleViewDataset = (dataset: MLDataset) => {
    setSelectedDataset(dataset);
  };

  const handleViewExperiment = (experiment: MLExperiment) => {
    setSelectedExperiment(experiment);
  };

  const handleSubmit = (values: any) => {
    if (editingItem) {
      updateMutation.mutate({ id: editingItem.id, data: values });
    } else {
      createMutation.mutate(values);
    }
  };

  const handleDeploy = (modelId: string) => {
    deployMutation.mutate(modelId);
  };

  const handleRetrain = (modelId: string) => {
    retrainMutation.mutate(modelId);
  };

  const handleRunPipeline = (pipelineId: string) => {
    runPipelineMutation.mutate(pipelineId);
  };

  const getModelStats = () => {
    if (!modelsData?.data) return { total: 0, deployed: 0, training: 0, totalSize: 0 };
    return modelsData.data.reduce((acc, m) => {
      acc.total++;
      if (m.status === 'deployed') acc.deployed++;
      if (m.status === 'training') acc.training++;
      acc.totalSize += m.model_size_mb;
      return acc;
    }, { total: 0, deployed: 0, training: 0, totalSize: 0 });
  };

  const getPipelineStats = () => {
    if (!pipelinesData?.data) return { total: 0, running: 0, completed: 0 };
    return pipelinesData.data.reduce((acc, p) => {
      acc.total++;
      if (p.status === 'running') acc.running++;
      if (p.status === 'completed') acc.completed++;
      return acc;
    }, { total: 0, running: 0, completed: 0 });
  };

  const getDatasetStats = () => {
    if (!datasetsData?.data) return { total: 0, totalSize: 0, totalRows: 0 };
    return datasetsData.data.reduce((acc, d) => {
      acc.total++;
      acc.totalSize += d.size_mb;
      acc.totalRows += d.row_count;
      return acc;
    }, { total: 0, totalSize: 0, totalRows: 0 });
  };

  const getExperimentStats = () => {
    if (!experimentsData?.data) return { total: 0, running: 0, completed: 0 };
    return experimentsData.data.reduce((acc, e) => {
      acc.total++;
      if (e.status === 'running') acc.running++;
      if (e.status === 'completed') acc.completed++;
      return acc;
    }, { total: 0, running: 0, completed: 0 });
  };

  const modelStats = getModelStats();
  const pipelineStats = getPipelineStats();
  const datasetStats = getDatasetStats();
  const experimentStats = getExperimentStats();

  const modelColumns = [
    { title: 'Name', dataIndex: 'name', key: 'name', width: 180 },
    { title: 'Type', dataIndex: 'type', key: 'type', width: 150, render: (t: string) => <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>{typeIcons[t]} {t}</span> },
    { title: 'Algorithm', dataIndex: 'algorithm', key: 'algorithm', width: 130 },
    { title: 'Framework', dataIndex: 'framework', key: 'framework', width: 120, render: (f: string) => <Tag color={frameworkColors[f] || 'default'}>{f}</Tag> },
    { title: 'Status', dataIndex: 'status', key: 'status', width: 110, render: (s: string) => <Tag color={statusColors[s] || 'default'}>{s}</Tag> },
    { title: 'Version', dataIndex: 'version', key: 'version', width: 80 },
    { title: 'Accuracy', dataIndex: 'metrics', key: 'accuracy', width: 100, render: (m: any) => m.accuracy ? `${(m.accuracy * 100).toFixed(2)}%` : m.f1_score ? `${(m.f1_score * 100).toFixed(2)}%` : m.rmse ? `RMSE: ${m.rmse.toFixed(4)}` : m.mae ? `MAE: ${m.mae.toFixed(4)}` : m.r2_score ? `R²: ${m.r2_score.toFixed(4)}` : '-' },
    { title: 'Training Time', dataIndex: 'training_time_seconds', key: 'training_time', width: 110, render: (s: number) => `${Math.floor(s / 60)}m ${s % 60}s` },
    { title: 'Size', dataIndex: 'model_size_mb', key: 'size', width: 80, render: (s: number) => `${s} MB`, align: 'right' },
    { title: 'Deployed', dataIndex: 'deployed_at', key: 'deployed', width: 120, render: (d: string) => d ? format(new Date(d), 'MMM d, yyyy') : '-' },
    { title: 'Tags', dataIndex: 'tags', key: 'tags', width: 150, render: (t: string[]) => <Space direction="vertical" size="small">{t.map(tag => <Tag key={tag} color="blue">{tag}</Tag>)}</Space> },
    { title: 'Actions', key: 'actions', width: 200, fixed: 'right', render: (_: any, record: MLModel) => (
      <Space direction={record.status === 'trained' ? 'vertical' : 'horizontal'} size="small">
        <Button type="link" icon={<EyeOutlined />} onClick={() => handleViewModel(record)}>View</Button>
        <Button type="link" icon={<EditOutlined />} onClick={() => handleEdit(record)}>Edit</Button>
        {record.status === 'trained' && (
          <>
            <Button type="link" icon={<RocketOutlined />} onClick={() => handleDeploy(record.id)}>Deploy</Button>
            <Button type="link" icon={<ReloadOutlined />} onClick={() => handleRetrain(record.id)}>Retrain</Button>
          </>
        )}
        {record.status === 'deployed' && (
          <>
            <Button type="link" icon={<LinkOutlined />} onClick={() => {
              const ep = record.deployed_endpoint || `${window.location.origin}/api/v1/private/ml-analytics/models/${record.id}/predict`;
              navigator.clipboard?.writeText(ep);
              handleViewModel(record);
            }}>Endpoint</Button>
            <Button type="link" icon={<SignalOutlined />} onClick={() => setActiveTab('monitoring')}>Monitor</Button>
          </>
        )}
      </Space>
    )},
  ];

  const pipelineColumns = [
    { title: 'Name', dataIndex: 'name', key: 'name', width: 180 },
    { title: 'Model', dataIndex: 'model_id', key: 'model_id', width: 150, render: (v: string) => v || '-' },
    { title: 'Status', dataIndex: 'status', key: 'status', width: 110, render: (s: string) => <Tag color={pipelineStatusColors[s] || 'default'}>{s}</Tag> },
    { title: 'Steps', dataIndex: 'steps', key: 'steps', width: 100, render: (steps: any[]) => `${steps.filter(s => s.status === 'completed').length}/${steps.length}` },
    { title: 'Last Run', dataIndex: 'last_run_at', key: 'last_run_at', width: 140, render: (d: string) => d ? format(new Date(d), 'MMM d, HH:mm') : 'Never' },
    { title: 'Next Run', dataIndex: 'next_run_at', key: 'next_run_at', width: 140, render: (d: string) => d ? format(new Date(d), 'MMM d, HH:mm') : 'Manual' },
    { title: 'Schedule', dataIndex: 'schedule', key: 'schedule', width: 120, render: (s: any) => s?.enabled ? <Tag color="green">{s.cron}</Tag> : <Tag color="default">Manual</Tag> },
    { title: 'Actions', key: 'actions', width: 180, fixed: 'right', render: (_: any, record: MLPipeline) => (
      <Space direction={record.status === 'draft' || record.status === 'completed' ? 'vertical' : 'horizontal'} size="small">
        <Button type="link" icon={<EyeOutlined />} onClick={() => handleViewPipeline(record)}>View</Button>
        <Button type="link" icon={<EditOutlined />} onClick={() => handleEdit(record)}>Edit</Button>
        {(record.status === 'draft' || record.status === 'completed' || record.status === 'failed') && (
          <Button type="primary" icon={<ReloadOutlined />} onClick={() => handleRunPipeline(record.id)}>Run</Button>
        )}
      </Space>
    )},
  ];

  const datasetColumns = [
    { title: 'Name', dataIndex: 'name', key: 'name', width: 180 },
    { title: 'Type', dataIndex: 'type', key: 'type', width: 130, render: (t: string) => <Tag color={datasetTypeColors[t] || 'default'}>{t}</Tag> },
    { title: 'Source', dataIndex: 'source', key: 'source', width: 100, render: (s: string) => <Tag color="blue">{s}</Tag> },
    { title: 'Format', dataIndex: 'format', key: 'format', width: 100 },
    { title: 'Size', dataIndex: 'size_mb', key: 'size', width: 90, render: (s: number) => `${s} MB`, align: 'right' },
    { title: 'Rows', dataIndex: 'row_count', key: 'rows', width: 100, render: (r: number) => r.toLocaleString(), align: 'right' },
    { title: 'Columns', dataIndex: 'column_count', key: 'cols', width: 80, align: 'center' },
    { title: 'Version', dataIndex: 'version', key: 'version', width: 80 },
    { title: 'Missing', dataIndex: 'stats', key: 'missing', width: 90, render: (s: any) => `${s.missing_values} (${((s.missing_values / (s.row_count * s.column_count)) * 100).toFixed(2)}%)`, align: 'right' },
    { title: 'Duplicates', dataIndex: 'stats', key: 'dupes', width: 90, render: (s: any) => s.duplicates, align: 'center' },
    { title: 'Tags', dataIndex: 'tags', key: 'tags', width: 150, render: (t: string[]) => <Space direction="vertical" size="small">{t.map(tag => <Tag key={tag} color="blue">{tag}</Tag>)}</Space> },
    { title: 'Actions', key: 'actions', width: 160, fixed: 'right', render: (_: any, record: MLDataset) => (
      <Space>
        <Button type="link" icon={<EyeOutlined />} onClick={() => handleViewDataset(record)}>View</Button>
        <Button type="link" icon={<DownloadOutlined />} onClick={() => {
          const blob = new Blob([JSON.stringify(record, null, 2)], { type: 'application/json' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `${record.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-dataset.json`;
          a.click();
          URL.revokeObjectURL(url);
        }}>Download</Button>
        <Button type="link" icon={<EditOutlined />} onClick={() => handleEdit(record)}>Version</Button>
      </Space>
    )},
  ];

  const experimentColumns = [
    { title: 'Name', dataIndex: 'name', key: 'name', width: 180 },
    { title: 'Model Type', dataIndex: 'model_type', key: 'model_type', width: 130 },
    { title: 'Status', dataIndex: 'status', key: 'status', width: 110, render: (s: string) => <Tag color={experimentStatusColors[s] || 'default'}>{s}</Tag> },
    { title: 'Objective', dataIndex: 'objective', key: 'objective', width: 150, render: (o: string) => o.replace('_', ' ') },
    { title: 'Progress', dataIndex: 'trials_completed', key: 'trials_completed', width: 120, render: (c: number, record: MLExperiment) => `${c}/${record.max_trials}`, align: 'center' },
    { title: 'Best Score', dataIndex: 'best_score', key: 'best_score', width: 120, render: (s: number) => s ? s.toFixed(4) : '-', align: 'right' },
    { title: 'Best Params', dataIndex: 'best_params', key: 'best_params', width: 200, render: (p: Record<string, any>) => p ? JSON.stringify(p).substring(0, 50) + '...' : '-' },
    { title: 'Actions', key: 'actions', width: 160, fixed: 'right', render: (_: any, record: MLExperiment) => (
      <Space>
        <Button type="link" icon={<EyeOutlined />} onClick={() => handleViewExperiment(record)}>View</Button>
        <Button type="link" icon={<EditOutlined />} onClick={() => handleEdit(record)}>Config</Button>
        {record.status === 'running' && <Button type="link" danger onClick={() => apiClient.post(`/private/ai-ml-platform/experiments/${record.id}/pause`, {}).then(() => queryClient.invalidateQueries({ queryKey: ['ml-experiments'] }))}>Stop</Button>}
      </Space>
    )},
  ];

  return (
    <Content style={{ padding: 24, background: '#f0f2f5', minHeight: '100vh' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
        <div>
          <Title level={2}>ML Analytics Platform</Title>
          <Text type="secondary">Build, train, deploy, and monitor machine learning models at scale</Text>
        </div>
        <Space>
          <Button type="primary" icon={<PlusOutlined />} onClick={handleNew} size="large">
            {activeTab === 'models' && 'Train New Model'}
            {activeTab === 'pipelines' && 'Create Pipeline'}
            {activeTab === 'datasets' && 'Upload Dataset'}
            {activeTab === 'experiments' && 'New Experiment'}
          </Button>
          <Select style={{ width: 150 }} placeholder="Filter" onChange={() => {}}>
            <Option value="all">All</Option>
            <Option value="active">Active</Option>
            <Option value="mine">Mine</Option>
          </Select>
        </Space>
      </div>

      {/* Tabs */}
      <Tabs activeKey={activeTab} onChange={setActiveTab} style={{ marginBottom: 16 }}>
        <TabPane tab={`Models (${modelsData?.total || 0})`} key="models" icon={<BrainOutlined />} />
        <TabPane tab={`Pipelines (${pipelinesData?.total || 0})`} key="pipelines" icon={<RobotOutlined />} />
        <TabPane tab={`Datasets (${datasetsData?.total || 0})`} key="datasets" icon={<DatabaseOutlined />} />
        <TabPane tab={`Experiments (${experimentsData?.total || 0})`} key="experiments" icon={<ExperimentOutlined />} />
        <TabPane tab="Feature Store" key="feature-store" icon={<DatabaseOutlined />} />
        <TabPane tab="Model Registry" key="model-registry" icon={<SafetyCertificateOutlined />} />
        <TabPane tab="Monitoring" key="monitoring" icon={<SignalOutlined />} />
      </Tabs>

      {/* Stats */}
      {activeTab === 'models' && (
        <Row gutter={16} style={{ marginBottom: 24 }}>
          <Col span={6}><Card><Statistic title="Total Models" value={modelsData?.total || 0} prefix={<BrainOutlined />} /></Card></Col>
          <Col span={6}><Card><Statistic title="Deployed" value={modelStats.deployed} prefix={<RocketOutlined style={{ color: '#52c41a' }} />} /></Card></Col>
          <Col span={6}><Card><Statistic title="Training" value={modelStats.training} prefix={<ThunderboltOutlined style={{ color: '#faad14' }} />} /></Card></Col>
          <Col span={6}><Card><Statistic title="Total Size" value={`${modelStats.totalSize} MB`} prefix={<DatabaseOutlined />} /></Card></Col>
        </Row>
      )}

      {activeTab === 'pipelines' && (
        <Row gutter={16} style={{ marginBottom: 24 }}>
          <Col span={6}><Card><Statistic title="Total Pipelines" value={pipelinesData?.total || 0} prefix={<RobotOutlined />} /></Card></Col>
          <Col span={6}><Card><Statistic title="Running" value={pipelineStats.running} prefix={<ThunderboltOutlined style={{ color: '#faad14' }} />} /></Card></Col>
          <Col span={6}><Card><Statistic title="Completed" value={pipelineStats.completed} prefix={<CheckCircleOutlined />} /></Card></Col>
          <Col span={6}><Card><Statistic title="Success Rate" value={`${pipelineStats.total > 0 ? Math.round((pipelineStats.completed / pipelineStats.total) * 100) : 0}%`} /></Card></Col>
        </Row>
      )}

      {activeTab === 'datasets' && (
        <Row gutter={16} style={{ marginBottom: 24 }}>
          <Col span={6}><Card><Statistic title="Total Datasets" value={datasetsData?.total || 0} prefix={<DatabaseOutlined />} /></Card></Col>
          <Col span={6}><Card><Statistic title="Total Size" value={`${datasetStats.totalSize} MB`} prefix={<DownloadOutlined />} /></Card></Col>
          <Col span={6}><Card><Statistic title="Total Rows" value={`${(datasetStats.totalRows / 1e6).toFixed(1)}M`} prefix={<CalculatorOutlined />} /></Card></Col>
          <Col span={6}><Card><Statistic title="Avg Size" value={`${datasetsData?.total ? Math.round(datasetStats.totalSize / datasetsData.total) : 0} MB`} /></Card></Col>
        </Row>
      )}

      {activeTab === 'experiments' && (
        <Row gutter={16} style={{ marginBottom: 24 }}>
          <Col span={6}><Card><Statistic title="Total Experiments" value={experimentsData?.total || 0} prefix={<ExperimentOutlined />} /></Card></Col>
          <Col span={6}><Card><Statistic title="Running" value={experimentStats.running} prefix={<ThunderboltOutlined style={{ color: '#faad14' }} />} /></Card></Col>
          <Col span={6}><Card><Statistic title="Completed" value={experimentStats.completed} prefix={<CheckCircleOutlined />} /></Card></Col>
          <Col span={6}><Card><Statistic title="Success Rate" value={`${experimentStats.total > 0 ? Math.round((experimentStats.completed / experimentStats.total) * 100) : 0}%`} /></Card></Col>
        </Row>
      )}

      {/* Filters */}
      <Card style={{ marginBottom: 16 }}>
        <Form layout="inline" onValuesChange={activeTab === 'models' ? setModelFilters : activeTab === 'pipelines' ? setPipelineFilters : activeTab === 'datasets' ? setDatasetFilters : setExperimentFilters} initialValues={activeTab === 'models' ? modelFilters : activeTab === 'pipelines' ? pipelineFilters : activeTab === 'datasets' ? datasetFilters : experimentFilters}>
          <Form.Item name="search" label="Search">
            <Input placeholder="Search..." style={{ width: 250 }} allowClear prefix={<SearchOutlined />} />
          </Form.Item>
          <Form.Item name="status" label="Status">
            <Select placeholder="All Status" style={{ width: 150 }} allowClear>
              {activeTab === 'models' && Object.keys(statusColors).map(s => <Option key={s} value={s}>{s}</Option>)}
              {activeTab === 'pipelines' && Object.keys(pipelineStatusColors).map(s => <Option key={s} value={s}>{s}</Option>)}
              {activeTab === 'datasets' && Object.keys(datasetTypeColors).map(s => <Option key={s} value={s}>{s}</Option>)}
              {activeTab === 'experiments' && Object.keys(experimentStatusColors).map(s => <Option key={s} value={s}>{s}</Option>)}
            </Select>
          </Form.Item>
          {activeTab === 'models' && (
            <Form.Item name="framework" label="Framework">
              <Select placeholder="All Frameworks" style={{ width: 180 }} allowClear>
                {Object.keys(frameworkColors).map(f => <Option key={f} value={f}>{f}</Option>)}
              </Select>
            </Form.Item>
          )}
          {activeTab === 'models' && (
            <Form.Item name="type" label="Type">
              <Select placeholder="All Types" style={{ width: 180 }} allowClear>
                {Object.keys(typeIcons).map(t => <Option key={t} value={t}>{t}</Option>)}
              </Select>
            </Form.Item>
          )}
        </Form>
      </Card>

      {/* Models Table */}
      {activeTab === 'models' && (
        <Card>
          {modelsLoading ? <Spin size="large" style={{ padding: 48 }} /> : (
            <Table
              columns={modelColumns}
              dataSource={modelsData?.data || []}
              pagination={{
                current: modelFilters.page || 1,
                pageSize: modelFilters.limit || 20,
                total: modelsData?.total || 0,
                showSizeChanger: true,
                showTotal: (total) => `Total ${total} models`,
                onChange: (page) => setModelFilters(prev => ({ ...prev, page })),
                onShowSizeChange: (_, size) => setModelFilters(prev => ({ ...prev, limit: size, page: 1 })),
              }}
              rowKey="id"
              bordered
              size="middle"
            />
          )}
        </Card>
      )}

      {/* Pipelines Table */}
      {activeTab === 'pipelines' && (
        <Card>
          {pipelinesLoading ? <Spin size="large" style={{ padding: 48 }} /> : (
            <Table
              columns={pipelineColumns}
              dataSource={pipelinesData?.data || []}
              pagination={{
                current: pipelineFilters.page || 1,
                pageSize: pipelineFilters.limit || 20,
                total: pipelinesData?.total || 0,
                showSizeChanger: true,
                showTotal: (total) => `Total ${total} pipelines`,
                onChange: (page) => setPipelineFilters(prev => ({ ...prev, page })),
                onShowSizeChange: (_, size) => setPipelineFilters(prev => ({ ...prev, limit: size, page: 1 })),
              }}
              rowKey="id"
              bordered
              size="middle"
            />
          )}
        </Card>
      )}

      {/* Datasets Table */}
      {activeTab === 'datasets' && (
        <Card>
          {datasetsLoading ? <Spin size="large" style={{ padding: 48 }} /> : (
            <Table
              columns={datasetColumns}
              dataSource={datasetsData?.data || []}
              pagination={{
                current: datasetFilters.page || 1,
                pageSize: datasetFilters.limit || 20,
                total: datasetsData?.total || 0,
                showSizeChanger: true,
                showTotal: (total) => `Total ${total} datasets`,
                onChange: (page) => setDatasetFilters(prev => ({ ...prev, page })),
                onShowSizeChange: (_, size) => setDatasetFilters(prev => ({ ...prev, limit: size, page: 1 })),
              }}
              rowKey="id"
              bordered
              size="middle"
            />
          )}
        </Card>
      )}

      {/* Experiments Table */}
      {activeTab === 'experiments' && (
        <Card>
          {experimentsLoading ? <Spin size="large" style={{ padding: 48 }} /> : (
            <Table
              columns={experimentColumns}
              dataSource={experimentsData?.data || []}
              pagination={{
                current: experimentFilters.page || 1,
                pageSize: experimentFilters.limit || 20,
                total: experimentsData?.total || 0,
                showSizeChanger: true,
                showTotal: (total) => `Total ${total} experiments`,
                onChange: (page) => setExperimentFilters(prev => ({ ...prev, page })),
                onShowSizeChange: (_, size) => setExperimentFilters(prev => ({ ...prev, limit: size, page: 1 })),
              }}
              rowKey="id"
              bordered
              size="middle"
            />
          )}
        </Card>
      )}

      {/* Feature Store Tab */}
      {activeTab === 'feature-store' && (
        <Card>
          <div style={{ padding: 24 }}>
            <Title level={3} style={{ marginBottom: 16 }}>Feature Store</Title>
            <Text type="secondary" style={{ marginBottom: 24, display: 'block' }}>Centralized feature storage for ML pipelines</Text>
            <Row gutter={16}>
              <Col span={8}>
                <Card title="Feature Groups" style={{ textAlign: 'center', padding: 24 }}>
                  <CalculatorOutlined style={{ fontSize: 48, color: '#1890ff', marginBottom: 16 }} />
                  <Text type="secondary" style={{ display: 'block', marginBottom: 16 }}>Organize features into logical groups</Text>
                  <Button type="primary" icon={<PlusOutlined />}>Create Feature Group</Button>
                </Card>
              </Col>
              <Col span={8}>
                <Card title="Feature Definitions" style={{ textAlign: 'center', padding: 24 }}>
                  <FileTextOutlined style={{ fontSize: 48, color: '#1890ff', marginBottom: 16 }} />
                  <Text type="secondary" style={{ display: 'block', marginBottom: 16 }}>Define feature schemas and metadata</Text>
                  <Button type="primary" icon={<PlusOutlined />}>Define Feature</Button>
                </Card>
              </Col>
              <Col span={8}>
                <Card title="Feature Vectors" style={{ textAlign: 'center', padding: 24 }}>
                  <CalculatorOutlined style={{ fontSize: 48, color: '#1890ff', marginBottom: 16 }} />
                  <Text type="secondary" style={{ display: 'block', marginBottom: 16 }}>Retrieve feature vectors for training/inference</Text>
                  <Button type="primary" icon={<PlusOutlined />}>Get Features</Button>
                </Card>
              </Col>
            </Row>
            <Divider style={{ margin: '24 0' }} />
            <Empty description="Feature store is empty. Create your first feature group!" image={Empty.PRESENTED_IMAGE_SIMPLE} />
          </div>
        </Card>
      )}

      {/* Model Registry Tab */}
      {activeTab === 'model-registry' && (
        <Card>
          <div style={{ padding: 24 }}>
            <Title level={3} style={{ marginBottom: 16 }}>Model Registry</Title>
            <Text type="secondary" style={{ marginBottom: 24, display: 'block' }}>Versioned model storage with lineage tracking</Text>
            <Row gutter={16} style={{ marginBottom: 24 }}>
              <Col span={6}><Card><Statistic title="Registered Models" value="42" prefix={<SafetyCertificateOutlined />} /></Card></Col>
              <Col span={6}><Card><Statistic title="Total Versions" value="156" prefix={<TagOutlined />} /></Card></Col>
              <Col span={6}><Card><Statistic title="Production Models" value="12" prefix={<RocketOutlined style={{ color: '#52c41a' }} />} /></Card></Col>
              <Col span={6}><Card><Statistic title="Staging Models" value="8" prefix={<ClockCircleOutlined />} /></Card></Col>
            </Row>
            <Divider style={{ margin: '24 0' }} />
            <Empty description="Model registry is empty. Deploy your first model!" image={Empty.PRESENTED_IMAGE_SIMPLE} />
          </div>
        </Card>
      )}

      {/* Monitoring Tab */}
      {activeTab === 'monitoring' && (
        <Card>
          <div style={{ padding: 24 }}>
            <Title level={3} style={{ marginBottom: 16 }}>Model Monitoring</Title>
            <Text type="secondary" style={{ marginBottom: 24, display: 'block' }}>Track model performance, drift, and health in production</Text>
            <Row gutter={16} style={{ marginBottom: 24 }}>
              <Col span={6}><Card><Statistic title="Models Monitored" value="12" prefix={<SignalOutlined />} /></Card></Col>
              <Col span={6}><Card><Statistic title="Drift Alerts" value="3" prefix={<ExclamationCircleOutlined style={{ color: '#faad14' }} />} /></Card></Col>
              <Col span={6}><Card><Statistic title="Performance Degradation" value="1" prefix={<ExclamationCircleOutlined style={{ color: '#ff4d4f' }} />} /></Card></Col>
              <Col span={6}><Card><Statistic title="Data Quality Issues" value="0" prefix={<CheckCircleOutlined style={{ color: '#52c41a' }} />} /></Card></Col>
            </Row>
            <Divider style={{ margin: '24 0' }} />
            <Row gutter={16}>
              <Col span={12}><Card title="Model Performance Drift" style={{ height: 300 }}><div style={{ height: 250, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#999' }}>Chart - Performance Over Time</div></Card></Col>
              <Col span={12}><Card title="Feature Drift Detection" style={{ height: 300 }}><div style={{ height: 250, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#999' }}>Chart - Feature Distribution Drift</div></Card></Col>
            </Row>
            <Divider style={{ margin: '24 0' }} />
            <Row gutter={16}>
              <Col span={12}><Card title="Active Alerts"><Table dataSource={[{ model: 'fraud-detection-v3', alert: 'Performance drift detected', severity: 'high', time: '2 hours ago' }, { model: 'demand-forecasting-v2', alert: 'Feature drift: seasonality', severity: 'medium', time: '5 hours ago' }]} columns={[{ title: 'Model', dataIndex: 'model', key: 'model' }, { title: 'Alert', dataIndex: 'alert', key: 'alert' }, { title: 'Severity', dataIndex: 'severity', key: 'severity', render: (s: string) => <Tag color={s === 'high' ? 'red' : s === 'medium' ? 'orange' : 'green'}>{s}</Tag> }, { title: 'Time', dataIndex: 'time', key: 'time' }]} size="small" pagination={false} /></Card></Col>
              <Col span={12}><Card title="Data Quality Metrics"><Table dataSource={[{ feature: 'customer_age', missing: '0.2%', outliers: '1.1%', drift: '0.05' }, { feature: 'purchase_amount', missing: '0%', outliers: '2.3%', drift: '0.12' }]} columns={[{ title: 'Feature', dataIndex: 'feature', key: 'feature' }, { title: 'Missing %', dataIndex: 'missing', key: 'missing' }, { title: 'Outliers %', dataIndex: 'outliers', key: 'outliers' }, { title: 'Drift Score', dataIndex: 'drift', key: 'drift' }]} size="small" pagination={false} /></Card></Col>
            </Row>
          </div>
        </Card>
      )}

      {/* Create/Edit Modal */}
      <Modal
        title={editingItem ? `Edit ${activeTab === 'models' ? 'Model' : activeTab === 'pipelines' ? 'Pipeline' : activeTab === 'datasets' ? 'Dataset' : 'Experiment'}` : `Create ${activeTab === 'models' ? 'Model' : activeTab === 'pipelines' ? 'Pipeline' : activeTab === 'datasets' ? 'Dataset' : 'Experiment'}`}
        open={modalVisible}
        onCancel={() => { setModalVisible(false); setEditingItem(null); }}
        width={900}
        footer={[
          <Button key="back" onClick={() => { setModalVisible(false); setEditingItem(null); }}>Cancel</Button>,
          <Button key="submit" type="primary" loading={createMutation.isPending || updateMutation.isPending} onClick={() => form.validateFields().then(handleSubmit).catch(() => {})}>
            {editingItem ? 'Update' : 'Create'}
          </Button>,
        ]}
      >
        <Form form={form} layout="vertical" initialValues={editingItem || { status: 'draft', framework: activeTab === 'models' ? 'scikit_learn' : 'tensorflow', type: activeTab === 'models' ? 'classification' : 'training', algorithm: 'xgboost', is_active: true }}>
          <Tabs defaultActiveKey="basic">
            {activeTab === 'models' && (
              <>
                <TabPane tab="Basic Info" key="basic" style={{ padding: 16 }}>
                  <Row gutter={16}>
                    <Col span={12}><Form.Item name="name" label="Model Name" rules={[{ required: true }]}><Input placeholder="Model Name" /></Form.Item></Col>
                    <Col span={12}><Form.Item name="type" label="Type" rules={[{ required: true }]}><Select placeholder="Select Type"><Option value="classification">Classification</Option><Option value="regression">Regression</Option><Option value="clustering">Clustering</Option><Option value="anomaly_detection">Anomaly Detection</Option><Option value="forecasting">Forecasting</Option><Option value="recommendation">Recommendation</Option></Select></Form.Item></Col>
                    <Col span={12}><Form.Item name="algorithm" label="Algorithm" rules={[{ required: true }]}><Input placeholder="e.g., xgboost, random_forest, lstm" /></Form.Item></Col>
                    <Col span={12}><Form.Item name="framework" label="Framework" rules={[{ required: true }]}><Select placeholder="Select Framework"><Option value="tensorflow">TensorFlow</Option><Option value="pytorch">PyTorch</Option><Option value="scikit_learn">Scikit-Learn</Option><Option value="xgboost">XGBoost</Option><Option value="lightgbm">LightGBM</Option><Option value="keras">Keras</Option><Option value="onnx">ONNX</Option></Select></Form.Item></Col>
                    <Col span={12}><Form.Item name="target_column" label="Target Column" rules={[{ required: true }]}><Input placeholder="Target variable name" /></Form.Item></Col>
                    <Col span={12}><Form.Item name="version" label="Version" rules={[{ required: true }]}><Input placeholder="1.0.0" /></Form.Item></Col>
                    <Col span={12}><Form.Item name="status" label="Status"><Select placeholder="Select Status"><Option value="draft">Draft</Option><Option value="training">Training</Option><Option value="trained">Trained</Option></Select></Form.Item></Col>
                    <Col span={12}><Form.Item name="feature_count" label="Feature Count"><InputNumber min={1} placeholder="50" /></Form.Item></Col>
                    <Col span={12}><Form.Item name="training_data_size" label="Training Data Size"><InputNumber min={1} placeholder="10000" /></Form.Item></Col>
                    <Col span={24}><Form.Item name="description" label="Description"><TextArea rows={3} placeholder="Model description" /></Form.Item></Col>
                    <Col span={12}><Form.Item name="hyperparameters" label="Hyperparameters (JSON)"><TextArea rows={5} placeholder='{"n_estimators": 100, "max_depth": 6, "learning_rate": 0.1}' /></Form.Item></Col>
                    <Col span={12}><Form.Item name="tags" label="Tags"><Select mode="tags" placeholder="Add tags" style={{ width: '100%' }}><Option value="production">Production</Option><Option value="experimental">Experimental</Option></Select></Form.Item></Col>
                  </Row>
                </TabPane>
                <TabPane tab="Metrics" key="metrics" style={{ padding: 16 }}>
                  <Form.Item name="metrics" label="Metrics (JSON)"><TextArea rows={5} placeholder='{"accuracy": 0.92, "f1_score": 0.89, "precision": 0.91, "recall": 0.88}' /></Form.Item>
                </TabPane>
                <TabPane tab="Deployment" key="deploy" style={{ padding: 16 }}>
                  <Form.Item name="deployed_endpoint" label="Endpoint URL"><Input placeholder="https://api.example.com/models/model-name/predict" /></Form.Item>
                </TabPane>
              </>
            )}
            {activeTab === 'pipelines' && (
              <>
                <TabPane tab="Basic Info" key="basic" style={{ padding: 16 }}>
                  <Row gutter={16}>
                    <Col span={12}><Form.Item name="name" label="Pipeline Name" rules={[{ required: true }]}><Input placeholder="Pipeline Name" /></Form.Item></Col>
                    <Col span={12}><Form.Item name="model_id" label="Model ID"><Input placeholder="Associated Model ID (optional)" /></Form.Item></Col>
                    <Col span={12}><Form.Item name="status" label="Status"><Select placeholder="Select Status"><Option value="draft">Draft</Option><Option value="running">Running</Option></Select></Form.Item></Col>
                    <Col span={24}><Form.Item name="description" label="Description"><TextArea rows={3} placeholder="Pipeline description" /></Form.Item></Col>
                  </Row>
                </TabPane>
                <TabPane tab="Steps" key="steps" style={{ padding: 16 }}>
                  <Form.Item name="steps" label="Pipeline Steps (JSON)"><TextArea rows={8} placeholder='[{"id": "1", "name": "Data Ingestion", "type": "data_ingestion", "status": "pending", "config": {}}]' /></Form.Item>
                </TabPane>
                <TabPane tab="Schedule" key="schedule" style={{ padding: 16 }}>
                  <Form.Item name="schedule" label="Schedule (JSON)"><TextArea rows={3} placeholder='{"cron": "0 2 * * *", "enabled": true}' /></Form.Item>
                </TabPane>
              </>
            )}
            {activeTab === 'datasets' && (
              <>
                <TabPane tab="Basic Info" key="basic" style={{ padding: 16 }}>
                  <Row gutter={16}>
                    <Col span={12}><Form.Item name="name" label="Dataset Name" rules={[{ required: true }]}><Input placeholder="Dataset Name" /></Form.Item></Col>
                    <Col span={12}><Form.Item name="type" label="Type" rules={[{ required: true }]}><Select placeholder="Select Type"><Option value="training">Training</Option><Option value="validation">Validation</Option><Option value="test">Test</Option></Select></Form.Item></Col>
                    <Col span={12}><Form.Item name="source" label="Source" rules={[{ required: true }]}><Select placeholder="Select Source"><Option value="upload">Upload</Option><Option value="database">Database</Option><Option value="api">API</Option></Select></Form.Item></Col>
                    <Col span={12}><Form.Item name="format" label="Format" rules={[{ required: true }]}><Select placeholder="Select Format"><Option value="csv">CSV</Option><Option value="parquet">Parquet</Option><Option value="json">JSON</Option></Select></Form.Item></Col>
                    <Col span={12}><Form.Item name="size_mb" label="Size (MB)" rules={[{ required: true }]}><InputNumber min={0.1} placeholder="100" /></Form.Item></Col>
                    <Col span={12}><Form.Item name="row_count" label="Row Count" rules={[{ required: true }]}><InputNumber min={1} placeholder="10000" /></Form.Item></Col>
                    <Col span={12}><Form.Item name="column_count" label="Column Count" rules={[{ required: true }]}><InputNumber min={1} placeholder="50" /></Form.Item></Col>
                    <Col span={12}><Form.Item name="version" label="Version" rules={[{ required: true }]}><Input placeholder="1.0.0" /></Form.Item></Col>
                    <Col span={12}><Form.Item name="tags" label="Tags"><Select mode="tags" placeholder="Add tags" style={{ width: '100%' }}><Option value="clean">Clean</Option><Option value="raw">Raw</Option></Select></Form.Item></Col>
                    <Col span={24}><Form.Item name="description" label="Description"><TextArea rows={3} placeholder="Dataset description" /></Form.Item></Col>
                  </Row>
                </TabPane>
                <TabPane tab="Schema" key="schema" style={{ padding: 16 }}>
                  <Form.Item name="schema" label="Schema (JSON)"><TextArea rows={8} placeholder='[{"name": "feature1", "type": "float", "nullable": false}]' /></Form.Item>
                </TabPane>
                <TabPane tab="Stats" key="stats" style={{ padding: 16 }}>
                  <Form.Item name="stats" label="Stats (JSON)"><TextArea rows={4} placeholder='{"missing_values": 0, "duplicates": 0}' /></Form.Item>
                </TabPane>
              </>
            )}
            {activeTab === 'experiments' && (
              <>
                <TabPane tab="Basic Info" key="basic" style={{ padding: 16 }}>
                  <Row gutter={16}>
                    <Col span={12}><Form.Item name="name" label="Experiment Name" rules={[{ required: true }]}><Input placeholder="Experiment Name" /></Form.Item></Col>
                    <Col span={12}><Form.Item name="model_type" label="Model Type" rules={[{ required: true }]}><Input placeholder="e.g., classification, regression" /></Form.Item></Col>
                    <Col span={12}><Form.Item name="objective" label="Objective" rules={[{ required: true }]}><Select placeholder="Select Objective"><Option value="maximize_accuracy">Maximize Accuracy</Option><Option value="minimize_loss">Minimize Loss</Option></Select></Form.Item></Col>
                    <Col span={12}><Form.Item name="max_trials" label="Max Trials" rules={[{ required: true }]}><InputNumber min={1} max={1000} placeholder="50" /></Form.Item></Col>
                    <Col span={24}><Form.Item name="description" label="Description"><TextArea rows={3} placeholder="Experiment description" /></Form.Item></Col>
                  </Row>
                </TabPane>
                <TabPane tab="Search Space" key="search" style={{ padding: 16 }}>
                  <Form.Item name="search_space" label="Search Space (JSON)"><TextArea rows={6} placeholder='{"learning_rate": {"type": "float", "min": 0.001, "max": 0.1}, "n_estimators": {"type": "int", "min": 50, "max": 500}}' /></Form.Item>
                </TabPane>
              </>
            )}
          </Tabs>
        </Form>
      </Modal>
    </Content>
  );
}
