'use client';

import { useState } from 'react';
import {
  Layout, Card, Table, Button, Tag, Input, Select, Tabs, Modal, Form, Space,
  Typography, Row, Col, Statistic, Badge, Alert, Divider, InputNumber, TextArea,
} from 'antd';
import {
  PlusOutlined, EditOutlined, EyeOutlined, SearchOutlined, ExclamationCircleOutlined,
  SyncOutlined, ClockCircleOutlined, AlertOutlined, RedoOutlined, WalletOutlined,
} from '@ant-design/icons';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/lib/api-client';
import { format } from 'date-fns';

const { Title, Text, Paragraph } = Typography;
const { TabPane } = Tabs;
const { Content } = Layout;
const { Option } = Select;

interface EscrowAgreement {
  id: string;
  agreement_number: string;
  po_id: string | null;
  supplier_id: string | null;
  buyer_id: string | null;
  total_amount: number;
  currency: string;
  status: string;
  released_amount: number;
  disputed_amount: number;
  funded_at: string | null;
  released_at: string | null;
  created_at: string;
}

interface DeliveryVerification {
  id: string;
  agreement_id: string | null;
  shipment_id: string | null;
  source: string;
  status: string;
  gps_location: any;
  verified_at: string | null;
  verified_by: string | null;
}

interface Metrics {
  total_agreements: number;
  by_status: Record<string, number>;
  total_escrowed: number;
  total_released: number;
  total_disputed: number;
  pending_milestones: number;
}

