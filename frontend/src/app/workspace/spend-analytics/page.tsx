'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import {
  DollarCircleOutlined,
  PlusOutlined,
  SearchOutlined,
  FilterOutlined,
  EllipsisOutlined,
  EditOutlined,
  DeleteOutlined,
  EyeOutlined,
  PlayCircleOutlined,
  ReloadOutlined,
  BarChartOutlined,
  LineChartOutlined,
  PieChartOutlined,
  AreaChartOutlined,
  TableOutlined,
  DownloadOutlined,
  SettingOutlined,
  CalculatorOutlined,
  PercentageOutlined,
  TrendUpOutlined,
  TrendingUpOutlined,
  TrendingDownOutlined,
  WarningOutlined,
} from '@ant-design/icons';
import {
  Card,
  Table,
  Button,
  Space,
  Dropdown,
  Menu,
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
  Tooltip,
  Popconfirm,
  Alert,
  Badge,
  Divider,
  Typography,
  Collapse,
  DatePicker,
  Radio,
  Switch,
  Progress,
  Drawer,
  List,
  Avatar,
  Statistic,
  Grid,
  Skeleton,
  Descriptions,
  Steps,
  Timeline,
} from 'antd';
import { api } from '@/lib/api';
import { formatDistanceToNow } from 'date-fns';
import { PageHeader } from '@/components/ui/page-header';
import { DataTable } from '@/components/ui/data-table';
import { ConfirmationDialog } from '@/components/ui/confirmation-dialog';
import { LoadingIndicator } from '@/components/ui/loading-indicator';

const { Title, Text, Paragraph } = Typography;
const { Panel } = Collapse;
const { RangePicker } = DatePicker;

type TabType = 'overview' | 'analytics' | 'reports' | 'alerts';

interface SpendMetric {
  id: string;
  name: string;
  value: number;
  unit: string;
  trend: 'up' | 'down' | 'stable';
  changePercent: number;
  category: string;
  period: string;
}

interface SpendCategory {
  category: string;
  spend: number;
  supplierCount: number;
  contractCoverage: number;
  maverickSpend: number;
  savingsPotential: number;
  trend: 'up' | 'down' | 'stable';
}

interface SupplierSpend {
  supplierId: string;
  supplierName: string;
  spend: number;
  orderCount: number;
  avgOrderValue: number;
  onTimeDelivery: number;
  defectRate: number;
  riskScore: number;
}

