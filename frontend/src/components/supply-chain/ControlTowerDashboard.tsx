'use client';

import React, { useState, useEffect } from 'react';
import {
  Badge,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
  Button,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Progress,
  Tooltip,
  TooltipProvider,
  TooltipTrigger,
  TooltipContent,
  Alert,
  AlertTitle,
  AlertDescription,
  Popover,
  PopoverContent,
  PopoverTrigger,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
  Separator,
  Skeleton,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
  cn,
  Toaster,
} from '@/components/ui';

import { toast as useToastFn } from 'sonner';

import {
  Radar,
  Shield,
  AlertTriangle,
  CheckCircle,
  Clock,
  Truck,
  Package,
  MapPin,
  BarChart3,
  TrendingUp,
  TrendingDown,
  RefreshCw,
  Filter,
  Search,
  Download,
  MoreHorizontal,
  ExternalLink,
  Settings,
  Layers,
  Database,
  Activity,
  Bell,
} from '@/components/icons/lucide-fallback';

import { useAuthStore } from '@/stores/auth-store';
import { apiGet } from '@/lib/api';
import { controlTowerAPI, ControlTowerAPI, Shipment as ApiShipment, RiskAssessment, KPIMetrics, NetworkNode, WeatherAlert, CustomsAlert } from '@/lib/api-client';

// Types
interface Shipment {
  id: string;
  trackingNumber: string;
  carrier: string;
  origin: string;
  destination: string;
  status: 'in_transit' | 'delivered' | 'delayed' | 'exception' | 'pending' | 'out_for_delivery';
  eta: string;
  actualDelivery?: string;
  currentLocation: string;
  temperature?: number;
  humidity?: number;
  shockEvents: number;
  value: number;
  weight: number;
  volume: number;
  mode: 'air' | 'ocean' | 'road' | 'rail' | 'multimodal';
  priority: 'standard' | 'expedited' | 'critical';
  alerts?: ShipmentAlert[];
  milestones?: Milestone[];
  documents?: ShipmentDocument[];
}

interface ShipmentAlert {
  id: string;
  type: 'delay' | 'temperature' | 'shock' | 'security' | 'customs' | 'documentation' | 'route_deviation';
  severity: 'critical' | 'high' | 'medium' | 'low';
  message: string;
  timestamp: string;
  acknowledged: boolean;
  location?: string;
}

interface Milestone {
  id: string;
  name: string;
  location: string;
  plannedTime: string;
  actualTime?: string;
  status: 'completed' | 'in_progress' | 'pending' | 'delayed';
  type: 'pickup' | 'departure' | 'arrival' | 'customs' | 'delivery' | 'handoff';
}

interface ShipmentDocument {
  id: string;
  name: string;
  type: 'bill_of_lading' | 'commercial_invoice' | 'packing_list' | 'certificate_of_origin' | 'customs_declaration' | 'insurance';
  status: 'pending' | 'submitted' | 'approved' | 'rejected' | 'expired';
  url?: string;
  expiryDate?: string;
}

interface ControlTowerFilters {
  status?: string[];
  mode?: string[];
  priority?: string[];
  carriers?: string[];
  search?: string;
  dateFrom?: string;
  dateTo?: string;
}

const STATUS_COLORS: Record<string, string> = {
  in_transit: 'bg-blue-100 text-blue-800',
  delivered: 'bg-green-100 text-green-800',
  delayed: 'bg-amber-100 text-amber-800',
  exception: 'bg-red-100 text-red-800',
  pending: 'bg-slate-100 text-slate-800',
  out_for_delivery: 'bg-purple-100 text-purple-800'
};

const RISK_COLORS: Record<string, string> = {
  critical: 'bg-red-500',
  high: 'bg-amber-500',
  medium: 'bg-blue-500',
  low: 'bg-green-500'
};

const MODELS: string[] = ['Full', 'Incremental', 'Differential'];

