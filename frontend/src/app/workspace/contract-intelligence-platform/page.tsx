'use client';

import { useState, useEffect, useCallback } from 'react';
import {
  FileText,
  Brain,
  Play,
  RefreshCw,
  Plus,
  ShieldAlert,
  TrendingUp,
  Users,
  Wallet,
  Clock,
  FileSignature,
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
  Progress,
  Statistic,
  Skeleton,
} from 'antd';
import { api, cipListContracts, cipListClauses, cipGetDashboard, cipCreateContract, cipExtractClauses, cipReviewClause } from '@/lib/api';
import { PageHeader } from '@/components/ui/page-header';

const { Title, Text, Paragraph } = Typography;
const { Panel } = Collapse;

const orgId = typeof localStorage !== 'undefined' ? localStorage.getItem('organization_id') || '' : '';

interface CipContract {
  id: string;
  contract_name: string;
  contract_type?: string | null;
  supplier_name?: string | null;
  status: string;
  total_value?: number | null;
  currency?: string | null;
  effective_from?: string | null;
  effective_to?: string | null;
  created_at: string;
}

interface CipClause {
  id: string;
  contract_id: string;
  contract_name?: string | null;
  category: string;
  clause_type: string;
  risk_level: string;
  risk_score: number;
  confidence_score: number;
  status: string;
  suggested_revision?: string | null;
  created_at: string;
}

interface CipDashboard {
  total_contracts: number;
  high_risk_clauses: number;
  critical_clauses: number;
  unreviewed_clauses: number;
  avg_risk_score: number;
  by_category: Record<string, number>;
  by_risk: Record<string, number>;
  recent_clauses: CipClause[];
}

