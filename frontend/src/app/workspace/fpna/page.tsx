'use client';

import { useState } from 'react';
import {
  Layout, Card, Table, Button, Tag, Select, Tabs, Modal, Form, Space,
  Typography, Row, Col, Statistic, Input, InputNumber, Alert, Switch,
} from 'antd';
import {
  PlusOutlined, ThunderboltOutlined, FundOutlined, AlertOutlined, BarChartOutlined,
} from '@ant-design/icons';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  fpnaAPI,
  type FpnaPlan,
  type FpnaPlanStatus,
  type FpnaPlanType,
  type FpnaBudgetLine,
  type FpnaScenario,
  type FpnaVarianceAlert,
  type FpnaSummary,
  type FpnaCreatePlanDto,
  type CreateBudgetLineDto,
  type CreateScenarioDto,
  FPNA_PLAN_TRANSITIONS,
} from '@/lib/api-client';
import { format } from 'date-fns';

const { Title, Text } = Typography;
const { Content } = Layout;

/* ------------------------------------------------------------------ UI maps */

const PLAN_TYPES: FpnaPlanType[] = ['operating', 'capital', 'revenue', 'strategic', 'zero_based'];
const CATEGORIES = ['revenue', 'cogs', 'opex', 'capex', 'payroll', 'marketing', 'other'] as const;
const SCENARIO_TYPES = ['base', 'best_case', 'worst_case', 'stress_test', 'custom'] as const;

const statusColor: Record<string, string> = {
  draft: 'default', submitted: 'gold', under_review: 'orange',
  approved: 'blue', active: 'success', locked: 'purple',
};

const varianceColor: Record<string, string> = {
  favorable: 'green', unfavorable: 'red', on_track: 'blue',
};

const fmtMoney = (v: number | undefined) => Number(v ?? 0).toLocaleString(undefined, { maximumFractionDigits: 2 });
const fmtDate = (v: string | null | undefined) => (v ? format(new Date(v), 'MMM d, yyyy') : '-');

/* ------------------------------------------------------------- component */

