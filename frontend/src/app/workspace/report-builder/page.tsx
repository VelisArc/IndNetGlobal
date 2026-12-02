'use client';

import { useState, useEffect } from 'react';
import {
  Card,
  Statistic,
  Table,
  Tag,
  Button,
  Input,
  Select,
  Modal,
  Form,
  TextArea,
  InputNumber,
  Switch,
  Alert,
  Divider,
  Typography,
  Row,
  Col,
  Space,
  Tabs,
} from 'antd';
import {
  DashboardOutlined,
  FileTextOutlined,
  ClockCircleOutlined,
  EditOutlined,
  DeleteOutlined,
  PlusOutlined,
  LoadingOutlined,
  RefreshOutlined,
  DownloadOutlined,
  MailOutlined,
} from '@ant-design/icons';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/lib/api-client';
import { TabPane } from 'antd';
import { PlayCircleOutlined } from '@ant-design/icons';

const { Title, Text } = Typography;
const { Option } = Select;

interface ReportTemplate {
  id: string;
  name: string;
  description: string | null;
  category: string;
  chart_type: string;
  status: 'draft' | 'active' | 'archived';
  export_formats: string[];
  is_public: boolean;
  created_by: string | null;
  created_at: string;
}

interface ReportExecution {
  id: string;
  template_id: string;
  status: 'pending' | 'running' | 'completed' | 'failed';
  parameters: Record<string, any> | null;
  row_count: number | null;
  file_url: string | null;
  file_format: string | null;
  error_message: string | null;
  started_at: string;
  completed_at: string | null;
}

interface ReportSchedule {
  id: string;
  template_id: string;
  cron_expression: string;
  timezone: string;
  is_active: boolean;
  next_run_at: string | null;
  last_run_at: string | null;
  delivery_config: Record<string, any> | null;
}

const categoryColors: Record<string, string> = {
  sales: 'blue',
  procurement: 'green',
  inventory: 'purple',
  finance: 'orange',
  'supply-chain': 'red',
  quality: 'cyan',
  hr: 'geekblue',
  custom: 'default',
};

const statusColors: Record<string, string> = {
  active: 'green',
  draft: 'default',
  archived: 'default',
};

const execStatusColors: Record<string, string> = {
  completed: 'green',
  failed: 'red',
  running: 'blue',
  pending: 'default',
};

