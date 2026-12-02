'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Airplane,
  Bed,
  ClipboardList,
  DollarSign,
  FileText,
  Plus,
  RefreshCw,
  Shield,
  Suitcase,
  Ticket,
  Utensils,
  CreditCard,
  CalendarDays,
  ChevronDown,
} from '@/components/icons/lucide-fallback';
import { apiGet, apiPost, apiPatch, apiDelete, apiErrorMessage } from '@/lib/api';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Modal } from '@/components/ui/modal';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { Toaster, toast } from 'sonner';
import { cn } from '@/lib/utils';

type Tab = 'overview' | 'requests' | 'bookings' | 'policies' | 'perDiem' | 'claims';
type Action = 
  | 'request' 
  | 'booking' 
  | 'policy' 
  | 'perDiem' 
  | 'claim' 
  | 'claimItem'
  | 'submitRequest'
  | 'reviewRequest'
  | 'cancelRequest'
  | 'submitClaim'
  | 'reviewClaim'
  | 'reimburseClaim'
  | 'cancelClaim';

const REQUEST_STATUSES = ['draft', 'submitted', 'approved', 'rejected', 'cancelled', 'completed'];
const BOOKING_TYPES = ['flight', 'hotel', 'train', 'cab', 'rail', 'other'];
const BOOKING_STATUSES = ['booked', 'confirmed', 'cancelled', 'completed'];
const POLICY_CATEGORIES = ['flight', 'hotel', 'train', 'cab', 'rail', 'meal', 'accommodation', 'other'];
const POLICY_LIMIT_PERIODS = ['per_trip', 'per_day', 'per_claim'];
const CLAIM_STATUSES = ['draft', 'submitted', 'under_review', 'approved', 'reimbursed', 'rejected', 'cancelled'];
const CLAIM_CATEGORIES = ['flight', 'hotel', 'train', 'cab', 'rail', 'meal', 'accommodation', 'other'];

const statusVariant = (status: string): string => {
  if (['approved', 'reimbursed', 'completed', 'confirmed'].includes(status)) return 'default';
  if (['submitted', 'under_review', 'booked', 'calculated'].includes(status)) return 'secondary';
  if (['rejected', 'cancelled', 'locked'].includes(status)) return 'destructive';
  return 'secondary';
};

const bookingTypeIcon = (type: string) => {
  switch (type) {
    case 'flight': return <Airplane className="h-4 w-4" />;
    case 'hotel': return <Bed className="h-4 w-4" />;
    case 'train': case 'rail': return <Ticket className="h-4 w-4" />;
    case 'cab': return <Suitcase className="h-4 w-4" />;
    default: return <FileText className="h-4 w-4" />;
  }
};

