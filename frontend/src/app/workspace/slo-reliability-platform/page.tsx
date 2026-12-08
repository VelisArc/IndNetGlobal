'use client';

import { useState } from 'react';
import {
  Layout,
  Card,
  Table,
  Button,
  Tag,
  Select,
  Modal,
  Form,
  Space,
  Typography,
  Row,
  Col,
  Statistic,
  Input,
  InputNumber,
  Progress,
  Drawer,
  Timeline,
  Alert,
  Popconfirm,
} from 'antd';
import {
  PlusOutlined,
  ThunderboltOutlined,
  CheckCircleOutlined,
  WarningOutlined,
  LineChartOutlined,
  DeleteOutlined,
  SyncOutlined,
} from '@ant-design/icons';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  sloReliabilityAPI,
  type SLORecord,
  type SLOType,
  type SLOStatus,
  type ErrorBudgetPolicy,
  type SLOStats,
  type CreateSLOPayload,
} from '@/lib/api-client';
import { format } from 'date-fns';

const { Title, Text } = Typography;
const { Content } = Layout;

const SLO_TYPES: SLOType[] = [
  'availability',
  'latency',
  'throughput',
  'error_rate',
  'durability',
  'coverage',
];

const SLO_STATUSES: SLOStatus[] = ['active', 'draft', 'inactive', 'archived'];

const BUDGET_POLICIES: ErrorBudgetPolicy[] = [
  'alert_only',
  'slow_down',
  'stop_deployments',
];

const complianceColors: Record<string, string> = {
  compliant: 'green',
  at_risk: 'gold',
  non_compliant: 'red',
};

const statusColors: Record<string, string> = {
  active: 'blue',
  draft: 'default',
  inactive: 'orange',
  archived: 'purple',
};

