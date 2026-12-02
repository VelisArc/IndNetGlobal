'use client';

import { useState } from 'react';
import {
  Layout, Card, Table, Button, Tag, Input, Select, Tabs, Modal, Form, Space,
  Typography, Row, Col, Statistic, Badge, Alert, Divider, InputNumber,
} from 'antd';
import {
  PlusOutlined, EditOutlined, EyeOutlined, SearchOutlined, ExclamationCircleOutlined,
  SyncOutlined, ClockCircleOutlined, AlertOutlined, RedoOutlined,
} from '@ant-design/icons';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/lib/api-client';
import { format } from 'date-fns';
import { TextArea } from 'antd';

const { Title, Text, Paragraph } = Typography;
const { TabPane } = Tabs;
const { Content } = Layout;
const { Option } = Select;

interface ProcessEvent {
  id: string;
  case_id: string;
  activity_name: string;
  activity_type: string | null;
  resource_user: string | null;
  timestamp: string;
  lifecycle_state: string;
  attributes: any;
}

interface ProcessModel {
  id: string;
  name: string;
  process_scope: string;
  case_count: number;
  median_cycle_time_hours: number;
  status: string;
  discovered_at: string;
}

interface Bottleneck {
  id: string;
  model_id: string;
  activity_from: string;
  activity_to: string;
  median_wait_time_hours: number;
  case_count: number;
  severity: string;
  root_cause_hint: string | null;
  improvement_potential_hours: number;
}

