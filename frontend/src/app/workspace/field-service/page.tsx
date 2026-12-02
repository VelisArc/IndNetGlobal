'use client';

import { useState, useEffect } from 'react';
import { Layout, Card, Table, Button, Tag, Input, Select, Tabs, Modal, Form, Space, Typography, Row, Col, Statistic, Badge, Alert, Divider, Timeline, Popconfirm, DatePicker, TimePicker, TextArea, InputNumber, Spin, Empty, Switch } from 'antd';
import { PlusOutlined, EditOutlined, EyeOutlined, SearchOutlined, DownloadOutlined, ExclamationCircleOutlined, CheckCircleOutlined, ClockCircleOutlined, AlertOutlined, ToolOutlined, WrenchOutlined, DollarCircleOutlined, UserOutlined, CalendarOutlined, CarOutlined, MapPinOutlined, PhoneOutlined, MailOutlined, SettingOutlined, ReloadOrderedOutlined, UpOutlined, DownOutlined, DashboardOutlined, TeamOutlined, StarOutlined, TrendingUpOutlined } from '@ant-design/icons';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/lib/api-client';
import { format, formatDistanceToNow } from 'date-fns';

const { Title, Text, Paragraph } = Typography;
const { TabPane } = Tabs;
const { Option } = Select;
const { Content } = Layout;

interface Technician {
  id: string;
  user_id?: string;
  employee_id: string;
  name: string;
  email: string;
  phone: string;
  skills: string[];
  certifications: string[];
  status: 'available' | 'busy' | 'on_leave' | 'offline';
  current_location?: { lat: number; lng: number; address: string };
  assigned_tickets: number;
  max_capacity: number;
  rating: number;
  completed_tickets: number;
  avg_response_time: number;
  created_at: string;
}

interface ServiceTicket {
  id: string;
  ticket_number: string;
  title: string;
  description: string;
  category: 'installation' | 'maintenance' | 'repair' | 'calibration' | 'inspection' | 'emergency' | 'warranty';
  priority: 'low' | 'medium' | 'high' | 'critical' | 'emergency';
  status: 'open' | 'dispatched' | 'en_route' | 'on_site' | 'in_progress' | 'completed' | 'resolved' | 'cancelled' | 'on_hold';
  asset_id?: string;
  asset_name?: string;
  asset_serial?: string;
  customer_id: string;
  customer_name: string;
  customer_phone: string;
  customer_email: string;
  customer_address: string;
  location: { lat: number; lng: number; address: string };
  sla_hours: number;
  sla_due_at: string;
  dispatched_at?: string;
  arrived_at?: string;
  started_at?: string;
  completed_at?: string;
  technician_id?: string;
  technician_name?: string;
  estimated_duration: number;
  actual_duration?: number;
  parts_used: Array<{ part_id: string; name: string; quantity: number; cost: number }>;
  labor_cost: number;
  parts_cost: number;
  total_cost: number;
  warranty_covered: boolean;
  warranty_id?: string;
  resolution_summary?: string;
  customer_signature?: string;
  technician_notes?: string;
  attachments: Array<{ id: string; name: string; url: string; type: string }>;
  created_at: string;
  updated_at: string;
}

interface DispatchBoard {
  date: string;
  technicians: Array<{
    technician_id: string;
    technician_name: string;
    shifts: Array<{ start_time: string; end_time: string; zone_id?: string; role: string }>;
    assigned_tickets: Array<{
      ticket_id: string;
      ticket_number: string;
      title: string;
      priority: string;
      start_time: string;
      end_time: string;
      address: string;
      status: string;
    }>;
    utilization: number;
    travel_time: number;
  }>;
}

interface ServiceFilters {
  status?: string;
  category?: string;
  priority?: string;
  technician_id?: string;
  date_from?: string;
  date_to?: string;
  search?: string;
  page?: number;
  limit?: number;
}

interface TechnicianFilters {
  status?: string;
  search?: string;
  page?: number;
  limit?: number;
}

interface ServiceResponse {
  data: ServiceTicket[];
  total: number;
  page: number;
  limit: number;
}

interface TechnicianResponse {
  data: Technician[];
  total: number;
  page: number;
  limit: number;
}

const statusColors: Record<string, string> = {
  open: 'blue',
  dispatched: 'cyan',
  en_route: 'gold',
  on_site: 'orange',
  in_progress: 'purple',
  completed: 'green',
  resolved: 'green',
  cancelled: 'red',
  on_hold: 'default',
};

const priorityColors: Record<string, string> = {
  low: 'green',
  medium: 'blue',
  high: 'gold',
  critical: 'orange',
  emergency: 'red',
};

const techStatusColors: Record<string, string> = {
  available: 'green',
  busy: 'orange',
  on_leave: 'blue',
  offline: 'default',
};

const categoryIcons: Record<string, React.ReactNode> = {
  installation: <ToolOutlined />,
  maintenance: <WrenchOutlined />,
  repair: <ToolOutlined />,
  calibration: <SettingOutlined />,
  inspection: <EyeOutlined />,
  emergency: <ExclamationCircleOutlined />,
  warranty: <DollarCircleOutlined />,
};

