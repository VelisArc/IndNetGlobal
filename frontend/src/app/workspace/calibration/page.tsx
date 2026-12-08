'use client';

import { useState } from 'react';
import {
  Layout,
  Card,
  Table,
  Button,
  Tag,
  Select,
  Tabs,
  Modal,
  Form,
  Space,
  Typography,
  Row,
  Col,
  Statistic,
  Input,
  InputNumber,
  Alert,
  Switch,
} from 'antd';
import {
  PlusOutlined,
  AlertOutlined,
  CheckCircleOutlined,
  ReloadOutlined,
  SlidersOutlined,
  HistoryOutlined,
  SafetyCertificateFilled,
} from '@ant-design/icons';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import {
  calibrationAPI,
  CAL_EVENT_TYPES,
  CAL_INSTRUMENT_CATEGORIES,
  CAL_INSTRUMENT_STATUSES,
  CAL_OOT_STATUSES,
  CAL_RISK_CLASSES,
  type CalDueStatus,
  type CalEvent,
  type CalInstrument,
  type CalInstrumentCategory,
  type CalInstrumentStatus,
  type CalOotAssessment,
  type CalOotStatus,
  type CalPoint,
  type CalRiskClass,
  type CreateCalInstrumentDto,
  type RecordCalEventDto,
  type ReviewOotAssessmentDto,
} from '@/lib/api-client';

const { Title, Text } = Typography;
const { Content } = Layout;

const statusColor: Record<string, string> = {
  active: 'green',
  in_calibration: 'blue',
  quarantined: 'red',
  retired: 'default',
};

const dueColor: Record<string, string> = {
  overdue: 'red',
  due_soon: 'orange',
  on_track: 'green',
  not_scheduled: 'default',
};

const ootStatusColor: Record<string, string> = {
  open: 'red',
  in_review: 'orange',
  closed: 'green',
};

const fmtDate = (v: string | null | undefined) =>
  v ? format(new Date(v), 'MMM d, yyyy') : '-';

