'use client';

import { useState, useEffect } from 'react';
import { api } from '@/lib/api';
import {
  Card,
  CardHeader,
  CardTitle,
  CardContent,
  Button,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Tabs,
  TabsList,
  TabsTrigger,
  TabsContent,
  Table,
  TableHeader,
  TableRow,
  TableHead,
  TableBody,
  TableCell,
  Badge,
  Dialog,
  DialogTrigger,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  Label,
  Textarea,
  Progress,
  Alert,
  AlertTitle,
  AlertDescription,
} from '@/components/ui';
import {
  Plus,
  Search,
  Filter,
  Settings,
  Users,
  Building2,
  Shield,
  Globe,
  Key,
  BarChart2,
  TrendingUp,
  TrendingDown,
  AlertTriangle,
  CheckCircle,
  XCircle,
  Clock,
  RefreshCw,
  Loader2,
  Activity,
  DollarSign,
  HardDrive,
  Zap,
  Link2,
  Mail,
  Bell,
  Lock,
  Unlock,
  Wrench,
  Truck,
  MapPin,
  Calendar,
  ClipboardList,
  CheckSquare,
  UserCheck,
  Route,
  Gauge,
  Eye,
  Edit,
  Play,
  Download,
} from 'lucide-react';
import { format } from 'date-fns';

interface WorkOrder {
  id: string;
  work_order_number: string;
  title: string;
  description: string | null;
  type: string;
  priority: string;
  status: string;
  customer_name: string | null;
  site_name: string | null;
  assigned_technician_id: string | null;
  scheduled_start: string | null;
  scheduled_end: string | null;
  actual_start: string | null;
  actual_end: string | null;
  estimated_duration_hours: number | null;
  created_at: string;
  updated_at: string;
}

interface Technician {
  id: string;
  employee_id: string;
  user: { name: string; email: string } | null;
  title: string | null;
  department: string | null;
  team: string | null;
  status: string;
  skills: Array<{ skill_name: string; level: string; category: string }>;
  performance_metrics: {
    jobs_completed: number;
    avg_completion_time_minutes: number;
    first_time_fix_rate: number;
    customer_satisfaction_score: number;
    on_time_arrival_rate: number;
    utilization_rate: number;
  };
  availability: { status: string; current_location?: { latitude: number; longitude: number } };
  certifications: Array<{ name: string; expiry_date: string }>;
  created_at: string;
}

interface Dispatch {
  id: string;
  work_order_id: string;
  work_order: { work_order_number: string; title: string } | null;
  technician_id: string;
  technician: { user: { name: string } } | null;
  status: string;
  priority: string;
  scheduled_at: string | null;
  acknowledged_at: string | null;
  on_site_at: string | null;
  started_at: string | null;
  completed_at: string | null;
  created_at: string;
}

interface Schedule {
  id: string;
  technician_id: string;
  technician: { user: { name: string } } | null;
  date: string;
  type: string;
  status: string;
  shifts: Array<{
    id: string;
    start_time: string;
    end_time: string;
    work_order_id: string | null;
    status: string;
  }>;
  total_scheduled_hours: number;
}

interface Contract {
  id: string;
  contract_number: string;
  name: string;
  type: string;
  status: string;
  customer_name: string | null;
  start_date: string;
  end_date: string;
  contract_value: number;
  currency: string;
  billing_frequency: string;
}

interface SLA {
  id: string;
  name: string;
  tier: string;
  status: string;
  metrics: Array<{
    name: string;
    target_value: number;
    unit: string;
  }>;
}

interface DashboardData {
  work_orders: {
    total: number;
    by_status: Record<string, number>;
    by_priority: Record<string, number>;
    overdue: number;
    scheduled_today: number;
    in_progress: number;
  };
  technicians: {
    total: number;
    available: number;
    busy: number;
    on_leave: number;
    utilization: number;
  };
  dispatches: {
    total_today: number;
    pending: number;
    in_progress: number;
    completed: number;
    avg_response_time_minutes: number;
  };
  contracts: {
    active: number;
    expiring_soon: number;
    renewal_needed: number;
  };
  sla_compliance: {
    overall: number;
    by_metric: Record<string, number>;
  };
}

