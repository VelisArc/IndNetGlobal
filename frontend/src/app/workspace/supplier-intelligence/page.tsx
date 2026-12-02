'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import {
  UserGroupOutlined,
  PlusOutlined,
  SearchOutlined,
  FilterOutlined,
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
  WarningOutlined,
  CheckCircleOutlined,
  CloseCircleOutlined,
  ExclamationCircleOutlined,
  SafetyOutlined,
  TrophyOutlined,
  DashboardOutlined,
  BulbOutlined,
  FlagOutlined,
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

type TabType = 'overview' | 'suppliers' | 'performance' | 'risk' | 'recommendations';

interface Supplier {
  id: string;
  name: string;
  category: string;
  spend: number;
  performanceScore: number;
  riskScore: number;
  financialHealth: number;
  operationalMetrics: {
    onTimeDelivery: number;
    defectRate: number;
    leadTime: number;
    capacityUtilization: number;
  };
  complianceStatus: {
    certifications: number;
    auditScore: number;
    violations: number;
  };
  sustainabilityScore: number;
  innovationScore: number;
  relationshipStrength: number;
  status: 'strategic' | 'preferred' | 'approved' | 'conditional' | 'phased_out';
  recommendations: string[];
}

const statusColors: Record<string, string> = {
  strategic: 'gold',
  preferred: 'blue',
  approved: 'green',
  conditional: 'orange',
  phased_out: 'red',
};

const statusLabels: Record<string, string> = {
  strategic: 'Strategic',
  preferred: 'Preferred',
  approved: 'Approved',
  conditional: 'Conditional',
  phased_out: 'Phased Out',
};