export default function EscrowPage() {
  const [activeTab, setActiveTab] = useState('agreements');
  const [showAgreementModal, setShowAgreementModal] = useState(false);
  const queryClient = useQueryClient();

  /* ------------------------------------------------- Agreements */
  const [aFilters, setAFilters] = useState({ status: '', po_id: '', supplier_id: '', page: 1, limit: 20 });
  const { data: agreementsData, isLoading: aLoading } = useQuery<{ items: EscrowAgreement[]; total: number }>({
    queryKey: ['escrow-agreements', aFilters],
    queryFn: async () => {
      const p = new URLSearchParams();
      if (aFilters.status) p.append('status', aFilters.status);
      if (aFilters.po_id) p.append('po_id', aFilters.po_id);
      if (aFilters.supplier_id) p.append('supplier_id', aFilters.supplier_id);
      p.append('page', String(aFilters.page));
      p.append('limit', String(aFilters.limit));
      const res = await apiClient.get(`/private/escrow/agreements?${p}`);
      return res.data;
    },
  });

  const createAgreement = useMutation({
    mutationFn: (body: any) => apiClient.post('/private/escrow/agreements', body),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['escrow-agreements'] });
      queryClient.invalidateQueries({ queryKey: ['escrow-metrics'] });
    },
  });

  const fundAgreement = useMutation({
    mutationFn: ({ id }: { id: string }) => apiClient.post(`/private/escrow/agreements/${id}/fund`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['escrow-agreements'] });
      queryClient.invalidateQueries({ queryKey: ['escrow-metrics'] });
    },
  });

  /* ------------------------------------------------- Delivery verifications */
  const [dvFilters, setDvFilters] = useState({ agreement_id: '', shipment_id: '', status: '' });
  const { data: deliveriesData, isLoading: dvLoading } = useQuery<DeliveryVerification[]>({
    queryKey: ['escrow-deliveries', dvFilters],
    queryFn: async () => {
      const p = new URLSearchParams();
      if (dvFilters.agreement_id) p.append('agreement_id', dvFilters.agreement_id);
      if (dvFilters.shipment_id) p.append('shipment_id', dvFilters.shipment_id);
      if (dvFilters.status) p.append('status', dvFilters.status);
      const res = await apiClient.get(`/private/escrow/delivery-verifications?${p}`);
      return res.data;
    },
  });

  const recordDelivery = useMutation({
    mutationFn: (body: any) => apiClient.post('/private/escrow/delivery-verifications', body),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['escrow-deliveries'] });
      queryClient.invalidateQueries({ queryKey: ['escrow-metrics'] });
    },
  });

  /* ------------------------------------------------- Metrics */
  const { data: metrics, isLoading: metricsLoading } = useQuery<Metrics>({
    queryKey: ['escrow-metrics'],
    queryFn: async () => {
      const res = await apiClient.get('/private/escrow/metrics');
      return res.data;
    },
  });

  const statusColor: Record<string, string> = {
    open: 'default', funded: 'processing', partially_released: 'warning',
    released: 'success', disputed: 'error', refunded: 'error', expired: 'default',
  };

  return (
    <Content style={{ padding: 24, background: '#f0f2f5', minHeight: '100vh' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
        <div>
          <Title level={2}>Blockchain Escrow Payments</Title>
          <Text type="secondary">Programmable escrow with IoT/GPS-triggered auto-release</Text>
        </div>
        <Tabs defaultActiveKey="agreements" onChange={setActiveTab} size="small" style={{ width: 560 }}>
          <TabPane tab="Agreements" key="agreements" />
          <TabPane tab="Milestones" key="milestones" />
          <TabPane tab="Delivery Verification" key="delivery" />
          <TabPane tab="Payments" key="payments" />
          <TabPane tab="Smart Contracts" key="contracts" />
        </Tabs>
      </div>

      {/* Metrics strip */}
      <Row gutter={16} style={{ marginBottom: 24 }}>
        <Col span={6}>
          <Card><Statistic title="Total Agreements" value={metrics?.total_agreements ?? 0} precision={0} /></Card>
        </Col>
        <Col span={6}>
          <Card><Statistic title="Total Escrowed" value={metrics?.total_escrowed ?? 0} precision={2} formatter={(v) => `₹${v.toLocaleString()}`} /></Card>
        </Col>
        <Col span={6}>
          <Card><Statistic title="Total Released" value={metrics?.total_released ?? 0} precision={2} formatter={(v) => `₹${v.toLocaleString()}`} valueStyle={{ color: '#52c41a' }} /></Card>
        </Col>
        <Col span={6}>
          <Card><Statistic title="Pending Milestones" value={metrics?.pending_milestones ?? 0} precision={0} /></Card>
        </Col>
      </Row>

      {/* ================= AGREEMENTS ================= */}
      {activeTab === 'agreements' && (
        <>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
            <div>
              <Text strong>Escrow Agreements</Text>
              <Text type="secondary">Funds held until release conditions are met</Text>
            </div>
            <Button type="primary" icon={<PlusOutlined />} onClick={() => setShowAgreementModal(true)}>New Agreement</Button>
          </div>

          <Card style={{ marginBottom: 16 }}>
            <Form layout="inline" onValuesChange={setAFilters} initialValues={aFilters}>
              <Form.Item name="status" label="Status">
                <Select placeholder="All" style={{ width: 140 }} allowClear>
                  <Option value="open">Open</Option>
                  <Option value="funded">Funded</Option>
                  <Option value="partially_released">Partially Released</Option>
                  <Option value="released">Released</Option>
                  <Option value="disputed">Disputed</Option>
                </Select>
              </Form.Item>
              <Form.Item name="po_id" label="PO ID"><Input placeholder="PO id" style={{ width: 150 }} allowClear /></Form.Item>
              <Form.Item name="supplier_id" label="Supplier ID"><Input placeholder="Supplier id" style={{ width: 150 }} allowClear /></Form.Item>
            </Form>
          </Card>

          <Card>
            {aLoading ? (
              <div style={{ textAlign: 'center', padding: 48 }}>
                <Text type="secondary" style={{ marginTop: 16, display: 'block' }}>Loading agreements...</Text>
              </div>
            ) : (
              <Table
                columns={[
                  { title: 'Agreement Number', dataIndex: 'agreement_number', key: 'num', width: 160 },
                  { title: 'PO ID', dataIndex: 'po_id', key: 'po', width: 110 },
                  { title: 'Supplier ID', dataIndex: 'supplier_id', key: 'sup', width: 110 },
                  { title: 'Total Amount', dataIndex: 'total_amount', key: 'total', width: 130, align: 'right', render: (v: number) => `₹${v.toLocaleString()}` },
                  { title: 'Released', dataIndex: 'released_amount', key: 'rel', width: 120, align: 'right', render: (v: number) => `₹${v.toLocaleString()}` },
                  { title: 'Status', dataIndex: 'status', key: 'status', width: 120, render: (s: string) => <Tag color={statusColor[s] || 'default'}>{s.replace('_', ' ')}</Tag> },
                  { title: 'Funded At', dataIndex: 'funded_at', key: 'funded', width: 150, render: (v: string | null) => v ? format(new Date(v), 'MMM d, HH:mm') : '-' },
                  {
                    title: 'Actions', key: 'actions', width: 150, fixed: 'right',
                    render: (_: any, record: EscrowAgreement) => (
                      <Space>
                        <Button type="link" icon={<EyeOutlined />} size="small" onClick={() => alert(JSON.stringify(record, null, 2))}>View</Button>
                        {record.status === 'open' && (
                          <Button type="link" icon={<WalletOutlined />} size="small" onClick={() => void fundAgreement.mutate({ id: record.id })}>Fund</Button>
                        )}
                      </Space>
                    ),
                  },
                ]}
                dataSource={agreementsData?.items || []}
                pagination={{
                  current: aFilters.page, pageSize: aFilters.limit, total: agreementsData?.total || 0,
                  showSizeChanger: true, showTotal: (t) => `Total ${t} agreements`,
                  onChange: (page) => setAFilters(prev => ({ ...prev, page })),
                }}
                rowKey="id" bordered size="middle"
              />
            )}
          </Card>

          <Modal
            title="Create Escrow Agreement"
            open={!!showAgreementModal}
            onCancel={() => setShowAgreementModal(false)}
            width={600}
            footer={[
              <Button key="cancel" onClick={() => setShowAgreementModal(false)}>Cancel</Button>,
              <Button key="submit" type="primary" loading={createAgreement.isPending} htmlType="submit" form="create-agreement-form">Create</Button>,
            ]}
          >
            <Form form={Form.useForm()} layout="vertical" style={{ padding: 24 }} colon={false} name="create-agreement-form" onFinish={(vals) => {
              createAgreement.mutate({
                agreement_number: vals.agreement_number,
                po_id: vals.po_id || undefined,
                supplier_id: vals.supplier_id || undefined,
                buyer_id: vals.buyer_id || undefined,
                total_amount: Number(vals.total_amount),
                currency: vals.currency,
                expires_at: vals.expires_at,
              });
            }}>
              <Row gutter={16}>
                <Col span={12}><Form.Item name="agreement_number" label="Agreement Number *" rules={[{ required: true }]}><Input placeholder="ESC-2026-0001" /></Form.Item></Col>
                <Col span={12}><Form.Item name="total_amount" label="Total Amount *" rules={[{ required: true }]}><InputNumber min={0} placeholder="0" /></Form.Item></Col>
                <Col span={12}><Form.Item name="currency" label="Currency"><Select defaultValue="INR"><Option value="INR">INR</Option><Option value="USD">USD</Option></Select></Form.Item></Col>
                <Col span={12}><Form.Item name="po_id" label="PO ID"><Input placeholder="PO id" /></Form.Item></Col>
                <Col span={12}><Form.Item name="supplier_id" label="Supplier ID"><Input placeholder="Supplier id" /></Form.Item></Col>
                <Col span={12}><Form.Item name="buyer_id" label="Buyer ID"><Input placeholder="Buyer id" /></Form.Item></Col>
                <Col span={12}><Form.Item name="expires_at" label="Expires At"><Input placeholder="ISO date" /></Form.Item></Col>
                <Col span={24} style={{ textAlign: 'right' }}>
                  <Button type="primary" htmlType="submit">Create Agreement</Button>
                </Col>
              </Row>
            </Form>
          </Modal>
        </>
      )}

      {/* ================= MILESTONES ================= */}
      {activeTab === 'milestones' && (
        <Card>
          <Text type="secondary">Milestones within escrow agreements — manual, delivery_verified, milestone_approved, time_elapsed triggers.</Text>
          <Alert message="Milestone management per agreement" type="info" showIcon style={{ marginTop: 16 }} />
        </Card>
      )}

      {/* ================= DELIVERY ================= */}
      {activeTab === 'delivery' && (
        <>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
            <div>
              <Text strong>Delivery Verifications</Text>
              <Text type="secondary">IoT/GPS/carrier proofs that auto-release delivery_verified milestones</Text>
            </div>
          </div>

          <Card style={{ marginBottom: 16 }}>
            <Form layout="inline" onValuesChange={setDvFilters} initialValues={dvFilters}>
              <Form.Item name="agreement_id" label="Agreement ID"><Input placeholder="Agreement id" style={{ width: 160 }} allowClear /></Form.Item>
              <Form.Item name="shipment_id" label="Shipment ID"><Input placeholder="Shipment id" style={{ width: 160 }} allowClear /></Form.Item>
              <Form.Item name="status" label="Status">
                <Select placeholder="All" style={{ width: 120 }} allowClear>
                  <Option value="pending">Pending</Option>
                  <Option value="verified">Verified</Option>
                  <Option value="rejected">Rejected</Option>
                  <Option value="disputed">Disputed</Option>
                </Select>
              </Form.Item>
            </Form>
          </Card>

          <Card>
            {dvLoading ? (
              <div style={{ textAlign: 'center', padding: 48 }}>
                <Text type="secondary" style={{ marginTop: 16, display: 'block' }}>Loading verifications...</Text>
              </div>
            ) : (
              <Table
                columns={[
                  { title: 'Agreement ID', dataIndex: 'agreement_id', key: 'agree', width: 150 },
                  { title: 'Shipment ID', dataIndex: 'shipment_id', key: 'ship', width: 150 },
                  { title: 'Source', dataIndex: 'source', key: 'src', width: 110 },
                  { title: 'Status', dataIndex: 'status', key: 'status', width: 100, render: (s: string) => <Tag color={s === 'verified' ? 'success' : 'default'}>{s}</Tag> },
                  { title: 'Verified At', dataIndex: 'verified_at', key: 'verified', width: 150, render: (v: string | null) => v ? format(new Date(v), 'MMM d, HH:mm') : '-' },
                  { title: 'Verified By', dataIndex: 'verified_by', key: 'by', width: 130 },
                ]}
                dataSource={deliveriesData || []}
                rowKey="id" bordered size="middle"
              />
            )}
          </Card>

          <Card style={{ marginTop: 16 }}>
            <Form form={Form.useForm()} layout="vertical" style={{ padding: 24 }} colon={false} onFinish={(vals) => {
              recordDelivery.mutate({
                agreement_id: vals.agreement_id || undefined,
                shipment_id: vals.shipment_id || undefined,
                source: vals.source,
                gps_location: JSON.parse(vals.gps_location || '{}'),
                verified_by: vals.verified_by || undefined,
              });
            }}>
              <Row gutter={16}>
                <Col span={10}><Form.Item name="agreement_id" label="Agreement ID"><Input placeholder="Agreement id" /></Form.Item></Col>
                <Col span={10}><Form.Item name="shipment_id" label="Shipment ID"><Input placeholder="Shipment id" /></Form.Item></Col>
                <Col span={8}><Form.Item name="source" label="Source *" rules={[{ required: true }]}><Select><Option value="iot_device">IoT Device</Option><Option value="gps_tracker">GPS Tracker</Option><Option value="carrier_api">Carrier API</Option><Option value="manual">Manual</Option><Option value="driver_app">Driver App</Option></Select></Form.Item></Col>
                <Col span={10}><Form.Item name="gps_location" label="GPS Location (JSON)"><TextArea rows={2} placeholder='{ "latitude": 18.5, "longitude": 73.9 }' /></Form.Item></Col>
                <Col span={10}><Form.Item name="verified_by" label="Verified By"><Input placeholder="user id" /></Form.Item></Col>
                <Col span={24} style={{ textAlign: 'right' }}>
                  <Button type="primary" htmlType="submit">Record Verification</Button>
                </Col>
              </Row>
            </Form>
          </Card>
        </>
      )}

      {/* ================= PAYMENTS ================= */}
      {activeTab === 'payments' && (
        <Card>
          <Text type="secondary">Payments executed against escrow agreements — bank transfer, UPI, smart contract, Stripe, Razorpay.</Text>
          <Alert message="Payment ledger per agreement" type="info" showIcon style={{ marginTop: 16 }} />
        </Card>
      )}

      {/* ================= CONTRACTS ================= */}
      {activeTab === 'contracts' && (
        <Card>
          <Text type="secondary">Smart contract deployments that enforce escrow on-chain.</Text>
          <Alert message="Smart contract registry" type="info" showIcon style={{ marginTop: 16 }} />
        </Card>
      )}
    </Content>
  );
}
