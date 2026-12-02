'use client';

import { useState } from 'react';
import {
  Layout, Card, Table, Button, Tag, Input, Select, Tabs, Modal, Form, Space,
  Typography, Row, Col, Statistic, Badge, Alert, Divider, InputNumber, TextArea,
} from 'antd';
import {
  PlusOutlined, EditOutlined, EyeOutlined, SearchOutlined, ExclamationCircleOutlined,
  CheckCircleOutlined, SyncOutlined, MergeUsersOutlined, AlertOutlined,
} from '@ant-design/icons';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/lib/api-client';
import { format } from 'date-fns';

const { Title, Text, Paragraph } = Typography;
const { TabPane } = Tabs;
const { Content } = Layout;
const { Option } = Select;

interface GoldenRecord {
  id: string;
  domain: string;
  golden_key: string;
  source_system: string | null;
  source_id: string | null;
  attributes: any;
  status: string;
  version: number;
  data_quality_score: number;
  contributing_sources: string[];
  created_at: string;
  updated_at: string;
}

interface MatchRule {
  id: string;
  domain: string;
  name: string;
  match_fields: string[];
  algorithm: string;
  threshold: number;
  is_enabled: boolean;
}

export default function MDMPage() {
  const [activeTab, setActiveTab] = useState('golden');
  const [showRecordModal, setShowRecordModal] = useState(false);
  const [showMergeModal, setShowMergeModal] = useState<GoldenRecord | null>(null);
  const queryClient = useQueryClient();

  /* ------------------------------------------------- Golden records */
  const [gFilters, setGFilters] = useState({ domain: '', status: '', q: '', page: 1, limit: 20 });
  const { data: goldenData, isLoading: gLoading } = useQuery<{ items: GoldenRecord[]; total: number }>({
    queryKey: ['mdm-golden', gFilters],
    queryFn: async () => {
      const p = new URLSearchParams();
      if (gFilters.domain) p.append('domain', gFilters.domain);
      if (gFilters.status) p.append('status', gFilters.status);
      if (gFilters.q) p.append('q', gFilters.q);
      p.append('page', String(gFilters.page));
      p.append('limit', String(gFilters.limit));
      const res = await apiClient.get(`/private/mdm/golden-records?${p}`);
      return res.data;
    },
  });

  const upsertRecord = useMutation({
    mutationFn: (body: any) => apiClient.post('/private/mdm/golden-records', body),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['mdm-golden'] });
    },
  });

  const retireRecord = useMutation({
    mutationFn: ({ id }: { id: string }) => apiClient.post(`/private/mdm/golden-records/${id}/retire`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['mdm-golden'] });
    },
  });

  const findMatches = useMutation({
    mutationFn: (body: any) => apiClient.post('/private/mdm/golden-records/match', body),
  });

  /* ------------------------------------------------- Match rules */
  const { data: matchRules, isLoading: mrLoading } = useQuery<MatchRule[]>({
    queryKey: ['mdm-match-rules'],
    queryFn: async () => {
      const res = await apiClient.get('/private/mdm/match-rules');
      return res.data;
    },
  });

  const domains = ['supplier', 'customer', 'product', 'location', 'employee', 'asset'];

  return (
    <Content style={{ padding: 24, background: '#f0f2f5', minHeight: '100vh' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
        <div>
          <Title level={2}>Master Data Management</Title>
          <Text type="secondary">Golden records, entity matching, survivorship & data quality</Text>
        </div>
        <Tabs defaultActiveKey="golden" onChange={setActiveTab} size="small" style={{ width: 560 }}>
          <TabPane tab="Golden Records" key="golden" />
          <TabPane tab="Match Rules" key="match" />
          <TabPane tab="Quality Scores" key="quality" />
          <TabPane tab="Merge Proposals" key="merge" />
        </Tabs>
      </div>

      {/* ================= GOLDEN RECORDS ================= */}
      {activeTab === 'golden' && (
        <>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
            <div>
              <Text strong>Golden Records</Text>
              <Text type="secondary">Single authoritative version of each entity across source systems</Text>
            </div>
            <Button type="primary" icon={<PlusOutlined />} onClick={() => setShowRecordModal(true)}>New Record</Button>
          </div>

          <Card style={{ marginBottom: 16 }}>
            <Form layout="inline" onValuesChange={setGFilters} initialValues={gFilters}>
              <Form.Item name="domain" label="Domain">
                <Select placeholder="All" style={{ width: 150 }} allowClear>
                  {domains.map((d) => <Option key={d} value={d}>{d}</Option>)}
                </Select>
              </Form.Item>
              <Form.Item name="status" label="Status">
                <Select placeholder="All" style={{ width: 120 }} allowClear>
                  <Option value="active">Active</Option>
                  <Option value="merged">Merged</Option>
                  <Option value="retired">Retired</Option>
                  <Option value="pending">Pending</Option>
                </Select>
              </Form.Item>
              <Form.Item name="q" label="Search">
                <Input placeholder="Golden key / attribute" style={{ width: 200 }} allowClear prefix={<SearchOutlined />} />
              </Form.Item>
            </Form>
          </Card>

          <Card>
            {gLoading ? (
              <div style={{ textAlign: 'center', padding: 48 }}>
                <Text type="secondary" style={{ marginTop: 16, display: 'block' }}>Loading golden records...</Text>
              </div>
            ) : (
              <Table
                columns={[
                  { title: 'Domain', dataIndex: 'domain', key: 'domain', width: 100 },
                  { title: 'Golden Key', dataIndex: 'golden_key', key: 'key', width: 180 },
                  { title: 'Source System', dataIndex: 'source_system', key: 'source', width: 130 },
                  { title: 'Status', dataIndex: 'status', key: 'status', width: 110, render: (s: string) => <Tag color={s === 'active' ? 'success' : s === 'merged' ? 'blue' : 'default'}>{s}</Tag> },
                  { title: 'Version', dataIndex: 'version', key: 'version', width: 80, align: 'right' },
                  { title: 'Quality Score', dataIndex: 'data_quality_score', key: 'quality', width: 110, render: (v: number) => <Badge count={Math.round(v)} style={{ color: v >= 80 ? '#52c41a' : v >= 60 ? '#faad14' : '#ff4d4f' }} /> },
                  { title: 'Updated', dataIndex: 'updated_at', key: 'updated', width: 150, render: (v: string) => format(new Date(v), 'MMM d, HH:mm') },
                  {
                    title: 'Actions', key: 'actions', width: 160, fixed: 'right',
                    render: (_: any, record: GoldenRecord) => (
                      <Space>
                        <Button type="link" icon={<EyeOutlined />} size="small" onClick={() => alert(JSON.stringify(record.attributes, null, 2))}>Attributes</Button>
                        {record.status === 'active' && (
                          <Button type="link" icon={<MergeUsersOutlined />} size="small" onClick={() => setShowMergeModal(record)}>Merge</Button>
                        )}
                        <Button type="link" icon={<ExclamationCircleOutlined />} danger size="small" onClick={() => void retireRecord.mutate({ id: record.id })}>Retire</Button>
                      </Space>
                    ),
                  },
                ]}
                dataSource={goldenData?.items || []}
                pagination={{
                  current: gFilters.page, pageSize: gFilters.limit, total: goldenData?.total || 0,
                  showSizeChanger: true, showTotal: (t) => `Total ${t} golden records`,
                  onChange: (page) => setGFilters(prev => ({ ...prev, page })),
                  onShowSizeChange: (_, size) => setGFilters(prev => ({ ...prev, limit: size, page: 1 })),
                }}
                rowKey="id" bordered size="middle"
              />
            )}
          </Card>

          <Divider orientation="left">Upsert golden record</Divider>
          <Card>
            <Form form={Form.useForm()} layout="vertical" style={{ padding: 24 }} colon={false} onFinish={(values) => {
              upsertRecord.mutate({
                domain: values.domain,
                golden_key: values.golden_key,
                source_system: values.source_system || undefined,
                source_id: values.source_id || undefined,
                attributes: JSON.parse(values.attributes || '{}'),
              });
            }}>
              <Row gutter={16}>
                <Col span={12}><Form.Item name="domain" label="Domain *" rules={[{ required: true }]}><Select>{domains.map((d) => <Option key={d} value={d}>{d}</Option>)}</Select></Form.Item></Col>
                <Col span={12}><Form.Item name="golden_key" label="Golden Key *" rules={[{ required: true }]}><Input placeholder="e.g. supplier GST number or product SKU" /></Form.Item></Col>
                <Col span={12}><Form.Item name="source_system" label="Source System"><Input placeholder="e.g. ERP, CRM" /></Form.Item></Col>
                <Col span={12}><Form.Item name="source_id" label="Source ID"><Input placeholder="External system ID" /></Form.Item></Col>
                <Col span={24}><Form.Item name="attributes" label="Attributes (JSON)" rules={[{ required: true }]}><TextArea rows={4} placeholder='{ "name": "Acme Corp", "city": "Pune" }' /></Form.Item></Col>
                <Col span={24} style={{ textAlign: 'right' }}>
                  <Button type="primary" htmlType="submit">Upsert Record</Button>
                </Col>
              </Row>
            </Form>
          </Card>
        </>
      )}

      {/* ================= MATCH RULES ================= */}
      {activeTab === 'match' && (
        <>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
            <div>
              <Text strong>Entity Match Rules</Text>
              <Text type="secondary">Rules that decide whether two source records refer to the same entity</Text>
            </div>
          </div>

          <Card>
            {mrLoading ? (
              <div style={{ textAlign: 'center', padding: 48 }}>
                <Text type="secondary" style={{ marginTop: 16, display: 'block' }}>Loading match rules...</Text>
              </div>
            ) : (
              <Table
                columns={[
                  { title: 'Domain', dataIndex: 'domain', key: 'domain', width: 100 },
                  { title: 'Name', dataIndex: 'name', key: 'name', width: 180 },
                  { title: 'Match Fields', dataIndex: 'match_fields', key: 'fields', width: 220, render: (v: string[]) => v.join(', ') },
                  { title: 'Algorithm', dataIndex: 'algorithm', key: 'algo', width: 100 },
                  { title: 'Threshold', dataIndex: 'threshold', key: 'threshold', width: 90, align: 'right' },
                  { title: 'Enabled', dataIndex: 'is_enabled', key: 'enabled', width: 90, render: (v: boolean) => <Tag color={v ? 'success' : 'default'}>{v ? 'Yes' : 'No'}</Tag> },
                ]}
                dataSource={matchRules || []}
                rowKey="id" bordered size="middle"
              />
            )}
          </Card>

          <Card style={{ marginTop: 16 }}>
            <Form form={Form.useForm()} layout="vertical" style={{ padding: 24 }} colon={false} onFinish={(values) => {
              apiClient.post('/private/mdm/match-rules', {
                domain: values.domain, name: values.name,
                match_fields: values.match_fields.split(',').map((s: string) => s.trim()).filter(Boolean),
                algorithm: values.algorithm, threshold: Number(values.threshold),
              }).then(() => {
                queryClient.invalidateQueries({ queryKey: ['mdm-match-rules'] });
                alert('Match rule created');
              });
            }}>
              <Row gutter={16}>
                <Col span={8}><Form.Item name="domain" label="Domain *" rules={[{ required: true }]}><Select>{domains.map((d) => <Option key={d} value={d}>{d}</Option>)}</Select></Form.Item></Col>
                <Col span={12}><Form.Item name="name" label="Rule Name *" rules={[{ required: true }]}><Input placeholder="e.g. Supplier by GST + Name" /></Form.Item></Col>
                <Col span={12}><Form.Item name="match_fields" label="Match Fields (comma-separated) *" rules={[{ required: true }]}><Input placeholder="name, gst_number, email" /></Form.Item></Col>
                <Col span={8}><Form.Item name="algorithm" label="Algorithm"><Select defaultValue="composite"><Option value="composite">Composite</Option><Option value="exact">Exact</Option><Option value="fuzzy">Fuzzy</Option></Select></Form.Item></Col>
                <Col span={8}><Form.Item name="threshold" label="Threshold (%)"><InputNumber defaultValue={80} min={0} max={100} /></Form.Item></Col>
                <Col span={24} style={{ textAlign: 'right' }}>
                  <Button type="primary" htmlType="submit">Create Rule</Button>
                </Col>
              </Row>
            </Form>
          </Card>
        </>
      )}

      {/* ================= QUALITY ================= */}
      {activeTab === 'quality' && (
        <Card>
          <Text type="secondary">Data quality scores per golden record (completeness, validity, consistency, timeliness, uniqueness, accuracy).</Text>
          <Alert message="Quality score dashboard — filter by domain and dimension" type="info" showIcon style={{ marginTop: 16 }} />
        </Card>
      )}

      {/* ================= MERGE ================= */}
      {activeTab === 'merge' && (
        <Card>
          <Text type="secondary">Merge proposals let stewards review and approve combining two golden records into one.</Text>
          <Alert message="Merge proposal workflow" type="info" showIcon style={{ marginTop: 16 }} />
        </Card>
      )}
    </Content>
  );
}
