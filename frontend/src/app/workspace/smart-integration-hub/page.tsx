'use client';

import { useState, useEffect } from 'react';
import {
  Card,
  Statistic,
  Table,
  Tag,
  Button,
  Input,
  Select,
  Modal,
  Form,
  TextArea,
  Switch,
  Alert,
  Divider,
  Typography,
  Row,
  Col,
  Space,
  Badge,
} from 'antd';
import {
  CloudOutlined,
  ServerOutlined,
  ShoppingCartOutlined,
  TruckOutlined,
  CreditCardOutlined,
  FileTextOutlined,
  BankOutlined,
  TeamOutlined,
  ContainerOutlined,
  BarcodeOutlined,
  WifiOutlined,
  QrcodeOutlined,
  LinkOutlined,
  SettingOutlined,
  SyncOutlined,
  ReloadOutlined,
  PlusOutlined,
  EditOutlined,
  DeleteOutlined,
  LoadingOutlined,
  RefreshOutlined,
  GlobalOutlined,
  ExclamationCircleOutlined,
  CheckCircleOutlined,
  EyeOutlined,
} from '@ant-design/icons';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/lib/api-client';
import { Tabs } from '@/components/ui/tabs';
import { TabPane } from 'antd';

const { Title, Text } = Typography;
const { Option } = Select;

interface Connector {
  id: string;
  name: string;
  type: string;
  provider: string;
  category: 'prebuilt' | 'custom' | 'template';
  description: string | null;
  icon: string | null;
  is_official: boolean;
  is_active: boolean;
  install_count: number;
  rating: number | null;
  tags: string[];
  created_at: string;
}

interface Instance {
  id: string;
  connector_id: string;
  connector_name: string;
  connector_type: string;
  connector_provider: string;
  name: string;
  status: 'draft' | 'configured' | 'testing' | 'active' | 'paused' | 'error' | 'deprecated';
  config: Record<string, any> | null;
  sync_config: { enabled: boolean; interval_minutes: number; direction: string };
  last_sync_at: string | null;
  last_successful_sync_at: string | null;
  consecutive_failures: number;
  last_error: string | null;
  health_status: 'healthy' | 'degraded' | 'down';
  created_at: string;
}

interface Sync {
  id: string;
  instance_id: string;
  status: 'pending' | 'running' | 'completed' | 'failed';
  records_processed: number;
  records_succeeded: number;
  records_failed: number;
  error_message: string | null;
  started_at: string;
  completed_at: string | null;
}

const typeIcons: Record<string, React.ReactNode> = {
  erp: <ServerOutlined />,
  ecommerce: <ShoppingCartOutlined />,
  marketplace: <GlobalOutlined />,
  logistics: <TruckOutlined />,
  payment: <CreditCardOutlined />,
  tax: <FileTextOutlined />,
  banking: <BankOutlined />,
  crm: <TeamOutlined />,
  warehouse: <ContainerOutlined />,
  edi: <BarcodeOutlined />,
  iot: <WifiOutlined />,
  pos: <QrcodeOutlined />,
  custom: <SettingOutlined />,
};

const statusColors: Record<string, string> = {
  active: 'green',
  draft: 'default',
  configured: 'blue',
  testing: 'gold',
  paused: 'orange',
  error: 'red',
  deprecated: 'volcano',
};

const healthColors: Record<string, string> = {
  healthy: 'green',
  degraded: 'gold',
  down: 'red',
};

const categoryColors: Record<string, string> = {
  prebuilt: 'blue',
  custom: 'purple',
  template: 'cyan',
};

