'use client';

import { useState } from 'react';
import {
  Layout, Card, Table, Button, Tag, Input, Select, Tabs, Modal, Form, Space,
  Typography, Row, Col, Statistic, InputNumber, Alert, Rate,
} from 'antd';
import {
  PlusOutlined, EditOutlined, SendOutlined, CloudUploadOutlined,
  CheckOutlined, StopOutlined, DeleteOutlined, ThunderboltOutlined,
} from '@ant-design/icons';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/lib/api-client';
import { format } from 'date-fns';

const { Title, Text } = Typography;
const { Content } = Layout;
const { Option } = Select;

/* ------------------------------------------------------------------ types */

interface Product {
  id: string;
  productCode: string;
  name: string;
  description: string | null;
  domain: string;
  format: string;
  status: 'draft' | 'published' | 'deprecated';
  sensitivity: string;
  ownerTeam: string | null;
  steward: string | null;
  priceModel: string;
  pricePerUse: number;
  qualityScore: number;
  averageRating: number;
  usageCount: number;
  subscriptionCount: number;
  createdAt: string;
}

interface CatalogItem {
  id: string;
  productCode: string;
  name: string;
  description: string | null;
  domain: string;
  format: string;
  sensitivity: string;
  qualityScore: number;
  averageRating: number;
  usageCount: number;
  subscriptionCount: number;
  priceModel: string;
}

interface Subscription {
  id: string;
  productId: string;
  subscriberTeam: string;
  subscriberUser: string | null;
  purpose: string | null;
  status: 'requested' | 'active' | 'suspended' | 'revoked' | 'expired';
  accessLevel: string;
  expiresAt: string | null;
  createdAt: string;
}

interface QualityMetric {
  id: string;
  metricType: string;
  measuredValue: number;
  targetValue: number;
  status: 'pass' | 'warn' | 'fail';
  measuredAt: string | null;
}

interface Review {
  id: string;
  reviewer: string;
  rating: number;
  comment: string | null;
  createdAt: string;
}

interface Summary {
  totalProducts: number;
  byStatus: Record<string, number>;
  byDomain: Record<string, number>;
  averageQualityScore: number;
  activeSubscriptions: number;
  pendingSubscriptions: number;
  totalUsage: number;
  failingMetrics: number;
  warningMetrics: number;
}

const DOMAINS = ['sales', 'finance', 'supply_chain', 'hr', 'customer', 'operations', 'risk', 'product'];
const FORMATS = ['table', 'api', 'dashboard', 'model', 'event_stream', 'document'];
const SENSITIVITIES = ['public', 'internal', 'confidential', 'restricted'];
const PRICE_MODELS = ['free', 'internal', 'usage_based', 'subscription'];
const METRIC_TYPES = ['completeness', 'accuracy', 'freshness', 'consistency', 'validity', 'uniqueness', 'lineage_coverage'];
const ACCESS_LEVELS = ['read', 'aggregate', 'raw'];

const statusColor: Record<string, string> = { draft: 'default', published: 'success', deprecated: 'error' };
const subStatusColor: Record<string, string> = {
  requested: 'gold', active: 'success', suspended: 'orange', revoked: 'error', expired: 'default',
};
const metricStatusColor: Record<string, string> = { pass: 'success', warn: 'gold', fail: 'error' };
const sensitivityColor: Record<string, string> = {
  public: 'green', internal: 'blue', confidential: 'orange', restricted: 'error',
};

/* ------------------------------------------------------------- component */

