'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import {
  ShoppingCartOutlined,
  PlusOutlined,
  SearchOutlined,
  FilterOutlined,
  EllipsisOutlined,
  EditOutlined,
  DeleteOutlined,
  EyeOutlined,
  PlayCircleOutlined,
  StopOutlined,
  ReloadOutlined,
  RocketOutlined,
  ClockCircleOutlined,
  CheckCircleOutlined,
  CloseCircleOutlined,
  ExclamationCircleOutlined,
  CodeOutlined,
  BrainOutlined,
  MagicOutlined,
  TerminalOutlined,
  FlaskOutlined,
  DashboardOutlined,
  SettingOutlined,
  CopyOutlined,
  DownloadOutlined,
  FileTextOutlined,
  UploadOutlined,
  SyncOutlined,
  WarningOutlined,
  InfoCircleOutlined,
  BarChartOutlined,
  LineChartOutlined,
  PieChartOutlined,
  AreaChartOutlined,
  TableOutlined,
  DollarCircleOutlined,
  SafetyOutlined,
  UserGroupOutlined,
  GlobalOutlined,
  EcoOutlined,
  MedalOutlined,
  ProjectOutlined,
  BulbOutlined,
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

type TabType = 'insights' | 'dashboards' | 'reports' | 'benchmarks' | 'market' | 'suppliers' | 'categories';

interface Insight {
  id: string;
  title: string;
  description: string;
  type: string;
  status: string;
  priority: string;
  recommendation_type: string;
  data_sources: any[];
  analysis: any;
  recommendation: any;
  impact: any;
  implementation: any;
  validation: any;
  metadata: any;
  created_by: string;
  creator?: { id: string; name: string; email: string };
  reviewed_by?: string;
  reviewer?: { id: string; name: string; email: string };
  approved_by?: string;
  approver?: { id: string; name: string; email: string };
  reviewed_at?: string;
  approved_at?: string;
  implemented_at?: string;
  expires_at?: string;
  tags: string[];
  permissions: any;
  created_at: string;
  updated_at: string;
}

const statusColors: Record<string, string> = {
  draft: 'default',
  generated: 'processing',
  reviewed: 'warning',
  approved: 'success',
  implemented: 'success',
  rejected: 'error',
  expired: 'default',
};

const statusLabels: Record<string, string> = {
  draft: 'Draft',
  generated: 'Generated',
  reviewed: 'Reviewed',
  approved: 'Approved',
  implemented: 'Implemented',
  rejected: 'Rejected',
  expired: 'Expired',
};

const priorityColors: Record<string, string> = {
  low: 'green',
  medium: 'gold',
  high: 'orange',
  critical: 'red',
};

const priorityLabels: Record<string, string> = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  critical: 'Critical',
};

const typeIcons: Record<string, React.ReactNode> = {
  spend_analysis: <DollarCircleOutlined />,
  supplier_performance: <UserGroupOutlined />,
  demand_forecasting: <AreaChartOutlined />,
  price_optimization: <DollarCircleOutlined />,
  risk_assessment: <SafetyOutlined />,
  contract_analytics: <FileTextOutlined />,
  market_intelligence: <GlobalOutlined />,
  savings_tracking: <DollarCircleOutlined />,
  category_management: <ShoppingCartOutlined />,
  tail_spend_analysis: <PieChartOutlined />,
  maverick_spend_detection: <WarningOutlined />,
  payment_terms_optimization: <DollarCircleOutlined />,
  supplier_consolidation: <UserGroupOutlined />,
  inventory_optimization: <BoxPlotOutlined />,
  sustainability_scoring: <EcoOutlined />,
  diversity_spend: <TeamOutlined />,
  carbon_footprint: <EnvironmentOutlined />,
  compliance_monitoring: <SafetyOutlined />,
  benchmarking: <MedalOutlined />,
  scenario_planning: <ProjectOutlined />,
};