export default function SloReliabilityPlatformPage() {
  const queryClient = useQueryClient();
  const [filters, setFilters] = useState<{
    search: string;
    slo_type?: SLOType;
    status?: SLOStatus;
    page: number;
    limit: number;
  }>({ search: '', page: 1, limit: 20 });

  const [createOpen, setCreateOpen] = useState(false);
  const [measureTarget, setMeasureTarget] = useState<SLORecord | null>(null);
  const [inspectId, setInspectId] = useState<string>('');
  const [createForm] = Form.useForm();
  const [measureForm] = Form.useForm();

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ['slo-platform-list'] });
    queryClient.invalidateQueries({ queryKey: ['slo-platform-stats'] });
    queryClient.invalidateQueries({ queryKey: ['slo-platform-detail'] });
    queryClient.invalidateQueries({ queryKey: ['slo-platform-measurements'] });
  };

  const { data: stats } = useQuery<SLOStats>({
    queryKey: ['slo-platform-stats'],
    queryFn: () => sloReliabilityAPI.getStats(),
  });

  const { data: slosRes, isLoading } = useQuery({
    queryKey: ['slo-platform-list', filters],
    queryFn: () =>
      sloReliabilityAPI.listSLOs({
        search: filters.search || undefined,
        slo_type: filters.slo_type,
        status: filters.status,
        page: filters.page,
        limit: filters.limit,
      }),
  });

  const { data: inspectedSlo } = useQuery({
    queryKey: ['slo-platform-detail', inspectId],
    enabled: !!inspectId,
    queryFn: () => sloReliabilityAPI.getSLO(inspectId),
  });

  const { data: measurements } = useQuery({
    queryKey: ['slo-platform-measurements', inspectId],
    enabled: !!inspectId,
    queryFn: () => sloReliabilityAPI.getMeasurements(inspectId, 50),
  });

  const createMutation = useMutation({
    mutationFn: (payload: CreateSLOPayload) => sloReliabilityAPI.createSLO(payload),
    onSuccess: () => {
      setCreateOpen(false);
      createForm.resetFields();
      invalidateAll();
    },
  });

  const measureMutation = useMutation({
    mutationFn: ({ id, measured_value }: { id: string; measured_value: number }) =>
      sloReliabilityAPI.recordMeasurement(id, { measured_value }),
    onSuccess: () => {
      setMeasureTarget(null);
      measureForm.resetFields();
      invalidateAll();
    },
  });

  const evaluateAllMutation = useMutation({
    mutationFn: () => sloReliabilityAPI.evaluateBudgets(),
    onSuccess: () => invalidateAll(),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => sloReliabilityAPI.deleteSLO(id),
    onSuccess: () => {
      setInspectId('');
      invalidateAll();
    },
  });

  const columns = [
    {
      title: 'Objective',
      dataIndex: 'slo_name',
      key: 'slo_name',
      render: (_: any, row: SLORecord) => (
        <div>
          <Button type="link" style={{ padding: 0 }} onClick={() => setInspectId(row.id)}>
            <strong>{row.slo_name}</strong>
          </Button>
          <div style={{ fontSize: 12, color: '#64748b' }}>
            {row.service_name || 'Global service'} · {row.owner_team || 'Unassigned'}
          </div>
        </div>
      ),
    },
    {
      title: 'Type',
      dataIndex: 'slo_type',
      key: 'slo_type',
      render: (t: string) => <Tag>{t.replace('_', ' ')}</Tag>,
    },
    {
      title: 'Status',
      dataIndex: 'status',
      key: 'status',
      render: (s: string) => <Tag color={statusColors[s] || 'default'}>{s}</Tag>,
    },
    {
      title: 'Target / Current',
      key: 'target',
      render: (_: any, row: SLORecord) => (
        <span>
          {row.target_value}
          {row.target_unit} / <strong>{row.current_value}{row.target_unit}</strong>
        </span>
      ),
    },
    {
      title: 'Compliance',
      key: 'compliance',
      render: (_: any, row: SLORecord) => (
        <Space direction="vertical" size={2} style={{ width: 140 }}>
          <Tag color={complianceColors[row.compliance_status] || 'default'}>
            {row.compliance_status.replace('_', ' ')}
          </Tag>
          <Progress
            percent={Math.round(Number(row.compliance_score || 0))}
            size="small"
            status={
              row.compliance_status === 'non_compliant'
                ? 'exception'
                : row.compliance_status === 'at_risk'
                ? 'active'
                : 'success'
            }
          />
        </Space>
      ),
    },
    {
      title: 'Error Budget',
      key: 'budget',
      render: (_: any, row: SLORecord) => (
        <div>
          <div>
            Remaining: <strong>{Number(row.error_budget_remaining_percent || 0).toFixed(2)}%</strong>
          </div>
          <div style={{ fontSize: 12, color: '#64748b' }}>
            Burn: {Number(row.burn_rate || 0).toFixed(2)}x · {row.error_budget_policy_type}
          </div>
        </div>
      ),
    },
    {
      title: 'Actions',
      key: 'actions',
      render: (_: any, row: SLORecord) => (
        <Space>
          <Button
            size="small"
            icon={<LineChartOutlined />}
            onClick={() => {
              setMeasureTarget(row);
              measureForm.setFieldsValue({ measured_value: row.target_value });
            }}
          >
            Record SLI
          </Button>
          <Popconfirm
            title="Delete this SLO?"
            onConfirm={() => deleteMutation.mutate(row.id)}
          >
            <Button size="small" danger icon={<DeleteOutlined />} />
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <Layout style={{ padding: 24, background: '#f8fafc', minHeight: '100vh' }}>
      <Content>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
          <div>
            <Title level={3} style={{ margin: 0 }}>SLO Reliability Platform</Title>
            <Text type="secondary">
              Enterprise service-level objectives, error budget burn-rate telemetry, and automated governance escalation.
            </Text>
          </div>
          <Space>
            <Button
              icon={<SyncOutlined />}
              loading={evaluateAllMutation.isPending}
              onClick={() => evaluateAllMutation.mutate()}
            >
              Evaluate Active SLOs
            </Button>
            <Button type="primary" icon={<PlusOutlined />} onClick={() => setCreateOpen(true)}>
              New SLO
            </Button>
          </Space>
        </div>

        <Row gutter={[16, 16]} style={{ marginBottom: 20 }}>
          <Col xs={12} md={6}>
            <Card>
              <Statistic title="Total Objectives" value={stats?.total_slos ?? 0} prefix={<ThunderboltOutlined />} />
            </Card>
          </Col>
          <Col xs={12} md={6}>
            <Card>
              <Statistic
                title="Compliant SLOs"
                value={stats?.compliant_slos ?? 0}
                valueStyle={{ color: '#16a34a' }}
                prefix={<CheckCircleOutlined />}
              />
            </Card>
          </Col>
          <Col xs={12} md={6}>
            <Card>
              <Statistic
                title="At Risk / Exhausted"
                value={(stats?.at_risk_slos ?? 0) + (stats?.non_compliant_slos ?? 0)}
                valueStyle={{ color: '#dc2626' }}
                prefix={<WarningOutlined />}
              />
            </Card>
          </Col>
          <Col xs={12} md={6}>
            <Card>
              <Statistic
                title="Avg Compliance"
                value={stats?.avg_compliance_score ?? 0}
                suffix="%"
                precision={2}
              />
            </Card>
          </Col>
        </Row>

        <Card style={{ marginBottom: 16 }}>
          <Space wrap>
            <Input.Search
              placeholder="Search SLO name or description"
              allowClear
              style={{ width: 260 }}
              onSearch={(val) => setFilters((f) => ({ ...f, search: val, page: 1 }))}
            />
            <Select
              allowClear
              placeholder="SLO Type"
              style={{ width: 170 }}
              options={SLO_TYPES.map((t) => ({ value: t, label: t.replace('_', ' ') }))}
              onChange={(val) => setFilters((f) => ({ ...f, slo_type: val, page: 1 }))}
            />
            <Select
              allowClear
              placeholder="Status"
              style={{ width: 150 }}
              options={SLO_STATUSES.map((s) => ({ value: s, label: s }))}
              onChange={(val) => setFilters((f) => ({ ...f, status: val, page: 1 }))}
            />
          </Space>
        </Card>

        <Card>
          <Table
            rowKey="id"
            loading={isLoading}
            dataSource={slosRes?.data || []}
            columns={columns}
            pagination={{
              current: filters.page,
              pageSize: filters.limit,
              total: slosRes?.total || 0,
              onChange: (page, limit) => setFilters((f) => ({ ...f, page, limit })),
            }}
          />
        </Card>

        <Modal
          title="Create Service Level Objective"
          open={createOpen}
          onCancel={() => setCreateOpen(false)}
          onOk={() => createForm.submit()}
          confirmLoading={createMutation.isPending}
        >
          <Form
            form={createForm}
            layout="vertical"
            initialValues={{
              slo_type: 'availability',
              status: 'active',
              target_value: 99.9,
              target_unit: '%',
              error_budget_percent: 0.1,
              error_budget_policy_type: 'alert_only',
            }}
            onFinish={(values) => createMutation.mutate(values)}
          >
            <Form.Item name="slo_name" label="SLO Name" rules={[{ required: true }]}>
              <Input placeholder="e.g. Checkout API Availability" />
            </Form.Item>
            <Form.Item name="service_name" label="Service Name">
              <Input placeholder="e.g. checkout-gateway" />
            </Form.Item>
            <Row gutter={12}>
              <Col span={12}>
                <Form.Item name="slo_type" label="Type" rules={[{ required: true }]}>
                  <Select options={SLO_TYPES.map((t) => ({ value: t, label: t }))} />
                </Form.Item>
              </Col>
              <Col span={12}>
                <Form.Item name="status" label="Status">
                  <Select options={SLO_STATUSES.map((s) => ({ value: s, label: s }))} />
                </Form.Item>
              </Col>
            </Row>
            <Row gutter={12}>
              <Col span={8}>
                <Form.Item name="target_value" label="Target Value">
                  <InputNumber style={{ width: '100%' }} min={0} step={0.01} />
                </Form.Item>
              </Col>
              <Col span={8}>
                <Form.Item name="target_unit" label="Unit">
                  <Input placeholder="%" />
                </Form.Item>
              </Col>
              <Col span={8}>
                <Form.Item name="error_budget_percent" label="Error Budget %">
                  <InputNumber style={{ width: '100%' }} min={0.01} max={100} step={0.05} />
                </Form.Item>
              </Col>
            </Row>
            <Form.Item name="error_budget_policy_type" label="Budget Exhaustion Policy">
              <Select options={BUDGET_POLICIES.map((p) => ({ value: p, label: p }))} />
            </Form.Item>
            <Form.Item name="owner_team" label="Owner Team">
              <Input placeholder="e.g. Platform Reliability" />
            </Form.Item>
          </Form>
        </Modal>

        <Modal
          title={measureTarget ? `Record SLI Measurement — ${measureTarget.slo_name}` : 'Record SLI'}
          open={!!measureTarget}
          onCancel={() => setMeasureTarget(null)}
          onOk={() => measureForm.submit()}
          confirmLoading={measureMutation.isPending}
        >
          <Form
            form={measureForm}
            layout="vertical"
            onFinish={(values) => {
              if (!measureTarget) return;
              measureMutation.mutate({
                id: measureTarget.id,
                measured_value: Number(values.measured_value),
              });
            }}
          >
            <Form.Item
              name="measured_value"
              label={`Measured Value (${measureTarget?.target_unit || '%'})`}
              rules={[{ required: true }]}
            >
              <InputNumber style={{ width: '100%' }} step={0.01} />
            </Form.Item>
          </Form>
        </Modal>

        <Drawer
          title={inspectedSlo?.slo_name || 'SLO Telemetry'}
          open={!!inspectId}
          width={520}
          onClose={() => setInspectId('')}
        >
          {inspectedSlo && (
            <Space direction="vertical" style={{ width: '100%' }} size={16}>
              {inspectedSlo.compliance_status !== 'compliant' && (
                <Alert
                  type={inspectedSlo.compliance_status === 'non_compliant' ? 'error' : 'warning'}
                  showIcon
                  message={`Compliance Status: ${inspectedSlo.compliance_status}`}
                  description={`Burn rate ${inspectedSlo.burn_rate}x · Error budget remaining ${inspectedSlo.error_budget_remaining_percent}% · Policy: ${inspectedSlo.error_budget_policy_type}`}
                />
              )}
              <Card size="small" title="Recent Measurements">
                <Timeline
                  items={(measurements || []).map((m) => ({
                    color: m.is_compliant ? 'green' : 'red',
                    children: (
                      <div>
                        <strong>
                          {m.measured_value}
                          {inspectedSlo.target_unit}
                        </strong>{' '}
                        ({m.is_compliant ? 'Compliant' : 'Breach'}) —{' '}
                        <Text type="secondary">
                          {format(new Date(m.measured_at), 'MMM d, HH:mm')}
                        </Text>
                      </div>
                    ),
                  }))}
                />
              </Card>
            </Space>
          )}
        </Drawer>
      </Content>
    </Layout>
  );
}
