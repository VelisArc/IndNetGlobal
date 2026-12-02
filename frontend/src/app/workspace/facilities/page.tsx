'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  CalendarCheck,
  ClipboardCheck,
  Construction,
  CreditCard,
  Download,
  Edit,
  Filter,
  Hotel,
  Loader2,
  MapPin,
  Mail,
  Phone,
  Plus,
  Progress as ProgressIcon,
  RefreshCw,
  Search,
  ShieldCheck,
  User,
  UserPlus,
  X,
  Building2,
} from '@/components/icons/lucide-fallback';
import { Toaster, toast } from 'sonner';
import { apiGet, apiPost, apiPut, apiDelete, apiErrorMessage } from '@/lib/api';
import { CompanyProfileGate } from '@/components/company-profile-gate';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs } from '@/components/ui/tabs';
import { Select } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';

const BASE = '/private/facility-management';
const orgId = () => (typeof window !== 'undefined' ? localStorage.getItem('organization_id') ?? '' : '');

type TabId = 'facilities' | 'rooms' | 'desks' | 'visitors' | 'bookings' | 'work-orders' | 'assets' | 'summary' | 'utilisation' | 'maintenance-spend';

interface Facility {
  id: string;
  code: string;
  name: string;
  description?: string | null;
  facility_type: 'office' | 'warehouse' | 'plant' | 'retail' | 'datacenter' | 'other';
  status: 'active' | 'inactive' | 'maintenance' | 'closed';
  city?: string | null;
  state_province?: string | null;
  postal_code?: string | null;
  country?: string | null;
  is_headquarters: boolean;
  total_floor_area?: number | null;
  created_at: string;
}

interface Room {
  id: string;
  facility_id: string;
  code: string;
  name: string;
  room_type: 'meeting' | 'conference' | 'huddle' | 'training' | 'desk' | 'private_office' | 'storage' | 'other';
  status: 'available' | 'occupied' | 'maintenance' | 'out_of_order';
  capacity: number;
  floor_number?: number | null;
  is_bookable: boolean;
  created_at: string;
}

interface Desk {
  id: string;
  room_id: string;
  code: string;
  name: string;
  desk_type: 'dedicated' | 'hot' | 'visitor' | 'accessible';
  status: 'available' | 'assigned' | 'occupied' | 'maintenance';
  assigned_to?: string | null;
  assigned_to_email?: string | null;
  assigned_at?: string | null;
  created_at: string;
}

interface Visitor {
  id: string;
  facility_id: string;
  visitor_code: string;
  full_name: string;
  email: string;
  phone?: string | null;
  visitor_type: 'guest' | 'vendor' | 'candidate' | 'contractor' | 'partner' | 'other';
  company?: string | null;
  host_name?: string | null;
  host_email?: string | null;
  scheduled_at?: string | null;
  expected_duration_minutes?: number | null;
  status: 'scheduled' | 'checked_in' | 'in_meeting' | 'checked_out' | 'cancelled';
  badge_issued: boolean;
  checked_in_at?: string | null;
  checked_out_at?: string | null;
  created_at: string;
}

interface RoomBooking {
  id: string;
  room_id: string;
  facility_id: string;
  title: string;
  purpose?: string | null;
  start_at: string;
  end_at: string;
  booked_by: string;
  booked_by_email: string;
  attendee_count: number;
  status: 'confirmed' | 'cancelled' | 'completed' | 'no_show';
  created_at: string;
}

interface WorkOrder {
  id: string;
  facility_id: string;
  room_id?: string | null;
  desk_id?: string | null;
  work_order_number: string;
  title: string;
  description?: string | null;
  work_order_type: 'maintenance' | 'repair' | 'cleaning' | 'installation' | 'inspection' | 'relocation' | 'other';
  priority: 'low' | 'medium' | 'high' | 'urgent';
  status: 'open' | 'assigned' | 'in_progress' | 'pending_parts' | 'resolved' | 'closed' | 'cancelled';
  assigned_to?: string | null;
  assigned_to_email?: string | null;
  due_at?: string | null;
  estimated_hours?: number | null;
  cost_estimate?: number | null;
  cost_actual?: number | null;
  created_at: string;
}