import {
  BoxPlotOutlined,
  TeamOutlined,
  EnvironmentOutlined,
} from '@ant-design/icons';

export default function ProcurementIntelligencePage() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<TabType>('insights');
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<Insight[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [priorityFilter, setPriorityFilter] = useState<string>('all');
  const [selectedItems, setSelectedItems] = useState<string[]>([]);
  const [sortBy, setSortBy] = useState<string>('created_at');
  const [sortOrder, setSortOrder] = useState<'ASC' | 'DESC'>('DESC');

  // Modals
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [viewModalOpen, setViewModalOpen] = useState(false);
  const [currentItem, setCurrentItem] = useState<Insight | null>(null);
  const [formValues, setFormValues] = useState<any>({});
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [itemToDelete, setItemToDelete] = useState<string | null>(null);
  const [reviewAction, setReviewAction] = useState<'approve' | 'reject' | 'request_changes' | null>(null);
  const [reviewComments, setReviewComments] = useState('');

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      let endpoint = '';
      let params: Record<string, any> = {
        page,
        limit: pageSize,
        sortBy,
        sortOrder,
      };

      if (search) params.search = search;
      if (statusFilter !== 'all') params.status = statusFilter;
      if (typeFilter !== 'all') params.type = typeFilter;
      if (priorityFilter !== 'all') params.priority = priorityFilter;

      switch (activeTab) {
        case 'insights':
          endpoint = '/private/procurement-intelligence/insights';
          break;
        case 'dashboards':
          endpoint = '/private/procurement-intelligence/dashboards';
          break;
        case 'reports':
          endpoint = '/private/procurement-intelligence/reports';
          break;
        case 'benchmarks':
          endpoint = '/private/procurement-intelligence/benchmarks';
          break;
        case 'market':
          endpoint = '/private/procurement-intelligence/market';
          break;
        case 'suppliers':
          endpoint = '/private/procurement-intelligence/suppliers';
          break;
        case 'categories':
          endpoint = '/private/procurement-intelligence/categories';
          break;
      }

      if (activeTab === 'insights') {
        const response = await api.get(endpoint, { params });
        setData(response.data.data);
        setTotal(response.data.total);
      }
    } catch (error) {
      console.error('Failed to fetch data:', error);
    } finally {
      setLoading(false);
    }
  }, [activeTab, page, pageSize, search, statusFilter, typeFilter, priorityFilter, sortBy, sortOrder]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleCreate = async () => {
    try {
      const response = await api.post('/private/procurement-intelligence/insights', {
        title: formValues.title,
        description: formValues.description,
        type: formValues.type,
        priority: formValues.priority,
        recommendation_type: formValues.recommendation_type,
        data_sources: [],
        analysis: {},
        recommendation: {},
        impact: {},
        implementation: {},
      });
      setCreateModalOpen(false);
      setFormValues({});
      fetchData();
    } catch (error) {
      console.error('Failed to create:', error);
    }
  };

  const handleEdit = async () => {
    if (!currentItem) return;
    try {
      await api.patch(`/private/procurement-intelligence/insights/${currentItem.id}`, formValues);
      setEditModalOpen(false);
      setCurrentItem(null);
      setFormValues({});
      fetchData();
    } catch (error) {
      console.error('Failed to update:', error);
    }
  };

  const handleReview = async (action: 'approve' | 'reject' | 'request_changes') => {
    if (!currentItem) return;
    try {
      await api.post(`/private/procurement-intelligence/insights/${currentItem.id}/review`, {
        action,
        comments: reviewComments,
      });
      setReviewAction(null);
      setReviewComments('');
      fetchData();
    } catch (error) {
      console.error('Failed to review:', error);
    }
  };

  const handleImplement = async () => {
    if (!currentItem) return;
    try {
      await api.post(`/private/procurement-intelligence/insights/${currentItem.id}/implement`, {
        status: 'in_progress',
      });
      fetchData();
    } catch (error) {
      console.error('Failed to implement:', error);
    }
  };

  const handleDelete = async () => {
    if (!itemToDelete) return;
    try {
      await api.delete(`/private/procurement-intelligence/insights/${itemToDelete}`);
      setConfirmDeleteOpen(false);
      setItemToDelete(null);
      fetchData();
    } catch (error) {
      console.error('Failed to delete:', error);
    }
  };

  const openCreateModal = () => {
    setFormValues({
      title: '',
      description: '',
      type: 'spend_analysis',
      priority: 'medium',
      recommendation_type: 'cost_reduction',
    });
    setCreateModalOpen(true);
  };

  const openEditModal = (item: Insight) => {
    setCurrentItem(item);
    setFormValues({
      title: item.title,
      description: item.description,
      priority: item.priority,
      analysis: item.analysis,
      recommendation: item.recommendation,
      impact: item.impact,
      implementation: item.implementation,
      metadata: item.metadata,
      tags: item.tags,
      permissions: item.permissions,
      expires_at: item.expires_at,
    });
    setEditModalOpen(true);
  };

  const openViewModal = (item: Insight) => {
    setCurrentItem(item);
    setViewModalOpen(true);
  };

  const openReviewModal = (item: Insight, action: 'approve' | 'reject' | 'request_changes') => {
    setCurrentItem(item);
    setReviewAction(action);
    setReviewComments('');
    setReviewModalOpen(true);
  };

  const confirmDelete = (id: string) => {
    setItemToDelete(id);
    setConfirmDeleteOpen(true);
  };

  const getColumns = () => [
    { title: 'Title', dataIndex: 'title', key: 'title', width: 300, sorter: true, render: (title: string, record: Insight) => (
      <Space>
        {typeIcons[record.type] || <BrainOutlined />}
        <span>{title}</span>
        {record.tags?.includes('automated') && <Tag color="blue">Auto</Tag>}
      </Space>
    )},
    { title: 'Type', dataIndex: 'type', key: 'type', width: 180, render: (type: string) => (
      <Tooltip title={type.replace(/_/g, ' ')}><Tag>{type}</Tag></Tooltip>
    )},
    { title: 'Status', dataIndex: 'status', key: 'status', width: 120, sorter: true, render: (status: string) => (
      <Tag color={statusColors[status] || 'default'}>{statusLabels[status] || status}</Tag>
    )},
    { title: 'Priority', dataIndex: 'priority', key: 'priority', width: 100, sorter: true, render: (priority: string) => (
      <Tag color={priorityColors[priority] || 'default'}>{priorityLabels[priority] || priority}</Tag>
    )},
    { title: 'Recommendation', dataIndex: 'recommendation_type', key: 'recommendation_type', width: 150, render: (type: string) => (
      <Tag color="blue">{type.replace(/_/g, ' ')}</Tag>
    )},
    { title: 'Financial Impact', dataIndex: 'impact', key: 'financial_impact', width: 150, render: (impact: any) => {
      const savings = impact?.financial?.annual_savings || impact?.financial?.cost_avoidance || 0;
      return savings > 0 ? <span style={{ color: '#52c41a', fontWeight: 500 }}>${savings.toLocaleString()} USD</span> : '—';
    }},
    { title: 'Confidence', dataIndex: 'analysis', key: 'confidence', width: 100, render: (analysis: any) => analysis?.confidence_level ? `${(analysis.confidence_level * 100).toFixed(0)}%` : '—' },
    { title: 'Created By', dataIndex: 'creator', key: 'creator', width: 150, render: (creator: any) => creator?.name || 'Unknown' },
    { title: 'Created', dataIndex: 'created_at', key: 'created_at', width: 150, sorter: true, render: (date: string) => formatDistanceToNow(new Date(date), { addSuffix: true }) },
    { title: 'Actions', key: 'actions', width: 350, fixed: 'right', render: (_: any, record: Insight) => {
      const actions = [
        <Button key="view" type="link" icon={<EyeOutlined />} onClick={() => openViewModal(record)}>View</Button>,
        <Button key="edit" type="link" icon={<EditOutlined />} onClick={() => openEditModal(record)}>Edit</Button>,
      ];

      if (record.status === 'generated' || record.status === 'reviewed') {
        actions.push(
          <Button key="approve" type="link" icon={<CheckCircleOutlined />} onClick={() => openReviewModal(record, 'approve')}>Approve</Button>,
          <Button key="reject" type="link" icon={<CloseCircleOutlined />} onClick={() => openReviewModal(record, 'reject')}>Reject</Button>,
          <Button key="changes" type="link" icon={<EditOutlined />} onClick={() => openReviewModal(record, 'request_changes')}>Request Changes</Button>,
        );
      }

      if (record.status === 'approved') {
        actions.push(
          <Button key="implement" type="link" icon={<PlayCircleOutlined />} onClick={() => handleImplement()}>Implement</Button>,
        );
      }

      if (record.status === 'implemented') {
        actions.push(
          <Tag key="done" color="success">Implemented</Tag>,
        );
      }

      actions.push(<Button key="delete" type="link" icon={<DeleteOutlined />} danger onClick={() => confirmDelete(record.id)}>Delete</Button>);

      return <Space>{actions}</Space>;
    }},
  ];

  const [reviewModalOpen, setReviewModalOpen] = useState(false);

  const renderCreateForm = () => (
    <Form layout="vertical" initialValues={formValues} onValuesChange={setFormValues}>
      <Form.Item name="title" label="Insight Title" rules={[{ required: true, message: 'Please enter a title' }]}>
        <Input placeholder="Enter insight title" />
      </Form.Item>
      <Form.Item name="description" label="Description" rules={[{ required: true, message: 'Please enter a description' }]}>
        <Input.TextArea placeholder="Enter description" rows={3} />
      </Form.Item>
      <Row gutter={16}>
        <Col span={12}>
          <Form.Item name="type" label="Analysis Type" rules={[{ required: true }]}>
            <Select placeholder="Select type" style={{ width: '100%' }} showSearch>
              {getTypeOptions().map(opt => <Select.Option key={opt.value} value={opt.value}>{opt.label}</Select.Option>)}
            </Select>
          </Form.Item>
        </Col>
        <Col span={12}>
          <Form.Item name="priority" label="Priority" rules={[{ required: true }]}>
            <Select placeholder="Select priority" style={{ width: '100%' }}>
              <Select.Option value="low">Low</Select.Option>
              <Select.Option value="medium">Medium</Select.Option>
              <Select.Option value="high">High</Select.Option>
              <Select.Option value="critical">Critical</Select.Option>
            </Select>
          </Form.Item>
        </Col>
      </Row>
      <Row gutter={16}>
        <Col span={12}>
          <Form.Item name="recommendation_type" label="Recommendation Type" rules={[{ required: true }]}>
            <Select placeholder="Select type" style={{ width: '100%' }}>
              <Select.Option value="cost_reduction">Cost Reduction</Select.Option>
              <Select.Option value="process_improvement">Process Improvement</Select.Option>
              <Select.Option value="risk_mitigation">Risk Mitigation</Select.Option>
              <Select.Option value="supplier_optimization">Supplier Optimization</Select.Option>
              <Select.Option value="contract_renegotiation">Contract Renegotiation</Select.Option>
              <Select.Option value="demand_management">Demand Management</Select.Option>
              <Select.Option value="inventory_reduction">Inventory Reduction</Select.Option>
              <Select.Option value="payment_optimization">Payment Optimization</Select.Option>
              <Select.Option value="sustainability">Sustainability</Select.Option>
              <Select.Option value="compliance">Compliance</Select.Option>
              <Select.Option value="innovation">Innovation</Select.Option>
            </Select>
          </Form.Item>
        </Col>
      </Row>
    </Form>
  );

  const getTypeOptions = () => [
    { value: 'spend_analysis', label: 'Spend Analysis', icon: <DollarCircleOutlined /> },
    { value: 'supplier_performance', label: 'Supplier Performance', icon: <UserGroupOutlined /> },
    { value: 'demand_forecasting', label: 'Demand Forecasting', icon: <AreaChartOutlined /> },
    { value: 'price_optimization', label: 'Price Optimization', icon: <DollarCircleOutlined /> },
    { value: 'risk_assessment', label: 'Risk Assessment', icon: <SafetyOutlined /> },
    { value: 'contract_analytics', label: 'Contract Analytics', icon: <FileTextOutlined /> },
    { value: 'market_intelligence', label: 'Market Intelligence', icon: <GlobalOutlined /> },
    { value: 'savings_tracking', label: 'Savings Tracking', icon: <DollarCircleOutlined /> },
    { value: 'category_management', label: 'Category Management', icon: <ShoppingCartOutlined /> },
    { value: 'tail_spend_analysis', label: 'Tail Spend Analysis', icon: <PieChartOutlined /> },
    { value: 'maverick_spend_detection', label: 'Maverick Spend Detection', icon: <WarningOutlined /> },
    { value: 'payment_terms_optimization', label: 'Payment Terms Optimization', icon: <DollarCircleOutlined /> },
    { value: 'supplier_consolidation', label: 'Supplier Consolidation', icon: <UserGroupOutlined /> },
    { value: 'inventory_optimization', label: 'Inventory Optimization', icon: <BoxPlotOutlined /> },
    { value: 'sustainability_scoring', label: 'Sustainability Scoring', icon: <EcoOutlined /> },
    { value: 'diversity_spend', label: 'Diversity Spend', icon: <TeamOutlined /> },
    { value: 'carbon_footprint', label: 'Carbon Footprint', icon: <EnvironmentOutlined /> },
    { value: 'compliance_monitoring', label: 'Compliance Monitoring', icon: <SafetyOutlined /> },
    { value: 'benchmarking', label: 'Benchmarking', icon: <MedalOutlined /> },
    { value: 'scenario_planning', label: 'Scenario Planning', icon: <ProjectOutlined /> },
  ];

  const renderViewModal = () => {
    if (!currentItem) return null;
    const insight = currentItem;
    return (
      <Modal title="Insight Details" open={viewModalOpen} onCancel={() => setViewModalOpen(false)} width={1000}>
        <div style={{ padding: 16 }}>
          <Row gutter={16}>
            <Col span={12}><Statistic title="ID" value={insight.id} /></Col>
            <Col span={12}><Statistic title="Title" value={insight.title} /></Col>
            <Col span={12}><Statistic title="Type" value={<Tooltip title={insight.type.replace(/_/g, ' ')}><Tag>{insight.type}</Tag></Tooltip>} /></Col>
            <Col span={12}><Statistic title="Status" value={<Tag color={statusColors[insight.status] || 'default'}>{statusLabels[insight.status] || insight.status}</Tag>} /></Col>
            <Col span={12}><Statistic title="Priority" value={<Tag color={priorityColors[insight.priority] || 'default'}>{priorityLabels[insight.priority] || insight.priority}</Tag>} /></Col>
            <Col span={12}><Statistic title="Recommendation" value={insight.recommendation_type.replace(/_/g, ' ')} /></Col>
            <Col span={12}><Statistic title="Created" value={formatDistanceToNow(new Date(insight.created_at), { addSuffix: true })} /></Col>
            <Col span={12}><Statistic title="Reviewed" value={insight.reviewed_at ? formatDistanceToNow(new Date(insight.reviewed_at), { addSuffix: true }) : '—'} /></Col>
            <Col span={12}><Statistic title="Approved" value={insight.approved_at ? formatDistanceToNow(new Date(insight.approved_at), { addSuffix: true }) : '—'} /></Col>
            <Col span={12}><Statistic title="Implemented" value={insight.implemented_at ? formatDistanceToNow(new Date(insight.implemented_at), { addSuffix: true }) : '—'} /></Col>
            <Col span={12}><Statistic title="Created By" value={insight.creator?.name || 'Unknown'} /></Col>
          </Row>
          <Divider />
          <Paragraph strong>Description</Paragraph>
          <Text>{insight.description}</Text>
          <Divider />
          <Paragraph strong>Analysis Summary</Paragraph>
          <Text>{insight.analysis?.summary || 'No summary provided'}</Text>
          <Divider />
          <Paragraph strong>Key Findings ({insight.analysis?.key_findings?.length || 0})</Paragraph>
          {insight.analysis?.key_findings?.length > 0 ? (
            <List
              dataSource={insight.analysis.key_findings}
              renderItem={(finding) => (
                <List.Item>
                  <List.Item.Meta title={finding.title} description={finding.description} />
                  <Tag color={finding.severity === 'critical' ? 'red' : finding.severity === 'high' ? 'orange' : finding.severity === 'medium' ? 'gold' : 'green'}>{finding.severity}</Tag>
                  {finding.quantified_impact && (
                    <Text type="secondary" style={{ marginLeft: 8 }}>
                      Savings: {finding.quantified_impact.financial?.annual_savings?.toLocaleString()} {finding.quantified_impact.financial?.currency || 'USD'}
                    </Text>
                  )}
                </List.Item>
              )}
            />
          ) : (
            <Text type="secondary">No key findings</Text>
          )}
          <Divider />
          <Paragraph strong>Recommendation</Paragraph>
          <Text>{insight.recommendation?.description || 'No recommendation provided'}</Text>
          {insight.recommendation?.actions?.length > 0 && (
            <>
              <Paragraph strong>Actions</Paragraph>
              <List
                dataSource={insight.recommendation.actions}
                renderItem={(action) => (
                  <List.Item>
                    <Text strong>{action.order}. {action.title}</Text>
                    <Text>{action.description}</Text>
                    <Tag color="blue">{action.duration_days} days</Tag>
                    <Tag color="cyan">{action.effort_hours} hours</Tag>
                  </List.Item>
                )}
              />
            </>
          )}
          <Divider />
          <Paragraph strong>Impact Assessment</Paragraph>
          <Row gutter={16}>
            <Col span={6}>
              <Statistic title="Financial" value={
                <Text>{insight.impact?.financial?.annual_savings?.toLocaleString()} {insight.impact?.financial?.currency || 'USD'}</Text>
              } />
            </Col>
            <Col span={6}>
              <Statistic title="Operational" value={
                <Text>{insight.impact?.operational?.efficiency_gain_percent}% efficiency</Text>
              } />
            </Col>
            <Col span={6}>
              <Statistic title="Risk" value={
                <Text>{insight.impact?.risk?.risk_reduction_score}% reduction</Text>
              } />
            </Col>
            <Col span={6}>
              <Statistic title="Sustainability" value={
                <Text>{insight.impact?.sustainability?.carbon_reduction_tons} tons CO2</Text>
              } />
            </Col>
          </Row>
          <Divider />
          <Paragraph strong>Implementation Plan</Paragraph>
          <Descriptions column={2} bordered>
            <Descriptions.Item label="Status">{insight.implementation?.status}</Descriptions.Item>
            <Descriptions.Item label="Phases">{insight.implementation?.phases?.length || 0}</Descriptions.Item>
            <Descriptions.Item label="Budget">{insight.implementation?.budget?.total?.toLocaleString()} {insight.implementation?.budget?.currency || 'USD'}</Descriptions.Item>
            <Descriptions.Item label="Sponsor">{insight.implementation?.governance?.sponsor || '—'}</Descriptions.Item>
          </Descriptions>
          <Divider />
          <Paragraph strong>Validation</Paragraph>
          <Descriptions column={2} bordered>
            <Descriptions.Item label="Status">{insight.validation?.status}</Descriptions.Item>
            <Descriptions.Item label="Method">{insight.validation?.validation_method}</Descriptions.Item>
            <Descriptions.Item label="Tests Passed">{insight.validation?.test_results?.filter((t: any) => t.passed).length}/{insight.validation?.test_results?.length || 0}</Descriptions.Item>
            <Descriptions.Item label="Peer Reviews">{insight.validation?.peer_reviews?.length || 0}</Descriptions.Item>
          </Descriptions>
          {insight.metadata?.audit_trail?.length > 0 && (
            <>
              <Divider />
              <Paragraph strong>Audit Trail</Paragraph>
              <Timeline
                items={insight.metadata.audit_trail.map((entry: any) => ({
                  label: `${entry.action} by ${entry.user}`,
                  children: <Text type="secondary">{new Date(entry.timestamp).toLocaleString()}</Text>,
                  position: 'left',
                }))}
                pending="Latest"
              />
            </>
          )}
        </div>
      </Modal>
    );
  };

  const renderReviewModal = () => {
    if (!currentItem || !reviewAction) return null;
    return (
      <Modal title={`${reviewAction.charAt(0).toUpperCase() + reviewAction.slice(1)} Insight`} open={reviewModalOpen} onCancel={() => { setReviewModalOpen(false); setReviewAction(null); setReviewComments(''); }} footer={null} width={500}>
        <Form layout="vertical">
          <Form.Item name="comments" label="Comments" rules={[{ required: reviewAction === 'reject' || reviewAction === 'request_changes', message: 'Comments required for this action' }]}>
            <Input.TextArea
              value={reviewComments}
              onChange={(e) => setReviewComments(e.target.value)}
              rows={4}
              placeholder={`Explain why you are ${reviewAction}ing this insight...`}
            />
          </Form.Item>
        </Form>
        <div style={{ marginTop: 16, display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <Button onClick={() => { setReviewModalOpen(false); setReviewAction(null); setReviewComments(''); }}>Cancel</Button>
          <Button type="primary" onClick={() => handleReview(reviewAction!)} loading={loading} danger={reviewAction === 'reject'}>
            {reviewAction.charAt(0).toUpperCase() + reviewAction.slice(1)}
          </Button>
        </div>
      </Modal>
    );
  };

  return (
    <div style={{ padding: 24, background: '#f5f5f5', minHeight: '100vh' }}>
      <PageHeader
        title="Procurement Intelligence"
        subtitle="Spend Analysis, Supplier Performance, Demand Forecasting & More"
        extra={
          <Space>
            <Button type="primary" icon={<PlusOutlined />} onClick={openCreateModal}>
              New Insight
            </Button>
            <Button icon={<BarChartOutlined />}>Run Analysis</Button>
          </Space>
        }
      />

      <Tabs
        activeKey={activeTab}
        onChange={setActiveTab}
        items={[
          { key: 'insights', label: <><BrainOutlined /> Insights</>, children: 'Insights' },
          { key: 'dashboards', label: <><DashboardOutlined /> Dashboards</>, children: 'Dashboards' },
          { key: 'reports', label: <><FileTextOutlined /> Reports</>, children: 'Reports' },
          { key: 'benchmarks', label: <><MedalOutlined /> Benchmarks</>, children: 'Benchmarks' },
          { key: 'market', label: <><GlobalOutlined /> Market Intel</>, children: 'Market Intel' },
          { key: 'suppliers', label: <><UserGroupOutlined /> Suppliers</>, children: 'Suppliers' },
          { key: 'categories', label: <><ShoppingCartOutlined /> Categories</>, children: 'Categories' },
        ]}
      />

      {activeTab === 'insights' && (
        <Card style={{ marginTop: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, flexWrap: 'wrap', gap: 16 }}>
            <Space>
              <Input.Search
                placeholder="Search insights..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onSearch={() => { setPage(1); fetchData(); }}
                enterButton
                style={{ width: 300 }}
              />
              <Select value={statusFilter} onChange={setStatusFilter} style={{ width: 150 }} placeholder="All Status">
                <Select.Option value="all">All Status</Select.Option>
                <Select.Option value="draft">Draft</Select.Option>
                <Select.Option value="generated">Generated</Select.Option>
                <Select.Option value="reviewed">Reviewed</Select.Option>
                <Select.Option value="approved">Approved</Select.Option>
                <Select.Option value="implemented">Implemented</Select.Option>
                <Select.Option value="rejected">Rejected</Select.Option>
              </Select>
              <Select value={typeFilter} onChange={setTypeFilter} style={{ width: 200 }} placeholder="All Types">
                <Select.Option value="all">All Types</Select.Option>
                {getTypeOptions().map(opt => <Select.Option key={opt.value} value={opt.value}>{opt.label}</Select.Option>)}
              </Select>
              <Select value={priorityFilter} onChange={setPriorityFilter} style={{ width: 120 }} placeholder="All Priority">
                <Select.Option value="all">All Priority</Select.Option>
                <Select.Option value="low">Low</Select.Option>
                <Select.Option value="medium">Medium</Select.Option>
                <Select.Option value="high">High</Select.Option>
                <Select.Option value="critical">Critical</Select.Option>
              </Select>
            </Space>
            <Space>
              <Select value={pageSize} onChange={(v) => { setPageSize(Number(v)); setPage(1); fetchData(); }} style={{ width: 100 }}>
                <Select.Option value={10}>10 / page</Select.Option>
                <Select.Option value={20}>20 / page</Select.Option>
                <Select.Option value={50}>50 / page</Select.Option>
                <Select.Option value={100}>100 / page</Select.Option>
              </Select>
            </Space>
          </div>

          <DataTable
            columns={getColumns()}
            dataSource={data}
            loading={loading}
            pagination={{
              current: page,
              pageSize,
              total,
              showSizeChanger: false,
              showQuickJumper: true,
              onChange: (p) => { setPage(p); fetchData(); },
              onShowSizeChange: (p, s) => { setPage(p); setPageSize(s); fetchData(); },
            }}
            rowKey="id"
            rowSelection={{
              selectedRowKeys: selectedItems,
              onChange: setSelectedItems,
            }}
            sortDirections={['descend', 'ascend']}
            onChange={(pagination, filters, sorter) => {
              if (sorter) {
                setSortBy(sorter.field as string);
                setSortOrder(sorter.order === 'ascend' ? 'ASC' : 'DESC');
                fetchData();
              }
            }}
          />

          {data.length === 0 && !loading && (
            <Empty
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              description={
                <div>
                  <p>No procurement insights found</p>
                  <Button type="primary" icon={<PlusOutlined />} onClick={openCreateModal} style={{ marginTop: 16 }}>
                    Create your first insight
                  </Button>
                </div>
              }
            />
          )}
        </Card>
      )}

      {['dashboards', 'reports', 'benchmarks', 'market', 'suppliers', 'categories'].includes(activeTab) && (
        <Card style={{ marginTop: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16 }}>
            <Title level={4}>{activeTab.charAt(0).toUpperCase() + activeTab.slice(1)}</Title>
            <Button type="primary" icon={<PlusOutlined />}>Create</Button>
          </div>
          <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={`${activeTab.charAt(0).toUpperCase() + activeTab.slice(1)} management coming soon`} />
        </Card>
      )}

      {renderViewModal()}
      {renderReviewModal()}

      <ConfirmationDialog
        open={confirmDeleteOpen}
        onConfirm={handleDelete}
        onCancel={() => { setConfirmDeleteOpen(false); setItemToDelete(null); }}
        title="Delete Insight"
        content="Are you sure you want to delete this insight? This action cannot be undone."
        okText="Delete"
        okDanger
      />
    </div>
  );
}
