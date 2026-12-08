'use client';

import { useState } from 'react';
import {
  Layout,
  Card,
  Table,
  Button,
  Tag,
  Select,
  Tabs,
  Modal,
  Form,
  Space,
  Typography,
  Row,
  Col,
  Statistic,
  Input,
  Alert,
  Popconfirm,
} from 'antd';
import {
  BulbOutlined,
  ThunderboltOutlined,
  FileTextOutlined,
  CheckOutlined,
  CloseOutlined,
  PlayCircleOutlined,
  AlertOutlined,
  SyncOutlined,
  PlusOutlined,
} from '@ant-design/icons';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import { useAuthStore } from '@/stores/auth-store';
import {
  intelligenceHubApi,
  type AggregatedIntelligence,
  type Insight,
  type CorrelationRule,
  type DecisionRecord,
  type ExecutiveBriefing,
  type PredictiveScenario,
  type AnomalyAlert,
} from '@/lib/api-client';

const { Title, Text } = Typography;
const { Content } = Layout;

const severityColor: Record<string, string> = {
  critical: 'red',
  high: 'volcano',
  medium: 'orange',
  low: 'blue',
  info: 'default',
};

const statusColor: Record<string, string> = {
  active: 'green',
  healthy: 'green',
  approved: 'green',
  published: 'green',
  executed: 'green',
  resolved: 'green',
  completed: 'green',
  new: 'blue',
  pending: 'gold',
  acknowledged: 'cyan',
  in_progress: 'processing',
  warning: 'orange',
  critical: 'red',
  rejected: 'red',
  failed: 'red',
};

const fmtDate = (v?: string) => (v ? format(new Date(v), 'MMM d, yyyy HH:mm') : '-');