export default function ContractIntelligencePlatformPage() {
  const [activeTab, setActiveTab] = useState<'overview' | 'contracts' | 'clauses'>('overview');
  const [loading, setLoading] = useState(false);
  const [contracts, setContracts] = useState<CipContract[]>([]);
  const [clauses, setClauses] = useState<CipClause[]>([]);
  const [dashboard, setDashboard] = useState<CipDashboard | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [form] = Form.useForm();

  const fetchContracts = useCallback(async () => {
    if (!orgId) return;
    try {
      const data = await cipListContracts(orgId);
      setContracts(data);
    } catch (err) {
      console.error('Failed to load contracts:', err);
    }
  }, [orgId]);

  const fetchClauses = useCallback(async () => {
    if (!orgId) return;
    try {
      const data = await cipListClauses(orgId);
      setClauses(data);
    } catch (err) {
      console.error('Failed to load clauses:', err);
    }
  }, [orgId]);

  const fetchDashboard = useCallback(async () => {
    if (!orgId) return;
    try {
      const data = await cipGetDashboard(orgId);
      setDashboard(data);
    } catch (err) {
      console.error('Failed to load dashboard:', err);
    }
  }, [orgId]);

  const createContract = async () => {
    try {
      await cipCreateContract(orgId, form.getFieldsValue());
      await fetchContracts();
      setModalOpen(false);
      form.resetFields();
    } catch (err) {
      console.error('Failed to create contract:', err);
    }
  };

  const extractClauses = async (contractId: string) => {
    setLoading(true);
    try {
      const contract = contracts.find((c) => c.id === contractId);
      await cipExtractClauses(orgId, {
        contract_id: contractId,
        contract_name: contract?.contract_name || '',
        contract_text: '',
        method: 'nlp',
      });
      await fetchClauses();
    } catch (err) {
      console.error('Failed to extract clauses:', err);
    } finally {
      setLoading(false);
    }
  };

  const reviewClause = async (id: string, data: { status: string; risk_level?: string; risk_score?: number; review_notes?: string; suggested_revision?: string }) => {
    await cipReviewClause(orgId, id, data);
    await fetchClauses();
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
    fetchContracts();
    fetchClauses();
    fetchDashboard();
  }, [fetchContracts, fetchClauses, fetchDashboard]);

  return (
    <div style={{ padding: 24, background: '#f5f5f5', minHeight: '100vh' }}>
      <PageHeader
        title="Contract Intelligence Platform"
        subtitle="NLP-based clause extraction, risk scoring, compliance monitoring, and contract lifecycle intelligence"
        extra={
          <Space>
            <Button type="primary" icon={<Plus />} onClick={() => setModalOpen(true)}>New Contract</Button>
            <Button icon={<RefreshCw />} onClick={() => { fetchContracts(); fetchClauses(); fetchDashboard(); }}>Refresh</Button>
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
                  title="Total Contracts"
                  value={dashboard?.total_contracts || contracts.length}
                  prefix={<FileText />}
                  valueStyle={{ fontSize: 32, fontWeight: 'bold' }}
                />
              </Card>
            </Col>
            <Col xs={24} sm={12} lg={6}>
              <Card>
                <Statistic
                  title="High Risk Clauses"
                  value={dashboard?.high_risk_clauses || clauses.filter((c) => c.risk_level === 'high' || c.risk_level === 'critical').length}
                  prefix={<ShieldAlert />}
                  valueStyle={{ fontSize: 32, fontWeight: 'bold', color: '#ff4d4f' }}
                />
              </Card>
            </Col>
            <Col xs={24} sm={12} lg={6}>
              <Card>
                <Statistic
                  title="Critical Clauses"
                  value={dashboard?.critical_clauses || clauses.filter((c) => c.risk_level === 'critical').length}
                  prefix={<ShieldAlert />}
                  valueStyle={{ fontSize: 32, fontWeight: 'bold', color: '#cf1322' }}
                />
              </Card>
            </Col>
            <Col xs={24} sm={12} lg={6}>
              <Card>
                <Statistic
                  title="Unreviewed Clauses"
                  value={dashboard?.unreviewed_clauses || clauses.filter((c) => c.status !== 'reviewed').length}
                  prefix={<Clock />}
                  valueStyle={{ fontSize: 32, fontWeight: 'bold' }}
                />
              </Card>
            </Col>
          </Row>

          <Row gutter={16}>
            <Col xs={24} lg={12}>
              <Card title="Clauses by Risk Level">
                <Table
                  dataSource={[
                    { level: 'Critical', count: clauses.filter((c) => c.risk_level === 'critical').length, color: '#cf1322' },
                    { level: 'High', count: clauses.filter((c) => c.risk_level === 'high').length, color: '#ff4d4f' },
                    { level: 'Medium', count: clauses.filter((c) => c.risk_level === 'medium').length, color: '#faad14' },
                    { level: 'Low', count: clauses.filter((c) => c.risk_level === 'low').length, color: '#52c41a' },
                  ]}
                  columns={[
                    { title: 'Risk Level', dataIndex: 'level', key: 'level', width: 120 },
                    { title: 'Count', dataIndex: 'count', key: 'count', width: 100 },
                    { title: 'Distribution', dataIndex: 'count', key: 'dist', width: 200, render: (v: number) => <Progress percent={Math.min(100, (v / Math.max(1, clauses.length)) * 100)} showInfo={false} /> },
                  ]}
                  size="small"
                  pagination={false}
                  bordered
                />
              </Card>
            </Col>
            <Col xs={24} lg={12}>
              <Card title="Clauses by Category">
                <Table
                  dataSource={[
                    { category: 'Legal & Compliance', count: clauses.filter((c) => c.category === 'Legal').length },
                    { category: 'Pricing & Payment', count: clauses.filter((c) => c.category === 'Pricing').length },
                    { category: 'Termination', count: clauses.filter((c) => c.category === 'Termination').length },
                    { category: 'IP & Confidentiality', count: clauses.filter((c) => c.category === 'IP').length },
                    { category: 'Liability', count: clauses.filter((c) => c.category === 'Liability').length },
                  ]}
                  columns={[
                    { title: 'Category', dataIndex: 'category', key: 'category', width: 180 },
                    { title: 'Count', dataIndex: 'count', key: 'count', width: 100 },
                  ]}
                  size="small"
                  pagination={false}
                  bordered
                />
              </Card>
            </Col>
          </Row>
        </>
      )}

      {activeTab === 'contracts' && (
        <>
          <Row gutter={16} style={{ marginTop: 16 }}>
            <Col xs={24} lg={16}>
              <Card title="Contract Library">
                <Table
                  dataSource={contracts}
                  columns={[
                    { title: 'Contract Name', dataIndex: 'contract_name', key: 'name', width: 200 },
                    { title: 'Type', dataIndex: 'contract_type', key: 'type', width: 120 },
                    { title: 'Supplier', dataIndex: 'supplier_name', key: 'supplier', width: 150 },
                    { title: 'Status', dataIndex: 'status', key: 'status', width: 100, render: (s: string) => <Tag color={s === 'active' ? 'success' : s === 'expired' ? 'error' : 'processing'}>{s}</Tag> },
                    { title: 'Value', dataIndex: 'total_value', key: 'value', width: 120, render: (v: number | null) => v ? new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(v) : '--' },
                    {
                      title: 'Actions',
                      key: 'actions',
                      width: 140,
                      render: (_, record: CipContract) => (
                        <Space>
                          <Button type="primary" size="small" onClick={() => extractClauses(record.id)}>Extract Clauses</Button>
                          <Button size="small">View</Button>
                        </Space>
                      ),
                    },
                  ]}
                  size="middle"
                  bordered
                />
              </Card>
            </Col>
            <Col xs={24} lg={8}>
              <Card style={{ height: '100%' }}>
                <Text type="secondary" style={{ fontSize: 12, marginBottom: 8 }}>Add Contract</Text>
                <Form layout="vertical" form={form} onFinish={createContract}>
                  <Form.Item name="contract_name" label="Contract Name" rules={[{ required: true }]}>
                    <Input />
                  </Form.Item>
                  <Form.Item name="contract_type" label="Contract Type" rules={[{ required: true }]}>
                    <Select options={[
                      { label: 'Purchase Agreement', value: 'purchase' },
                      { label: 'Service Agreement', value: 'service' },
                      { label: 'NDA', value: 'nda' },
                      { label: 'Master Agreement', value: 'master' },
                      { label: 'SOW', value: 'sow' },
                    ]} />
                  </Form.Item>
                  <Form.Item name="supplier_name" label="Supplier Name">
                    <Input />
                  </Form.Item>
                  <Form.Item name="status" label="Status" initialValue="active">
                    <Select options={[
                      { label: 'Active', value: 'active' },
                      { label: 'Draft', value: 'draft' },
                      { label: 'Expired', value: 'expired' },
                      { label: 'Renewed', value: 'renewed' },
                    ]} />
                  </Form.Item>
                  <Form.Item name="total_value" label="Total Value (INR)" rules={[{ type: 'number', min: 0 }]}>
                    <Input type="number" />
                  </Form.Item>
                  <Form.Item>
                    <Button type="primary" htmlType="submit" style={{ width: '100%' }}>Add Contract</Button>
                  </Form.Item>
                </Form>
              </Card>
            </Col>
          </Row>
        </>
      )}

      {activeTab === 'clauses' && (
        <Card title="Extracted Clauses" style={{ marginTop: 16 }}>
          <Table
            dataSource={clauses}
            columns={[
              { title: 'Contract', dataIndex: 'contract_name', key: 'contract', width: 160 },
              { title: 'Category', dataIndex: 'category', key: 'category', width: 120 },
              { title: 'Clause Type', dataIndex: 'clause_type', key: 'type', width: 120 },
              { title: 'Risk Score', dataIndex: 'risk_score', key: 'score', width: 100, render: (v: number) => <Progress percent={v} showInfo={false} /> },
              { title: 'Risk Level', dataIndex: 'risk_level', key: 'level', width: 100, render: (s: string) => <Tag color={riskColor(s)}>{s}</Tag> },
              { title: 'Confidence', dataIndex: 'confidence_score', key: 'conf', width: 100, render: (v: number) => `${(v * 100).toFixed(0)}%` },
              { title: 'Status', dataIndex: 'status', key: 'status', width: 100, render: (s: string) => <Tag color={s === 'reviewed' ? 'success' : s === 'pending_review' ? 'warning' : 'default'}>{s}</Tag> },
              {
                title: 'Actions',
                key: 'actions',
                width: 150,
                render: (_, record: CipClause) => (
                  <Space>
                    <Button type="primary" size="small" onClick={() => reviewClause(record.id, { status: 'reviewed' })}>Review</Button>
                    <Button size="small">Edit</Button>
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