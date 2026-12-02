'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Clock,
  ClockAlert,
  Calendar,
  UserCheck,
  UserX,
  Plus,
  RefreshCw,
  Search,
  BarChart3,
  Play,
  Square,
  FileText,
  Moon,
} from '@/components/icons/lucide-fallback';
import {
  apiGet,
  apiPost,
  apiPatch,
  apiErrorMessage,
} from '@/lib/api';
import { Toaster, toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Modal } from '@/components/ui/modal';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { ModalContent, ModalHeader } from '@/components/ui/modal';

type TimeEntryStatus = 'open' | 'submitted' | 'approved' | 'rejected' | 'locked';
type TimeEntryType = 'regular' | 'overtime' | 'pto' | 'holiday' | 'break';
type TimesheetStatus = 'draft' | 'submitted' | 'approved' | 'rejected' | 'locked';
type TimeOffType = 'vacation' | 'sick' | 'personal' | 'bereavement' | 'jury_duty' | 'other';
type TimeOffStatus = 'pending' | 'approved' | 'rejected' | 'cancelled';

interface TimeEntry {
  id: string;
  userId: string;
  userName?: string;
  entryDate: string;
  startTime: string;
  endTime?: string;
  breakMinutes: number;
  hours: number;
  type: TimeEntryType;
  status: TimeEntryStatus;
  projectCode?: string;
  taskCode?: string;
  description?: string;
  isClockIn: boolean;
  createdAt: string;
}

interface Timesheet {
  id: string;
  userId: string;
  userName?: string;
  weekStart: string;
  weekEnd: string;
  totalHours: number;
  regularHours: number;
  overtimeHours: number;
  status: TimesheetStatus;
  submittedAt?: string;
  approvedAt?: string;
}

interface TimeOffRequest {
  id: string;
  userId: string;
  userName?: string;
  requestNumber: string;
  type: TimeOffType;
  startDate: string;
  endDate: string;
  totalDays: number;
  reason: string;
  status: TimeOffStatus;
  reviewedAt?: string;
  reviewerComments?: string;
  createdAt: string;
}

interface TimeTrackingStats {
  totalEntries: number;
  totalHours: number;
  regularHours: number;
  overtimeHours: number;
  pendingEntries: number;
  approvedEntries: number;
  rejectedEntries: number;
  byStatus: Record<string, number>;
  byType: Record<string, number>;
}

interface UserTimeSummary {
  userId: string;
  userName: string;
  totalHours: number;
  regularHours: number;
  overtimeHours: number;
  entryCount: number;
}

const TYPE_LABELS: Record<TimeEntryType, string> = {
  regular: 'Regular',
  overtime: 'Overtime',
  pto: 'PTO',
  holiday: 'Holiday',
  break: 'Break',
};

const STATUS_LABELS: Record<TimeEntryStatus, string> = {
  open: 'Open',
  submitted: 'Submitted',
  approved: 'Approved',
  rejected: 'Rejected',
  locked: 'Locked',
};

const STATUS_BADGE: Record<TimeEntryStatus, string> = {
  open: 'secondary',
  submitted: 'warning',
  approved: 'success',
  rejected: 'destructive',
  locked: 'outline',
};

const TIME_OFF_LABELS: Record<TimeOffType, string> = {
  vacation: 'Vacation',
  sick: 'Sick Leave',
  personal: 'Personal',
  bereavement: 'Bereavement',
  jury_duty: 'Jury Duty',
  other: 'Other',
};

const TIME_OFF_STATUS_BADGE: Record<TimeOffStatus, string> = {
  pending: 'warning',
  approved: 'success',
  rejected: 'destructive',
  cancelled: 'secondary',
};

const DATE_FORMATTER = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
});

const TIME_FORMATTER = new Intl.DateTimeFormat('en-US', {
  hour: 'numeric',
  minute: '2-digit',
});

