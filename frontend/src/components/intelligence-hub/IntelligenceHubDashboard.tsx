'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  Layout,
  Card,
  Row,
  Col,
  Tabs,
  Table,
  Tag,
  Button,
  Modal,
  Form,
  Select,
  DatePicker,
  Input,
  Spin,
  Alert,
  Badge,
  Tooltip,
  Dropdown,
  Menu,
  Space,
  Typography,
  Progress,
  Statistic,
  Grid,
  Divider,
  Collapse,
  Descriptions,
  Avatar,
  Timeline,
  Empty,
  Skeleton,
} from 'antd';
import {
  GlobalOutlined,
  LightbulbOutlined,
  WarningOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  DashboardOutlined,
  InsightOutlined,
  SafetyOutlined,
  ProjectOutlined,
  FileTextOutlined,
  SyncOutlined,
  DownloadOutlined,
  FilterOutlined,
  SearchOutlined,
  MoreOutlined,
  EyeOutlined,
  EditOutlined,
  DeleteOutlined,
  PlayCircleOutlined,
  StopOutlined,
  CopyOutlined,
  BarChartOutlined,
  LineChartOutlined,
  PieChartOutlined,
  AreaChartOutlined,
  RadarChartOutlined,
  FunnelChartOutlined,
  HeatMapOutlined,
  BoxPlotOutlined,
  ScatterChartOutlined,
  TrendUpOutlined,
  TrendDownOutlined,
  MinusCircleOutlined,
  InfoCircleOutlined,
  ExclamationCircleOutlined,
  CloseCircleOutlined,
  CheckCircleTwoTone,
  MenuUnfoldOutlined,
  MenuFoldOutlined,
  FullscreenOutlined,
  SettingOutlined,
  ReloadOutlined,
  ShareAltOutlined,
  PrintOutlined,
  MailOutlined,
  BellOutlined,
  UserOutlined,
  TeamOutlined,
  CrownOutlined,
  TrophyOutlined,
  RocketOutlined,
  BoltOutlined,
  BrainOutlined,
  DatabaseOutlined,
  CloudOutlined,
  ServerOutlined,
  ContainerOutlined,
  RobotOutlined,
  MagicOutlined,
  SparklesOutlined,
  CompassOutlined,
  RadarOutlined,
  ScanOutlined,
  SearchOutlined as SearchIcon,
  FilterOutlined as FilterIcon,
  SlidersOutlined,
  DashboardOutlined as DashboardIcon,
  DollarCircleOutlined,
  LeafOutlined,
} from '@ant-design/icons';
import { intelligenceHubApi, type AggregatedIntelligence, type Insight, type AnomalyAlert, type ExecutiveBriefing, type PredictiveScenario, type DecisionRecord, type IntelligenceModule, type CorrelationRule } from '@/lib/api-client';
import { formatDistanceToNow, format } from 'date-fns';

const { Content } = Layout;
const { Title, Text, Paragraph } = Typography;
const { Panel } = Collapse;
const { Option } = Select;
const { RangePicker } = DatePicker;

interface IntelligenceHubDashboardProps {
  organizationId?: string;
}

