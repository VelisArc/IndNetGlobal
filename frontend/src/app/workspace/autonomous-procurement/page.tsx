'use client';

import { useState, useEffect, useCallback } from 'react';
import {
  Play,
  RefreshCw,
  Plus,
  ShieldCheck,
  Clock,
  AlertCircle,
  TrendingUp,
  Users,
  Wallet,
  Factory,
  CheckCircle,
} from '@/components/icons/lucide-fallback';
import {
  Card,
  Table,
  Button,
  Space,
  Input,
  Select,
  Tag,
  Modal,
  Form,
  Tabs,
  Col,
  Row,
  Spin,
  Empty,
  Alert,
  Badge,
  Divider,
  Typography,
  Collapse,
  DatePicker,
  Progress,
  Statistic,
  Skeleton,
  Switch,
  Radio,
} from 'antd';
import { api, apListPolicies, apListExecutions, apGetDashboard, apCreatePolicy, apActivatePolicy, apPausePolicy, apTriggerExecution, apApproveExecution, apRejectExecution } from '@/lib/api';
import { PageHeader } from '@/components/ui/page-header';

const { Title, Text, Paragraph } = Typography;
const { Panel } = Collapse;

const orgId = typeof localStorage !== 'undefined' ? localStorage.getItem('organization_id') || '' : '';

interface ApPolicy {
  id: string;
  name: string;
  category?: string | null;
  automation_level: 'manual' | 'semi_automated' | 'fully_automated';
  status: 'draft' | 'active' | 'paused' | 'archived';
  approval_threshold?: number | null;
  max_order_value?: number | null;
  execution_count: number;
  successful_executions: number;
  last_executed_at?: string | null;
}

interface ApExecution {
  id: string;
  policy_id: string;
  policy_name?: string | null;
  trigger_type: 'scheduled' | 'user_initiated' | 'event_driven' | 'threshold_breach';
  status: 'pending' | 'running' | 'completed' | 'failed' | 'cancelled' | 'awaiting_approval' | 'approved' | 'rejected';
  started_at?: string | null;
  completed_at?: string | null;
  error_message?: string | null;
}

interface DashboardData {
  metrics: any;
  active_policies: number;
  recent_executions: ApExecution[];
  policy_health: Array<{
    id: string;
    name: string;
    automation_level: string;
    last_executed_at?: string | null;
    success_rate: number;
    execution_count: number;
  }>;
}

