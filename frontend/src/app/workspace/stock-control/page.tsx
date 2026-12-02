"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  ClipboardCheck,
  Download,
  Plus,
  RefreshCw,
} from '@/components/icons/lucide-fallback';
import { Toaster, toast } from "sonner";
import { apiErrorMessage, apiGet, apiPatch, apiPost } from "@/lib/api";
import { exportCsv } from "@/lib/export-csv";
import { useAuthStore } from "@/stores/auth-store";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { WorkflowTimeline } from "@/components/workflow-timeline";

type Status = "counting" | "submitted" | "applied" | "rejected" | "cancelled";
type Warehouse = { id: string; name: string; code: string };
type Session = {
  id: string;
  warehouse_id: string;
  warehouse_name: string;
  title: string;
  notes: string;
  status: Status;
  version: number;
  created_at: string;
  submitted_at: string | null;
  reviewed_at: string | null;
  review_notes: string | null;
  adjustment_id: string | null;
};
type CountLine = {
  id: string;
  item_id: string;
  sku: string;
  name: string;
  unit: string | null;
  baseline_quantity?: number | string;
  counted_quantity: number | string | null;
  variance?: number | null;
  stock_changed: boolean;
  notes: string;
  counted_at: string | null;
};
type Detail = Session & {
  blind: boolean;
  can_count: boolean;
  can_review: boolean;
  can_reopen: boolean;
  can_cancel: boolean;
  summary: {
    total: number;
    counted: number;
    changed: number;
    variance_items: number | null;
  };
  lines: CountLine[];
};
type History = {
  id: string;
  actor_name: string;
  kind: string;
  message: string;
  created_at: string;
  metadata: Record<string, unknown> | null;
};
type PlanRow = {
  id: string;
  warehouse_id: string;
  sku: string;
  name: string;
  unit: string | null;
  available: number;
  on_order: number;
  inventory_position: number;
  issued_in_window: number;
  movement_samples: number;
  average_daily_issue: number;
  coverage_days: number | null;
  reorder_threshold: number;
  target_quantity: number;
  suggested_quantity: number;
  needs_reorder: boolean;
  coverage_below_lead_time: boolean;
  no_demand_history: boolean;
};
type Plan = {
  items: PlanRow[];
  total: number;
  pages: number;
  page: number;
  evaluated_at: string;
  history_from: string;
};
const BASE = "/private/inventory-control";
const STATUSES: Status[] = [
  "counting",
  "submitted",
  "applied",
  "rejected",
  "cancelled",
];
const WRITE = [
  "owner",
  "super_admin",
  "workspace_owner",
  "org_admin",
  "procurement_manager",
];
const style =
  "w-full rounded-lg border border-border bg-white px-3 py-2 text-sm text-text focus:outline-primary-500 disabled:bg-slate-50";
const label = (s: string) =>
  s.replaceAll("_", " ").replace(/\b\w/g, (c) => c.toUpperCase());
const number = (n: number | string | null | undefined) =>
  n == null
    ? "—"
    : Number(n).toLocaleString(undefined, { maximumFractionDigits: 4 });
const date = (s: string | null) => (s ? new Date(s).toLocaleString() : "—");
function StatusPill({ status }: { status: string }) {
  return (
    <span
      className={`inline-flex rounded-full px-2 py-1 text-xs font-medium ${status === "applied" ? "bg-green-50 text-green-700" : status === "rejected" ? "bg-red-50 text-red-700" : status === "submitted" ? "bg-amber-50 text-amber-800" : "bg-slate-100 text-slate-700"}`}
    >
      {label(status)}
    </span>
  );
}