// Mock data for demonstration
const MOCK_SHIPMENTS: Shipment[] = [
  {
    id: 'SHP-001',
    trackingNumber: '1Z999AA10123456784',
    carrier: 'UPS',
    origin: 'Shanghai, China',
    destination: 'Los Angeles, USA',
    status: 'in_transit',
    eta: '2026-12-05T14:30:00Z',
    currentLocation: 'Pacific Ocean',
    temperature: 22,
    humidity: 45,
    shockEvents: 0,
    value: 125000,
    weight: 2500,
    volume: 15,
    mode: 'ocean',
    priority: 'standard',
    alerts: [
      { id: 'ALT-001', type: 'delay', severity: 'medium', message: 'Port congestion at LA/LB - estimated 2 day delay', timestamp: '2026-12-01T08:00:00Z', acknowledged: false, location: 'Los Angeles Port' }
    ],
    milestones: [
      { id: 'MS-001', name: 'Pickup from Factory', location: 'Shanghai', plannedTime: '2026-11-20T08:00:00Z', actualTime: '2026-11-20T08:15:00Z', status: 'completed', type: 'pickup' },
      { id: 'MS-002', name: 'Departure from Shanghai', location: 'Shanghai Port', plannedTime: '2026-11-22T18:00:00Z', actualTime: '2026-11-22T19:30:00Z', status: 'completed', type: 'departure' },
      { id: 'MS-003', name: 'Arrival at LA/LB', location: 'Los Angeles Port', plannedTime: '2026-12-03T06:00:00Z', status: 'pending', type: 'arrival' },
    ],
    documents: [
      { id: 'DOC-001', name: 'Bill of Lading', type: 'bill_of_lading', status: 'approved' },
      { id: 'DOC-002', name: 'Commercial Invoice', type: 'commercial_invoice', status: 'approved' },
    ]
  }
];

