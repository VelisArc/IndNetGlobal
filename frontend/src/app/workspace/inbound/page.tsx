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
  RotateCcw,
  Truck,
  Upload,
} from "lucide-react";
import { Toaster, toast } from "sonner";
import { apiErrorMessage, apiGet, apiPatch, apiPost } from "@/lib/api";
import { downloadServerCsv } from "@/lib/download-csv";
import { exportCsv } from "@/lib/export-csv";
import {
  INBOUND_API as BASE,
  InboundPlan,
  InboundReceipt,
  InboundReturn,
  InboundPrefill,
  InboundItem,
  InboundWarehouse,
  Page,
  inboundIsOpen,
  stockNumber,
} from "@/lib/inbound";
import type { WorkflowEntry } from "@/lib/workflow";
import { useAuthStore } from "@/stores/auth-store";
import { InboundPlanForm } from "@/components/inbound-plan-form";
import { InboundReceiptForm } from "@/components/inbound-receipt-form";
import { ReceiptLotAllocationModal } from "@/components/receipt-lot-allocation";
import { InboundReturnForm } from "@/components/inbound-return-form";
import { InboundReturnsPanel } from "@/components/inbound-returns-panel";
import { BulkImportModal } from "@/components/bulk-import-modal";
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
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [detail, setDetail] = useState<InboundPlan | null>(null);
  const [allocationTarget, setAllocationTarget] = useState<InboundReceipt | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [receipts, setReceipts] = useState<Page<InboundReceipt>>({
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
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  const [prefill, setPrefill] = useState<InboundPrefill | null>(null);
  const [busy, setBusy] = useState("");
  const [activeTab, setActiveTab] = useState<"plans" | "returns">("plans");
  const [initialReturnId, setInitialReturnId] = useState<string | null>(null);
  const [returnTarget, setReturnTarget] = useState<InboundReceipt | null>(null);
  const [planReturns, setPlanReturns] = useState<InboundReturn[]>([]);
  const [returnsRefreshKey, setReturnsRefreshKey] = useState(0);
  const [importOpen, setImportOpen] = useState(false);
  const [importWarehouseId, setImportWarehouseId] = useState("");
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
  const open = useCallback(async (id: string) => {
    const current = ++detailRequest.current;
    setDetailOpen(true);
    setDetailLoading(true);
    setDetail(null);
    try {
      const [plan, deliveries, timeline, rets] = await Promise.all([
        apiGet<InboundPlan>(`${BASE}/plans/${id}`),
        apiGet<Page<InboundReceipt>>(`${BASE}/plans/${id}/receipts`),
        apiGet<Page<WorkflowEntry>>(`${BASE}/plans/${id}/events`),
        apiGet<InboundReturn[]>(`${BASE}/plans/${id}/returns`).catch(() => []),
      ]);
      if (current === detailRequest.current) {
        setDetail(plan);
        setReceipts(deliveries);
        setEvents(timeline);
        setPlanReturns(Array.isArray(rets) ? rets : []);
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
    const params = new URLSearchParams(window.location.search);
    if (params.get("tab") === "returns") {
      setActiveTab("returns");
      const retId = params.get("return");
      if (retId && /^[\da-f-]{36}$/i.test(retId)) setInitialReturnId(retId);
    }
    const id = params.get("plan");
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
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            disabled={loading}
            onClick={() => void reload()}
          >
            <RefreshCw size={15} /> Refresh
          </Button>
          {activeTab === "plans" && (
            <>
              <Button
                variant="outline"
                onClick={async () => {
                  try {
                    const res = await downloadServerCsv(
                      `${BASE}/plans/export`,
                      "inbound-plans.csv",
                      {
                        status: filters.status || undefined,
                        warehouse_id: filters.warehouse_id || undefined,
                        overdue: String(filters.overdue),
                        q: filters.q || undefined,
                      },
                    );
                    toast.success(`Exported ${res.count} plan(s)`);
                  } catch (err) {
                    toast.error(apiErrorMessage(err, "Export failed"));
                  }
                }}
              >
                <Download size={15} /> Export all CSV
              </Button>
              {writable && (
                <>
                  <Button
                    variant="outline"
                    disabled={!warehouses.length}
                    onClick={() => {
                      setImportWarehouseId(
                        filters.warehouse_id || warehouses[0]?.id || "",
                      );
                      setImportOpen(true);
                    }}
                  >
                    <Upload size={15} /> Bulk import
                  </Button>
                  <Button
                    onClick={() => {
                      setPrefill(null);
                      setCreateOpen(true);
                    }}
                  >
                    <Plus size={15} /> Plan incoming stock
                  </Button>
                </>
              )}
            </>
          )}
        </div>
      </header>
      <div className="flex flex-wrap gap-2 border-b border-border">
        {[
          { id: "plans" as const, label: "Incoming Plans", icon: Truck },
          { id: "returns" as const, label: "Returns & RMA", icon: RotateCcw },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setActiveTab(t.id)}
            className={`flex items-center gap-2 border-b-2 px-4 py-2 text-sm font-semibold transition-colors ${
              activeTab === t.id
                ? "border-primary-600 text-primary-700"
                : "border-transparent text-text-muted hover:text-text"
            }`}
          >
            <t.icon size={15} />
            {t.label}
          </button>
        ))}
      </div>
      {activeTab === "returns" ? (
        <InboundReturnsPanel
          writable={writable}
          initialReturnId={initialReturnId}
          refreshKey={returnsRefreshKey}
        />
      ) : (
        <>
      {summary && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          {[
            ["Expected", summary.statuses.expected || 0],
            ["Partially received", summary.statuses.partial || 0],
            ["Overdue plans", summary.overdue],
            ["Completed", summary.statuses.received || 0],
            ["Deliveries with rejections", summary.rejected_deliveries],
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
          if (!busy && !editOpen && !receiptOpen && !cancelOpen) {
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
                            "Reference / notes",
                            "Returns",
                          ].map((title) => (
                            <th key={title} className="p-3 font-medium">
                              {title}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {receipts.items.map((receipt) => {
                          const returnable = Number(
                            receipt.returnable_quantity ??
                              receipt.accepted_quantity ??
                              0,
                          );
                          const returned = Number(receipt.returned_quantity ?? 0);
                          return (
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
                                <p>{receipt.delivery_reference || "—"}</p>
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
                                {receipt.lot_allocation && (
                                  <p className="mt-2 text-xs font-medium text-primary-700">
                                    Allocated lot {receipt.lot_allocation.lot?.lot_number || receipt.lot_allocation.lot_id}
                                  </p>
                                )}
                              </td>
                              <td className="p-3">
                                {writable && !receipt.lot_id && Number(receipt.accepted_quantity) > 0 && (
                                  <Button size="sm" variant="outline" disabled={!!busy}
                                    onClick={() => setAllocationTarget(receipt)}>
                                    {receipt.lot_allocation ? "Manage lot" : "Allocate lot"}
                                  </Button>
                                )}
                                {returned > 0 && (
                                  <p className="mb-1 text-xs font-medium text-amber-700">
                                    {stockNumber(returned)} returned
                                  </p>
                                )}
                                {writable && returnable > 0 ? (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    disabled={!!busy}
                                    onClick={() => setReturnTarget(receipt)}
                                  >
                                    <RotateCcw size={12} /> Return / Reverse
                                  </Button>
                                ) : (
                                  <span className="text-xs text-text-muted">
                                    {returnable <= 0 ? "None left" : "Read-only"}
                                  </span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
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
              <WorkflowTimeline
                entries={events.items}
                hasMore={events.page < events.pages}
                loading={!!moreLoading}
                onMore={() => void more("events")}
              />
              {planReturns.length > 0 && (
                <section className="space-y-2 border-t border-border pt-4">
                  <h2 className="font-semibold">
                    Linked returns &amp; reversals ({planReturns.length})
                  </h2>
                  <div className="space-y-2">
                    {planReturns.map((ret) => (
                      <button
                        key={ret.id}
                        type="button"
                        onClick={() => {
                          setDetailOpen(false);
                          setInitialReturnId(ret.id);
                          setActiveTab("returns");
                        }}
                        className="flex w-full items-center justify-between rounded-lg border border-border p-3 text-left text-xs hover:bg-slate-50"
                      >
                        <span>
                          <strong>{ret.return_number}</strong> ·{" "}
                          {stockNumber(ret.returned_quantity)} {ret.unit || "units"}{" "}
                          ({ret.reason_category.replace(/_/g, " ")})
                        </span>
                        <span className="capitalize text-text-muted">
                          {ret.status} · Credit: {ret.credit_status.replace(/_/g, " ")}
                        </span>
                      </button>
                    ))}
                  </div>
                </section>
              )}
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
      {allocationTarget && detail && (
        <ReceiptLotAllocationModal key={allocationTarget.id} receipt={allocationTarget}
          onClose={() => setAllocationTarget(null)}
          onSaved={async () => { await open(detail.id); await reload(); }} />
      )}
      <Modal
        isOpen={!!returnTarget && !!detail}
        onClose={() => {
          if (!busy) setReturnTarget(null);
        }}
        title="Initiate supplier return / receipt reversal"
        size="lg"
      >
        {returnTarget && detail && (
          <InboundReturnForm
            plan={detail}
            receipt={returnTarget}
            saving={!!busy}
            onSave={async (body) => {
              setBusy("return");
              try {
                const res = await apiPost<{
                  return_record: InboundReturn;
                  idempotent_replay: boolean;
                }>(`${BASE}/returns`, body);
                setReturnTarget(null);
                toast.success(
                  res.idempotent_replay
                    ? "Return was already recorded; stock was not deducted twice"
                    : `${res.return_record.return_number} created and stock updated`,
                );
                setReturnsRefreshKey((k) => k + 1);
                await open(detail.id);
                await reload();
              } catch (err) {
                toast.error(
                  apiErrorMessage(err, "Could not record return or reversal"),
                );
              } finally {
                setBusy("");
              }
            }}
          />
        )}
      </Modal>
      <BulkImportModal
        isOpen={importOpen}
        onClose={() => setImportOpen(false)}
        idempotent
        title="Bulk import incoming stock plans"
        description="Validate up to 500 plans. To allocate against a PO, include both purchase_order_id and order_line_id."
        templateFilename="inbound-plans-template.csv"
        templateCsv={"sku,reference,expected_quantity,expected_date,supplier_name,notes,purchase_order_id,order_line_id\nSKU-001,ASN-2026-001,50,2026-12-31,Acme Supply,Initial lot,,"}
        validateUrl={`${BASE}/plans/import/validate`}
        commitUrl={`${BASE}/plans/import/commit`}
        extraPayload={{ warehouse_id: importWarehouseId }}
        onCommitted={() => void reload()}
      />
    </div>
  );
}