export default function IntegrationHubPage() {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<'marketplace' | 'my-integrations'>('marketplace');

  // Install modal state
  const [installModalOpen, setInstallModalOpen] = useState(false);
  const [selectedConnector, setSelectedConnector] = useState<Connector | null>(null);
  const [] = Form.useForm();

  // Edit modal state
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editingInstance, setEditingInstance] = useState<Instance | null>(null);
  const [] = Form.useForm();

  const { data: connectors, isLoading: connectorsLoading } = useQuery<Connector[]>({
    queryKey: ['integration-connectors'],
    queryFn: async () => {
      const res = await apiClient.get('/smart-integration-hub/connectors');
      return res.data || [];
    },
    refetchInterval: 60000,
  });

  const [instances, setInstances] = useState<Instance[]>([]);
  const [instancesLoading, setInstancesLoading] = useState(false);

  const loadInstances = async () => {
    setInstancesLoading(true);
    try {
      const res = await apiClient.get('/smart-integration-hub/instances');
      setInstances(res.data || []);
    } finally {
      setInstancesLoading(false);
    }
  };

  useEffect(() => {
    loadInstances();
  }, []);

  const installConnectorMutation = useMutation({
    mutationFn: async ({ connectorId, data }: { connectorId: string; data: any }) => {
      const res = await apiClient.post(`/smart-integration-hub/connectors/${connectorId}/install`, data);
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['integration-connectors'] });
      loadInstances();
      setInstallModalOpen(false);
      setSelectedConnector(null);
      installForm.resetFields();
    },
  });

  const updateInstanceMutation = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: any }) => {
      const res = await apiClient.put(`/smart-integration-hub/instances/${id}`, data);
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['integration-connectors'] });
      loadInstances();
      setEditModalOpen(false);
      setEditingInstance(null);
      editForm.resetFields();
    },
  });

  const testConnection = async (id: string) => {
    await apiClient.post(`/smart-integration-hub/instances/${id}/test`);
    loadInstances();
  };

  const syncInstance = async (id: string) => {
    await apiClient.post(`/smart-integration-hub/instances/${id}/sync`);
    loadInstances();
  };

  const deleteInstance = async (id: string) => {
    await apiClient.delete(`/smart-integration-hub/instances/${id}`);
    loadInstances();
  };

  const handleInstall = () => {
    installForm.validateFields().then((values) => {
      installConnectorMutation.mutate({
        connectorId: selectedConnector!.id,
        data: {
          name: values.name,
          config: values.config ? JSON.parse(values.config) : {},
          credentials: values.credentials ? JSON.parse(values.credentials) : {},
          field_mappings: values.field_mappings ? JSON.parse(values.field_mappings) : {},
          sync_config: values.sync_config ? JSON.parse(values.sync_config) : { enabled: false, interval_minutes: 60, direction: 'bidirectional' },
          webhook_config: values.webhook_config ? JSON.parse(values.webhook_config) : { url: '', secret: '', events: [] },
        },
      });
    });
  };

  const handleEditSubmit = () => {
    editForm.validateFields().then((values) => {
      updateInstanceMutation.mutate({
        id: editingInstance!.id,
        data: {
          name: values.name,
          config: values.config ? JSON.parse(values.config) : {},
          credentials: values.credentials ? JSON.parse(values.credentials) : {},
          sync_config: values.sync_config ? JSON.parse(values.sync_config) : { enabled: false, interval_minutes: 60, direction: 'bidirectional' },
        },
      });
    });
  };

  const connectorColumns = [
    { title: 'Name', dataIndex: 'name', key: 'name', width: 200 },
    { title: 'Type', dataIndex: 'type', key: 'type', width: 120, render: (t: string) => <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>{typeIcons[t]} {t}</span> },
    { title: 'Provider', dataIndex: 'provider', key: 'provider', width: 150 },
    { title: 'Category', dataIndex: 'category', key: 'category', width: 100, render: (c: string) => <Tag color={categoryColors[c] || 'default'}>{c}</Tag> },
    { title: 'Status', dataIndex: 'is_active', key: 'is_active', width: 100, render: (v: boolean) => <Tag color={v ? 'green' : 'default'}>{v ? 'Active' : 'Inactive'}</Tag> },
    { title: 'Official', dataIndex: 'is_official', key: 'is_official', width: 90, render: (v: boolean) => <Badge text={v ? 'Official' : 'Community'} color={v ? 'gold' : 'default'} /> },
    { title: 'Installs', dataIndex: 'install_count', key: 'install_count', width: 80, align: 'center' },
    { title: 'Rating', dataIndex: 'rating', key: 'rating', width: 80, render: (r: number | null) => r ? <span>⭐ {r.toFixed(1)}</span> : '-', align: 'center' },
    {
      title: 'Actions',
      key: 'actions',
      width: 140,
      fixed: 'right',
      render: (_, record: Connector) => (
        <Button type="link" icon={<PlusOutlined />} onClick={() => { setSelectedConnector(record); setInstallModalOpen(true); }}>Install</Button>
      ),
    },
  ];

  const instanceColumns = [
    { title: 'Name', dataIndex: 'name', key: 'name', width: 180 },
    { title: 'Connector', dataIndex: 'connector_name', key: 'connector_name', width: 180, render: (n: string, r: Instance) => `${n} (${r.connector_provider})` },
    { title: 'Type', dataIndex: 'connector_type', key: 'connector_type', width: 120, render: (t: string) => <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>{typeIcons[t]} {t}</span> },
    { title: 'Status', dataIndex: 'status', key: 'status', width: 110, render: (s: string) => <Tag color={statusColors[s] || 'default'}>{s}</Tag> },
    { title: 'Health', dataIndex: 'health_status', key: 'health_status', width: 100, render: (h: string) => <Badge status={h === 'healthy' ? 'success' : h === 'degraded' ? 'warning' : 'error'} text={h} /> },
    { title: 'Last Sync', dataIndex: 'last_sync_at', key: 'last_sync_at', width: 140, render: (d: string | null) => d ? new Date(d).toLocaleString() : 'Never' },
    { title: 'Failures', dataIndex: 'consecutive_failures', key: 'consecutive_failures', width: 80, render: (v: number) => v > 0 ? <Badge count={v} color="red" /> : '-' },
    {
      title: 'Actions',
      key: 'actions',
      width: 220,
      fixed: 'right',
      render: (_, record: Instance) => (
        <Space>
          <Button type="link" icon={<EyeOutlined />} size="small" onClick={() => { editForm.setFieldsValue({ ...record }); setEditingInstance(record); setEditModalOpen(true); }}>View</Button>
          <Button type="link" icon={<SyncOutlined />} size="small" onClick={() => syncInstance(record.id)}>Sync</Button>
          <Button type="link" icon={<ReloadOutlined />} size="small" onClick={() => testConnection(record.id)}>Test</Button>
          <Button type="link" icon={<SettingOutlined />} size="small" onClick={() => { editForm.setFieldsValue({ ...record }); setEditingInstance(record); setEditModalOpen(true); }}>Config</Button>
          <Button type="link" icon={<DeleteOutlined />} size="small" danger onClick={() => deleteInstance(record.id)}>Uninstall</Button>
        </Space>
      ),
    },
  ];

  if (connectorsLoading) {
    return <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: 400 }}><LoadingOutlined style={{ fontSize: 48 }} spin /></div>;
  }

  const connectorStats = {
    total: connectors.length,
    official: connectors.filter((c) => c.is_official).length,
    prebuilt: connectors.filter((c) => c.category === 'prebuilt').length,
    active: connectors.filter((c) => c.is_active).length,
  };

  const instanceStats = {
    total: instances.length,
    active: instances.filter((i) => i.status === 'active').length,
    error: instances.filter((i) => i.status === 'error').length,
    healthy: instances.filter((i) => i.health_status === 'healthy').length,
  };

  return (
    <div style={{ padding: 24, background: '#f0f2f5', minHeight: '100vh' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
        <div>
          <Title level={2}>Smart Integration Hub</Title>
          <Text type="secondary">Pre-built connectors and instance management for ERP, ecommerce, payment and marketplace platforms</Text>
        </div>
        <Button type="primary" icon={<RefreshOutlined />} onClick={() => { queryClient.invalidateQueries({ queryKey: ['integration-connectors'] }); loadInstances(); }}>Refresh</Button>
      </div>

      <Row gutter={16} style={{ marginBottom: 24 }}>
        <Col span={6}><Card><Statistic title="Connectors" value={connectorStats.total} prefix={<CloudOutlined />} /></Card></Col>
        <Col span={6}><Card><Statistic title="Official" value={connectorStats.official} prefix={<FileTextOutlined />} /></Card></Col>
        <Col span={6}><Card><Statistic title="Pre-built" value={connectorStats.prebuilt} prefix={<ServerOutlined />} /></Card></Col>
        <Col span={6}><Card><Statistic title="Active" value={connectorStats.active} prefix={<CheckCircleOutlined />} /></Card></Col>
      </Row>

      <Tabs activeKey={activeTab} onChange={setActiveTab} style={{ marginBottom: 24 }}>
        <TabPane tab={`Marketplace (${connectorStats.total})`} key="marketplace" icon={<ShoppingCartOutlined />} />
        <TabPane tab={`My Integrations (${instanceStats.total})`} key="my-integrations" icon={<LinkOutlined />} />
      </Tabs>

      {/* Marketplace Tab */}
      {activeTab === 'marketplace' && (
        <Card title="Connector Marketplace" style={{ padding: 16 }}>
          <Row gutter={16} style={{ marginBottom: 16 }}>
            <Col span={12}><Input.Search placeholder="Search connectors..." style={{ width: 300 }} enterButton /></Col>
            <Col span={12}><Select placeholder="Filter by Type" style={{ width: 200 }}>{Object.keys(typeIcons).map((t) => <Option key={t} value={t}>{t}</Option>)}</Select></Col>
          </Row>
          <Table
            columns={connectorColumns}
            dataSource={connectors}
            rowKey="id"
            size="middle"
            loading={connectorsLoading}
            scroll={{ x: 1100 }}
          />
        </Card>
      )}

      {/* My Integrations Tab */}
      {activeTab === 'my-integrations' && (
        <Card title="My Integration Instances" style={{ padding: 16 }}>
          <Row gutter={16} style={{ marginBottom: 16 }}>
            <Col span={12}><Button type="primary" icon={<PlusOutlined />} onClick={() => setActiveTab('marketplace')}>Add Integration</Button></Col>
            <Col span={12}><Input.Search placeholder="Search instances..." style={{ width: 300 }} enterButton /></Col>
          </Row>
          <Row gutter={16} style={{ marginBottom: 24 }}>
            <Col span={6}><Card><Statistic title="Total Instances" value={instanceStats.total} prefix={<LinkOutlined />} /></Card></Col>
            <Col span={6}><Card><Statistic title="Active" value={instanceStats.active} prefix={<CheckCircleOutlined style={{ color: '#52c41a' }} />} /></Card></Col>
            <Col span={6}><Card><Statistic title="Errors" value={instanceStats.error} prefix={<ExclamationCircleOutlined style={{ color: '#ff4d4f' }} />} /></Card></Col>
            <Col span={6}><Card><Statistic title="Healthy" value={instanceStats.healthy} prefix={<CheckCircleOutlined style={{ color: '#52c41a' }} />} /></Card></Col>
          </Row>
          <Table
            columns={instanceColumns}
            dataSource={instances}
            rowKey="id"
            size="middle"
            loading={instancesLoading}
            scroll={{ x: 1200 }}
          />
        </Card>
      )}

      {/* Install Modal */}
      <Modal
        title={`Install ${selectedConnector?.name}`}
        open={installModalOpen}
        onCancel={() => { setInstallModalOpen(false); setSelectedConnector(null); }}
        width={700}
        footer={[
          <Button key="back" onClick={() => { setInstallModalOpen(false); setSelectedConnector(null); }}>Cancel</Button>,
          <Button key="submit" type="primary" loading={installConnectorMutation.isPending} onClick={handleInstall}>Install</Button>,
        ]}
      >
        <Form form={installForm} layout="vertical" initialValues={{ status: 'draft', sync_config: JSON.stringify({ enabled: false, interval_minutes: 60, direction: 'bidirectional' }) }}>
          <Form.Item name="name" label="Instance Name" rules={[{ required: true }]}><Input placeholder="My Integration Instance" /></Form.Item>
          <Form.Item name="config" label="Configuration (JSON)"><TextArea rows={4} placeholder='{"base_url": "https://api.example.com", "api_key": "***"}' /></Form.Item>
          <Form.Item name="credentials" label="Credentials (JSON) - Encrypted"><TextArea rows={3} placeholder='{"api_key": "***", "secret": "***"}' /></Form.Item>
          <Form.Item name="field_mappings" label="Field Mappings (JSON)"><TextArea rows={3} placeholder='{"source_id": "target_id", "source_name": "target_name"}' /></Form.Item>
          <Form.Item name="sync_config" label="Sync Config (JSON)"><TextArea rows={3} placeholder='{"enabled": true, "interval_minutes": 60, "direction": "bidirectional"}' /></Form.Item>
          <Form.Item name="webhook_config" label="Webhook Config (JSON)"><TextArea rows={3} placeholder='{"url": "https://webhook.site/xxx", "events": ["created", "updated"]}' /></Form.Item>
        </Form>
      </Modal>

      {/* Edit Modal */}
      <Modal
        title={`Configure ${editingInstance?.name}`}
        open={editModalOpen}
        onCancel={() => { setEditModalOpen(false); setEditingInstance(null); }}
        width={800}
        footer={[
          <Button key="back" onClick={() => { setEditModalOpen(false); setEditingInstance(null); }}>Cancel</Button>,
          <Button key="submit" type="primary" loading={updateInstanceMutation.isPending} onClick={handleEditSubmit}>Save</Button>,
        ]}
      >
        <Form form={editForm} layout="vertical">
          <Form.Item name="name" label="Instance Name"><Input /></Form.Item>
          <Form.Item name="config" label="Config (JSON)"><TextArea rows={5} placeholder='{"base_url": "https://api.example.com", "api_version": "v1"}' /></Form.Item>
          <Form.Item name="credentials" label="Credentials (JSON) - Encrypted"><TextArea rows={4} placeholder='{"api_key": "***", "secret": "***"}' /></Form.Item>
          <Form.Item name="sync_config" label="Sync Config (JSON)"><TextArea rows={4} placeholder='{"enabled": true, "interval_minutes": 60, "direction": "bidirectional"}' /></Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