const requestToTicket = (request: any): ServiceTicket => {
  const statusMap: Record<string, ServiceTicket['status']> = {
    draft: 'open', submitted: 'open', triaged: 'dispatched', scheduled: 'dispatched',
    dispatched: 'dispatched', in_progress: 'in_progress', on_hold: 'on_hold',
    completed: 'completed', closed: 'resolved', cancelled: 'cancelled',
  };
  const metadata = request.metadata || {};
  const location = request.service_address || {};
  const createdAt = request.created_at || new Date().toISOString();
  return {
    ...request,
    ticket_number: request.service_request_number || request.ticket_number || request.id,
    category: metadata.uiCategory || request.type || 'repair',
    priority: priorityFromRequest(request.priority || 'normal') as ServiceTicket['priority'],
    status: statusMap[request.status] || 'open',
    customer_id: request.customer_id,
    customer_name: request.customer?.name || request.customer_contact_name || '',
    customer_phone: request.customer_contact_phone || '',
    customer_email: request.customer_contact_email || '',
    customer_address: location.address || '',
    location,
    sla_hours: metadata.sla_hours || 24,
    sla_due_at: request.sla_deadline || request.slas?.[0]?.resolution_deadline || new Date(new Date(createdAt).getTime() + 24 * 60 * 60 * 1000).toISOString(),
    technician_id: request.assigned_to_id,
    technician_name: request.assignedTo?.name,
    estimated_duration: metadata.estimated_duration || 60,
    parts_used: (request.parts || []).map((part: any) => ({ part_id: part.id, name: part.part?.name || '', quantity: part.quantity || 0, cost: Number(part.unit_cost || 0) })),
    labor_cost: Number(metadata.labor_cost || 0),
    parts_cost: Number(metadata.parts_cost || 0),
    total_cost: Number(metadata.total_cost || 0),
    warranty_covered: Boolean(metadata.warranty_covered),
    warranty_id: metadata.warranty_id,
    resolution_summary: metadata.resolution_summary,
    technician_notes: metadata.technician_notes,
    attachments: metadata.attachments || [],
    created_at: createdAt,
    updated_at: request.updated_at || createdAt,
  } as ServiceTicket;
};

const priorityToRequest = (priority: string) => ({ low: 'low', medium: 'normal', high: 'high', critical: 'urgent', emergency: 'emergency' }[priority] || 'normal');
const priorityFromRequest = (priority: string) => ({ normal: 'medium', urgent: 'critical' }[priority] || priority);