export default function FpnaPage() {
  const [activeTab, setActiveTab] = useState('plans');
  const [showPlanModal, setShowPlanModal] = useState(false);
  const [showLineModal, setShowLineModal] = useState(false);
  const [showScenarioModal, setShowScenarioModal] = useState(false);
  const [selectedPlanId, setSelectedPlanId] = useState('');
  const [planForm] = Form.useForm();
  const [lineForm] = Form.useForm();
  const [scenarioForm] = Form.useForm();
  const queryClient = useQueryClient();

  /* ------------------------------------------------ data */
  const { data: summary, isLoading: summaryLoading } = useQuery<FpnaSummary>({
    queryKey: ['fpna-summary'],
    queryFn: () => fpnaAPI.getSummary(),
  });

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ['fpna-plans'] });
    queryClient.invalidateQueries({ queryKey: ['fpna-plan-detail'] });
    queryClient.invalidateQueries({ queryKey: ['fpna-alerts'] });
    queryClient.invalidateQueries({ queryKey: ['fpna-summary'] });
  };

  const [pFilters, setPFilters] = useState({ search: '', status: '' as FpnaPlanStatus | '', page: 1, limit: 20 });
  const { data: plansData, isLoading: plansLoading } = useQuery({
    queryKey: ['fpna-plans', pFilters],
    queryFn: () => fpnaAPI.listPlans({
      search: pFilters.search || undefined,
      status: pFilters.status || undefined,
      page: pFilters.page,
      limit: pFilters.limit,
    }),
  });

  const { data: detail, isLoading: detailLoading } = useQuery({
    queryKey: ['fpna-plan-detail', selectedPlanId],
    enabled: !!selectedPlanId,
    queryFn: () => fpnaAPI.getPlan(selectedPlanId),
  });

  const { data: alertsData, isLoading: alertsLoading } = useQuery({
    queryKey: ['fpna-alerts'],
    queryFn: () => fpnaAPI.listAlerts(),
  });

  /* ------------------------------------------------ mutations */
  const createPlan = useMutation({
    mutationFn: (dto: FpnaCreatePlanDto) => fpnaAPI.createPlan(dto),
    onSuccess: () => { setShowPlanModal(false); planForm.resetFields(); invalidateAll(); },
  });

  const transitionPlan = useMutation({
    mutationFn: ({ id, status }: { id: string; status: FpnaPlanStatus }) => fpnaAPI.transitionPlanStatus(id, { status }),
    onSuccess: invalidateAll,
  });

  const archivePlan = useMutation({
    mutationFn: (id: string) => fpnaAPI.archivePlan(id),
    onSuccess: invalidateAll,
  });

  const recalc = useMutation({
    mutationFn: (id: string) => fpnaAPI.recalculateVariance(id),
    onSuccess: invalidateAll,
  });

  const createLine = useMutation({
    mutationFn: ({ id, dto }: { id: string; dto: CreateBudgetLineDto }) => fpnaAPI.createBudgetLines(id, [dto]),
    onSuccess: () => { setShowLineModal(false); lineForm.resetFields(); invalidateAll(); },
  });

  const createScenario = useMutation({
    mutationFn: ({ id, dto }: { id: string; dto: CreateScenarioDto }) => fpnaAPI.createScenario(id, dto),
    onSuccess: () => { setShowScenarioModal(false); scenarioForm.resetFields(); invalidateAll(); },
  });

  const updateAlert = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'acknowledged' | 'resolved' }) => fpnaAPI.updateAlert(id, status),
    onSuccess: invalidateAll,
  });

  /* ------------------------------------------------ columns */
  const planColumns = [
    { title: 'Code', dataIndex: 'planCode', key: 'planCode', width: 110 },
    { title: 'Name', dataIndex: 'name', key: 'name', ellipsis: true },
    { title: 'Fiscal Year', dataIndex: 'fiscalYear', key: 'fiscalYear', width: 110 },
    { title: 'Type', dataIndex: 'planType', key: 'planType', width: 110, render: (v: string) => (v || '').replace(/_/g, ' ') },
    {
      title: 'Status', dataIndex: 'status', key: 'status', width: 120,
      render: (s: FpnaPlanStatus) => <Tag color={statusColor[s] || 'default'}>{(s || '').replace(/_/g, ' ')}</Tag>,
    },
    { title: 'Budget', dataIndex: 'budgetTotal', key: 'budgetTotal', align: 'right' as const, render: fmtMoney },
    { title: 'Actual', dataIndex: 'actualTotal', key: 'actualTotal', align: 'right' as const, render: fmtMoney },
    {
      title: 'Variance', dataIndex: 'varianceTotal', key: 'varianceTotal', align: 'right' as const, width: 160,
      render: (v: number) => <Tag color={v < 0 ? 'red' : 'green'}>{fmtMoney(v)}</Tag>,
    },
    { title: 'Period', key: 'period', width: 200, render: (_: unknown, r: FpnaPlan) => `${fmtDate(r.periodStart)} - ${fmtDate(r.periodEnd)}` },
    {
      title: 'Actions', key: 'actions', width: 300,
      render: (_: unknown, r: FpnaPlan) => (
        <Space size={4} wrap>
          <Button size="small" onClick={() => { setSelectedPlanId(r.id); setActiveTab('lines'); }}>Lines & Scenarios</Button>
          {FPNA_PLAN_TRANSITIONS[r.status]?.map((next: FpnaPlanStatus) => (
            <Button key={next} size="small" type="primary" onClick={() => transitionPlan.mutate({ id: r.id, status: next })}>
              {next.replace(/_/g, ' ')}
            </Button>
          ))}
          <Button size="small" icon={<ThunderboltOutlined />} onClick={() => recalc.mutate(r.id)}>Recalc</Button>
          <Button size="small" danger icon={<AlertOutlined />} onClick={() => archivePlan.mutate(r.id)}>Archive</Button>
        </Space>
      ),
    },
  ];

  const lineColumns = [
    { title: 'Category', dataIndex: 'category', key: 'category' },
    { title: 'Cost Center', dataIndex: 'costCenter', key: 'costCenter' },
    { title: 'Account', dataIndex: 'accountCode', key: 'accountCode', render: (v: string | null) => v || '-' },
    { title: 'Period', dataIndex: 'period', key: 'period' },
    { title: 'Budget', dataIndex: 'budgetAmount', key: 'budgetAmount', align: 'right' as const, render: fmtMoney },
    { title: 'Actual', dataIndex: 'actualAmount', key: 'actualAmount', align: 'right' as const, render: fmtMoney },
    {
      title: 'Variance', key: 'variance', width: 170,
      render: (_: unknown, r: FpnaBudgetLine) => (
        <Space size={4}>
          <Tag color={varianceColor[r.varianceStatus] || 'default'}>{(r.varianceStatus || '').replace(/_/g, ' ')}</Tag>
          <span>{`${fmtMoney(r.varianceAmount)} (${Number(r.variancePercent ?? 0).toFixed(1)}%)`}</span>
        </Space>
      ),
    },
    { title: 'Owner', dataIndex: 'owner', key: 'owner', render: (v: string | null) => v || '-' },
  ];

  const scenarioColumns = [
    { title: 'Name', dataIndex: 'name', key: 'name' },
    { title: 'Type', dataIndex: 'scenarioType', key: 'scenarioType', render: (v: string) => (v || '').replace(/_/g, ' ') },
    { title: 'Revenue', dataIndex: 'projectedRevenue', key: 'projectedRevenue', align: 'right' as const, render: fmtMoney },
    { title: 'Cost', dataIndex: 'projectedCost', key: 'projectedCost', align: 'right' as const, render: fmtMoney },
    { title: 'Margin', dataIndex: 'projectedMargin', key: 'projectedMargin', align: 'right' as const, render: fmtMoney },
    {
      title: 'Weight', dataIndex: 'probabilityWeight', key: 'probabilityWeight', align: 'right' as const,
      render: (v: number) => `${Number(v ?? 0).toFixed(0)}%`,
    },
    {
      title: 'Primary', dataIndex: 'isPrimary', key: 'isPrimary', width: 90,
      render: (v: boolean) => (v ? <Tag color="blue">primary</Tag> : '-'),
    },
  ];

  const alertColumns = [
    {
      title: 'Severity', dataIndex: 'severity', key: 'severity', width: 100,
      render: (s: string) => <Tag color={s === 'critical' ? 'red' : s === 'warning' ? 'gold' : 'blue'}>{s}</Tag>,
    },
    { title: 'Title', dataIndex: 'title', key: 'title', ellipsis: true },
    { title: 'Message', dataIndex: 'message', key: 'message', ellipsis: true },
    { title: 'Threshold', dataIndex: 'thresholdPercent', key: 'thresholdPercent', width: 100, align: 'right' as const, render: (v: number) => `${Number(v ?? 0).toFixed(1)}%` },
    { title: 'Status', dataIndex: 'status', key: 'status', width: 110, render: (s: string) => <Tag>{s}</Tag> },
    { title: 'Created', dataIndex: 'createdAt', key: 'createdAt', width: 120, render: fmtDate },
    {
      title: 'Actions', key: 'actions', width: 200,
      render: (_: unknown, r: FpnaVarianceAlert) => (
        r.status === 'open' ? (
          <Space size={4}>
            <Button size="small" onClick={() => updateAlert.mutate({ id: r.id, status: 'acknowledged' })}>Acknowledge</Button>
            <Button size="small" type="primary" onClick={() => updateAlert.mutate({ id: r.id, status: 'resolved' })}>Resolve</Button>
          </Space>
        ) : '-'
      ),
    },
  ];

  return (
    <Layout style={{ minHeight: '100vh', background: '#f5f5f5' }}>
      <Content style={{ padding: 24 }}>
        <Row justify="space-between" align="middle" style={{ marginBottom: 16 }}>
          <Title level={3} style={{ margin: 0 }}>
            <FundOutlined style={{ marginRight: 8 }} />
            Financial Planning & Analysis
          </Title>
          <Button type="primary" icon={<PlusOutlined />} onClick={() => setShowPlanModal(true)}>New Plan</Button>
        </Row>

        <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
          <Col xs={24} sm={8} lg={6}><Card loading={summaryLoading}><Statistic title="Plans" value={summary?.totalPlans ?? 0} /></Card></Col>
          <Col xs={24} sm={8} lg={6}><Card loading={summaryLoading}><Statistic title="Total Budget" value={summary?.totalBudget ?? 0} precision={2} /></Card></Col>
          <Col xs={24} sm={8} lg={6}><Card loading={summaryLoading}><Statistic title="Total Actual" value={summary?.totalActual ?? 0} precision={2} /></Card></Col>
          <Col xs={24} sm={8} lg={6}><Card loading={summaryLoading}><Statistic title="Open Alerts" value={summary?.openAlerts ?? 0} /></Card></Col>
        </Row>

        <Card>
          <Tabs activeKey={activeTab} onChange={setActiveTab} items={[
            {
              key: 'plans',
              label: 'Plans',
              children: (
                <>
                  <Space style={{ marginBottom: 12 }} wrap>
                    <Input
                      allowClear placeholder="Search name / code" style={{ width: 240 }}
                      onChange={(e) => setPFilters({ ...pFilters, search: e.target.value, page: 1 })}
                    />
                  </Space>
                  <Table
                    rowKey="id" loading={plansLoading} columns={planColumns}
                    dataSource={plansData?.data || []}
                    pagination={{
                      current: plansData?.page || 1, pageSize: pFilters.limit,
                      total: plansData?.total || 0, showSizeChanger: true,
                      onChange: (page, limit) => setPFilters({ ...pFilters, page, limit }),
                    }}
                  />
                </>
              ),
            },
            {
              key: 'lines',
              label: 'Budget Lines & Scenarios',
              children: (
                <>
                  <Space style={{ marginBottom: 12 }} wrap>
                    <Text type="secondary">
                      {selectedPlanId
                        ? `Plan: ${detail?.name || selectedPlanId}`
                        : 'Select a plan (Lines & Scenarios) from the Plans tab first'}
                    </Text>
                    <Button type="primary" icon={<PlusOutlined />} disabled={!selectedPlanId} onClick={() => setShowLineModal(true)}>Add Budget Line</Button>
                    <Button type="primary" icon={<PlusOutlined />} disabled={!selectedPlanId} onClick={() => setShowScenarioModal(true)}>New Scenario</Button>
                  </Space>
                  <Table
                    rowKey="id" loading={detailLoading} columns={lineColumns}
                    dataSource={detail?.budgetLines || []} pagination={false} style={{ marginBottom: 16 }}
                  />
                  <Title level={5}>Scenarios</Title>
                  <Table rowKey="id" columns={scenarioColumns} dataSource={detail?.scenarios || []} pagination={false} />
                </>
              ),
            },
            {
              key: 'alerts',
              label: 'Variance Alerts',
              children: (
                <>
                  <Row gutter={[16, 16]} style={{ marginBottom: 12 }}>
                    <Col><Statistic title="Open" value={(alertsData?.data || []).filter((a) => a.status === 'open').length} /></Col>
                    <Col><Statistic title="Acknowledged" value={(alertsData?.data || []).filter((a) => a.status === 'acknowledged').length} /></Col>
                    <Col><Statistic title="Resolved" value={(alertsData?.data || []).filter((a) => a.status === 'resolved').length} /></Col>
                    <Col><Statistic title="Critical" value={(alertsData?.data || []).filter((a) => a.severity === 'critical').length} /></Col>
                  </Row>
                  <Table rowKey="id" loading={alertsLoading} columns={alertColumns} dataSource={alertsData?.data || []} pagination={false} />
                </>
              ),
            },
          ]} />
        </Card>

        {/* ------------------------------------------------------- modals */}
        <Modal
          title="New FP&A Plan" open={showPlanModal} onCancel={() => setShowPlanModal(false)}
          onOk={() => planForm.submit()} confirmLoading={createPlan.isPending}
        >
          <Form form={planForm} layout="vertical" onFinish={(v) => createPlan.mutate(v as FpnaCreatePlanDto)}>
            <Form.Item name="name" label="Name" rules={[{ required: true }]}><Input maxLength={255} /></Form.Item>
            <Form.Item name="fiscalYear" label="Fiscal Year" rules={[{ required: true }]}><Input placeholder="e.g. FY2026-27" /></Form.Item>
            <Form.Item name="planType" label="Plan Type" initialValue="operating">
              <Select>
                {PLAN_TYPES.map((t) => <Select.Option key={t} value={t}>{t.replace(/_/g, ' ')}</Select.Option>)}
              </Select>
            </Form.Item>
            <Form.Item name="owner" label="Owner"><Input /></Form.Item>
            <Form.Item name="currency" label="Currency" initialValue="INR"><Input maxLength={3} /></Form.Item>
            <Form.Item name="periodStart" label="Period Start"><Input type="date" style={{ width: '100%' }} /></Form.Item>
            <Form.Item name="periodEnd" label="Period End"><Input type="date" style={{ width: '100%' }} /></Form.Item>
          </Form>
        </Modal>

        <Modal
          title="Add Budget Line" open={showLineModal} onCancel={() => setShowLineModal(false)}
          onOk={() => lineForm.submit()} confirmLoading={createLine.isPending}
        >
          <Form
            form={lineForm} layout="vertical"
            initialValues={{ budgetAmount: 0 }}
            onFinish={(v) => createLine.mutate({
              id: selectedPlanId,
              dto: {
                category: v.category,
                costCenter: v.costCenter,
                period: v.period,
                budgetAmount: Number(v.budgetAmount || 0),
                actualAmount: v.actualAmount !== undefined && v.actualAmount !== null ? Number(v.actualAmount) : undefined,
                accountCode: v.accountCode,
                owner: v.owner,
                notes: v.notes,
              },
            })}
          >
            <Form.Item name="category" label="Category" rules={[{ required: true }]}>
              <Select>{CATEGORIES.map((c) => <Select.Option key={c} value={c}>{c}</Select.Option>)}</Select>
            </Form.Item>
            <Form.Item name="costCenter" label="Cost Center" rules={[{ required: true }]}><Input /></Form.Item>
            <Form.Item name="period" label="Period" rules={[{ required: true }]}><Input placeholder="e.g. 2026-04 or 2026-Q1" /></Form.Item>
            <Form.Item name="budgetAmount" label="Budget Amount" rules={[{ required: true }]}>
              <InputNumber style={{ width: '100%' }} precision={2} min={0} />
            </Form.Item>
            <Form.Item name="actualAmount" label="Actual Amount"><InputNumber style={{ width: '100%' }} precision={2} min={0} /></Form.Item>
            <Form.Item name="accountCode" label="Account Code"><Input /></Form.Item>
            <Form.Item name="owner" label="Owner"><Input /></Form.Item>
            <Form.Item name="notes" label="Notes"><Input.TextArea rows={2} /></Form.Item>
          </Form>
        </Modal>

        <Modal
          title="New Scenario" open={showScenarioModal} onCancel={() => setShowScenarioModal(false)}
          onOk={() => scenarioForm.submit()} confirmLoading={createScenario.isPending}
        >
          <Alert type="info" showIcon style={{ marginBottom: 12 }} message="Revenue and cost projections are computed by the backend from the plan's budget lines." />
          <Form
            form={scenarioForm} layout="vertical"
            initialValues={{ scenarioType: 'base', probabilityWeight: 50 }}
            onFinish={(v) => createScenario.mutate({
              id: selectedPlanId,
              dto: {
                name: v.name,
                scenarioType: v.scenarioType,
                assumptions: v.assumptions ? JSON.parse(v.assumptions) : undefined,
                probabilityWeight: v.probabilityWeight !== undefined ? Number(v.probabilityWeight) : undefined,
                isPrimary: !!v.isPrimary,
              },
            })}
          >
            <Form.Item name="name" label="Name" rules={[{ required: true }]}><Input /></Form.Item>
            <Form.Item name="scenarioType" label="Type">
              <Select>{SCENARIO_TYPES.map((t) => <Select.Option key={t} value={t}>{t.replace(/_/g, ' ')}</Select.Option>)}</Select>
            </Form.Item>
            <Form.Item name="probabilityWeight" label="Probability Weight (%)"><InputNumber style={{ width: '100%' }} min={0} max={100} /></Form.Item>
            <Form.Item name="assumptions" label="Assumptions (JSON)" tooltip={'Optional numeric map, e.g. { "growth": 0.1 }'}><Input.TextArea rows={3} /></Form.Item>
            <Form.Item name="isPrimary" valuePropName="checked" label="Primary Scenario"><Switch /></Form.Item>
          </Form>
        </Modal>
      </Content>
    </Layout>
  );
}