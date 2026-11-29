'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Shield,
  Plus,
  AlertCircle,
  Clock,
  CheckCircle2,
  XCircle,
  Calendar,
  FileText,
  UserPlus,
  MoreVertical,
} from 'lucide-react';
import { apiGet, apiPost, apiPatch, apiErrorMessage } from '@/lib/api';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge, getStatusBadge } from '@/components/ui/badge';
import { Modal } from '@/components/ui/modal';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { Toaster, toast } from 'sonner';

interface Plan {
  id: string;
  name: string;
  description: string;
  coverage_months: number;
  response_hours: number;
  resolution_hours: number;
  visits_per_year: number;
  parts_covered: boolean;
  is_active: boolean;
}

interface Registration {
  id: string;
  registration_number: string;
  product_name: string;
  serial_number: string;
  supplier_name: string;
  po_number: string;
  customer_name: string;
  customer_contact: string;
  warranty_end_date: string;
  status: string;
  created_at: string;
}

interface Ticket {
  id: string;
  ticket_number: string;
  customer_name: string;
  customer_contact: string;
  title: string;
  description: string;
  service_type: string;
  priority: string;
  status: string;
  response_due_at: string | null;
  resolution_due_at: string | null;
  first_response_at: string | null;
  resolved_at: string | null;
  assigned_to: string | null;
  assigned_to_name: string;
  sla?: { response: string; resolution: string };
  created_at: string;
}

interface Summary {
  tickets: {
    open: number;
    breached_sla: number;
    resolved: number;
    closed: number;
  };
  warranties: {
    active: number;
    expired: number;
    void: number;
    expiring_90d: number;
  };
  plans: number;
}

const SERVICE_TYPES = [
  { value: 'warranty_claim', label: 'Warranty claim' },
  { value: 'amc_visit', label: 'AMC visit' },
  { value: 'paid_repair', label: 'Paid repair' },
  { value: 'installation', label: 'Installation' },
];

const PRIORITIES = [
  { value: 'low', label: 'Low' },
  { value: 'normal', label: 'Normal' },
  { value: 'high', label: 'High' },
  { value: 'critical', label: 'Critical' },
];

const STATUSES = [
  { value: 'open', label: 'Open' },
  { value: 'assigned', label: 'Assigned' },
  { value: 'in_progress', label: 'In progress' },
  { value: 'resolved', label: 'Resolved' },
  { value: 'closed', label: 'Closed' },
  { value: 'cancelled', label: 'Cancelled' },
];

const SLA_LABELS: Record<string, string> = {
  on_track: 'On track',
  due_soon: 'Due soon',
  breached: 'Breached',
  met: 'Met',
  not_applicable: 'N/A',
};

function slaColor(state: string): 'success' | 'secondary' | 'destructive' | 'outline' {
  if (state === 'on_track') return 'success';
  if (state === 'due_soon') return 'secondary';
  if (state === 'breached') return 'destructive';
  if (state === 'met') return 'outline';
  return 'outline';
}

