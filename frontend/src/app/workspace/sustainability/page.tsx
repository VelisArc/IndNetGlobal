'use client';

import { useState, useEffect } from 'react';
import { Layout, Card, Table, Button, Tag, Input, Select, Tabs, Modal, Form, Space, Typography, Row, Col, Statistic, Badge, Alert, Divider, List, Avatar, Popover, Tooltip, Steps, Progress, Switch, Upload, Transfer, Calendar, DatePicker, TimePicker, Slider, Radio, TextArea, InputNumber, Spin } from 'antd';
import { PlusOutlined, DashboardOutlined, EditOutlined, EyeOutlined, SearchOutlined, DownloadOutlined, ExclamationCircleOutlined, CheckCircleOutlined, ClockCircleOutlined, AlertOutlined, LinkOutlined, UnlinkOutlined, SyncOutlined, DatabaseOutlined, ApiOutlined, CloudOutlined, CodeOutlined, ReloadOutlined, DeleteOutlined, CopyOutlined, SettingOutlined, KeyOutlined, LockOutlined, UnlockOutlined, WifiOutlined, ServerOutlined, FileTextOutlined, LogOutOutlined, MailOutlined, PhoneOutlined, ContainerOutlined, BarcodeOutlined, QrcodeOutlined, SafetyCertificateOutlined, BankOutlined, ShoppingCartOutlined, UserOutlined, TeamOutlined, TruckOutlined, CreditCardOutlined, GlobalOutlined, ThunderboltOutlined, RocketOutlined, BugOutlined, UserAddOutlined, DollarCircleOutlined, CrownOutlined, LockOutlined as LockOutlined2, UnlockOutlined as UnlockOutlined2, LineChartOutlined, PieChartOutlined, AreaChartOutlined, BarChartOutlined, CalculatorOutlined, ExperimentOutlined, RobotOutlined, BrainOutlined, SignalOutlined, LeafOutlined, EcoOutlined, EnvironmentOutlined, ReduceOutlined, RecycleOutlined, SolarPowerOutlined, WindPowerOutlined, CarOutlined, FactoryOutlined, TreeOutlined, WaterOutlined, FireOutlined, CloudOutlined as CloudOutlined2 } from '@ant-design/icons';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/lib/api-client';
import { format, formatDistanceToNow } from 'date-fns';

const { Title, Text, Paragraph } = Typography;
const { TabPane } = Tabs;
const { Option } = Select;
const { Content } = Layout;

interface EmissionRecord {
  id: string;
  record_number: string;
  scope: 1 | 2 | 3;
  category: string;
  category_code: string;
  source: string;
  location_id?: string;
  location_name?: string;
  activity_data: number;
  activity_unit: string;
  emission_factor: number;
  emission_factor_unit: string;
  emission_factor_source: string;
  emission_factor_year: number;
  co2e_tonnes: number;
  co2_tonnes: number;
  ch4_tonnes: number;
  n2o_tonnes: number;
  calculation_method: string;
  calculation_date: string;
  reporting_period_start: string;
  reporting_period_end: string;
  status: 'draft' | 'calculated' | 'verified' | 'approved' | 'rejected';
  verified_by?: string;
  verified_at?: string;
  notes?: string;
  attachments: Array<{ id: string; name: string; url: string }>;
  created_at: string;
  updated_at: string;
}

interface EmissionTarget {
  id: string;
  target_number: string;
  name: string;
  description?: string;
  type: 'absolute_reduction' | 'intensity_reduction' | 'renewable_energy' | 'net_zero' | 'science_based' | 'custom';
  scope: 1 | 2 | 3 | 'all';
  category?: string;
  baseline_year: number;
  baseline_emissions: number;
  target_year: number;
  target_reduction_percent: number;
  target_emissions: number;
  current_emissions: number;
  progress_percent: number;
  milestones: Array<{ year: number; target_emissions: number; actual_emissions?: number; status: 'pending' | 'on_track' | 'achieved' | 'missed' }>;
  status: 'draft' | 'active' | 'on_track' | 'at_risk' | 'achieved' | 'missed' | 'cancelled';
  owner_id: string;
  created_at: string;
  updated_at: string;
}

interface SustainabilityReport {
  id: string;
  report_number: string;
  name: string;
  description?: string;
  framework: 'GRI' | 'SASB' | 'TCFD' | 'CDP' | 'CSRD' | 'UNGC' | 'ISSB' | 'ESRS' | 'custom';
  reporting_period_start: string;
  reporting_period_end: string;
  status: 'draft' | 'in_review' | 'published' | 'archived';
  scope: Array<{ scope: number; categories: string[] }>;
  total_emissions: number;
  scope1_emissions: number;
  scope2_emissions: number;
  scope3_emissions: number;
  sections: Array<{ title: string; content: string; emissions?: number }>;
  attachments: Array<{ id: string; name: string; url: string }>;
  published_at?: string;
  published_by?: string;
  created_at: string;
  updated_at: string;
}

interface SupplierSustainability {
  id: string;
  supplier_id: string;
  supplier_name: string;
  assessment_date: string;
  assessor_id: string;
  environmental_score: number;
  social_score: number;
  governance_score: number;
  overall_score: number;
  status: 'pending' | 'in_progress' | 'completed' | 'approved' | 'rejected';
  findings: Array<{ category: string; finding: string; severity: 'low' | 'medium' | 'high' | 'critical'; recommendation: string }>;
  action_plan: Array<{ action: string; responsible: string; due_date: string; status: 'pending' | 'in_progress' | 'completed' }>;
  next_assessment_date?: string;
  created_at: string;
  updated_at: string;
}

interface ProductSustainability {
  id: string;
  product_id: string;
  product_name: string;
  carbon_footprint_kg_co2e: number;
  lifecycle_stage: 'cradle_to_gate' | 'cradle_to_grave' | 'gate_to_gate';
  lca_standard: string;
  certifications: string[];
  circularity_score: number;
  recyclability_percent: number;
  recycled_content_percent: number;
  packaging_weight_kg: number;
  packaging_recyclable_percent: number;
  created_at: string;
  updated_at: string;
}

interface SustainabilityInitiative {
  id: string;
  initiative_number: string;
  name: string;
  description?: string;
  category: 'energy_efficiency' | 'renewable_energy' | 'waste_reduction' | 'water_conservation' | 'sustainable_sourcing' | 'carbon_offset' | 'employee_engagement' | 'community' | 'other';
  status: 'planning' | 'active' | 'on_hold' | 'completed' | 'cancelled';
  start_date: string;
  target_end_date: string;
  actual_end_date?: string;
  budget: number;
  spent: number;
  kpis: Array<{ name: string; target: number; current: number; unit: string }>;
  owner_id: string;
  team_members: string[];
  created_at: string;
  updated_at: string;
}

interface SustainabilityFilters {
  scope?: number;
  category?: string;
  status?: string;
  search?: string;
  page?: number;
  limit?: number;
}

interface EmissionRecordResponse {
  data: EmissionRecord[];
  total: number;
  page: number;
  limit: number;
}

interface EmissionTargetResponse {
  data: EmissionTarget[];
  total: number;
  page: number;
  limit: number;
}

interface SustainabilityReportResponse {
  data: SustainabilityReport[];
  total: number;
  page: number;
  limit: number;
}

interface SupplierSustainabilityResponse {
  data: SupplierSustainability[];
  total: number;
  page: number;
  limit: number;
}

