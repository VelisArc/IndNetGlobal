'use client';

import { useState } from 'react';
import {
  Layout, Card, Table, Button, Tag, Input, Select, Tabs, Modal, Form, Space,
  Typography, Row, Col, Statistic, Badge, Alert, Divider, InputNumber, DatePicker,
} from 'antd';
import {
  PlusOutlined, EditOutlined, EyeOutlined, SearchOutlined, ExclamationCircleOutlined,
  SyncOutlined, ClockCircleOutlined, AlertOutlined, RedoOutlined, LeafOutlined,
} from '@ant-design/icons';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/lib/api-client';
import { format } from 'date-fns';

const { Title, Text, Paragraph } = Typography;
const { TabPane } = Tabs;
const { Content } = Layout;
const { Option } = Select;

interface CarbonEmission {
  id: string;
  scope: string;
  category: string;
  source: string | null;
  activity_data: number;
  activity_unit: string | null;
  emission_value_tco2e: number;
  period_start: string;
  period_end: string;
  created_at: string;
}

interface EmissionFactor {
  id: string;
  name: string;
  category: string;
  factor_value: number;
  unit: string;
  source: string | null;
  region: string | null;
  year: number | null;
}

interface Metrics {
  scope1_tco2e: number;
  scope2_tco2e: number;
  scope3_tco2e: number;
  total_tco2e: number;
  by_scope: Record<string, number>;
  by_category: Record<string, number>;
  active_targets: number;
  retired_offsets_tco2e: number;
  net_emissions_tco2e: number;
}

