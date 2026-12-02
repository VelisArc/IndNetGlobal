'use client';

import { useState, useEffect } from 'react';
import {
  Layout, Card, Table, Button, Tag, Input, Select, Tabs, Modal, Form, DatePicker,
  Space, Typography, Row, Col, Statistic, Badge, Alert, Divider, InputNumber,
} from 'antd';
import {
  PlusOutlined, EditOutlined, EyeOutlined, FileTextOutlined, SearchOutlined, DownloadOutlined,
  ExclamationCircleOutlined, CheckCircleOutlined, ClockCircleOutlined, AlertOutlined,
  RedoOutlined, BugOutlined, SyncOutlined, ThunderboltOutlined,
} from '@ant-design/icons';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/lib/api-client';
import { format } from 'date-fns';
import { TextArea } from 'antd';

const { Title, Text, Paragraph } = Typography;
const { TabPane } = Tabs;
const { Content } = Layout;
const { Option } = Select;

interface EIBMessage {
  id: string;
  topic: string;
  subject: string | null;
  message_type: string;
  status: string;
  payload: any;
  headers: any;
  correlation_id: string | null;
  causation_id: string | null;
  retry_count: number;
  max_retries: number;
  next_retry_at: string | null;
  delivered_at: string | null;
  consumed_at: string | null;
  organization_id: string;
  created_at: string;
  updated_at: string;
}

interface DeadLetter {
  id: string;
  topic: string;
  subject: string | null;
  error: string;
  status: string;
  retry_count: number;
  failed_at: string | null;
  organization_id: string;
  created_at: string;
}

interface Metrics {
  total_messages: number;
  by_status: Record<string, number>;
  by_topic: Record<string, number>;
  dead_letter_count: number;
  pending_retries: number;
}

