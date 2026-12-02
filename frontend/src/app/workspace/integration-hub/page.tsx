'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  LinkOutlined,
  PlusOutlined,
  SearchOutlined,
  FilterOutlined,
  EllipsisOutlined,
  EditOutlined,
  DeleteOutlined,
  PlayCircleOutlined,
  EyeOutlined,
  SettingOutlined,
  DownloadOutlined,
  ClockCircleOutlined,
  CheckCircleOutlined,
  CloseCircleOutlined,
  ExclamationCircleOutlined,
  SyncOutlined,
  CloudOutlined,
  DatabaseOutlined,
  ShopOutlined,
  UserGroupOutlined,
  TruckOutlined,
  CreditCardOutlined,
  ApiOutlined,
  CodeOutlined,
  ReloadOutlined,
  CopyOutlined,
  WarningOutlined,
  StopOutlined,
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
  Descriptions,
} from 'antd';
import { api } from '@/lib/api';
import { formatDistanceToNow } from 'date-fns';
import { PageHeader } from '@/components/ui/page-header';
import { DataTable } from '@/components/ui/data-table';
import { ConfirmationDialog } from '@/components/ui/confirmation-dialog';
import { LoadingIndicator } from '@/components/ui/loading-indicator';

const { Title, Text, Paragraph } = Typography;
const { Panel } = Collapse;

type TabType = 'connectors' | 'templates' | 'logs';

interface Connector {
  id: string;
  name: string;
  description?: string;
  type: string;
  category: string;
  status: string;
  config: any;
  auth: any;
  endpoints: any[];
  fieldMappings: any[];
  transformationRules: any[];
  syncConfig: any;
  rateLimiting: any;
  errorHandling: any;
  monitoring: any;
  webhooks: any[];
  testResults: any;
  created_by: string;
  creator?: { id: string; name: string; email: string };
  updated_by?: string;
  updater?: { id: string; name: string; email: string };
  tags: string[];
  sync_count: number;
  success_count: number;
  error_count: number;
  last_sync_at?: string;
  last_success_at?: string;
  last_error_at?: string;
  last_error?: any;
  metrics: any;
  permissions: any;
  created_at: string;
  updated_at: string;
}

interface SyncLog {
  id: string;
  connector_id: string;
  organization_id: string;
  status: string;
  trigger: string;
  direction: string;
  started_at: string;
  completed_at?: string;
  duration: number;
  records_processed: number;
  records_created: number;
  records_updated: number;
  records_deleted: number;
  records_skipped: number;
  records_failed: number;
  errors: any[];
  warnings: any[];
  metadata: any;
  created_at: string;
}

const statusColors: Record<string, string> = {
  draft: 'default',
  active: 'success',
  inactive: 'default',
  error: 'error',
  deprecated: 'default',
  testing: 'processing',
  running: 'processing',
  completed: 'success',
  failed: 'error',
  partial: 'warning',
  cancelled: 'default',
};

const statusLabels: Record<string, string> = {
  draft: 'Draft',
  active: 'Active',
  inactive: 'Inactive',
  error: 'Error',
  deprecated: 'Deprecated',
  testing: 'Testing',
  running: 'Running',
  completed: 'Completed',
  failed: 'Failed',
  partial: 'Partial',
  cancelled: 'Cancelled',
};

const categoryIcons: Record<string, React.ReactNode> = {
  erp: <DatabaseOutlined />,
  crm: <UserGroupOutlined />,
  wms: <ShopOutlined />,
  tms: <TruckOutlined />,
  ecommerce: <ShopOutlined />,
  marketplace: <ShopOutlined />,
  payment: <CreditCardOutlined />,
  shipping: <TruckOutlined />,
  custom: <ApiOutlined />,
};

