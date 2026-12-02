'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import {
  ToolOutlined,
  PlusOutlined,
  SearchOutlined,
  FilterOutlined,
  EditOutlined,
  DeleteOutlined,
  EyeOutlined,
  PlayCircleOutlined,
  PauseCircleOutlined,
  StopOutlined,
  ReloadOutlined,
  BarChartOutlined,
  LineChartOutlined,
  PieChartOutlined,
  TableOutlined,
  DownloadOutlined,
  SettingOutlined,
  CalculatorOutlined,
  PercentageOutlined,
  TrendUpOutlined,
  WarningOutlined,
  CheckCircleOutlined,
  CloseCircleOutlined,
  ExclamationCircleOutlined,
  SafetyOutlined,
  TrophyOutlined,
  FlagOutlined,
  ClusterOutlined,
  RadarOutlined,
  ScanOutlined,
  AreaChartOutlined,
  ClockCircleOutlined,
} from '@ant-design/icons';
import {
  Card,
  Table,
  Button,
  Space,
  Dropdown,
  Menu,
  Input,
  Select,
  Tag,
  Modal,
  Form,
  Tabs,
  Col,
  Row,
  Spin,
  Empty,
  Tooltip,
  Popconfirm,
  Alert,
  Badge,
  Divider,
  Typography,
  Collapse,
  DatePicker,
  Radio,
  Switch,
  Progress,
  Drawer,
  List,
  Avatar,
  Statistic,
  Grid,
  Skeleton,
  Descriptions,
  Steps,
  Timeline,
} from 'antd';
import { Toaster, toast } from 'sonner';
import { mesApi } from '@/lib/mes';
import { apiErrorMessage } from '@/lib/api';
import { formatDistanceToNow } from 'date-fns';
import { PageHeader } from '@/components/ui/page-header';
import { DataTable } from '@/components/ui/data-table';
import { ConfirmationDialog } from '@/components/ui/confirmation-dialog';
import { LoadingIndicator } from '@/components/ui/loading-indicator';

const { Title, Text, Paragraph } = Typography;
const { Panel } = Collapse;
const { RangePicker } = DatePicker;

type TabType = 'overview' | 'work-orders' | 'scheduling' | 'quality' | 'oee' | 'maintenance' | 'analytics';

interface WorkOrder {
  id: string;
  orderNumber: string;
  product: string;
  quantity: number;
  status: 'planned' | 'released' | 'in_progress' | 'completed' | 'on_hold' | 'cancelled';
  priority: 'low' | 'medium' | 'high' | 'critical';
  startDate: string;
  endDate: string;
  actualStartDate?: string;
  actualEndDate?: string;
  assignedTo: string;
  workCenter: string;
  progress: number;
  oee: number;
}

interface WorkCenter {
  id: string;
  name: string;
  type: string;
  status: 'active' | 'idle' | 'maintenance' | 'down';
  oee: number;
  availability: number;
  performance: number;
  quality: number;
  currentOrder?: string;
  nextMaintenance?: string;
}

interface ProductionSchedule {
  id: string;
  date: string;
  workCenter: string;
  orders: ScheduledOrder[];
  capacity: number;
  utilization: number;
}

interface ScheduledOrder {
  orderId: string;
  orderNumber: string;
  product: string;
  quantity: number;
  startTime: string;
  endTime: string;
  status: string;
}

const statusColors: Record<string, string> = {
  planned: 'blue',
  released: 'purple',
  in_progress: 'processing',
  completed: 'success',
  on_hold: 'warning',
  cancelled: 'error',
};

const statusLabels: Record<string, string> = {
  planned: 'Planned',
  released: 'Released',
  in_progress: 'In Progress',
  completed: 'Completed',
  on_hold: 'On Hold',
  cancelled: 'Cancelled',
};

const priorityColors: Record<string, string> = {
  low: 'green',
  medium: 'blue',
  high: 'orange',
  critical: 'red',
};

