'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { useRouter } from 'next/navigation';
import {
  PlusOutlined,
  FileTextOutlined,
  UploadOutlined,
  SearchOutlined,
  FilterOutlined,
  EllipsisOutlined,
  EditOutlined,
  DeleteOutlined,
  EyeOutlined,
  DownloadOutlined,
  ReloadOutlined,
  SyncOutlined,
  ClockCircleOutlined,
  CheckCircleOutlined,
  CloseCircleOutlined,
  ExclamationCircleOutlined,
  FileOutlined,
  PictureOutlined,
  TableOutlined,
  RobotOutlined,
  SettingOutlined,
  BatchFillingOutlined,
  HistoryOutlined,
  TemplateOutlined,
  WorkflowOutlined,
  CloudUploadOutlined,
  DashboardOutlined,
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
  Steps,
  Timeline,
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

type TabType = 'documents' | 'templates' | 'workflows' | 'batches';

interface Document {
  id: string;
  filename: string;
  original_filename: string;
  type: string;
  category: string;
  status: string;
  source: string;
  mime_type: string;
  file_size: number;
  file_path: string;
  storage_url: string;
  external_id: string;
  source_metadata: any;
  processing_config: any;
  ocr_result: any;
  extraction_result: any;
  validation_result: any;
  classified_data: any;
  annotations: any[];
  metadata: any;
  permissions: any;
  created_by: string;
  creator?: { id: string; name: string; email: string };
  updated_by?: string;
  updater?: { id: string; name: string; email: string };
  tags: string[];
  page_count: number;
  processing_time_ms: number;
  retry_count: number;
  processed_at?: string;
  error?: any;
  metrics: any;
  created_at: string;
  updated_at: string;
}

const statusColors: Record<string, string> = {
  pending: 'default',
  queued: 'processing',
  processing: 'processing',
  ocr_complete: 'processing',
  extraction_complete: 'processing',
  validation_complete: 'processing',
  completed: 'success',
  failed: 'error',
  manual_review: 'warning',
  rejected: 'error',
};

const statusLabels: Record<string, string> = {
  pending: 'Pending',
  queued: 'Queued',
  processing: 'Processing',
  ocr_complete: 'OCR Complete',
  extraction_complete: 'Extraction Done',
  validation_complete: 'Validated',
  completed: 'Completed',
  failed: 'Failed',
  manual_review: 'Manual Review',
  rejected: 'Rejected',
};

const categoryColors: Record<string, string> = {
  procurement: 'blue',
  logistics: 'orange',
  finance: 'green',
  legal: 'purple',
  quality: 'cyan',
  compliance: 'magenta',
  hr: 'pink',
  custom: 'geekblue',
};

const categoryIcons: Record<string, React.ReactNode> = {
  procurement: <ShoppingCartOutlined />,
  logistics: <TruckOutlined />,
  finance: <DollarCircleOutlined />,
  legal: <SafetyOutlined />,
  quality: <CheckCircleOutlined />,
  compliance: <FileProtectOutlined />,
  hr: <UserOutlined />,
  custom: <FileOutlined />,
};

import {
  ShoppingCartOutlined,
  TruckOutlined,
  DollarCircleOutlined,
  SafetyOutlined,
  FileProtectOutlined,
  UserOutlined,
} from '@ant-design/icons';

export default function DocumentIntelligencePage() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<TabType>('documents');
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<Document[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [dateRange, setDateRange] = useState<[Date?, Date?]>([]);
  const [selectedItems, setSelectedItems] = useState<string[]>([]);
  const [sortBy, setSortBy] = useState<string>('created_at');
  const [sortOrder, setSortOrder] = useState<'ASC' | 'DESC'>('DESC');

  // Modals
  const [viewModalOpen, setViewModalOpen] = useState(false);
  const [reprocessModalOpen, setReprocessModalOpen] = useState(false);
  const [templateModalOpen, setTemplateModalOpen] = useState(false);
  const [workflowModalOpen, setWorkflowModalOpen] = useState(false);
  const [batchModalOpen, setBatchModalOpen] = useState(false);
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [currentItem, setCurrentItem] = useState<Document | null>(null);
  const [formValues, setFormValues] = useState<any>({});
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [itemToDelete, setItemToDelete] = useState<string | null>(null);
  const [reprocessResult, setReprocessResult] = useState<any>(null);
  const [processingSteps, setProcessingSteps] = useState<any[]>([]);

  // Upload
  const [uploadFiles, setUploadFiles] = useState<File[]>([]);
  const [uploadProgress, setUploadProgress] = useState<Record<string, number>>({});
  const [isUploading, setIsUploading] = useState(false);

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
      if (typeFilter !== 'all') params.type = typeFilter;
      if (categoryFilter !== 'all') params.category = categoryFilter;
      if (dateRange[0]) params.dateFrom = dateRange[0].toISOString();
      if (dateRange[1]) params.dateTo = dateRange[1].toISOString();

      switch (activeTab) {
        case 'documents':
          endpoint = '/private/document-intelligence/documents';
          break;
        case 'templates':
          endpoint = '/private/document-intelligence/templates';
          break;
        case 'workflows':
          endpoint = '/private/document-intelligence/workflows';
          break;
        case 'batches':
          endpoint = '/private/document-intelligence/batches';
          break;
      }

      if (activeTab === 'documents') {
        const response = await api.get(endpoint, { params });
        setData(response.data.data);
        setTotal(response.data.total);
      }
    } catch (error) {
      console.error('Failed to fetch data:', error);
    } finally {
      setLoading(false);
    }
  }, [activeTab, page, pageSize, search, statusFilter, typeFilter, categoryFilter, dateRange, sortBy, sortOrder]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleUpload = async () => {
    if (uploadFiles.length === 0) return;
    setIsUploading(true);
    try {
      const formData = new FormData();
      uploadFiles.forEach(file => formData.append('files', file));
      formData.append('type', formValues.type || '');
      formData.append('category', formValues.category || '');
      formData.append('source', formValues.source || 'upload');

      await api.post('/private/document-intelligence/documents/upload/batch', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
        onUploadProgress: (progressEvent) => {
          const percent = Math.round((progressEvent.loaded * 100) / (progressEvent.total || 1));
          setUploadProgress(prev => ({ ...prev, total: percent }));
        },
      });

      setUploadModalOpen(false);
      setUploadFiles([]);
      setUploadProgress({});
      fetchData();
    } catch (error) {
      console.error('Upload failed:', error);
    } finally {
      setIsUploading(false);
    }
  };

  const handleReprocess = async () => {
    if (!currentItem) return;
    try {
      setReprocessResult(null);
      const result = await api.post(`/private/document-intelligence/documents/${currentItem.id}/reprocess`, {
        force: formValues.force,
        config: formValues.config,
      });
      setReprocessResult(result.data);
      fetchData();
    } catch (error) {
      console.error('Reprocess failed:', error);
    }
  };

  const handleDelete = async () => {
    if (!itemToDelete) return;
    try {
      await api.delete(`/private/document-intelligence/documents/${itemToDelete}`);
      setConfirmDeleteOpen(false);
      setItemToDelete(null);
      fetchData();
    } catch (error) {
      console.error('Failed to delete:', error);
    }
  };

  const openViewModal = (item: Document) => {
    setCurrentItem(item);
    setViewModalOpen(true);
  };

  const openReprocessModal = (doc: Document) => {
    setCurrentItem(doc);
    setFormValues({ force: false, config: {} });
    setReprocessResult(null);
    setReprocessModalOpen(true);
  };

  const openUploadModal = () => {
    setUploadModalOpen(true);
  };

  const openTemplateModal = () => {
    setTemplateModalOpen(true);
  };

  const openWorkflowModal = () => {
    setWorkflowModalOpen(true);
  };

  const openBatchModal = () => {
    setBatchModalOpen(true);
  };

  const confirmDelete = (id: string) => {
    setItemToDelete(id);
    setConfirmDeleteOpen(true);
  };

  const onFileChange = (info: any) => {
    const files = info.fileList.map((f: any) => f.originFileObj).filter(Boolean);
    setUploadFiles(files);
  };

  const getColumns = () => [
    { title: 'Filename', dataIndex: 'original_filename', key: 'original_filename', width: 250, sorter: true, render: (name: string, record: Document) => (
      <Space>
        {getFileIcon(record.mime_type)}
        <span>{name}</span>
        {record.tags?.length > 0 && <Tag color="blue">{record.tags.length} tags</Tag>}
      </Space>
    )},
    { title: 'Type', dataIndex: 'type', key: 'type', width: 180, render: (type: string) => <Tag>{type}</Tag> },
    { title: 'Category', dataIndex: 'category', key: 'category', width: 120, render: (category: string) => (
      <Tag color={categoryColors[category] || 'default'}>{category}</Tag>
    )},
    { title: 'Status', dataIndex: 'status', key: 'status', width: 150, sorter: true, render: (status: string) => (
      <Tag color={statusColors[status] || 'default'}>{statusLabels[status] || status}</Tag>
    )},
    { title: 'Source', dataIndex: 'source', key: 'source', width: 120, render: (source: string) => <Tag>{source}</Tag> },
    { title: 'Size', dataIndex: 'file_size', key: 'file_size', width: 100, sorter: true, render: (bytes: number) => formatFileSize(bytes) },
    { title: 'Pages', dataIndex: 'page_count', key: 'page_count', width: 80, sorter: true },
    { title: 'Processed', dataIndex: 'processed_at', key: 'processed_at', width: 150, sorter: true, render: (date: string) => date ? formatDistanceToNow(new Date(date), { addSuffix: true }) : '—' },
    { title: 'Processing Time', dataIndex: 'processing_time_ms', key: 'processing_time_ms', width: 130, sorter: true, render: (ms: number) => ms ? `${(ms / 1000).toFixed(1)}s` : '—' },
    { title: 'OCR Confidence', dataIndex: 'metrics', key: 'ocr_confidence', width: 130, render: (metrics: any) => metrics?.ocrConfidence ? `${(metrics.ocrConfidence * 100).toFixed(1)}%` : '—' },
    { title: 'Extraction Conf.', dataIndex: 'metrics', key: 'extraction_confidence', width: 130, render: (metrics: any) => metrics?.extractionConfidence ? `${(metrics.extractionConfidence * 100).toFixed(1)}%` : '—' },
    { title: 'Actions', key: 'actions', width: 250, fixed: 'right', render: (_: any, record: Document) => (
      <Space>
        <Button type="link" icon={<EyeOutlined />} onClick={() => openViewModal(record)}>View</Button>
        <Button type="link" icon={<DownloadOutlined />} onClick={() => downloadDocument(record.id)}>Download</Button>
        <Button type="link" icon={<SyncOutlined />} onClick={() => openReprocessModal(record)}>Reprocess</Button>
        <Button type="link" icon={<DeleteOutlined />} danger onClick={() => confirmDelete(record.id)}>Delete</Button>
      </Space>
    )},
  ];

  const getFileIcon = (mimeType: string) => {
    if (mimeType === 'application/pdf') return <FileTextOutlined style={{ color: '#ff4d4f' }} />;
    if (mimeType?.startsWith('image/')) return <PictureOutlined style={{ color: '#1890ff' }} />;
    if (mimeType?.includes('spreadsheet') || mimeType?.includes('excel')) return <TableOutlined style={{ color: '#52c41a' }} />;
    if (mimeType?.includes('word')) return <FileTextOutlined style={{ color: '#2f54eb' }} />;
    return <FileOutlined />;
  };

  const formatFileSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
    return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
  };

  const downloadDocument = async (id: string) => {
    try {
      const result = await api.get(`/private/document-intelligence/documents/${id}/download`, { responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([result.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', '');
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch (error) {
      console.error('Download failed:', error);
    }
  };

  const renderViewModal = () => {
    if (!currentItem) return null;
    const doc = currentItem;
    return (
      <Modal title="Document Details" open={viewModalOpen} onCancel={() => setViewModalOpen(false)} width={1000}>
        <div style={{ padding: 16 }}>
          <Row gutter={16}>
            <Col span={12}><Statistic title="ID" value={doc.id} /></Col>
            <Col span={12}><Statistic title="Filename" value={doc.original_filename} /></Col>
            <Col span={12}><Statistic title="Type" value={<Tag>{doc.type}</Tag>} /></Col>
            <Col span={12}><Statistic title="Category" value={<Tag color={categoryColors[doc.category] || 'default'}>{doc.category}</Tag>} /></Col>
            <Col span={12}><Statistic title="Status" value={<Tag color={statusColors[doc.status] || 'default'}>{statusLabels[doc.status] || doc.status}</Tag>} /></Col>
            <Col span={12}><Statistic title="Source" value={doc.source} /></Col>
            <Col span={12}><Statistic title="Size" value={formatFileSize(doc.file_size)} /></Col>
            <Col span={12}><Statistic title="Pages" value={doc.page_count} /></Col>
            <Col span={12}><Statistic title="Processing Time" value={doc.processing_time_ms ? `${(doc.processing_time_ms / 1000).toFixed(1)}s` : '—'} /></Col>
            <Col span={12}><Statistic title="Created" value={formatDistanceToNow(new Date(doc.created_at), { addSuffix: true })} /></Col>
            <Col span={12}><Statistic title="Processed" value={doc.processed_at ? formatDistanceToNow(new Date(doc.processed_at), { addSuffix: true }) : '—'} /></Col>
            <Col span={12}><Statistic title="Created By" value={doc.creator?.name || 'Unknown'} /></Col>
          </Row>
          <Divider />
          <Row gutter={16}>
            <Col span={12}>
              <Statistic title="OCR Confidence" value={doc.metrics?.ocrConfidence ? `${(doc.metrics.ocrConfidence * 100).toFixed(1)}%` : '—'} />
            </Col>
            <Col span={12}>
              <Statistic title="Extraction Confidence" value={doc.metrics?.extractionConfidence ? `${(doc.metrics.extractionConfidence * 100).toFixed(1)}%` : '—'} />
            </Col>
            <Col span={12}>
              <Statistic title="Validation Score" value={doc.metrics?.validationScore ? `${(doc.metrics.validationScore * 100).toFixed(1)}%` : '—'} />
            </Col>
            <Col span={12}>
              <Statistic title="Classification Conf." value={doc.metrics?.classificationConfidence ? `${(doc.metrics.classificationConfidence * 100).toFixed(1)}%` : '—'} />
            </Col>
          </Row>
          {doc.error && (
            <>
              <Divider />
              <Alert
                message="Processing Error"
                description={doc.error.message}
                type="error"
                showIcon
              />
            </>
          )}
          <Divider />
          <Paragraph strong>Extracted Fields</Paragraph>
          {doc.extraction_result?.fields?.length > 0 ? (
            <Table
              dataSource={doc.extraction_result.fields}
              columns={[
                { title: 'Field', dataIndex: 'name', key: 'name' },
                { title: 'Label', dataIndex: 'label', key: 'label' },
                { title: 'Value', dataIndex: 'value', key: 'value' },
                { title: 'Confidence', dataIndex: 'confidence', key: 'confidence', render: (c: number) => `${(c * 100).toFixed(1)}%` },
                { title: 'Validation', dataIndex: 'validationStatus', key: 'validationStatus', render: (s: string) => <Tag color={s === 'passed' ? 'success' : s === 'failed' ? 'error' : s === 'warning' ? 'warning' : 'default'}>{s}</Tag> },
              ]}
              size="small"
              pagination={{ pageSize: 10 }}
            />
          ) : (
            <Text type="secondary">No extracted fields</Text>
          )}
          {doc.extraction_result?.tables?.length > 0 && (
            <>
              <Divider />
              <Paragraph strong>Extracted Tables</Paragraph>
              {doc.extraction_result.tables.map((table: any, idx: number) => (
                <div key={idx}>
                  <Text strong>{table.label} ({table.rows?.length || 0} rows)</Text>
                  {table.rows?.length > 0 && (
                    <Table
                      dataSource={table.rows.slice(0, 10)}
                      columns={table.columns.map((col: any) => ({ title: col.label, dataIndex: col.name, key: col.name }))}
                      size="small"
                      pagination={false}
                    />
                  )}
                </div>
              ))}
            </>
          )}
          {doc.classified_data?.entities?.length > 0 && (
            <>
              <Divider />
              <Paragraph strong>Extracted Entities</Paragraph>
              <List
                dataSource={doc.classified_data.entities}
                renderItem={(entity) => (
                  <List.Item>
                    <Tag color="blue">{entity.type}</Tag>
                    <Text>{entity.value}</Text>
                    <Text type="secondary">Confidence: {(entity.confidence * 100).toFixed(1)}%</Text>
                  </List.Item>
                )}
              />
            </>
          )}
        </div>
      </Modal>
    );
  };

  const renderReprocessModal = () => {
    if (!currentItem) return null;
    return (
      <Modal title="Reprocess Document" open={reprocessModalOpen} onCancel={() => setReprocessModalOpen(false)} footer={null} width={500}>
        <Form layout="vertical" initialValues={formValues} onValuesChange={setFormValues}>
          <Form.Item name="force" label="Force Reprocess" valuePropName="checked">
            <Switch>Ignore cache and reprocess from scratch</Switch>
          </Form.Item>
          <Form.Item name="config" label="Custom Config">
            <Input.TextArea placeholder="JSON config override" rows={4} />
          </Form.Item>
        </Form>
        <div style={{ marginTop: 16, display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <Button onClick={() => setReprocessModalOpen(false)}>Cancel</Button>
          <Button type="primary" onClick={handleReprocess} loading={loading}>Reprocess</Button>
        </div>
        {reprocessResult && (
          <Alert
            message="Reprocessing Started"
            description="Document has been queued for reprocessing"
            type="success"
            showIcon
            style={{ marginTop: 16 }}
          />
        )}
      </Modal>
    );
  };

  const renderUploadModal = () => (
    <Modal title="Upload Documents" open={uploadModalOpen} onCancel={() => { setUploadModalOpen(false); setUploadFiles([]); }} footer={null} width={600}>
      <div style={{ padding: 16 }}>
        <Upload.Dragger
          onChange={onFileChange}
          fileList={uploadFiles.map((f, i) => ({ uid: i, name: f.name, status: 'done', originFileObj: f }))}
          accept=".pdf,.png,.jpg,.jpeg,.tiff,.bmp,.doc,.docx,.xls,.xlsx,.txt,.xml"
          maxCount={50}
          showUploadList={true}
        >
          <CloudUploadOutlined />
          <p className="ant-upload-drag-icon">Click or drag files here</p>
          <p className="ant-upload-text">Support PDF, Images, Word, Excel, Text, XML (max 50MB each)</p>
        </Upload.Dragger>
        <Form layout="vertical" style={{ marginTop: 16 }}>
          <Form.Item name="type" label="Document Type">
            <Select placeholder="Auto-detect" style={{ width: '100%' }}>
              {getDocumentTypeOptions().map(opt => <Select.Option key={opt.value} value={opt.value}>{opt.label}</Select.Option>)}
            </Select>
          </Form.Item>
          <Form.Item name="category" label="Category">
            <Select placeholder="Auto-detect" style={{ width: '100%' }}>
              {getCategoryOptions().map(opt => <Select.Option key={opt.value} value={opt.value}>{opt.label}</Select.Option>)}
            </Select>
          </Form.Item>
          <Form.Item name="source" label="Source">
            <Select defaultValue="upload" style={{ width: '100%' }}>
              <Select.Option value="upload">Manual Upload</Select.Option>
              <Select.Option value="email">Email</Select.Option>
              <Select.Option value="api">API</Select.Option>
              <Select.Option value="webhook">Webhook</Select.Option>
            </Select>
          </Form.Item>
        </Form>
        <div style={{ marginTop: 16, display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <Button onClick={() => { setUploadModalOpen(false); setUploadFiles([]); }}>Cancel</Button>
          <Button type="primary" onClick={handleUpload} loading={isUploading} disabled={uploadFiles.length === 0}>
            {isUploading ? 'Uploading...' : `Upload ${uploadFiles.length} file(s)`}
          </Button>
        </div>
      </div>
    </Modal>
  );

  const getDocumentTypeOptions = () => [
    { value: 'invoice', label: 'Invoice' },
    { value: 'purchase_order', label: 'Purchase Order' },
    { value: 'delivery_note', label: 'Delivery Note' },
    { value: 'packing_list', label: 'Packing List' },
    { value: 'bill_of_lading', label: 'Bill of Lading' },
    { value: 'customs_declaration', label: 'Customs Declaration' },
    { value: 'contract', label: 'Contract' },
    { value: 'quote', label: 'Quote' },
    { value: 'rfq', label: 'RFQ' },
    { value: 'receipt', label: 'Receipt' },
    { value: 'expense_report', label: 'Expense Report' },
    { value: 'custom', label: 'Custom' },
  ];

  const getCategoryOptions = () => [
    { value: 'procurement', label: 'Procurement' },
    { value: 'logistics', label: 'Logistics' },
    { value: 'finance', label: 'Finance' },
    { value: 'legal', label: 'Legal' },
    { value: 'quality', label: 'Quality' },
    { value: 'compliance', label: 'Compliance' },
    { value: 'hr', label: 'HR' },
    { value: 'custom', label: 'Custom' },
  ];

  return (
    <div style={{ padding: 24, background: '#f5f5f5', minHeight: '100vh' }}>
      <PageHeader
        title="Document Intelligence"
        subtitle="OCR, Data Extraction & Document Processing"
        extra={
          <Space>
            <Button type="primary" icon={<UploadOutlined />} onClick={openUploadModal}>
              Upload Documents
            </Button>
            <Button icon={<BatchFillingOutlined />} onClick={openBatchModal}>
              Batch Upload
            </Button>
          </Space>
        }
      />

      <Tabs
        activeKey={activeTab}
        onChange={setActiveTab}
        items={[
          { key: 'documents', label: <><FileTextOutlined /> Documents</>, children: 'Documents' },
          { key: 'templates', label: <><TemplateOutlined /> Templates</>, children: 'Templates' },
          { key: 'workflows', label: <><WorkflowOutlined /> Workflows</>, children: 'Workflows' },
          { key: 'batches', label: <><BatchFillingOutlined /> Batches</>, children: 'Batches' },
        ]}
      />

      {activeTab === 'documents' && (
        <Card style={{ marginTop: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, flexWrap: 'wrap', gap: 16 }}>
            <Space>
              <Input.Search
                placeholder="Search documents..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onSearch={() => { setPage(1); fetchData(); }}
                enterButton
                style={{ width: 300 }}
              />
              <Select value={statusFilter} onChange={setStatusFilter} style={{ width: 150 }} placeholder="All Status">
                <Select.Option value="all">All Status</Select.Option>
                <Select.Option value="pending">Pending</Select.Option>
                <Select.Option value="queued">Queued</Select.Option>
                <Select.Option value="processing">Processing</Select.Option>
                <Select.Option value="completed">Completed</Select.Option>
                <Select.Option value="failed">Failed</Select.Option>
                <Select.Option value="manual_review">Manual Review</Select.Option>
              </Select>
              <Select value={typeFilter} onChange={setTypeFilter} style={{ width: 180 }} placeholder="All Types">
                <Select.Option value="all">All Types</Select.Option>
                {getDocumentTypeOptions().map(opt => <Select.Option key={opt.value} value={opt.value}>{opt.label}</Select.Option>)}
              </Select>
              <Select value={categoryFilter} onChange={setCategoryFilter} style={{ width: 150 }} placeholder="All Categories">
                <Select.Option value="all">All Categories</Select.Option>
                {getCategoryOptions().map(opt => <Select.Option key={opt.value} value={opt.value}>{opt.label}</Select.Option>)}
              </Select>
              <RangePicker
                value={dateRange}
                onChange={setDateRange}
                style={{ width: 300 }}
                placeholder={['Start Date', 'End Date']}
                ranges={{
                  Today: [new Date(), new Date()],
                  'This Week': [new Date(new Date().setDate(new Date().getDate() - 6)), new Date()],
                  'This Month': [new Date(new Date().setDate(1)), new Date()],
                }}
              />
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
                  <p>No documents found</p>
                  <Button type="primary" icon={<UploadOutlined />} onClick={openUploadModal} style={{ marginTop: 16 }}>
                    Upload your first document
                  </Button>
                </div>
              }
            />
          )}
        </Card>
      )}

      {activeTab === 'templates' && (
        <Card style={{ marginTop: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16 }}>
            <Title level={4}>Processing Templates</Title>
            <Button type="primary" icon={<PlusOutlined />} onClick={openTemplateModal}>Create Template</Button>
          </div>
          <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Template management coming soon" />
        </Card>
      )}

      {activeTab === 'workflows' && (
        <Card style={{ marginTop: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16 }}>
            <Title level={4}>Document Workflows</Title>
            <Button type="primary" icon={<PlusOutlined />} onClick={openWorkflowModal}>Create Workflow</Button>
          </div>
          <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Workflow management coming soon" />
        </Card>
      )}

      {activeTab === 'batches' && (
        <Card style={{ marginTop: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16 }}>
            <Title level={4}>Batch Processing</Title>
            <Button type="primary" icon={<PlusOutlined />} onClick={openBatchModal}>Create Batch</Button>
          </div>
          <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Batch management coming soon" />
        </Card>
      )}

      {renderViewModal()}
      {renderReprocessModal()}
      {renderUploadModal()}

      <ConfirmationDialog
        open={confirmDeleteOpen}
        onConfirm={handleDelete}
        onCancel={() => { setConfirmDeleteOpen(false); setItemToDelete(null); }}
        title="Delete Document"
        content="Are you sure you want to delete this document? This action cannot be undone."
        okText="Delete"
        okDanger
      />
    </div>
  );
}