interface Asset {
  id: string;
  facility_id: string;
  asset_tag: string;
  name: string;
  category?: string | null;
  condition: 'new' | 'good' | 'fair' | 'poor' | 'retired';
  status: 'in_use' | 'available' | 'maintenance' | 'retired' | 'lost';
  purchase_date?: string | null;
  purchase_cost?: number | null;
  warranty_expiry?: string | null;
  assigned_to?: string | null;
  manufacturer?: string | null;
  model?: string | null;
  serial_number?: string | null;
  created_at: string;
}

interface SummaryData {
  organization_id: string;
  facilities: { total: number; active: number };
  rooms: { total: number; bookable: number };
  desks: { total: number; available: number; assigned: number; utilisation_pct: number };
  visitors: { total: number; checked_in: number };
  bookings: { total: number };
  work_orders: { total: number; open: number; overdue: number; compliance_pct: number; avg_resolution_hours: number; estimated_cost_total: number; actual_cost_total: number; cost_variance: number; by_priority: Record<string, number>; by_status: Record<string, number> };
  assets: { total: number; operational: number; faulty: number; under_maintenance: number; availability_pct: number; warranty_expired: number; maintenance_overdue: number; book_value: number };
  generated_at: string;
}

const FACILITY_TYPES = [
  { value: 'office', label: 'Office' },
  { value: 'warehouse', label: 'Warehouse' },
  { value: 'plant', label: 'Plant' },
  { value: 'retail', label: 'Retail' },
  { value: 'datacenter', label: 'Data Center' },
  { value: 'other', label: 'Other' },
];

const FACILITY_STATUSES = [
  { value: 'active', label: 'Active' },
  { value: 'inactive', label: 'Inactive' },
  { value: 'maintenance', label: 'Maintenance' },
  { value: 'closed', label: 'Closed' },
];

const WO_TYPES = ['maintenance', 'repair', 'cleaning', 'installation', 'inspection', 'relocation', 'other'];
const WO_PRIORITIES = ['low', 'medium', 'high', 'urgent'] as const;
const WO_STATUSES = ['open', 'assigned', 'in_progress', 'pending_parts', 'resolved', 'closed', 'cancelled'];
const ASSET_STATUSES = ['in_use', 'available', 'maintenance', 'retired', 'lost'] as const;
const ASSET_CONDITIONS = ['new', 'good', 'fair', 'poor', 'retired'] as const;
const ROOM_TYPES = ['meeting', 'conference', 'huddle', 'training', 'desk', 'private_office', 'storage', 'other'];
const ROOM_STATUSES = ['available', 'occupied', 'maintenance', 'out_of_order'] as const;
const DESK_TYPES = ['dedicated', 'hot', 'visitor', 'accessible'];
const DESK_STATUSES = ['available', 'assigned', 'occupied', 'maintenance'] as const;
const VISITOR_TYPES = ['guest', 'vendor', 'candidate', 'contractor', 'partner', 'other'];
const VISITOR_STATUSES = ['scheduled', 'checked_in', 'in_meeting', 'checked_out', 'cancelled'];

