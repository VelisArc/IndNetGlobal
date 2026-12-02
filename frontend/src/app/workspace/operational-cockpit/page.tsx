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
  InputNumber,
  TextArea,
  Switch,
  Alert,
  Divider,
  Typography,
  Row,
  Col,
  Space,
  Tabs,
} from 'antd';
import {
  DashboardOutlined,
  BarChartOutlined,
  BellOutlined,
  PlusOutlined,
  EditOutlined,
  DeleteOutlined,
  ClockCircleOutlined,
  CheckCircleOutlined,
  ExclamationCircleOutlined,
  LoadingOutlined,
  RefreshOutlined,
} from '@ant-design/icons';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/lib/api-client';

const { Title, Text } = Typography;
const { TabPane } = Tabs;
const { Option } = Select;

interface ModuleHealth {
  name: string;
  status: 'healthy' | 'degraded' | 'down' | 'unknown';
  response_time_ms: number | null;
  error_rate: number | null;
  last_check: string | null;
}

interface Kpi {
  metric_id: string;
  name: string;
  module: string;
  current_value: number | null;
  unit: string;
  target_value: number | null;
  status: 'on-track' | 'at-risk' | 'off-track' | 'unknown';
}

interface Alert {
  id: string;
  severity: 'info' | 'warning' | 'critical';
  title: string;
  status: 'open' | 'acknowledged' | 'resolved' | 'dismissed';
  triggered_at: string;
}

interface CockpitOverview {
  organization_id: string;
  generated_at: string;
  modules: ModuleHealth[];
  kpis: Kpi[];
  open_alerts: number;
  critical_alerts: number;
  recent_alerts: Alert[];
}

const statusColors: Record<string, string> = {
  healthy: 'green',
  degraded: 'warning',
  down: 'error',
  unknown: 'default',
};

const kpiStatusColors: Record<string, string> = {
  'on-track': 'green',
  'at-risk': 'warning',
  'off-track': 'error',
  unknown: 'default',
};

const severityColors: Record<string, string> = {
  info: 'blue',
  warning: 'orange',
  critical: 'red',
};

const kpiStatusBadge = (status: string) => (
  <Tag color={kpiStatusColors[status] || 'default'}>{status.replace('-', ' ')}</Tag>
);

