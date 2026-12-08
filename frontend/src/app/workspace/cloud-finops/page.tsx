'use client';

import { useState } from 'react';
import {
  Layout, Card, Table, Button, Tag, Select, Tabs, Modal, Form, Space,
  Typography, Row, Col, Statistic, Input, InputNumber, Alert,
} from 'antd';
import {
  PlusOutlined, CloudOutlined, ThunderboltOutlined, CheckOutlined, StopOutlined,
} from '@ant-design/icons';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  cloudFinopsAPI,
  type OptimizationStatus,
  type CloudProvider,
  type CloudEnvironment,
  type AllocationDimension,
  type OptimizationType,
  type OptimizationConfidence,
  type OptimizationEffort,
  type CommitmentType,
  type CommitmentTerm,
  type CloudBudgetScope,
  type CloudBudgetPeriod,
  type CreateCostRecordDto,
  type CreateBudgetDto,
  type CreateRecommendationDto,
  type CreateCommitmentDto,
} from '@/lib/api-client';
import { format } from 'date-fns';

const { Title, Text } = Typography;
const { Content } = Layout;

const PROVIDERS: CloudProvider[] = ['aws', 'azure', 'gcp', 'oracle', 'other'];
const ENVIRONMENTS: CloudEnvironment[] = ['prod', 'staging', 'dev', 'sandbox'];
const BUDGET_SCOPES: CloudBudgetScope[] = ['account', 'team', 'cost_center', 'service', 'provider'];
const BUDGET_PERIODS: CloudBudgetPeriod[] = ['monthly', 'quarterly', 'annual'];
const ALLOC_DIMS: AllocationDimension[] = ['team', 'costCenter', 'service', 'environment'];
const REC_TYPES: OptimizationType[] = ['rightsizing', 'idle_resource', 'reserved_instance', 'spot', 'storage_tiering', 'orphaned_volume', 'autoscaling', 'committed_use'];
const CONFIDENCES: OptimizationConfidence[] = ['high', 'medium', 'low'];
const EFFORTS: OptimizationEffort[] = ['low', 'medium', 'high'];
const COMMITMENT_TYPES: CommitmentType[] = ['reserved_instance', 'savings_plan', 'committed_use'];
const TERMS: CommitmentTerm[] = ['1_year', '3_year'];

const pretty = (v: string | undefined | null) => (v || '').replace(/_/g, ' ');
const fmtMoney = (v: number | undefined) => Number(v ?? 0).toLocaleString(undefined, { maximumFractionDigits: 2 });
const fmtDate = (v: string | null | undefined) => (v ? format(new Date(v), 'MMM d, yyyy') : '-');

/* ------------------------------------------------------------- component */