const num = (value: unknown, fallback = 0) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const money = (value: unknown, currency = 'INR') =>
  `${currency} ${num(value).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

const today = () => new Date().toISOString().slice(0, 10);

interface Form {
  // Request fields
  destination_city: string;
  destination_country: string;
  purpose: string;
  trip_start: string;
  trip_end: string;
  estimated_budget: string;
  currency: string;
  employee_id: string;
  // Booking fields
  travel_request_id: string;
  booking_type: string;
  booking_reference: string;
  provider: string;
  from_location: string;
  to_location: string;
  departure_date: string;
  departure_time: string;
  return_date: string;
  return_time: string;
  amount: string;
  // Policy fields
  policy_name: string;
  category: string;
  limit_amount: string;
  limit_period: string;
  requires_receipt: string;
  auto_approve_below: string;
  is_active: string;
  applicable_routes: string;
  notes: string;
  // Per diem fields
  location: string;
  country: string;
  daily_amount: string;
  effective_from: string;
  effective_to: string;
  // Claim fields
  // Claim item fields
  claim_id: string;
  description: string;
  merchant: string;
  spent_at: string;
  receipt_file_url: string;
  receipt_file_name: string;
  receipt_mime_type: string;
  // Action targets
  target_id: string;
  decision_notes: string;
  rejection_reason: string;
  reimbursement_reference: string;
  payment_method: string;
}

const emptyForm = (): Form => ({
  destination_city: '',
  destination_country: '',
  purpose: '',
  trip_start: today(),
  trip_end: today(),
  estimated_budget: '0',
  currency: 'INR',
  employee_id: '',
  travel_request_id: '',
  booking_type: 'flight',
  booking_reference: '',
  provider: '',
  from_location: '',
  to_location: '',
  departure_date: '',
  departure_time: '',
  return_date: '',
  return_time: '',
  amount: '0',
  policy_name: '',
  category: 'flight',
  limit_amount: '0',
  limit_period: 'per_trip',
  requires_receipt: 'true',
  auto_approve_below: '0',
  is_active: 'true',
  applicable_routes: '',
  notes: '',
  location: '',
  country: '',
  daily_amount: '0',
  effective_from: today(),
  effective_to: '',
  claim_id: '',
  description: '',
  merchant: '',
  spent_at: today(),
  receipt_file_url: '',
  receipt_file_name: '',
  receipt_mime_type: '',
  target_id: '',
  decision_notes: '',
  rejection_reason: '',
  reimbursement_reference: '',
  payment_method: '',
});

export default function TravelPage() {
  const [summary, setSummary] = useState<any>(null);
  const [claimSummary, setClaimSummary] = useState<any>(null);
  const [requests, setRequests] = useState<any[]>([]);
  const [bookings, setBookings] = useState<any[]>([]);
  const [policies, setPolicies] = useState<any[]>([]);
  const [perDiemRates, setPerDiemRates] = useState<any[]>([]);
  const [claims, setClaims] = useState<any[]>([]);
  const [tab, setTab] = useState<Tab>('overview');
  const [loading, setLoading] = useState(true);
  const [action, setAction] = useState<Action | null>(null);
  const [form, setForm] = useState<Form>(emptyForm());
  const [busy, setBusy] = useState(false);

  const setField = (key: keyof Form, value: string) => setForm((prev) => ({ ...prev, [key]: value }));

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [s, cs, r, b, p, pd, c] = await Promise.all([
        apiGet<any>('/private/travel/summary'),
        apiGet<any>('/private/travel/claims/summary'),
        apiGet<any>('/private/travel/requests?limit=100'),
        apiGet<any>('/private/travel/bookings?limit=100'),
        apiGet<any>('/private/travel/policies?limit=100'),
        apiGet<any>('/private/travel/per-diem-rates?limit=100'),
        apiGet<any>('/private/travel/claims?limit=100'),
      ]);
      setSummary(s);
      setClaimSummary(cs);
      setRequests(r?.items || []);
      setBookings(b?.items || []);
      setPolicies(p || []);
      setPerDiemRates(pd || []);
      setClaims(c?.items || []);
    } catch (error) {
      toast.error(apiErrorMessage(error));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const open = (next: Action, target: any = {}) => {
    setForm({ ...emptyForm(), ...target });
    setAction(next);
  };

  const close = () => {
    setAction(null);
    setForm(emptyForm());
  };

  const submit = async () => {
    if (!action) return;
    setBusy(true);
    try {
      switch (action) {
        case 'request': {
          const payload = {
            destination_city: form.destination_city,
            destination_country: form.destination_country,
            purpose: form.purpose,
            trip_start: form.trip_start,
            trip_end: form.trip_end,
            estimated_budget: num(form.estimated_budget),
            currency: form.currency,
            employee_id: form.employee_id || undefined,
          };
          await apiPost('/private/travel/requests', payload);
          toast.success('Travel request created');
          break;
        }
        case 'booking': {
          const payload = {
            travel_request_id: form.travel_request_id,
            booking_type: form.booking_type,
            booking_reference: form.booking_reference,
            provider: form.provider,
            from_location: form.from_location,
            to_location: form.to_location,
            departure_date: form.departure_date || undefined,
            departure_time: form.departure_time || undefined,
            return_date: form.return_date || undefined,
            return_time: form.return_time || undefined,
            amount: num(form.amount),
            currency: form.currency,
            receipt_file_url: form.receipt_file_url || undefined,
            receipt_file_name: form.receipt_file_name || undefined,
          };
          await apiPost('/private/travel/bookings', payload);
          toast.success('Booking added');
          break;
        }
        case 'policy': {
          const payload = {
            policy_name: form.policy_name,
            category: form.category,
            limit_amount: num(form.limit_amount),
            limit_period: form.limit_period,
            currency: form.currency,
            requires_receipt: form.requires_receipt === 'true',
            auto_approve_below: num(form.auto_approve_below) || null,
            is_active: form.is_active === 'true',
            applicable_routes: form.applicable_routes ? JSON.parse(form.applicable_routes) : null,
            notes: form.notes,
          };
          await apiPost('/private/travel/policies', payload);
          toast.success('Policy created');
          break;
        }
        case 'perDiem': {
          const payload = {
            location: form.location,
            country: form.country,
            currency: form.currency,
            daily_amount: num(form.daily_amount),
            effective_from: form.effective_from,
            effective_to: form.effective_to || undefined,
            is_active: form.is_active === 'true',
          };
          await apiPost('/private/travel/per-diem-rates', payload);
          toast.success('Per diem rate created');
          break;
        }
        case 'claim': {
          const payload = {
            travel_request_id: form.travel_request_id || undefined,
            employee_id: form.employee_id,
            trip_start: form.trip_start || undefined,
            trip_end: form.trip_end || undefined,
            currency: form.currency,
          };
          await apiPost('/private/travel/claims', payload);
          toast.success('Expense claim created');
          break;
        }
        case 'claimItem': {
          const payload = {
            category: form.category,
            description: form.description,
            merchant: form.merchant,
            spent_at: form.spent_at,
            amount: num(form.amount),
            currency: form.currency,
            receipt_file_url: form.receipt_file_url || undefined,
            receipt_file_name: form.receipt_file_name || undefined,
            receipt_mime_type: form.receipt_mime_type || undefined,
            notes: form.notes,
          };
          await apiPost(`/private/travel/claims/${form.claim_id}/items`, payload);
          toast.success('Expense item added');
          break;
        }
        case 'submitRequest':
          await apiPost(`/private/travel/requests/${form.target_id}/submit`, {});
          toast.success('Request submitted for approval');
          break;
        case 'reviewRequest': {
          const payload: { action: 'approve' | 'reject'; notes?: string; rejection_reason?: string } = {
            action: form.decision_notes ? 'approve' : 'reject',
          };
          if (form.decision_notes) payload.notes = form.decision_notes;
          if (form.rejection_reason) payload.rejection_reason = form.rejection_reason;
          await apiPost(`/private/travel/requests/${form.target_id}/review`, payload);
          toast.success(form.decision_notes ? 'Request approved' : 'Request rejected');
          break;
        }
        case 'cancelRequest':
          await apiPost(`/private/travel/requests/${form.target_id}/cancel`, {});
          toast.success('Request cancelled');
          break;
        case 'submitClaim':
          await apiPost(`/private/travel/claims/${form.target_id}/submit`, {});
          toast.success('Claim submitted for review');
          break;
        case 'reviewClaim': {
          const payload: { action: 'approve' | 'reject'; notes?: string; rejection_reason?: string } = {
            action: form.decision_notes ? 'approve' : 'reject',
          };
          if (form.decision_notes) payload.notes = form.decision_notes;
          if (form.rejection_reason) payload.rejection_reason = form.rejection_reason;
          await apiPost(`/private/travel/claims/${form.target_id}/review`, payload);
          toast.success(form.decision_notes ? 'Claim approved' : 'Claim rejected');
          break;
        }
        case 'reimburseClaim':
          await apiPost(`/private/travel/claims/${form.target_id}/reimburse`, {
            reimbursement_reference: form.reimbursement_reference,
            payment_method: form.payment_method,
          });
          toast.success('Claim reimbursed');
          break;
        case 'cancelClaim':
          await apiPost(`/private/travel/claims/${form.target_id}/cancel`, {});
          toast.success('Claim cancelled');
          break;
      }
      close();
      void load();
    } catch (error) {
      toast.error(apiErrorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const deleteConfirm = async (endpoint: string, id: string, successMsg: string) => {
    if (!confirm('Are you sure you want to delete this?')) return;
    try {
      await apiDelete(`${endpoint}/${id}`);
      toast.success(successMsg);
      void load();
    } catch (error) {
      toast.error(apiErrorMessage(error));
    }
  };

  // Render helpers
  const renderOverview = () => (
    <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
      <Card className="p-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm text-slate-500">Total Requests</p>
            <p className="text-2xl font-bold">{summary?.total || 0}</p>
          </div>
          <div className="p-3 bg-slate-100 rounded-lg"><Airplane className="h-6 w-6 text-slate-600" /></div>
        </div>
        <p className="mt-2 text-xs text-slate-500">Pending: {summary?.pending_approval || 0} | Budget: {money(summary?.total_budget)}</p>
      </Card>
      <Card className="p-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm text-slate-500">Total Claims</p>
            <p className="text-2xl font-bold">{claimSummary?.total || 0}</p>
          </div>
          <div className="p-3 bg-emerald-100 rounded-lg"><DollarSign className="h-6 w-6 text-emerald-600" /></div>
        </div>
        <p className="mt-2 text-xs text-slate-500">Pending Review: {claimSummary?.pending_review || 0} | Total: {money(claimSummary?.total_amount)}</p>
      </Card>
      <Card className="p-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm text-slate-500">Active Bookings</p>
            <p className="text-2xl font-bold">{bookings?.filter((b: any) => ['booked', 'confirmed'].includes(b.booking_status)).length || 0}</p>
          </div>
          <div className="p-3 bg-blue-100 rounded-lg"><Ticket className="h-6 w-6 text-blue-600" /></div>
        </div>
        <p className="mt-2 text-xs text-slate-500">Travel policies: {policies?.filter((p: any) => p.is_active).length || 0} active</p>
      </Card>
      <Card className="p-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm text-slate-500">Per Diem Rates</p>
            <p className="text-2xl font-bold">{perDiemRates?.filter((r: any) => r.is_active).length || 0}</p>
          </div>
          <div className="p-3 bg-amber-100 rounded-lg"><Bed className="h-6 w-6 text-amber-600" /></div>
        </div>
        <p className="mt-2 text-xs text-slate-500">Reimbursed: {money(claimSummary?.reimbursed_amount)}</p>
      </Card>
    </div>
  );

  const renderRequests = () => (
    <>
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg font-semibold">Travel Requests</h3>
        <Button onClick={() => open('request')} size="sm"><Plus className="h-4 w-4 mr-2" />New Request</Button>
      </div>
      {loading ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">{[1, 2, 3, 4, 5, 6].map((i) => (
          <Card key={i} className="p-4"><Skeleton className="h-6 w-3/4" /><Skeleton className="mt-2 h-4 w-1/2" /><Skeleton className="mt-2 h-4 w-1/3" /></Card>
        ))}</div>
      ) : requests.length === 0 ? (
        <EmptyState icon="airplane" title="No travel requests" description="Create your first travel request to get started." actionLabel="Create Request" onAction={() => open('request')} />
      ) : (
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {requests.map((r) => (
            <Card key={r.id} className="p-4 hover:shadow-md transition-shadow">
              <div className="flex items-start justify-between">
                <div>
                  <p className="font-medium text-slate-900">{r.requestNumber}</p>
                  <p className="text-sm text-slate-500">{r.employeeName}</p>
                </div>
                <Badge variant={statusVariant(r.status)}>{r.status}</Badge>
              </div>
              <div className="mt-2 space-y-1 text-sm">
                <p className="text-slate-700"><Airplane className="h-3.5 w-3.5 inline mr-1" /> {r.destinationCity}{r.destinationCountry ? `, ${r.destinationCountry}` : ''}</p>
                <p className="text-slate-500"><CalendarDays className="h-3.5 w-3.5 inline mr-1" /> {r.tripStart} - {r.tripEnd}</p>
                <p className="text-slate-500"><DollarSign className="h-3.5 w-3.5 inline mr-1" /> {money(r.estimatedBudget, r.currency)}</p>
              </div>
              <div className="mt-3 flex gap-2">
                {r.status === 'draft' && (
                  <>
                    <Button variant="outline" size="sm" onClick={() => open('submitRequest', { target_id: r.id })}>Submit</Button>
                    <Button variant="outline" size="sm" onClick={() => open('cancelRequest', { target_id: r.id })}>Cancel</Button>
                  </>
                )}
                {['submitted', 'under_review'].includes(r.status) && (
                  <>
                    <Button variant="outline" size="sm" onClick={() => open('reviewRequest', { target_id: r.id, decision_notes: '' })}>Approve</Button>
                    <Button variant="destructive" size="sm" onClick={() => open('reviewRequest', { target_id: r.id, rejection_reason: '' })}>Reject</Button>
                  </>
                )}
                <Button variant="ghost" size="sm" onClick={() => setTab('bookings')}>Bookings</Button>
              </div>
            </Card>
          ))}
        </div>
      )}
    </>
  );

  const renderBookings = () => (
    <>
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg font-semibold">Travel Bookings</h3>
        <Button onClick={() => open('booking')} size="sm"><Plus className="h-4 w-4 mr-2" />Add Booking</Button>
      </div>
      {loading ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">{[1, 2, 3, 4, 5, 6].map((i) => (
          <Card key={i} className="p-4"><Skeleton className="h-6 w-3/4" /><Skeleton className="mt-2 h-4 w-1/2" /></Card>
        ))}</div>
      ) : bookings.length === 0 ? (
        <EmptyState icon="ticket" title="No bookings" description="Add travel bookings for approved requests." actionLabel="Add Booking" onAction={() => open('booking')} />
      ) : (
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {bookings.map((b) => (
            <Card key={b.id} className="p-4 hover:shadow-md transition-shadow">
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-2">
                  <div className="p-1.5 bg-slate-100 rounded">{bookingTypeIcon(b.bookingType)}</div>
                  <div>
                    <p className="font-medium text-slate-900">{b.bookingReference}</p>
                    <p className="text-xs text-slate-500">{b.provider}</p>
                  </div>
                </div>
                <Badge variant={statusVariant(b.bookingStatus)}>{b.bookingStatus}</Badge>
              </div>
              <div className="mt-2 space-y-1 text-sm">
                <p className="text-slate-700">{b.fromLocation} → {b.toLocation}</p>
                <p className="text-slate-500">{b.departureDate}{b.returnDate ? ` - ${b.returnDate}` : ''}</p>
                <p className="text-slate-500">{money(b.amount, b.currency)}</p>
              </div>
              <div className="mt-3">
                <Button variant="outline" size="sm" onClick={() => deleteConfirm('/private/travel/bookings', b.id, 'Booking deleted')}>Delete</Button>
              </div>
            </Card>
          ))}
        </div>
      )}
    </>
  );

  const renderPolicies = () => (
    <>
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg font-semibold">Travel Policies</h3>
        <Button onClick={() => open('policy')} size="sm"><Plus className="h-4 w-4 mr-2" />New Policy</Button>
      </div>
      {loading ? (
        <div className="grid gap-4">{[1, 2, 3, 4].map((i) => <Card key={i} className="p-4"><Skeleton className="h-6 w-1/2" /></Card>)}</div>
      ) : policies.length === 0 ? (
        <EmptyState icon="shield" title="No travel policies" description="Define spending limits per category." actionLabel="Create Policy" onAction={() => open('policy')} />
      ) : (
        <div className="space-y-2">
          {policies.map((p) => (
            <Card key={p.id} className="p-4">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div>
                  <p className="font-medium text-slate-900 capitalize">{p.category}</p>
                  <p className="text-sm text-slate-500">{p.policyName}</p>
                </div>
                <div className="flex items-center gap-3 text-sm">
                  <span className="text-slate-500">Limit: {money(p.limitAmount, p.currency)} / {p.limitPeriod}</span>
                  <Badge variant={p.isActive ? 'default' : 'secondary'}>{p.isActive ? 'Active' : 'Inactive'}</Badge>
                  {p.autoApproveBelow && <span className="text-emerald-600 text-xs">{'Auto-approve < ' + money(p.autoApproveBelow, p.currency)}</span>}
                </div>
              </div>
              {p.applicableRoutes && <p className="mt-1 text-xs text-slate-400">Routes: {JSON.stringify(p.applicableRoutes).slice(0, 100)}</p>}
            </Card>
          ))}
        </div>
      )}
    </>
  );

  const renderPerDiem = () => (
    <>
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg font-semibold">Per Diem Rates</h3>
        <Button onClick={() => open('perDiem')} size="sm"><Plus className="h-4 w-4 mr-2" />New Rate</Button>
      </div>
      {loading ? (
        <div className="grid gap-4">{[1, 2, 3, 4].map((i) => <Card key={i} className="p-4"><Skeleton className="h-6 w-1/2" /></Card>)}</div>
      ) : perDiemRates.length === 0 ? (
        <EmptyState icon="utensils" title="No per diem rates" description="Set daily allowances by location." actionLabel="Add Rate" onAction={() => open('perDiem')} />
      ) : (
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {perDiemRates.map((r) => (
            <Card key={r.id} className="p-4 hover:shadow-md transition-shadow">
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-medium text-slate-900">{r.location}, {r.country}</p>
                  <p className="text-sm text-slate-500">{r.effectiveFrom} - {r.effectiveTo || 'ongoing'}</p>
                </div>
                <Badge variant={r.isActive ? 'default' : 'secondary'}>{r.isActive ? 'Active' : 'Inactive'}</Badge>
              </div>
              <p className="mt-2 text-2xl font-bold text-slate-900">{money(r.dailyAmount, r.currency)}/day</p>
              <div className="mt-3">
                <Button variant="outline" size="sm" onClick={() => deleteConfirm('/private/travel/per-diem-rates', r.id, 'Rate deleted')}>Delete</Button>
              </div>
            </Card>
          ))}
        </div>
      )}
    </>
  );

  const renderClaims = () => (
    <>
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg font-semibold">Travel Expense Claims</h3>
        <Button onClick={() => open('claim')} size="sm"><Plus className="h-4 w-4 mr-2" />New Claim</Button>
      </div>
      {loading ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">{[1, 2, 3, 4, 5, 6].map((i) => (
          <Card key={i} className="p-4"><Skeleton className="h-6 w-3/4" /><Skeleton className="mt-2 h-4 w-1/2" /></Card>
        ))}</div>
      ) : claims.length === 0 ? (
        <EmptyState icon="credit-card" title="No expense claims" description="Submit travel expense claims for reimbursement." actionLabel="Create Claim" onAction={() => open('claim')} />
      ) : (
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {claims.map((c) => (
            <Card key={c.id} className="p-4 hover:shadow-md transition-shadow">
              <div className="flex items-start justify-between">
                <div>
                  <p className="font-medium text-slate-900">{c.claimNumber}</p>
                  <p className="text-sm text-slate-500">{c.employeeName}</p>
                </div>
                <Badge variant={statusVariant(c.claimStatus)}>{c.claimStatus}</Badge>
              </div>
              <div className="mt-2 space-y-1 text-sm">
                {c.tripStart && <p className="text-slate-500"><CalendarDays className="h-3.5 w-3.5 inline mr-1" /> {c.tripStart} - {c.tripEnd}</p>}
                <p className="text-slate-700 font-medium">{money(c.totalAmount, c.currency)}</p>
              </div>
              <div className="mt-3 flex gap-2 flex-wrap">
                {c.claimStatus === 'draft' && (
                  <>
                    <Button variant="outline" size="sm" onClick={() => open('claimItem', { claim_id: c.id })}>Add Item</Button>
                    <Button variant="outline" size="sm" onClick={() => open('submitClaim', { target_id: c.id })}>Submit</Button>
                    <Button variant="outline" size="sm" onClick={() => open('cancelClaim', { target_id: c.id })}>Cancel</Button>
                  </>
                )}
                {['submitted', 'under_review'].includes(c.claimStatus) && (
                  <>
                    <Button variant="outline" size="sm" onClick={() => open('reviewClaim', { target_id: c.id, decision_notes: '' })}>Approve</Button>
                    <Button variant="destructive" size="sm" onClick={() => open('reviewClaim', { target_id: c.id, rejection_reason: '' })}>Reject</Button>
                  </>
                )}
                {c.claimStatus === 'approved' && (
                  <Button variant="outline" size="sm" onClick={() => open('reimburseClaim', { target_id: c.id })}>Reimburse</Button>
                )}
                {c.claimStatus === 'reimbursed' && (
                  <Badge variant="default">Paid</Badge>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}
    </>
  );

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Travel & Expense Management</h1>
          <p className="text-slate-500">Manage travel requests, bookings, policies, per diem rates, and expense claims</p>
        </div>
        <Button variant="outline" onClick={load} disabled={loading}><RefreshCw className={cn('h-4 w-4 mr-2', loading && 'animate-spin')} />Refresh</Button>
      </div>

      <div className="border-b border-slate-200">
        <nav className="flex gap-1 overflow-x-auto pb-1" role="tablist">
          {[
            { id: 'overview', label: 'Overview', icon: <Airplane className="h-4 w-4" /> },
            { id: 'requests', label: 'Requests', icon: <FileText className="h-4 w-4" /> },
            { id: 'bookings', label: 'Bookings', icon: <Ticket className="h-4 w-4" /> },
            { id: 'policies', label: 'Policies', icon: <Shield className="h-4 w-4" /> },
            { id: 'perDiem', label: 'Per Diem', icon: <Bed className="h-4 w-4" /> },
            { id: 'claims', label: 'Claims', icon: <CreditCard className="h-4 w-4" /> },
          ].map((t) => (
            <button
              key={t.id}
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => setTab(t.id as Tab)}
              className={cn(
                'flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-t-lg whitespace-nowrap transition-colors',
                tab === t.id
                  ? 'bg-white border-b-2 border-slate-900 text-slate-900'
                  : 'text-slate-500 hover:text-slate-700 hover:bg-slate-50'
              )}
            >
              {t.icon} {t.label}
            </button>
          ))}
        </nav>
      </div>

      <div className="space-y-4">
        {tab === 'overview' && renderOverview()}
        {tab === 'requests' && renderRequests()}
        {tab === 'bookings' && renderBookings()}
        {tab === 'policies' && renderPolicies()}
        {tab === 'perDiem' && renderPerDiem()}
        {tab === 'claims' && renderClaims()}
      </div>

      {/* Modals */}
      <Modal isOpen={action === 'request'} onClose={close} title="New Travel Request" size="lg">
        <div className="grid gap-4 md:grid-cols-2">
          <div className="md:col-span-2">
            <label className="block text-sm font-medium mb-1">Purpose *</label>
            <Textarea value={form.purpose} onChange={(e) => setField('purpose', e.target.value)} placeholder="Business purpose of travel" rows={3} required />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Destination City *</label>
            <Input value={form.destination_city} onChange={(e) => setField('destination_city', e.target.value)} placeholder="City" required />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Destination Country</label>
            <Input value={form.destination_country} onChange={(e) => setField('destination_country', e.target.value)} placeholder="Country" />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Trip Start *</label>
            <Input type="date" value={form.trip_start} onChange={(e) => setField('trip_start', e.target.value)} required />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Trip End *</label>
            <Input type="date" value={form.trip_end} onChange={(e) => setField('trip_end', e.target.value)} required />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Estimated Budget</label>
            <Input type="number" step="0.01" value={form.estimated_budget} onChange={(e) => setField('estimated_budget', e.target.value)} placeholder="0.00" />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Currency</label>
            <Select value={form.currency} onValueChange={(value) => setField('currency', value)} options={['INR', 'USD', 'EUR', 'GBP', 'AED', 'SGD']} />
          </div>
          <div className="md:col-span-2">
            <Button className="w-full" onClick={submit} disabled={busy}>{busy ? 'Saving...' : 'Create Request'}</Button>
          </div>
        </div>
      </Modal>

      <Modal isOpen={action === 'booking'} onClose={close} title="Add Booking" size="lg">
        <div className="grid gap-4 md:grid-cols-2">
          <div className="md:col-span-2">
            <label className="block text-sm font-medium mb-1">Travel Request *</label>
            <Select value={form.travel_request_id} onValueChange={(value) => setField('travel_request_id', value)} options={requests.filter(r => ['approved', 'completed'].includes(r.status)).map(r => ({ value: r.id, label: `${r.requestNumber} - ${r.destinationCity} (${r.tripStart} to ${r.tripEnd})` }))} placeholder="Select approved request" required />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Booking Type *</label>
            <Select value={form.booking_type} onValueChange={(value) => setField('booking_type', value)} options={BOOKING_TYPES.map(t => ({ value: t, label: t.charAt(0).toUpperCase() + t.slice(1) }))} required />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Booking Reference *</label>
            <Input value={form.booking_reference} onChange={(e) => setField('booking_reference', e.target.value)} placeholder="PNR / Confirmation #" required />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Provider *</label>
            <Input value={form.provider} onChange={(e) => setField('provider', e.target.value)} placeholder="Airline, Hotel, etc." required />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">From Location</label>
            <Input value={form.from_location} onChange={(e) => setField('from_location', e.target.value)} placeholder="Origin" />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">To Location</label>
            <Input value={form.to_location} onChange={(e) => setField('to_location', e.target.value)} placeholder="Destination" />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Departure Date</label>
            <Input type="date" value={form.departure_date} onChange={(e) => setField('departure_date', e.target.value)} />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Return Date</label>
            <Input type="date" value={form.return_date} onChange={(e) => setField('return_date', e.target.value)} />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Amount *</label>
            <Input type="number" step="0.01" value={form.amount} onChange={(e) => setField('amount', e.target.value)} placeholder="0.00" required />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Currency</label>
            <Select value={form.currency} onValueChange={(value) => setField('currency', value)} options={['INR', 'USD', 'EUR', 'GBP']} />
          </div>
          <div className="md:col-span-2">
            <label className="block text-sm font-medium mb-1">Receipt URL</label>
            <Input value={form.receipt_file_url} onChange={(e) => setField('receipt_file_url', e.target.value)} placeholder="https://..." />
          </div>
          <div className="md:col-span-2">
            <Button className="w-full" onClick={submit} disabled={busy}>{busy ? 'Saving...' : 'Add Booking'}</Button>
          </div>
        </div>
      </Modal>

      <Modal isOpen={action === 'policy'} onClose={close} title="New Travel Policy" size="lg">
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <label className="block text-sm font-medium mb-1">Policy Name</label>
            <Input value={form.policy_name} onChange={(e) => setField('policy_name', e.target.value)} placeholder="e.g., Domestic Flight Limit" />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Category *</label>
            <Select value={form.category} onValueChange={(value) => setField('category', value)} options={POLICY_CATEGORIES.map(t => ({ value: t, label: t.charAt(0).toUpperCase() + t.slice(1) }))} required />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Limit Amount *</label>
            <Input type="number" step="0.01" value={form.limit_amount} onChange={(e) => setField('limit_amount', e.target.value)} placeholder="0.00" required />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Limit Period *</label>
            <Select value={form.limit_period} onValueChange={(value) => setField('limit_period', value)} options={POLICY_LIMIT_PERIODS.map(t => ({ value: t, label: t.replace('_', ' ').toUpperCase() }))} required />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Currency</label>
            <Select value={form.currency} onValueChange={(value) => setField('currency', value)} options={['INR', 'USD', 'EUR']} />
          </div>
          <div className="flex items-center gap-2">
            <input type="checkbox" id="requires_receipt" checked={form.requires_receipt === 'true'} onChange={(e) => setField('requires_receipt', e.target.checked.toString())} className="rounded border-slate-300" />
            <label htmlFor="requires_receipt" className="text-sm">Requires Receipt</label>
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Auto-approve Below</label>
            <Input type="number" step="0.01" value={form.auto_approve_below} onChange={(e) => setField('auto_approve_below', e.target.value)} placeholder="0 = disabled" />
          </div>
          <div className="md:col-span-2">
            <label className="block text-sm font-medium mb-1">Applicable Routes (JSON)</label>
            <Textarea value={form.applicable_routes} onChange={(e) => setField('applicable_routes', e.target.value)} placeholder='{"from": "DEL", "to": ["BOM", "BLR"]}' rows={3} />
          </div>
          <div className="md:col-span-2">
            <label className="block text-sm font-medium mb-1">Notes</label>
            <Textarea value={form.notes} onChange={(e) => setField('notes', e.target.value)} rows={2} />
          </div>
          <div className="md:col-span-2">
            <Button className="w-full" onClick={submit} disabled={busy}>{busy ? 'Saving...' : 'Create Policy'}</Button>
          </div>
        </div>
      </Modal>

      <Modal isOpen={action === 'perDiem'} onClose={close} title="New Per Diem Rate" size="md">
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <label className="block text-sm font-medium mb-1">Location *</label>
            <Input value={form.location} onChange={(e) => setField('location', e.target.value)} placeholder="City" required />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Country *</label>
            <Input value={form.country} onChange={(e) => setField('country', e.target.value)} placeholder="Country" required />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Currency</label>
            <Select value={form.currency} onValueChange={(value) => setField('currency', value)} options={['INR', 'USD', 'EUR']} />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Daily Amount *</label>
            <Input type="number" step="0.01" value={form.daily_amount} onChange={(e) => setField('daily_amount', e.target.value)} placeholder="0.00" required />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Effective From *</label>
            <Input type="date" value={form.effective_from} onChange={(e) => setField('effective_from', e.target.value)} required />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Effective To</label>
            <Input type="date" value={form.effective_to} onChange={(e) => setField('effective_to', e.target.value)} />
          </div>
          <div className="md:col-span-2">
            <Button className="w-full" onClick={submit} disabled={busy}>{busy ? 'Saving...' : 'Create Rate'}</Button>
          </div>
        </div>
      </Modal>

      <Modal isOpen={action === 'claim'} onClose={close} title="New Expense Claim" size="md">
        <div className="grid gap-4 md:grid-cols-2">
          <div className="md:col-span-2">
            <label className="block text-sm font-medium mb-1">Employee *</label>
            <Select value={form.employee_id} onValueChange={(value) => setField('employee_id', value)} options={[]} placeholder="Search employee..." required />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Linked Travel Request</label>
            <Select value={form.travel_request_id} onValueChange={(value) => setField('travel_request_id', value)} options={requests.filter(r => r.status === 'approved').map(r => ({ value: r.id, label: `${r.requestNumber} - ${r.destinationCity}` }))} placeholder="Optional" />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Trip Start</label>
            <Input type="date" value={form.trip_start} onChange={(e) => setField('trip_start', e.target.value)} />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Trip End</label>
            <Input type="date" value={form.trip_end} onChange={(e) => setField('trip_end', e.target.value)} />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Currency</label>
            <Select value={form.currency} onValueChange={(value) => setField('currency', value)} options={['INR', 'USD', 'EUR']} />
          </div>
          <div className="md:col-span-2">
            <Button className="w-full" onClick={submit} disabled={busy}>{busy ? 'Saving...' : 'Create Claim'}</Button>
          </div>
        </div>
      </Modal>

      <Modal isOpen={action === 'claimItem'} onClose={close} title="Add Expense Item" size="lg">
        <div className="grid gap-4 md:grid-cols-2">
          <input type="hidden" value={form.claim_id} onChange={(e) => setField('claim_id', e.target.value)} />
          <div>
            <label className="block text-sm font-medium mb-1">Category *</label>
            <Select value={form.category} onValueChange={(value) => setField('category', value)} options={CLAIM_CATEGORIES.map(t => ({ value: t, label: t.charAt(0).toUpperCase() + t.slice(1) }))} required />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Amount *</label>
            <Input type="number" step="0.01" value={form.amount} onChange={(e) => setField('amount', e.target.value)} placeholder="0.00" required />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Date *</label>
            <Input type="date" value={form.spent_at} onChange={(e) => setField('spent_at', e.target.value)} required />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Currency</label>
            <Select value={form.currency} onValueChange={(value) => setField('currency', value)} options={['INR', 'USD', 'EUR']} />
          </div>
          <div className="md:col-span-2">
            <label className="block text-sm font-medium mb-1">Description *</label>
            <Input value={form.description} onChange={(e) => setField('description', e.target.value)} placeholder="Expense description" required />
          </div>
          <div className="md:col-span-2">
            <label className="block text-sm font-medium mb-1">Merchant</label>
            <Input value={form.merchant} onChange={(e) => setField('merchant', e.target.value)} placeholder="Vendor name" />
          </div>
          <div className="md:col-span-2">
            <label className="block text-sm font-medium mb-1">Receipt URL</label>
            <Input value={form.receipt_file_url} onChange={(e) => setField('receipt_file_url', e.target.value)} placeholder="https://..." />
          </div>
          <div className="md:col-span-2">
            <Button className="w-full" onClick={submit} disabled={busy}>{busy ? 'Saving...' : 'Add Item'}</Button>
          </div>
        </div>
      </Modal>

      {/* Action modals */}
      {['submitRequest', 'cancelRequest'].includes(action || '') && (
        <Modal isOpen={!!action} onClose={close} title={action === 'submitRequest' ? 'Submit Request' : 'Cancel Request'} size="sm">
          <p className="text-slate-600 mb-4">{action === 'submitRequest' ? 'Submit this travel request for approval?' : 'Cancel this travel request?'}</p>
          <Button className="w-full" onClick={submit} disabled={busy} variant={action === 'cancelRequest' ? 'destructive' : 'default'}>{busy ? 'Processing...' : (action === 'submitRequest' ? 'Submit' : 'Cancel')}</Button>
        </Modal>
      )}

      {['reviewRequest', 'reviewClaim'].includes(action || '') && (
        <Modal isOpen={!!action} onClose={close} title={action === 'reviewRequest' ? 'Review Request' : 'Review Claim'} size="lg">
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium mb-1">Action</label>
              <Select 
                value={form.decision_notes ? 'approve' : (form.rejection_reason ? 'reject' : '')} 
                onValueChange={(v) => {
                  if (v === 'approve') { setField('decision_notes', 'Approved'); setField('rejection_reason', ''); }
                  else { setField('rejection_reason', ''); setField('decision_notes', ''); }
                }} 
                options={[{ value: 'approve', label: 'Approve' }, { value: 'reject', label: 'Reject' }]} 
                placeholder="Select action"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Notes (for approval)</label>
              <Textarea value={form.decision_notes} onChange={(e) => setField('decision_notes', e.target.value)} rows={2} />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Rejection Reason (required for reject)</label>
              <Textarea value={form.rejection_reason} onChange={(e) => setField('rejection_reason', e.target.value)} rows={3} required={!!form.rejection_reason} />
            </div>
            <Button className="w-full" onClick={submit} disabled={busy} variant={form.rejection_reason ? 'destructive' : 'default'}>{busy ? 'Processing...' : (form.rejection_reason ? 'Reject' : 'Approve')}</Button>
          </div>
        </Modal>
      )}

      {['submitClaim', 'cancelClaim'].includes(action || '') && (
        <Modal isOpen={!!action} onClose={close} title={action === 'submitClaim' ? 'Submit Claim' : 'Cancel Claim'} size="sm">
          <p className="text-slate-600 mb-4">{action === 'submitClaim' ? 'Submit this expense claim for review?' : 'Cancel this expense claim?'}</p>
          <Button className="w-full" onClick={submit} disabled={busy} variant={action === 'cancelClaim' ? 'destructive' : 'default'}>{busy ? 'Processing...' : (action === 'submitClaim' ? 'Submit' : 'Cancel')}</Button>
        </Modal>
      )}

      {action === 'reimburseClaim' && (
        <Modal isOpen={true} onClose={close} title="Reimburse Claim" size="md">
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium mb-1">Reimbursement Reference *</label>
              <Input value={form.reimbursement_reference} onChange={(e) => setField('reimbursement_reference', e.target.value)} placeholder="Transaction ID / UTR" required />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Payment Method *</label>
              <Input value={form.payment_method} onChange={(e) => setField('payment_method', e.target.value)} placeholder="Bank Transfer, UPI, etc." required />
            </div>
            <Button className="w-full" onClick={submit} disabled={busy}>{busy ? 'Processing...' : 'Reimburse'}</Button>
          </div>
        </Modal>
      )}

      <Toaster position="top-right" />
    </div>
  );
}