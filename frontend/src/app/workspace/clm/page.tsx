'use client';

import { useState, useEffect } from 'react';
import { Layout, Card, Table, Button, Tag, Input, Select, Tabs, Modal, Form, DatePicker, Space, Typography } from 'antd';
import { PlusOutlined, EditOutlined, EyeOutlined, FileTextOutlined, SearchOutlined, DownloadOutlined, ExclamationCircleOutlined, CheckCircleOutlined, ClockCircleOutlined, AlertOutlined } from '@ant-design/icons';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/lib/api-client';
import { format } from 'date-fns';

const { Title, Text, Paragraph } = Typography;
const { TabPane } = Tabs;
const { Option } = Select;
const { Content } = Layout;

interface Contract {
  id: string;
  contract_number: string;
  title: string;
  type: 'MSA' | 'NDA' | 'SLA' | 'PO_TERMS' | 'FRAMEWORK' | 'OTHER';
  status: 'draft' | 'under_review' | 'active' | 'expired' | 'terminated' | 'renewal_pending';
  parties: Array<{ name: string; role: string; organization_id: string }>;
  effective_date: string;
  expiry_date: string;
  auto_renewal: boolean;
  renewal_notice_days: number;
  value: number;
  currency: string;
  description: string;
  tags: string[];
  documents: Array<{ id: string; name: string; type: string; url: string }>;
  milestones: Array<{ id: string; title: string; due_date: string; status: 'pending' | 'completed' | 'overdue' }>;
  created_at: string;
  updated_at: string;
  created_by: string;
}

interface ContractFilters {
  status?: string;
  type?: string;
  search?: string;
  page?: number;
  limit?: number;
}

interface ContractResponse {
  data: Contract[];
  total: number;
  page: number;
  limit: number;
}

const getColumns = (
  handleView: (contract: Contract) => void,
  handleEdit: (contract: Contract) => void,
  handleDocuments: (contract: Contract) => void,
) => [
  { title: 'Contract #', dataIndex: 'contract_number', key: 'contract_number', width: 150 },
  { title: 'Title', dataIndex: 'title', key: 'title', width: 200 },
  { title: 'Type', dataIndex: 'type', key: 'type', width: 120, render: (type: string) => <Tag color={type === 'MSA' ? 'blue' : type === 'NDA' ? 'purple' : type === 'SLA' ? 'green' : 'orange'}>{type}</Tag> },
  { title: 'Status', dataIndex: 'status', key: 'status', width: 140, render: (status: string) => {
    const colors: Record<string, string> = {
      draft: 'default',
      under_review: 'orange',
      active: 'green',
      expired: 'red',
      terminated: 'volcano',
      renewal_pending: 'gold',
    };
    return <Tag color={colors[status] || 'default'}>{status.replace('_', ' ')}</Tag>;
  }},
  { title: 'Value', dataIndex: 'value', key: 'value', width: 120, render: (v: number) => `₹${v.toLocaleString()}` },
  { title: 'Effective', dataIndex: 'effective_date', key: 'effective_date', width: 120, render: (d: string) => format(new Date(d), 'dd MMM yyyy') },
  { title: 'Expiry', dataIndex: 'expiry_date', key: 'expiry_date', width: 120, render: (d: string) => {
    const days = Math.ceil((new Date(d).getTime() - Date.now()) / (1000 * 60 * 60 * 24));
    return (
      <>
        {format(new Date(d), 'dd MMM yyyy')}
        {days < 30 && days > 0 && <ExclamationCircleOutlined style={{ marginLeft: 4, color: '#faad14' }} title={`${days} days left`} />}
        {days <= 0 && <AlertOutlined style={{ marginLeft: 4, color: '#ff4d4f' }} title="Expired" />}
      </>
    );
  }},
  { title: 'Auto Renew', dataIndex: 'auto_renewal', key: 'auto_renewal', width: 100, render: (v: boolean) => v ? <CheckCircleOutlined style={{ color: '#52c41a' }} /> : <span style={{ color: '#d9d9d9' }}>No</span> },
  {
    title: 'Actions',
    key: 'actions',
    width: 160,
    fixed: 'right',
    render: (_: any, record: Contract) => (
      <Space>
        <Button type="link" icon={<EyeOutlined />} onClick={() => handleView(record)}>View</Button>
        <Button type="link" icon={<EditOutlined />} onClick={() => handleEdit(record)}>Edit</Button>
        <Button type="link" icon={<FileTextOutlined />} onClick={() => handleDocuments(record)}>Docs</Button>
      </Space>
    ),
  },
];