const workCenterStatusColors: Record<string, string> = {
  active: 'success',
  idle: 'default',
  maintenance: 'warning',
  down: 'error',
};

export default function MesPage() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<TabType>('overview');
  const [loading, setLoading] = useState(false);
  const [workOrders, setWorkOrders] = useState<WorkOrder[]>([]);
  const [workCenters, setWorkCenters] = useState<WorkCenter[]>([]);
  const [schedule, setSchedule] = useState<ProductionSchedule[]>([]);
  const [totalOrders, setTotalOrders] = useState(0);
  const [activeOrders, setActiveOrders] = useState(0);
  const [avgOEE, setAvgOEE] = useState(0);
  const [todayOutput, setTodayOutput] = useState(0);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const [orderPage, centerPage] = await Promise.all([
        mesApi.listWorkOrders({ limit: '50' }),
        mesApi.listWorkCenters({ limit: '50' }),
      ]);

      const orderRows: any[] = orderPage?.items ?? [];
      const centerRows: any[] = centerPage?.items ?? [];

      const mappedOrders: WorkOrder[] = orderRows.map((row) => ({
        id: row.id,
        orderNumber: row.work_order_number || row.name || row.id,
        product: row.product?.name || row.product_name || row.name || '-',
        quantity: Number(row.planned_quantity ?? row.quantity ?? 0),
        status: row.status || 'planned',
        priority: row.priority || 'medium',
        startDate: row.planned_start_date || row.planned_start || row.start || '',
        endDate: row.planned_end_date || row.planned_end || row.end || '',
        actualStartDate: row.actual_start_date || undefined,
        actualEndDate: row.actual_end_date || undefined,
        assignedTo: row.createdBy?.name || row.assigned_to || 'Unassigned',
        workCenter: row.work_center?.code || row.work_center_code || '-',
        progress: row.planned_quantity
          ? Math.round(((Number(row.completed_quantity) || 0) / Number(row.planned_quantity)) * 100)
          : 0,
        oee: Number(row.oee ?? 0),
      }));

      const mappedCenters: WorkCenter[] = centerRows.map((row) => ({
        id: row.id,
        name: row.name || row.code || row.id,
        type: row.type || '-',
        status: row.status || 'active',
        oee: Number(row.oee ?? 0),
        availability: Number(row.availability ?? row.utilization_target ?? 0),
        performance: Number(row.performance ?? row.efficiency_factor ?? 0),
        quality: Number(row.quality ?? 0),
        currentOrder: row.currentOrder ?? undefined,
        nextMaintenance: row.next_maintenance || undefined,
      }));

      const activeCenters = mappedCenters.filter((wc) => wc.status === 'active');
      setWorkOrders(mappedOrders);
      setWorkCenters(mappedCenters);
      setTotalOrders(mappedOrders.length);
      setActiveOrders(mappedOrders.filter((o) => o.status === 'in_progress' || o.status === 'released').length);
      setAvgOEE(
        activeCenters.length
          ? Math.round((activeCenters.reduce((sum, wc) => sum + (wc.oee || 0), 0) / activeCenters.length) * 10) / 10
          : 0,
      );
      setTodayOutput(
        mappedOrders
          .filter((o) => o.actualEndDate && o.actualEndDate.slice(0, 10) === new Date().toISOString().slice(0, 10))
          .reduce((sum, o) => sum + (o.quantity || 0), 0),
      );
      setSchedule([]);
    } catch (error) {
      console.error('Failed to fetch data:', error);
      toast.error(apiErrorMessage(error, 'Failed to load MES data'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const formatNumber = (value: number) => {
    return new Intl.NumberFormat('en-US').format(value);
  };

  const getOEEColor = (oee: number) => {
    if (oee >= 85) return 'green';
    if (oee >= 75) return 'blue';
    if (oee >= 65) return 'gold';
    return 'red';
  };

  return (
    <div style={{ padding: 24, background: '#f5f5f5', minHeight: '100vh' }}>
      <Toaster position="top-right" />
      <PageHeader
        title="Manufacturing Execution System (MES)"
        subtitle="Work orders, scheduling, OEE tracking & shop floor control"
        extra={
          <Space>
            <Button type="primary" icon={<PlusOutlined />}>Create Work Order</Button>
            <Button icon={<DownloadOutlined />}>Export</Button>
            <Button icon={<SettingOutlined />}>Settings</Button>
          </Space>
        }
      />

      <Tabs
        activeKey={activeTab}
        onChange={setActiveTab}
        items={[
          { key: 'overview', label: <><RadarOutlined /> Overview</>, children: 'Overview' },
          { key: 'work-orders', label: <><ToolOutlined /> Work Orders</>, children: 'Work Orders' },
          { key: 'scheduling', label: <><CalendarOutlined /> Scheduling</>, children: 'Scheduling' },
          { key: 'quality', label: <><CheckCircleOutlined /> Quality</>, children: 'Quality' },
          { key: 'oee', label: <><BarChartOutlined /> OEE</>, children: 'OEE' },
          { key: 'maintenance', label: <><ToolOutlined /> Maintenance</>, children: 'Maintenance' },
          { key: 'analytics', label: <><AreaChartOutlined /> Analytics</>, children: 'Analytics' },
        ]}
      />

      {activeTab === 'overview' && (
        <>
          <Row gutter={16} style={{ marginTop: 16 }}>
            <Col xs={24} sm={12} lg={6}>
              <Card>
                <Statistic
                  title="Total Work Orders"
                  value={totalOrders}
                  prefix={<ToolOutlined />}
                  valueStyle={{ fontSize: 28 }}
                />
              </Card>
            </Col>
            <Col xs={24} sm={12} lg={6}>
              <Card>
                <Statistic
                  title="Active Orders"
                  value={activeOrders}
                  prefix={<PlayCircleOutlined />}
                  valueStyle={{ fontSize: 28, color: '#1890ff' }}
                />
              </Card>
            </Col>
            <Col xs={24} sm={12} lg={6}>
              <Card>
                <Statistic
                  title="Average OEE"
                  value={`${avgOEE}%`}
                  prefix={<BarChartOutlined />}
                  valueStyle={{ fontSize: 28, color: getOEEColor(avgOEE) }}
                />
              </Card>
            </Col>
            <Col xs={24} sm={12} lg={6}>
              <Card>
                <Statistic
                  title="Today's Output"
                  value={formatNumber(todayOutput)}
                  prefix={<TrophyOutlined />}
                  valueStyle={{ fontSize: 28 }}
                />
              </Card>
            </Col>
          </Row>

          <Row gutter={16} style={{ marginTop: 16 }}>
            <Col xs={24} lg={12}>
              <Card title="Work Centers Status">
                <Table
                  dataSource={workCenters}
                  columns={[
                    { title: 'Work Center', dataIndex: 'name', key: 'name', width: 150 },
                    { title: 'Type', dataIndex: 'type', key: 'type', width: 100 },
                    { title: 'Status', dataIndex: 'status', key: 'status', width: 100, render: (s: string) => <Tag color={workCenterStatusColors[s]}>{s.charAt(0).toUpperCase() + s.slice(1)}</Tag> },
                    { title: 'OEE', dataIndex: 'oee', key: 'oee', render: (v: number) => v > 0 ? <span style={{ color: getOEEColor(v), fontWeight: 500 }}>{v}%</span> : '—', width: 80 },
                    { title: 'Availability', dataIndex: 'availability', key: 'availability', render: (v: number) => v > 0 ? `${v}%` : '—', width: 90 },
                    { title: 'Performance', dataIndex: 'performance', key: 'performance', render: (v: number) => v > 0 ? `${v}%` : '—', width: 90 },
                    { title: 'Quality', dataIndex: 'quality', key: 'quality', render: (v: number) => v > 0 ? `${v}%` : '—', width: 80 },
                    { title: 'Current Order', dataIndex: 'currentOrder', key: 'currentOrder', width: 130 },
                    { title: 'Next Maintenance', dataIndex: 'nextMaintenance', key: 'nextMaintenance', width: 120 },
                  ]}
                  size="small"
                  pagination={false}
                  bordered
                />
              </Card>
            </Col>
            <Col xs={24} lg={12}>
              <Card title="Active Work Orders">
                <Table
                  dataSource={workOrders.filter(o => o.status === 'in_progress')}
                  columns={[
                    { title: 'Order #', dataIndex: 'orderNumber', key: 'orderNumber', width: 130 },
                    { title: 'Product', dataIndex: 'product', key: 'product', width: 120 },
                    { title: 'Qty', dataIndex: 'quantity', key: 'quantity', render: (v: number) => formatNumber(v), width: 80 },
                    { title: 'Progress', dataIndex: 'progress', key: 'progress', render: (v: number) => <Progress percent={v} strokeWidth={6} showInfo={false} />, width: 150 },
                    { title: 'OEE', dataIndex: 'oee', key: 'oee', render: (v: number) => v > 0 ? <span style={{ color: getOEEColor(v), fontWeight: 500 }}>{v}%</span> : '—', width: 80 },
                    { title: 'Work Center', dataIndex: 'workCenter', key: 'workCenter', width: 100 },
                    { title: 'Assigned To', dataIndex: 'assignedTo', key: 'assignedTo', width: 120 },
                    { title: 'Due Date', dataIndex: 'endDate', key: 'endDate', width: 100 },
                  ]}
                  size="small"
                  pagination={false}
                  bordered
                />
              </Card>
            </Col>
          </Row>

          <Row gutter={16} style={{ marginTop: 16 }}>
            <Col xs={24} lg={12}>
              <Card title="Today's Production Schedule">
                <Table
                  dataSource={schedule}
                  columns={[
                    { title: 'Work Center', dataIndex: 'workCenter', key: 'workCenter', width: 120 },
                    { title: 'Capacity (min)', dataIndex: 'capacity', key: 'capacity', width: 100 },
                    { title: 'Utilization', dataIndex: 'utilization', key: 'utilization', render: (v: number) => <Progress percent={v} strokeWidth={6} showInfo={false} />, width: 150 },
                    { title: 'Orders', dataIndex: 'orders', key: 'orders', render: (orders: ScheduledOrder[]) => (
                      <Space direction="vertical" style={{ width: '100%' }}>
                        {orders.map(o => (
                          <span key={o.orderId} style={{ display: 'block' }}>
                            <Tag color={o.status === 'in_progress' ? 'processing' : o.status === 'completed' ? 'success' : 'default'}>{o.orderNumber}</Tag>
                            {o.product} · {formatNumber(o.quantity)} pcs · {o.startTime}-{o.endTime}
                          </span>
                        ))}
                      </Space>
                    ), width: 300 },
                  ]}
                  size="small"
                  pagination={false}
                  bordered
                />
              </Card>
            </Col>
            <Col xs={24} lg={12}>
              <Card title="OEE Trend (Last 7 Days)">
                <div style={{ height: 250, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#999' }}>
                  <Text type="secondary">OEE trend chart would go here</Text>
                </div>
              </Card>
            </Col>
          </Row>
        </>
      )}

      {activeTab === 'work-orders' && (
        <Card style={{ marginTop: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16 }}>
            <Title level={4}>Work Orders</Title>
            <Space>
              <Input.Search placeholder="Search work orders..." style={{ width: 250 }} enterButton />
              <Select placeholder="Status" style={{ width: 130 }}>
                <Select.Option value="all">All</Select.Option>
                {Object.entries(statusLabels).map(([key, label]) => <Select.Option key={key} value={key}>{label}</Select.Option>)}
              </Select>
              <Select placeholder="Priority" style={{ width: 120 }}>
                <Select.Option value="all">All</Select.Option>
                {Object.entries(priorityColors).map(([key, label]) => <Select.Option key={key} value={key}>{key.charAt(0).toUpperCase() + key.slice(1)}</Select.Option>)}
              </Select>
            </Space>
          </div>
          <DataTable
            columns={[
              { title: 'Order #', dataIndex: 'orderNumber', key: 'orderNumber', width: 130, sorter: true },
              { title: 'Product', dataIndex: 'product', key: 'product', width: 120 },
              { title: 'Quantity', dataIndex: 'quantity', key: 'quantity', render: (v: number) => formatNumber(v), width: 100, sorter: true },
              { title: 'Status', dataIndex: 'status', key: 'status', width: 120, render: (s: string) => <Tag color={statusColors[s]}>{statusLabels[s]}</Tag>, sorter: true },
              { title: 'Priority', dataIndex: 'priority', key: 'priority', width: 100, render: (p: string) => <Tag color={priorityColors[p]}>{p}</Tag> },
              { title: 'Progress', dataIndex: 'progress', key: 'progress', render: (v: number) => <Progress percent={v} strokeWidth={6} showInfo={false} />, width: 150 },
              { title: 'OEE', dataIndex: 'oee', key: 'oee', render: (v: number) => v > 0 ? <span style={{ color: getOEEColor(v), fontWeight: 500 }}>{v}%</span> : '—', width: 80, sorter: true },
              { title: 'Work Center', dataIndex: 'workCenter', key: 'workCenter', width: 100 },
              { title: 'Assigned To', dataIndex: 'assignedTo', key: 'assignedTo', width: 120 },
              { title: 'Start Date', dataIndex: 'startDate', key: 'startDate', width: 110 },
              { title: 'Due Date', dataIndex: 'endDate', key: 'endDate', width: 110, sorter: true },
              { title: 'Actions', key: 'actions', width: 200, fixed: 'right', render: () => <Space><Button type="link" size="small" icon={<EyeOutlined />}>View</Button><Button type="link" size="small" icon={<EditOutlined />}>Edit</Button><Button type="link" size="small" icon={<PlayCircleOutlined />}>Start</Button></Space> },
            ]}
            dataSource={workOrders}
            loading={loading}
            pagination={{ pageSize: 20, showSizeChanger: true, showQuickJumper: true }}
            rowKey="id"
            sortDirections={['descend', 'ascend']}
          />
        </Card>
      )}

      {activeTab === 'scheduling' && (
        <Card style={{ marginTop: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16 }}>
            <Title level={4}>Production Scheduling</Title>
            <Space>
              <DatePicker placeholder="Select Date" style={{ width: 180 }} />
              <Button type="primary" icon={<PlusOutlined />}>Add Order to Schedule</Button>
            </Space>
          </div>
          <Table
            dataSource={schedule}
            columns={[
              { title: 'Date', dataIndex: 'date', key: 'date', width: 120 },
              { title: 'Work Center', dataIndex: 'workCenter', key: 'workCenter', width: 120 },
              { title: 'Capacity', dataIndex: 'capacity', key: 'capacity', render: (v: number) => `${v} min`, width: 90 },
              { title: 'Utilization', dataIndex: 'utilization', key: 'utilization', render: (v: number) => <Progress percent={v} strokeWidth={6} showInfo={false} />, width: 150 },
              { title: 'Scheduled Orders', dataIndex: 'orders', key: 'orders', render: (orders: ScheduledOrder[]) => (
                <Space direction="vertical" style={{ width: '100%' }}>
                  {orders.map(o => (
                    <span key={o.orderId} style={{ display: 'block' }}>
                      <Tag color={o.status === 'in_progress' ? 'processing' : o.status === 'completed' ? 'success' : o.status === 'planned' ? 'blue' : 'default'}>{o.orderNumber}</Tag>
                      {o.product} · {formatNumber(o.quantity)} · {o.startTime}-{o.endTime}
                    </span>
                  ))}
                </Space>
              ), width: 300 },
            ]}
            pagination={{ pageSize: 20 }}
            bordered
            size="middle"
          />
        </Card>
      )}

      {activeTab === 'quality' && (
        <Card style={{ marginTop: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16 }}>
            <Title level={4}>Quality Management</Title>
            <Space>
              <Button type="primary" icon={<PlusOutlined />}>Log Defect</Button>
              <Button icon={<DownloadOutlined />}>Export</Button>
            </Space>
          </div>
          <Row gutter={16}>
            <Col xs={24} lg={8}>
              <Card>
                <Statistic title="First Pass Yield" value="97.2%" prefix={<CheckCircleOutlined />} valueStyle={{ fontSize: 32, color: '#52c41a' }} />
              </Card>
            </Col>
            <Col xs={24} lg={8}>
              <Card>
                <Statistic title="Defect Rate" value="1.8%" prefix={<ExclamationCircleOutlined />} valueStyle={{ fontSize: 32, color: '#ff4d4f' }} />
              </Card>
            </Col>
            <Col xs={24} lg={8}>
              <Card>
                <Statistic title="Rework Rate" value="0.9%" prefix={<ReloadOutlined />} valueStyle={{ fontSize: 32, color: '#faad14' }} />
              </Card>
            </Col>
          </Row>
          <Table
            dataSource={[
              { id: '1', order: 'WO-2026-001', product: 'Widget A', defectType: 'Dimensional', quantity: 12, severity: 'minor', detectedAt: '2026-11-27 10:30', disposition: 'rework', rootCause: 'Tool wear' },
              { id: '2', order: 'WO-2026-003', product: 'Component C', defectType: 'Surface', quantity: 5, severity: 'major', detectedAt: '2026-11-26 14:15', disposition: 'scrap', rootCause: 'Material defect' },
              { id: '3', order: 'WO-2026-002', product: 'Gadget B', defectType: 'Assembly', quantity: 3, severity: 'critical', detectedAt: '2026-11-25 09:45', disposition: 'scrap', rootCause: 'Wrong component' },
            ]}
            columns={[
              { title: 'Defect ID', dataIndex: 'id', key: 'id', width: 90 },
              { title: 'Work Order', dataIndex: 'order', key: 'order', width: 120 },
              { title: 'Product', dataIndex: 'product', key: 'product', width: 100 },
              { title: 'Defect Type', dataIndex: 'defectType', key: 'defectType', width: 110 },
              { title: 'Qty', dataIndex: 'quantity', key: 'quantity', width: 70 },
              { title: 'Severity', dataIndex: 'severity', key: 'severity', render: (s: string) => <Tag color={s === 'critical' ? 'red' : s === 'major' ? 'orange' : 'green'}>{s}</Tag>, width: 90 },
              { title: 'Detected', dataIndex: 'detectedAt', key: 'detectedAt', width: 150 },
              { title: 'Disposition', dataIndex: 'disposition', key: 'disposition', render: (d: string) => <Tag color={d === 'scrap' ? 'red' : d === 'rework' ? 'orange' : 'green'}>{d}</Tag>, width: 100 },
              { title: 'Root Cause', dataIndex: 'rootCause', key: 'rootCause', width: 120 },
            ]}
            pagination={{ pageSize: 15 }}
            bordered
            size="middle"
          />
        </Card>
      )}

      {activeTab === 'oee' && (
        <Card style={{ marginTop: 16 }}>
          <Row gutter={16} style={{ marginBottom: 16 }}>
            <Col xs={24} lg={6}>
              <Card>
                <Statistic title="Availability" value="94.2%" prefix={<ClockCircleOutlined />} valueStyle={{ fontSize: 28, color: '#1890ff' }} />
              </Card>
            </Col>
            <Col xs={24} lg={6}>
              <Card>
                <Statistic title="Performance" value="93.1%" prefix={<TrendUpOutlined />} valueStyle={{ fontSize: 28, color: '#52c41a' }} />
              </Card>
            </Col>
            <Col xs={24} lg={6}>
              <Card>
                <Statistic title="Quality" value="99.6%" prefix={<CheckCircleOutlined />} valueStyle={{ fontSize: 28, color: '#722ed1' }} />
              </Card>
            </Col>
            <Col xs={24} lg={6}>
              <Card>
                <Statistic title="Overall OEE" value="87.5%" prefix={<BarChartOutlined />} valueStyle={{ fontSize: 32, color: '#52c41a', fontWeight: 600 }} />
              </Card>
            </Col>
          </Row>
          <Row gutter={16}>
            <Col xs={24} lg={12}>
              <Card title="OEE by Work Center">
                <Table
                  dataSource={workCenters}
                  columns={[
                    { title: 'Work Center', dataIndex: 'name', key: 'name', width: 150 },
                    { title: 'Type', dataIndex: 'type', key: 'type', width: 100 },
                    { title: 'Availability', dataIndex: 'availability', key: 'availability', render: (v: number) => v > 0 ? <Progress percent={v} strokeWidth={6} showInfo={false} /> : '—', width: 180 },
                    { title: 'Performance', dataIndex: 'performance', key: 'performance', render: (v: number) => v > 0 ? <Progress percent={v} strokeWidth={6} showInfo={false} /> : '—', width: 180 },
                    { title: 'Quality', dataIndex: 'quality', key: 'quality', render: (v: number) => v > 0 ? <Progress percent={v} strokeWidth={6} showInfo={false} /> : '—', width: 180 },
                    { title: 'OEE', dataIndex: 'oee', key: 'oee', render: (v: number) => v > 0 ? <span style={{ color: getOEEColor(v), fontWeight: 600, fontSize: 16 }}>{v}%</span> : '—', width: 100 },
                    { title: 'Status', dataIndex: 'status', key: 'status', render: (s: string) => <Tag color={workCenterStatusColors[s]}>{s}</Tag>, width: 100 },
                  ]}
                  size="small"
                  pagination={false}
                  bordered
                />
              </Card>
            </Col>
            <Col xs={24} lg={12}>
              <Card title="OEE Trend Analysis">
                <div style={{ height: 300, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#999' }}>
                  <Text type="secondary">OEE trend chart with availability, performance, quality breakdown</Text>
                </div>
              </Card>
            </Col>
          </Row>
        </Card>
      )}

      {activeTab === 'maintenance' && (
        <Card style={{ marginTop: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16 }}>
            <Title level={4}>Preventive Maintenance</Title>
            <Space>
              <Button type="primary" icon={<PlusOutlined />}>Schedule Maintenance</Button>
              <Button icon={<DownloadOutlined />}>Export</Button>
            </Space>
          </div>
          <Table
            dataSource={[
              { id: '1', workCenter: 'WC-01', type: 'Preventive', description: 'Monthly calibration & lubrication', scheduledDate: '2026-12-15', frequency: 'Monthly', lastCompleted: '2026-11-15', status: 'scheduled', assignedTo: 'Maintenance Team A' },
              { id: '2', workCenter: 'WC-02', type: 'Preventive', description: 'Quarterly alignment check', scheduledDate: '2026-12-20', frequency: 'Quarterly', lastCompleted: '2026-09-20', status: 'scheduled', assignedTo: 'Maintenance Team B' },
              { id: '3', workCenter: 'WC-03', type: 'Corrective', description: 'Spindle bearing replacement', scheduledDate: '2026-11-28', frequency: 'One-time', lastCompleted: null, status: 'in_progress', assignedTo: 'Maintenance Team A' },
              { id: '4', workCenter: 'WC-04', type: 'Preventive', description: 'Belt tension adjustment', scheduledDate: '2026-12-10', frequency: 'Monthly', lastCompleted: '2026-11-10', status: 'scheduled', assignedTo: 'Maintenance Team C' },
            ]}
            columns={[
              { title: 'Task', dataIndex: 'description', key: 'description', width: 200 },
              { title: 'Work Center', dataIndex: 'workCenter', key: 'workCenter', width: 100 },
              { title: 'Type', dataIndex: 'type', key: 'type', width: 100, render: (t: string) => <Tag color={t === 'Preventive' ? 'blue' : 'red'}>{t}</Tag> },
              { title: 'Frequency', dataIndex: 'frequency', key: 'frequency', width: 100 },
              { title: 'Scheduled', dataIndex: 'scheduledDate', key: 'scheduledDate', width: 110 },
              { title: 'Last Done', dataIndex: 'lastCompleted', key: 'lastCompleted', render: (d: string | null) => d || '—', width: 110 },
              { title: 'Status', dataIndex: 'status', key: 'status', width: 100, render: (s: string) => <Tag color={s === 'in_progress' ? 'processing' : s === 'completed' ? 'success' : 'blue'}>{s}</Tag> },
              { title: 'Assigned To', dataIndex: 'assignedTo', key: 'assignedTo', width: 140 },
              { title: 'Actions', key: 'actions', width: 150, render: () => <Space><Button type="link" size="small" icon={<PlayCircleOutlined />}>Start</Button><Button type="link" size="small" icon={<CheckCircleOutlined />}>Complete</Button></Space> },
            ]}
            pagination={{ pageSize: 15 }}
            bordered
            size="middle"
          />
        </Card>
      )}

      {activeTab === 'analytics' && (
        <Card style={{ marginTop: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16 }}>
            <Title level={4}>Production Analytics</Title>
            <Space>
              <Select placeholder="Time Range" style={{ width: 150 }} defaultValue="7d">
                <Select.Option value="1d">Last 24h</Select.Option>
                <Select.Option value="7d">Last 7 Days</Select.Option>
                <Select.Option value="30d">Last 30 Days</Select.Option>
                <Select.Option value="90d">Last 90 Days</Select.Option>
              </Select>
            </Space>
          </div>
          <Row gutter={16}>
            <Col xs={24} lg={12}>
              <Card title="Production Volume Trend">
                <div style={{ height: 300, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#999' }}>
                  <Text type="secondary">Production volume chart</Text>
                </div>
              </Card>
            </Col>
            <Col xs={24} lg={12}>
              <Card title="Efficiency by Product">
                <Table
                  dataSource={[
                    { product: 'Widget A', orders: 45, volume: 225000, avgOEE: 87.5, yield: 98.2 },
                    { product: 'Gadget B', orders: 32, volume: 96000, avgOEE: 89.1, yield: 97.8 },
                    { product: 'Component C', orders: 28, volume: 280000, avgOEE: 91.2, yield: 99.1 },
                    { product: 'Assembly D', orders: 15, volume: 37500, avgOEE: 85.3, yield: 96.5 },
                    { product: 'Part E', orders: 22, volume: 165000, avgOEE: 89.8, yield: 98.7 },
                  ]}
                  columns={[
                    { title: 'Product', dataIndex: 'product', key: 'product', width: 120 },
                    { title: 'Orders', dataIndex: 'orders', key: 'orders', width: 80 },
                    { title: 'Volume', dataIndex: 'volume', key: 'volume', render: (v: number) => formatNumber(v), width: 100 },
                    { title: 'Avg OEE', dataIndex: 'avgOEE', key: 'avgOEE', render: (v: number) => <span style={{ color: getOEEColor(v), fontWeight: 500 }}>{v}%</span>, width: 100 },
                    { title: 'Yield %', dataIndex: 'yield', key: 'yield', render: (v: number) => `${v}%`, width: 90 },
                  ]}
                  size="small"
                  pagination={false}
                  bordered
                />
              </Card>
            </Col>
          </Row>
        </Card>
      )}
    </div>
  );
}

import { CalendarOutlined } from '@ant-design/icons';