export default function CalibrationPage() {
  const [activeTab, setActiveTab] = useState('instruments');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [eventInstrument, setEventInstrument] = useState<CalInstrument | null>(null);
  const [detailInstrumentId, setDetailInstrumentId] = useState<string>('');
  const [reviewOot, setReviewOot] = useState<CalOotAssessment | null>(null);
  const [points, setPoints] = useState<CalPoint[]>([
    { reference: 0, as_found: 0, as_left: 0 },
  ]);

  const [filters, setFilters] = useState<{
    search: string;
    category?: CalInstrumentCategory;
    status?: CalInstrumentStatus;
    risk_class?: CalRiskClass;
    due_status?: CalDueStatus;
    page: number;
    limit: number;
  }>({ search: '', page: 1, limit: 25 });

  const [createForm] = Form.useForm();
  const [eventForm] = Form.useForm();
  const [reviewForm] = Form.useForm();
  const queryClient = useQueryClient();

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ['cal-summary'] });
    queryClient.invalidateQueries({ queryKey: ['cal-instruments'] });
    queryClient.invalidateQueries({ queryKey: ['cal-instrument-detail'] });
    queryClient.invalidateQueries({ queryKey: ['cal-oot-assessments'] });
  };

  const { data: summaryData, isLoading: summaryLoading } = useQuery({
    queryKey: ['cal-summary'],
    queryFn: () => calibrationAPI.getSummary(),
  });

  const { data: instrumentsData, isLoading: instrumentsLoading } = useQuery({
    queryKey: ['cal-instruments', filters],
    queryFn: () =>
      calibrationAPI.listInstruments({
        search: filters.search || undefined,
        category: filters.category,
        status: filters.status,
        risk_class: filters.risk_class,
        due_status: filters.due_status,
        page: filters.page,
        limit: filters.limit,
      }),
  });

  const { data: ootData, isLoading: ootLoading } = useQuery({
    queryKey: ['cal-oot-assessments'],
    queryFn: () => calibrationAPI.listOotAssessments({ limit: 50 }),
  });

  const { data: detailData, isLoading: detailLoading } = useQuery({
    queryKey: ['cal-instrument-detail', detailInstrumentId],
    enabled: !!detailInstrumentId,
    queryFn: () => calibrationAPI.getInstrument(detailInstrumentId),
  });

  const createInstrument = useMutation({
    mutationFn: (dto: CreateCalInstrumentDto) =>
      calibrationAPI.createInstrument(dto),
    onSuccess: () => {
      setShowCreateModal(false);
      createForm.resetFields();
      invalidateAll();
    },
  });

  const recordEvent = useMutation({
    mutationFn: ({ id, dto }: { id: string; dto: RecordCalEventDto }) =>
      calibrationAPI.recordEvent(id, dto),
    onSuccess: () => {
      setEventInstrument(null);
      eventForm.resetFields();
      setPoints([{ reference: 0, as_found: 0, as_left: 0 }]);
      invalidateAll();
    },
  });

  const reviewOotMutation = useMutation({
    mutationFn: ({ id, dto }: { id: string; dto: ReviewOotAssessmentDto }) =>
      calibrationAPI.reviewOotAssessment(id, dto),
    onSuccess: () => {
      setReviewOot(null);
      reviewForm.resetFields();
      invalidateAll();
    },
  });

  const scanOverdue = useMutation({
    mutationFn: () => calibrationAPI.scanOverdue(),
    onSuccess: invalidateAll,
  });

  const instrumentColumns = [
    {
      title: 'Code',
      dataIndex: 'instrument_code',
      key: 'instrument_code',
      width: 130,
    },
    { title: 'Instrument', dataIndex: 'name', key: 'name', ellipsis: true },
    {
      title: 'Category',
      dataIndex: 'category',
      key: 'category',
      width: 120,
      render: (v: string) => <Tag>{v}</Tag>,
    },
    {
      title: 'Risk',
      dataIndex: 'risk_class',
      key: 'risk_class',
      width: 80,
      render: (v: CalRiskClass) => (
        <Tag color={v === 'A' ? 'red' : v === 'B' ? 'orange' : 'blue'}>
          Class {v}
        </Tag>
      ),
    },
    {
      title: 'Status',
      dataIndex: 'status',
      key: 'status',
      width: 120,
      render: (s: CalInstrumentStatus) => (
        <Tag color={statusColor[s] || 'default'}>
          {(s || '').replace(/_/g, ' ')}
        </Tag>
      ),
    },
    {
      title: 'Due Status',
      dataIndex: 'due_status',
      key: 'due_status',
      width: 120,
      render: (d: CalDueStatus) => (
        <Tag color={dueColor[d] || 'default'}>
          {(d || 'not_scheduled').replace(/_/g, ' ')}
        </Tag>
      ),
    },
    {
      title: 'Next Due',
      dataIndex: 'next_due_date',
      key: 'next_due_date',
      width: 120,
      render: fmtDate,
    },
    {
      title: 'Events / OOT',
      key: 'counts',
      width: 110,
      render: (_: unknown, r: CalInstrument) =>
        `${r.event_count ?? 0} / ${r.oot_count ?? 0}`,
    },
    {
      title: 'Actions',
      key: 'actions',
      width: 220,
      render: (_: unknown, r: CalInstrument) => (
        <Space size={4} wrap>
          <Button
            size="small"
            type="primary"
            disabled={r.status === 'retired'}
            onClick={() => {
              setEventInstrument(r);
              setPoints([
                {
                  reference: Number(r.range_min ?? 0),
                  as_found: Number(r.range_min ?? 0),
                  as_left: Number(r.range_min ?? 0),
                },
              ]);
            }}
          >
            Calibrate
          </Button>
          <Button
            size="small"
            icon={<HistoryOutlined />}
            onClick={() => setDetailInstrumentId(r.id)}
          >
            History
          </Button>
        </Space>
      ),
    },
  ];

  const ootColumns = [
    {
      title: 'Assessment #',
      dataIndex: 'assessment_no',
      key: 'assessment_no',
      width: 160,
    },
    {
      title: 'Status',
      dataIndex: 'status',
      key: 'status',
      width: 110,
      render: (s: CalOotStatus) => (
        <Tag color={ootStatusColor[s] || 'default'}>
          {(s || '').replace(/_/g, ' ')}
        </Tag>
      ),
    },
    {
      title: 'Detected',
      dataIndex: 'detected_date',
      key: 'detected_date',
      width: 120,
      render: fmtDate,
    },
    {
      title: 'Suspect Window',
      key: 'window',
      width: 130,
      render: (_: unknown, r: CalOotAssessment) =>
        r.affected_days != null ? `${r.affected_days} days` : 'Unknown start',
    },
    {
      title: 'Quality NCR',
      dataIndex: 'ncr_id',
      key: 'ncr_id',
      width: 130,
      render: (v: string | null) =>
        v ? <Tag color="purple">NCR Linked</Tag> : <Tag>None</Tag>,
    },
    {
      title: 'CAPA Ref',
      dataIndex: 'capa_ref',
      key: 'capa_ref',
      render: (v: string) => v || '-',
    },
    {
      title: 'Actions',
      key: 'actions',
      width: 120,
      render: (_: unknown, r: CalOotAssessment) =>
        r.status !== 'closed' ? (
          <Button
            size="small"
            type="primary"
            onClick={() => {
              setReviewOot(r);
              reviewForm.setFieldsValue({
                status: 'closed',
                root_cause: r.root_cause,
                disposition: r.disposition,
                capa_ref: r.capa_ref,
                release_instrument: true,
              });
            }}
          >
            Review / Close
          </Button>
        ) : (
          <Tag color="green">Closed</Tag>
        ),
    },
  ];

  const recentEventColumns = [
    { title: 'Event #', dataIndex: 'event_no', key: 'event_no', width: 160 },
    { title: 'Type', dataIndex: 'event_type', key: 'event_type', width: 130 },
    {
      title: 'Date',
      dataIndex: 'performed_date',
      key: 'performed_date',
      width: 120,
      render: fmtDate,
    },
    {
      title: 'Result',
      dataIndex: 'result',
      key: 'result',
      width: 110,
      render: (res: string) => (
        <Tag
          color={
            res === 'pass' ? 'green' : res === 'conditional' ? 'orange' : 'red'
          }
        >
          {res}
        </Tag>
      ),
    },
    {
      title: 'OOT',
      dataIndex: 'oot',
      key: 'oot',
      width: 90,
      render: (oot: boolean) =>
        oot ? <Tag color="red">OOT</Tag> : <Tag color="green">OK</Tag>,
    },
    {
      title: 'Max Dev',
      dataIndex: 'max_deviation',
      key: 'max_deviation',
      width: 110,
      render: (v: number | null) => (v != null ? Number(v).toFixed(4) : '-'),
    },
    {
      title: 'TUR',
      dataIndex: 'tur',
      key: 'tur',
      width: 100,
      render: (v: number | null) =>
        v != null ? (
          <Tag color={Number(v) >= 4 ? 'green' : Number(v) >= 1 ? 'orange' : 'red'}>
            {Number(v).toFixed(2)}:1
          </Tag>
        ) : (
          '-'
        ),
    },
  ];

  const sum = summaryData?.summary;

  return (
    <Layout style={{ minHeight: '100vh', background: '#f5f5f5' }}>
      <Content style={{ padding: 24 }}>
        <Row justify="space-between" align="middle" style={{ marginBottom: 16 }}>
          <Title level={3} style={{ margin: 0 }}>
            <SlidersOutlined style={{ marginRight: 8 }} />
            Calibration &amp; Metrology (ISO/IEC 17025)
          </Title>
          <Space>
            <Button
              icon={<ReloadOutlined />}
              loading={scanOverdue.isPending}
              onClick={() => scanOverdue.mutate()}
            >
              Scan Overdue
            </Button>
            <Button
              type="primary"
              icon={<PlusOutlined />}
              onClick={() => setShowCreateModal(true)}
            >
              Register Instrument
            </Button>
          </Space>
        </Row>

        <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
          <Col xs={24} sm={8} lg={4}>
            <Card loading={summaryLoading}>
              <Statistic title="Total Instruments" value={sum?.total ?? 0} />
            </Card>
          </Col>
          <Col xs={24} sm={8} lg={4}>
            <Card loading={summaryLoading}>
              <Statistic title="Active" value={sum?.active ?? 0} />
            </Card>
          </Col>
          <Col xs={24} sm={8} lg={4}>
            <Card loading={summaryLoading}>
              <Statistic title="Quarantined" value={sum?.quarantined ?? 0} />
            </Card>
          </Col>
          <Col xs={24} sm={8} lg={4}>
            <Card loading={summaryLoading}>
              <Statistic title="Overdue" value={sum?.overdue ?? 0} />
            </Card>
          </Col>
          <Col xs={24} sm={8} lg={4}>
            <Card loading={summaryLoading}>
              <Statistic
                title="Open OOT Cases"
                value={sum?.open_oot_assessments ?? 0}
              />
            </Card>
          </Col>
          <Col xs={24} sm={8} lg={4}>
            <Card loading={summaryLoading}>
              <Statistic
                title="Avg TUR"
                value={sum?.average_tur ?? 0}
                precision={2}
              />
            </Card>
          </Col>
        </Row>

        <Card>
          <Tabs
            activeKey={activeTab}
            onChange={setActiveTab}
            items={[
              {
                key: 'instruments',
                label: 'Instrument Registry',
                children: (
                  <>
                    <Space style={{ marginBottom: 12 }} wrap>
                      <Input
                        allowClear
                        placeholder="Search code / name / serial / location"
                        style={{ width: 260 }}
                        onChange={(e) =>
                          setFilters({ ...filters, search: e.target.value, page: 1 })
                        }
                      />
                      <Select
                        allowClear
                        placeholder="Category"
                        style={{ width: 150 }}
                        onChange={(v) =>
                          setFilters({ ...filters, category: v, page: 1 })
                        }
                      >
                        {CAL_INSTRUMENT_CATEGORIES.map((c) => (
                          <Select.Option key={c} value={c}>
                            {c}
                          </Select.Option>
                        ))}
                      </Select>
                      <Select
                        allowClear
                        placeholder="Status"
                        style={{ width: 150 }}
                        onChange={(v) =>
                          setFilters({ ...filters, status: v, page: 1 })
                        }
                      >
                        {CAL_INSTRUMENT_STATUSES.map((s) => (
                          <Select.Option key={s} value={s}>
                            {s.replace(/_/g, ' ')}
                          </Select.Option>
                        ))}
                      </Select>
                      <Select
                        allowClear
                        placeholder="Due Status"
                        style={{ width: 150 }}
                        onChange={(v) =>
                          setFilters({ ...filters, due_status: v, page: 1 })
                        }
                      >
                        {(['overdue', 'due_soon', 'on_track', 'not_scheduled'] as const).map(
                          (d) => (
                            <Select.Option key={d} value={d}>
                              {d.replace(/_/g, ' ')}
                            </Select.Option>
                          ),
                        )}
                      </Select>
                    </Space>
                    <Table
                      rowKey="id"
                      loading={instrumentsLoading}
                      columns={instrumentColumns}
                      dataSource={instrumentsData?.data || []}
                      pagination={{
                        current: instrumentsData?.page || 1,
                        pageSize: filters.limit,
                        total: instrumentsData?.total || 0,
                        showSizeChanger: true,
                        onChange: (page, limit) =>
                          setFilters({ ...filters, page, limit }),
                      }}
                    />
                  </>
                ),
              },
              {
                key: 'oot',
                label: 'OOT Assessments & Recall',
                children: (
                  <>
                    <Alert
                      type="info"
                      showIcon
                      style={{ marginBottom: 12 }}
                      message="Any as-found out-of-tolerance reading automatically quarantines the instrument, calculates the recall window since last known-good calibration, and links a Quality NCR."
                    />
                    <Table
                      rowKey="id"
                      loading={ootLoading}
                      columns={ootColumns}
                      dataSource={ootData?.data || []}
                      pagination={false}
                    />
                  </>
                ),
              },
              {
                key: 'events',
                label: 'Recent Events & Attention Queue',
                children: (
                  <>
                    <Title level={5}>
                      <AlertOutlined style={{ marginRight: 6 }} />
                      Overdue &amp; Due Soon Instruments
                    </Title>
                    <Table
                      rowKey="id"
                      size="small"
                      style={{ marginBottom: 16 }}
                      dataSource={summaryData?.attention_instruments || []}
                      pagination={false}
                      columns={[
                        { title: 'Code', dataIndex: 'instrument_code', key: 'instrument_code' },
                        { title: 'Name', dataIndex: 'name', key: 'name' },
                        { title: 'Risk', dataIndex: 'risk_class', key: 'risk_class' },
                        {
                          title: 'Due Status',
                          dataIndex: 'due_status',
                          key: 'due_status',
                          render: (d: CalDueStatus) => (
                            <Tag color={dueColor[d] || 'default'}>
                              {d.replace(/_/g, ' ')}
                            </Tag>
                          ),
                        },
                        {
                          title: 'Next Due',
                          dataIndex: 'next_due_date',
                          key: 'next_due_date',
                          render: fmtDate,
                        },
                      ]}
                    />
                    <Title level={5}>
                      <CheckCircleOutlined style={{ marginRight: 6 }} />
                      Recent Calibration Events
                    </Title>
                    <Table
                      rowKey="id"
                      size="small"
                      columns={recentEventColumns}
                      dataSource={summaryData?.recent_events || []}
                      pagination={false}
                    />
                  </>
                ),
              },
            ]}
          />
        </Card>

        {/* Register Instrument Modal */}
        <Modal
          title="Register Calibration Instrument"
          open={showCreateModal}
          onCancel={() => setShowCreateModal(false)}
          onOk={() => createForm.submit()}
          confirmLoading={createInstrument.isPending}
          width={680}
        >
          <Form
            form={createForm}
            layout="vertical"
            initialValues={{
              category: 'dimensional',
              risk_class: 'B',
              calibration_interval_days: 365,
            }}
            onFinish={(v) =>
              createInstrument.mutate(v as CreateCalInstrumentDto)
            }
          >
            <Row gutter={12}>
              <Col span={12}>
                <Form.Item
                  name="instrument_code"
                  label="Instrument Code"
                  rules={[{ required: true }]}
                >
                  <Input placeholder="CAL-MIC-001" maxLength={60} />
                </Form.Item>
              </Col>
              <Col span={12}>
                <Form.Item
                  name="name"
                  label="Instrument Name"
                  rules={[{ required: true }]}
                >
                  <Input placeholder="Digital Micrometer 0-25mm" maxLength={250} />
                </Form.Item>
              </Col>
            </Row>
            <Row gutter={12}>
              <Col span={8}>
                <Form.Item name="category" label="Category">
                  <Select>
                    {CAL_INSTRUMENT_CATEGORIES.map((c) => (
                      <Select.Option key={c} value={c}>
                        {c}
                      </Select.Option>
                    ))}
                  </Select>
                </Form.Item>
              </Col>
              <Col span={8}>
                <Form.Item name="risk_class" label="Risk Class">
                  <Select>
                    {CAL_RISK_CLASSES.map((r) => (
                      <Select.Option key={r} value={r}>
                        Class {r}
                      </Select.Option>
                    ))}
                  </Select>
                </Form.Item>
              </Col>
              <Col span={8}>
                <Form.Item
                  name="calibration_interval_days"
                  label="Interval (days)"
                >
                  <InputNumber min={30} max={3650} style={{ width: '100%' }} />
                </Form.Item>
              </Col>
            </Row>
            <Row gutter={12}>
              <Col span={8}>
                <Form.Item name="tolerance_abs" label="Absolute Tolerance">
                  <InputNumber min={0} step={0.001} style={{ width: '100%' }} />
                </Form.Item>
              </Col>
              <Col span={8}>
                <Form.Item name="tolerance_pct" label="Tolerance (%)">
                  <InputNumber min={0} step={0.01} style={{ width: '100%' }} />
                </Form.Item>
              </Col>
              <Col span={8}>
                <Form.Item
                  name="expanded_uncertainty"
                  label="Uncertainty (k=2)"
                >
                  <InputNumber min={0} step={0.001} style={{ width: '100%' }} />
                </Form.Item>
              </Col>
            </Row>
            <Row gutter={12}>
              <Col span={8}>
                <Form.Item name="unit" label="Unit">
                  <Input placeholder="mm / bar / C" />
                </Form.Item>
              </Col>
              <Col span={8}>
                <Form.Item name="serial_number" label="Serial Number">
                  <Input />
                </Form.Item>
              </Col>
              <Col span={8}>
                <Form.Item name="location" label="Location">
                  <Input />
                </Form.Item>
              </Col>
            </Row>
          </Form>
        </Modal>

        {/* Record Calibration Event Modal */}
        <Modal
          title={
            eventInstrument
              ? `Record Calibration: ${eventInstrument.instrument_code}`
              : 'Record Calibration'
          }
          open={!!eventInstrument}
          onCancel={() => setEventInstrument(null)}
          onOk={() => eventForm.submit()}
          confirmLoading={recordEvent.isPending}
          width={720}
        >
          <Form
            form={eventForm}
            layout="vertical"
            initialValues={{
              event_type: 'periodic',
              apply_interval_recommendation: true,
              auto_open_ncr: true,
            }}
            onFinish={(v) => {
              if (!eventInstrument) return;
              recordEvent.mutate({
                id: eventInstrument.id,
                dto: {
                  event_type: v.event_type,
                  performed_by: v.performed_by,
                  certificate_no: v.certificate_no,
                  notes: v.notes,
                  apply_interval_recommendation: v.apply_interval_recommendation,
                  auto_open_ncr: v.auto_open_ncr,
                  points,
                },
              });
            }}
          >
            <Row gutter={12}>
              <Col span={8}>
                <Form.Item name="event_type" label="Event Type">
                  <Select>
                    {CAL_EVENT_TYPES.map((t) => (
                      <Select.Option key={t} value={t}>
                        {t.replace(/_/g, ' ')}
                      </Select.Option>
                    ))}
                  </Select>
                </Form.Item>
              </Col>
              <Col span={8}>
                <Form.Item name="certificate_no" label="Certificate #">
                  <Input placeholder="CERT-2026-..." />
                </Form.Item>
              </Col>
              <Col span={8}>
                <Form.Item name="performed_by" label="Technician / Lab">
                  <Input />
                </Form.Item>
              </Col>
            </Row>

            <div style={{ marginBottom: 12 }}>
              <Row justify="space-between" align="middle" style={{ marginBottom: 8 }}>
                <Text strong>Calibration Points</Text>
                <Button
                  size="small"
                  onClick={() =>
                    setPoints([
                      ...points,
                      { reference: 0, as_found: 0, as_left: 0 },
                    ])
                  }
                >
                  + Add Point
                </Button>
              </Row>
              {points.map((pt, idx) => (
                <Row gutter={8} key={idx} style={{ marginBottom: 8 }}>
                  <Col span={7}>
                    <InputNumber
                      placeholder="Reference"
                      value={pt.reference}
                      style={{ width: '100%' }}
                      onChange={(val) => {
                        const next = [...points];
                        next[idx] = { ...next[idx], reference: Number(val ?? 0) };
                        setPoints(next);
                      }}
                    />
                  </Col>
                  <Col span={7}>
                    <InputNumber
                      placeholder="As Found"
                      value={pt.as_found ?? undefined}
                      style={{ width: '100%' }}
                      onChange={(val) => {
                        const next = [...points];
                        next[idx] = {
                          ...next[idx],
                          as_found: val == null ? null : Number(val),
                        };
                        setPoints(next);
                      }}
                    />
                  </Col>
                  <Col span={7}>
                    <InputNumber
                      placeholder="As Left"
                      value={pt.as_left ?? undefined}
                      style={{ width: '100%' }}
                      onChange={(val) => {
                        const next = [...points];
                        next[idx] = {
                          ...next[idx],
                          as_left: val == null ? null : Number(val),
                        };
                        setPoints(next);
                      }}
                    />
                  </Col>
                  <Col span={3}>
                    {points.length > 1 && (
                      <Button
                        danger
                        size="small"
                        onClick={() =>
                          setPoints(points.filter((_, i) => i !== idx))
                        }
                      >
                        Del
                      </Button>
                    )}
                  </Col>
                </Row>
              ))}
            </div>

            <Row gutter={12}>
              <Col span={12}>
                <Form.Item
                  name="apply_interval_recommendation"
                  valuePropName="checked"
                  label="Apply Adaptive Interval Adjustment"
                >
                  <Switch />
                </Form.Item>
              </Col>
              <Col span={12}>
                <Form.Item
                  name="auto_open_ncr"
                  valuePropName="checked"
                  label="Auto-Open Quality NCR on OOT"
                >
                  <Switch />
                </Form.Item>
              </Col>
            </Row>
            <Form.Item name="notes" label="Notes">
              <Input.TextArea rows={2} />
            </Form.Item>
          </Form>
        </Modal>

        {/* Instrument History & Drift Modal */}
        <Modal
          title={
            detailData?.instrument
              ? `${detailData.instrument.instrument_code} — Drift & History`
              : 'Instrument History'
          }
          open={!!detailInstrumentId}
          onCancel={() => setDetailInstrumentId('')}
          footer={null}
          width={760}
        >
          {detailLoading ? (
            <Text>Loading metrology history...</Text>
          ) : detailData ? (
            <>
              <Row gutter={12} style={{ marginBottom: 12 }}>
                <Col span={8}>
                  <Statistic
                    title="Latest TUR"
                    value={detailData.latest_tur ?? 0}
                    precision={2}
                  />
                </Col>
                <Col span={8}>
                  <Statistic
                    title="Drift Slope (%/day)"
                    value={detailData.drift_trend.slope_per_day ?? 0}
                    precision={5}
                  />
                </Col>
                <Col span={8}>
                  <Statistic
                    title="Recommended Interval (d)"
                    value={detailData.interval_recommendation.interval_days}
                  />
                </Col>
              </Row>
              <Alert
                type="info"
                showIcon
                style={{ marginBottom: 12 }}
                message={`Interval guidance: ${detailData.interval_recommendation.reason} | TUR verdict: ${detailData.tur_verdict}`}
              />
              <Table
                rowKey="id"
                size="small"
                columns={recentEventColumns}
                dataSource={detailData.events || []}
                pagination={false}
              />
            </>
          ) : null}
        </Modal>

        {/* OOT Review Modal */}
        <Modal
          title={
            reviewOot
              ? `Review OOT Assessment: ${reviewOot.assessment_no}`
              : 'Review OOT Assessment'
          }
          open={!!reviewOot}
          onCancel={() => setReviewOot(null)}
          onOk={() => reviewForm.submit()}
          confirmLoading={reviewOotMutation.isPending}
        >
          <Form
            form={reviewForm}
            layout="vertical"
            onFinish={(v) => {
              if (!reviewOot) return;
              reviewOotMutation.mutate({
                id: reviewOot.id,
                dto: v as ReviewOotAssessmentDto,
              });
            }}
          >
            <Form.Item name="status" label="Disposition Status">
              <Select>
                {CAL_OOT_STATUSES.map((s) => (
                  <Select.Option key={s} value={s}>
                    {s.replace(/_/g, ' ')}
                  </Select.Option>
                ))}
              </Select>
            </Form.Item>
            <Form.Item name="root_cause" label="Root Cause">
              <Input.TextArea rows={2} />
            </Form.Item>
            <Form.Item name="disposition" label="Disposition / Containment">
              <Input.TextArea rows={2} />
            </Form.Item>
            <Form.Item name="capa_ref" label="CAPA Reference">
              <Input placeholder="CAPA-2026-..." />
            </Form.Item>
            <Form.Item
              name="release_instrument"
              valuePropName="checked"
              label="Release Instrument from Quarantine on Closure"
            >
              <Switch />
            </Form.Item>
          </Form>
        </Modal>
      </Content>
    </Layout>
  );
}
