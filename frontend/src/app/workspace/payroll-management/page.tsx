'use client';

import { useState } from 'react';
import {
  Layout, Card, Table, Button, Tag, Input, Select, Tabs, Modal, Form, Space,
  Typography, Row, Col, Statistic, InputNumber, Alert, Checkbox,
} from 'antd';
import {
  PlusOutlined, CheckOutlined, CloseOutlined,
  DeleteOutlined, PlayCircleOutlined, WalletOutlined, UndoOutlined, PlusCircleOutlined,
} from '@ant-design/icons';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/lib/api-client';
import { format } from 'date-fns';

const { Title, Text } = Typography;
const { Content } = Layout;
const { Option } = Select;

/* ------------------------------------------------------------------ types */

interface Run {
  id: string;
  runCode: string;
  name: string;
  periodStart: string | null;
  periodEnd: string | null;
  payFrequency: string;
  status: string;
  currency: string;
  employeeCount: number;
  grossTotal: number;
  deductionTotal: number;
  netTotal: number;
  employerContributionTotal: number;
  approvedAt: string | null;
  processedAt: string | null;
  paidAt: string | null;
  createdAt: string;
}

interface Payslip {
  id: string;
  runId: string;
  employeeId: string;
  employeeName: string;
  department: string | null;
  designation: string | null;
  grossPay: number;
  pfEmployee: number;
  professionalTax: number;
  incomeTax: number;
  totalDeductions: number;
  netPay: number;
  status: string;
  paymentReference: string | null;
}

interface Adjustment {
  id: string;
  runId: string;
  employeeId: string;
  employeeName: string | null;
  type: 'earning' | 'deduction';
  category: string;
  amount: number;
  reason: string | null;
  status: string;
  createdAt: string;
}

interface TaxSlab {
  id: string;
  financialYear: string;
  slabs: Array<{ upTo: number | null; rate: number }> | null;
  standardDeduction: number;
  cessRate: number;
  effectiveFrom: string | null;
  active: boolean;
}

interface Summary {
  totalRuns: number;
  byStatus: Record<string, number>;
  totalPayslips: number;
  totalEmployees: number;
  totalGross: number;
  totalDeductions: number;
  totalNet: number;
  totalEmployerPf: number;
  paidPayslips: number;
  pendingAdjustments: number;
}

const PAY_FREQUENCIES = ['weekly', 'biweekly', 'semi_monthly', 'monthly'];
const EDITABLE = ['draft', 'calculating', 'review'];
const NEXT_STATUSES: Record<string, string[]> = {
  draft: ['calculating', 'cancelled'],
  calculating: ['review', 'cancelled'],
  review: ['calculating', 'approved', 'cancelled'],
  approved: ['processed', 'cancelled'],
  processed: ['paid'],
  paid: [],
  cancelled: [],
};

const runStatusColor: Record<string, string> = {
  draft: 'default', calculating: 'processing', review: 'gold', approved: 'blue',
  processed: 'cyan', paid: 'success', cancelled: 'error',
};
const payslipStatusColor: Record<string, string> = {
  draft: 'default', approved: 'blue', paid: 'success', reversed: 'error',
};
const adjStatusColor: Record<string, string> = {
  pending: 'gold', approved: 'blue', applied: 'success', rejected: 'error',
};