export default function EIBPage() {
  const [activeTab, setActiveTab] = useState('messages');
  const queryClient = useQueryClient();

  /* ------------------------------------------------- Messages tab state */
  const [msgFilters, setMsgFilters] = useState({ topic: '', status: '', q: '', page: 1, limit: 20 });
  const { data: messagesData, isLoading: msgLoading } = useQuery<{ items: EIBMessage[]; total: number }>({
    queryKey: ['eib-messages', msgFilters],
    queryFn: async () => {
      const p = new URLSearchParams();
      if (msgFilters.topic) p.append('topic', msgFilters.topic);
      if (msgFilters.status) p.append('status', msgFilters.status);
      if (msgFilters.q) p.append('q', msgFilters.q);
      p.append('page', String(msgFilters.page));
      p.append('limit', String(msgFilters.limit));
      const res = await apiClient.get(`/private/eib/messages?${p}`);
      return res.data;
    },
  });

  /* ------------------------------------------------- Dead letters tab state */
  const [dlPage, setDlPage] = useState({ page: 1, limit: 20 });
  const { data: deadLettersData, isLoading: dlLoading } = useQuery<{ items: DeadLetter[]; total: number }>({
    queryKey: ['eib-dead-letters', dlPage],
    queryFn: async () => {
      const p = new URLSearchParams();
      p.append('page', String(dlPage.page));
      p.append('limit', String(dlPage.limit));
      const res = await apiClient.get(`/private/eib/dead-letters?${p}`);
      return res.data;
    },
  });

  /* ------------------------------------------------- Metrics */
  const { data: metrics, isLoading: metricsLoading } = useQuery<Metrics>({
    queryKey: ['eib-metrics'],
    queryFn: async () => {
      const res = await apiClient.get('/private/eib/metrics');
      return res.data;
    },
  });

  const replayMessage = useMutation({
    mutationFn: ({ id }: { id: string }) => apiClient.post(`/private/eib/dead-letters/${id}/replay`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['eib-dead-letters'] });
      queryClient.invalidateQueries({ queryKey: ['eib-metrics'] });
    },
  });

  const replayPublishedMessage = useMutation({
    mutationFn: ({ id }: { id: string }) => apiClient.post(`/private/eib/messages/${id}/replay`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['eib-messages'] });
      queryClient.invalidateQueries({ queryKey: ['eib-metrics'] });
    },
  });

  const discardMessage = useMutation({
    mutationFn: ({ id }: { id: string }) => apiClient.post(`/private/eib/dead-letters/${id}/discard`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['eib-dead-letters'] });
      queryClient.invalidateQueries({ queryKey: ['eib-metrics'] });
    },
  });

  const createMessage = useMutation({
    mutationFn: (body: any) => apiClient.post('/private/eib/publish', body),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['eib-messages'] });
      queryClient.invalidateQueries({ queryKey: ['eib-metrics'] });
    },
  });

  const totalMsgs = metrics?.total_messages ?? 0;
  const totalDl = metrics?.dead_letter_count ?? 0;
  const pendingRetries = metrics?.pending_retries ?? 0;

  const statusColor: Record<string, string> = {
    pending: 'warning', delivered: 'success', consumed: 'processing',
    failed: 'error', dead_lettered: 'error', replayed: 'blue', superseded: 'default',
  };

  return (
    <Content style={{ padding: 24, background: '#f0f2f5', minHeight: '100vh' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
        <div>
          <Title level={2}>Enterprise Integration Bus</Title>
          <Text type="secondary">Schema-governed message backbone, routing, transformations & dead-letter queue</Text>
        </div>
        <Tabs defaultActiveKey="messages" onChange={setActiveTab} size="small" style={{ width: 420 }}>
          <TabPane tab="Messages" key="messages" />
          <TabPane tab="Dead Letters" key="dead-letters" />
          <TabPane tab="Routing Rules" key="routing" />
          <TabPane tab="Transformations" key="transformations" />
        </Tabs>
      </div>

      {/* Metrics strip */}
      <Row gutter={16} style={{ marginBottom: 24 }}>
        <Col span={6}>
          <Card><Statistic title="Total Messages" value={totalMsgs} precision={0} /></Card>
        </Col>
        <Col span={6}>
          <Card><Statistic title="Dead Letters" value={totalDl} precision={0} valueStyle={{ color: totalDl > 0 ? '#ff4d4f' : '#52c41a' }} /></Card>
        </Col>
        <Col span={6}>
          <Card><Statistic title="Pending Retries" value={pendingRetries} precision={0} valueStyle={{ color: pendingRetries > 0 ? '#faad14' : '#52c41a' }} /></Card>
        </Col>
        <Col span={6}>
          <Card><Statistic title="By Topic" value={Object.keys(metrics?.by_topic || {}).length} precision={0} /></Card>
        </Col>
      </Row>

      {/* ================= MESSAGES TAB ================= */}
      {activeTab === 'messages' && (
        <>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
            <div>
              <Text strong>Messages</Text>
              <Text type="secondary">Every message published to the bus, tenant-scoped</Text>
            </div>
            <Button type="primary" icon={<PlusOutlined />} onClick={() => setActiveTab('messages')} disabled />
            <Button icon={<RedoOutlined />} onClick={() => queryClient.invalidateQueries({ queryKey: ['eib-messages'] })}>Refresh</Button>
          </div>

          <Card style={{ marginBottom: 16 }}>
            <Form layout="inline" onValuesChange={setMsgFilters} initialValues={msgFilters}>
              <Form.Item name="topic" label="Topic">
                <Input placeholder="e.g. escrow.delivery.verified" style={{ width: 220 }} allowClear />
              </Form.Item>
              <Form.Item name="status" label="Status">
                <Select placeholder="All" style={{ width: 140 }} allowClear>
                  <Option value="pending">Pending</Option>
                  <Option value="delivered">Delivered</Option>
                  <Option value="consumed">Consumed</Option>
                  <Option value="failed">Failed</Option>
                  <Option value="dead_lettered">Dead Letter</Option>
                </Select>
              </Form.Item>
              <Form.Item name="q" label="Search">
                <Input placeholder="Subject / topic" style={{ width: 180 }} allowClear prefix={<SearchOutlined />} />
              </Form.Item>
            </Form>
          </Card>

          <Card>
            {msgLoading ? (
              <div style={{ textAlign: 'center', padding: 48 }}>
                <div className="ant-spin-dot" style={{ width: 32, height: 32, margin: '0 auto' }}><i></i><i></i><i></i><i></i></div>
                <Text type="secondary" style={{ marginTop: 16, display: 'block' }}>Loading messages...</Text>
              </div>
            ) : (
              <Table
                columns={[
                  { title: 'Topic', dataIndex: 'topic', key: 'topic', width: 220 },
                  { title: 'Subject', dataIndex: 'subject', key: 'subject', width: 160 },
                  { title: 'Type', dataIndex: 'message_type', key: 'type', width: 100 },
                  { title: 'Status', dataIndex: 'status', key: 'status', width: 130, render: (s: string) => <Tag color={statusColor[s] || 'default'}>{s.replace('_', ' ')}</Tag> },
                  { title: 'Correlation ID', dataIndex: 'correlation_id', key: 'cid', width: 170 },
                  { title: 'Retries', dataIndex: 'retry_count', key: 'retries', width: 80, align: 'right' },
                  { title: 'Created', dataIndex: 'created_at', key: 'created', width: 150, render: (v: string) => format(new Date(v), 'MMM d, HH:mm') },
                  {
                    title: 'Actions', key: 'actions', width: 120, fixed: 'right',
                    render: (_: any, record: EIBMessage) => (
                      <Space>
                        <Button type="link" icon={<EyeOutlined />} size="small" onClick={() => alert(JSON.stringify(record.payload, null, 2))}>Payload</Button>
                        {record.status === 'failed' && (
                          <Button type="link" icon={<BugOutlined />} danger size="small" onClick={() => void replayPublishedMessage.mutate({ id: record.id })}>Replay</Button>
                        )}
                      </Space>
                    ),
                  },
                ]}
                dataSource={messagesData?.items || []}
                pagination={{
                  current: msgFilters.page, pageSize: msgFilters.limit, total: messagesData?.total || 0,
                  showSizeChanger: true, showTotal: (t) => `Total ${t} messages`,
                  onChange: (page) => setMsgFilters(prev => ({ ...prev, page })),
                  onShowSizeChange: (_, size) => setMsgFilters(prev => ({ ...prev, limit: size, page: 1 })),
                }}
                rowKey="id" bordered size="middle"
              />
            )}
          </Card>

          <Divider orientation="left">Publish a new message</Divider>
          <Card>
            <Form form={Form.useForm()} layout="vertical" style={{ padding: 24 }} colon={false} onFinish={(values) => {
              createMessage.mutate({ topic: values.topic, payload: JSON.parse(values.payload || '{}'), subject: values.subject || undefined, message_type: values.message_type || 'event', correlation_id: values.correlation_id || undefined, max_retries: Number(values.max_retries) || 3 });
            }}>
              <Row gutter={16}>
                <Col span={12}><Form.Item name="topic" label="Topic *" rules={[{ required: true }]}><Input placeholder="e.g. procurement.po.created" /></Form.Item></Col>
                <Col span={12}><Form.Item name="message_type" label="Message Type"><Select defaultValue="event"><Option value="event">Event</Option><Option value="command">Command</Option><Option value="query">Query</Option></Select></Form.Item></Col>
                <Col span={12}><Form.Item name="subject" label="Subject"><Input placeholder="Optional subject" /></Form.Item></Col>
                <Col span={12}><Form.Item name="correlation_id" label="Correlation ID"><Input placeholder="Optional correlation id" /></Form.Item></Col>
                <Col span={12}><Form.Item name="max_retries" label="Max Retries"><InputNumber defaultValue={3} min={0} /></Form.Item></Col>
                <Col span={24}><Form.Item name="payload" label="Payload (JSON)" rules={[{ required: true }]}><TextArea rows={4} placeholder='{ "po_id": "...", "amount": 1000 }' /></Form.Item></Col>
                <Col span={24} style={{ textAlign: 'right' }}>
                  <Button type="primary" htmlType="submit">Publish</Button>
                </Col>
              </Row>
            </Form>
          </Card>
        </>
      )}

      {/* ================= DEAD LETTERS TAB ================= */}
      {activeTab === 'dead-letters' && (
        <>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
            <div>
              <Text strong>Dead Letter Queue</Text>
              <Text type="secondary">Messages that exhausted retries — replay or discard</Text>
            </div>
          </div>

          <Card>
            {dlLoading ? (
              <div style={{ textAlign: 'center', padding: 48 }}>
                <Text type="secondary" style={{ marginTop: 16, display: 'block' }}>Loading dead letters...</Text>
              </div>
            ) : (
              <Table
                columns={[
                  { title: 'Topic', dataIndex: 'topic', key: 'topic', width: 200 },
                  { title: 'Subject', dataIndex: 'subject', key: 'subject', width: 160 },
                  { title: 'Status', dataIndex: 'status', key: 'status', width: 110, render: (s: string) => <Tag color={s === 'open' ? 'error' : 'default'}>{s}</Tag> },
                  { title: 'Retries', dataIndex: 'retry_count', key: 'retries', width: 80, align: 'right' },
                  { title: 'Error', dataIndex: 'error', key: 'error', width: 300 },
                  { title: 'Failed At', dataIndex: 'failed_at', key: 'failed', width: 150, render: (v: string) => v ? format(new Date(v), 'MMM d, HH:mm') : '-' },
                  {
                    title: 'Actions', key: 'actions', width: 180, fixed: 'right',
                    render: (_: any, record: DeadLetter) => (
                      <Space>
                        <Button type="link" icon={<RedoOutlined />} size="small" onClick={() => void replayMessage.mutate({ id: record.id })}>Replay</Button>
                        <Button type="link" icon={<BugOutlined />} danger size="small" onClick={() => void discardMessage.mutate({ id: record.id })}>Discard</Button>
                      </Space>
                    ),
                  },
                ]}
                dataSource={deadLettersData?.items || []}
                pagination={{
                  current: dlPage.page, pageSize: dlPage.limit, total: deadLettersData?.total || 0,
                  showSizeChanger: true, showTotal: (t) => `Total ${t} dead letters`,
                  onChange: (page) => setDlPage({ page, limit: dlPage.limit }),
                  onShowSizeChange: (_, size) => setDlPage({ page: dlPage.page, limit: size }),
                }}
                rowKey="id" bordered size="middle"
              />
            )}
          </Card>
        </>
      )}

      {/* ================= ROUTING TAB ================= */}
      {activeTab === 'routing' && (
        <Card>
          <Text type="secondary">Content-based routing rules forward/copy/transform messages between topics.</Text>
          <Alert message="Coming soon: routing rule builder" type="info" showIcon style={{ marginTop: 16 }} />
        </Card>
      )}

      {/* ================= TRANSFORMATIONS TAB ================= */}
      {activeTab === 'transformations' && (
        <Card>
          <Text type="secondary">JSON field mappings that translate producer message shapes into consumer shapes.</Text>
          <Alert message="Coming soon: transformation editor" type="info" showIcon style={{ marginTop: 16 }} />
        </Card>
      )}
    </Content>
  );
}