export default function CloudFinopsPage() {
  const [activeTab, setActiveTab] = useState('costs');
  const [showCostModal, setShowCostModal] = useState(false);
  const [showBudgetModal, setShowBudgetModal] = useState(false);
  const [showRecModal, setShowRecModal] = useState(false);
  const [showCommitmentModal, setShowCommitmentModal] = useState(false);
  const [allocationDim, setAllocationDim] = useState<AllocationDimension>('team');
  const [costForm] = Form.useForm();
  const [budgetForm] = Form.useForm();
  const [recForm] = Form.useForm();
  const [commitmentForm] = Form.useForm();
  const queryClient = useQueryClient();

  /* ------------------------------------------------ data */
  const { data: summary, isLoading: summaryLoading } = useQuery({
    queryKey: ['finops-summary'],
    queryFn: () => cloudFinopsAPI.getSummary(),
  });

  const [cFilters, setCFilters] = useState({ provider: '' as CloudProvider | '', environment: '' as CloudEnvironment | '', service: '', page: 1, limit: 20 });
  const { data: costsData, isLoading: costsLoading } = useQuery({
    queryKey: ['finops-costs', cFilters],
    queryFn: () => cloudFinopsAPI.listCosts({
      provider: cFilters.provider || undefined,
      environment: cFilters.environment || undefined,
      service: cFilters.service || undefined,
      page: cFilters.page,
      limit: cFilters.limit,
    }),
  });

  const { data: anomaliesData, isLoading: anomaliesLoading } = useQuery({
    queryKey: ['finops-anomalies'],
    queryFn: () => cloudFinopsAPI.listAnomalies(),
  });

  const { data: budgetsData } = useQuery({
    queryKey: ['finops-budgets'],
    queryFn: () => cloudFinopsAPI.listBudgets(),
  });

  const { data: budgetAlertsData } = useQuery({
    queryKey: ['finops-budget-alerts'],
    queryFn: () => cloudFinopsAPI.listBudgetAlerts(),
  });

  const [recFilters, setRecFilters] = useState<{ status: OptimizationStatus | ''; type: OptimizationType | '' }>({ status: '', type: '' });
  const { data: recsData, isLoading: recsLoading } = useQuery({
    queryKey: ['finops-recommendations', recFilters],
    queryFn: () => cloudFinopsAPI.listRecommendations({
      status: recFilters.status || undefined,
      type: recFilters.type || undefined,
    }),
  });

  const { data: commitmentsData } = useQuery({
    queryKey: ['finops-commitments'],
    queryFn: () => cloudFinopsAPI.listCommitments(),
  });

  const { data: allocationData } = useQuery({
    queryKey: ['finops-allocation', allocationDim],
    queryFn: () => cloudFinopsAPI.getAllocation(allocationDim),
  });

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ['finops-costs'] });
    queryClient.invalidateQueries({ queryKey: ['finops-anomalies'] });
    queryClient.invalidateQueries({ queryKey: ['finops-budgets'] });
    queryClient.invalidateQueries({ queryKey: ['finops-budget-alerts'] });
    queryClient.invalidateQueries({ queryKey: ['finops-recommendations'] });
    queryClient.invalidateQueries({ queryKey: ['finops-commitments'] });
    queryClient.invalidateQueries({ queryKey: ['finops-allocation'] });
    queryClient.invalidateQueries({ queryKey: ['finops-summary'] });
  };

  /* ------------------------------------------------ mutations */
  const createCost = useMutation({
    mutationFn: (dto: CreateCostRecordDto) => cloudFinopsAPI.createCost(dto),
    onSuccess: () => { setShowCostModal(false); costForm.resetFields(); invalidateAll(); },
  });

  const archiveCost = useMutation({
    mutationFn: (id: string) => cloudFinopsAPI.archiveCost(id),
    onSuccess: invalidateAll,
  });

  const detectAnomalies = useMutation({
    mutationFn: () => cloudFinopsAPI.detectAnomalies(),
    onSuccess: invalidateAll,
  });

  const createBudget = useMutation({
    mutationFn: (dto: CreateBudgetDto) => cloudFinopsAPI.createBudget(dto),
    onSuccess: () => { setShowBudgetModal(false); budgetForm.resetFields(); invalidateAll(); },
  });

  const createRec = useMutation({
    mutationFn: (dto: CreateRecommendationDto) => cloudFinopsAPI.createRecommendation(dto),
    onSuccess: () => { setShowRecModal(false); recForm.resetFields(); invalidateAll(); },
  });

  const implementRec = useMutation({
    mutationFn: (id: string) => cloudFinopsAPI.implementRecommendation(id),
    onSuccess: invalidateAll,
  });

  const dismissRec = useMutation({
    mutationFn: (id: string) => cloudFinopsAPI.dismissRecommendation(id),
    onSuccess: invalidateAll,
  });

  const createCommitment = useMutation({
    mutationFn: (dto: CreateCommitmentDto) => cloudFinopsAPI.createCommitment(dto),
    onSuccess: () => { setShowCommitmentModal(false); commitmentForm.resetFields(); invalidateAll(); },
  });

  /* ------------------------------------------------ columns */
  const costColumns = [
    { title: 'Provider', dataIndex: 'provider', key: 'provider', width: 100, render: (v: string) => <Tag>{String(v).toUpperCase()}</Tag> },
    { title: 'Service', dataIndex: 'service', key: 'service', ellipsis: true },
    { title: 'Account', dataIndex: 'accountId', key: 'accountId', width: 150, render: (v: string | null) => v || '-' },
    { title: 'Region', dataIndex: 'region', key: 'region', width: 110, render: (v: string | null) => v || '-' },
    { title: 'Cost Center', dataIndex: 'costCenter', key: 'costCenter', width: 130, render: (v: string | null) => v || '-' },
    { title: 'Environment', dataIndex: 'environment', key: 'environment', width: 110 },
    { title: 'Cost', dataIndex: 'costAmount', key: 'costAmount', align: 'right' as const, render: fmtMoney },
    { title: 'Usage', key: 'usage', align: 'right' as const, render: (_: unknown, r: any) => `${Number(r.usageAmount ?? 0).toLocaleString()} ${r.usageUnit || ''}` },
    { title: 'Billing Date', dataIndex: 'billingDate', key: 'billingDate', width: 120, render: fmtDate },
    {
      title: 'Anomaly', dataIndex: 'anomalyFlag', key: 'anomalyFlag', width: 100,
      render: (v: boolean, r: any) => (v ? <Tag color="red">{Number(r.anomalyScore ?? 0).toFixed(2)}</Tag> : '-'),
    },
    {
      title: 'Actions', key: 'actions', width: 100,
      render: (_: unknown, r: any) => (
        <Button size="small" danger onClick={() => archiveCost.mutate(r.id)}>Archive</Button>
      ),
    },
  ];

  const anomalyColumns = [
    { title: 'Provider', dataIndex: 'provider', key: 'provider', width: 100, render: (v: string) => String(v).toUpperCase() },
    { title: 'Service', dataIndex: 'service', key: 'service', ellipsis: true },
    { title: 'Team', dataIndex: 'team', key: 'team', render: (v: string | null) => v || '-' },
    { title: 'Cost', dataIndex: 'costAmount', key: 'costAmount', align: 'right' as const, render: fmtMoney },
    { title: 'Score', dataIndex: 'anomalyScore', key: 'anomalyScore', width: 100, align: 'right' as const, render: (v: number) => <Tag color="red">{Number(v ?? 0).toFixed(2)}</Tag> },
    { title: 'Billing Date', dataIndex: 'billingDate', key: 'billingDate', width: 120, render: fmtDate },
  ];

  const budgetColumns = [
    { title: 'Name', dataIndex: 'name', key: 'name' },
    { title: 'Scope', key: 'scope', render: (_: unknown, r: any) => `${pretty(r.scope)}${r.scopeValue ? `: ${r.scopeValue}` : ''}` },
    { title: 'Period', dataIndex: 'period', key: 'period', width: 100, render: pretty },
    { title: 'Budget', dataIndex: 'amount', key: 'amount', align: 'right' as const, render: fmtMoney },
    { title: 'Spent', dataIndex: 'spent', key: 'spent', align: 'right' as const, render: fmtMoney },
    {
      title: 'Status', dataIndex: 'status', key: 'status', width: 110,
      render: (s: string) => <Tag color={s === 'breached' ? 'red' : s === 'warning' ? 'gold' : 'green'}>{pretty(s)}</Tag>,
    },
    {
      title: 'Active', dataIndex: 'active', key: 'active', width: 80,
      render: (v: boolean) => (v ? <Tag color="green">yes</Tag> : <Tag>no</Tag>),
    },
  ];

  const recColumns = [
    { title: 'Type', dataIndex: 'type', key: 'type', width: 150, render: pretty },
    { title: 'Resource', dataIndex: 'resourceId', key: 'resourceId', width: 160, ellipsis: true },
    { title: 'Service', dataIndex: 'service', key: 'service', width: 120 },
    { title: 'Current / Month', dataIndex: 'currentMonthlyCost', key: 'currentMonthlyCost', align: 'right' as const, render: fmtMoney },
    { title: 'Savings / Month', dataIndex: 'estimatedMonthlySavings', key: 'estimatedMonthlySavings', align: 'right' as const, render: (v: number) => <Text strong>{fmtMoney(v)}</Text> },
    { title: 'Confidence', dataIndex: 'confidence', key: 'confidence', width: 110 },
    { title: 'Effort', dataIndex: 'effort', key: 'effort', width: 90 },
    {
      title: 'Status', dataIndex: 'status', key: 'status', width: 120,
      render: (s: string) => <Tag color={s === 'implemented' ? 'success' : s === 'in_progress' ? 'processing' : s === 'dismissed' || s === 'expired' ? 'default' : 'gold'}>{pretty(s)}</Tag>,
    },
    { title: 'Implemented', dataIndex: 'implementedAt', key: 'implementedAt', width: 120, render: fmtDate },
    {
      title: 'Actions', key: 'actions', width: 200,
      render: (_: unknown, r: any) => (
        r.status === 'open' || r.status === 'in_progress' ? (
          <Space size={4}>
            <Button size="small" type="primary" icon={<CheckOutlined />} onClick={() => implementRec.mutate(r.id)}>Implement</Button>
            <Button size="small" icon={<StopOutlined />} onClick={() => dismissRec.mutate(r.id)}>Dismiss</Button>
          </Space>
        ) : '-'
      ),
    },
  ];

  const commitmentColumns = [
    { title: 'Type', dataIndex: 'type', key: 'type', width: 150, render: pretty },
    { title: 'Provider', dataIndex: 'provider', key: 'provider', width: 100, render: (v: string) => String(v).toUpperCase() },
    { title: 'Service', dataIndex: 'service', key: 'service' },
    { title: 'Term', dataIndex: 'term', key: 'term', width: 100, render: pretty },
    { title: 'Upfront', dataIndex: 'upfrontCost', key: 'upfrontCost', align: 'right' as const, render: fmtMoney },
    { title: 'Monthly', dataIndex: 'monthlyCost', key: 'monthlyCost', align: 'right' as const, render: fmtMoney },
    {
      title: 'Utilization', dataIndex: 'utilizationPercent', key: 'utilizationPercent', width: 120, align: 'right' as const,
      render: (v: number) => `${Number(v ?? 0).toFixed(1)}%`,
    },
    {
      title: 'Status', dataIndex: 'status', key: 'status', width: 110,
      render: (s: string) => <Tag color={s === 'active' ? 'green' : s === 'expiring' ? 'gold' : 'default'}>{s}</Tag>,
    },
    { title: 'End', dataIndex: 'endDate', key: 'endDate', width: 120, render: fmtDate },
  ];

  const allocationColumns = [
    { title: 'Dimension', dataIndex: 'key', key: 'key', ellipsis: true },
    { title: 'Spend', dataIndex: 'spend', key: 'spend', align: 'right' as const, render: fmtMoney },
    { title: 'Usage', dataIndex: 'usage', key: 'usage', align: 'right' as const, render: (v: number) => Number(v ?? 0).toLocaleString() },
    { title: 'Records', dataIndex: 'records', key: 'records', align: 'right' as const },
    { title: 'Share', dataIndex: 'share', key: 'share', align: 'right' as const, render: (v: number) => `${Number(v ?? 0).toFixed(1)}%` },
  ];

  return (
    <Layout style={{ minHeight: '100vh', background: '#f5f5f5' }}>
      <Content style={{ padding: 24 }}>
        <Row justify="space-between" align="middle" style={{ marginBottom: 16 }}>
          <Title level={3} style={{ margin: 0 }}>
            <CloudOutlined style={{ marginRight: 8 }} />
            Cloud FinOps
          </Title>
          <Button icon={<ThunderboltOutlined />} loading={detectAnomalies.isPending} onClick={() => detectAnomalies.mutate(undefined)}>
            Detect Anomalies
          </Button>
        </Row>

        <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
          <Col xs={24} sm={8} lg={6}><Card loading={summaryLoading}><Statistic title="Total Spend" value={summary?.totalSpend ?? 0} precision={2} /></Card></Col>
          <Col xs={24} sm={8} lg={6}><Card loading={summaryLoading}><Statistic title="Current Period" value={summary?.currentPeriodSpend ?? 0} precision={2} suffix={summary?.trendPercent !== undefined ? `(${Number(summary.trendPercent).toFixed(1)}%)` : undefined} /></Card></Col>
          <Col xs={24} sm={8} lg={6}><Card loading={summaryLoading}><Statistic title="Potential Monthly Savings" value={summary?.potentialMonthlySavings ?? 0} precision={2} /></Card></Col>
          <Col xs={24} sm={8} lg={6}><Card loading={summaryLoading}><Statistic title="Anomalies" value={summary?.anomalies ?? 0} /></Card></Col>
        </Row>

        <Card>
          <Tabs activeKey={activeTab} onChange={setActiveTab} items={[
            {
              key: 'costs',
              label: 'Cost Records',
              children: (
                <>
                  <Space style={{ marginBottom: 12 }} wrap>
                    <Select
                      allowClear placeholder="Provider" style={{ width: 140 }}
                      onChange={(v) => setCFilters({ ...cFilters, provider: v || '', page: 1 })}
                    >
                      {PROVIDERS.map((p) => <Select.Option key={p} value={p}>{p.toUpperCase()}</Select.Option>)}
                    </Select>
                    <Select
                      allowClear placeholder="Environment" style={{ width: 140 }}
                      onChange={(v) => setCFilters({ ...cFilters, environment: v || '', page: 1 })}
                    >
                      {ENVIRONMENTS.map((e) => <Select.Option key={e} value={e}>{e}</Select.Option>)}
                    </Select>
                    <Input
                      allowClear placeholder="Service" style={{ width: 200 }}
                      onChange={(e) => setCFilters({ ...cFilters, service: e.target.value, page: 1 })}
                    />
                    <Button type="primary" icon={<PlusOutlined />} onClick={() => setShowCostModal(true)}>Record Cost</Button>
                  </Space>
                  <Table
                    rowKey="id" loading={costsLoading} columns={costColumns}
                    dataSource={costsData?.data || []}
                    pagination={{
                      current: costsData?.page || 1, pageSize: cFilters.limit,
                      total: costsData?.total || 0, showSizeChanger: true,
                      onChange: (page, limit) => setCFilters({ ...cFilters, page, limit }),
                    }}
                  />
                </>
              ),
            },
            {
              key: 'anomalies',
              label: 'Anomalies',
              children: (
                <>
                  <Row gutter={[16, 16]} style={{ marginBottom: 12 }}>
                    <Col><Statistic title="Flagged Records" value={anomaliesData?.total ?? 0} /></Col>
                    <Col><Statistic title="Potential Savings" value={fmtMoney(summary?.potentialMonthlySavings)} prefix="₹ " /></Col>
                  </Row>
                  <Table rowKey="id" loading={anomaliesLoading} columns={anomalyColumns} dataSource={anomaliesData?.data || []} pagination={false} />
                </>
              ),
            },
            {
              key: 'budgets',
              label: 'Budgets',
              children: (
                <>
                  <Space style={{ marginBottom: 12 }} wrap>
                    <Button type="primary" icon={<PlusOutlined />} onClick={() => setShowBudgetModal(true)}>New Budget</Button>
                    <Text type="secondary">{`${summary?.activeBudgets ?? 0} active · ${summary?.warningBudgets ?? 0} warning · ${summary?.breachedBudgets ?? 0} breached`}</Text>
                  </Space>
                  <Table rowKey="id" columns={budgetColumns} dataSource={budgetsData?.data || []} pagination={false} style={{ marginBottom: 16 }} />
                  {Array.isArray(budgetAlertsData?.data) && budgetAlertsData.data.length > 0 && (
                    <Alert
                      type="warning" showIcon
                      message={`${budgetAlertsData.data.length} budget alert(s)`}
                      description={
                        <ul style={{ margin: 0, paddingLeft: 18 }}>
                          {budgetAlertsData.data.slice(0, 5).map((a) => (
                            <li key={a.id}>{`${a.name} (${pretty(a.scope)}${a.scopeValue ? `: ${a.scopeValue}` : ''}) — ${Number(a.utilization ?? 0).toFixed(1)}% used, status ${pretty(a.status)}`}</li>
                          ))}
                        </ul>
                      }
                    />
                  )}
                </>
              ),
            },
            {
              key: 'recommendations',
              label: 'Optimization',
              children: (
                <>
                  <Space style={{ marginBottom: 12 }} wrap>
                    <Input
                      allowClear placeholder="Status" style={{ width: 180 }}
                      onChange={(e) => setRecFilters({ ...recFilters, status: e.target.value as OptimizationStatus | '' })}
                    />
                    <Select
                      allowClear placeholder="Type" style={{ width: 200 }}
                      onChange={(v) => setRecFilters({ ...recFilters, type: v || '' })}
                    >
                      {REC_TYPES.map((t) => <Select.Option key={t} value={t}>{pretty(t)}</Select.Option>)}
                    </Select>
                    <Button type="primary" icon={<PlusOutlined />} onClick={() => setShowRecModal(true)}>Add Recommendation</Button>
                  </Space>
                  <Table rowKey="id" loading={recsLoading} columns={recColumns} dataSource={recsData?.data || []} pagination={false} />
                </>
              ),
            },
            {
              key: 'commitments',
              label: 'Commitments',
              children: (
                <>
                  <Space style={{ marginBottom: 12 }} wrap>
                    <Button type="primary" icon={<PlusOutlined />} onClick={() => setShowCommitmentModal(true)}>New Commitment</Button>
                    <Text type="secondary">{`${summary?.totalCommitments ?? 0} total · ${summary?.expiringCommitments ?? 0} expiring · avg utilization ${Number(summary?.averageCommitmentUtilization ?? 0).toFixed(1)}%`}</Text>
                  </Space>
                  <Table rowKey="id" columns={commitmentColumns} dataSource={commitmentsData?.data || []} pagination={false} />
                </>
              ),
            },
            {
              key: 'allocation',
              label: 'Allocation',
              children: (
                <>
                  <Space style={{ marginBottom: 12 }} wrap>
                    <Select value={allocationDim} style={{ width: 200 }} onChange={(v) => setAllocationDim(v)}>
                      {ALLOC_DIMS.map((d) => <Select.Option key={d} value={d}>{pretty(d)}</Select.Option>)}
                    </Select>
                    <Statistic title="Total Spend" value={fmtMoney(allocationData?.totalSpend)} prefix="₹ " />
                  </Space>
                  <Table rowKey="key" columns={allocationColumns} dataSource={allocationData?.data || []} pagination={false} />
                </>
              ),
            },
          ]} />
        </Card>

        {/* ------------------------------------------------------- modals */}
        <Modal
          title="Record Cloud Cost" open={showCostModal} onCancel={() => setShowCostModal(false)}
          onOk={() => costForm.submit()} confirmLoading={createCost.isPending}
        >
          <Form
            form={costForm} layout="vertical"
            initialValues={{ provider: 'aws', environment: 'prod' }}
            onFinish={(v) => createCost.mutate({
              service: v.service,
              costAmount: Number(v.costAmount || 0),
              provider: v.provider,
              accountId: v.accountId,
              region: v.region,
              costCenter: v.costCenter,
              team: v.team,
              environment: v.environment,
              usageAmount: v.usageAmount !== undefined && v.usageAmount !== null ? Number(v.usageAmount) : undefined,
              usageUnit: v.usageUnit,
              currency: v.currency,
              billingDate: v.billingDate ? new Date(v.billingDate).toISOString() : undefined,
              tags: v.tags ? JSON.parse(v.tags) : undefined,
            })}
          >
            <Form.Item name="service" label="Service" rules={[{ required: true }]}><Input /></Form.Item>
            <Form.Item name="costAmount" label="Cost Amount" rules={[{ required: true }]}><InputNumber style={{ width: '100%' }} precision={4} min={0} /></Form.Item>
            <Form.Item name="provider" label="Provider"><Select>{PROVIDERS.map((p) => <Select.Option key={p} value={p}>{p.toUpperCase()}</Select.Option>)}</Select></Form.Item>
            <Form.Item name="accountId" label="Account ID"><Input /></Form.Item>
            <Form.Item name="region" label="Region"><Input /></Form.Item>
            <Form.Item name="costCenter" label="Cost Center"><Input /></Form.Item>
            <Form.Item name="team" label="Team"><Input /></Form.Item>
            <Form.Item name="environment" label="Environment"><Select>{ENVIRONMENTS.map((e) => <Select.Option key={e} value={e}>{e}</Select.Option>)}</Select></Form.Item>
            <Form.Item name="usageAmount" label="Usage Amount"><InputNumber style={{ width: '100%' }} precision={4} min={0} /></Form.Item>
            <Form.Item name="usageUnit" label="Usage Unit"><Input placeholder="hours" /></Form.Item>
            <Form.Item name="currency" label="Currency" initialValue="INR"><Input maxLength={3} /></Form.Item>
            <Form.Item name="billingDate" label="Billing Date"><Input type="date" style={{ width: '100%' }} /></Form.Item>
            <Form.Item name="tags" label="Tags (JSON)" tooltip='Optional string map, e.g. { "app": "web" }'><Input.TextArea rows={2} /></Form.Item>
          </Form>
        </Modal>

        <Modal
          title="New Budget" open={showBudgetModal} onCancel={() => setShowBudgetModal(false)}
          onOk={() => budgetForm.submit()} confirmLoading={createBudget.isPending}
        >
          <Form
            form={budgetForm} layout="vertical"
            initialValues={{ period: 'monthly', scope: 'team', thresholdPercent: 80 }}
            onFinish={(v) => createBudget.mutate({
              name: v.name,
              amount: Number(v.amount || 0),
              scope: v.scope,
              scopeValue: v.scopeValue,
              period: v.period,
              thresholdPercent: v.thresholdPercent !== undefined ? Number(v.thresholdPercent) : undefined,
              alertEmails: v.alertEmails ? String(v.alertEmails).split(',').map((s: string) => s.trim()).filter(Boolean) : undefined,
              startDate: v.startDate ? new Date(v.startDate).toISOString() : undefined,
              endDate: v.endDate ? new Date(v.endDate).toISOString() : undefined,
            })}
          >
            <Form.Item name="name" label="Name" rules={[{ required: true }]}><Input /></Form.Item>
            <Form.Item name="amount" label="Amount" rules={[{ required: true }]}><InputNumber style={{ width: '100%' }} precision={2} min={0} /></Form.Item>
            <Form.Item name="scope" label="Scope"><Select>{BUDGET_SCOPES.map((s) => <Select.Option key={s} value={s}>{pretty(s)}</Select.Option>)}</Select></Form.Item>
            <Form.Item name="scopeValue" label="Scope Value" tooltip="Team name, cost center, service name, provider, or account id"><Input /></Form.Item>
            <Form.Item name="period" label="Period"><Select>{BUDGET_PERIODS.map((p) => <Select.Option key={p} value={p}>{p}</Select.Option>)}</Select></Form.Item>
            <Form.Item name="thresholdPercent" label="Alert Threshold (%)"><InputNumber style={{ width: '100%' }} min={1} max={100} /></Form.Item>
            <Form.Item name="alertEmails" label="Alert Emails" tooltip="Comma separated"><Input /></Form.Item>
            <Form.Item name="startDate" label="Start Date"><Input type="date" style={{ width: '100%' }} /></Form.Item>
            <Form.Item name="endDate" label="End Date"><Input type="date" style={{ width: '100%' }} /></Form.Item>
          </Form>
        </Modal>

        <Modal
          title="Add Recommendation" open={showRecModal} onCancel={() => setShowRecModal(false)}
          onOk={() => recForm.submit()} confirmLoading={createRec.isPending}
        >
          <Form
            form={recForm} layout="vertical"
            initialValues={{ type: 'rightsizing', confidence: 'high', effort: 'low' }}
            onFinish={(v) => createRec.mutate({
              type: v.type,
              resourceId: v.resourceId,
              service: v.service,
              currentMonthlyCost: Number(v.currentMonthlyCost || 0),
              region: v.region,
              team: v.team,
              confidence: v.confidence,
              effort: v.effort,
              rationale: v.rationale,
              owner: v.owner,
            })}
          >
            <Form.Item name="type" label="Type" rules={[{ required: true }]}><Select>{REC_TYPES.map((t) => <Select.Option key={t} value={t}>{pretty(t)}</Select.Option>)}</Select></Form.Item>
            <Form.Item name="resourceId" label="Resource ID" rules={[{ required: true }]}><Input /></Form.Item>
            <Form.Item name="service" label="Service" rules={[{ required: true }]}><Input /></Form.Item>
            <Form.Item name="currentMonthlyCost" label="Current Monthly Cost" rules={[{ required: true }]}><InputNumber style={{ width: '100%' }} precision={2} min={0} /></Form.Item>
            <Form.Item name="region" label="Region"><Input /></Form.Item>
            <Form.Item name="team" label="Team"><Input /></Form.Item>
            <Form.Item name="confidence" label="Confidence"><Select>{CONFIDENCES.map((c) => <Select.Option key={c} value={c}>{c}</Select.Option>)}</Select></Form.Item>
            <Form.Item name="effort" label="Effort"><Select>{EFFORTS.map((e) => <Select.Option key={e} value={e}>{e}</Select.Option>)}</Select></Form.Item>
            <Form.Item name="rationale" label="Rationale"><Input.TextArea rows={3} /></Form.Item>
            <Form.Item name="owner" label="Owner"><Input /></Form.Item>
          </Form>
        </Modal>

        <Modal
          title="New Commitment" open={showCommitmentModal} onCancel={() => setShowCommitmentModal(false)}
          onOk={() => commitmentForm.submit()} confirmLoading={createCommitment.isPending}
        >
          <Form
            form={commitmentForm} layout="vertical"
            initialValues={{ type: 'reserved_instance', provider: 'aws', term: '1_year' }}
            onFinish={(v) => createCommitment.mutate({
              type: v.type,
              service: v.service,
              provider: v.provider,
              region: v.region,
              term: v.term,
              upfrontCost: v.upfrontCost !== undefined ? Number(v.upfrontCost) : undefined,
              monthlyCost: v.monthlyCost !== undefined ? Number(v.monthlyCost) : undefined,
              coveragePercent: v.coveragePercent !== undefined ? Number(v.coveragePercent) : undefined,
              startDate: v.startDate ? new Date(v.startDate).toISOString() : undefined,
              endDate: v.endDate ? new Date(v.endDate).toISOString() : undefined,
            })}
          >
            <Form.Item name="type" label="Type" rules={[{ required: true }]}>
              <Select>{COMMITMENT_TYPES.map((t) => <Select.Option key={t} value={t}>{pretty(t)}</Select.Option>)}</Select>
            </Form.Item>
            <Form.Item name="service" label="Service" rules={[{ required: true }]}><Input /></Form.Item>
            <Form.Item name="provider" label="Provider"><Select>{PROVIDERS.map((p) => <Select.Option key={p} value={p}>{p.toUpperCase()}</Select.Option>)}</Select></Form.Item>
            <Form.Item name="region" label="Region"><Input /></Form.Item>
            <Form.Item name="term" label="Term"><Select>{TERMS.map((t) => <Select.Option key={t} value={t}>{pretty(t)}</Select.Option>)}</Select></Form.Item>
            <Form.Item name="upfrontCost" label="Upfront Cost"><InputNumber style={{ width: '100%' }} precision={2} min={0} /></Form.Item>
            <Form.Item name="monthlyCost" label="Monthly Cost"><InputNumber style={{ width: '100%' }} precision={2} min={0} /></Form.Item>
            <Form.Item name="coveragePercent" label="Coverage (%)"><InputNumber style={{ width: '100%' }} min={0} max={100} /></Form.Item>
            <Form.Item name="startDate" label="Start Date"><Input type="date" style={{ width: '100%' }} /></Form.Item>
            <Form.Item name="endDate" label="End Date"><Input type="date" style={{ width: '100%' }} /></Form.Item>
          </Form>
        </Modal>
      </Content>
    </Layout>
  );
}