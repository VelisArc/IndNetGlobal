"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Download,
  RefreshCw,
  RotateCcw,
} from "lucide-react";
import { toast } from "sonner";
import { apiErrorMessage, apiGet, apiPost } from "@/lib/api";
import { downloadServerCsv } from "@/lib/download-csv";
import {
  INBOUND_API as BASE,
  InboundReturn,
  Page,
  returnIsOpen,
  stockNumber,
} from "@/lib/inbound";
import type { WorkflowEntry } from "@/lib/workflow";
import { WorkflowTimeline } from "@/components/workflow-timeline";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";

const selectClass =
  "w-full rounded-lg border border-border bg-white px-3 py-2 text-sm text-text focus:outline-primary-500";
const dateLabel = (s: string | null) =>
  s ? new Date(s).toLocaleString() : "—";

function StatusPill({ status }: { status: string }) {
  const color =
    status === "credited" || status === "closed"
      ? "bg-green-50 text-green-700"
      : status === "cancelled" || status === "recovered"
        ? "bg-slate-200 text-slate-600"
        : status === "dispatched" || status === "acknowledged"
          ? "bg-blue-50 text-blue-700"
          : "bg-amber-50 text-amber-800";
  return (
    <span
      className={`inline-flex rounded-full px-2 py-1 text-xs font-medium capitalize ${color}`}
    >
      {status.replace(/_/g, " ")}
    </span>
  );
}

