'use client';

import { useState, useEffect } from 'react';
import { Layout, Card, Table, Button, Tag, Input, Select, Tabs, Modal, Form, Space, Typography, Row, Col, Statistic, Badge, Alert, Divider, Image, Rate, Popover, TextArea, InputNumber, Spin, DatePicker } from 'antd';
import { PlusOutlined, EditOutlined, EyeOutlined, SearchOutlined, DownloadOutlined, ExclamationCircleOutlined, CheckCircleOutlined, ClockCircleOutlined, AlertOutlined, GavelOutlined, ShoppingCartOutlined, UserGroupAddOutlined, DollarCircleOutlined, TrendingUpOutlined, DownOutlined, UpOutlined, MedalOutlined, ThunderboltOutlined, UserOutlined } from '@ant-design/icons';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/lib/api-client';
import { format, formatDistanceToNow } from 'date-fns';

const { Title, Text, Paragraph } = Typography;
const { TabPane } = Tabs;
const { Option } = Select;
const { Content } = Layout;

interface Auction {
  id: string;
  auction_number: string;
  title: string;
  description?: string;
  type: 'english' | 'dutch' | 'sealed_bid' | 'vickrey' | 'reverse' | 'penny';
  status: 'draft' | 'scheduled' | 'live' | 'paused' | 'ended' | 'cancelled' | 'settled' | 'disputed';
  product_id: string;
  product_name?: string;
  supplier_id?: string;
  starting_price: number;
  reserve_price?: number;
  buy_now_price?: number;
  current_price: number;
  min_increment?: number;
  quantity: number;
  lot_size: number;
  start_time: string;
  end_time: string;
  extension_minutes?: number;
  extension_count: number;
  max_extensions: number;
  winner_id?: string;
  winning_price?: number;
  total_bids: number;
  unique_bidders: number;
  created_at: string;
  updated_at: string;
}

interface GroupBuy {
  id: string;
  group_buy_number: string;
  title: string;
  description?: string;
  product_id: string;
  product_name?: string;
  supplier_id?: string;
  status: 'forming' | 'active' | 'success' | 'failed' | 'cancelled';
  min_quantity: number;
  target_quantity: number;
  current_quantity: number;
  unit_price: number;
  tiered_pricing: Array<{ min_qty: number; price: number }>;
  start_time: string;
  end_time: string;
  participant_count: number;
  created_at: string;
  updated_at: string;
}

interface DynamicPricingRule {
  id: string;
  name: string;
  type: 'volume_discount' | 'time_based' | 'demand_based' | 'competitor_based' | 'inventory_based' | 'loyalty_based' | 'custom';
  status: 'draft' | 'active' | 'paused' | 'archived';
  conditions: Record<string, any>;
  actions: Array<{ type: 'discount' | 'surcharge' | 'fixed_price'; value: number; currency?: string }>;
  priority: number;
  start_date?: string;
  end_date?: string;
  applicable_products: string[];
  applicable_categories: string[];
  usage_count: number;
  created_at: string;
  updated_at: string;
}

interface MarketplaceFilters {
  status?: string;
  type?: string;
  search?: string;
  page?: number;
  limit?: number;
}

interface AuctionResponse {
  data: Auction[];
  total: number;
  page: number;
  limit: number;
}

interface GroupBuyResponse {
  data: GroupBuy[];
  total: number;
  page: number;
  limit: number;
}

interface PricingRuleResponse {
  data: DynamicPricingRule[];
  total: number;
  page: number;
  limit: number;
}

const typeLabels: Record<string, string> = {
  english: 'English (Ascending)',
  dutch: 'Dutch (Descending)',
  sealed_bid: 'Sealed Bid',
  vickrey: 'Vickrey (Second Price)',
  reverse: 'Reverse Auction',
  penny: 'Penny Auction',
};

const statusColors: Record<string, string> = {
  draft: 'default',
  scheduled: 'blue',
  live: 'green',
  paused: 'orange',
  ended: 'purple',
  cancelled: 'red',
  settled: 'blue',
  disputed: 'red',
};

const groupBuyStatusColors: Record<string, string> = {
  forming: 'blue',
  active: 'gold',
  success: 'green',
  failed: 'red',
  cancelled: 'default',
};

