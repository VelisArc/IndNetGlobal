"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { apiErrorMessage, apiGet, apiPatch, apiPost } from "@/lib/api";
import { useAuthStore } from "@/stores/auth-store";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";

type Shipment = {
  id: string;
  tracking_number: string;
  estimated_delivery?: string | null;
  status: string;
};
type Incident = {
  id: string;
  type: string;
  status: string;
  description: string;
  version: number;
  assignee_id?: string | null;
  due_at?: string | null;
  resolution?: string;
};
type Event = { id: string; kind: string; note: string; created_at: string };
type Member = { id: string; first_name: string; last_name: string };
type ReceivingPlan = {
  id: string; reference: string; sku: string; unit?: string; status: string;
  warehouse_name: string; expected_date: string; outstanding_quantity: number;
};
const managers = [
  "owner",
  "super_admin",
  "workspace_owner",
  "org_admin",
  "procurement_manager",
];
const types = ["delay", "customs", "damage", "loss", "other"];
const label = (s: string) =>
  s.replaceAll("_", " ").replace(/^./, (c) => c.toUpperCase());
const localDeadline = (value?: string | null) => {
  if (!value) return "";
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "";
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};

export function ShipmentIncidents({
  shipment,
  initialIncidentId,
  onClose,
  onChanged,
}: {
  shipment: Shipment | null;
  initialIncidentId?: string | null;
  onClose: () => void;
  onChanged: () => void;
}) {
  const { user } = useAuthStore();
  const canManage = managers.includes(String(user?.role));
  const [items, setItems] = useState<Incident[]>([]);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [selected, setSelected] = useState<Incident | null>(null);
  const [events, setEvents] = useState<Event[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [receiving, setReceiving] = useState<ReceivingPlan[]>([]);
  const [receivingPage, setReceivingPage] = useState(1);
  const [receivingPages, setReceivingPages] = useState(1);
  const [receivingError, setReceivingError] = useState("");
  const [type, setType] = useState("delay");
  const [description, setDescription] = useState("");
  const [status, setStatus] = useState("open");
  const [assignee, setAssignee] = useState("");
  const [due, setDue] = useState("");
  const [note, setNote] = useState("");
  const [estimate, setEstimate] = useState("");
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(false);
  const [mode, setMode] = useState<"list" | "create" | "detail" | "estimate">(
    "list",
  );

  useEffect(() => {
    if (!shipment) return;
    setPage(1);
    setMode("list");
    setSelected(null);
    setDescription("");
    setNote("");
    setReason("");
    setAssignee("");
    setDue("");
    setReceivingPage(1);
    if (canManage)
      void apiGet<Member[]>("/private/operations/members")
        .then(setMembers)
        .catch(() => setMembers([]));
  }, [shipment, canManage]);

  useEffect(() => {
    if (!shipment) return;
    let cancelled = false;
    setReceivingError("");
    void apiGet<{ items: ReceivingPlan[]; pages: number }>(
      `/private/shipments/${shipment.id}/receiving?page=${receivingPage}`,
    ).then(result => {
      if (!cancelled) { setReceiving(result.items); setReceivingPages(result.pages); }
    }).catch(err => {
      if (!cancelled) setReceivingError(apiErrorMessage(err, "Could not load receiving plans"));
    });
    return () => { cancelled = true; };
  }, [shipment, receivingPage]);

  useEffect(() => {
    if (!shipment) return;
    let cancelled = false;
    setLoading(true);
    void apiGet<{ items: Incident[]; pages: number }>(
      `/private/shipment-incidents?shipment_id=${shipment.id}&page=${page}`,
    )
      .then((result) => {
        if (!cancelled) {
          setItems(result.items);
          setPages(result.pages);
        }
      })
      .catch((err) => {
        if (!cancelled)
          toast.error(apiErrorMessage(err, "Could not load incidents"));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [shipment, page, mode]);

  useEffect(() => {
    if (shipment && initialIncidentId) void openIncident(initialIncidentId);
    // The parent supplies the requested incident only when opening a deep link.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shipment, initialIncidentId]);

  async function openIncident(id: string) {
    try {
      const result = await apiGet<{ incident: Incident; events: Event[] }>(
        `/private/shipment-incidents/${id}`,
      );
      setSelected(result.incident);
      setEvents(result.events);
      setStatus(result.incident.status);
      setAssignee(result.incident.assignee_id || "");
      setDue(localDeadline(result.incident.due_at));
      setNote("");
      setMode("detail");
    } catch (err) {
      toast.error(apiErrorMessage(err, "Could not load incident"));
    }
  }
  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (!shipment) return;
    setSaving(true);
    try {
      if (mode === "create") {
        await apiPost(`/private/shipments/${shipment.id}/incidents`, {
          type,
          description,
          assignee_id: assignee || null,
          due_at: due ? new Date(due).toISOString() : null,
        });
        setDescription("");
        setAssignee("");
        setPage(1);
        setMode("list");
        toast.success("Incident opened");
      } else if (mode === "detail" && selected) {
        await apiPatch(`/private/shipment-incidents/${selected.id}`, {
          version: selected.version,
          status,
          assignee_id: assignee || null,
          ...(due !== localDeadline(selected.due_at)
            ? { due_at: due ? new Date(due).toISOString() : null } : {}),
          note,
        });
        await openIncident(selected.id);
        toast.success("Incident updated");
      } else if (mode === "estimate") {
        await apiPost(`/private/shipments/${shipment.id}/reforecast`, {
          estimated_delivery: new Date(estimate).toISOString(),
          previous_estimated_delivery: shipment.estimated_delivery || null,
          reason,
        });
        toast.success("Delivery estimate updated");
        setMode("list");
        onChanged();
        onClose();
      }
    } catch (err) {
      toast.error(apiErrorMessage(err, "Could not save changes"));
    } finally {
      setSaving(false);
    }
  }
  const assignment = (
    <Select
      label="Assignee"
      value={assignee}
      onChange={(e) => setAssignee(e.target.value)}
      options={[
        { value: "", label: "Unassigned" },
        ...members.map((m) => ({
          value: m.id,
          label: `${m.first_name} ${m.last_name}`,
        })),
      ]}
    />
  );
  const deadline = (
    <Input label="Incident deadline (optional)" type="datetime-local" value={due}
      onChange={(e) => setDue(e.target.value)} />
  );
  return (
    <Modal
      isOpen={!!shipment}
      onClose={onClose}
      title={`Shipment operations — ${shipment?.tracking_number || ""}`}
      size="lg"
    >
      {mode === "list" ? (
        <div className="space-y-4">
          {canManage && (
            <div className="flex flex-wrap gap-2">
              <Button
                onClick={() => {
                  setAssignee("");
                  setDue("");
                  setMode("create");
                }}
              >
                Open incident
              </Button>
              {shipment &&
                !["delivered", "returned", "lost", "cancelled"].includes(
                  shipment.status,
                ) && (
                  <Button
                    variant="outline"
                    onClick={() => {
                      setReason("");
                      setEstimate("");
                      setMode("estimate");
                    }}
                  >
                    Revise delivery estimate
                  </Button>
                )}
            </div>
          )}
          <h4 className="font-semibold">Incidents</h4>
          {loading ? (
            <p>Loading…</p>
          ) : items.length === 0 ? (
            <p className="text-sm text-text-muted">No incidents recorded.</p>
          ) : (
            items.map((i) => (
              <button
                key={i.id}
                className="block w-full rounded border p-3 text-left"
                onClick={() => void openIncident(i.id)}
              >
                <span className="font-semibold">
                  {label(i.type)} · {label(i.status)}
                </span>
                <p className="text-sm text-text-muted">{i.description}</p>
                {i.due_at && <p className="text-sm text-text-muted">Due {new Date(i.due_at).toLocaleString()}</p>}
              </button>
            ))
          )}
          {pages > 1 && (
            <div className="flex items-center gap-3">
              <Button
                variant="outline"
                disabled={page <= 1}
                onClick={() => setPage(page - 1)}
              >
                Previous
              </Button>
              <span>
                {page} / {pages}
              </span>
              <Button
                variant="outline"
                disabled={page >= pages}
                onClick={() => setPage(page + 1)}
              >
                Next
              </Button>
            </div>
          )}
          <h4 className="font-semibold">Purchase order receiving plans</h4>
          <p className="text-sm text-text-muted">Plans are linked to the purchase order and may cover multiple shipments.</p>
          {receivingError ? <p className="text-sm text-red-700">{receivingError}</p> :
            receiving.length === 0 ? <p className="text-sm text-text-muted">No receiving plans linked.</p> :
            receiving.map(plan => <Link key={plan.id} href={`/workspace/inbound?plan=${plan.id}`}
              className="block rounded border p-3 hover:bg-slate-50">
              <span className="font-semibold">{plan.reference} · {plan.sku}</span>
              <p className="text-sm text-text-muted">{plan.warehouse_name} · {label(plan.status)} · {plan.outstanding_quantity} {plan.unit || "units"} outstanding</p>
            </Link>)}
          {receivingPages > 1 && <div className="flex items-center gap-3">
            <Button variant="outline" disabled={receivingPage <= 1} onClick={() => setReceivingPage(receivingPage - 1)}>Previous</Button>
            <span>{receivingPage} / {receivingPages}</span>
            <Button variant="outline" disabled={receivingPage >= receivingPages} onClick={() => setReceivingPage(receivingPage + 1)}>Next</Button>
          </div>}
        </div>
      ) : (
        <form onSubmit={save} className="space-y-4">
          {mode === "create" && (
            <>
              <Select
                label="Incident type"
                value={type}
                options={types.map((t) => ({ value: t, label: label(t) }))}
                onChange={(e) => setType(e.target.value)}
              />
              <label className="block text-sm">
                Description
                <textarea
                  className="mt-1 w-full rounded border p-2"
                  required
                  maxLength={4000}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </label>
              {assignment}
              {deadline}
            </>
          )}
          {mode === "estimate" && (
            <>
              <Input
                label="New delivery estimate"
                type="datetime-local"
                required
                value={estimate}
                onChange={(e) => setEstimate(e.target.value)}
              />
              <Input
                label="Reason for revision"
                required
                maxLength={2000}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </>
          )}
          {mode === "detail" && selected && (
            <>
              <p className="font-semibold">
                {label(selected.type)} · {label(selected.status)}
              </p>
              <p className="text-sm">{selected.description}</p>
              {canManage &&
                !["resolved", "cancelled"].includes(selected.status) && (
                  <>
                    <Select
                      label="Status"
                      value={status}
                      onChange={(e) => setStatus(e.target.value)}
                      options={[
                        "open",
                        "investigating",
                        "resolved",
                        "cancelled",
                      ]
                        .filter(
                          (s) =>
                            selected.status !== "investigating" || s !== "open",
                        )
                        .map((s) => ({ value: s, label: label(s) }))}
                    />
                    {assignment}
                    {deadline}
                    <label className="block text-sm">
                      Update note
                      <textarea
                        className="mt-1 w-full rounded border p-2"
                        required
                        maxLength={4000}
                        value={note}
                        onChange={(e) => setNote(e.target.value)}
                      />
                    </label>
                  </>
                )}
              {(!canManage || ["resolved", "cancelled"].includes(selected.status)) && selected.due_at &&
                <p className="text-sm">Due {new Date(selected.due_at).toLocaleString()}</p>}
              <h4 className="font-semibold">History</h4>
              {events.map((e) => (
                <div key={e.id} className="border-l pl-3 text-sm">
                  <p>
                    {label(e.kind)} · {new Date(e.created_at).toLocaleString()}
                  </p>
                  <p>{e.note}</p>
                </div>
              ))}
            </>
          )}
          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setMode("list")}
            >
              Back
            </Button>
            {(mode !== "detail" ||
              (canManage &&
                selected &&
                !["resolved", "cancelled"].includes(selected.status))) && (
              <Button type="submit" isLoading={saving}>
                Save
              </Button>
            )}
          </div>
        </form>
      )}
    </Modal>
  );
}
