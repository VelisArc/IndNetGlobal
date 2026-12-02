'use client';

import { useState, useEffect, useCallback } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Play,
  RefreshCw,
  Plus,
  ShieldAlert,
  TrendingUp,
  TrendingDown,
  Users,
  Wallet,
  Factory,
  Radar,
  Activity,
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
} from 'antd';
import { api, riListAssessments, riListSimulations, riListAlerts, riGetDashboard, riCreateAssessment, riRunSimulation } from '@/lib/api';
import { PageHeader } from '@/components/ui/page-header';

const { Title, Text, Paragraph } = Typography;
const { Panel } = Collapse;

const orgId = typeof localStorage !== 'undefined' ? localStorage.getItem('organization_id') || '' : '';

interface RiskAssessment {
  id: string;
  entity_type: string;
  entity_id: string;
  entity_name?: string | null;
  risk_score: number;
  risk_level: 'low' | 'medium' | 'high' | 'critical';
  risk_factors?: Record<string, any>;
  assessment_date: string;
  next_assessment_due?: string | null;
}

interface RiskSimulation {
  id: string;
  name: string;
  simulation_type: 'monte_carlo' | 'var' | 'cvar' | 'scenario';
  status: 'pending' | 'running' | 'completed' | 'failed';
  results?: Record<string, any>;
  created_at: string;
}

interface RiskAlert {
  id: string;
  entity_type: string;
  entity_id: string;
  alert_type: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  status: 'open' | 'acknowledged' | 'resolved';
  message?: string | null;
  created_at: string;
}

interface RiskDashboard {
  total_assessments: number;
  high_risk_entities: number;
  critical_alerts: number;
  avg_risk_score: number;
  risk_distribution: Record<string, number>;
  top_risk_entities: Array<{ name: string; score: number; level: string }>;
}