export default function CarbonPage() {
  const [activeTab, setActiveTab] = useState('emissions');
  const [showEmissionModal, setShowEmissionModal] = useState(false);
  const queryClient = useQueryClient();

  /* ------------------------------------------------- Emissions */
  const [eFilters, setEFilters] = useState({ scope: '', category: '', page: 1, limit: 30 });
  const { data: emissionsData, isLoading: eLoading } = useQuery<{ items: CarbonEmission[]; total: number }>({
    queryKey: ['carbon-emissions', eFilters],
    queryFn: async () => {
      const p = new URLSearchParams();
      if (eFilters.scope) p.append('scope', eFilters.scope);
      if (eFilters.category) p.append('category', eFilters.category);
      p.append('page', String(eFilters.page));
      p.append('limit', String(eFilters.limit));
      const res = await apiClient.get(`/private/carbon/emissions?${p}`);
      return res.data;
    },
  });

  const recordEmission = useMutation({
    mutationFn: (body: any) => apiClient.post('/private/carbon/emissions', body),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['carbon-emissions'] });
      queryClient.invalidateQueries({ queryKey: ['carbon-metrics'] });
    },
  });

  /* ------------------------------------------------- Factors */
  const { data: factors, isLoading: fLoading } = useQuery<EmissionFactor[]>({
    queryKey: ['carbon-factors'],
    queryFn: async () => {
      const res = await apiClient.get('/private/carbon/factors');
      return res.data;
    },
  });

  /* ------------------------------------------------- Metrics */
  const { data: metrics, isLoading: metricsLoading } = useQuery<Metrics>({
    queryKey: ['carbon-metrics'],
    queryFn: async () => {
      const res = await apiClient.get('/private/carbon/metrics');
      return res.data;
    },
  });

  const scopeColor: Record<string, string> = { scope_1: 'red', scope_2: 'orange', scope_3: 'blue' };

  return (
    <Content style={{ padding: 24, background: '#f0f2f5', minHeight: '100vh' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
        <div>
          <Title level={2}>Carbon Accounting & SBTi Targets</Title>
          <Text type="secondary">Scope 1/2/3 tracking, Science-Based Targets, reduction pathways & offsets</Text>
        </div>
        <Tabs defaultActiveKey="emissions" onChange={setActiveTab} size="small" style={{ width: 620 }}>
          <TabPane tab="Emissions" key="emissions" />
          <TabPane tab="Emission Factors" key="factors" />
          <TabPane tab="Scope 3 (Spend)" key="scope3" />
          <TabPane tab="SBTi Targets" key="targets" />
          <TabPane tab="Reduction Pathway" key="pathway" />
          <TabPane tab="Offsets" key="offsets" />
        </Tabs>
      </div>

      {/* Metrics strip */}
      <Row gutter={16} style={{ marginBottom: 24 }}>
        <Col span={6}>
          <Card><Statistic title="Scope 1 (tCO₂e)" value={metrics?.scope1_tco2e ?? 0} precision={2} valueStyle={{ color: '#f5222d' }} /></Card>
        </Col>
        <Col span={6}>
          <Card><Statistic title="Scope 2 (tCO₂e)" value={metrics?.scope2_tco2e ?? 0} precision={2} valueStyle={{ color: '#faad14' }} /></Card>
        </Col>
        <Col span={6}>
          <Card><Statistic title="Scope 3 (tCO₂e)" value={metrics?.scope3_tco2e ?? 0} precision={2} valueStyle={{ color: '#1890ff' }} /></Card>
        </Col>
        <Col span={6}>
          <Card><Statistic title="Total / Net" value={`${(metrics?.total_tco2e ?? 0).toFixed(2)} / ${(metrics?.net_emissions_tco2e ?? 0).toFixed(2)}`} precision={0} /></Card>
        </Col>
      </Row>

      {/* ================= EMISSIONS ================= */}
      {activeTab === 'emissions' && (
        <>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
            <div>
              <Text strong>GHG Emissions</Text>
              <Text type="secondary">Activity data × emission factor = tCO₂e</Text>
            </div>
            <Button type="primary" icon={<PlusOutlined />} onClick={() => setShowEmissionModal(true)}>Record Emission</Button>
          </div>

          <Card style={{ marginBottom: 16 }}>
            <Form layout="inline" onValuesChange={setEFilters} initialValues={eFilters}>
              <Form.Item name="scope" label="Scope">
                <Select placeholder="All" style={{ width: 130 }} allowClear>
                  <Option value="scope_1">Scope 1</Option>
                  <Option value="scope_2">Scope 2</Option>
                  <Option value="scope_3">Scope 3</Option>
                </Select>
              </Form.Item>
              <Form.Item name="category" label="Category"><Input placeholder="Category" style={{ width: 160 }} allowClear /></Form.Item>
            </Form>
          </Card>

          <Card>
            {eLoading ? (
              <div style={{ textAlign: 'center', padding: 48 }}>
                <Text type="secondary" style={{ marginTop: 16, display: 'block' }}>Loading emissions...</Text>
              </div>
            ) : (
              <Table
                columns={[
                  { title: 'Scope', dataIndex: 'scope', key: 'scope', width: 90, render: (s: string) => <Tag color={scopeColor[s] || 'default'}>{s}</Tag> },
                  { title: 'Category', dataIndex: 'category', key: 'category', width: 160 },
                  { title: 'Source', dataIndex: 'source', key: 'source', width: 140 },
                  { title: 'Activity Data', dataIndex: 'activity_data', key: 'activity', width: 120, align: 'right' },
                  { title: 'Unit', dataIndex: 'activity_unit', key: 'unit', width: 90 },
                  { title: 'tCO₂e', dataIndex: 'emission_value_tco2e', key: 'tco2e', width: 110, align: 'right', render: (v: number) => v.toFixed(3) },
                  { title: 'Period', dataIndex: 'period_end', key: 'period', width: 150, render: (v: string) => format(new Date(v), 'MMM d, yyyy') },
                ]}
                dataSource={emissionsData?.items || []}
                pagination={{
                  current: eFilters.page, pageSize: eFilters.limit, total: emissionsData?.total || 0,
                  onChange: (page) => setEFilters(prev => ({ ...prev, page })),
                }}
                rowKey="id" bordered size="middle"
              />
            )}
          </Card>

          <Modal
            title="Record GHG Emission"
            open={!!showEmissionModal}
            onCancel={() => setShowEmissionModal(false)}
            width={600}
            footer={[
              <Button key="cancel" onClick={() => setShowEmissionModal(false)}>Cancel</Button>,
              <Button key="submit" type="primary" loading={recordEmission.isPending} htmlType="submit" form="record-emission-form">Record</Button>,
            ]}
          >
            <Form form={Form.useForm()} layout="vertical" style={{ padding: 24 }} colon={false} name="record-emission-form" onFinish={(vals) => {
              recordEmission.mutate({
                scope: vals.scope,
                category: vals.category,
                source: vals.source || undefined,
                activity_data: Number(vals.activity_data),
                activity_unit: vals.activity_unit || undefined,
                period_start: vals.period_start,
                period_end: vals.period_end,
              });
            }}>
              <Row gutter={16}>
                <Col span={8}><Form.Item name="scope" label="Scope *" rules={[{ required: true }]}><Select><Option value="scope_1">Scope 1</Option><Option value="scope_2">Scope 2</Option><Option value="scope_3">Scope 3</Option></Select></Form.Item></Col>
                <Col span={10}><Form.Item name="category" label="Category *" rules={[{ required: true }]}><Input placeholder="e.g. purchased_electricity" /></Form.Item></Col>
                <Col span={10}><Form.Item name="source" label="Source"><Input placeholder="e.g. Plant A boiler" /></Form.Item></Col>
                <Col span={8}><Form.Item name="activity_data" label="Activity Data *" rules={[{ required: true }]}><InputNumber placeholder="0" /></Form.Item></Col>
                <Col span={8}><Form.Item name="activity_unit" label="Unit"><Input placeholder="kWh" /></Form.Item></Col>
                <Col span={12}><Form.Item name="period_start" label="Period Start *" rules={[{ required: true }]}><DatePicker format="YYYY-MM-DD" /></Form.Item></Col>
                <Col span={12}><Form.Item name="period_end" label="Period End *" rules={[{ required: true }]}><DatePicker format="YYYY-MM-DD" /></Form.Item></Col>
                <Col span={24} style={{ textAlign: 'right' }}>
                  <Button type="primary" htmlType="submit">Record Emission</Button>
                </Col>
              </Row>
            </Form>
          </Modal>
        </>
      )}

      {/* ================= FACTORS ================= */}
      {activeTab === 'factors' && (
        <>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
            <div>
              <Text strong>Emission Factors</Text>
              <Text type="secondary">Library of activity → tCO₂e conversion factors</Text>
            </div>
          </div>

          <Card>
            {fLoading ? (
              <div style={{ textAlign: 'center', padding: 48 }}>
                <Text type="secondary" style={{ marginTop: 16, display: 'block' }}>Loading factors...</Text>
              </div>
            ) : (
              <Table
                columns={[
                  { title: 'Name', dataIndex: 'name', key: 'name', width: 200 },
                  { title: 'Category', dataIndex: 'category', key: 'category', width: 160 },
                  { title: 'Factor Value', dataIndex: 'factor_value', key: 'factor', width: 130, align: 'right' },
                  { title: 'Unit', dataIndex: 'unit', key: 'unit', width: 120 },
                  { title: 'Source', dataIndex: 'source', key: 'source', width: 150 },
                  { title: 'Region', dataIndex: 'region', key: 'region', width: 120 },
                  { title: 'Year', dataIndex: 'year', key: 'year', width: 80, align: 'right' },
                ]}
                dataSource={factors || []}
                rowKey="id" bordered size="middle"
              />
            )}
          </Card>
        </>
      )}

      {/* ================= SCOPE 3 ================= */}
      {activeTab === 'scope3' && (
        <Card>
          <Text type="secondary">Scope 3 Category 1 (Purchased Goods & Services) estimated from procurement spend per supplier.</Text>
          <Alert message="Spend-based Scope 3 estimation per supplier" type="info" showIcon style={{ marginTop: 16 }} />
        </Card>
      )}

      {/* ================= TARGETS ================= */}
      {activeTab === 'targets' && (
        <Card>
          <Text type="secondary">Science-Based Targets (SBTi-aligned) with base year, target year and reduction % per scope.</Text>
          <Alert message="SBTi target setting & validation tracking" type="info" showIcon style={{ marginTop: 16 }} />
        </Card>
      )}

      {/* ================= PATHWAY ================= */}
      {activeTab === 'pathway' && (
        <Card>
          <Text type="secondary">Yearly reduction pathway from base year to target year — projected vs actual.</Text>
          <Alert message="Reduction pathway tracker" type="info" showIcon style={{ marginTop: 16 }} />
        </Card>
      )}

      {/* ================= OFFSETS ================= */}
      {activeTab === 'offsets' && (
        <Card>
          <Text type="secondary">Carbon offset projects — registry, vintage, volume, retirement.</Text>
          <Alert message="Offset project & retirement tracker" type="info" showIcon style={{ marginTop: 16 }} />
        </Card>
      )}
    </Content>
  );
}