export default function DataProductMarketplacePage() {
  const [activeTab, setActiveTab] = useState('products');
  const [showProductModal, setShowProductModal] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [showSubscribeModal, setShowSubscribeModal] = useState(false);
  const [showMetricModal, setShowMetricModal] = useState(false);
  const [showReviewModal, setShowReviewModal] = useState(false);
  const [selectedProductId, setSelectedProductId] = useState<string>('');
  const queryClient = useQueryClient();

  /* -------------------------------- summary */
  const { data: summary, isLoading: summaryLoading } = useQuery<Summary>({
    queryKey: ['dpm-summary'],
    queryFn: async () => (await apiClient.get('/private/data-product-marketplace/summary')).data,
  });

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ['dpm-products'] });
    queryClient.invalidateQueries({ queryKey: ['dpm-summary'] });
    queryClient.invalidateQueries({ queryKey: ['dpm-catalog'] });
    queryClient.invalidateQueries({ queryKey: ['dpm-subs'] });
    queryClient.invalidateQueries({ queryKey: ['dpm-metrics'] });
    queryClient.invalidateQueries({ queryKey: ['dpm-reviews'] });
  };

  /* -------------------------------- products */
  const [pFilters, setPFilters] = useState({ search: '', status: '', domain: '', page: 1, limit: 20 });
  const { data: productsData, isLoading: productsLoading } = useQuery<{ items: Product[]; total: number }>({
    queryKey: ['dpm-products', pFilters],
    queryFn: async () => {
      const p = new URLSearchParams();
      if (pFilters.search) p.append('search', pFilters.search);
      if (pFilters.status) p.append('status', pFilters.status);
      if (pFilters.domain) p.append('domain', pFilters.domain);
      p.append('page', String(pFilters.page));
      p.append('limit', String(pFilters.limit));
      return (await apiClient.get(`/private/data-product-marketplace/products?${p}`)).data;
    },
  });

  const createProduct = useMutation({
    mutationFn: (body: any) => apiClient.post('/private/data-product-marketplace/products', body),
    onSuccess: () => { setShowProductModal(false); invalidateAll(); },
  });

  const updateProduct = useMutation({
    mutationFn: ({ id, body }: { id: string; body: any }) =>
      apiClient.patch(`/private/data-product-marketplace/products/${id}`, body),
    onSuccess: () => { setEditingProduct(null); invalidateAll(); },
  });

  const productAction = useMutation({
    mutationFn: ({ id, action }: { id: string; action: string }) =>
      apiClient.post(`/private/data-product-marketplace/products/${id}/${action}`),
    onSuccess: invalidateAll,
  });

  const deleteProduct = useMutation({
    mutationFn: (id: string) => apiClient.delete(`/private/data-product-marketplace/products/${id}`),
    onSuccess: invalidateAll,
  });

  const recordUsage = useMutation({
    mutationFn: (id: string) =>
      apiClient.post(`/private/data-product-marketplace/products/${id}/usage`, { count: 1 }),
    onSuccess: invalidateAll,
  });

  /* -------------------------------- catalog */
  const { data: catalogData, isLoading: catalogLoading } = useQuery<{ items: CatalogItem[] }>({
    queryKey: ['dpm-catalog'],
    queryFn: async () => (await apiClient.get('/private/data-product-marketplace/catalog')).data,
  });

  /* -------------------------------- subscriptions */
  const { data: subsData, isLoading: subsLoading } = useQuery<{ items: Subscription[] }>({
    queryKey: ['dpm-subs'],
    queryFn: async () => (await apiClient.get('/private/data-product-marketplace/subscriptions')).data,
  });

  const updateSubscription = useMutation({
    mutationFn: ({ id, body }: { id: string; body: any }) =>
      apiClient.patch(`/private/data-product-marketplace/subscriptions/${id}`, body),
    onSuccess: invalidateAll,
  });

  const expireSubscriptions = useMutation({
    mutationFn: () => apiClient.post('/private/data-product-marketplace/subscriptions/expire'),
    onSuccess: invalidateAll,
  });

  const requestSubscription = useMutation({
    mutationFn: ({ id, body }: { id: string; body: any }) =>
      apiClient.post(`/private/data-product-marketplace/products/${id}/subscriptions`, body),
    onSuccess: () => { setShowSubscribeModal(false); invalidateAll(); },
  });

  /* -------------------------------- quality */
  const { data: metricsData, isLoading: metricsLoading } = useQuery<{ items: QualityMetric[] }>({
    queryKey: ['dpm-metrics', selectedProductId],
    enabled: !!selectedProductId,
    queryFn: async () => (await apiClient.get(`/private/data-product-marketplace/products/${selectedProductId}/quality-metrics`)).data,
  });

  const { data: scoreData } = useQuery<Record<string, any>>({
    queryKey: ['dpm-quality-score', selectedProductId],
    enabled: !!selectedProductId,
    queryFn: async () => (await apiClient.get(`/private/data-product-marketplace/products/${selectedProductId}/quality-score`)).data,
  });

  const recordMetric = useMutation({
    mutationFn: (body: any) =>
      apiClient.post(`/private/data-product-marketplace/products/${selectedProductId}/quality-metrics`, body),
    onSuccess: () => { setShowMetricModal(false); invalidateAll(); },
  });

  /* -------------------------------- reviews */
  const { data: reviewsData, isLoading: reviewsLoading } = useQuery<{ items: Review[] }>({
    queryKey: ['dpm-reviews', selectedProductId],
    enabled: !!selectedProductId,
    queryFn: async () => (await apiClient.get(`/private/data-product-marketplace/products/${selectedProductId}/reviews`)).data,
  });

  const addReview = useMutation({
    mutationFn: (body: any) =>
      apiClient.post(`/private/data-product-marketplace/products/${selectedProductId}/reviews`, body),
    onSuccess: () => { setShowReviewModal(false); invalidateAll(); },
  });

  const productOptions = (productsData?.items || []).map((p) => ({ value: p.id, label: `${p.name} (${p.productCode})` }));

  return (
    <Content style={{ padding: 24, background: '#f0f2f5', minHeight: '100vh' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
        <div>
          <Title level={2}>Data Product Marketplace</Title>
          <Text type="secondary">Discover, publish, and govern reusable data products</Text>
        </div>
        <Tabs activeKey={activeTab} onChange={setActiveTab} size="small" style={{ width: 520 }}>
          <Tabs.TabPane tab="Products" key="products" />
          <Tabs.TabPane tab="Catalog" key="catalog" />
          <Tabs.TabPane tab="Subscriptions" key="subscriptions" />
          <Tabs.TabPane tab="Quality" key="quality" />
          <Tabs.TabPane tab="Reviews" key="reviews" />
        </Tabs>
      </div>

      {/* summary strip */}
      <Row gutter={16} style={{ marginBottom: 24 }}>
        <Col span={4}><Card loading={summaryLoading}><Statistic title="Products" value={summary?.totalProducts ?? 0} /></Card></Col>
        <Col span={4}><Card loading={summaryLoading}><Statistic title="Published" value={summary?.byStatus?.published ?? 0} valueStyle={{ color: '#52c41a' }} /></Card></Col>
        <Col span={4}><Card loading={summaryLoading}><Statistic title="Avg Quality" value={summary?.averageQualityScore ?? 0} precision={2} /></Card></Col>
        <Col span={4}><Card loading={summaryLoading}><Statistic title="Active Subs" value={summary?.activeSubscriptions ?? 0} /></Card></Col>
        <Col span={4}><Card loading={summaryLoading}><Statistic title="Pending Subs" value={summary?.pendingSubscriptions ?? 0} valueStyle={{ color: '#faad14' }} /></Card></Col>
        <Col span={4}><Card loading={summaryLoading}><Statistic title="Total Usage" value={summary?.totalUsage ?? 0} /></Card></Col>
      </Row>

      {/* product selector for scoped tabs */}
      {(activeTab === 'quality' || activeTab === 'reviews') && (
        <Card style={{ marginBottom: 16 }}>
          <Space wrap>
            <Text strong>Select product:</Text>
            <Select
              showSearch placeholder="Choose a data product" style={{ width: 340 }}
              value={selectedProductId || undefined}
              onChange={(v) => setSelectedProductId(v || '')}
              options={productOptions}
              optionFilterProp="label"
            />
          </Space>
        </Card>
      )}

      {/* ================= PRODUCTS ================= */}
      {activeTab === 'products' && (
        <>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
            <div><Text strong>Data Products</Text><Text type="secondary"> Draft → Published → Deprecated</Text></div>
            <Button type="primary" icon={<PlusOutlined />} onClick={() => setShowProductModal(true)}>New Product</Button>
          </div>

          <Card style={{ marginBottom: 16 }}>
            <Form layout="inline" onValuesChange={(ch) => setPFilters((f) => ({ ...f, ...ch, page: 1 }))} initialValues={pFilters}>
              <Form.Item name="search" label="Search"><Input placeholder="Name or code" style={{ width: 200 }} allowClear /></Form.Item>
              <Form.Item name="status" label="Status">
                <Select placeholder="All" style={{ width: 140 }} allowClear>
                  <Option value="draft">Draft</Option><Option value="published">Published</Option><Option value="deprecated">Deprecated</Option>
                </Select>
              </Form.Item>
              <Form.Item name="domain" label="Domain">
                <Select placeholder="All" style={{ width: 150 }} allowClear>
                  {DOMAINS.map((d) => <Option key={d} value={d}>{d}</Option>)}
                </Select>
              </Form.Item>
            </Form>
          </Card>

          <Card loading={productsLoading}>
            <Table
              columns={[
                { title: 'Code', dataIndex: 'productCode', key: 'code', width: 130 },
                { title: 'Name', dataIndex: 'name', key: 'name', ellipsis: true },
                { title: 'Domain', dataIndex: 'domain', key: 'domain', width: 110, render: (v: string) => <Tag>{v}</Tag> },
                { title: 'Format', dataIndex: 'format', key: 'format', width: 110 },
                {
                  title: 'Status', dataIndex: 'status', key: 'status', width: 120,
                  render: (s: string) => <Tag color={statusColor[s] || 'default'}>{s}</Tag>,
                },
                {
                  title: 'Sensitivity', dataIndex: 'sensitivity', key: 'sensitivity', width: 120,
                  render: (s: string) => <Tag color={sensitivityColor[s] || 'default'}>{s}</Tag>,
                },
                {
                  title: 'Quality', dataIndex: 'qualityScore', key: 'quality', width: 90, align: 'right',
                  render: (v: number) => Number(v).toFixed(1),
                },
                {
                  title: 'Usage', dataIndex: 'usageCount', key: 'usage', width: 90, align: 'right',
                },
                {
                  title: 'Actions', key: 'actions', width: 300, fixed: 'right',
                  render: (_: any, record: Product) => (
                    <Space wrap>
                      <Button type="link" size="small" icon={<ThunderboltOutlined />}
                        onClick={() => { setSelectedProductId(record.id); setActiveTab('quality'); }}>Quality</Button>
                      {record.status === 'draft' && (
                        <Button type="link" size="small" icon={<CheckOutlined />}
                          loading={productAction.isPending}
                          onClick={() => productAction.mutate({ id: record.id, action: 'publish' })}>Publish</Button>
                      )}
                      {record.status === 'published' && (
                        <Button type="link" size="small" icon={<StopOutlined />}
                          onClick={() => productAction.mutate({ id: record.id, action: 'deprecate' })}>Deprecate</Button>
                      )}
                      {record.status === 'published' && (
                        <Button type="link" size="small" icon={<CloudUploadOutlined />}
                          onClick={() => recordUsage.mutate(record.id)}>Usage +1</Button>
                      )}
                      <Button type="link" size="small" icon={<EditOutlined />} onClick={() => setEditingProduct(record)}>Edit</Button>
                      <Button type="link" size="small" danger icon={<DeleteOutlined />}
                        onClick={() => deleteProduct.mutate(record.id)}>Archive</Button>
                    </Space>
                  ),
                },
              ]}
              dataSource={productsData?.items || []}
              rowKey="id" bordered size="middle"
              pagination={{
                current: pFilters.page, pageSize: pFilters.limit, total: productsData?.total || 0,
                showSizeChanger: true, showTotal: (t) => `Total ${t} products`,
                onChange: (page) => setPFilters((f) => ({ ...f, page })),
              }}
            />
          </Card>
        </>
      )}

      {/* ================= CATALOG ================= */}
      {activeTab === 'catalog' && (
        <>
          <div style={{ marginBottom: 16 }}>
            <Text strong>Published Catalog</Text><Text type="secondary"> Ranked by quality and usage</Text>
          </div>
          <Card loading={catalogLoading}>
            <Table
              columns={[
                { title: 'Code', dataIndex: 'productCode', key: 'code', width: 120 },
                { title: 'Name', dataIndex: 'name', key: 'name', ellipsis: true },
                { title: 'Domain', dataIndex: 'domain', key: 'domain', width: 110, render: (v: string) => <Tag>{v}</Tag> },
                { title: 'Format', dataIndex: 'format', key: 'format', width: 110 },
                {
                  title: 'Quality', dataIndex: 'qualityScore', key: 'quality', width: 100, align: 'right',
                  render: (v: number) => Number(v).toFixed(1),
                },
                {
                  title: 'Rating', dataIndex: 'averageRating', key: 'rating', width: 140,
                  render: (v: number) => (v ? <Space><Rate disabled allowHalf value={Number(v)} style={{ fontSize: 13 }} />{Number(v).toFixed(1)}</Space> : '-'),
                },
                { title: 'Subs', dataIndex: 'subscriptionCount', key: 'subs', width: 90, align: 'right' },
                { title: 'Usage', dataIndex: 'usageCount', key: 'usage', width: 90, align: 'right' },
                {
                  title: 'Actions', key: 'actions', width: 150,
                  render: (_: any, record: CatalogItem) => (
                    <Button type="link" size="small" icon={<SendOutlined />}
                      onClick={() => { setSelectedProductId(record.id); setShowSubscribeModal(true); }}>Subscribe</Button>
                  ),
                },
              ]}
              dataSource={catalogData?.items || []}
              rowKey="id" bordered size="middle"
            />
          </Card>
        </>
      )}

      {/* ================= SUBSCRIPTIONS ================= */}
      {activeTab === 'subscriptions' && (
        <>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
            <div><Text strong>Subscriptions</Text><Text type="secondary"> Access requests and approvals</Text></div>
            <Button icon={<ThunderboltOutlined />} loading={expireSubscriptions.isPending}
              onClick={() => expireSubscriptions.mutate()}>Run Expiry</Button>
          </div>
          <Card loading={subsLoading}>
            <Table
              columns={[
                { title: 'Team', dataIndex: 'subscriberTeam', key: 'team', width: 160 },
                { title: 'User', dataIndex: 'subscriberUser', key: 'user', width: 130, render: (v: string | null) => v || '-' },
                { title: 'Product ID', dataIndex: 'productId', key: 'product', width: 200, ellipsis: true },
                { title: 'Access', dataIndex: 'accessLevel', key: 'access', width: 100 },
                {
                  title: 'Status', dataIndex: 'status', key: 'status', width: 120,
                  render: (s: string) => <Tag color={subStatusColor[s] || 'default'}>{s}</Tag>,
                },
                {
                  title: 'Expires', dataIndex: 'expiresAt', key: 'expires', width: 150,
                  render: (v: string | null) => v ? format(new Date(v), 'MMM d, yyyy') : '-',
                },
                {
                  title: 'Actions', key: 'actions', width: 200,
                  render: (_: any, record: Subscription) => (
                    <Space wrap>
                      {record.status === 'requested' && (
                        <Button type="link" size="small" icon={<CheckOutlined />}
                          loading={updateSubscription.isPending}
                          onClick={() => updateSubscription.mutate({ id: record.id, body: { status: 'active', accessLevel: record.accessLevel } })}>Approve</Button>
                      )}
                      {(record.status === 'requested' || record.status === 'active') && (
                        <Button type="link" size="small" danger icon={<StopOutlined />}
                          onClick={() => updateSubscription.mutate({ id: record.id, body: { status: 'revoked' } })}>Revoke</Button>
                      )}
                    </Space>
                  ),
                },
              ]}
              dataSource={subsData?.items || []}
              rowKey="id" bordered size="middle"
            />
          </Card>
        </>
      )}

      {/* ================= QUALITY ================= */}
      {activeTab === 'quality' && (
        <>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
            <div><Text strong>Quality Metrics</Text><Text type="secondary"> Weighted dimensions feeding the quality score</Text></div>
            <Button type="primary" icon={<PlusOutlined />} disabled={!selectedProductId}
              onClick={() => setShowMetricModal(true)}>Record Metric</Button>
          </div>
          {scoreData && (
            <Alert
              style={{ marginBottom: 16 }}
              type={scoreData.failingMetrics > 0 ? 'warning' : 'success'} showIcon
              message={`Quality score ${Number(scoreData.qualityScore).toFixed(2)} — ${scoreData.metricCount} metric(s), ${scoreData.failingMetrics} failing`}
            />
          )}
          {!selectedProductId ? (
            <Alert type="info" showIcon message="Select a product above to view its quality metrics." />
          ) : (
            <Card loading={metricsLoading}>
              <Table
                columns={[
                  { title: 'Metric', dataIndex: 'metricType', key: 'type', width: 160, render: (v: string) => <Tag>{v}</Tag> },
                  { title: 'Measured', dataIndex: 'measuredValue', key: 'measured', width: 110, align: 'right' },
                  { title: 'Target', dataIndex: 'targetValue', key: 'target', width: 110, align: 'right' },
                  {
                    title: 'Status', dataIndex: 'status', key: 'status', width: 100,
                    render: (s: string) => <Tag color={metricStatusColor[s] || 'default'}>{s}</Tag>,
                  },
                  {
                    title: 'Measured At', dataIndex: 'measuredAt', key: 'at', width: 170,
                    render: (v: string | null) => v ? format(new Date(v), 'MMM d, yyyy HH:mm') : '-',
                  },
                ]}
                dataSource={metricsData?.items || []}
                rowKey="id" bordered size="middle"
              />
            </Card>
          )}
        </>
      )}

      {/* ================= REVIEWS ================= */}
      {activeTab === 'reviews' && (
        <>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
            <div><Text strong>Reviews</Text><Text type="secondary"> Consumer feedback on the product</Text></div>
            <Button type="primary" icon={<PlusOutlined />} disabled={!selectedProductId}
              onClick={() => setShowReviewModal(true)}>Add Review</Button>
          </div>
          {!selectedProductId ? (
            <Alert type="info" showIcon message="Select a product above to view its reviews." />
          ) : (
            <Card loading={reviewsLoading}>
              <Table
                columns={[
                  { title: 'Reviewer', dataIndex: 'reviewer', key: 'reviewer', width: 160 },
                  {
                    title: 'Rating', dataIndex: 'rating', key: 'rating', width: 180,
                    render: (v: number) => <Rate disabled value={Number(v)} style={{ fontSize: 14 }} />,
                  },
                  { title: 'Comment', dataIndex: 'comment', key: 'comment', ellipsis: true },
                  {
                    title: 'Created', dataIndex: 'createdAt', key: 'created', width: 160,
                    render: (v: string) => format(new Date(v), 'MMM d, yyyy'),
                  },
                ]}
                dataSource={reviewsData?.items || []}
                rowKey="id" bordered size="middle"
              />
            </Card>
          )}
        </>
      )}

      {/* create product modal */}
      <Modal
        title="Create Data Product"
        open={showProductModal}
        onCancel={() => setShowProductModal(false)}
        width={680}
        footer={[
          <Button key="cancel" onClick={() => setShowProductModal(false)}>Cancel</Button>,
          <Button key="submit" type="primary" loading={createProduct.isPending} form="create-product-form" htmlType="submit">Create</Button>,
        ]}
      >
        <Form form={Form.useForm()} layout="vertical" style={{ padding: 24 }} colon={false} name="create-product-form"
          onFinish={(vals) => createProduct.mutate({
            name: vals.name,
            description: vals.description || undefined,
            domain: vals.domain,
            format: vals.format,
            sensitivity: vals.sensitivity,
            ownerTeam: vals.ownerTeam || undefined,
            steward: vals.steward || undefined,
            tags: vals.tags ? String(vals.tags).split(',').map((t: string) => t.trim()).filter(Boolean) : undefined,
            freshnessMinutes: vals.freshnessMinutes ? Number(vals.freshnessMinutes) : undefined,
            slaUptimeTarget: vals.slaUptimeTarget ? Number(vals.slaUptimeTarget) : undefined,
            priceModel: vals.priceModel,
            pricePerUse: vals.pricePerUse ? Number(vals.pricePerUse) : undefined,
          })}>
          <Row gutter={16}>
            <Col span={12}><Form.Item name="name" label="Name *" rules={[{ required: true }]}><Input placeholder="Customer 360 dataset" /></Form.Item></Col>
            <Col span={12}><Form.Item name="description" label="Description"><Input placeholder="Short description" /></Form.Item></Col>
            <Col span={8}><Form.Item name="domain" label="Domain" initialValue="operations">
              <Select>{DOMAINS.map((d) => <Option key={d} value={d}>{d}</Option>)}</Select>
            </Form.Item></Col>
            <Col span={8}><Form.Item name="format" label="Format" initialValue="table">
              <Select>{FORMATS.map((d) => <Option key={d} value={d}>{d}</Option>)}</Select>
            </Form.Item></Col>
            <Col span={8}><Form.Item name="sensitivity" label="Sensitivity" initialValue="internal">
              <Select>{SENSITIVITIES.map((d) => <Option key={d} value={d}>{d}</Option>)}</Select>
            </Form.Item></Col>
            <Col span={12}><Form.Item name="ownerTeam" label="Owner Team"><Input placeholder="Data Platform" /></Form.Item></Col>
            <Col span={12}><Form.Item name="steward" label="Steward"><Input placeholder="Steward name" /></Form.Item></Col>
            <Col span={12}><Form.Item name="tags" label="Tags (comma separated)"><Input placeholder="crm, customer, 360" /></Form.Item></Col>
            <Col span={12}><Form.Item name="priceModel" label="Price Model" initialValue="internal">
              <Select>{PRICE_MODELS.map((d) => <Option key={d} value={d}>{d}</Option>)}</Select>
            </Form.Item></Col>
            <Col span={8}><Form.Item name="freshnessMinutes" label="Freshness (min)"><InputNumber min={1} style={{ width: '100%' }} placeholder="60" /></Form.Item></Col>
            <Col span={8}><Form.Item name="slaUptimeTarget" label="SLA Uptime %"><InputNumber min={0} max={100} style={{ width: '100%' }} placeholder="99.9" /></Form.Item></Col>
            <Col span={8}><Form.Item name="pricePerUse" label="Price / Use"><InputNumber min={0} style={{ width: '100%' }} placeholder="0" /></Form.Item></Col>
          </Row>
          <div style={{ textAlign: 'right' }}><Button type="primary" htmlType="submit">Create Product</Button></div>
        </Form>
      </Modal>

      {/* edit product modal */}
      <Modal
        title="Edit Data Product"
        open={!!editingProduct}
        onCancel={() => setEditingProduct(null)}
        width={640}
        footer={[
          <Button key="cancel" onClick={() => setEditingProduct(null)}>Cancel</Button>,
          <Button key="submit" type="primary" loading={updateProduct.isPending} form="edit-product-form" htmlType="submit">Save</Button>,
        ]}
      >
        {editingProduct && (
          <Form form={Form.useForm()} layout="vertical" style={{ padding: 24 }} colon={false} name="edit-product-form"
            initialValues={{
              name: editingProduct.name,
              description: editingProduct.description || '',
              domain: editingProduct.domain,
              format: editingProduct.format,
              sensitivity: editingProduct.sensitivity,
              ownerTeam: editingProduct.ownerTeam || '',
              steward: editingProduct.steward || '',
            }}
            onFinish={(vals) => updateProduct.mutate({ id: editingProduct.id, body: {
              name: vals.name, description: vals.description || undefined,
              domain: vals.domain, format: vals.format, sensitivity: vals.sensitivity,
              ownerTeam: vals.ownerTeam || undefined, steward: vals.steward || undefined,
            } })}>
            <Row gutter={16}>
              <Col span={12}><Form.Item name="name" label="Name *" rules={[{ required: true }]}><Input /></Form.Item></Col>
              <Col span={12}><Form.Item name="description" label="Description"><Input /></Form.Item></Col>
              <Col span={8}><Form.Item name="domain" label="Domain"><Select>{DOMAINS.map((d) => <Option key={d} value={d}>{d}</Option>)}</Select></Form.Item></Col>
              <Col span={8}><Form.Item name="format" label="Format"><Select>{FORMATS.map((d) => <Option key={d} value={d}>{d}</Option>)}</Select></Form.Item></Col>
              <Col span={8}><Form.Item name="sensitivity" label="Sensitivity"><Select>{SENSITIVITIES.map((d) => <Option key={d} value={d}>{d}</Option>)}</Select></Form.Item></Col>
              <Col span={12}><Form.Item name="ownerTeam" label="Owner Team"><Input /></Form.Item></Col>
              <Col span={12}><Form.Item name="steward" label="Steward"><Input /></Form.Item></Col>
            </Row>
            <div style={{ textAlign: 'right' }}><Button type="primary" htmlType="submit">Save Changes</Button></div>
          </Form>
        )}
      </Modal>

      {/* subscribe modal */}
      <Modal
        title="Request Subscription"
        open={showSubscribeModal}
        onCancel={() => setShowSubscribeModal(false)}
        width={560}
        footer={[
          <Button key="cancel" onClick={() => setShowSubscribeModal(false)}>Cancel</Button>,
          <Button key="submit" type="primary" loading={requestSubscription.isPending} form="subscribe-form" htmlType="submit">Request</Button>,
        ]}
      >
        <Form form={Form.useForm()} layout="vertical" style={{ padding: 24 }} colon={false} name="subscribe-form"
          onFinish={(vals) => requestSubscription.mutate({ id: selectedProductId, body: {
            subscriberTeam: vals.subscriberTeam,
            subscriberUser: vals.subscriberUser || undefined,
            purpose: vals.purpose || undefined,
            accessLevel: vals.accessLevel,
          } })}>
          <Form.Item name="subscriberTeam" label="Subscriber Team *" rules={[{ required: true }]}><Input placeholder="Risk Analytics" /></Form.Item>
          <Form.Item name="subscriberUser" label="Subscriber User"><Input placeholder="user id (optional)" /></Form.Item>
          <Form.Item name="purpose" label="Purpose"><Input.TextArea rows={2} placeholder="Why this data is needed" /></Form.Item>
          <Form.Item name="accessLevel" label="Access Level" initialValue="read">
            <Select>{ACCESS_LEVELS.map((a) => <Option key={a} value={a}>{a}</Option>)}</Select>
          </Form.Item>
          <div style={{ textAlign: 'right' }}><Button type="primary" htmlType="submit">Request Access</Button></div>
        </Form>
      </Modal>

      {/* record metric modal */}
      <Modal
        title="Record Quality Metric"
        open={showMetricModal}
        onCancel={() => setShowMetricModal(false)}
        width={560}
        footer={[
          <Button key="cancel" onClick={() => setShowMetricModal(false)}>Cancel</Button>,
          <Button key="submit" type="primary" loading={recordMetric.isPending} form="metric-form" htmlType="submit">Record</Button>,
        ]}
      >
        <Form form={Form.useForm()} layout="vertical" style={{ padding: 24 }} colon={false} name="metric-form"
          onFinish={(vals) => recordMetric.mutate({
            metricType: vals.metricType,
            measuredValue: Number(vals.measuredValue),
            targetValue: Number(vals.targetValue),
            details: vals.details ? { note: vals.details } : undefined,
          })}>
          <Form.Item name="metricType" label="Metric Type *" rules={[{ required: true }]}>
            <Select placeholder="Select metric">{METRIC_TYPES.map((m) => <Option key={m} value={m}>{m}</Option>)}</Select>
          </Form.Item>
          <Row gutter={16}>
            <Col span={12}><Form.Item name="measuredValue" label="Measured *" rules={[{ required: true }]}><InputNumber min={0} max={100} style={{ width: '100%' }} /></Form.Item></Col>
            <Col span={12}><Form.Item name="targetValue" label="Target *" rules={[{ required: true }]}><InputNumber min={0} max={100} style={{ width: '100%' }} /></Form.Item></Col>
          </Row>
          <Form.Item name="details" label="Details (note)"><Input placeholder="Optional note" /></Form.Item>
          <div style={{ textAlign: 'right' }}><Button type="primary" htmlType="submit">Record Metric</Button></div>
        </Form>
      </Modal>

      {/* add review modal */}
      <Modal
        title="Add Review"
        open={showReviewModal}
        onCancel={() => setShowReviewModal(false)}
        width={520}
        footer={[
          <Button key="cancel" onClick={() => setShowReviewModal(false)}>Cancel</Button>,
          <Button key="submit" type="primary" loading={addReview.isPending} form="review-form" htmlType="submit">Publish</Button>,
        ]}
      >
        <Form form={Form.useForm()} layout="vertical" style={{ padding: 24 }} colon={false} name="review-form"
          onFinish={(vals) => addReview.mutate({
            reviewer: vals.reviewer,
            rating: Number(vals.rating),
            comment: vals.comment || undefined,
          })}>
          <Form.Item name="reviewer" label="Reviewer *" rules={[{ required: true }]}><Input placeholder="Your name / team" /></Form.Item>
          <Form.Item name="rating" label="Rating *" rules={[{ required: true }]} initialValue={5}>
            <Rate />
          </Form.Item>
          <Form.Item name="comment" label="Comment"><Input.TextArea rows={3} placeholder="Share your experience" /></Form.Item>
          <div style={{ textAlign: 'right' }}><Button type="primary" htmlType="submit">Publish Review</Button></div>
        </Form>
      </Modal>
    </Content>
  );
}