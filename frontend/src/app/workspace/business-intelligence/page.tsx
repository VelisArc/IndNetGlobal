'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
  DashboardOutlined,
  FileTextOutlined,
  DatabaseOutlined,
  PlusOutlined,
  SearchOutlined,
  FilterOutlined,
  EllipsisOutlined,
  EditOutlined,
  DeleteOutlined,
  CopyOutlined,
  PlayCircleOutlined,
  EyeOutlined,
  SettingOutlined,
  DownloadOutlined,
  ClockCircleOutlined,
  CheckCircleOutlined,
  CloseCircleOutlined,
  ExclamationCircleOutlined,
  PieChartOutlined,
  BarChartOutlined,
  LineChartOutlined,
  AreaChartOutlined,
  TableOutlined,
  OrderedListOutlined,
  ArrowDownOutlined,
  ArrowUpOutlined,
  ReloadOutlined,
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
  Upload,
  Progress,
  Drawer,
  List,
  Avatar,
  Statistic,
  Grid,
  Skeleton,
} from 'antd';
import { api } from '@/lib/api';
import { formatDistanceToNow } from 'date-fns';
import { PageHeader } from '@/components/ui/page-header';
import { DataTable } from '@/components/ui/data-table';
import { ConfirmationDialog } from '@/components/ui/confirmation-dialog';
import { LoadingIndicator } from '@/components/ui/loading-indicator';

const { Title, Text, Paragraph } = Typography;
const { Panel } = Collapse;
const { RangePicker } = DatePicker;

type TabType = 'dashboards' | 'reports' | 'datasets';

interface Dashboard {
  id: string;
  name: string;
  description?: string;
  layout: any;
  widgets: any[];
  globalFilters: any[];
  theme: any;
  is_active: boolean;
  is_public: boolean;
  is_system: boolean;
  created_by: string;
  creator?: { id: string; name: string; email: string };
  permissions: any;
  settings: any;
  view_count: number;
  last_viewed_at?: string;
  created_at: string;
  updated_at: string;
}

interface Report {
  id: string;
  name: string;
  description?: string;
  layout: any;
  sections: any[];
  parameters: any[];
  dataSources: any[];
  schedule: any;
  deliveries: any[];
  branding: any;
  status: string;
  schedule_enabled: boolean;
  next_run_at?: string;
  last_run_at?: string;
  last_run_result?: any;
  run_count: number;
  failure_count: number;
  created_by: string;
  creator?: { id: string; name: string; email: string };
  updated_by?: string;
  updater?: { id: string; name: string; email: string };
  permissions: any;
  settings: any;
  created_at: string;
  updated_at: string;
}

interface Dataset {
  id: string;
  name: string;
  description?: string;
  connector: any;
  schema: any;
  transformations: any[];
  partitioning: any;
  caching: any;
  incremental: any;
  quality: any;
  lineage: any;
  documentation: any;
  type: string;
  status: string;
  is_certified: boolean;
  certified_by?: string;
  certified_at?: string;
  created_by: string;
  creator?: { id: string; name: string; email: string };
  updated_by?: string;
  updater?: { id: string; name: string; email: string };
  permissions: any;
  tags: string[];
  row_count: number;
  size_bytes: number;
  last_refreshed_at?: string;
  next_refresh_at?: string;
  refresh_count: number;
  error_count: number;
  last_error?: any;
  metrics: any;
  created_at: string;
  updated_at: string;
}

const statusColors: Record<string, string> = {
  active: 'success',
  inactive: 'default',
  draft: 'default',
  running: 'processing',
  completed: 'success',
  failed: 'error',
  archived: 'default',
  scheduled: 'warning',
  error: 'error',
};

const statusLabels: Record<string, string> = {
  active: 'Active',
  inactive: 'Inactive',
  draft: 'Draft',
  running: 'Running',
  completed: 'Completed',
  failed: 'Failed',
  archived: 'Archived',
  scheduled: 'Scheduled',
  error: 'Error',
};