const fmtMoney = (v: number | undefined) => `${Number(v ?? 0).toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
const fmtDate = (v: string | null) => (v ? format(new Date(v), 'MMM d, yyyy') : '-');

/* ------------------------------------------------------------- component */

export default function PayrollManagementPage() {
  const [activeTab, setActiveTab] = useState('runs');
  const [showRunModal, setShowRunModal] = useState(false);
  const [showGenerateModal, setShowGenerateModal] = useState(false);
  const [showPaidModal, setShowPaidModal] = useState(false);
  const [showAdjustModal, setShowAdjustModal] = useState(false);
  const [showSlabModal, setShowSlabModal] = useState(false);
  const [selectedRunId, setSelectedRunId] = useState<string>('');
  const queryClient = useQueryClient();

  /* ------------------------------------------------ summary + runs */
  const { data: summary, isLoading: summaryLoading } = useQuery<Summary>({
    queryKey: ['payroll-summary'],
    queryFn: async () => (await apiClient.get('/private/payroll-management/summary')).data,
  });

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ['payroll-runs'] });
    queryClient.invalidateQueries({ queryKey: ['payroll-summary'] });
    queryClient.invalidateQueries({ queryKey: ['payroll-payslips'] });
    queryClient.invalidateQueries({ queryKey: ['payroll-adjustments'] });
    queryClient.invalidateQueries({ queryKey: ['payroll-slabs'] });
    queryClient.invalidateQueries({ queryKey: ['payroll-history'] });
  };

  const [rFilters, setRFilters] = useState({ search: '', status: '', page: 1, limit: 20 });
  const { data: runsData, isLoading: runsLoading } = useQuery<{ items: Run[]; total: number }>({
    queryKey: ['payroll-runs', rFilters],
    queryFn: async () => {
      const p = new URLSearchParams();
      if (rFilters.search) p.append('search', rFilters.search);
      if (rFilters.status) p.append('status', rFilters.status);
      p.append('page', String(rFilters.page));
      p.append('limit', String(rFilters.limit));
      return (await apiClient.get(`/private/payroll-management/runs?${p}`)).data;
    },
  });

  const createRun = useMutation({
    mutationFn: (body: any) => apiClient.post('/private/payroll-management/runs', body),
    onSuccess: () => { setShowRunModal(false); invalidateAll(); },
  });

  const transitionRun = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      apiClient.post(`/private/payroll-management/runs/${id}/status`, { status }),
    onSuccess: invalidateAll,
  });

  const archiveRun = useMutation({
    mutationFn: (id: string) => apiClient.delete(`/private/payroll-management/runs/${id}`),
    onSuccess: invalidateAll,
  });

  const generatePayslips = useMutation({
    mutationFn: ({ id, body }: { id: string; body: any }) =>
      apiClient.post(`/private/payroll-management/runs/${id}/generate`, body),
    onSuccess: () => { setShowGenerateModal(false); invalidateAll(); },
  });

  const markPaid = useMutation({
    mutationFn: ({ id, body }: { id: string; body: any }) =>
      apiClient.post(`/private/payroll-management/runs/${id}/mark-paid`, body),
    onSuccess: () => { setShowPaidModal(false); invalidateAll(); },
  });

  const reversePayslip = useMutation({
    mutationFn: (payslipId: string) =>
      apiClient.post(`/private/payroll-management/payslips/${payslipId}/reverse`),
    onSuccess: invalidateAll,
  });

  /* ------------------------------------------------ payslips (selected run) */
  const { data: payslipsData, isLoading: payslipsLoading } = useQuery<{ items: Payslip[] }>({
    queryKey: ['payroll-payslips', selectedRunId],
    enabled: !!selectedRunId,
    queryFn: async () => (await apiClient.get(`/private/payroll-management/runs/${selectedRunId}/payslips`)).data,
  });

  /* ------------------------------------------------ employee history */
  const [historyEmployee, setHistoryEmployee] = useState('');
  const { data: historyData } = useQuery<{ items: Payslip[] }>({
    queryKey: ['payroll-history', historyEmployee],
    enabled: !!historyEmployee,
    queryFn: async () => (await apiClient.get(`/private/payroll-management/employees/${historyEmployee}/history`)).data,
  });

  /* ------------------------------------------------ adjustments */
  const { data: adjustmentsData, isLoading: adjustmentsLoading } = useQuery<{ items: Adjustment[] }>({
    queryKey: ['payroll-adjustments', selectedRunId],
    queryFn: async () => {
      const q = selectedRunId ? `?runId=${selectedRunId}` : '';
      return (await apiClient.get(`/private/payroll-management/adjustments${q}`)).data;
    },
  });

  const createAdjustment = useMutation({
    mutationFn: ({ id, body }: { id: string; body: any }) =>
      apiClient.post(`/private/payroll-management/runs/${id}/adjustments`, body),
    onSuccess: () => { setShowAdjustModal(false); invalidateAll(); },
  });

  const reviewAdjustment = useMutation({
    mutationFn: ({ adjustmentId, approve }: { adjustmentId: string; approve: boolean }) =>
      apiClient.post(`/private/payroll-management/adjustments/${adjustmentId}/${approve ? 'approve' : 'reject'}`),
    onSuccess: invalidateAll,
  });

  /* ------------------------------------------------ tax slabs */
  const { data: slabsData, isLoading: slabsLoading } = useQuery<{ items: TaxSlab[] }>({
    queryKey: ['payroll-slabs'],
    queryFn: async () => (await apiClient.get('/private/payroll-management/tax-slabs')).data,
  });

  const createSlab = useMutation({
    mutationFn: (body: any) => apiClient.post('/private/payroll-management/tax-slabs', body),
    onSuccess: () => { setShowSlabModal(false); invalidateAll(); },
  });

  const setSlabActive = useMutation({
    mutationFn: ({ id, active }: { id: string; active: boolean }) =>
      apiClient.patch(`/private/payroll-management/tax-slabs/${id}`, { active }),
    onSuccess: invalidateAll,
  });

  const runOptions = (runsData?.items || []).map((r) => ({ value: r.id, label: `${r.name || r.runCode} (${r.runCode})` }));

  return (
    <Content style={{ padding: 24, background: '#f0f2f5', minHeight: '100vh' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
        <div>
          <Title level={2}>Payroll Management</Title>
          <Text type="secondary">Runs, payslips, adjustments, and statutory tax configuration</Text>
        </div>
        <Tabs activeKey={activeTab} onChange={setActiveTab} size="small" style={{ width: 480 }}>
          <Tabs.TabPane tab="Runs" key="runs" />
          <Tabs.TabPane tab="Payslips" key="payslips" />
          <Tabs.TabPane tab="Adjustments" key="adjustments" />
          <Tabs.TabPane tab="Tax Slabs" key="slabs" />
        </Tabs>
      </div>

      {/* summary strip */}
      <Row gutter={16} style={{ marginBottom: 24 }}>
        <Col span={3}><Card loading={summaryLoading}><Statistic title="Runs" value={summary?.totalRuns ?? 0} /></Card></Col>
        <Col span={3}><Card loading={summaryLoading}><Statistic title="Payslips" value={summary?.totalPayslips ?? 0} /></Card></Col>
        <Col span={3}><Card loading={summaryLoading}><Statistic title="Employees" value={summary?.totalEmployees ?? 0} /></Card></Col>
        <Col span={3}><Card loading={summaryLoading}><Statistic title="Pending Adj." value={summary?.pendingAdjustments ?? 0} valueStyle={{ color: '#faad14' }} /></Card></Col>
        <Col span={4}><Card loading={summaryLoading}><Statistic title="Gross" value={summary?.totalGross ?? 0} precision={2} formatter={(v) => fmtMoney(v as number)} /></Card></Col>
        <Col span={4}><Card loading={summaryLoading}><Statistic title="Net Payable" value={summary?.totalNet ?? 0} precision={2} valueStyle={{ color: '#52c41a' }} formatter={(v) => fmtMoney(v as number)} /></Card></Col>
        <Col span={4}><Card loading={summaryLoading}><Statistic title="Employer PF" value={summary?.totalEmployerPf ?? 0} precision={2} formatter={(v) => fmtMoney(v as number)} /></Card></Col>
      </Row>

      {/* ================= RUNS ================= */}
      {activeTab === 'runs' && (
        <>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
            <div><Text strong>Payroll Runs</Text><Text type="secondary"> Draft → Calculating → Review → Approved → Processed → Paid</Text></div>
            <Button type="primary" icon={<PlusOutlined />} onClick={() => setShowRunModal(true)}>New Run</Button>
          </div>

          <Card style={{ marginBottom: 16 }}>
            <Form layout="inline" onValuesChange={(ch) => setRFilters((f) => ({ ...f, ...ch, page: 1 }))} initialValues={rFilters}>
              <Form.Item name="search" label="Search"><Input placeholder="Name or run code" style={{ width: 220 }} allowClear /></Form.Item>
              <Form.Item name="status" label="Status">
                <Select placeholder="All" style={{ width: 150 }} allowClear>
                  {Object.keys(NEXT_STATUSES).map((s) => <Option key={s} value={s}>{s}</Option>)}
                </Select>
              </Form.Item>
            </Form>
          </Card>

          <Card loading={runsLoading}>
            <Table
              columns={[
                { title: 'Run Code', dataIndex: 'runCode', key: 'code', width: 140 },
                { title: 'Name', dataIndex: 'name', key: 'name', ellipsis: true, render: (v: string) => v || '-' },
                {
                  title: 'Period', key: 'period', width: 180,
                  render: (_: any, r: Run) => `${fmtDate(r.periodStart)} → ${fmtDate(r.periodEnd)}`,
                },
                { title: 'Frequency', dataIndex: 'payFrequency', key: 'freq', width: 110, render: (v: string) => <Tag>{v}</Tag> },
                {
                  title: 'Status', dataIndex: 'status', key: 'status', width: 120,
                  render: (s: string) => <Tag color={runStatusColor[s] || 'default'}>{s}</Tag>,
                },
                { title: 'Employees', dataIndex: 'employeeCount', key: 'emp', width: 100, align: 'right' },
                { title: 'Net', dataIndex: 'netTotal', key: 'net', width: 130, align: 'right', render: (v: number) => fmtMoney(v) },
                {
                  title: 'Actions', key: 'actions', width: 460, fixed: 'right',
                  render: (_: any, record: Run) => (
                    <Space wrap>
                      <Button type="link" size="small" onClick={() => { setSelectedRunId(record.id); setActiveTab('payslips'); }}>Payslips</Button>
                      {EDITABLE.includes(record.status) && (
                        <Button type="link" size="small" icon={<PlayCircleOutlined />}
                          loading={generatePayslips.isPending}
                          onClick={() => { setSelectedRunId(record.id); setShowGenerateModal(true); }}>Generate</Button>
                      )}
                      {(NEXT_STATUSES[record.status] || []).filter((s) => s !== 'paid').map((s) => (
                        <Button key={s} type="link" size="small"
                          danger={s === 'cancelled'}
                          loading={transitionRun.isPending}
                          onClick={() => transitionRun.mutate({ id: record.id, status: s })}>{s === 'cancelled' ? 'Cancel' : s}</Button>
                      ))}
                      {record.status === 'processed' && (
                        <Button type="link" size="small" icon={<WalletOutlined />}
                          loading={markPaid.isPending}
                          onClick={() => { setSelectedRunId(record.id); setShowPaidModal(true); }}>Mark Paid</Button>
                      )}
                      {EDITABLE.includes(record.status) && (
                        <Button type="link" size="small" danger icon={<DeleteOutlined />}
                          onClick={() => archiveRun.mutate(record.id)}>Archive</Button>
                      )}
                    </Space>
                  ),
                },
              ]}
              dataSource={runsData?.items || []}
              rowKey="id" bordered size="middle"
              pagination={{
                current: rFilters.page, pageSize: rFilters.limit, total: runsData?.total || 0,
                showSizeChanger: true, showTotal: (t) => `Total ${t} runs`,
                onChange: (page) => setRFilters((f) => ({ ...f, page })),
              }}
            />
          </Card>
        </>
      )}

      {/* ================= PAYSLIPS ================= */}
      {activeTab === 'payslips' && (
        <>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
            <div><Text strong>Payslips</Text><Text type="secondary"> Generated per employee for a run</Text></div>
            <Space>
              <Select
                showSearch placeholder="Select run" style={{ width: 280 }}
                value={selectedRunId || undefined} onChange={(v) => setSelectedRunId(v || '')}
                options={runOptions} optionFilterProp="label"
              />
            </Space>
          </div>
          {!selectedRunId ? (
            <Alert type="info" showIcon message="Select a payroll run to view its payslips." />
          ) : (
            <Card loading={payslipsLoading} style={{ marginBottom: 16 }}>
              <Table
                columns={[
                  { title: 'Employee', dataIndex: 'employeeName', key: 'emp', width: 180 },
                  { title: 'Employee ID', dataIndex: 'employeeId', key: 'empId', width: 140 },
                  { title: 'Department', dataIndex: 'department', key: 'dept', width: 130, render: (v: string | null) => v || '-' },
                  { title: 'Gross', dataIndex: 'grossPay', key: 'gross', width: 120, align: 'right', render: (v: number) => fmtMoney(v) },
                  { title: 'PF (EE)', dataIndex: 'pfEmployee', key: 'pf', width: 100, align: 'right', render: (v: number) => fmtMoney(v) },
                  { title: 'Prof. Tax', dataIndex: 'professionalTax', key: 'pt', width: 110, align: 'right', render: (v: number) => fmtMoney(v) },
                  { title: 'Income Tax', dataIndex: 'incomeTax', key: 'it', width: 110, align: 'right', render: (v: number) => fmtMoney(v) },
                  { title: 'Net', dataIndex: 'netPay', key: 'net', width: 120, align: 'right', render: (v: number) => fmtMoney(v) },
                  {
                    title: 'Status', dataIndex: 'status', key: 'status', width: 110,
                    render: (s: string) => <Tag color={payslipStatusColor[s] || 'default'}>{s}</Tag>,
                  },
                  {
                    title: 'Actions', key: 'actions', width: 120,
                    render: (_: any, record: Payslip) => (
                      <Space>
                        <Button type="link" size="small" onClick={() => setHistoryEmployee(record.employeeId)}>History</Button>
                        {record.status === 'paid' && (
                          <Button type="link" size="small" danger icon={<UndoOutlined />}
                            loading={reversePayslip.isPending}
                            onClick={() => reversePayslip.mutate(record.id)}>Reverse</Button>
                        )}
                      </Space>
                    ),
                  },
                ]}
                dataSource={payslipsData?.items || []}
                rowKey="id" bordered size="middle"
              />
            </Card>
          )}

          <Card title={historyEmployee ? `Payslip history — ${historyEmployee}` : 'Employee payslip history'} size="small">
            {!historyEmployee ? (
              <Text type="secondary">Click “History” on a payslip to load that employee’s record.</Text>
            ) : (
              <Table
                size="small"
                columns={[
                  { title: 'Employee', dataIndex: 'employeeName', key: 'emp', width: 180 },
                  { title: 'Gross', dataIndex: 'grossPay', key: 'gross', align: 'right', render: (v: number) => fmtMoney(v) },
                  { title: 'Deductions', dataIndex: 'totalDeductions', key: 'ded', align: 'right', render: (v: number) => fmtMoney(v) },
                  { title: 'Net', dataIndex: 'netPay', key: 'net', align: 'right', render: (v: number) => fmtMoney(v) },
                  {
                    title: 'Status', dataIndex: 'status', key: 'status', width: 110,
                    render: (s: string) => <Tag color={payslipStatusColor[s] || 'default'}>{s}</Tag>,
                  },
                  { title: 'Reference', dataIndex: 'paymentReference', key: 'ref', width: 140, render: (v: string | null) => v || '-' },
                ]}
                dataSource={historyData?.items || []}
                rowKey="id" bordered
              />
            )}
          </Card>
        </>
      )}

      {/* ================= ADJUSTMENTS ================= */}
      {activeTab === 'adjustments' && (
        <>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
            <div><Text strong>Adjustments</Text><Text type="secondary"> One-off earnings/deductions pending approval</Text></div>
            <Space>
              <Select
                showSearch placeholder="Filter by run" style={{ width: 260 }} allowClear
                value={selectedRunId || undefined} onChange={(v) => setSelectedRunId(v || '')}
                options={runOptions} optionFilterProp="label"
              />
              <Button type="primary" icon={<PlusOutlined />} disabled={!selectedRunId}
                onClick={() => setShowAdjustModal(true)}>New Adjustment</Button>
            </Space>
          </div>
          {!selectedRunId && (
            <Alert type="info" showIcon style={{ marginBottom: 16 }}
              message="Showing all adjustments. Select a run to create a new one." />
          )}
          <Card loading={adjustmentsLoading}>
            <Table
              columns={[
                { title: 'Employee', dataIndex: 'employeeName', key: 'emp', width: 170, render: (v: string | null, r: Adjustment) => v || r.employeeId },
                { title: 'Employee ID', dataIndex: 'employeeId', key: 'empId', width: 130 },
                {
                  title: 'Type', dataIndex: 'type', key: 'type', width: 110,
                  render: (t: string) => <Tag color={t === 'earning' ? 'green' : 'volcano'}>{t}</Tag>,
                },
                { title: 'Category', dataIndex: 'category', key: 'category', width: 120 },
                { title: 'Amount', dataIndex: 'amount', key: 'amount', width: 120, align: 'right', render: (v: number) => fmtMoney(v) },
                { title: 'Reason', dataIndex: 'reason', key: 'reason', ellipsis: true, render: (v: string | null) => v || '-' },
                {
                  title: 'Status', dataIndex: 'status', key: 'status', width: 110,
                  render: (s: string) => <Tag color={adjStatusColor[s] || 'default'}>{s}</Tag>,
                },
                {
                  title: 'Actions', key: 'actions', width: 160,
                  render: (_: any, record: Adjustment) => (
                    record.status === 'pending' ? (
                      <Space>
                        <Button type="link" size="small" icon={<CheckOutlined />}
                          loading={reviewAdjustment.isPending}
                          onClick={() => reviewAdjustment.mutate({ adjustmentId: record.id, approve: true })}>Approve</Button>
                        <Button type="link" size="small" danger icon={<CloseOutlined />}
                          onClick={() => reviewAdjustment.mutate({ adjustmentId: record.id, approve: false })}>Reject</Button>
                      </Space>
                    ) : <Text type="secondary">reviewed</Text>
                  ),
                },
              ]}
              dataSource={adjustmentsData?.items || []}
              rowKey="id" bordered size="middle"
            />
          </Card>
        </>
      )}

      {/* ================= TAX SLABS ================= */}
      {activeTab === 'slabs' && (
        <>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
            <div><Text strong>Tax Configurations</Text><Text type="secondary"> Statutory slabs used during payslip generation</Text></div>
            <Button type="primary" icon={<PlusOutlined />} onClick={() => setShowSlabModal(true)}>New Configuration</Button>
          </div>
          <Card loading={slabsLoading}>
            <Table
              columns={[
                { title: 'Financial Year', dataIndex: 'financialYear', key: 'fy', width: 150 },
                {
                  title: 'Slabs', key: 'slabs',
                  render: (_: any, r: TaxSlab) => (
                    <Space wrap>
                      {(r.slabs || []).map((s, i) => (
                        <Tag key={i}>{s.upTo == null ? `> ₹${s.rate}%` : `≤ ₹${Number(s.upTo).toLocaleString()} @ ${s.rate}%`}</Tag>
                      ))}
                    </Space>
                  ),
                },
                { title: 'Std. Deduction', dataIndex: 'standardDeduction', key: 'sd', width: 150, align: 'right', render: (v: number) => fmtMoney(v) },
                { title: 'Cess', dataIndex: 'cessRate', key: 'cess', width: 90, align: 'right', render: (v: number) => `${v}%` },
                { title: 'Effective From', dataIndex: 'effectiveFrom', key: 'eff', width: 150, render: (v: string | null) => fmtDate(v) },
                {
                  title: 'Active', dataIndex: 'active', key: 'active', width: 100, align: 'center',
                  render: (v: boolean) => v ? <Tag color="success">active</Tag> : <Tag>-</Tag>,
                },
                {
                  title: 'Actions', key: 'actions', width: 140,
                  render: (_: any, record: TaxSlab) => (
                    !record.active ? (
                      <Button type="link" size="small" icon={<CheckOutlined />}
                        loading={setSlabActive.isPending}
                        onClick={() => setSlabActive.mutate({ id: record.id, active: true })}>Set Active</Button>
                    ) : (
                      <Button type="link" size="small" disabled>Current</Button>
                    )
                  ),
                },
              ]}
              dataSource={slabsData?.items || []}
              rowKey="id" bordered size="middle"
            />
          </Card>
        </>
      )}

      {/* new run modal */}
      <Modal
        title="Create Payroll Run"
        open={showRunModal}
        onCancel={() => setShowRunModal(false)}
        width={600}
        footer={[
          <Button key="cancel" onClick={() => setShowRunModal(false)}>Cancel</Button>,
          <Button key="submit" type="primary" loading={createRun.isPending} form="create-run-form" htmlType="submit">Create</Button>,
        ]}
      >
        <Form form={Form.useForm()} layout="vertical" style={{ padding: 24 }} colon={false} name="create-run-form"
          onFinish={(vals) => createRun.mutate({
            name: vals.name || undefined,
            periodStart: vals.periodStart,
            periodEnd: vals.periodEnd,
            payFrequency: vals.payFrequency || 'monthly',
            currency: vals.currency || 'INR',
          })}>
          <Form.Item name="name" label="Name"><Input placeholder="Nov 2026 payroll" /></Form.Item>
          <Row gutter={16}>
            <Col span={12}><Form.Item name="periodStart" label="Period Start *" rules={[{ required: true }]}><Input placeholder="2026-11-01" /></Form.Item></Col>
            <Col span={12}><Form.Item name="periodEnd" label="Period End *" rules={[{ required: true }]}><Input placeholder="2026-11-30" /></Form.Item></Col>
            <Col span={12}><Form.Item name="payFrequency" label="Frequency" initialValue="monthly">
              <Select>{PAY_FREQUENCIES.map((f) => <Option key={f} value={f}>{f}</Option>)}</Select>
            </Form.Item></Col>
            <Col span={12}><Form.Item name="currency" label="Currency" initialValue="INR"><Input /></Form.Item></Col>
          </Row>
          <div style={{ textAlign: 'right' }}><Button type="primary" htmlType="submit">Create Run</Button></div>
        </Form>
      </Modal>

      {/* generate payslips modal */}
      <Modal
        title="Generate Payslips"
        open={showGenerateModal}
        onCancel={() => setShowGenerateModal(false)}
        width={760}
        footer={[
          <Button key="cancel" onClick={() => setShowGenerateModal(false)}>Cancel</Button>,
          <Button key="submit" type="primary" loading={generatePayslips.isPending} form="generate-form" htmlType="submit">Generate</Button>,
        ]}
      >
        <Form form={Form.useForm()} layout="vertical" style={{ padding: 24 }} colon={false} name="generate-form"
          initialValues={{ employees: [{ employeeId: '', employeeName: '', basic: 0 }] }}
          onFinish={(vals) => generatePayslips.mutate({ id: selectedRunId, body: {
            employees: (vals.employees || []).filter((e: any) => e && e.employeeId && e.employeeName).map((e: any) => ({
              employeeId: e.employeeId,
              employeeName: e.employeeName,
              department: e.department || undefined,
              designation: e.designation || undefined,
              basic: e.basic ? Number(e.basic) : 0,
              allowances: e.allowances ? JSON.parse(e.allowances) : undefined,
              otherDeductions: e.otherDeductions ? JSON.parse(e.otherDeductions) : undefined,
            })),
          } })}>
          <Alert type="info" showIcon style={{ marginBottom: 16 }}
            message="Statutory PF, professional tax, and income tax are computed automatically from the active tax configuration." />
          <Form.List name="employees">
            {(fields: Array<{ key: number; name: number }>, ops: { add: (initialValue?: unknown) => void; remove: (index: number | number[]) => void }) => {
              const { add, remove } = ops;
              return (
                <>
                {fields.map((field) => (
                  <Card key={field.key} size="small" style={{ marginBottom: 12 }}
                    extra={<Button type="link" danger size="small" icon={<CloseOutlined />} onClick={() => remove(field.name)} />}>
                    <Row gutter={12}>
                      <Col span={8}><Form.Item name={[field.name, 'employeeId']} label="Employee ID" rules={[{ required: true }]}><Input placeholder="EMP-001" /></Form.Item></Col>
                      <Col span={8}><Form.Item name={[field.name, 'employeeName']} label="Name" rules={[{ required: true }]}><Input placeholder="Full name" /></Form.Item></Col>
                      <Col span={8}><Form.Item name={[field.name, 'department']} label="Department"><Input placeholder="Engineering" /></Form.Item></Col>
                      <Col span={8}><Form.Item name={[field.name, 'designation']} label="Designation"><Input placeholder="Engineer" /></Form.Item></Col>
                      <Col span={8}><Form.Item name={[field.name, 'basic']} label="Basic"><InputNumber min={0} style={{ width: '100%' }} placeholder="50000" /></Form.Item></Col>
                      <Col span={8}><Form.Item name={[field.name, 'allowances']} label="Allowances (JSON)" tooltip='e.g. { "hra": 10000 }'><Input placeholder='{"hra":10000}' /></Form.Item></Col>
                      <Col span={12}><Form.Item name={[field.name, 'otherDeductions']} label="Other Deductions (JSON)" tooltip='e.g. { "loan": 2000 }'><Input placeholder='{"loan":2000}' /></Form.Item></Col>
                    </Row>
                  </Card>
                ))}
                <Button type="dashed" block icon={<PlusCircleOutlined />} onClick={() => add({ employeeId: '', employeeName: '', basic: 0 })}>Add Employee</Button>
                </>
              );
            }}
          </Form.List>
          <div style={{ textAlign: 'right', marginTop: 16 }}><Button type="primary" htmlType="submit">Generate Payslips</Button></div>
        </Form>
      </Modal>

      {/* mark paid modal */}
      <Modal
        title="Mark Run as Paid"
        open={showPaidModal}
        onCancel={() => setShowPaidModal(false)}
        width={520}
        footer={[
          <Button key="cancel" onClick={() => setShowPaidModal(false)}>Cancel</Button>,
          <Button key="submit" type="primary" loading={markPaid.isPending} form="paid-form" htmlType="submit">Mark Paid</Button>,
        ]}
      >
        <Form form={Form.useForm()} layout="vertical" style={{ padding: 24 }} colon={false} name="paid-form"
          onFinish={(vals) => markPaid.mutate({ id: selectedRunId, body: {
            paymentReference: vals.paymentReference || undefined,
            paymentDate: vals.paymentDate || undefined,
            remarks: vals.remarks || undefined,
          } })}>
          <Form.Item name="paymentReference" label="Payment Reference"><Input placeholder="Auto-generated if blank" /></Form.Item>
          <Form.Item name="paymentDate" label="Payment Date"><Input placeholder="2026-12-05 (optional)" /></Form.Item>
          <Form.Item name="remarks" label="Remarks"><Input.TextArea rows={2} /></Form.Item>
          <div style={{ textAlign: 'right' }}><Button type="primary" htmlType="submit">Confirm Payment</Button></div>
        </Form>
      </Modal>

      {/* new adjustment modal */}
      <Modal
        title="Create Adjustment"
        open={showAdjustModal}
        onCancel={() => setShowAdjustModal(false)}
        width={560}
        footer={[
          <Button key="cancel" onClick={() => setShowAdjustModal(false)}>Cancel</Button>,
          <Button key="submit" type="primary" loading={createAdjustment.isPending} form="adjust-form" htmlType="submit">Create</Button>,
        ]}
      >
        <Form form={Form.useForm()} layout="vertical" style={{ padding: 24 }} colon={false} name="adjust-form"
          onFinish={(vals) => createAdjustment.mutate({ id: selectedRunId, body: {
            employeeId: vals.employeeId,
            employeeName: vals.employeeName,
            type: vals.type,
            category: vals.category || undefined,
            amount: Number(vals.amount),
            reason: vals.reason || undefined,
          } })}>
          <Row gutter={16}>
            <Col span={12}><Form.Item name="employeeId" label="Employee ID *" rules={[{ required: true }]}><Input placeholder="EMP-001" /></Form.Item></Col>
            <Col span={12}><Form.Item name="employeeName" label="Employee Name *" rules={[{ required: true }]}><Input placeholder="Full name" /></Form.Item></Col>
            <Col span={12}><Form.Item name="type" label="Type *" rules={[{ required: true }]} initialValue="earning">
              <Select><Option value="earning">Earning</Option><Option value="deduction">Deduction</Option></Select>
            </Form.Item></Col>
            <Col span={12}><Form.Item name="category" label="Category"><Input placeholder="bonus / unpaid_leave" /></Form.Item></Col>
            <Col span={12}><Form.Item name="amount" label="Amount *" rules={[{ required: true }]}><InputNumber min={0} style={{ width: '100%' }} /></Form.Item></Col>
          </Row>
          <Form.Item name="reason" label="Reason"><Input.TextArea rows={2} /></Form.Item>
          <div style={{ textAlign: 'right' }}><Button type="primary" htmlType="submit">Create Adjustment</Button></div>
        </Form>
      </Modal>

      {/* new tax slab modal */}
      <Modal
        title="Create Tax Configuration"
        open={showSlabModal}
        onCancel={() => setShowSlabModal(false)}
        width={600}
        footer={[
          <Button key="cancel" onClick={() => setShowSlabModal(false)}>Cancel</Button>,
          <Button key="submit" type="primary" loading={createSlab.isPending} form="slab-form" htmlType="submit">Create</Button>,
        ]}
      >
        <Form form={Form.useForm()} layout="vertical" style={{ padding: 24 }} colon={false} name="slab-form"
          onFinish={(vals) => createSlab.mutate({
            financialYear: vals.financialYear,
            slabs: vals.slabs ? JSON.parse(vals.slabs) : undefined,
            standardDeduction: vals.standardDeduction ? Number(vals.standardDeduction) : undefined,
            cessRate: vals.cessRate ? Number(vals.cessRate) : undefined,
            effectiveFrom: vals.effectiveFrom || undefined,
            active: vals.active ?? true,
          })}>
          <Form.Item name="financialYear" label="Financial Year *" rules={[{ required: true }]}><Input placeholder="2026-27" /></Form.Item>
          <Row gutter={16}>
            <Col span={8}><Form.Item name="standardDeduction" label="Std. Deduction"><InputNumber min={0} style={{ width: '100%' }} placeholder="50000" /></Form.Item></Col>
            <Col span={8}><Form.Item name="cessRate" label="Cess %"><InputNumber min={0} max={100} style={{ width: '100%' }} placeholder="4" /></Form.Item></Col>
            <Col span={8}><Form.Item name="effectiveFrom" label="Effective From"><Input placeholder="2026-04-01" /></Form.Item></Col>
          </Row>
          <Form.Item name="slabs" label="Slabs (JSON)" tooltip='Use null for the open-ended top slab, e.g. [{"upTo":250000,"rate":0},{"upTo":1000000,"rate":20},{"upTo":null,"rate":30}]'>
            <Input.TextArea rows={3} placeholder='[{"upTo":250000,"rate":0},{"upTo":500000,"rate":5},{"upTo":1000000,"rate":20},{"upTo":null,"rate":30}]' />
          </Form.Item>
          <Form.Item name="active" valuePropName="checked" initialValue={true}>
            <Checkbox>Make this the active configuration</Checkbox>
          </Form.Item>
          <div style={{ textAlign: 'right' }}><Button type="primary" htmlType="submit">Create Configuration</Button></div>
        </Form>
      </Modal>
    </Content>
  );
}