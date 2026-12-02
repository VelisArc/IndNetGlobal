'use client';

import { useState, useEffect } from 'react';
import { Layout, Card, Table, Button, Tag, Input, Select, Tabs, Modal, Form, DatePicker, Space, Typography, Row, Col, Statistic, Progress, Alert, Badge, TextArea, InputNumber } from 'antd';
import { PlusOutlined, EditOutlined, EyeOutlined, FileTextOutlined, SearchOutlined, DownloadOutlined, ExclamationCircleOutlined, CheckCircleOutlined, ClockCircleOutlined, AlertOutlined, DollarCircleOutlined, WarningOutlined } from '@ant-design/icons';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/lib/api-client';
import { format } from 'date-fns';

const { Title, Text, Paragraph } = Typography;
const { TabPane } = Tabs;
const { Option } = Select;
const { Content } = Layout;

interface Budget {
  id: string;
  budget_code: string;
  name: string;
  description: string;
  type: 'OPERATING' | 'CAPITAL' | 'PROJECT' | 'DEPARTMENT' | 'COST_CENTER';
  status: 'draft' | 'active' | 'on_hold' | 'completed' | 'cancelled';
  fiscal_year: string;
  period_start: string;
  period_end: string;
  allocated_amount: number;
  committed_amount: number;
  spent_amount: number;
  available_amount: number;
  currency: string;
  department_id?: string;
  cost_center_id?: string;
  owner_id: string;
  approver_id?: string;
  approval_date?: string;
  notes: string;
  created_at: string;
  updated_at: string;
}

interface BudgetFilters {
  status?: string;
  type?: string;
  fiscal_year?: string;
  search?: string;
  page?: number;
  limit?: number;
}

interface BudgetResponse {
  data: Budget[];
  total: number;
  page: number;
  limit: number;
}

const getColumns = (handleView: (budget: Budget) => void, handleEdit: (budget: Budget) => void) => [
  { title: 'Budget Code', dataIndex: 'budget_code', key: 'budget_code', width: 150 },
  { title: 'Name', dataIndex: 'name', key: 'name', width: 200 },
  { title: 'Type', dataIndex: 'type', key: 'type', width: 140, render: (type: string) => <Tag color={type === 'OPERATING' ? 'blue' : type === 'CAPITAL' ? 'purple' : type === 'PROJECT' ? 'green' : type === 'DEPARTMENT' ? 'orange' : 'cyan'}>{type}</Tag> },
  { title: 'Status', dataIndex: 'status', key: 'status', width: 130, render: (status: string) => {
    const colors: Record<string, string> = { draft: 'default', active: 'green', on_hold: 'orange', completed: 'blue', cancelled: 'red' };
    return <Tag color={colors[status] || 'default'}>{status.replace('_', ' ')}</Tag>;
  }},
  { title: 'Fiscal Year', dataIndex: 'fiscal_year', key: 'fiscal_year', width: 110 },
  { title: 'Allocated', dataIndex: 'allocated_amount', key: 'allocated_amount', width: 130, render: (v: number) => `₹${v.toLocaleString()}`, align: 'right' },
  { title: 'Spent', dataIndex: 'spent_amount', key: 'spent_amount', width: 130, render: (v: number, record: Budget) => (
    <span style={{ color: v > record.allocated_amount ? '#ff4d4f' : v > record.allocated_amount * 0.8 ? '#faad14' : '#262626' }}>
      ₹{v.toLocaleString()}
    </span>
  ), align: 'right' },
  { title: 'Utilization', dataIndex: 'utilization', key: 'utilization', width: 140, render: (_: any, record: Budget) => {
    const pct = record.allocated_amount > 0 ? (record.spent_amount / record.allocated_amount) * 100 : 0;
    return (
      <Progress
        percent={Math.min(pct, 100)}
        strokeColor={pct > 100 ? '#ff4d4f' : pct > 80 ? '#faad14' : '#52c41a'}
        size="small"
        showInfo
        format={() => `${pct.toFixed(1)}%`}
      />
    );
  }},
  { title: 'Available', dataIndex: 'available_amount', key: 'available_amount', width: 130, render: (v: number) => (
    <span style={{ color: v < 0 ? '#ff4d4f' : '#52c41a' }}>₹{v.toLocaleString()}</span>
  ), align: 'right' },
  {
    title: 'Actions',
    key: 'actions',
    width: 160,
    fixed: 'right',
    render: (_: any, record: Budget) => (
      <Space>
        <Button type="link" icon={<EyeOutlined />} onClick={() => handleView(record)}>View</Button>
        <Button type="link" icon={<EditOutlined />} onClick={() => handleEdit(record)}>Edit</Button>
      </Space>
    ),
  },
];

