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
  const [filters, setFilters] = useState<ControlTowerFilters>({});
  const [viewMode, setViewMode] = useState<'list' | 'analytics'>('list');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Simulate API call
    const loadData = async () => {
      setLoading(true);
      // In production, call: const data = await controlTowerAPI.getShipments(filters);
      setShipments(MOCK_SHIPMENTS);
      setLoading(false);
    };

    loadData();
  }, [filters]);

  const filteredShipments = shipments.filter(s => {
    if (filters.status?.length && !filters.status.includes(s.status)) return false;
    if (filters.mode?.length && !filters.mode.includes(s.mode)) return false;
    if (filters.search) {
      const search = filters.search.toLowerCase();
      if (!s.trackingNumber.toLowerCase().includes(search)) return false;
    }
    return true;
  });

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
              <p className="text-sm text-slate-500">Real-time visibility, risk intelligence & predictive analytics</p>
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
              <Switch checked={true} onCheckedChange={() => {}} />
              <span className="text-xs text-slate-500">Auto-refresh</span>
            </div>

            <Button variant="outline" size="sm">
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
          <KPICard title="On-Time Delivery" value={87.5} unit="%" trend={2.3} />
          <KPICard title="Avg Transit" value={12.3} unit="days" trend={-0.8} inverse />
          <KPICard title="Cost/Shipment" value={3.42} unit="k$" trend={1.2} inverse />
          <KPICard title="Exception Rate" value={8.7} unit="%" trend={-1.5} inverse />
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
            <AnalyticsView />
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

function AnalyticsView() {
  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Control Tower Analytics</CardTitle>
          <CardDescription>Performance metrics and risk indicators</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="h-64 bg-white rounded border flex items-center justify-center">
            <BarChart3 className="w-12 h-12 text-slate-300" />
            <span className="ml-3 text-slate-500">Analytics visualization</span>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}


export default ControlTowerDashboard;