function CreateCount({
  warehouses,
  busy,
  onCreate,
}: {
  warehouses: Warehouse[];
  busy: boolean;
  onCreate: (body: Record<string, unknown>) => void;
}) {
  const [warehouse, setWarehouse] = useState("");
  const [title, setTitle] = useState("");
  const [notes, setNotes] = useState("");
  const [scope, setScope] = useState("all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<PlanRow[]>([]);
  const [pages, setPages] = useState(0);
  const [selected, setSelected] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    if (!warehouse || scope === "all") return;
    let active = true;
    const timer = setTimeout(() => {
      setLoading(true);
      apiGet<Plan>(`${BASE}/plan`, {
        warehouse_id: warehouse,
        q: search || undefined,
        page,
        limit: 50,
      })
        .then((result) => {
          if (active) {
            setItems(result.items);
            setPages(result.pages);
            setError("");
          }
        })
        .catch((e) => {
          if (active) setError(apiErrorMessage(e, "Could not load item scope"));
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }, 250);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [warehouse, scope, search, page]);
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        onCreate({
          warehouse_id: warehouse,
          title: title.trim(),
          notes,
          ...(scope === "selected" ? { item_ids: Object.keys(selected) } : {}),
        });
      }}
    >
      <Input
        label="Stocktake title"
        required
        maxLength={200}
        value={title}
        disabled={busy}
        onChange={(e) => setTitle(e.target.value)}
      />
      <label className="block text-sm font-medium">
        Warehouse
        <select
          className={`${style} mt-1`}
          required
          disabled={busy}
          value={warehouse}
          onChange={(e) => {
            setWarehouse(e.target.value);
            setSelected({});
            setPage(1);
          }}
        >
          <option value="">Choose warehouse</option>
          {warehouses.map((w) => (
            <option key={w.id} value={w.id}>
              {w.name} ({w.code})
            </option>
          ))}
        </select>
      </label>
      <label className="block text-sm font-medium">
        Scope
        <select
          className={`${style} mt-1`}
          disabled={busy}
          value={scope}
          onChange={(e) => setScope(e.target.value)}
        >
          <option value="all">All active items (maximum 500)</option>
          <option value="selected">Choose specific items</option>
        </select>
      </label>
      {scope === "selected" && warehouse && (
        <div className="space-y-2 rounded-lg border border-border p-3">
          <Input
            label="Find inventory items"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
          {error && (
            <p role="alert" className="text-sm text-red-600">
              {error}
            </p>
          )}
          {loading ? (
            <p role="status" className="text-sm">
              Loading scope…
            </p>
          ) : (
            <div className="max-h-60 space-y-2 overflow-auto">
              {items.map((item) => (
                <label
                  key={item.id}
                  className="flex items-center gap-2 text-sm"
                >
                  <input
                    type="checkbox"
                    checked={!!selected[item.id]}
                    disabled={
                      busy ||
                      (!selected[item.id] &&
                        Object.keys(selected).length >= 500)
                    }
                    onChange={(e) =>
                      setSelected((previous) => {
                        const next = { ...previous };
                        if (e.target.checked) next[item.id] = item.sku;
                        else delete next[item.id];
                        return next;
                      })
                    }
                  />
                  <span>
                    {item.sku} · {item.name}
                  </span>
                </label>
              ))}
              {!items.length && (
                <p className="text-sm text-text-muted">No matching items.</p>
              )}
            </div>
          )}
          <div className="flex items-center justify-between gap-2 text-xs">
            <span>{Object.keys(selected).length}/500 selected</span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={page <= 1 || loading}
                onClick={() => setPage((p) => p - 1)}
              >
                Previous
              </button>
              <span>
                {page}/{Math.max(1, pages)}
              </span>
              <button
                type="button"
                disabled={page >= pages || loading}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </button>
            </div>
          </div>
        </div>
      )}
      <label className="block text-sm font-medium">
        Instructions
        <textarea
          className={`${style} mt-1 min-h-20`}
          maxLength={4000}
          disabled={busy}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />
      </label>
      <p className="rounded-lg bg-slate-50 p-3 text-xs text-text-muted">
        The worksheet hides expected quantities until submission. No stock
        changes during counting. A reviewer who did not enter or submit these
        counts must approve reconciliation.
      </p>
      <Button
        type="submit"
        disabled={
          busy ||
          !warehouse ||
          !title.trim() ||
          (scope === "selected" && !Object.keys(selected).length)
        }
      >
        {busy ? "Creating…" : "Create count session"}
      </Button>
    </form>
  );
}

