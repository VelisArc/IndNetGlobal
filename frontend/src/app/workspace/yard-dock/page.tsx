'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  RefreshCw,
  Warehouse,
  Truck,
  DoorOpen,
  MapPin,
  CalendarClock,
  AlertTriangle,
  Plus,
  Loader2,
  CheckCircle2,
  Timer,
} from '@/components/icons/lucide-fallback';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { Toaster, toast } from 'sonner';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Modal, ModalHeader, ModalTitle, ModalContent, ModalFooter } from '@/components/ui/modal';
import { apiErrorMessage } from '@/lib/api';
import {
  yardDockApi,
  type YardDockSummary,
  type DockDoor,
  type YardSpot,
  type DockAppointment,
  type YardCheckIn,
  type YardMove,
  type DetentionEvent,
} from '@/lib/yard-dock';

const DOOR_TYPES = ['dock_leveler', 'drive_in', 'rail', 'cross_dock', 'bulk'];
const DOOR_STATUSES = ['available', 'occupied', 'maintenance', 'blocked'];
const SPOT_TYPES = ['dry', 'refrigerated', 'hazmat', 'oversize', 'staging'];
const SPOT_STATUSES = ['available', 'occupied', 'reserved', 'blocked'];
const APPOINTMENT_STATUSES = [
  'requested',
  'confirmed',
  'checked_in',
  'at_door',
  'completed',
  'no_show',
  'cancelled',
  'rescheduled',
];
const DIRECTIONS = ['inbound', 'outbound'];
const PRIORITIES = ['low', 'medium', 'high', 'critical'];
const CHECK_IN_STATUSES = ['on_yard', 'at_door', 'departed', 'detained'];
const MOVE_TYPES = ['spot_to_spot', 'drop', 'hook', 'live_load'];
const MOVE_STATUSES = ['requested', 'assigned', 'in_progress', 'completed', 'cancelled'];
const DETENTION_STATUSES = ['pending', 'approved', 'invoiced', 'waived', 'disputed', 'paid'];

type Tab = 'board' | 'doors' | 'spots' | 'appointments' | 'checkins' | 'moves' | 'detentions';

const TABS: Array<{ key: Tab; label: string }> = [
  { key: 'board', label: 'Board' },
  { key: 'doors', label: 'Doors' },
  { key: 'spots', label: 'Yard Spots' },
  { key: 'appointments', label: 'Appointments' },
  { key: 'checkins', label: 'Check-ins' },
  { key: 'moves', label: 'Moves' },
  { key: 'detentions', label: 'Detention' },
];

function fmtDate(value?: string | null): string {
  if (!value) return '—';
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? String(value) : d.toLocaleString();
}

function fmtMinutes(minutes?: number | null): string {
  const value = Number(minutes) || 0;
  if (value <= 0) return '0m';
  const hours = Math.floor(value / 60);
  const mins = Math.round(value % 60);
  if (hours <= 0) return `${mins}m`;
  if (mins <= 0) return `${hours}h`;
  return `${hours}h ${mins}m`;
}

