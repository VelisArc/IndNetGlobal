'use client';

import { useState, useEffect, useCallback } from 'react';
import {
  Users,
  Handshake,
  Play,
  RefreshCw,
  Plus,
  ShieldCheck,
  TrendingUp,
  TrendingDown,
  Wallet,
  Factory,
  Clock,
  MessageSquare,
  Link,
} from 'lucide-react';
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
  Progress,
  Statistic,
  Skeleton,
} from 'antd';
import { api, scnListSuppliers, scnListCollaborations, scnGetDashboard, scnCreateSupplier, scnCreateCollaboration } from '@/lib/api';
import { PageHeader } from '@/components/ui/page-header';

const { Title, Text, Paragraph } = Typography;
const { Panel } = Collapse;

const orgId = typeof localStorage !== 'undefined' ? localStorage.getItem('organization_id') || '' : '';

interface ScnSupplier {
  id: string;
  supplier_name: string;
  status: 'active' | 'inactive' | 'pending' | 'suspended';
  collaboration_level: 'tier_1' | 'tier_2' | 'tier_3' | 'strategic' | 'preferred';
  categories?: string[] | null;
  contact_person?: string | null;
  contact_email?: string | null;
  performance_score?: number | null;
  risk_score?: number | null;
}

interface ScnCollaboration {
  id: string;
  supplier_name?: string | null;
  type: 'joint_development' | 'cost_reduction' | 'quality_improvement' | 'innovation' | 'sustainability';
  title: string;
  status: 'proposed' | 'active' | 'completed' | 'on_hold' | 'cancelled';
  target_savings?: number | null;
  actual_savings?: number | null;
  start_date?: string | null;
}

interface ScnDashboard {
  total_suppliers: number;
  active_collaborations: number;
  total_savings: number;
  avg_performance: number;
  by_level: Record<string, number>;
  top_collaborations: ScnCollaboration[];
}