const pricingRuleStatusColors: Record<string, string> = {
  draft: 'default',
  active: 'green',
  paused: 'orange',
  archived: 'default',
};

export default function MarketplaceAdvancedPage() {
  const [activeTab, setActiveTab] = useState<'auctions' | 'group-buys' | 'pricing-rules'>('auctions');
  const [auctionFilters, setAuctionFilters] = useState<MarketplaceFilters>({ page: 1, limit: 20 });
  const [groupBuyFilters, setGroupBuyFilters] = useState<MarketplaceFilters>({ page: 1, limit: 20 });
  const [pricingRuleFilters, setPricingRuleFilters] = useState<MarketplaceFilters>({ page: 1, limit: 20 });
  const [selectedAuction, setSelectedAuction] = useState<Auction | null>(null);
  const [selectedGroupBuy, setSelectedGroupBuy] = useState<GroupBuy | null>(null);
  const [selectedPricingRule, setSelectedPricingRule] = useState<DynamicPricingRule | null>(null);
  const [modalVisible, setModalVisible] = useState(false);
  const [editingItem, setEditingItem] = useState<any>(null);
  const queryClient = useQueryClient();
  const [form] = Form.useForm();

  // Auctions
  const { data: auctionsData, isLoading: auctionsLoading } = useQuery({
    queryKey: ['auctions', auctionFilters],
    queryFn: async () => {
      const params = new URLSearchParams();
      Object.entries(auctionFilters).forEach(([k, v]) => v && params.append(k, String(v)));
      const res = await apiClient.get(`/private/marketplace-advanced/auctions?${params}`);
      return res.data as AuctionResponse;
    },
  });

  // Group Buys
  const { data: groupBuysData, isLoading: groupBuysLoading } = useQuery({
    queryKey: ['group-buys', groupBuyFilters],
    queryFn: async () => {
      const params = new URLSearchParams();
      Object.entries(groupBuyFilters).forEach(([k, v]) => v && params.append(k, String(v)));
      const res = await apiClient.get(`/private/marketplace-advanced/group-buys?${params}`);
      return res.data as GroupBuyResponse;
    },
  });

  // Pricing Rules
  const { data: pricingRulesData, isLoading: pricingRulesLoading } = useQuery({
    queryKey: ['pricing-rules', pricingRuleFilters],
    queryFn: async () => {
      const params = new URLSearchParams();
      Object.entries(pricingRuleFilters).forEach(([k, v]) => v && params.append(k, String(v)));
      const res = await apiClient.get(`/private/marketplace-advanced/pricing-rules?${params}`);
      return res.data as PricingRuleResponse;
    },
  });

  const createMutation = useMutation({
    mutationFn: (data: any) => {
      const endpoint = activeTab === 'auctions' ? '/private/marketplace-advanced/auctions' :
        activeTab === 'group-buys' ? '/private/marketplace-advanced/group-buys' :
        '/private/marketplace-advanced/pricing-rules';
      return apiClient.post(endpoint, data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [activeTab] });
      setModalVisible(false);
      setEditingItem(null);
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: any }) => {
      const endpoint = activeTab === 'auctions' ? `/private/marketplace-advanced/auctions/${id}` :
        activeTab === 'group-buys' ? `/private/marketplace-advanced/group-buys/${id}` :
        `/private/marketplace-advanced/pricing-rules/${id}`;
      return apiClient.put(endpoint, data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [activeTab] });
      setModalVisible(false);
      setEditingItem(null);
    },
  });

  const handleNew = () => {
    setEditingItem(null);
    setModalVisible(true);
  };

  const handleEdit = (item: any) => {
    setEditingItem(item);
    setModalVisible(true);
  };

  const handleView = (item: any) => {
    if (activeTab === 'auctions') setSelectedAuction(item);
    else if (activeTab === 'group-buys') setSelectedGroupBuy(item);
    else setSelectedPricingRule(item);
  };

  const handleSubmit = (values: any) => {
    if (editingItem) {
      updateMutation.mutate({ id: editingItem.id, data: values });
    } else {
      createMutation.mutate(values);
    }
  };

  const auctionColumns = [
    { title: 'Auction #', dataIndex: 'auction_number', key: 'auction_number', width: 140 },
    { title: 'Title', dataIndex: 'title', key: 'title', width: 200 },
    { title: 'Type', dataIndex: 'type', key: 'type', width: 150, render: (t: string) => <Tag color="blue">{typeLabels[t] || t}</Tag> },
    { title: 'Product', dataIndex: 'product_name', key: 'product_name', width: 150 },
    { title: 'Status', dataIndex: 'status', key: 'status', width: 120, render: (s: string) => <Tag color={statusColors[s] || 'default'}>{s}</Tag> },
    { title: 'Start Price', dataIndex: 'starting_price', key: 'starting_price', width: 120, render: (v: number) => `₹${v.toLocaleString()}`, align: 'right' },
    { title: 'Current', dataIndex: 'current_price', key: 'current_price', width: 120, render: (v: number) => <strong>₹{v.toLocaleString()}</strong>, align: 'right' },
    { title: 'Reserve', dataIndex: 'reserve_price', key: 'reserve_price', width: 120, render: (v: number) => v ? `₹${v.toLocaleString()}` : '-', align: 'right' },
    { title: 'Bids', dataIndex: 'total_bids', key: 'total_bids', width: 80, render: (v: number) => <span>{v} bids</span>, align: 'center' },
    { title: 'Bidders', dataIndex: 'unique_bidders', key: 'unique_bidders', width: 80, align: 'center' },
    { title: 'Time Left', dataIndex: 'end_time', key: 'end_time', width: 130, render: (d: string) => {
      const diff = new Date(d).getTime() - Date.now();
      if (diff <= 0) return <Tag color="red">Ended</Tag>;
      const hours = Math.floor(diff / (1000 * 60 * 60));
      const mins = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
      return hours > 0 ? `${hours}h ${mins}m` : `${mins}m`;
    }},
    { title: 'Actions', key: 'actions', width: 160, fixed: 'right', render: (_: any, record: Auction) => (
      <Space>
        <Button type="link" icon={<EyeOutlined />} onClick={() => handleView(record)}>View</Button>
        <Button type="link" icon={<EditOutlined />} onClick={() => handleEdit(record)}>Edit</Button>
        <Button type="link" icon={<GavelOutlined />} onClick={() => handleView(record)}>Bids</Button>
      </Space>
    )},
  ];

  const groupBuyColumns = [
    { title: 'Group Buy #', dataIndex: 'group_buy_number', key: 'group_buy_number', width: 140 },
    { title: 'Title', dataIndex: 'title', key: 'title', width: 200 },
    { title: 'Product', dataIndex: 'product_name', key: 'product_name', width: 150 },
    { title: 'Status', dataIndex: 'status', key: 'status', width: 120, render: (s: string) => <Tag color={groupBuyStatusColors[s] || 'default'}>{s}</Tag> },
    { title: 'Progress', dataIndex: 'current_quantity', key: 'current_quantity', width: 150, render: (v: number, record: GroupBuy) => (
      <div style={{ width: '100%' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
          <span>{v} / {record.target_quantity}</span>
          <span>{((v / record.target_quantity) * 100).toFixed(1)}%</span>
        </div>
        <div style={{ height: 6, background: '#f0f0f0', borderRadius: 3, overflow: 'hidden' }}>
          <div style={{ width: `${Math.min((v / record.target_quantity) * 100, 100)}%`, height: '100%', background: v >= record.target_quantity ? '#52c41a' : '#1890ff', transition: 'width 0.3s' }} />
        </div>
      </div>
    )},
    { title: 'Min/Target', dataIndex: 'min_quantity', key: 'min_quantity', width: 120, render: (v: number, record: GroupBuy) => `${v} / ${record.target_quantity}`, align: 'center' },
    { title: 'Unit Price', dataIndex: 'unit_price', key: 'unit_price', width: 120, render: (v: number) => `₹${v.toLocaleString()}`, align: 'right' },
    { title: 'Participants', dataIndex: 'participant_count', key: 'participant_count', width: 100, align: 'center' },
    { title: 'Time Left', dataIndex: 'end_time', key: 'end_time', width: 130, render: (d: string) => {
      const diff = new Date(d).getTime() - Date.now();
      if (diff <= 0) return <Tag color="red">Ended</Tag>;
      const hours = Math.floor(diff / (1000 * 60 * 60));
      const mins = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
      return hours > 0 ? `${hours}h ${mins}m` : `${mins}m`;
    }},
    { title: 'Actions', key: 'actions', width: 160, fixed: 'right', render: (_: any, record: GroupBuy) => (
      <Space>
        <Button type="link" icon={<EyeOutlined />} onClick={() => handleView(record)}>View</Button>
        <Button type="link" icon={<EditOutlined />} onClick={() => handleEdit(record)}>Edit</Button>
      </Space>
    )},
  ];

  const pricingRuleColumns = [
    { title: 'Name', dataIndex: 'name', key: 'name', width: 180 },
    { title: 'Type', dataIndex: 'type', key: 'type', width: 150, render: (t: string) => <Tag color="blue">{t.replace('_', ' ')}</Tag> },
    { title: 'Status', dataIndex: 'status', key: 'status', width: 110, render: (s: string) => <Tag color={pricingRuleStatusColors[s] || 'default'}>{s}</Tag> },
    { title: 'Priority', dataIndex: 'priority', key: 'priority', width: 80, align: 'center' },
    { title: 'Conditions', dataIndex: 'conditions', key: 'conditions', width: 200, render: (c: Record<string, any>) => <Text type="secondary">{JSON.stringify(c).substring(0, 50)}...</Text> },
    { title: 'Actions', dataIndex: 'actions', key: 'actions', width: 150, render: (a: Array<any>) => (
      <Space direction="vertical" size="small">
        {a.map((action, i) => (
          <Badge key={i} color={action.type === 'discount' ? 'green' : action.type === 'surcharge' ? 'red' : 'blue'} text={action.type} />
        ))}
      </Space>
    )},
    { title: 'Products', dataIndex: 'applicable_products', key: 'applicable_products', width: 100, render: (p: string[]) => `${p.length} products`, align: 'center' },
    { title: 'Usage', dataIndex: 'usage_count', key: 'usage_count', width: 80, align: 'center' },
    { title: 'Valid Until', dataIndex: 'end_date', key: 'end_date', width: 130, render: (d: string) => d ? format(new Date(d), 'dd MMM yyyy') : 'No expiry' },
    { title: 'Actions', key: 'actions', width: 160, fixed: 'right', render: (_: any, record: DynamicPricingRule) => (
      <Space>
        <Button type="link" icon={<EyeOutlined />} onClick={() => handleView(record)}>View</Button>
        <Button type="link" icon={<EditOutlined />} onClick={() => handleEdit(record)}>Edit</Button>
      </Space>
    )},
  ];

  const getAuctionStats = () => {
    if (!auctionsData?.data) return { total: 0, live: 0, ended: 0, totalBids: 0 };
    return auctionsData.data.reduce((acc, a) => {
      acc.total++;
      if (a.status === 'live') acc.live++;
      if (a.status === 'ended' || a.status === 'settled') acc.ended++;
      acc.totalBids += a.total_bids;
      return acc;
    }, { total: 0, live: 0, ended: 0, totalBids: 0 });
  };

  const getGroupBuyStats = () => {
    if (!groupBuysData?.data) return { total: 0, active: 0, successful: 0, totalParticipants: 0 };
    return groupBuysData.data.reduce((acc, g) => {
      acc.total++;
      if (g.status === 'active' || g.status === 'forming') acc.active++;
      if (g.status === 'success') acc.successful++;
      acc.totalParticipants += g.participant_count;
      return acc;
    }, { total: 0, active: 0, successful: 0, totalParticipants: 0 });
  };

  const getPricingRuleStats = () => {
    if (!pricingRulesData?.data) return { total: 0, active: 0, totalUsage: 0 };
    return pricingRulesData.data.reduce((acc, r) => {
      acc.total++;
      if (r.status === 'active') acc.active++;
      acc.totalUsage += r.usage_count;
      return acc;
    }, { total: 0, active: 0, totalUsage: 0 });
  };

  const auctionStats = getAuctionStats();
  const groupBuyStats = getGroupBuyStats();
  const pricingRuleStats = getPricingRuleStats();

  return (
    <Content style={{ padding: 24, background: '#f0f2f5', minHeight: '100vh' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
        <div>
          <Title level={2}>Advanced Marketplace</Title>
          <Text type="secondary">Auctions, Group Buying, Dynamic Pricing & Promotions</Text>
        </div>
        <Button type="primary" icon={<PlusOutlined />} onClick={handleNew} size="large">
          {activeTab === 'auctions' && 'Create Auction'}
          {activeTab === 'group-buys' && 'Create Group Buy'}
          {activeTab === 'pricing-rules' && 'Create Pricing Rule'}
        </Button>
      </div>

      {/* Tabs */}
      <Tabs activeKey={activeTab} onChange={setActiveTab} style={{ marginBottom: 16 }}>
        <TabPane tab={`Auctions (${auctionsData?.total || 0})`} key="auctions" icon={<GavelOutlined />} />
        <TabPane tab={`Group Buys (${groupBuysData?.total || 0})`} key="group-buys" icon={<UserGroupAddOutlined />} />
        <TabPane tab={`Pricing Rules (${pricingRulesData?.total || 0})`} key="pricing-rules" icon={<DollarCircleOutlined />} />
      </Tabs>

      {/* Stats based on active tab */}
      {activeTab === 'auctions' && (
        <Row gutter={16} style={{ marginBottom: 24 }}>
          <Col span={6}><Card><Statistic title="Total Auctions" value={auctionsData?.total || 0} prefix={<GavelOutlined />} /></Card></Col>
          <Col span={6}><Card><Statistic title="Live" value={auctionStats.live} prefix={<ThunderboltOutlined style={{ color: '#faad14' }} />} /></Card></Col>
          <Col span={6}><Card><Statistic title="Completed" value={auctionStats.ended} prefix={<CheckCircleOutlined />} /></Card></Col>
          <Col span={6}><Card><Statistic title="Total Bids" value={auctionStats.totalBids} prefix={<TrendingUpOutlined />} /></Card></Col>
        </Row>
      )}

      {activeTab === 'group-buys' && (
        <Row gutter={16} style={{ marginBottom: 24 }}>
          <Col span={6}><Card><Statistic title="Total Group Buys" value={groupBuysData?.total || 0} prefix={<UserGroupAddOutlined />} /></Card></Col>
          <Col span={6}><Card><Statistic title="Active" value={groupBuyStats.active} prefix={<ShoppingCartOutlined />} /></Card></Col>
          <Col span={6}><Card><Statistic title="Successful" value={groupBuyStats.successful} prefix={<CheckCircleOutlined />} /></Card></Col>
          <Col span={6}><Card><Statistic title="Participants" value={groupBuyStats.totalParticipants} prefix={<UserOutlined />} /></Card></Col>
        </Row>
      )}

      {activeTab === 'pricing-rules' && (
        <Row gutter={16} style={{ marginBottom: 24 }}>
          <Col span={6}><Card><Statistic title="Total Rules" value={pricingRulesData?.total || 0} prefix={<DollarCircleOutlined />} /></Card></Col>
          <Col span={6}><Card><Statistic title="Active" value={pricingRuleStats.active} prefix={<CheckCircleOutlined />} /></Card></Col>
          <Col span={6}><Card><Statistic title="Total Usage" value={pricingRuleStats.totalUsage} prefix={<TrendingUpOutlined />} /></Card></Col>
          <Col span={6}><Card><Statistic title="Avg Usage/Rule" value={pricingRuleStats.total ? Math.round(pricingRuleStats.totalUsage / pricingRuleStats.total) : 0} /></Card></Col>
        </Row>
      )}

      {/* Filters */}
      <Card style={{ marginBottom: 16 }}>
        <Form layout="inline" onValuesChange={activeTab === 'auctions' ? setAuctionFilters : activeTab === 'group-buys' ? setGroupBuyFilters : setPricingRuleFilters} initialValues={activeTab === 'auctions' ? auctionFilters : activeTab === 'group-buys' ? groupBuyFilters : pricingRuleFilters}>
          <Form.Item name="search" label="Search">
            <Input placeholder="Search..." style={{ width: 250 }} allowClear prefix={<SearchOutlined />} />
          </Form.Item>
          <Form.Item name="status" label="Status">
            <Select placeholder="All Status" style={{ width: 150 }} allowClear>
              {activeTab === 'auctions' && Object.keys(statusColors).map(s => <Option key={s} value={s}>{s}</Option>)}
              {activeTab === 'group-buys' && Object.keys(groupBuyStatusColors).map(s => <Option key={s} value={s}>{s}</Option>)}
              {activeTab === 'pricing-rules' && Object.keys(pricingRuleStatusColors).map(s => <Option key={s} value={s}>{s}</Option>)}
            </Select>
          </Form.Item>
          {activeTab === 'auctions' && (
            <Form.Item name="type" label="Auction Type">
              <Select placeholder="All Types" style={{ width: 180 }} allowClear>
                {Object.keys(typeLabels).map(t => <Option key={t} value={t}>{typeLabels[t]}</Option>)}
              </Select>
            </Form.Item>
          )}
          {activeTab === 'pricing-rules' && (
            <Form.Item name="type" label="Rule Type">
              <Select placeholder="All Types" style={{ width: 200 }} allowClear>
                <Option value="volume_discount">Volume Discount</Option>
                <Option value="time_based">Time Based</Option>
                <Option value="demand_based">Demand Based</Option>
                <Option value="competitor_based">Competitor Based</Option>
                <Option value="inventory_based">Inventory Based</Option>
                <Option value="loyalty_based">Loyalty Based</Option>
                <Option value="custom">Custom</Option>
              </Select>
            </Form.Item>
          )}
        </Form>
      </Card>

      {/* Table based on active tab */}
      {activeTab === 'auctions' && (
        <Card>
          {auctionsLoading ? <Spin size="large" style={{ padding: 48 }} /> : (
            <Table
              columns={auctionColumns}
              dataSource={auctionsData?.data || []}
              pagination={{
                current: auctionFilters.page || 1,
                pageSize: auctionFilters.limit || 20,
                total: auctionsData?.total || 0,
                showSizeChanger: true,
                showTotal: (total) => `Total ${total} auctions`,
                onChange: (page) => setAuctionFilters(prev => ({ ...prev, page })),
                onShowSizeChange: (_, size) => setAuctionFilters(prev => ({ ...prev, limit: size, page: 1 })),
              }}
              rowKey="id"
              bordered
              size="middle"
            />
          )}
        </Card>
      )}

      {activeTab === 'group-buys' && (
        <Card>
          {groupBuysLoading ? <Spin size="large" style={{ padding: 48 }} /> : (
            <Table
              columns={groupBuyColumns}
              dataSource={groupBuysData?.data || []}
              pagination={{
                current: groupBuyFilters.page || 1,
                pageSize: groupBuyFilters.limit || 20,
                total: groupBuysData?.total || 0,
                showSizeChanger: true,
                showTotal: (total) => `Total ${total} group buys`,
                onChange: (page) => setGroupBuyFilters(prev => ({ ...prev, page })),
                onShowSizeChange: (_, size) => setGroupBuyFilters(prev => ({ ...prev, limit: size, page: 1 })),
              }}
              rowKey="id"
              bordered
              size="middle"
            />
          )}
        </Card>
      )}

      {activeTab === 'pricing-rules' && (
        <Card>
          {pricingRulesLoading ? <Spin size="large" style={{ padding: 48 }} /> : (
            <Table
              columns={pricingRuleColumns}
              dataSource={pricingRulesData?.data || []}
              pagination={{
                current: pricingRuleFilters.page || 1,
                pageSize: pricingRuleFilters.limit || 20,
                total: pricingRulesData?.total || 0,
                showSizeChanger: true,
                showTotal: (total) => `Total ${total} pricing rules`,
                onChange: (page) => setPricingRuleFilters(prev => ({ ...prev, page })),
                onShowSizeChange: (_, size) => setPricingRuleFilters(prev => ({ ...prev, limit: size, page: 1 })),
              }}
              rowKey="id"
              bordered
              size="middle"
            />
          )}
        </Card>
      )}

      {/* Create/Edit Modal */}
      <Modal
        title={editingItem ? `Edit ${activeTab === 'auctions' ? 'Auction' : activeTab === 'group-buys' ? 'Group Buy' : 'Pricing Rule'}` : `Create ${activeTab === 'auctions' ? 'Auction' : activeTab === 'group-buys' ? 'Group Buy' : 'Pricing Rule'}`}
        open={modalVisible}
        onCancel={() => { setModalVisible(false); setEditingItem(null); }}
        width={900}
        footer={[
          <Button key="back" onClick={() => { setModalVisible(false); setEditingItem(null); }}>Cancel</Button>,
          <Button key="submit" type="primary" loading={createMutation.isPending || updateMutation.isPending} onClick={() => form.validateFields().then(handleSubmit).catch(() => {})}>
            {editingItem ? 'Update' : 'Create'}
          </Button>,
        ]}
      >
        <Form form={form} layout="vertical" initialValues={editingItem || { status: 'draft', type: activeTab === 'auctions' ? 'english' : activeTab === 'group-buys' ? 'forming' : 'volume_discount', quantity: 1, lot_size: 1 }}>
          <Row gutter={16}>
            {activeTab === 'auctions' && (
              <>
                <Col span={12}><Form.Item name="title" label="Title" rules={[{ required: true }]}><Input placeholder="Auction Title" /></Form.Item></Col>
                <Col span={12}><Form.Item name="type" label="Auction Type" rules={[{ required: true }]}><Select placeholder="Select Type"><Option value="english">English (Ascending)</Option><Option value="dutch">Dutch (Descending)</Option><Option value="sealed_bid">Sealed Bid</Option><Option value="vickrey">Vickrey (Second Price)</Option><Option value="reverse">Reverse Auction</Option><Option value="penny">Penny Auction</Option></Select></Form.Item></Col>
                <Col span={12}><Form.Item name="product_id" label="Product ID" rules={[{ required: true }]}><Input placeholder="Product ID" /></Form.Item></Col>
                <Col span={12}><Form.Item name="supplier_id" label="Supplier ID (Optional)"><Input placeholder="Supplier ID" /></Form.Item></Col>
                <Col span={12}><Form.Item name="starting_price" label="Starting Price" rules={[{ required: true }]}><InputNumber min={0.01} placeholder="0" /></Form.Item></Col>
                <Col span={12}><Form.Item name="reserve_price" label="Reserve Price (Optional)"><InputNumber min={0} placeholder="0" /></Form.Item></Col>
                <Col span={12}><Form.Item name="buy_now_price" label="Buy Now Price (Optional)"><InputNumber min={0} placeholder="0" /></Form.Item></Col>
                <Col span={12}><Form.Item name="min_increment" label="Min Increment"><InputNumber min={0.01} placeholder="1" /></Form.Item></Col>
                <Col span={12}><Form.Item name="quantity" label="Quantity" rules={[{ required: true }]}><InputNumber min={1} placeholder="1" /></Form.Item></Col>
                <Col span={12}><Form.Item name="lot_size" label="Lot Size"><InputNumber min={1} placeholder="1" /></Form.Item></Col>
                <Col span={12}><Form.Item name="start_time" label="Start Time" rules={[{ required: true }]}><DatePicker format="YYYY-MM-DD HH:mm" showTime /></Form.Item></Col>
                <Col span={12}><Form.Item name="end_time" label="End Time" rules={[{ required: true }]}><DatePicker format="YYYY-MM-DD HH:mm" showTime /></Form.Item></Col>
                <Col span={12}><Form.Item name="extension_minutes" label="Extension Minutes"><InputNumber min={1} max={60} placeholder="5" /></Form.Item></Col>
                <Col span={12}><Form.Item name="max_extensions" label="Max Extensions"><InputNumber min={0} max={10} placeholder="3" /></Form.Item></Col>
                <Col span={24}><Form.Item name="description" label="Description"><TextArea rows={3} placeholder="Auction description" /></Form.Item></Col>
              </>
            )}
            {activeTab === 'group-buys' && (
              <>
                <Col span={12}><Form.Item name="title" label="Title" rules={[{ required: true }]}><Input placeholder="Group Buy Title" /></Form.Item></Col>
                <Col span={12}><Form.Item name="product_id" label="Product ID" rules={[{ required: true }]}><Input placeholder="Product ID" /></Form.Item></Col>
                <Col span={12}><Form.Item name="supplier_id" label="Supplier ID (Optional)"><Input placeholder="Supplier ID" /></Form.Item></Col>
                <Col span={12}><Form.Item name="min_quantity" label="Min Quantity" rules={[{ required: true }]}><InputNumber min={1} placeholder="10" /></Form.Item></Col>
                <Col span={12}><Form.Item name="target_quantity" label="Target Quantity" rules={[{ required: true }]}><InputNumber min={1} placeholder="100" /></Form.Item></Col>
                <Col span={12}><Form.Item name="unit_price" label="Unit Price" rules={[{ required: true }]}><InputNumber min={0.01} placeholder="0" /></Form.Item></Col>
                <Col span={12}><Form.Item name="tiered_pricing" label="Tiered Pricing (JSON)"><TextArea rows={3} placeholder='[{"min_qty": 10, "price": 95}, {"min_qty": 50, "price": 90}]' /></Form.Item></Col>
                <Col span={12}><Form.Item name="start_time" label="Start Time" rules={[{ required: true }]}><DatePicker format="YYYY-MM-DD HH:mm" showTime /></Form.Item></Col>
                <Col span={12}><Form.Item name="end_time" label="End Time" rules={[{ required: true }]}><DatePicker format="YYYY-MM-DD HH:mm" showTime /></Form.Item></Col>
                <Col span={24}><Form.Item name="description" label="Description"><TextArea rows={3} placeholder="Group buy description" /></Form.Item></Col>
              </>
            )}
            {activeTab === 'pricing-rules' && (
              <>
                <Col span={12}><Form.Item name="name" label="Rule Name" rules={[{ required: true }]}><Input placeholder="Rule name" /></Form.Item></Col>
                <Col span={12}><Form.Item name="type" label="Rule Type" rules={[{ required: true }]}><Select placeholder="Select Type"><Option value="volume_discount">Volume Discount</Option><Option value="time_based">Time Based</Option><Option value="demand_based">Demand Based</Option><Option value="competitor_based">Competitor Based</Option><Option value="inventory_based">Inventory Based</Option><Option value="loyalty_based">Loyalty Based</Option><Option value="custom">Custom</Option></Select></Form.Item></Col>
                <Col span={12}><Form.Item name="status" label="Status"><Select placeholder="Select Status"><Option value="draft">Draft</Option><Option value="active">Active</Option><Option value="paused">Paused</Option></Select></Form.Item></Col>
                <Col span={12}><Form.Item name="priority" label="Priority"><InputNumber min={0} max={100} placeholder="0" /></Form.Item></Col>
                <Col span={12}><Form.Item name="conditions" label="Conditions (JSON)"><TextArea rows={4} placeholder='{"min_quantity": 10, "category": "electronics"}' /></Form.Item></Col>
                <Col span={12}><Form.Item name="actions" label="Actions (JSON)"><TextArea rows={4} placeholder='[{"type": "discount", "value": 10}, {"type": "surcharge", "value": 5}]' /></Form.Item></Col>
                <Col span={12}><Form.Item name="applicable_products" label="Applicable Product IDs (comma separated)"><Input placeholder="prod1,prod2,prod3" /></Form.Item></Col>
                <Col span={12}><Form.Item name="applicable_categories" label="Applicable Categories (comma separated)"><Input placeholder="electronics,accessories" /></Form.Item></Col>
                <Col span={12}><Form.Item name="start_date" label="Start Date"><DatePicker format="YYYY-MM-DD" /></Form.Item></Col>
                <Col span={12}><Form.Item name="end_date" label="End Date"><DatePicker format="YYYY-MM-DD" /></Form.Item></Col>
                <Col span={24}><Form.Item name="description" label="Description"><TextArea rows={3} placeholder="Rule description" /></Form.Item></Col>
              </>
            )}
          </Row>
        </Form>
      </Modal>
    </Content>
  );
}