export default function ClmPage() {
  const [filters, setFilters] = useState<ContractFilters>({ page: 1, limit: 20 });
  const [selectedContract, setSelectedContract] = useState<Contract | null>(null);
  const [viewMode, setViewMode] = useState<'table' | 'kanban'>('table');
  const [modalVisible, setModalVisible] = useState(false);
  const [editingContract, setEditingContract] = useState<Contract | null>(null);
  const [activeTab, setActiveTab] = useState('details');
  const queryClient = useQueryClient();
  const [form] = Form.useForm();

  const { data, isLoading, error } = useQuery({
    queryKey: ['contracts', filters],
    queryFn: async () => {
      const params = new URLSearchParams();
      Object.entries(filters).forEach(([k, v]) => v && params.append(k, String(v)));
      const res = await apiClient.get(`/private/clm/agreements?${params}`);
      return res.data as ContractResponse;
    },
  });

  const createMutation = useMutation({
    mutationFn: (data: Partial<Contract>) => apiClient.post('/private/clm/agreements', data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['contracts'] });
      setModalVisible(false);
      setEditingContract(null);
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<Contract> }) => apiClient.patch(`/private/clm/agreements/${id}`, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['contracts'] });
      setModalVisible(false);
      setEditingContract(null);
    },
  });

  const handleView = (contract: Contract) => {
    setSelectedContract(contract);
    setActiveTab('details');
  };

  const handleEdit = (contract: Contract) => {
    setEditingContract(contract);
    setModalVisible(true);
  };

  const handleNew = () => {
    setEditingContract(null);
    setModalVisible(true);
  };

  const handleDocuments = (contract: Contract) => {
    setSelectedContract(contract);
    setActiveTab('documents');
  };

  const columns = getColumns(handleView, handleEdit, handleDocuments);
  const handleSubmit = (values: any) => {
    if (editingContract) {
      updateMutation.mutate({ id: editingContract.id, data: values });
    } else {
      createMutation.mutate(values);
    }
  };

  const getStatusStats = () => {
    if (!data?.data) return {};
    return data.data.reduce((acc: Record<string, number>, c) => {
      acc[c.status] = (acc[c.status] || 0) + 1;
      return acc;
    }, {});
  };

  const stats = getStatusStats();

  return (
    <Content style={{ padding: 24, background: '#f0f2f5', minHeight: '100vh' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
        <div>
          <Title level={2}>Contract Lifecycle Management</Title>
          <Text type="secondary">Manage contracts, renewals, and obligations across the organization</Text>
        </div>
        <Button type="primary" icon={<PlusOutlined />} onClick={handleNew} size="large">
          New Contract
        </Button>
      </div>

      {/* Stats Cards */}
      <Row gutter={16} style={{ marginBottom: 24 }}>
        <Col span={6}><Card><div style={{ textAlign: 'center' }}><Title level={3}>{data?.total || 0}</Title><Text>Total Contracts</Text></div></Card></Col>
        <Col span={6}><Card><div style={{ textAlign: 'center' }}><Title level={3} style={{ color: '#52c41a' }}>{stats.active || 0}</Title><Text>Active</Text></div></Card></Col>
        <Col span={6}><Card><div style={{ textAlign: 'center' }}><Title level={3} style={{ color: '#faad14' }}>{stats.renewal_pending || 0}</Title><Text>Renewal Pending</Text></div></Card></Col>
        <Col span={6}><Card><div style={{ textAlign: 'center' }}><Title level={3} style={{ color: '#ff4d4f' }}>{stats.expired || 0}</Title><Text>Expired</Text></div></Card></Col>
      </Row>

      {/* Filters */}
      <Card style={{ marginBottom: 16 }}>
        <Form layout="inline" onValuesChange={setFilters} initialValues={filters}>
          <Form.Item name="search" label="Search">
            <Input placeholder="Contract #, Title, Party" style={{ width: 250 }} allowClear prefix={<SearchOutlined />} />
          </Form.Item>
          <Form.Item name="status" label="Status">
            <Select placeholder="All Status" style={{ width: 160 }} allowClear>
              <Option value="draft">Draft</Option>
              <Option value="under_review">Under Review</Option>
              <Option value="active">Active</Option>
              <Option value="expired">Expired</Option>
              <Option value="terminated">Terminated</Option>
              <Option value="renewal_pending">Renewal Pending</Option>
            </Select>
          </Form.Item>
          <Form.Item name="type" label="Type">
            <Select placeholder="All Types" style={{ width: 160 }} allowClear>
              <Option value="MSA">MSA</Option>
              <Option value="NDA">NDA</Option>
              <Option value="SLA">SLA</Option>
              <Option value="PO_TERMS">PO Terms</Option>
              <Option value="FRAMEWORK">Framework</Option>
              <Option value="OTHER">Other</Option>
            </Select>
          </Form.Item>
        </Form>
      </Card>

      {/* Contract Table */}
      <Card>
        {isLoading ? (
          <div style={{ textAlign: 'center', padding: 48 }}>
            <div className="ant-spin-dot" style={{ width: 32, height: 32, margin: '0 auto' }}><i></i><i></i><i></i><i></i></div>
            <Text type="secondary" style={{ marginTop: 16, display: 'block' }}>Loading contracts...</Text>
          </div>
        ) : error ? (
          <div style={{ textAlign: 'center', padding: 48 }}>
            <ExclamationCircleOutlined style={{ fontSize: 32, color: '#ff4d4f' }} />
            <Text type="secondary" style={{ marginTop: 16, display: 'block' }}>Failed to load contracts</Text>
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
              showTotal: (total) => `Total ${total} contracts`,
              onChange: (page) => setFilters(prev => ({ ...prev, page })),
              onShowSizeChange: (_, size) => setFilters(prev => ({ ...prev, limit: size, page: 1 })),
            }}
            rowKey="id"
            bordered
            size="middle"
          />
        )}
      </Card>

      {/* View Modal */}
      {selectedContract && (
        <Modal
          title={selectedContract.title}
          open={!!selectedContract}
          onCancel={() => setSelectedContract(null)}
          width={900}
          footer={null}
        >
          <Tabs activeKey={activeTab} onChange={setActiveTab}>
            <TabPane tab="Details" key="details">
              <Form layout="vertical" style={{ padding: 24 }} colon={false}>
                <Row gutter={16}>
                  <Col span={12}><Form.Item label="Contract Number"><Text strong>{selectedContract.contract_number}</Text></Form.Item></Col>
                  <Col span={12}><Form.Item label="Type"><Tag color={selectedContract.type === 'MSA' ? 'blue' : 'orange'}>{selectedContract.type}</Tag></Form.Item></Col>
                  <Col span={12}><Form.Item label="Status"><Tag color={['draft', 'under_review', 'active', 'expired', 'terminated', 'renewal_pending'].includes(selectedContract.status) ? ({ draft: 'default', under_review: 'orange', active: 'success', expired: 'error', terminated: 'warning', renewal_pending: 'warning' } as Record<string, string>)[selectedContract.status] : 'default'}>{selectedContract.status}</Tag></Form.Item></Col>
                  <Col span={12}><Form.Item label="Value"><Text strong>₹{selectedContract.value.toLocaleString()} {selectedContract.currency}</Text></Form.Item></Col>
                  <Col span={12}><Form.Item label="Effective Date"><Text>{format(new Date(selectedContract.effective_date), 'dd MMM yyyy')}</Text></Form.Item></Col>
                  <Col span={12}><Form.Item label="Expiry Date"><Text>{format(new Date(selectedContract.expiry_date), 'dd MMM yyyy')}</Text></Form.Item></Col>
                  <Col span={12}><Form.Item label="Auto Renewal"><Text>{selectedContract.auto_renewal ? `Yes (${selectedContract.renewal_notice_days} days notice)` : 'No'}</Text></Form.Item></Col>
                  <Col span={12}><Form.Item label="Parties"><Text>{selectedContract.parties.map(p => `${p.name} (${p.role})`).join(', ')}</Text></Form.Item></Col>
                  <Col span={24}><Form.Item label="Description"><Paragraph>{selectedContract.description || 'No description'}</Paragraph></Form.Item></Col>
                  <Col span={24}><Form.Item label="Tags"><Text>{selectedContract.tags.join(', ') || 'None'}</Text></Form.Item></Col>
                </Row>
              </Form>
            </TabPane>
            <TabPane tab="Documents" key="documents">
              <div style={{ padding: 24 }}>
                <Space style={{ marginBottom: 16 }}>
                  <Button icon={<PlusOutlined />}>Upload Document</Button>
                  <Button icon={<DownloadOutlined />}>Download All</Button>
                </Space>
                <Table
                  dataSource={selectedContract.documents}
                  columns={[
                    { title: 'Name', dataIndex: 'name', key: 'name' },
                    { title: 'Type', dataIndex: 'type', key: 'type' },
                    { title: 'Actions', key: 'actions', render: () => <Space><Button type="link">View</Button><Button type="link" danger>Delete</Button></Space> },
                  ]}
                  rowKey="id"
                  size="small"
                />
              </div>
            </TabPane>
            <TabPane tab="Milestones" key="milestones">
              <div style={{ padding: 24 }}>
                <Table
                  dataSource={selectedContract.milestones}
                  columns={[
                    { title: 'Milestone', dataIndex: 'title', key: 'title', width: 200 },
                    { title: 'Due Date', dataIndex: 'due_date', key: 'due_date', width: 150, render: (d: string) => format(new Date(d), 'dd MMM yyyy') },
                    { title: 'Status', dataIndex: 'status', key: 'status', width: 120, render: (s: string) => <Tag color={s === 'completed' ? 'green' : s === 'overdue' ? 'red' : 'orange'}>{s}</Tag> },
                    { title: 'Actions', key: 'actions', render: () => <Button type="link" size="small">Complete</Button> },
                  ]}
                  rowKey="id"
                  size="small"
                />
              </div>
            </TabPane>
          </Tabs>
        </Modal>
      )}

      {/* Create/Edit Modal */}
      <Modal
        title={editingContract ? 'Edit Contract' : 'Create Contract'}
        open={modalVisible}
        onCancel={() => { setModalVisible(false); setEditingContract(null); }}
        width={700}
        footer={[
          <Button key="back" onClick={() => { setModalVisible(false); setEditingContract(null); }}>Cancel</Button>,
          <Button key="submit" type="primary" loading={createMutation.isPending || updateMutation.isPending} onClick={() => form.validateFields().then(handleSubmit).catch(() => {})}>
            {editingContract ? 'Update' : 'Create'}
          </Button>,
        ]}
      >
        <Form
          form={form}
          layout="vertical"
          initialValues={editingContract || { type: 'MSA', status: 'draft', auto_renewal: false, renewal_notice_days: 30, currency: 'INR', tags: [], parties: [] }}
        >
          <Row gutter={16}>
            <Col span={12}><Form.Item name="contract_number" label="Contract Number" rules={[{ required: true }]}><Input placeholder="AUTO-GENERATED" disabled={!editingContract} /></Form.Item></Col>
            <Col span={12}><Form.Item name="title" label="Title" rules={[{ required: true }]}><Input placeholder="Contract Title" /></Form.Item></Col>
            <Col span={12}><Form.Item name="type" label="Type" rules={[{ required: true }]}><Select placeholder="Select Type"><Option value="MSA">MSA</Option><Option value="NDA">NDA</Option><Option value="SLA">SLA</Option><Option value="PO_TERMS">PO Terms</Option><Option value="FRAMEWORK">Framework</Option><Option value="OTHER">Other</Option></Select></Form.Item></Col>
            <Col span={12}><Form.Item name="status" label="Status"><Select placeholder="Select Status"><Option value="draft">Draft</Option><Option value="under_review">Under Review</Option><Option value="active">Active</Option></Select></Form.Item></Col>
            <Col span={12}><Form.Item name="value" label="Value" rules={[{ required: true }]}><InputNumber placeholder="0" min={0} /></Form.Item></Col>
            <Col span={12}><Form.Item name="currency" label="Currency"><Select defaultValue="INR" style={{ width: '100%' }}><Option value="INR">INR</Option><Option value="USD">USD</Option><Option value="EUR">EUR</Option></Select></Form.Item></Col>
            <Col span={12}><Form.Item name="effective_date" label="Effective Date" rules={[{ required: true }]}><DatePicker format="YYYY-MM-DD" /></Form.Item></Col>
            <Col span={12}><Form.Item name="expiry_date" label="Expiry Date" rules={[{ required: true }]}><DatePicker format="YYYY-MM-DD" /></Form.Item></Col>
            <Col span={12}><Form.Item name="auto_renewal" label="Auto Renewal" valuePropName="checked"><Switch /></Form.Item></Col>
            <Col span={12}><Form.Item name="renewal_notice_days" label="Renewal Notice (Days)"><InputNumber min={1} max={365} defaultValue={30} /></Form.Item></Col>
            <Col span={24}><Form.Item name="description" label="Description"><TextArea rows={3} placeholder="Contract description..." /></Form.Item></Col>
            <Col span={24}><Form.Item name="tags" label="Tags"><Select mode="tags" placeholder="Add tags" style={{ width: '100%' }}><Option value="procurement">Procurement</Option><Option value="legal">Legal</Option><Option value="finance">Finance</Option><Option value="operations">Operations</Option></Select></Form.Item></Col>
          </Row>
        </Form>
      </Modal>
    </Content>
  );
}

import { Row, Col, InputNumber, Switch, TextArea } from 'antd';
import { form } from '@/lib/form-helpers';
