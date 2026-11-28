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
  ScrollArea,
  Separator,
} from '@/components/ui';
import {
  Plus,
  Search,
  Filter,
  Download,
  Settings,
  Play,
  Pause,
  Trash2,
  Eye,
  Edit,
  Copy,
  Server,
  Database,
  Zap,
  Cloud,
  Globe,
  Link2,
  Shield,
  Bell,
  RefreshCw,
  Loader2,
  Activity,
  BarChart2,
  Terminal,
} from 'lucide-react';
import { format } from 'date-fns';

interface EventStream {
  id: string;
  key: string;
  name: string;
  description: string | null;
  type: string;
  status: string;
  delivery_guarantee: string;
  partitions: number;
  total_events_produced: number;
  total_events_consumed: number;
  total_events_failed: number;
  avg_latency_ms: number;
  current_throughput_eps: number;
  last_event_at: string | null;
  created_at: string;
  updated_at: string;
}

interface Subscription {
  id: string;
  name: string;
  status: string;
  subscription_type: string;
  consumer_group: string | null;
  processing_mode: string;
  events_processed: number;
  events_failed: number;
  current_lag: number;
  current_throughput_eps: number;
  last_event_at: string | null;
  created_at: string;
}

interface Schema {
  id: string;
  subject: string;
  version: number;
  schema_type: string;
  status: string;
  compatibility: string;
  is_latest: boolean;
  created_at: string;
}

interface ProcessingLog {
  id: string;
  event_id: string;
  status: string;
  stage: string;
  processing_time_ms: number | null;
  error_message: string | null;
  timestamp: string;
}

interface DashboardData {
  total_streams: number;
  active_streams: number;
  total_subscriptions: number;
  active_subscriptions: number;
  total_events_24h: number;
  avg_success_rate: number;
  avg_latency_ms: number;
  top_streams_by_volume: EventStream[];
  lagging_subscriptions: Subscription[];
  recent_errors: ProcessingLog[];
}