export default function FieldServicePage() {
  const [activeTab, setActiveTab] = useState<'tickets' | 'technicians' | 'dispatch' | 'analytics'>('tickets');
  const [ticketFilters, setTicketFilters] = useState<ServiceFilters>({ page: 1, limit: 20 });
  const [techFilters, setTechFilters] = useState<TechnicianFilters>({ page: 1, limit: 20 });
  const [selectedTicket, setSelectedTicket] = useState<ServiceTicket | null>(null);
  const [selectedTech, setSelectedTech] = useState<Technician | null>(null);
  const [modalVisible, setModalVisible] = useState(false);
  const [editingTicket, setEditingTicket] = useState<ServiceTicket | null>(null);
  const [activeTicketTab, setActiveTicketTab] = useState('details');
  const [dispatchDate, setDispatchDate] = useState(format(new Date(), 'yyyy-MM-dd'));
  const queryClient = useQueryClient();
  const [form] = Form.useForm();

  // Tickets
  const { data: ticketsData, isLoading: ticketsLoading } = useQuery({
    queryKey: ['field-service-tickets', ticketFilters],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (ticketFilters.category) params.set('type', ticketFilters.category === 'emergency' ? 'repair' : ticketFilters.category);
      if (ticketFilters.priority) params.set('priority', priorityToRequest(ticketFilters.priority));
      if (ticketFilters.technician_id) params.set('assignedToId', ticketFilters.technician_id);
      if (ticketFilters.date_from) params.set('dateFrom', ticketFilters.date_from);
      if (ticketFilters.date_to) params.set('dateTo', ticketFilters.date_to);
      const res = await apiClient.get(`/private/field-service/service-requests?${params}`);
      const rows = (Array.isArray(res.data) ? res.data : res.data?.data || []).map(requestToTicket);
      const filtered = ticketFilters.status ? rows.filter((ticket: ServiceTicket) => ticket.status === ticketFilters.status) : rows;
      const searched = ticketFilters.search
        ? filtered.filter((ticket: ServiceTicket) => `${ticket.title} ${ticket.ticket_number} ${ticket.customer_name}`.toLowerCase().includes(ticketFilters.search!.toLowerCase()))
        : filtered;
      const page = ticketFilters.page || 1;
      const limit = ticketFilters.limit || 20;
      return { data: searched.slice((page - 1) * limit, page * limit), total: searched.length, page, limit } as ServiceResponse;
    },
  });

  // Technicians
  const { data: techsData, isLoading: techsLoading } = useQuery({
    queryKey: ['field-service-technicians', techFilters],
    queryFn: async () => {
      const params = new URLSearchParams();
      Object.entries(techFilters).forEach(([k, v]) => v && params.append(k, String(v)));
      const res = await apiClient.get(`/private/field-service/technicians?${params}`);
      return res.data as TechnicianResponse;
    },
  });

  // Dispatch Board
  const { data: dispatchData, isLoading: dispatchLoading } = useQuery({
    queryKey: ['field-service-dispatch', dispatchDate],
    queryFn: async () => {
      const res = await apiClient.get(`/private/field-service/dispatch-board?date=${dispatchDate}`);
      return res.data as DispatchBoard;
    },
    enabled: !!dispatchDate,
  });

  const createMutation = useMutation({
    mutationFn: (data: Partial<ServiceTicket>) => apiClient.post('/private/field-service/service-requests', {
      title: data.title,
      description: data.description,
      type: data.category === 'emergency' ? 'repair' : data.category,
      customerId: data.customer_id,
      serviceAddress: typeof data.location === 'string' ? (() => { try { return JSON.parse(data.location); } catch { return { address: data.location }; } })() : data.location || {},
      productId: data.asset_id || undefined,
      priority: priorityToRequest(data.priority || 'medium'),
      metadata: { uiCategory: data.category, sla_hours: data.sla_hours, estimated_duration: data.estimated_duration, warranty_covered: data.warranty_covered, warranty_id: data.warranty_id },
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['field-service-tickets'] });
      setModalVisible(false);
      setEditingTicket(null);
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<ServiceTicket> }) => apiClient.patch(`/private/field-service/service-requests/${id}`, {
      title: data.title,
      description: data.description,
      type: data.category === 'emergency' ? 'repair' : data.category,
      customerId: data.customer_id,
      serviceAddress: typeof data.location === 'string' ? (() => { try { return JSON.parse(data.location); } catch { return { address: data.location }; } })() : data.location,
      productId: data.asset_id || undefined,
      priority: data.priority ? priorityToRequest(data.priority) : undefined,
      metadata: { uiCategory: data.category, sla_hours: data.sla_hours, estimated_duration: data.estimated_duration, warranty_covered: data.warranty_covered, warranty_id: data.warranty_id },
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['field-service-tickets'] });
      setModalVisible(false);
      setEditingTicket(null);
    },
  });

  const dispatchMutation = useMutation({
    mutationFn: ({ ticketId, techId }: { ticketId: string; techId: string }) => apiClient.post(`/private/field-service/service-requests/${ticketId}/triage`, { assignedToId: techId }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['field-service-tickets'] });
      queryClient.invalidateQueries({ queryKey: ['field-service-dispatch'] });
    },
  });

  const statusUpdateMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) => apiClient.patch(`/private/field-service/service-requests/${id}`, { status }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['field-service-tickets'] });
      queryClient.invalidateQueries({ queryKey: ['field-service-dispatch'] });
    },
  });

  const handleNew = () => {
    setEditingTicket(null);
    form.resetFields();
    setModalVisible(true);
  };

  const handleEdit = (ticket: ServiceTicket) => {
    setEditingTicket(ticket);
    form.setFieldsValue({ ...ticket, location: JSON.stringify(ticket.location || {}) });
    setModalVisible(true);
  };

  const handleView = (ticket: ServiceTicket) => {
    setSelectedTicket(ticket);
    setActiveTicketTab('details');
  };

  const handleTechView = (tech: Technician) => {
    setSelectedTech(tech);
  };

  const handleSubmit = (values: any) => {
    if (editingTicket) {
      updateMutation.mutate({ id: editingTicket.id, data: values });
    } else {
      createMutation.mutate(values);
    }
  };

  const handleDispatch = (ticketId: string, techId: string) => {
    dispatchMutation.mutate({ ticketId, techId });
  };

  const handleStatusUpdate = (ticketId: string, status: string) => {
    statusUpdateMutation.mutate({ id: ticketId, status });
  };

  const getTicketStats = () => {
    if (!ticketsData?.data) return { total: 0, open: 0, inProgress: 0, completed: 0, overdue: 0 };
    const now = new Date();
    return ticketsData.data.reduce((acc, t) => {
      acc.total++;
      if (['open', 'dispatched', 'en_route', 'on_site', 'in_progress'].includes(t.status)) acc.open++;
      if (['in_progress', 'on_site'].includes(t.status)) acc.inProgress++;
      if (['completed', 'resolved'].includes(t.status)) acc.completed++;
      if (new Date(t.sla_due_at) < now && !['completed', 'resolved', 'cancelled'].includes(t.status)) acc.overdue++;
      return acc;
    }, { total: 0, open: 0, inProgress: 0, completed: 0, overdue: 0 });
  };

  const getTechStats = () => {
    if (!techsData?.data) return { total: 0, available: 0, busy: 0, totalCapacity: 0, assignedTickets: 0 };
    return techsData.data.reduce((acc, t) => {
      acc.total++;
      if (t.status === 'available') acc.available++;
      if (t.status === 'busy') acc.busy++;
      acc.totalCapacity += t.max_capacity;
      acc.assignedTickets += t.assigned_tickets;
      return acc;
    }, { total: 0, available: 0, busy: 0, totalCapacity: 0, assignedTickets: 0 });
  };

  const ticketStats = getTicketStats();
  const techStats = getTechStats();

  const ticketColumns = [
    { title: 'Ticket #', dataIndex: 'ticket_number', key: 'ticket_number', width: 130 },
    { title: 'Title', dataIndex: 'title', key: 'title', width: 180 },
    { title: 'Category', dataIndex: 'category', key: 'category', width: 120, render: (c: string) => <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>{categoryIcons[c]} {c}</span> },
    { title: 'Priority', dataIndex: 'priority', key: 'priority', width: 100, render: (p: string) => <Tag color={priorityColors[p] || 'default'}>{p.toUpperCase()}</Tag> },
    { title: 'Status', dataIndex: 'status', key: 'status', width: 130, render: (s: string) => <Tag color={statusColors[s] || 'default'}>{s.replace('_', ' ')}</Tag> },
    { title: 'Customer', dataIndex: 'customer_name', key: 'customer_name', width: 140 },
    { title: 'Asset', dataIndex: 'asset_name', key: 'asset_name', width: 130, render: (n: string, r: ServiceTicket) => n ? `${n} (${r.asset_serial || 'N/A'})` : 'N/A' },
    { title: 'Technician', dataIndex: 'technician_name', key: 'technician_name', width: 120, render: (n: string) => n || <Tag color="default">Unassigned</Tag> },
    { title: 'SLA Due', dataIndex: 'sla_due_at', key: 'sla_due_at', width: 130, render: (d: string) => {
      const overdue = new Date(d) < new Date() && !['completed', 'resolved', 'cancelled'].includes('open');
      return <span style={{ color: overdue ? '#ff4d4f' : '#262626' }}>{format(new Date(d), 'MMM d HH:mm')}{overdue && <ExclamationCircleOutlined style={{ marginLeft: 4 }} />}</span>;
    }},
    { title: 'Location', dataIndex: 'location', key: 'location', width: 180, render: (l: any) => l?.address || 'N/A' },
    { title: 'Actions', key: 'actions', width: 200, fixed: 'right', render: (_: any, record: ServiceTicket) => (
      <Space direction={record.status === 'open' ? 'vertical' : 'horizontal'} size="small">
        <Button type="link" icon={<EyeOutlined />} onClick={() => handleView(record)}>View</Button>
        {record.status === 'open' && (
          <>
            <Button type="link" icon={<UserOutlined />} onClick={() => handleEdit(record)}>Assign</Button>
            <Button type="link" icon={<CarOutlined />} onClick={() => {
              const firstTech = techsData?.data?.[0]?.id;
              if (firstTech) dispatchMutation.mutate({ ticketId: record.id, techId: firstTech });
              else setActiveTab('dispatch');
            }}>Dispatch</Button>
          </>
        )}
        {['dispatched', 'en_route', 'on_site', 'in_progress'].includes(record.status) && (
          <>
            <Button type="link" icon={<CheckCircleOutlined />} onClick={() => handleStatusUpdate(record.id, 'completed')}>Complete</Button>
            <Button type="link" icon={<ClockCircleOutlined />} onClick={() => handleStatusUpdate(record.id, 'on_hold')}>Hold</Button>
          </>
        )}
      </Space>
    )},
  ];

  const techColumns = [
    { title: 'Employee ID', dataIndex: 'employee_id', key: 'employee_id', width: 120 },
    { title: 'Name', dataIndex: 'name', key: 'name', width: 150 },
    { title: 'Status', dataIndex: 'status', key: 'status', width: 110, render: (s: string) => <Tag color={techStatusColors[s] || 'default'}>{s}</Tag> },
    { title: 'Skills', dataIndex: 'skills', key: 'skills', width: 200, render: (skills: string[]) => <Space direction="vertical" size="small">{skills.map(s => <Tag key={s} color="blue">{s}</Tag>)}</Space> },
    { title: 'Certifications', dataIndex: 'certifications', key: 'certifications', width: 150, render: (c: string[]) => c.join(', ') || '-' },
    { title: 'Capacity', dataIndex: 'capacity', key: 'capacity', width: 120, render: (_: any, record: Technician) => `${record.assigned_tickets}/${record.max_capacity}`, align: 'center' },
    { title: 'Utilization', dataIndex: 'utilization', key: 'utilization', width: 120, render: (_: any, record: Technician) => {
      const pct = record.max_capacity > 0 ? (record.assigned_tickets / record.max_capacity) * 100 : 0;
      return <span style={{ color: pct > 90 ? '#ff4d4f' : pct > 70 ? '#faad14' : '#52c41a' }}>{pct.toFixed(0)}%</span>;
    }, align: 'center' },
    { title: 'Rating', dataIndex: 'rating', key: 'rating', width: 80, render: (r: number) => <span>⭐ {r.toFixed(1)}</span>, align: 'center' },
    { title: 'Completed', dataIndex: 'completed_tickets', key: 'completed_tickets', width: 100, align: 'center' },
    { title: 'Avg Response', dataIndex: 'avg_response_time', key: 'avg_response_time', width: 120, render: (t: number) => `${t} min`, align: 'center' },
    { title: 'Actions', key: 'actions', width: 120, fixed: 'right', render: (_: any, record: Technician) => (
      <Space>
        <Button type="link" icon={<EyeOutlined />} onClick={() => handleTechView(record)}>View</Button>
        <Button type="link" icon={<CalendarOutlined />} onClick={() => setActiveTab('dispatch')}>Schedule</Button>
      </Space>
    )},
  ];

  return (
    <Content style={{ padding: 24, background: '#f0f2f5', minHeight: '100vh' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
        <div>
          <Title level={2}>Field Service Management</Title>
          <Text type="secondary">Dispatch, track, and manage field service operations</Text>
        </div>
        <Space>
          {activeTab === 'tickets' && <Button type="primary" icon={<PlusOutlined />} onClick={handleNew} size="large">New Ticket</Button>}
          {activeTab === 'technicians' && <Button type="primary" icon={<PlusOutlined />} onClick={() => { handleNew(); }} size="large">Add Technician</Button>}
          {activeTab === 'dispatch' && <Button icon={<ReloadOrderedOutlined />} onClick={() => queryClient.invalidateQueries({ queryKey: ['field-service-dispatch'] })}>Refresh</Button>}
        </Space>
      </div>

      {/* Tabs */}
      <Tabs activeKey={activeTab} onChange={setActiveTab} style={{ marginBottom: 16 }}>
        <TabPane tab={`Tickets (${ticketsData?.total || 0})`} key="tickets" icon={<ToolOutlined />} />
        <TabPane tab={`Technicians (${techsData?.total || 0})`} key="technicians" icon={<TeamOutlined />} />
        <TabPane tab={`Dispatch Board`} key="dispatch" icon={<DashboardOutlined />} />
        <TabPane tab="Analytics" key="analytics" icon={<TrendingUpOutlined />} />
      </Tabs>

      {/* Stats based on active tab */}
      {activeTab === 'tickets' && (
        <Row gutter={16} style={{ marginBottom: 24 }}>
          <Col span={5}><Card><Statistic title="Total Tickets" value={ticketsData?.total || 0} prefix={<ToolOutlined />} /></Card></Col>
          <Col span={5}><Card><Statistic title="Active" value={ticketStats.open} prefix={<ExclamationCircleOutlined style={{ color: '#faad14' }} />} /></Card></Col>
          <Col span={5}><Card><Statistic title="In Progress" value={ticketStats.inProgress} prefix={<ToolOutlined />} /></Card></Col>
          <Col span={5}><Card><Statistic title="Completed" value={ticketStats.completed} prefix={<CheckCircleOutlined />} /></Card></Col>
          <Col span={5}><Card><Statistic title="Overdue SLA" value={ticketStats.overdue} prefix={<AlertOutlined style={{ color: '#ff4d4f' }} />} /></Card></Col>
        </Row>
      )}

      {activeTab === 'technicians' && (
        <Row gutter={16} style={{ marginBottom: 24 }}>
          <Col span={6}><Card><Statistic title="Total Techs" value={techsData?.total || 0} prefix={<TeamOutlined />} /></Card></Col>
          <Col span={6}><Card><Statistic title="Available" value={techStats.available} prefix={<CheckCircleOutlined style={{ color: '#52c41a' }} />} /></Card></Col>
          <Col span={6}><Card><Statistic title="Busy" value={techStats.busy} prefix={<ExclamationCircleOutlined style={{ color: '#faad14' }} />} /></Card></Col>
          <Col span={6}><Card><Statistic title="Total Capacity" value={techStats.totalCapacity} /></Card></Col>
          <Col span={6}><Card><Statistic title="Assigned" value={techStats.assignedTickets} /></Card></Col>
        </Row>
      )}

      {activeTab === 'dispatch' && (
        <Row gutter={16} style={{ marginBottom: 24 }}>
          <Col span={6}>
            <DatePicker
              value={dispatchDate ? new Date(dispatchDate) : undefined}
              onChange={setDispatchDate}
              format="YYYY-MM-DD"
              style={{ width: '100%' }}
              placeholder="Select Date"
            />
          </Col>
          <Col span={6}><Card><Statistic title="Technicians on Duty" value={dispatchData?.technicians?.length || 0} prefix={<TeamOutlined />} /></Card></Col>
          <Col span={6}><Card><Statistic title="Total Assignments" value={dispatchData?.technicians?.reduce((sum, t) => sum + t.assigned_tickets.length, 0) || 0} /></Card></Col>
          <Col span={6}><Card><Statistic title="Avg Utilization" value={`${((dispatchData?.technicians?.reduce((sum, t) => sum + t.utilization, 0) ?? 0) / (dispatchData?.technicians?.length || 1)) || 0}%`} /></Card></Col>
        </Row>
      )}

      {/* Filters */}
      {activeTab === 'tickets' && (
        <Card style={{ marginBottom: 16 }}>
          <Form layout="inline" onValuesChange={setTicketFilters} initialValues={ticketFilters}>
            <Form.Item name="search" label="Search">
              <Input placeholder="Ticket #, Title, Customer" style={{ width: 250 }} allowClear prefix={<SearchOutlined />} />
            </Form.Item>
            <Form.Item name="status" label="Status">
              <Select placeholder="All Status" style={{ width: 150 }} allowClear>
                <Option value="open">Open</Option>
                <Option value="dispatched">Dispatched</Option>
                <Option value="en_route">En Route</Option>
                <Option value="on_site">On Site</Option>
                <Option value="in_progress">In Progress</Option>
                <Option value="completed">Completed</Option>
                <Option value="resolved">Resolved</Option>
                <Option value="cancelled">Cancelled</Option>
                <Option value="on_hold">On Hold</Option>
              </Select>
            </Form.Item>
            <Form.Item name="category" label="Category">
              <Select placeholder="All Categories" style={{ width: 150 }} allowClear>
                <Option value="installation">Installation</Option>
                <Option value="maintenance">Maintenance</Option>
                <Option value="repair">Repair</Option>
                <Option value="calibration">Calibration</Option>
                <Option value="inspection">Inspection</Option>
                <Option value="emergency">Emergency</Option>
                <Option value="warranty">Warranty</Option>
              </Select>
            </Form.Item>
            <Form.Item name="priority" label="Priority">
              <Select placeholder="All Priorities" style={{ width: 140 }} allowClear>
                <Option value="low">Low</Option>
                <Option value="medium">Medium</Option>
                <Option value="high">High</Option>
                <Option value="critical">Critical</Option>
                <Option value="emergency">Emergency</Option>
              </Select>
            </Form.Item>
          </Form>
        </Card>
      )}

      {activeTab === 'technicians' && (
        <Card style={{ marginBottom: 16 }}>
          <Form layout="inline" onValuesChange={setTechFilters} initialValues={techFilters}>
            <Form.Item name="search" label="Search">
              <Input placeholder="Name, Employee ID" style={{ width: 250 }} allowClear prefix={<SearchOutlined />} />
            </Form.Item>
            <Form.Item name="status" label="Status">
              <Select placeholder="All Status" style={{ width: 150 }} allowClear>
                <Option value="available">Available</Option>
                <Option value="busy">Busy</Option>
                <Option value="on_leave">On Leave</Option>
                <Option value="offline">Offline</Option>
              </Select>
            </Form.Item>
          </Form>
        </Card>
      )}

      {/* Tickets Table */}
      {activeTab === 'tickets' && (
        <Card>
          {ticketsLoading ? <Spin size="large" style={{ padding: 48 }} /> : (
            <Table
              columns={ticketColumns}
              dataSource={ticketsData?.data || []}
              pagination={{
                current: ticketFilters.page || 1,
                pageSize: ticketFilters.limit || 20,
                total: ticketsData?.total || 0,
                showSizeChanger: true,
                showTotal: (total) => `Total ${total} tickets`,
                onChange: (page) => setTicketFilters(prev => ({ ...prev, page })),
                onShowSizeChange: (_, size) => setTicketFilters(prev => ({ ...prev, limit: size, page: 1 })),
              }}
              rowKey="id"
              bordered
              size="middle"
              expandedRowRender={(record) => (
                <div style={{ padding: 16, background: '#fafafa' }}>
                  <Row gutter={16}>
                    <Col span={8}><strong>Description:</strong> {record.description}</Col>
                    <Col span={8}><strong>Customer:</strong> {record.customer_name} ({record.customer_phone})</Col>
                    <Col span={8}><strong>Address:</strong> {record.location?.address}</Col>
                  </Row>
                  {record.technician_notes && <Paragraph style={{ marginTop: 8 }}><strong>Tech Notes:</strong> {record.technician_notes}</Paragraph>}
                  {record.resolution_summary && <Paragraph style={{ marginTop: 8 }}><strong>Resolution:</strong> {record.resolution_summary}</Paragraph>}
                </div>
              )}
            />
          )}
        </Card>
      )}

      {/* Technicians Table */}
      {activeTab === 'technicians' && (
        <Card>
          {techsLoading ? <Spin size="large" style={{ padding: 48 }} /> : (
            <Table
              columns={techColumns}
              dataSource={techsData?.data || []}
              pagination={{
                current: techFilters.page || 1,
                pageSize: techFilters.limit || 20,
                total: techsData?.total || 0,
                showSizeChanger: true,
                showTotal: (total) => `Total ${total} technicians`,
                onChange: (page) => setTechFilters(prev => ({ ...prev, page })),
                onShowSizeChange: (_, size) => setTechFilters(prev => ({ ...prev, limit: size, page: 1 })),
              }}
              rowKey="id"
              bordered
              size="middle"
            />
          )}
        </Card>
      )}

      {/* Dispatch Board */}
      {activeTab === 'dispatch' && (
        <Card>
          {dispatchLoading ? <Spin size="large" style={{ padding: 48 }} /> : dispatchData?.technicians?.length === 0 ? (
            <Empty description="No technicians scheduled for this date" image={Empty.PRESENTED_IMAGE_SIMPLE} />
          ) : (
            <div style={{ display: 'flex', gap: 16, overflowX: 'auto', padding: 16 }}>
              {dispatchData?.technicians?.map((tech, idx) => (
                <div key={tech.technician_id} style={{ width: 350, minWidth: 350, background: '#fff', borderRadius: 8, boxShadow: '0 1px 4px rgba(0,0,0,0.1)', display: 'flex', flexDirection: 'column' }}>
                  <div style={{ padding: 16, borderBottom: '1px solid #f0f0f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                      <strong>{tech.technician_name}</strong>
                      <Badge color={tech.utilization > 90 ? 'red' : tech.utilization > 70 ? 'orange' : 'green'} style={{ marginLeft: 8 }}>{tech.utilization}%</Badge>
                    </div>
                    <span style={{ fontSize: 12, color: '#999' }}>{tech.shifts[0]?.start_time} - {tech.shifts[tech.shifts.length - 1]?.end_time}</span>
                  </div>
                  <div style={{ flex: 1, overflow: 'auto', padding: 16 }}>
                    {tech.assigned_tickets.length === 0 ? (
                      <div style={{ textAlign: 'center', color: '#999', padding: 24 }}>
                        <UserOutlined style={{ fontSize: 24, marginBottom: 8 }} />
                        <div>No tickets assigned</div>
                        <Button type="link" size="small" style={{ marginTop: 8 }} onClick={() => setActiveTab('tickets')}>Assign Ticket</Button>
                      </div>
                    ) : (
                      tech.assigned_tickets.map((ticket, tIdx) => (
                        <div key={ticket.ticket_id} style={{ border: '1px solid #f0f0f0', borderRadius: 6, marginBottom: 12, background: '#fafafa' }}>
                          <div style={{ padding: 12, display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid #f0f0f0' }}>
                            <strong>{ticket.ticket_number}</strong>
                            <Tag color={priorityColors[ticket.priority as keyof typeof priorityColors] || 'default'}>{ticket.priority}</Tag>
                          </div>
                          <div style={{ padding: '0 12 12' }}>
                            <div style={{ marginBottom: 4 }}><strong>{ticket.title}</strong></div>
                            <div style={{ fontSize: 12, color: '#999', marginBottom: 4 }}><MapPinOutlined /> {ticket.address}</div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: '#666' }}>
                              <span>{ticket.start_time} - {ticket.end_time}</span>
                              <Tag color={statusColors[ticket.status as keyof typeof statusColors] || 'default'} size="small">{ticket.status}</Tag>
                            </div>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                  <div style={{ padding: 16, borderTop: '1px solid #f0f0f0', display: 'flex', gap: 8 }}>
                    <Button type="primary" size="small" style={{ flex: 1 }} onClick={() => setActiveTab('tickets')}>Assign Ticket</Button>
                    <Button size="small" onClick={() => handleTechView(techsData?.data?.find(t => t.employee_id === tech.technician_id)!)}>
                      <EyeOutlined /> View
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {/* Analytics Tab */}
      {activeTab === 'analytics' && (
        <Card>
          <div style={{ padding: 24 }}>
            <Title level={4} style={{ marginBottom: 16 }}>Field Service Analytics</Title>
            <Row gutter={16}>
              <Col span={6}><Card><Statistic title="First Time Fix Rate" value="87%" prefix={<CheckCircleOutlined style={{ color: '#52c41a' }} />} /></Card></Col>
              <Col span={6}><Card><Statistic title="Avg Response Time" value="42 min" prefix={<ClockCircleOutlined />} /></Card></Col>
              <Col span={6}><Card><Statistic title="Customer Satisfaction" value="4.7/5" prefix={<StarOutlined />} /></Card></Col>
              <Col span={6}><Card><Statistic title="Technician Utilization" value="78%" /></Card></Col>
            </Row>
            <Divider style={{ margin: '24 0' }} />
            <Title level={5} style={{ marginBottom: 16 }}>Ticket Trends (Last 30 Days)</Title>
            <div style={{ height: 300, background: '#fafafa', borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#999' }}>
              Chart placeholder - integrate with Recharts/Chart.js
            </div>
          </div>
        </Card>
      )}

      {/* Ticket View Modal */}
      {selectedTicket && (
        <Modal
          title={`${selectedTicket.ticket_number} - ${selectedTicket.title}`}
          open={!!selectedTicket}
          onCancel={() => setSelectedTicket(null)}
          width={1000}
          footer={null}
        >
          <Tabs activeKey={activeTicketTab} onChange={setActiveTicketTab}>
            <TabPane tab="Details" key="details">
              <Form layout="vertical" style={{ padding: 24 }} colon={false}>
                <Row gutter={16}>
                  <Col span={12}><Form.Item label="Ticket #"><Text strong>{selectedTicket.ticket_number}</Text></Form.Item></Col>
                  <Col span={12}><Form.Item label="Category"><Tag color="blue">{selectedTicket.category}</Tag></Form.Item></Col>
                  <Col span={12}><Form.Item label="Priority"><Tag color={priorityColors[selectedTicket.priority] || 'default'}>{selectedTicket.priority.toUpperCase()}</Tag></Form.Item></Col>
                  <Col span={12}><Form.Item label="Status"><Tag color={statusColors[selectedTicket.status] || 'default'}>{selectedTicket.status.replace('_', ' ')}</Tag></Form.Item></Col>
                  <Col span={12}><Form.Item label="Customer"><Text>{selectedTicket.customer_name}</Text></Form.Item></Col>
                  <Col span={12}><Form.Item label="Contact"><Text>{selectedTicket.customer_phone} / {selectedTicket.customer_email}</Text></Form.Item></Col>
                  <Col span={12}><Form.Item label="Asset"><Text>{selectedTicket.asset_name} ({selectedTicket.asset_serial})</Text></Form.Item></Col>
                  <Col span={12}><Form.Item label="Technician"><Text>{selectedTicket.technician_name || 'Unassigned'}</Text></Form.Item></Col>
                  <Col span={12}><Form.Item label="SLA Due"><Text style={{ color: new Date(selectedTicket.sla_due_at) < new Date() && !['completed', 'resolved'].includes(selectedTicket.status) ? '#ff4d4f' : '#262626' }}>{format(new Date(selectedTicket.sla_due_at), 'dd MMM yyyy HH:mm')}</Text></Form.Item></Col>
                  <Col span={12}><Form.Item label="Address"><Text>{selectedTicket.location?.address}</Text></Form.Item></Col>
                  <Col span={12}><Form.Item label="Warranty"><Text>{selectedTicket.warranty_covered ? 'Covered' : 'Not Covered'}</Text></Form.Item></Col>
                  <Col span={12}><Form.Item label="Cost"><Text>₹{selectedTicket.total_cost.toLocaleString()}</Text></Form.Item></Col>
                  <Col span={24}><Form.Item label="Description"><Paragraph>{selectedTicket.description}</Paragraph></Form.Item></Col>
                  <Col span={24}><Form.Item label="Resolution"><Paragraph>{selectedTicket.resolution_summary || 'Not yet resolved'}</Paragraph></Form.Item></Col>
                  <Col span={24}><Form.Item label="Tech Notes"><Paragraph>{selectedTicket.technician_notes || 'None'}</Paragraph></Form.Item></Col>
                </Row>
              </Form>
            </TabPane>
            <TabPane tab="Timeline" key="timeline">
              <div style={{ padding: 24 }}>
                <Timeline>
                  {[
                    { type: 'created', label: 'Ticket Created', time: selectedTicket.created_at },
                    selectedTicket.dispatched_at && { type: 'dispatched', label: 'Dispatched', time: selectedTicket.dispatched_at },
                    selectedTicket.arrived_at && { type: 'arrived', label: 'Arrived On Site', time: selectedTicket.arrived_at },
                    selectedTicket.started_at && { type: 'started', label: 'Work Started', time: selectedTicket.started_at },
                    selectedTicket.completed_at && { type: 'completed', label: 'Completed', time: selectedTicket.completed_at },
                  ].filter(Boolean).map((event: any, idx) => (
                    <Timeline.Item key={event.type} color={idx === 0 ? 'blue' : event.type === 'completed' ? 'green' : 'gray'}>
                      <strong>{event.label}</strong>
                      <small>{format(new Date(event.time), 'dd MMM yyyy HH:mm')}</small>
                    </Timeline.Item>
                  ))}
                </Timeline>
              </div>
            </TabPane>
            <TabPane tab="Parts & Costs" key="costs">
              <div style={{ padding: 24 }}>
                <Card title="Parts Used" style={{ marginBottom: 16 }}>
                  <Table
                    dataSource={selectedTicket.parts_used}
                    columns={[
                      { title: 'Part', dataIndex: 'name', key: 'name' },
                      { title: 'Qty', dataIndex: 'quantity', key: 'quantity', align: 'center' },
                      { title: 'Unit Cost', dataIndex: 'cost', key: 'cost', align: 'right', render: (v: number) => `₹${v.toLocaleString()}` },
                      { title: 'Total', dataIndex: 'total', key: 'total', align: 'right', render: (_, r: any) => `₹${(r.quantity * r.cost).toLocaleString()}` },
                    ]}
                    size="small"
                    pagination={false}
                  />
                </Card>
                <Row gutter={16}>
                  <Col span={6}><Statistic title="Labor Cost" value={`₹${selectedTicket.labor_cost.toLocaleString()}`} prefix={<ToolOutlined />} /></Col>
                  <Col span={6}><Statistic title="Parts Cost" value={`₹${selectedTicket.parts_cost.toLocaleString()}`} prefix={<ToolOutlined />} /></Col>
                  <Col span={6}><Statistic title="Total Cost" value={`₹${selectedTicket.total_cost.toLocaleString()}`} prefix={<DollarCircleOutlined />} /></Col>
                  <Col span={6}><Statistic title="Warranty" value={selectedTicket.warranty_covered ? 'COVERED' : 'CUSTOMER PAY'} /></Col>
                </Row>
              </div>
            </TabPane>
          </Tabs>
        </Modal>
      )}

      {/* Create/Edit Ticket Modal */}
      <Modal
        title={editingTicket ? 'Edit Service Ticket' : 'Create Service Ticket'}
        open={modalVisible}
        onCancel={() => { setModalVisible(false); setEditingTicket(null); }}
        width={900}
        footer={[
          <Button key="back" onClick={() => { setModalVisible(false); setEditingTicket(null); }}>Cancel</Button>,
          <Button key="submit" type="primary" loading={createMutation.isPending || updateMutation.isPending} onClick={() => form.validateFields().then(handleSubmit).catch(() => {})}>
            {editingTicket ? 'Update' : 'Create'}
          </Button>,
        ]}
      >
        <Form form={form} layout="vertical" initialValues={editingTicket || { category: 'maintenance', priority: 'medium', status: 'open', sla_hours: 24, estimated_duration: 60, warranty_covered: false }}>
          <Row gutter={16}>
            <Col span={12}><Form.Item name="ticket_number" label="Ticket Number"><Input placeholder="AUTO" disabled /></Form.Item></Col>
            <Col span={12}><Form.Item name="title" label="Title" rules={[{ required: true }]}><Input placeholder="Brief title" /></Form.Item></Col>
            <Col span={12}><Form.Item name="category" label="Category" rules={[{ required: true }]}><Select placeholder="Select Category"><Option value="installation">Installation</Option><Option value="maintenance">Maintenance</Option><Option value="repair">Repair</Option><Option value="calibration">Calibration</Option><Option value="inspection">Inspection</Option><Option value="emergency">Emergency</Option><Option value="warranty">Warranty</Option></Select></Form.Item></Col>
            <Col span={12}><Form.Item name="priority" label="Priority" rules={[{ required: true }]}><Select placeholder="Select Priority"><Option value="low">Low</Option><Option value="medium">Medium</Option><Option value="high">High</Option><Option value="critical">Critical</Option><Option value="emergency">Emergency</Option></Select></Form.Item></Col>
            <Col span={12}><Form.Item name="status" label="Status"><Select placeholder="Select Status"><Option value="open">Open</Option><Option value="dispatched">Dispatched</Option></Select></Form.Item></Col>
            <Col span={12}><Form.Item name="customer_id" label="Customer ID" rules={[{ required: true }]}><Input placeholder="Customer ID" /></Form.Item></Col>
            <Col span={12}><Form.Item name="asset_id" label="Asset ID"><Input placeholder="Asset ID (optional)" /></Form.Item></Col>
            <Col span={12}><Form.Item name="sla_hours" label="SLA (Hours)" rules={[{ required: true }]}><InputNumber min={1} placeholder="24" /></Form.Item></Col>
            <Col span={12}><Form.Item name="estimated_duration" label="Estimated Duration (min)"><InputNumber min={15} placeholder="60" /></Form.Item></Col>
            <Col span={12}><Form.Item name="warranty_covered" label="Warranty Covered" valuePropName="checked"><Switch /></Form.Item></Col>
            <Col span={12}><Form.Item name="warranty_id" label="Warranty ID"><Input placeholder="Warranty ID (if applicable)" /></Form.Item></Col>
            <Col span={24}><Form.Item name="description" label="Description" rules={[{ required: true }]}><TextArea rows={3} placeholder="Detailed description..." /></Form.Item></Col>
            <Col span={24}><Form.Item name="location" label="Location (JSON)"><TextArea rows={3} placeholder='{"address": "123 Main St", "lat": 12.9716, "lng": 77.5946}' /></Form.Item></Col>
          </Row>
        </Form>
      </Modal>
    </Content>
  );
}