export default function ReportBuilderPage() {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<'templates' | 'executions' | 'schedules'>('templates');

  // Template modal state
  const [templateModalOpen, setTemplateModalOpen] = useState(false);
  const [templateForm] = Form.useForm();

  const { data: templates = [], isLoading: templatesLoading } = useQuery<ReportTemplate[]>({
    queryKey: ['report-templates'],
    queryFn: async () => {
      const res = await apiClient.get('/reports/templates');
      return res.data || [];
    },
    refetchInterval: 30000,
  });

  const [executions, setExecutions] = useState<ReportExecution[]>([]);
  const [executionsLoading, setExecutionsLoading] = useState(false);

  const loadExecutions = async () => {
    setExecutionsLoading(true);
    try {
      const res = await apiClient.get('/reports/executions?limit=50');
      setExecutions(res.data || []);
    } finally {
      setExecutionsLoading(false);
    }
  };

  useEffect(() => {
    loadExecutions();
  }, []);

  const [schedules, setSchedules] = useState<ReportSchedule[]>([]);
  const [schedulesLoading, setSchedulesLoading] = useState(false);

  const loadSchedules = async () => {
    setSchedulesLoading(true);
    try {
      const res = await apiClient.get('/reports/schedules');
      setSchedules(res.data || []);
    } finally {
      setSchedulesLoading(false);
    }
  };

  useEffect(() => {
    loadSchedules();
  }, []);

  const createTemplateMutation = useMutation({
    mutationFn: async (data: any) => {
      const res = await apiClient.post('/reports/templates', {
        name: data.name,
        description: data.description,
        category: data.category,
        query_config: data.query_config ? JSON.parse(data.query_config) : { entity: 'products', columns: [], filters: [] },
        chart_type: data.chart_type,
        chart_config: data.chart_config ? JSON.parse(data.chart_config) : {},
        export_formats: data.export_formats,
        status: data.status,
        is_public: data.is_public,
      });
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['report-templates'] });
      setTemplateModalOpen(false);
      templateForm.resetFields();
    },
  });

  const handleTemplateSubmit = () => {
    templateForm.validateFields().then((values) => {
      createTemplateMutation.mutate(values);
    });
  };

  const executeReport = async (templateId: string) => {
    const res = await apiClient.post(`/reports/templates/${templateId}/execute`, { parameters: {}, format: 'csv' });
    queryClient.invalidateQueries({ queryKey: ['report-templates'] });
    loadExecutions();
    return res.data;
  };

  const deleteTemplate = async (id: string) => {
    await apiClient.delete(`/reports/templates/${id}`);
    queryClient.invalidateQueries({ queryKey: ['report-templates'] });
  };

  const templateColumns = [
    { title: 'Name', dataIndex: 'name', key: 'name', width: 200 },
    { title: 'Description', dataIndex: 'description', key: 'description', width: 250 },
    { title: 'Category', dataIndex: 'category', key: 'category', width: 120, render: (c: string) => <Tag color={categoryColors[c] || 'default'}>{c}</Tag> },
    { title: 'Chart Type', dataIndex: 'chart_type', key: 'chart_type', width: 100 },
    { title: 'Status', dataIndex: 'status', key: 'status', width: 100, render: (s: string) => <Tag color={statusColors[s] || 'default'}>{s}</Tag> },
    { title: 'Export Formats', dataIndex: 'export_formats', key: 'export_formats', width: 150, render: (f: string[]) => f.join(', ') },
    { title: 'Created By', dataIndex: 'created_by', key: 'created_by', width: 120 },
    {
      title: 'Actions',
      key: 'actions',
      width: 200,
      fixed: 'right',
      render: (_: any, record: ReportTemplate) => (
        <Space>
          <Button type="link" icon={<PlayCircleOutlined />} size="small" onClick={() => executeReport(record.id)}>Execute</Button>
          <Button type="link" icon={<DownloadOutlined />} size="small" onClick={() => {}}>Export</Button>
          <Button type="link" icon={<EditOutlined />} size="small" onClick={() => { templateForm.setFieldsValue({ ...record }); setTemplateModalOpen(true); }}>Edit</Button>
          <Button type="link" icon={<DeleteOutlined />} size="small" danger onClick={() => deleteTemplate(record.id)}>Archive</Button>
        </Space>
      ),
    },
  ];

  const executionColumns = [
    { title: 'Template ID', dataIndex: 'template_id', key: 'template_id', width: 150 },
    { title: 'Status', dataIndex: 'status', key: 'status', width: 100, render: (s: string) => <Tag color={execStatusColors[s] || 'default'}>{s}</Tag> },
    { title: 'Row Count', dataIndex: 'row_count', key: 'row_count', width: 100 },
    { title: 'Format', dataIndex: 'file_format', key: 'file_format', width: 80 },
    { title: 'File URL', dataIndex: 'file_url', key: 'file_url', width: 200 },
    { title: 'Started At', dataIndex: 'started_at', key: 'started_at', width: 160 },
    { title: 'Error', dataIndex: 'error_message', key: 'error_message', width: 250 },
  ];

  const scheduleColumns = [
    { title: 'Template ID', dataIndex: 'template_id', key: 'template_id', width: 150 },
    { title: 'Cron Expression', dataIndex: 'cron_expression', key: 'cron_expression', width: 150 },
    { title: 'Timezone', dataIndex: 'timezone', key: 'timezone', width: 100 },
    { title: 'Active', dataIndex: 'is_active', key: 'is_active', width: 80, render: (v: boolean) => <Tag color={v ? 'green' : 'default'}>{v ? 'Yes' : 'No'}</Tag> },
    { title: 'Next Run', dataIndex: 'next_run_at', key: 'next_run_at', width: 160, render: (d: string | null) => d ? new Date(d).toLocaleString() : '—' },
    { title: 'Last Run', dataIndex: 'last_run_at', key: 'last_run_at', width: 160, render: (d: string | null) => d ? new Date(d).toLocaleString() : '—' },
  ];

  if (templatesLoading) {
    return <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: 400 }}><LoadingOutlined style={{ fontSize: 48 }} spin /></div>;
  }

  const stats = {
    total: templates.length,
    active: templates.filter((t) => t.status === 'active').length,
    draft: templates.filter((t) => t.status === 'draft').length,
  };

  return (
    <div style={{ padding: 24, background: '#f0f2f5', minHeight: '100vh' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
        <div>
          <Title level={2}>Report Builder</Title>
          <Text type="secondary">Advanced reporting — templates, scheduled execution, and multi-format export</Text>
        </div>
        <Button type="primary" icon={<RefreshOutlined />} onClick={() => queryClient.invalidateQueries({ queryKey: ['report-templates'] })}>Refresh</Button>
      </div>

      <Row gutter={16} style={{ marginBottom: 24 }}>
        <Col span={6}><Card><Statistic title="Total Templates" value={stats.total} prefix={<FileTextOutlined />} /></Card></Col>
        <Col span={6}><Card><Statistic title="Active" value={stats.active} prefix={<DashboardOutlined />} /></Card></Col>
        <Col span={6}><Card><Statistic title="Draft" value={stats.draft} prefix={<PlusOutlined />} /></Card></Col>
        <Col span={6}><Card><Statistic title="Executions" value={executions.length} prefix={<ClockCircleOutlined />} /></Card></Col>
      </Row>

      <Tabs activeKey={activeTab} onChange={setActiveTab} style={{ marginBottom: 24 }}>
        <TabPane tab="Templates" key="templates" icon={<FileTextOutlined />} />
        <TabPane tab="Executions" key="executions" icon={<ClockCircleOutlined />} />
        <TabPane tab="Schedules" key="schedules" icon={<ClockCircleOutlined />} />
      </Tabs>

      {/* Templates Tab */}
      {activeTab === 'templates' && (
        <Card title="Report Templates" style={{ padding: 16 }}>
          <Table
            columns={templateColumns}
            dataSource={templates}
            rowKey="id"
            size="middle"
            loading={templatesLoading}
            scroll={{ x: 1100 }}
          />
          <Divider style={{ margin: '24 0' }} />
          <Button type="primary" icon={<PlusOutlined />} onClick={() => { templateForm.resetFields(); setTemplateModalOpen(true); }}>Add Template</Button>
        </Card>
      )}

      {/* Executions Tab */}
      {activeTab === 'executions' && (
        <Card title="Report Executions" style={{ padding: 16 }}>
          <Table
            columns={executionColumns}
            dataSource={executions}
            rowKey="id"
            size="middle"
            loading={executionsLoading}
            scroll={{ x: 1000 }}
          />
        </Card>
      )}

      {/* Schedules Tab */}
      {activeTab === 'schedules' && (
        <Card title="Report Schedules" style={{ padding: 16 }}>
          <Table
            columns={scheduleColumns}
            dataSource={schedules}
            rowKey="id"
            size="middle"
            loading={schedulesLoading}
            scroll={{ x: 900 }}
          />
        </Card>
      )}

      {/* Add Template Modal */}
      <Modal
        title="Add Report Template"
        open={templateModalOpen}
        onCancel={() => setTemplateModalOpen(false)}
        width={800}
        footer={[
          <Button key="back" onClick={() => setTemplateModalOpen(false)}>Cancel</Button>,
          <Button key="submit" type="primary" loading={createTemplateMutation.isPending} onClick={handleTemplateSubmit}>Create Template</Button>,
        ]}
      >
        <Form form={templateForm} layout="vertical">
          <Form.Item name="name" label="Template Name" rules={[{ required: true }]}><Input placeholder="e.g. Monthly Sales Report" /></Form.Item>
          <Form.Item name="description" label="Description"><TextArea rows={3} /></Form.Item>
          <Form.Item name="category" label="Category"><Select defaultValue="custom"><Option value="sales">Sales</Option><Option value="procurement">Procurement</Option><Option value="inventory">Inventory</Option><Option value="finance">Finance</Option><Option value="supply-chain">Supply Chain</Option><Option value="quality">Quality</Option><Option value="hr">HR</Option><Option value="custom">Custom</Option></Select></Form.Item>
          <Form.Item name="chart_type" label="Chart Type"><Select defaultValue="table"><Option value="table">Table</Option><Option value="bar">Bar</Option><Option value="line">Line</Option><Option value="pie">Pie</Option><Option value="gauge">Gauge</Option><Option value="none">None</Option></Select></Form.Item>
          <Form.Item name="query_config" label="Query Config (JSON)"><TextArea rows={4} placeholder='{"entity": "products", "columns": [{"field": "name", "label": "Product Name"}], "filters": []}' /></Form.Item>
          <Form.Item name="chart_config" label="Chart Config (JSON)"><TextArea rows={3} placeholder='{}' /></Form.Item>
          <Form.Item name="export_formats" label="Export Formats" initialValue={['pdf', 'excel', 'csv']}><Select mode="tags" defaultValue={['pdf', 'excel', 'csv']}><Option value="pdf">PDF</Option><Option value="excel">Excel</Option><Option value="csv">CSV</Option></Select></Form.Item>
          <Form.Item name="status" label="Status"><Select defaultValue="active"><Option value="active">Active</Option><Option value="draft">Draft</Option><Option value="archived">Archived</Option></Select></Form.Item>
          <Form.Item name="is_public" label="Public"><Switch /></Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