export default function AutonomousProcurementPage() {
  const [activeTab, setActiveTab] = useState<'overview' | 'policies' | 'executions'>('overview');
  const [loading, setLoading] = useState(false);
  const [policies, setPolicies] = useState<ApPolicy[]>([]);
  const [executions, setExecutions] = useState<ApExecution[]>([]);
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [form] = Form.useForm();

  const fetchPolicies = useCallback(async () => {
    if (!orgId) return;
    try {
      const data = await apListPolicies(orgId);
      setPolicies(data);
    } catch (err) {
      console.error('Failed to load policies:', err);
    }
  }, [orgId]);

  const fetchExecutions = useCallback(async () => {
    if (!orgId) return;
    try {
      const data = await apListExecutions(orgId);
      setExecutions(data);
    } catch (err) {
      console.error('Failed to load executions:', err);
    }
  }, [orgId]);

  const fetchDashboard = useCallback(async () => {
    if (!orgId) return;
    try {
      const data = await apGetDashboard(orgId);
      setDashboard(data);
    } catch (err) {
      console.error('Failed to load dashboard:', err);
    }
  }, [orgId]);

  const createPolicy = async () => {
    try {
      await apCreatePolicy(orgId, form.getFieldsValue());
      await fetchPolicies();
      setModalOpen(false);
      form.resetFields();
    } catch (err) {
      console.error('Failed to create policy:', err);
    }
  };

  const activatePolicy = async (id: string) => {
    await apActivatePolicy(orgId, id);
    await fetchPolicies();
    await fetchDashboard();
  };

  const pausePolicy = async (id: string) => {
    await apPausePolicy(orgId, id);
    await fetchPolicies();
    await fetchDashboard();
  };

  const triggerExecution = async (policyId: string) => {
    setLoading(true);
    try {
      await apTriggerExecution(orgId, { policyId, triggerType: 'user_initiated' });
      await fetchExecutions();
      await fetchDashboard();
    } catch (err) {
      console.error('Failed to trigger execution:', err);
    } finally {
      setLoading(false);
    }
  };

  const approveExecution = async (id: string) => {
    await apApproveExecution(orgId, id);
    await fetchExecutions();
    await fetchDashboard();
  };

  const rejectExecution = async (id: string) => {
    await apRejectExecution(orgId, id, 'Rejected from UI');
    await fetchExecutions();
    await fetchDashboard();
  };

  const automationLabel = (l: string) => {
    switch (l) {
      case 'manual': return 'Manual';
      case 'semi_automated': return 'Semi-Automated';
      case 'fully_automated': return 'Fully Automated';
      default: return l;
    }
  };

  const statusBadge = (s: string) => {
    switch (s) {
      case 'active': return <Tag color="success">Active</Tag>;
      case 'paused': return <Tag color="warning">Paused</Tag>;
      case 'draft': return <Tag>Draft</Tag>;
      case 'archived': return <Tag>Archived</Tag>;
      default: return <Tag>{s}</Tag>;
    }
  };

  const execStatusBadge = (s: string) => {
    switch (s) {
      case 'completed': return <Tag color="success">Completed</Tag>;
      case 'running': return <Tag color="processing">Running</Tag>;
      case 'pending': return <Tag>Pending</Tag>;
      case 'failed': return <Tag color="error">Failed</Tag>;
      case 'awaiting_approval': return <Tag color="warning">Awaiting Approval</Tag>;
      case 'approved': return <Tag color="success">Approved</Tag>;
      case 'rejected': return <Tag color="error">Rejected</Tag>;
      default: return <Tag>{s}</Tag>;
    }
  };

  useEffect(() => {
    fetchPolicies();
    fetchExecutions();
    fetchDashboard();
  }, [fetchPolicies, fetchExecutions, fetchDashboard]);

  return (
    <div style={{ padding: 24, background: '#f5f5f5', minHeight: '100vh' }}>
      <PageHeader
        title="Autonomous Procurement"
        subtitle="AI-driven purchasing policies, automated execution, and approval workflows"
        extra={
          <Space>
            <Button type="primary" icon={<Plus />} onClick={() => setModalOpen(true)}>New Policy</Button>
            <Button icon={<RefreshCw />} onClick={() => { fetchPolicies(); fetchExecutions(); fetchDashboard(); }}>Refresh</Button>
          </Space>
        }
      />

      {loading && <Spin />}

      {/* Overview Dashboard */}
      {activeTab === 'overview' && (
        <>
          <Row gutter={16} style={{ marginBottom: 24 }}>
            <Col xs={24} sm={12} lg={6}>
              <Card>
                <Statistic
                  title="Active Policies"
                  value={dashboard?.active_policies || policies.filter((p) => p.status === 'active').length}
                  prefix={<ShieldCheck />}
                  valueStyle={{ fontSize: 32, fontWeight: 'bold' }}
                />
              </Card>
            </Col>
            <Col xs={24} sm={12} lg={6}>
              <Card>
                <Statistic
                  title="Total Policies"
                  value={policies.length}
                  prefix={<Factory />}
                  valueStyle={{ fontSize: 32, fontWeight: 'bold' }}
                />
              </Card>
            </Col>
            <Col xs={24} sm={12} lg={6}>
              <Card>
                <Statistic
                  title="Recent Executions"
                  value={executions.length}
                  prefix={<Play />}
                  valueStyle={{ fontSize: 32, fontWeight: 'bold' }}
                />
              </Card>
            </Col>
            <Col xs={24} sm={12} lg={6}>
              <Card>
                <Statistic
                  title="Success Rate"
                  value={dashboard ? `${((dashboard.policy_health.reduce((sum, p) => sum + p.success_rate, 0) / Math.max(1, dashboard.policy_health.length)) * 100).toFixed(1)}%` : '--'}
                  prefix={<CheckCircle />}
                  valueStyle={{ fontSize: 32, fontWeight: 'bold', color: '#52c41a' }}
                />
              </Card>
            </Col>
          </Row>

          <Row gutter={16}>
            <Col xs={24} lg={12}>
              <Card title="Policy Health">
                <Table
                  dataSource={dashboard?.policy_health || policies.map((p) => ({
                    id: p.id,
                    name: p.name,
                    automation_level: p.automation_level,
                    last_executed_at: p.last_executed_at,
                    success_rate: p.execution_count > 0 ? (p.successful_executions / p.execution_count) * 100 : 0,
                    execution_count: p.execution_count,
                  }))}
                  columns={[
                    { title: 'Policy', dataIndex: 'name', key: 'name', width: 180 },
                    { title: 'Automation', dataIndex: 'automation_level', key: 'level', width: 140, render: (s: string) => <Tag>{automationLabel(s)}</Tag> },
                    { title: 'Success Rate', dataIndex: 'success_rate', key: 'rate', width: 120, render: (v: number) => <Progress percent={v} showInfo={false} /> },
                    { title: 'Executions', dataIndex: 'execution_count', key: 'count', width: 100 },
                    { title: 'Last Run', dataIndex: 'last_executed_at', key: 'last', width: 140 },
                  ]}
                  size="small"
                  bordered
                />
              </Card>
            </Col>
            <Col xs={24} lg={12}>
              <Card title="Recent Executions">
                <Table
                  dataSource={executions.slice(0, 10)}
                  columns={[
                    { title: 'Policy', dataIndex: 'policy_name', key: 'policy', width: 160 },
                    { title: 'Trigger', dataIndex: 'trigger_type', key: 'trigger', width: 120 },
                    { title: 'Status', dataIndex: 'status', key: 'status', width: 120, render: execStatusBadge },
                    { title: 'Started', dataIndex: 'started_at', key: 'started', width: 140 },
                    {
                      title: 'Actions',
                      key: 'actions',
                      width: 160,
                      render: (_, record: ApExecution) => (
                        <Space>
                          {record.status === 'awaiting_approval' && <Button type="primary" size="small" onClick={() => approveExecution(record.id)}>Approve</Button>}
                          {record.status === 'awaiting_approval' && <Button size="small" onClick={() => rejectExecution(record.id)}>Reject</Button>}
                          {record.status === 'failed' && <Button type="primary" size="small" onClick={() => triggerExecution(record.policy_id)}>Retry</Button>}
                        </Space>
                      ),
                    },
                  ]}
                  size="small"
                  bordered
                />
              </Card>
            </Col>
          </Row>
        </>
      )}

      {activeTab === 'policies' && (
        <>
          <Card title="Autonomous Procurement Policies" style={{ marginTop: 16 }}>
            <Table
              dataSource={policies}
              columns={[
                { title: 'Name', dataIndex: 'name', key: 'name', width: 200 },
                { title: 'Category', dataIndex: 'category', key: 'category', width: 120 },
                { title: 'Automation Level', dataIndex: 'automation_level', key: 'level', width: 140, render: (s: string) => <Tag>{automationLabel(s)}</Tag> },
                { title: 'Status', dataIndex: 'status', key: 'status', width: 100, render: statusBadge },
                { title: 'Max Order Value', dataIndex: 'max_order_value', key: 'max', width: 120, render: (v: number | null) => v ? new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(v) : '--' },
                { title: 'Executions', dataIndex: 'execution_count', key: 'count', width: 100 },
                { title: 'Success Rate', dataIndex: 'successful_executions', key: 'rate', width: 120, render: (v: number, record: ApPolicy) => record.execution_count > 0 ? `${((v / record.execution_count) * 100).toFixed(1)}%` : '--' },
                {
                  title: 'Actions',
                  key: 'actions',
                  width: 160,
                  render: (_, record: ApPolicy) => (
                        <Space>
                          {record.status === 'draft' && <Button type="primary" size="small" onClick={() => activatePolicy(record.id)}>Activate</Button>}
                          {record.status === 'active' && <Button size="small" onClick={() => pausePolicy(record.id)}>Pause</Button>}
                          {record.status === 'paused' && <Button type="primary" size="small" onClick={() => activatePolicy(record.id)}>Resume</Button>}
                          <Button size="small">Edit</Button>
                        </Space>
                      ),
                },
              ]}
              size="middle"
              bordered
            />
          </Card>
        </>
      )}

      {activeTab === 'executions' && (
        <>
          <Row gutter={16} style={{ marginTop: 16 }}>
            <Col xs={24} lg={8}>
              <Card style={{ height: '100%' }}>
                <Text type="secondary" style={{ fontSize: 12, marginBottom: 8 }}>Trigger Execution</Text>
                <Select
                  placeholder="Select policy"
                  style={{ marginBottom: 12, width: '100%' }}
                  options={policies.filter((p) => p.status === 'active').map((p) => ({ label: p.name, value: p.id }))}
                />
                <Button type="primary" icon={<Play />} onClick={() => {}} disabled style={{ width: '100%' }}>
                  Trigger Execution
                </Button>
              </Card>
            </Col>
            <Col xs={24} lg={16}>
              <Card title="Execution History">
                <Table
                  dataSource={executions}
                  columns={[
                    { title: 'ID', dataIndex: 'id', key: 'id', width: 100 },
                    { title: 'Policy', dataIndex: 'policy_name', key: 'policy', width: 150 },
                    { title: 'Trigger', dataIndex: 'trigger_type', key: 'trigger', width: 120 },
                    { title: 'Status', dataIndex: 'status', key: 'status', width: 120, render: execStatusBadge },
                    { title: 'Started', dataIndex: 'started_at', key: 'started', width: 140 },
                    { title: 'Completed', dataIndex: 'completed_at', key: 'completed', width: 140 },
                    {
                      title: 'Actions',
                      key: 'actions',
                      width: 140,
                      render: (_, record: ApExecution) => (
                        <Space>
                          {record.status === 'awaiting_approval' && <Button type="primary" size="small" onClick={() => approveExecution(record.id)}>Approve</Button>}
                          {record.status === 'awaiting_approval' && <Button size="small" onClick={() => rejectExecution(record.id)}>Reject</Button>}
                          <Button size="small">Details</Button>
                        </Space>
                      ),
                    },
                  ]}
                  size="middle"
                  bordered
                />
              </Card>
            </Col>
          </Row>
        </>
      )}

      <Modal
        title="Create Procurement Policy"
        open={modalOpen}
        onOk={createPolicy}
        onCancel={() => setModalOpen(false)}
        form={form}
        width={600}
      >
        <Form layout="vertical">
          <Form.Item
            name="name"
            label="Policy Name"
            rules={[{ required: true, message: 'Policy name is required' }]}
          >
            <Input />
          </Form.Item>
          <Form.Item
            name="category"
            label="Category"
            rules={[{ required: true, message: 'Category is required' }]}
          >
            <Select options={[
              { label: 'Indirect Spend', value: 'indirect' },
              { label: 'Direct Materials', value: 'direct' },
              { label: 'Services', value: 'services' },
              { label: 'Logistics', value: 'logistics' },
            ]} />
          </Form.Item>
          <Form.Item
            name="automation_level"
            label="Automation Level"
            initialValue="semi_automated"
          >
            <Radio.Group>
              <Radio value="manual">Manual Approval</Radio>
              <Radio value="semi_automated">Semi-Automated (Approval Required)</Radio>
              <Radio value="fully_automated">Fully Automated</Radio>
            </Radio.Group>
          </Form.Item>
          <Form.Item
            name="max_order_value"
            label="Max Order Value (INR)"
            rules={[{ type: 'number', min: 0 }]}
          >
            <Input type="number" />
          </Form.Item>
          <Form.Item
            name="approval_threshold"
            label="Approval Threshold (INR)"
            rules={[{ type: 'number', min: 0 }]}
          >
            <Input type="number" />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}