function FieldServicePage() {
  const [activeTab, setActiveTab] = useState('dashboard');
  const [workOrders, setWorkOrders] = useState<WorkOrder[]>([]);
  const [technicians, setTechnicians] = useState<Technician[]>([]);
  const [dispatches, setDispatches] = useState<Dispatch[]>([]);
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [contracts, setContracts] = useState<Contract[]>([]);
  const [slas, setSlas] = useState<SLA[]>([]);
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(false);
  const [selectedWorkOrder, setSelectedWorkOrder] = useState<string>('');
  const [selectedTechnician, setSelectedTechnician] = useState<string>('');
  const fetchWorkOrders = async () => {
    try {
      const response = await api.get('/private/field-service/work-orders', {
        params: { search: searchQuery, status: statusFilter !== 'all' ? statusFilter : undefined, priority: priorityFilter !== 'all' ? priorityFilter : undefined, type: typeFilter !== 'all' ? typeFilter : undefined },
      });
      setWorkOrders(response.data.items);
    } catch (error) {
      console.error('Failed to fetch work orders:', error);
    }
  };

  const fetchTechnicians = async () => {
    try {
      const response = await api.get('/private/field-service/technicians');
      setTechnicians(response.data.items);
    } catch (error) {
      console.error('Failed to fetch technicians:', error);
    }
  };

  const fetchDispatches = async () => {
    try {
      const response = await api.get('/private/field-service/dispatches', {
        params: { status: statusFilter !== 'all' ? statusFilter : undefined },
      });
      setDispatches(response.data.items);
    } catch (error) {
      console.error('Failed to fetch dispatches:', error);
    }
  };

  const fetchSchedules = async () => {
    try {
      const response = await api.get('/private/field-service/schedules');
      setSchedules(response.data.items);
    } catch (error) {
      console.error('Failed to fetch schedules:', error);
    }
  };

  const fetchContracts = async () => {
    try {
      const response = await api.get('/private/field-service/contracts');
      setContracts(response.data);
    } catch (error) {
      console.error('Failed to fetch contracts:', error);
    }
  };

  const fetchSLAs = async () => {
    try {
      const response = await api.get('/private/field-service/slas');
      setSlas(response.data);
    } catch (error) {
      console.error('Failed to fetch SLAs:', error);
    }
  };

  const fetchDashboard = async () => {
    try {
      const response = await api.get('/private/field-service/dashboard');
      setDashboard(response.data);
    } catch (error) {
      console.error('Failed to fetch dashboard:', error);
    }
  };

  const getStatusBadge = (status: string) => {
    const variants: Record<string, 'default' | 'secondary' | 'destructive' | 'outline' | 'success'> = {
      draft: 'outline',
      submitted: 'default',
      scheduled: 'default',
      dispatched: 'default',
      in_progress: 'default',
      on_hold: 'secondary',
      completed: 'success',
      cancelled: 'destructive',
      closed: 'secondary',
      active: 'success',
      inactive: 'secondary',
      suspended: 'destructive',
      pending: 'default',
      acknowledged: 'default',
      en_route: 'default',
      on_site: 'default',
    };
    return <Badge variant={variants[status] || 'default'}>{status.replace('_', ' ')}</Badge>;
  };

  const getPriorityBadge = (priority: string) => {
    const variants: Record<string, 'default' | 'secondary' | 'destructive' | 'outline' | 'success'> = {
      low: 'outline',
      medium: 'default',
      high: 'destructive',
      urgent: 'destructive',
      emergency: 'destructive',
    };
    return <Badge variant={variants[priority] || 'default'}>{priority}</Badge>;
  };

  const getTypeBadge = (type: string) => {
    return <Badge variant="outline">{type.replace('_', ' ')}</Badge>;
  };

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const [dialogType, setDialogType] = useState<'workorder' | 'technician' | 'dispatch' | 'schedule' | 'contract' | 'sla'>('workorder');

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Field Service</h1>
          <p className="text-muted-foreground">Manage work orders, technicians, dispatches, and schedules</p>
        </div>
        <div className="flex items-center space-x-2">
          <Button onClick={() => { setDialogType('workorder'); setShowCreateDialog(true); }}>
            <Plus className="mr-2 h-4 w-4" /> Work Order
          </Button>
          <Button onClick={() => { setDialogType('technician'); setShowCreateDialog(true); }}>
            <Plus className="mr-2 h-4 w-4" /> Technician
          </Button>
          <Button onClick={() => { setDialogType('dispatch'); setShowCreateDialog(true); }}>
            <Plus className="mr-2 h-4 w-4" /> Dispatch
          </Button>
        </div>
      </div>

      <div className="space-y-4">
        <div className="flex items-center space-x-4">
          <Input placeholder="Search..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)} className="w-64" />
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Status</SelectItem>
              <SelectItem value="draft">Draft</SelectItem>
              <SelectItem value="submitted">Submitted</SelectItem>
              <SelectItem value="scheduled">Scheduled</SelectItem>
              <SelectItem value="dispatched">Dispatched</SelectItem>
              <SelectItem value="in_progress">In Progress</SelectItem>
              <SelectItem value="on_hold">On Hold</SelectItem>
              <SelectItem value="completed">Completed</SelectItem>
              <SelectItem value="cancelled">Cancelled</SelectItem>
            </SelectContent>
          </Select>
          <Select value={priorityFilter} onValueChange={setPriorityFilter}>
            <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Priority</SelectItem>
              <SelectItem value="low">Low</SelectItem>
              <SelectItem value="medium">Medium</SelectItem>
              <SelectItem value="high">High</SelectItem>
              <SelectItem value="urgent">Urgent</SelectItem>
              <SelectItem value="emergency">Emergency</SelectItem>
            </SelectContent>
          </Select>
          <Select value={typeFilter} onValueChange={setTypeFilter}>
            <SelectTrigger className="w-48"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Types</SelectItem>
              <SelectItem value="installation">Installation</SelectItem>
              <SelectItem value="maintenance">Maintenance</SelectItem>
              <SelectItem value="repair">Repair</SelectItem>
              <SelectItem value="inspection">Inspection</SelectItem>
              <SelectItem value="upgrade">Upgrade</SelectItem>
              <SelectItem value="removal">Removal</SelectItem>
              <SelectItem value="emergency">Emergency</SelectItem>
              <SelectItem value="preventive">Preventive</SelectItem>
            </SelectContent>
          </Select>
          <Button variant="outline" onClick={() => { fetchWorkOrders(); fetchTechnicians(); fetchDispatches(); fetchSchedules(); fetchContracts(); fetchSLAs(); fetchDashboard(); }}><RefreshCw className="h-4 w-4" /></Button>
        </div>

        <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
          <TabsList>
            <TabsTrigger value="dashboard">Dashboard</TabsTrigger>
            <TabsTrigger value="workorders">Work Orders</TabsTrigger>
            <TabsTrigger value="technicians">Technicians</TabsTrigger>
            <TabsTrigger value="dispatches">Dispatches</TabsTrigger>
            <TabsTrigger value="schedules">Schedules</TabsTrigger>
            <TabsTrigger value="contracts">Contracts</TabsTrigger>
            <TabsTrigger value="slas">SLAs</TabsTrigger>
            <TabsTrigger value="analytics">Analytics</TabsTrigger>
          </TabsList>

          <TabsContent value="dashboard">
            {dashboard ? (
              <div className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                  <Card>
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                      <CardTitle className="text-sm font-medium">Total Work Orders</CardTitle>
                      <ClipboardList className="h-4 w-4 text-muted-foreground" />
                    </CardHeader>
                    <CardContent>
                      <div className="text-2xl font-bold">{dashboard.work_orders.total}</div>
                      <p className="text-xs text-muted-foreground">
                        Scheduled Today: {dashboard.work_orders.scheduled_today} | In Progress: {dashboard.work_orders.in_progress}
                      </p>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                      <CardTitle className="text-sm font-medium">Overdue</CardTitle>
                      <AlertTriangle className="h-4 w-4 text-destructive" />
                    </CardHeader>
                    <CardContent>
                      <div className="text-2xl font-bold text-destructive">{dashboard.work_orders.overdue}</div>
                      <p className="text-xs text-muted-foreground">Requires attention</p>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                      <CardTitle className="text-sm font-medium">Technicians</CardTitle>
                      <Users className="h-4 w-4 text-muted-foreground" />
                    </CardHeader>
                    <CardContent>
                      <div className="text-2xl font-bold">{dashboard.technicians.total}</div>
                      <p className="text-xs text-muted-foreground">Available: {dashboard.technicians.available} | Busy: {dashboard.technicians.busy}</p>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                      <CardTitle className="text-sm font-medium">Dispatches Today</CardTitle>
                      <Truck className="h-4 w-4 text-muted-foreground" />
                    </CardHeader>
                    <CardContent>
                      <div className="text-2xl font-bold">{dashboard.dispatches.total_today}</div>
                      <p className="text-xs text-muted-foreground">Avg Response: {dashboard.dispatches.avg_response_time_minutes} min</p>
                    </CardContent>
                  </Card>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  <Card>
                    <CardHeader>
                      <CardTitle>Work Order Status</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="space-y-3">
                        {Object.entries(dashboard.work_orders.by_status).map(([status, count]) => (
                          <div key={status} className="flex items-center justify-between p-3 bg-muted/50 rounded">
                            <div className="flex items-center space-x-2">
                              <Badge variant={status === 'completed' ? 'success' : status === 'cancelled' ? 'destructive' : 'default'}>{status.replace('_', ' ')}</Badge>
                            </div>
                            <span className="text-lg font-bold">{count}</span>
                          </div>
                        ))}
                      </div>
                    </CardContent>
                  </Card>

                  <Card>
                    <CardHeader>
                      <CardTitle>Work Order Priority</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="space-y-3">
                        {Object.entries(dashboard.work_orders.by_priority).map(([priority, count]) => (
                          <div key={priority} className="flex items-center justify-between p-3 bg-muted/50 rounded">
                            <div className="flex items-center space-x-2">
                              <Badge variant={priority === 'emergency' || priority === 'urgent' ? 'destructive' : priority === 'high' ? 'default' : 'secondary'}>{priority}</Badge>
                            </div>
                            <span className="text-lg font-bold">{count}</span>
                          </div>
                        ))}
                      </div>
                    </CardContent>
                  </Card>

                  <Card>
                    <CardHeader>
                      <CardTitle>Technician Utilization</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="space-y-3">
                        <div>
                          <div className="flex justify-between text-sm">
                            <span>Overall Utilization</span>
                            <span>{dashboard.technicians.utilization.toFixed(1)}%</span>
                          </div>
                          <Progress value={dashboard.technicians.utilization} className="h-2" />
                        </div>
                        <div>
                          <div className="flex justify-between text-sm">
                            <span>Available</span>
                            <span>{dashboard.technicians.available}</span>
                          </div>
                          <Progress value={dashboard.technicians.total > 0 ? (dashboard.technicians.available / dashboard.technicians.total) * 100 : 0} className="h-2" />
                        </div>
                        <div>
                          <div className="flex justify-between text-sm">
                            <span>Busy</span>
                            <span>{dashboard.technicians.busy}</span>
                          </div>
                          <Progress value={dashboard.technicians.total > 0 ? (dashboard.technicians.busy / dashboard.technicians.total) * 100 : 0} className="h-2" />
                        </div>
                        <div>
                          <div className="flex justify-between text-sm">
                            <span>On Leave</span>
                            <span>{dashboard.technicians.on_leave}</span>
                          </div>
                          <Progress value={dashboard.technicians.total > 0 ? (dashboard.technicians.on_leave / dashboard.technicians.total) * 100 : 0} className="h-2" />
                        </div>
                      </div>
                    </CardContent>
                  </Card>

                  <Card>
                    <CardHeader>
                      <CardTitle>Dispatch Status Today</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="space-y-3">
                        <div className="flex items-center justify-between p-3 bg-muted/50 rounded">
                          <div className="flex items-center space-x-2">
                            <Badge variant="default">Pending</Badge>
                          </div>
                          <span className="text-lg font-bold">{dashboard.dispatches.pending}</span>
                        </div>
                        <div className="flex items-center justify-between p-3 bg-muted/50 rounded">
                          <div className="flex items-center space-x-2">
                            <Badge variant="default">In Progress</Badge>
                          </div>
                          <span className="text-lg font-bold">{dashboard.dispatches.in_progress}</span>
                        </div>
                        <div className="flex items-center justify-between p-3 bg-muted/50 rounded">
                          <div className="flex items-center space-x-2">
                            <Badge variant="success">Completed</Badge>
                          </div>
                          <span className="text-lg font-bold">{dashboard.dispatches.completed}</span>
                        </div>
                        <div className="flex items-center justify-between p-3 bg-muted/50 rounded">
                          <div className="flex items-center space-x-2">
                            <Badge variant="default">Avg Response</Badge>
                          </div>
                          <span className="text-lg font-bold">{dashboard.dispatches.avg_response_time_minutes} min</span>
                        </div>
                      </div>
                    </CardContent>
                  </Card>

                  <Card>
                    <CardHeader>
                      <CardTitle>SLA Compliance</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="space-y-3">
                        <div>
                          <div className="flex justify-between text-sm">
                            <span>Overall Compliance</span>
                            <span className="font-bold">{dashboard.sla_compliance.overall.toFixed(1)}%</span>
                          </div>
                          <Progress value={dashboard.sla_compliance.overall} className="h-2" />
                        </div>
                        {Object.entries(dashboard.sla_compliance.by_metric).map(([metric, value]) => (
                          <div key={metric}>
                            <div className="flex justify-between text-sm">
                              <span>{metric.replace('_', ' ')}</span>
                              <span>{value.toFixed(1)}%</span>
                            </div>
                            <Progress value={value} className="h-1" />
                          </div>
                        ))}
                      </div>
                    </CardContent>
                  </Card>
                </div>
              </div>
            ) : (
              <Card>
                <CardContent className="py-12 text-center">
                  <Gauge className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
                  <h3 className="text-lg font-medium">Loading dashboard...</h3>
                </CardContent>
              </Card>
            )}
          </TabsContent>

          <TabsContent value="workorders">
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle>Work Orders</CardTitle>
                  <Button onClick={() => { setDialogType('workorder'); setShowCreateDialog(true); }}>
                    <Plus className="mr-2 h-4 w-4" /> New Work Order
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                <div className="flex items-center space-x-4 mb-4">
                  <Input placeholder="Search work orders..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)} className="w-64" />
                  <Select value={statusFilter} onValueChange={setStatusFilter}>
                    <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Status</SelectItem>
                      <SelectItem value="draft">Draft</SelectItem>
                      <SelectItem value="submitted">Submitted</SelectItem>
                      <SelectItem value="scheduled">Scheduled</SelectItem>
                      <SelectItem value="dispatched">Dispatched</SelectItem>
                      <SelectItem value="in_progress">In Progress</SelectItem>
                      <SelectItem value="on_hold">On Hold</SelectItem>
                      <SelectItem value="completed">Completed</SelectItem>
                      <SelectItem value="cancelled">Cancelled</SelectItem>
                    </SelectContent>
                  </Select>
                  <Select value={priorityFilter} onValueChange={setPriorityFilter}>
                    <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Priority</SelectItem>
                      <SelectItem value="low">Low</SelectItem>
                      <SelectItem value="medium">Medium</SelectItem>
                      <SelectItem value="high">High</SelectItem>
                      <SelectItem value="urgent">Urgent</SelectItem>
                      <SelectItem value="emergency">Emergency</SelectItem>
                    </SelectContent>
                  </Select>
                  <Select value={typeFilter} onValueChange={setTypeFilter}>
                    <SelectTrigger className="w-48"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Types</SelectItem>
                      <SelectItem value="installation">Installation</SelectItem>
                      <SelectItem value="maintenance">Maintenance</SelectItem>
                      <SelectItem value="repair">Repair</SelectItem>
                      <SelectItem value="inspection">Inspection</SelectItem>
                      <SelectItem value="upgrade">Upgrade</SelectItem>
                      <SelectItem value="removal">Removal</SelectItem>
                      <SelectItem value="emergency">Emergency</SelectItem>
                      <SelectItem value="preventive">Preventive</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>WO Number</TableHead>
                      <TableHead>Title</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead>Priority</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Customer</TableHead>
                      <TableHead>Site</TableHead>
                      <TableHead>Scheduled</TableHead>
                      <TableHead>Assigned</TableHead>
                      <TableHead>Duration</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {workOrders.map(wo => (
                      <TableRow key={wo.id}>
                        <TableCell className="font-mono">{wo.work_order_number}</TableCell>
                        <TableCell className="font-medium max-w-xs truncate">{wo.title}</TableCell>
                        <TableCell>{getTypeBadge(wo.type)}</TableCell>
                        <TableCell>{getPriorityBadge(wo.priority)}</TableCell>
                        <TableCell>{getStatusBadge(wo.status)}</TableCell>
                        <TableCell>{wo.customer_name || '-'}</TableCell>
                        <TableCell>{wo.site_name || '-'}</TableCell>
                        <TableCell>{wo.scheduled_start ? format(new Date(wo.scheduled_start), 'MMM d, HH:mm') : '-'}</TableCell>
                        <TableCell>{wo.assigned_technician_id ? 'Assigned' : 'Unassigned'}</TableCell>
                        <TableCell>{wo.estimated_duration_hours ? `${wo.estimated_duration_hours}h` : '-'}</TableCell>
                        <TableCell>
                          <Button variant="ghost" size="icon"><Eye className="h-4 w-4" /></Button>
                          <Button variant="ghost" size="icon"><Edit className="h-4 w-4" /></Button>
                          <Button variant="ghost" size="icon"><Truck className="h-4 w-4" /></Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="technicians">
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle>Technicians</CardTitle>
                  <Button onClick={() => { setDialogType('technician'); setShowCreateDialog(true); }}>
                    <Plus className="mr-2 h-4 w-4" /> Add Technician
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Employee ID</TableHead>
                      <TableHead>Name</TableHead>
                      <TableHead>Title</TableHead>
                      <TableHead>Team</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Skills</TableHead>
                      <TableHead>Jobs Done</TableHead>
                      <TableHead>FTFR</TableHead>
                      <TableHead>Satisfaction</TableHead>
                      <TableHead>Utilization</TableHead>
                      <TableHead>Availability</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {technicians.map(t => (
                      <TableRow key={t.id}>
                        <TableCell className="font-mono">{t.employee_id}</TableCell>
                        <TableCell className="font-medium">{t.user?.name || 'N/A'}</TableCell>
                        <TableCell>{t.title || '-'}</TableCell>
                        <TableCell>{t.team || '-'}</TableCell>
                        <TableCell>
                          <Badge variant={t.status === 'active' ? 'success' : t.status === 'on_leave' ? 'default' : 'destructive'}>
                            {t.status}
                          </Badge>
                        </TableCell>
                        <TableCell>{t.skills?.length || 0}</TableCell>
                        <TableCell>{t.performance_metrics?.jobs_completed || 0}</TableCell>
                        <TableCell>{(t.performance_metrics?.first_time_fix_rate || 0).toFixed(1)}%</TableCell>
                        <TableCell>{(t.performance_metrics?.customer_satisfaction_score || 0).toFixed(1)}</TableCell>
                        <TableCell>
                          <Progress value={t.performance_metrics?.utilization_rate || 0} className="w-24" />
                          <span className="ml-2 text-sm">{(t.performance_metrics?.utilization_rate || 0).toFixed(1)}%</span>
                        </TableCell>
                        <TableCell>
                          <Badge variant={t.availability?.status === 'available' ? 'success' : t.availability?.status === 'busy' ? 'default' : 'secondary'}>
                            {t.availability?.status}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <Button variant="ghost" size="icon"><Eye className="h-4 w-4" /></Button>
                          <Button variant="ghost" size="icon"><Edit className="h-4 w-4" /></Button>
                          <Button variant="ghost" size="icon"><Wrench className="h-4 w-4" /></Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="dispatches">
            <Card>
              <CardHeader>
                <CardTitle>Dispatches</CardTitle>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Work Order</TableHead>
                      <TableHead>Technician</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Priority</TableHead>
                      <TableHead>Scheduled</TableHead>
                      <TableHead>Acknowledged</TableHead>
                      <TableHead>On Site</TableHead>
                      <TableHead>Started</TableHead>
                      <TableHead>Completed</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {dispatches.map(d => (
                      <TableRow key={d.id}>
                        <TableCell>{d.work_order?.work_order_number || '-'}</TableCell>
                        <TableCell>{d.technician?.user?.name || 'Unassigned'}</TableCell>
                        <TableCell>
                          <Badge variant={d.status === 'completed' ? 'success' : d.status === 'in_progress' || d.status === 'on_site' ? 'default' : d.status === 'cancelled' ? 'destructive' : 'secondary'}>
                            {d.status.replace('_', ' ')}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <Badge variant={d.priority === 'emergency' || d.priority === 'urgent' ? 'destructive' : d.priority === 'high' ? 'default' : 'secondary'}>
                            {d.priority}
                          </Badge>
                        </TableCell>
                        <TableCell>{d.scheduled_at ? format(new Date(d.scheduled_at), 'MMM d, HH:mm') : '-'}</TableCell>
                        <TableCell>{d.acknowledged_at ? format(new Date(d.acknowledged_at), 'HH:mm') : '-'}</TableCell>
                        <TableCell>{d.on_site_at ? format(new Date(d.on_site_at), 'HH:mm') : '-'}</TableCell>
                        <TableCell>{d.started_at ? format(new Date(d.started_at), 'HH:mm') : '-'}</TableCell>
                        <TableCell>{d.completed_at ? format(new Date(d.completed_at), 'HH:mm') : '-'}</TableCell>
                        <TableCell>
                          <Button variant="ghost" size="icon"><Eye className="h-4 w-4" /></Button>
                          <Button variant="ghost" size="icon"><Route className="h-4 w-4" /></Button>
                          <Button variant="ghost" size="icon"><Play className="h-4 w-4" /></Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="schedules">
            <Card>
              <CardHeader>
                <CardTitle>Schedules</CardTitle>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Technician</TableHead>
                      <TableHead>Date</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Shifts</TableHead>
                      <TableHead>Hours</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {schedules.map(s => (
                      <TableRow key={s.id}>
                        <TableCell>{s.technician?.user?.name || 'Unassigned'}</TableCell>
                        <TableCell>{format(new Date(s.date), 'MMM d, yyyy')}</TableCell>
                        <TableCell><Badge variant="outline">{s.type}</Badge></TableCell>
                        <TableCell>
                          <Badge variant={s.status === 'published' ? 'success' : s.status === 'in_progress' ? 'default' : 'secondary'}>
                            {s.status}
                          </Badge>
                        </TableCell>
                        <TableCell>{s.shifts?.length || 0}</TableCell>
                        <TableCell>{s.total_scheduled_hours.toFixed(1)}h</TableCell>
                        <TableCell>
                          <Button variant="ghost" size="icon"><Eye className="h-4 w-4" /></Button>
                          <Button variant="ghost" size="icon"><Calendar className="h-4 w-4" /></Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="contracts">
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle>Service Contracts</CardTitle>
                  <Button onClick={() => { setDialogType('contract'); setShowCreateDialog(true); }}>
                    <Plus className="mr-2 h-4 w-4" /> New Contract
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Contract #</TableHead>
                      <TableHead>Name</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Customer</TableHead>
                      <TableHead>Period</TableHead>
                      <TableHead>Value</TableHead>
                      <TableHead>Billing</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {contracts.map(c => (
                      <TableRow key={c.id}>
                        <TableCell className="font-mono">{c.contract_number}</TableCell>
                        <TableCell className="font-medium">{c.name}</TableCell>
                        <TableCell><Badge variant="outline">{c.type.replace('_', ' ')}</Badge></TableCell>
                        <TableCell>
                          <Badge variant={c.status === 'active' ? 'success' : c.status === 'expired' ? 'destructive' : 'secondary'}>{c.status}</Badge>
                        </TableCell>
                        <TableCell>{c.customer_name || '-'}</TableCell>
                        <TableCell>{format(new Date(c.start_date), 'MMM d')} - {format(new Date(c.end_date), 'MMM d')}</TableCell>
                        <TableCell>{c.currency} {c.contract_value.toLocaleString()}</TableCell>
                        <TableCell>{c.billing_frequency}</TableCell>
                        <TableCell>
                          <Button variant="ghost" size="icon"><Eye className="h-4 w-4" /></Button>
                          <Button variant="ghost" size="icon"><Edit className="h-4 w-4" /></Button>
                          <Button variant="ghost" size="icon"><Download className="h-4 w-4" /></Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="slas">
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle>Service Level Agreements</CardTitle>
                  <Button onClick={() => { setDialogType('sla'); setShowCreateDialog(true); }}>
                    <Plus className="mr-2 h-4 w-4" /> New SLA
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Name</TableHead>
                      <TableHead>Tier</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Metrics</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {slas.map(s => (
                      <TableRow key={s.id}>
                        <TableCell className="font-medium">{s.name}</TableCell>
                        <TableCell>
                          <Badge variant={s.tier === 'platinum' ? 'success' : s.tier === 'gold' ? 'default' : s.tier === 'silver' ? 'secondary' : 'outline'}>{s.tier}</Badge>
                        </TableCell>
                        <TableCell>
                          <Badge variant={s.status === 'active' ? 'success' : 'secondary'}>{s.status}</Badge>
                        </TableCell>
                        <TableCell>{s.metrics?.length || 0}</TableCell>
                        <TableCell>
                          <Button variant="ghost" size="icon"><Eye className="h-4 w-4" /></Button>
                          <Button variant="ghost" size="icon"><Edit className="h-4 w-4" /></Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="analytics">
            <Card>
              <CardHeader>
                <CardTitle>Field Service Analytics</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-6">
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <Card>
                      <CardHeader>
                        <CardTitle>Optimize Schedule</CardTitle>
                      </CardHeader>
                      <CardContent>
                        <p className="text-muted-foreground mb-4">Automatically optimize technician schedules for a given date</p>
                        <div className="space-y-2">
                          <div>
                            <Label>Date</Label>
                            <Input type="date" />
                          </div>
                          <div>
                            <Label>Optimize For</Label>
                            <Select defaultValue="balanced">
                              <SelectTrigger><SelectValue /></SelectTrigger>
                              <SelectContent>
                                <SelectItem value="balanced">Balanced</SelectItem>
                                <SelectItem value="travel">Minimize Travel</SelectItem>
                                <SelectItem value="utilization">Maximize Utilization</SelectItem>
                                <SelectItem value="priority">Prioritize Urgent</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                          <Button className="w-full"><Gauge className="mr-2 h-4 w-4" /> Optimize</Button>
                        </div>
                      </CardContent>
                    </Card>
                    <Card>
                      <CardHeader>
                        <CardTitle>Recurring Schedules</CardTitle>
                      </CardHeader>
                      <CardContent>
                        <p className="text-muted-foreground mb-4">Create recurring maintenance schedules</p>
                        <Button className="w-full"><Calendar className="mr-2 h-4 w-4" /> Create Recurring</Button>
                      </CardContent>
                    </Card>
                    <Card>
                      <CardHeader>
                        <CardTitle>Route Optimization</CardTitle>
                      </CardHeader>
                      <CardContent>
                        <p className="text-muted-foreground mb-4">Optimize routes for multiple dispatches</p>
                        <Button className="w-full"><Route className="mr-2 h-4 w-4" /> Optimize Routes</Button>
                      </CardContent>
                    </Card>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <Card>
                      <CardHeader>
                        <CardTitle>Technician Performance</CardTitle>
                      </CardHeader>
                      <CardContent>
                        <p className="text-muted-foreground mb-4">View detailed performance metrics for all technicians</p>
                        <Button variant="outline" className="w-full"><Users className="mr-2 h-4 w-4" /> View Performance</Button>
                      </CardContent>
                    </Card>
                    <Card>
                      <CardHeader>
                        <CardTitle>Workload Forecast</CardTitle>
                      </CardHeader>
                      <CardContent>
                        <p className="text-muted-foreground mb-4">Forecast technician workload for the next period</p>
                        <Button variant="outline" className="w-full"><BarChart2 className="mr-2 h-4 w-4" /> View Forecast</Button>
                      </CardContent>
                    </Card>
                  </div>
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}

export default FieldServicePage;