function EventStreamingPage() {
  const [activeTab, setActiveTab] = useState('dashboard');
  const [streams, setStreams] = useState<EventStream[]>([]);
  const [subscriptions, setSubscriptions] = useState<Subscription[]>([]);
  const [schemas, setSchemas] = useState<Schema[]>([]);
  const [logs, setLogs] = useState<ProcessingLog[]>([]);
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(false);
  const [selectedStream, setSelectedStream] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const [newStream, setNewStream] = useState({
    key: '',
    name: '',
    description: '',
    type: 'kafka',
    delivery_guarantee: 'at_least_once',
    partitions: 1,
  });

  const fetchStreams = async () => {
    try {
      const response = await api.get('/private/event-streaming/streams', {
        params: { search: searchQuery, status: statusFilter !== 'all' ? statusFilter : undefined, type: typeFilter !== 'all' ? typeFilter : undefined },
      });
      setStreams(response.data.items);
    } catch (error) {
      console.error('Failed to fetch streams:', error);
    }
  };

  const fetchDashboard = async () => {
    try {
      const response = await api.get('/private/event-streaming/dashboard');
      setDashboard(response.data);
    } catch (error) {
      console.error('Failed to fetch dashboard:', error);
    }
  };

  const fetchSubscriptions = async () => {
    if (!selectedStream) return;
    try {
      const response = await api.get('/private/event-streaming/subscriptions', {
        params: { event_stream_id: selectedStream },
      });
      setSubscriptions(response.data.items);
    } catch (error) {
      console.error('Failed to fetch subscriptions:', error);
    }
  };

  const fetchSchemas = async () => {
    if (!selectedStream) return;
    try {
      const response = await api.get('/private/event-streaming/schemas', {
        params: { event_stream_id: selectedStream },
      });
      setSchemas(response.data.items);
    } catch (error) {
      console.error('Failed to fetch schemas:', error);
    }
  };

  const fetchLogs = async () => {
    if (!selectedStream) return;
    try {
      const response = await api.get('/private/event-streaming/logs', {
        params: { event_stream_id: selectedStream, limit: 100 },
      });
      setLogs(response.data.items);
    } catch (error) {
      console.error('Failed to fetch logs:', error);
    }
  };

  const handleStreamSelect = (streamId: string) => {
    setSelectedStream(streamId);
    fetchSubscriptions();
    fetchSchemas();
    fetchLogs();
  };

  const handleCreateStream = async () => {
    try {
      await api.post('/private/event-streaming/streams', newStream);
      setShowCreateDialog(false);
      setNewStream({ key: '', name: '', description: '', type: 'kafka', delivery_guarantee: 'at_least_once', partitions: 1 });
      fetchStreams();
    } catch (error) {
      console.error('Failed to create stream:', error);
    }
  };

  const handleDeleteStream = async (streamId: string) => {
    if (!confirm('Are you sure you want to delete this event stream?')) return;
    try {
      await api.delete(`/private/event-streaming/streams/${streamId}`);
      fetchStreams();
    } catch (error) {
      console.error('Failed to delete stream:', error);
    }
  };

  const getStatusBadge = (status: string) => {
    const variants: Record<string, 'default' | 'secondary' | 'destructive' | 'outline' | 'success'> = {
      active: 'success',
      inactive: 'secondary',
      paused: 'outline',
      deprecated: 'destructive',
      maintenance: 'default',
    };
    return <Badge variant={variants[status] || 'default'}>{status}</Badge>;
  };

  const getTypeIcon = (type: string) => {
    const icons: Record<string, React.ReactNode> = {
      kafka: <Server className="h-4 w-4" />,
      pulsar: <Server className="h-4 w-4" />,
      redis_streams: <Database className="h-4 w-4" />,
      aws_kinesis: <Cloud className="h-4 w-4" />,
      aws_sqs: <Cloud className="h-4 w-4" />,
      azure_event_hubs: <Cloud className="h-4 w-4" />,
      google_pubsub: <Cloud className="h-4 w-4" />,
      rabbitmq: <Zap className="h-4 w-4" />,
      nats: <Zap className="h-4 w-4" />,
      http_webhook: <Globe className="h-4 w-4" />,
      websocket: <Link2 className="h-4 w-4" />,
      server_sent_events: <Activity className="h-4 w-4" />,
      in_memory: <Terminal className="h-4 w-4" />,
    };
    return icons[type] || <Server className="h-4 w-4" />;
  };

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Event Streaming</h1>
          <p className="text-muted-foreground">Real-time event processing and streaming platform</p>
        </div>
        <Dialog open={showCreateDialog} onOpenChange={setShowCreateDialog}>
          <DialogTrigger asChild>
            <Button><Plus className="mr-2 h-4 w-4" /> New Event Stream</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Create Event Stream</DialogTitle>
              <DialogDescription>Configure a new event streaming endpoint</DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <div>
                <Label>Key</Label>
                <Input value={newStream.key} onChange={e => setNewStream({...newStream, key: e.target.value})} placeholder="orders" />
              </div>
              <div>
                <Label>Name</Label>
                <Input value={newStream.name} onChange={e => setNewStream({...newStream, name: e.target.value})} placeholder="Order Events" />
              </div>
              <div>
                <Label>Type</Label>
                <Select value={newStream.type} onValueChange={v => setNewStream({...newStream, type: v})}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="kafka">Apache Kafka</SelectItem>
                    <SelectItem value="pulsar">Apache Pulsar</SelectItem>
                    <SelectItem value="redis_streams">Redis Streams</SelectItem>
                    <SelectItem value="aws_kinesis">AWS Kinesis</SelectItem>
                    <SelectItem value="aws_sqs">AWS SQS</SelectItem>
                    <SelectItem value="azure_event_hubs">Azure Event Hubs</SelectItem>
                    <SelectItem value="google_pubsub">Google Pub/Sub</SelectItem>
                    <SelectItem value="rabbitmq">RabbitMQ</SelectItem>
                    <SelectItem value="nats">NATS</SelectItem>
                    <SelectItem value="http_webhook">HTTP Webhook</SelectItem>
                    <SelectItem value="websocket">WebSocket</SelectItem>
                    <SelectItem value="server_sent_events">Server-Sent Events</SelectItem>
                    <SelectItem value="in_memory">In-Memory (Dev)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Delivery Guarantee</Label>
                <Select value={newStream.delivery_guarantee} onValueChange={v => setNewStream({...newStream, delivery_guarantee: v})}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="at_most_once">At Most Once</SelectItem>
                    <SelectItem value="at_least_once">At Least Once</SelectItem>
                    <SelectItem value="exactly_once">Exactly Once</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Partitions</Label>
                <Input type="number" value={newStream.partitions} onChange={e => setNewStream({...newStream, partitions: parseInt(e.target.value)})} min="1" />
              </div>
              <div className="flex justify-end space-x-2">
                <Button variant="outline" onClick={() => setShowCreateDialog(false)}>Cancel</Button>
                <Button onClick={handleCreateStream}>Create</Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      <div className="space-y-4">
        <div className="flex items-center space-x-4">
          <Input placeholder="Search streams..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)} className="w-64" />
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Status</SelectItem>
              <SelectItem value="active">Active</SelectItem>
              <SelectItem value="inactive">Inactive</SelectItem>
              <SelectItem value="paused">Paused</SelectItem>
              <SelectItem value="maintenance">Maintenance</SelectItem>
            </SelectContent>
          </Select>
          <Select value={typeFilter} onValueChange={setTypeFilter}>
            <SelectTrigger className="w-48"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Types</SelectItem>
              <SelectItem value="kafka">Kafka</SelectItem>
              <SelectItem value="pulsar">Pulsar</SelectItem>
              <SelectItem value="redis_streams">Redis Streams</SelectItem>
              <SelectItem value="aws_kinesis">AWS Kinesis</SelectItem>
              <SelectItem value="aws_sqs">AWS SQS</SelectItem>
              <SelectItem value="azure_event_hubs">Azure Event Hubs</SelectItem>
              <SelectItem value="google_pubsub">Google Pub/Sub</SelectItem>
              <SelectItem value="rabbitmq">RabbitMQ</SelectItem>
              <SelectItem value="nats">NATS</SelectItem>
              <SelectItem value="http_webhook">HTTP Webhook</SelectItem>
              <SelectItem value="websocket">WebSocket</SelectItem>
              <SelectItem value="server_sent_events">SSE</SelectItem>
              <SelectItem value="in_memory">In-Memory</SelectItem>
            </SelectContent>
          </Select>
          <Button variant="outline" onClick={fetchStreams}><RefreshCw className="h-4 w-4" /></Button>
        </div>

        <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
          <TabsList>
            <TabsTrigger value="dashboard">Dashboard</TabsTrigger>
            <TabsTrigger value="streams">Streams</TabsTrigger>
            <TabsTrigger value="subscriptions">Subscriptions</TabsTrigger>
            <TabsTrigger value="schemas">Schemas</TabsTrigger>
            <TabsTrigger value="logs">Processing Logs</TabsTrigger>
            <TabsTrigger value="replay">Replay</TabsTrigger>
            <TabsTrigger value="producers">Producers</TabsTrigger>
            <TabsTrigger value="consumers">Consumers</TabsTrigger>
          </TabsList>

          <TabsContent value="dashboard">
            {selectedStream ? (
              dashboard ? (
                <div className="space-y-6">
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                    <Card>
                      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                        <CardTitle className="text-sm font-medium">Total Streams</CardTitle>
                        <Server className="h-4 w-4 text-muted-foreground" />
                      </CardHeader>
                      <CardContent>
                        <div className="text-2xl font-bold">{dashboard.total_streams}</div>
                        <p className="text-xs text-muted-foreground">Active: {dashboard.active_streams}</p>
                      </CardContent>
                    </Card>
                    <Card>
                      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                        <CardTitle className="text-sm font-medium">Total Subscriptions</CardTitle>
                        <Link2 className="h-4 w-4 text-muted-foreground" />
                      </CardHeader>
                      <CardContent>
                        <div className="text-2xl font-bold">{dashboard.total_subscriptions}</div>
                        <p className="text-xs text-muted-foreground">Active: {dashboard.active_subscriptions}</p>
                      </CardContent>
                    </Card>
                    <Card>
                      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                        <CardTitle className="text-sm font-medium">Events (24h)</CardTitle>
                        <Zap className="h-4 w-4 text-muted-foreground" />
                      </CardHeader>
                      <CardContent>
                        <div className="text-2xl font-bold">{dashboard.total_events_24h.toLocaleString()}</div>
                        <p className="text-xs text-muted-foreground">Success Rate: {(dashboard.avg_success_rate * 100).toFixed(2)}%</p>
                      </CardContent>
                    </Card>
                    <Card>
                      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                        <CardTitle className="text-sm font-medium">Avg Latency</CardTitle>
                        <Activity className="h-4 w-4 text-muted-foreground" />
                      </CardHeader>
                      <CardContent>
                        <div className="text-2xl font-bold">{dashboard.avg_latency_ms.toFixed(1)}ms</div>
                        <p className="text-xs text-muted-foreground">P99 would be higher</p>
                      </CardContent>
                    </Card>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    <Card>
                      <CardHeader>
                        <CardTitle>Top Streams by Volume</CardTitle>
                      </CardHeader>
                      <CardContent>
                        <Table>
                          <TableHeader>
                            <TableRow>
                              <TableHead>Stream</TableHead>
                              <TableHead>Type</TableHead>
                              <TableHead>Produced</TableHead>
                              <TableHead>Consumed</TableHead>
                              <TableHead>Failed</TableHead>
                              <TableHead>Throughput</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {dashboard.top_streams_by_volume.slice(0, 10).map(s => (
                              <TableRow key={s.id}>
                                <TableCell className="font-medium">{s.name}</TableCell>
                                <TableCell>{getTypeIcon(s.type)} {s.type}</TableCell>
                                <TableCell>{s.total_events_produced.toLocaleString()}</TableCell>
                                <TableCell>{s.total_events_consumed.toLocaleString()}</TableCell>
                                <TableCell className="text-destructive">{s.total_events_failed.toLocaleString()}</TableCell>
                                <TableCell>{s.current_throughput_eps.toFixed(1)} eps</TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      </CardContent>
                    </Card>

                    <Card>
                      <CardHeader>
                        <CardTitle>Lagging Subscriptions</CardTitle>
                      </CardHeader>
                      <CardContent>
                        <Table>
                          <TableHeader>
                            <TableRow>
                              <TableHead>Name</TableHead>
                              <TableHead>Type</TableHead>
                              <TableHead>Status</TableHead>
                              <TableHead>Lag</TableHead>
                              <TableHead>Processed</TableHead>
                              <TableHead>Failed</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {dashboard.lagging_subscriptions.slice(0, 10).map(sub => (
                              <TableRow key={sub.id}>
                                <TableCell className="font-medium">{sub.name}</TableCell>
                                <TableCell>{sub.processing_mode}</TableCell>
                                <TableCell>{getStatusBadge(sub.status)}</TableCell>
                                <TableCell className={sub.current_lag > 10000 ? 'text-destructive' : ''}>{sub.current_lag.toLocaleString()}</TableCell>
                                <TableCell>{sub.events_processed.toLocaleString()}</TableCell>
                                <TableCell className="text-destructive">{sub.events_failed.toLocaleString()}</TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      </CardContent>
                    </Card>

                    <Card>
                      <CardHeader>
                        <CardTitle>Recent Errors</CardTitle>
                      </CardHeader>
                      <CardContent>
                        <Table>
                          <TableHeader>
                            <TableRow>
                              <TableHead>Event ID</TableHead>
                              <TableHead>Status</TableHead>
                              <TableHead>Stage</TableHead>
                              <TableHead>Error</TableHead>
                              <TableHead>Time</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {dashboard.recent_errors.slice(0, 10).map(log => (
                              <TableRow key={log.id}>
                                <TableCell className="font-mono text-xs">{log.event_id.slice(0, 16)}...</TableCell>
                                <TableCell>{getStatusBadge(log.status)}</TableCell>
                                <TableCell>{log.stage}</TableCell>
                                <TableCell className="text-destructive text-sm">{log.error_message || 'Unknown error'}</TableCell>
                                <TableCell>{format(new Date(log.timestamp), 'HH:mm:ss')}</TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      </CardContent>
                    </Card>
                  </div>
                </div>
              ) : (
                <Card>
                  <CardContent className="py-12 text-center">
                    <Server className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
                    <h3 className="text-lg font-medium">Loading stream dashboard</h3>
                    <p className="text-muted-foreground">Refresh the dashboard if stream data does not appear.</p>
                  </CardContent>
                </Card>
              )
            ) : (
              <Card>
                <CardContent className="py-12 text-center">
                  <Server className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
                  <h3 className="text-lg font-medium">Select an event stream</h3>
                  <p className="text-muted-foreground">Choose a stream from the Streams tab to view its dashboard</p>
                </CardContent>
              </Card>
            )}
            </TabsContent>

          <TabsContent value="streams">
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle>Event Streams</CardTitle>
                  <div className="flex items-center space-x-2">
                    <Select value={statusFilter} onValueChange={setStatusFilter}>
                      <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All Status</SelectItem>
                        <SelectItem value="active">Active</SelectItem>
                        <SelectItem value="inactive">Inactive</SelectItem>
                        <SelectItem value="paused">Paused</SelectItem>
                        <SelectItem value="maintenance">Maintenance</SelectItem>
                      </SelectContent>
                    </Select>
                    <Select value={typeFilter} onValueChange={setTypeFilter}>
                      <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All Types</SelectItem>
                        <SelectItem value="kafka">Kafka</SelectItem>
                        <SelectItem value="pulsar">Pulsar</SelectItem>
                        <SelectItem value="redis_streams">Redis Streams</SelectItem>
                        <SelectItem value="aws_kinesis">AWS Kinesis</SelectItem>
                        <SelectItem value="aws_sqs">AWS SQS</SelectItem>
                        <SelectItem value="azure_event_hubs">Azure Event Hubs</SelectItem>
                        <SelectItem value="google_pubsub">Google Pub/Sub</SelectItem>
                        <SelectItem value="rabbitmq">RabbitMQ</SelectItem>
                        <SelectItem value="nats">NATS</SelectItem>
                        <SelectItem value="http_webhook">HTTP Webhook</SelectItem>
                        <SelectItem value="websocket">WebSocket</SelectItem>
                        <SelectItem value="server_sent_events">SSE</SelectItem>
                        <SelectItem value="in_memory">In-Memory</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Key</TableHead>
                      <TableHead>Name</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Guarantee</TableHead>
                      <TableHead>Partitions</TableHead>
                      <TableHead>Produced</TableHead>
                      <TableHead>Consumed</TableHead>
                      <TableHead>Failed</TableHead>
                      <TableHead>Throughput</TableHead>
                      <TableHead>Latency</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {streams.map(stream => (
                      <TableRow key={stream.id}>
                        <TableCell className="font-mono">{stream.key}</TableCell>
                        <TableCell className="font-medium">{stream.name}</TableCell>
                        <TableCell>{getTypeIcon(stream.type)} {stream.type}</TableCell>
                        <TableCell>{getStatusBadge(stream.status)}</TableCell>
                        <TableCell>{stream.delivery_guarantee}</TableCell>
                        <TableCell>{stream.partitions}</TableCell>
                        <TableCell>{stream.total_events_produced.toLocaleString()}</TableCell>
                        <TableCell>{stream.total_events_consumed.toLocaleString()}</TableCell>
                        <TableCell className="text-destructive">{stream.total_events_failed.toLocaleString()}</TableCell>
                        <TableCell>{stream.current_throughput_eps.toFixed(1)} eps</TableCell>
                        <TableCell>{stream.avg_latency_ms.toFixed(1)}ms</TableCell>
                        <TableCell>
                          <div className="flex items-center space-x-2">
                            <Button variant="ghost" size="icon" onClick={() => handleStreamSelect(stream.id)}><Eye className="h-4 w-4" /></Button>
                            <Button variant="ghost" size="icon"><Settings className="h-4 w-4" /></Button>
                            <Button variant="ghost" size="icon" onClick={() => handleDeleteStream(stream.id)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="subscriptions">
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle>Subscriptions</CardTitle>
                  {selectedStream && (
                    <Dialog>
                        <DialogTrigger asChild><Button><Plus className="mr-2 h-4 w-4" /> Add Subscription</Button></DialogTrigger>
                        <DialogContent>
                          <DialogHeader>
                            <DialogTitle>Create Subscription</DialogTitle>
                          </DialogHeader>
                          <div className="space-y-4 p-4">
                            <div>
                              <Label>Name</Label>
                              <Input placeholder="my-consumer-group" />
                            </div>
                            <div>
                              <Label>Consumer Group</Label>
                              <Input placeholder="my-app-consumers" />
                            </div>
                            <div>
                              <Label>Processing Mode</Label>
                              <Select defaultValue="real_time">
                                <SelectTrigger><SelectValue /></SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="real_time">Real-time</SelectItem>
                                  <SelectItem value="batch">Batch</SelectItem>
                                  <SelectItem value="micro_batch">Micro-batch</SelectItem>
                                </SelectContent>
                              </Select>
                            </div>
                            <Button className="w-full">Create</Button>
                          </div>
                        </DialogContent>
                    </Dialog>
                  )}
                </div>
              </CardHeader>
              <CardContent>
                {selectedStream ? (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Name</TableHead>
                        <TableHead>Type</TableHead>
                        <TableHead>Consumer Group</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Mode</TableHead>
                        <TableHead>Processed</TableHead>
                        <TableHead>Failed</TableHead>
                        <TableHead>Lag</TableHead>
                        <TableHead>Throughput</TableHead>
                        <TableHead>Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {subscriptions.map(sub => (
                        <TableRow key={sub.id}>
                          <TableCell className="font-medium">{sub.name}</TableCell>
                          <TableCell>{sub.subscription_type}</TableCell>
                          <TableCell className="font-mono text-sm">{sub.consumer_group || '-'}</TableCell>
                          <TableCell>{getStatusBadge(sub.status)}</TableCell>
                          <TableCell>{sub.processing_mode}</TableCell>
                          <TableCell>{sub.events_processed.toLocaleString()}</TableCell>
                          <TableCell className="text-destructive">{sub.events_failed.toLocaleString()}</TableCell>
                          <TableCell className={sub.current_lag > 10000 ? 'text-destructive' : ''}>{sub.current_lag.toLocaleString()}</TableCell>
                          <TableCell>{sub.current_throughput_eps.toFixed(1)} eps</TableCell>
                          <TableCell>
                            <div className="flex items-center space-x-2">
                              <Button variant="ghost" size="icon" onClick={() => handleStreamSelect(sub.id)}><Eye className="h-4 w-4" /></Button>
                              <Button variant="ghost" size="icon"><Play className="h-4 w-4" /></Button>
                              <Button variant="ghost" size="icon"><Pause className="h-4 w-4" /></Button>
                              <Button variant="ghost" size="icon" onClick={() => handleDeleteStream(sub.id)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                ) : (
                  <div className="text-center py-8 text-muted-foreground">
                    <Link2 className="h-12 w-12 mx-auto mb-4" />
                    <p>Select a stream to view its subscriptions</p>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="schemas">
            <Card>
              <CardHeader>
                <CardTitle>Schema Registry</CardTitle>
              </CardHeader>
              <CardContent>
                {selectedStream ? (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Subject</TableHead>
                        <TableHead>Version</TableHead>
                        <TableHead>Type</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Compatibility</TableHead>
                        <TableHead>Latest</TableHead>
                        <TableHead>Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {schemas.map(schema => (
                        <TableRow key={schema.id}>
                          <TableCell className="font-mono">{schema.subject}</TableCell>
                          <TableCell>v{schema.version}</TableCell>
                          <TableCell><Badge variant="outline">{schema.schema_type}</Badge></TableCell>
                          <TableCell>{getStatusBadge(schema.status)}</TableCell>
                          <TableCell>{schema.compatibility}</TableCell>
                          <TableCell>{schema.is_latest ? <Badge variant="success">Latest</Badge> : '-'}</TableCell>
                          <TableCell>
                            <Button variant="ghost" size="icon"><Eye className="h-4 w-4" /></Button>
                            <Button variant="ghost" size="icon"><Download className="h-4 w-4" /></Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                ) : (
                  <div className="text-center py-8 text-muted-foreground">
                    <Database className="h-12 w-12 mx-auto mb-4" />
                    <p>Select a stream to view its schemas</p>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="logs">
            <Card>
              <CardHeader>
                <CardTitle>Processing Logs</CardTitle>
              </CardHeader>
              <CardContent>
                {selectedStream ? (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Time</TableHead>
                        <TableHead>Event ID</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Stage</TableHead>
                        <TableHead>Duration</TableHead>
                        <TableHead>Error</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {logs.slice(0, 100).map(log => (
                        <TableRow key={log.id}>
                          <TableCell>{format(new Date(log.timestamp), 'HH:mm:ss.SSS')}</TableCell>
                          <TableCell className="font-mono text-xs">{log.event_id.slice(0, 16)}...</TableCell>
                          <TableCell>{getStatusBadge(log.status)}</TableCell>
                          <TableCell>{log.stage}</TableCell>
                          <TableCell>{log.processing_time_ms ? `${log.processing_time_ms.toFixed(1)}ms` : '-'}</TableCell>
                          <TableCell className="text-destructive text-sm max-w-xs truncate">{log.error_message || '-'}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                ) : (
                  <div className="text-center py-8 text-muted-foreground">
                    <Terminal className="h-12 w-12 mx-auto mb-4" />
                    <p>Select a stream to view processing logs</p>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="replay">
            <Card>
              <CardHeader>
                <CardTitle>Event Replay</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-muted-foreground">Replay historical events for testing or recovery</p>
                <Button className="mt-4"><Play className="mr-2 h-4 w-4" /> Start Replay Job</Button>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="producers">
            <Card>
              <CardHeader>
                <CardTitle>Producers</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-muted-foreground">Manage event producers for this stream</p>
                <Button className="mt-4"><Plus className="mr-2 h-4 w-4" /> Create Producer</Button>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="consumers">
            <Card>
              <CardHeader>
                <CardTitle>Consumers</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-muted-foreground">Manage event consumers for this stream</p>
                <Button className="mt-4"><Plus className="mr-2 h-4 w-4" /> Create Consumer</Button>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}

export default EventStreamingPage;