function fmtMoney(value?: number | null, currency = 'INR'): string {
  const amount = Number(value) || 0;
  try {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: currency || 'INR',
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${amount.toFixed(2)} ${currency}`;
  }
}

function statusVariant(status: string): 'default' | 'secondary' | 'destructive' | 'outline' {
  if (['available', 'completed', 'approved', 'paid', 'departed', 'active'].includes(status)) return 'default';
  if (['occupied', 'at_door', 'on_yard', 'in_progress', 'assigned', 'confirmed', 'checked_in'].includes(status))
    return 'secondary';
  if (['blocked', 'detained', 'no_show', 'disputed', 'cancelled', 'failed'].includes(status)) return 'destructive';
  return 'outline';
}

export default function YardDockPage() {
  const [tab, setTab] = useState<Tab>('board');
  const [loading, setLoading] = useState(true);
  const [summary, setSummary] = useState<YardDockSummary | null>(null);
  const [doors, setDoors] = useState<DockDoor[]>([]);
  const [spots, setSpots] = useState<YardSpot[]>([]);
  const [appointments, setAppointments] = useState<DockAppointment[]>([]);
  const [checkIns, setCheckIns] = useState<YardCheckIn[]>([]);
  const [moves, setMoves] = useState<YardMove[]>([]);
  const [detentions, setDetentions] = useState<DetentionEvent[]>([]);

  const [busy, setBusy] = useState<string | null>(null);
  const [doorOpen, setDoorOpen] = useState(false);
  const [spotOpen, setSpotOpen] = useState(false);
  const [appointmentOpen, setAppointmentOpen] = useState(false);
  const [checkInOpen, setCheckInOpen] = useState(false);
  const [moveOpen, setMoveOpen] = useState(false);
  const [detentionOpen, setDetentionOpen] = useState(false);

  const [doorForm, setDoorForm] = useState<any>({
    warehouse_id: '',
    code: '',
    name: '',
    door_type: 'dock_leveler',
    supports_cold_chain: false,
    max_trailer_length_ft: 45,
    temperature_zone: '',
  });
  const [spotForm, setSpotForm] = useState<any>({
    warehouse_id: '',
    code: '',
    zone: '',
    spot_type: 'dry',
    supports_cold_chain: false,
    max_trailer_length_ft: 45,
  });
  const [appointmentForm, setAppointmentForm] = useState<any>({
    warehouse_id: '',
    door_id: '',
    carrier: '',
    carrier_code: '',
    direction: 'inbound',
    bol_number: '',
    po_number: '',
    trailer_no: '',
    driver_name: '',
    driver_phone: '',
    window_start: '',
    window_end: '',
    priority: 'medium',
  });
  const [checkInForm, setCheckInForm] = useState<any>({
    warehouse_id: '',
    appointment_id: '',
    trailer_no: '',
    chassis_no: '',
    seal_no: '',
    driver_name: '',
    carrier: '',
    direction: 'inbound',
  });
  const [moveForm, setMoveForm] = useState<any>({
    warehouse_id: '',
    check_in_id: '',
    trailer_no: '',
    from_spot_id: '',
    to_spot_id: '',
    move_type: 'spot_to_spot',
    reason: '',
  });
  const [detentionForm, setDetentionForm] = useState<any>({
    warehouse_id: '',
    carrier: '',
    trailer_no: '',
    container_no: '',
    bol_number: '',
    free_time_hours: 2,
    billable_hours: 0,
    minimum_hours: 1,
    rate: 0,
    currency: 'INR',
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [s, d, sp, a, ci, mv, dt] = await Promise.all([
        yardDockApi.summary(),
        yardDockApi.listDoors(),
        yardDockApi.listSpots(),
        yardDockApi.listAppointments(),
        yardDockApi.listCheckIns(),
        yardDockApi.listMoves(),
        yardDockApi.listDetentions(),
      ]);
      setSummary(s);
      setDoors(d ?? []);
      setSpots(sp ?? []);
      setAppointments(a ?? []);
      setCheckIns(ci ?? []);
      setMoves(mv ?? []);
      setDetentions(dt ?? []);
    } catch (err: any) {
      toast.error(apiErrorMessage(err, 'Failed to load yard & dock data'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const run = useCallback(
    async (key: string, action: () => Promise<any>, successMessage: string) => {
      setBusy(key);
      try {
        await action();
        await load();
        toast.success(successMessage);
      } catch (err: any) {
        toast.error(apiErrorMessage(err, 'Action failed'));
      } finally {
        setBusy(null);
      }
    },
    [load],
  );

  const handleCreateDoor = () =>
    run('door', () => yardDockApi.createDoor(doorForm), 'Dock door created').finally(() =>
      setDoorOpen(false),
    );

  const handleCreateSpot = () =>
    run('spot', () => yardDockApi.createSpot(spotForm), 'Yard spot created').finally(() =>
      setSpotOpen(false),
    );

  const handleCreateAppointment = () =>
    run(
      'appointment',
      () => yardDockApi.createAppointment(appointmentForm),
      'Appointment requested',
    ).finally(() => setAppointmentOpen(false));

  const handleCreateCheckIn = () =>
    run('checkin', () => yardDockApi.createCheckIn(checkInForm), 'Trailer checked in').finally(() =>
      setCheckInOpen(false),
    );

  const handleCreateMove = () =>
    run('move', () => yardDockApi.createMove(moveForm), 'Yard move requested').finally(() =>
      setMoveOpen(false),
    );

  const handleCreateDetention = () =>
    run('detention', () => yardDockApi.createDetention(detentionForm), 'Detention event raised').finally(
      () => setDetentionOpen(false),
    );

  const handleDoorStatus = (door: DockDoor, status: string) =>
    run(`door-status-${door.id}`, () => yardDockApi.setDoorStatus(door.id, { status }), `Door set to ${status}`);

  const handleSpotStatus = (spot: YardSpot, status: string) =>
    run(`spot-status-${spot.id}`, () => yardDockApi.setSpotStatus(spot.id, { status }), `Spot set to ${status}`);

  const handleAppointmentStatus = (appointment: DockAppointment, status: string) =>
    run(
      `appt-status-${appointment.id}`,
      () => yardDockApi.setAppointmentStatus(appointment.id, { status }),
      `Appointment ${status}`,
    );

  const handleAssignDoor = (appointment: DockAppointment, doorId: string) =>
    run(
      `appt-door-${appointment.id}`,
      () => yardDockApi.assignDoor(appointment.id, { door_id: doorId || null }),
      'Door assignment saved',
    );

  const handleAssignSpot = (checkIn: YardCheckIn, spotId: string) =>
    run(
      `ci-spot-${checkIn.id}`,
      () => yardDockApi.assignSpot(checkIn.id, { spot_id: spotId || null }),
      'Spot assignment saved',
    );

  const handleCheckOut = (checkIn: YardCheckIn) =>
    run(`ci-out-${checkIn.id}`, () => yardDockApi.checkOut(checkIn.id), 'Trailer checked out');

  const handleMoveStatus = (move: YardMove, status: string) =>
    run(`move-status-${move.id}`, () => yardDockApi.setMoveStatus(move.id, { status }), `Move ${status}`);

  const handleDetentionStatus = (event: DetentionEvent, status: string) =>
    run(
      `det-status-${event.id}`,
      () => yardDockApi.setDetentionStatus(event.id, { status }),
      `Detention ${status}`,
    );

  const handleRefreshDwell = () =>
    run('dwell', () => yardDockApi.refreshDwell({}), 'Dwell clocks refreshed');

  if (loading) {
    return (
      <div className="p-6 space-y-4">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6">
      <Toaster />
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <Warehouse className="h-6 w-6" /> Yard & Dock Scheduling
          </h1>
          <p className="text-sm text-muted-foreground">
            Dock doors, yard spots, carrier appointments, trailer check-ins, yard moves and detention exposure.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={handleRefreshDwell} disabled={busy === 'dwell'}>
            <Timer className="h-4 w-4 mr-2" /> Refresh dwell
          </Button>
          <Button variant="outline" onClick={load}>
            <RefreshCw className="h-4 w-4 mr-2" /> Refresh
          </Button>
        </div>
      </div>

      {summary && (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <Card>
              <CardContent className="p-4">
                <div className="text-xs text-muted-foreground">Yard occupancy</div>
                <div className="text-2xl font-bold">{summary.yard_occupancy_pct ?? 0}%</div>
                <div className="text-xs text-muted-foreground">
                  {summary.occupied_spots ?? 0} / {summary.total_spots ?? 0} spots
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="text-xs text-muted-foreground">Door utilisation</div>
                <div className="text-2xl font-bold">{summary.door_utilization_pct ?? 0}%</div>
                <div className="text-xs text-muted-foreground">
                  {fmtMinutes(summary.occupied_minutes)} of {fmtMinutes(summary.scheduled_minutes)}
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="text-xs text-muted-foreground">Average dwell</div>
                <div className="text-2xl font-bold">{fmtMinutes(summary.average_dwell_minutes)}</div>
                <div className="text-xs text-muted-foreground">
                  {summary.trailers_over_dwell_limit ?? 0} over limit
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="text-xs text-muted-foreground">No-show rate</div>
                <div className="text-2xl font-bold">{summary.no_show_rate ?? 0}%</div>
                <div className="text-xs text-muted-foreground">last {summary.window_days ?? 7} days</div>
              </CardContent>
            </Card>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <Card>
              <CardContent className="p-4">
                <div className="text-xs text-muted-foreground">Detention exposure</div>
                <div className="text-2xl font-bold">
                  {fmtMoney(summary.detention_exposure?.total_exposure)}
                </div>
                <div className="text-xs text-muted-foreground">
                  {summary.detention_exposure?.event_count ?? 0} events ·{' '}
                  {summary.detention_exposure?.billable_hours ?? 0}h billable
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="text-xs text-muted-foreground">Pending approval</div>
                <div className="text-2xl font-bold">
                  {fmtMoney(summary.detention_exposure?.pending_exposure)}
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="text-xs text-muted-foreground">Trailers on yard</div>
                <div className="text-2xl font-bold">
                  {summary.check_in_status_counts?.on_yard ?? 0}
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="text-xs text-muted-foreground">Open appointments</div>
                <div className="text-2xl font-bold">
                  {(summary.appointment_status_counts?.requested ?? 0) +
                    (summary.appointment_status_counts?.confirmed ?? 0)}
                </div>
              </CardContent>
            </Card>
          </div>

          {Array.isArray(summary.dwell_buckets) && summary.dwell_buckets.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>Dwell distribution</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
                  {summary.dwell_buckets.map((bucket) => (
                    <div key={bucket.bucket} className="rounded border p-3">
                      <div className="text-xs text-muted-foreground">
                        {bucket.bucket.replace(/_/g, ' ')}
                      </div>
                      <div className="text-xl font-semibold">{bucket.count}</div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}

          {Array.isArray(summary.upcoming_appointments) && summary.upcoming_appointments.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <CalendarClock className="h-4 w-4" /> Upcoming appointments (24h)
                </CardTitle>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Number</TableHead>
                      <TableHead>Carrier</TableHead>
                      <TableHead>Direction</TableHead>
                      <TableHead>Window</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {summary.upcoming_appointments.map((row) => (
                      <TableRow key={row.id}>
                        <TableCell className="font-medium">{row.appointment_number}</TableCell>
                        <TableCell>{row.carrier || '—'}</TableCell>
                        <TableCell>{row.direction}</TableCell>
                        <TableCell>
                          {fmtDate(row.window_start)} → {fmtDate(row.window_end)}
                        </TableCell>
                        <TableCell>
                          <Badge variant={statusVariant(row.status)}>{row.status}</Badge>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          )}
        </>
      )}

      <div className="flex gap-2 flex-wrap">
        {TABS.map((item) => (
          <Button
            key={item.key}
            variant={tab === item.key ? 'default' : 'outline'}
            size="sm"
            onClick={() => setTab(item.key)}
          >
            {item.label}
          </Button>
        ))}
      </div>

      {tab === 'doors' && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <DoorOpen className="h-4 w-4" /> Dock Doors
            </CardTitle>
            <Button size="sm" onClick={() => setDoorOpen(true)}>
              <Plus className="h-4 w-4 mr-1" /> New Door
            </Button>
          </CardHeader>
          <CardContent>
            {doors.length === 0 ? (
              <EmptyState title="No dock doors" description="Register a door to start scheduling appointments." />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Code</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Cold chain</TableHead>
                    <TableHead>Max trailer</TableHead>
                    <TableHead>Trailer</TableHead>
                    <TableHead>Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {doors.map((door) => (
                    <TableRow key={door.id}>
                      <TableCell className="font-medium">{door.code}</TableCell>
                      <TableCell>{door.door_type}</TableCell>
                      <TableCell>
                        <Badge variant={statusVariant(door.status)}>{door.status}</Badge>
                      </TableCell>
                      <TableCell>{door.supports_cold_chain ? 'Yes' : 'No'}</TableCell>
                      <TableCell>{door.max_trailer_length_ft} ft</TableCell>
                      <TableCell>{door.trailer_no || '—'}</TableCell>
                      <TableCell>
                        <select
                          className="border rounded p-1 text-xs"
                          value={door.status}
                          disabled={busy === `door-status-${door.id}`}
                          onChange={(e) => handleDoorStatus(door, e.target.value)}
                        >
                          {DOOR_STATUSES.map((s) => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          ))}
                        </select>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      )}

      {tab === 'spots' && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <MapPin className="h-4 w-4" /> Yard Spots
            </CardTitle>
            <Button size="sm" onClick={() => setSpotOpen(true)}>
              <Plus className="h-4 w-4 mr-1" /> New Spot
            </Button>
          </CardHeader>
          <CardContent>
            {spots.length === 0 ? (
              <EmptyState title="No yard spots" description="Define yard positions to place arriving trailers." />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Code</TableHead>
                    <TableHead>Zone</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Trailer</TableHead>
                    <TableHead>Occupied since</TableHead>
                    <TableHead>Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {spots.map((spot) => (
                    <TableRow key={spot.id}>
                      <TableCell className="font-medium">{spot.code}</TableCell>
                      <TableCell>{spot.zone || '—'}</TableCell>
                      <TableCell>{spot.spot_type}</TableCell>
                      <TableCell>
                        <Badge variant={statusVariant(spot.status)}>{spot.status}</Badge>
                      </TableCell>
                      <TableCell>{spot.trailer_no || '—'}</TableCell>
                      <TableCell>{fmtDate(spot.occupied_since)}</TableCell>
                      <TableCell>
                        <select
                          className="border rounded p-1 text-xs"
                          value={spot.status}
                          disabled={busy === `spot-status-${spot.id}`}
                          onChange={(e) => handleSpotStatus(spot, e.target.value)}
                        >
                          {SPOT_STATUSES.map((s) => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          ))}
                        </select>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      )}

      {tab === 'appointments' && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <CalendarClock className="h-4 w-4" /> Carrier Appointments
            </CardTitle>
            <Button size="sm" onClick={() => setAppointmentOpen(true)}>
              <Plus className="h-4 w-4 mr-1" /> New Appointment
            </Button>
          </CardHeader>
          <CardContent>
            {appointments.length === 0 ? (
              <EmptyState title="No appointments" description="Book a carrier slot against a dock door." />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Number</TableHead>
                    <TableHead>Carrier</TableHead>
                    <TableHead>Direction</TableHead>
                    <TableHead>Priority</TableHead>
                    <TableHead>Window</TableHead>
                    <TableHead>Door</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {appointments.map((appointment) => (
                    <TableRow key={appointment.id}>
                      <TableCell className="font-medium">{appointment.appointment_number}</TableCell>
                      <TableCell>{appointment.carrier || '—'}</TableCell>
                      <TableCell>{appointment.direction}</TableCell>
                      <TableCell>
                        <Badge variant={appointment.priority === 'critical' ? 'destructive' : 'outline'}>
                          {appointment.priority}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        {fmtDate(appointment.window_start)} → {fmtDate(appointment.window_end)}
                      </TableCell>
                      <TableCell>
                        <select
                          className="border rounded p-1 text-xs"
                          value={appointment.door_id ?? ''}
                          disabled={busy === `appt-door-${appointment.id}`}
                          onChange={(e) => handleAssignDoor(appointment, e.target.value)}
                        >
                          <option value="">Unassigned</option>
                          {doors.map((door) => (
                            <option key={door.id} value={door.id}>
                              {door.code}
                            </option>
                          ))}
                        </select>
                      </TableCell>
                      <TableCell>
                        <Badge variant={statusVariant(appointment.status)}>{appointment.status}</Badge>
                      </TableCell>
                      <TableCell>
                        <select
                          className="border rounded p-1 text-xs"
                          value={appointment.status}
                          disabled={busy === `appt-status-${appointment.id}`}
                          onChange={(e) => handleAppointmentStatus(appointment, e.target.value)}
                        >
                          {APPOINTMENT_STATUSES.map((s) => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          ))}
                        </select>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      )}

      {tab === 'checkins' && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <Truck className="h-4 w-4" /> Trailer Check-ins
            </CardTitle>
            <Button size="sm" onClick={() => setCheckInOpen(true)}>
              <Plus className="h-4 w-4 mr-1" /> Check In
            </Button>
          </CardHeader>
          <CardContent>
            {checkIns.length === 0 ? (
              <EmptyState title="No check-ins" description="Record an arriving trailer to begin dwell tracking." />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Number</TableHead>
                    <TableHead>Trailer</TableHead>
                    <TableHead>Carrier</TableHead>
                    <TableHead>Direction</TableHead>
                    <TableHead>Checked in</TableHead>
                    <TableHead>Dwell</TableHead>
                    <TableHead>Spot</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {checkIns.map((checkIn) => (
                    <TableRow key={checkIn.id}>
                      <TableCell className="font-medium">{checkIn.check_in_number}</TableCell>
                      <TableCell>{checkIn.trailer_no || '—'}</TableCell>
                      <TableCell>{checkIn.carrier || '—'}</TableCell>
                      <TableCell>{checkIn.direction}</TableCell>
                      <TableCell>{fmtDate(checkIn.check_in_at)}</TableCell>
                      <TableCell>
                        <span
                          className={
                            checkIn.detention_flag ? 'text-destructive font-medium' : undefined
                          }
                        >
                          {fmtMinutes(checkIn.dwell_minutes)}
                        </span>
                      </TableCell>
                      <TableCell>
                        <select
                          className="border rounded p-1 text-xs"
                          value={checkIn.assigned_spot_id ?? ''}
                          disabled={busy === `ci-spot-${checkIn.id}`}
                          onChange={(e) => handleAssignSpot(checkIn, e.target.value)}
                        >
                          <option value="">Unassigned</option>
                          {spots.map((spot) => (
                            <option key={spot.id} value={spot.id}>
                              {spot.code}
                            </option>
                          ))}
                        </select>
                      </TableCell>
                      <TableCell>
                        <Badge variant={statusVariant(checkIn.status)}>{checkIn.status}</Badge>
                      </TableCell>
                      <TableCell>
                        {checkIn.status !== 'departed' && (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={busy === `ci-out-${checkIn.id}`}
                            onClick={() => handleCheckOut(checkIn)}
                          >
                            Check out
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      )}

      {tab === 'moves' && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Yard Moves</CardTitle>
            <Button size="sm" onClick={() => setMoveOpen(true)}>
              <Plus className="h-4 w-4 mr-1" /> Request Move
            </Button>
          </CardHeader>
          <CardContent>
            {moves.length === 0 ? (
              <EmptyState title="No yard moves" description="Request a trailer move to protect dwell time." />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Number</TableHead>
                    <TableHead>Trailer</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>From</TableHead>
                    <TableHead>To</TableHead>
                    <TableHead>Dwell avoided</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {moves.map((move) => (
                    <TableRow key={move.id}>
                      <TableCell className="font-medium">{move.move_number}</TableCell>
                      <TableCell>{move.trailer_no || '—'}</TableCell>
                      <TableCell>{move.move_type}</TableCell>
                      <TableCell>{move.from_spot_code || '—'}</TableCell>
                      <TableCell>{move.to_spot_code || '—'}</TableCell>
                      <TableCell>{fmtMinutes(move.dwell_avoided_minutes)}</TableCell>
                      <TableCell>
                        <Badge variant={statusVariant(move.status)}>{move.status}</Badge>
                      </TableCell>
                      <TableCell>
                        <select
                          className="border rounded p-1 text-xs"
                          value={move.status}
                          disabled={busy === `move-status-${move.id}`}
                          onChange={(e) => handleMoveStatus(move, e.target.value)}
                        >
                          {MOVE_STATUSES.map((s) => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          ))}
                        </select>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      )}

      {tab === 'detentions' && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4" /> Detention Events
            </CardTitle>
            <Button size="sm" onClick={() => setDetentionOpen(true)}>
              <Plus className="h-4 w-4 mr-1" /> Raise Event
            </Button>
          </CardHeader>
          <CardContent>
            {detentions.length === 0 ? (
              <EmptyState title="No detention events" description="Free-time overruns will appear here for review." />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Number</TableHead>
                    <TableHead>Carrier</TableHead>
                    <TableHead>Trailer</TableHead>
                    <TableHead>Billable</TableHead>
                    <TableHead>Amount</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {detentions.map((event) => (
                    <TableRow key={event.id}>
                      <TableCell className="font-medium">{event.detention_number}</TableCell>
                      <TableCell>{event.carrier || '—'}</TableCell>
                      <TableCell>{event.trailer_no || '—'}</TableCell>
                      <TableCell>{fmtMinutes(event.billable_hours * 60)}</TableCell>
                      <TableCell>{fmtMoney(event.amount, event.currency)}</TableCell>
                      <TableCell>
                        <Badge variant={statusVariant(event.status)}>{event.status}</Badge>
                      </TableCell>
                      <TableCell>
                        <select
                          className="border rounded p-1 text-xs"
                          value={event.status}
                          disabled={busy === `det-status-${event.id}`}
                          onChange={(e) => handleDetentionStatus(event, e.target.value)}
                        >
                          {DETENTION_STATUSES.map((s) => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          ))}
                        </select>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      )}

      {/* Door modal */}
      <Modal open={doorOpen} onOpenChange={setDoorOpen}>
        <ModalHeader>
          <ModalTitle>New Dock Door</ModalTitle>
        </ModalHeader>
        <ModalContent className="space-y-3">
          <Input
            placeholder="Warehouse id"
            value={doorForm.warehouse_id}
            onChange={(e) => setDoorForm({ ...doorForm, warehouse_id: e.target.value })}
          />
          <Input
            placeholder="Door code"
            value={doorForm.code}
            onChange={(e) => setDoorForm({ ...doorForm, code: e.target.value })}
          />
          <Input
            placeholder="Name"
            value={doorForm.name}
            onChange={(e) => setDoorForm({ ...doorForm, name: e.target.value })}
          />
          <select
            className="w-full border rounded p-2"
            value={doorForm.door_type}
            onChange={(e) => setDoorForm({ ...doorForm, door_type: e.target.value })}
          >
            {DOOR_TYPES.map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
          <Input
            type="number"
            placeholder="Max trailer length (ft)"
            value={doorForm.max_trailer_length_ft}
            onChange={(e) => setDoorForm({ ...doorForm, max_trailer_length_ft: e.target.value })}
          />
          <Input
            placeholder="Temperature zone (optional)"
            value={doorForm.temperature_zone}
            onChange={(e) => setDoorForm({ ...doorForm, temperature_zone: e.target.value })}
          />
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={!!doorForm.supports_cold_chain}
              onChange={(e) => setDoorForm({ ...doorForm, supports_cold_chain: e.target.checked })}
            />
            Supports cold chain
          </label>
        </ModalContent>
        <ModalFooter>
          <Button variant="outline" onClick={() => setDoorOpen(false)}>
            Cancel
          </Button>
          <Button onClick={handleCreateDoor} disabled={busy === 'door'}>
            {busy === 'door' && <Loader2 className="h-4 w-4 mr-2 animate-spin" />} Create
          </Button>
        </ModalFooter>
      </Modal>

      {/* Spot modal */}
      <Modal open={spotOpen} onOpenChange={setSpotOpen}>
        <ModalHeader>
          <ModalTitle>New Yard Spot</ModalTitle>
        </ModalHeader>
        <ModalContent className="space-y-3">
          <Input
            placeholder="Warehouse id"
            value={spotForm.warehouse_id}
            onChange={(e) => setSpotForm({ ...spotForm, warehouse_id: e.target.value })}
          />
          <Input
            placeholder="Spot code"
            value={spotForm.code}
            onChange={(e) => setSpotForm({ ...spotForm, code: e.target.value })}
          />
          <Input
            placeholder="Zone"
            value={spotForm.zone}
            onChange={(e) => setSpotForm({ ...spotForm, zone: e.target.value })}
          />
          <select
            className="w-full border rounded p-2"
            value={spotForm.spot_type}
            onChange={(e) => setSpotForm({ ...spotForm, spot_type: e.target.value })}
          >
            {SPOT_TYPES.map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
          <Input
            type="number"
            placeholder="Max trailer length (ft)"
            value={spotForm.max_trailer_length_ft}
            onChange={(e) => setSpotForm({ ...spotForm, max_trailer_length_ft: e.target.value })}
          />
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={!!spotForm.supports_cold_chain}
              onChange={(e) => setSpotForm({ ...spotForm, supports_cold_chain: e.target.checked })}
            />
            Supports cold chain
          </label>
        </ModalContent>
        <ModalFooter>
          <Button variant="outline" onClick={() => setSpotOpen(false)}>
            Cancel
          </Button>
          <Button onClick={handleCreateSpot} disabled={busy === 'spot'}>
            {busy === 'spot' && <Loader2 className="h-4 w-4 mr-2 animate-spin" />} Create
          </Button>
        </ModalFooter>
      </Modal>

      {/* Appointment modal */}
      <Modal open={appointmentOpen} onOpenChange={setAppointmentOpen}>
        <ModalHeader>
          <ModalTitle>New Carrier Appointment</ModalTitle>
        </ModalHeader>
        <ModalContent className="space-y-3">
          <Input
            placeholder="Warehouse id"
            value={appointmentForm.warehouse_id}
            onChange={(e) => setAppointmentForm({ ...appointmentForm, warehouse_id: e.target.value })}
          />
          <select
            className="w-full border rounded p-2"
            value={appointmentForm.door_id}
            onChange={(e) => setAppointmentForm({ ...appointmentForm, door_id: e.target.value })}
          >
            <option value="">Door (optional)</option>
            {doors.map((door) => (
              <option key={door.id} value={door.id}>
                {door.code}
              </option>
            ))}
          </select>
          <Input
            placeholder="Carrier"
            value={appointmentForm.carrier}
            onChange={(e) => setAppointmentForm({ ...appointmentForm, carrier: e.target.value })}
          />
          <Input
            placeholder="Carrier code"
            value={appointmentForm.carrier_code}
            onChange={(e) => setAppointmentForm({ ...appointmentForm, carrier_code: e.target.value })}
          />
          <select
            className="w-full border rounded p-2"
            value={appointmentForm.direction}
            onChange={(e) => setAppointmentForm({ ...appointmentForm, direction: e.target.value })}
          >
            {DIRECTIONS.map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
          <Input
            placeholder="BOL number"
            value={appointmentForm.bol_number}
            onChange={(e) => setAppointmentForm({ ...appointmentForm, bol_number: e.target.value })}
          />
          <Input
            placeholder="PO number"
            value={appointmentForm.po_number}
            onChange={(e) => setAppointmentForm({ ...appointmentForm, po_number: e.target.value })}
          />
          <Input
            placeholder="Trailer number"
            value={appointmentForm.trailer_no}
            onChange={(e) => setAppointmentForm({ ...appointmentForm, trailer_no: e.target.value })}
          />
          <Input
            placeholder="Driver name"
            value={appointmentForm.driver_name}
            onChange={(e) => setAppointmentForm({ ...appointmentForm, driver_name: e.target.value })}
          />
          <Input
            placeholder="Driver phone"
            value={appointmentForm.driver_phone}
            onChange={(e) => setAppointmentForm({ ...appointmentForm, driver_phone: e.target.value })}
          />
          <label className="text-xs text-muted-foreground">Window start</label>
          <Input
            type="datetime-local"
            value={appointmentForm.window_start}
            onChange={(e) => setAppointmentForm({ ...appointmentForm, window_start: e.target.value })}
          />
          <label className="text-xs text-muted-foreground">Window end</label>
          <Input
            type="datetime-local"
            value={appointmentForm.window_end}
            onChange={(e) => setAppointmentForm({ ...appointmentForm, window_end: e.target.value })}
          />
          <select
            className="w-full border rounded p-2"
            value={appointmentForm.priority}
            onChange={(e) => setAppointmentForm({ ...appointmentForm, priority: e.target.value })}
          >
            {PRIORITIES.map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
        </ModalContent>
        <ModalFooter>
          <Button variant="outline" onClick={() => setAppointmentOpen(false)}>
            Cancel
          </Button>
          <Button onClick={handleCreateAppointment} disabled={busy === 'appointment'}>
            {busy === 'appointment' && <Loader2 className="h-4 w-4 mr-2 animate-spin" />} Request
          </Button>
        </ModalFooter>
      </Modal>

      {/* Check-in modal */}
      <Modal open={checkInOpen} onOpenChange={setCheckInOpen}>
        <ModalHeader>
          <ModalTitle>Trailer Check-in</ModalTitle>
        </ModalHeader>
        <ModalContent className="space-y-3">
          <Input
            placeholder="Warehouse id"
            value={checkInForm.warehouse_id}
            onChange={(e) => setCheckInForm({ ...checkInForm, warehouse_id: e.target.value })}
          />
          <select
            className="w-full border rounded p-2"
            value={checkInForm.appointment_id}
            onChange={(e) => setCheckInForm({ ...checkInForm, appointment_id: e.target.value })}
          >
            <option value="">Appointment (optional)</option>
            {appointments.map((appointment) => (
              <option key={appointment.id} value={appointment.id}>
                {appointment.appointment_number} · {appointment.carrier}
              </option>
            ))}
          </select>
          <Input
            placeholder="Trailer number"
            value={checkInForm.trailer_no}
            onChange={(e) => setCheckInForm({ ...checkInForm, trailer_no: e.target.value })}
          />
          <Input
            placeholder="Chassis number"
            value={checkInForm.chassis_no}
            onChange={(e) => setCheckInForm({ ...checkInForm, chassis_no: e.target.value })}
          />
          <Input
            placeholder="Seal number"
            value={checkInForm.seal_no}
            onChange={(e) => setCheckInForm({ ...checkInForm, seal_no: e.target.value })}
          />
          <Input
            placeholder="Driver name"
            value={checkInForm.driver_name}
            onChange={(e) => setCheckInForm({ ...checkInForm, driver_name: e.target.value })}
          />
          <Input
            placeholder="Carrier"
            value={checkInForm.carrier}
            onChange={(e) => setCheckInForm({ ...checkInForm, carrier: e.target.value })}
          />
          <select
            className="w-full border rounded p-2"
            value={checkInForm.direction}
            onChange={(e) => setCheckInForm({ ...checkInForm, direction: e.target.value })}
          >
            {DIRECTIONS.map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
        </ModalContent>
        <ModalFooter>
          <Button variant="outline" onClick={() => setCheckInOpen(false)}>
            Cancel
          </Button>
          <Button onClick={handleCreateCheckIn} disabled={busy === 'checkin'}>
            {busy === 'checkin' && <Loader2 className="h-4 w-4 mr-2 animate-spin" />} Check In
          </Button>
        </ModalFooter>
      </Modal>

      {/* Move modal */}
      <Modal open={moveOpen} onOpenChange={setMoveOpen}>
        <ModalHeader>
          <ModalTitle>Request Yard Move</ModalTitle>
        </ModalHeader>
        <ModalContent className="space-y-3">
          <Input
            placeholder="Warehouse id"
            value={moveForm.warehouse_id}
            onChange={(e) => setMoveForm({ ...moveForm, warehouse_id: e.target.value })}
          />
          <select
            className="w-full border rounded p-2"
            value={moveForm.check_in_id}
            onChange={(e) => setMoveForm({ ...moveForm, check_in_id: e.target.value })}
          >
            <option value="">Check-in (optional)</option>
            {checkIns.map((checkIn) => (
              <option key={checkIn.id} value={checkIn.id}>
                {checkIn.check_in_number} · {checkIn.trailer_no}
              </option>
            ))}
          </select>
          <Input
            placeholder="Trailer number"
            value={moveForm.trailer_no}
            onChange={(e) => setMoveForm({ ...moveForm, trailer_no: e.target.value })}
          />
          <select
            className="w-full border rounded p-2"
            value={moveForm.from_spot_id}
            onChange={(e) => setMoveForm({ ...moveForm, from_spot_id: e.target.value })}
          >
            <option value="">From spot (optional)</option>
            {spots.map((spot) => (
              <option key={spot.id} value={spot.id}>
                {spot.code}
              </option>
            ))}
          </select>
          <select
            className="w-full border rounded p-2"
            value={moveForm.to_spot_id}
            onChange={(e) => setMoveForm({ ...moveForm, to_spot_id: e.target.value })}
          >
            <option value="">To spot (optional)</option>
            {spots.map((spot) => (
              <option key={spot.id} value={spot.id}>
                {spot.code}
              </option>
            ))}
          </select>
          <select
            className="w-full border rounded p-2"
            value={moveForm.move_type}
            onChange={(e) => setMoveForm({ ...moveForm, move_type: e.target.value })}
          >
            {MOVE_TYPES.map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
          <Input
            placeholder="Reason"
            value={moveForm.reason}
            onChange={(e) => setMoveForm({ ...moveForm, reason: e.target.value })}
          />
        </ModalContent>
        <ModalFooter>
          <Button variant="outline" onClick={() => setMoveOpen(false)}>
            Cancel
          </Button>
          <Button onClick={handleCreateMove} disabled={busy === 'move'}>
            {busy === 'move' && <Loader2 className="h-4 w-4 mr-2 animate-spin" />} Request
          </Button>
        </ModalFooter>
      </Modal>

      {/* Detention modal */}
      <Modal open={detentionOpen} onOpenChange={setDetentionOpen}>
        <ModalHeader>
          <ModalTitle>Raise Detention Event</ModalTitle>
        </ModalHeader>
        <ModalContent className="space-y-3">
          <Input
            placeholder="Warehouse id"
            value={detentionForm.warehouse_id}
            onChange={(e) => setDetentionForm({ ...detentionForm, warehouse_id: e.target.value })}
          />
          <Input
            placeholder="Carrier"
            value={detentionForm.carrier}
            onChange={(e) => setDetentionForm({ ...detentionForm, carrier: e.target.value })}
          />
          <Input
            placeholder="Trailer number"
            value={detentionForm.trailer_no}
            onChange={(e) => setDetentionForm({ ...detentionForm, trailer_no: e.target.value })}
          />
          <Input
            placeholder="Container number"
            value={detentionForm.container_no}
            onChange={(e) => setDetentionForm({ ...detentionForm, container_no: e.target.value })}
          />
          <Input
            placeholder="BOL number"
            value={detentionForm.bol_number}
            onChange={(e) => setDetentionForm({ ...detentionForm, bol_number: e.target.value })}
          />
          <Input
            type="number"
            step="0.5"
            placeholder="Free time (hours)"
            value={detentionForm.free_time_hours}
            onChange={(e) => setDetentionForm({ ...detentionForm, free_time_hours: e.target.value })}
          />
          <Input
            type="number"
            step="0.5"
            placeholder="Billable hours"
            value={detentionForm.billable_hours}
            onChange={(e) => setDetentionForm({ ...detentionForm, billable_hours: e.target.value })}
          />
          <Input
            type="number"
            step="0.5"
            placeholder="Minimum hours"
            value={detentionForm.minimum_hours}
            onChange={(e) => setDetentionForm({ ...detentionForm, minimum_hours: e.target.value })}
          />
          <Input
            type="number"
            placeholder="Rate"
            value={detentionForm.rate}
            onChange={(e) => setDetentionForm({ ...detentionForm, rate: e.target.value })}
          />
          <Input
            placeholder="Currency"
            value={detentionForm.currency}
            onChange={(e) => setDetentionForm({ ...detentionForm, currency: e.target.value })}
          />
        </ModalContent>
        <ModalFooter>
          <Button variant="outline" onClick={() => setDetentionOpen(false)}>
            Cancel
          </Button>
          <Button onClick={handleCreateDetention} disabled={busy === 'detention'}>
            {busy === 'detention' && <Loader2 className="h-4 w-4 mr-2 animate-spin" />} Raise
          </Button>
        </ModalFooter>
      </Modal>

      {summary && summary.trailers_over_dwell_limit > 0 && tab === 'board' && (
        <Card className="border-destructive/50">
          <CardContent className="p-4 flex items-center gap-3">
            {summary.trailers_over_dwell_limit > 0 ? (
              <AlertTriangle className="h-5 w-5 text-destructive" />
            ) : (
              <CheckCircle2 className="h-5 w-5 text-green-600" />
            )}
            <div className="text-sm">
              <span className="font-medium">{summary.trailers_over_dwell_limit}</span> trailers are over their
              dwell limit and are accruing detention exposure.
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
