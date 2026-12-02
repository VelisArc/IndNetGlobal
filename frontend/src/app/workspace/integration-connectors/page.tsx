'use client';

import { useState, useEffect } from 'react';
import { Layout, Card, Table, Button, Tag, Input, Select, Tabs, Modal, Form, Space, Typography, Row, Col, Statistic, Badge, Alert, Divider, List, Avatar, Popover, Tooltip, Switch, TextArea, Spin, Empty, Dropdown, message } from 'antd';
import { PlusOutlined, EditOutlined, EyeOutlined, SearchOutlined, DownloadOutlined, ExclamationCircleOutlined, CheckCircleOutlined, ClockCircleOutlined, AlertOutlined, LinkOutlined, UnlinkOutlined, SyncOutlined, DatabaseOutlined, ApiOutlined, CloudOutlined, CodeOutlined, ReloadOutlined, DeleteOutlined, CopyOutlined, SettingOutlined, KeyOutlined, LockOutlined, UnlockOutlined, WifiOutlined, ServerOutlined, FileTextOutlined, LogOutOutlined, MailOutlined, PhoneOutlined, ContainerOutlined, BarcodeOutlined, QrcodeOutlined, SafetyCertificateOutlined, BankOutlined, ShoppingCartOutlined, UserOutlined, TeamOutlined, TruckOutlined, CreditCardOutlined, GlobalOutlined, MoreOutlined } from '@ant-design/icons';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/lib/api-client';
import { format, formatDistanceToNow } from 'date-fns';

const { Title, Text, Paragraph } = Typography;
const { TabPane } = Tabs;
const { Option } = Select;
const { Content } = Layout;

interface Connector {
  id: string;
  name: string;
  type: 'erp' | 'ecommerce' | 'marketplace' | 'logistics' | 'payment' | 'tax' | 'banking' | 'crm' | 'warehouse' | 'edi' | 'custom' | 'iot' | 'pos' | 'mqtt' | 'websocket' | 'rest' | 'graphql' | 'soap' | 'ftp' | 'sftp' | 'email' | 'sms' | 'webhook';
  provider: string;
  category: 'prebuilt' | 'custom' | 'template';
  status: 'draft' | 'configured' | 'testing' | 'active' | 'paused' | 'error' | 'deprecated';
  description?: string;
  icon?: string;
  config_schema: Record<string, any>;
  auth_schema: Record<string, any>;
  default_config: Record<string, any>;
  supported_operations: Array<{ name: string; method: string; endpoint: string; description: string }>;
  supported_events: Array<{ name: string; description: string; payload_schema: Record<string, any> }>;
  rate_limits: { requests_per_minute: number; requests_per_day: number };
  documentation_url?: string;
  version: string;
  is_official: boolean;
  is_active: boolean;
  install_count: number;
  rating: number;
  tags: string[];
  created_at: string;
  updated_at: string;
}

interface ConnectorInstance {
  id: string;
  connector_id: string;
  connector_name: string;
  connector_type: string;
  connector_provider: string;
  name: string;
  status: 'draft' | 'configured' | 'testing' | 'active' | 'paused' | 'error' | 'deprecated';
  config: Record<string, any>;
  credentials: Record<string, any>;
  field_mappings: Record<string, any>;
  sync_config: { enabled: boolean; interval_minutes: number; direction: 'inbound' | 'outbound' | 'bidirectional' };
  webhook_config: { url: string; secret: string; events: string[] };
  last_sync_at?: string;
  last_successful_sync_at?: string;
  consecutive_failures: number;
  last_error?: string;
  health_status: 'healthy' | 'degraded' | 'down';
  created_at: string;
  updated_at: string;
}

interface ConnectorFilters {
  status?: string;
  type?: string;
  category?: string;
  search?: string;
  page?: number;
  limit?: number;
}

interface InstanceFilters {
  status?: string;
  connector_id?: string;
  search?: string;
  page?: number;
  limit?: number;
}

interface ConnectorResponse {
  data: Connector[];
  total: number;
  page: number;
  limit: number;
}

