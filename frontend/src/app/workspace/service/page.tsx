'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Download,
  LifeBuoy,
  Plus,
  ShieldCheck,
  Wrench,
} from 'lucide-react';
import { apiErrorMessage, apiGet, apiPatch, apiPost } from '@/lib/api';
import { exportCsv } from '@/lib/export-csv';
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

const WARRANTY_TYPES = [
  { value: 'standard', label: 'Standard' },
  { value: 'extended', label: 'Extended' },
  { value: 'amc', label: 'AMC' },
  { value: 'amc_premium', label: 'AMC Premium' },
];

const ISSUE_TYPES = [
  { value: 'warranty_claim', label: 'Warranty claim' },
  { value: 'amc_service', label: 'AMC service' },
  { value: 'repair', label: 'Repair' },
  { value: 'installation', label: 'Installation' },
  { value: 'preventive', label: 'Preventive' },
];

const PRIORITIES = [
  { value: 'low', label: 'Low' },
  { value: 'normal', label: 'Normal' },
  { value: 'high', label: 'High' },
  { value: 'urgent', label: 'Urgent' },
];

const NEXT_STATUSES: Record<string, string[]> = {
  open: ['assigned', 'in_progress', 'on_hold', 'cancelled'],
  assigned: ['in_progress', 'on_hold', 'cancelled'],
  in_progress: ['on_hold', 'resolved', 'cancelled'],
  on_hold: ['in_progress', 'resolved', 'cancelled'],
  resolved: ['closed', 'in_progress'],
  closed: [],
  cancelled: [],
};