export default function WarrantyPage() {
  const [summary, setSummary] = useState<Summary | null>(null);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [registrations, setRegistrations] = useState<Registration[]>([]);
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'overview' | 'plans' | 'registrations' | 'tickets'>('overview');
  const [planOpen, setPlanOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState<Plan | null>(null);
  const [regOpen, setRegOpen] = useState(false);
  const [editingReg, setEditingReg] = useState<Registration | null>(null);
  const [ticketOpen, setTicketOpen] = useState(false);
  const [editingTicket, setEditingTicket] = useState<Ticket | null>(null);
  const [saving, setSaving] = useState(false);

  const [planForm, setPlanForm] = useState({
    name: '',
    description: '',
    coverage_months: 12,
    response_hours: 24,
    resolution_hours: 120,
    visits_per_year: 0,
    parts_covered: true,
    is_active: true,
  });

  const [regForm, setRegForm] = useState({
    product_name: '',
    serial_number: '',
    supplier_name: '',
    po_number: '',
    customer_name: '',
    customer_contact: '',
    sold_date: new Date().toISOString().slice(0, 10),
    coverage_months: 12,
    response_hours: 24,
    resolution_hours: 120,
    warranty_plan_id: '',
    notes: '',
  });

  const [ticketForm, setTicketForm] = useState({
    title: '',
    description: '',
    customer_name: '',
    customer_contact: '',
    service_type: 'warranty_claim',
    priority: 'normal',
    registration_id: '',
    scheduled_at: '',
  });

  const fetchAll = async () => {
    try {
      const [sumRes, planRes, regRes, ticketRes] = await Promise.all([
        apiGet<Summary>('/private/warranty/summary'),
        apiGet<Plan[]>('/private/warranty/plans'),
        apiGet<Registration[]>('/private/warranty/registrations'),
        apiGet<Ticket[]>('/private/warranty/tickets'),
      ]);
      setSummary(sumRes);
      setPlans(Array.isArray(planRes) ? planRes : []);
      setRegistrations(Array.isArray(regRes) ? regRes : []);
      setTickets(Array.isArray(ticketRes) ? ticketRes : []);
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Could not load warranty & field service'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchAll();
  }, []);

  const openPlanModal = (plan: Plan | null) => {
    if (plan) {
      setEditingPlan(plan);
      setPlanForm({
        name: plan.name,
        description: plan.description,
        coverage_months: plan.coverage_months,
        response_hours: plan.response_hours,
        resolution_hours: plan.resolution_hours,
        visits_per_year: plan.visits_per_year,
        parts_covered: plan.parts_covered,
        is_active: plan.is_active,
      });
    } else {
      setEditingPlan(null);
      setPlanForm({
        name: '',
        description: '',
        coverage_months: 12,
        response_hours: 24,
        resolution_hours: 120,
        visits_per_year: 0,
        parts_covered: true,
        is_active: true,
      });
    }
    setPlanOpen(true);
  };

  const savePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editingPlan) {
        await apiPatch(`/private/warranty/plans/${editingPlan.id}`, planForm);
        toast.success('Plan updated');
      } else {
        await apiPost('/private/warranty/plans', planForm);
        toast.success('Plan created');
      }
      setPlanOpen(false);
      await fetchAll();
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Could not save the plan'));
    } finally {
      setSaving(false);
    }
  };

  const openRegModal = (reg: Registration | null) => {
    if (reg) {
      setEditingReg(reg);
      setRegForm({
        product_name: reg.product_name,
        serial_number: reg.serial_number,
        supplier_name: reg.supplier_name,
        po_number: reg.po_number,
        customer_name: reg.customer_name,
        customer_contact: reg.customer_contact,
        sold_date: new Date(reg.warranty_end_date).toISOString().slice(0, 10),
        coverage_months: 12,
        response_hours: 24,
        resolution_hours: 120,
        warranty_plan_id: '',
        notes: '',
      });
    } else {
      setEditingReg(null);
      setRegForm({
        product_name: '',
        serial_number: '',
        supplier_name: '',
        po_number: '',
        customer_name: '',
        customer_contact: '',
        sold_date: new Date().toISOString().slice(0, 10),
        coverage_months: 12,
        response_hours: 24,
        resolution_hours: 120,
        warranty_plan_id: '',
        notes: '',
      });
    }
    setRegOpen(true);
  };

  const saveRegistration = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiPost('/private/warranty/registrations', regForm);
      toast.success('Warranty registered');
      setRegOpen(false);
      await fetchAll();
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Could not register the warranty'));
    } finally {
      setSaving(false);
    }
  };

  const openTicketModal = (ticket: Ticket | null) => {
    if (ticket) {
      setEditingTicket(ticket);
      setTicketForm({
        title: ticket.title,
        description: ticket.description,
        customer_name: ticket.customer_name,
        customer_contact: ticket.customer_contact,
        service_type: ticket.service_type,
        priority: ticket.priority,
        registration_id: '',
        scheduled_at: '',
      });
    } else {
      setEditingTicket(null);
      setTicketForm({
        title: '',
        description: '',
        customer_name: '',
        customer_contact: '',
        service_type: 'warranty_claim',
        priority: 'normal',
        registration_id: '',
        scheduled_at: '',
      });
    }
    setTicketOpen(true);
  };

  const saveTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editingTicket) {
        await apiPatch(`/private/warranty/tickets/${editingTicket.id}`, ticketForm);
        toast.success('Ticket updated');
      } else {
        await apiPost('/private/warranty/tickets', ticketForm);
        toast.success('Ticket created');
      }
      setTicketOpen(false);
      await fetchAll();
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Could not save the ticket'));
    } finally {
      setSaving(false);
    }
  };

  const transitionTicket = async (ticket: Ticket, nextStatus: string, notes?: string) => {
    try {
      const res = await apiPost(`/private/warranty/tickets/${ticket.id}/transition`, {
        status: nextStatus,
        resolution_notes: notes,
      });
      toast.success(`Ticket ${nextStatus}`);
      await fetchAll();
      return res;
    } catch (err) {
      toast.error(apiErrorMessage(err, `Could not ${nextStatus} the ticket`));
      return null;
    }
  };

  const assignTicket = async (ticket: Ticket) => {
    const assigneeId = window.prompt('Assignee user ID (UUID):');
    if (!assigneeId) return;
    try {
      await apiPost(`/private/warranty/tickets/${ticket.id}/assign`, { assigned_to: assigneeId });
      toast.success('Ticket assigned');
      await fetchAll();
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Could not assign the ticket'));
    }
  };

  const breachedTickets = useMemo(
    () => tickets.filter((t) => t.sla?.response === 'breached' || t.sla?.resolution === 'breached'),
    [tickets],
  );

  if (loading) return <Skeleton className="h-96 w-full" />;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Warranty & Field Service</h1>
          <p className="mt-1 text-sm text-slate-500">
            Register warranties, track SLA-backed service tickets and escalate critical
            issues to the Operations Center.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {[
          { label: 'Active warranties', value: summary?.warranties?.active ?? 0, icon: Shield },
          { label: 'Expiring (90d)', value: summary?.warranties?.expiring_90d ?? 0, icon: Calendar },
          { label: 'Open tickets', value: summary?.tickets?.open ?? 0, icon: FileText },
          { label: 'SLA breached', value: summary?.tickets?.breached_sla ?? 0, icon: AlertCircle },
          { label: 'Plans', value: summary?.plans ?? 0, icon: Shield },
        ].map((kpi) => (
          <Card key={kpi.label} className="!rounded-none border-slate-200 bg-white p-3 shadow-none">
            <div className="flex items-center justify-between">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                {kpi.label}
              </p>
              <kpi.icon className="h-4 w-4 text-slate-300" />
            </div>
            <p className="mt-1 text-xl font-bold tabular-nums text-slate-900">{kpi.value}</p>
          </Card>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {([
          ['overview', 'Overview'],
          ['plans', 'Plans'],
          ['registrations', 'Registrations'],
          ['tickets', 'Tickets'],
        ] as const).map(([key, label]) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className={`px-3 py-1.5 text-xs font-bold uppercase tracking-wider ${
              tab === key ? 'bg-slate-900 text-white' : 'border border-slate-200 text-slate-500 hover:text-slate-900'
            } rounded-none`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'overview' ? (
        <div className="grid gap-3 md:grid-cols-2">
          <Card className="!rounded-none border-slate-200 bg-white p-4 shadow-none">
            <h3 className="text-sm font-bold text-slate-900 mb-3">SLA Breach Alerts</h3>
            {breachedTickets.length === 0 ? (
              <EmptyState
                icon={<CheckCircle2 className="h-8 w-8" />}
                title="No SLA breaches"
                description="All open tickets are within their response and resolution windows."
              />
            ) : (
              <div className="space-y-2">
                {breachedTickets.map((ticket) => (
                  <Card
                    key={ticket.id}
                    className="!rounded-none border-red-300 bg-red-50 p-3 shadow-none"
                  >
                    <div className="flex items-start justify-between">
                      <div>
                        <p className="font-semibold text-slate-900">{ticket.ticket_number}</p>
                        <p className="text-xs text-slate-600">{ticket.title}</p>
                      </div>
                      <Badge variant="destructive">Breached</Badge>
                    </div>
                    <div className="mt-2 flex gap-3 text-[11px]">
                      {ticket.sla?.response === 'breached' && (
                        <span className="flex items-center gap-1 text-red-600">
                          <AlertCircle className="h-3 w-3" /> Response overdue
                        </span>
                      )}
                      {ticket.sla?.resolution === 'breached' && (
                        <span className="flex items-center gap-1 text-red-600">
                          <Clock className="h-3 w-3" /> Resolution overdue
                        </span>
                      )}
                    </div>
                  </Card>
                ))}
              </div>
            )}
          </Card>

          <Card className="!rounded-none border-slate-200 bg-white p-4 shadow-none">
            <h3 className="text-sm font-bold text-slate-900 mb-3">Expiring Warranties (90 days)</h3>
            <div className="space-y-2">
              {registrations
                .filter((r) => r.status === 'active')
                .slice(0, 10)
                .map((reg) => (
                  <div
                    key={reg.id}
                    className="flex items-center justify-between py-2 border-b border-slate-100 last:border-0"
                  >
                    <div>
                      <p className="font-medium text-slate-900">{reg.registration_number}</p>
                      <p className="text-xs text-slate-500">{reg.product_name}</p>
                    </div>
                    <Badge variant="secondary">
                      Ends {new Date(reg.warranty_end_date).toLocaleDateString('en-IN')}
                    </Badge>
                  </div>
                ))}
              {registrations.filter((r) => r.status === 'active').length === 0 && (
                <p className="text-slate-500 text-center py-4">No active warranties</p>
              )}
            </div>
          </Card>
        </div>
      ) : null}

      {tab === 'plans' ? (
        <div className="space-y-3">
          {plans.length === 0 ? (
            <EmptyState
              icon={<Shield className="h-8 w-8" />}
              title="No warranty plans yet"
              description="Create a plan to standardise coverage, response and resolution SLAs."
            />
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {plans.map((plan) => (
                <Card key={plan.id} className="!rounded-none border-slate-200 bg-white p-4 shadow-none">
                  <div className="flex items-start justify-between">
                    <div>
                      <p className="font-semibold text-slate-900">{plan.name}</p>
                      <p className="text-xs text-slate-500">{plan.description}</p>
                    </div>
                    <Badge variant={plan.is_active ? 'success' : 'secondary'}>
                      {plan.is_active ? 'Active' : 'Inactive'}
                    </Badge>
                  </div>
                  <div className="mt-3 grid grid-cols-3 gap-2 text-xs">
                    <div>
                      <p className="text-slate-400">Coverage</p>
                      <p className="font-semibold">{plan.coverage_months} months</p>
                    </div>
                    <div>
                      <p className="text-slate-400">Response SLA</p>
                      <p className="font-semibold">{plan.response_hours} hrs</p>
                    </div>
                    <div>
                      <p className="text-slate-400">Resolution SLA</p>
                      <p className="font-semibold">{plan.resolution_hours} hrs</p>
                    </div>
                  </div>
                  <div className="mt-3 flex justify-end gap-1">
                    <Button size="sm" variant="ghost" onClick={() => openPlanModal(plan)}>
                      Edit
                    </Button>
                  </div>
                </Card>
              ))}
            </div>
          )}
          <Button className="mt-3" variant="primary" onClick={() => openPlanModal(null)} leftIcon={<Plus className="h-4 w-4" />}>
            New plan
          </Button>
        </div>
      ) : null}

      {tab === 'registrations' ? (
        <div className="space-y-3">
          {registrations.length === 0 ? (
            <EmptyState
              icon={<FileText className="h-8 w-8" />}
              title="No warranty registrations"
              description="Register a product sale to activate its warranty coverage."
            />
          ) : (
            <Card className="!rounded-none border-slate-200 bg-white shadow-none">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-[9px] font-bold uppercase tracking-wider text-slate-500">
                      <th className="px-3 py-2 text-left">Reg #</th>
                      <th className="px-3 py-2 text-left">Product / Serial</th>
                      <th className="px-3 py-2 text-left">Customer</th>
                      <th className="px-3 py-2 text-left">Warranty ends</th>
                      <th className="px-3 py-2 text-left">Status</th>
                      <th className="px-3 py-2 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {registrations.map((reg) => (
                      <tr key={reg.id}>
                        <td className="px-3 py-2 font-mono text-[11px] text-slate-500">{reg.registration_number}</td>
                        <td className="px-3 py-2">
                          <p className="font-medium text-slate-900">{reg.product_name}</p>
                          <p className="text-[11px] text-slate-500">{reg.serial_number || '—'}</p>
                        </td>
                        <td className="px-3 py-2">
                          <p className="font-medium text-slate-900">{reg.customer_name}</p>
                          <p className="text-[11px] text-slate-500">{reg.customer_contact || '—'}</p>
                        </td>
                        <td className="px-3 py-2 text-slate-500">
                          {new Date(reg.warranty_end_date).toLocaleDateString('en-IN')}
                        </td>
                        <td className="px-3 py-2">
                          <Badge variant={reg.status === 'active' ? 'success' : reg.status === 'expired' ? 'secondary' : 'destructive'}>
                            {reg.status}
                          </Badge>
                        </td>
                        <td className="px-3 py-2 text-right">
                          <Button size="sm" variant="ghost" onClick={() => openRegModal(reg)}>
                            Edit
                          </Button>
                          {reg.status === 'active' ? (
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => {
                                const reason = window.prompt('Reason for voiding:');
                                if (reason) {
                                  apiPost(`/private/warranty/registrations/${reg.id}/void`, { reason })
                                    .then(() => {
                                      toast.success('Warranty voided');
                                      fetchAll();
                                    })
                                    .catch((err) => toast.error(apiErrorMessage(err)));
                                }
                              }}
                            >
                              Void
                            </Button>
                          ) : null}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
          <Button className="mt-3" variant="primary" onClick={() => openRegModal(null)} leftIcon={<Plus className="h-4 w-4" />}>
            Register warranty
          </Button>
        </div>
      ) : null}

      {tab === 'tickets' ? (
        <div className="space-y-3">
          {tickets.length === 0 ? (
            <EmptyState
              icon={<FileText className="h-8 w-8" />}
              title="No service tickets"
              description="Create a ticket for a warranty claim, AMC visit, paid repair or installation."
            />
          ) : (
            <Card className="!rounded-none border-slate-200 bg-white shadow-none">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-[9px] font-bold uppercase tracking-wider text-slate-500">
                      <th className="px-3 py-2 text-left">Ticket</th>
                      <th className="px-3 py-2 text-left">Customer</th>
                      <th className="px-3 py-2 text-left">Type / Priority</th>
                      <th className="px-3 py-2 text-left">Status</th>
                      <th className="px-3 py-2 text-left">Response SLA</th>
                      <th className="px-3 py-2 text-left">Resolution SLA</th>
                      <th className="px-3 py-2 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {tickets.map((ticket) => (
                      <tr key={ticket.id}>
                        <td className="px-3 py-2">
                          <p className="font-semibold text-slate-900">{ticket.ticket_number}</p>
                          <p className="text-[11px] text-slate-500">{ticket.title}</p>
                        </td>
                        <td className="px-3 py-2">
                          <p className="font-medium text-slate-900">{ticket.customer_name}</p>
                          <p className="text-[11px] text-slate-500">{ticket.customer_contact || '—'}</p>
                        </td>
                        <td className="px-3 py-2">
                          <Badge variant="outline">{ticket.service_type}</Badge>
                          <Badge variant="secondary">{ticket.priority}</Badge>
                        </td>
                        <td className="px-3 py-2">
                          <Badge variant={getStatusBadge(ticket.status)}>
                            {ticket.status}
                          </Badge>
                        </td>
                        <td className="px-3 py-2">
                          {ticket.sla?.response ? (
                            <Badge variant={slaColor(ticket.sla.response)}>
                              {SLA_LABELS[ticket.sla.response]}
                            </Badge>
                          ) : '—'}
                        </td>
                        <td className="px-3 py-2">
                          {ticket.sla?.resolution ? (
                            <Badge variant={slaColor(ticket.sla.resolution)}>
                              {SLA_LABELS[ticket.sla.resolution]}
                            </Badge>
                          ) : '—'}
                        </td>
                        <td className="px-3 py-2 text-right">
                          <div className="flex justify-end gap-1">
                            <Button size="sm" variant="ghost" onClick={() => openTicketModal(ticket)}>
                              Edit
                            </Button>
                            {ticket.status === 'open' || ticket.status === 'assigned' ? (
                              <Button size="sm" variant="primary" onClick={() => transitionTicket(ticket, 'in_progress')}>
                                Start
                              </Button>
                            ) : null}
                            {ticket.status === 'in_progress' ? (
                              <Button size="sm" variant="primary" onClick={() => {
                                const notes = window.prompt('Resolution notes:');
                                if (notes) transitionTicket(ticket, 'resolved', notes);
                              }}>
                                Resolve
                              </Button>
                            ) : null}
                            {ticket.status === 'resolved' ? (
                              <Button size="sm" variant="primary" onClick={() => transitionTicket(ticket, 'closed')}>
                                Close
                              </Button>
                            ) : null}
                            {ticket.status !== 'closed' && ticket.status !== 'cancelled' ? (
                              <Button size="sm" variant="ghost" onClick={() => assignTicket(ticket)} leftIcon={<UserPlus className="h-3.5 w-3.5" />}>
                                Assign
                              </Button>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
          <Button className="mt-3" variant="primary" onClick={() => openTicketModal(null)} leftIcon={<Plus className="h-4 w-4" />}>
            New ticket
          </Button>
        </div>
      ) : null}

      {/* Plan modal */}
      <Modal
        isOpen={planOpen}
        onClose={() => setPlanOpen(false)}
        title={editingPlan ? 'Edit plan' : 'New warranty plan'}
        size="lg"
      >
        <form onSubmit={savePlan} className="space-y-3">
          <Input
            label="Plan name"
            value={planForm.name}
            onChange={(e) => setPlanForm({ ...planForm, name: e.target.value })}
            required
          />
          <Textarea
            label="Description"
            value={planForm.description}
            onChange={(e) => setPlanForm({ ...planForm, description: e.target.value })}
          />
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Coverage (months)"
              type="number"
              min="1"
              max="120"
              value={planForm.coverage_months}
              onChange={(e) => setPlanForm({ ...planForm, coverage_months: Number(e.target.value) })}
            />
            <Input
              label="Visits/year"
              type="number"
              min="0"
              max="52"
              value={planForm.visits_per_year}
              onChange={(e) => setPlanForm({ ...planForm, visits_per_year: Number(e.target.value) })}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Response SLA (hours)"
              type="number"
              min="1"
              max="8760"
              value={planForm.response_hours}
              onChange={(e) => setPlanForm({ ...planForm, response_hours: Number(e.target.value) })}
            />
            <Input
              label="Resolution SLA (hours)"
              type="number"
              min="1"
              max="8760"
              value={planForm.resolution_hours}
              onChange={(e) => setPlanForm({ ...planForm, resolution_hours: Number(e.target.value) })}
            />
          </div>
          <div className="flex items-center gap-2">
            <input
              id="parts_covered"
              type="checkbox"
              checked={planForm.parts_covered}
              onChange={(e) => setPlanForm({ ...planForm, parts_covered: e.target.checked })}
            />
            <label htmlFor="parts_covered" className="text-sm text-slate-700">Parts covered</label>
          </div>
          <div className="flex items-center gap-2">
            <input
              id="is_active"
              type="checkbox"
              checked={planForm.is_active}
              onChange={(e) => setPlanForm({ ...planForm, is_active: e.target.checked })}
            />
            <label htmlFor="is_active" className="text-sm text-slate-700">Active</label>
          </div>
          <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
            <Button type="button" variant="ghost" onClick={() => setPlanOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={saving}>
              Save
            </Button>
          </div>
        </form>
      </Modal>

      {/* Registration modal */}
      <Modal
        isOpen={regOpen}
        onClose={() => setRegOpen(false)}
        title="Register warranty"
        size="lg"
      >
        <form onSubmit={saveRegistration} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Product name"
              value={regForm.product_name}
              onChange={(e) => setRegForm({ ...regForm, product_name: e.target.value })}
              required
            />
            <Input
              label="Serial number"
              value={regForm.serial_number}
              onChange={(e) => setRegForm({ ...regForm, serial_number: e.target.value })}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Supplier name"
              value={regForm.supplier_name}
              onChange={(e) => setRegForm({ ...regForm, supplier_name: e.target.value })}
            />
            <Input
              label="PO number"
              value={regForm.po_number}
              onChange={(e) => setRegForm({ ...regForm, po_number: e.target.value })}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Customer name"
              value={regForm.customer_name}
              onChange={(e) => setRegForm({ ...regForm, customer_name: e.target.value })}
              required
            />
            <Input
              label="Customer contact"
              value={regForm.customer_contact}
              onChange={(e) => setRegForm({ ...regForm, customer_contact: e.target.value })}
            />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <Input
              label="Sold date"
              type="date"
              value={regForm.sold_date}
              onChange={(e) => setRegForm({ ...regForm, sold_date: e.target.value })}
              required
            />
            <Select
              label="Plan (optional)"
              value={regForm.warranty_plan_id}
              onChange={(e) => setRegForm({ ...regForm, warranty_plan_id: e.target.value })}
            >
              <option value="">Manual SLAs</option>
              {plans.filter((p) => p.is_active).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.coverage_months}m)
                </option>
              ))}
            </Select>
            <Input
              label="Coverage months"
              type="number"
              min="1"
              max="120"
              value={regForm.coverage_months}
              onChange={(e) => setRegForm({ ...regForm, coverage_months: Number(e.target.value) })}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Response SLA (hours)"
              type="number"
              min="1"
              value={regForm.response_hours}
              onChange={(e) => setRegForm({ ...regForm, response_hours: Number(e.target.value) })}
            />
            <Input
              label="Resolution SLA (hours)"
              type="number"
              min="1"
              value={regForm.resolution_hours}
              onChange={(e) => setRegForm({ ...regForm, resolution_hours: Number(e.target.value) })}
            />
          </div>
          <Textarea
            label="Notes"
            value={regForm.notes}
            onChange={(e) => setRegForm({ ...regForm, notes: e.target.value })}
          />
          <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
            <Button type="button" variant="ghost" onClick={() => setRegOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={saving}>
              Register
            </Button>
          </div>
        </form>
      </Modal>

      {/* Ticket modal */}
      <Modal
        isOpen={ticketOpen}
        onClose={() => setTicketOpen(false)}
        title={editingTicket ? 'Edit ticket' : 'New service ticket'}
        size="lg"
      >
        <form onSubmit={saveTicket} className="space-y-3">
          <Input
            label="Title"
            value={ticketForm.title}
            onChange={(e) => setTicketForm({ ...ticketForm, title: e.target.value })}
            required
          />
          <Textarea
            label="Description"
            value={ticketForm.description}
            onChange={(e) => setTicketForm({ ...ticketForm, description: e.target.value })}
          />
          <div className="grid grid-cols-2 gap-3">
            <Select
              label="Service type"
              value={ticketForm.service_type}
              onChange={(e) => setTicketForm({ ...ticketForm, service_type: e.target.value })}
            >
              {SERVICE_TYPES.map((t) => (
                <option key={t.value} value={t.value}>{t.label}</option>
              ))}
            </Select>
            <Select
              label="Priority"
              value={ticketForm.priority}
              onChange={(e) => setTicketForm({ ...ticketForm, priority: e.target.value })}
            >
              {PRIORITIES.map((p) => (
                <option key={p.value} value={p.value}>{p.label}</option>
              ))}
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Customer name"
              value={ticketForm.customer_name}
              onChange={(e) => setTicketForm({ ...ticketForm, customer_name: e.target.value })}
            />
            <Input
              label="Customer contact"
              value={ticketForm.customer_contact}
              onChange={(e) => setTicketForm({ ...ticketForm, customer_contact: e.target.value })}
            />
          </div>
          <Select
            label="Warranty registration (optional)"
            value={ticketForm.registration_id}
            onChange={(e) => setTicketForm({ ...ticketForm, registration_id: e.target.value })}
          >
            <option value="">— No registration linked —</option>
            {registrations.filter((r) => r.status === 'active').map((r) => (
              <option key={r.id} value={r.id}>
                {r.registration_number} — {r.customer_name}
              </option>
            ))}
          </Select>
          <Input
            label="Scheduled at (optional)"
            type="datetime-local"
            value={ticketForm.scheduled_at}
            onChange={(e) => setTicketForm({ ...ticketForm, scheduled_at: e.target.value })}
          />
          <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
            <Button type="button" variant="ghost" onClick={() => setTicketOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={saving}>
              Save
            </Button>
          </div>
        </form>
      </Modal>

      <Toaster position="top-right" />
    </div>
  );
}