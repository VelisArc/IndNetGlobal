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
  InputNumber,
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
  RuleOutlined,
  PlayCircleOutlined,
  StopOutlined,
  EditOutlined,
  DeleteOutlined,
  ClockCircleOutlined,
  PlusOutlined,
  LoadingOutlined,
  RefreshOutlined,
} from '@ant-design/icons';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/lib/api-client';
import { TabPane } from 'antd';

const { Title, Text } = Typography;
const { Option } = Select;

interface Rule {
  id: string;
  name: string;
  description: string | null;
  status: 'draft' | 'active' | 'paused' | 'disabled';
  trigger_type: 'schedule' | 'event' | 'webhook' | 'threshold' | 'manual';
  priority: number;
  is_active: boolean;
  execution_count: number;
  last_executed: string | null;
  last_error: string | null;
  created_at: string;
}

interface RuleExecution {
  id: string;
  rule_id: string;
  status: 'pending' | 'running' | 'completed' | 'failed' | 'skipped';
  trigger_data: Record<string, any> | null;
  error_message: string | null;
  duration_ms: number | null;
  started_at: string;
  completed_at: string | null;
}

const statusColors: Record<string, string> = {
  active: 'green',
  draft: 'default',
  paused: 'orange',
  disabled: 'default',
};

const triggerTypeIcons: Record<string, React.ReactNode> = {
  schedule: <ClockCircleOutlined />,
  event: <RuleOutlined />,
  webhook: <RuleOutlined />,
  threshold: <RuleOutlined />,
  manual: <RuleOutlined />,
};

const executionStatusColors: Record<string, string> = {
  completed: 'green',
  failed: 'red',
  running: 'blue',
  pending: 'default',
  skipped: 'default',
};