export default function SupplierCollaborationNetworkPage() {
  const [activeTab, setActiveTab] = useState<'overview' | 'suppliers' | 'collaborations'>('overview');
  const [loading, setLoading] = useState(false);
  const [suppliers, setSuppliers] = useState<ScnSupplier[]>([]);
  const [collaborations, setCollaborations] = useState<ScnCollaboration[]>([]);
  const [dashboard, setDashboard] = useState<ScnDashboard | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [collabModalOpen, setCollabModalOpen] = useState(false);
  const [form] = Form.useForm();
  const [collabForm] = Form.useForm();

  const fetchSuppliers = useCallback(async () => {
    if (!orgId) return;
    try {
      const data = await scnListSuppliers(orgId);
      setSuppliers(data);
    } catch (err) {
      console.error('Failed to load suppliers:', err);
    }
  }, [orgId]);

  const fetchCollaborations = useCallback(async () => {
    if (!orgId) return;
    try {
      const data = await scnListCollaborations(orgId);
      setCollaborations(data);
    } catch (err) {
      console.error('Failed to load collaborations:', err);
    }
  }, [orgId]);

  const fetchDashboard = useCallback(async () => {
    if (!orgId) return;
    try {
      const data = await scnGetDashboard(orgId);
      setDashboard(data);
    } catch (err) {
      console.error('Failed to load dashboard:', err);
    }
  }, [orgId]);

  const createSupplier = async () => {
    try {
      await scnCreateSupplier(orgId, form.getFieldsValue());
      await fetchSuppliers();
      setModalOpen(false);
      form.resetFields();
    } catch (err) {
      console.error('Failed to create supplier:', err);
    }
  };

  const createCollaboration = async () => {
    try {
      await scnCreateCollaboration(orgId, collabForm.getFieldsValue());
      await fetchCollaborations();
      setCollabModalOpen(false);
      collabForm.resetFields();
    } catch (err) {
      console.error('Failed to create collaboration:', err);
    }
  };

  const levelColor = (l: string) => {
    switch (l) {
      case 'strategic': return '#cf1322';
      case 'tier_1': return '#ff4d4f';
      case 'tier_2': return '#faad14';
      case 'tier_3': return '#1890ff';
      case 'preferred': return '#52c41a';
      default: return '#bfbfbf';
    }
  };

  const statusColor = (s: string) => {
    switch (s) {
      case 'active': return '#52c41a';
      case 'pending': return '#faad14';
      case 'inactive': return '#bfbfbf';
      case 'suspended': return '#ff4d4f';
      default: return '#bfbfbf';
    }
  };

  useEffect(() => {
    fetchSuppliers();
    fetchCollaborations();
    fetchDashboard();
  }, [fetchSuppliers, fetchCollaborations, fetchDashboard]);

  return (
    <div style={{ padding: 24, background: '#f5f5f5', minHeight: '100vh' }}>
      <PageHeader
        title="Supplier Collaboration Network"
        subtitle="Strategic supplier relationships, joint development, cost reduction, and innovation programs"
        extra={
          <Space>
            <Button type="primary" icon={<Plus />} onClick={() => setModalOpen(true)}>Add Supplier</Button>
            <Button icon={<Handshake />} onClick={() => setCollabModalOpen(true)}>New Collaboration</Button>
            <Button icon={<RefreshCw />} onClick={() => { fetchSuppliers(); fetchCollaborations(); fetchDashboard(); }}>Refresh</Button>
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
                  title="Total Suppliers"
                  value={dashboard?.total_suppliers || suppliers.length}
                  prefix={<Users />}
                  valueStyle={{ fontSize: 32, fontWeight: 'bold' }}
                />
              </Card>
            </Col>
            <Col xs={24} sm={12} lg={6}>
              <Card>
                <Statistic
                  title="Active Collaborations"
                  value={dashboard?.active_collaborations || collaborations.filter((c) => c.status === 'active').length}
                  prefix={<Handshake />}
                  valueStyle={{ fontSize: 32, fontWeight: 'bold', color: '#52c41a' }}
                />
              </Card>
            </Col>
            <Col xs={24} sm={12} lg={6}>
              <Card>
                <Statistic
                  title="Total Savings"
                  value={dashboard ? new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(dashboard.total_savings) : '--'}
                  prefix={<Wallet />}
                  valueStyle={{ fontSize: 32, fontWeight: 'bold', color: '#52c41a' }}
                />
              </Card>
            </Col>
            <Col xs={24} sm={12} lg={6}>
              <Card>
                <Statistic
                  title="Avg Performance"
                  value={dashboard ? (dashboard.avg_performance || 0).toFixed(1) : '--'}
                  prefix={<ShieldCheck />}
                  valueStyle={{ fontSize: 32, fontWeight: 'bold' }}
                />
              </Card>
            </Col>
          </Row>

          <Row gutter={16}>
            <Col xs={24} lg={12}>
              <Card title="Suppliers by Collaboration Level">
                <Table
                  dataSource={[
                    { level: 'Strategic', count: suppliers.filter((s) => s.collaboration_level === 'strategic').length },
                    { level: 'Tier 1', count: suppliers.filter((s) => s.collaboration_level === 'tier_1').length },
                    { level: 'Tier 2', count: suppliers.filter((s) => s.collaboration_level === 'tier_2').length },
                    { level: 'Tier 3', count: suppliers.filter((s) => s.collaboration_level === 'tier_3').length },
                    { level: 'Preferred', count: suppliers.filter((s) => s.collaboration_level === 'preferred').length },
                  ]}
                  columns={[
                    { title: 'Level', dataIndex: 'level', key: 'level', width: 140 },
                    { title: 'Count', dataIndex: 'count', key: 'count', width: 100 },
                  ]}
                  size="small"
                  pagination={false}
                  bordered
                />
              </Card>
            </Col>
            <Col xs={24} lg={12}>
              <Card title="Active Collaborations">
                {dashboard?.top_collaborations?.length ? (
                  <Table
                    dataSource={dashboard.top_collaborations}
                    columns={[
                      { title: 'Title', dataIndex: 'title', key: 'title', width: 180 },
                      { title: 'Supplier', dataIndex: 'supplier_name', key: 'supplier', width: 140 },
                      { title: 'Type', dataIndex: 'type', key: 'type', width: 120 },
                      { title: 'Status', dataIndex: 'status', key: 'status', width: 100, render: (s: string) => <Tag color={s === 'active' ? 'success' : s === 'completed' ? 'processing' : 'warning'}>{s}</Tag> },
                      { title: 'Savings', dataIndex: 'actual_savings', key: 'savings', width: 120, render: (v: number | null) => v ? new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(v) : '--' },
                    ]}
                    size="small"
                    bordered
                  />
                ) : (
                  <Empty description="No active collaborations" />
                )}
              </Card>
            </Col>
          </Row>
        </>
      )}

      {activeTab === 'suppliers' && (
        <>
          <Row gutter={16} style={{ marginTop: 16 }}>
            <Col xs={24} lg={16}>
              <Card title="Supplier Network">
                <Table
                  dataSource={suppliers}
                  columns={[
                    { title: 'Supplier', dataIndex: 'supplier_name', key: 'name', width: 180 },
                    { title: 'Level', dataIndex: 'collaboration_level', key: 'level', width: 120, render: (s: string) => <Tag color={levelColor(s)}>{s.replace('_', ' ')}</Tag> },
                    { title: 'Status', dataIndex: 'status', key: 'status', width: 100, render: (s: string) => <Tag color={statusColor(s)}>{s}</Tag> },
                    { title: 'Contact', dataIndex: 'contact_person', key: 'contact', width: 140 },
                    { title: 'Email', dataIndex: 'contact_email', key: 'email', width: 160 },
                    { title: 'Performance', dataIndex: 'performance_score', key: 'perf', width: 100, render: (v: number | null) => v ? `${v.toFixed(1)}` : '--' },
                    { title: 'Risk', dataIndex: 'risk_score', key: 'risk', width: 80, render: (v: number | null) => v ? <Tag color={v > 50 ? 'error' : v > 25 ? 'warning' : 'success'}>{v}</Tag> : '--' },
                  ]}
                  size="middle"
                  bordered
                />
              </Card>
            </Col>
            <Col xs={24} lg={8}>
              <Card style={{ height: '100%' }}>
                <Text type="secondary" style={{ fontSize: 12, marginBottom: 8 }}>Add Supplier</Text>
                <Form layout="vertical" form={form} onFinish={createSupplier}>
                  <Form.Item name="supplier_name" label="Supplier Name" rules={[{ required: true }]}>
                    <Input />
                  </Form.Item>
                  <Form.Item name="collaboration_level" label="Collaboration Level" rules={[{ required: true }]} initialValue="tier_2">
                    <Select options={[
                      { label: 'Strategic', value: 'strategic' },
                      { label: 'Tier 1', value: 'tier_1' },
                      { label: 'Tier 2', value: 'tier_2' },
                      { label: 'Tier 3', value: 'tier_3' },
                      { label: 'Preferred', value: 'preferred' },
                    ]} />
                  </Form.Item>
                  <Form.Item name="status" label="Status" initialValue="active">
                    <Select options={[
                      { label: 'Active', value: 'active' },
                      { label: 'Pending', value: 'pending' },
                      { label: 'Inactive', value: 'inactive' },
                    ]} />
                  </Form.Item>
                  <Form.Item name="contact_person" label="Contact Person">
                    <Input />
                  </Form.Item>
                  <Form.Item name="contact_email" label="Email">
                    <Input />
                  </Form.Item>
                  <Form.Item>
                    <Button type="primary" htmlType="submit" style={{ width: '100%' }}>Add Supplier</Button>
                  </Form.Item>
                </Form>
              </Card>
            </Col>
          </Row>
        </>
      )}

      {activeTab === 'collaborations' && (
        <>
          <Row gutter={16} style={{ marginTop: 16 }}>
            <Col xs={24} lg={16}>
              <Card title="Collaboration Programs">
                <Table
                  dataSource={collaborations}
                  columns={[
                    { title: 'Title', dataIndex: 'title', key: 'title', width: 180 },
                    { title: 'Supplier', dataIndex: 'supplier_name', key: 'supplier', width: 140 },
                    { title: 'Type', dataIndex: 'type', key: 'type', width: 120 },
                    { title: 'Status', dataIndex: 'status', key: 'status', width: 100, render: (s: string) => <Tag color={s === 'active' ? 'success' : s === 'completed' ? 'processing' : 'warning'}>{s}</Tag> },
                    { title: 'Target Savings', dataIndex: 'target_savings', key: 'target', width: 120, render: (v: number | null) => v ? new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(v) : '--' },
                    { title: 'Actual Savings', dataIndex: 'actual_savings', key: 'actual', width: 120, render: (v: number | null) => v ? new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(v) : '--' },
                    { title: 'Start Date', dataIndex: 'start_date', key: 'start', width: 120 },
                  ]}
                  size="middle"
                  bordered
                />
              </Card>
            </Col>
            <Col xs={24} lg={8}>
              <Card style={{ height: '100%' }}>
                <Text type="secondary" style={{ fontSize: 12, marginBottom: 8 }}>New Collaboration</Text>
                <Form layout="vertical" form={collabForm} onFinish={createCollaboration}>
                  <Form.Item name="title" label="Title" rules={[{ required: true }]}>
                    <Input />
                  </Form.Item>
                  <Form.Item name="supplier_name" label="Supplier Name" rules={[{ required: true }]}>
                    <Input />
                  </Form.Item>
                  <Form.Item name="type" label="Collaboration Type" rules={[{ required: true }]}>
                    <Select options={[
                      { label: 'Joint Development', value: 'joint_development' },
                      { label: 'Cost Reduction', value: 'cost_reduction' },
                      { label: 'Quality Improvement', value: 'quality_improvement' },
                      { label: 'Innovation', value: 'innovation' },
                      { label: 'Sustainability', value: 'sustainability' },
                    ]} />
                  </Form.Item>
                  <Form.Item name="status" label="Status" initialValue="proposed">
                    <Select options={[
                      { label: 'Proposed', value: 'proposed' },
                      { label: 'Active', value: 'active' },
                      { label: 'On Hold', value: 'on_hold' },
                    ]} />
                  </Form.Item>
                  <Form.Item name="target_savings" label="Target Savings (INR)" rules={[{ type: 'number', min: 0 }]}>
                    <Input type="number" />
                  </Form.Item>
                  <Form.Item>
                    <Button type="primary" htmlType="submit" style={{ width: '100%' }}>Create Collaboration</Button>
                  </Form.Item>
                </Form>
              </Card>
            </Col>
          </Row>
        </>
      )}
    </div>
  );
}