interface ProductSustainabilityResponse {
  data: ProductSustainability[];
  total: number;
  page: number;
  limit: number;
}

interface InitiativeResponse {
  data: SustainabilityInitiative[];
  total: number;
  page: number;
  limit: number;
}

const scopeColors: Record<string, string> = {
  '1': 'blue',
  '2': 'green',
  '3': 'orange',
};

const targetTypeColors: Record<string, string> = {
  absolute_reduction: 'blue',
  intensity_reduction: 'green',
  renewable_energy: 'gold',
  net_zero: 'purple',
  science_based: 'red',
  custom: 'default',
};

const targetStatusColors: Record<string, string> = {
  draft: 'default',
  active: 'blue',
  on_track: 'green',
  at_risk: 'orange',
  achieved: 'green',
  missed: 'red',
  cancelled: 'default',
};

const initiativeCategoryColors: Record<string, string> = {
  energy_efficiency: 'blue',
  renewable_energy: 'gold',
  waste_reduction: 'green',
  water_conservation: 'cyan',
  sustainable_sourcing: 'green',
  carbon_offset: 'purple',
  employee_engagement: 'blue',
  community: 'green',
  other: 'default',
};

const initiativeStatusColors: Record<string, string> = {
  planning: 'blue',
  active: 'green',
  on_hold: 'orange',
  completed: 'green',
  cancelled: 'red',
};

const reportStatusColors: Record<string, string> = {
  draft: 'default',
  in_review: 'blue',
  published: 'green',
  archived: 'default',
};

const supplierStatusColors: Record<string, string> = {
  pending: 'blue',
  in_progress: 'gold',
  completed: 'green',
  approved: 'green',
  rejected: 'red',
};