export default function ServiceDeskPage() {
  const [summary, setSummary] = useState<any>(null);
  const [tickets, setTickets] = useState<any[]>([]);
  const [warranties, setWarranties] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'tickets' | 'warranties'>('tickets');
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [ticketModal, setTicketModal] = useState(false);
  const [warrantyModal, setWarrantyModal] = useState(false);
  const [workTicket, setWorkTicket] = useState<any | null>(null);
  const [voidWarranty, setVoidWarranty] = useState<any | null>(null);
  const [saving, setSaving] = useState(false);

  const [ticketForm, setTicketForm] = useState({
    title: '',
    item_name: '',
    sku: '',
    serial_number: '',
    customer_name: '',
    customer_contact: '',
    service_location: '',
    description: '',
    issue_type: 'repair',
    priority: 'normal',
    sla_hours: '48',
    warranty_id: '',
  });
  const [workForm, setWorkForm] = useState({
    status: 'in_progress',
    assignee_name: '',
    resolution: '',
    resolution_cost: '0',
  });
  const [voidReason, setVoidReason] = useState('');
  const [warrantyForm, setWarrantyForm] = useState({
    item_name: '',
    sku: '',
    serial_number: '',
    customer_name: '',
    customer_email: '',
    customer_phone: '',
    order_reference: '',
    warranty_type: 'standard',
    start_date: new Date().toISOString().slice(0, 10),
    coverage_months: '12',
    sla_hours: '48',
    visits_included: '0',
    contract_value: '0',
    notes: '',
  });

  const fetchAll = useCallback(async () => {
    setLoading(true);
    const [sumRes, ticketRes, warrantyRes] = await Promise.allSettled([
      apiGet<any>('/private/service/summary'),
      apiGet<{ tickets: any[] }>('/private/service/tickets', {
        ...(status ? { status } : {}),
        ...(search ? { q: search } : {}),
        limit: 100,
      }),
      apiGet<{ warranties: any[] }>('/private/service/warranties', {
        ...(search ? { q: search } : {}),
        limit: 100,
      }),
    ]);
    if (sumRes.status === 'fulfilled') setSummary(sumRes.value);
    if (ticketRes.status === 'fulfilled') setTickets(ticketRes.value.tickets || []);
    if (warrantyRes.status === 'fulfilled') setWarranties(warrantyRes.value.warranties || []);
    setLoading(false);
  }, [status, search]);

  useEffect(() => {
    void fetchAll();
  }, [fetchAll]);

  const openWorkModal = (ticket: any) => {
    setWorkForm({
      status: NEXT_STATUSES[ticket.status]?.[0] || 'in_progress',
      assignee_name: ticket.assignee_name || '',
      resolution: ticket.resolution || '',
      resolution_cost: String(ticket.resolution_cost ?? 0),
    });
    setWorkTicket(ticket);
  };

  const createTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiPost('/private/service/tickets', {
        title: ticketForm.title.trim(),
        item_name: ticketForm.item_name.trim() || undefined,
        sku: ticketForm.sku.trim() || undefined,
        serial_number: ticketForm.serial_number.trim() || undefined,
        customer_name: ticketForm.customer_name.trim() || undefined,
        customer_contact: ticketForm.customer_contact.trim() || undefined,
        service_location: ticketForm.service_location.trim() || undefined,
        description: ticketForm.description.trim() || undefined,
        issue_type: ticketForm.issue_type,
        priority: ticketForm.priority,
        sla_hours: Number(ticketForm.sla_hours),
        warranty_id: ticketForm.warranty_id || undefined,
      });
      toast.success('Service ticket opened');
      setTicketModal(false);
      await fetchAll();
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to open the ticket'));
    } finally {
      setSaving(false);
    }
  };

  const updateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workTicket) return;
    setSaving(true);
    try {
      await apiPatch(`/private/service/tickets/${workTicket.id}`, {
        status: workForm.status,
        assignee_name: workForm.assignee_name.trim() || undefined,
        resolution: workForm.resolution.trim() || undefined,
        resolution_cost: Number(workForm.resolution_cost || 0),
      });
      toast.success(`${workTicket.ticket_number} → ${workForm.status}`);
      setWorkTicket(null);
      await fetchAll();
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to update the ticket'));
    } finally {
      setSaving(false);
    }
  };

  const createWarranty = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiPost('/private/service/warranties', {
        item_name: warrantyForm.item_name.trim(),
        sku: warrantyForm.sku.trim() || undefined,
        serial_number: warrantyForm.serial_number.trim() || undefined,
        customer_name: warrantyForm.customer_name.trim(),
        customer_email: warrantyForm.customer_email.trim() || undefined,
        customer_phone: warrantyForm.customer_phone.trim() || undefined,
        order_reference: warrantyForm.order_reference.trim() || undefined,
        warranty_type: warrantyForm.warranty_type,
        start_date: warrantyForm.start_date,
        coverage_months: Number(warrantyForm.coverage_months),
        sla_hours: Number(warrantyForm.sla_hours),
        visits_included: Number(warrantyForm.visits_included),
        contract_value: Number(warrantyForm.contract_value),
        notes: warrantyForm.notes.trim() || undefined,
      });
      toast.success('Warranty registration created');
      setWarrantyModal(false);
      await fetchAll();
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to register warranty'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <Toaster position="top-right" />

      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="text-2xl font-bold text-text">Warranty & Service Desk</h2>
          <p className="mt-1 text-sm text-text-muted">
            Warranty / AMC coverage, SLA-bound service tickets, covered claims versus billed
            repairs, and renewal signals for installed base.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            onClick={() =>
              exportCsv('service-tickets.csv', [
                ['Ticket #', 'Title', 'Item', 'Type', 'Priority', 'Status', 'SLA due', 'Cost', 'Covered'],
                ...tickets.map((t) => [
                  t.ticket_number,
                  t.title,
                  t.item_name || '',
                  t.issue_type,
                  t.priority,
                  t.status,
                  t.sla_due_at || '',
                  Number(t.resolution_cost || 0),
                  t.covered_by_warranty ? 'yes' : 'no',
                ]),
              ])
            }
            leftIcon={<Download className="h-4 w-4" />}
          >
            Export Tickets
          </Button>
          <Button
            variant="outline"
            onClick={() => setWarrantyModal(true)}
            leftIcon={<ShieldCheck className="h-4 w-4" />}
          >
            Register Warranty
          </Button>
          <Button onClick={() => setTicketModal(true)} leftIcon={<Plus className="h-4 w-4" />}>
            Open Ticket
          </Button>
        </div>
      </div>

      {summary && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card className="p-5">
            <p className="text-xs font-semibold uppercase text-text-muted">Open Tickets</p>
            <p className="mt-1 text-2xl font-bold text-text">{summary.tickets?.open || 0}</p>
            <p className="mt-1 text-xs text-text-muted">
              {summary.tickets?.in_progress || 0} in progress · {summary.tickets?.on_hold || 0} on hold
            </p>
          </Card>
          <Card className="p-5">
            <p className="text-xs font-semibold uppercase text-text-muted">SLA Breached</p>
            <p className="mt-1 text-2xl font-bold text-danger-600">{summary.tickets?.sla_breached || 0}</p>
            <p className="mt-1 text-xs text-text-muted">{summary.tickets?.sla_breach_pct ?? 0}% of open</p>
          </Card>
          <Card className="p-5">
            <p className="text-xs font-semibold uppercase text-text-muted">Avg Resolution</p>
            <p className="mt-1 text-2xl font-bold text-text">
              {summary.tickets?.avg_resolution_hours ?? '—'}
              {summary.tickets?.avg_resolution_hours ? ' h' : ''}
            </p>
            <p className="mt-1 text-xs text-text-muted">across resolved tickets</p>
          </Card>
          <Card className="p-5">
            <p className="text-xs font-semibold uppercase text-text-muted">Warranty Coverage</p>
            <p className="mt-1 text-2xl font-bold text-primary-700">{summary.warranties?.active || 0}</p>
            <p className="mt-1 text-xs text-text-muted">
              {summary.warranties?.expiring_60d || 0} expiring in 60 days
            </p>
          </Card>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
        <div className="flex flex-wrap gap-2">
          {[
            { id: 'tickets' as const, label: `Tickets (${tickets.length})`, icon: Wrench },
            { id: 'warranties' as const, label: `Warranties (${warranties.length})`, icon: ShieldCheck },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition ${
                tab === t.id ? 'bg-primary-600 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <t.icon className="h-4 w-4" />
              {t.label}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            className="rounded-lg border border-border bg-white px-3 py-2 text-sm"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            <option value="">All ticket statuses</option>
            {Object.keys(NEXT_STATUSES).map((s) => (
              <option key={s} value={s}>
                {s.replace('_', ' ')}
              </option>
            ))}
          </select>
          <input
            className="w-full max-w-xs rounded-lg border border-border bg-white px-3 py-2 text-sm"
            placeholder="Search ticket, item, customer…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <Card key={i}>
              <Skeleton variant="text" className="mb-2 w-1/3" />
              <Skeleton variant="text" className="w-2/3" />
            </Card>
          ))}
        </div>
      ) : tab === 'tickets' ? (
        tickets.length === 0 ? (
          <EmptyState
            icon={<LifeBuoy className="h-8 w-8 text-text-light" />}
            title="No service tickets"
            description="Open a ticket against a serial unit or warranty registration; SLA clocks run automatically."
            action={{ label: 'Open Ticket', onClick: () => setTicketModal(true) }}
          />
        ) : (
          <div className="space-y-3">
            {tickets.map((t) => (
              <Card key={t.id} className="p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-semibold text-primary-700">{t.ticket_number}</span>
                      <Badge
                        variant={
                          t.priority === 'urgent'
                            ? 'danger'
                            : t.priority === 'high'
                              ? 'warning'
                              : 'default'
                        }
                      >
                        {t.priority}
                      </Badge>
                      {getStatusBadge(t.status)}
                      <span className="rounded bg-slate-100 px-2 py-0.5 text-xs capitalize">
                        {t.issue_type.replace('_', ' ')}
                      </span>
                      {t.covered_by_warranty && (
                        <span className="rounded bg-success-100 px-2 py-0.5 text-xs text-success-700">
                          covered
                        </span>
                      )}
                    </div>
                    <h3 className="mt-1 font-semibold text-text">{t.title}</h3>
                    <p className="text-xs text-text-muted">
                      {t.item_name || 'Unspecified item'}
                      {t.serial_number ? ` · ${t.serial_number}` : ''} ·{' '}
                      {t.customer_name || 'No customer recorded'}
                      {t.sla_due_at ? ` · SLA ${new Date(t.sla_due_at).toLocaleString()}` : ''}
                    </p>
                    {t.resolution && (
                      <p className="mt-2 text-xs">
                        <strong>Resolution:</strong> {t.resolution}
                        {Number(t.resolution_cost || 0) > 0
                          ? ` · billed ${t.currency} ${Number(t.resolution_cost).toLocaleString()}`
                          : ''}
                      </p>
                    )}
                  </div>
                  {(NEXT_STATUSES[t.status] || []).length > 0 && (
                    <Button size="sm" variant="outline" onClick={() => openWorkModal(t)}>
                      {t.status === 'in_progress' ? 'Record Work' : 'Update'}
                    </Button>
                  )}
                </div>
              </Card>
            ))}
          </div>
        )
      ) : warranties.length === 0 ? (
        <EmptyState
          icon={<ShieldCheck className="h-8 w-8 text-text-light" />}
          title="No warranty registrations"
          description="Register warranty or AMC coverage for a serial unit to make claims covered automatically."
          action={{ label: 'Register Warranty', onClick: () => setWarrantyModal(true) }}
        />
      ) : (
        <Card padding={false} className="overflow-x-auto">
          <table className="w-full min-w-[860px] text-sm">
            <thead>
              <tr className="border-b border-border bg-surface-muted text-left text-xs uppercase text-text-muted">
                <th className="px-4 py-3">Registration</th>
                <th className="px-4 py-3">Item</th>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Coverage</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Visits</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {warranties.map((w) => (
                <tr key={w.id} className="border-b border-border last:border-0">
                  <td className="px-4 py-3 font-semibold">{w.registration_number}</td>
                  <td className="px-4 py-3">
                    <p className="font-medium">{w.item_name}</p>
                    {w.serial_number && <p className="text-xs text-text-muted">{w.serial_number}</p>}
                  </td>
                  <td className="px-4 py-3 text-text-muted">{w.customer_name}</td>
                  <td className="px-4 py-3 text-text-muted">
                    {w.start_date} → {w.end_date}
                  </td>
                  <td className="px-4 py-3">{getStatusBadge(w.status)}</td>
                  <td className="px-4 py-3 text-text-muted">
                    {w.visits_used}
                    {w.visits_included ? ` / ${w.visits_included}` : ''}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {w.status === 'active' && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setVoidReason('');
                          setVoidWarranty(w);
                        }}
                      >
                        Void
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      <Modal isOpen={ticketModal} onClose={() => setTicketModal(false)} title="Open Service Ticket" size="lg">
        <form onSubmit={createTicket} className="space-y-4">
          <Input
            label="Title"
            required
            value={ticketForm.title}
            onChange={(e) => setTicketForm({ ...ticketForm, title: e.target.value })}
            placeholder="Motor tripping on startup"
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <Select
              label="Issue type"
              value={ticketForm.issue_type}
              options={ISSUE_TYPES}
              onChange={(e) => setTicketForm({ ...ticketForm, issue_type: e.target.value })}
            />
            <Select
              label="Priority"
              value={ticketForm.priority}
              options={PRIORITIES}
              onChange={(e) => setTicketForm({ ...ticketForm, priority: e.target.value })}
            />
            <Input
              label="Warranty registration"
              value={ticketForm.warranty_id}
              onChange={(e) => setTicketForm({ ...ticketForm, warranty_id: e.target.value })}
              placeholder="Optional UUID — links coverage"
            />
            <Input
              label="SLA hours"
              type="number"
              min={1}
              max={720}
              required
              value={ticketForm.sla_hours}
              onChange={(e) => setTicketForm({ ...ticketForm, sla_hours: e.target.value })}
            />
            <Input
              label="Item name"
              value={ticketForm.item_name}
              onChange={(e) => setTicketForm({ ...ticketForm, item_name: e.target.value })}
            />
            <Input
              label="SKU"
              value={ticketForm.sku}
              onChange={(e) => setTicketForm({ ...ticketForm, sku: e.target.value })}
            />
            <Input
              label="Serial number"
              value={ticketForm.serial_number}
              onChange={(e) => setTicketForm({ ...ticketForm, serial_number: e.target.value })}
            />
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
            <Input
              label="Service location"
              value={ticketForm.service_location}
              onChange={(e) => setTicketForm({ ...ticketForm, service_location: e.target.value })}
            />
          </div>
          <Textarea
            label="Description"
            rows={3}
            value={ticketForm.description}
            onChange={(e) => setTicketForm({ ...ticketForm, description: e.target.value })}
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setTicketModal(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={saving}>
              Open Ticket
            </Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={warrantyModal} onClose={() => setWarrantyModal(false)} title="Register Warranty / AMC" size="lg">
        <form onSubmit={createWarranty} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label="Item name"
              required
              value={warrantyForm.item_name}
              onChange={(e) => setWarrantyForm({ ...warrantyForm, item_name: e.target.value })}
            />
            <Input
              label="SKU"
              value={warrantyForm.sku}
              onChange={(e) => setWarrantyForm({ ...warrantyForm, sku: e.target.value })}
            />
            <Input
              label="Serial number"
              value={warrantyForm.serial_number}
              onChange={(e) => setWarrantyForm({ ...warrantyForm, serial_number: e.target.value })}
            />
            <Select
              label="Warranty type"
              value={warrantyForm.warranty_type}
              options={WARRANTY_TYPES}
              onChange={(e) => setWarrantyForm({ ...warrantyForm, warranty_type: e.target.value })}
            />
            <Input
              label="Customer name"
              required
              value={warrantyForm.customer_name}
              onChange={(e) => setWarrantyForm({ ...warrantyForm, customer_name: e.target.value })}
            />
            <Input
              label="Customer email"
              value={warrantyForm.customer_email}
              onChange={(e) => setWarrantyForm({ ...warrantyForm, customer_email: e.target.value })}
            />
            <Input
              label="Customer phone"
              value={warrantyForm.customer_phone}
              onChange={(e) => setWarrantyForm({ ...warrantyForm, customer_phone: e.target.value })}
            />
            <Input
              label="Order reference"
              value={warrantyForm.order_reference}
              onChange={(e) => setWarrantyForm({ ...warrantyForm, order_reference: e.target.value })}
            />
            <Input
              label="Coverage start"
              type="date"
              required
              value={warrantyForm.start_date}
              onChange={(e) => setWarrantyForm({ ...warrantyForm, start_date: e.target.value })}
            />
            <Input
              label="Coverage months"
              type="number"
              min={1}
              max={120}
              required
              value={warrantyForm.coverage_months}
              onChange={(e) => setWarrantyForm({ ...warrantyForm, coverage_months: e.target.value })}
            />
            <Input
              label="SLA hours"
              type="number"
              min={1}
              max={720}
              value={warrantyForm.sla_hours}
              onChange={(e) => setWarrantyForm({ ...warrantyForm, sla_hours: e.target.value })}
            />
            <Input
              label="Visits included"
              type="number"
              min={0}
              value={warrantyForm.visits_included}
              onChange={(e) => setWarrantyForm({ ...warrantyForm, visits_included: e.target.value })}
            />
            <Input
              label="Contract value"
              type="number"
              min={0}
              step="0.01"
              value={warrantyForm.contract_value}
              onChange={(e) => setWarrantyForm({ ...warrantyForm, contract_value: e.target.value })}
            />
          </div>
          <Textarea
            label="Coverage notes"
            rows={2}
            value={warrantyForm.notes}
            onChange={(e) => setWarrantyForm({ ...warrantyForm, notes: e.target.value })}
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setWarrantyModal(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={saving}>
              Register
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={!!workTicket}
        onClose={() => setWorkTicket(null)}
        title={`Work · ${workTicket?.ticket_number || ''}`}
        size="md"
      >
        {workTicket && (
          <form onSubmit={updateTicket} className="space-y-4">
            <Select
              label="Next status"
              value={workForm.status}
              options={(NEXT_STATUSES[workTicket.status] || [workTicket.status]).map((s) => ({
                value: s,
                label: s.replace('_', ' ').toUpperCase(),
              }))}
              onChange={(e) => setWorkForm({ ...workForm, status: e.target.value })}
            />
            <Input
              label="Assignee"
              value={workForm.assignee_name}
              onChange={(e) => setWorkForm({ ...workForm, assignee_name: e.target.value })}
            />
            <Textarea
              label="Resolution"
              rows={3}
              value={workForm.resolution}
              onChange={(e) => setWorkForm({ ...workForm, resolution: e.target.value })}
            />
            <Input
              label="Resolution cost"
              type="number"
              min={0}
              step="0.01"
              value={workForm.resolution_cost}
              onChange={(e) => setWorkForm({ ...workForm, resolution_cost: e.target.value })}
            />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setWorkTicket(null)}>
                Cancel
              </Button>
              <Button type="submit" isLoading={saving}>
                Save
              </Button>
            </div>
          </form>
        )}
      </Modal>

      <Modal
        isOpen={!!voidWarranty}
        onClose={() => setVoidWarranty(null)}
        title={`Void ${voidWarranty?.registration_number || ''}`}
        size="sm"
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!voidWarranty) return;
            setSaving(true);
            try {
              await apiPost(`/private/service/warranties/${voidWarranty.id}/void`, {
                reason: voidReason.trim(),
              });
              toast.success('Warranty voided');
              setVoidWarranty(null);
              await fetchAll();
            } catch (err) {
              toast.error(apiErrorMessage(err, 'Failed to void warranty'));
            } finally {
              setSaving(false);
            }
          }}
          className="space-y-4"
        >
          <Textarea
            label="Void reason"
            rows={3}
            value={voidReason}
            onChange={(e) => setVoidReason(e.target.value)}
            placeholder="Unit returned, coverage superseded…"
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setVoidWarranty(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="danger" isLoading={saving}>
              Void Registration
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}