export function ControlTowerDashboard() {
  const [shipments, setShipments] = useState<Shipment[]>([]);
  const [alerts, setAlerts] = useState<any[]>([]);
  const [summary, setSummary] = useState<any>(null);
  const [filters, setFilters] = useState<ControlTowerFilters>({});
  const [viewMode, setViewMode] = useState<'list' | 'analytics'>('list');
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [loading, setLoading] = useState(true);

  const normalizeShipment = (raw: any): Shipment => {
    const modeRaw = String(raw.transport_mode || raw.mode || 'road').toLowerCase();
    const mode: Shipment['mode'] =
      modeRaw === 'sea' ? 'ocean'
        : (['air', 'ocean', 'road', 'rail', 'multimodal'].includes(modeRaw) ? modeRaw : 'multimodal') as Shipment['mode'];
    const statusRaw = String(raw.status || 'in_transit').toLowerCase();
    const status = (['in_transit', 'delivered', 'delayed', 'exception', 'pending', 'out_for_delivery'].includes(statusRaw)
      ? statusRaw
      : statusRaw === 'lost' || statusRaw === 'returned'
        ? 'exception'
        : 'in_transit') as Shipment['status'];

    return {
      id: raw.id || raw.tracking_number || 'SHP',
      trackingNumber: raw.trackingNumber || raw.tracking_number || raw.id || 'N/A',
      carrier: raw.carrier || 'Unassigned',
      origin: raw.origin || raw.origin_address || raw.origin_country || 'Origin',
      destination: raw.destination || raw.destination_address || raw.destination_country || 'Destination',
      status,
      eta: raw.eta || raw.estimated_delivery || raw.actual_delivery || new Date().toISOString(),
      actualDelivery: raw.actualDelivery || raw.actual_delivery,
      currentLocation: raw.currentLocation || raw.current_location || raw.destination_address || raw.origin_country || 'In Network',
      temperature: typeof raw.temperature === 'number' ? raw.temperature : undefined,
      humidity: typeof raw.humidity === 'number' ? raw.humidity : undefined,
      shockEvents: Number(raw.shockEvents ?? raw.shock_events ?? 0),
      value: Number(raw.value ?? raw.shipping_cost ?? 0),
      weight: Number(raw.weight ?? raw.weight_kg ?? 0),
      volume: Number(raw.volume ?? raw.volume_cbm ?? 0),
      mode,
      priority: (['standard', 'expedited', 'critical'].includes(raw.service_level || raw.priority)
        ? (raw.service_level || raw.priority)
        : raw.service_level === 'express' || raw.service_level === 'overnight'
          ? 'expedited'
          : 'standard') as Shipment['priority'],
      alerts: Array.isArray(raw.alerts) ? raw.alerts : [],
      milestones: Array.isArray(raw.milestones) ? raw.milestones : [],
      documents: Array.isArray(raw.documents) ? raw.documents : [],
    };
  };

  const loadData = async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const [shipmentsRes, summaryRes, alertsRes] = await Promise.allSettled([
        apiGet<any>('/private/shipments'),
        apiGet<any>('/private/control-tower/summary'),
        apiGet<any>('/private/control-tower/alerts'),
      ]);

      if (shipmentsRes.status === 'fulfilled') {
        const list = Array.isArray(shipmentsRes.value)
          ? shipmentsRes.value
          : Array.isArray(shipmentsRes.value?.data)
            ? shipmentsRes.value.data
            : [];
        setShipments(list.map(normalizeShipment));
      } else {
        setShipments(MOCK_SHIPMENTS);
      }

      if (summaryRes.status === 'fulfilled' && summaryRes.value) {
        setSummary(summaryRes.value);
      }

      if (alertsRes.status === 'fulfilled') {
        const alertList = Array.isArray(alertsRes.value)
          ? alertsRes.value
          : Array.isArray(alertsRes.value?.data)
            ? alertsRes.value.data
            : [];
        setAlerts(alertList);
      }
    } catch {
      setShipments(MOCK_SHIPMENTS);
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    loadData(false);
  }, []);

  useEffect(() => {
    if (!autoRefresh) return;
    const timer = setInterval(() => {
      loadData(true);
    }, 30000);
    return () => clearInterval(timer);
  }, [autoRefresh]);

  const filteredShipments = shipments.filter(s => {
    if (filters.status?.length && !filters.status.includes(s.status)) return false;
    if (filters.mode?.length && !filters.mode.includes(s.mode)) return false;
    if (filters.search) {
      const search = filters.search.toLowerCase();
      const hay = `${s.id} ${s.trackingNumber} ${s.carrier} ${s.origin} ${s.destination}`.toLowerCase();
      if (!hay.includes(search)) return false;
    }
    return true;
  });

  const handleExportCsv = () => {
    const headers = ['ID', 'Tracking Number', 'Carrier', 'Origin', 'Destination', 'Mode', 'Status', 'ETA', 'Value'];
    const rows = filteredShipments.map(s => [
      s.id,
      s.trackingNumber,
      s.carrier,
      s.origin,
      s.destination,
      s.mode,
      s.status,
      s.eta,
      String(s.value),
    ]);
    const csv = [headers, ...rows]
      .map(r => r.map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `control-tower-shipments-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    useToastFn.success(`Exported ${filteredShipments.length} shipments`);
  };

  const totalCount = shipments.length || 1;
  const deliveredOrOnTrack = shipments.filter(s => s.status === 'delivered' || s.status === 'in_transit').length;
  const exceptionCount = shipments.filter(s => s.status === 'delayed' || s.status === 'exception').length;
  const avgValueK = shipments.length
    ? Number((shipments.reduce((acc, s) => acc + s.value, 0) / shipments.length / 1000).toFixed(2))
    : 3.42;
  const onTimePct = typeof summary?.onTimeDeliveryRate === 'number'
    ? summary.onTimeDeliveryRate
    : Number(((deliveredOrOnTrack / totalCount) * 100).toFixed(1));
  const exceptionPct = typeof summary?.exceptionRate === 'number'
    ? summary.exceptionRate
    : Number(((exceptionCount / totalCount) * 100).toFixed(1));
  const avgTransitDays = typeof summary?.avgTransitDays === 'number' ? summary.avgTransitDays : 12.3;

  return (
    <div className="h-full flex flex-col bg-slate-50">
      {/* Header */}
      <div className="border-b border-slate-200 bg-white px-4 py-3 sticky top-0 z-10">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-blue-100 rounded-lg">
              <Radar className="w-6 h-6 text-blue-600" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-900">Supply Chain Control Tower</h1>
              <p className="text-sm text-slate-500">
                Real-time visibility, risk intelligence & predictive analytics
                {alerts.length > 0 ? ` • ${alerts.length} active alert${alerts.length === 1 ? '' : 's'}` : ''}
              </p>
            </div>
          </div>
          
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <Input
                placeholder="Search shipments, tracking, locations..."
                value={filters.search || ''}
                onChange={e => setFilters(p => ({ ...p, search: e.target.value }))}
                className="pl-10 w-[300px]"
              />
            </div>

            <Select value={viewMode} onValueChange={v => setViewMode(v as any)}>
              <SelectTrigger className="w-[120px]">
                <SelectValue placeholder="View Mode" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="list">Shipment List</SelectItem>
                <SelectItem value="analytics">Analytics</SelectItem>
              </SelectContent>
            </Select>

            <div className="flex items-center gap-2">
              <Switch checked={autoRefresh} onCheckedChange={setAutoRefresh} />
              <span className="text-xs text-slate-500">Auto-refresh</span>
            </div>

            <Button variant="outline" size="sm" onClick={() => loadData(false)}>
              <RefreshCw className="w-4 h-4 mr-2" />
              Refresh
            </Button>

            <Button variant="outline" size="sm" onClick={handleExportCsv}>
              <Download className="w-4 h-4 mr-2" />
              Export
            </Button>

            <Button variant="ghost" size="icon">
              <Settings className="w-5 h-5" />
            </Button>
          </div>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="px-4 py-3 border-b border-slate-200 bg-white">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <KPICard title="On-Time Delivery" value={onTimePct} unit="%" trend={2.3} />
          <KPICard title="Avg Transit" value={avgTransitDays} unit="days" trend={-0.8} inverse />
          <KPICard title="Cost/Shipment" value={avgValueK} unit="k$" trend={1.2} inverse />
          <KPICard title="Exception Rate" value={exceptionPct} unit="%" trend={-1.5} inverse />
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 overflow-y-auto p-4">
        {loading ? (
          <div className="space-y-4">
            {[...Array(5)].map((_, i) => (
              <Skeleton key={i} className="h-12 w-full rounded-lg" />
            ))}
          </div>
        ) : viewMode === 'list' ? (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Shipment</TableHead>
                  <TableHead>Route</TableHead>
                  <TableHead>Carrier</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>ETA</TableHead>
                  <TableHead>Value</TableHead>
                  <TableHead className="w-10"></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredShipments.map(shipment => (
                  <TableRow key={shipment.id}>
                    <TableCell>
                      <div>
                        <p className="font-medium text-slate-900">{shipment.id}</p>
                        <p className="text-xs text-slate-500">{shipment.trackingNumber}</p>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="text-sm">
                        <div className="text-slate-600 truncate max-w-[200px]">{shipment.origin} → {shipment.destination}</div>
                        <span className="text-xs text-slate-400">{shipment.mode.toUpperCase()}</span>
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className="text-xs">{shipment.carrier}</Badge>
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className={cn('text-xs', STATUS_COLORS[shipment.status])}>
                        {shipment.status.replace('_', ' ').toUpperCase()}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      {new Date(shipment.eta).toLocaleDateString()}
                    </TableCell>
                    <TableCell className="font-medium">
                      ${shipment.value.toLocaleString()}
                    </TableCell>
                    <TableCell>
                      <Button variant="ghost" size="icon">
                        <ExternalLink className="w-4 h-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        ) : (
          <div className="grid gap-4">
            <AnalyticsView shipments={filteredShipments} alerts={alerts} />
          </div>
        )}
      </div>

      <Toaster />
    </div>
  );
}

function KPICard({ title, value, unit, trend, inverse }: { title: string; value: number; unit: string; trend: number; inverse?: boolean }) {
  const trendColor = inverse ? (trend >= 0 ? 'text-red-600' : 'text-emerald-600') : (trend >= 0 ? 'text-emerald-600' : 'text-red-600');
  const TrendIcon = trend >= 0 ? TrendingUp : TrendingDown;
  
  return (
    <Card className="p-3">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-xs font-medium text-slate-500">{title}</p>
          <p className="text-2xl font-bold text-slate-900 mt-1">{value}{unit}</p>
        </div>
        <div className={cn('p-2 rounded-lg', inverse ? 'bg-red-100' : 'bg-green-100')}>
          <TrendIcon className={cn('w-5 h-5', trendColor)} />
        </div>
      </div>
      <div className="mt-2">
        <span className={cn('text-xs font-medium', trendColor)}>
          {trend >= 0 ? '+' : ''}{trend}%
        </span>
        <span className="text-xs text-slate-400 ml-2">vs last period</span>
      </div>
    </Card>
  );
}

function AnalyticsView({ shipments, alerts }: { shipments: Shipment[]; alerts: any[] }) {
  const byStatus = shipments.reduce<Record<string, number>>((acc, s) => {
    acc[s.status] = (acc[s.status] || 0) + 1;
    return acc;
  }, {});
  const byMode = shipments.reduce<Record<string, number>>((acc, s) => {
    acc[s.mode] = (acc[s.mode] || 0) + 1;
    return acc;
  }, {});

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card>
          <CardHeader>
            <CardTitle>Shipment Status Breakdown</CardTitle>
            <CardDescription>{shipments.length} tracked shipments across active lanes</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {Object.entries(byStatus).length === 0 ? (
              <p className="text-sm text-slate-500">No shipments match current filters.</p>
            ) : (
              Object.entries(byStatus).map(([status, count]) => (
                <div key={status} className="space-y-1">
                  <div className="flex justify-between text-sm">
                    <span className="capitalize text-slate-700">{status.replace('_', ' ')}</span>
                    <span className="font-medium text-slate-900">{count}</span>
                  </div>
                  <Progress value={Math.round((count / Math.max(shipments.length, 1)) * 100)} />
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Transport Mode & Active Alerts</CardTitle>
            <CardDescription>{alerts.length} open control-tower alerts</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {Object.entries(byMode).map(([mode, count]) => (
              <div key={mode} className="flex items-center justify-between text-sm border-b border-slate-100 pb-2">
                <span className="uppercase font-medium text-slate-700">{mode}</span>
                <Badge variant="outline">{count} shipments</Badge>
              </div>
            ))}
            {alerts.slice(0, 4).map((a: any, idx: number) => (
              <Alert key={a.id || idx}>
                <AlertTriangle className="h-4 w-4" />
                <AlertTitle>{a.title || a.alertType || 'Control Tower Alert'}</AlertTitle>
                <AlertDescription>{a.message || a.description || 'Monitoring threshold triggered'}</AlertDescription>
              </Alert>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}


export default ControlTowerDashboard;