export const IntelligenceHubDashboard: React.FC<IntelligenceHubDashboardProps> = ({ organizationId = 'default' }) => {
  const [aggregatedData, setAggregatedData] = useState<AggregatedIntelligence | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState<'overview' | 'insights' | 'anomalies' | 'briefings' | 'scenarios' | 'decisions' | 'modules' | 'correlations'>('overview');
  const [insights, setInsights] = useState<Insight[]>([]);
  const [anomalies, setAnomalies] = useState<AnomalyAlert[]>([]);
  const [briefings, setBriefings] = useState<ExecutiveBriefing[]>([]);
  const [scenarios, setScenarios] = useState<PredictiveScenario[]>([]);
  const [decisions, setDecisions] = useState<DecisionRecord[]>([]);
  const [modules, setModules] = useState<IntelligenceModule[]>([]);
  const [correlations, setCorrelations] = useState<CorrelationRule[]>([]);
  const [filters, setFilters] = useState({
    dateRange: [] as [Date, Date] | [],
    moduleType: '',
    severity: '',
    status: '',
    search: '',
  });
  const [pagination, setPagination] = useState({ current: 1, pageSize: 20, total: 0 });
  const [selectedItem, setSelectedItem] = useState<any>(null);
  const [detailVisible, setDetailVisible] = useState(false);
  const [generateBriefingType, setGenerateBriefingType] = useState<'daily' | 'weekly' | 'monthly' | 'quarterly'>('daily');

  const fetchAggregatedData = useCallback(async () => {
    try {
      setRefreshing(true);
      const data = await intelligenceHubApi.getAggregatedIntelligence(true);
      setAggregatedData(data);
    } catch (error) {
      console.error('Failed to fetch aggregated intelligence:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  const fetchInsights = useCallback(async () => {
    try {
      const { data, total } = await intelligenceHubApi.getInsights(
        {
          module_type: filters.moduleType || undefined,
          severity: filters.severity || undefined,
          status: filters.status || undefined,
          search: filters.search || undefined,
          created_after: filters.dateRange[0]?.toISOString(),
          created_before: filters.dateRange[1]?.toISOString(),
        },
        pagination.pageSize,
        (pagination.current - 1) * pagination.pageSize,
      );
      setInsights(data);
      setPagination(prev => ({ ...prev, total }));
    } catch (error) {
      console.error('Failed to fetch insights:', error);
    }
  }, [filters, pagination.current, pagination.pageSize]);

  const fetchAnomalies = useCallback(async () => {
    try {
      const { data, total } = await intelligenceHubApi.getAnomalies(
        {
          module: filters.moduleType || undefined,
          severity: filters.severity || undefined,
          status: filters.status || undefined,
          search: filters.search || undefined,
          detected_after: filters.dateRange[0]?.toISOString(),
          detected_before: filters.dateRange[1]?.toISOString(),
        },
        pagination.pageSize,
        (pagination.current - 1) * pagination.pageSize,
      );
      setAnomalies(data);
      setPagination(prev => ({ ...prev, total }));
    } catch (error) {
      console.error('Failed to fetch anomalies:', error);
    }
  }, [filters, pagination.current, pagination.pageSize]);

  const fetchBriefings = useCallback(async () => {
    try {
      const { data, total } = await intelligenceHubApi.getBriefings(
        {
          briefing_type: filters.moduleType || undefined,
          status: filters.status || undefined,
          search: filters.search || undefined,
          period_start_after: filters.dateRange[0]?.toISOString(),
          period_end_before: filters.dateRange[1]?.toISOString(),
        },
        pagination.pageSize,
        (pagination.current - 1) * pagination.pageSize,
      );
      setBriefings(data);
      setPagination(prev => ({ ...prev, total }));
    } catch (error) {
      console.error('Failed to fetch briefings:', error);
    }
  }, [filters, pagination.current, pagination.pageSize]);

  const fetchScenarios = useCallback(async () => {
    try {
      const { data, total } = await intelligenceHubApi.getScenarios(
        {
          scenario_type: filters.moduleType || undefined,
          scope: filters.severity || undefined,
          status: filters.status || undefined,
          search: filters.search || undefined,
          created_after: filters.dateRange[0]?.toISOString(),
          created_before: filters.dateRange[1]?.toISOString(),
        },
        pagination.pageSize,
        (pagination.current - 1) * pagination.pageSize,
      );
      setScenarios(data);
      setPagination(prev => ({ ...prev, total }));
    } catch (error) {
      console.error('Failed to fetch scenarios:', error);
    }
  }, [filters, pagination.current, pagination.pageSize]);

  const fetchDecisions = useCallback(async () => {
    try {
      const { data, total } = await intelligenceHubApi.getDecisions(
        {
          decision_type: filters.moduleType || undefined,
          status: filters.status || undefined,
          impact_level: filters.severity || undefined,
          search: filters.search || undefined,
          created_after: filters.dateRange[0]?.toISOString(),
          created_before: filters.dateRange[1]?.toISOString(),
        },
        pagination.pageSize,
        (pagination.current - 1) * pagination.pageSize,
      );
      setDecisions(data);
      setPagination(prev => ({ ...prev, total }));
    } catch (error) {
      console.error('Failed to fetch decisions:', error);
    }
  }, [filters, pagination.current, pagination.pageSize]);

  const fetchModules = useCallback(async () => {
    try {
      const data = await intelligenceHubApi.getModules({
        module_type: filters.moduleType || undefined,
        status: filters.status || undefined,
        search: filters.search || undefined,
      });
      setModules(data);
    } catch (error) {
      console.error('Failed to fetch modules:', error);
    }
  }, [filters]);

  const fetchCorrelations = useCallback(async () => {
    try {
      const data = await intelligenceHubApi.getCorrelationRules({
        rule_type: filters.moduleType || undefined,
        is_active: filters.status === 'active' ? true : filters.status === 'inactive' ? false : undefined,
        search: filters.search || undefined,
      });
      setCorrelations(data);
    } catch (error) {
      console.error('Failed to fetch correlations:', error);
    }
  }, [filters]);

  useEffect(() => {
    fetchAggregatedData();
  }, [fetchAggregatedData]);

  useEffect(() => {
    switch (activeTab) {
      case 'insights':
        fetchInsights();
        break;
      case 'anomalies':
        fetchAnomalies();
        break;
      case 'briefings':
        fetchBriefings();
        break;
      case 'scenarios':
        fetchScenarios();
        break;
      case 'decisions':
        fetchDecisions();
        break;
      case 'modules':
        fetchModules();
        break;
      case 'correlations':
        fetchCorrelations();
        break;
    }
  }, [activeTab, fetchInsights, fetchAnomalies, fetchBriefings, fetchScenarios, fetchDecisions, fetchModules, fetchCorrelations]);

  const getSeverityColor = (severity: string) => {
    switch (severity) {
      case 'critical': return 'red';
      case 'high': return 'orange';
      case 'medium': return 'gold';
      case 'low': return 'blue';
      case 'info': return 'gray';
      default: return 'default';
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'active': return 'green';
      case 'healthy': return 'green';
      case 'completed': return 'green';
      case 'approved': return 'green';
      case 'published': return 'green';
      case 'resolved': return 'green';
      case 'confirmed': return 'green';
      case 'warning': return 'gold';
      case 'at_risk': return 'gold';
      case 'in_progress': return 'blue';
      case 'in_review': return 'blue';
      case 'investigating': return 'blue';
      case 'triaged': return 'blue';
      case 'running': return 'blue';
      case 'critical': return 'red';
      case 'off_track': return 'red';
      case 'failed': return 'red';
      case 'rejected': return 'red';
      case 'false_positive': return 'red';
      case 'error': return 'red';
      case 'inactive': return 'gray';
      case 'draft': return 'gray';
      case 'new': return 'gray';
      case 'detected': return 'gray';
      case 'archived': return 'gray';
      case 'suppressed': return 'gray';
      case 'dismissed': return 'gray';
      case 'rolled_back': return 'gray';
      case 'expired': return 'gray';
      case 'unknown': return 'default';
      default: return 'default';
    }
  };

  const renderModuleHealth = () => {
    if (!aggregatedData?.module_health) return null;

    return Object.entries(aggregatedData.module_health).map(([module, health]) => (
      <Col key={module} xs={24} sm={12} md={8} lg={6}>
        <Card
          bordered={true}
          style={{ borderLeft: `4px solid ${getStatusColor(health.status)}` }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div>
              <Title level={5} style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ textTransform: 'capitalize' }}>{module.replace(/_/g, ' ')}</span>
                <Tag color={getStatusColor(health.status)}>{health.status}</Tag>
              </Title>
              <Text type="secondary" style={{ marginTop: 4 }}>
                Health Score: {health.health_score}/100
              </Text>
            </div>
            <Statistic
              value={health.health_score}
              suffix="%"
              precision={0}
              style={{ fontSize: 24 }}
            />
          </div>
          <Divider style={{ margin: '12px 0' }} />
          <Space direction="vertical" style={{ width: '100%' }}>
            <Space>
              <Text strong>Insights:</Text>
              <Text>{health.active_insights}</Text>
            </Space>
            <Space>
              <Text strong>Anomalies:</Text>
              <Text>{health.active_anomalies}</Text>
            </Space>
            <Space>
              <Text strong>Updated:</Text>
              <Text>{formatDistanceToNow(new Date(health.last_updated), { addSuffix: true })}</Text>
            </Space>
          </Space>
          {health.key_metrics && Object.keys(health.key_metrics).length > 0 && (
            <>
              <Divider style={{ margin: '12px 0' }} />
              <Text strong>Key Metrics:</Text>
              <Space wrap style={{ marginTop: 8 }}>
                {Object.entries(health.key_metrics).slice(0, 3).map(([key, metric]) => (
                  <Tag key={key} color={getStatusColor(metric.status)}>
                    {key}: {metric.value.toLocaleString()} ({metric.trend})
                  </Tag>
                ))}
              </Space>
            </>
          )}
        </Card>
      </Col>
    ));
  };

  const renderCrossModuleInsights = () => {
    if (!aggregatedData?.cross_module_insights) return null;

    return (
      <Card>
        <Title level={4} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <CompassOutlined /> Cross-Module Insights
        </Title>
        <Table
          dataSource={aggregatedData.cross_module_insights}
          columns={[
            { title: 'Type', dataIndex: 'type', width: 120, render: (type: string) => <Tag color={type === 'risk_cascade' ? 'red' : type === 'tradeoff' ? 'orange' : type === 'synergy' ? 'green' : 'blue'}>{type}</Tag> },
            { title: 'Modules', dataIndex: 'modules', width: 200, render: (modules: string[]) => modules.map(m => <Tag key={m} style={{ margin: 2 }}>{m}</Tag>) },
            { title: 'Description', dataIndex: 'description' },
            { title: 'Impact', dataIndex: 'impact', width: 100, render: (impact: string) => <Tag color={impact === 'high' ? 'red' : impact === 'medium' ? 'gold' : 'blue'}>{impact}</Tag> },
            { title: 'Confidence', dataIndex: 'confidence', width: 100, render: (conf: number) => `${conf}%` },
            { title: 'Recommendation', dataIndex: 'recommendation', width: 200 },
          ]}
          pagination={false}
          rowClassName={() => 'cross-module-row'}
        />
      </Card>
    );
  };

  const renderKPIDashboard = () => {
    if (!aggregatedData?.kpi_dashboard) return null;

    const categories: Array<{
      key: keyof typeof aggregatedData.kpi_dashboard;
      label: string;
      icon: React.ReactNode;
    }> = [
      { key: 'financial', label: 'Financial', icon: <DollarCircleOutlined /> },
      { key: 'operational', label: 'Operational', icon: <DashboardOutlined /> },
      { key: 'supply_chain', label: 'Supply Chain', icon: <ContainerOutlined /> },
      { key: 'customer', label: 'Customer', icon: <UserOutlined /> },
      { key: 'sustainability', label: 'Sustainability', icon: <LeafOutlined /> },
    ];

    return (
      <Card>
        <Title level={4} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <DashboardOutlined /> KPI Dashboard
        </Title>
        <Tabs
          items={categories.map(cat => ({
            key: cat.key,
            label: cat.label,
            icon: cat.icon,
            children: aggregatedData.kpi_dashboard[cat.key] ? (
              <Table
                dataSource={Object.entries(aggregatedData.kpi_dashboard[cat.key]).map(([key, kpi]) => ({
                  key,
                  metric: key,
                  current: kpi.current,
                  target: kpi.target,
                  previous: kpi.previous,
                  trend: kpi.trend,
                  status: kpi.status,
                  unit: kpi.unit,
                  change: kpi.previous !== 0 ? ((kpi.current - kpi.previous) / kpi.previous * 100).toFixed(1) : 'N/A',
                }))}
                columns={[
                  { title: 'Metric', dataIndex: 'metric', width: 200 },
                  { title: 'Current', dataIndex: 'current', width: 120, render: (v: number, r: any) => `${v.toLocaleString()} ${r.unit}` },
                  { title: 'Target', dataIndex: 'target', width: 100, render: (v: number, r: any) => `${v.toLocaleString()} ${r.unit}` },
                  { title: 'Previous', dataIndex: 'previous', width: 100, render: (v: number, r: any) => `${v.toLocaleString()} ${r.unit}` },
                  { title: 'Change', dataIndex: 'change', width: 100, render: (v: string) => v !== 'N/A' ? (parseFloat(v) > 0 ? <span style={{ color: '#52c41a' }}>▲ {v}%</span> : <span style={{ color: '#ff4d4f' }}>▼ {v}%</span>) : '-'},
                  { title: 'Trend', dataIndex: 'trend', width: 100, render: (t: string) => (
                    t === 'improving' ? <TrendUpOutlined style={{ color: '#52c41a' }} /> :
                    t === 'declining' ? <TrendDownOutlined style={{ color: '#ff4d4f' }} /> :
                    <MinusCircleOutlined style={{ color: '#faad14' }} />
                  )},
                  { title: 'Status', dataIndex: 'status', width: 100, render: (s: string) => <Tag color={getStatusColor(s)}>{s.replace('_', ' ')}</Tag> },
                ]}
                pagination={false}
              />
            ) : (
              <Empty description="No KPI data available" />
            ),
          }))}
        />
      </Card>
    );
  };

  const renderRiskLandscape = () => {
    if (!aggregatedData?.risk_landscape) return null;

    return (
      <Card>
        <Title level={4} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <RadarOutlined /> Risk Landscape
        </Title>
        <Row gutter={16} style={{ marginBottom: 16 }}>
          <Col span={6}>
            <Statistic
              title="Overall Risk Score"
              value={aggregatedData.risk_landscape.overall_risk_score}
              suffix="/100"
              precision={0}
              valueStyle={{ color: aggregatedData.risk_landscape.overall_risk_score > 70 ? '#ff4d4f' : aggregatedData.risk_landscape.overall_risk_score > 40 ? '#faad14' : '#52c41a' }}
            />
          </Col>
          <Col span={6}>
            <Statistic
              title="Critical Risks"
              value={aggregatedData.risk_landscape.top_risks.filter(r => r.score > 80).length}
              valueStyle={{ color: '#ff4d4f' }}
            />
          </Col>
          <Col span={6}>
            <Statistic
              title="High Risks"
              value={aggregatedData.risk_landscape.top_risks.filter(r => r.score > 60 && r.score <= 80).length}
              valueStyle={{ color: '#faad14' }}
            />
          </Col>
          <Col span={6}>
            <Statistic
              title="Categories"
              value={Object.keys(aggregatedData.risk_landscape.risk_by_category).length}
            />
          </Col>
        </Row>
        <Table
          dataSource={aggregatedData.risk_landscape.top_risks}
          columns={[
            { title: 'Risk', dataIndex: 'title', width: 200 },
            { title: 'Category', dataIndex: 'category', width: 150 },
            { title: 'Score', dataIndex: 'score', width: 80, render: (s: number) => <Tag color={s > 80 ? 'red' : s > 60 ? 'orange' : 'blue'}>{s}</Tag> },
            { title: 'Trend', dataIndex: 'trend', width: 100 },
            { title: 'Mitigation', dataIndex: 'mitigation', width: 200 },
          ]}
          pagination={{ pageSize: 5 }}
        />
      </Card>
    );
  };

  const renderOpportunities = () => {
    if (!aggregatedData?.opportunities) return null;

    return (
      <Card>
        <Title level={4} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <TrophyOutlined /> Opportunities
        </Title>
        <Table
          dataSource={aggregatedData.opportunities}
          columns={[
            { title: 'Opportunity', dataIndex: 'title', width: 200 },
            { title: 'Description', dataIndex: 'description' },
            { title: 'Est. Value', dataIndex: 'estimated_value', width: 120, render: (v: number) => `$${v.toLocaleString()}` },
            { title: 'Confidence', dataIndex: 'confidence', width: 100, render: (c: number) => `${c}%` },
            { title: 'Timeline', dataIndex: 'timeline', width: 120 },
            { title: 'Modules', dataIndex: 'modules', width: 150, render: (m: string[]) => m.map(x => <Tag key={x} style={{ margin: 2 }}>{x}</Tag>) },
            { title: 'Status', dataIndex: 'status', width: 120, render: (s: string) => <Tag color={s === 'captured' ? 'green' : s === 'in_progress' ? 'blue' : s === 'validated' ? 'gold' : 'gray'}>{s}</Tag> },
          ]}
          pagination={{ pageSize: 5 }}
        />
      </Card>
    );
  };

  const renderAlertsSummary = () => {
    if (!aggregatedData?.alerts_summary) return null;

    const { critical, high, medium, low, total, top_alert_modules } = aggregatedData.alerts_summary;

    return (
      <Card>
        <Title level={4} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <BellOutlined /> Alerts Summary (Last 24h)
        </Title>
        <Row gutter={16} style={{ marginBottom: 16 }}>
          <Col span={6}><Statistic title="Total" value={total} /></Col>
          <Col span={6}><Statistic title="Critical" value={critical} valueStyle={{ color: '#ff4d4f' }} /></Col>
          <Col span={6}><Statistic title="High" value={high} valueStyle={{ color: '#faad14' }} /></Col>
          <Col span={6}><Statistic title="Medium" value={medium} valueStyle={{ color: '#1890ff' }} /></Col>
        </Row>
        {top_alert_modules.length > 0 && (
          <Space wrap>
            <Text strong>Top Modules: </Text>
            {top_alert_modules.map((m, i) => <Tag key={m} color="orange">{m}</Tag>)}
          </Space>
        )}
      </Card>
    );
  };

  const renderTrends = () => {
    if (!aggregatedData?.trends) return null;

    return (
      <Card>
        <Title level={4} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <AreaChartOutlined /> Trends
        </Title>
        <Table
          dataSource={aggregatedData.trends}
          columns={[
            { title: 'Metric', dataIndex: 'metric', width: 150 },
            { title: 'Module', dataIndex: 'module', width: 120 },
            { title: 'Direction', dataIndex: 'direction', width: 120, render: (d: string) => d === 'improving' ? <span style={{ color: '#52c41a' }}><TrendUpOutlined /> Improving</span> : d === 'declining' ? <span style={{ color: '#ff4d4f' }}><TrendDownOutlined /> Declining</span> : <span><MinusCircleOutlined /> Stable</span> },
            { title: 'Magnitude', dataIndex: 'magnitude', width: 100, render: (m: number) => m.toFixed(2) },
            { title: 'Confidence', dataIndex: 'confidence', width: 100, render: (c: number) => `${c}%` },
            { title: 'Forecast', dataIndex: 'forecast', width: 120, render: (f: string) => <Tag color={f === 'accelerate' ? 'red' : f === 'reverse' ? 'blue' : 'green'}>{f}</Tag> },
          ]}
          pagination={{ pageSize: 10 }}
        />
      </Card>
    );
  };

  const renderOverviewTab = () => (
    <Spin spinning={loading}>
      <Row gutter={16}>
        <Col xs={24} lg={12}>
          <Card>
            <Title level={4} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <GlobalOutlined /> Module Health
            </Title>
            {aggregatedData ? renderModuleHealth() : <Spin />}
          </Card>
        </Col>
        <Col xs={24} lg={12}>
          <Card>
            {renderCrossModuleInsights()}
          </Card>
        </Col>
        <Col xs={24} lg={12}>
          <Card>
            {renderKPIDashboard()}
          </Card>
        </Col>
        <Col xs={24} lg={12}>
          <Card>
            {renderRiskLandscape()}
          </Card>
        </Col>
        <Col xs={24} lg={12}>
          <Card>
            {renderOpportunities()}
          </Card>
        </Col>
        <Col xs={24} lg={12}>
          <Card>
            {renderAlertsSummary()}
          </Card>
        </Col>
        <Col xs={24}>
          <Card>
            {renderTrends()}
          </Card>
        </Col>
      </Row>
    </Spin>
  );

  const renderDataTable = <T,>(
    data: T[],
    columns: any[],
    rowKey: string,
    onRowClick?: (record: T) => void,
    loading = false,
  ) => (
    <Card>
      <Table
        dataSource={data}
        columns={columns}
        rowKey={rowKey}
        pagination={pagination}
        onChange={({ current, pageSize }) => setPagination({ current, pageSize, total: pagination.total })}
        loading={loading}
        onRow={onRowClick ? (record) => ({ onClick: () => onRowClick(record) }) : undefined}
        rowClassName={() => 'clickable-row'}
      />
    </Card>
  );

  const insightColumns = [
    { title: 'Type', dataIndex: 'insight_type', width: 120, render: (t: string) => <Tag color={t === 'risk' ? 'red' : t === 'anomaly' ? 'orange' : t === 'opportunity' ? 'green' : t === 'prediction' ? 'blue' : 'purple'}>{t}</Tag> },
    { title: 'Severity', dataIndex: 'severity', width: 100, render: (s: string) => <Tag color={getSeverityColor(s)}>{s}</Tag> },
    { title: 'Status', dataIndex: 'status', width: 100, render: (s: string) => <Tag color={getStatusColor(s)}>{s}</Tag> },
    { title: 'Title', dataIndex: 'title', ellipsis: true },
    { title: 'Module', dataIndex: 'module_type', width: 120 },
    { title: 'Impact', dataIndex: 'impact_score', width: 80, render: (v: number) => `${v}` },
    { title: 'Confidence', dataIndex: 'confidence_score', width: 100, render: (v: number) => `${v}%` },
    { title: 'Created', dataIndex: 'created_at', width: 150, render: (d: string) => formatDistanceToNow(new Date(d), { addSuffix: true }) },
  ];

  const anomalyColumns = [
    { title: 'Type', dataIndex: 'anomaly_type', width: 150, render: (t: string) => <Tag color={t.includes('critical') ? 'red' : 'orange'}>{t.replace(/_/g, ' ')}</Tag> },
    { title: 'Severity', dataIndex: 'severity', width: 100, render: (s: string) => <Tag color={getSeverityColor(s)}>{s}</Tag> },
    { title: 'Status', dataIndex: 'status', width: 120, render: (s: string) => <Tag color={getStatusColor(s)}>{s}</Tag> },
    { title: 'Module', dataIndex: 'module', width: 120 },
    { title: 'Entity', dataIndex: 'entity_type', width: 120 },
    { title: 'Metric', dataIndex: 'metric_name', width: 150 },
    { title: 'Value', dataIndex: 'metric_value', width: 100, render: (v: number) => v.toLocaleString() },
    { title: 'Deviation', dataIndex: 'deviation_score', width: 100, render: (v: number) => v.toFixed(2) },
    { title: 'Detected', dataIndex: 'detected_at', width: 150, render: (d: string) => formatDistanceToNow(new Date(d), { addSuffix: true }) },
  ];

  const briefingColumns = [
    { title: 'Type', dataIndex: 'briefing_type', width: 120, render: (t: string) => <Tag>{t}</Tag> },
    { title: 'Status', dataIndex: 'status', width: 120, render: (s: string) => <Tag color={getStatusColor(s)}>{s}</Tag> },
    { title: 'Title', dataIndex: 'title', ellipsis: true },
    { title: 'Period', dataIndex: 'period_start', width: 200, render: (s: string, r: any) => `${format(new Date(s), 'MMM d')} - ${format(new Date(r.period_end), 'MMM d, yyyy')}` },
    { title: 'Audience', dataIndex: 'audience', width: 200, render: (a: string[]) => a.map(x => <Tag key={x} style={{ margin: 2 }}>{x}</Tag>) },
    { title: 'Prepared By', dataIndex: 'prepared_by', width: 120 },
    { title: 'Created', dataIndex: 'created_at', width: 150, render: (d: string) => formatDistanceToNow(new Date(d), { addSuffix: true }) },
  ];

  const scenarioColumns = [
    { title: 'Type', dataIndex: 'scenario_type', width: 120, render: (t: string) => <Tag>{t}</Tag> },
    { title: 'Scope', dataIndex: 'scope', width: 150, render: (s: string) => <Tag color="blue">{s}</Tag> },
    { title: 'Status', dataIndex: 'status', width: 120, render: (s: string) => <Tag color={getStatusColor(s)}>{s}</Tag> },
    { title: 'Name', dataIndex: 'name', ellipsis: true },
    { title: 'Iterations', dataIndex: 'iterations', width: 100, render: (i: number) => i.toLocaleString() },
    { title: 'Completed', dataIndex: 'completed_iterations', width: 100, render: (c: number, r: any) => `${c}/${r.iterations}` },
    { title: 'Time (s)', dataIndex: 'execution_time_seconds', width: 100, render: (t: number) => t?.toFixed(1) || '-' },
    { title: 'Created', dataIndex: 'created_at', width: 150, render: (d: string) => formatDistanceToNow(new Date(d), { addSuffix: true }) },
  ];

  const decisionColumns = [
    { title: 'Type', dataIndex: 'decision_type', width: 120, render: (t: string) => <Tag>{t}</Tag> },
    { title: 'Status', dataIndex: 'status', width: 120, render: (s: string) => <Tag color={getStatusColor(s)}>{s}</Tag> },
    { title: 'Impact', dataIndex: 'impact_level', width: 100, render: (i: string) => <Tag color={getSeverityColor(i)}>{i}</Tag> },
    { title: 'Title', dataIndex: 'title', ellipsis: true },
    { title: 'Selected Option', dataIndex: 'selected_option', width: 150 },
    { title: 'Confidence', dataIndex: 'confidence_score', width: 100, render: (c: number) => `${c}%` },
    { title: 'Decision Maker', dataIndex: 'decision_maker', width: 120 },
    { title: 'Created', dataIndex: 'created_at', width: 150, render: (d: string) => formatDistanceToNow(new Date(d), { addSuffix: true }) },
  ];

  const moduleColumns = [
    { title: 'Type', dataIndex: 'module_type', width: 150 },
    { title: 'Display Name', dataIndex: 'display_name', width: 200 },
    { title: 'Status', dataIndex: 'status', width: 120, render: (s: string) => <Tag color={getStatusColor(s)}>{s}</Tag> },
    { title: 'Health', dataIndex: 'health_score', width: 80, render: (h: number) => `${h}%` },
    { title: 'Schedule', dataIndex: 'processing_schedule', width: 150 },
    { title: 'Last Processed', dataIndex: 'last_processed_at', width: 150, render: (d: string) => d ? formatDistanceToNow(new Date(d), { addSuffix: true }) : 'Never' },
    { title: 'Data Sources', dataIndex: 'data_sources', width: 200, render: (s: string[]) => s.map(x => <Tag key={x} style={{ margin: 2 }}>{x}</Tag>) },
  ];

  const correlationColumns = [
    { title: 'Type', dataIndex: 'rule_type', width: 150, render: (t: string) => <Tag>{t}</Tag> },
    { title: 'Status', dataIndex: 'is_active', width: 100, render: (a: boolean) => <Tag color={a ? 'green' : 'gray'}>{a ? 'Active' : 'Inactive'}</Tag> },
    { title: 'Name', dataIndex: 'name', ellipsis: true },
    { title: 'Source Modules', dataIndex: 'source_modules', width: 200, render: (m: string[]) => m.map(x => <Tag key={x} style={{ margin: 2 }}>{x}</Tag>) },
    { title: 'Target Modules', dataIndex: 'target_modules', width: 200, render: (m: string[]) => m.map(x => <Tag key={x} style={{ margin: 2 }}>{x}</Tag>) },
    { title: 'Confidence', dataIndex: 'confidence_threshold', width: 100, render: (c: number) => `${c}%` },
    { title: 'Triggers', dataIndex: 'trigger_count', width: 80 },
    { title: 'Success Rate', dataIndex: 'success_count', width: 100, render: (s: number, r: any) => r.trigger_count > 0 ? `${(s / r.trigger_count * 100).toFixed(1)}%` : 'N/A' },
  ];

  const handleRowClick = (record: any) => {
    setSelectedItem(record);
    setDetailVisible(true);
  };

  const renderDetailModal = () => {
    if (!selectedItem) return null;

    return (
      <Modal
        title={selectedItem.title || selectedItem.name || 'Details'}
        open={detailVisible}
        onCancel={() => { setDetailVisible(false); setSelectedItem(null); }}
        width={900}
        footer={[
          <Button key="back" onClick={() => { setDetailVisible(false); setSelectedItem(null); }}>Close</Button>,
        ]}
      >
        <Descriptions column={2} size="small">
          {Object.entries(selectedItem).map(([key, value]) => (
            value !== null && value !== undefined && !Array.isArray(value) && typeof value !== 'object' ? (
              <Descriptions.Item key={key} label={key.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase())}>
                {typeof value === 'string' && value.length > 100 ? value.substring(0, 100) + '...' : value}
              </Descriptions.Item>
            ) : null
          ))}
        </Descriptions>
        {selectedItem.data_points && (
          <>
            <Divider>Data Points</Divider>
            <Table dataSource={selectedItem.data_points} columns={[
              { title: 'Label', dataIndex: 'label' },
              { title: 'Value', dataIndex: 'value' },
              { title: 'Unit', dataIndex: 'unit' },
            ]} pagination={false} />
          </>
        )}
        {selectedItem.affected_entities && (
          <>
            <Divider>Affected Entities</Divider>
            <Table dataSource={selectedItem.affected_entities} columns={[
              { title: 'Type', dataIndex: 'type' },
              { title: 'ID', dataIndex: 'id' },
              { title: 'Name', dataIndex: 'name' },
            ]} pagination={false} />
          </>
        )}
      </Modal>
    );
  };

  const handleGenerateBriefing = async () => {
    try {
      setLoading(true);
      await intelligenceHubApi.generateBriefing(generateBriefingType);
      fetchBriefings();
    } catch (error) {
      console.error('Failed to generate briefing:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleRunScenario = async (scenario: PredictiveScenario) => {
    try {
      await intelligenceHubApi.runScenario(scenario.id);
      fetchScenarios();
    } catch (error) {
      console.error('Failed to run scenario:', error);
    }
  };

  const handleTriggerModuleProcessing = async (module: IntelligenceModule) => {
    try {
      await intelligenceHubApi.triggerProcessing([module.module_type]);
      fetchModules();
    } catch (error) {
      console.error('Failed to trigger module processing:', error);
    }
  };

  return (
    <Content style={{ padding: 24, background: '#f0f2f5', minHeight: '100vh' }}>
      <Row gutter={16} style={{ marginBottom: 24 }}>
        <Col>
          <Title level={2} style={{ display: 'flex', alignItems: 'center', gap: 12, margin: 0 }}>
            <BrainOutlined style={{ fontSize: 28, color: '#1890ff' }} />
            <span>Intelligence Hub</span>
            <Badge count={aggregatedData?.alerts_summary?.total || 0} color="red" style={{ marginLeft: 'auto' }}>
              <BellOutlined />
            </Badge>
          </Title>
          <Text type="secondary">Cross-module AI orchestration, insights, decisions, briefings, scenarios & anomalies</Text>
        </Col>
        <Col>
          <Space style={{ float: 'right' }}>
            <Button icon={<ReloadOutlined />} onClick={fetchAggregatedData} loading={refreshing}>
              Refresh
            </Button>
            <Dropdown
              menu={{
                items: [
                  { label: 'Daily Briefing', key: 'daily', icon: <FileTextOutlined />, onClick: () => { setGenerateBriefingType('daily'); handleGenerateBriefing(); } },
                  { label: 'Weekly Briefing', key: 'weekly', icon: <FileTextOutlined />, onClick: () => { setGenerateBriefingType('weekly'); handleGenerateBriefing(); } },
                  { label: 'Monthly Briefing', key: 'monthly', icon: <FileTextOutlined />, onClick: () => { setGenerateBriefingType('monthly'); handleGenerateBriefing(); } },
                  { label: 'Quarterly Briefing', key: 'quarterly', icon: <FileTextOutlined />, onClick: () => { setGenerateBriefingType('quarterly'); handleGenerateBriefing(); } },
                ],
              }}
            >
              <Button icon={<FileTextOutlined />}>Generate Briefing</Button>
            </Dropdown>
            <Button icon={<SyncOutlined />} onClick={fetchAggregatedData} loading={refreshing}>
              Full Sync
            </Button>
          </Space>
        </Col>
      </Row>

      <Card style={{ marginBottom: 24 }}>
        <Form layout="inline" onFinish={(values) => { setFilters(values); setPagination(prev => ({ ...prev, current: 1 })); }}>
          <Row gutter={16} align="center">
            <Col>
              <Form.Item name="dateRange" label="Date Range">
                <RangePicker
                  style={{ width: 280 }}
                  placeholder={['Start', 'End']}
                  allowClear
                />
              </Form.Item>
            </Col>
            <Col>
              <Form.Item name="moduleType" label="Module">
                <Select
                  placeholder="All Modules"
                  style={{ width: 180 }}
                  options={[
                    { value: 'procurement', label: 'Procurement' },
                    { value: 'inventory', label: 'Inventory' },
                    { value: 'supply_chain', label: 'Supply Chain' },
                    { value: 'finance', label: 'Finance' },
                    { value: 'sales', label: 'Sales' },
                    { value: 'operations', label: 'Operations' },
                    { value: 'hr', label: 'HR' },
                    { value: 'risk', label: 'Risk' },
                    { value: 'compliance', label: 'Compliance' },
                    { value: 'sustainability', label: 'Sustainability' },
                    { value: 'customer', label: 'Customer' },
                    { value: 'logistics', label: 'Logistics' },
                    { value: 'manufacturing', label: 'Manufacturing' },
                    { value: 'quality', label: 'Quality' },
                    { value: 'project', label: 'Project' },
                  ]}
                />
              </Form.Item>
            </Col>
            <Col>
              <Form.Item name="severity" label="Severity">
                <Select placeholder="All Severities" style={{ width: 140 }} options={[
                  { value: 'critical', label: 'Critical' },
                  { value: 'high', label: 'High' },
                  { value: 'medium', label: 'Medium' },
                  { value: 'low', label: 'Low' },
                  { value: 'info', label: 'Info' },
                ]} />
              </Form.Item>
            </Col>
            <Col>
              <Form.Item name="status" label="Status">
                <Select placeholder="All Statuses" style={{ width: 140 }} options={[
                  { value: 'new', label: 'New' },
                  { value: 'acknowledged', label: 'Acknowledged' },
                  { value: 'in_progress', label: 'In Progress' },
                  { value: 'resolved', label: 'Resolved' },
                  { value: 'dismissed', label: 'Dismissed' },
                  { value: 'detected', label: 'Detected' },
                  { value: 'triaged', label: 'Triaged' },
                  { value: 'investigating', label: 'Investigating' },
                  { value: 'confirmed', label: 'Confirmed' },
                  { value: 'active', label: 'Active' },
                  { value: 'inactive', label: 'Inactive' },
                  { value: 'running', label: 'Running' },
                  { value: 'completed', label: 'Completed' },
                  { value: 'failed', label: 'Failed' },
                  { value: 'draft', label: 'Draft' },
                  { value: 'approved', label: 'Approved' },
                  { value: 'published', label: 'Published' },
                ]} />
              </Form.Item>
            </Col>
            <Col>
              <Form.Item name="search" label="Search">
                <Input placeholder="Search..." style={{ width: 200 }} prefix={<SearchOutlined />} />
              </Form.Item>
            </Col>
            <Col>
              <Button type="primary" htmlType="submit" icon={<FilterOutlined />}>Apply</Button>
              <Button onClick={() => { setFilters({ dateRange: [], moduleType: '', severity: '', status: '', search: '' }); }}>Reset</Button>
            </Col>
          </Row>
        </Form>
      </Card>

      <Tabs
        activeKey={activeTab}
        onChange={setActiveTab}
        items={[
          { key: 'overview', label: 'Overview', icon: <DashboardOutlined /> },
          { key: 'insights', label: `Insights ${aggregatedData ? '' : ''}`, icon: <LightbulbOutlined />, children: renderDataTable(insights, insightColumns, 'id', handleRowClick) },
          { key: 'anomalies', label: `Anomalies`, icon: <WarningOutlined />, children: renderDataTable(anomalies, anomalyColumns, 'id', handleRowClick) },
          { key: 'briefings', label: `Briefings`, icon: <FileTextOutlined />, children: renderDataTable(briefings, briefingColumns, 'id', handleRowClick) },
          { key: 'scenarios', label: `Scenarios`, icon: <ProjectOutlined />, children: renderDataTable(scenarios, scenarioColumns, 'id', (r) => { setSelectedItem(r); setDetailVisible(true); }) },
          { key: 'decisions', label: `Decisions`, icon: <SafetyOutlined />, children: renderDataTable(decisions, decisionColumns, 'id', handleRowClick) },
          { key: 'modules', label: `Modules`, icon: <DatabaseOutlined />, children: renderDataTable(modules, moduleColumns, 'id', (r) => { setSelectedItem(r); setDetailVisible(true); }) },
          { key: 'correlations', label: `Correlations`, icon: <RadarOutlined />, children: renderDataTable(correlations, correlationColumns, 'id', handleRowClick) },
        ]}
      >
        {activeTab === 'overview' && renderOverviewTab()}
      </Tabs>

      {renderDetailModal()}
    </Content>
  );
};

export default IntelligenceHubDashboard;