export default function IntelligenceHubPage() {
  const { user } = useAuthStore();
  const actorId = user?.id || 'current-user';
  const queryClient = useQueryClient();

  const [activeTab, setActiveTab] = useState('overview');
  const [insightSeverity, setInsightSeverity] = useState<string>('');
  const [showRuleModal, setShowRuleModal] = useState(false);
  const [showDecisionModal, setShowDecisionModal] = useState(false);
  const [ruleForm] = Form.useForm();
  const [decisionForm] = Form.useForm();

  const { data: aggregated, isLoading: aggLoading } = useQuery<AggregatedIntelligence>({
    queryKey: ['ih-aggregated'],
    queryFn: () => intelligenceHubApi.getAggregatedIntelligence(false),
  });

  const { data: insightsRes, isLoading: insightsLoading } = useQuery({
    queryKey: ['ih-insights', insightSeverity],
    queryFn: () =>
      intelligenceHubApi.getInsights({
        severity: insightSeverity || undefined,
      }),
  });

  const { data: rules = [], isLoading: rulesLoading } = useQuery<CorrelationRule[]>({
    queryKey: ['ih-rules'],
    queryFn: () => intelligenceHubApi.getCorrelationRules(),
  });

  const { data: decisionsRes, isLoading: decisionsLoading } = useQuery({
    queryKey: ['ih-decisions'],
    queryFn: () => intelligenceHubApi.getDecisions(),
  });

  const { data: briefingsRes, isLoading: briefingsLoading } = useQuery({
    queryKey: ['ih-briefings'],
    queryFn: () => intelligenceHubApi.getBriefings(),
  });

  const { data: scenariosRes, isLoading: scenariosLoading } = useQuery({
    queryKey: ['ih-scenarios'],
    queryFn: () => intelligenceHubApi.getScenarios(),
  });

  const { data: anomaliesRes, isLoading: anomaliesLoading } = useQuery({
    queryKey: ['ih-anomalies'],
    queryFn: () => intelligenceHubApi.getAnomalies(),
  });

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ['ih-aggregated'] });
    queryClient.invalidateQueries({ queryKey: ['ih-insights'] });
    queryClient.invalidateQueries({ queryKey: ['ih-rules'] });
    queryClient.invalidateQueries({ queryKey: ['ih-decisions'] });
    queryClient.invalidateQueries({ queryKey: ['ih-briefings'] });
    queryClient.invalidateQueries({ queryKey: ['ih-scenarios'] });
    queryClient.invalidateQueries({ queryKey: ['ih-anomalies'] });
  };

  const refreshAggMut = useMutation({
    mutationFn: () => intelligenceHubApi.invalidateCache(),
    onSuccess: invalidateAll,
  });

  const generateCrossInsightsMut = useMutation({
    mutationFn: () => intelligenceHubApi.generateCrossModuleInsights(),
    onSuccess: invalidateAll,
  });

  const ackInsightMut = useMutation({
    mutationFn: (id: string) => intelligenceHubApi.acknowledgeInsight(id, actorId),
    onSuccess: invalidateAll,
  });

  const resolveInsightMut = useMutation({
    mutationFn: (id: string) =>
      intelligenceHubApi.resolveInsight(id, actorId, 'Resolved from Intelligence Hub workspace'),
    onSuccess: invalidateAll,
  });

  const createRuleMut = useMutation({
    mutationFn: (vals: any) =>
      intelligenceHubApi.createCorrelationRule({
        name: vals.name,
        description: vals.description,
        rule_type: vals.rule_type,
        source_modules: String(vals.source_modules || '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        target_modules: String(vals.target_modules || '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        operators: ['threshold_cross'],
        conditions: [{ field: 'severity', operator: 'equals', value: 'high' }] as any,
        actions: ['create_insight'],
      }),
    onSuccess: () => {
      setShowRuleModal(false);
      ruleForm.resetFields();
      invalidateAll();
    },
  });

  const deleteRuleMut = useMutation({
    mutationFn: (id: string) => intelligenceHubApi.deleteCorrelationRule(id),
    onSuccess: invalidateAll,
  });

  const createDecisionMut = useMutation({
    mutationFn: (vals: any) =>
      intelligenceHubApi.createDecision({
        title: vals.title,
        description: vals.description,
        rationale: vals.rationale,
        decision_type: vals.decision_type,
        impact_level: vals.impact_level,
      }),
    onSuccess: () => {
      setShowDecisionModal(false);
      decisionForm.resetFields();
      invalidateAll();
    },
  });

  const approveDecisionMut = useMutation({
    mutationFn: (id: string) =>
      intelligenceHubApi.approveDecision(id, actorId, user?.role || 'admin', 'Approved in Hub'),
    onSuccess: invalidateAll,
  });

  const rejectDecisionMut = useMutation({
    mutationFn: (id: string) =>
      intelligenceHubApi.rejectDecision(id, actorId, user?.role || 'admin', 'Rejected in Hub'),
    onSuccess: invalidateAll,
  });

  const executeDecisionMut = useMutation({
    mutationFn: (id: string) => intelligenceHubApi.executeDecision(id, actorId),
    onSuccess: invalidateAll,
  });

  const generateBriefingMut = useMutation({
    mutationFn: (type: string) => intelligenceHubApi.generateBriefing(type),
    onSuccess: invalidateAll,
  });

  const publishBriefingMut = useMutation({
    mutationFn: (id: string) => intelligenceHubApi.publishBriefing(id, ['executive_team']),
    onSuccess: invalidateAll,
  });

  const runDetectionMut = useMutation({
    mutationFn: () => intelligenceHubApi.runDetectionCycle(),
    onSuccess: invalidateAll,
  });

  const resolveAnomalyMut = useMutation({
    mutationFn: (id: string) =>
      intelligenceHubApi.resolveAnomaly(id, actorId, 'Resolved via Intelligence Hub'),
    onSuccess: invalidateAll,
  });

  const runScenarioMut = useMutation({
    mutationFn: (id: string) => intelligenceHubApi.runScenario(id),
    onSuccess: invalidateAll,
  });

  const insights: Insight[] = insightsRes?.data || [];
  const decisions: DecisionRecord[] = decisionsRes?.data || [];
  const briefings: ExecutiveBriefing[] = briefingsRes?.data || [];
  const scenarios: PredictiveScenario[] = scenariosRes?.data || [];
  const anomalies: AnomalyAlert[] = anomaliesRes?.data || [];
  const moduleHealthRows = Object.values(aggregated?.module_health || {});

  return (
    <Layout style={{ background: '#f8fafc', minHeight: '100vh' }}>
      <Content style={{ padding: 24 }}>
        <Row justify="space-between" align="middle" style={{ marginBottom: 20 }}>
          <Col>
            <Title level={3} style={{ margin: 0 }}>
              Enterprise Intelligence Hub
            </Title>
            <Text type="secondary">
              Cross-module AI insights, correlation rules, decision orchestration, executive briefings, and anomaly radar
            </Text>
          </Col>
          <Col>
            <Space>
              <Button
                icon={<SyncOutlined />}
                loading={refreshAggMut.isPending}
                onClick={() => refreshAggMut.mutate()}
              >
                Refresh Cache
              </Button>
              <Button
                icon={<AlertOutlined />}
                loading={runDetectionMut.isPending}
                onClick={() => runDetectionMut.mutate()}
              >
                Run Anomaly Scan
              </Button>
              <Button
                type="primary"
                icon={<ThunderboltOutlined />}
                loading={generateCrossInsightsMut.isPending}
                onClick={() => generateCrossInsightsMut.mutate()}
              >
                Synthesize Insights
              </Button>
            </Space>
          </Col>
        </Row>

        <Row gutter={16} style={{ marginBottom: 20 }}>
          <Col xs={12} md={4}>
            <Card>
              <Statistic title="Insights" value={insightsRes?.total ?? insights.length} prefix={<BulbOutlined />} />
            </Card>
          </Col>
          <Col xs={12} md={4}>
            <Card>
              <Statistic title="Correlation Rules" value={rules.length} prefix={<ThunderboltOutlined />} />
            </Card>
          </Col>
          <Col xs={12} md={4}>
            <Card>
              <Statistic title="Decisions" value={decisionsRes?.total ?? decisions.length} prefix={<CheckOutlined />} />
            </Card>
          </Col>
          <Col xs={12} md={4}>
            <Card>
              <Statistic title="Briefings" value={briefingsRes?.total ?? briefings.length} prefix={<FileTextOutlined />} />
            </Card>
          </Col>
          <Col xs={12} md={4}>
            <Card>
              <Statistic title="Scenarios" value={scenariosRes?.total ?? scenarios.length} prefix={<PlayCircleOutlined />} />
            </Card>
          </Col>
          <Col xs={12} md={4}>
            <Card>
              <Statistic
                title="Active Anomalies"
                value={anomaliesRes?.total ?? anomalies.length}
                valueStyle={{ color: anomalies.length > 0 ? '#dc2626' : '#16a34a' }}
                prefix={<AlertOutlined />}
              />
            </Card>
          </Col>
        </Row>

        <Card>
          <Tabs
            activeKey={activeTab}
            onChange={setActiveTab}
            items={[
              {
                key: 'overview',
                label: 'Aggregated Intelligence',
                children: (
                  <>
                    {aggregated?.executive_summary && (
                      <Alert
                        type="info"
                        showIcon
                        style={{ marginBottom: 16 }}
                        message="Executive Intelligence Summary"
                        description={aggregated.executive_summary}
                      />
                    )}
                    <Table
                      rowKey="module"
                      loading={aggLoading}
                      dataSource={moduleHealthRows}
                      columns={[
                        { title: 'Module', dataIndex: 'module', render: (v: string) => <Tag color="geekblue">{v}</Tag> },
                        {
                          title: 'Status',
                          dataIndex: 'status',
                          render: (s: string) => <Tag color={statusColor[s] || 'default'}>{s}</Tag>,
                        },
                        { title: 'Health Score', dataIndex: 'health_score' },
                        { title: 'Active Insights', dataIndex: 'active_insights' },
                        { title: 'Active Anomalies', dataIndex: 'active_anomalies' },
                        { title: 'Updated', dataIndex: 'last_updated', render: fmtDate },
                      ]}
                    />
                  </>
                ),
              },
              {
                key: 'insights',
                label: `AI Insights (${insights.length})`,
                children: (
                  <>
                    <Space style={{ marginBottom: 16 }}>
                      <Select
                        allowClear
                        placeholder="Filter severity"
                        style={{ width: 160 }}
                        value={insightSeverity || undefined}
                        onChange={(v) => setInsightSeverity(v || '')}
                        options={['critical', 'high', 'medium', 'low', 'info'].map((s) => ({
                          label: s.toUpperCase(),
                          value: s,
                        }))}
                      />
                    </Space>
                    <Table
                      rowKey="id"
                      loading={insightsLoading}
                      dataSource={insights}
                      columns={[
                        { title: 'Title', dataIndex: 'title' },
                        { title: 'Module', dataIndex: 'module_type', render: (v: string) => <Tag>{v}</Tag> },
                        {
                          title: 'Severity',
                          dataIndex: 'severity',
                          render: (s: string) => <Tag color={severityColor[s] || 'default'}>{s}</Tag>,
                        },
                        {
                          title: 'Status',
                          dataIndex: 'status',
                          render: (s: string) => <Tag color={statusColor[s] || 'default'}>{s}</Tag>,
                        },
                        { title: 'Impact', dataIndex: 'impact_score' },
                        { title: 'Confidence', dataIndex: 'confidence_score' },
                        {
                          title: 'Actions',
                          key: 'actions',
                          render: (_: any, r: Insight) => (
                            <Space>
                              <Button
                                size="small"
                                disabled={r.status !== 'new'}
                                onClick={() => ackInsightMut.mutate(r.id)}
                              >
                                Acknowledge
                              </Button>
                              <Button
                                size="small"
                                type="primary"
                                disabled={r.status === 'resolved'}
                                onClick={() => resolveInsightMut.mutate(r.id)}
                              >
                                Resolve
                              </Button>
                            </Space>
                          ),
                        },
                      ]}
                    />
                  </>
                ),
              },
              {
                key: 'rules',
                label: `Correlation Rules (${rules.length})`,
                children: (
                  <>
                    <Space style={{ marginBottom: 16 }}>
                      <Button type="primary" icon={<PlusOutlined />} onClick={() => setShowRuleModal(true)}>
                        Add Correlation Rule
                      </Button>
                    </Space>
                    <Table
                      rowKey="id"
                      loading={rulesLoading}
                      dataSource={rules}
                      columns={[
                        { title: 'Name', dataIndex: 'name' },
                        { title: 'Type', dataIndex: 'rule_type', render: (v: string) => <Tag>{v}</Tag> },
                        {
                          title: 'Source Modules',
                          dataIndex: 'source_modules',
                          render: (arr: string[]) => (arr || []).join(', '),
                        },
                        {
                          title: 'Target Modules',
                          dataIndex: 'target_modules',
                          render: (arr: string[]) => (arr || []).join(', '),
                        },
                        { title: 'Triggers', dataIndex: 'trigger_count' },
                        {
                          title: 'Active',
                          dataIndex: 'is_active',
                          render: (v: boolean) => <Tag color={v ? 'green' : 'default'}>{v ? 'Yes' : 'No'}</Tag>,
                        },
                        {
                          title: 'Action',
                          key: 'action',
                          render: (_: any, r: CorrelationRule) => (
                            <Popconfirm title="Delete rule?" onConfirm={() => deleteRuleMut.mutate(r.id)}>
                              <Button size="small" danger>
                                Delete
                              </Button>
                            </Popconfirm>
                          ),
                        },
                      ]}
                    />
                  </>
                ),
              },
              {
                key: 'decisions',
                label: `Decision Records (${decisions.length})`,
                children: (
                  <>
                    <Space style={{ marginBottom: 16 }}>
                      <Button type="primary" icon={<PlusOutlined />} onClick={() => setShowDecisionModal(true)}>
                        Propose Decision
                      </Button>
                    </Space>
                    <Table
                      rowKey="id"
                      loading={decisionsLoading}
                      dataSource={decisions}
                      columns={[
                        { title: 'Title', dataIndex: 'title' },
                        { title: 'Type', dataIndex: 'decision_type', render: (v: string) => <Tag>{v}</Tag> },
                        {
                          title: 'Impact',
                          dataIndex: 'impact_level',
                          render: (s: string) => <Tag color={severityColor[s] || 'default'}>{s}</Tag>,
                        },
                        {
                          title: 'Status',
                          dataIndex: 'status',
                          render: (s: string) => <Tag color={statusColor[s] || 'default'}>{s}</Tag>,
                        },
                        {
                          title: 'Actions',
                          key: 'actions',
                          render: (_: any, r: DecisionRecord) => (
                            <Space>
                              <Button
                                size="small"
                                icon={<CheckOutlined />}
                                disabled={r.status !== 'pending'}
                                onClick={() => approveDecisionMut.mutate(r.id)}
                              >
                                Approve
                              </Button>
                              <Button
                                size="small"
                                danger
                                icon={<CloseOutlined />}
                                disabled={r.status !== 'pending'}
                                onClick={() => rejectDecisionMut.mutate(r.id)}
                              >
                                Reject
                              </Button>
                              <Button
                                size="small"
                                type="primary"
                                disabled={r.status !== 'approved'}
                                onClick={() => executeDecisionMut.mutate(r.id)}
                              >
                                Execute
                              </Button>
                            </Space>
                          ),
                        },
                      ]}
                    />
                  </>
                ),
              },
              {
                key: 'briefings',
                label: `Executive Briefings (${briefings.length})`,
                children: (
                  <>
                    <Space style={{ marginBottom: 16 }}>
                      <Button
                        type="primary"
                        loading={generateBriefingMut.isPending}
                        onClick={() => generateBriefingMut.mutate('daily')}
                      >
                        Generate Daily Briefing
                      </Button>
                      <Button
                        loading={generateBriefingMut.isPending}
                        onClick={() => generateBriefingMut.mutate('weekly')}
                      >
                        Generate Weekly Briefing
                      </Button>
                    </Space>
                    <Table
                      rowKey="id"
                      loading={briefingsLoading}
                      dataSource={briefings}
                      columns={[
                        { title: 'Title', dataIndex: 'title' },
                        { title: 'Type', dataIndex: 'briefing_type', render: (v: string) => <Tag>{v}</Tag> },
                        {
                          title: 'Status',
                          dataIndex: 'status',
                          render: (s: string) => <Tag color={statusColor[s] || 'default'}>{s}</Tag>,
                        },
                        { title: 'Period Start', dataIndex: 'period_start', render: fmtDate },
                        { title: 'Period End', dataIndex: 'period_end', render: fmtDate },
                        {
                          title: 'Action',
                          key: 'action',
                          render: (_: any, r: ExecutiveBriefing) => (
                            <Button
                              size="small"
                              disabled={r.status === 'published'}
                              onClick={() => publishBriefingMut.mutate(r.id)}
                            >
                              Publish
                            </Button>
                          ),
                        },
                      ]}
                    />
                  </>
                ),
              },
              {
                key: 'anomalies',
                label: `Anomalies & Scenarios (${anomalies.length})`,
                children: (
                  <Row gutter={16}>
                    <Col xs={24} lg={14}>
                      <Card size="small" title="Anomaly Alerts">
                        <Table
                          rowKey="id"
                          loading={anomaliesLoading}
                          dataSource={anomalies}
                          size="small"
                          columns={[
                            { title: 'Title', dataIndex: 'title' },
                            { title: 'Module', dataIndex: 'module', render: (v: string) => <Tag>{v}</Tag> },
                            {
                              title: 'Severity',
                              dataIndex: 'severity',
                              render: (s: string) => <Tag color={severityColor[s] || 'default'}>{s}</Tag>,
                            },
                            {
                              title: 'Status',
                              dataIndex: 'status',
                              render: (s: string) => <Tag color={statusColor[s] || 'default'}>{s}</Tag>,
                            },
                            {
                              title: 'Action',
                              key: 'action',
                              render: (_: any, r: AnomalyAlert) => (
                                <Button
                                  size="small"
                                  disabled={r.status === 'resolved'}
                                  onClick={() => resolveAnomalyMut.mutate(r.id)}
                                >
                                  Resolve
                                </Button>
                              ),
                            },
                          ]}
                        />
                      </Card>
                    </Col>
                    <Col xs={24} lg={10}>
                      <Card size="small" title="Predictive Scenarios">
                        <Table
                          rowKey="id"
                          loading={scenariosLoading}
                          dataSource={scenarios}
                          size="small"
                          columns={[
                            { title: 'Name', dataIndex: 'name' },
                            {
                              title: 'Status',
                              dataIndex: 'status',
                              render: (s: string) => <Tag color={statusColor[s] || 'default'}>{s}</Tag>,
                            },
                            {
                              title: 'Run',
                              key: 'run',
                              render: (_: any, r: PredictiveScenario) => (
                                <Button size="small" onClick={() => runScenarioMut.mutate(r.id)}>
                                  Run
                                </Button>
                              ),
                            },
                          ]}
                        />
                      </Card>
                    </Col>
                  </Row>
                ),
              },
            ]}
          />
        </Card>

        <Modal
          title="Create Correlation Rule"
          open={showRuleModal}
          onCancel={() => setShowRuleModal(false)}
          onOk={() => ruleForm.submit()}
          confirmLoading={createRuleMut.isPending}
        >
          <Form
            form={ruleForm}
            layout="vertical"
            initialValues={{
              rule_type: 'temporal',
              source_modules: 'procurement,supply_chain',
              target_modules: 'finance,risk',
            }}
            onFinish={(vals) => createRuleMut.mutate(vals)}
          >
            <Form.Item name="name" label="Rule Name" rules={[{ required: true }]}>
              <Input placeholder="Supplier Delay -> Working Capital Impact" />
            </Form.Item>
            <Form.Item name="rule_type" label="Rule Type" rules={[{ required: true }]}>
              <Select
                options={['temporal', 'causal', 'statistical', 'semantic', 'domain_knowledge', 'ml_discovered'].map((t) => ({
                  label: t,
                  value: t,
                }))}
              />
            </Form.Item>
            <Form.Item name="source_modules" label="Source Modules (comma-separated)" rules={[{ required: true }]}>
              <Input />
            </Form.Item>
            <Form.Item name="target_modules" label="Target Modules (comma-separated)" rules={[{ required: true }]}>
              <Input />
            </Form.Item>
            <Form.Item name="description" label="Description">
              <Input.TextArea rows={2} />
            </Form.Item>
          </Form>
        </Modal>

        <Modal
          title="Propose Decision Record"
          open={showDecisionModal}
          onCancel={() => setShowDecisionModal(false)}
          onOk={() => decisionForm.submit()}
          confirmLoading={createDecisionMut.isPending}
        >
          <Form
            form={decisionForm}
            layout="vertical"
            initialValues={{ decision_type: 'strategic', impact_level: 'high' }}
            onFinish={(vals) => createDecisionMut.mutate(vals)}
          >
            <Form.Item name="title" label="Title" rules={[{ required: true }]}>
              <Input placeholder="Dual-source critical semiconductor component" />
            </Form.Item>
            <Form.Item name="decision_type" label="Decision Type" rules={[{ required: true }]}>
              <Select
                options={['strategic', 'tactical', 'operational', 'automated', 'manual_override', 'escalation'].map((t) => ({
                  label: t,
                  value: t,
                }))}
              />
            </Form.Item>
            <Form.Item name="impact_level" label="Impact Level" rules={[{ required: true }]}>
              <Select
                options={['low', 'medium', 'high', 'critical'].map((t) => ({
                  label: t,
                  value: t,
                }))}
              />
            </Form.Item>
            <Form.Item name="description" label="Description" rules={[{ required: true }]}>
              <Input.TextArea rows={2} />
            </Form.Item>
            <Form.Item name="rationale" label="Rationale">
              <Input.TextArea rows={2} />
            </Form.Item>
          </Form>
        </Modal>
      </Content>
    </Layout>
  );
}
