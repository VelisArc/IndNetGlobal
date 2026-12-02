'use client';

import { useState, useEffect, useCallback } from 'react';
import {
  DollarCircle,
  BarChart3,
  Warning,
  Play,
  RefreshCw,
  Plus,
  ShieldCheck,
  TrendingUp,
  TrendingDown,
  Users,
  ClipboardList,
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
  Statistic,
  Skeleton,
} from 'antd';
import { format } from 'date-fns';
import { api, siListAnalyses, siListInsights, siListModels, siListPredictions, siGetExecutiveSummary, siRunAnalysis, siQuickMaverickAnalysis, siTrainModel, siUpdateInsightStatus } from '@/lib/api';
import { PageHeader } from '@/components/ui/page-header';

const { Title, Text, Paragraph } = Typography;
const { Panel } = Collapse;
const { RangePicker } = DatePicker;

const orgId = typeof localStorage !== 'undefined' ? localStorage.getItem('organization_id') || '' : '';

interface SpendAnalysis {
  id: string;
  analysis_type: string;
  period_start: string;
  period_end: string;
  status: string;
  filters?: Record<string, any>;
  results?: Record<string, any>;
  insights?: any[];
  created_at: string;
}

interface SpendInsight {
  id: string;
  type: string;
  title: string;
  description?: string | null;
  priority: string;
  status: 'open' | 'in_progress' | 'resolved' | 'dismissed';
  potential_savings?: number | null;
  created_at: string;
}

interface SpendModel {
  id: string;
  name: string;
  model_type: string;
  status: string;
  accuracy?: number | null;
  trained_at?: string | null;
}

interface SpendPrediction {
  id: string;
  entity_type: string;
  entity_id: string;
  entity_name?: string | null;
  predicted_value?: number | null;
  confidence?: number | null;
  prediction_date?: string | null;
}

interface ExecSummary {
  total_spend: number;
  total_savings: number;
  maverick_spend: number;
  contract_coverage: number;
  category_count: number;
  supplier_count: number;
  top_savings_opportunities: Array<{ category: string; savings: number; action: string }>;
}

interface CategorySpend {
  category: string;
  spend: number;
  supplier_count: number;
  contract_coverage: number;
  maverick_spend: number;
  savings_potential: number;
}