export default function OperationalCockpitPage() {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<'overview' | 'metrics' | 'alerts' | 'health'>('overview');

  // Modal state
  const [metricModalOpen, setMetricModalOpen] = useState(false);
  const [alertRuleModalOpen, setAlertRuleModalOpen] = useState(false);
  const [metricForm] = Form.useForm();
  const [alertRuleForm] = Form.useForm();

  const { data: overview, isLoading: overviewLoading } = useQuery<CockpitOverview>({
    queryKey: ['cockpit-overview'],
    queryFn: async () => {
      const res = await apiClient.get('/operational-cockpit/overview');
      return res.data as CockpitOverview;
    },
    refetchInterval: 30000,
  });

  // Metrics state
  const [metrics, setMetrics] = useState<any[]>([]);
  const [metricsLoading, setMetricsLoading] = useState(false);

  const loadMetrics = async () => {
    setMetricsLoading(true);
    try {
      const res = await apiClient.get('/operational-cockpit/metrics');
      setMetrics(res.data || []);
    } finally {
      setMetricsLoading(false);
    }
  };

  useEffect(() => {
    loadMetrics();
  }, []);

  const createMetricMutation = useMutation({
    mutationFn: async (data: any) => {
      const res = await apiClient.post('/operational-cockpit/metrics', data);
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['cockpit-overview'] });
      loadMetrics();
      setMetricModalOpen(false);
      metricForm.resetFields();
    },
  });

  const handleMetricSubmit = () => {
    metricForm.validateFields().then((values) => {
      createMetricMutation.mutate(values);
    });
  };

  // Alert rules state
  const [alertRules, setAlertRules] = useState<any[]>([]);
  const [alertRulesLoading, setAlertRulesLoading] = useState(false);

  const loadAlertRules = async () => {
    setAlertRulesLoading(true);
    try {
      const res = await apiClient.get('/operational-cockpit/alert-rules');
      setAlertRules(res.data || []);
    } finally {
      setAlertRulesLoading(false);
    }
  };

  useEffect(() => {
    loadAlertRules();
  }, []);

  const createAlertRuleMutation = useMutation({
    mutationFn: async (data: any) => {
      const res = await apiClient.post('/operational-cockpit/alert-rules', data);
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['cockpit-overview'] });
      loadAlertRules();
      setAlertRuleModalOpen(false);
      alertRuleForm.resetFields();
    },
  });

  const handleAlertRuleSubmit = () => {
    alertRuleForm.validateFields().then((values) => {
      createAlertRuleMutation.mutate(values);
    });
  };

  // Widgets state
  const [widgets, setWidgets] = useState<any[]>([]);
  const [widgetsLoading, setWidgetsLoading] = useState(false);

  const loadWidgets = async () => {
    setWidgetsLoading(true);
    try {
      const res = await apiClient.get('/operational-cockpit/widgets');
      setWidgets(res.data || []);
    } finally {
      setWidgetsLoading(false);
    }
  };

  useEffect(() => {
    loadWidgets();
  }, []);

  const acknowledgeAlert = async (id: string) => {
    await apiClient.post(`/operational-cockpit/alerts/${id}/acknowledge`);
    queryClient.invalidateQueries({ queryKey: ['cockpit-overview'] });
  };

  const resolveAlert = async (id: string) => {
    await apiClient.post(`/operational-cockpit/alerts/${id}/resolve`);
    queryClient.invalidateQueries({ queryKey: ['cockpit-overview'] });
  };

  const metricColumns = [
    { title: 'Name', dataIndex: 'name', key: 'name', width: 220 },
    { title: 'Module', dataIndex: 'module', key: 'module', width: 150 },
    { title: 'Type', dataIndex: 'metric_type', key: 'metric_type', width: 100 },
    { title: 'Unit', dataIndex: 'unit', key: 'unit', width: 80 },
    { title: 'Target', dataIndex: 'target_value', key: 'target_value', width: 100 },
    { title: 'Status', dataIndex: 'is_active', key: 'is_active', width: 90, render: (v: boolean) => <Tag color={v ? 'green' : 'default'}>{v ? 'Active' : 'Inactive'}</Tag> },
    {
      title: 'Actions',
      key: 'actions',
      width: 140,
      fixed: 'right',
      render: (_: any, record: any) => (
        <Space>
          <Button type="link" icon={<EditOutlined />} size="small" onClick={() => createMetricMutation.mutate({ ...record })}>Edit</Button>
          <Button type="link" icon={<DeleteOutlined />} size="small" danger onClick={() => {}}>Delete</Button>
        </Space>
      ),
    },
  ];

  const alertRuleColumns = [
    { title: 'Name', dataIndex: 'name', key: 'name', width: 220 },
    { title: 'Condition', dataIndex: 'condition', key: 'condition', width: 100 },
    { title: 'Threshold', dataIndex: 'threshold_value', key: 'threshold_value', width: 120 },
    { title: 'Severity', dataIndex: 'severity', key: 'severity', width: 100, render: (s: string) => <Tag color={severityColors[s] || 'default'}>{s}</Tag> },
    { title: 'Status', dataIndex: 'is_active', key: 'is_active', width: 90, render: (v: boolean) => <Tag color={v ? 'green' : 'default'}>{v ? 'Active' : 'Inactive'}</Tag> },
    {
      title: 'Actions',
      key: 'actions',
      width: 140,
      fixed: 'right',
      render: (_: any, record: any) => (
        <Space>
          <Button type="link" icon={<EditOutlined />} size="small" onClick={() => createAlertRuleMutation.mutate({ ...record })}>Edit</Button>
          <Button type="link" icon={<DeleteOutlined />} size="small" danger onClick={() => {}}>Delete</Button>
        </Space>
      ),
    },
  ];

  if (overviewLoading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: 400 }}>
        <LoadingOutlined style={{ fontSize: 48 }} spin />
      </div>
    );
  }

  return (
    <div style={{ padding: 24, background: '#f0f2f5', minHeight: '100vh' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
        <div>
          <Title level={2}>Operational Cockpit</Title>
          <Text type="secondary">Cross-module command center — real-time KPIs, alerts, and module health</Text>
        </div>
        <Button type="primary" icon={<RefreshOutlined />} onClick={() => queryClient.invalidateQueries({ queryKey: ['cockpit-overview'] })}>Refresh</Button>
      </div>

      {overview ? (
        <>
          {/* KPI Strip */}
          <Row gutter={16} style={{ marginBottom: 24 }}>
            <Col span={8}>
              <Card>
                <Statistic title="Modules" value={overview.modules.length} prefix={<DashboardOutlined />} />
              </Card>
            </Col>
            <Col span={8}>
              <Card>
                <Statistic title="Open Alerts" value={overview.open_alerts} prefix={<BellOutlined />} />
              </Card>
            </Col>
            <Col span={8}>
              <Card>
                <Statistic title="Critical Alerts" value={overview.critical_alerts} prefix={<ExclamationCircleOutlined />} />
              </Card>
            </Col>
          </Row>

          <Tabs activeKey={activeTab} onChange={setActiveTab} style={{ marginBottom: 24 }}>
            <TabPane tab="Overview" key="overview" icon={<DashboardOutlined />} />
            <TabPane tab="Metrics" key="metrics" icon={<BarChartOutlined />} />
            <TabPane tab="Alerts" key="alerts" icon={<BellOutlined />} />
            <TabPane tab="Module Health" key="health" icon={<ClockCircleOutlined />} />
          </Tabs>

          {/* Overview Tab */}
          {activeTab === 'overview' && (
            <>
              <Row gutter={16} style={{ marginBottom: 24 }}>
                <Col span={16}>
                  <Card title="Key Performance Indicators" style={{ padding: 16 }}>
                    {overview.kpis.length === 0 ? (
                      <Alert message="No KPIs defined yet. Add metrics in the Metrics tab." type="info" showIcon />
                    ) : (
                      <Table
                        columns={[
                          { title: 'KPI', dataIndex: 'name', key: 'name', width: 200 },
                          { title: 'Module', dataIndex: 'module', key: 'module', width: 150 },
                          { title: 'Current Value', dataIndex: 'current_value', key: 'current_value', width: 140 },
                          { title: 'Unit', dataIndex: 'unit', key: 'unit', width: 80 },
                          { title: 'Target', dataIndex: 'target_value', key: 'target_value', width: 100 },
                          { title: 'Status', dataIndex: 'status', key: 'status', width: 120, render: (s: string) => kpiStatusBadge(s) },
                        ]}
                        dataSource={overview.kpis}
                        rowKey="metric_id"
                        size="middle"
                      />
                    )}
                  </Card>
                </Col>
                <Col span={8}>
                  <Card title="Recent Alerts" style={{ padding: 16 }}>
                    {overview.recent_alerts.length === 0 ? (
                      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: 48, color: '#afafaf' }}>
                        <CheckCircleOutlined style={{ fontSize: 48, marginBottom: 12 }} />
                        <Text type="secondary">No recent alerts</Text>
                      </div>
                    ) : (
                      <div style={{ maxHeight: 400, overflowY: 'auto' }}>
                        {overview.recent_alerts.map((a) => (
                          <div key={a.id} style={{ padding: '8 0', borderBottom: '1px solid #f0f0f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <div style={{ flex: 1, minWidth: 0 }}>
                              <Text strong style={{ marginRight: 8 }}>{a.title}</Text>
                              <Tag color={severityColors[a.severity] || 'default'}>{a.severity}</Tag>
                              <Text type="secondary" style={{ display: 'block', fontSize: 12, marginTop: 4 }}>{new Date(a.triggered_at).toLocaleString()}</Text>
                            </div>
                            <Space size="small">
                              {a.status === 'open' && (
                                <>
                                  <Button type="link" icon={<ClockCircleOutlined />} size="small" onClick={() => acknowledgeAlert(a.id)}>Acknowledge</Button>
                                  <Button type="link" icon={<CheckCircleOutlined />} size="small" onClick={() => resolveAlert(a.id)}>Resolve</Button>
                                </>
                              )}
                            </Space>
                          </div>
                        ))}
                      </div>
                    )}
                  </Card>
                </Col>
              </Row>

              <Row gutter={16}>
                <Col span={12}>
                  <Card title="Module Health" style={{ padding: 16 }}>
                    {overview.modules.length === 0 ? (
                      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: 48, color: '#afafaf' }}>
                        <DashboardOutlined style={{ fontSize: 48, marginBottom: 12 }} />
                        <Text type="secondary">No module health data</Text>
                      </div>
                    ) : (
                      <Table
                        columns={[
                          { title: 'Module', dataIndex: 'name', key: 'name', width: 200 },
                          { title: 'Status', dataIndex: 'status', key: 'status', width: 120, render: (s: string) => <Tag color={statusColors[s] || 'default'}>{s}</Tag> },
                          { title: 'Response (ms)', dataIndex: 'response_time_ms', key: 'response_time_ms', width: 120 },
                          { title: 'Error Rate', dataIndex: 'error_rate', key: 'error_rate', width: 100 },
                          { title: 'Last Check', dataIndex: 'last_check', key: 'last_check', width: 160, render: (d: string | null) => d ? new Date(d).toLocaleString() : '—' },
                        ]}
                        dataSource={overview.modules}
                        rowKey="name"
                        size="middle"
                      />
                    )}
                  </Card>
                </Col>
                <Col span={12}>
                  <Card title="Widgets" style={{ padding: 16 }}>
                    <Table
                      columns={[
                        { title: 'Title', dataIndex: 'title', key: 'title', width: 200 },
                        { title: 'Type', dataIndex: 'widget_type', key: 'widget_type', width: 120 },
                        { title: 'Dashboard', dataIndex: 'dashboard_name', key: 'dashboard_name', width: 150 },
                      ]}
                      dataSource={widgets}
                      rowKey="id"
                      size="middle"
                      loading={widgetsLoading}
                    />
                  </Card>
                </Col>
              </Row>
            </>
          )}

          {/* Metrics Tab */}
          {activeTab === 'metrics' && (
            <Card title="Metric Registry" style={{ padding: 16 }}>
              <Table
                columns={metricColumns}
                dataSource={metrics}
                rowKey="id"
                size="middle"
                loading={metricsLoading}
                scroll={{ x: 800 }}
              />
              <Divider style={{ margin: '24 0' }} />
              <Button type="primary" icon={<PlusOutlined />} onClick={() => setMetricModalOpen(true)}>Add Metric</Button>
            </Card>
          )}

          {/* Alerts Tab */}
          {activeTab === 'alerts' && (
            <Card title="Alert Rules" style={{ padding: 16 }}>
              <Table
                columns={alertRuleColumns}
                dataSource={alertRules}
                rowKey="id"
                size="middle"
                loading={alertRulesLoading}
                scroll={{ x: 800 }}
              />
              <Divider style={{ margin: '24 0' }} />
              <Button type="primary" icon={<PlusOutlined />} onClick={() => setAlertRuleModalOpen(true)}>Add Alert Rule</Button>
            </Card>
          )}

          {/* Health Tab */}
          {activeTab === 'health' && (
            <Card title="Module Health" style={{ padding: 16 }}>
              {overview.modules.length === 0 ? (
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: 48, color: '#afafaf' }}>
                  <DashboardOutlined style={{ fontSize: 48, marginBottom: 12 }} />
                  <Text type="secondary">No module health data</Text>
                </div>
              ) : (
                <Table
                  columns={[
                    { title: 'Module', dataIndex: 'name', key: 'name', width: 200 },
                    { title: 'Status', dataIndex: 'status', key: 'status', width: 120, render: (s: string) => <Tag color={statusColors[s] || 'default'}>{s}</Tag> },
                    { title: 'Response (ms)', dataIndex: 'response_time_ms', key: 'response_time_ms', width: 120 },
                    { title: 'Error Rate', dataIndex: 'error_rate', key: 'error_rate', width: 100 },
                    { title: 'Last Check', dataIndex: 'last_check', key: 'last_check', width: 160, render: (d: string | null) => d ? new Date(d).toLocaleString() : '—' },
                  ]}
                  dataSource={overview.modules}
                  rowKey="name"
                  size="middle"
                />
              )}
            </Card>
          )}
        </>
      ) : (
        <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: 400 }}>
          <LoadingOutlined style={{ fontSize: 48 }} spin />
        </div>
      )}

      {/* Add Metric Modal */}
      <Modal
        title="Add Metric"
        open={metricModalOpen}
        onCancel={() => setMetricModalOpen(false)}
        width={600}
        footer={[
          <Button key="back" onClick={() => setMetricModalOpen(false)}>Cancel</Button>,
          <Button key="submit" type="primary" loading={createMetricMutation.isPending} onClick={handleMetricSubmit}>Create</Button>,
        ]}
      >
        <Form form={metricForm} layout="vertical" initialValues={{ metric_type: 'gauge', aggregation: 'count', time_window: '24h', is_active: true }}>
          <Form.Item name="name" label="Metric Name" rules={[{ required: true }]}><Input placeholder="e.g. Order Fulfillment Rate" /></Form.Item>
          <Form.Item name="display_name" label="Display Name"><Input placeholder="e.g. Order Fulfillment Rate" /></Form.Item>
          <Form.Item name="description" label="Description"><TextArea rows={3} /></Form.Item>
          <Form.Item name="module" label="Module" rules={[{ required: true }]}><Input placeholder="e.g. inventory" /></Form.Item>
          <Form.Item name="metric_type" label="Metric Type"><Select defaultValue="gauge"><Option value="gauge">Gauge</Option><Option value="counter">Counter</Option><Option value="histogram">Histogram</Option><Option value="rate">Rate</Option></Select></Form.Item>
          <Form.Item name="unit" label="Unit"><Input placeholder="e.g. count, percent, ms" /></Form.Item>
          <Form.Item name="aggregation" label="Aggregation"><Select defaultValue="count"><Option value="count">Count</Option><Option value="sum">Sum</Option><Option value="avg">Average</Option><Option value="min">Min</Option><Option value="max">Max</Option><Option value="latest">Latest</Option></Select></Form.Item>
          <Form.Item name="time_window" label="Time Window"><Select defaultValue="24h"><Option value="1h">1 hour</Option><Option value="24h">24 hours</Option><Option value="7d">7 days</Option><Option value="30d">30 days</Option><Option value="90d">90 days</Option></Select></Form.Item>
          <Form.Item name="target_value" label="Target Value"><InputNumber /></Form.Item>
          <Form.Item name="warning_threshold" label="Warning Threshold"><InputNumber /></Form.Item>
          <Form.Item name="critical_threshold" label="Critical Threshold"><InputNumber /></Form.Item>
          <Form.Item name="is_active" label="Active"><Switch /></Form.Item>
        </Form>
      </Modal>

      {/* Add Alert Rule Modal */}
      <Modal
        title="Add Alert Rule"
        open={alertRuleModalOpen}
        onCancel={() => setAlertRuleModalOpen(false)}
        width={600}
        footer={[
          <Button key="back" onClick={() => setAlertRuleModalOpen(false)}>Cancel</Button>,
          <Button key="submit" type="primary" loading={createAlertRuleMutation.isPending} onClick={handleAlertRuleSubmit}>Create</Button>,
        ]}
      >
        <Form form={alertRuleForm} layout="vertical" initialValues={{ condition: 'gt', severity: 'warning', cooldown_minutes: 60, is_active: true }}>
          <Form.Item name="name" label="Rule Name" rules={[{ required: true }]}><Input placeholder="e.g. High order volume" /></Form.Item>
          <Form.Item name="description" label="Description"><TextArea rows={3} /></Form.Item>
          <Form.Item name="metric_id" label="Metric"><Input placeholder="Metric ID" /></Form.Item>
          <Form.Item name="condition" label="Condition"><Select defaultValue="gt"><Option value="gt">Greater than</Option><Option value="gte">Greater or equal</Option><Option value="lt">Less than</Option><Option value="lte">Less or equal</Option><Option value="eq">Equal</Option></Select></Form.Item>
          <Form.Item name="threshold_value" label="Threshold Value" rules={[{ required: true }]}><InputNumber /></Form.Item>
          <Form.Item name="severity" label="Severity"><Select defaultValue="warning"><Option value="info">Info</Option><Option value="warning">Warning</Option><Option value="critical">Critical</Option></Select></Form.Item>
          <Form.Item name="cooldown_minutes" label="Cooldown (minutes)" initialValue={60}><InputNumber /></Form.Item>
          <Form.Item name="is_active" label="Active"><Switch /></Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