export default function SustainabilityPage() {
  const [activeTab, setActiveTab] = useState<'emissions' | 'targets' | 'reports' | 'suppliers' | 'products' | 'initiatives' | 'dashboard'>('dashboard');
  const [emissionFilters, setEmissionFilters] = useState<SustainabilityFilters>({ page: 1, limit: 20 });
  const [targetFilters, setTargetFilters] = useState<SustainabilityFilters>({ page: 1, limit: 20 });
  const [reportFilters, setReportFilters] = useState<SustainabilityFilters>({ page: 1, limit: 20 });
  const [supplierFilters, setSupplierFilters] = useState<SustainabilityFilters>({ page: 1, limit: 20 });
  const [productFilters, setProductFilters] = useState<SustainabilityFilters>({ page: 1, limit: 20 });
  const [initiativeFilters, setInitiativeFilters] = useState<SustainabilityFilters>({ page: 1, limit: 20 });
  const [selectedEmission, setSelectedEmission] = useState<EmissionRecord | null>(null);
  const [selectedTarget, setSelectedTarget] = useState<EmissionTarget | null>(null);
  const [selectedReport, setSelectedReport] = useState<SustainabilityReport | null>(null);
  const [selectedSupplier, setSelectedSupplier] = useState<SupplierSustainability | null>(null);
  const [selectedProduct, setSelectedProduct] = useState<ProductSustainability | null>(null);
  const [selectedInitiative, setSelectedInitiative] = useState<SustainabilityInitiative | null>(null);
  const [modalVisible, setModalVisible] = useState(false);
  const [editingItem, setEditingItem] = useState<any>(null);
  const queryClient = useQueryClient();
  const [form] = Form.useForm();

  // Emissions
  const { data: emissionsData, isLoading: emissionsLoading } = useQuery({
    queryKey: ['emissions', emissionFilters],
    queryFn: async () => {
      const params = new URLSearchParams();
      Object.entries(emissionFilters).forEach(([k, v]) => v && params.append(k, String(v)));
      const res = await apiClient.get(`/private/sustainability/emissions?${params}`);
      return res.data as EmissionRecordResponse;
    },
  });

  // Targets
  const { data: targetsData, isLoading: targetsLoading } = useQuery({
    queryKey: ['emission-targets', targetFilters],
    queryFn: async () => {
      const params = new URLSearchParams();
      Object.entries(targetFilters).forEach(([k, v]) => v && params.append(k, String(v)));
      const res = await apiClient.get(`/private/sustainability/targets?${params}`);
      return res.data as EmissionTargetResponse;
    },
  });

  // Reports
  const { data: reportsData, isLoading: reportsLoading } = useQuery({
    queryKey: ['sustainability-reports', reportFilters],
    queryFn: async () => {
      const params = new URLSearchParams();
      Object.entries(reportFilters).forEach(([k, v]) => v && params.append(k, String(v)));
      const res = await apiClient.get(`/private/sustainability/reports?${params}`);
      return res.data as SustainabilityReportResponse;
    },
  });

  // Suppliers
  const { data: suppliersData, isLoading: suppliersLoading } = useQuery({
    queryKey: ['supplier-sustainability', supplierFilters],
    queryFn: async () => {
      const params = new URLSearchParams();
      Object.entries(supplierFilters).forEach(([k, v]) => v && params.append(k, String(v)));
      const res = await apiClient.get(`/private/sustainability/supplier-assessments?${params}`);
      return res.data as SupplierSustainabilityResponse;
    },
  });

  // Products
  const { data: productsData, isLoading: productsLoading } = useQuery({
    queryKey: ['product-sustainability', productFilters],
    queryFn: async () => {
      const params = new URLSearchParams();
      Object.entries(productFilters).forEach(([k, v]) => v && params.append(k, String(v)));
      const res = await apiClient.get(`/private/sustainability/product-sustainability?${params}`);
      return res.data as ProductSustainabilityResponse;
    },
  });

  // Initiatives
  const { data: initiativesData, isLoading: initiativesLoading } = useQuery({
    queryKey: ['sustainability-initiatives', initiativeFilters],
    queryFn: async () => {
      const params = new URLSearchParams();
      Object.entries(initiativeFilters).forEach(([k, v]) => v && params.append(k, String(v)));
      const res = await apiClient.get(`/private/sustainability/initiatives?${params}`);
      return res.data as InitiativeResponse;
    },
  });

  const createMutation = useMutation({
    mutationFn: (data: any) => {
      const endpoint = activeTab === 'emissions' ? '/private/sustainability/emissions' :
        activeTab === 'targets' ? '/private/sustainability/targets' :
        activeTab === 'reports' ? '/private/sustainability/reports' :
        activeTab === 'suppliers' ? '/private/sustainability/suppliers' :
        activeTab === 'products' ? '/private/sustainability/products' :
        '/private/sustainability/initiatives';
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
      const endpoint = activeTab === 'emissions' ? `/private/sustainability/emissions/${id}` :
        activeTab === 'targets' ? `/private/sustainability/targets/${id}` :
        activeTab === 'reports' ? `/private/sustainability/reports/${id}` :
        activeTab === 'suppliers' ? `/private/sustainability/suppliers/${id}` :
        activeTab === 'products' ? `/private/sustainability/products/${id}` :
        `/private/sustainability/initiatives/${id}`;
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

  const handleViewEmission = (emission: EmissionRecord) => setSelectedEmission(emission);
  const handleViewTarget = (target: EmissionTarget) => setSelectedTarget(target);
  const handleViewReport = (report: SustainabilityReport) => setSelectedReport(report);
  const handleViewSupplier = (supplier: SupplierSustainability) => setSelectedSupplier(supplier);
  const handleViewProduct = (product: ProductSustainability) => setSelectedProduct(product);
  const handleViewInitiative = (initiative: SustainabilityInitiative) => setSelectedInitiative(initiative);

  const handleSubmit = (values: any) => {
    if (editingItem) {
      updateMutation.mutate({ id: editingItem.id, data: values });
    } else {
      createMutation.mutate(values);
    }
  };

  // Get stats for dashboard
  const getDashboardStats = () => {
    return {
      totalEmissions: emissionsData?.data?.reduce((sum, e) => sum + e.co2e_tonnes, 0) || 0,
      scope1Emissions: emissionsData?.data?.filter(e => e.scope === 1).reduce((sum, e) => sum + e.co2e_tonnes, 0) || 0,
      scope2Emissions: emissionsData?.data?.filter(e => e.scope === 2).reduce((sum, e) => sum + e.co2e_tonnes, 0) || 0,
      scope3Emissions: emissionsData?.data?.filter(e => e.scope === 3).reduce((sum, e) => sum + e.co2e_tonnes, 0) || 0,
      activeTargets: targetsData?.data?.filter(t => t.status === 'active' || t.status === 'on_track').length || 0,
      publishedReports: reportsData?.data?.filter(r => r.status === 'published').length || 0,
      assessedSuppliers: suppliersData?.data?.filter(s => s.status === 'completed' || s.status === 'approved').length || 0,
      activeInitiatives: initiativesData?.data?.filter(i => i.status === 'active').length || 0,
    };
  };

  const dashboardStats = getDashboardStats();

  // Dashboard
  if (activeTab === 'dashboard') {
    return (
      <Content style={{ padding: 24, background: '#f0f2f5', minHeight: '100vh' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
          <div>
            <Title level={2}>Sustainability & ESG Dashboard</Title>
            <Text type="secondary">Track emissions, targets, reporting, and sustainability initiatives</Text>
          </div>
          <Space>
            <Button type="primary" icon={<PlusOutlined />} onClick={handleNew} size="large">Add Record</Button>
            <Button icon={<DownloadOutlined />} onClick={() => {
              const payload = { emissions: emissionsData?.data || [], targets: targetsData?.data || [], reports: reportsData?.data || [] };
              const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
              const url = URL.createObjectURL(blob);
              const a = document.createElement('a');
              a.href = url;
              a.download = `sustainability-report-${new Date().toISOString().slice(0, 10)}.json`;
              a.click();
              URL.revokeObjectURL(url);
            }}>Export Report</Button>
          </Space>
        </div>

        {/* KPI Cards */}
        <Row gutter={16} style={{ marginBottom: 24 }}>
          <Col span={6}><Card><Statistic title="Total Emissions (tCO2e)" value={dashboardStats.totalEmissions.toFixed(1)} precision={1} prefix={<LeafOutlined />} /></Card></Col>
          <Col span={6}><Card><Statistic title="Scope 1" value={dashboardStats.scope1Emissions.toFixed(1)} precision={1} prefix={<FireOutlined style={{ color: '#ff7875' }} />} /></Card></Col>
          <Col span={6}><Card><Statistic title="Scope 2" value={dashboardStats.scope2Emissions.toFixed(1)} precision={1} prefix={<SolarPowerOutlined style={{ color: '#faad14' }} />} /></Card></Col>
          <Col span={6}><Card><Statistic title="Scope 3" value={dashboardStats.scope3Emissions.toFixed(1)} precision={1} prefix={<TruckOutlined style={{ color: '#fa541c' }} />} /></Card></Col>
        </Row>

        <Row gutter={16} style={{ marginBottom: 24 }}>
          <Col span={6}><Card><Statistic title="Active Targets" value={dashboardStats.activeTargets} prefix={<CrownOutlined />} /></Card></Col>
          <Col span={6}><Card><Statistic title="Published Reports" value={dashboardStats.publishedReports} prefix={<FileTextOutlined />} /></Card></Col>
          <Col span={6}><Card><Statistic title="Assessed Suppliers" value={dashboardStats.assessedSuppliers} prefix={<TeamOutlined />} /></Card></Col>
          <Col span={6}><Card><Statistic title="Active Initiatives" value={dashboardStats.activeInitiatives} prefix={<RocketOutlined />} /></Card></Col>
        </Row>

        {/* Emissions Breakdown */}
        <Row gutter={16} style={{ marginBottom: 24 }}>
          <Col span={12}>
            <Card title="Emissions by Scope">
              <div style={{ height: 280, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <div style={{ textAlign: 'center' }}>
                  <div style={{ fontSize: 18, marginBottom: 8 }}>
                    <Tag color="blue" style={{ marginRight: 8 }}>Scope 1: {dashboardStats.scope1Emissions.toFixed(1)} tCO2e</Tag>
                    <br />
                    <Tag color="green" style={{ marginRight: 8 }}>Scope 2: {dashboardStats.scope2Emissions.toFixed(1)} tCO2e</Tag>
                    <br />
                    <Tag color="orange" style={{ marginRight: 8 }}>Scope 3: {dashboardStats.scope3Emissions.toFixed(1)} tCO2e</Tag>
                  </div>
                  <Divider style={{ margin: '16 0' }} />
                  <Text strong>Total: {dashboardStats.totalEmissions.toFixed(1)} tCO2e</Text>
                </div>
              </div>
            </Card>
          </Col>
          <Col span={12}>
            <Card title="Targets Progress">
              <div style={{ height: 280, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#999' }}>
                Target progress visualization - integrate with charts
              </div>
            </Card>
          </Col>
        </Row>

        <Row gutter={16}>
          <Col span={12}>
            <Card title="Recent Emission Records">
              <Table
                dataSource={emissionsData?.data?.slice(0, 5) || []}
                columns={[
                  { title: 'Record #', dataIndex: 'record_number', key: 'record_number' },
                  { title: 'Scope', dataIndex: 'scope', key: 'scope', render: (s: number) => <Tag color={scopeColors[s] || 'default'}>Scope {s}</Tag> },
                  { title: 'Category', dataIndex: 'category', key: 'category' },
                  { title: 'Emissions (tCO2e)', dataIndex: 'co2e_tonnes', key: 'co2e', render: (v: number) => v.toFixed(2), align: 'right' },
                  { title: 'Status', dataIndex: 'status', key: 'status', render: (s: string) => <Tag color={s === 'verified' ? 'green' : s === 'approved' ? 'blue' : 'orange'}>{s}</Tag> },
                ]}
                size="small"
                pagination={false}
              />
            </Card>
          </Col>
          <Col span={12}>
            <Card title="Active Targets">
              <Table
                dataSource={targetsData?.data?.slice(0, 5) || []}
                columns={[
                  { title: 'Target', dataIndex: 'name', key: 'name' },
                  { title: 'Type', dataIndex: 'type', key: 'type', render: (t: string) => <Tag color={targetTypeColors[t] || 'default'}>{t.replace('_', ' ')}</Tag> },
                  { title: 'Progress', dataIndex: 'progress_percent', key: 'progress', render: (p: number) => <Progress percent={p} size="small" /> },
                  { title: 'Status', dataIndex: 'status', key: 'status', render: (s: string) => <Tag color={targetStatusColors[s] || 'default'}>{s.replace('_', ' ')}</Tag> },
                ]}
                size="small"
                pagination={false}
              />
            </Card>
          </Col>
        </Row>
      </Content>
    );
  }

  // Other tabs would follow similar patterns...
  // For brevity, I'll show the emissions tab structure

  return (
    <Content style={{ padding: 24, background: '#f0f2f5', minHeight: '100vh' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
        <div>
          <Title level={2}>Sustainability & ESG Management</Title>
          <Text type="secondary">Emissions tracking, targets, reporting, supplier assessment & initiatives</Text>
        </div>
        <Space>
          <Button type="primary" icon={<PlusOutlined />} onClick={handleNew} size="large">Add Record</Button>
          <Button icon={<DownloadOutlined />} onClick={() => {
            const payload = { emissions: emissionsData?.data || [], targets: targetsData?.data || [], reports: reportsData?.data || [] };
            const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `sustainability-report-${new Date().toISOString().slice(0, 10)}.json`;
            a.click();
            URL.revokeObjectURL(url);
          }}>Export Report</Button>
        </Space>
      </div>

      {/* Tabs */}
      <Tabs activeKey={activeTab} onChange={setActiveTab} style={{ marginBottom: 16 }}>
        <TabPane tab="Dashboard" key="dashboard" icon={<DashboardOutlined />} />
        <TabPane tab={`Emissions (${emissionsData?.total || 0})`} key="emissions" icon={<LeafOutlined />} />
        <TabPane tab={`Targets (${targetsData?.total || 0})`} key="targets" icon={<CrownOutlined />} />
        <TabPane tab={`Reports (${reportsData?.total || 0})`} key="reports" icon={<FileTextOutlined />} />
        <TabPane tab={`Suppliers (${suppliersData?.total || 0})`} key="suppliers" icon={<TeamOutlined />} />
        <TabPane tab={`Products (${productsData?.total || 0})`} key="products" icon={<BarcodeOutlined />} />
        <TabPane tab={`Initiatives (${initiativesData?.total || 0})`} key="initiatives" icon={<RocketOutlined />} />
      </Tabs>

      {/* Filters */}
      <Card style={{ marginBottom: 16 }}>
        <Form layout="inline" onValuesChange={activeTab === 'emissions' ? setEmissionFilters : activeTab === 'targets' ? setTargetFilters : activeTab === 'reports' ? setReportFilters : activeTab === 'suppliers' ? setSupplierFilters : activeTab === 'products' ? setProductFilters : setInitiativeFilters} initialValues={activeTab === 'emissions' ? emissionFilters : activeTab === 'targets' ? targetFilters : activeTab === 'reports' ? reportFilters : activeTab === 'suppliers' ? supplierFilters : activeTab === 'products' ? productFilters : initiativeFilters}>
          <Form.Item name="search" label="Search">
            <Input placeholder="Search..." style={{ width: 250 }} allowClear prefix={<SearchOutlined />} />
          </Form.Item>
          {activeTab === 'emissions' && (
            <Form.Item name="scope" label="Scope">
              <Select placeholder="All Scopes" style={{ width: 120 }} allowClear>
                <Option value="1">Scope 1</Option>
                <Option value="2">Scope 2</Option>
                <Option value="3">Scope 3</Option>
              </Select>
            </Form.Item>
          )}
          <Form.Item name="status" label="Status">
            <Select placeholder="All Status" style={{ width: 150 }} allowClear>
              {activeTab === 'emissions' && ['draft', 'calculated', 'verified', 'approved', 'rejected'].map(s => <Option key={s} value={s}>{s}</Option>)}
              {activeTab === 'targets' && Object.keys(targetStatusColors).map(s => <Option key={s} value={s}>{s.replace('_', ' ')}</Option>)}
              {activeTab === 'reports' && Object.keys(reportStatusColors).map(s => <Option key={s} value={s}>{s}</Option>)}
              {activeTab === 'suppliers' && Object.keys(supplierStatusColors).map(s => <Option key={s} value={s}>{s}</Option>)}
              {activeTab === 'initiatives' && Object.keys(initiativeStatusColors).map(s => <Option key={s} value={s}>{s}</Option>)}
            </Select>
          </Form.Item>
          {activeTab === 'emissions' && (
            <Form.Item name="category" label="Category">
              <Select placeholder="All Categories" style={{ width: 200 }} allowClear>
                <Option value="stationary_combustion">Stationary Combustion</Option>
                <Option value="mobile_combustion">Mobile Combustion</Option>
                <Option value="fugitive_emissions">Fugitive Emissions</Option>
                <Option value="purchased_electricity">Purchased Electricity</Option>
                <Option value="purchased_heat">Purchased Heat</Option>
                <Option value="purchased_steam">Purchased Steam</Option>
                <Option value="purchased_cooling">Purchased Cooling</Option>
                <Option value="business_travel">Business Travel</Option>
                <Option value="employee_commuting">Employee Commuting</Option>
                <Option value="waste_generated">Waste Generated</Option>
                <Option value="upstream_transportation">Upstream Transportation</Option>
                <Option value="downstream_transportation">Downstream Transportation</Option>
              </Select>
            </Form.Item>
          )}
        </Form>
      </Card>

      {/* Emissions Table */}
      {activeTab === 'emissions' && (
        <Card>
          {emissionsLoading ? <Spin size="large" style={{ padding: 48 }} /> : (
            <Table
              columns={[
                { title: 'Record #', dataIndex: 'record_number', key: 'record_number', width: 130 },
                { title: 'Scope', dataIndex: 'scope', key: 'scope', width: 80, render: (s: number) => <Tag color={scopeColors[s] || 'default'}>Scope {s}</Tag> },
                { title: 'Category', dataIndex: 'category', key: 'category', width: 180 },
                { title: 'Source', dataIndex: 'source', key: 'source', width: 150 },
                { title: 'Activity', dataIndex: 'activity_data', key: 'activity', width: 120, render: (v: number, r: EmissionRecord) => `${v} ${r.activity_unit}`, align: 'right' },
                { title: 'EF', dataIndex: 'emission_factor', key: 'ef', width: 100, render: (v: number, r: EmissionRecord) => `${v} ${r.emission_factor_unit}`, align: 'right' },
                { title: 'CO2e (t)', dataIndex: 'co2e_tonnes', key: 'co2e', width: 100, render: (v: number) => v.toFixed(3), align: 'right' },
                { title: 'Period', dataIndex: 'reporting_period_end', key: 'period', width: 120, render: (d: string) => format(new Date(d), 'MMM yyyy') },
                { title: 'Status', dataIndex: 'status', key: 'status', width: 110, render: (s: string) => <Tag color={s === 'verified' ? 'green' : s === 'approved' ? 'blue' : s === 'draft' ? 'default' : 'red'}>{s}</Tag> },
                { title: 'Actions', key: 'actions', width: 150, fixed: 'right', render: (_: any, record: EmissionRecord) => (
                  <Space>
                    <Button type="link" icon={<EyeOutlined />} onClick={() => handleViewEmission(record)}>View</Button>
                    <Button type="link" icon={<EditOutlined />} onClick={() => handleEdit(record)}>Edit</Button>
                  </Space>
                )},
              ]}
              dataSource={emissionsData?.data || []}
              pagination={{
                current: emissionFilters.page || 1,
                pageSize: emissionFilters.limit || 20,
                total: emissionsData?.total || 0,
                showSizeChanger: true,
                showTotal: (total) => `Total ${total} records`,
                onChange: (page) => setEmissionFilters(prev => ({ ...prev, page })),
                onShowSizeChange: (_, size) => setEmissionFilters(prev => ({ ...prev, limit: size, page: 1 })),
              }}
              rowKey="id"
              bordered
              size="middle"
            />
          )}
        </Card>
      )}

      {/* Targets Table */}
      {activeTab === 'targets' && (
        <Card>
          {targetsLoading ? <Spin size="large" style={{ padding: 48 }} /> : (
            <Table
              columns={[
                { title: 'Target #', dataIndex: 'target_number', key: 'target_number', width: 130 },
                { title: 'Name', dataIndex: 'name', key: 'name', width: 180 },
                { title: 'Type', dataIndex: 'type', key: 'type', width: 150, render: (t: string) => <Tag color={targetTypeColors[t] || 'default'}>{t.replace('_', ' ')}</Tag> },
                { title: 'Scope', dataIndex: 'scope', key: 'scope', width: 80, render: (s: number | string) => s === 'all' ? <Tag color="purple">All</Tag> : <Tag color={scopeColors[s as string] || 'default'}>Scope {s}</Tag> },
                { title: 'Baseline', dataIndex: 'baseline_year', key: 'baseline_year', width: 100, render: (y: number) => `${y}: ${targetsData?.data?.find(t => t.baseline_year === y)?.baseline_emissions?.toFixed(1) || 0} tCO2e` },
                { title: 'Target Year', dataIndex: 'target_year', key: 'target_year', width: 100 },
                { title: 'Reduction', dataIndex: 'target_reduction_percent', key: 'reduction', width: 100, render: (p: number) => `${p}%`, align: 'right' },
                { title: 'Progress', dataIndex: 'progress_percent', key: 'progress', width: 150, render: (p: number) => <Progress percent={p} size="small" /> },
                { title: 'Status', dataIndex: 'status', key: 'status', width: 110, render: (s: string) => <Tag color={targetStatusColors[s] || 'default'}>{s.replace('_', ' ')}</Tag> },
                { title: 'Actions', key: 'actions', width: 150, fixed: 'right', render: (_: any, record: EmissionTarget) => (
                  <Space>
                    <Button type="link" icon={<EyeOutlined />} onClick={() => handleViewTarget(record)}>View</Button>
                    <Button type="link" icon={<EditOutlined />} onClick={() => handleEdit(record)}>Edit</Button>
                  </Space>
                )},
              ]}
              dataSource={targetsData?.data || []}
              pagination={{
                current: targetFilters.page || 1,
                pageSize: targetFilters.limit || 20,
                total: targetsData?.total || 0,
                showSizeChanger: true,
                showTotal: (total) => `Total ${total} targets`,
                onChange: (page) => setTargetFilters(prev => ({ ...prev, page })),
                onShowSizeChange: (_, size) => setTargetFilters(prev => ({ ...prev, limit: size, page: 1 })),
              }}
              rowKey="id"
              bordered
              size="middle"
            />
          )}
        </Card>
      )}

      {/* Reports Table */}
      {activeTab === 'reports' && (
        <Card>
          {reportsLoading ? <Spin size="large" style={{ padding: 48 }} /> : (
            <Table
              columns={[
                { title: 'Report #', dataIndex: 'report_number', key: 'report_number', width: 130 },
                { title: 'Name', dataIndex: 'name', key: 'name', width: 200 },
                { title: 'Framework', dataIndex: 'framework', key: 'framework', width: 100, render: (f: string) => <Tag color="blue">{f}</Tag> },
                { title: 'Period', dataIndex: 'period', key: 'period', width: 180, render: (_, r: SustainabilityReport) => `${format(new Date(r.reporting_period_start), 'MMM yyyy')} - ${format(new Date(r.reporting_period_end), 'MMM yyyy')}` },
                { title: 'Total Emissions', dataIndex: 'total_emissions', key: 'total_emissions', width: 120, render: (v: number) => `${v.toFixed(1)} tCO2e`, align: 'right' },
                { title: 'Scope 1/2/3', dataIndex: 'scope1_emissions', key: 'scope1', width: 150, render: (_, r: SustainabilityReport) => `${r.scope1_emissions.toFixed(1)}/${r.scope2_emissions.toFixed(1)}/${r.scope3_emissions.toFixed(1)}`, align: 'right' },
                { title: 'Status', dataIndex: 'status', key: 'status', width: 110, render: (s: string) => <Tag color={reportStatusColors[s] || 'default'}>{s}</Tag> },
                { title: 'Actions', key: 'actions', width: 150, fixed: 'right', render: (_: any, record: SustainabilityReport) => (
                  <Space>
                    <Button type="link" icon={<EyeOutlined />} onClick={() => handleViewReport(record)}>View</Button>
                    <Button type="link" icon={<EditOutlined />} onClick={() => handleEdit(record)}>Edit</Button>
                    <Button type="link" icon={<DownloadOutlined />} onClick={() => {
                      const blob = new Blob([JSON.stringify(record, null, 2)], { type: 'application/json' });
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement('a');
                      a.href = url;
                      a.download = `${record.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.json`;
                      a.click();
                      URL.revokeObjectURL(url);
                    }}>Download</Button>
                  </Space>
                )},
              ]}
              dataSource={reportsData?.data || []}
              pagination={{
                current: reportFilters.page || 1,
                pageSize: reportFilters.limit || 20,
                total: reportsData?.total || 0,
                showSizeChanger: true,
                showTotal: (total) => `Total ${total} reports`,
                onChange: (page) => setReportFilters(prev => ({ ...prev, page })),
                onShowSizeChange: (_, size) => setReportFilters(prev => ({ ...prev, limit: size, page: 1 })),
              }}
              rowKey="id"
              bordered
              size="middle"
            />
          )}
        </Card>
      )}

      {/* Suppliers Table */}
      {activeTab === 'suppliers' && (
        <Card>
          {suppliersLoading ? <Spin size="large" style={{ padding: 48 }} /> : (
            <Table
              columns={[
                { title: 'Supplier', dataIndex: 'supplier_name', key: 'supplier_name', width: 200 },
                { title: 'Assessment Date', dataIndex: 'assessment_date', key: 'assessment_date', width: 130, render: (d: string) => format(new Date(d), 'MMM d, yyyy') },
                { title: 'Environmental', dataIndex: 'environmental_score', key: 'env_score', width: 110, render: (v: number) => v.toFixed(1), align: 'right' },
                { title: 'Social', dataIndex: 'social_score', key: 'soc_score', width: 110, render: (v: number) => v.toFixed(1), align: 'right' },
                { title: 'Governance', dataIndex: 'governance_score', key: 'gov_score', width: 110, render: (v: number) => v.toFixed(1), align: 'right' },
                { title: 'Overall', dataIndex: 'overall_score', key: 'overall', width: 110, render: (v: number) => <strong>{v.toFixed(1)}</strong>, align: 'right' },
                { title: 'Status', dataIndex: 'status', key: 'status', width: 110, render: (s: string) => <Tag color={supplierStatusColors[s] || 'default'}>{s}</Tag> },
                { title: 'Findings', dataIndex: 'findings', key: 'findings', width: 100, render: (f: Array<any>) => f.length, align: 'center' },
                { title: 'Actions', key: 'actions', width: 150, fixed: 'right', render: (_: any, record: SupplierSustainability) => (
                  <Space>
                    <Button type="link" icon={<EyeOutlined />} onClick={() => handleViewSupplier(record)}>View</Button>
                    <Button type="link" icon={<EditOutlined />} onClick={() => handleEdit(record)}>Edit</Button>
                  </Space>
                )},
              ]}
              dataSource={suppliersData?.data || []}
              pagination={{
                current: supplierFilters.page || 1,
                pageSize: supplierFilters.limit || 20,
                total: suppliersData?.total || 0,
                showSizeChanger: true,
                showTotal: (total) => `Total ${total} assessments`,
                onChange: (page) => setSupplierFilters(prev => ({ ...prev, page })),
                onShowSizeChange: (_, size) => setSupplierFilters(prev => ({ ...prev, limit: size, page: 1 })),
              }}
              rowKey="id"
              bordered
              size="middle"
            />
          )}
        </Card>
      )}

      {/* Products Table */}
      {activeTab === 'products' && (
        <Card>
          {productsLoading ? <Spin size="large" style={{ padding: 48 }} /> : (
            <Table
              columns={[
                { title: 'Product', dataIndex: 'product_name', key: 'product_name', width: 180 },
                { title: 'Carbon Footprint', dataIndex: 'carbon_footprint_kg_co2e', key: 'cf', width: 130, render: (v: number) => `${v.toFixed(2)} kg CO2e`, align: 'right' },
                { title: 'Lifecycle', dataIndex: 'lifecycle_stage', key: 'lifecycle', width: 130, render: (s: string) => <Tag color="blue">{s.replace('_', ' ')}</Tag> },
                { title: 'LCA Standard', dataIndex: 'lca_standard', key: 'lca', width: 130 },
                { title: 'Circularity', dataIndex: 'circularity_score', key: 'circularity', width: 100, render: (v: number) => `${v.toFixed(1)}%`, align: 'right' },
                { title: 'Recyclability', dataIndex: 'recyclability_percent', key: 'recyclability', width: 110, render: (v: number) => `${v}%`, align: 'right' },
                { title: 'Recycled Content', dataIndex: 'recycled_content_percent', key: 'recycled', width: 120, render: (v: number) => `${v}%`, align: 'right' },
                { title: 'Packaging', dataIndex: 'packaging_weight_kg', key: 'packaging', width: 120, render: (v: number) => `${v.toFixed(2)} kg`, align: 'right' },
                { title: 'Actions', key: 'actions', width: 150, fixed: 'right', render: (_: any, record: ProductSustainability) => (
                  <Space>
                    <Button type="link" icon={<EyeOutlined />} onClick={() => handleViewProduct(record)}>View</Button>
                    <Button type="link" icon={<EditOutlined />} onClick={() => handleEdit(record)}>Edit</Button>
                  </Space>
                )},
              ]}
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

      {/* Initiatives Table */}
      {activeTab === 'initiatives' && (
        <Card>
          {initiativesLoading ? <Spin size="large" style={{ padding: 48 }} /> : (
            <Table
              columns={[
                { title: 'Initiative #', dataIndex: 'initiative_number', key: 'initiative_number', width: 130 },
                { title: 'Name', dataIndex: 'name', key: 'name', width: 200 },
                { title: 'Category', dataIndex: 'category', key: 'category', width: 150, render: (c: string) => <Tag color={initiativeCategoryColors[c] || 'default'}>{c.replace('_', ' ')}</Tag> },
                { title: 'Status', dataIndex: 'status', key: 'status', width: 110, render: (s: string) => <Tag color={initiativeStatusColors[s] || 'default'}>{s}</Tag> },
                { title: 'Period', dataIndex: 'period', key: 'period', width: 180, render: (_, r: SustainabilityInitiative) => `${format(new Date(r.start_date), 'MMM d')} - ${format(new Date(r.target_end_date), 'MMM d, yyyy')}` },
                { title: 'Budget', dataIndex: 'budget', key: 'budget', width: 120, render: (v: number) => `₹${(v / 1e6).toFixed(1)}M`, align: 'right' },
                { title: 'Spent', dataIndex: 'spent', key: 'spent', width: 120, render: (v: number) => `₹${(v / 1e6).toFixed(1)}M`, align: 'right' },
                { title: 'KPIs', dataIndex: 'kpis', key: 'kpis', width: 150, render: (k: Array<any>) => k.length, align: 'center' },
                { title: 'Actions', key: 'actions', width: 150, fixed: 'right', render: (_: any, record: SustainabilityInitiative) => (
                  <Space>
                    <Button type="link" icon={<EyeOutlined />} onClick={() => handleViewInitiative(record)}>View</Button>
                    <Button type="link" icon={<EditOutlined />} onClick={() => handleEdit(record)}>Edit</Button>
                  </Space>
                )},
              ]}
              dataSource={initiativesData?.data || []}
              pagination={{
                current: initiativeFilters.page || 1,
                pageSize: initiativeFilters.limit || 20,
                total: initiativesData?.total || 0,
                showSizeChanger: true,
                showTotal: (total) => `Total ${total} initiatives`,
                onChange: (page) => setInitiativeFilters(prev => ({ ...prev, page })),
                onShowSizeChange: (_, size) => setInitiativeFilters(prev => ({ ...prev, limit: size, page: 1 })),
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
        title={editingItem ? `Edit ${activeTab === 'emissions' ? 'Emission Record' : activeTab === 'targets' ? 'Emission Target' : activeTab === 'reports' ? 'Sustainability Report' : activeTab === 'suppliers' ? 'Supplier Assessment' : activeTab === 'products' ? 'Product Sustainability' : 'Initiative'}` : `Create ${activeTab === 'emissions' ? 'Emission Record' : activeTab === 'targets' ? 'Emission Target' : activeTab === 'reports' ? 'Sustainability Report' : activeTab === 'suppliers' ? 'Supplier Assessment' : activeTab === 'products' ? 'Product Sustainability' : 'Initiative'}`}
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
        <Form form={form} layout="vertical" initialValues={editingItem || { status: 'draft' }}>
          <Tabs defaultActiveKey="basic">
            {activeTab === 'emissions' && (
              <>
                <TabPane tab="Basic Info" key="basic" style={{ padding: 16 }}>
                  <Row gutter={16}>
                    <Col span={12}><Form.Item name="record_number" label="Record Number" rules={[{ required: true }]}><Input placeholder="AUTO" disabled={!editingItem} /></Form.Item></Col>
                    <Col span={12}><Form.Item name="scope" label="Scope" rules={[{ required: true }]}><Select placeholder="Select Scope"><Option value={1}>Scope 1</Option><Option value={2}>Scope 2</Option><Option value={3}>Scope 3</Option></Select></Form.Item></Col>
                    <Col span={12}><Form.Item name="category" label="Category" rules={[{ required: true }]}><Select placeholder="Select Category"><Option value="stationary_combustion">Stationary Combustion</Option><Option value="mobile_combustion">Mobile Combustion</Option><Option value="fugitive_emissions">Fugitive Emissions</Option><Option value="purchased_electricity">Purchased Electricity</Option><Option value="purchased_heat">Purchased Heat</Option><Option value="purchased_steam">Purchased Steam</Option><Option value="purchased_cooling">Purchased Cooling</Option><Option value="business_travel">Business Travel</Option><Option value="employee_commuting">Employee Commuting</Option><Option value="waste_generated">Waste Generated</Option><Option value="upstream_transportation">Upstream Transportation</Option><Option value="downstream_transportation">Downstream Transportation</Option></Select></Form.Item></Col>
                    <Col span={12}><Form.Item name="source" label="Source" rules={[{ required: true }]}><Input placeholder="Emission source" /></Form.Item></Col>
                    <Col span={12}><Form.Item name="activity_data" label="Activity Data" rules={[{ required: true }]}><InputNumber min={0} placeholder="0" /></Form.Item></Col>
                    <Col span={12}><Form.Item name="activity_unit" label="Activity Unit" rules={[{ required: true }]}><Input placeholder="e.g., kWh, liters, km" /></Form.Item></Col>
                    <Col span={12}><Form.Item name="emission_factor" label="Emission Factor" rules={[{ required: true }]}><InputNumber min={0} placeholder="0" /></Form.Item></Col>
                    <Col span={12}><Form.Item name="emission_factor_unit" label="EF Unit" rules={[{ required: true }]}><Input placeholder="e.g., kg CO2e/kWh" /></Form.Item></Col>
                    <Col span={12}><Form.Item name="emission_factor_source" label="EF Source" rules={[{ required: true }]}><Input placeholder="e.g., IPCC 2006, DEFRA 2023" /></Form.Item></Col>
                    <Col span={12}><Form.Item name="emission_factor_year" label="EF Year" rules={[{ required: true }]}><InputNumber min={2000} max={2030} placeholder="2023" /></Form.Item></Col>
                    <Col span={12}><Form.Item name="calculation_method" label="Calculation Method"><Input placeholder="e.g., Direct measurement, Calculation" /></Form.Item></Col>
                    <Col span={12}><Form.Item name="reporting_period_start" label="Period Start" rules={[{ required: true }]}><DatePicker format="YYYY-MM-DD" /></Form.Item></Col>
                    <Col span={12}><Form.Item name="reporting_period_end" label="Period End" rules={[{ required: true }]}><DatePicker format="YYYY-MM-DD" /></Form.Item></Col>
                    <Col span={24}><Form.Item name="notes" label="Notes"><TextArea rows={3} placeholder="Notes" /></Form.Item></Col>
                  </Row>
                </TabPane>
              </>
            )}
            {activeTab === 'targets' && (
              <>
                <TabPane tab="Basic Info" key="basic" style={{ padding: 16 }}>
                  <Row gutter={16}>
                    <Col span={12}><Form.Item name="target_number" label="Target Number" rules={[{ required: true }]}><Input placeholder="AUTO" disabled={!editingItem} /></Form.Item></Col>
                    <Col span={12}><Form.Item name="name" label="Name" rules={[{ required: true }]}><Input placeholder="Target Name" /></Form.Item></Col>
                    <Col span={12}><Form.Item name="type" label="Type" rules={[{ required: true }]}><Select placeholder="Select Type"><Option value="absolute_reduction">Absolute Reduction</Option><Option value="intensity_reduction">Intensity Reduction</Option><Option value="renewable_energy">Renewable Energy</Option><Option value="net_zero">Net Zero</Option><Option value="science_based">Science-Based</Option></Select></Form.Item></Col>
                    <Col span={12}><Form.Item name="scope" label="Scope" rules={[{ required: true }]}><Select placeholder="Select Scope"><Option value={1}>Scope 1</Option><Option value={2}>Scope 2</Option><Option value={3}>Scope 3</Option><Option value="all">All Scopes</Option></Select></Form.Item></Col>
                    <Col span={12}><Form.Item name="baseline_year" label="Baseline Year" rules={[{ required: true }]}><InputNumber min={2000} max={2030} placeholder="2020" /></Form.Item></Col>
                    <Col span={12}><Form.Item name="baseline_emissions" label="Baseline Emissions" rules={[{ required: true }]}><InputNumber min={0} placeholder="0" /></Form.Item></Col>
                    <Col span={12}><Form.Item name="target_year" label="Target Year" rules={[{ required: true }]}><InputNumber min={2020} max={2050} placeholder="2030" /></Form.Item></Col>
                    <Col span={12}><Form.Item name="target_reduction_percent" label="Reduction %" rules={[{ required: true }]}><InputNumber min={0} max={100} placeholder="50" /></Form.Item></Col>
                    <Col span={12}><Form.Item name="status" label="Status"><Select placeholder="Select Status"><Option value="draft">Draft</Option><Option value="active">Active</Option></Select></Form.Item></Col>
                    <Col span={24}><Form.Item name="description" label="Description"><TextArea rows={3} placeholder="Target description" /></Form.Item></Col>
                  </Row>
                </TabPane>
                <TabPane tab="Milestones" key="milestones" style={{ padding: 16 }}>
                  <Form.Item name="milestones" label="Milestones (JSON)"><TextArea rows={6} placeholder='[{"year": 2025, "target_emissions": 8000, "status": "pending"}]' /></Form.Item>
                </TabPane>
              </>
            )}
            {activeTab === 'reports' && (
              <>
                <TabPane tab="Basic Info" key="basic" style={{ padding: 16 }}>
                  <Row gutter={16}>
                    <Col span={12}><Form.Item name="report_number" label="Report Number" rules={[{ required: true }]}><Input placeholder="AUTO" disabled={!editingItem} /></Form.Item></Col>
                    <Col span={12}><Form.Item name="name" label="Name" rules={[{ required: true }]}><Input placeholder="Report Name" /></Form.Item></Col>
                    <Col span={12}><Form.Item name="framework" label="Framework" rules={[{ required: true }]}><Select placeholder="Select Framework"><Option value="GRI">GRI</Option><Option value="SASB">SASB</Option><Option value="TCFD">TCFD</Option><Option value="CDP">CDP</Option><Option value="CSRD">CSRD</Option><Option value="UNGC">UNGC</Option><Option value="ISSB">ISSB</Option><Option value="ESRS">ESRS</Option></Select></Form.Item></Col>
                    <Col span={12}><Form.Item name="status" label="Status"><Select placeholder="Select Status"><Option value="draft">Draft</Option><Option value="in_review">In Review</Option></Select></Form.Item></Col>
                    <Col span={12}><Form.Item name="reporting_period_start" label="Period Start" rules={[{ required: true }]}><DatePicker format="YYYY-MM-DD" /></Form.Item></Col>
                    <Col span={12}><Form.Item name="reporting_period_end" label="Period End" rules={[{ required: true }]}><DatePicker format="YYYY-MM-DD" /></Form.Item></Col>
                    <Col span={24}><Form.Item name="description" label="Description"><TextArea rows={3} placeholder="Report description" /></Form.Item></Col>
                  </Row>
                </TabPane>
                <TabPane tab="Emissions" key="emissions" style={{ padding: 16 }}>
                  <Form.Item name="total_emissions" label="Total Emissions"><InputNumber min={0} placeholder="0" /></Form.Item>
                  <Row gutter={16}>
                    <Col span={6}><Form.Item name="scope1_emissions" label="Scope 1"><InputNumber min={0} placeholder="0" /></Form.Item></Col>
                    <Col span={6}><Form.Item name="scope2_emissions" label="Scope 2"><InputNumber min={0} placeholder="0" /></Form.Item></Col>
                    <Col span={6}><Form.Item name="scope3_emissions" label="Scope 3"><InputNumber min={0} placeholder="0" /></Form.Item></Col>
                  </Row>
                </TabPane>
                <TabPane tab="Sections" key="sections" style={{ padding: 16 }}>
                  <Form.Item name="sections" label="Report Sections (JSON)"><TextArea rows={6} placeholder='[{"title": "Governance", "content": "..."}]' /></Form.Item>
                </TabPane>
              </>
            )}
            {activeTab === 'suppliers' && (
              <>
                <TabPane tab="Assessment" key="basic" style={{ padding: 16 }}>
                  <Row gutter={16}>
                    <Col span={12}><Form.Item name="supplier_id" label="Supplier ID" rules={[{ required: true }]}><Input placeholder="Supplier ID" /></Form.Item></Col>
                    <Col span={12}><Form.Item name="assessment_date" label="Assessment Date" rules={[{ required: true }]}><DatePicker format="YYYY-MM-DD" /></Form.Item></Col>
                    <Col span={12}><Form.Item name="environmental_score" label="Environmental Score" rules={[{ required: true }]}><InputNumber min={0} max={100} placeholder="75" /></Form.Item></Col>
                    <Col span={12}><Form.Item name="social_score" label="Social Score" rules={[{ required: true }]}><InputNumber min={0} max={100} placeholder="80" /></Form.Item></Col>
                    <Col span={12}><Form.Item name="governance_score" label="Governance Score" rules={[{ required: true }]}><InputNumber min={0} max={100} placeholder="85" /></Form.Item></Col>
                    <Col span={12}><Form.Item name="status" label="Status"><Select placeholder="Select Status"><Option value="pending">Pending</Option><Option value="in_progress">In Progress</Option></Select></Form.Item></Col>
                    <Col span={24}><Form.Item name="findings" label="Findings (JSON)"><TextArea rows={5} placeholder='[{"category": "energy", "finding": "High energy usage", "severity": "high", "recommendation": "Install solar panels"}]' /></Form.Item></Col>
                    <Col span={24}><Form.Item name="action_plan" label="Action Plan (JSON)"><TextArea rows={5} placeholder='[{"action": "Install solar", "responsible": "Facilities", "due_date": "2024-12-31", "status": "pending"}]' /></Form.Item></Col>
                  </Row>
                </TabPane>
              </>
            )}
            {activeTab === 'products' && (
              <>
                <TabPane tab="Basic Info" key="basic" style={{ padding: 16 }}>
                  <Row gutter={16}>
                    <Col span={12}><Form.Item name="product_id" label="Product ID" rules={[{ required: true }]}><Input placeholder="Product ID" /></Form.Item></Col>
                    <Col span={12}><Form.Item name="carbon_footprint_kg_co2e" label="Carbon Footprint (kg CO2e)" rules={[{ required: true }]}><InputNumber min={0} placeholder="0" /></Form.Item></Col>
                    <Col span={12}><Form.Item name="lifecycle_stage" label="Lifecycle Stage" rules={[{ required: true }]}><Select placeholder="Select Stage"><Option value="cradle_to_gate">Cradle to Gate</Option><Option value="cradle_to_grave">Cradle to Grave</Option><Option value="gate_to_gate">Gate to Gate</Option></Select></Form.Item></Col>
                    <Col span={12}><Form.Item name="lca_standard" label="LCA Standard" rules={[{ required: true }]}><Input placeholder="ISO 14040/44" /></Form.Item></Col>
                    <Col span={12}><Form.Item name="circularity_score" label="Circularity Score" rules={[{ required: true }]}><InputNumber min={0} max={100} placeholder="50" /></Form.Item></Col>
                    <Col span={12}><Form.Item name="recyclability_percent" label="Recyclability %" rules={[{ required: true }]}><InputNumber min={0} max={100} placeholder="80" /></Form.Item></Col>
                    <Col span={12}><Form.Item name="recycled_content_percent" label="Recycled Content %" rules={[{ required: true }]}><InputNumber min={0} max={100} placeholder="30" /></Form.Item></Col>
                    <Col span={12}><Form.Item name="packaging_weight_kg" label="Packaging Weight (kg)"><InputNumber min={0} placeholder="0.5" /></Form.Item></Col>
                    <Col span={12}><Form.Item name="packaging_recyclable_percent" label="Packaging Recyclable %"><InputNumber min={0} max={100} placeholder="100" /></Form.Item></Col>
                    <Col span={12}><Form.Item name="certifications" label="Certifications"><Select mode="tags" placeholder="Add certifications" style={{ width: '100%' }}><Option value="ISO 14001">ISO 14001</Option><Option value="Cradle to Cradle">Cradle to Cradle</Option><Option value="EPEAT">EPEAT</Option></Select></Form.Item></Col>
                  </Row>
                </TabPane>
              </>
            )}
            {activeTab === 'initiatives' && (
              <>
                <TabPane tab="Basic Info" key="basic" style={{ padding: 16 }}>
                  <Row gutter={16}>
                    <Col span={12}><Form.Item name="initiative_number" label="Initiative Number" rules={[{ required: true }]}><Input placeholder="AUTO" disabled={!editingItem} /></Form.Item></Col>
                    <Col span={12}><Form.Item name="name" label="Name" rules={[{ required: true }]}><Input placeholder="Initiative Name" /></Form.Item></Col>
                    <Col span={12}><Form.Item name="category" label="Category" rules={[{ required: true }]}><Select placeholder="Select Category"><Option value="energy_efficiency">Energy Efficiency</Option><Option value="renewable_energy">Renewable Energy</Option><Option value="waste_reduction">Waste Reduction</Option><Option value="water_conservation">Water Conservation</Option><Option value="sustainable_sourcing">Sustainable Sourcing</Option><Option value="carbon_offset">Carbon Offset</Option><Option value="employee_engagement">Employee Engagement</Option><Option value="community">Community</Option></Select></Form.Item></Col>
                    <Col span={12}><Form.Item name="status" label="Status"><Select placeholder="Select Status"><Option value="planning">Planning</Option><Option value="active">Active</Option></Select></Form.Item></Col>
                    <Col span={12}><Form.Item name="start_date" label="Start Date" rules={[{ required: true }]}><DatePicker format="YYYY-MM-DD" /></Form.Item></Col>
                    <Col span={12}><Form.Item name="target_end_date" label="Target End Date" rules={[{ required: true }]}><DatePicker format="YYYY-MM-DD" /></Form.Item></Col>
                    <Col span={12}><Form.Item name="budget" label="Budget" rules={[{ required: true }]}><InputNumber min={0} placeholder="1000000" /></Form.Item></Col>
                    <Col span={24}><Form.Item name="description" label="Description"><TextArea rows={3} placeholder="Initiative description" /></Form.Item></Col>
                  </Row>
                </TabPane>
                <TabPane tab="KPIs" key="kpis" style={{ padding: 16 }}>
                  <Form.Item name="kpis" label="KPIs (JSON)"><TextArea rows={5} placeholder='[{"name": "Energy saved", "target": 500000, "current": 120000, "unit": "kWh"}]' /></Form.Item>
                </TabPane>
                <TabPane tab="Team" key="team" style={{ padding: 16 }}>
                 <Form.Item name="team_members" label="Team Members"><Select mode="tags" placeholder="Add members" style={{ width: '100%' }}><Option value="user1">John Doe</Option><Option value="user2">Jane Smith</Option></Select></Form.Item>
                </TabPane>
              </>
            )}
          </Tabs>
        </Form>
      </Modal>
    </Content>
  );
}