export default function StockControlPage() {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const writable = WRITE.includes(user?.role || "");
  const [tab, setTab] = useState<"counts" | "plan">("counts");
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [warehouse, setWarehouse] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [sessions, setSessions] = useState<{
    items: Session[];
    total: number;
    pages: number;
  }>({ items: [], total: 0, pages: 0 });
  const [summary, setSummary] = useState<Record<string, number>>({});
  const [plan, setPlan] = useState<Plan | null>(null);
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [assumptions, setAssumptions] = useState({
    history_days: 30,
    lead_days: 7,
    safety_days: 3,
    target_days: 30,
  });
  const [assumptionsDraft, setAssumptionsDraft] = useState({ ...assumptions });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [detailOpen, setDetailOpen] = useState(false);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [linePage, setLinePage] = useState(1);
  const [drafts, setDrafts] = useState<
    Record<string, { quantity: string; notes: string }>
  >({});
  const [events, setEvents] = useState<History[]>([]);
  const [eventPage, setEventPage] = useState(1);
  const [eventPages, setEventPages] = useState(0);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState("");
  const [eventsLoading, setEventsLoading] = useState(false);
  const [selectedReplenish, setSelectedReplenish] = useState<
    Record<string, { sku: string; component_name: string; quantity: string; unit_price: string }>
  >({});
  const [poOpen, setPoOpen] = useState(false);
  const [poSupplierName, setPoSupplierName] = useState("");
  const [poCurrency, setPoCurrency] = useState("INR");
  const [poDeliveryDate, setPoDeliveryDate] = useState("");
  const [poNotes, setPoNotes] = useState("");
  const sequence = useRef(0);
  const detailSequence = useRef(0);
  useEffect(() => {
    let active = true;
    apiGet<Warehouse[]>(`${BASE}/warehouses`)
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
    const timer = setTimeout(() => {
      setQuery(search);
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);
  const reload = useCallback(async () => {
    const request = ++sequence.current;
    setLoading(true);
    setError("");
    try {
      const [totals, result] = await Promise.all([
        apiGet<Record<string, number>>(`${BASE}/summary`),
        tab === "counts"
          ? apiGet<{ items: Session[]; total: number; pages: number }>(
              `${BASE}/counts`,
              {
                status: status || undefined,
                warehouse_id: warehouse || undefined,
                page,
                limit: 25,
              },
            )
          : apiGet<Plan>(`${BASE}/plan`, {
              ...assumptions,
              warehouse_id: warehouse || undefined,
              q: query || undefined,
              page,
              limit: 50,
            }),
      ]);
      if (request !== sequence.current) return;
      setSummary(totals);
      if (tab === "counts") setSessions(result as typeof sessions);
      else setPlan(result as Plan);
    } catch (caught) {
      if (request === sequence.current)
        setError(apiErrorMessage(caught, "Could not load stock control"));
    } finally {
      if (request === sequence.current) setLoading(false);
    }
  }, [tab, status, warehouse, page, assumptions, query]);
  useEffect(() => {
    void reload();
    return () => {
      sequence.current++;
    };
  }, [reload]);
  const history = useCallback(async (id: string) => {
    const current = detailSequence.current;
    const result = await apiGet<{ items: History[]; pages: number }>(
      `${BASE}/counts/${id}/events`,
    );
    if (current === detailSequence.current) {
      setEvents(result.items);
      setEventPage(1);
      setEventPages(result.pages);
    }
  }, []);
  const open = useCallback(
    async (id: string) => {
      const request = ++detailSequence.current;
      setDetailOpen(true);
      setDetailLoading(true);
      setDetail(null);
      setDrafts({});
      setReason("");
      setEvents([]);
      setLinePage(1);
      try {
        const result = await apiGet<Detail>(`${BASE}/counts/${id}`);
        if (request !== detailSequence.current) return;
        setDetail(result);
        await history(id);
      } catch (caught) {
        if (request === detailSequence.current) {
          setDetailOpen(false);
          toast.error(apiErrorMessage(caught, "Could not open stocktake"));
        }
      } finally {
        if (request === detailSequence.current) setDetailLoading(false);
      }
    },
    [history],
  );
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("count");
    if (id && /^[\da-f-]{36}$/i.test(id)) void open(id);
  }, [open]);
  const saveCounts = async () => {
    if (!detail) return;
    const pending = Object.entries(drafts).map(([id, value]) => ({
      id,
      counted_quantity: Number(value.quantity),
      notes: value.notes,
    }));
    if (
      Object.values(drafts).some((value) => !value.quantity.trim()) ||
      pending.some(
        (line) =>
          !Number.isFinite(line.counted_quantity) ||
          line.counted_quantity < 0 ||
          line.counted_quantity > 99999999.9999 ||
          Math.abs(
            line.counted_quantity * 10000 -
              Math.round(line.counted_quantity * 10000),
          ) > 0.00001,
      )
    ) {
      toast.error(
        "Enter valid non-negative quantities with at most four decimal places.",
      );
      return;
    }
    setBusy("save");
    let version = detail.version;
    try {
      for (let index = 0; index < pending.length; index += 100) {
        const batch = pending.slice(index, index + 100);
        const result = await apiPatch<Detail>(
          `${BASE}/counts/${detail.id}/lines`,
          { version, lines: batch },
        );
        version = result.version;
        setDetail(result);
        setDrafts((previous) => {
          const next = { ...previous };
          for (const line of batch) delete next[line.id];
          return next;
        });
      }
      await history(detail.id);
      toast.success("Physical counts saved");
    } catch (caught) {
      toast.error(
        apiErrorMessage(
          caught,
          "Could not save counts. Previously saved batches remain saved.",
        ),
      );
    } finally {
      setBusy("");
    }
  };
  const act = async (action: string, lineIds?: string[]) => {
    if (!detail) return;
    if (Object.keys(drafts).length) {
      toast.error(
        "Save or discard entered counts before changing the session.",
      );
      return;
    }
    setBusy(action);
    try {
      if (action === "follow-up") {
        const task = await apiPost<{ id: string }>(
          `${BASE}/counts/${detail.id}/follow-up`,
        );
        router.push(`/workspace/operations?task=${task.id}`);
        return;
      }
      const body = {
        version: detail.version,
        ...(["apply", "reject", "cancel"].includes(action)
          ? { reason: reason.trim() }
          : {}),
        ...(lineIds ? { line_ids: lineIds } : {}),
      };
      const result = await apiPost<Detail>(
        `${BASE}/counts/${detail.id}/${action}`,
        body,
      );
      setDetail(result);
      setReason("");
      await history(detail.id);
      await reload();
      toast.success(
        action === "apply"
          ? "Stock reconciled and movement history recorded"
          : "Stocktake updated",
      );
    } catch (caught) {
      toast.error(apiErrorMessage(caught, "Could not update stocktake"));
    } finally {
      setBusy("");
    }
  };
  const moreEvents = async () => {
    if (!detail) return;
    const current = detailSequence.current;
    setEventsLoading(true);
    try {
      const result = await apiGet<{ items: History[]; pages: number }>(
        `${BASE}/counts/${detail.id}/events`,
        { page: eventPage + 1 },
      );
      if (current === detailSequence.current) {
        setEvents((rows) => [...rows, ...result.items]);
        setEventPage((p) => p + 1);
        setEventPages(result.pages);
      }
    } catch (caught) {
      toast.error(apiErrorMessage(caught, "Could not load activity"));
    } finally {
      setEventsLoading(false);
    }
  };
  const pending = Object.keys(drafts).length;
  useEffect(() => {
    if (!pending) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [pending]);
  const currentLines =
    detail?.lines.slice((linePage - 1) * 50, linePage * 50) || [];
  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <Toaster position="top-right" />
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-primary-600">
            Warehouse intelligence
          </p>
          <h1 className="mt-1 text-2xl font-bold">Stock Control</h1>
          <p className="mt-2 text-sm text-text-muted">
            Count physical stock, review discrepancies and plan replenishment
            from recorded demand.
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
            <Button onClick={() => setCreateOpen(true)}>
              <Plus size={15} /> New stocktake
            </Button>
          )}
        </div>
      </header>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          ["Counting", summary.counting || 0],
          ["Awaiting review", summary.submitted || 0],
          ["Applied", summary.applied || 0],
          ["Returned for correction", summary.rejected || 0],
        ].map(([title, value]) => (
          <div
            key={title}
            className="rounded-xl border border-border bg-white p-4"
          >
            <p className="text-xs text-text-muted">{title}</p>
            <p className="mt-2 text-2xl font-semibold">{value}</p>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-3 border-b border-border pb-3">
        <nav className="flex gap-2" aria-label="Stock control views">
          {(["counts", "plan"] as const).map((value) => (
            <button
              key={value}
              className={`rounded-lg px-4 py-2 text-sm font-medium ${tab === value ? "bg-primary-600 text-white" : "bg-white text-text-muted"}`}
              onClick={() => {
                setTab(value);
                setPage(1);
              }}
            >
              {value === "counts"
                ? "Stocktaking & review"
                : "Replenishment planner"}
            </button>
          ))}
        </nav>
        <select
          aria-label="Warehouse filter"
          className={`${style} max-w-xs`}
          value={warehouse}
          onChange={(e) => {
            setWarehouse(e.target.value);
            setPage(1);
          }}
        >
          <option value="">All active warehouses</option>
          {warehouses.map((w) => (
            <option key={w.id} value={w.id}>
              {w.name}
            </option>
          ))}
        </select>
        <Link
          href="/workspace/inventory"
          className="ml-auto inline-flex items-center gap-1 text-sm text-primary-600"
        >
          Open inventory <ArrowRight size={14} />
        </Link>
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
      {tab === "counts" && (
        <>
          <div className="flex items-center gap-3">
            <select
              aria-label="Session status"
              className={`${style} max-w-xs`}
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All statuses</option>
              {STATUSES.map((value) => (
                <option key={value} value={value}>
                  {label(value)}
                </option>
              ))}
            </select>
            <p className="text-xs text-text-muted">
              Stock only changes after independent approval.
            </p>
          </div>
          {loading ? (
            <p role="status" className="py-10 text-center">
              Loading count sessions…
            </p>
          ) : (
            !error && (
              <>
                <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                  {sessions.items.map((session) => (
                    <button
                      key={session.id}
                      className="rounded-xl border border-border bg-white p-5 text-left hover:border-primary-400"
                      onClick={() => void open(session.id)}
                    >
                      <StatusPill status={session.status} />
                      <h2 className="mt-3 font-semibold">{session.title}</h2>
                      <p className="mt-2 text-sm text-text-muted">
                        {session.warehouse_name}
                      </p>
                      <p className="mt-3 text-xs text-text-muted">
                        Created {date(session.created_at)}
                      </p>
                      {session.review_notes && (
                        <p className="mt-2 line-clamp-2 text-xs text-text-muted">
                          Review: {session.review_notes}
                        </p>
                      )}
                    </button>
                  ))}
                </div>
                {!sessions.items.length && (
                  <div className="rounded-xl border border-dashed border-border p-12 text-center">
                    <ClipboardCheck
                      size={30}
                      className="mx-auto text-text-muted"
                    />
                    <h2 className="mt-3 font-medium">
                      No stocktake sessions in this view
                    </h2>
                    <p className="mt-1 text-sm text-text-muted">
                      Create a scoped physical count to start an auditable
                      reconciliation.
                    </p>
                  </div>
                )}
                <div className="flex items-center justify-between text-sm text-text-muted">
                  <span>
                    {sessions.total} sessions · Page {page}/
                    {Math.max(1, sessions.pages)}
                  </span>
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      disabled={page <= 1}
                      onClick={() => setPage((p) => p - 1)}
                    >
                      Previous
                    </Button>
                    <Button
                      variant="outline"
                      disabled={page >= sessions.pages}
                      onClick={() => setPage((p) => p + 1)}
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
      {tab === "plan" && (
        <div className="space-y-4">
          <form
            className="grid gap-3 rounded-xl border border-border bg-white p-4 sm:grid-cols-2 lg:grid-cols-5"
            onSubmit={(e) => {
              e.preventDefault();
              if (
                assumptionsDraft.target_days <
                assumptionsDraft.lead_days + assumptionsDraft.safety_days
              ) {
                toast.error(
                  "Target days must cover lead time plus safety days.",
                );
                return;
              }
              setAssumptions({ ...assumptionsDraft });
              setPage(1);
            }}
          >
            {(
              [
                {
                  key: "history_days",
                  title: "Demand history (days)",
                  min: 7,
                  max: 180,
                },
                {
                  key: "lead_days",
                  title: "Supplier lead time (days)",
                  min: 1,
                  max: 180,
                },
                {
                  key: "safety_days",
                  title: "Safety buffer (days)",
                  min: 0,
                  max: 90,
                },
                {
                  key: "target_days",
                  title: "Target coverage (days)",
                  min: 1,
                  max: 365,
                },
              ] as const
            ).map((input) => (
              <Input
                key={input.key}
                label={input.title}
                type="number"
                required
                min={input.min}
                max={input.max}
                step={1}
                value={assumptionsDraft[input.key]}
                onChange={(e) =>
                  setAssumptionsDraft({
                    ...assumptionsDraft,
                    [input.key]: Number(e.target.value),
                  })
                }
              />
            ))}
            <Button type="submit" className="self-end" disabled={loading}>
              Recalculate plan
            </Button>
          </form>
          <p className="text-xs text-text-muted">
            Uses completed stock-out movements averaged across the whole
            selected history window. Transfers, reservations and adjustments are
            excluded. Recorded incoming stock affects suggestions; arrival dates
            and future demand are not predicted.
          </p>
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="max-w-sm">
              <Input
                label="Find SKU or item"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {writable && Object.keys(selectedReplenish).length > 0 && (
                <Button
                  onClick={() => setPoOpen(true)}
                >
                  Generate Replenishment PO ({Object.keys(selectedReplenish).length})
                </Button>
              )}
              <Button
                variant="outline"
                disabled={loading || !plan?.items.length}
                onClick={() =>
                  exportCsv("replenishment-page.csv", [
                  [
                    "SKU",
                    "Item",
                    "Unit",
                    "Available",
                    "Recorded on order",
                    "Window issues",
                    "Issue movements",
                    "Average daily issues",
                    "Coverage days",
                    "Reorder threshold",
                    "Suggested quantity",
                  ],
                  ...(plan?.items || []).map((item) => [
                    item.sku,
                    item.name,
                    item.unit,
                    item.available,
                    item.on_order,
                    item.issued_in_window,
                    item.movement_samples,
                    item.average_daily_issue,
                    item.coverage_days,
                    item.reorder_threshold,
                    item.suggested_quantity,
                  ]),
                ])
              }
            >
              <Download size={14} /> Export this page
            </Button>
            </div>
          </div>
          {loading ? (
            <p role="status">Calculating replenishment…</p>
          ) : (
            !error && (
              <>
                <div className="overflow-auto rounded-xl border border-border bg-white">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-slate-50 text-xs text-text-muted">
                      <tr>
                        {[
                          "Item",
                          "Available / on order",
                          "Observed daily issue",
                          "Coverage",
                          "Reorder threshold",
                          "Suggested replenishment",
                          "Action",
                        ].map((title) => (
                          <th key={title} className="p-4 font-medium">
                            {title}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {plan?.items.map((item) => (
                        <tr key={item.id} className="border-t border-border">
                          <td className="p-4">
                            <strong>{item.sku}</strong>
                            <p className="mt-1 text-xs text-text-muted">
                              {item.name} · {item.unit || "units"}
                            </p>
                          </td>
                          <td className="p-4">
                            {number(item.available)} / {number(item.on_order)}
                          </td>
                          <td className="p-4">
                            {number(item.average_daily_issue)}
                            <p className="mt-1 text-xs text-text-muted">
                              {item.movement_samples} issue movements
                            </p>
                          </td>
                          <td className="p-4">
                            {item.coverage_days === null ? (
                              <span className="text-xs text-text-muted">
                                No demand history
                              </span>
                            ) : (
                              <>
                                <span
                                  className={
                                    item.coverage_below_lead_time
                                      ? "font-semibold text-red-600"
                                      : ""
                                  }
                                >
                                  {number(item.coverage_days)} days
                                </span>
                                {item.coverage_below_lead_time && (
                                  <p className="mt-1 text-xs text-red-600">
                                    Below lead time
                                  </p>
                                )}
                              </>
                            )}
                          </td>
                          <td className="p-4">
                            {number(item.reorder_threshold)}
                          </td>
                          <td className="p-4 font-semibold">
                            {number(item.suggested_quantity)}
                          </td>
                          <td className="p-4">
                            {writable && item.needs_reorder ? (
                              <div className="flex flex-col items-start gap-2">
                                <label className="inline-flex items-center gap-1.5 text-xs font-medium text-text">
                                  <input
                                    type="checkbox"
                                    checked={Boolean(selectedReplenish[item.id])}
                                    onChange={(e) => {
                                      setSelectedReplenish((prev) => {
                                        const next = { ...prev };
                                        if (e.target.checked) {
                                          next[item.id] = {
                                            sku: item.sku,
                                            component_name: item.name,
                                            quantity: String(Math.max(1, Math.ceil(item.suggested_quantity || 1))),
                                            unit_price: "0",
                                          };
                                        } else {
                                          delete next[item.id];
                                        }
                                        return next;
                                      });
                                    }}
                                  />
                                  Select for PO
                                </label>
                                <Link
                                  className="rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white"
                                  href={`/workspace/inbound?item=${item.id}&quantity=${item.suggested_quantity}`}
                                >
                                  Plan incoming stock
                                </Link>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  disabled={!!busy}
                                  onClick={async () => {
                                    setBusy(item.id);
                                    try {
                                      const task = await apiPost<{
                                        id: string;
                                      }>(
                                        `${BASE}/plan/${item.id}/follow-up?${new URLSearchParams(Object.fromEntries(Object.entries(assumptions).map(([key, value]) => [key, String(value)]))).toString()}`,
                                      );
                                      router.push(
                                        `/workspace/operations?task=${task.id}`,
                                      );
                                    } catch (caught) {
                                      toast.error(
                                        apiErrorMessage(
                                          caught,
                                          "Could not create replenishment follow-up",
                                        ),
                                      );
                                    } finally {
                                      setBusy("");
                                    }
                                  }}
                                >
                                  Create follow-up
                                </Button>
                              </div>
                            ) : (
                              <span className="text-xs text-text-muted">
                                {item.needs_reorder
                                  ? "Review replenishment"
                                  : "No action suggested"}
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {!plan?.items.length && (
                    <p className="p-8 text-center text-text-muted">
                      No active inventory items match this view.
                    </p>
                  )}
                </div>
                <div className="flex items-center justify-between text-sm text-text-muted">
                  <span>
                    {plan?.total || 0} items · Page {page}/
                    {Math.max(1, plan?.pages || 0)} · Updated{" "}
                    {date(plan?.evaluated_at || null)}
                  </span>
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      disabled={page <= 1}
                      onClick={() => setPage((p) => p - 1)}
                    >
                      Previous
                    </Button>
                    <Button
                      variant="outline"
                      disabled={page >= (plan?.pages || 0)}
                      onClick={() => setPage((p) => p + 1)}
                    >
                      Next
                    </Button>
                  </div>
                </div>
              </>
            )
          )}
        </div>
      )}
      <Modal
        isOpen={createOpen}
        onClose={() => {
          if (!busy) setCreateOpen(false);
        }}
        title="Start a physical stocktake"
        size="lg"
      >
        <CreateCount
          key={String(createOpen)}
          warehouses={warehouses}
          busy={!!busy}
          onCreate={async (body) => {
            setBusy("create");
            try {
              const result = await apiPost<Detail>(`${BASE}/counts`, body);
              setCreateOpen(false);
              await reload();
              await open(result.id);
            } catch (caught) {
              toast.error(
                apiErrorMessage(caught, "Could not create stocktake"),
              );
            } finally {
              setBusy("");
            }
          }}
        />
      </Modal>
      <Modal
        isOpen={detailOpen}
        onClose={() => {
          if (!busy) {
            if (pending) {
              toast.info(
                "Save your entered counts or use Reload & discard before closing.",
              );
              return;
            }
            setDetailOpen(false);
            detailSequence.current++;
          }
        }}
        title={detail?.title || "Physical count"}
        size="xl"
      >
        {detailLoading ? (
          <p role="status">Loading worksheet…</p>
        ) : (
          detail && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <StatusPill status={detail.status} />
                  <span className="text-sm text-text-muted">
                    {detail.warehouse_name}
                  </span>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={!!busy}
                  onClick={() => void open(detail.id)}
                >
                  {pending
                    ? "Reload & discard unsaved counts"
                    : "Reload worksheet"}
                </Button>
              </div>
              <p className="whitespace-pre-wrap text-sm text-text-muted">
                {detail.notes}
              </p>
              <div className="flex flex-wrap gap-4 rounded-lg bg-slate-50 p-3 text-xs">
                <span>
                  {detail.summary.counted}/{detail.summary.total} counted
                </span>
                <span>
                  {detail.blind
                    ? "Blind worksheet: expected quantities hidden"
                    : `${detail.summary.variance_items} item(s) with variance`}
                </span>
                {detail.summary.changed > 0 && (
                  <span className="font-semibold text-red-600">
                    {detail.summary.changed} item snapshot(s) changed
                  </span>
                )}
              </div>
              {detail.summary.changed > 0 && (
                <p className="flex gap-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
                  <AlertTriangle size={18} className="shrink-0" />
                  Stock changed since the snapshot. Refresh and recount affected
                  items while counting. Submitted sessions must be rejected and
                  reopened before recounting.
                </p>
              )}
              <div className="overflow-auto rounded-xl border border-border">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 text-xs text-text-muted">
                    <tr>
                      {[
                        "Item",
                        "Snapshot",
                        "Physical count",
                        "Variance",
                        "Count notes",
                      ].map((title) => (
                        <th key={title} className="p-3 font-medium">
                          {title}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {currentLines.map((line) => (
                      <tr key={line.id} className="border-t border-border">
                        <td className="min-w-40 p-3">
                          <strong>{line.sku}</strong>
                          <p className="mt-1 text-xs text-text-muted">
                            {line.name} · {line.unit || "units"}
                          </p>
                          {line.stock_changed && (
                            <p className="mt-1 text-xs font-semibold text-red-600">
                              Stock changed
                            </p>
                          )}
                          {line.stock_changed && detail.can_count && (
                            <button
                              className="mt-1 text-xs text-primary-600 underline disabled:opacity-50"
                              disabled={!!busy || pending > 0}
                              onClick={() => void act("rebase", [line.id])}
                            >
                              Refresh & recount
                            </button>
                          )}
                        </td>
                        <td className="p-3 text-text-muted">
                          {detail.blind
                            ? "Hidden"
                            : number(line.baseline_quantity)}
                        </td>
                        <td className="min-w-36 p-3">
                          {detail.can_count ? (
                            <input
                              aria-label={`Physical quantity for ${line.sku}`}
                              className={style}
                              type="number"
                              min="0"
                              max="99999999.9999"
                              step="0.0001"
                              disabled={!!busy}
                              value={
                                drafts[line.id]?.quantity ??
                                (line.counted_quantity === null
                                  ? ""
                                  : String(line.counted_quantity))
                              }
                              onChange={(e) =>
                                setDrafts((previous) => ({
                                  ...previous,
                                  [line.id]: {
                                    quantity: e.target.value,
                                    notes:
                                      previous[line.id]?.notes ?? line.notes,
                                  },
                                }))
                              }
                            />
                          ) : (
                            number(line.counted_quantity)
                          )}
                        </td>
                        <td
                          className={`p-3 ${Number(line.variance) !== 0 && !detail.blind ? "font-semibold text-amber-700" : "text-text-muted"}`}
                        >
                          {detail.blind
                            ? "After submission"
                            : number(line.variance)}
                        </td>
                        <td className="min-w-48 p-3">
                          {detail.can_count ? (
                            <input
                              aria-label={`Count notes for ${line.sku}`}
                              className={style}
                              maxLength={1000}
                              disabled={!!busy}
                              value={drafts[line.id]?.notes ?? line.notes}
                              onChange={(e) =>
                                setDrafts((previous) => ({
                                  ...previous,
                                  [line.id]: {
                                    quantity:
                                      previous[line.id]?.quantity ??
                                      (line.counted_quantity === null
                                        ? ""
                                        : String(line.counted_quantity)),
                                    notes: e.target.value,
                                  },
                                }))
                              }
                            />
                          ) : (
                            <span className="whitespace-pre-wrap text-xs">
                              {line.notes || "—"}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-text-muted">
                  Worksheet page {linePage}/
                  {Math.ceil(detail.lines.length / 50)} · {pending} unsaved
                  entries
                </p>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={linePage <= 1}
                    onClick={() => setLinePage((p) => p - 1)}
                  >
                    Previous
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={linePage * 50 >= detail.lines.length}
                    onClick={() => setLinePage((p) => p + 1)}
                  >
                    Next
                  </Button>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {detail.can_count && (
                  <>
                    <Button
                      disabled={!!busy || pending === 0}
                      onClick={() => void saveCounts()}
                    >
                      {busy === "save" ? "Saving…" : "Save entered counts"}
                    </Button>
                    <Button
                      variant="outline"
                      disabled={
                        !!busy ||
                        pending > 0 ||
                        detail.summary.counted !== detail.summary.total ||
                        detail.summary.changed > 0
                      }
                      onClick={() => void act("submit")}
                    >
                      Submit for independent review
                    </Button>
                  </>
                )}
                {detail.can_reopen && writable && (
                  <Button disabled={!!busy} onClick={() => void act("reopen")}>
                    Reopen for correction
                  </Button>
                )}
                <Button
                  variant="outline"
                  disabled={!!busy || pending > 0}
                  onClick={() =>
                    exportCsv(`stocktake-${detail.id}.csv`, [
                      [
                        "SKU",
                        "Item",
                        "Unit",
                        "Snapshot",
                        "Counted",
                        "Variance",
                        "Notes",
                        "Status",
                      ],
                      ...detail.lines.map((line) => [
                        line.sku,
                        line.name,
                        line.unit,
                        detail.blind ? "" : line.baseline_quantity,
                        line.counted_quantity,
                        detail.blind ? "" : line.variance,
                        line.notes,
                        detail.status,
                      ]),
                    ])
                  }
                >
                  <Download size={14} /> Export worksheet
                </Button>
                {writable &&
                  !detail.blind &&
                  Number(detail.summary.variance_items) > 0 &&
                  detail.status !== "cancelled" && (
                    <Button
                      variant="outline"
                      disabled={!!busy}
                      onClick={() => void act("follow-up")}
                    >
                      Investigate variances
                    </Button>
                  )}
              </div>
              {(detail.can_review || detail.can_cancel) && (
                <section className="space-y-3 rounded-xl border border-border bg-slate-50 p-4">
                  <Input
                    label="Review / cancellation reason (required)"
                    minLength={3}
                    maxLength={2000}
                    value={reason}
                    disabled={!!busy}
                    onChange={(e) => setReason(e.target.value)}
                  />
                  <div className="flex flex-wrap gap-2">
                    {detail.can_review && (
                      <>
                        <Button
                          disabled={
                            !!busy ||
                            pending > 0 ||
                            reason.trim().length < 3 ||
                            detail.summary.changed > 0
                          }
                          onClick={() => void act("apply")}
                        >
                          Approve & reconcile stock
                        </Button>
                        <Button
                          variant="outline"
                          disabled={
                            !!busy || pending > 0 || reason.trim().length < 3
                          }
                          onClick={() => void act("reject")}
                        >
                          Reject for correction
                        </Button>
                      </>
                    )}
                    {detail.can_cancel && (
                      <Button
                        variant="danger"
                        disabled={
                          !!busy || pending > 0 || reason.trim().length < 3
                        }
                        onClick={() => void act("cancel")}
                      >
                        Cancel without stock changes
                      </Button>
                    )}
                  </div>
                </section>
              )}
              {detail.status === "submitted" && !detail.can_review && (
                <p className="text-xs text-text-muted">
                  An authorized reviewer who did not enter or submit these
                  counts must review this session.
                </p>
              )}
              {detail.review_notes && (
                <p className="rounded-lg bg-slate-50 p-3 text-sm">
                  Review notes: {detail.review_notes}
                </p>
              )}
              {detail.adjustment_id && (
                <Link
                  href="/workspace/inventory"
                  className="inline-flex text-xs text-primary-600 underline"
                >
                  Applied adjustment {detail.adjustment_id} · View stock
                  movements
                </Link>
              )}
              <WorkflowTimeline
                entries={events}
                hasMore={eventPage < eventPages}
                loading={eventsLoading}
                onMore={() => void moreEvents()}
              />
            </div>
          )
        )}
      </Modal>
      <Modal
        isOpen={poOpen}
        onClose={() => setPoOpen(false)}
        title="Generate Consolidated Replenishment Purchase Order"
        size="lg"
      >
        <form
          className="space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            const entries = Object.entries(selectedReplenish);
            if (!entries.length) return;
            setBusy("replenish-po");
            try {
              const created = await apiPost<{ id: string; po_number: string }>(
                "/private/procurement/purchase-orders/from-replenishment",
                {
                  supplier_name: poSupplierName.trim() || "Replenishment Supplier",
                  currency: poCurrency.trim() || "INR",
                  delivery_date: poDeliveryDate || undefined,
                  notes: poNotes.trim() || undefined,
                  items: entries.map(([, v]) => ({
                    sku: v.sku,
                    component_name: v.component_name,
                    quantity: Math.max(1, Math.round(Number(v.quantity) || 1)),
                    unit_price: Math.max(0, Number(v.unit_price) || 0),
                  })),
                },
              );
              toast.success(`Purchase Order ${created.po_number} created`);
              setPoOpen(false);
              setSelectedReplenish({});
              router.push("/workspace/orders");
            } catch (caught) {
              toast.error(
                apiErrorMessage(caught, "Could not create replenishment purchase order"),
              );
            } finally {
              setBusy("");
            }
          }}
        >
          <div className="grid gap-3 sm:grid-cols-3">
            <Input
              label="Supplier name"
              required
              value={poSupplierName}
              onChange={(e) => setPoSupplierName(e.target.value)}
              placeholder="Primary vendor name"
            />
            <Input
              label="Currency"
              maxLength={10}
              value={poCurrency}
              onChange={(e) => setPoCurrency(e.target.value.toUpperCase())}
            />
            <Input
              label="Expected delivery"
              type="date"
              value={poDeliveryDate}
              onChange={(e) => setPoDeliveryDate(e.target.value)}
            />
          </div>
          <div className="max-h-60 space-y-2 overflow-y-auto">
            {Object.entries(selectedReplenish).map(([id, row]) => (
              <div key={id} className="grid gap-2 rounded-lg border border-border p-3 sm:grid-cols-12">
                <div className="sm:col-span-6">
                  <p className="text-xs font-semibold text-text">{row.sku}</p>
                  <p className="text-xs text-text-muted">{row.component_name}</p>
                </div>
                <div className="sm:col-span-3">
                  <Input
                    label="Qty"
                    type="number"
                    min={1}
                    required
                    value={row.quantity}
                    onChange={(e) =>
                      setSelectedReplenish((prev) => ({
                        ...prev,
                        [id]: { ...prev[id], quantity: e.target.value },
                      }))
                    }
                  />
                </div>
                <div className="sm:col-span-3">
                  <Input
                    label="Unit price"
                    type="number"
                    min={0}
                    step="0.01"
                    value={row.unit_price}
                    onChange={(e) =>
                      setSelectedReplenish((prev) => ({
                        ...prev,
                        [id]: { ...prev[id], unit_price: e.target.value },
                      }))
                    }
                  />
                </div>
              </div>
            ))}
          </div>
          <Input
            label="PO Notes (optional)"
            value={poNotes}
            onChange={(e) => setPoNotes(e.target.value)}
            placeholder="Consolidated reorder from Stock Control planner"
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setPoOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy === "replenish-po"}>
              {busy === "replenish-po" ? "Creating PO…" : "Create Replenishment PO"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