export default function AdvancedSpendIntelligencePage() {
  const [activeTab, setActiveTab] = useState<'overview' | 'analysis' | 'insights' | 'models'>('overview');
  const [loading, setLoading] = useState(false);
  const [analyses, setAnalyses] = useState<SpendAnalysis[]>([]);
  const [insights, setInsights] = useState<SpendInsight[]>([]);
  const [models, setModels] = useState<SpendModel[]>([]);
  const [predictions, setPredictions] = useState<SpendPrediction[]>([]);
  const [summary, setSummary] = useState<ExecSummary | null>(null);
  const [periodStart, setPeriodStart] = useState<string>('');
  const [periodEnd, setPeriodEnd] = useState<string>('');
  const [categorySpend, setCategorySpend] = useState<CategorySpend[]>([]);

  const fetchAnalyses = useCallback(async () => {
    if (!orgId) return;
    try {
      const data = await siListAnalyses(orgId);
      setAnalyses(data);
    } catch (err) {
      console.error('Failed to load analyses:', err);
    }
  }, [orgId]);

  const fetchInsights = useCallback(async () => {
    if (!orgId) return;
    try {
      const data = await siListInsights(orgId);
      setInsights(data);
    } catch (err) {
      console.error('Failed to load insights:', err);
    }
  }, [orgId]);

  const fetchModels = useCallback(async () => {
    if (!orgId) return;
    try {
      const data = await siListModels(orgId);
      setModels(data);
    } catch (err) {
      console.error('Failed to load models:', err);
    }
  }, [orgId]);

  const fetchPredictions = useCallback(async () => {
    if (!orgId) return;
    try {
      const data = await siListPredictions(orgId);
      setPredictions(data);
    } catch (err) {
      console.error('Failed to load predictions:', err);
    }
  }, [orgId]);

  const fetchSummary = useCallback(async () => {
    if (!orgId) return;
    try {
      const data = await siGetExecutiveSummary(orgId);
      setSummary(data);
    } catch (err) {
      console.error('Failed to load summary:', err);
    }
  }, [orgId]);

  const runAnalysis = async () => {
    if (!periodStart || !periodEnd) {
      alert('Please select a period');
      return;
    }
    setLoading(true);
    try {
      await siRunAnalysis(orgId, {
        analysisType: 'COMPREHENSIVE',
        periodStart,
        periodEnd,
        filters: {},
      });
      await fetchAnalyses();
      await fetchInsights();
      await fetchSummary();
    } catch (err) {
      console.error('Failed to run analysis:', err);
    } finally {
      setLoading(false);
    }
  };

  const quickMaverick = async () => {
    if (!periodStart || !periodEnd) return;
    setLoading(true);
    try {
      await siQuickMaverickAnalysis(orgId, { periodStart, periodEnd });
      await fetchInsights();
      await fetchSummary();
    } catch (err) {
      console.error('Failed:', err);
    } finally {
      setLoading(false);
    }
  };

  const trainModel = async (id: string) => {
    await siTrainModel(orgId, id);
    await fetchModels();
  };

  const resolveInsight = async (id: string) => {
    await siUpdateInsightStatus(orgId, id, { status: 'resolved' });
    await fetchInsights();
  };

  const trendIcon = (t: string) => {
    if (t === 'up') return <TrendingUp style={{ color: '#ff4d4f' }} />;
    if (t === 'down') return <TrendingDown style={{ color: '#52c41a' }} />;
    return <span style={{ color: '#faad14' }}>\u2194</span>;
  };

  useEffect(() => {
    const now = new Date();
    const start = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);
    setPeriodStart(format(start, 'yyyy-MM-dd'));
    setPeriodEnd(format(now, 'yyyy-MM-dd'));
    fetchAnalyses();
    fetchInsights();
    fetchModels();
    fetchPredictions();
    fetchSummary();
  }, [fetchAnalyses, fetchInsights, fetchModels, fetchPredictions, fetchSummary]);

  return (
    <div style={{ padding: 24, background: '#f5f5f5', minHeight: '100vh' }}>
      <PageHeader
        title="Advanced Spend Intelligence"
        subtitle="ML-powered spend analysis, maverick detection, savings tracking & predictive insights"
        extra={
          <Space>
            <Button type="primary" icon={<RefreshCw />} disabled={loading} onClick={runAnalysis}>
              {loading ? 'Running...' : 'Run Analysis'}
            </Button>
            <Button icon={<Plus />}>New Model</Button>
          </Space>
        }
      />

      {loading && <Spin />}

      {/* Executive Summary Cards */}
      <Row gutter={16} style={{ marginBottom: 24 }}>
        <Col xs={24} sm={12} lg={6}>
          <Card>
            <Statistic
              title="Total Spend (Period)"
              value={summary ? new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(summary.total_spend) : '--'}
              prefix={<DollarCircle />}
              valueStyle={{ fontSize: 28 }}
            />
            <div style={{ marginTop: 8, fontSize: 12, color: '#666' }}>
              {trendIcon('up')} 5.2% vs last period
            </div>
          </Card>
        </Col>
        <Col xs={24} sm={12} lg={6}>
          <Card>
            <Statistic
              title="Savings Achieved"
              value={summary ? new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(summary.total_savings) : '--'}
              prefix={<ShieldCheck />}
              valueStyle={{ fontSize: 28, color: '#52c41a' }}
            />
            <div style={{ marginTop: 8, color: '#52c41a', fontSize: 12 }}>
              {trendIcon('up')} 12.5% vs target
            </div>
          </Card>
        </Col>
        <Col xs={24} sm={12} lg={6}>
          <Card>
            <Statistic
              title="Maverick Spend"
              value={summary ? new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(summary.maverick_spend) : '--'}
              prefix={<Warning />}
              valueStyle={{ fontSize: 28, color: '#ff4d4f' }}
            />
            <div style={{ marginTop: 8, color: '#52c41a', fontSize: 12 }}>
              {trendIcon('down')} 8.3% reduction
            </div>
          </Card>
        </Col>
        <Col xs={24} sm={12} lg={6}>
          <Card>
            <Statistic
              title="Contract Coverage"
              value={summary ? `${summary.contract_coverage}%` : '--'}
              prefix={<ClipboardList />}
              valueStyle={{ fontSize: 28 }}
            />
            <div style={{ marginTop: 8, fontSize: 12, color: '#666' }}>
              {trendIcon('up')} 3.1% improvement
            </div>
          </Card>
        </Col>
      </Row>

      <Tabs
        activeKey={activeTab}
        onChange={setActiveTab}
        items={[
          { key: 'overview', label: <><BarChart3 /> Overview</>, children: 'Overview' },
          { key: 'analysis', label: <><Play /> Analysis</>, children: 'Spend Analysis' },
          { key: 'insights', label: <><ShieldCheck /> Insights</>, children: 'Savings Insights' },
          { key: 'models', label: <><Users /> ML Models</>, children: 'ML Models' },
        ]}
      />

      {activeTab === 'overview' && (
        <>
          <Row gutter={16} style={{ marginTop: 16 }}>
            <Col xs={24} lg={16}>
              <Card title="Spend by Category">
                <div style={{ padding: 16 }}>
                  <RangePicker
                    onChange={[periodStart, periodEnd] as any}
                    onOk={() => {
                      if (periodStart && periodEnd) {
                        setPeriodStart(format(new Date(periodStart), 'yyyy-MM-dd'));
                        setPeriodEnd(format(new Date(periodEnd), 'yyyy-MM-dd'));
                      }
                    }}
                    style={{ marginBottom: 16, width: '100%' }}
                  />
                  <Button type="primary" icon={<Play />} onClick={runAnalysis} disabled={loading} style={{ marginBottom: 16, width: '100%' }}>
                    {loading ? 'Analyzing...' : 'Run Spend Analysis'}
                  </Button>
                  {categorySpend.length > 0 ? (
                    <Table
                      dataSource={categorySpend}
                      columns={[
                        { title: 'Category', dataIndex: 'category', key: 'category', width: 180 },
                        { title: 'Spend', dataIndex: 'spend', key: 'spend', width: 140, render: (v: number) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(v) },
                        { title: 'Suppliers', dataIndex: 'supplier_count', key: 'supplier_count', width: 100 },
                        { title: 'Coverage', dataIndex: 'contract_coverage', key: 'contract_coverage', width: 110, render: (v: number) => `${v}%` },
                        { title: 'Maverick', dataIndex: 'maverick_spend', key: 'maverick_spend', width: 140, render: (v: number) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(v) },
                        { title: 'Savings Potential', dataIndex: 'savings_potential', key: 'savings_potential', width: 150, render: (v: number) => <span style={{ color: '#52c41a', fontWeight: 600 }}>{new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(v)}</span> },
                      ]}
                      size="small"
                      pagination={false}
                      bordered
                    />
                  ) : (
                    <Empty description="Run spend analysis to see category breakdown" />
                  )}
                </div>
              </Card>
            </Col>
            <Col xs={24} lg={8}>
              <Card title="Quick Analysis">
                <div style={{ padding: 16 }}>
                  <Text type="secondary" style={{ fontSize: 12, marginBottom: 8 }}>Period</Text>
                  <RangePicker
                    onChange={[periodStart, periodEnd] as any}
                    style={{ marginBottom: 12, width: '100%' }}
                  />
                  <Button type="primary" icon={<Warning />} onClick={quickMaverick} disabled={loading} style={{ width: '100%', marginBottom: 8 }}>
                    Maverick Spend Analysis
                  </Button>
                  <Button icon={<TrendingDown />} onClick={() => {}} style={{ width: '100%', marginBottom: 8 }}>
                    Tail Spend Analysis
                  </Button>
                  <Button icon={<Users />} onClick={() => {}} style={{ width: '100%' }}>
                    Supplier Consolidation
                  </Button>
                </div>
              </Card>
              <Card title="Top Savings Opportunities" style={{ marginTop: 16 }}>
                {summary?.top_savings_opportunities?.length ? (
                  <Table
                    dataSource={summary.top_savings_opportunities}
                    columns={[
                      { title: 'Category', dataIndex: 'category', key: 'category', width: 120 },
                      { title: 'Savings', dataIndex: 'savings', key: 'savings', width: 120, render: (v: number) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(v) },
                      { title: 'Action', dataIndex: 'action', key: 'action', width: 200 },
                    ]}
                    size="small"
                    pagination={false}
                    bordered
                  />
                ) : (
                  <Empty description="Run analysis to surface opportunities" />
                )}
              </Card>
            </Col>
          </Row>
        </>
      )}

      {activeTab === 'analysis' && (
        <Card title="Spend Analyses" style={{ marginTop: 16 }}>
          <Table
            dataSource={analyses}
            columns={[
              { title: 'ID', dataIndex: 'id', key: 'id', width: 100 },
              { title: 'Type', dataIndex: 'analysis_type', key: 'type', width: 140 },
              { title: 'Period', dataIndex: 'period_start', key: 'period', width: 180, render: (s: string, record: any) => `${s} to ${record.period_end}` },
              { title: 'Status', dataIndex: 'status', key: 'status', width: 100, render: (s: string) => <Tag color={s === 'completed' ? 'success' : s === 'running' ? 'processing' : 'default'}>{s}</Tag> },
              { title: 'Created', dataIndex: 'created_at', key: 'created', width: 140 },
              { title: 'Actions', key: 'actions', width: 120, render: () => <Space><Button size="small">View</Button><Button size="small" type="link">Delete</Button></Space> },
            ]}
            size="middle"
            bordered
          />
        </Card>
      )}

      {activeTab === 'insights' && (
        <>
          <Row gutter={16} style={{ marginTop: 16 }}>
            <Col xs={24} lg={16}>
              <Card title="Spend Insights">
                <Table
                  dataSource={insights}
                  columns={[
                    { title: 'Title', dataIndex: 'title', key: 'title', width: 220 },
                    { title: 'Type', dataIndex: 'type', key: 'type', width: 120 },
                    { title: 'Priority', dataIndex: 'priority', key: 'priority', width: 100, render: (s: string) => <Tag color={s === 'high' ? 'error' : s === 'medium' ? 'warning' : 'blue'}>{s}</Tag> },
                    { title: 'Status', dataIndex: 'status', key: 'status', width: 100, render: (s: string) => <Tag color={s === 'resolved' ? 'success' : s === 'in_progress' ? 'processing' : 'default'}>{s}</Tag> },
                    { title: 'Potential Savings', dataIndex: 'potential_savings', key: 'savings', width: 140, render: (v: number | null) => v ? new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(v) : '--' },
                    {
                      title: 'Actions',
                      key: 'actions',
                      width: 140,
                      render: (_, record: SpendInsight) => (
                        <Space>
                          {record.status !== 'resolved' && <Button type="primary" size="small" onClick={() => resolveInsight(record.id)}>Resolve</Button>}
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
            <Col xs={24} lg={8}>
              <Card title="Insights by Status">
                <Table
                  dataSource={[
                    { status: 'Open', count: insights.filter((i) => i.status === 'open').length },
                    { status: 'In Progress', count: insights.filter((i) => i.status === 'in_progress').length },
                    { status: 'Resolved', count: insights.filter((i) => i.status === 'resolved').length },
                  ]}
                  columns={[
                    { title: 'Status', dataIndex: 'status', key: 'status', width: 120 },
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

      {activeTab === 'models' && (
        <>
          <Row gutter={16} style={{ marginTop: 16 }}>
            <Col xs={24} lg={16}>
              <Card title="ML Models">
                <Table
                  dataSource={models}
                  columns={[
                    { title: 'Name', dataIndex: 'name', key: 'name', width: 180 },
                    { title: 'Type', dataIndex: 'model_type', key: 'type', width: 140 },
                    { title: 'Status', dataIndex: 'status', key: 'status', width: 100, render: (s: string) => <Tag color={s === 'active' ? 'success' : s === 'training' ? 'processing' : 'default'}>{s}</Tag> },
                    { title: 'Accuracy', dataIndex: 'accuracy', key: 'accuracy', width: 100, render: (v: number | null) => v ? `${(v * 100).toFixed(1)}%` : '--' },
                    { title: 'Trained', dataIndex: 'trained_at', key: 'trained', width: 140 },
                    {
                      title: 'Actions',
                      key: 'actions',
                      width: 140,
                      render: (_, record: SpendModel) => (
                        <Space>
                          {record.status !== 'training' && <Button type="primary" size="small" onClick={() => trainModel(record.id)}>Train</Button>}
                          <Button size="small">Predict</Button>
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
              <Card title="Recent Predictions">
                {predictions.length > 0 ? (
                  <Table
                    dataSource={predictions}
                    columns={[
                      { title: 'Entity', dataIndex: 'entity_name', key: 'name', width: 150 },
                      { title: 'Type', dataIndex: 'entity_type', key: 'type', width: 100 },
                      { title: 'Predicted Value', dataIndex: 'predicted_value', key: 'value', width: 120, render: (v: number | null) => v ? new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(v) : '--' },
                      { title: 'Confidence', dataIndex: 'confidence', key: 'conf', width: 100, render: (v: number | null) => v ? `${(v * 100).toFixed(0)}%` : '--' },
                    ]}
                    size="small"
                    pagination={false}
                    bordered
                  />
                ) : (
                  <Empty description="No predictions available. Train a model first." />
                )}
              </Card>
            </Col>
          </Row>
        </>
      )}
    </div>
  );
}