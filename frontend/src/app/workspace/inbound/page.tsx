"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Download,
  Plus,
  RefreshCw,
  Truck,
} from '@/components/icons/lucide-fallback';
import { Toaster, toast } from "sonner";
import { apiErrorMessage, apiGet, apiPatch, apiPost } from "@/lib/api";
import { exportCsv } from "@/lib/export-csv";
import {
  INBOUND_API as BASE,
  InboundLandedCost,
  InboundLandedCostType,
  InboundPlan,
  InboundReceipt,
  InboundReturn,
  InboundPrefill,
  InboundItem,
  InboundWarehouse,
  LANDED_COST_TYPE_LABELS,
  Page,
  RETURN_DISPOSITION_LABELS,
  RETURN_REASON_LABELS,
  RETURN_RECOVERY_LABELS,
  RETURN_STATUS_LABELS,
  inboundIsOpen,
  returnIsOpen,
  stockNumber,
} from "@/lib/inbound";
import type { WorkflowEntry } from "@/lib/workflow";
import { useAuthStore } from "@/stores/auth-store";
import { InboundPlanForm } from "@/components/inbound-plan-form";
import { InboundReceiptForm } from "@/components/inbound-receipt-form";
import { InboundReturnForm } from "@/components/inbound-return-form";
import { WorkflowTimeline } from "@/components/workflow-timeline";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
const WRITE = [
  "owner",
  "super_admin",
  "workspace_owner",
  "org_admin",
  "procurement_manager",
];
const style =
  "w-full rounded-lg border border-border bg-white px-3 py-2 text-sm text-text focus:outline-primary-500";
const date = (s: string | null) => (s ? new Date(s).toLocaleString() : "—");
function Badge({ status }: { status: string }) {
  return (
    <span
      className={`inline-flex rounded-full px-2 py-1 text-xs font-medium ${status === "received" ? "bg-green-50 text-green-700" : status === "partial" ? "bg-amber-50 text-amber-800" : "bg-slate-100 text-slate-700"}`}
    >
      {status.replace(/\b\w/g, (c) => c.toUpperCase())}
    </span>
  );
}