export default function ProcessMiningPage() {
  const [activeTab, setActiveTab] = useState('discovery');
  const [showDiscoverModal, setShowDiscoverModal] = useState(false);
  const [discoverDiscoverForm] = Form.useForm();
  const queryClient = useQueryClient();

  /* ------------------------------------------------- Models / discovery */
  const { data: models, isLoading: mLoading } = useQuery<ProcessModel[]>({
    queryKey: ['pm-models'],
    queryFn: async () => {
      const res = await apiClient.get('/private/pm/models');
      return res.data;
    },
  });

  const discoverModel = useMutation({
    mutationFn: (body: any) => apiClient.post('/private/pm/models', body),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['pm-models'] }),
  });

  /* ------------------------------------------------- Events */
  const [eFilters, setEFilters] = useState({ case_id: '', activity: '', page: 1, limit: 30 });
  const { data: eventsData, isLoading: eLoading } = useQuery<{ items: ProcessEvent[]; total: number }>({
    queryKey: ['pm-events', eFilters],
    queryFn: async () => {
      const p = new URLSearchParams();
      if (eFilters.case_id) p.append('case_id', eFilters.case_id);
      if (eFilters.activity) p.append('activity_name', eFilters.activity);
      p.append('page', String(eFilters.page));
      p.append('limit', String(eFilters.limit));
      const res = await apiClient.get(`/private/pm/events?${p}`);
      return res.data;
    },
  });

  const ingestEvent = useMutation({
    mutationFn: (body: any) => apiClient.post('/private/pm/events', body),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['pm-events'] }),
  });

  /* ------------------------------------------------- Variants */
  const { data: variants, isLoading: vLoading } = useQuery<any[]>({
    queryKey: ['pm-variants'],
    queryFn: async () => {
      const res = await apiClient.get('/private/pm/variants');
      return res.data;
    },
  });

  const computeVariants = useMutation({
    mutationFn: (body: any) => apiClient.post('/private/pm/variants', body),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['pm-variants'] }),
  });

  /* ------------------------------------------------- Bottlenecks */
  const { data: bottlenecks, isLoading: bLoading } = useQuery<Bottleneck[]>({
    queryKey: ['pm-bottlenecks'],
    queryFn: async () => {
      const res = await apiClient.get('/private/pm/bottlenecks');
      return res.data;
    },
  });

  const detectBottlenecks = useMutation({
    mutationFn: (body: any) => apiClient.post('/private/pm/bottlenecks', body),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['pm-bottlenecks'] }),
  });

  const sevColor: Record<string, string> = { low: 'success', medium: 'warning', high: 'error', critical: 'error' };

  return (
    <Content style={{ padding: 24, background: '#f0f2f5', minHeight: '100vh' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
        <div>
          <Title level={2}>Process Mining & Intelligence</Title>
          <Text type="secondary">Discover how processes actually run — variants, bottlenecks, conformance</Text>
        </div>
        <Tabs defaultActiveKey="discovery" onChange={setActiveTab} size="small" style={{ width: 620 }}>
          <TabPane tab="Process Discovery" key="discovery" />
          <TabPane tab="Event Log" key="events" />
          <TabPane tab="Variants" key="variants" />
          <TabPane tab="Bottlenecks" key="bottlenecks" />
          <TabPane tab="Conformance" key="conformance" />
        </Tabs>
      </div>

      {/* ================= DISCOVERY ================= */}
      {activeTab === 'discovery' && (
        <>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
            <div>
              <Text strong>Discovered Process Models</Text>
              <Text type="secondary">Directly-follows graphs reconstructed from event logs</Text>
            </div>
            <Button type="primary" icon={<PlusOutlined />} onClick={() => setShowDiscoverModal(true)}>Discover Model</Button>
          </div>

          <Card>
            {mLoading ? (
              <div style={{ textAlign: 'center', padding: 48 }}>
                <Text type="secondary" style={{ marginTop: 16, display: 'block' }}>Loading models...</Text>
              </div>
            ) : models?.length === 0 ? (
              <div style={{ textAlign: 'center', padding: 48 }}>
                <Alert message="No process models discovered yet" description="Ingest events, then discover a model." type="info" showIcon />
              </div>
            ) : (
              <Table
                columns={[
                  { title: 'Name', dataIndex: 'name', key: 'name', width: 200 },
                  { title: 'Scope', dataIndex: 'process_scope', key: 'scope', width: 150 },
                  { title: 'Cases', dataIndex: 'case_count', key: 'cases', width: 90, align: 'right' },
                  { title: 'Median Cycle (h)', dataIndex: 'median_cycle_time_hours', key: 'median', width: 130, align: 'right', render: (v: number) => v.toFixed(1) },
                  { title: 'Status', dataIndex: 'status', key: 'status', width: 100, render: (s: string) => <Tag color={s === 'active' ? 'success' : 'default'}>{s}</Tag> },
                  { title: 'Discovered', dataIndex: 'discovered_at', key: 'discovered', width: 150, render: (v: string) => format(new Date(v), 'MMM d, yyyy') },
                ]}
                dataSource={models || []}
                rowKey="id" bordered size="middle"
              />
            )}
          </Card>

          <Modal
            title="Discover Process Model"
            open={!!showDiscoverModal}
            onCancel={() => setShowDiscoverModal(false)}
            width={600}
            footer={[
              <Button key="cancel" onClick={() => setShowDiscoverModal(false)}>Cancel</Button>,
              <Button key="submit" type="primary" loading={discoverModel.isPending} onClick={() => {
                discoverDiscoverForm.validateFields().then((vals) => {
                  discoverModel.mutate({ process_scope: vals.process_scope, name: vals.name });
                  setShowDiscoverModal(false);
                }).catch(() => {});
              }}>Discover</Button>
            ]}
          >
            <Form form={discoverDiscoverForm} layout="vertical" style={{ padding: 24 }} colon={false}>
              <Form.Item name="name" label="Model Name *" rules={[{ required: true }]}><Input placeholder="e.g. Procure-to-Pay" /></Form.Item>
              <Form.Item name="process_scope" label="Process Scope *" rules={[{ required: true }]}><Input placeholder="e.g. procure-to-pay" /></Form.Item>
            </Form>
          </Modal>
        </>
      )}

      {/* ================= EVENTS ================= */}
      {activeTab === 'events' && (
        <>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
            <div>
              <Text strong>Event Log</Text>
              <Text type="secondary">Raw events ingested from domain events, audit and module emitters</Text>
            </div>
          </div>

          <Card style={{ marginBottom: 16 }}>
            <Form layout="inline" onValuesChange={setEFilters} initialValues={eFilters}>
              <Form.Item name="case_id" label="Case ID"><Input placeholder="PO / invoice / shipment id" style={{ width: 200 }} allowClear /></Form.Item>
              <Form.Item name="activity" label="Activity"><Input placeholder="e.g. po.approved" style={{ width: 180 }} allowClear /></Form.Item>
            </Form>
          </Card>

          <Card>
            {eLoading ? (
              <div style={{ textAlign: 'center', padding: 48 }}>
                <Text type="secondary" style={{ marginTop: 16, display: 'block' }}>Loading events...</Text>
              </div>
            ) : (
              <Table
                columns={[
                  { title: 'Case ID', dataIndex: 'case_id', key: 'case', width: 150 },
                  { title: 'Activity', dataIndex: 'activity_name', key: 'activity', width: 180 },
                  { title: 'Type', dataIndex: 'activity_type', key: 'atype', width: 110 },
                  { title: 'Resource', dataIndex: 'resource_user', key: 'resource', width: 130 },
                  { title: 'Lifecycle', dataIndex: 'lifecycle_state', key: 'lifecycle', width: 110 },
                  { title: 'Timestamp', dataIndex: 'timestamp', key: 'ts', width: 160, render: (v: string) => format(new Date(v), 'MMM d, HH:mm:ss') },
                ]}
                dataSource={eventsData?.items || []}
                pagination={{
                  current: eFilters.page, pageSize: eFilters.limit, total: eventsData?.total || 0,
                  onChange: (page) => setEFilters(prev => ({ ...prev, page })),
                }}
                rowKey="id" bordered size="middle"
              />
            )}
          </Card>

          <Card style={{ marginTop: 16 }}>
            <Form form={Form.useForm()} layout="vertical" style={{ padding: 24 }} colon={false} onFinish={(vals) => {
              ingestEvent.mutate({
                case_id: vals.case_id,
                activity_name: vals.activity_name,
                activity_type: vals.activity_type || undefined,
                resource_user: vals.resource_user || undefined,
                timestamp: vals.timestamp,
                attributes: JSON.parse(vals.attributes || '{}'),
              });
            }}>
              <Row gutter={16}>
                <Col span={10}><Form.Item name="case_id" label="Case ID *" rules={[{ required: true }]}><Input placeholder="PO-1001" /></Form.Item></Col>
                <Col span={12}><Form.Item name="activity_name" label="Activity Name *" rules={[{ required: true }]}><Input placeholder="po.approved" /></Form.Item></Col>
                <Col span={8}><Form.Item name="activity_type" label="Activity Type"><Input placeholder="approval" /></Form.Item></Col>
                <Col span={10}><Form.Item name="resource_user" label="Resource User"><Input placeholder="user id" /></Form.Item></Col>
                <Col span={10}><Form.Item name="timestamp" label="Timestamp"><Input placeholder="ISO date" /></Form.Item></Col>
                <Col span={24}><Form.Item name="attributes" label="Attributes (JSON)"><TextArea rows={3} placeholder='{ "amount": 5000 }' /></Form.Item></Col>
                <Col span={24} style={{ textAlign: 'right' }}>
                  <Button type="primary" htmlType="submit">Ingest Event</Button>
                </Col>
              </Row>
            </Form>
          </Card>
        </>
      )}

      {/* ================= VARIANTS ================= */}
      {activeTab === 'variants' && (
        <>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
            <div>
              <Text strong>Process Variants</Text>
              <Text type="secondary">Distinct activity sequences observed across cases</Text>
            </div>
            <Button icon={<RedoOutlined />} onClick={() => void computeVariants.mutate({})} disabled />
          </div>

          <Card>
            {vLoading ? (
              <div style={{ textAlign: 'center', padding: 48 }}>
                <Text type="secondary" style={{ marginTop: 16, display: 'block' }}>Loading variants...</Text>
              </div>
            ) : (
              <Table
                columns={[
                  { title: 'Variant Trace', dataIndex: 'variant_trace', key: 'trace', width: 340, render: (v: string[]) => v.join(' → ') },
                  { title: 'Frequency', dataIndex: 'frequency', key: 'freq', width: 100, align: 'right' },
                  { title: '% of Cases', dataIndex: 'percent_of_cases', key: 'pct', width: 100, align: 'right', render: (v: number) => v.toFixed(1) + '%' },
                  { title: 'Median (h)', dataIndex: 'median_duration_hours', key: 'median', width: 110, align: 'right', render: (v: number) => v.toFixed(1) },
                  { title: 'P90 (h)', dataIndex: 'p90_duration_hours', key: 'p90', width: 100, align: 'right', render: (v: number) => v.toFixed(1) },
                ]}
                dataSource={variants || []}
                rowKey="trace" bordered size="middle"
              />
            )}
          </Card>
        </>
      )}

      {/* ================= BOTTLENECKS ================= */}
      {activeTab === 'bottlenecks' && (
        <>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
            <div>
              <Text strong>Bottlenecks</Text>
              <Text type="secondary">Slow transitions between activities with case impact</Text>
            </div>
            <Button type="primary" icon={<RedoOutlined />} onClick={() => void detectBottlenecks.mutate({ threshold_wait_hours: 4 })}>Detect Bottlenecks</Button>
          </div>

          <Card>
            {bLoading ? (
              <div style={{ textAlign: 'center', padding: 48 }}>
                <Text type="secondary" style={{ marginTop: 16, display: 'block' }}>Loading bottlenecks...</Text>
              </div>
            ) : bottlenecks?.length === 0 ? (
              <div style={{ textAlign: 'center', padding: 48 }}>
                <Alert message="No bottlenecks detected" description="Detect bottlenecks on a discovered model." type="info" showIcon />
              </div>
            ) : (
              <Table
                columns={[
                  { title: 'From → To', dataIndex: 'activity_from', key: 'from', width: 200, render: (_, r: Bottleneck) => `${r.activity_from} → ${r.activity_to}` },
                  { title: 'Median Wait (h)', dataIndex: 'median_wait_time_hours', key: 'wait', width: 130, align: 'right', render: (v: number) => v.toFixed(1) },
                  { title: 'Cases', dataIndex: 'case_count', key: 'cases', width: 80, align: 'right' },
                  { title: 'Severity', dataIndex: 'severity', key: 'sev', width: 100, render: (s: string) => <Tag color={sevColor[s] || 'default'}>{s}</Tag> },
                  { title: 'Improvement Potential (h)', dataIndex: 'improvement_potential_hours', key: 'pot', width: 150, align: 'right', render: (v: number) => v.toFixed(1) },
                  { title: 'Root Cause Hint', dataIndex: 'root_cause_hint', key: 'hint', width: 300 },
                ]}
                dataSource={bottlenecks || []}
                rowKey="id" bordered size="middle"
              />
            )}
          </Card>
        </>
      )}

      {/* ================= CONFORMANCE ================= */}
      {activeTab === 'conformance' && (
        <Card>
          <Text type="secondary">Conformance checking — whether each case trace conforms to the discovered model.</Text>
          <Alert message="Conformance checker — check a case against a model" type="info" showIcon style={{ marginTop: 16 }} />
        </Card>
      )}
    </Content>
  );
}
