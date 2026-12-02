'use client';

import { useState, useEffect } from 'react';
import { Layout, Card, Table, Button, Tag, Input, Select, Tabs, Modal, Form, Space, Typography, Row, Col, Statistic, Badge, Alert, Divider, List, Avatar, Popover, Tooltip, Steps, Progress, Switch, Upload, Transfer, TextArea, InputNumber, Spin } from 'antd';
import { PlusOutlined, EditOutlined, EyeOutlined, SearchOutlined, DownloadOutlined, ExclamationCircleOutlined, CheckCircleOutlined, CloseCircleOutlined, ClockCircleOutlined, AlertOutlined, LinkOutlined, UnlinkOutlined, SyncOutlined, DatabaseOutlined, ApiOutlined, CloudOutlined, CodeOutlined, ReloadOutlined, DeleteOutlined, CopyOutlined, SettingOutlined, KeyOutlined, LockOutlined, UnlockOutlined, WifiOutlined, ServerOutlined, FileTextOutlined, LogOutOutlined, MailOutlined, PhoneOutlined, ContainerOutlined, BarcodeOutlined, QrcodeOutlined, SafetyCertificateOutlined, BankOutlined, ShoppingCartOutlined, UserOutlined, TeamOutlined, TruckOutlined, CreditCardOutlined, GlobalOutlined, ThunderboltOutlined, RocketOutlined, BugOutlined, UserAddOutlined, DollarCircleOutlined, CrownOutlined, TrendingUpOutlined, LockOutlined as LockOutlined2, UnlockOutlined as UnlockOutlined2 } from '@ant-design/icons';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/lib/api-client';
import { format, formatDistanceToNow } from 'date-fns';

const { Title, Text, Paragraph } = Typography;
const { TabPane } = Tabs;
const { Option } = Select;
const { Content } = Layout;
const { Step } = Steps;

interface ApiProduct {
  id: string;
  name: string;
  slug: string;
  description: string;
  version: string;
  status: 'draft' | 'published' | 'deprecated' | 'archived';
  visibility: 'public' | 'private' | 'partner';
  category: string;
  tags: string[];
  logo_url?: string;
  documentation_url?: string;
  terms_url?: string;
  pricing_model: 'free' | 'freemium' | 'subscription' | 'usage' | 'tiered';
  pricing_tiers: Array<{ name: string; price: number; currency: string; interval: 'month' | 'year'; limits: Record<string, number> }>;
  rate_limits: { requests_per_minute: number; requests_per_day: number; requests_per_month: number };
  auth_methods: Array<'api_key' | 'oauth2' | 'jwt' | 'basic'>;
  scopes: Array<{ name: string; description: string }>;
  endpoints: Array<{ path: string; method: string; summary: string; description: string }>;
  webhook_events: Array<{ name: string; description: string }>;
  sandbox_enabled: boolean;
  stats: { total_subscriptions: number; total_requests: number; avg_latency_ms: number; error_rate: number };
  created_at: string;
  updated_at: string;
}

interface Subscription {
  id: string;
  product_id: string;
  product_name: string;
  developer_id: string;
  developer_name: string;
  developer_email: string;
  plan_name: string;
  status: 'pending' | 'active' | 'suspended' | 'cancelled' | 'expired' | 'past_due';
  current_period_start: string;
  current_period_end: string;
  cancel_at_period_end: boolean;
  trial_end?: string;
  api_keys: Array<{ id: string; name: string; key_prefix: string; scopes: string[]; created_at: string; last_used_at?: string }>;
  usage: { requests_this_month: number; requests_limit: number; bandwidth_mb: number };
  metadata: Record<string, any>;
  created_at: string;
  updated_at: string;
}

interface ApiKey {
  id: string;
  subscription_id: string;
  name: string;
  key_prefix: string;
  key_hash: string;
  scopes: string[];
  rate_limit_override?: { requests_per_minute: number; requests_per_day: number };
  status: 'active' | 'revoked' | 'expired';
  last_used_at?: string;
  expires_at?: string;
  created_at: string;
}

interface Developer {
  id: string;
  name: string;
  email: string;
  company?: string;
  website?: string;
  status: 'active' | 'suspended' | 'pending_verification';
  verified: boolean;
  subscriptions_count: number;
  api_keys_count: number;
  total_requests: number;
  created_at: string;
}

interface DeveloperPlatformFilters {
  status?: string;
  search?: string;
  page?: number;
  limit?: number;
}

interface ApiProductResponse {
  data: ApiProduct[];
  total: number;
  page: number;
  limit: number;
}

interface SubscriptionResponse {
  data: Subscription[];
  total: number;
  page: number;
  limit: number;
}

interface DeveloperResponse {
  data: Developer[];
  total: number;
  page: number;
  limit: number;
}

const statusColors: Record<string, string> = {
  draft: 'default',
  published: 'green',
  deprecated: 'orange',
  archived: 'default',
};

const subscriptionStatusColors: Record<string, string> = {
  pending: 'blue',
  active: 'green',
  suspended: 'orange',
  cancelled: 'red',
  expired: 'default',
  past_due: 'red',
};

const developerStatusColors: Record<string, string> = {
  active: 'green',
  suspended: 'red',
  pending_verification: 'orange',
};

const pricingColors: Record<string, string> = {
  free: 'green',
  freemium: 'blue',
  subscription: 'purple',
  usage: 'orange',
  tiered: 'gold',
};

const parseJsonField = <T,>(value: unknown, fallback: T): T => {
  if (typeof value !== 'string') return (value ?? fallback) as T;
  try { return JSON.parse(value) as T; } catch { return fallback; }
};

const normalizeProduct = (product: any): ApiProduct => ({
  ...product,
  tags: parseJsonField(product.tags, []),
  pricing_tiers: parseJsonField(product.pricing_tiers, []),
  rate_limits: parseJsonField(product.rate_limits, { requests_per_minute: 60, requests_per_day: 10000, requests_per_month: 100000 }),
  auth_methods: parseJsonField(product.auth_methods, ['api_key']),
  scopes: parseJsonField(product.scopes, []),
  endpoints: parseJsonField(product.endpoints, []),
  webhook_events: parseJsonField(product.webhook_events, []),
  stats: { total_subscriptions: 0, total_requests: 0, avg_latency_ms: 0, error_rate: 0, ...(parseJsonField(product.stats, {}) as any) },
});

const normalizeSubscription = (subscription: any): Subscription => ({
  ...subscription,
  status: subscription.status || 'pending',
  current_period_start: subscription.current_period_start || subscription.created_at || new Date().toISOString(),
  current_period_end: subscription.current_period_end || new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
  api_keys: parseJsonField(subscription.api_keys, []),
  usage: { requests_this_month: 0, requests_limit: 1000, bandwidth_mb: 0, ...(parseJsonField(subscription.usage, {}) as any) },
});