export default function BudgetsPage() {
  const [filters, setFilters] = useState<BudgetFilters>({ page: 1, limit: 20 });
  const [selectedBudget, setSelectedBudget] = useState<Budget | null>(null);
  const [modalVisible, setModalVisible] = useState(false);
  const [editingBudget, setEditingBudget] = useState<Budget | null>(null);
  const [activeTab, setActiveTab] = useState('details');
  const queryClient = useQueryClient();
  const [form] = Form.useForm();

  const { data, isLoading, error } = useQuery({
    queryKey: ['budgets', filters],
    queryFn: async () => {
      const params = new URLSearchParams();
      Object.entries(filters).forEach(([k, v]) => v && params.append(k, String(v)));
      const res = await apiClient.get(`/private/budgets/budgets?${params}`);
      return res.data as BudgetResponse;
    },
  });

  const createMutation = useMutation({
    mutationFn: (data: Partial<Budget>) => apiClient.post('/private/budgets/budgets', data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['budgets'] });
      setModalVisible(false);
      setEditingBudget(null);
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<Budget> }) => apiClient.put(`/private/budgets/budgets/${id}`, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['budgets'] });
      setModalVisible(false);
      setEditingBudget(null);
    },
  });

  const handleView = (budget: Budget) => {
    setSelectedBudget(budget);
    setActiveTab('details');
  };

  const handleEdit = (budget: Budget) => {
    setEditingBudget(budget);
    setModalVisible(true);
  };

  const handleNew = () => {
    setEditingBudget(null);
    setModalVisible(true);
  };

  const handleSubmit = (values: any) => {
    if (editingBudget) {
      updateMutation.mutate({ id: editingBudget.id, data: values });
    } else {
      createMutation.mutate(values);
    }
  };

  const getSummary = () => {
    if (!data?.data) return { totalAllocated: 0, totalSpent: 0, totalAvailable: 0, activeCount: 0 };
    return data.data.reduce((acc, b) => {
      acc.totalAllocated += b.allocated_amount;
      acc.totalSpent += b.spent_amount;
      acc.totalAvailable += b.available_amount;
      if (b.status === 'active') acc.activeCount++;
      return acc;
    }, { totalAllocated: 0, totalSpent: 0, totalAvailable: 0, activeCount: 0 });
  };

  const summary = getSummary();
  const overallUtilization = summary.totalAllocated > 0 ? (summary.totalSpent / summary.totalAllocated) * 100 : 0;
  const columns = getColumns(handleView, handleEdit);

  return (
    <Content style={{ padding: 24, background: '#f0f2f5', minHeight: '100vh' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
        <div>
          <Title level={2}>Budget Management</Title>
          <Text type="secondary">Track budgets, allocations, and spending across departments</Text>
        </div>
        <Button type="primary" icon={<PlusOutlined />} onClick={handleNew} size="large">
          New Budget
        </Button>
      </div>

      {/* Summary Stats */}
      <Row gutter={16} style={{ marginBottom: 24 }}>
        <Col span={6}><Card><Statistic title="Total Allocated" value={summary.totalAllocated} precision={0} formatter={(v) => `₹${v.toLocaleString()}`} prefix={<DollarCircleOutlined />} /></Card></Col>
        <Col span={6}><Card><Statistic title="Total Spent" value={summary.totalSpent} precision={0} formatter={(v) => `₹${v.toLocaleString()}`} /></Card></Col>
        <Col span={6}><Card><Statistic title="Available" value={summary.totalAvailable} precision={0} formatter={(v) => `₹${v.toLocaleString()}`} /></Card></Col>
        <Col span={6}><Card><Statistic title="Active Budgets" value={summary.activeCount} /></Card></Col>
      </Row>

      {/* Overall Utilization */}
      <Card style={{ marginBottom: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <div style={{ flex: 1 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
              <Text strong>Overall Budget Utilization</Text>
              <Text strong>{overallUtilization.toFixed(1)}%</Text>
            </div>
            <Progress
              percent={Math.min(overallUtilization, 100)}
              strokeColor={overallUtilization > 100 ? '#ff4d4f' : overallUtilization > 80 ? '#faad14' : '#52c41a'}
              size="default"
            />
          </div>
          {overallUtilization > 100 && (
            <Alert
              type="error"
              message="Budget Overrun"
              description="Total spending exceeds allocated budget"
              showIcon
              style={{ width: 200 }}
            />
          )}
        </div>
      </Card>

      {/* Filters */}
      <Card style={{ marginBottom: 16 }}>
        <Form layout="inline" onValuesChange={setFilters} initialValues={filters}>
          <Form.Item name="search" label="Search">
            <Input placeholder="Budget code, name, owner" style={{ width: 250 }} allowClear prefix={<SearchOutlined />} />
          </Form.Item>
          <Form.Item name="status" label="Status">
            <Select placeholder="All Status" style={{ width: 160 }} allowClear>
              <Option value="draft">Draft</Option>
              <Option value="active">Active</Option>
              <Option value="on_hold">On Hold</Option>
              <Option value="completed">Completed</Option>
              <Option value="cancelled">Cancelled</Option>
            </Select>
          </Form.Item>
          <Form.Item name="type" label="Type">
            <Select placeholder="All Types" style={{ width: 160 }} allowClear>
              <Option value="OPERATING">Operating</Option>
              <Option value="CAPITAL">Capital</Option>
              <Option value="PROJECT">Project</Option>
              <Option value="DEPARTMENT">Department</Option>
              <Option value="COST_CENTER">Cost Center</Option>
            </Select>
          </Form.Item>
          <Form.Item name="fiscal_year" label="Fiscal Year">
            <Select placeholder="All Years" style={{ width: 160 }} allowClear>
              <Option value="2024-25">2024-25</Option>
              <Option value="2025-26">2025-26</Option>
              <Option value="2026-27">2026-27</Option>
            </Select>
          </Form.Item>
        </Form>
      </Card>

      {/* Budget Table */}
      <Card>
        {isLoading ? (
          <div style={{ textAlign: 'center', padding: 48 }}>
            <div className="ant-spin-dot" style={{ width: 32, height: 32, margin: '0 auto' }}><i></i><i></i><i></i><i></i></div>
            <Text type="secondary" style={{ marginTop: 16, display: 'block' }}>Loading budgets...</Text>
          </div>
        ) : error ? (
          <div style={{ textAlign: 'center', padding: 48 }}>
            <ExclamationCircleOutlined style={{ fontSize: 32, color: '#ff4d4f' }} />
            <Text type="secondary" style={{ marginTop: 16, display: 'block' }}>Failed to load budgets</Text>
          </div>
        ) : (
          <Table
            columns={columns}
            dataSource={data?.data || []}
            pagination={{
              current: filters.page || 1,
              pageSize: filters.limit || 20,
              total: data?.total || 0,
              showSizeChanger: true,
              showTotal: (total) => `Total ${total} budgets`,
              onChange: (page) => setFilters(prev => ({ ...prev, page })),
              onShowSizeChange: (_, size) => setFilters(prev => ({ ...prev, limit: size, page: 1 })),
            }}
            rowKey="id"
            bordered
            size="middle"
            expandedRowRender={(record) => (
              <div style={{ padding: 16, background: '#fafafa' }}>
                <Row gutter={16}>
                  <Col span={6}><strong>Committed:</strong> ₹{record.committed_amount.toLocaleString()}</Col>
                  <Col span={6}><strong>Period:</strong> {format(new Date(record.period_start), 'MMM d')} - {format(new Date(record.period_end), 'MMM d, yyyy')}</Col>
                  <Col span={6}><strong>Owner:</strong> {record.owner_id}</Col>
                  <Col span={6}><strong>Approver:</strong> {record.approver_id || 'N/A'}</Col>
                </Row>
                {record.notes && <Paragraph style={{ marginTop: 8 }}>{record.notes}</Paragraph>}
              </div>
            )}
          />
        )}
      </Card>

      {/* View Modal */}
      {selectedBudget && (
        <Modal
          title={selectedBudget.name}
          open={!!selectedBudget}
          onCancel={() => setSelectedBudget(null)}
          width={800}
          footer={null}
        >
          <Tabs activeKey={activeTab} onChange={setActiveTab}>
            <TabPane tab="Overview" key="details">
              <Form layout="vertical" style={{ padding: 24 }} colon={false}>
                <Row gutter={16}>
                  <Col span={12}><Form.Item label="Budget Code"><Text strong>{selectedBudget.budget_code}</Text></Form.Item></Col>
                  <Col span={12}><Form.Item label="Type"><Tag color={selectedBudget.type === 'OPERATING' ? 'blue' : selectedBudget.type === 'CAPITAL' ? 'purple' : 'green'}>{selectedBudget.type}</Tag></Form.Item></Col>
                  <Col span={12}><Form.Item label="Status"><Tag color={['draft', 'active', 'on_hold', 'completed', 'cancelled'].includes(selectedBudget.status) ? ({ draft: 'default', active: 'success', on_hold: 'warning', completed: 'blue', cancelled: 'error' } as Record<string, string>)[selectedBudget.status] : 'default'}>{selectedBudget.status}</Tag></Form.Item></Col>
                  <Col span={12}><Form.Item label="Fiscal Year"><Text>{selectedBudget.fiscal_year}</Text></Form.Item></Col>
                  <Col span={12}><Form.Item label="Allocated"><Text strong>₹{selectedBudget.allocated_amount.toLocaleString()} {selectedBudget.currency}</Text></Form.Item></Col>
                  <Col span={12}><Form.Item label="Spent"><Text strong style={{ color: selectedBudget.spent_amount > selectedBudget.allocated_amount ? '#ff4d4f' : '#262626' }}>₹{selectedBudget.spent_amount.toLocaleString()}</Text></Form.Item></Col>
                  <Col span={12}><Form.Item label="Available"><Text strong style={{ color: selectedBudget.available_amount < 0 ? '#ff4d4f' : '#52c41a' }}>₹{selectedBudget.available_amount.toLocaleString()}</Text></Form.Item></Col>
                  <Col span={12}><Form.Item label="Utilization"><Progress percent={Math.min((selectedBudget.spent_amount / selectedBudget.allocated_amount) * 100, 100)} strokeColor={selectedBudget.spent_amount > selectedBudget.allocated_amount ? '#ff4d4f' : '#52c41a'} /></Form.Item></Col>
                  <Col span={12}><Form.Item label="Period"><Text>{format(new Date(selectedBudget.period_start), 'dd MMM yyyy')} - {format(new Date(selectedBudget.period_end), 'dd MMM yyyy')}</Text></Form.Item></Col>
                  <Col span={24}><Form.Item label="Description"><Paragraph>{selectedBudget.description || 'No description'}</Paragraph></Form.Item></Col>
                </Row>
              </Form>
            </TabPane>
          </Tabs>
        </Modal>
      )}

      {/* Create/Edit Modal */}
      <Modal
        title={editingBudget ? 'Edit Budget' : 'Create Budget'}
        open={modalVisible}
        onCancel={() => { setModalVisible(false); setEditingBudget(null); }}
        width={700}
        footer={[
          <Button key="back" onClick={() => { setModalVisible(false); setEditingBudget(null); }}>Cancel</Button>,
          <Button key="submit" type="primary" loading={createMutation.isPending || updateMutation.isPending} onClick={() => form.validateFields().then(handleSubmit).catch(() => {})}>
            {editingBudget ? 'Update' : 'Create'}
          </Button>,
        ]}
      >
        <Form
          form={form}
          layout="vertical"
          initialValues={editingBudget || { type: 'OPERATING', status: 'draft', currency: 'INR' }}
        >
          <Row gutter={16}>
            <Col span={12}><Form.Item name="budget_code" label="Budget Code" rules={[{ required: true }]}><Input placeholder="AUTO" disabled={!editingBudget} /></Form.Item></Col>
            <Col span={12}><Form.Item name="name" label="Name" rules={[{ required: true }]}><Input placeholder="Budget Name" /></Form.Item></Col>
            <Col span={12}><Form.Item name="type" label="Type" rules={[{ required: true }]}><Select placeholder="Select Type"><Option value="OPERATING">Operating</Option><Option value="CAPITAL">Capital</Option><Option value="PROJECT">Project</Option><Option value="DEPARTMENT">Department</Option><Option value="COST_CENTER">Cost Center</Option></Select></Form.Item></Col>
            <Col span={12}><Form.Item name="status" label="Status"><Select placeholder="Select Status"><Option value="draft">Draft</Option><Option value="active">Active</Option></Select></Form.Item></Col>
            <Col span={12}><Form.Item name="fiscal_year" label="Fiscal Year" rules={[{ required: true }]}><Select placeholder="Select Year"><Option value="2024-25">2024-25</Option><Option value="2025-26">2025-26</Option></Select></Form.Item></Col>
            <Col span={12}><Form.Item name="allocated_amount" label="Allocated Amount" rules={[{ required: true }]}><InputNumber min={0} placeholder="0" /></Form.Item></Col>
            <Col span={12}><Form.Item name="currency" label="Currency"><Select defaultValue="INR" style={{ width: '100%' }}><Option value="INR">INR</Option><Option value="USD">USD</Option></Select></Form.Item></Col>
            <Col span={12}><Form.Item name="period_start" label="Period Start" rules={[{ required: true }]}><DatePicker format="YYYY-MM-DD" /></Form.Item></Col>
            <Col span={12}><Form.Item name="period_end" label="Period End" rules={[{ required: true }]}><DatePicker format="YYYY-MM-DD" /></Form.Item></Col>
            <Col span={24}><Form.Item name="description" label="Description"><TextArea rows={3} placeholder="Budget description..." /></Form.Item></Col>
            <Col span={24}><Form.Item name="notes" label="Notes"><TextArea rows={2} placeholder="Internal notes..." /></Form.Item></Col>
          </Row>
        </Form>
      </Modal>
    </Content>
  );
}