export default function SpendAnalyticsPage() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<TabType>('overview');
  const [loading, setLoading] = useState(false);
  const [metrics, setMetrics] = useState<SpendMetric[]>([]);
  const [categories, setCategories] = useState<SpendCategory[]>([]);
  const [suppliers, setSuppliers] = useState<SupplierSpend[]>([]);
  const [totalSpend, setTotalSpend] = useState(0);
  const [totalSavings, setTotalSavings] = useState(0);
  const [maverickSpend, setMaverickSpend] = useState(0);
  const [contractCoverage, setContractCoverage] = useState(0);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      // In a real implementation, these would come from API calls
      // For now, we'll use mock data
      setMetrics([
        { id: '1', name: 'Total Spend', value: 12500000, unit: 'USD', trend: 'up', changePercent: 5.2, category: 'overall', period: 'YTD' },
        { id: '2', name: 'Savings Achieved', value: 850000, unit: 'USD', trend: 'up', changePercent: 12.5, category: 'savings', period: 'YTD' },
        { id: '3', name: 'Contract Coverage', value: 78.5, unit: '%', trend: 'up', changePercent: 3.1, category: 'contracts', period: 'Current' },
        { id: '4', name: 'Maverick Spend', value: 2100000, unit: 'USD', trend: 'down', changePercent: -8.3, category: 'compliance', period: 'YTD' },
        { id: '5', name: 'Supplier Count', value: 1247, unit: '', trend: 'up', changePercent: 2.1, category: 'suppliers', period: 'Current' },
        { id: '6', name: 'Avg Order Value', value: 12500, unit: 'USD', trend: 'stable', changePercent: 0.5, category: 'operations', period: 'YTD' },
        { id: '7', name: 'Payment Terms', value: 45, unit: 'days', trend: 'up', changePercent: 4.2, category: 'finance', period: 'Current' },
        { id: '8', name: 'Diversity Spend', value: 18.5, unit: '%', trend: 'up', changePercent: 15.2, category: 'esg', period: 'YTD' },
      ]);

      setCategories([
        { category: 'IT Services', spend: 3200000, supplierCount: 45, contractCoverage: 85, maverickSpend: 120000, savingsPotential: 240000, trend: 'up' },
        { category: 'Office Supplies', spend: 1800000, supplierCount: 120, contractCoverage: 92, maverickSpend: 85000, savingsPotential: 135000, trend: 'stable' },
        { category: 'Professional Services', spend: 2500000, supplierCount: 85, contractCoverage: 72, maverickSpend: 450000, savingsPotential: 375000, trend: 'up' },
        { category: 'Manufacturing', spend: 3500000, supplierCount: 65, contractCoverage: 88, maverickSpend: 210000, savingsPotential: 280000, trend: 'down' },
        { category: 'Logistics', spend: 1500000, supplierCount: 42, contractCoverage: 95, maverickSpend: 45000, savingsPotential: 75000, trend: 'stable' },
      ]);

      setSuppliers([
        { supplierId: '1', supplierName: 'TechCorp Solutions', spend: 850000, orderCount: 45, avgOrderValue: 18888, onTimeDelivery: 96.5, defectRate: 1.2, riskScore: 15 },
        { supplierId: '2', supplierName: 'Global Logistics Inc', spend: 720000, orderCount: 120, avgOrderValue: 6000, onTimeDelivery: 94.2, defectRate: 2.1, riskScore: 22 },
        { supplierId: '3', supplierName: 'OfficePlus Supplies', spend: 650000, orderCount: 200, avgOrderValue: 3250, onTimeDelivery: 98.1, defectRate: 0.8, riskScore: 8 },
        { supplierId: '4', supplierName: 'Manufacturing Partners', spend: 1200000, orderCount: 85, avgOrderValue: 14117, onTimeDelivery: 91.5, defectRate: 3.5, riskScore: 35 },
        { supplierId: '5', supplierName: 'Consulting Group Ltd', spend: 950000, orderCount: 35, avgOrderValue: 27142, onTimeDelivery: 99.2, defectRate: 0.5, riskScore: 5 },
      ]);

      setTotalSpend(12500000);
      setTotalSavings(850000);
      setMaverickSpend(2100000);
      setContractCoverage(78.5);
    } catch (error) {
      console.error('Failed to fetch data:', error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(value);
  };

  const formatNumber = (value: number) => {
    return new Intl.NumberFormat('en-US').format(value);
  };

  const getTrendIcon = (trend: 'up' | 'down' | 'stable') => {
    switch (trend) {
      case 'up': return <TrendingUpOutlined style={{ color: '#ff4d4f' }} />;
      case 'down': return <TrendingDownOutlined style={{ color: '#52c41a' }} />;
      default: return <TrendUpOutlined style={{ color: '#faad14' }} />;
    }
  };

  const getTrendColor = (trend: 'up' | 'down' | 'stable') => {
    switch (trend) {
      case 'up': return '#ff4d4f';
      case 'down': return '#52c41a';
      default: return '#faad14';
    }
  };

  return (
    <div style={{ padding: 24, background: '#f5f5f5', minHeight: '100vh' }}>
      <PageHeader
        title="Spend Analytics"
        subtitle="Comprehensive spend analysis, savings tracking & category management"
        extra={
          <Space>
            <Button type="primary" icon={<DownloadOutlined />}>Export Report</Button>
            <Button icon={<SettingOutlined />}>Settings</Button>
          </Space>
        }
      />

      <Tabs
        activeKey={activeTab}
        onChange={setActiveTab}
        items={[
          { key: 'overview', label: <><DollarCircleOutlined /> Overview</>, children: 'Overview' },
          { key: 'analytics', label: <><BarChartOutlined /> Category Analytics</>, children: 'Category Analytics' },
          { key: 'reports', label: <><PieChartOutlined /> Reports</>, children: 'Reports' },
          { key: 'alerts', label: <><WarningOutlined /> Alerts</>, children: 'Alerts' },
        ]}
      />

      {activeTab === 'overview' && (
        <>
          <Row gutter={16} style={{ marginTop: 16 }}>
            <Col xs={24} sm={12} lg={6}>
              <Card>
                <Statistic
                  title="Total Spend (YTD)"
                  value={formatCurrency(totalSpend)}
                  prefix={<DollarCircleOutlined />}
                  valueStyle={{ fontSize: 28 }}
                />
                <div style={{ marginTop: 8, color: getTrendColor('up') }}>
                  {getTrendIcon('up')} 5.2% vs last year
                </div>
              </Card>
            </Col>
            <Col xs={24} sm={12} lg={6}>
              <Card>
                <Statistic
                  title="Savings Achieved"
                  value={formatCurrency(totalSavings)}
                  prefix={<CalculatorOutlined />}
                  valueStyle={{ fontSize: 28, color: '#52c41a' }}
                />
                <div style={{ marginTop: 8, color: '#52c41a' }}>
                  {getTrendIcon('up')} 12.5% vs target
                </div>
              </Card>
            </Col>
            <Col xs={24} sm={12} lg={6}>
              <Card>
                <Statistic
                  title="Contract Coverage"
                  value={`${contractCoverage}%`}
                  prefix={<FileTextOutlined />}
                  valueStyle={{ fontSize: 28 }}
                />
                <div style={{ marginTop: 8, color: getTrendColor('up') }}>
                  {getTrendIcon('up')} 3.1% improvement
                </div>
              </Card>
            </Col>
            <Col xs={24} sm={12} lg={6}>
              <Card>
                <Statistic
                  title="Maverick Spend"
                  value={formatCurrency(maverickSpend)}
                  prefix={<WarningOutlined />}
                  valueStyle={{ fontSize: 28, color: '#ff4d4f' }}
                />
                <div style={{ marginTop: 8, color: '#52c41a' }}>
                  {getTrendIcon('down')} 8.3% reduction
                </div>
              </Card>
            </Col>
          </Row>

          <Row gutter={16} style={{ marginTop: 16 }}>
            <Col xs={24} lg={12}>
              <Card title="Spend by Category">
                <Table
                  dataSource={categories}
                  columns={[
                    { title: 'Category', dataIndex: 'category', key: 'category', width: 150 },
                    { title: 'Spend', dataIndex: 'spend', key: 'spend', render: (v: number) => formatCurrency(v), width: 120 },
                    { title: 'Suppliers', dataIndex: 'supplierCount', key: 'supplierCount', width: 80 },
                    { title: 'Coverage', dataIndex: 'contractCoverage', key: 'contractCoverage', render: (v: number) => `${v}%`, width: 80 },
                    { title: 'Maverick', dataIndex: 'maverickSpend', key: 'maverickSpend', render: (v: number) => formatCurrency(v), width: 120 },
                    { title: 'Savings Potential', dataIndex: 'savingsPotential', key: 'savingsPotential', render: (v: number) => <span style={{ color: '#52c41a', fontWeight: 500 }}>{formatCurrency(v)}</span>, width: 130 },
                    { title: 'Trend', dataIndex: 'trend', key: 'trend', render: (t: string) => <span style={{ color: getTrendColor(t as any) }}>{getTrendIcon(t as any)} {t}</span>, width: 80 },
                  ]}
                  size="small"
                  pagination={false}
                  bordered
                />
              </Card>
            </Col>
            <Col xs={24} lg={12}>
              <Card title="Top Suppliers by Spend">
                <Table
                  dataSource={suppliers}
                  columns={[
                    { title: 'Supplier', dataIndex: 'supplierName', key: 'supplierName', width: 180 },
                    { title: 'Spend', dataIndex: 'spend', key: 'spend', render: (v: number) => formatCurrency(v), width: 120 },
                    { title: 'Orders', dataIndex: 'orderCount', key: 'orderCount', width: 70 },
                    { title: 'Avg Order', dataIndex: 'avgOrderValue', key: 'avgOrderValue', render: (v: number) => formatCurrency(v), width: 100 },
                    { title: 'OTD %', dataIndex: 'onTimeDelivery', key: 'onTimeDelivery', render: (v: number) => `${v}%`, width: 70 },
                    { title: 'Defect %', dataIndex: 'defectRate', key: 'defectRate', render: (v: number) => `${v}%`, width: 70 },
                    { title: 'Risk', dataIndex: 'riskScore', key: 'riskScore', render: (v: number) => <Tag color={v < 15 ? 'green' : v < 25 ? 'gold' : 'red'}>{v}</Tag>, width: 60 },
                  ]}
                  size="small"
                  pagination={false}
                  bordered
                />
              </Card>
            </Col>
          </Row>

          <Row gutter={16} style={{ marginTop: 16 }}>
            <Col xs={24} lg={8}>
              <Card>
                <Statistic title="Active Suppliers" value={formatNumber(1247)} prefix={<UserGroupOutlined />} />
              </Card>
            </Col>
            <Col xs={24} lg={8}>
              <Card>
                <Statistic title="Categories Managed" value={formatNumber(47)} prefix={<ShoppingCartOutlined />} />
              </Card>
            </Col>
            <Col xs={24} lg={8}>
              <Card>
                <Statistic title="Contracts Active" value={formatNumber(382)} prefix={<FileTextOutlined />} />
              </Card>
            </Col>
          </Row>
        </>
      )}

      {activeTab === 'analytics' && (
        <Card style={{ marginTop: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16 }}>
            <Title level={4}>Category Spend Analysis</Title>
            <Space>
              <Select placeholder="Time Period" style={{ width: 150 }} defaultValue="ytd">
                <Select.Option value="mtd">Month to Date</Select.Option>
                <Select.Option value="qtd">Quarter to Date</Select.Option>
                <Select.Option value="ytd">Year to Date</Select.Option>
              </Select>
              <Button type="primary" icon={<DownloadOutlined />}>Export</Button>
            </Space>
          </div>
          <Table
            dataSource={categories}
            columns={[
              { title: 'Category', dataIndex: 'category', key: 'category', width: 180 },
              { title: 'Total Spend', dataIndex: 'spend', key: 'spend', render: (v: number) => formatCurrency(v), width: 130, sorter: true },
              { title: 'Supplier Count', dataIndex: 'supplierCount', key: 'supplierCount', width: 100, sorter: true },
              { title: 'Contract Coverage', dataIndex: 'contractCoverage', key: 'contractCoverage', render: (v: number) => `${v}%`, width: 120, sorter: true },
              { title: 'Maverick Spend', dataIndex: 'maverickSpend', key: 'maverickSpend', render: (v: number) => formatCurrency(v), width: 130, sorter: true },
              { title: 'Savings Potential', dataIndex: 'savingsPotential', key: 'savingsPotential', render: (v: number) => <span style={{ color: '#52c41a', fontWeight: 500 }}>{formatCurrency(v)}</span>, width: 140, sorter: true },
              { title: 'Trend', dataIndex: 'trend', key: 'trend', render: (t: string) => <span style={{ color: getTrendColor(t as any) }}>{getTrendIcon(t as any)} {t}</span>, width: 80 },
            ]}
            pagination={{ pageSize: 20 }}
            bordered
            size="middle"
          />
        </Card>
      )}

      {activeTab === 'reports' && (
        <Card style={{ marginTop: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16 }}>
            <Title level={4}>Spend Reports</Title>
            <Button type="primary" icon={<PlusOutlined />}>Generate Report</Button>
          </div>
          <Table
            dataSource={[
              { id: '1', name: 'Monthly Spend Summary', type: 'Summary', period: 'Monthly', lastRun: '2026-11-28', status: 'Ready', size: '2.4 MB' },
              { id: '2', name: 'Category Deep Dive', type: 'Analytical', period: 'Quarterly', lastRun: '2026-11-15', status: 'Ready', size: '5.1 MB' },
              { id: '3', name: 'Supplier Performance', type: 'Operational', period: 'Monthly', lastRun: '2026-11-25', status: 'Ready', size: '3.2 MB' },
              { id: '4', name: 'Savings Tracker', type: 'Executive', period: 'Monthly', lastRun: '2026-11-20', status: 'Ready', size: '1.8 MB' },
              { id: '5', name: 'Maverick Spend Report', type: 'Compliance', period: 'Weekly', lastRun: '2026-11-27', status: 'Ready', size: '890 KB' },
            ]}
            columns={[
              { title: 'Report Name', dataIndex: 'name', key: 'name', width: 200 },
              { title: 'Type', dataIndex: 'type', key: 'type', width: 100, render: (t: string) => <Tag>{t}</Tag> },
              { title: 'Period', dataIndex: 'period', key: 'period', width: 100 },
              { title: 'Last Generated', dataIndex: 'lastRun', key: 'lastRun', width: 130 },
              { title: 'Status', dataIndex: 'status', key: 'status', width: 100, render: (s: string) => <Tag color={s === 'Ready' ? 'success' : 'processing'}>{s}</Tag> },
              { title: 'Size', dataIndex: 'size', key: 'size', width: 100 },
              { title: 'Actions', key: 'actions', width: 150, render: () => <Space><Button type="link" icon={<DownloadOutlined />}>Download</Button><Button type="link" icon={<EyeOutlined />}>View</Button></Space> },
            ]}
            pagination={{ pageSize: 10 }}
            bordered
            size="middle"
          />
        </Card>
      )}

      {activeTab === 'alerts' && (
        <Card style={{ marginTop: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16 }}>
            <Title level={4}>Spend Alerts</Title>
            <Space>
              <Select placeholder="Severity" style={{ width: 120 }} defaultValue="all">
                <Select.Option value="all">All</Select.Option>
                <Select.Option value="critical">Critical</Select.Option>
                <Select.Option value="warning">Warning</Select.Option>
                <Select.Option value="info">Info</Select.Option>
              </Select>
            </Space>
          </div>
          <Table
            dataSource={[
              { id: '1', title: 'Maverick Spend Spike', message: 'IT Services category maverick spend increased 23% this month', severity: 'warning', category: 'IT Services', date: '2026-11-28', status: 'Active' },
              { id: '2', title: 'Contract Expiring Soon', message: '3 contracts expiring within 30 days in Professional Services', severity: 'critical', category: 'Professional Services', date: '2026-11-27', status: 'Active' },
              { id: '3', title: 'Savings Target At Risk', message: 'Q4 savings target may be missed by $120K based on current trajectory', severity: 'warning', category: 'Overall', date: '2026-11-25', status: 'Active' },
              { id: '4', title: 'New Supplier Opportunity', message: 'Identified 5 potential diverse suppliers for Office Supplies category', severity: 'info', category: 'Office Supplies', date: '2026-11-24', status: 'Acknowledged' },
              { id: '5', title: 'Payment Terms Optimization', message: 'Opportunity to extend payment terms with 12 suppliers', severity: 'info', category: 'Finance', date: '2026-11-22', status: 'Active' },
            ]}
            columns={[
              { title: 'Alert', dataIndex: 'title', key: 'title', width: 180 },
              { title: 'Message', dataIndex: 'message', key: 'message', width: 300 },
              { title: 'Severity', dataIndex: 'severity', key: 'severity', width: 100, render: (s: string) => <Tag color={s === 'critical' ? 'red' : s === 'warning' ? 'orange' : 'blue'}>{s}</Tag> },
              { title: 'Category', dataIndex: 'category', key: 'category', width: 150 },
              { title: 'Date', dataIndex: 'date', key: 'date', width: 120 },
              { title: 'Status', dataIndex: 'status', key: 'status', width: 120, render: (s: string) => <Tag color={s === 'Active' ? 'processing' : 'success'}>{s}</Tag> },
              { title: 'Actions', key: 'actions', width: 150, render: () => <Space><Button type="link" size="small">View</Button><Button type="link" size="small">Acknowledge</Button></Space> },
            ]}
            pagination={{ pageSize: 10 }}
            bordered
            size="middle"
          />
        </Card>
      )}
    </div>
  );
}

import { FileTextOutlined, UserGroupOutlined, ShoppingCartOutlined } from '@ant-design/icons';