export default function DeveloperPlatformPage() {
  const [activeTab, setActiveTab] = useState<'products' | 'subscriptions' | 'developers' | 'analytics' | 'settings'>('products');
  const [productFilters, setProductFilters] = useState<DeveloperPlatformFilters>({ page: 1, limit: 20 });
  const [subscriptionFilters, setSubscriptionFilters] = useState<DeveloperPlatformFilters>({ page: 1, limit: 20 });
  const [developerFilters, setDeveloperFilters] = useState<DeveloperPlatformFilters>({ page: 1, limit: 20 });
  const [selectedProduct, setSelectedProduct] = useState<ApiProduct | null>(null);
  const [selectedSubscription, setSelectedSubscription] = useState<Subscription | null>(null);
  const [selectedDeveloper, setSelectedDeveloper] = useState<Developer | null>(null);
  const [modalVisible, setModalVisible] = useState(false);
  const [inviteModalVisible, setInviteModalVisible] = useState(false);
  const [subscriptionModalVisible, setSubscriptionModalVisible] = useState(false);
  const [editingProduct, setEditingProduct] = useState<ApiProduct | null>(null);
  const [activeProductTab, setActiveProductTab] = useState('overview');
  const queryClient = useQueryClient();
  const [form] = Form.useForm();
  const [inviteForm] = Form.useForm();
  const [subscriptionForm] = Form.useForm();

  // API Products
  const { data: productsData, isLoading: productsLoading } = useQuery({
    queryKey: ['api-products', productFilters],
    queryFn: async () => {
      const params = new URLSearchParams();
      Object.entries(productFilters).forEach(([k, v]) => v && params.append(k, String(v)));
      const res = await apiClient.get(`/private/developer-experience/marketplace?${params}`);
      return { ...res.data, data: (res.data?.data || []).map(normalizeProduct) } as ApiProductResponse;
    },
  });

  // Subscriptions
  const { data: subscriptionsData, isLoading: subscriptionsLoading } = useQuery({
    queryKey: ['api-subscriptions', subscriptionFilters],
    queryFn: async () => {
      const params = new URLSearchParams();
      Object.entries(subscriptionFilters).forEach(([k, v]) => v && params.append(k, String(v)));
      const res = await apiClient.get(`/private/developer-experience/subscriptions?${params}`);
      return { ...res.data, data: (res.data?.data || []).map(normalizeSubscription) } as SubscriptionResponse;
    },
  });

  // Developers
  const { data: developersData, isLoading: developersLoading } = useQuery({
    queryKey: ['api-developers', developerFilters],
    queryFn: async () => {
      const params = new URLSearchParams();
      Object.entries(developerFilters).forEach(([k, v]) => v && params.append(k, String(v)));
      const res = await apiClient.get(`/private/developer-experience/profiles?${params}`);
      return res.data as DeveloperResponse;
    },
  });

  const createProductMutation = useMutation({
    mutationFn: (data: Partial<ApiProduct>) => apiClient.post('/private/developer-experience/marketplace', data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['api-products'] });
      setModalVisible(false);
      setEditingProduct(null);
    },
  });

  const updateProductMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<ApiProduct> }) => apiClient.patch(`/private/developer-experience/marketplace/${id}`, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['api-products'] });
      setModalVisible(false);
      setEditingProduct(null);
    },
  });

  const inviteDeveloperMutation = useMutation({
    mutationFn: (data: { name: string; email: string; company?: string; website?: string }) =>
      apiClient.post('/private/developer-experience/profiles', data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['api-developers'] });
      setInviteModalVisible(false);
      inviteForm.resetFields();
    },
  });

  const createSubscriptionMutation = useMutation({
    mutationFn: (data: Partial<Subscription>) => apiClient.post('/private/developer-experience/subscriptions', data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['api-subscriptions'] });
      setSubscriptionModalVisible(false);
      subscriptionForm.resetFields();
    },
  });

  const handleNewProduct = () => {
    setEditingProduct(null);
    form.resetFields();
    setModalVisible(true);
  };

  const handleNewSubscription = () => {
    subscriptionForm.resetFields();
    setSubscriptionModalVisible(true);
  };

  const handleEditProduct = (product: ApiProduct) => {
    setEditingProduct(product);
    form.setFieldsValue({ ...product, pricing_tiers: JSON.stringify(product.pricing_tiers || []), rate_limits: JSON.stringify(product.rate_limits || {}), scopes: JSON.stringify(product.scopes || []), endpoints: JSON.stringify(product.endpoints || []), webhook_events: JSON.stringify(product.webhook_events || []) });
    setModalVisible(true);
  };

  const handleViewProduct = (product: ApiProduct) => {
    setSelectedProduct(product);
    setActiveProductTab('overview');
  };

  const handleViewSubscription = (subscription: Subscription) => {
    setSelectedSubscription(subscription);
  };

  const handleViewDeveloper = (developer: Developer) => {
    setSelectedDeveloper(developer);
  };

  const handleSubmit = (values: any) => {
    const productValues = {
      ...values,
      pricing_tiers: parseJsonField(values.pricing_tiers, []),
      rate_limits: parseJsonField(values.rate_limits, {}),
      scopes: parseJsonField(values.scopes, []),
      endpoints: parseJsonField(values.endpoints, []),
      webhook_events: parseJsonField(values.webhook_events, []),
    };
    if (editingProduct) {
      updateProductMutation.mutate({ id: editingProduct.id, data: productValues });
    } else {
      createProductMutation.mutate(productValues);
    }
  };

  const getProductStats = () => {
    if (!productsData?.data) return { total: 0, published: 0, draft: 0, totalSubs: 0 };
    return productsData.data.reduce((acc, p) => {
      acc.total++;
      if (p.status === 'published') acc.published++;
      if (p.status === 'draft') acc.draft++;
      acc.totalSubs += p.stats?.total_subscriptions || 0;
      return acc;
    }, { total: 0, published: 0, draft: 0, totalSubs: 0 });
  };

  const getSubscriptionStats = () => {
    if (!subscriptionsData?.data) return { total: 0, active: 0, pending: 0, expired: 0 };
    return subscriptionsData.data.reduce((acc, s) => {
      acc.total++;
      if (s.status === 'active') acc.active++;
      if (s.status === 'pending') acc.pending++;
      if (s.status === 'expired' || s.status === 'cancelled') acc.expired++;
      return acc;
    }, { total: 0, active: 0, pending: 0, expired: 0 });
  };

  const getDeveloperStats = () => {
    if (!developersData?.data) return { total: 0, active: 0, verified: 0, totalSubs: 0 };
    return developersData.data.reduce((acc, d) => {
      acc.total++;
      if (d.status === 'active') acc.active++;
      if (d.verified) acc.verified++;
      acc.totalSubs += d.subscriptions_count;
      return acc;
    }, { total: 0, active: 0, verified: 0, totalSubs: 0 });
  };

  const productColumns = [
    { title: 'Name', dataIndex: 'name', key: 'name', width: 180 },
    { title: 'Slug', dataIndex: 'slug', key: 'slug', width: 150 },
    { title: 'Status', dataIndex: 'status', key: 'status', width: 110, render: (s: string) => <Tag color={statusColors[s] || 'default'}>{s}</Tag> },
    { title: 'Visibility', dataIndex: 'visibility', key: 'visibility', width: 100, render: (v: string) => <Tag color={v === 'public' ? 'green' : v === 'private' ? 'default' : 'blue'}>{v}</Tag> },
    { title: 'Pricing', dataIndex: 'pricing_model', key: 'pricing_model', width: 110, render: (m: string) => <Tag color={pricingColors[m] || 'default'}>{m}</Tag> },
    { title: 'Version', dataIndex: 'version', key: 'version', width: 80 },
    { title: 'Auth', dataIndex: 'auth_methods', key: 'auth_methods', width: 150, render: (a: string[]) => <Space direction="vertical" size="small">{a.map(m => <Tag key={m} color="blue">{m.toUpperCase()}</Tag>)}</Space> },
    { title: 'Subscriptions', dataIndex: 'stats', key: 'stats', width: 120, render: (s: any) => s?.total_subscriptions || 0, align: 'center' },
    { title: 'Requests', dataIndex: 'stats', key: 'requests', width: 120, render: (s: any) => Number(s?.total_requests || 0).toLocaleString(), align: 'center' },
    { title: 'Error Rate', dataIndex: 'stats', key: 'error_rate', width: 100, render: (s: any) => `${(Number(s?.error_rate || 0) * 100).toFixed(2)}%`, align: 'center' },
    { title: 'Actions', key: 'actions', width: 160, fixed: 'right', render: (_: any, record: ApiProduct) => (
      <Space>
        <Button type="link" icon={<EyeOutlined />} onClick={() => handleViewProduct(record)}>View</Button>
        <Button type="link" icon={<EditOutlined />} onClick={() => handleEditProduct(record)}>Edit</Button>
        <Button type="link" icon={<KeyOutlined />} onClick={() => setActiveTab('subscriptions')}>API Keys</Button>
        <Button type="link" icon={<FileTextOutlined />} onClick={() => {
          if (record.documentation_url) window.open(record.documentation_url, '_blank');
          else handleViewProduct(record);
        }}>Docs</Button>
      </Space>
    )},
  ];

  const subscriptionColumns = [
    { title: 'Subscription ID', dataIndex: 'id', key: 'id', width: 150, render: (v: string) => v.substring(0, 20) + '...' },
    { title: 'Product', dataIndex: 'product_name', key: 'product_name', width: 150 },
    { title: 'Developer', dataIndex: 'developer_name', key: 'developer_name', width: 150, render: (n: string, r: Subscription) => `${n} (${r.developer_email})` },
    { title: 'Plan', dataIndex: 'plan_name', key: 'plan_name', width: 130 },
    { title: 'Status', dataIndex: 'status', key: 'status', width: 110, render: (s: string) => <Tag color={subscriptionStatusColors[s] || 'default'}>{s}</Tag> },
    { title: 'Period', dataIndex: 'period', key: 'period', width: 180, render: (_: any, r: Subscription) => `${format(new Date(r.current_period_start), 'MMM d')} - ${format(new Date(r.current_period_end), 'MMM d, yyyy')}` },
    { title: 'Usage', dataIndex: 'usage', key: 'usage', width: 150, render: (u: any) => `${Number(u?.requests_this_month || 0).toLocaleString()} / ${Number(u?.requests_limit || 0).toLocaleString()}`, align: 'right' },
    { title: 'API Keys', dataIndex: 'api_keys', key: 'api_keys', width: 100, render: (k: any[]) => k?.length || 0, align: 'center' },
    { title: 'Trial', dataIndex: 'trial_end', key: 'trial_end', width: 130, render: (d: string) => d ? format(new Date(d), 'MMM d, yyyy') : '-', align: 'center' },
    { title: 'Actions', key: 'actions', width: 160, fixed: 'right', render: (_: any, record: Subscription) => (
      <Space>
        <Button type="link" icon={<EyeOutlined />} onClick={() => handleViewSubscription(record)}>View</Button>
        <Button type="link" icon={<KeyOutlined />} onClick={() => handleViewSubscription(record)}>Keys</Button>
        {record.status === 'active' && <Button type="link" danger onClick={() => apiClient.patch(`/private/developer-experience/subscriptions/${record.id}`, { status: 'suspended' }).then(() => queryClient.invalidateQueries({ queryKey: ['api-subscriptions'] }))}>Suspend</Button>}
      </Space>
    )},
  ];

  const developerColumns = [
    { title: 'Name', dataIndex: 'name', key: 'name', width: 150 },
    { title: 'Email', dataIndex: 'email', key: 'email', width: 180 },
    { title: 'Company', dataIndex: 'company', key: 'company', width: 150 },
    { title: 'Status', dataIndex: 'status', key: 'status', width: 110, render: (s: string) => <Tag color={developerStatusColors[s] || 'default'}>{s}</Tag> },
    { title: 'Verified', dataIndex: 'verified', key: 'verified', width: 80, render: (v: boolean) => v ? <CheckCircleOutlined style={{ color: '#52c41a' }} /> : <CloseCircleOutlined style={{ color: '#ff4d4f' }} />, align: 'center' },
    { title: 'Subscriptions', dataIndex: 'subscriptions_count', key: 'subscriptions_count', width: 110, align: 'center' },
    { title: 'API Keys', dataIndex: 'api_keys_count', key: 'api_keys_count', width: 100, align: 'center' },
    { title: 'Total Requests', dataIndex: 'total_requests', key: 'total_requests', width: 130, render: (v: number) => Number(v || 0).toLocaleString(), align: 'right' },
    { title: 'Joined', dataIndex: 'created_at', key: 'created_at', width: 130, render: (d: string) => format(new Date(d), 'MMM d, yyyy') },
    { title: 'Actions', key: 'actions', width: 140, fixed: 'right', render: (_: any, record: Developer) => (
      <Space>
        <Button type="link" icon={<EyeOutlined />} onClick={() => handleViewDeveloper(record)}>View</Button>
        {record.status === 'active' && <Button type="link" danger onClick={() => apiClient.patch(`/private/developer-experience/profiles/${record.id}`, { status: 'suspended' }).then(() => queryClient.invalidateQueries({ queryKey: ['api-developers'] }))}>Suspend</Button>}
      </Space>
    )},
  ];

  const productStats = getProductStats();
  const subscriptionStats = getSubscriptionStats();
  const developerStats = getDeveloperStats();

  return (
    <Content style={{ padding: 24, background: '#f0f2f5', minHeight: '100vh' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
        <div>
          <Title level={2}>Developer Platform</Title>
          <Text type="secondary">API products, subscriptions, and developer management</Text>
        </div>
        <Space>
          {activeTab === 'products' && <Button type="primary" icon={<PlusOutlined />} onClick={handleNewProduct} size="large">Create Product</Button>}
          {activeTab === 'subscriptions' && <Button type="primary" icon={<PlusOutlined />} onClick={handleNewSubscription} size="large">Create Subscription</Button>}
          {activeTab === 'developers' && <Button type="primary" icon={<UserAddOutlined />} onClick={() => setInviteModalVisible(true)} size="large">Invite Developer</Button>}
        </Space>
      </div>

      {/* Tabs */}
      <Tabs activeKey={activeTab} onChange={setActiveTab} style={{ marginBottom: 16 }}>
        <TabPane tab={`API Products (${productsData?.total || 0})`} key="products" icon={<RocketOutlined />} />
        <TabPane tab={`Subscriptions (${subscriptionsData?.total || 0})`} key="subscriptions" icon={<DollarCircleOutlined />} />
        <TabPane tab={`Developers (${developersData?.total || 0})`} key="developers" icon={<TeamOutlined />} />
        <TabPane tab="Analytics" key="analytics" icon={<TrendingUpOutlined />} />
        <TabPane tab="Settings" key="settings" icon={<SettingOutlined />} />
      </Tabs>

      {/* Stats based on active tab */}
      {activeTab === 'products' && (
        <Row gutter={16} style={{ marginBottom: 24 }}>
          <Col span={6}><Card><Statistic title="Total Products" value={productsData?.total || 0} prefix={<RocketOutlined />} /></Card></Col>
          <Col span={6}><Card><Statistic title="Published" value={productStats.published} prefix={<CheckCircleOutlined style={{ color: '#52c41a' }} />} /></Card></Col>
          <Col span={6}><Card><Statistic title="Draft" value={productStats.draft} prefix={<EditOutlined />} /></Card></Col>
          <Col span={6}><Card><Statistic title="Total Subscriptions" value={productStats.totalSubs} prefix={<DollarCircleOutlined />} /></Card></Col>
        </Row>
      )}

      {activeTab === 'subscriptions' && (
        <Row gutter={16} style={{ marginBottom: 24 }}>
          <Col span={6}><Card><Statistic title="Total" value={subscriptionsData?.total || 0} prefix={<DollarCircleOutlined />} /></Card></Col>
          <Col span={6}><Card><Statistic title="Active" value={subscriptionStats.active} prefix={<CheckCircleOutlined style={{ color: '#52c41a' }} />} /></Card></Col>
          <Col span={6}><Card><Statistic title="Pending" value={subscriptionStats.pending} prefix={<ClockCircleOutlined />} /></Card></Col>
          <Col span={6}><Card><Statistic title="Expired/Cancelled" value={subscriptionStats.expired} prefix={<ExclamationCircleOutlined style={{ color: '#ff4d4f' }} />} /></Card></Col>
        </Row>
      )}

      {activeTab === 'developers' && (
        <Row gutter={16} style={{ marginBottom: 24 }}>
          <Col span={6}><Card><Statistic title="Total Developers" value={developersData?.total || 0} prefix={<TeamOutlined />} /></Card></Col>
          <Col span={6}><Card><Statistic title="Active" value={developerStats.active} prefix={<CheckCircleOutlined style={{ color: '#52c41a' }} />} /></Card></Col>
          <Col span={6}><Card><Statistic title="Verified" value={developerStats.verified} prefix={<SafetyCertificateOutlined />} /></Card></Col>
          <Col span={6}><Card><Statistic title="Total Subscriptions" value={developerStats.totalSubs} prefix={<DollarCircleOutlined />} /></Card></Col>
        </Row>
      )}

      {/* Filters */}
      {activeTab === 'products' && (
        <Card style={{ marginBottom: 16 }}>
          <Form layout="inline" onValuesChange={setProductFilters} initialValues={productFilters}>
            <Form.Item name="search" label="Search">
              <Input placeholder="Product name, slug" style={{ width: 250 }} allowClear prefix={<SearchOutlined />} />
            </Form.Item>
            <Form.Item name="status" label="Status">
              <Select placeholder="All Status" style={{ width: 150 }} allowClear>
                {Object.keys(statusColors).map(s => <Option key={s} value={s}>{s}</Option>)}
              </Select>
            </Form.Item>
          </Form>
        </Card>
      )}

      {activeTab === 'subscriptions' && (
        <Card style={{ marginBottom: 16 }}>
          <Form layout="inline" onValuesChange={setSubscriptionFilters} initialValues={subscriptionFilters}>
            <Form.Item name="search" label="Search">
              <Input placeholder="Product, Developer" style={{ width: 250 }} allowClear prefix={<SearchOutlined />} />
            </Form.Item>
            <Form.Item name="status" label="Status">
              <Select placeholder="All Status" style={{ width: 150 }} allowClear>
                {Object.keys(subscriptionStatusColors).map(s => <Option key={s} value={s}>{s}</Option>)}
              </Select>
            </Form.Item>
          </Form>
        </Card>
      )}

      {activeTab === 'developers' && (
        <Card style={{ marginBottom: 16 }}>
          <Form layout="inline" onValuesChange={setDeveloperFilters} initialValues={developerFilters}>
            <Form.Item name="search" label="Search">
              <Input placeholder="Name, Email, Company" style={{ width: 250 }} allowClear prefix={<SearchOutlined />} />
            </Form.Item>
            <Form.Item name="status" label="Status">
              <Select placeholder="All Status" style={{ width: 150 }} allowClear>
                {Object.keys(developerStatusColors).map(s => <Option key={s} value={s}>{s}</Option>)}
              </Select>
            </Form.Item>
          </Form>
        </Card>
      )}

      {/* Products Table */}
      {activeTab === 'products' && (
        <Card>
          {productsLoading ? <Spin size="large" style={{ padding: 48 }} /> : (
            <Table
              columns={productColumns}
              dataSource={productsData?.data || []}
              pagination={{
                current: productFilters.page || 1,
                pageSize: productFilters.limit || 20,
                total: productsData?.total || 0,
                showSizeChanger: true,
                showTotal: (total) => `Total ${total} products`,
                onChange: (page) => setProductFilters(prev => ({ ...prev, page })),
                onShowSizeChange: (_, size) => setProductFilters(prev => ({ ...prev, limit: size, page: 1 })),
              }}
              rowKey="id"
              bordered
              size="middle"
            />
          )}
        </Card>
      )}

      {/* Subscriptions Table */}
      {activeTab === 'subscriptions' && (
        <Card>
          {subscriptionsLoading ? <Spin size="large" style={{ padding: 48 }} /> : (
            <Table
              columns={subscriptionColumns}
              dataSource={subscriptionsData?.data || []}
              pagination={{
                current: subscriptionFilters.page || 1,
                pageSize: subscriptionFilters.limit || 20,
                total: subscriptionsData?.total || 0,
                showSizeChanger: true,
                showTotal: (total) => `Total ${total} subscriptions`,
                onChange: (page) => setSubscriptionFilters(prev => ({ ...prev, page })),
                onShowSizeChange: (_, size) => setSubscriptionFilters(prev => ({ ...prev, limit: size, page: 1 })),
              }}
              rowKey="id"
              bordered
              size="middle"
            />
          )}
        </Card>
      )}

      {/* Developers Table */}
      {activeTab === 'developers' && (
        <Card>
          {developersLoading ? <Spin size="large" style={{ padding: 48 }} /> : (
            <Table
              columns={developerColumns}
              dataSource={developersData?.data || []}
              pagination={{
                current: developerFilters.page || 1,
                pageSize: developerFilters.limit || 20,
                total: developersData?.total || 0,
                showSizeChanger: true,
                showTotal: (total) => `Total ${total} developers`,
                onChange: (page) => setDeveloperFilters(prev => ({ ...prev, page })),
                onShowSizeChange: (_, size) => setDeveloperFilters(prev => ({ ...prev, limit: size, page: 1 })),
              }}
              rowKey="id"
              bordered
              size="middle"
            />
          )}
        </Card>
      )}

      {/* Analytics Tab */}
      {activeTab === 'analytics' && (
        <Card>
          <div style={{ padding: 24 }}>
            <Title level={3} style={{ marginBottom: 16 }}>Developer Platform Analytics</Title>
            <Row gutter={16} style={{ marginBottom: 24 }}>
              <Col span={6}><Card><Statistic title="Total API Calls" value="2.4M" prefix={<TrendingUpOutlined />} /></Card></Col>
              <Col span={6}><Card><Statistic title="Avg Latency" value="142ms" prefix={<ClockCircleOutlined />} /></Card></Col>
              <Col span={6}><Card><Statistic title="Error Rate" value="0.12%" prefix={<ExclamationCircleOutlined />} /></Card></Col>
              <Col span={6}><Card><Statistic title="Active Developers" value="1,234" prefix={<TeamOutlined />} /></Card></Col>
            </Row>
            <Divider style={{ margin: '24 0' }} />
            <Row gutter={16}>
              <Col span={12}><Card title="API Calls Trend (30 Days)" style={{ height: 300 }}><div style={{ height: 250, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#999' }}>Chart - API Calls Over Time</div></Card></Col>
              <Col span={12}><Card title="Error Rate by Endpoint" style={{ height: 300 }}><div style={{ height: 250, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#999' }}>Chart - Error Rate Distribution</div></Card></Col>
            </Row>
            <Divider style={{ margin: '24 0' }} />
            <Row gutter={16}>
              <Col span={12}><Card title="Top Products by Usage"><Table dataSource={productsData?.data?.slice(0, 10) || []} columns={[{ title: 'Product', dataIndex: 'name', key: 'name' }, { title: 'Requests', dataIndex: 'stats', key: 'requests', render: (s: any) => Number(s?.total_requests || 0).toLocaleString() }, { title: 'Subscriptions', dataIndex: 'stats', key: 'subs', render: (s: any) => s?.total_subscriptions || 0 }]} size="small" pagination={false} /></Card></Col>
              <Col span={12}><Card title="Revenue by Plan"><Table dataSource={subscriptionsData?.data?.slice(0, 10) || []} columns={[{ title: 'Plan', dataIndex: 'plan_name', key: 'plan_name' }, { title: 'Subscriptions', dataIndex: 'id', key: 'count', render: () => '1' }, { title: 'Status', dataIndex: 'status', key: 'status', render: (s: string) => <Tag color={subscriptionStatusColors[s] || 'default'}>{s}</Tag> }]} size="small" pagination={false} /></Card></Col>
            </Row>
          </div>
        </Card>
      )}

      {activeTab === 'settings' && (
        <Card>
          <div style={{ padding: 24 }}>
            <Title level={3} style={{ marginBottom: 16 }}>Platform Settings</Title>
            <Form layout="vertical" style={{ maxWidth: 600 }}>
              <Form.Item name="platform_name" label="Platform Name"><Input placeholder="IndNet API Platform" /></Form.Item>
              <Form.Item name="platform_description" label="Description"><TextArea rows={3} placeholder="Platform description for developers" /></Form.Item>
              <Divider />
              <Form.Item name="default_rate_limit" label="Default Rate Limit (req/min)"><InputNumber min={1} max={10000} placeholder="60" /></Form.Item>
              <Form.Item name="default_daily_limit" label="Default Daily Limit"><InputNumber min={100} max={1000000} placeholder="10000" /></Form.Item>
              <Form.Item name="enable_sandbox" label="Enable Sandbox Environment" valuePropName="checked"><Switch /></Form.Item>
              <Form.Item name="require_approval" label="Require Manual Approval for Subscriptions" valuePropName="checked"><Switch /></Form.Item>
              <Form.Item name="webhook_url" label="Webhook URL for Events"><Input placeholder="https://your-domain.com/webhooks" /></Form.Item>
              <Divider />
              <Form.Item name="oauth_providers" label="OAuth Providers (JSON)"><TextArea rows={4} placeholder='[{"name": "Google", "client_id": "***", "enabled": true}]' /></Form.Item>
              <Divider />
              <Button type="primary" htmlType="submit">Save Settings</Button>
            </Form>
          </div>
        </Card>
      )}

      {/* Product View Modal */}
      {selectedProduct && (
        <Modal
          title={selectedProduct.name}
          open={!!selectedProduct}
          onCancel={() => setSelectedProduct(null)}
          width={1000}
          footer={null}
        >
          <Tabs activeKey={activeProductTab} onChange={setActiveProductTab}>
            <TabPane tab="Overview" key="overview">
              <Form layout="vertical" style={{ padding: 24 }} colon={false}>
                <Row gutter={16}>
                  <Col span={12}><Form.Item label="Slug"><Text strong>{selectedProduct.slug}</Text></Form.Item></Col>
                  <Col span={12}><Form.Item label="Status"><Tag color={statusColors[selectedProduct.status] || 'default'}>{selectedProduct.status}</Tag></Form.Item></Col>
                  <Col span={12}><Form.Item label="Visibility"><Tag color={selectedProduct.visibility === 'public' ? 'green' : selectedProduct.visibility === 'private' ? 'default' : 'blue'}>{selectedProduct.visibility}</Tag></Form.Item></Col>
                  <Col span={12}><Form.Item label="Category"><Text>{selectedProduct.category}</Text></Form.Item></Col>
                  <Col span={12}><Form.Item label="Pricing"><Tag color={pricingColors[selectedProduct.pricing_model] || 'default'}>{selectedProduct.pricing_model}</Tag></Form.Item></Col>
                  <Col span={12}><Form.Item label="Version"><Text>{selectedProduct.version}</Text></Form.Item></Col>
                  <Col span={12}><Form.Item label="Auth Methods"><Space direction="vertical" size="small">{selectedProduct.auth_methods.map(m => <Tag key={m} color="blue">{m.toUpperCase()}</Tag>)}</Space></Form.Item></Col>
                  <Col span={12}><Form.Item label="Sandbox"><Tag color={selectedProduct.sandbox_enabled ? 'green' : 'default'}>{selectedProduct.sandbox_enabled ? 'Enabled' : 'Disabled'}</Tag></Form.Item></Col>
                  <Col span={12}><Form.Item label="Total Subscriptions"><Text strong>{selectedProduct.stats.total_subscriptions}</Text></Form.Item></Col>
                  <Col span={12}><Form.Item label="Total Requests"><Text strong>{selectedProduct.stats.total_requests.toLocaleString()}</Text></Form.Item></Col>
                  <Col span={12}><Form.Item label="Avg Latency"><Text>{selectedProduct.stats.avg_latency_ms}ms</Text></Form.Item></Col>
                  <Col span={12}><Form.Item label="Error Rate"><Text>{(selectedProduct.stats.error_rate * 100).toFixed(2)}%</Text></Form.Item></Col>
                  <Col span={24}><Form.Item label="Description"><Paragraph>{selectedProduct.description}</Paragraph></Form.Item></Col>
                  <Col span={24}><Form.Item label="Tags"><Space>{selectedProduct.tags.map(t => <Tag key={t} color="blue">{t}</Tag>)}</Space></Form.Item></Col>
                </Row>
              </Form>
            </TabPane>
            <TabPane tab="Pricing" key="pricing">
              <div style={{ padding: 24 }}>
                <Card title="Pricing Tiers">
                  <Table
                    dataSource={selectedProduct.pricing_tiers}
                    columns={[
                      { title: 'Plan', dataIndex: 'name', key: 'name' },
                      { title: 'Price', dataIndex: 'price', key: 'price', render: (v: number) => `${v} ${selectedProduct.pricing_tiers[0]?.currency || 'USD'}/${selectedProduct.pricing_tiers[0]?.interval || 'month'}` },
                      { title: 'Limits', dataIndex: 'limits', key: 'limits', render: (l: Record<string, number>) => Object.entries(l).map(([k, v]) => `${k}: ${v}`).join(', ') },
                    ]}
                    size="small"
                    pagination={false}
                  />
                </Card>
                <Card title="Rate Limits" style={{ marginTop: 16 }}>
                  <Row gutter={16}>
                    <Col span={6}><Statistic title="Per Minute" value={selectedProduct.rate_limits.requests_per_minute} /></Col>
                    <Col span={6}><Statistic title="Per Day" value={selectedProduct.rate_limits.requests_per_day} /></Col>
                    <Col span={6}><Statistic title="Per Month" value={selectedProduct.rate_limits.requests_per_month} /></Col>
                  </Row>
                </Card>
              </div>
            </TabPane>
            <TabPane tab="Endpoints" key="endpoints">
              <div style={{ padding: 24 }}>
                <Table
                  dataSource={selectedProduct.endpoints}
                  columns={[
                    { title: 'Method', dataIndex: 'method', key: 'method', width: 100, render: (m: string) => <Tag color={m === 'GET' ? 'green' : m === 'POST' ? 'blue' : m === 'PUT' ? 'orange' : 'red'}>{m}</Tag> },
                    { title: 'Path', dataIndex: 'path', key: 'path', width: 250 },
                    { title: 'Summary', dataIndex: 'summary', key: 'summary' },
                    { title: 'Description', dataIndex: 'description', key: 'description' },
                  ]}
                  size="small"
                  pagination={false}
                />
              </div>
            </TabPane>
            <TabPane tab="Webhooks" key="webhooks">
              <div style={{ padding: 24 }}>
                <Table
                  dataSource={selectedProduct.webhook_events}
                  columns={[
                    { title: 'Event', dataIndex: 'name', key: 'name', width: 200 },
                    { title: 'Description', dataIndex: 'description', key: 'description' },
                  ]}
                  size="small"
                  pagination={false}
                />
              </div>
            </TabPane>
            <TabPane tab="Subscriptions" key="subscriptions">
              <div style={{ padding: 24 }}>
                <Statistic title="Total Subscriptions" value={selectedProduct.stats.total_subscriptions} prefix={<DollarCircleOutlined />} style={{ marginBottom: 16, display: 'block' }} />
                <Table
                  dataSource={subscriptionsData?.data?.filter(s => s.product_id === selectedProduct.id) || []}
                  columns={[
                    { title: 'Developer', dataIndex: 'developer_name', key: 'developer_name', width: 180 },
                    { title: 'Plan', dataIndex: 'plan_name', key: 'plan_name', width: 150 },
                    { title: 'Status', dataIndex: 'status', key: 'status', width: 110, render: (s: string) => <Tag color={subscriptionStatusColors[s] || 'default'}>{s}</Tag> },
                    { title: 'API Keys', dataIndex: 'api_keys', key: 'api_keys', width: 100, render: (k: any[]) => k.length, align: 'center' },
                    { title: 'Usage', dataIndex: 'usage', key: 'usage', width: 150, render: (u: any) => `${u.requests_this_month}/${u.requests_limit}`, align: 'right' },
                  ]}
                  size="small"
                  pagination={false}
                />
              </div>
            </TabPane>
          </Tabs>
        </Modal>
      )}

      {/* Subscription View Modal */}
      {selectedSubscription && (
        <Modal
          title={`${selectedSubscription.product_name} - ${selectedSubscription.developer_name}`}
          open={!!selectedSubscription}
          onCancel={() => setSelectedSubscription(null)}
          width={900}
        >
          <Tabs defaultActiveKey="details">
            <TabPane tab="Details" key="details">
              <Form layout="vertical" style={{ padding: 24 }} colon={false}>
                <Row gutter={16}>
                  <Col span={12}><Form.Item label="Subscription ID"><Text>{selectedSubscription.id}</Text></Form.Item></Col>
                  <Col span={12}><Form.Item label="Status"><Tag color={subscriptionStatusColors[selectedSubscription.status] || 'default'}>{selectedSubscription.status}</Tag></Form.Item></Col>
                  <Col span={12}><Form.Item label="Plan"><Text>{selectedSubscription.plan_name}</Text></Form.Item></Col>
                  <Col span={12}><Form.Item label="Period"><Text>{format(new Date(selectedSubscription.current_period_start), 'MMM d')} - {format(new Date(selectedSubscription.current_period_end), 'MMM d, yyyy')}</Text></Form.Item></Col>
                  <Col span={12}><Form.Item label="Developer"><Text>{selectedSubscription.developer_name} ({selectedSubscription.developer_email})</Text></Form.Item></Col>
                  <Col span={12}><Form.Item label="Usage"><Text>{Number(selectedSubscription.usage?.requests_this_month || 0).toLocaleString()} / {Number(selectedSubscription.usage?.requests_limit || 0).toLocaleString()}</Text></Form.Item></Col>
                  <Col span={12}><Form.Item label="Trial Ends"><Text>{selectedSubscription.trial_end ? format(new Date(selectedSubscription.trial_end), 'MMM d, yyyy') : 'No trial'}</Text></Form.Item></Col>
                </Row>
              </Form>
            </TabPane>
            <TabPane tab="API Keys" key="keys">
              <div style={{ padding: 24 }}>
                <Space style={{ marginBottom: 16 }}>
                  <Button type="primary" icon={<PlusOutlined />}>Create API Key</Button>
                </Space>
                <Table
                  dataSource={selectedSubscription.api_keys}
                  columns={[
                    { title: 'Name', dataIndex: 'name', key: 'name' },
                    { title: 'Prefix', dataIndex: 'key_prefix', key: 'key_prefix' },
                    { title: 'Scopes', dataIndex: 'scopes', key: 'scopes', render: (s: string[]) => <Space direction="vertical" size="small">{s.map(scope => <Tag key={scope} color="blue">{scope}</Tag>)}</Space> },
                    { title: 'Status', dataIndex: 'status', key: 'status', render: (s: string) => <Tag color={s === 'active' ? 'green' : s === 'revoked' ? 'red' : 'orange'}>{s}</Tag> },
                    { title: 'Last Used', dataIndex: 'last_used_at', key: 'last_used_at', render: (d: string) => d ? format(new Date(d), 'MMM d, yyyy HH:mm') : 'Never' },
                    { title: 'Expires', dataIndex: 'expires_at', key: 'expires_at', render: (d: string) => d ? format(new Date(d), 'MMM d, yyyy') : 'Never' },
                    { title: 'Created', dataIndex: 'created_at', key: 'created_at', render: (d: string) => format(new Date(d), 'MMM d, yyyy') },
                  ]}
                  size="small"
                  pagination={false}
                />
              </div>
            </TabPane>
          </Tabs>
        </Modal>
      )}

      {/* Developer View Modal */}
      {selectedDeveloper && (
        <Modal
          title={selectedDeveloper.name}
          open={!!selectedDeveloper}
          onCancel={() => setSelectedDeveloper(null)}
          width={800}
        >
          <Tabs defaultActiveKey="profile">
            <TabPane tab="Profile" key="profile">
              <Form layout="vertical" style={{ padding: 24 }} colon={false}>
                <Row gutter={16}>
                  <Col span={12}><Form.Item label="Email"><Text>{selectedDeveloper.email}</Text></Form.Item></Col>
                  <Col span={12}><Form.Item label="Company"><Text>{selectedDeveloper.company || 'N/A'}</Text></Form.Item></Col>
                  <Col span={12}><Form.Item label="Website"><Text>{selectedDeveloper.website || 'N/A'}</Text></Form.Item></Col>
                  <Col span={12}><Form.Item label="Status"><Tag color={developerStatusColors[selectedDeveloper.status] || 'default'}>{selectedDeveloper.status}</Tag></Form.Item></Col>
                  <Col span={12}><Form.Item label="Verified"><Text>{selectedDeveloper.verified ? 'Yes' : 'No'}</Text></Form.Item></Col>
                  <Col span={12}><Form.Item label="Joined"><Text>{format(new Date(selectedDeveloper.created_at), 'MMM d, yyyy')}</Text></Form.Item></Col>
                  <Col span={12}><Form.Item label="Subscriptions"><Text strong>{selectedDeveloper.subscriptions_count}</Text></Form.Item></Col>
                  <Col span={12}><Form.Item label="API Keys"><Text strong>{selectedDeveloper.api_keys_count}</Text></Form.Item></Col>
                  <Col span={12}><Form.Item label="Total Requests"><Text strong>{selectedDeveloper.total_requests.toLocaleString()}</Text></Form.Item></Col>
                </Row>
              </Form>
            </TabPane>
            <TabPane tab="Subscriptions" key="subscriptions">
              <div style={{ padding: 24 }}>
                <Table
                  dataSource={subscriptionsData?.data?.filter(s => s.developer_id === selectedDeveloper.id) || []}
                  columns={[
                    { title: 'Product', dataIndex: 'product_name', key: 'product_name', width: 180 },
                    { title: 'Plan', dataIndex: 'plan_name', key: 'plan_name', width: 150 },
                    { title: 'Status', dataIndex: 'status', key: 'status', width: 110, render: (s: string) => <Tag color={subscriptionStatusColors[s] || 'default'}>{s}</Tag> },
                    { title: 'Period', dataIndex: 'period', key: 'period', width: 200, render: (_, r: Subscription) => `${format(new Date(r.current_period_start), 'MMM d')} - ${format(new Date(r.current_period_end), 'MMM d, yyyy')}` },
                    { title: 'Usage', dataIndex: 'usage', key: 'usage', width: 150, render: (u: any) => `${Number(u?.requests_this_month || 0).toLocaleString()} / ${Number(u?.requests_limit || 0).toLocaleString()}`, align: 'right' },
                  ]}
                  size="small"
                  pagination={false}
                />
              </div>
            </TabPane>
          </Tabs>
        </Modal>
      )}

      {/* Create/Edit Product Modal */}
      <Modal
        title="Create Subscription"
        open={subscriptionModalVisible}
        onCancel={() => { setSubscriptionModalVisible(false); subscriptionForm.resetFields(); }}
        onOk={() => subscriptionForm.validateFields().then((values) => createSubscriptionMutation.mutate({
          ...values,
          current_period_start: new Date().toISOString(),
          current_period_end: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
          cancel_at_period_end: false,
          api_keys: [],
          usage: { requests_this_month: 0, requests_limit: 1000, bandwidth_mb: 0 },
          metadata: {},
        })).catch(() => {})}
        confirmLoading={createSubscriptionMutation.isPending}
      >
        <Form form={subscriptionForm} layout="vertical">
          <Form.Item name="product_name" label="Product" rules={[{ required: true }]}><Input /></Form.Item>
          <Form.Item name="developer_name" label="Developer name" rules={[{ required: true }]}><Input /></Form.Item>
          <Form.Item name="developer_email" label="Developer email" rules={[{ required: true, type: 'email' }]}><Input /></Form.Item>
          <Form.Item name="plan_name" label="Plan" rules={[{ required: true }]}><Input /></Form.Item>
          <Form.Item name="status" label="Status" initialValue="pending"><Select><Option value="pending">Pending</Option><Option value="active">Active</Option></Select></Form.Item>
        </Form>
      </Modal>

      <Modal
        title="Invite Developer"
        open={inviteModalVisible}
        onCancel={() => { setInviteModalVisible(false); inviteForm.resetFields(); }}
        onOk={() => inviteForm.validateFields().then((values) => inviteDeveloperMutation.mutate({
          name: values.name,
          email: values.email,
          company: values.company,
          website: values.website,
        })).catch(() => {})}
        confirmLoading={inviteDeveloperMutation.isPending}
        okText="Send invite"
      >
        <Form form={inviteForm} layout="vertical">
          <Form.Item name="name" label="Name" rules={[{ required: true, message: 'Enter the developer name' }]}><Input /></Form.Item>
          <Form.Item name="email" label="Email" rules={[{ required: true, type: 'email', message: 'Enter a valid email address' }]}><Input /></Form.Item>
          <Form.Item name="company" label="Company"><Input /></Form.Item>
          <Form.Item name="website" label="Website"><Input /></Form.Item>
        </Form>
      </Modal>

      {/* Create/Edit Product Modal */}
      <Modal
        title={editingProduct ? 'Edit API Product' : 'Create API Product'}
        open={modalVisible}
        onCancel={() => { setModalVisible(false); setEditingProduct(null); }}
        width={900}
        footer={[
          <Button key="back" onClick={() => { setModalVisible(false); setEditingProduct(null); }}>Cancel</Button>,
          <Button key="submit" type="primary" loading={createProductMutation.isPending || updateProductMutation.isPending} onClick={() => form.validateFields().then(handleSubmit).catch(() => {})}>
            {editingProduct ? 'Update' : 'Create'}
          </Button>,
        ]}
      >
        <Form form={form} layout="vertical" initialValues={editingProduct || { status: 'draft', visibility: 'private', pricing_model: 'free', sandbox_enabled: true, auth_methods: ['api_key'], tags: [] }}>
          <Tabs defaultActiveKey="basic">
            <TabPane tab="Basic Info" key="basic" style={{ padding: 16 }}>
              <Row gutter={16}>
                <Col span={12}><Form.Item name="name" label="Product Name" rules={[{ required: true }]}><Input placeholder="Product Name" /></Form.Item></Col>
                <Col span={12}><Form.Item name="slug" label="Slug (URL)" rules={[{ required: true }]}><Input placeholder="auto-generated" disabled={!editingProduct} /></Form.Item></Col>
                <Col span={12}><Form.Item name="description" label="Description"><TextArea rows={3} placeholder="Product description for developers" /></Form.Item></Col>
                <Col span={12}><Form.Item name="version" label="Version" rules={[{ required: true }]}><Input placeholder="1.0.0" /></Form.Item></Col>
                <Col span={12}><Form.Item name="status" label="Status"><Select placeholder="Select Status"><Option value="draft">Draft</Option><Option value="published">Published</Option></Select></Form.Item></Col>
                <Col span={12}><Form.Item name="visibility" label="Visibility"><Select placeholder="Select Visibility"><Option value="public">Public</Option><Option value="private">Private</Option><Option value="partner">Partner</Option></Select></Form.Item></Col>
                <Col span={12}><Form.Item name="category" label="Category"><Input placeholder="Category (e.g., payments, logistics)" /></Form.Item></Col>
                <Col span={12}><Form.Item name="tags" label="Tags"><Select mode="tags" placeholder="Add tags" style={{ width: '100%' }}><Option value="payments">Payments</Option><Option value="logistics">Logistics</Option><Option value="analytics">Analytics</Option><Option value="communication">Communication</Option></Select></Form.Item></Col>
                <Col span={24}><Form.Item name="documentation_url" label="Documentation URL"><Input placeholder="https://docs.example.com" /></Form.Item></Col>
                <Col span={24}><Form.Item name="terms_url" label="Terms of Service URL"><Input placeholder="https://example.com/terms" /></Form.Item></Col>
              </Row>
            </TabPane>
            <TabPane tab="Pricing" key="pricing" style={{ padding: 16 }}>
              <Form.Item name="pricing_model" label="Pricing Model"><Select placeholder="Select Model"><Option value="free">Free</Option><Option value="freemium">Freemium</Option><Option value="subscription">Subscription</Option><Option value="usage">Usage-based</Option><Option value="tiered">Tiered</Option></Select></Form.Item>
              <Form.Item name="pricing_tiers" label="Pricing Tiers (JSON)"><TextArea rows={5} placeholder='[{"name": "Starter", "price": 0, "currency": "USD", "interval": "month", "limits": {"requests": 1000}}]' /></Form.Item>
            </TabPane>
            <TabPane tab="Rate Limits" key="limits" style={{ padding: 16 }}>
              <Form.Item name="rate_limits" label="Rate Limits (JSON)"><TextArea rows={3} placeholder='{"requests_per_minute": 60, "requests_per_day": 10000, "requests_per_month": 100000}' /></Form.Item>
            </TabPane>
            <TabPane tab="Authentication" key="auth" style={{ padding: 16 }}>
              <Form.Item name="auth_methods" label="Auth Methods"><Select mode="multiple" placeholder="Select Methods"><Option value="api_key">API Key</Option><Option value="oauth2">OAuth 2.0</Option><Option value="jwt">JWT</Option><Option value="basic">Basic Auth</Option></Select></Form.Item>
              <Form.Item name="scopes" label="Scopes (JSON)"><TextArea rows={4} placeholder='[{"name": "read", "description": "Read access"}, {"name": "write", "description": "Write access"}]' /></Form.Item>
            </TabPane>
            <TabPane tab="Endpoints" key="endpoints" style={{ padding: 16 }}>
              <Form.Item name="endpoints" label="Endpoints (JSON)"><TextArea rows={6} placeholder='[{"path": "/products", "method": "GET", "summary": "List products", "description": "Returns paginated list of products"}]' /></Form.Item>
            </TabPane>
            <TabPane tab="Webhooks" key="webhooks" style={{ padding: 16 }}>
              <Form.Item name="webhook_events" label="Webhook Events (JSON)"><TextArea rows={4} placeholder='[{"name": "product.created", "description": "Product created"}]' /></Form.Item>
            </TabPane>
            <TabPane tab="Sandbox" key="sandbox" style={{ padding: 16 }}>
              <Form.Item name="sandbox_enabled" label="Enable Sandbox" valuePropName="checked"><Switch /></Form.Item>
            </TabPane>
          </Tabs>
        </Form>
      </Modal>
    </Content>
  );
}