export default function SupplierIntelligencePage() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<TabType>('overview');
  const [loading, setLoading] = useState(false);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [totalSuppliers, setTotalSuppliers] = useState(0);
  const [strategicCount, setStrategicCount] = useState(0);
  const [highRiskCount, setHighRiskCount] = useState(0);
  const [avgPerformance, setAvgPerformance] = useState(0);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      // Mock data
      const mockSuppliers: Supplier[] = [
        {
          id: '1',
          name: 'TechCorp Solutions',
          category: 'IT Services',
          spend: 850000,
          performanceScore: 94.5,
          riskScore: 15,
          financialHealth: 88,
          operationalMetrics: { onTimeDelivery: 96.5, defectRate: 1.2, leadTime: 5, capacityUtilization: 85 },
          complianceStatus: { certifications: 5, auditScore: 92, violations: 0 },
          sustainabilityScore: 82,
          innovationScore: 91,
          relationshipStrength: 95,
          status: 'strategic',
          recommendations: ['Expand contract scope', 'Joint innovation program', 'Long-term partnership'],
        },
        {
          id: '2',
          name: 'Global Logistics Inc',
          category: 'Logistics',
          spend: 720000,
          performanceScore: 87.2,
          riskScore: 22,
          financialHealth: 75,
          operationalMetrics: { onTimeDelivery: 94.2, defectRate: 2.1, leadTime: 3, capacityUtilization: 92 },
          complianceStatus: { certifications: 3, auditScore: 85, violations: 1 },
          sustainabilityScore: 78,
          innovationScore: 72,
          relationshipStrength: 82,
          status: 'preferred',
          recommendations: ['Improve defect rate', 'Diversify routes', 'Sustainability initiative'],
        },
        {
          id: '3',
          name: 'OfficePlus Supplies',
          category: 'Office Supplies',
          spend: 650000,
          performanceScore: 91.8,
          riskScore: 8,
          financialHealth: 92,
          operationalMetrics: { onTimeDelivery: 98.1, defectRate: 0.8, leadTime: 2, capacityUtilization: 78 },
          complianceStatus: { certifications: 4, auditScore: 96, violations: 0 },
          sustainabilityScore: 85,
          innovationScore: 68,
          relationshipStrength: 88,
          status: 'preferred',
          recommendations: ['Consolidate orders', 'Green packaging program'],
        },
        {
          id: '4',
          name: 'Manufacturing Partners',
          category: 'Manufacturing',
          spend: 1200000,
          performanceScore: 76.5,
          riskScore: 35,
          financialHealth: 65,
          operationalMetrics: { onTimeDelivery: 91.5, defectRate: 3.5, leadTime: 14, capacityUtilization: 88 },
          complianceStatus: { certifications: 2, auditScore: 72, violations: 3 },
          sustainabilityScore: 58,
          innovationScore: 62,
          relationshipStrength: 70,
          status: 'conditional',
          recommendations: ['Quality improvement plan', 'Financial monitoring', 'Alternative sourcing'],
        },
        {
          id: '4',
          name: 'Consulting Group Ltd',
          category: 'Professional Services',
          spend: 950000,
          performanceScore: 96.2,
          riskScore: 5,
          financialHealth: 95,
          operationalMetrics: { onTimeDelivery: 99.2, defectRate: 0.5, leadTime: 1, capacityUtilization: 65 },
          complianceStatus: { certifications: 6, auditScore: 98, violations: 0 },
          sustainabilityScore: 90,
          innovationScore: 88,
          relationshipStrength: 98,
          status: 'strategic',
          recommendations: ['Strategic advisory retainer', 'Knowledge sharing program'],
        },
      ];

      setSuppliers(mockSuppliers);
      setTotalSuppliers(mockSuppliers.length);
      setStrategicCount(mockSuppliers.filter(s => s.status === 'strategic').length);
      setHighRiskCount(mockSuppliers.filter(s => s.riskScore > 25).length);
      setAvgPerformance(Math.round(mockSuppliers.reduce((sum, s) => sum + s.performanceScore, 0) / mockSuppliers.length * 10) / 10);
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

  const getRiskColor = (score: number) => {
    if (score < 15) return 'green';
    if (score < 25) return 'gold';
    return 'red';
  };

  const getPerformanceColor = (score: number) => {
    if (score >= 90) return 'green';
    if (score >= 80) return 'blue';
    if (score >= 70) return 'gold';
    return 'red';
  };

  return (
    <div style={{ padding: 24, background: '#f5f5f5', minHeight: '100vh' }}>
      <PageHeader
        title="Supplier Intelligence"
        subtitle="Performance monitoring, risk assessment & strategic supplier management"
        extra={
          <Space>
            <Button type="primary" icon={<PlusOutlined />}>Add Supplier</Button>
            <Button icon={<DownloadOutlined />}>Export</Button>
            <Button icon={<SettingOutlined />}>Settings</Button>
          </Space>
        }
      />

      <Tabs
        activeKey={activeTab}
        onChange={setActiveTab}
        items={[
          { key: 'overview', label: <><DashboardOutlined /> Overview</>, children: 'Overview' },
          { key: 'suppliers', label: <><UserGroupOutlined /> Suppliers</>, children: 'Suppliers' },
          { key: 'performance', label: <><BarChartOutlined /> Performance</>, children: 'Performance' },
          { key: 'risk', label: <><SafetyOutlined /> Risk</>, children: 'Risk' },
          { key: 'recommendations', label: <><BulbOutlined /> Recommendations</>, children: 'Recommendations' },
        ]}
      />

      {activeTab === 'overview' && (
        <>
          <Row gutter={16} style={{ marginTop: 16 }}>
            <Col xs={24} sm={12} lg={6}>
              <Card>
                <Statistic
                  title="Total Suppliers"
                  value={totalSuppliers}
                  prefix={<UserGroupOutlined />}
                  valueStyle={{ fontSize: 28 }}
                />
              </Card>
            </Col>
            <Col xs={24} sm={12} lg={6}>
              <Card>
                <Statistic
                  title="Strategic Partners"
                  value={strategicCount}
                  prefix={<TrophyOutlined />}
                  valueStyle={{ fontSize: 28, color: '#faad14' }}
                />
              </Card>
            </Col>
            <Col xs={24} sm={12} lg={6}>
              <Card>
                <Statistic
                  title="High Risk Suppliers"
                  value={highRiskCount}
                  prefix={<WarningOutlined />}
                  valueStyle={{ fontSize: 28, color: '#ff4d4f' }}
                />
              </Card>
            </Col>
            <Col xs={24} sm={12} lg={6}>
              <Card>
                <Statistic
                  title="Avg Performance Score"
                  value={`${avgPerformance}%`}
                  prefix={<BarChartOutlined />}
                  valueStyle={{ fontSize: 28, color: getPerformanceColor(avgPerformance) }}
                />
              </Card>
            </Col>
          </Row>

          <Row gutter={16} style={{ marginTop: 16 }}>
            <Col xs={24} lg={8}>
              <Card title="Supplier Status Distribution">
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, padding: 16 }}>
                  {Object.entries(statusLabels).map(([key, label]) => {
                    const count = suppliers.filter(s => s.status === key).length;
                    return (
                      <Card key={key} style={{ width: 140, textAlign: 'center' }}>
                        <Statistic value={count} prefix={<Tag color={statusColors[key]}>{label}</Tag>} />
                      </Card>
                    );
                  })}
                </div>
              </Card>
            </Col>
            <Col xs={24} lg={8}>
              <Card title="Risk vs Performance Matrix">
                <div style={{ height: 200, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#999' }}>
                  <Text type="secondary">Scatter plot visualization would go here</Text>
                </div>
              </Card>
            </Col>
            <Col xs={24} lg={8}>
              <Card title="Spend Concentration">
                <div style={{ height: 200, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#999' }}>
                  <Text type="secondary">HHI index and concentration visualization</Text>
                </div>
              </Card>
            </Col>
          </Row>

          <Row gutter={16} style={{ marginTop: 16 }}>
            <Col xs={24} lg={12}>
              <Card title="Top Strategic Suppliers">
                <Table
                  dataSource={suppliers.filter(s => s.status === 'strategic').slice(0, 5)}
                  columns={[
                    { title: 'Supplier', dataIndex: 'name', key: 'name', width: 180 },
                    { title: 'Category', dataIndex: 'category', key: 'category', width: 120 },
                    { title: 'Spend', dataIndex: 'spend', key: 'spend', render: (v: number) => formatCurrency(v), width: 120 },
                    { title: 'Performance', dataIndex: 'performanceScore', key: 'performanceScore', render: (v: number) => <span style={{ color: getPerformanceColor(v), fontWeight: 500 }}>{v}%</span>, width: 100 },
                    { title: 'Risk', dataIndex: 'riskScore', key: 'riskScore', render: (v: number) => <Tag color={getRiskColor(v)}>{v}</Tag>, width: 80 },
                    { title: 'Relationship', dataIndex: 'relationshipStrength', key: 'relationshipStrength', render: (v: number) => `${v}%`, width: 100 },
                  ]}
                  size="small"
                  pagination={false}
                  bordered
                />
              </Card>
            </Col>
            <Col xs={24} lg={12}>
              <Card title="Suppliers Requiring Attention">
                <Table
                  dataSource={suppliers.filter(s => s.riskScore > 25 || s.performanceScore < 80).slice(0, 5)}
                  columns={[
                    { title: 'Supplier', dataIndex: 'name', key: 'name', width: 180 },
                    { title: 'Category', dataIndex: 'category', key: 'category', width: 120 },
                    { title: 'Performance', dataIndex: 'performanceScore', key: 'performanceScore', render: (v: number) => <span style={{ color: getPerformanceColor(v) }}>{v}%</span>, width: 100 },
                    { title: 'Risk', dataIndex: 'riskScore', key: 'riskScore', render: (v: number) => <Tag color={getRiskColor(v)}>{v}</Tag>, width: 80 },
                    { title: 'Key Issue', key: 'issue', width: 200, render: (_, record: Supplier) => (
                      record.riskScore > 25 ? (
                        <span style={{ color: '#ff4d4f' }}>High Risk Score: {record.riskScore}</span>
                      ) : (
                        <span style={{ color: '#faad14' }}>Low Performance: {record.performanceScore}%</span>
                      )
                    )},
                    { title: 'Action', key: 'action', width: 150, render: () => <Button type="link" size="small">Review</Button> },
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

      {activeTab === 'suppliers' && (
        <Card style={{ marginTop: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16 }}>
            <Title level={4}>All Suppliers</Title>
            <Space>
              <Input.Search placeholder="Search suppliers..." style={{ width: 250 }} enterButton />
              <Select placeholder="Status" style={{ width: 130 }}>
                <Select.Option value="all">All Status</Select.Option>
                {Object.entries(statusLabels).map(([key, label]) => <Select.Option key={key} value={key}>{label}</Select.Option>)}
              </Select>
              <Select placeholder="Category" style={{ width: 150 }}>
                <Select.Option value="all">All Categories</Select.Option>
                <Select.Option value="IT Services">IT Services</Select.Option>
                <Select.Option value="Logistics">Logistics</Select.Option>
                <Select.Option value="Office Supplies">Office Supplies</Select.Option>
                <Select.Option value="Manufacturing">Manufacturing</Select.Option>
                <Select.Option value="Professional Services">Professional Services</Select.Option>
              </Select>
            </Space>
          </div>
          <DataTable
            columns={[
              { title: 'Supplier', dataIndex: 'name', key: 'name', width: 180, sorter: true },
              { title: 'Category', dataIndex: 'category', key: 'category', width: 130 },
              { title: 'Status', dataIndex: 'status', key: 'status', width: 120, render: (s: string) => <Tag color={statusColors[s]}>{statusLabels[s]}</Tag> },
              { title: 'Spend', dataIndex: 'spend', key: 'spend', render: (v: number) => formatCurrency(v), width: 120, sorter: true },
              { title: 'Performance', dataIndex: 'performanceScore', key: 'performanceScore', render: (v: number) => <span style={{ color: getPerformanceColor(v), fontWeight: 500 }}>{v}%</span>, width: 100, sorter: true },
              { title: 'Risk', dataIndex: 'riskScore', key: 'riskScore', render: (v: number) => <Tag color={getRiskColor(v)}>{v}</Tag>, width: 80, sorter: true },
              { title: 'Financial Health', dataIndex: 'financialHealth', key: 'financialHealth', render: (v: number) => `${v}%`, width: 100 },
              { title: 'Sustainability', dataIndex: 'sustainabilityScore', key: 'sustainabilityScore', render: (v: number) => `${v}%`, width: 100 },
              { title: 'Actions', key: 'actions', width: 200, fixed: 'right', render: () => <Space><Button type="link" size="small" icon={<EyeOutlined />}>View</Button><Button type="link" size="small" icon={<EditOutlined />}>Edit</Button><Button type="link" size="small" icon={<BarChartOutlined />}>Analyze</Button></Space> },
            ]}
            dataSource={suppliers}
            loading={loading}
            pagination={{ pageSize: 20, showSizeChanger: true, showQuickJumper: true }}
            rowKey="id"
            sortDirections={['descend', 'ascend']}
          />
        </Card>
      )}

      {activeTab === 'performance' && (
        <Card style={{ marginTop: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16 }}>
            <Title level={4}>Performance Analytics</Title>
            <Space>
              <Select placeholder="Metric" style={{ width: 180 }} defaultValue="overall">
                <Select.Option value="overall">Overall Score</Select.Option>
                <Select.Option value="delivery">On-Time Delivery</Select.Option>
                <Select.Option value="quality">Quality/Defect Rate</Select.Option>
                <Select.Option value="leadtime">Lead Time</Select.Option>
                <Select.Option value="capacity">Capacity Utilization</Select.Option>
              </Select>
              <Button type="primary" icon={<DownloadOutlined />}>Export</Button>
            </Space>
          </div>
          <Row gutter={16}>
            <Col xs={24} lg={12}>
              <Card title="Performance Trend">
                <div style={{ height: 300, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#999' }}>
                  <Text type="secondary">Line chart showing performance trends over time</Text>
                </div>
              </Card>
            </Col>
            <Col xs={24} lg={12}>
              <Card title="Operational Metrics Comparison">
                <Table
                  dataSource={suppliers}
                  columns={[
                    { title: 'Supplier', dataIndex: 'name', key: 'name', width: 180 },
                    { title: 'OTD %', dataIndex: 'operationalMetrics', key: 'otd', render: (v: any) => `${v.onTimeDelivery}%`, width: 80 },
                    { title: 'Defect %', dataIndex: 'operationalMetrics', key: 'defect', render: (v: any) => `${v.defectRate}%`, width: 80 },
                    { title: 'Lead Time', dataIndex: 'operationalMetrics', key: 'lead', render: (v: any) => `${v.leadTime} days`, width: 90 },
                    { title: 'Capacity %', dataIndex: 'operationalMetrics', key: 'cap', render: (v: any) => `${v.capacityUtilization}%`, width: 90 },
                    { title: 'Compliance Score', dataIndex: 'complianceStatus', key: 'compliance', render: (v: any) => `${v.auditScore}%`, width: 110 },
                  ]}
                  size="small"
                  pagination={false}
                  bordered
                />
              </Card>
            </Col>
          </Row>
        </Card>
      )}

      {activeTab === 'risk' && (
        <Card style={{ marginTop: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16 }}>
            <Title level={4}>Risk Assessment</Title>
            <Space>
              <Select placeholder="Risk Level" style={{ width: 130 }} defaultValue="all">
                <Select.Option value="all">All</Select.Option>
                <Select.Option value="high">High (above 25)</Select.Option>
                <Select.Option value="medium">Medium (15-25)</Select.Option>
                <Select.Option value="low">Low (below 15)</Select.Option>
              </Select>
            </Space>
          </div>
          <Table
            dataSource={suppliers.map(s => ({
              ...s,
              riskFactors: [
                s.financialHealth < 70 && 'Financial instability',
                s.complianceStatus.violations > 0 && 'Compliance violations',
                s.operationalMetrics.defectRate > 3 && 'High defect rate',
                s.operationalMetrics.onTimeDelivery < 93 && 'Delivery issues',
                s.sustainabilityScore < 60 && 'Sustainability concerns',
              ].filter(Boolean).join(', ') || 'No major risk factors',
            }))}
            columns={[
              { title: 'Supplier', dataIndex: 'name', key: 'name', width: 180 },
              { title: 'Category', dataIndex: 'category', key: 'category', width: 130 },
              { title: 'Risk Score', dataIndex: 'riskScore', key: 'riskScore', render: (v: number) => <Tag color={getRiskColor(v)} style={{ fontSize: 14 }}>{v}</Tag>, width: 100, sorter: true },
              { title: 'Financial Health', dataIndex: 'financialHealth', key: 'financialHealth', render: (v: number) => `${v}%`, width: 100 },
              { title: 'Compliance', dataIndex: 'complianceStatus', key: 'compliance', render: (v: any) => `${v.auditScore}% (${v.violations} violations)`, width: 140 },
              { title: 'Sustainability', dataIndex: 'sustainabilityScore', key: 'sustainability', render: (v: number) => `${v}%`, width: 100 },
              { title: 'Key Risk Factors', dataIndex: 'riskFactors', key: 'riskFactors', width: 300 },
              { title: 'Actions', key: 'actions', width: 150, render: () => <Space><Button type="link" size="small" icon={<SafetyOutlined />}>Assess</Button><Button type="link" size="small" icon={<FlagOutlined />}>Flag</Button></Space> },
            ]}
            pagination={{ pageSize: 15 }}
            bordered
            size="middle"
          />
        </Card>
      )}

      {activeTab === 'recommendations' && (
        <Card style={{ marginTop: 16 }}>
          <Title level={4}>Supplier Recommendations</Title>
          <List
            dataSource={suppliers.flatMap(s => s.recommendations.map((rec, idx) => ({
              id: `${s.id}-${idx}`,
              supplier: s.name,
              supplierId: s.id,
              category: s.category,
              recommendation: rec,
              priority: idx === 0 ? 'high' : idx === 1 ? 'medium' : 'low',
            })))}
            renderItem={(item) => (
              <List.Item>
                <List.Item.Meta
                  avatar={<Avatar icon={<UserGroupOutlined />} />}
                  title={item.supplier}
                  description={<span>{item.category} · <Tag color={item.priority === 'high' ? 'red' : item.priority === 'medium' ? 'orange' : 'green'}>{item.priority}</Tag></span>}
                />
                <Text>{item.recommendation}</Text>
                <Space>
                  <Button type="link" size="small">Create Action Plan</Button>
                  <Button type="link" size="small">Assign Owner</Button>
                </Space>
              </List.Item>
            )}
          />
        </Card>
      )}
    </div>
  );
}