export default function TimeTrackingPage() {
  const [loading, setLoading] = useState(true);
  const [entries, setEntries] = useState<TimeEntry[]>([]);
  const [timesheets, setTimesheets] = useState<Timesheet[]>([]);
  const [timeOffRequests, setTimeOffRequests] = useState<TimeOffRequest[]>([]);
  const [stats, setStats] = useState<TimeTrackingStats | null>(null);
  const [userSummaries, setUserSummaries] = useState<UserTimeSummary[]>([]);
  const [activeTab, setActiveTab] = useState<'entries' | 'timesheets' | 'time-off'>('entries');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<TimeEntryStatus | 'all'>('all');
  const [typeFilter, setTypeFilter] = useState<TimeEntryType | 'all'>('all');

  const [openEntryModal, setOpenEntryModal] = useState(false);
  const [entryForm, setEntryForm] = useState({
    userId: '',
    entryDate: new Date().toISOString().split('T')[0],
    startTime: new Date().toISOString().slice(0, 16),
    endTime: '',
    breakMinutes: 0,
    type: 'regular' as TimeEntryType,
    projectCode: '',
    taskCode: '',
    description: '',
    isClockIn: false,
  });

  const [openTimeOffModal, setOpenTimeOffModal] = useState(false);
  const [timeOffForm, setTimeOffForm] = useState({
    type: 'vacation' as TimeOffType,
    startDate: new Date().toISOString().split('T')[0],
    endDate: new Date().toISOString().split('T')[0],
    totalDays: 1,
    reason: '',
  });

  const [clockInLoading, setClockInLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [entriesRes, timesheetsRes, timeOffRes, statsRes, summariesRes] = await Promise.all([
        apiGet<TimeEntry[]>('/private/time-tracking/entries'),
        apiGet<Timesheet[]>('/private/time-tracking/timesheets'),
        apiGet<TimeOffRequest[]>('/private/time-tracking/time-off'),
        apiGet<TimeTrackingStats>('/private/time-tracking/stats'),
        apiGet<UserTimeSummary[]>('/private/time-tracking/users/summaries'),
      ]);
      setEntries(Array.isArray(entriesRes) ? entriesRes : []);
      setTimesheets(Array.isArray(timesheetsRes) ? timesheetsRes : []);
      setTimeOffRequests(Array.isArray(timeOffRes) ? timeOffRes : []);
      setStats(statsRes || null);
      setUserSummaries(Array.isArray(summariesRes) ? summariesRes : []);
    } catch (caught) {
      toast.error(apiErrorMessage(caught, 'Failed to load time tracking data.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const filteredEntries = useMemo(() => {
    return entries.filter((e) => {
      const s = search.toLowerCase();
      const matchesSearch =
        (e.userName?.toLowerCase().includes(s) ?? false) ||
        (e.projectCode?.toLowerCase().includes(s) ?? false) ||
        (e.taskCode?.toLowerCase().includes(s) ?? false);
      const matchesStatus = statusFilter === 'all' || e.status === statusFilter;
      const matchesType = typeFilter === 'all' || e.type === typeFilter;
      return matchesSearch && matchesStatus && matchesType;
    });
  }, [entries, search, statusFilter, typeFilter]);

  const clockIn = async () => {
    setClockInLoading(true);
    try {
      const created = await apiPost<TimeEntry>('/private/time-tracking/entries/clock-in', {
        description: entryForm.description || undefined,
        projectCode: entryForm.projectCode || undefined,
        taskCode: entryForm.taskCode || undefined,
      });
      toast.success('Clocked in successfully');
      setEntryForm((prev) => ({ ...prev, description: '', projectCode: '', taskCode: '' }));
      await load();
    } catch (error: unknown) {
      toast.error(apiErrorMessage(error, 'Failed to clock in.'));
    } finally {
      setClockInLoading(false);
    }
  };

  const clockOut = async () => {
    setClockInLoading(true);
    try {
      await apiPost<TimeEntry>('/private/time-tracking/entries/clock-out', {});
      toast.success('Clocked out successfully');
      await load();
    } catch (error: unknown) {
      toast.error(apiErrorMessage(error, 'Failed to clock out.'));
    } finally {
      setClockInLoading(false);
    }
  };

  const createTimeEntry = async (event: React.FormEvent) => {
    event.preventDefault();
    setClockInLoading(true);
    try {
      await apiPost<TimeEntry>('/private/time-tracking/entries', {
        ...entryForm,
        breakMinutes: Number(entryForm.breakMinutes),
      });
      toast.success('Time entry created');
      setOpenEntryModal(false);
      setEntryForm({
        userId: '',
        entryDate: new Date().toISOString().split('T')[0],
        startTime: new Date().toISOString().slice(0, 16),
        endTime: '',
        breakMinutes: 0,
        type: 'regular',
        projectCode: '',
        taskCode: '',
        description: '',
        isClockIn: false,
      });
      await load();
    } catch (error: unknown) {
      toast.error(apiErrorMessage(error, 'Failed to create time entry.'));
    } finally {
      setClockInLoading(false);
    }
  };

  const createTimeOffRequest = async (event: React.FormEvent) => {
    event.preventDefault();
    setClockInLoading(true);
    try {
      await apiPost<TimeOffRequest>('/private/time-tracking/time-off', {
        ...timeOffForm,
        totalDays: Number(timeOffForm.totalDays),
      });
      toast.success('Time off request submitted');
      setOpenTimeOffModal(false);
      setTimeOffForm({
        type: 'vacation',
        startDate: new Date().toISOString().split('T')[0],
        endDate: new Date().toISOString().split('T')[0],
        totalDays: 1,
        reason: '',
      });
      await load();
    } catch (error: unknown) {
      toast.error(apiErrorMessage(error, 'Failed to submit time off request.'));
    } finally {
      setClockInLoading(false);
    }
  };

  const submitTimesheet = async (event: React.FormEvent) => {
    event.preventDefault();
    setClockInLoading(true);
    try {
      await apiPost<Timesheet>('/private/time-tracking/timesheets', {
        userId: entryForm.userId,
        weekStart: entryForm.entryDate,
        weekEnd: new Date(new Date(entryForm.entryDate).getTime() + 6 * 86400000).toISOString().split('T')[0],
      });
      toast.success('Timesheet submitted');
      await load();
    } catch (error: unknown) {
      toast.error(apiErrorMessage(error, 'Failed to submit timesheet.'));
    } finally {
      setClockInLoading(false);
    }
  };

  const approveTimeOff = async (id: string, status: TimeOffStatus) => {
    setClockInLoading(true);
    try {
      await apiPost<TimeOffRequest>(`/private/time-tracking/time-off/${id}/review`, { status });
      toast.success(`Time off request ${status}`);
      await load();
    } catch (error: unknown) {
      toast.error(apiErrorMessage(error, 'Failed to review time off request.'));
    } finally {
      setClockInLoading(false);
    }
  };

  const hasOpenEntry = entries.some(
    (e) => e.status === 'open' && !e.endTime && e.isClockIn,
  );

  if (loading) {
    return (
      <div className="p-6 space-y-6">
        <Toaster position="top-right" />
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="text-2xl font-bold text-text">Time Tracking</h2>
            <p className="mt-1 text-sm text-text-muted">
              Time entries, timesheets, clock in/out, and time off management.
            </p>
          </div>
        </div>
        <Skeleton className="h-96 w-full rounded-lg" />
      </div>
    );
  }

  return (
    <div className="space-y-6 p-6">
      <Toaster position="top-right" />

      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="text-2xl font-bold text-text">Time Tracking</h2>
          <p className="mt-1 text-sm text-text-muted">
            Time entries, timesheets, clock in/out, and time off management.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            onClick={() => { setActiveTab('entries'); setOpenEntryModal(true); }}
            leftIcon={<Plus className="h-4 w-4" />}
            disabled={clockInLoading}
          >
            Add Time Entry
          </Button>
          <Button
            variant="outline"
            onClick={() => { setActiveTab('time-off'); setOpenTimeOffModal(true); }}
            leftIcon={<Calendar className="h-4 w-4" />}
            disabled={clockInLoading}
          >
            Request Time Off
          </Button>
          <Button
            variant="outline"
            onClick={() => void load()}
            leftIcon={<RefreshCw className="h-4 w-4" />}
            disabled={clockInLoading}
          >
            Refresh
          </Button>
        </div>
      </div>

      {stats && (
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-sm font-normal text-text-muted">Total Hours</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-text">{stats.totalHours.toFixed(1)}h</div>
              <div className="text-xs text-text-muted">
                Regular: {stats.regularHours.toFixed(1)}h · OT: {stats.overtimeHours.toFixed(1)}h
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="text-sm font-normal text-text-muted">Total Entries</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-text">{stats.totalEntries}</div>
              <div className="text-xs text-text-muted">
                {stats.pendingEntries} pending · {stats.approvedEntries} approved
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="text-sm font-normal text-text-muted">Active Clock-ins</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-text">
                {entries.filter(e => e.status === 'open' && !e.endTime && e.isClockIn).length}
              </div>
              <div className="text-xs text-text-muted">Currently clocked in</div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="text-sm font-normal text-text-muted">Pending Time Off</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-text">
                {timeOffRequests.filter(t => t.status === 'pending').length}
              </div>
              <div className="text-xs text-text-muted">Awaiting approval</div>
            </CardContent>
          </Card>
        </div>
      )}

      <div className="flex gap-2 mb-4">
        <Button
          variant={activeTab === 'entries' ? 'default' : 'outline'}
          onClick={() => setActiveTab('entries')}
          leftIcon={<Clock className="h-4 w-4" />}
        >
          Time Entries
        </Button>
        <Button
          variant={activeTab === 'timesheets' ? 'default' : 'outline'}
          onClick={() => setActiveTab('timesheets')}
          leftIcon={<FileText className="h-4 w-4" />}
        >
          Timesheets
        </Button>
        <Button
          variant={activeTab === 'time-off' ? 'default' : 'outline'}
          onClick={() => setActiveTab('time-off')}
          leftIcon={<Moon className="h-4 w-4" />}
        >
          Time Off
        </Button>
      </div>

      {activeTab === 'entries' && (
        <div className="space-y-4">
          {/* Clock In/Out Quick Actions */}
          <Card>
            <CardHeader>
              <CardTitle className="text-sm font-bold text-text">Quick Actions</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-wrap items-center gap-4">
              <div className="flex items-center gap-2">
                <span className="text-sm text-text-muted">
                  {hasOpenEntry ? (
                    <span className="text-emerald-600 font-medium">● Clocked In</span>
                  ) : (
                    <span className="text-slate-500">Not clocked in</span>
                  )}
                </span>
              </div>
              {!hasOpenEntry ? (
                <Button
                  onClick={clockIn}
                  leftIcon={<Play className="h-4 w-4" />}
                  disabled={clockInLoading}
                >
                  {clockInLoading ? 'Clocking In…' : 'Clock In'}
                </Button>
              ) : (
                <Button
                  onClick={clockOut}
                  variant="destructive"
                  leftIcon={<Square className="h-4 w-4" />}
                  disabled={clockInLoading}
                >
                  {clockInLoading ? 'Clocking Out…' : 'Clock Out'}
                </Button>
              )}
            </CardContent>
          </Card>

          <div className="flex flex-col lg:flex-row gap-4">
            <div className="lg:w-1/3 space-y-4">
              <Card>
                <CardHeader>
                  <CardTitle className="text-sm font-bold text-text">Filters</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="space-y-2">
                    <label className="text-xs font-semibold text-text-muted uppercase">Search</label>
                    <Input
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="User, project, task…"
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-xs font-semibold text-text-muted uppercase">Status</label>
                    <Select
                      value={statusFilter}
                      onValueChange={(value) => setStatusFilter(value as TimeEntryStatus | 'all')}
                    >
                      <Select.Trigger>
                        <Select.Value placeholder="All statuses" />
                      </Select.Trigger>
                      <Select.Content>
                        <Select.Item key="all" value="all">All statuses</Select.Item>
                        {(['open', 'submitted', 'approved', 'rejected', 'locked'] as const).map((s) => (
                          <Select.Item key={s} value={s}>{STATUS_LABELS[s]}</Select.Item>
                        ))}
                      </Select.Content>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <label className="text-xs font-semibold text-text-muted uppercase">Type</label>
                    <Select
                      value={typeFilter}
                      onValueChange={(value) => setTypeFilter(value as TimeEntryType | 'all')}
                    >
                      <Select.Trigger>
                        <Select.Value placeholder="All types" />
                      </Select.Trigger>
                      <Select.Content>
                        <Select.Item key="all" value="all">All types</Select.Item>
                        {(['regular', 'overtime', 'pto', 'holiday', 'break'] as const).map((t) => (
                          <Select.Item key={t} value={t}>{TYPE_LABELS[t]}</Select.Item>
                        ))}
                      </Select.Content>
                    </Select>
                  </div>
                </CardContent>
              </Card>
            </div>

            <div className="flex-1">
              <div className="rounded-lg border border-slate-200 bg-white">
                <CardContent className="px-6 py-4">
                  <div className="flex flex-wrap items-center gap-2 mb-4">
                    <Search className="h-4 w-4 text-text-muted" />
                    <span className="text-sm text-text-muted">
                      {filteredEntries.length} entry{filteredEntries.length !== 1 ? 's' : ''}
                    </span>
                  </div>
                  {filteredEntries.length === 0 ? (
                    <EmptyState
                      title="No time entries found"
                      description={
                        search || statusFilter !== 'all' || typeFilter !== 'all'
                          ? 'Try adjusting your filters.'
                          : 'No time entries recorded yet. Clock in or add a manual entry.'
                      }
                      action={
                        <Button onClick={() => setOpenEntryModal(true)}>Add Entry</Button>
                      }
                    />
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-sm">
                        <thead>
                          <tr className="border-b border-slate-100">
                            <th className="pb-3 font-semibold text-text-muted">Date</th>
                            <th className="pb-3 font-semibold text-text-muted">User</th>
                            <th className="pb-3 font-semibold text-text-muted">Time</th>
                            <th className="pb-3 font-semibold text-text-muted">Hours</th>
                            <th className="pb-3 font-semibold text-text-muted">Type</th>
                            <th className="pb-3 font-semibold text-text-muted">Status</th>
                            <th className="pb-3 font-semibold text-text-muted">Project</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredEntries.map((e) => (
                            <tr key={e.id} className="border-b border-slate-100 hover:bg-slate-50/50">
                              <td className="py-3 text-sm text-text">
                                {DATE_FORMATTER.format(new Date(e.entryDate))}
                              </td>
                              <td className="py-3 text-sm text-text">{e.userName || e.userId}</td>
                              <td className="py-3 text-sm text-text-muted">
                                {TIME_FORMATTER.format(new Date(e.startTime))}
                                {e.endTime && (
                                  <span> – {TIME_FORMATTER.format(new Date(e.endTime))}</span>
                                )}
                              </td>
                              <td className="py-3 font-mono text-sm text-text">{e.hours.toFixed(2)}h</td>
                              <td className="py-3 text-xs text-text-muted">{TYPE_LABELS[e.type]}</td>
                              <td className="py-3">
                                <Badge variant={STATUS_BADGE[e.status]}>
                                  {STATUS_LABELS[e.status]}
                                </Badge>
                              </td>
                              <td className="py-3 text-sm text-text-muted">{e.projectCode || '—'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </CardContent>
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'timesheets' && (
        <div className="rounded-lg border border-slate-200 bg-white">
          <CardContent className="px-6 py-4">
            <div className="flex flex-wrap items-center gap-2 mb-4">
              <FileText className="h-4 w-4 text-text-muted" />
              <span className="text-sm text-text-muted">{timesheets.length} timesheet{timesheets.length !== 1 ? 's' : ''}</span>
              <Button
                onClick={submitTimesheet}
                leftIcon={<Plus className="h-3 w-3" />}
                disabled={clockInLoading}
                className="ml-auto"
              >
                Submit Timesheet
              </Button>
            </div>
            {timesheets.length === 0 ? (
              <EmptyState
                title="No timesheets found"
                description="No timesheets submitted yet. Submit a weekly timesheet to get started."
                action={<Button onClick={submitTimesheet}>Submit Timesheet</Button>}
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-100">
                      <th className="pb-3 font-semibold text-text-muted">Week</th>
                      <th className="pb-3 font-semibold text-text-muted">User</th>
                      <th className="pb-3 font-semibold text-text-muted">Total Hours</th>
                      <th className="pb-3 font-semibold text-text-muted">Regular</th>
                      <th className="pb-3 font-semibold text-text-muted">Overtime</th>
                      <th className="pb-3 font-semibold text-text-muted">Status</th>
                      <th className="pb-3 font-semibold text-text-muted">Submitted</th>
                    </tr>
                  </thead>
                  <tbody>
                    {timesheets.map((t) => (
                      <tr key={t.id} className="border-b border-slate-100 hover:bg-slate-50/50">
                        <td className="py-3 text-sm text-text">
                          {DATE_FORMATTER.format(new Date(t.weekStart))} –{' '}
                          {DATE_FORMATTER.format(new Date(t.weekEnd))}
                        </td>
                        <td className="py-3 text-sm text-text">{t.userName || t.userId}</td>
                        <td className="py-3 font-semibold text-text">{t.totalHours.toFixed(1)}h</td>
                        <td className="py-3 text-sm text-text">{t.regularHours.toFixed(1)}h</td>
                        <td className="py-3 text-sm text-text">{t.overtimeHours.toFixed(1)}h</td>
                        <td className="py-3">
                          <Badge
                            variant={
                              t.status === 'approved'
                                ? 'success'
                                : t.status === 'submitted'
                                ? 'warning'
                                : t.status === 'rejected'
                                ? 'destructive'
                                : 'secondary'
                            }
                          >
                            {t.status.charAt(0).toUpperCase() + t.status.slice(1)}
                          </Badge>
                        </td>
                        <td className="py-3 text-sm text-text-muted">
                          {t.submittedAt
                            ? DATE_FORMATTER.format(new Date(t.submittedAt))
                            : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </div>
      )}

      {activeTab === 'time-off' && (
        <div className="space-y-4">
          <div className="rounded-lg border border-slate-200 bg-white">
            <CardContent className="px-6 py-4">
              <div className="flex flex-wrap items-center gap-2 mb-4">
                <Calendar className="h-4 w-4 text-text-muted" />
                <span className="text-sm text-text-muted">
                  {timeOffRequests.length} request{timeOffRequests.length !== 1 ? 's' : ''}
                </span>
              </div>
              {timeOffRequests.length === 0 ? (
                <EmptyState
                  title="No time off requests"
                  description="No time off requests submitted yet. Request time off to get started."
                  action={<Button onClick={() => setOpenTimeOffModal(true)}>Request Time Off</Button>}
                />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-100">
                        <th className="pb-3 font-semibold text-text-muted">Request #</th>
                        <th className="pb-3 font-semibold text-text-muted">User</th>
                        <th className="pb-3 font-semibold text-text-muted">Type</th>
                        <th className="pb-3 font-semibold text-text-muted">Dates</th>
                        <th className="pb-3 font-semibold text-text-muted">Days</th>
                        <th className="pb-3 font-semibold text-text-muted">Status</th>
                        <th className="pb-3 font-semibold text-text-muted text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {timeOffRequests.map((r) => (
                        <tr key={r.id} className="border-b border-slate-100 hover:bg-slate-50/50">
                          <td className="py-3 font-mono text-xs text-text">{r.requestNumber}</td>
                          <td className="py-3 text-sm text-text">{r.userName || r.userId}</td>
                          <td className="py-3 text-xs text-text-muted">{TIME_OFF_LABELS[r.type]}</td>
                          <td className="py-3 text-sm text-text-muted">
                            {DATE_FORMATTER.format(new Date(r.startDate))} –{' '}
                            {DATE_FORMATTER.format(new Date(r.endDate))}
                          </td>
                          <td className="py-3 text-sm text-text">{r.totalDays}d</td>
                          <td className="py-3">
                            <Badge variant={TIME_OFF_STATUS_BADGE[r.status]}>
                              {r.status.charAt(0).toUpperCase() + r.status.slice(1)}
                            </Badge>
                          </td>
                          <td className="py-3 text-right">
                            {r.status === 'pending' && (
                              <>
                                <Button
                                  size="sm"
                                  onClick={() => approveTimeOff(r.id, 'approved')}
                                  disabled={clockInLoading}
                                >
                                  <UserCheck className="h-3 w-3" />
                                </Button>
                                <Button
                                  size="sm"
                                  variant="destructive"
                                  onClick={() => approveTimeOff(r.id, 'rejected')}
                                  disabled={clockInLoading}
                                >
                                  <UserX className="h-3 w-3" />
                                </Button>
                              </>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </div>
        </div>
      )}

      <Modal open={openEntryModal} onOpenChange={setOpenEntryModal} size="lg">
        <ModalContent>
          <ModalHeader>Add Time Entry</ModalHeader>
          <form onSubmit={createTimeEntry} className="space-y-4 p-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-xs font-semibold text-text-muted uppercase">Date *</label>
                <Input
                  type="date"
                  required
                  value={entryForm.entryDate}
                  onChange={(e) => setEntryForm({ ...entryForm, entryDate: e.target.value })}
                  disabled={clockInLoading}
                />
              </div>
              <div className="space-y-2">
                <label className="text-xs font-semibold text-text-muted uppercase">Start Time *</label>
                <Input
                  type="datetime-local"
                  required
                  value={entryForm.startTime}
                  onChange={(e) => setEntryForm({ ...entryForm, startTime: e.target.value })}
                  disabled={clockInLoading}
                />
              </div>
              <div className="space-y-2">
                <label className="text-xs font-semibold text-text-muted uppercase">End Time</label>
                <Input
                  type="datetime-local"
                  value={entryForm.endTime}
                  onChange={(e) => setEntryForm({ ...entryForm, endTime: e.target.value })}
                  disabled={clockInLoading}
                />
              </div>
              <div className="space-y-2">
                <label className="text-xs font-semibold text-text-muted uppercase">Break (minutes)</label>
                <Input
                  type="number"
                  value={entryForm.breakMinutes}
                  onChange={(e) => setEntryForm({ ...entryForm, breakMinutes: Number(e.target.value) })}
                  placeholder="0"
                  disabled={clockInLoading}
                />
              </div>
              <div className="space-y-2">
                <label className="text-xs font-semibold text-text-muted uppercase">Type *</label>
                <Select
                  required
                  value={entryForm.type}
                  onValueChange={(value) => setEntryForm({ ...entryForm, type: value as TimeEntryType })}
                  disabled={clockInLoading}
                >
                  <Select.Trigger>
                    <Select.Value placeholder="Select type" />
                  </Select.Trigger>
                  <Select.Content>
                    {(['regular', 'overtime', 'pto', 'holiday', 'break'] as const).map((t) => (
                      <Select.Item key={t} value={t}>{TYPE_LABELS[t]}</Select.Item>
                    ))}
                  </Select.Content>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-xs font-semibold text-text-muted uppercase">Project Code</label>
                <Input
                  value={entryForm.projectCode}
                  onChange={(e) => setEntryForm({ ...entryForm, projectCode: e.target.value })}
                  disabled={clockInLoading}
                />
              </div>
              <div className="space-y-2">
                <label className="text-xs font-semibold text-text-muted uppercase">Task Code</label>
                <Input
                  value={entryForm.taskCode}
                  onChange={(e) => setEntryForm({ ...entryForm, taskCode: e.target.value })}
                  disabled={clockInLoading}
                />
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-semibold text-text-muted uppercase">Description</label>
              <Textarea
                value={entryForm.description}
                onChange={(e) => setEntryForm({ ...entryForm, description: e.target.value })}
                rows={2}
                placeholder="What did you work on?"
                disabled={clockInLoading}
              />
            </div>

            <div className="flex justify-end gap-2 pt-4">
              <Button type="button" variant="outline" onClick={() => setOpenEntryModal(false)} disabled={clockInLoading}>
                Cancel
              </Button>
              <Button type="submit" disabled={clockInLoading}>
                {clockInLoading ? 'Saving…' : 'Add Time Entry'}
              </Button>
            </div>
          </form>
        </ModalContent>
      </Modal>

      <Modal open={openTimeOffModal} onOpenChange={setOpenTimeOffModal} size="lg">
        <ModalContent>
          <ModalHeader>Request Time Off</ModalHeader>
          <form onSubmit={createTimeOffRequest} className="space-y-4 p-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-xs font-semibold text-text-muted uppercase">Type *</label>
                <Select
                  required
                  value={timeOffForm.type}
                  onValueChange={(value) => setTimeOffForm({ ...timeOffForm, type: value as TimeOffType })}
                  disabled={clockInLoading}
                >
                  <Select.Trigger>
                    <Select.Value placeholder="Select type" />
                  </Select.Trigger>
                  <Select.Content>
                    {(['vacation', 'sick', 'personal', 'bereavement', 'jury_duty', 'other'] as const).map((t) => (
                      <Select.Item key={t} value={t}>{TIME_OFF_LABELS[t]}</Select.Item>
                    ))}
                  </Select.Content>
                </Select>
              </div>
              <div className="space-y-2">
                <label className="text-xs font-semibold text-text-muted uppercase">Total Days *</label>
                <Input
                  type="number"
                  step="0.5"
                  required
                  value={timeOffForm.totalDays}
                  onChange={(e) => setTimeOffForm({ ...timeOffForm, totalDays: Number(e.target.value) })}
                  disabled={clockInLoading}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-xs font-semibold text-text-muted uppercase">Start Date *</label>
                <Input
                  type="date"
                  required
                  value={timeOffForm.startDate}
                  onChange={(e) => setTimeOffForm({ ...timeOffForm, startDate: e.target.value })}
                  disabled={clockInLoading}
                />
              </div>
              <div className="space-y-2">
                <label className="text-xs font-semibold text-text-muted uppercase">End Date *</label>
                <Input
                  type="date"
                  required
                  value={timeOffForm.endDate}
                  onChange={(e) => setTimeOffForm({ ...timeOffForm, endDate: e.target.value })}
                  disabled={clockInLoading}
                />
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-semibold text-text-muted uppercase">Reason *</label>
              <Textarea
                required
                value={timeOffForm.reason}
                onChange={(e) => setTimeOffForm({ ...timeOffForm, reason: e.target.value })}
                rows={3}
                placeholder="Reason for time off request…"
                disabled={clockInLoading}
              />
            </div>

            <div className="flex justify-end gap-2 pt-4">
              <Button type="button" variant="outline" onClick={() => setOpenTimeOffModal(false)} disabled={clockInLoading}>
                Cancel
              </Button>
              <Button type="submit" disabled={clockInLoading}>
                {clockInLoading ? 'Submitting…' : 'Submit Request'}
              </Button>
            </div>
          </form>
        </ModalContent>
      </Modal>
    </div>
  );
}