export default function BusinessIntelligencePage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [activeTab, setActiveTab] = useState<TabType>('dashboards');
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<Dashboard[] | Report[] | Dataset[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [selectedItems, setSelectedItems] = useState<string[]>([]);
  const [sortBy, setSortBy] = useState<string>('updated_at');
  const [sortOrder, setSortOrder] = useState<'ASC' | 'DESC'>('DESC');

  // Modals
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [viewModalOpen, setViewModalOpen] = useState(false);
  const [runReportModalOpen, setRunReportModalOpen] = useState(false);
  const [refreshDatasetModalOpen, setRefreshDatasetModalOpen] = useState(false);
  const [currentItem, setCurrentItem] = useState<Dashboard | Report | Dataset | null>(null);
  const [formValues, setFormValues] = useState<any>({});
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [itemToDelete, setItemToDelete] = useState<string | null>(null);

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

      switch (activeTab) {
        case 'dashboards':
          endpoint = '/private/bi/dashboards';
          params.includePublic = true;
          break;
        case 'reports':
          endpoint = '/private/bi/reports';
          break;
        case 'datasets':
          endpoint = '/private/bi/datasets';
          break;
      }

      const response = await api.get(endpoint, { params });
      setData(response.data.data);
      setTotal(response.data.total);
    } catch (error) {
      console.error('Failed to fetch data:', error);
    } finally {
      setLoading(false);
    }
  }, [activeTab, page, pageSize, search, statusFilter, sortBy, sortOrder]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleCreate = async () => {
    try {
      let endpoint = '';
      let payload: any = { name: formValues.name };

      switch (activeTab) {
        case 'dashboards':
          endpoint = '/private/bi/dashboards';
          payload = {
            name: formValues.name,
            description: formValues.description,
            isPublic: formValues.isPublic,
            layout: { type: 'grid', columns: 12, rowHeight: 50, gap: 10 },
            widgets: [],
            globalFilters: [],
            theme: { mode: 'auto', primaryColor: '#1890ff', backgroundColor: '#ffffff', fontFamily: 'Inter, system-ui, sans-serif', borderRadius: 4 },
            settings: { autoRefresh: 0, timezone: 'UTC', dateFormat: 'YYYY-MM-DD', numberFormat: 'en-US', cacheTTL: 300 },
          };
          break;
        case 'reports':
          endpoint = '/private/bi/reports';
          payload = {
            name: formValues.name,
            description: formValues.description,
            layout: { type: 'page', pageSize: 'A4', orientation: 'portrait', margins: { top: 20, right: 20, bottom: 20, left: 20 }, columns: 1, gap: 10 },
            sections: [],
            parameters: [],
            dataSources: [],
            schedule: { frequency: 'daily', timezone: 'UTC', startDate: new Date().toISOString(), hour: 0, minute: 0, retryOnFailure: true, retryCount: 3, retryInterval: 300, timeout: 3600 },
            deliveries: [],
            branding: { primaryColor: '#1890ff', secondaryColor: '#722ed1', fontFamily: 'Inter, system-ui, sans-serif', fontSize: 12 },
            settings: { pageSize: 'A4', orientation: 'portrait', margins: { top: 20, right: 20, bottom: 20, left: 20 } },
          };
          break;
        case 'datasets':
          endpoint = '/private/bi/datasets';
          payload = {
            name: formValues.name,
            description: formValues.description,
            connector: formValues.connector,
            type: formValues.type || 'physical',
            tags: formValues.tags || [],
          };
          break;
      }

      const response = await api.post(endpoint, payload);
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
      let endpoint = '';
      switch (activeTab) {
        case 'dashboards':
          endpoint = `/private/bi/dashboards/${currentItem.id}`;
          break;
        case 'reports':
          endpoint = `/private/bi/reports/${currentItem.id}`;
          break;
        case 'datasets':
          endpoint = `/private/bi/datasets/${currentItem.id}`;
          break;
      }
      await api.put(endpoint, formValues);
      setEditModalOpen(false);
      setCurrentItem(null);
      setFormValues({});
      fetchData();
    } catch (error) {
      console.error('Failed to update:', error);
    }
  };

  const handleRunReport = async () => {
    if (!currentItem) return;
    try {
      await api.post(`/private/bi/reports/${currentItem.id}/run`, {
        parameters: formValues.parameters || {},
        format: formValues.format || 'pdf',
      });
      setRunReportModalOpen(false);
      setFormValues({});
      fetchData();
    } catch (error) {
      console.error('Failed to run report:', error);
    }
  };

  const handleRefreshDataset = async () => {
    if (!currentItem) return;
    try {
      await api.post(`/private/bi/datasets/${currentItem.id}/refresh`, {
        full: formValues.full || false,
      });
      setRefreshDatasetModalOpen(false);
      setFormValues({});
      fetchData();
    } catch (error) {
      console.error('Failed to refresh dataset:', error);
    }
  };

  const handleDelete = async () => {
    if (!itemToDelete) return;
    try {
      let endpoint = '';
      switch (activeTab) {
        case 'dashboards':
          endpoint = `/private/bi/dashboards/${itemToDelete}`;
          break;
        case 'reports':
          endpoint = `/private/bi/reports/${itemToDelete}`;
          break;
        case 'datasets':
          endpoint = `/private/bi/datasets/${itemToDelete}`;
          break;
      }
      await api.delete(endpoint);
      setConfirmDeleteOpen(false);
      setItemToDelete(null);
      fetchData();
    } catch (error) {
      console.error('Failed to delete:', error);
    }
  };

  const handleClone = async (id: string) => {
    try {
      await api.post(`/private/bi/dashboards/${id}/clone`);
      fetchData();
    } catch (error) {
      console.error('Failed to clone:', error);
    }
  };

  const openCreateModal = () => {
    setFormValues({ name: '', description: '', isPublic: false, connector: { type: 'postgresql' }, type: 'physical', tags: [] });
    setCreateModalOpen(true);
  };

  const openEditModal = (item: Dashboard | Report | Dataset) => {
    setCurrentItem(item);
    setFormValues({
      name: item.name,
      description: item.description,
      ...(activeTab === 'dashboards' && { isPublic: (item as Dashboard).is_public }),
      ...(activeTab === 'datasets' && { connector: (item as Dataset).connector, type: (item as Dataset).type, tags: (item as Dataset).tags }),
    });
    setEditModalOpen(true);
  };

  const openViewModal = (item: Dashboard | Report | Dataset) => {
    setCurrentItem(item);
    setViewModalOpen(true);
  };

  const openRunReportModal = (report: Report) => {
    setCurrentItem(report);
    setFormValues({ parameters: {}, format: 'pdf' });
    setRunReportModalOpen(true);
  };

  const openRefreshDatasetModal = (dataset: Dataset) => {
    setCurrentItem(dataset);
    setFormValues({ full: false });
    setRefreshDatasetModalOpen(true);
  };

  const confirmDelete = (id: string) => {
    setItemToDelete(id);
    setConfirmDeleteOpen(true);
  };

  const getColumns = () => {
    switch (activeTab) {
      case 'dashboards':
        return [
          { title: 'Name', dataIndex: 'name', key: 'name', width: 250, sorter: true, render: (name: string, record: Dashboard) => (
            <Space>
              <DashboardOutlined style={{ color: record.is_active ? '#1890ff' : '#999' }} />
              <span>{name}</span>
              {record.is_system && <Tag color="gold">System</Tag>}
              {record.is_public && <Tag color="blue">Public</Tag>}
            </Space>
          )},
          { title: 'Description', dataIndex: 'description', key: 'description', ellipsis: true, width: 200 },
          { title: 'Widgets', dataIndex: 'widgets', key: 'widgets', width: 80, render: (widgets: any[]) => widgets?.length || 0 },
          { title: 'Views', dataIndex: 'view_count', key: 'view_count', width: 80, sorter: true },
          { title: 'Status', dataIndex: 'is_active', key: 'is_active', width: 100, render: (active: boolean) => (
            <Tag color={active ? 'success' : 'default'}>{active ? 'Active' : 'Inactive'}</Tag>
          )},
          { title: 'Last Viewed', dataIndex: 'last_viewed_at', key: 'last_viewed_at', width: 150, sorter: true, render: (date: string) => date ? formatDistanceToNow(new Date(date), { addSuffix: true }) : 'Never' },
          { title: 'Created By', dataIndex: 'creator', key: 'creator', width: 150, render: (creator: any) => creator?.name || 'Unknown' },
          { title: 'Created', dataIndex: 'created_at', key: 'created_at', width: 150, sorter: true, render: (date: string) => formatDistanceToNow(new Date(date), { addSuffix: true }) },
          { title: 'Actions', key: 'actions', width: 200, fixed: 'right', render: (_: any, record: Dashboard) => (
            <Space>
              <Button type="link" icon={<EyeOutlined />} onClick={() => openViewModal(record)}>View</Button>
              <Button type="link" icon={<EditOutlined />} onClick={() => openEditModal(record)}>Edit</Button>
              <Button type="link" icon={<CopyOutlined />} onClick={() => handleClone(record.id)}>Clone</Button>
              <Button type="link" icon={<DeleteOutlined />} danger onClick={() => confirmDelete(record.id)}>Delete</Button>
            </Space>
          )},
        ];

      case 'reports':
        return [
          { title: 'Name', dataIndex: 'name', key: 'name', width: 250, sorter: true, render: (name: string, record: Report) => (
            <Space>
              <FileTextOutlined style={{ color: '#722ed1' }} />
              <span>{name}</span>
              {(record as any).is_certified && <Tag color="gold">Certified</Tag>}
            </Space>
          )},
          { title: 'Description', dataIndex: 'description', key: 'description', ellipsis: true, width: 200 },
          { title: 'Status', dataIndex: 'status', key: 'status', width: 120, sorter: true, render: (status: string) => (
            <Tag color={statusColors[status] || 'default'}>{statusLabels[status] || status}</Tag>
          )},
          { title: 'Schedule', dataIndex: 'schedule_enabled', key: 'schedule_enabled', width: 100, render: (enabled: boolean) => (
            <Tag color={enabled ? 'success' : 'default'}>{enabled ? 'Enabled' : 'Disabled'}</Tag>
          )},
          { title: 'Next Run', dataIndex: 'next_run_at', key: 'next_run_at', width: 150, sorter: true, render: (date: string) => date ? formatDistanceToNow(new Date(date), { addSuffix: true }) : '—' },
          { title: 'Last Run', dataIndex: 'last_run_at', key: 'last_run_at', width: 150, sorter: true, render: (date: string) => date ? formatDistanceToNow(new Date(date), { addSuffix: true }) : 'Never' },
          { title: 'Runs', dataIndex: 'run_count', key: 'run_count', width: 80, sorter: true },
          { title: 'Created By', dataIndex: 'creator', key: 'creator', width: 150, render: (creator: any) => creator?.name || 'Unknown' },
          { title: 'Actions', key: 'actions', width: 250, fixed: 'right', render: (_: any, record: Report) => (
            <Space>
              <Button type="link" icon={<EyeOutlined />} onClick={() => openViewModal(record)}>View</Button>
              <Button type="link" icon={<EditOutlined />} onClick={() => openEditModal(record)}>Edit</Button>
              <Button type="link" icon={<PlayCircleOutlined />} onClick={() => openRunReportModal(record)}>Run</Button>
              <Button type="link" icon={<DownloadOutlined />} onClick={() => router.push(`/workspace/business-intelligence/reports/${record.id}/download`)}>Download</Button>
              <Button type="link" icon={<DeleteOutlined />} danger onClick={() => confirmDelete(record.id)}>Delete</Button>
            </Space>
          )},
        ];

      case 'datasets':
        return [
          { title: 'Name', dataIndex: 'name', key: 'name', width: 250, sorter: true, render: (name: string, record: Dataset) => (
            <Space>
              <DatabaseOutlined style={{ color: '#13c2c2' }} />
              <span>{name}</span>
              {(record as any).is_certified && <Tag color="gold">Certified</Tag>}
            </Space>
          )},
          { title: 'Connector', dataIndex: 'connector', key: 'connector', width: 150, render: (connector: any) => connector?.type || '—' },
          { title: 'Type', dataIndex: 'type', key: 'type', width: 100, render: (type: string) => <Tag>{type}</Tag> },
          { title: 'Status', dataIndex: 'status', key: 'status', width: 120, sorter: true, render: (status: string) => (
            <Tag color={statusColors[status] || 'default'}>{statusLabels[status] || status}</Tag>
          )},
          { title: 'Rows', dataIndex: 'row_count', key: 'row_count', width: 100, sorter: true, render: (count: number) => count.toLocaleString() },
          { title: 'Size', dataIndex: 'size_bytes', key: 'size_bytes', width: 100, sorter: true, render: (bytes: number) => {
            if (bytes < 1024) return `${bytes} B`;
            if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
            if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
            return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
          }},
          { title: 'Last Refresh', dataIndex: 'last_refreshed_at', key: 'last_refreshed_at', width: 150, sorter: true, render: (date: string) => date ? formatDistanceToNow(new Date(date), { addSuffix: true }) : 'Never' },
          { title: 'Refresh Count', dataIndex: 'refresh_count', key: 'refresh_count', width: 100, sorter: true },
          { title: 'Errors', dataIndex: 'error_count', key: 'error_count', width: 80, sorter: true, render: (count: number) => count > 0 ? <Tag color="error">{count}</Tag> : '0' },
          { title: 'Actions', key: 'actions', width: 200, fixed: 'right', render: (_: any, record: Dataset) => (
            <Space>
              <Button type="link" icon={<EyeOutlined />} onClick={() => openViewModal(record)}>View</Button>
              <Button type="link" icon={<EditOutlined />} onClick={() => openEditModal(record)}>Edit</Button>
              <Button type="link" icon={<ReloadOutlined />} onClick={() => openRefreshDatasetModal(record)}>Refresh</Button>
              <Button type="link" icon={<DeleteOutlined />} danger onClick={() => confirmDelete(record.id)}>Delete</Button>
            </Space>
          )},
        ];
    }
  };

  const renderCreateForm = () => {
    switch (activeTab) {
      case 'dashboards':
        return (
          <Form layout="vertical" initialValues={formValues} onValuesChange={setFormValues}>
            <Form.Item name="name" label="Dashboard Name" rules={[{ required: true, message: 'Please enter a name' }]}>
              <Input placeholder="Enter dashboard name" />
            </Form.Item>
            <Form.Item name="description" label="Description">
              <Input.TextArea placeholder="Enter description" rows={3} />
            </Form.Item>
            <Form.Item name="isPublic" label="Public Dashboard" valuePropName="checked">
              <Switch />
            </Form.Item>
          </Form>
        );
      case 'reports':
        return (
          <Form layout="vertical" initialValues={formValues} onValuesChange={setFormValues}>
            <Form.Item name="name" label="Report Name" rules={[{ required: true, message: 'Please enter a name' }]}>
              <Input placeholder="Enter report name" />
            </Form.Item>
            <Form.Item name="description" label="Description">
              <Input.TextArea placeholder="Enter description" rows={3} />
            </Form.Item>
          </Form>
        );
      case 'datasets':
        return (
          <Form layout="vertical" initialValues={formValues} onValuesChange={setFormValues}>
            <Form.Item name="name" label="Dataset Name" rules={[{ required: true, message: 'Please enter a name' }]}>
              <Input placeholder="Enter dataset name" />
            </Form.Item>
            <Form.Item name="description" label="Description">
              <Input.TextArea placeholder="Enter description" rows={3} />
            </Form.Item>
            <Form.Item name="connector.type" label="Connector Type" rules={[{ required: true }]}>
              <Select placeholder="Select connector" style={{ width: '100%' }}>
                <Select.Option value="postgresql">PostgreSQL</Select.Option>
                <Select.Option value="mysql">MySQL</Select.Option>
                <Select.Option value="sqlserver">SQL Server</Select.Option>
                <Select.Option value="snowflake">Snowflake</Select.Option>
                <Select.Option value="bigquery">BigQuery</Select.Option>
                <Select.Option value="rest_api">REST API</Select.Option>
              </Select>
            </Form.Item>
            <Form.Item name="type" label="Dataset Type">
              <Select placeholder="Select type" style={{ width: '100%' }}>
                <Select.Option value="physical">Physical</Select.Option>
                <Select.Option value="virtual">Virtual</Select.Option>
                <Select.Option value="cached">Cached</Select.Option>
              </Select>
            </Form.Item>
          </Form>
        );
    }
  };

  const renderViewModal = () => {
    if (!currentItem) return null;
    return (
      <Modal title={`${activeTab === 'dashboards' ? 'Dashboard' : activeTab === 'reports' ? 'Report' : 'Dataset'} Details`} open={viewModalOpen} onCancel={() => setViewModalOpen(false)} width={800}>
        <div style={{ padding: 16 }}>
          <Row gutter={16}>
            <Col span={12}>
              <Statistic title="ID" value={currentItem.id} />
            </Col>
            <Col span={12}>
              <Statistic title="Name" value={currentItem.name} />
            </Col>
            <Col span={12}>
              <Statistic title="Status" value={
                <Tag color={statusColors[(currentItem as any).status || (currentItem as any).is_active ? 'active' : 'inactive']}>
                  {(currentItem as any).status || ((currentItem as any).is_active ? 'Active' : 'Inactive')}
                </Tag>
              } />
            </Col>
            <Col span={12}>
              <Statistic title="Created" value={formatDistanceToNow(new Date(currentItem.created_at), { addSuffix: true })} />
            </Col>
            <Col span={12}>
              <Statistic title="Updated" value={formatDistanceToNow(new Date(currentItem.updated_at), { addSuffix: true })} />
            </Col>
            <Col span={12}>
              <Statistic title="Created By" value={currentItem.creator?.name || 'Unknown'} />
            </Col>
          </Row>
          <Divider />
          <Paragraph strong>Description</Paragraph>
          <Text>{currentItem.description || 'No description provided'}</Text>
          {activeTab === 'dashboards' && (
            <>
              <Divider />
              <Paragraph strong>Widgets</Paragraph>
              <Text>{(currentItem as Dashboard).widgets?.length || 0} widgets</Text>
              <Paragraph strong>Theme</Paragraph>
              <Text>Primary: {(currentItem as Dashboard).theme?.primaryColor} | Mode: {(currentItem as Dashboard).theme?.mode}</Text>
            </>
          )}
          {activeTab === 'reports' && (
            <>
              <Divider />
              <Paragraph strong>Sections</Paragraph>
              <Text>{(currentItem as Report).sections?.length || 0} sections</Text>
              <Paragraph strong>Data Sources</Paragraph>
              <Text>{(currentItem as Report).dataSources?.length || 0} data sources</Text>
              <Paragraph strong>Schedule</Paragraph>
              <Text>Enabled: {(currentItem as Report).schedule_enabled ? 'Yes' : 'No'} | Frequency: {(currentItem as Report).schedule?.frequency}</Text>
            </>
          )}
          {activeTab === 'datasets' && (
            <>
              <Divider />
              <Paragraph strong>Connector</Paragraph>
              <Text>Type: {(currentItem as Dataset).connector?.type}</Text>
              <Paragraph strong>Schema</Paragraph>
              <Text>{(currentItem as Dataset).schema?.fields?.length || 0} fields</Text>
              <Paragraph strong>Metrics</Paragraph>
              <Text>Queries: {(currentItem as Dataset).metrics?.queryCount || 0} | Avg Time: {(currentItem as Dataset).metrics?.avgQueryTime || 0}ms | Quality: {(currentItem as Dataset).metrics?.dataQualityScore || 0}%</Text>
            </>
          )}
        </div>
      </Modal>
    );
  };

  const renderRunReportModal = () => {
    if (!currentItem) return null;
    const report = currentItem as Report;
    return (
      <Modal title="Run Report" open={runReportModalOpen} onCancel={() => setRunReportModalOpen(false)} width={600}>
        <Form layout="vertical" initialValues={formValues} onValuesChange={setFormValues}>
          {report.parameters?.map((param: any) => (
            <Form.Item key={param.id} name={['parameters', param.id]} label={param.label} rules={param.required ? [{ required: true }] : []}>
              {param.type === 'select' || param.type === 'multiselect' ? (
                <Select mode={param.type === 'multiselect' ? 'multiple' : undefined} placeholder={`Select ${param.label}`} style={{ width: '100%' }}>
                  {param.options?.map((opt: any) => <Select.Option key={opt.value} value={opt.value}>{opt.label}</Select.Option>)}
                </Select>
              ) : param.type === 'date' || param.type === 'datetime' ? (
                <DatePicker style={{ width: '100%' }} />
              ) : param.type === 'daterange' ? (
                <RangePicker style={{ width: '100%' }} />
              ) : (
                <Input placeholder={`Enter ${param.label}`} />
              )}
            </Form.Item>
          ))}
          <Form.Item name="format" label="Export Format">
            <Select placeholder="Select format" style={{ width: '100%' }}>
              <Select.Option value="pdf">PDF</Select.Option>
              <Select.Option value="xlsx">Excel</Select.Option>
              <Select.Option value="csv">CSV</Select.Option>
              <Select.Option value="json">JSON</Select.Option>
            </Select>
          </Form.Item>
        </Form>
        <div style={{ marginTop: 16, display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <Button onClick={() => setRunReportModalOpen(false)}>Cancel</Button>
          <Button type="primary" onClick={handleRunReport} loading={loading}>Run Report</Button>
        </div>
      </Modal>
    );
  };

  const renderRefreshDatasetModal = () => {
    return (
      <Modal title="Refresh Dataset" open={refreshDatasetModalOpen} onCancel={() => setRefreshDatasetModalOpen(false)} width={500}>
        <Form layout="vertical" initialValues={formValues} onValuesChange={setFormValues}>
          <Form.Item name="full" label="Full Refresh" valuePropName="checked">
            <Switch>Replace all data (slower but ensures consistency)</Switch>
          </Form.Item>
        </Form>
        <div style={{ marginTop: 16, display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <Button onClick={() => setRefreshDatasetModalOpen(false)}>Cancel</Button>
          <Button type="primary" onClick={handleRefreshDataset} loading={loading}>Refresh</Button>
        </div>
      </Modal>
    );
  };

  return (
    <div style={{ padding: 24, background: '#f5f5f5', minHeight: '100vh' }}>
      <PageHeader
        title="Business Intelligence"
        subtitle="Dashboards, Reports & Datasets"
        extra={
          <Button type="primary" icon={<PlusOutlined />} onClick={openCreateModal}>
            {activeTab === 'dashboards' ? 'New Dashboard' : activeTab === 'reports' ? 'New Report' : 'New Dataset'}
          </Button>
        }
      />

      <Tabs
        activeKey={activeTab}
        onChange={setActiveTab}
        items={[
          { key: 'dashboards', label: <><DashboardOutlined /> Dashboards</>, children: 'Dashboards' },
          { key: 'reports', label: <><FileTextOutlined /> Reports</>, children: 'Reports' },
          { key: 'datasets', label: <><DatabaseOutlined /> Datasets</>, children: 'Datasets' },
        ]}
      />

      <Card style={{ marginTop: 16 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, flexWrap: 'wrap', gap: 16 }}>
          <Space>
            <Input.Search
              placeholder="Search..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onSearch={() => { setPage(1); fetchData(); }}
              enterButton
              style={{ width: 300 }}
            />
            <Select
              value={statusFilter}
              onChange={setStatusFilter}
              style={{ width: 150 }}
              placeholder="All Status"
            >
              <Select.Option value="all">All Status</Select.Option>
              {activeTab === 'dashboards' && (
                <>
                  <Select.Option value="active">Active</Select.Option>
                  <Select.Option value="inactive">Inactive</Select.Option>
                </>
              )}
              {activeTab === 'reports' && (
                <>
                  <Select.Option value="draft">Draft</Select.Option>
                  <Select.Option value="active">Active</Select.Option>
                  <Select.Option value="scheduled">Scheduled</Select.Option>
                  <Select.Option value="running">Running</Select.Option>
                  <Select.Option value="completed">Completed</Select.Option>
                  <Select.Option value="failed">Failed</Select.Option>
                  <Select.Option value="archived">Archived</Select.Option>
                </>
              )}
              {activeTab === 'datasets' && (
                <>
                  <Select.Option value="draft">Draft</Select.Option>
                  <Select.Option value="active">Active</Select.Option>
                  <Select.Option value="deprecated">Deprecated</Select.Option>
                  <Select.Option value="archived">Archived</Select.Option>
                  <Select.Option value="error">Error</Select.Option>
                </>
              )}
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
                <p>No {activeTab === 'dashboards' ? 'dashboards' : activeTab === 'reports' ? 'reports' : 'datasets'} found</p>
                <Button type="primary" icon={<PlusOutlined />} onClick={openCreateModal} style={{ marginTop: 16 }}>
                  Create your first {activeTab === 'dashboards' ? 'dashboard' : activeTab === 'reports' ? 'report' : 'dataset'}
                </Button>
              </div>
            }
          />
        )}
      </Card>

      {/* Modals */}
      <Modal title={`Create ${activeTab === 'dashboards' ? 'Dashboard' : activeTab === 'reports' ? 'Report' : 'Dataset'}`} open={createModalOpen} onCancel={() => setCreateModalOpen(false)} footer={null} width={600}>
        {renderCreateForm()}
        <div style={{ marginTop: 16, display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <Button onClick={() => setCreateModalOpen(false)}>Cancel</Button>
          <Button type="primary" onClick={handleCreate} loading={loading}>Create</Button>
        </div>
      </Modal>

      <Modal title={`Edit ${activeTab === 'dashboards' ? 'Dashboard' : activeTab === 'reports' ? 'Report' : 'Dataset'}`} open={editModalOpen} onCancel={() => setEditModalOpen(false)} footer={null} width={600}>
        {renderCreateForm()}
        <div style={{ marginTop: 16, display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <Button onClick={() => setEditModalOpen(false)}>Cancel</Button>
          <Button type="primary" onClick={handleEdit} loading={loading}>Save</Button>
        </div>
      </Modal>

      {renderViewModal()}
      {renderRunReportModal()}
      {renderRefreshDatasetModal()}

      <ConfirmationDialog
        open={confirmDeleteOpen}
        onConfirm={handleDelete}
        onCancel={() => { setConfirmDeleteOpen(false); setItemToDelete(null); }}
        title="Delete Item"
        content="Are you sure you want to delete this item? This action cannot be undone."
        okText="Delete"
        okDanger
      />
    </div>
  );
}