const humanize = (v?: string) => v?.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()) ?? '—';
const formatDate = (v?: string) => { if (!v) return '—'; const d = new Date(v); return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString(); };
const formatDateTime = (v?: string) => { if (!v) return '—'; const d = new Date(v); return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString(); };
const money = (v?: number) => `$${(v ?? 0).toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;

export default function FacilitiesPage() {
  const [tab, setTab] = useState<TabId>('facilities');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Facilities
  const [facilities, setFacilities] = useState<Facility[]>([]);
  const [facilitiesSearch, setFacilitiesSearch] = useState('');
  const [facilitiesFilter, setFacilitiesFilter] = useState<{
    type?: string;
    status?: string;
    isHeadquarters?: boolean;
  }>({});
  const [createFacilityOpen, setCreateFacilityOpen] = useState(false);
  const [newFacility, setNewFacility] = useState({
    code: '',
    name: '',
    description: '',
    type: 'office' as const,
    status: 'active' as const,
  });

  // Rooms
  const [rooms, setRooms] = useState<Room[]>([]);
  const [roomsByFacility, setRoomsByFacility] = useState<Map<string, Room[]>>(new Map());
  const [roomsSearch, setRoomsSearch] = useState('');
  const [roomBookings, setRoomBookings] = useState<RoomBooking[]>([]);

  // Desks
  const [desks, setDesks] = useState<Desk[]>([]);

  // Visitors
  const [visitors, setVisitors] = useState<Visitor[]>([]);

  // Work Orders
  const [workOrders, setWorkOrders] = useState<WorkOrder[]>([]);

  // Assets
  const [assets, setAssets] = useState<Asset[]>([]);

  // Summary
  const [summary, setSummary] = useState<SummaryData | null>(null);

  // Utilisation
  const [utilisation, setUtilisation] = useState<any>(null);

  // Maintenance Spend
  const [maintenanceSpend, setMaintenanceSpend] = useState<any>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      if (tab === 'facilities') {
        const params = new URLSearchParams();
        if (facilitiesSearch) params.set('search', facilitiesSearch);
        if (facilitiesFilter.type) params.set('type', facilitiesFilter.type);
        if (facilitiesFilter.status) params.set('status', facilitiesFilter.status);
        if (facilitiesFilter.isHeadquarters !== undefined) params.set('isHeadquarters', String(facilitiesFilter.isHeadquarters));
        const data = await apiGet(`${BASE}/facilities?${params.toString()}`);
        setFacilities(data.items ?? data);
      } else if (tab === 'rooms') {
        const data = await apiGet(`${BASE}/rooms`);
        setRooms(data.items ?? data);
        const byFac: Map<string, Room[]> = new Map();
        (data.items ?? data).forEach((r: Room) => {
          if (!byFac.has(r.facility_id)) byFac.set(r.facility_id, []);
          byFac.get(r.facility_id)!.push(r);
        });
        setRoomsByFacility(byFac);
      } else if (tab === 'desks') {
        const data = await apiGet(`${BASE}/desks`);
        setDesks(data.items ?? data);
      } else if (tab === 'visitors') {
        const data = await apiGet(`${BASE}/visitors`);
        setVisitors(data.items ?? data);
      } else if (tab === 'bookings') {
        const data = await apiGet(`${BASE}/bookings`);
        setRoomBookings(data.items ?? data);
      } else if (tab === 'work-orders') {
        const data = await apiGet(`${BASE}/work-orders`);
        setWorkOrders(data.items ?? data);
      } else if (tab === 'assets') {
        const data = await apiGet(`${BASE}/assets`);
        setAssets(data.items ?? data);
      } else if (tab === 'summary') {
        const data = await apiGet(`${BASE}/summary`);
        setSummary(data);
      } else if (tab === 'utilisation') {
        const data = await apiGet(`${BASE}/utilisation`);
        setUtilisation(data);
      } else if (tab === 'maintenance-spend') {
        const data = await apiGet(`${BASE}/maintenance-spend`);
        setMaintenanceSpend(data);
      }
    } catch (caught) {
      setError(apiErrorMessage(caught, 'Could not load data.'));
    } finally {
      setLoading(false);
    }
  }, [tab, facilitiesSearch, facilitiesFilter]);

  useEffect(() => { void load(); }, [load]);

  const handleCreateFacility = async () => {
    try {
      await apiPost(`${BASE}/facilities`, newFacility);
      toast.success('Facility created');
      setCreateFacilityOpen(false);
      setNewFacility({ code: '', name: '', description: '', type: 'office', status: 'active' });
      await load();
    } catch (caught) {
      toast.error(apiErrorMessage(caught, 'Could not create facility'));
    }
  };

  const tabs = useMemo(() => [
    { id: 'facilities', label: 'Facilities', icon: Building2 },
    { id: 'rooms', label: 'Rooms', icon: Hotel },
    { id: 'desks', label: 'Desks', icon: Desk },
    { id: 'visitors', label: 'Visitors', icon: UserPlus },
    { id: 'bookings', label: 'Bookings', icon: CalendarCheck },
    { id: 'work-orders', label: 'Work Orders', icon: ClipboardCheck },
    { id: 'assets', label: 'Assets', icon: ShieldCheck },
    { id: 'summary', label: 'Summary', icon: MapPin },
    { id: 'utilisation', label: 'Utilisation', icon: ProgressIcon },
    { id: 'maintenance-spend', label: 'Maintenance Spend', icon: CreditCard },
  ], []);

  return (
    <CompanyProfileGate>
      <div className="space-y-5">
        <Toaster position="top-right" richColors />
        <header className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-lg font-semibold text-slate-900">Facilities Management</h1>
            <p className="mt-1 max-w-3xl text-sm text-slate-500">
              Manage facilities, rooms, desks, visitors, bookings, work orders and assets across your organization.
            </p>
          </div>
          <Button size="sm" variant="outline" onClick={() => void load()} disabled={loading} leftIcon={<RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />}>
            Refresh
          </Button>
        </header>

        {error && (
          <div className="flex items-start gap-2 rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
            <X className="mt-0.5 h-4 w-4 shrink-0" />
            {error}
          </div>
        )}

        <Tabs tabs={tabs} activeTab={tab} onChange={(id) => setTab(id as TabId)} />

        {loading ? (
          <div className="grid gap-3 sm:grid-cols-3">
            <Skeleton variant="card" />
            <Skeleton variant="card" />
            <Skeleton variant="card" />
          </div>
        ) : (
          <>
            {tab === 'facilities' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex gap-2">
                    <Input
                      placeholder="Search by code or name..."
                      value={facilitiesSearch}
                      onChange={(e) => setFacilitiesSearch(e.target.value)}
                      leftIcon={<Search className="h-4 w-4" />}
                    />
                    <Select
                      value={facilitiesFilter.type}
                      onValueChange={(v) => setFacilitiesFilter({ ...facilitiesFilter, type: v })}
                      placeholder="Type"
                      options={[{ value: '', label: 'All Types' }, ...FACILITY_TYPES]}
                    />
                    <Select
                      value={facilitiesFilter.status}
                      onValueChange={(v) => setFacilitiesFilter({ ...facilitiesFilter, status: v })}
                      placeholder="Status"
                      options={[{ value: '', label: 'All Statuses' }, ...FACILITY_STATUSES]}
                    />
                  </div>
                  <Button size="sm" onClick={() => setCreateFacilityOpen(true)} leftIcon={<Plus className="h-3.5 w-3.5" />}>
                    New Facility
                  </Button>
                </div>
                {facilities.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-slate-200 p-10 text-center text-sm text-slate-500">No facilities found.</div>
                ) : (
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {facilities.map((f) => (
                      <Card key={f.id}>
                        <CardContent className="p-4">
                          <div className="flex items-start justify-between">
                            <div>
                              <h3 className="text-sm font-semibold text-slate-900">{f.name}</h3>
                              <p className="mt-1 text-xs text-slate-500">Code: {f.code}</p>
                              {f.city && <p className="text-xs text-slate-500">{f.city}, {f.state_province}</p>}
                            </div>
                            <Badge variant={f.status === 'active' ? 'default' : 'outline'}>{humanize(f.status)}</Badge>
                          </div>
                          <div className="mt-3 flex gap-4 text-xs text-slate-500">
                            <span>Type: {humanize(f.facility_type)}</span>
                            {f.is_headquarters && <span className="text-emerald-600">HQ</span>}
                          </div>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                )}
              </div>
            )}

            {tab === 'rooms' && (
              <div className="space-y-4">
                <div className="flex gap-2">
                  <Input
                    placeholder="Search rooms..."
                    onChange={(e) => setRoomsSearch(e.target.value)}
                    leftIcon={<Search className="h-4 w-4" />}
                  />
                </div>
                {rooms.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-slate-200 p-10 text-center text-sm text-slate-500">No rooms found.</div>
                ) : (
                  <div className="grid gap-4">
                    {rooms.map((r) => (
                      <Card key={r.id}>
                        <CardContent className="p-4">
                          <div className="flex items-start justify-between">
                            <div>
                              <h3 className="text-sm font-semibold text-slate-900">{r.name}</h3>
                              <p className="text-xs text-slate-500">Code: {r.code} | Capacity: {r.capacity}</p>
                            </div>
                            <Badge variant={r.status === 'available' ? 'default' : 'outline'}>{humanize(r.status)}</Badge>
                          </div>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                )}
              </div>
            )}

            {tab === 'desks' && (
              <div className="space-y-4">
                {desks.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-slate-200 p-10 text-center text-sm text-slate-500">No desks found.</div>
                ) : (
                  <div className="grid gap-4">
                    {desks.map((d) => (
                      <Card key={d.id}>
                        <CardContent className="p-4">
                          <div className="flex items-start justify-between">
                            <div>
                              <h3 className="text-sm font-semibold text-slate-900">{d.name}</h3>
                              <p className="text-xs text-slate-500">Code: {d.code}</p>
                              {d.assigned_to && <p className="text-xs text-slate-500">Assigned to: {d.assigned_to}</p>}
                            </div>
                            <Badge variant={d.status === 'available' ? 'default' : 'outline'}>{humanize(d.status)}</Badge>
                          </div>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                )}
              </div>
            )}

            {tab === 'visitors' && (
              <div className="space-y-4">
                {visitors.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-slate-200 p-10 text-center text-sm text-slate-500">No visitors found.</div>
                ) : (
                  <div className="grid gap-4">
                    {visitors.map((v) => (
                      <Card key={v.id}>
                        <CardContent className="p-4">
                          <div className="flex items-start justify-between">
                            <div>
                              <h3 className="text-sm font-semibold text-slate-900">{v.full_name}</h3>
                              <p className="text-xs text-slate-500">{v.company} · {v.visitor_code}</p>
                              <p className="text-xs text-slate-500">{v.host_name} (host)</p>
                            </div>
                            <Badge variant={v.status === 'checked_in' ? 'default' : 'outline'}>{humanize(v.status)}</Badge>
                          </div>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                )}
              </div>
            )}

            {tab === 'bookings' && (
              <div className="space-y-4">
                {roomBookings.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-slate-200 p-10 text-center text-sm text-slate-500">No bookings found.</div>
                ) : (
                  <div className="grid gap-4">
                    {roomBookings.map((b) => (
                      <Card key={b.id}>
                        <CardContent className="p-4">
                          <div className="flex items-start justify-between">
                            <div>
                              <h3 className="text-sm font-semibold text-slate-900">{b.title}</h3>
                              <p className="text-xs text-slate-500">
                                {formatDate(b.start_at)} · {b.attendee_count} attendee(s)
                              </p>
                              <p className="text-xs text-slate-500">Booked by: {b.booked_by}</p>
                            </div>
                            <Badge variant={b.status === 'confirmed' ? 'default' : 'outline'}>{humanize(b.status)}</Badge>
                          </div>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                )}
              </div>
            )}

            {tab === 'work-orders' && (
              <div className="space-y-4">
                {workOrders.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-slate-200 p-10 text-center text-sm text-slate-500">No work orders found.</div>
                ) : (
                  <div className="grid gap-4">
                    {workOrders.map((w) => (
                      <Card key={w.id}>
                        <CardContent className="p-4">
                          <div className="flex items-start justify-between">
                            <div>
                              <h3 className="text-sm font-semibold text-slate-900">{w.title}</h3>
                              <p className="text-xs text-slate-500">{w.work_order_number}</p>
                            </div>
                            <Badge variant={w.status === 'closed' ? 'outline' : 'default'}>{humanize(w.status)}</Badge>
                          </div>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                )}
              </div>
            )}

            {tab === 'assets' && (
              <div className="space-y-4">
                {assets.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-slate-200 p-10 text-center text-sm text-slate-500">No assets found.</div>
                ) : (
                  <div className="grid gap-4">
                    {assets.map((a) => (
                      <Card key={a.id}>
                        <CardContent className="p-4">
                          <div className="flex items-start justify-between">
                            <div>
                              <h3 className="text-sm font-semibold text-slate-900">{a.name}</h3>
                              <p className="text-xs text-slate-500">Tag: {a.asset_tag}</p>
                              {a.manufacturer && <p className="text-xs text-slate-500">{a.manufacturer} · {a.model}</p>}
                            </div>
                            <div className="flex flex-col items-end gap-1">
                              <Badge variant={a.status === 'in_use' ? 'default' : 'outline'}>{humanize(a.status)}</Badge>
                              <Badge variant="outline" className="text-xs">{humanize(a.condition)}</Badge>
                            </div>
                          </div>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                )}
              </div>
            )}

            {tab === 'summary' && summary && (
              <div className="space-y-5">
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <KPICard title="Facilities" value={summary.facilities?.total ?? 0} icon={Building2} />
                  <KPICard title="Rooms" value={summary.rooms?.total ?? 0} icon={Hotel} />
                  <KPICard title="Desks" value={summary.desks?.total ?? 0} icon={User} />
                  <KPICard title="Work Orders Open" value={summary.work_orders?.open ?? 0} icon={ClipboardCheck} />
                </div>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <KPICard title="Available Desks" value={summary.desks?.available ?? 0} icon={User} subValue="of total" />
                  <KPICard title="Check-in Visitors" value={summary.visitors?.checked_in ?? 0} icon={UserPlus} />
                  <KPICard title="Overdue Work Orders" value={summary.work_orders?.overdue ?? 0} icon={Construction} />
                  <KPICard title="Asset Availability" value={`${summary.assets?.availability_pct ?? 0}%`} icon={ShieldCheck} />
                </div>
              </div>
            )}

            {tab === 'utilisation' && utilisation && (
              <div className="space-y-4">
                <Card>
                  <CardHeader><CardTitle>Facility Utilisation</CardTitle></CardHeader>
                  <CardContent>
                    <div className="space-y-3">
                      {utilisation.facilities?.map((f: any) => (
                        <div key={f.facility_id} className="flex items-center justify-between">
                          <div>
                            <p className="text-sm font-semibold text-slate-900">{f.facility_name}</p>
                            <p className="text-xs text-slate-500">{f.rooms} rooms, {f.desks} desks</p>
                          </div>
                          <div className="text-right">
                            <p className="text-lg font-bold text-slate-900">{f.desk_utilisation_pct}%</p>
                            <Progress value={f.desk_utilisation_pct} className="h-2 w-20" />
                          </div>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              </div>
            )}

            {tab === 'maintenance-spend' && maintenanceSpend && (
              <div className="space-y-4">
                <Card>
                  <CardHeader><CardTitle>Maintenance Spend by Facility</CardTitle></CardHeader>
                  <CardContent>
                    <div className="space-y-3">
                      {maintenanceSpend.byFacility?.map((f: any) => (
                        <div key={f.facility_id} className="flex items-center justify-between">
                          <div>
                            <p className="text-sm font-semibold text-slate-900">{f.facility_name}</p>
                            <p className="text-xs text-slate-500">{f.orders} work orders</p>
                          </div>
                          <div className="text-right">
                            <p className="font-semibold text-slate-900">{money(f.estimated)}</p>
                            <p className="text-xs text-slate-500">{money(f.actual)} actual</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              </div>
            )}
          </>
        )}

        {createFacilityOpen && (
          <Dialog
            title="New Facility"
            onClose={() => setCreateFacilityOpen(false)}
            onSubmit={handleCreateFacility}
            busy={false}
          >
            <div className="space-y-3">
              <label className="flex flex-col gap-1">
                <span className="text-xs font-medium text-slate-500">Code</span>
                <Input value={newFacility.code} onChange={(e) => setNewFacility({ ...newFacility, code: e.target.value })} />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-xs font-medium text-slate-500">Name</span>
                <Input value={newFacility.name} onChange={(e) => setNewFacility({ ...newFacility, name: e.target.value })} />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-xs font-medium text-slate-500">Description</span>
                <Input value={newFacility.description} onChange={(e) => setNewFacility({ ...newFacility, description: e.target.value })} />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-xs font-medium text-slate-500">Type</span>
                <Select value={newFacility.type} onValueChange={(v) => setNewFacility({ ...newFacility, type: v as any })} options={FACILITY_TYPES} />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-xs font-medium text-slate-500">Status</span>
                <Select value={newFacility.status} onValueChange={(v) => setNewFacility({ ...newFacility, status: v as any })} options={FACILITY_STATUSES} />
              </label>
            </div>
          </Dialog>
        )}

        <p className="text-[11px] text-slate-400">
          Facilities Management provides workplace services including room booking, desk allocation, visitor management, and maintenance work orders.
        </p>
      </div>
    </CompanyProfileGate>
  );
}

function KPICard({ title, value, change, icon: Icon, trend, subValue }: {
  title: string;
  value: string | number;
  change?: { value: number; label: string };
  icon: React.ComponentType<{ className?: string }>;
  trend?: 'up' | 'down' | 'neutral';
  subValue?: string;
}) {
  return (
    <Card>
      <CardContent className="p-4">
        <div className="flex items-start justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">{title}</p>
            <p className="mt-1 text-2xl font-bold text-slate-900">{typeof value === 'number' && value >= 100 ? `${Math.round(value)}` : value}{subValue ? ` ${subValue}` : ''}</p>
            {change && (
              <div className="mt-2 flex items-center gap-1">
                <span className={`text-sm font-medium ${trend === 'up' ? 'text-emerald-600' : trend === 'down' ? 'text-rose-600' : 'text-slate-500'}`}>
                  {trend === 'up' ? '+↑' : trend === 'down' ? '↓' : ''}{change.value > 0 ? '+' : ''}{Math.abs(change.value).toFixed(1)}%{change.label}
                </span>
              </div>
            )}
          </div>
          <div className="p-2 rounded-lg bg-slate-100"><Icon className="h-5 w-5 text-slate-600" /></div>
        </div>
      </CardContent>
    </Card>
  );
}

function Desk({ className }: { className?: string }) {
  return <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="6" height="6" /><rect x="15" y="3" width="6" height="6" /><rect x="3" y="15" width="6" height="6" /><rect x="15" y="15" width="6" height="6" /><line x1="3" y1="9" x2="9" y2="9" /><line x1="3" y1="21" x2="9" y2="21" /><line x1="9" y1="3" x2="9" y2="9" /><line x1="21" y1="9" x2="15" y2="9" /><line x1="21" y1="21" x2="15" y2="21" /><line x1="15" y1="9" x2="15" y2="21" /></svg>;
}

function Progress({ value, className }: { value?: number; className?: string }) {
  const pct = Math.min(100, Math.max(0, value ?? 0));
  return (
    <div className={`h-2 w-20 overflow-hidden rounded bg-slate-200 ${className}`}>
      <div className="h-full bg-slate-900" style={{ width: `${pct}%` }} />
    </div>
  );
}