export function InboundReturnsPanel({
  writable,
  initialReturnId,
  refreshKey,
}: {
  writable: boolean;
  initialReturnId?: string | null;
  refreshKey?: number;
}) {
  const router = useRouter();
  const [filters, setFilters] = useState({
    status: "",
    credit_status: "",
    overdue: false,
    q: "",
    page: 1,
  });
  const [search, setSearch] = useState("");
  const [data, setData] = useState<Page<InboundReturn>>({
    items: [],
    total: 0,
    page: 1,
    pages: 0,
  });
  const [summary, setSummary] = useState<{
    statuses: Record<string, number>;
    overdue: number;
    pending_credit_claims: number;
    pending_credit_by_currency: Array<{ currency: string; total: number }>;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [detail, setDetail] = useState<InboundReturn | null>(null);
  const [events, setEvents] = useState<Page<WorkflowEntry>>({
    items: [],
    total: 0,
    page: 1,
    pages: 0,
  });
  const [detailOpen, setDetailOpen] = useState(false);
  const [busy, setBusy] = useState("");
  const [actionModal, setActionModal] = useState<
    "" | "dispatch" | "ack" | "credit" | "cancel" | "close" | "recover"
  >("");
  const [carrier, setCarrier] = useState("");
  const [tracking, setTracking] = useState("");
  const [rmaRef, setRmaRef] = useState("");
  const [notes, setNotes] = useState("");
  const [physicalConfirmed, setPhysicalConfirmed] = useState(false);
  const [noCreditConfirmed, setNoCreditConfirmed] = useState(false);
  const [recoveryQuantity, setRecoveryQuantity] = useState("");
  const recoveryRequest = useRef<{ id: string; returnId: string; version: number } | null>(null);
  const [invoiceId, setInvoiceId] = useState("");
  const [creditAmount, setCreditAmount] = useState("");
  const [invoices, setInvoices] = useState<
    Array<{
      id: string;
      invoice_number: string;
      currency: string;
      amount_remaining: number;
      status: string;
      type: string;
    }>
  >([]);
  const openedInitial = useRef(false);

  useEffect(() => {
    const timer = setTimeout(
      () => setFilters((prev) => ({ ...prev, q: search, page: 1 })),
      300,
    );
    return () => clearTimeout(timer);
  }, [search]);

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const [rows, totals] = await Promise.all([
        apiGet<Page<InboundReturn>>(`${BASE}/returns`, {
          status: filters.status || undefined,
          credit_status: filters.credit_status || undefined,
          overdue: String(filters.overdue),
          q: filters.q || undefined,
          page: filters.page,
          limit: 25,
        }),
        apiGet<{
          statuses: Record<string, number>;
          overdue: number;
          pending_credit_claims: number;
          pending_credit_by_currency: Array<{ currency: string; total: number }>;
        }>(`${BASE}/returns/summary`),
      ]);
      setData(rows);
      setSummary(totals);
    } catch (err) {
      toast.error(apiErrorMessage(err, "Could not load supplier returns"));
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    void reload();
  }, [reload, refreshKey]);

  const openDetail = useCallback(async (id: string) => {
    setDetailOpen(true);
    setDetail(null);
    try {
      const [ret, timeline] = await Promise.all([
        apiGet<InboundReturn>(`${BASE}/returns/${id}`),
        apiGet<Page<WorkflowEntry>>(`${BASE}/returns/${id}/events`),
      ]);
      setDetail(ret);
      setEvents(timeline);
    } catch (err) {
      toast.error(apiErrorMessage(err, "Could not open return record"));
      setDetailOpen(false);
    }
  }, []);

  useEffect(() => {
    if (
      initialReturnId &&
      !openedInitial.current &&
      /^[\da-f-]{36}$/i.test(initialReturnId)
    ) {
      openedInitial.current = true;
      void openDetail(initialReturnId);
    }
  }, [initialReturnId, openDetail]);

  const openCreditModal = async () => {
    if (!detail) return;
    setActionModal("credit");
    setInvoiceId("");
    setCreditAmount(detail.credit_amount ? String(detail.credit_amount) : "");
    setNotes("");
    try {
      const list = await apiGet<typeof invoices>("/private/payment/invoices", {
        poId: detail.purchase_order_id || undefined,
      });
      setInvoices(
        (Array.isArray(list) ? list : []).filter(
          (i) =>
            (!i.type || i.type === "standard") &&
            !["draft", "cancelled", "refunded"].includes(i.status) &&
            Number(i.amount_remaining) > 0,
        ),
      );
    } catch {
      setInvoices([]);
    }
  };

  const runAction = async (kind: string) => {
    if (!detail) return;
    setBusy(kind);
    try {
      if (kind === "dispatch") {
        await apiPost(`${BASE}/returns/${detail.id}/dispatch`, {
          version: detail.version,
          carrier: carrier || undefined,
          tracking_reference: tracking || undefined,
          supplier_rma_reference: rmaRef || undefined,
        });
        toast.success("Return marked dispatched");
      } else if (kind === "ack") {
        await apiPost(`${BASE}/returns/${detail.id}/acknowledge`, {
          version: detail.version,
          supplier_rma_reference: rmaRef || undefined,
          notes: notes || undefined,
        });
        toast.success("Supplier acknowledgement recorded");
      } else if (kind === "credit") {
        await apiPost(`${BASE}/returns/${detail.id}/credit-note`, {
          version: detail.version,
          original_invoice_id: invoiceId,
          amount: Number(creditAmount),
          reason: notes || undefined,
        });
        toast.success("Credit note issued and linked");
      } else if (kind === "close") {
        await apiPost(`${BASE}/returns/${detail.id}/close`, {
          version: detail.version,
          notes: notes || undefined,
          force_close: true,
        });
        toast.success("Return closed");
      } else if (kind === "cancel") {
        await apiPost(`${BASE}/returns/${detail.id}/cancel`, {
          version: detail.version,
          reason: notes,
        });
        toast.success("Return cancelled and stock restored");
      } else if (kind === "recover") {
        await apiPost(`${BASE}/returns/${detail.id}/recover`, {
          version: detail.version, reason: notes, quantity: Number(recoveryQuantity),
          client_request_id: recoveryRequest.current?.id,
          physical_return_confirmed: physicalConfirmed, no_credit_confirmed: noCreditConfirmed,
        });
        recoveryRequest.current = null;
        toast.success("Returned goods restored to stock");
      }
      setActionModal("");
      await openDetail(detail.id);
      await reload();
    } catch (err) {
      toast.error(apiErrorMessage(err, `Failed to ${kind} return`));
    } finally {
      setBusy("");
    }
  };

  const exportAll = async () => {
    try {
      const res = await downloadServerCsv(
        `${BASE}/returns/export`,
        "inbound-returns.csv",
        {
          status: filters.status || undefined,
          credit_status: filters.credit_status || undefined,
          overdue: String(filters.overdue),
          q: filters.q || undefined,
        },
      );
      toast.success(
        `Exported ${res.count} return(s)${res.truncated ? " (truncated at 10,000)" : ""}`,
      );
    } catch (err) {
      toast.error(apiErrorMessage(err, "Export failed"));
    }
  };

  return (
    <div className="space-y-4">
      {summary && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              label: "Requested",
              value: summary.statuses.requested || 0,
            },
            {
              label: "In Progress",
              value:
                (summary.statuses.dispatched || 0) +
                (summary.statuses.acknowledged || 0),
            },
            {
              label: "Overdue RMAs",
              value: summary.overdue,
              danger: summary.overdue > 0,
            },
            {
              label: "Pending Credit Claims",
              value: summary.pending_credit_claims,
              sub: summary.pending_credit_by_currency
                .map((c) => `${c.currency} ${c.total.toLocaleString()}`)
                .join(" · "),
            },
          ].map((card) => (
            <div
              key={card.label}
              className="rounded-xl border border-border bg-white p-4"
            >
              <p className="text-xs font-medium text-text-muted">{card.label}</p>
              <p
                className={`mt-1 text-2xl font-bold ${card.danger ? "text-red-600" : "text-text"}`}
              >
                {card.value}
              </p>
              {card.sub && (
                <p className="mt-1 text-xs text-text-muted">{card.sub}</p>
              )}
            </div>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-end gap-3 rounded-xl border border-border bg-white p-3">
        <div className="min-w-[200px] flex-1">
          <Input
            label="Search RMA / SKU / supplier / PO"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="RMA-..., SKU, supplier"
          />
        </div>
        <label className="w-40 text-xs font-medium text-text-muted">
          Status
          <select
            className={`${selectClass} mt-1`}
            value={filters.status}
            onChange={(e) =>
              setFilters({ ...filters, status: e.target.value, page: 1 })
            }
          >
            <option value="">All statuses</option>
            {[
              "requested",
              "dispatched",
              "acknowledged",
              "credited",
              "closed",
              "cancelled",
              "recovered",
            ].map((s) => (
              <option key={s} value={s}>
                {s.replace(/\b\w/g, (c) => c.toUpperCase())}
              </option>
            ))}
          </select>
        </label>
        <label className="w-44 text-xs font-medium text-text-muted">
          Credit status
          <select
            className={`${selectClass} mt-1`}
            value={filters.credit_status}
            onChange={(e) =>
              setFilters({ ...filters, credit_status: e.target.value, page: 1 })
            }
          >
            <option value="">All credit states</option>
            {["none", "pending_claim", "credited", "waived"].map((s) => (
              <option key={s} value={s}>
                {s.replace(/_/g, " ")}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-2 pb-2 text-sm text-text">
          <input
            type="checkbox"
            checked={filters.overdue}
            onChange={(e) =>
              setFilters({ ...filters, overdue: e.target.checked, page: 1 })
            }
          />
          Overdue
        </label>
        <Button
          variant="outline"
          onClick={() => void reload()}
          leftIcon={<RefreshCw className="h-4 w-4" />}
        >
          Refresh
        </Button>
        <Button
          variant="outline"
          onClick={() => void exportAll()}
          leftIcon={<Download className="h-4 w-4" />}
        >
          Export CSV
        </Button>
      </div>

      {loading ? (
        <p className="py-8 text-center text-sm text-text-muted">
          Loading supplier returns…
        </p>
      ) : !data.items.length ? (
        <div className="rounded-xl border border-dashed border-border p-12 text-center">
          <RotateCcw className="mx-auto h-8 w-8 text-text-muted" />
          <h2 className="mt-3 font-medium">No supplier returns or reversals</h2>
          <p className="mt-1 text-sm text-text-muted">
            Open an incoming plan and click &ldquo;Return / Reverse&rdquo; on an
            accepted receipt to initiate an RMA.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border bg-white">
          <table className="w-full min-w-[820px] text-left text-sm">
            <thead className="bg-slate-50 text-xs text-text-muted">
              <tr>
                <th className="p-3">RMA #</th>
                <th className="p-3">Item / SKU</th>
                <th className="p-3">Supplier / PO</th>
                <th className="p-3 text-right">Qty</th>
                <th className="p-3">Reason</th>
                <th className="p-3">Status</th>
                <th className="p-3">Credit</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((ret) => (
                <tr
                  key={ret.id}
                  onClick={() => void openDetail(ret.id)}
                  className="cursor-pointer border-t border-border hover:bg-slate-50"
                >
                  <td className="p-3 font-semibold text-primary-700">
                    {ret.return_number}
                    {ret.overdue && (
                      <span className="ml-1 inline-flex items-center gap-0.5 text-xs text-red-600">
                        <AlertTriangle className="h-3.5 w-3.5" />
                      </span>
                    )}
                    <p className="text-xs font-normal text-text-muted">
                      {ret.return_type === "receipt_reversal"
                        ? "Reversal"
                        : "RMA / RTV"}
                    </p>
                  </td>
                  <td className="p-3">
                    <p className="font-medium text-text">{ret.sku}</p>
                    <p className="text-xs text-text-muted">{ret.item_name}</p>
                  </td>
                  <td className="p-3">
                    <p>{ret.supplier_name || "—"}</p>
                    <p className="text-xs text-text-muted">
                      {ret.po_number || "No PO"}
                    </p>
                  </td>
                  <td className="p-3 text-right font-semibold">
                    {stockNumber(ret.returned_quantity)} {ret.unit || ""}
                  </td>
                  <td className="p-3 capitalize text-text-muted">
                    {ret.reason_category.replace(/_/g, " ")}
                  </td>
                  <td className="p-3">
                    <StatusPill status={ret.status} />
                  </td>
                  <td className="p-3 capitalize text-text-muted">
                    {ret.credit_status.replace(/_/g, " ")}
                    {ret.credit_amount && (
                      <p className="text-xs font-medium text-text">
                        {ret.credit_currency || "INR"}{" "}
                        {Number(ret.credit_amount).toFixed(2)}
                      </p>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="flex items-center justify-between text-sm text-text-muted">
        <span>
          {data.total} returns · Page {filters.page}/{Math.max(1, data.pages)}
        </span>
        <div className="flex gap-2">
          <Button
            variant="outline"
            disabled={filters.page <= 1}
            onClick={() => setFilters({ ...filters, page: filters.page - 1 })}
          >
            Previous
          </Button>
          <Button
            variant="outline"
            disabled={filters.page >= data.pages}
            onClick={() => setFilters({ ...filters, page: filters.page + 1 })}
          >
            Next
          </Button>
        </div>
      </div>

      <Modal
        isOpen={detailOpen}
        onClose={() => !busy && setDetailOpen(false)}
        title={detail?.return_number || "Supplier return"}
        size="xl"
      >
        {!detail ? (
          <p className="py-4 text-sm text-text-muted">Loading return details…</p>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <StatusPill status={detail.status} />
                {detail.reopen_commitment && (
                  <span className="rounded-full bg-purple-50 px-2 py-0.5 text-xs font-medium text-purple-700">
                    Commitment reopened
                  </span>
                )}
              </div>
              <p className="text-xs text-text-muted">
                Created {dateLabel(detail.created_at)} by {detail.requester_name}
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3 rounded-lg bg-slate-50 p-3 text-sm sm:grid-cols-4">
              <div>
                <p className="text-xs text-text-muted">Quantity</p>
                <p className="font-semibold">
                  {stockNumber(detail.returned_quantity)} {detail.unit || "units"}
                  {Number(detail.recovered_quantity || 0) > 0 && <span className="block text-xs text-text-muted">
                    {stockNumber(detail.recovered_quantity)} recovered
                  </span>}
                </p>
              </div>
              <div>
                <p className="text-xs text-text-muted">Supplier</p>
                <p className="font-semibold">{detail.supplier_name || "—"}</p>
              </div>
              <div>
                <p className="text-xs text-text-muted">Credit status</p>
                <p className="font-semibold capitalize">
                  {detail.credit_status.replace(/_/g, " ")}
                </p>
              </div>
              <div>
                <p className="text-xs text-text-muted">RMA / Tracking</p>
                <p className="font-semibold">
                  {detail.supplier_rma_reference ||
                    detail.tracking_reference ||
                    "—"}
                </p>
              </div>
            </div>
            <p className="whitespace-pre-wrap text-sm">{detail.reason_notes}</p>

            {writable && !["cancelled", "recovered"].includes(detail.status) && (
              <div className="flex flex-wrap gap-2">
                {detail.status === "requested" && (
                  <Button
                    onClick={() => {
                      setCarrier(detail.carrier || "");
                      setTracking(detail.tracking_reference || "");
                      setRmaRef(detail.supplier_rma_reference || "");
                      setActionModal("dispatch");
                    }}
                  >
                    Mark dispatched
                  </Button>
                )}
                {["requested", "dispatched"].includes(detail.status) && (
                  <Button
                    variant="outline"
                    onClick={() => {
                      setRmaRef(detail.supplier_rma_reference || "");
                      setNotes("");
                      setActionModal("ack");
                    }}
                  >
                    Supplier acknowledged
                  </Button>
                )}
                {!detail.credit_note_invoice_id && detail.return_type === "supplier_return" && (
                  <Button variant="outline" onClick={() => void openCreditModal()}>
                    Issue / link credit note
                  </Button>
                )}
                {detail.status !== "closed" && (
                  <Button
                    variant="outline"
                    onClick={() => {
                      setNotes("");
                      setActionModal("close");
                    }}
                  >
                    Close return
                  </Button>
                )}
                {detail.status === "requested" &&
                  !detail.credit_note_invoice_id && (
                    <Button
                      variant="danger"
                      onClick={() => {
                        setNotes("");
                        setActionModal("cancel");
                      }}
                    >
                      Cancel & restore stock
                    </Button>
                  )}
                {detail.return_type === "supplier_return" &&
                  ["dispatched", "acknowledged"].includes(detail.status) &&
                  !detail.credit_note_invoice_id && (
                    <Button variant="outline" onClick={() => {
                      setNotes(""); setPhysicalConfirmed(false); setNoCreditConfirmed(false);
                      setRecoveryQuantity(String(Math.round((Number(detail.returned_quantity) - Number(detail.recovered_quantity || 0)) * 10000) / 10000));
                      if (recoveryRequest.current?.returnId !== detail.id || recoveryRequest.current.version !== detail.version) {
                        recoveryRequest.current = { id: crypto.randomUUID(), returnId: detail.id, version: detail.version };
                      }
                      setActionModal("recover");
                    }}>Record goods returned to stock</Button>
                  )}
                {returnIsOpen(detail) && (
                  <Button
                    variant="outline"
                    disabled={!!busy}
                    onClick={async () => {
                      setBusy("task");
                      try {
                        const task = await apiPost<{ id: string }>(
                          `${BASE}/returns/${detail.id}/task`,
                        );
                        router.push(`/workspace/operations?task=${task.id}`);
                      } catch (err) {
                        toast.error(
                          apiErrorMessage(err, "Could not create follow-up task"),
                        );
                      } finally {
                        setBusy("");
                      }
                    }}
                  >
                    Create Ops follow-up
                  </Button>
                )}
              </div>
            )}

            <WorkflowTimeline entries={events.items} hasMore={false} loading={false} onMore={() => {}} />
          </div>
        )}
      </Modal>

      <Modal
        isOpen={actionModal === "dispatch"}
        onClose={() => !busy && setActionModal("")}
        title="Dispatch return shipment"
      >
        <div className="space-y-3">
          <Input label="Carrier" value={carrier} onChange={(e) => setCarrier(e.target.value)} />
          <Input label="Tracking reference" value={tracking} onChange={(e) => setTracking(e.target.value)} />
          <Input label="Supplier RMA reference" value={rmaRef} onChange={(e) => setRmaRef(e.target.value)} />
          <Button isLoading={busy === "dispatch"} onClick={() => void runAction("dispatch")}>
            Confirm dispatch
          </Button>
        </div>
      </Modal>

      <Modal
        isOpen={actionModal === "ack"}
        onClose={() => !busy && setActionModal("")}
        title="Record supplier acknowledgement"
      >
        <div className="space-y-3">
          <Input label="Supplier RMA reference" value={rmaRef} onChange={(e) => setRmaRef(e.target.value)} />
          <Input label="Notes" value={notes} onChange={(e) => setNotes(e.target.value)} />
          <Button isLoading={busy === "ack"} onClick={() => void runAction("ack")}>
            Save acknowledgement
          </Button>
        </div>
      </Modal>

      <Modal
        isOpen={actionModal === "credit"}
        onClose={() => !busy && setActionModal("")}
        title="Issue supplier credit note"
      >
        <div className="space-y-3">
          <label className="block space-y-1 text-sm">
            <span className="font-medium text-text">Standard invoice</span>
            <select
              className={selectClass}
              value={invoiceId}
              onChange={(e) => setInvoiceId(e.target.value)}
            >
              <option value="">Select an invoice with remaining balance…</option>
              {invoices.map((inv) => (
                <option key={inv.id} value={inv.id}>
                  {inv.invoice_number} · Balance {inv.currency}{" "}
                  {Number(inv.amount_remaining).toFixed(2)}
                </option>
              ))}
            </select>
          </label>
          <Input
            label="Credit amount"
            type="number"
            min={0.01}
            step="0.01"
            value={creditAmount}
            onChange={(e) => setCreditAmount(e.target.value)}
          />
          <Input label="Notes / reason" value={notes} onChange={(e) => setNotes(e.target.value)} />
          <Button
            isLoading={busy === "credit"}
            disabled={!invoiceId || !(Number(creditAmount) > 0)}
            onClick={() => void runAction("credit")}
          >
            Issue credit note
          </Button>
        </div>
      </Modal>

      <Modal
        isOpen={actionModal === "close"}
        onClose={() => !busy && setActionModal("")}
        title="Close supplier return"
      >
        <div className="space-y-3">
          <Input label="Closure notes" value={notes} onChange={(e) => setNotes(e.target.value)} />
          <Button isLoading={busy === "close"} onClick={() => void runAction("close")}>
            Close return
          </Button>
        </div>
      </Modal>

      <Modal
        isOpen={actionModal === "cancel"}
        onClose={() => !busy && setActionModal("")}
        title="Cancel return and restore stock"
      >
        <div className="space-y-3">
          <p className="text-sm text-text-muted">
            Restores the deducted stock quantity and lot balance, and reverses
            reopened incoming commitments if no replacement receipt was recorded.
          </p>
          <Input
            label="Cancellation reason"
            minLength={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
          <Button
            variant="danger"
            isLoading={busy === "cancel"}
            disabled={notes.trim().length < 3}
            onClick={() => void runAction("cancel")}
          >
            Confirm cancellation
          </Button>
        </div>
      </Modal>
      <Modal isOpen={actionModal === "recover"} onClose={() => !busy && setActionModal("")}
        title="Recover dispatched goods">
        <div className="space-y-3">
          <p className="text-sm text-text-muted">Restore the physically received quantity and its lot. Replacement receipts and linked credit notes can prevent recovery.</p>
          <Input label="Quantity received" type="number" min={detail?.order_line_id ? 1 : 0.0001}
            step={detail?.order_line_id ? 1 : 0.0001} value={recoveryQuantity} onChange={e => setRecoveryQuantity(e.target.value)} />
          <Input label="Recovery reason" minLength={3} maxLength={2000} value={notes}
            onChange={e => setNotes(e.target.value)} />
          <label className="flex gap-2 text-sm"><input type="checkbox" checked={physicalConfirmed}
            onChange={e => setPhysicalConfirmed(e.target.checked)} /> The entered quantity was physically received and is usable.</label>
          <label className="flex gap-2 text-sm"><input type="checkbox" checked={noCreditConfirmed}
            onChange={e => setNoCreditConfirmed(e.target.checked)} /> No supplier credit was issued for this return.</label>
          <Button isLoading={busy === "recover"} disabled={notes.trim().length < 3 || !physicalConfirmed || !noCreditConfirmed ||
            !detail || !Number.isFinite(Number(recoveryQuantity)) || Number(recoveryQuantity) <= 0 ||
            Number(recoveryQuantity) > Math.round((Number(detail.returned_quantity) - Number(detail.recovered_quantity || 0)) * 10000) / 10000 ||
            Boolean(detail.order_line_id && !Number.isInteger(Number(recoveryQuantity)))}
            onClick={() => void runAction("recover")}>Confirm stock recovery</Button>
        </div>
      </Modal>
    </div>
  );
}