interface InstanceResponse {
  data: ConnectorInstance[];
  total: number;
  page: number;
  limit: number;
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
  mqtt: <WifiOutlined />,
  websocket: <LinkOutlined />,
  rest: <ApiOutlined />,
  graphql: <CodeOutlined />,
  soap: <FileTextOutlined />,
  ftp: <CloudOutlined />,
  sftp: <LockOutlined />,
  email: <MailOutlined />,
  sms: <PhoneOutlined />,
  webhook: <GlobalOutlined />,
  custom: <SettingOutlined />,
};

const statusColors: Record<string, string> = {
  draft: 'default',
  configured: 'blue',
  testing: 'gold',
  active: 'green',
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

export default function IntegrationConnectorsPage() {
  const [activeTab, setActiveTab] = useState<'marketplace' | 'my-integrations' | 'builder'>('marketplace');
  const [connectorFilters, setConnectorFilters] = useState<ConnectorFilters>({ page: 1, limit: 20 });
  const [instanceFilters, setInstanceFilters] = useState<InstanceFilters>({ page: 1, limit: 20 });
  const [selectedConnector, setSelectedConnector] = useState<Connector | null>(null);
  const [selectedInstance, setSelectedInstance] = useState<ConnectorInstance | null>(null);
  const [modalVisible, setModalVisible] = useState(false);
  const [editingInstance, setEditingInstance] = useState<ConnectorInstance | null>(null);
  const [activeConnectorTab, setActiveConnectorTab] = useState('overview');
  const queryClient = useQueryClient();
  const [form] = Form.useForm();

  const parseJsonFields = (values: Record<string, any>) => {
    const normalized = { ...values };
    try {
      for (const field of ['config', 'credentials', 'field_mappings', 'sync_config', 'webhook_config']) {
        const value = normalized[field];
        if (typeof value === 'string' && value.trim()) normalized[field] = JSON.parse(value);
      }
    } catch {
      message.error('Configuration fields must contain valid JSON.');
      throw new Error('Invalid JSON configuration');
    }
    return normalized;
  };

  // Marketplace Connectors
  const { data: connectorsData, isLoading: connectorsLoading } = useQuery({
    queryKey: ['connectors', connectorFilters],
    queryFn: async () => {
      const params = new URLSearchParams();
      Object.entries(connectorFilters).forEach(([k, v]) => v && params.append(k, String(v)));
      const res = await apiClient.get(`/smart-integration-hub/connectors?${params}`);
      return res.data as ConnectorResponse;
    },
  });

  // My Instances
  const { data: instancesData, isLoading: instancesLoading } = useQuery({
    queryKey: ['connector-instances', instanceFilters],
    queryFn: async () => {
      const params = new URLSearchParams();
      Object.entries(instanceFilters).forEach(([k, v]) => v && params.append(k, String(v)));
      const res = await apiClient.get(`/smart-integration-hub/instances?${params}`);
      return res.data as InstanceResponse;
    },
  });

  const installMutation = useMutation({
    mutationFn: ({ connectorId, data }: { connectorId: string; data: Partial<ConnectorInstance> }) => 
      apiClient.post(`/smart-integration-hub/connectors/${connectorId}/install`, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['connector-instances'] });
      setModalVisible(false);
    },
  });

  const updateInstanceMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<ConnectorInstance> }) => 
      apiClient.put(`/smart-integration-hub/instances/${id}`, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['connector-instances'] });
      setModalVisible(false);
      setEditingInstance(null);
    },
  });

  const testConnectionMutation = useMutation({
    mutationFn: (instanceId: string) => apiClient.post(`/smart-integration-hub/instances/${instanceId}/test`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['connector-instances'] });
    },
  });

  const syncMutation = useMutation({
    mutationFn: (instanceId: string) => apiClient.post(`/smart-integration-hub/instances/${instanceId}/sync`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['connector-instances'] });
    },
  });

  const handleInstall = (connector: Connector) => {
    setSelectedConnector(connector);
    setModalVisible(true);
  };

  const handleEditInstance = (instance: ConnectorInstance) => {
    setEditingInstance(instance);
    setModalVisible(true);
  };

  const handleViewInstance = (instance: ConnectorInstance) => {
    setSelectedInstance(instance);
  };

  const handleSubmit = (values: any) => {
    if (editingInstance) {
      updateInstanceMutation.mutate({ id: editingInstance.id, data: parseJsonFields(values) });
    } else if (selectedConnector) {
      installMutation.mutate({ connectorId: selectedConnector.id, data: parseJsonFields(values) });
    }
  };

  const getConnectorStats = () => {
    if (!connectorsData?.data) return { total: 0, official: 0, prebuilt: 0, active: 0 };
    return connectorsData.data.reduce((acc, c) => {
      acc.total++;
      if (c.is_official) acc.official++;
      if (c.category === 'prebuilt') acc.prebuilt++;
      if (c.status === 'active') acc.active++;
      return acc;
    }, { total: 0, official: 0, prebuilt: 0, active: 0 });
  };

  const getInstanceStats = () => {
    if (!instancesData?.data) return { total: 0, active: 0, error: 0, healthy: 0 };
    return instancesData.data.reduce((acc, i) => {
      acc.total++;
      if (i.status === 'active') acc.active++;
      if (i.status === 'error') acc.error++;
      if (i.health_status === 'healthy') acc.healthy++;
      return acc;
    }, { total: 0, active: 0, error: 0, healthy: 0 });
  };

  const connectorStats = getConnectorStats();
  const instanceStats = getInstanceStats();

  const connectorColumns = [
    { title: 'Name', dataIndex: 'name', key: 'name', width: 200 },
    { title: 'Type', dataIndex: 'type', key: 'type', width: 120, render: (t: string) => <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>{typeIcons[t]} {t}</span> },
    { title: 'Provider', dataIndex: 'provider', key: 'provider', width: 150 },
    { title: 'Category', dataIndex: 'category', key: 'category', width: 100, render: (c: string) => <Tag color={categoryColors[c] || 'default'}>{c}</Tag> },
    { title: 'Status', dataIndex: 'status', key: 'status', width: 100, render: (s: string) => <Tag color={statusColors[s] || 'default'}>{s}</Tag> },
    { title: 'Version', dataIndex: 'version', key: 'version', width: 80 },
    { title: 'Official', dataIndex: 'is_official', key: 'is_official', width: 80, render: (v: boolean) => v ? <Badge text="Official" color="gold" /> : '-' },
    { title: 'Installs', dataIndex: 'install_count', key: 'install_count', width: 80, align: 'center' },
    { title: 'Rating', dataIndex: 'rating', key: 'rating', width: 80, render: (r: number) => <span>⭐ {r.toFixed(1)}</span>, align: 'center' },
    { title: 'Tags', dataIndex: 'tags', key: 'tags', width: 150, render: (tags: string[]) => <Space direction="vertical" size="small">{tags.map(t => <Tag key={t} color="blue">{t}</Tag>)}</Space> },
    { title: 'Actions', key: 'actions', width: 150, fixed: 'right', render: (_: any, record: Connector) => (
      <Space>
        <Button type="link" icon={<EyeOutlined />} onClick={() => handleInstall(record)}>View</Button>
        <Button type="link" icon={<DownloadOutlined />} onClick={() => handleInstall(record)}>Install</Button>
        <Button type="link" icon={<FileTextOutlined />} onClick={() => {
          if (record.documentation_url) window.open(record.documentation_url, '_blank');
          else handleInstall(record);
        }}>Docs</Button>
      </Space>
    )},
  ];

  const instanceColumns = [
    { title: 'Name', dataIndex: 'name', key: 'name', width: 180 },
    { title: 'Connector', dataIndex: 'connector_name', key: 'connector_name', width: 180, render: (n: string, r: ConnectorInstance) => `${n} (${r.connector_provider})` },
    { title: 'Type', dataIndex: 'connector_type', key: 'connector_type', width: 120, render: (t: string) => <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>{typeIcons[t]} {t}</span> },
    { title: 'Status', dataIndex: 'status', key: 'status', width: 110, render: (s: string) => <Tag color={statusColors[s] || 'default'}>{s}</Tag> },
    { title: 'Health', dataIndex: 'health_status', key: 'health_status', width: 100, render: (h: string) => (
      <Space>
        <Badge status={h === 'healthy' ? 'success' : h === 'degraded' ? 'warning' : 'error'} text={h} />
      </Space>
    )},
    { title: 'Last Sync', dataIndex: 'last_sync_at', key: 'last_sync_at', width: 140, render: (d: string) => d ? formatDistanceToNow(new Date(d), { addSuffix: true }) : 'Never' },
    { title: 'Failures', dataIndex: 'consecutive_failures', key: 'consecutive_failures', width: 80, render: (v: number) => v > 0 ? <Badge count={v} color="red" /> : '-' },
    { title: 'Schedule', dataIndex: 'sync_config', key: 'sync_config', width: 100, render: (c: any) => c?.enabled ? <Tag color="green">Auto</Tag> : <Tag color="default">Manual</Tag> },
    { title: 'Actions', key: 'actions', width: 200, fixed: 'right', render: (_: any, record: ConnectorInstance) => (
      <Space>
        <Button type="link" icon={<EyeOutlined />} onClick={() => handleViewInstance(record)}>View</Button>
        <Button type="link" icon={<SettingOutlined />} onClick={() => handleEditInstance(record)}>Config</Button>
        <Button type="link" icon={<SyncOutlined />} onClick={() => syncMutation.mutate(record.id)}>Sync</Button>
        <Button type="link" icon={<ReloadOutlined />} onClick={() => testConnectionMutation.mutate(record.id)}>Test</Button>
        <Dropdown menu={{ items: [
          { label: 'View Logs', key: 'logs', icon: <FileTextOutlined /> },
          { label: 'Field Mappings', key: 'mappings', icon: <LinkOutlined /> },
          { type: 'divider' },
          { label: 'Duplicate', key: 'duplicate', icon: <CopyOutlined /> },
          { label: 'Uninstall', key: 'uninstall', danger: true, icon: <DeleteOutlined /> },
        ]}}>
          <Button type="text" icon={<MoreOutlined />} />
        </Dropdown>
      </Space>
    )},
  ];

  return (
    <Content style={{ padding: 24, background: '#f0f2f5', minHeight: '100vh' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
        <div>
          <Title level={2}>Integration Connectors</Title>
          <Text type="secondary">Browse, install, and manage pre-built and custom connectors</Text>
        </div>
        {activeTab === 'marketplace' && (
          <Space>
            <Input.Search placeholder="Search connectors..." style={{ width: 300 }} enterButton />
            <Select style={{ width: 150 }} placeholder="Filter by Type">
              {Object.keys(typeIcons).map(t => <Option key={t} value={t}>{t}</Option>)}
            </Select>
            <Select style={{ width: 150 }} placeholder="Filter by Category">
              <Option value="prebuilt">Pre-built</Option>
              <Option value="custom">Custom</Option>
              <Option value="template">Template</Option>
            </Select>
          </Space>
        )}
        {activeTab === 'my-integrations' && (
          <Space>
            <Button type="primary" icon={<PlusOutlined />} onClick={() => setActiveTab('marketplace')}>Add Integration</Button>
            <Input.Search placeholder="Search instances..." style={{ width: 300 }} enterButton />
          </Space>
        )}
      </div>

      {/* Tabs */}
      <Tabs activeKey={activeTab} onChange={setActiveTab} style={{ marginBottom: 16 }}>
        <TabPane tab={`Marketplace (${connectorsData?.total || 0})`} key="marketplace" icon={<ShoppingCartOutlined />} />
        <TabPane tab={`My Integrations (${instancesData?.total || 0})`} key="my-integrations" icon={<LinkOutlined />} />
        <TabPane tab="Connector Builder" key="builder" icon={<CodeOutlined />} />
      </Tabs>

      {/* Stats */}
      {activeTab === 'marketplace' && (
        <Row gutter={16} style={{ marginBottom: 24 }}>
          <Col span={6}><Card><Statistic title="Total Connectors" value={connectorsData?.total || 0} prefix={<GlobalOutlined />} /></Card></Col>
          <Col span={6}><Card><Statistic title="Official" value={connectorStats.official} prefix={<SafetyCertificateOutlined />} /></Card></Col>
          <Col span={6}><Card><Statistic title="Pre-built" value={connectorStats.prebuilt} prefix={<DatabaseOutlined />} /></Card></Col>
          <Col span={6}><Card><Statistic title="Active" value={connectorStats.active} prefix={<CheckCircleOutlined />} /></Card></Col>
        </Row>
      )}

      {activeTab === 'my-integrations' && (
        <Row gutter={16} style={{ marginBottom: 24 }}>
          <Col span={6}><Card><Statistic title="Total Instances" value={instancesData?.total || 0} prefix={<LinkOutlined />} /></Card></Col>
          <Col span={6}><Card><Statistic title="Active" value={instanceStats.active} prefix={<CheckCircleOutlined style={{ color: '#52c41a' }} />} /></Card></Col>
          <Col span={6}><Card><Statistic title="Errors" value={instanceStats.error} prefix={<ExclamationCircleOutlined style={{ color: '#ff4d4f' }} />} /></Card></Col>
          <Col span={6}><Card><Statistic title="Healthy" value={instanceStats.healthy} prefix={<CheckCircleOutlined style={{ color: '#52c41a' }} />} /></Card></Col>
        </Row>
      )}

      {/* Marketplace Connectors Table */}
      {activeTab === 'marketplace' && (
        <>
          <Card style={{ marginBottom: 16 }}>
            <Form layout="inline" onValuesChange={setConnectorFilters} initialValues={connectorFilters}>
              <Form.Item name="search" label="Search">
                <Input placeholder="Search connectors..." style={{ width: 250 }} allowClear prefix={<SearchOutlined />} />
              </Form.Item>
              <Form.Item name="type" label="Type">
                <Select placeholder="All Types" style={{ width: 150 }} allowClear>
                  {Object.keys(typeIcons).map(t => <Option key={t} value={t}>{t}</Option>)}
                </Select>
              </Form.Item>
              <Form.Item name="category" label="Category">
                <Select placeholder="All Categories" style={{ width: 150 }} allowClear>
                  <Option value="prebuilt">Pre-built</Option>
                  <Option value="custom">Custom</Option>
                  <Option value="template">Template</Option>
                </Select>
              </Form.Item>
              <Form.Item name="status" label="Status">
                <Select placeholder="All Status" style={{ width: 150 }} allowClear>
                  {Object.keys(statusColors).map(s => <Option key={s} value={s}>{s}</Option>)}
                </Select>
              </Form.Item>
            </Form>
          </Card>

          <Card>
            {connectorsLoading ? <Spin size="large" style={{ padding: 48 }} /> : (
              <Table
                columns={connectorColumns}
                dataSource={connectorsData?.data || []}
                pagination={{
                  current: connectorFilters.page || 1,
                  pageSize: connectorFilters.limit || 20,
                  total: connectorsData?.total || 0,
                  showSizeChanger: true,
                  showTotal: (total) => `Total ${total} connectors`,
                  onChange: (page) => setConnectorFilters(prev => ({ ...prev, page })),
                  onShowSizeChange: (_, size) => setConnectorFilters(prev => ({ ...prev, limit: size, page: 1 })),
                }}
                rowKey="id"
                bordered
                size="middle"
              />
            )}
          </Card>
        </>
      )}

      {/* My Integrations Table */}
      {activeTab === 'my-integrations' && (
        <>
          <Card style={{ marginBottom: 16 }}>
            <Form layout="inline" onValuesChange={setInstanceFilters} initialValues={instanceFilters}>
              <Form.Item name="search" label="Search">
                <Input placeholder="Search instances..." style={{ width: 250 }} allowClear prefix={<SearchOutlined />} />
              </Form.Item>
              <Form.Item name="status" label="Status">
                <Select placeholder="All Status" style={{ width: 150 }} allowClear>
                  {Object.keys(statusColors).map(s => <Option key={s} value={s}>{s}</Option>)}
                </Select>
              </Form.Item>
              <Form.Item name="connector_id" label="Connector">
                <Select placeholder="All Connectors" style={{ width: 200 }} allowClear>
                  {connectorsData?.data?.map(c => <Option key={c.id} value={c.id}>{c.name}</Option>)}
                </Select>
              </Form.Item>
            </Form>
          </Card>

          <Card>
            {instancesLoading ? <Spin size="large" style={{ padding: 48 }} /> : (
              <Table
                columns={instanceColumns}
                dataSource={instancesData?.data || []}
                pagination={{
                  current: instanceFilters.page || 1,
                  pageSize: instanceFilters.limit || 20,
                  total: instancesData?.total || 0,
                  showSizeChanger: true,
                  showTotal: (total) => `Total ${total} instances`,
                  onChange: (page) => setInstanceFilters(prev => ({ ...prev, page })),
                  onShowSizeChange: (_, size) => setInstanceFilters(prev => ({ ...prev, limit: size, page: 1 })),
                }}
                rowKey="id"
                bordered
                size="middle"
              />
            )}
          </Card>
        </>
      )}

      {/* Connector Builder */}
      {activeTab === 'builder' && (
        <Card>
          <div style={{ padding: 24 }}>
            <Title level={3} style={{ marginBottom: 16 }}>Connector Builder</Title>
            <Text type="secondary" style={{ marginBottom: 24, display: 'block' }}>Build custom connectors using our visual builder or code editor</Text>
            <Row gutter={16}>
              <Col span={8}>
                <Card title="Visual Builder" style={{ textAlign: 'center', padding: 24 }}>
                  <LinkOutlined style={{ fontSize: 48, color: '#1890ff', marginBottom: 16 }} />
                  <Text type="secondary" style={{ display: 'block', marginBottom: 16 }}>Drag & drop interface to build connectors without code</Text>
                  <Button type="primary" icon={<PlusOutlined />}>Start Building</Button>
                </Card>
              </Col>
              <Col span={8}>
                <Card title="Code Editor" style={{ textAlign: 'center', padding: 24 }}>
                  <CodeOutlined style={{ fontSize: 48, color: '#1890ff', marginBottom: 16 }} />
                  <Text type="secondary" style={{ display: 'block', marginBottom: 16 }}>Full TypeScript/Node.js support for advanced connectors</Text>
                  <Button type="primary" icon={<PlusOutlined />}>Open Editor</Button>
                </Card>
              </Col>
              <Col span={8}>
                <Card title="Templates" style={{ textAlign: 'center', padding: 24 }}>
                  <FileTextOutlined style={{ fontSize: 48, color: '#1890ff', marginBottom: 16 }} />
                  <Text type="secondary" style={{ display: 'block', marginBottom: 16 }}>Start from pre-built templates for common patterns</Text>
                  <Button type="primary" icon={<PlusOutlined />}>Browse Templates</Button>
                </Card>
              </Col>
            </Row>
            <Divider style={{ margin: '24 0' }} />
            <Title level={4} style={{ marginBottom: 16 }}>Recent Projects</Title>
            <Empty description="No connector projects yet. Create your first connector!" image={Empty.PRESENTED_IMAGE_SIMPLE} />
          </div>
        </Card>
      )}

      {/* Install Modal */}
      <Modal
        title={`Install ${selectedConnector?.name}`}
        open={modalVisible && selectedConnector && !editingInstance}
        onCancel={() => { setModalVisible(false); setSelectedConnector(null); }}
        width={700}
        footer={[
          <Button key="back" onClick={() => { setModalVisible(false); setSelectedConnector(null); }}>Cancel</Button>,
          <Button key="submit" type="primary" loading={installMutation.isPending} onClick={() => form.validateFields().then(values => { installMutation.mutate({ connectorId: selectedConnector!.id, data: parseJsonFields(values) }); }).catch(() => {})}>
            Install
          </Button>,
        ]}
      >
        <Form form={form} layout="vertical" initialValues={{ status: 'draft', sync_config: { enabled: false, interval_minutes: 60, direction: 'bidirectional' } }}>
          <Form.Item name="name" label="Instance Name" rules={[{ required: true }]}><Input placeholder="My Integration Instance" /></Form.Item>
          <Form.Item name="config" label="Configuration (JSON)"><TextArea rows={5} placeholder='{"base_url": "https://api.example.com", "api_key": "***"}' /></Form.Item>
          <Form.Item name="credentials" label="Credentials (JSON) - Will be encrypted"><TextArea rows={3} placeholder='{"username": "user", "password": "***"}' /></Form.Item>
          <Form.Item name="field_mappings" label="Field Mappings (JSON)"><TextArea rows={3} placeholder='{"id": "id", "name": "title"}' /></Form.Item>
          <Form.Item name="sync_config" label="Sync Config (JSON)"><TextArea rows={3} placeholder='{"enabled": true, "interval_minutes": 60, "direction": "bidirectional"}' /></Form.Item>
        </Form>
      </Modal>

      {/* Edit Instance Modal */}
      <Modal
        title={`Configure ${editingInstance?.name}`}
        open={modalVisible && editingInstance}
        onCancel={() => { setModalVisible(false); setEditingInstance(null); }}
        width={900}
        footer={[
          <Button key="back" onClick={() => { setModalVisible(false); setEditingInstance(null); }}>Cancel</Button>,
          <Button key="submit" type="primary" loading={updateInstanceMutation.isPending} onClick={() => form.validateFields().then(values => { updateInstanceMutation.mutate({ id: editingInstance!.id, data: parseJsonFields(values) }); }).catch(() => {})}>
            Save
          </Button>,
        ]}
      >
        <Form form={form} layout="vertical" initialValues={editingInstance || {}}>
          <Tabs defaultActiveKey="connection">
            <TabPane tab="Connection" key="connection" style={{ padding: 16 }}>
              <Form.Item name="config" label="Config (JSON)"><TextArea rows={8} placeholder='{"base_url": "https://api.example.com", "api_version": "v1", "timeout": 30000}' /></Form.Item>
              <Form.Item name="credentials" label="Credentials (JSON) - Encrypted"><TextArea rows={4} placeholder='{"api_key": "***", "secret": "***"}' /></Form.Item>
            </TabPane>
            <TabPane tab="Field Mappings" key="mappings" style={{ padding: 16 }}>
              <Form.Item name="field_mappings" label="Field Mappings (JSON)"><TextArea rows={8} placeholder='{"source_id": "target_id", "source_name": "target_name"}' /></Form.Item>
            </TabPane>
            <TabPane tab="Sync Schedule" key="sync" style={{ padding: 16 }}>
              <Form.Item name="sync_config" label="Sync Config (JSON)"><TextArea rows={4} placeholder='{"enabled": true, "interval_minutes": 60, "direction": "bidirectional"}' /></Form.Item>
            </TabPane>
            <TabPane tab="Webhooks" key="webhooks" style={{ padding: 16 }}>
              <Form.Item name="webhook_config" label="Webhook Config (JSON)"><TextArea rows={4} placeholder='{"url": "https://webhook.site/xxx", "events": ["created", "updated"]}' /></Form.Item>
            </TabPane>
            <TabPane tab="Health" key="health" style={{ padding: 16 }}>
              <div style={{ padding: 16 }}>
                <Row gutter={16}>
                  <Col span={6}><Statistic title="Health" value={editingInstance?.health_status || 'unknown'} /></Col>
                  <Col span={6}><Statistic title="Last Sync" value={editingInstance?.last_sync_at ? formatDistanceToNow(new Date(editingInstance.last_sync_at), { addSuffix: true }) : 'Never'} /></Col>
                  <Col span={6}><Statistic title="Failures" value={editingInstance?.consecutive_failures || 0} /></Col>
                  <Col span={6}><Statistic title="Last Error" value={editingInstance?.last_error || 'None'} /></Col>
                </Row>
                <Divider style={{ margin: '16 0' }} />
                <Button type="primary" icon={<ReloadOutlined />} onClick={() => testConnectionMutation.mutate(editingInstance!.id)}>Test Connection</Button>
                <Button icon={<SyncOutlined />} style={{ marginLeft: 8 }} onClick={() => syncMutation.mutate(editingInstance!.id)}>Force Sync</Button>
              </div>
            </TabPane>
          </Tabs>
        </Form>
      </Modal>
    </Content>
  );
}