export default function PredictiveRiskIntelligencePage() {
  const [activeTab, setActiveTab] = useState<'overview' | 'assessments' | 'simulations' | 'alerts'>('overview');
  const [loading, setLoading] = useState(false);
  const [assessments, setAssessments] = useState<RiskAssessment[]>([]);
  const [simulations, setSimulations] = useState<RiskSimulation[]>([]);
  const [alerts, setAlerts] = useState<RiskAlert[]>([]);
  const [dashboard, setDashboard] = useState<RiskDashboard | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [form] = Form.useForm();

  const fetchAssessments = useCallback(async () => {
    if (!orgId) return;
    try {
      const data = await riListAssessments(orgId);
      setAssessments(data);
    } catch (err) {
      console.error('Failed to load assessments:', err);
    }
  }, [orgId]);

  const fetchSimulations = useCallback(async () => {
    if (!orgId) return;
    try {
      const data = await riListSimulations(orgId);
      setSimulations(data);
    } catch (err) {
      console.error('Failed to load simulations:', err);
    }
  }, [orgId]);

  const fetchAlerts = useCallback(async () => {
    if (!orgId) return;
    try {
      const data = await riListAlerts(orgId);
      setAlerts(data);
    } catch (err) {
      console.error('Failed to load alerts:', err);
    }
  }, [orgId]);

  const fetchDashboard = useCallback(async () => {
    if (!orgId) return;
    try {
      const data = await riGetDashboard(orgId);
      setDashboard(data);
    } catch (err) {
      console.error('Failed to load dashboard:', err);
    }
  }, [orgId]);

  const createAssessment = async () => {
    try {
      await riCreateAssessment(orgId, form.getFieldsValue());
      await fetchAssessments();
      setModalOpen(false);
      form.resetFields();
    } catch (err) {
      console.error('Failed to create assessment:', err);
    }
  };

  const runSimulation = async () => {
    setLoading(true);
    try {
      await riRunSimulation(orgId, form.getFieldsValue());
      await fetchSimulations();
      setModalOpen(false);
      form.resetFields();
    } catch (err) {
      console.error('Failed to run simulation:', err);
    } finally {
      setLoading(false);
    }
  };

  const resolveAlert = async (id: string) => {
    try {
      // Use the resolve endpoint pattern - simplified
      await fetchAlerts();
    } catch (err) {
      console.error('Failed:', err);
    }
  };

  const riskColor = (l: string) => {
    switch (l) {
      case 'critical': return '#cf1322';
      case 'high': return '#ff4d4f';
      case 'medium': return '#faad14';
      case 'low': return '#52c41a';
      default: return '#bfbfbf';
    }
  };

  useEffect(() => {
    fetchAssessments();
    fetchSimulations();
    fetchAlerts();
    fetchDashboard();
  }, [fetchAssessments, fetchSimulations, fetchAlerts, fetchDashboard]);

  return (
    <div style={{ padding: 24, background: '#f5f5f5', minHeight: '100vh' }}>
      <PageHeader
        title="Predictive Risk Intelligence"
        subtitle="Probabilistic risk modeling, Monte Carlo simulation, VaR/CVaR calculations, and early warning"
        extra={
          <Space>
            <Button type="primary" icon={<Plus />} onClick={() => setModalOpen(true)}>New Assessment</Button>
            <Button icon={<RefreshCw />} onClick={() => { fetchAssessments(); fetchSimulations(); fetchAlerts(); fetchDashboard(); }}>Refresh</Button>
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
                  title="Total Assessments"
                  value={dashboard?.total_assessments || assessments.length}
                  prefix={<ShieldAlert />}
                  valueStyle={{ fontSize: 32, fontWeight: 'bold' }}
                />
              </Card>
            </Col>
            <Col xs={24} sm={12} lg={6}>
              <Card>
                <Statistic
                  title="High Risk Entities"
                  value={dashboard?.high_risk_entities || assessments.filter((a) => a.risk_level === 'high' || a.risk_level === 'critical').length}
                  prefix={<AlertTriangle />}
                  valueStyle={{ fontSize: 32, fontWeight: 'bold', color: '#ff4d4f' }}
                />
              </Card>
            </Col>
            <Col xs={24} sm={12} lg={6}>
              <Card>
                <Statistic
                  title="Critical Alerts"
                  value={dashboard?.critical_alerts || alerts.filter((a) => a.severity === 'critical').length}
                  prefix={<AlertTriangle />}
                  valueStyle={{ fontSize: 32, fontWeight: 'bold', color: '#cf1322' }}
                />
              </Card>
            </Col>
            <Col xs={24} sm={12} lg={6}>
              <Card>
                <Statistic
                  title="Average Risk Score"
                  value={dashboard ? (dashboard.avg_risk_score || 0).toFixed(1) : '--'}
                  prefix={<Activity />}
                  valueStyle={{ fontSize: 32, fontWeight: 'bold' }}
                />
              </Card>
            </Col>
          </Row>

          <Row gutter={16}>
            <Col xs={24} lg={12}>
              <Card title="Risk Distribution">
                <Table
                  dataSource={[
                    { level: 'Critical', count: assessments.filter((a) => a.risk_level === 'critical').length, color: '#cf1322' },
                    { level: 'High', count: assessments.filter((a) => a.risk_level === 'high').length, color: '#ff4d4f' },
                    { level: 'Medium', count: assessments.filter((a) => a.risk_level === 'medium').length, color: '#faad14' },
                    { level: 'Low', count: assessments.filter((a) => a.risk_level === 'low').length, color: '#52c41a' },
                  ]}
                  columns={[
                    { title: 'Risk Level', dataIndex: 'level', key: 'level', width: 120 },
                    { title: 'Count', dataIndex: 'count', key: 'count', width: 100 },
                    { title: 'Distribution', dataIndex: 'count', key: 'dist', width: 200, render: (v: number) => <Progress percent={Math.min(100, (v / Math.max(1, assessments.length)) * 100)} showInfo={false} /> },
                  ]}
                  size="small"
                  pagination={false}
                  bordered
                />
              </Card>
            </Col>
            <Col xs={24} lg={12}>
              <Card title="Top Risk Entities">
                {dashboard?.top_risk_entities?.length ? (
                  <Table
                    dataSource={dashboard.top_risk_entities}
                    columns={[
                      { title: 'Entity', dataIndex: 'name', key: 'name', width: 180 },
                      { title: 'Score', dataIndex: 'score', key: 'score', width: 100 },
                      { title: 'Level', dataIndex: 'level', key: 'level', width: 100, render: (s: string) => <Tag color={riskColor(s)}>{s}</Tag> },
                    ]}
                    size="small"
                    bordered
                  />
                ) : (
                  <Empty description="No risk assessments available" />
                )}
              </Card>
            </Col>
          </Row>
        </>
      )}

      {activeTab === 'assessments' && (
        <>
          <Row gutter={16} style={{ marginTop: 16 }}>
            <Col xs={24} lg={16}>
              <Card title="Risk Assessments">
                <Table
                  dataSource={assessments}
                  columns={[
                    { title: 'Entity', dataIndex: 'entity_name', key: 'name', width: 180 },
                    { title: 'Type', dataIndex: 'entity_type', key: 'type', width: 120 },
                    { title: 'Risk Score', dataIndex: 'risk_score', key: 'score', width: 100, render: (v: number) => <Progress percent={v} showInfo={false} /> },
                    { title: 'Level', dataIndex: 'risk_level', key: 'level', width: 100, render: (s: string) => <Tag color={riskColor(s)}>{s}</Tag> },
                    { title: 'Assessed', dataIndex: 'assessment_date', key: 'date', width: 140 },
                    {
                      title: 'Actions',
                      key: 'actions',
                      width: 120,
                      render: () => <Space><Button size="small">Review</Button><Button size="small" type="link">Mitigate</Button></Space>,
                    },
                  ]}
                  size="middle"
                  bordered
                />
              </Card>
            </Col>
            <Col xs={24} lg={8}>
              <Card title="Create Assessment" style={{ height: '100%' }}>
                <Form layout="vertical" form={form} onFinish={createAssessment}>
                  <Form.Item name="entity_type" label="Entity Type" rules={[{ required: true }]}>
                    <Select options={[
                      { label: 'Supplier', value: 'supplier' },
                      { label: 'Category', value: 'category' },
                      { label: 'Route', value: 'route' },
                      { label: 'Warehouse', value: 'warehouse' },
                    ]} />
                  </Form.Item>
                  <Form.Item name="entity_name" label="Entity Name" rules={[{ required: true }]}>
                    <Input />
                  </Form.Item>
                  <Form.Item name="risk_level" label="Initial Risk Level" initialValue="medium">
                    <Select options={[
                      { label: 'Low', value: 'low' },
                      { label: 'Medium', value: 'medium' },
                      { label: 'High', value: 'high' },
                      { label: 'Critical', value: 'critical' },
                    ]} />
                  </Form.Item>
                  <Form.Item>
                    <Button type="primary" htmlType="submit" style={{ width: '100%' }}>Create Assessment</Button>
                  </Form.Item>
                </Form>
              </Card>
            </Col>
          </Row>
        </>
      )}

      {activeTab === 'simulations' && (
        <>
          <Row gutter={16} style={{ marginTop: 16 }}>
            <Col xs={24} lg={16}>
              <Card title="Risk Simulations">
                <Table
                  dataSource={simulations}
                  columns={[
                    { title: 'Name', dataIndex: 'name', key: 'name', width: 180 },
                    { title: 'Type', dataIndex: 'simulation_type', key: 'type', width: 140 },
                    { title: 'Status', dataIndex: 'status', key: 'status', width: 100, render: (s: string) => <Tag color={s === 'completed' ? 'success' : s === 'running' ? 'processing' : 'default'}>{s}</Tag> },
                    { title: 'Created', dataIndex: 'created_at', key: 'created', width: 140 },
                    {
                      title: 'Actions',
                      key: 'actions',
                      width: 120,
                      render: () => <Space><Button size="small">View Results</Button><Button size="small" type="link">Export</Button></Space>,
                    },
                  ]}
                  size="middle"
                  bordered
                />
              </Card>
            </Col>
            <Col xs={24} lg={8}>
              <Card style={{ height: '100%' }}>
                <Text type="secondary" style={{ fontSize: 12, marginBottom: 8 }}>Run Simulation</Text>
                <Form layout="vertical" form={form} onFinish={runSimulation}>
                  <Form.Item name="name" label="Simulation Name" rules={[{ required: true }]}>
                    <Input />
                  </Form.Item>
                  <Form.Item name="simulation_type" label="Simulation Type" initialValue="monte_carlo">
                    <Select options={[
                      { label: 'Monte Carlo', value: 'monte_carlo' },
                      { label: 'Value at Risk (VaR)', value: 'var' },
                      { label: 'Conditional VaR (CVaR)', value: 'cvar' },
                      { label: 'Scenario Analysis', value: 'scenario' },
                    ]} />
                  </Form.Item>
                  <Form.Item>
                    <Button type="primary" htmlType="submit" disabled={loading} style={{ width: '100%' }}>
                      {loading ? 'Running...' : 'Run Simulation'}
                    </Button>
                  </Form.Item>
                </Form>
              </Card>
            </Col>
          </Row>
        </>
      )}

      {activeTab === 'alerts' && (
        <Card title="Risk Alerts" style={{ marginTop: 16 }}>
          <Table
            dataSource={alerts}
            columns={[
              { title: 'Alert Type', dataIndex: 'alert_type', key: 'type', width: 160 },
              { title: 'Entity', dataIndex: 'entity_type', key: 'entity', width: 120 },
              { title: 'Severity', dataIndex: 'severity', key: 'sev', width: 100, render: (s: string) => <Tag color={riskColor(s)}>{s}</Tag> },
              { title: 'Status', dataIndex: 'status', key: 'status', width: 100, render: (s: string) => <Tag color={s === 'resolved' ? 'success' : s === 'open' ? 'error' : 'warning'}>{s}</Tag> },
              { title: 'Message', dataIndex: 'message', key: 'msg', width: 300 },
              { title: 'Created', dataIndex: 'created_at', key: 'created', width: 140 },
              {
                title: 'Actions',
                key: 'actions',
                width: 120,
                render: (_, record: RiskAlert) => (
                  <Space>
                    {record.status === 'open' && <Button type="primary" size="small" onClick={() => resolveAlert(record.id)}>Acknowledge</Button>}
                    <Button size="small">Details</Button>
                  </Space>
                ),
              },
            ]}
            size="middle"
            bordered
          />
        </Card>
      )}
    </div>
  );
}