export default function IntegrationHubPage() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<TabType>('connectors');
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<Connector[] | SyncLog[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [selectedItems, setSelectedItems] = useState<string[]>([]);
  const [sortBy, setSortBy] = useState<string>('updated_at');
  const [sortOrder, setSortOrder] = useState<'ASC' | 'DESC'>('DESC');

  // Modals
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [viewModalOpen, setViewModalOpen] = useState(false);
  const [testModalOpen, setTestModalOpen] = useState(false);
  const [syncModalOpen, setSyncModalOpen] = useState(false);
  const [templateModalOpen, setTemplateModalOpen] = useState(false);
  const [currentItem, setCurrentItem] = useState<Connector | SyncLog | null>(null);
  const [formValues, setFormValues] = useState<any>({});
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [itemToDelete, setItemToDelete] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<any>(null);
  const [syncResult, setSyncResult] = useState<any>(null);
  const [selectedTemplate, setSelectedTemplate] = useState<string | null>(null);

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
      if (categoryFilter !== 'all') params.category = categoryFilter;

      switch (activeTab) {
        case 'connectors':
          endpoint = '/private/integration-hub/connectors';
          break;
        case 'logs':
          endpoint = `/private/integration-hub/connectors/${currentItem?.id}/logs`; // Would need separate endpoint
          break;
      }

      if (activeTab === 'connectors') {
        const response = await api.get(endpoint, { params });
        setData(response.data.data);
        setTotal(response.data.total);
      } else if (activeTab === 'logs' && currentItem) {
        // Fetch sync logs for specific connector
        const response = await api.get(`/private/integration-hub/connectors/${currentItem.id}/logs`, { params });
        setData(response.data.data || []);
        setTotal(response.data.total || 0);
      }
    } catch (error) {
      console.error('Failed to fetch data:', error);
    } finally {
      setLoading(false);
    }
  }, [activeTab, page, pageSize, search, statusFilter, categoryFilter, sortBy, sortOrder, currentItem]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleCreate = async () => {
    try {
      const response = await api.post('/private/integration-hub/connectors', {
        name: formValues.name,
        description: formValues.description,
        type: formValues.type,
        config: formValues.config || {},
        auth: formValues.auth || { type: 'none', config: {} },
        fromTemplate: formValues.fromTemplate || false,
      });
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
      await api.put(`/private/integration-hub/connectors/${currentItem.id}`, formValues);
      setEditModalOpen(false);
      setCurrentItem(null);
      setFormValues({});
      fetchData();
    } catch (error) {
      console.error('Failed to update:', error);
    }
  };

  const handleTest = async () => {
    if (!currentItem) return;
    try {
      setTestResult(null);
      const result = await api.post(`/private/integration-hub/connectors/${currentItem.id}/test`);
      setTestResult(result.data);
    } catch (error) {
      console.error('Failed to test:', error);
    }
  };

  const handleSync = async () => {
    if (!currentItem) return;
    try {
      setSyncResult(null);
      const result = await api.post(`/private/integration-hub/connectors/${currentItem.id}/sync`, {
        direction: formValues.direction,
        fullSync: formValues.fullSync,
      });
      setSyncResult(result.data);
      fetchData();
    } catch (error) {
      console.error('Failed to sync:', error);
    }
  };

  const handleCreateFromTemplate = async () => {
    if (!selectedTemplate) return;
    try {
      const response = await api.post(`/private/integration-hub/connectors/from-template/${selectedTemplate}`, {
        name: formValues.name,
        description: formValues.description,
      });
      setTemplateModalOpen(false);
      setFormValues({});
      setSelectedTemplate(null);
      fetchData();
    } catch (error) {
      console.error('Failed to create from template:', error);
    }
  };

  const handleDelete = async () => {
    if (!itemToDelete) return;
    try {
      await api.delete(`/private/integration-hub/connectors/${itemToDelete}`);
      setConfirmDeleteOpen(false);
      setItemToDelete(null);
      fetchData();
    } catch (error) {
      console.error('Failed to delete:', error);
    }
  };

  const openCreateModal = () => {
    setFormValues({ name: '', description: '', type: '', config: {}, auth: { type: 'none', config: {} } });
    setCreateModalOpen(true);
  };

  const openEditModal = (item: Connector) => {
    setCurrentItem(item);
    setFormValues({
      name: item.name,
      description: item.description,
      config: item.config,
      auth: { type: item.auth?.type || 'none', config: {} }, // Masked
      endpoints: item.endpoints,
      fieldMappings: item.fieldMappings,
      transformationRules: item.transformationRules,
      syncConfig: item.syncConfig,
      rateLimiting: item.rateLimiting,
      errorHandling: item.errorHandling,
      monitoring: item.monitoring,
      webhooks: item.webhooks,
      tags: item.tags,
      permissions: item.permissions,
      status: item.status,
    });
    setEditModalOpen(true);
  };

  const openViewModal = (item: Connector | SyncLog) => {
    setCurrentItem(item);
    setViewModalOpen(true);
  };

  const openTestModal = (connector: Connector) => {
    setCurrentItem(connector);
    setTestResult(null);
    setTestModalOpen(true);
  };

  const openSyncModal = (connector: Connector) => {
    setCurrentItem(connector);
    setFormValues({ direction: connector.syncConfig?.direction || 'inbound', fullSync: false });
    setSyncResult(null);
    setSyncModalOpen(true);
  };

  const openTemplateModal = (type: string) => {
    setSelectedTemplate(type);
    setFormValues({ name: '', description: '' });
    setTemplateModalOpen(true);
  };

  const confirmDelete = (id: string) => {
    setItemToDelete(id);
    setConfirmDeleteOpen(true);
  };

  const getConnectorColumns = () => [
    { title: 'Name', dataIndex: 'name', key: 'name', width: 250, sorter: true, render: (name: string, record: Connector) => (
      <Space>
        {categoryIcons[record.category] || <ApiOutlined />}
        <span>{name}</span>
        {(record as any).is_certified && <Tag color="gold">Certified</Tag>}
      </Space>
    )},
    { title: 'Type', dataIndex: 'type', key: 'type', width: 180, render: (type: string) => <Tag>{type}</Tag> },
    { title: 'Category', dataIndex: 'category', key: 'category', width: 120, render: (category: string) => (
      <Tag color={getCategoryColor(category)}>{category.toUpperCase()}</Tag>
    )},
    { title: 'Status', dataIndex: 'status', key: 'status', width: 120, sorter: true, render: (status: string) => (
      <Tag color={statusColors[status] || 'default'}>{statusLabels[status] || status}</Tag>
    )},
    { title: 'Endpoints', dataIndex: 'endpoints', key: 'endpoints', width: 100, render: (endpoints: any[]) => endpoints?.filter((e: any) => e.isActive).length || 0 },
    { title: 'Last Sync', dataIndex: 'last_sync_at', key: 'last_sync_at', width: 150, sorter: true, render: (date: string) => date ? formatDistanceToNow(new Date(date), { addSuffix: true }) : 'Never' },
    { title: 'Sync Count', dataIndex: 'sync_count', key: 'sync_count', width: 100, sorter: true },
    { title: 'Success Rate', dataIndex: 'metrics', key: 'success_rate', width: 120, render: (metrics: any) => {
      if (!metrics || metrics.totalRequests === 0) return '—';
      const rate = ((metrics.successfulRequests || 0) / metrics.totalRequests * 100).toFixed(1);
      return <span style={{ color: rate === '100.0' ? '#52c41a' : rate > '90' ? '#faad14' : '#ff4d4f' }}>{rate}%</span>;
    }},
    { title: 'Avg Latency', dataIndex: 'metrics', key: 'avg_latency', width: 120, render: (metrics: any) => metrics?.avgLatency ? `${metrics.avgLatency.toFixed(0)}ms` : '—' },
    { title: 'Created By', dataIndex: 'creator', key: 'creator', width: 150, render: (creator: any) => creator?.name || 'Unknown' },
    { title: 'Actions', key: 'actions', width: 280, fixed: 'right', render: (_: any, record: Connector) => (
      <Space>
        <Button type="link" icon={<EyeOutlined />} onClick={() => openViewModal(record)}>View</Button>
        <Button type="link" icon={<EditOutlined />} onClick={() => openEditModal(record)}>Edit</Button>
        <Button type="link" icon={<PlayCircleOutlined />} onClick={() => openTestModal(record)}>Test</Button>
        <Button type="link" icon={<SyncOutlined />} onClick={() => openSyncModal(record)}>Sync</Button>
        <Button type="link" icon={<DeleteOutlined />} danger onClick={() => confirmDelete(record.id)}>Delete</Button>
      </Space>
    )},
  ];

  const getLogColumns = () => [
    { title: 'ID', dataIndex: 'id', key: 'id', width: 100 },
    { title: 'Status', dataIndex: 'status', key: 'status', width: 120, render: (status: string) => <Tag color={statusColors[status] || 'default'}>{statusLabels[status] || status}</Tag> },
    { title: 'Trigger', dataIndex: 'trigger', key: 'trigger', width: 120 },
    { title: 'Direction', dataIndex: 'direction', key: 'direction', width: 100 },
    { title: 'Started', dataIndex: 'started_at', key: 'started_at', width: 150, render: (date: string) => formatDistanceToNow(new Date(date), { addSuffix: true }) },
    { title: 'Duration', dataIndex: 'duration', key: 'duration', width: 100, render: (ms: number) => `${(ms / 1000).toFixed(1)}s` },
    { title: 'Processed', dataIndex: 'records_processed', key: 'records_processed', width: 100 },
    { title: 'Created', dataIndex: 'records_created', key: 'records_created', width: 100 },
    { title: 'Updated', dataIndex: 'records_updated', key: 'records_updated', width: 100 },
    { title: 'Failed', dataIndex: 'records_failed', key: 'records_failed', width: 100, render: (count: number) => count > 0 ? <Tag color="error">{count}</Tag> : '0' },
    { title: 'Errors', dataIndex: 'errors', key: 'errors', width: 200, render: (errors: any[]) => errors?.length > 0 ? (
      <Tooltip title={errors.map(e => e.message).join('\n')}>
        <Tag color="error">{errors.length} error(s)</Tag>
      </Tooltip>
    ) : '—' },
  ];

  const getCategoryColor = (category: string): string => {
    const colors: Record<string, string> = {
      erp: 'blue',
      crm: 'purple',
      wms: 'orange',
      tms: 'cyan',
      ecommerce: 'pink',
      marketplace: 'magenta',
      payment: 'green',
      shipping: 'gold',
      custom: 'geekblue',
    };
    return colors[category] || 'default';
  };

  const renderCreateForm = () => (
    <Form layout="vertical" initialValues={formValues} onValuesChange={setFormValues}>
      <Form.Item name="name" label="Connector Name" rules={[{ required: true, message: 'Please enter a name' }]}>
        <Input placeholder="Enter connector name" />
      </Form.Item>
      <Form.Item name="description" label="Description">
        <Input.TextArea placeholder="Enter description" rows={3} />
      </Form.Item>
      <Form.Item name="type" label="Connector Type" rules={[{ required: true }]}>
        <Select placeholder="Select connector type" style={{ width: '100%' }} showSearch optionFilterProp="children">
          {getConnectorTypeOptions().map(opt => <Select.Option key={opt.value} value={opt.value}>{opt.label}</Select.Option>)}
        </Select>
      </Form.Item>
    </Form>
  );

  const getConnectorTypeOptions = () => {
    const types = [
      // ERP
      { value: 'erp_sap', label: 'SAP ERP (OData)', category: 'ERP' },
      { value: 'erp_oracle', label: 'Oracle ERP Cloud', category: 'ERP' },
      { value: 'erp_microsoft_dynamics', label: 'Microsoft Dynamics 365', category: 'ERP' },
      { value: 'erp_netsuite', label: 'NetSuite', category: 'ERP' },
      { value: 'erp_infor', label: 'Infor CloudSuite', category: 'ERP' },
      { value: 'erp_epicor', label: 'Epicor Kinetic', category: 'ERP' },
      { value: 'erp_sage', label: 'Sage Intacct', category: 'ERP' },
      { value: 'erp_custom', label: 'Custom ERP', category: 'ERP' },
      // CRM
      { value: 'crm_salesforce', label: 'Salesforce', category: 'CRM' },
      { value: 'crm_hubspot', label: 'HubSpot', category: 'CRM' },
      { value: 'crm_microsoft_dynamics', label: 'Dynamics 365 Sales', category: 'CRM' },
      { value: 'crm_pipedrive', label: 'Pipedrive', category: 'CRM' },
      { value: 'crm_zoho', label: 'Zoho CRM', category: 'CRM' },
      { value: 'crm_freshworks', label: 'Freshworks CRM', category: 'CRM' },
      { value: 'crm_custom', label: 'Custom CRM', category: 'CRM' },
      // WMS
      { value: 'wms_manhattan', label: 'Manhattan Associates', category: 'WMS' },
      { value: 'wms_blue_yonder', label: 'Blue Yonder', category: 'WMS' },
      { value: 'wms_highjump', label: 'Körber (HighJump)', category: 'WMS' },
      { value: 'wms_deposco', label: 'Deposco', category: 'WMS' },
      { value: 'wms_custom', label: 'Custom WMS', category: 'WMS' },
      // TMS
      { value: 'tms_project44', label: 'project44', category: 'TMS' },
      { value: 'tms_fourkites', label: 'FourKites', category: 'TMS' },
      { value: 'tms_descartes', label: 'Descartes', category: 'TMS' },
      { value: 'tms_custom', label: 'Custom TMS', category: 'TMS' },
      // E-commerce
      { value: 'ecommerce_shopify', label: 'Shopify', category: 'E-commerce' },
      { value: 'ecommerce_magento', label: 'Magento/Adobe Commerce', category: 'E-commerce' },
      { value: 'ecommerce_woocommerce', label: 'WooCommerce', category: 'E-commerce' },
      { value: 'ecommerce_bigcommerce', label: 'BigCommerce', category: 'E-commerce' },
      { value: 'ecommerce_custom', label: 'Custom E-commerce', category: 'E-commerce' },
      // Marketplace
      { value: 'marketplace_amazon', label: 'Amazon SP-API', category: 'Marketplace' },
      { value: 'marketplace_ebay', label: 'eBay API', category: 'Marketplace' },
      { value: 'marketplace_walmart', label: 'Walmart Marketplace', category: 'Marketplace' },
      { value: 'marketplace_custom', label: 'Custom Marketplace', category: 'Marketplace' },
      // Payment
      { value: 'payment_stripe', label: 'Stripe', category: 'Payment' },
      { value: 'payment_paypal', label: 'PayPal', category: 'Payment' },
      { value: 'payment_adyen', label: 'Adyen', category: 'Payment' },
      { value: 'payment_razorpay', label: 'Razorpay', category: 'Payment' },
      { value: 'payment_custom', label: 'Custom Payment', category: 'Payment' },
      // Shipping
      { value: 'shipping_fedex', label: 'FedEx', category: 'Shipping' },
      { value: 'shipping_ups', label: 'UPS', category: 'Shipping' },
      { value: 'shipping_dhl', label: 'DHL', category: 'Shipping' },
      { value: 'shipping_usps', label: 'USPS', category: 'Shipping' },
      { value: 'shipping_custom', label: 'Custom Shipping', category: 'Shipping' },
      // Custom
      { value: 'custom_rest', label: 'Custom REST API', category: 'Custom' },
      { value: 'custom_graphql', label: 'Custom GraphQL', category: 'Custom' },
      { value: 'custom_soap', label: 'Custom SOAP', category: 'Custom' },
      { value: 'custom_edi', label: 'Custom EDI', category: 'Custom' },
      { value: 'custom_ftp', label: 'Custom FTP', category: 'Custom' },
      { value: 'custom_sftp', label: 'Custom SFTP', category: 'Custom' },
      { value: 'custom_kafka', label: 'Custom Kafka', category: 'Custom' },
      { value: 'custom_webhook', label: 'Custom Webhook', category: 'Custom' },
    ];
    return types;
  };

  const renderViewModal = () => {
    if (!currentItem) return null;
    if ('trigger' in currentItem) {
      // Sync log
      const log = currentItem as SyncLog;
      return (
        <Modal title="Sync Log Details" open={viewModalOpen} onCancel={() => setViewModalOpen(false)} width={800}>
          <div style={{ padding: 16 }}>
            <Descriptions column={2} bordered>
              <Descriptions.Item label="ID">{log.id}</Descriptions.Item>
              <Descriptions.Item label="Connector ID">{log.connector_id}</Descriptions.Item>
              <Descriptions.Item label="Status">
                <Tag color={statusColors[log.status] || 'default'}>{statusLabels[log.status] || log.status}</Tag>
              </Descriptions.Item>
              <Descriptions.Item label="Trigger">{log.trigger}</Descriptions.Item>
              <Descriptions.Item label="Direction">{log.direction}</Descriptions.Item>
              <Descriptions.Item label="Started">{formatDistanceToNow(new Date(log.started_at), { addSuffix: true })}</Descriptions.Item>
              <Descriptions.Item label="Completed">{log.completed_at ? formatDistanceToNow(new Date(log.completed_at), { addSuffix: true }) : '—'}</Descriptions.Item>
              <Descriptions.Item label="Duration">{(log.duration / 1000).toFixed(1)}s</Descriptions.Item>
              <Descriptions.Item label="Records Processed">{log.records_processed}</Descriptions.Item>
              <Descriptions.Item label="Created">{log.records_created}</Descriptions.Item>
              <Descriptions.Item label="Updated">{log.records_updated}</Descriptions.Item>
              <Descriptions.Item label="Deleted">{log.records_deleted}</Descriptions.Item>
              <Descriptions.Item label="Skipped">{log.records_skipped}</Descriptions.Item>
              <Descriptions.Item label="Failed">{log.records_failed}</Descriptions.Item>
            </Descriptions>
            {log.errors?.length > 0 && (
              <>
                <Divider />
                <Paragraph strong>Errors</Paragraph>
                <List
                  dataSource={log.errors}
                  renderItem={(error) => (
                    <List.Item>
                      <Tag color="error">{error.code}</Tag>
                      <Text>{error.message}</Text>
                      {error.context && <Text type="secondary">{JSON.stringify(error.context)}</Text>}
                    </List.Item>
                  )}
                />
              </>
            )}
            {log.warnings?.length > 0 && (
              <>
                <Divider />
                <Paragraph strong>Warnings</Paragraph>
                <List
                  dataSource={log.warnings}
                  renderItem={(warning) => (
                    <List.Item>
                      <Tag color="warning">{warning.code}</Tag>
                      <Text>{warning.message}</Text>
                    </List.Item>
                  )}
                />
              </>
            )}
          </div>
        </Modal>
      );
    }
    // Connector
    const connector = currentItem as Connector;
    return (
      <Modal title="Connector Details" open={viewModalOpen} onCancel={() => setViewModalOpen(false)} width={900}>
        <div style={{ padding: 16 }}>
          <Row gutter={16}>
            <Col span={12}>
              <Statistic title="ID" value={connector.id} />
            </Col>
            <Col span={12}>
              <Statistic title="Name" value={connector.name} />
            </Col>
            <Col span={12}>
              <Statistic title="Type" value={connector.type} />
            </Col>
            <Col span={12}>
              <Statistic title="Category" value={
                <Tag color={getCategoryColor(connector.category)}>{connector.category.toUpperCase()}</Tag>
              } />
            </Col>
            <Col span={12}>
              <Statistic title="Status" value={
                <Tag color={statusColors[connector.status] || 'default'}>{statusLabels[connector.status] || connector.status}</Tag>
              } />
            </Col>
            <Col span={12}>
              <Statistic title="Created" value={formatDistanceToNow(new Date(connector.created_at), { addSuffix: true })} />
            </Col>
            <Col span={12}>
              <Statistic title="Last Sync" value={connector.last_sync_at ? formatDistanceToNow(new Date(connector.last_sync_at), { addSuffix: true }) : 'Never'} />
            </Col>
            <Col span={12}>
              <Statistic title="Sync Count" value={connector.sync_count} />
            </Col>
            <Col span={12}>
              <Statistic title="Success Rate" value={
                connector.metrics?.totalRequests > 0
                  ? `${((connector.metrics.successfulRequests / connector.metrics.totalRequests) * 100).toFixed(1)}%`
                  : '—'
              } />
            </Col>
            <Col span={12}>
              <Statistic title="Avg Latency" value={connector.metrics?.avgLatency ? `${connector.metrics.avgLatency.toFixed(0)}ms` : '—'} />
            </Col>
            <Col span={12}>
              <Statistic title="Created By" value={connector.creator?.name || 'Unknown'} />
            </Col>
          </Row>
          <Divider />
          <Paragraph strong>Description</Paragraph>
          <Text>{connector.description || 'No description provided'}</Text>
          <Divider />
          <Paragraph strong>Configuration</Paragraph>
          <Descriptions column={2} bordered>
            <Descriptions.Item label="Base URL">{connector.config?.baseUrl}</Descriptions.Item>
            <Descriptions.Item label="Timeout">{connector.config?.timeout}ms</Descriptions.Item>
            <Descriptions.Item label="Retry Attempts">{connector.config?.retryAttempts}</Descriptions.Item>
            <Descriptions.Item label="Auth Type">{connector.auth?.type}</Descriptions.Item>
          </Descriptions>
          <Divider />
          <Paragraph strong>Endpoints ({connector.endpoints?.length || 0})</Paragraph>
          <Table
            dataSource={connector.endpoints?.filter((e: any) => e.isActive) || []}
            columns={[
              { title: 'Name', dataIndex: 'name', key: 'name' },
              { title: 'Path', dataIndex: 'path', key: 'path' },
              { title: 'Method', dataIndex: 'method', key: 'method' },
              { title: 'Tags', dataIndex: 'tags', key: 'tags', render: (tags: string[]) => tags?.join(', ') || '—' },
            ]}
            size="small"
            pagination={false}
          />
          <Divider />
          <Paragraph strong>Sync Config</Paragraph>
          <Descriptions column={2} bordered>
            <Descriptions.Item label="Direction">{connector.syncConfig?.direction}</Descriptions.Item>
            <Descriptions.Item label="Trigger">{connector.syncConfig?.trigger}</Descriptions.Item>
            <Descriptions.Item label="Batch Size">{connector.syncConfig?.batchSize}</Descriptions.Item>
            <Descriptions.Item label="Concurrency">{connector.syncConfig?.concurrency}</Descriptions.Item>
            <Descriptions.Item label="Schedule">{connector.syncConfig?.schedule ? `${connector.syncConfig.schedule.frequency} at ${connector.syncConfig.schedule.hour}:${connector.syncConfig.schedule.minute}` : 'Manual'}</Descriptions.Item>
          </Descriptions>
          <Divider />
          <Paragraph strong>Metrics</Paragraph>
          <Row gutter={16}>
            <Col span={6}><Statistic title="Total Requests" value={connector.metrics?.totalRequests || 0} /></Col>
            <Col span={6}><Statistic title="Successful" value={connector.metrics?.successfulRequests || 0} /></Col>
            <Col span={6}><Statistic title="Failed" value={connector.metrics?.failedRequests || 0} /></Col>
            <Col span={6}><Statistic title="Error Rate" value={connector.metrics?.errorRate ? `${connector.metrics.errorRate.toFixed(2)}%` : '0%'} /></Col>
            <Col span={6}><Statistic title="Availability" value={connector.metrics?.availability ? `${connector.metrics.availability.toFixed(2)}%` : '100%'} /></Col>
            <Col span={6}><Statistic title="Avg Latency" value={connector.metrics?.avgLatency ? `${connector.metrics.avgLatency.toFixed(0)}ms` : '—'} /></Col>
          </Row>
          {connector.testResults?.lastTestedAt && (
            <>
              <Divider />
              <Paragraph strong>Last Test Result</Paragraph>
              <Row gutter={16}>
                <Col span={6}><Statistic title="Status" value={
                  <Tag color={connector.testResults.status === 'success' ? 'success' : connector.testResults.status === 'failed' ? 'error' : 'warning'}>
                    {connector.testResults.status}
                  </Tag>
                } /></Col>
                <Col span={6}><Statistic title="Latency" value={`${connector.testResults.latency}ms`} /></Col>
                <Col span={6}><Statistic title="Tests Passed" value={`${connector.testResults.summary.passed}/${connector.testResults.summary.total}`} /></Col>
                <Col span={6}><Statistic title="Tested At" value={formatDistanceToNow(new Date(connector.testResults.lastTestedAt), { addSuffix: true })} /></Col>
              </Row>
            </>
          )}
        </div>
      </Modal>
    );
  };

  const renderTestModal = () => {
    if (!currentItem) return null;
    return (
      <Modal title="Test Connector" open={testModalOpen} onCancel={() => setTestModalOpen(false)} width={700}>
        <div style={{ padding: 16 }}>
          <Button type="primary" icon={<ReloadOutlined />} onClick={handleTest} loading={loading} block>
            Run Tests
          </Button>
          {testResult && (
            <div style={{ marginTop: 16 }}>
              <Divider />
              <Row gutter={16}>
                <Col span={6}><Statistic title="Overall" value={
                  <Tag color={testResult.status === 'success' ? 'success' : testResult.status === 'failed' ? 'error' : 'warning'}>
                    {testResult.status}
                  </Tag>
                } /></Col>
                <Col span={6}><Statistic title="Latency" value={`${testResult.latency}ms`} /></Col>
                <Col span={6}><Statistic title="Passed" value={`${testResult.summary.passed}/${testResult.summary.total}`} /></Col>
                <Col span={6}><Statistic title="Failed" value={testResult.summary.failed} /></Col>
              </Row>
              <Table
                dataSource={testResult.tests}
                columns={[
                  { title: 'Test', dataIndex: 'name', key: 'name' },
                  { title: 'Endpoint', dataIndex: 'endpoint', key: 'endpoint' },
                  { title: 'Status', dataIndex: 'status', key: 'status', render: (s: string) => <Tag color={s === 'passed' ? 'success' : s === 'failed' ? 'error' : 'default'}>{s}</Tag> },
                  { title: 'Latency', dataIndex: 'latency', key: 'latency', render: (ms: number) => `${ms}ms` },
                  { title: 'Error', dataIndex: 'error', key: 'error' },
                ]}
                size="small"
                pagination={false}
              />
            </div>
          )}
        </div>
      </Modal>
    );
  };

  const renderSyncModal = () => {
    if (!currentItem) return null;
    return (
      <Modal title="Trigger Sync" open={syncModalOpen} onCancel={() => setSyncModalOpen(false)} width={500}>
        <Form layout="vertical" initialValues={formValues} onValuesChange={setFormValues}>
          <Form.Item name="direction" label="Sync Direction">
            <Select placeholder="Select direction" style={{ width: '100%' }}>
              <Select.Option value="inbound">Inbound</Select.Option>
              <Select.Option value="outbound">Outbound</Select.Option>
              <Select.Option value="bidirectional">Bidirectional</Select.Option>
            </Select>
          </Form.Item>
          <Form.Item name="fullSync" label="Full Sync" valuePropName="checked">
            <Switch>Process all records (ignore incremental tracking)</Switch>
          </Form.Item>
        </Form>
        <div style={{ marginTop: 16, display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <Button onClick={() => setSyncModalOpen(false)}>Cancel</Button>
          <Button type="primary" onClick={handleSync} loading={loading}>Start Sync</Button>
        </div>
        {syncResult && (
          <Alert
            message="Sync Completed"
            description={`Status: ${syncResult.status} | Processed: ${syncResult.recordsProcessed} | Created: ${syncResult.recordsCreated} | Updated: ${syncResult.recordsUpdated} | Failed: ${syncResult.recordsFailed}`}
            type={syncResult.status === 'completed' ? 'success' : syncResult.status === 'partial' ? 'warning' : 'error'}
            showIcon
            style={{ marginTop: 16 }}
          />
        )}
      </Modal>
    );
  };

  const renderTemplateModal = () => {
    return (
      <Modal title="Create from Template" open={templateModalOpen} onCancel={() => { setTemplateModalOpen(false); setSelectedTemplate(null); }} footer={null} width={600}>
        <Form layout="vertical" initialValues={formValues} onValuesChange={setFormValues}>
          <Form.Item name="name" label="Connector Name" rules={[{ required: true }]}>
            <Input placeholder="Enter connector name" />
          </Form.Item>
          <Form.Item name="description" label="Description">
            <Input.TextArea placeholder="Enter description" rows={3} />
          </Form.Item>
        </Form>
        <div style={{ marginTop: 16, display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <Button onClick={() => { setTemplateModalOpen(false); setSelectedTemplate(null); }}>Cancel</Button>
          <Button type="primary" onClick={handleCreateFromTemplate} loading={loading}>Create</Button>
        </div>
      </Modal>
    );
  };

  return (
    <div style={{ padding: 24, background: '#f5f5f5', minHeight: '100vh' }}>
      <PageHeader
        title="Integration Hub"
        subtitle="Connect to ERP, CRM, WMS, E-commerce & more"
        extra={
          <Button type="primary" icon={<PlusOutlined />} onClick={openCreateModal}>
            New Connector
          </Button>
        }
      />

      <Tabs
        activeKey={activeTab}
        onChange={setActiveTab}
        items={[
          { key: 'connectors', label: <><LinkOutlined /> Connectors</>, children: 'Connectors' },
          { key: 'templates', label: <><CodeOutlined /> Templates</>, children: 'Templates' },
          { key: 'logs', label: <><ClockCircleOutlined /> Sync Logs</>, children: 'Sync Logs' },
        ]}
      />

      {activeTab === 'connectors' && (
        <Card style={{ marginTop: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, flexWrap: 'wrap', gap: 16 }}>
            <Space>
              <Input.Search
                placeholder="Search connectors..."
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
                <Select.Option value="draft">Draft</Select.Option>
                <Select.Option value="active">Active</Select.Option>
                <Select.Option value="inactive">Inactive</Select.Option>
                <Select.Option value="error">Error</Select.Option>
                <Select.Option value="testing">Testing</Select.Option>
              </Select>
              <Select
                value={categoryFilter}
                onChange={setCategoryFilter}
                style={{ width: 150 }}
                placeholder="All Categories"
              >
                <Select.Option value="all">All Categories</Select.Option>
                <Select.Option value="erp">ERP</Select.Option>
                <Select.Option value="crm">CRM</Select.Option>
                <Select.Option value="wms">WMS</Select.Option>
                <Select.Option value="tms">TMS</Select.Option>
                <Select.Option value="ecommerce">E-commerce</Select.Option>
                <Select.Option value="marketplace">Marketplace</Select.Option>
                <Select.Option value="payment">Payment</Select.Option>
                <Select.Option value="shipping">Shipping</Select.Option>
                <Select.Option value="custom">Custom</Select.Option>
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
            columns={getConnectorColumns()}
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
                  <p>No connectors configured</p>
                  <Button type="primary" icon={<PlusOutlined />} onClick={openCreateModal} style={{ marginTop: 16 }}>
                    Create your first connector
                  </Button>
                </div>
              }
            />
          )}
        </Card>
      )}

      {activeTab === 'templates' && (
        <Card style={{ marginTop: 16 }}>
          <div style={{ marginBottom: 16 }}>
            <Title level={4}>Available Connector Templates</Title>
            <Text type="secondary">Pre-configured templates for popular systems. Click "Use Template" to create a connector with sensible defaults.</Text>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(350px, 1fr))', gap: 16 }}>
            {getConnectorTypeOptions().map(template => (
              <Card key={template.value} hoverable style={{ height: '100%' }}>
                <Card.Meta
                  avatar={categoryIcons[template.category.split(' ')[0].toLowerCase()] || <ApiOutlined />}
                  title={template.label}
                  description={<Tag color={getCategoryColor(template.category.split(' ')[0].toLowerCase())}>{template.category}</Tag>}
                />
                <Button type="primary" block onClick={() => openTemplateModal(template.value)}>Use Template</Button>
              </Card>
            ))}
          </div>
        </Card>
      )}

      {activeTab === 'logs' && (
        <Card style={{ marginTop: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, flexWrap: 'wrap', gap: 16 }}>
            <Space>
              <Select
                value={statusFilter}
                onChange={setStatusFilter}
                style={{ width: 150 }}
                placeholder="All Status"
              >
                <Select.Option value="all">All Status</Select.Option>
                <Select.Option value="running">Running</Select.Option>
                <Select.Option value="completed">Completed</Select.Option>
                <Select.Option value="failed">Failed</Select.Option>
                <Select.Option value="partial">Partial</Select.Option>
                <Select.Option value="cancelled">Cancelled</Select.Option>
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
            columns={getLogColumns()}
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
              description="No sync logs found. Select a connector to view its sync history."
            />
          )}
        </Card>
      )}

      {/* Modals */}
      <Modal title="Create Connector" open={createModalOpen} onCancel={() => setCreateModalOpen(false)} footer={null} width={600}>
        {renderCreateForm()}
        <div style={{ marginTop: 16, display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <Button onClick={() => setCreateModalOpen(false)}>Cancel</Button>
          <Button type="primary" onClick={handleCreate} loading={loading}>Create</Button>
        </div>
      </Modal>

      <Modal title="Edit Connector" open={editModalOpen} onCancel={() => setEditModalOpen(false)} footer={null} width={800}>
        <Tabs defaultActiveKey="general" items={[
          { key: 'general', label: 'General', children: <Form layout="vertical" initialValues={formValues} onValuesChange={setFormValues}><Form.Item name="name" label="Name" rules={[{ required: true }]}><Input /></Form.Item><Form.Item name="description" label="Description"><Input.TextArea rows={3} /></Form.Item></Form> },
          { key: 'config', label: 'Configuration', children: <Text type="secondary">Configuration editor coming soon</Text> },
          { key: 'auth', label: 'Authentication', children: <Text type="secondary">Auth editor coming soon</Text> },
          { key: 'endpoints', label: 'Endpoints', children: <Text type="secondary">Endpoint editor coming soon</Text> },
          { key: 'mappings', label: 'Field Mappings', children: <Text type="secondary">Mapping editor coming soon</Text> },
          { key: 'sync', label: 'Sync Config', children: <Text type="secondary">Sync editor coming soon</Text> },
        ]} />
        <div style={{ marginTop: 16, display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <Button onClick={() => setEditModalOpen(false)}>Cancel</Button>
          <Button type="primary" onClick={handleEdit} loading={loading}>Save</Button>
        </div>
      </Modal>

      {renderViewModal()}
      {renderTestModal()}
      {renderSyncModal()}
      {renderTemplateModal()}

      <ConfirmationDialog
        open={confirmDeleteOpen}
        onConfirm={handleDelete}
        onCancel={() => { setConfirmDeleteOpen(false); setItemToDelete(null); }}
        title="Delete Connector"
        content="Are you sure you want to delete this connector? This action cannot be undone."
        okText="Delete"
        okDanger
      />
    </div>
  );
}