export default function BusinessRulesPage() {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<'rules' | 'executions'>('rules');

  // Rule modal state
  const [ruleModalOpen, setRuleModalOpen] = useState(false);
  const [ruleForm] = Form.useForm();

  const { data: rules = [], isLoading: rulesLoading } = useQuery<Rule[]>({
    queryKey: ['business-rules'],
    queryFn: async () => {
      const res = await apiClient.get('/business-rules');
      return res.data || [];
    },
    refetchInterval: 30000,
  });

  const [executions, setExecutions] = useState<RuleExecution[]>([]);
  const [executionsLoading, setExecutionsLoading] = useState(false);

  const loadExecutions = async () => {
    setExecutionsLoading(true);
    try {
      const res = await apiClient.get('/business-rules/executions?limit=50');
      setExecutions(res.data || []);
    } finally {
      setExecutionsLoading(false);
    }
  };

  useEffect(() => {
    loadExecutions();
  }, []);

  const createRuleMutation = useMutation({
    mutationFn: async (data: any) => {
      const res = await apiClient.post('/business-rules', data);
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['business-rules'] });
      setRuleModalOpen(false);
      ruleForm.resetFields();
    },
  });

  const handleRuleSubmit = () => {
    ruleForm.validateFields().then((values) => {
      createRuleMutation.mutate({
        name: values.name,
        description: values.description,
        status: values.status,
        trigger_type: values.trigger_type,
        trigger_config: values.trigger_config ? JSON.parse(values.trigger_config) : {},
        conditions: values.conditions ? JSON.parse(values.conditions) : [],
        actions: values.actions ? JSON.parse(values.actions) : [],
        priority: values.priority,
        is_active: values.is_active,
      });
    });
  };

  const setRuleStatus = async (id: string, status: 'active' | 'paused' | 'disabled') => {
    await apiClient.post(`/business-rules/${id}/status`, { status });
    queryClient.invalidateQueries({ queryKey: ['business-rules'] });
  };

  const executeRule = async (id: string) => {
    await apiClient.post(`/business-rules/${id}/execute`, {});
    queryClient.invalidateQueries({ queryKey: ['business-rules'] });
    loadExecutions();
  };

  const ruleColumns = [
    { title: 'Name', dataIndex: 'name', key: 'name', width: 200 },
    { title: 'Description', dataIndex: 'description', key: 'description', width: 250 },
    { title: 'Status', dataIndex: 'status', key: 'status', width: 100, render: (s: string) => <Tag color={statusColors[s] || 'default'}>{s}</Tag> },
    { title: 'Trigger', dataIndex: 'trigger_type', key: 'trigger_type', width: 120, render: (t: string) => <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>{triggerTypeIcons[t]} {t}</span> },
    { title: 'Priority', dataIndex: 'priority', key: 'priority', width: 80 },
    { title: 'Executions', dataIndex: 'execution_count', key: 'execution_count', width: 100 },
    { title: 'Last Executed', dataIndex: 'last_executed', key: 'last_executed', width: 160, render: (d: string | null) => d ? new Date(d).toLocaleString() : '—' },
    {
      title: 'Actions',
      key: 'actions',
      width: 180,
      fixed: 'right',
      render: (_: any, record: Rule) => (
        <Space>
          <Button type="link" icon={record.status === 'active' ? StopOutlined : PlayCircleOutlined} size="small" onClick={() => setRuleStatus(record.id, record.status === 'active' ? 'paused' : 'active')}>
            {record.status === 'active' ? 'Pause' : 'Activate'}
          </Button>
          <Button type="link" icon={<PlayCircleOutlined />} size="small" onClick={() => executeRule(record.id)}>Run Now</Button>
          <Button type="link" icon={<EditOutlined />} size="small" onClick={() => { ruleForm.setFieldsValue({ ...record }); setRuleModalOpen(true); }}>Edit</Button>
          <Button type="link" icon={<DeleteOutlined />} size="small" danger onClick={() => {}}>Delete</Button>
        </Space>
      ),
    },
  ];

  const executionColumns = [
    { title: 'Rule ID', dataIndex: 'rule_id', key: 'rule_id', width: 150 },
    { title: 'Status', dataIndex: 'status', key: 'status', width: 100, render: (s: string) => <Tag color={executionStatusColors[s] || 'default'}>{s}</Tag> },
    { title: 'Duration (ms)', dataIndex: 'duration_ms', key: 'duration_ms', width: 120 },
    { title: 'Started At', dataIndex: 'started_at', key: 'started_at', width: 160 },
    { title: 'Error', dataIndex: 'error_message', key: 'error_message', width: 250 },
  ];

  if (rulesLoading) {
    return <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: 400 }}><LoadingOutlined style={{ fontSize: 48 }} spin /></div>;
  }

  const stats = {
    total: rules.length,
    active: rules.filter((r) => r.status === 'active').length,
    paused: rules.filter((r) => r.status === 'paused').length,
    draft: rules.filter((r) => r.status === 'draft').length,
  };

  return (
    <div style={{ padding: 24, background: '#f0f2f5', minHeight: '100vh' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
        <div>
          <Title level={2}>Business Rules Engine</Title>
          <Text type="secondary">Cross-module automation — rules, schedules, conditions and actions</Text>
        </div>
        <Button type="primary" icon={<RefreshOutlined />} onClick={() => queryClient.invalidateQueries({ queryKey: ['business-rules'] })}>Refresh</Button>
      </div>

      <Row gutter={16} style={{ marginBottom: 24 }}>
        <Col span={6}><Card><Statistic title="Total Rules" value={stats.total} prefix={<DashboardOutlined />} /></Card></Col>
        <Col span={6}><Card><Statistic title="Active" value={stats.active} prefix={<RuleOutlined />} /></Card></Col>
        <Col span={6}><Card><Statistic title="Paused" value={stats.paused} prefix={<ClockCircleOutlined />} /></Card></Col>
        <Col span={6}><Card><Statistic title="Draft" value={stats.draft} prefix={<PlusOutlined />} /></Card></Col>
      </Row>

      <Tabs activeKey={activeTab} onChange={setActiveTab} style={{ marginBottom: 24 }}>
        <TabPane tab="Rules" key="rules" icon={<RuleOutlined />} />
        <TabPane tab="Executions" key="executions" icon={<ClockCircleOutlined />} />
      </Tabs>

      {/* Rules Tab */}
      {activeTab === 'rules' && (
        <Card title="Rule Registry" style={{ padding: 16 }}>
          <Table
            columns={ruleColumns}
            dataSource={rules}
            rowKey="id"
            size="middle"
            loading={rulesLoading}
            scroll={{ x: 1000 }}
          />
          <Divider style={{ margin: '24 0' }} />
          <Button type="primary" icon={<PlusOutlined />} onClick={() => { ruleForm.resetFields(); setRuleModalOpen(true); }}>Add Rule</Button>
        </Card>
      )}

      {/* Executions Tab */}
      {activeTab === 'executions' && (
        <Card title="Rule Executions" style={{ padding: 16 }}>
          <Table
            columns={executionColumns}
            dataSource={executions}
            rowKey="id"
            size="middle"
            loading={executionsLoading}
            scroll={{ x: 900 }}
          />
        </Card>
      )}

      {/* Add Rule Modal */}
      <Modal
        title="Add Business Rule"
        open={ruleModalOpen}
        onCancel={() => setRuleModalOpen(false)}
        width={800}
        footer={[
          <Button key="back" onClick={() => setRuleModalOpen(false)}>Cancel</Button>,
          <Button key="submit" type="primary" loading={createRuleMutation.isPending} onClick={handleRuleSubmit}>Create Rule</Button>,
        ]}
      >
        <Form form={ruleForm} layout="vertical">
          <Form.Item name="name" label="Rule Name" rules={[{ required: true }]}><Input placeholder="e.g. Notify on high-value order" /></Form.Item>
          <Form.Item name="description" label="Description"><TextArea rows={3} /></Form.Item>
          <Form.Item name="status" label="Initial Status"><Select defaultValue="draft"><Option value="draft">Draft</Option><Option value="active">Active</Option><Option value="paused">Paused</Option><Option value="disabled">Disabled</Option></Select></Form.Item>
          <Form.Item name="trigger_type" label="Trigger Type"><Select defaultValue="manual"><Option value="schedule">Schedule</Option><Option value="event">Event</Option><Option value="webhook">Webhook</Option><Option value="threshold">Threshold</Option><Option value="manual">Manual</Option></Select></Form.Item>
          <Form.Item name="trigger_config" label="Trigger Config (JSON)"><TextArea rows={3} placeholder='{"cron": "0 * * * *"}' /></Form.Item>
          <Form.Item name="conditions" label="Conditions (JSON)"><TextArea rows={4} placeholder='[{"field": "order.total", "operator": "gt", "value": 10000}]' /></Form.Item>
          <Form.Item name="actions" label="Actions (JSON)"><TextArea rows={4} placeholder='[{"type": "notify", "target": "slack", "config": {}, "order": 1}]' /></Form.Item>
          <Form.Item name="priority" label="Priority" initialValue={0}><InputNumber /></Form.Item>
          <Form.Item name="is_active" label="Active"><Switch /></Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