export default function InboundPage() {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const writable = WRITE.includes(user?.role || "");
  const [warehouses, setWarehouses] = useState<InboundWarehouse[]>([]);
  const [filters, setFilters] = useState({
    warehouse_id: "",
    status: "",
    overdue: false,
    q: "",
    page: 1,
  });
  const [search, setSearch] = useState("");
  const [plans, setPlans] = useState<Page<InboundPlan>>({
    items: [],
    total: 0,
    page: 1,
    pages: 0,
  });
  const [summary, setSummary] = useState<{
    statuses: Record<string, number>;
    overdue: number;
    rejected_deliveries: number;
    returns?: {
      statuses: Record<string, number>;
      recovery_statuses?: Record<string, number>;
      open: number;
      awaiting_recovery?: number;
      total: number;
    };
  } | null>(null);
  const [viewTab, setViewTab] = useState<"plans" | "returns">("plans");
  const [returnFilters, setReturnFilters] = useState({
    status: "",
    disposition: "",
    recovery_status: "",
    q: "",
    page: 1,
  });
  const [registerReturns, setRegisterReturns] = useState<Page<InboundReturn>>({
    items: [],
    total: 0,
    page: 1,
    pages: 0,
  });
  const [registerLoading, setRegisterLoading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [detail, setDetail] = useState<InboundPlan | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [receipts, setReceipts] = useState<Page<InboundReceipt>>({
    items: [],
    total: 0,
    page: 1,
    pages: 0,
  });
  const [returns, setReturns] = useState<Page<InboundReturn>>({
    items: [],
    total: 0,
    page: 1,
    pages: 0,
  });
  const [events, setEvents] = useState<Page<WorkflowEntry>>({
    items: [],
    total: 0,
    page: 1,
    pages: 0,
  });
  const [moreLoading, setMoreLoading] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [receiptOpen, setReceiptOpen] = useState(false);
  const [receiptNonce, setReceiptNonce] = useState(0);
  const [returnOpen, setReturnOpen] = useState(false);
  const [returnNonce, setReturnNonce] = useState(0);
  const [returnReceipts, setReturnReceipts] = useState<InboundReceipt[]>([]);
  const [returnAction, setReturnAction] = useState<{
    kind: "approve" | "complete" | "cancel";
    row: InboundReturn;
  } | null>(null);
  const [returnNote, setReturnNote] = useState("");
  const [recoveryAction, setRecoveryAction] = useState<{
    kind: "acknowledge" | "replacement" | "credit" | "dispute";
    row: InboundReturn;
  } | null>(null);
  const [recoveryRma, setRecoveryRma] = useState("");
  const [recoveryDate, setRecoveryDate] = useState(() =>
    new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
  );
  const [recoveryAmount, setRecoveryAmount] = useState("");
  const [recoveryCurrency, setRecoveryCurrency] = useState("INR");
  const [recoveryNote, setRecoveryNote] = useState("");
  const [landedCosts, setLandedCosts] = useState<{
    items: InboundLandedCost[];
    total_amount: number;
  }>({ items: [], total_amount: 0 });
  const [landedModalOpen, setLandedModalOpen] = useState(false);
  const [landedForm, setLandedForm] = useState<{
    receipt_id: string;
    cost_type: InboundLandedCostType;
    description: string;
    amount: string;
    currency: string;
    client_request_id: string;
  }>({
    receipt_id: "",
    cost_type: "freight",
    description: "",
    amount: "",
    currency: "INR",
    client_request_id: "",
  });
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  const [prefill, setPrefill] = useState<InboundPrefill | null>(null);
  const [busy, setBusy] = useState("");
  const requestId = useRef(0);
  const detailRequest = useRef(0);
  const prefillHandled = useRef(false);
  useEffect(() => {
    let active = true;
    apiGet<InboundWarehouse[]>(`${BASE}/warehouses`)
      .then((rows) => {
        if (active) setWarehouses(rows);
      })
      .catch((e) =>
        toast.error(apiErrorMessage(e, "Could not load warehouses")),
      );
    return () => {
      active = false;
    };
  }, []);
  useEffect(() => {
    const timer = setTimeout(
      () => setFilters((previous) => ({ ...previous, q: search, page: 1 })),
      300,
    );
    return () => clearTimeout(timer);
  }, [search]);
  const reload = useCallback(async () => {
    const current = ++requestId.current;
    setLoading(true);
    setError("");
    try {
      const [rows, totals] = await Promise.all([
        apiGet<Page<InboundPlan>>(`${BASE}/plans`, {
          ...filters,
          status: filters.status || undefined,
          warehouse_id: filters.warehouse_id || undefined,
          overdue: String(filters.overdue),
          limit: 25,
        }),
        apiGet<{
          statuses: Record<string, number>;
          overdue: number;
          rejected_deliveries: number;
          returns?: {
            statuses: Record<string, number>;
            open: number;
            total: number;
          };
        }>(`${BASE}/summary`),
      ]);
      if (current === requestId.current) {
        setPlans(rows);
        setSummary(totals);
      }
    } catch (caught) {
      if (current === requestId.current)
        setError(apiErrorMessage(caught, "Could not load incoming stock"));
    } finally {
      if (current === requestId.current) setLoading(false);
    }
  }, [filters]);
  useEffect(() => {
    void reload();
    return () => {
      requestId.current++;
    };
  }, [reload]);
  const loadRegisterReturns = useCallback(async () => {
    setRegisterLoading(true);
    try {
      const rows = await apiGet<Page<InboundReturn>>(`${BASE}/returns`, {
        status: returnFilters.status || undefined,
        disposition: returnFilters.disposition || undefined,
        recovery_status: returnFilters.recovery_status || undefined,
        q: returnFilters.q || undefined,
        page: returnFilters.page,
        limit: 25,
      });
      setRegisterReturns(rows);
    } catch (caught) {
      toast.error(
        apiErrorMessage(caught, "Could not load supplier returns register"),
      );
    } finally {
      setRegisterLoading(false);
    }
  }, [returnFilters]);
  useEffect(() => {
    if (viewTab === "returns") {
      void loadRegisterReturns();
    }
  }, [viewTab, loadRegisterReturns]);
  const open = useCallback(async (id: string) => {
    const current = ++detailRequest.current;
    setDetailOpen(true);
    setDetailLoading(true);
    setDetail(null);
    try {
      const [plan, deliveries, timeline, returnRows, landedRows] =
        await Promise.all([
          apiGet<InboundPlan>(`${BASE}/plans/${id}`),
          apiGet<Page<InboundReceipt>>(`${BASE}/plans/${id}/receipts`),
          apiGet<Page<WorkflowEntry>>(`${BASE}/plans/${id}/events`),
          apiGet<Page<InboundReturn>>(`${BASE}/plans/${id}/returns`),
          apiGet<{ items: InboundLandedCost[]; total_amount: number }>(
            `${BASE}/plans/${id}/landed-costs`,
          ),
        ]);
      if (current === detailRequest.current) {
        setDetail(plan);
        setReceipts(deliveries);
        setEvents(timeline);
        setReturns(returnRows);
        setLandedCosts(landedRows);
      }
    } catch (caught) {
      if (current === detailRequest.current) {
        toast.error(apiErrorMessage(caught, "Could not open incoming plan"));
        setDetailOpen(false);
      }
    } finally {
      if (current === detailRequest.current) setDetailLoading(false);
    }
  }, []);
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("plan");
    if (id && /^[\da-f-]{36}$/i.test(id)) void open(id);
  }, [open]);
  useEffect(() => {
    if (!writable || prefillHandled.current) return;
    const params = new URLSearchParams(window.location.search);
    const itemId = params.get("item");
    if (!itemId || !/^[\da-f-]{36}$/i.test(itemId)) return;
    prefillHandled.current = true;
    apiGet<InboundItem>(`${BASE}/items/${itemId}`)
      .then((item) => {
        const qty = params.get("quantity") || "";
        setPrefill({
          item,
          quantity: Number.isFinite(Number(qty)) && Number(qty) > 0 ? qty : "",
        });
        setCreateOpen(true);
      })
      .catch((e) =>
        toast.error(apiErrorMessage(e, "Could not prepare replenishment plan")),
      );
  }, [writable]);
  const savePlan = async (body: Record<string, unknown>) => {
    setBusy("save");
    try {
      const result =
        editOpen && detail
          ? await apiPatch<InboundPlan>(`${BASE}/plans/${detail.id}`, body)
          : await apiPost<InboundPlan>(`${BASE}/plans`, body);
      setCreateOpen(false);
      setEditOpen(false);
      setPrefill(null);
      toast.success("Incoming commitment saved");
      await open(result.id);
      await reload();
    } catch (caught) {
      toast.error(
        apiErrorMessage(caught, "Could not save incoming stock plan"),
      );
    } finally {
      setBusy("");
    }
  };
  const receive = async (body: Record<string, unknown>) => {
    if (!detail) return;
    setBusy("receive");
    try {
      const result = await apiPost<{
        plan: InboundPlan;
        idempotent_replay: boolean;
      }>(`${BASE}/plans/${detail.id}/receive`, body);
      setReceiptOpen(false);
      toast.success(
        result.idempotent_replay
          ? "This receipt was already recorded; stock was not added twice"
          : "Receipt recorded and inventory updated",
      );
      await open(result.plan.id);
      await reload();
    } catch (caught) {
      toast.error(
        apiErrorMessage(
          caught,
          "Could not record receipt. Retry this form after a network failure to reuse its request id.",
        ),
      );
    } finally {
      setBusy("");
    }
  };
  const openReturnForm = async () => {
    if (!detail) return;
    setBusy("return-load");
    try {
      const rows = await apiGet<InboundReceipt[]>(
        `${BASE}/plans/${detail.id}/returnable-receipts`,
      );
      setReturnReceipts(rows);
      setReturnNonce((n) => n + 1);
      setReturnOpen(true);
    } catch (caught) {
      toast.error(
        apiErrorMessage(caught, "Could not load returnable receipts"),
      );
    } finally {
      setBusy("");
    }
  };
  const requestReturn = async (body: Record<string, unknown>) => {
    if (!detail) return;
    setBusy("return");
    try {
      const result = await apiPost<{
        return: InboundReturn;
        idempotent_replay: boolean;
      }>(`${BASE}/plans/${detail.id}/returns`, body);
      setReturnOpen(false);
      toast.success(
        result.idempotent_replay
          ? "This return request was already recorded"
          : "Return requested. A different workspace member must approve it before stock moves.",
      );
      await open(detail.id);
      await reload();
    } catch (caught) {
      toast.error(
        apiErrorMessage(caught, "Could not request the supplier return"),
      );
    } finally {
      setBusy("");
    }
  };
  const confirmReturnAction = async () => {
    if (!detail || !returnAction) return;
    const { kind, row } = returnAction;
    const note = returnNote.trim();
    setBusy(`return-${kind}`);
    try {
      await apiPost<InboundReturn>(
        `${BASE}/plans/${detail.id}/returns/${row.id}/${kind}`,
        kind === "cancel"
          ? { version: row.version, reason: note }
          : { version: row.version, ...(note ? { notes: note } : {}) },
      );
      setReturnAction(null);
      setReturnNote("");
      toast.success(
        kind === "approve"
          ? "Return approved; stock is unchanged until completion"
          : kind === "complete"
            ? "Return completed and stock reduced"
            : "Return cancelled; reserved quantity released",
      );
      await open(detail.id);
      await reload();
    } catch (caught) {
      toast.error(
        apiErrorMessage(caught, `Could not ${kind} the supplier return`),
      );
    } finally {
      setBusy("");
    }
  };
  const submitRecoveryAction = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!recoveryAction) return;
    const { kind, row } = recoveryAction;
    setBusy(`recovery-${kind}`);
    try {
      const endpoint =
        kind === "acknowledge"
          ? `${BASE}/plans/${row.plan_id}/returns/${row.id}/acknowledge-supplier`
          : kind === "replacement"
            ? `${BASE}/plans/${row.plan_id}/returns/${row.id}/create-replacement-plan`
            : kind === "credit"
              ? `${BASE}/plans/${row.plan_id}/returns/${row.id}/reconcile-credit`
              : `${BASE}/plans/${row.plan_id}/returns/${row.id}/dispute`;
      const payload =
        kind === "acknowledge"
          ? {
              version: row.version,
              supplier_rma_number: recoveryRma.trim(),
              ...(recoveryNote.trim() ? { notes: recoveryNote.trim() } : {}),
            }
          : kind === "replacement"
            ? {
                version: row.version,
                expected_date: recoveryDate,
                ...(recoveryNote.trim() ? { notes: recoveryNote.trim() } : {}),
              }
            : kind === "credit"
              ? {
                  version: row.version,
                  ...(recoveryAmount.trim()
                    ? { credit_amount: Number(recoveryAmount) }
                    : {}),
                  currency: recoveryCurrency || "INR",
                  ...(recoveryNote.trim() ? { notes: recoveryNote.trim() } : {}),
                }
              : { version: row.version, reason: recoveryNote.trim() };
      await apiPost(endpoint, payload);
      setRecoveryAction(null);
      setRecoveryNote("");
      setRecoveryRma("");
      setRecoveryAmount("");
      toast.success(
        kind === "acknowledge"
          ? "Supplier RMA recorded"
          : kind === "replacement"
            ? "Replacement incoming plan scheduled"
            : kind === "credit"
              ? "Credit note reconciled and recovery settled"
              : "Recovery marked disputed and escalated",
      );
      if (detail?.id === row.plan_id) await open(row.plan_id);
      if (viewTab === "returns") await loadRegisterReturns();
      await reload();
    } catch (caught) {
      toast.error(
        apiErrorMessage(caught, "Could not update supplier return recovery"),
      );
    } finally {
      setBusy("");
    }
  };
  const submitLandedCost = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!detail) return;
    setBusy("landed-cost");
    try {
      const result = await apiPost<{
        landed_cost: InboundLandedCost;
        idempotent_replay: boolean;
      }>(`${BASE}/plans/${detail.id}/landed-costs`, {
        receipt_id: landedForm.receipt_id,
        cost_type: landedForm.cost_type,
        description: landedForm.description.trim(),
        amount: Number(landedForm.amount),
        currency: landedForm.currency || "INR",
        client_request_id:
          landedForm.client_request_id || crypto.randomUUID(),
      });
      setLandedModalOpen(false);
      toast.success(
        result.idempotent_replay
          ? "Landed cost charge already allocated"
          : "Landed cost allocated & moving-average cost updated",
      );
      await open(detail.id);
    } catch (caught) {
      toast.error(
        apiErrorMessage(caught, "Could not allocate landed cost"),
      );
    } finally {
      setBusy("");
    }
  };
  const cancel = async () => {
    if (!detail) return;
    setBusy("cancel");
    try {
      const result = await apiPost<InboundPlan>(
        `${BASE}/plans/${detail.id}/cancel`,
        { version: detail.version, reason: cancelReason.trim() },
      );
      setCancelOpen(false);
      setCancelReason("");
      await open(result.id);
      await reload();
      toast.success("Remaining incoming commitment cancelled");
    } catch (caught) {
      toast.error(apiErrorMessage(caught, "Could not cancel incoming plan"));
    } finally {
      setBusy("");
    }
  };
  const more = async (kind: "receipts" | "events") => {
    if (!detail) return;
    const current = detailRequest.current;
    setMoreLoading(kind);
    try {
      if (kind === "receipts") {
        const result = await apiGet<Page<InboundReceipt>>(
          `${BASE}/plans/${detail.id}/receipts`,
          { page: receipts.page + 1 },
        );
        if (current === detailRequest.current)
          setReceipts((previous) => ({
            ...result,
            items: [...previous.items, ...result.items],
          }));
      } else {
        const result = await apiGet<Page<WorkflowEntry>>(
          `${BASE}/plans/${detail.id}/events`,
          { page: events.page + 1 },
        );
        if (current === detailRequest.current)
          setEvents((previous) => ({
            ...result,
            items: [...previous.items, ...result.items],
          }));
      }
    } catch (caught) {
      toast.error(apiErrorMessage(caught, "Could not load earlier records"));
    } finally {
      setMoreLoading("");
    }
  };
  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <Toaster position="top-right" />
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-primary-600">
            Procurement → warehouse
          </p>
          <h1 className="mt-1 text-2xl font-bold">Inbound Receiving</h1>
          <p className="mt-2 text-sm text-text-muted">
            Track expected stock, record partial deliveries and separate
            accepted goods from quality rejections.
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            disabled={loading}
            onClick={() => void reload()}
          >
            <RefreshCw size={15} /> Refresh
          </Button>
          {writable && (
            <Button
              onClick={() => {
                setPrefill(null);
                setCreateOpen(true);
              }}
            >
              <Plus size={15} /> Plan incoming stock
            </Button>
          )}
        </div>
      </header>
      {summary && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
          {[
            ["Expected", summary.statuses.expected || 0],
            ["Partially received", summary.statuses.partial || 0],
            ["Overdue plans", summary.overdue],
            ["Completed", summary.statuses.received || 0],
            ["Deliveries with rejections", summary.rejected_deliveries],
            ["Open / Recovery returns", `${summary.returns?.open || 0} / ${summary.returns?.awaiting_recovery || 0}`],
          ].map(([name, count]) => (
            <div
              key={name}
              className="rounded-xl border border-border bg-white p-4"
            >
              <p className="text-xs text-text-muted">{name}</p>
              <p className="mt-2 text-2xl font-semibold">{count}</p>
            </div>
          ))}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2 border-b border-border pb-3">
        <button
          type="button"
          onClick={() => setViewTab("plans")}
          className={`rounded-lg px-4 py-2 text-sm font-medium transition ${
            viewTab === "plans"
              ? "bg-primary-600 text-white"
              : "bg-slate-100 text-slate-700 hover:bg-slate-200"
          }`}
        >
          Incoming plans ({plans.total})
        </button>
        <button
          type="button"
          onClick={() => setViewTab("returns")}
          className={`rounded-lg px-4 py-2 text-sm font-medium transition ${
            viewTab === "returns"
              ? "bg-primary-600 text-white"
              : "bg-slate-100 text-slate-700 hover:bg-slate-200"
          }`}
        >
          Supplier returns register ({summary?.returns?.total ?? registerReturns.total})
        </button>
      </div>
      {viewTab === "returns" ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <input
              className={`${style} max-w-xs`}
              placeholder="Search RMA, return ref, SKU, item…"
              value={returnFilters.q}
              onChange={(e) =>
                setReturnFilters({ ...returnFilters, q: e.target.value, page: 1 })
              }
            />
            <select
              className={`${style} w-auto`}
              value={returnFilters.status}
              onChange={(e) =>
                setReturnFilters({ ...returnFilters, status: e.target.value, page: 1 })
              }
            >
              <option value="">All claim statuses</option>
              {(Object.keys(RETURN_STATUS_LABELS) as Array<keyof typeof RETURN_STATUS_LABELS>).map(
                (st) => (
                  <option key={st} value={st}>
                    {RETURN_STATUS_LABELS[st]}
                  </option>
                ),
              )}
            </select>
            <select
              className={`${style} w-auto`}
              value={returnFilters.disposition}
              onChange={(e) =>
                setReturnFilters({ ...returnFilters, disposition: e.target.value, page: 1 })
              }
            >
              <option value="">All dispositions</option>
              {(Object.keys(RETURN_DISPOSITION_LABELS) as Array<keyof typeof RETURN_DISPOSITION_LABELS>).map(
                (d) => (
                  <option key={d} value={d}>
                    {RETURN_DISPOSITION_LABELS[d]}
                  </option>
                ),
              )}
            </select>
            <select
              className={`${style} w-auto`}
              value={returnFilters.recovery_status}
              onChange={(e) =>
                setReturnFilters({
                  ...returnFilters,
                  recovery_status: e.target.value,
                  page: 1,
                })
              }
            >
              <option value="">All recovery stages</option>
              {(Object.keys(RETURN_RECOVERY_LABELS) as Array<keyof typeof RETURN_RECOVERY_LABELS>).map(
                (rs) => (
                  <option key={rs} value={rs}>
                    {RETURN_RECOVERY_LABELS[rs]}
                  </option>
                ),
              )}
            </select>
            <Button
              variant="outline"
              size="sm"
              disabled={!registerReturns.items.length}
              onClick={() =>
                exportCsv("supplier-returns-register.csv", [
                  [
                    "Reference",
                    "SKU",
                    "Item",
                    "Quantity",
                    "Reason",
                    "Disposition",
                    "Status",
                    "Recovery status",
                    "Supplier RMA",
                    "Credit amount",
                    "Requester",
                    "Created at",
                  ],
                  ...registerReturns.items.map((r) => [
                    r.reference,
                    r.sku,
                    r.item_name,
                    Number(r.quantity),
                    r.reason,
                    r.disposition,
                    r.status,
                    r.recovery_status || "not_required",
                    r.supplier_rma_number || "",
                    r.credit_amount ?? "",
                    r.requester_name,
                    r.created_at,
                  ]),
                ])
              }
            >
              <Download size={14} /> Export returns
            </Button>
          </div>
          {registerLoading ? (
            <p className="py-10 text-center text-sm text-text-muted">
              Loading supplier returns…
            </p>
          ) : !registerReturns.items.length ? (
            <div className="rounded-xl border border-dashed border-border p-10 text-center text-sm text-text-muted">
              No supplier returns match these filters.
            </div>
          ) : (
            <div className="space-y-3">
              {registerReturns.items.map((row) => (
                <div
                  key={row.id}
                  className="rounded-xl border border-border bg-white p-4 text-sm"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${
                          row.status === "completed"
                            ? "bg-green-50 text-green-700"
                            : row.status === "cancelled"
                              ? "bg-slate-100 text-slate-600"
                              : row.status === "approved"
                                ? "bg-blue-50 text-blue-700"
                                : "bg-amber-50 text-amber-800"
                        }`}
                      >
                        {RETURN_STATUS_LABELS[row.status]}
                      </span>
                      {row.recovery_status && row.recovery_status !== "not_required" && (
                        <span className="inline-flex rounded-full bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-700">
                          {RETURN_RECOVERY_LABELS[row.recovery_status]}
                        </span>
                      )}
                      <span className="font-semibold">{row.reference}</span>
                      {row.supplier_rma_number && (
                        <span className="text-xs font-medium text-primary-700">
                          RMA {row.supplier_rma_number}
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      className="text-xs font-medium text-primary-600 underline"
                      onClick={() => void open(row.plan_id)}
                    >
                      Open incoming plan
                    </button>
                  </div>
                  <p className="mt-2 font-medium">
                    {row.sku} · {row.item_name} — {stockNumber(row.quantity)}{" "}
                    {row.unit || "units"} ({RETURN_REASON_LABELS[row.reason]} ·{" "}
                    {RETURN_DISPOSITION_LABELS[row.disposition]})
                  </p>
                  {row.notes && (
                    <p className="mt-1 text-xs text-text-muted">{row.notes}</p>
                  )}
                  {row.credit_amount != null && (
                    <p className="mt-1 text-xs font-medium text-green-700">
                      Credit reconciled: {row.credit_currency || "INR"}{" "}
                      {Number(row.credit_amount).toLocaleString()}
                    </p>
                  )}
                  {writable && row.status === "completed" && row.disposition !== "scrap" && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {(row.recovery_status === "awaiting_supplier" ||
                        row.recovery_status === "disputed") && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setRecoveryRma(row.supplier_rma_number || "");
                            setRecoveryNote("");
                            setRecoveryAction({ kind: "acknowledge", row });
                          }}
                        >
                          Record supplier RMA
                        </Button>
                      )}
                      {row.disposition === "replacement" &&
                        !row.replacement_plan_id &&
                        ["awaiting_supplier", "acknowledged", "disputed"].includes(
                          row.recovery_status || "awaiting_supplier",
                        ) && (
                          <Button
                            size="sm"
                            onClick={() => {
                              setRecoveryNote("");
                              setRecoveryAction({ kind: "replacement", row });
                            }}
                          >
                            Schedule replacement plan
                          </Button>
                        )}
                      {row.disposition === "credit" &&
                        !row.credit_note_invoice_id &&
                        ["awaiting_supplier", "acknowledged", "disputed"].includes(
                          row.recovery_status || "awaiting_supplier",
                        ) && (
                          <Button
                            size="sm"
                            onClick={() => {
                              setRecoveryAmount("");
                              setRecoveryCurrency("INR");
                              setRecoveryNote("");
                              setRecoveryAction({ kind: "credit", row });
                            }}
                          >
                            Reconcile credit note
                          </Button>
                        )}
                      {!["credited", "settled"].includes(
                        row.recovery_status || "",
                      ) && (
                        <Button
                          size="sm"
                          variant="danger"
                          onClick={() => {
                            setRecoveryNote("");
                            setRecoveryAction({ kind: "dispute", row });
                          }}
                        >
                          Dispute recovery
                        </Button>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
      <>
      <div className="flex flex-wrap items-center gap-3">
        <input
          className={`${style} max-w-xs`}
          aria-label="Search incoming stock"
          placeholder="Reference, SKU or supplier…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select
          className={`${style} w-auto`}
          aria-label="Status filter"
          value={filters.status}
          onChange={(e) =>
            setFilters({ ...filters, status: e.target.value, page: 1 })
          }
        >
          <option value="">All statuses</option>
          {["expected", "partial", "received", "cancelled"].map((status) => (
            <option key={status} value={status}>
              {status}
            </option>
          ))}
        </select>
        <select
          className={`${style} max-w-xs`}
          aria-label="Warehouse filter"
          value={filters.warehouse_id}
          onChange={(e) =>
            setFilters({ ...filters, warehouse_id: e.target.value, page: 1 })
          }
        >
          <option value="">All warehouses</option>
          {warehouses.map((w) => (
            <option key={w.id} value={w.id}>
              {w.name}
            </option>
          ))}
        </select>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={filters.overdue}
            onChange={(e) =>
              setFilters({ ...filters, overdue: e.target.checked, page: 1 })
            }
          />{" "}
          Overdue only
        </label>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-text-muted">
        <p>
          Workspace totals are shown above. Quantities remain per item and unit;
          no mixed-unit total is calculated.
        </p>
        <div className="flex gap-3">
          <Link
            href="/workspace/stock-control"
            className="text-primary-600 underline"
          >
            Replenishment planner
          </Link>
          <Link
            href="/workspace/inventory"
            className="text-primary-600 underline"
          >
            Inventory movements
          </Link>
        </div>
      </div>
      {error && (
        <p
          role="alert"
          className="rounded-lg bg-red-50 p-4 text-sm text-red-700"
        >
          {error}{" "}
          <button className="underline" onClick={() => void reload()}>
            Retry
          </button>
        </p>
      )}
      {loading ? (
        <p role="status" className="py-12 text-center">
          Loading incoming stock…
        </p>
      ) : (
        !error && (
          <>
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {plans.items.map((plan) => (
                <button
                  key={plan.id}
                  className="rounded-xl border border-border bg-white p-5 text-left hover:border-primary-400"
                  onClick={() => void open(plan.id)}
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge status={plan.status} />
                    {plan.overdue && (
                      <span className="text-xs font-semibold text-red-600">
                        Overdue
                      </span>
                    )}
                  </div>
                  <h2 className="mt-3 font-semibold">{plan.reference}</h2>
                  <p className="mt-1 text-sm">
                    {plan.sku} · {plan.item_name}
                  </p>
                  <p className="mt-2 text-xs text-text-muted">
                    {plan.supplier_name || "Supplier not specified"} ·{" "}
                    {plan.warehouse_name}
                  </p>
                  <div className="mt-4 grid grid-cols-3 gap-2 text-xs">
                    <div>
                      <span className="text-text-muted">Expected</span>
                      <p className="mt-1 font-semibold">
                        {stockNumber(plan.expected_quantity)}
                      </p>
                    </div>
                    <div>
                      <span className="text-text-muted">Accepted</span>
                      <p className="mt-1 font-semibold">
                        {stockNumber(plan.accepted_quantity)}
                      </p>
                    </div>
                    <div>
                      <span className="text-text-muted">Outstanding</span>
                      <p className="mt-1 font-semibold">
                        {stockNumber(plan.remaining_quantity)}
                      </p>
                    </div>
                  </div>
                  <p className="mt-3 text-xs text-text-muted">
                    {plan.unit || "units"} · Expected {plan.expected_date}
                  </p>
                  {Number(plan.rejected_quantity) > 0 && (
                    <p className="mt-2 text-xs font-medium text-amber-700">
                      {stockNumber(plan.rejected_quantity)} rejected across
                      delivery attempts
                    </p>
                  )}
                </button>
              ))}
            </div>
            {!plans.items.length && (
              <div className="rounded-xl border border-dashed border-border p-12 text-center">
                <Truck size={30} className="mx-auto text-text-muted" />
                <h2 className="mt-3 font-medium">
                  No incoming plans in this view
                </h2>
                <p className="mt-1 text-sm text-text-muted">
                  Plan a delivery directly or start from a replenishment
                  suggestion.
                </p>
              </div>
            )}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-text-muted">
                {plans.total} plans · Page {filters.page}/
                {Math.max(1, plans.pages)}
              </p>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  disabled={!plans.items.length}
                  onClick={() =>
                    exportCsv("incoming-stock-page.csv", [
                      [
                        "Reference",
                        "Warehouse",
                        "SKU",
                        "Item",
                        "Unit",
                        "Supplier",
                        "PO",
                        "Expected",
                        "Accepted",
                        "Rejected across attempts",
                        "Outstanding",
                        "Expected date",
                        "Status",
                      ],
                      ...plans.items.map((plan) => [
                        plan.reference,
                        plan.warehouse_name,
                        plan.sku,
                        plan.item_name,
                        plan.unit,
                        plan.supplier_name,
                        plan.po_number,
                        Number(plan.expected_quantity),
                        Number(plan.accepted_quantity),
                        Number(plan.rejected_quantity),
                        plan.remaining_quantity,
                        plan.expected_date,
                        plan.status,
                      ]),
                    ])
                  }
                >
                  <Download size={14} /> Export this page
                </Button>
                <Button
                  variant="outline"
                  disabled={filters.page <= 1}
                  onClick={() =>
                    setFilters({ ...filters, page: filters.page - 1 })
                  }
                >
                  Previous
                </Button>
                <Button
                  variant="outline"
                  disabled={filters.page >= plans.pages}
                  onClick={() =>
                    setFilters({ ...filters, page: filters.page + 1 })
                  }
                >
                  Next
                </Button>
              </div>
            </div>
          </>
        )
      )}
      </>
      )}
      <Modal
        isOpen={createOpen}
        onClose={() => {
          if (!busy) setCreateOpen(false);
        }}
        title="Commit expected incoming stock"
        size="lg"
      >
        <InboundPlanForm
          key={`${createOpen}:${prefill?.item.id || "blank"}`}
          prefill={prefill}
          warehouses={warehouses}
          saving={!!busy}
          onSave={(body) => void savePlan(body)}
        />
      </Modal>
      <Modal
        isOpen={detailOpen}
        onClose={() => {
          if (
            !busy &&
            !editOpen &&
            !receiptOpen &&
            !cancelOpen &&
            !returnOpen &&
            !returnAction
          ) {
            setDetailOpen(false);
            detailRequest.current++;
          }
        }}
        title={detail?.reference || "Incoming stock"}
        size="xl"
      >
        {detailLoading ? (
          <p role="status">Loading incoming plan…</p>
        ) : (
          detail && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex gap-2">
                  <Badge status={detail.status} />
                  {detail.overdue && (
                    <span className="flex items-center gap-1 text-sm text-red-600">
                      <AlertTriangle size={15} />
                      Overdue
                    </span>
                  )}
                </div>
                <Button
                  variant="outline"
                  disabled={!!busy}
                  onClick={() => void open(detail.id)}
                >
                  Reload plan
                </Button>
              </div>
              <h2 className="font-semibold">
                {detail.sku} · {detail.item_name}
              </h2>
              <p className="text-sm text-text-muted">
                {detail.warehouse_name} ·{" "}
                {detail.supplier_name || "Supplier not specified"} · Expected{" "}
                {detail.expected_date}
              </p>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {[
                  ["Expected", detail.expected_quantity],
                  ["Accepted", detail.accepted_quantity],
                  ["Rejected across attempts", detail.rejected_quantity],
                  ["Outstanding", detail.remaining_quantity],
                ].map(([name, value]) => (
                  <div key={name} className="rounded-lg bg-slate-50 p-3">
                    <p className="text-xs text-text-muted">{name}</p>
                    <p className="mt-2 font-semibold">
                      {stockNumber(value)} {detail.unit || "units"}
                    </p>
                  </div>
                ))}
              </div>
              <p className="whitespace-pre-wrap text-sm">{detail.notes}</p>
              {detail.po_number && (
                <Link
                  href="/workspace/orders"
                  className="inline-flex items-center gap-1 text-sm text-primary-600 underline"
                >
                  Linked purchase order {detail.po_number}
                  <ArrowRight size={14} />
                </Link>
              )}
              {detail.cancellation_reason && (
                <p className="rounded bg-slate-50 p-3 text-sm">
                  Cancelled: {detail.cancellation_reason}. Accepted stock
                  remains recorded; the unreceived commitment was released.
                </p>
              )}
              {writable && (
                <div className="flex flex-wrap gap-2">
                  {inboundIsOpen(detail) && (
                    <>
                      <Button
                        disabled={!!busy}
                        onClick={() => {
                          setReceiptNonce((n) => n + 1);
                          setReceiptOpen(true);
                        }}
                      >
                        Record receipt
                      </Button>
                      <Button
                        variant="outline"
                        disabled={!!busy}
                        onClick={() => setEditOpen(true)}
                      >
                        Edit expected delivery
                      </Button>
                      <Button
                        variant="danger"
                        disabled={!!busy}
                        onClick={() => {
                          setCancelReason("");
                          setCancelOpen(true);
                        }}
                      >
                        Cancel remainder
                      </Button>
                    </>
                  )}
                  {Number(detail.rejected_quantity) > 0 && (
                    <Button
                      variant="outline"
                      disabled={!!busy}
                      onClick={async () => {
                        setBusy("quality");
                        try {
                          const task = await apiPost<{ id: string }>(
                            `${BASE}/plans/${detail.id}/quality-task`,
                          );
                          router.push(`/workspace/operations?task=${task.id}`);
                        } catch (caught) {
                          toast.error(
                            apiErrorMessage(
                              caught,
                              "Could not create quality follow-up",
                            ),
                          );
                        } finally {
                          setBusy("");
                        }
                      }}
                    >
                      Investigate quality rejections
                    </Button>
                  )}
                </div>
              )}
              <section className="space-y-3 border-t border-border pt-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-semibold">
                    Physical receipts ({receipts.total})
                  </h2>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={!receipts.items.length}
                    onClick={() =>
                      exportCsv(`receipts-${detail.id}-loaded.csv`, [
                        [
                          "Received at",
                          "Receiver",
                          "Accepted",
                          "Rejected",
                          "Delivery reference",
                          "Notes",
                          "Stock movement",
                          "Lot number",
                          "Batch",
                          "Expiry",
                        ],
                        ...receipts.items.map((receipt) => [
                          receipt.created_at,
                          receipt.receiver_name,
                          Number(receipt.accepted_quantity),
                          Number(receipt.rejected_quantity),
                          receipt.delivery_reference,
                          receipt.notes,
                          receipt.movement_id,
                          receipt.lot_details?.lot_number,
                          receipt.lot_details?.batch_number,
                          receipt.lot_details?.expiry_date,
                        ]),
                      ])
                    }
                  >
                    Export loaded receipts
                  </Button>
                </div>
                {!receipts.items.length ? (
                  <p className="text-sm text-text-muted">
                    No deliveries recorded yet.
                  </p>
                ) : (
                  <div className="overflow-auto rounded-lg border border-border">
                    <table className="w-full text-left text-sm">
                      <thead className="bg-slate-50 text-xs text-text-muted">
                        <tr>
                          {[
                            "Received",
                            "Accepted",
                            "Rejected",
                            "Returnable",
                            "Reference / notes",
                          ].map((title) => (
                            <th key={title} className="p-3 font-medium">
                              {title}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {receipts.items.map((receipt) => (
                          <tr
                            key={receipt.id}
                            className="border-t border-border"
                          >
                            <td className="p-3">
                              {date(receipt.created_at)}
                              <p className="mt-1 text-xs text-text-muted">
                                {receipt.receiver_name}
                              </p>
                            </td>
                            <td className="p-3">
                              {stockNumber(receipt.accepted_quantity)}
                            </td>
                            <td className="p-3">
                              {stockNumber(receipt.rejected_quantity)}
                            </td>
                            <td className="p-3">
                              <p className="font-medium">
                                {stockNumber(receipt.returnable_quantity)}
                              </p>
                              <p className="mt-1 text-xs text-text-muted">
                                {stockNumber(receipt.returned_quantity)} in
                                returns
                              </p>
                            </td>
                            <td className="p-3">
                              <p>{receipt.delivery_reference || "—"}</p>
                              {(receipt.unit_purchase_cost != null ||
                                Number(receipt.landed_cost_per_unit || 0) > 0) && (
                                <p className="mt-1 text-xs text-slate-600">
                                  Base {receipt.unit_purchase_cost ?? "—"} · Landed +
                                  {receipt.landed_cost_per_unit ?? 0} · Effective{" "}
                                  {receipt.effective_unit_cost ?? "—"}
                                </p>
                              )}
                              <p className="mt-1 whitespace-pre-wrap text-xs text-text-muted">
                                {receipt.notes}
                              </p>
                              {receipt.lot_details && (
                                <p className="mt-2 text-xs font-medium text-primary-700">
                                  Lot {receipt.lot_details.lot_number}
                                  {receipt.lot_details.batch_number
                                    ? ` · Batch ${receipt.lot_details.batch_number}`
                                    : ""}
                                  {receipt.lot_details.expiry_date
                                    ? ` · Expires ${receipt.lot_details.expiry_date}`
                                    : ""}
                                </p>
                              )}
                              {writable && Number(receipt.accepted_quantity) > 0 && (
                                <button
                                  type="button"
                                  className="mt-2 text-xs font-medium text-primary-600 underline"
                                  onClick={() => {
                                    setLandedForm({
                                      receipt_id: receipt.id,
                                      cost_type: "freight",
                                      description: "",
                                      amount: "",
                                      currency: "INR",
                                      client_request_id: crypto.randomUUID(),
                                    });
                                    setLandedModalOpen(true);
                                  }}
                                >
                                  + Allocate landed cost
                                </button>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                {receipts.page < receipts.pages && (
                  <Button
                    variant="outline"
                    disabled={!!moreLoading}
                    onClick={() => void more("receipts")}
                  >
                    {moreLoading === "receipts"
                      ? "Loading…"
                      : "Earlier receipts"}
                  </Button>
                )}
              </section>
              <section className="space-y-3 border-t border-border pt-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-semibold">
                      Landed cost allocations ({landedCosts.items.length})
                    </h2>
                    <p className="text-xs text-text-muted">
                      Freight, customs duty, insurance and handling fees absorbed
                      into receipt effective cost and moving-average valuation.
                    </p>
                  </div>
                  <span className="rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-semibold">
                    Total allocated: {landedCosts.total_amount.toLocaleString()}
                  </span>
                </div>
                {!landedCosts.items.length ? (
                  <p className="text-sm text-text-muted">
                    No landed cost charges allocated to receipts on this plan yet.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {landedCosts.items.map((cost) => (
                      <div
                        key={cost.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border p-3 text-sm"
                      >
                        <div>
                          <p className="font-medium">
                            {LANDED_COST_TYPE_LABELS[cost.cost_type]} ·{" "}
                            {cost.description}
                          </p>
                          <p className="text-xs text-text-muted">
                            +{cost.allocated_unit_cost}/unit · Allocated by{" "}
                            {cost.creator_name} · {date(cost.created_at)}
                          </p>
                        </div>
                        <span className="font-semibold">
                          {cost.currency} {Number(cost.amount).toLocaleString()}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </section>
              <section className="space-y-3 border-t border-border pt-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-semibold">
                      Supplier returns ({returns.total})
                    </h2>
                    <p className="text-xs text-text-muted">
                      Claims reserve returnable quantity immediately. Stock
                      moves only when an approved return is completed.
                    </p>
                  </div>
                  {writable && (
                    <Button
                      size="sm"
                      disabled={!!busy}
                      onClick={() => void openReturnForm()}
                    >
                      {busy === "return-load"
                        ? "Loading receipts…"
                        : "Request return"}
                    </Button>
                  )}
                </div>
                {!returns.items.length ? (
                  <p className="text-sm text-text-muted">
                    No supplier returns recorded for this plan.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {returns.items.map((row) => (
                      <article
                        key={row.id}
                        className="rounded-lg border border-border p-3 text-sm"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`inline-flex rounded-full px-2 py-1 text-xs font-medium ${row.status === "completed" ? "bg-green-50 text-green-700" : row.status === "cancelled" ? "bg-slate-100 text-slate-600" : row.status === "approved" ? "bg-blue-50 text-blue-700" : "bg-amber-50 text-amber-800"}`}
                            >
                              {RETURN_STATUS_LABELS[row.status]}
                            </span>
                            {row.recovery_status &&
                              row.recovery_status !== "not_required" && (
                                <span className="inline-flex rounded-full bg-indigo-50 px-2 py-1 text-xs font-medium text-indigo-700">
                                  {RETURN_RECOVERY_LABELS[row.recovery_status]}
                                </span>
                              )}
                            <span className="font-medium">{row.reference}</span>
                            {row.supplier_rma_number && (
                              <span className="text-xs font-medium text-primary-700">
                                RMA {row.supplier_rma_number}
                              </span>
                            )}
                          </div>
                          <span className="text-xs text-text-muted">
                            {date(row.created_at)}
                          </span>
                        </div>
                        <p className="mt-2">
                          {stockNumber(row.quantity)} {row.unit || "units"} ·{" "}
                          {RETURN_REASON_LABELS[row.reason]} ·{" "}
                          {RETURN_DISPOSITION_LABELS[row.disposition]}
                        </p>
                        {row.notes && (
                          <p className="mt-1 whitespace-pre-wrap text-xs text-text-muted">
                            {row.notes}
                          </p>
                        )}
                        <p className="mt-2 text-xs text-text-muted">
                          Requested by {row.requester_name}
                          {row.approver_name
                            ? ` · Approved by ${row.approver_name}`
                            : ""}
                          {row.completer_name
                            ? ` · Completed by ${row.completer_name}`
                            : ""}
                          {row.canceller_name
                            ? ` · Cancelled by ${row.canceller_name}`
                            : ""}
                        </p>
                        {row.resolution_notes && (
                          <p className="mt-1 whitespace-pre-wrap text-xs">
                            {row.resolution_notes}
                          </p>
                        )}
                        {row.movement_id && (
                          <p className="mt-1 text-xs text-text-muted">
                            Stock movement {row.movement_id}
                          </p>
                        )}
                        {writable && returnIsOpen(row) && (
                          <div className="mt-3 flex flex-wrap gap-2">
                            {row.status === "pending" &&
                              user?.id !== row.requested_by && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  disabled={!!busy}
                                  onClick={() => {
                                    setReturnNote("");
                                    setReturnAction({
                                      kind: "approve",
                                      row,
                                    });
                                  }}
                                >
                                  Approve
                                </Button>
                              )}
                            {row.status === "approved" && (
                              <Button
                                size="sm"
                                disabled={!!busy}
                                onClick={() => {
                                  setReturnNote("");
                                  setReturnAction({
                                    kind: "complete",
                                    row,
                                  });
                                }}
                              >
                                Complete & reduce stock
                              </Button>
                            )}
                            <Button
                              size="sm"
                              variant="danger"
                              disabled={!!busy}
                              onClick={() => {
                                setReturnNote("");
                                setReturnAction({ kind: "cancel", row });
                              }}
                            >
                              Cancel
                            </Button>
                          </div>
                        )}
                        {writable &&
                          row.status === "completed" &&
                          row.disposition !== "scrap" && (
                            <div className="mt-3 flex flex-wrap gap-2">
                              {(row.recovery_status === "awaiting_supplier" ||
                                row.recovery_status === "disputed") && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  disabled={!!busy}
                                  onClick={() => {
                                    setRecoveryRma(
                                      row.supplier_rma_number || "",
                                    );
                                    setRecoveryNote("");
                                    setRecoveryAction({
                                      kind: "acknowledge",
                                      row,
                                    });
                                  }}
                                >
                                  Record supplier RMA
                                </Button>
                              )}
                              {row.disposition === "replacement" &&
                                !row.replacement_plan_id &&
                                [
                                  "awaiting_supplier",
                                  "acknowledged",
                                  "disputed",
                                ].includes(
                                  row.recovery_status || "awaiting_supplier",
                                ) && (
                                  <Button
                                    size="sm"
                                    disabled={!!busy}
                                    onClick={() => {
                                      setRecoveryNote("");
                                      setRecoveryAction({
                                        kind: "replacement",
                                        row,
                                      });
                                    }}
                                  >
                                    Schedule replacement plan
                                  </Button>
                                )}
                              {row.disposition === "credit" &&
                                !row.credit_note_invoice_id &&
                                [
                                  "awaiting_supplier",
                                  "acknowledged",
                                  "disputed",
                                ].includes(
                                  row.recovery_status || "awaiting_supplier",
                                ) && (
                                  <Button
                                    size="sm"
                                    disabled={!!busy}
                                    onClick={() => {
                                      setRecoveryAmount("");
                                      setRecoveryCurrency("INR");
                                      setRecoveryNote("");
                                      setRecoveryAction({
                                        kind: "credit",
                                        row,
                                      });
                                    }}
                                  >
                                    Reconcile credit note
                                  </Button>
                                )}
                              {!["credited", "settled"].includes(
                                row.recovery_status || "",
                              ) && (
                                <Button
                                  size="sm"
                                  variant="danger"
                                  disabled={!!busy}
                                  onClick={() => {
                                    setRecoveryNote("");
                                    setRecoveryAction({
                                      kind: "dispute",
                                      row,
                                    });
                                  }}
                                >
                                  Dispute
                                </Button>
                              )}
                            </div>
                          )}
                      </article>
                    ))}
                  </div>
                )}
              </section>
              <WorkflowTimeline
                entries={events.items}
                hasMore={events.page < events.pages}
                loading={!!moreLoading}
                onMore={() => void more("events")}
              />
            </div>
          )
        )}
      </Modal>
      <Modal
        isOpen={editOpen && !!detail}
        onClose={() => {
          if (!busy) setEditOpen(false);
        }}
        title="Edit incoming commitment"
        size="lg"
      >
        {detail && (
          <InboundPlanForm
            key={`${detail.id}:${detail.version}:${editOpen}`}
            plan={detail}
            warehouses={warehouses}
            saving={!!busy}
            onSave={(body) => void savePlan(body)}
          />
        )}
      </Modal>
      <Modal
        isOpen={receiptOpen && !!detail}
        onClose={() => {
          if (!busy) setReceiptOpen(false);
        }}
        title="Record physical delivery"
        size="lg"
      >
        {detail && (
          <InboundReceiptForm
            key={`${detail.id}:${receiptNonce}`}
            plan={detail}
            saving={!!busy}
            onSave={(body) => void receive(body)}
          />
        )}
      </Modal>
      <Modal
        isOpen={returnOpen && !!detail}
        onClose={() => {
          if (!busy) setReturnOpen(false);
        }}
        title="Request supplier return"
        size="lg"
      >
        {detail && (
          <InboundReturnForm
            key={`${detail.id}:${returnNonce}`}
            plan={detail}
            receipts={returnReceipts}
            saving={busy === "return"}
            onSave={(body) => void requestReturn(body)}
          />
        )}
      </Modal>
      <Modal
        isOpen={!!returnAction && !!detail}
        onClose={() => {
          if (!busy) {
            setReturnAction(null);
            setReturnNote("");
          }
        }}
        title={
          returnAction?.kind === "approve"
            ? "Approve supplier return"
            : returnAction?.kind === "complete"
              ? "Complete supplier return"
              : "Cancel supplier return"
        }
        size="sm"
      >
        {returnAction && (
          <div className="space-y-4">
            <p className="text-sm text-text-muted">
              {returnAction.kind === "approve"
                ? "Approval reserves the claim but does not move stock. A different workspace member must complete it after the goods leave."
                : returnAction.kind === "complete"
                  ? "Completing this return reduces on-hand and available stock, reduces the linked lot when one exists, and creates an outbound inventory movement. Stock reserved for customer orders is protected."
                  : "Cancelling releases the reserved returnable quantity. No stock moves."}
            </p>
            <p className="rounded-lg bg-slate-50 p-3 text-sm">
              {returnAction.row.reference} · {returnAction.row.sku} ·{" "}
              {stockNumber(returnAction.row.quantity)}{" "}
              {returnAction.row.unit || "units"} ·{" "}
              {RETURN_REASON_LABELS[returnAction.row.reason]}
            </p>
            <Input
              label={
                returnAction.kind === "cancel"
                  ? "Cancellation reason"
                  : "Notes (optional)"
              }
              minLength={returnAction.kind === "cancel" ? 3 : undefined}
              maxLength={2000}
              value={returnNote}
              disabled={!!busy}
              onChange={(event) => setReturnNote(event.target.value)}
            />
            <Button
              variant={
                returnAction.kind === "cancel" ? "danger" : "primary"
              }
              disabled={
                !!busy ||
                (returnAction.kind === "cancel" &&
                  returnNote.trim().length < 3)
              }
              onClick={() => void confirmReturnAction()}
            >
              {busy
                ? "Saving…"
                : returnAction.kind === "approve"
                  ? "Approve return"
                  : returnAction.kind === "complete"
                    ? "Complete and reduce stock"
                    : "Cancel return"}
            </Button>
          </div>
        )}
      </Modal>
      <Modal
        isOpen={cancelOpen && !!detail}
        onClose={() => {
          if (!busy) setCancelOpen(false);
        }}
        title="Cancel outstanding incoming stock"
      >
        <div className="space-y-4">
          <p className="text-sm text-text-muted">
            Only the unreceived commitment is released from on-order stock.
            Accepted receipts and their movement history remain unchanged.
          </p>
          <Input
            label="Cancellation reason"
            minLength={3}
            maxLength={2000}
            value={cancelReason}
            disabled={!!busy}
            onChange={(e) => setCancelReason(e.target.value)}
          />
            <Button
              variant="danger"
              disabled={!!busy || cancelReason.trim().length < 3}
              onClick={() => void cancel()}
            >
              Confirm cancellation
            </Button>
          </div>
      </Modal>
      <Modal
        isOpen={!!recoveryAction}
        onClose={() => {
          if (!busy) setRecoveryAction(null);
        }}
        title={
          recoveryAction?.kind === "acknowledge"
            ? "Record supplier RMA acknowledgement"
            : recoveryAction?.kind === "replacement"
              ? "Schedule replacement inbound delivery"
              : recoveryAction?.kind === "credit"
                ? "Reconcile supplier credit note"
                : "Dispute supplier recovery"
        }
        size="sm"
      >
        {recoveryAction && (
          <form onSubmit={(e) => void submitRecoveryAction(e)} className="space-y-4">
            <p className="rounded-lg bg-slate-50 p-3 text-sm">
              {recoveryAction.row.reference} · {recoveryAction.row.sku} ·{" "}
              {stockNumber(recoveryAction.row.quantity)}{" "}
              {recoveryAction.row.unit || "units"}
            </p>
            {recoveryAction.kind === "acknowledge" && (
              <Input
                label="Supplier RMA number"
                required
                minLength={2}
                maxLength={120}
                value={recoveryRma}
                onChange={(e) => setRecoveryRma(e.target.value)}
                placeholder="e.g. RMA-2026-0041"
              />
            )}
            {recoveryAction.kind === "replacement" && (
              <Input
                label="Expected replacement delivery date"
                type="date"
                required
                value={recoveryDate}
                onChange={(e) => setRecoveryDate(e.target.value)}
              />
            )}
            {recoveryAction.kind === "credit" && (
              <div className="grid grid-cols-2 gap-3">
                <Input
                  label="Credit amount (optional if unit cost recorded)"
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={recoveryAmount}
                  onChange={(e) => setRecoveryAmount(e.target.value)}
                  placeholder="Auto from receipt cost"
                />
                <Input
                  label="Currency"
                  maxLength={10}
                  value={recoveryCurrency}
                  onChange={(e) => setRecoveryCurrency(e.target.value.toUpperCase())}
                />
              </div>
            )}
            <Input
              label={
                recoveryAction.kind === "dispute"
                  ? "Dispute reason"
                  : "Notes (optional)"
              }
              required={recoveryAction.kind === "dispute"}
              minLength={recoveryAction.kind === "dispute" ? 3 : undefined}
              value={recoveryNote}
              onChange={(e) => setRecoveryNote(e.target.value)}
            />
            <Button
              type="submit"
              variant={recoveryAction.kind === "dispute" ? "danger" : "primary"}
              disabled={!!busy}
            >
              {busy ? "Saving…" : "Confirm"}
            </Button>
          </form>
        )}
      </Modal>
      <Modal
        isOpen={landedModalOpen && !!detail}
        onClose={() => {
          if (!busy) setLandedModalOpen(false);
        }}
        title="Allocate landed cost to receipt"
        size="sm"
      >
        <form onSubmit={(e) => void submitLandedCost(e)} className="space-y-4">
          <label className="block text-sm font-medium">
            Charge category
            <select
              className={style}
              value={landedForm.cost_type}
              onChange={(e) =>
                setLandedForm({
                  ...landedForm,
                  cost_type: e.target.value as InboundLandedCostType,
                })
              }
            >
              {(Object.keys(LANDED_COST_TYPE_LABELS) as InboundLandedCostType[]).map(
                (t) => (
                  <option key={t} value={t}>
                    {LANDED_COST_TYPE_LABELS[t]}
                  </option>
                ),
              )}
            </select>
          </label>
          <Input
            label="Description / carrier / customs ref"
            required
            minLength={2}
            maxLength={300}
            value={landedForm.description}
            onChange={(e) =>
              setLandedForm({ ...landedForm, description: e.target.value })
            }
            placeholder="e.g. DHL Air Freight #AWB-8812"
          />
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Charge amount"
              type="number"
              step="0.01"
              min="0.01"
              required
              value={landedForm.amount}
              onChange={(e) =>
                setLandedForm({ ...landedForm, amount: e.target.value })
              }
            />
            <Input
              label="Currency"
              maxLength={10}
              required
              value={landedForm.currency}
              onChange={(e) =>
                setLandedForm({
                  ...landedForm,
                  currency: e.target.value.toUpperCase(),
                })
              }
            />
          </div>
          <Button type="submit" disabled={!!busy}>
            {busy === "landed-cost" ? "Allocating…" : "Allocate to inventory cost"}
          </Button>
        </form>
      </Modal>
    </div>
  );
}
