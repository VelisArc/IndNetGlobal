"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  CheckSquare,
  Download,
  Plus,
  RefreshCw,
  Send,
} from "lucide-react";
import { Toaster, toast } from "sonner";
import { apiErrorMessage, apiGet, apiPatch, apiPost } from "@/lib/api";
import { downloadServerCsv } from "@/lib/download-csv";
import { useAuthStore } from "@/stores/auth-store";
import { OperationsSchedulesPanel } from "@/components/operations-schedules-panel";
import { exportCsv } from "@/lib/export-csv";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type Status = "todo" | "in_progress" | "blocked" | "done" | "cancelled";
type Priority = "low" | "normal" | "high" | "critical";
type Checklist = { id: string; text: string; done: boolean };
type Member = {
  id: string;
  first_name: string;
  last_name: string;
  role: string;
};
type Task = {
  id: string;
  title: string;
  description: string;
  status: Status;
  priority: Priority;
  creator_id: string;
  assignee_id: string | null;
  due_at: string | null;
  completed_at: string | null;
  blocked_by_id: string | null;
  checklist: Checklist[];
  version: number;
  created_at: string;
  resource_type: string | null;
  resource_id: string | null;
  source_key: string | null;
  linked_href?: string | null;
  can_edit?: boolean;
  dependency?: { id: string; title: string; status: Status } | null;
};
type Event = {
  id: string;
  actor_name: string;
  kind: string;
  message: string;
  created_at: string;
  changes: Record<string, { before: unknown; after: unknown }> | null;
};
type TaskResult = { items: Task[]; total: number; pages: number };
type Summary = {
  statuses: Partial<Record<Status, number>>;
  overdue: number;
  mine: number;
  due_soon: number;
  critical: number;
};
type Signal = {
  resource_type: string;
  resource_id: string;
  title: string;
  description: string;
  priority: Priority;
  href: string;
  task_id?: string;
  task_status?: Status;
};
type Signals = {
  items: Signal[];
  totals: Record<string, number>;
  evaluated_at: string;
  limit_per_category: number;
};
type Scorecard = {
  supplier_id: string;
  supplier_name: string;
  currency: string;
  orders: number;
  received: number;
  cancelled: number;
  committed_amount: string;
  delivery_samples: number;
  on_time_percent: number | null;
  receipt_samples: number;
  rejected_deliveries: number;
  return_count?: number;
  pending_return_claims?: number;
  overdue: number;
};
const STATUSES: Status[] = [
  "todo",
  "in_progress",
  "blocked",
  "done",
  "cancelled",
];
const PRIORITIES: Priority[] = ["low", "normal", "high", "critical"];
const MANAGERS = [
  "owner",
  "super_admin",
  "workspace_owner",
  "org_admin",
  "procurement_manager",
];
const label = (s: string) =>
  s.replaceAll("_", " ").replace(/\b\w/g, (c) => c.toUpperCase());
const inputClass =
  "w-full rounded-lg border border-border bg-white px-3 py-2.5 text-sm text-text focus:outline-primary-500";
const date = (s: string | null) =>
  s ? new Date(s).toLocaleString() : "No deadline";
const terminal = (s: Status) => s === "done" || s === "cancelled";
const resourceHref: Record<string, string> = {
  inventory: "/workspace/inventory",
  shipment: "/workspace/shipments",
  purchase_order: "/workspace/orders",
  inbound_plan: "/workspace/inbound",
  inbound_return: "/workspace/inbound?tab=returns",
  invoice: "/workspace/payments",
  stocktake: "/workspace/stock-control",
};
function localDate(value: string | null) {
  if (!value) return "";
  const d = new Date(value);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
}
function Pill({ value }: { value: string }) {
  return (
    <span
      className={`inline-flex rounded-full px-2 py-1 text-xs font-medium ${value === "critical" || value === "blocked" ? "bg-red-50 text-red-700" : value === "done" ? "bg-green-50 text-green-700" : "bg-slate-100 text-slate-700"}`}
    >
      {label(value)}
    </span>
  );
}

function TaskEditor({
  task,
  members,
  saving,
  onSave,
}: {
  task: Task | null;
  members: Member[];
  saving: boolean;
  onSave: (body: Record<string, unknown>) => void;
}) {
  const [title, setTitle] = useState(task?.title || "");
  const [description, setDescription] = useState(task?.description || "");
  const [priority, setPriority] = useState<Priority>(
    task?.priority || "normal",
  );
  const [status, setStatus] = useState<Status>(task?.status || "todo");
  const [assignee, setAssignee] = useState(task?.assignee_id || "");
  const [due, setDue] = useState(localDate(task?.due_at || null));
  const [checklist, setChecklist] = useState<Checklist[]>(
    task?.checklist || [],
  );
  const [newItem, setNewItem] = useState("");
  const [dependency, setDependency] = useState(task?.blocked_by_id || "");
  const [dependencySearch, setDependencySearch] = useState("");
  const [choices, setChoices] = useState<Task[]>([]);
  const [dependencyError, setDependencyError] = useState("");
  const locked = !!task && terminal(task.status) && status !== "todo";
  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      apiGet<TaskResult>("/private/operations/tasks", {
        q: dependencySearch || undefined,
        limit: 30,
      })
        .then((result) => {
          if (active) {
            setChoices(result.items);
            setDependencyError("");
          }
        })
        .catch((error) => {
          if (active)
            setDependencyError(
              apiErrorMessage(error, "Could not search dependencies"),
            );
        });
    }, 250);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [dependencySearch]);
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        onSave({
          title: title.trim(),
          description,
          priority,
          assignee_id: assignee || null,
          due_at: due ? new Date(due).toISOString() : null,
          blocked_by_id: dependency || null,
          checklist,
          ...(task ? { status, version: task.version } : {}),
        });
      }}
    >
      {task && terminal(task.status) && (
        <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
          To edit this task, choose To Do to reopen it. Its original activity
          history stays intact.
        </p>
      )}
      <Input
        label="Task title"
        required
        maxLength={200}
        value={title}
        disabled={locked || saving}
        onChange={(e) => setTitle(e.target.value)}
      />
      <label className="block text-sm font-medium">
        Description
        <textarea
          className={`${inputClass} mt-1 min-h-24`}
          maxLength={10000}
          disabled={locked || saving}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        {task && (
          <label className="text-sm font-medium">
            Status
            <select
              className={`${inputClass} mt-1`}
              disabled={saving}
              value={status}
              onChange={(e) => setStatus(e.target.value as Status)}
            >
              {(terminal(task.status) ? [task.status, "todo"] : STATUSES).map(
                (s) => (
                  <option key={s} value={s}>
                    {label(s)}
                  </option>
                ),
              )}
            </select>
          </label>
        )}
        <label className="text-sm font-medium">
          Priority
          <select
            className={`${inputClass} mt-1`}
            disabled={locked || saving}
            value={priority}
            onChange={(e) => setPriority(e.target.value as Priority)}
          >
            {PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {label(p)}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm font-medium">
          Assignee
          <select
            className={`${inputClass} mt-1`}
            disabled={locked || saving}
            value={assignee}
            onChange={(e) => setAssignee(e.target.value)}
          >
            <option value="">Unassigned</option>
            {assignee && !members.some((m) => m.id === assignee) && (
              <option value={assignee}>Inactive member — reassign task</option>
            )}
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.first_name} {m.last_name}
              </option>
            ))}
          </select>
        </label>
        <Input
          label="Deadline (your local time)"
          type="datetime-local"
          value={due}
          disabled={locked || saving}
          onChange={(e) => setDue(e.target.value)}
        />
      </div>
      <fieldset disabled={locked || saving} className="space-y-2">
        <legend className="text-sm font-medium">Dependency</legend>
        <input
          aria-label="Search dependencies"
          className={inputClass}
          placeholder="Search tasks by title"
          value={dependencySearch}
          onChange={(e) => setDependencySearch(e.target.value)}
        />
        <select
          aria-label="Dependency task"
          className={inputClass}
          value={dependency}
          onChange={(e) => setDependency(e.target.value)}
        >
          <option value="">No dependency</option>
          {dependency && !choices.some((t) => t.id === dependency) && (
            <option value={dependency}>
              {task?.dependency?.title || "Selected dependency"}
            </option>
          )}
          {choices
            .filter((t) => t.id !== task?.id)
            .map((t) => (
              <option key={t.id} value={t.id}>
                {t.title} ({label(t.status)})
              </option>
            ))}
        </select>
        <p className="text-xs text-text-muted">
          A task can be completed only after its dependency and every checklist
          item are complete.
        </p>
        {dependencyError && (
          <p role="alert" className="text-xs text-red-600">
            {dependencyError}
          </p>
        )}
      </fieldset>
      <fieldset disabled={locked || saving} className="space-y-2">
        <legend className="text-sm font-medium">
          Checklist ({checklist.filter((i) => i.done).length}/{checklist.length}
          )
        </legend>
        {checklist.map((item) => (
          <div
            key={item.id}
            className="flex items-center gap-2 rounded-lg border border-border p-2"
          >
            <input
              type="checkbox"
              aria-label={`Complete ${item.text}`}
              checked={item.done}
              onChange={(e) =>
                setChecklist(
                  checklist.map((i) =>
                    i.id === item.id ? { ...i, done: e.target.checked } : i,
                  ),
                )
              }
            />
            <span
              className={`flex-1 text-sm ${item.done ? "line-through text-text-muted" : ""}`}
            >
              {item.text}
            </span>
            <button
              type="button"
              className="text-xs text-red-600"
              onClick={() =>
                setChecklist(checklist.filter((i) => i.id !== item.id))
              }
            >
              Remove
            </button>
          </div>
        ))}
        <div className="flex gap-2">
          <input
            className={inputClass}
            aria-label="New checklist item"
            maxLength={300}
            value={newItem}
            onChange={(e) => setNewItem(e.target.value)}
            placeholder="Add a concrete action"
          />
          <Button
            type="button"
            variant="outline"
            disabled={!newItem.trim() || checklist.length >= 30}
            onClick={() => {
              setChecklist([
                ...checklist,
                { id: crypto.randomUUID(), text: newItem.trim(), done: false },
              ]);
              setNewItem("");
            }}
          >
            Add
          </Button>
        </div>
      </fieldset>
      <Button type="submit" disabled={saving || locked || !title.trim()}>
        {saving ? "Saving…" : task ? "Save changes" : "Create task"}
      </Button>
    </form>
  );
}

export default function OperationsPage() {
  const user = useAuthStore((s) => s.user);
  const manager = MANAGERS.includes(user?.role || "");
  const writable = !!user && !["viewer", "finance_viewer"].includes(user.role);
  const [tab, setTab] = useState<"tasks" | "signals" | "suppliers">("tasks");
  const [tasks, setTasks] = useState<TaskResult>({
    items: [],
    total: 0,
    pages: 0,
  });
  const [summary, setSummary] = useState<Summary | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [filters, setFilters] = useState({
    status: "",
    priority: "",
    mine: false,
    overdue: false,
    page: 1,
    q: "",
  });
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [detail, setDetail] = useState<Task | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailOpen, setDetailOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [schedulesOpen, setSchedulesOpen] = useState(false);
  const [events, setEvents] = useState<Event[]>([]);
  const [eventPage, setEventPage] = useState(1);
  const [eventPages, setEventPages] = useState(1);
  const [eventLoading, setEventLoading] = useState(false);
  const [comment, setComment] = useState("");
  const [saving, setSaving] = useState(false);
  const [sending, setSending] = useState(false);
  const [signals, setSignals] = useState<Signals | null>(null);
  const [scorecards, setScorecards] = useState<Scorecard[]>([]);
  const [since, setSince] = useState(() =>
    new Date(Date.now() - 180 * 86400000).toISOString().slice(0, 10),
  );
  const [triaging, setTriaging] = useState("");
  const loadSequence = useRef(0);
  const detailSequence = useRef(0);
  useEffect(() => {
    const timer = setTimeout(
      () => setFilters((f) => ({ ...f, q: search, page: 1 })),
      300,
    );
    return () => clearTimeout(timer);
  }, [search]);
  useEffect(() => {
    let active = true;
    apiGet<Member[]>("/private/operations/members")
      .then((data) => {
        if (active) setMembers(data);
      })
      .catch((e) =>
        toast.error(apiErrorMessage(e, "Could not load workspace members")),
      );
    return () => {
      active = false;
    };
  }, []);
  const reload = useCallback(async () => {
    const sequence = ++loadSequence.current;
    setLoading(true);
    setError("");
    try {
      const totals = await apiGet<Summary>("/private/operations/summary");
      if (sequence !== loadSequence.current) return;
      setSummary(totals);
      if (tab === "tasks") {
        const result = await apiGet<TaskResult>("/private/operations/tasks", {
          ...filters,
          mine: String(filters.mine),
          overdue: String(filters.overdue),
          status: filters.status || undefined,
          priority: filters.priority || undefined,
          limit: 25,
        });
        if (sequence === loadSequence.current) setTasks(result);
      } else if (tab === "signals") {
        const result = await apiGet<Signals>("/private/operations/signals");
        if (sequence === loadSequence.current) setSignals(result);
      } else {
        const result = await apiGet<{ items: Scorecard[] }>(
          "/private/operations/supplier-scorecards",
          { since },
        );
        if (sequence === loadSequence.current) setScorecards(result.items);
      }
    } catch (caught) {
      if (sequence === loadSequence.current)
        setError(apiErrorMessage(caught, "Could not load operations"));
    } finally {
      if (sequence === loadSequence.current) setLoading(false);
    }
  }, [filters, tab, since]);
  useEffect(() => {
    void reload();
    return () => {
      loadSequence.current++;
    };
  }, [reload]);
  const openTask = useCallback(async (id: string) => {
    const sequence = ++detailSequence.current;
    setDetailOpen(true);
    setDetailLoading(true);
    setDetail(null);
    setEvents([]);
    setComment("");
    try {
      const [task, history] = await Promise.all([
        apiGet<Task>(`/private/operations/tasks/${id}`),
        apiGet<{ items: Event[]; pages: number }>(
          `/private/operations/tasks/${id}/events`,
        ),
      ]);
      if (sequence !== detailSequence.current) return;
      setDetail(task);
      setEvents(history.items);
      setEventPage(1);
      setEventPages(history.pages);
    } catch (caught) {
      if (sequence === detailSequence.current) {
        toast.error(apiErrorMessage(caught, "Could not open task"));
        setDetailOpen(false);
      }
    } finally {
      if (sequence === detailSequence.current) setDetailLoading(false);
    }
  }, []);
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const id = params.get("task");
    setFilters((f) => ({
      ...f,
      mine: params.get("mine") === "true",
      overdue: params.get("overdue") === "true",
      priority: PRIORITIES.includes(params.get("priority") as Priority)
        ? params.get("priority")!
        : "",
    }));
    if (id && /^[\da-f-]{36}$/i.test(id)) void openTask(id);
  }, [openTask]);
  const save = async (body: Record<string, unknown>) => {
    setSaving(true);
    try {
      const result =
        detail && !createOpen
          ? await apiPatch<Task>(`/private/operations/tasks/${detail.id}`, body)
          : await apiPost<Task>("/private/operations/tasks", body);
      toast.success(createOpen ? "Task created" : "Task updated");
      setCreateOpen(false);
      await openTask(result.id);
      await reload();
    } catch (caught) {
      toast.error(
        apiErrorMessage(
          caught,
          "Could not save task. If it changed, reopen it and retry.",
        ),
      );
    } finally {
      setSaving(false);
    }
  };
  const addComment = async () => {
    if (!detail || !comment.trim()) return;
    const id = detail.id;
    const sequence = detailSequence.current;
    setSending(true);
    try {
      await apiPost(`/private/operations/tasks/${id}/comments`, {
        message: comment.trim(),
      });
      const history = await apiGet<{ items: Event[]; pages: number }>(
        `/private/operations/tasks/${id}/events`,
      );
      if (sequence === detailSequence.current) {
        setComment("");
        setEvents(history.items);
        setEventPage(1);
        setEventPages(history.pages);
      }
    } catch (caught) {
      toast.error(apiErrorMessage(caught, "Could not post comment"));
    } finally {
      setSending(false);
    }
  };
  const moreEvents = async () => {
    if (!detail) return;
    const selectedId = detail.id;
    const sequence = detailSequence.current;
    setEventLoading(true);
    try {
      const result = await apiGet<{ items: Event[]; pages: number }>(
        `/private/operations/tasks/${selectedId}/events`,
        { page: eventPage + 1 },
      );
      if (sequence === detailSequence.current) {
        setEvents((items) => [...items, ...result.items]);
        setEventPage((p) => p + 1);
        setEventPages(result.pages);
      }
    } catch (caught) {
      toast.error(apiErrorMessage(caught, "Could not load activity"));
    } finally {
      setEventLoading(false);
    }
  };
  const memberName = (id: string | null) => {
    const m = members.find((m) => m.id === id);
    return m
      ? `${m.first_name} ${m.last_name}`
      : id
        ? "Inactive member"
        : "Unassigned";
  };
  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <Toaster position="top-right" />
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-primary-600">
            Workspace operations
          </p>
          <h1 className="mt-1 text-2xl font-bold text-text">
            Operations Center
          </h1>
          <p className="mt-2 text-sm text-text-muted">
            Turn procurement, inventory and delivery follow-ups into accountable
            work.
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            disabled={loading}
            onClick={() => void reload()}
          >
            <RefreshCw size={16} className={loading ? "animate-spin" : ""} />{" "}
            Refresh
          </Button>
          {manager && <Button variant="outline" onClick={() => setSchedulesOpen(v => !v)}>Recurring schedules</Button>}
          {writable && (
            <Button onClick={() => setCreateOpen(true)}>
              <Plus size={16} /> New task
            </Button>
          )}
        </div>
      </div>
      {manager && schedulesOpen && <OperationsSchedulesPanel members={members} onClose={() => setSchedulesOpen(false)} />}
      {summary && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          {[
            [
              "Open tasks",
              Object.entries(summary.statuses)
                .filter(([s]) => !["done", "cancelled"].includes(s))
                .reduce((sum, [, n]) => sum + (n || 0), 0),
            ],
            ["Overdue", summary.overdue],
            ["Assigned to me", summary.mine],
            ["Due in 7 days", summary.due_soon],
            ["Critical", summary.critical],
          ].map(([name, count]) => (
            <div
              key={name}
              className="rounded-xl border border-border bg-white p-4"
            >
              <p className="text-xs text-text-muted">{name}</p>
              <p className="mt-2 text-2xl font-semibold text-text">{count}</p>
            </div>
          ))}
        </div>
      )}
      <nav
        aria-label="Operations views"
        className="flex gap-2 border-b border-border pb-3"
      >
        {(["tasks", ...(manager ? ["signals", "suppliers"] : [])] as const).map(
          (t) => (
            <button
              key={t}
              className={`rounded-lg px-4 py-2 text-sm font-medium ${tab === t ? "bg-primary-600 text-white" : "bg-white text-text-muted"}`}
              onClick={() => setTab(t as typeof tab)}
            >
              {t === "signals"
                ? "Live exceptions"
                : t === "suppliers"
                  ? "Supplier performance"
                  : "Task board"}
            </button>
          ),
        )}
      </nav>
      {error && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700"
        >
          {error}{" "}
          <button className="underline" onClick={() => void reload()}>
            Retry
          </button>
        </div>
      )}
      {tab === "tasks" && (
        <>
          <div className="flex flex-wrap items-center gap-3">
            <input
              aria-label="Search tasks"
              className={`${inputClass} max-w-xs`}
              placeholder="Search tasks…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <select
              aria-label="Filter by status"
              className={`${inputClass} w-auto`}
              value={filters.status}
              onChange={(e) =>
                setFilters({ ...filters, status: e.target.value, page: 1 })
              }
            >
              <option value="">All statuses</option>
              {STATUSES.map((s) => (
                <option key={s} value={s}>
                  {label(s)}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter by priority"
              className={`${inputClass} w-auto`}
              value={filters.priority}
              onChange={(e) =>
                setFilters({ ...filters, priority: e.target.value, page: 1 })
              }
            >
              <option value="">All priorities</option>
              {PRIORITIES.map((s) => (
                <option key={s} value={s}>
                  {label(s)}
                </option>
              ))}
            </select>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={filters.mine}
                onChange={(e) =>
                  setFilters({ ...filters, mine: e.target.checked, page: 1 })
                }
              />{" "}
              My tasks
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={filters.overdue}
                onChange={(e) =>
                  setFilters({ ...filters, overdue: e.target.checked, page: 1 })
                }
              />{" "}
              Overdue
            </label>
          </div>
          {loading ? (
            <p role="status" className="py-12 text-center text-text-muted">
              Loading tasks…
            </p>
          ) : (
            !error && (
              <>
                <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                  {tasks.items.map((task) => (
                    <button
                      key={task.id}
                      onClick={() => void openTask(task.id)}
                      className="rounded-xl border border-border bg-white p-5 text-left transition hover:border-primary-400 hover:shadow-sm"
                    >
                      <div className="flex gap-2">
                        <Pill value={task.status} />
                        <Pill value={task.priority} />
                      </div>
                      <h2 className="mt-3 font-semibold text-text">
                        {task.title}
                      </h2>
                      <p className="mt-2 line-clamp-2 text-sm text-text-muted">
                        {task.description || "No description"}
                      </p>
                      <div className="mt-4 space-y-1 text-xs text-text-muted">
                        <p>{memberName(task.assignee_id)}</p>
                        <p
                          className={
                            task.due_at &&
                            new Date(task.due_at).getTime() < Date.now() &&
                            !terminal(task.status)
                              ? "text-red-600"
                              : ""
                          }
                        >
                          {date(task.due_at)}
                        </p>
                        {task.checklist.length > 0 && (
                          <p>
                            {task.checklist.filter((i) => i.done).length}/
                            {task.checklist.length} checklist items complete
                          </p>
                        )}
                        {task.blocked_by_id && <p>Has a prerequisite task</p>}
                      </div>
                    </button>
                  ))}
                </div>
                {!tasks.items.length && (
                  <div className="rounded-xl border border-dashed border-border p-12 text-center">
                    <CheckSquare
                      className="mx-auto text-text-muted"
                      size={28}
                    />
                    <p className="mt-3 font-medium">No tasks match this view</p>
                    <p className="mt-1 text-sm text-text-muted">
                      Create a task or adjust the filters to see your team’s
                      work.
                    </p>
                  </div>
                )}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-sm text-text-muted">
                    {tasks.total} tasks · page {filters.page} of{" "}
                    {Math.max(1, tasks.pages)}
                  </p>
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      disabled={!tasks.items.length}
                      onClick={() =>
                        exportCsv("operations-tasks-page.csv", [
                          [
                            "Title",
                            "Status",
                            "Priority",
                            "Assignee",
                            "Deadline",
                            "Completed at",
                          ],
                          ...tasks.items.map((t) => [
                            t.title,
                            t.status,
                            t.priority,
                            memberName(t.assignee_id),
                            t.due_at,
                            t.completed_at,
                          ]),
                        ])
                      }
                    >
                      <Download size={14} /> Export this page
                    </Button>
                    <Button
                      variant="outline"
                      onClick={async () => {
                        try {
                          const res = await downloadServerCsv(
                            "/private/operations/tasks/export",
                            "operations-tasks.csv",
                            {
                              status: filters.status || undefined,
                              priority: filters.priority || undefined,
                              overdue: String(filters.overdue),
                              mine: String(filters.mine),
                              q: filters.q || undefined,
                            },
                          );
                          toast.success(`Exported ${res.count} task(s)`);
                        } catch (err) {
                          toast.error(apiErrorMessage(err, "Export failed"));
                        }
                      }}
                    >
                      <Download size={14} /> Export all CSV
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
                      disabled={filters.page >= tasks.pages}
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
      {tab === "signals" && !error && (
        <div className="space-y-3">
          <p className="text-sm text-text-muted">
            Live exceptions are calculated from your workspace records. Creating
            a follow-up does not change stock or order status.
          </p>
          {signals && (
            <p className="text-xs text-text-muted">
              {Object.entries(signals.totals)
                .map(([key, count]) => `${label(key)}: ${count}`)
                .join(" · ")}{" "}
              · Showing up to {signals.limit_per_category} per category ·
              Updated {date(signals.evaluated_at)}
            </p>
          )}
          {loading ? (
            <p role="status">Loading exceptions…</p>
          ) : signals?.items.length ? (
            signals.items.map((signal) => (
              <div
                key={`${signal.resource_type}:${signal.resource_id}`}
                className="flex flex-wrap items-start justify-between gap-4 rounded-xl border border-border bg-white p-5"
              >
                <div className="max-w-2xl">
                  <div className="flex items-center gap-2">
                    <AlertTriangle size={16} className="text-amber-600" />
                    <Pill value={signal.priority} />
                    <span className="text-xs text-text-muted">
                      {label(signal.resource_type)}
                    </span>
                  </div>
                  <h2 className="mt-3 font-semibold">{signal.title}</h2>
                  <p className="mt-2 text-sm text-text-muted">
                    {signal.description}
                  </p>
                  {signal.task_status && (
                    <p className="mt-2 text-xs text-text-muted">
                      Follow-up: {label(signal.task_status)}. Reopen it if this
                      exception still needs work.
                    </p>
                  )}
                </div>
                <div className="flex gap-2">
                  <Link
                    href={signal.href}
                    className="rounded-lg border border-border px-3 py-2 text-sm"
                  >
                    Open record <ArrowRight size={14} className="inline" />
                  </Link>
                  <Button
                    disabled={!!triaging}
                    onClick={async () => {
                      if (signal.task_id) {
                        await openTask(signal.task_id);
                        return;
                      }
                      setTriaging(signal.resource_id);
                      try {
                        const task = await apiPost<Task>(
                          "/private/operations/signals/task",
                          {
                            resource_type: signal.resource_type,
                            resource_id: signal.resource_id,
                          },
                        );
                        await reload();
                        await openTask(task.id);
                      } catch (caught) {
                        toast.error(
                          apiErrorMessage(caught, "Could not create follow-up"),
                        );
                      } finally {
                        setTriaging("");
                      }
                    }}
                  >
                    {signal.task_id
                      ? "Open follow-up"
                      : triaging === signal.resource_id
                        ? "Creating…"
                        : "Create follow-up"}
                  </Button>
                </div>
              </div>
            ))
          ) : (
            <p className="rounded-xl border border-border bg-white p-8 text-center text-text-muted">
              No low-stock or overdue-delivery exceptions right now.
            </p>
          )}
        </div>
      )}
      {tab === "suppliers" && !error && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-end gap-3">
            <div className="max-w-xs">
              <Input
                label="Purchase orders created since"
                type="date"
                required
                max={new Date().toISOString().slice(0, 10)}
                value={since}
                onChange={(e) => {
                  if (e.target.value) setSince(e.target.value);
                }}
              />
            </div>
            <Button
              variant="outline"
              disabled={!scorecards.length || loading}
              onClick={() =>
                exportCsv("supplier-performance.csv", [
                  [
                    "Supplier",
                    "Currency",
                    "Orders",
                    "Received",
                    "Cancelled or rejected",
                    "Committed amount",
                    "Overdue",
                    "Delivery samples",
                    "On-time %",
                    "Linked receipt count",
                    "Deliveries with rejections",
                    "Supplier returns (RMAs)",
                    "Pending return claims",
                  ],
                  ...scorecards.map((s) => [
                    s.supplier_name || s.supplier_id,
                    s.currency,
                    s.orders,
                    s.received,
                    s.cancelled,
                    s.committed_amount,
                    s.overdue,
                    s.delivery_samples,
                    s.on_time_percent,
                    s.receipt_samples,
                    s.rejected_deliveries,
                    s.return_count ?? 0,
                    s.pending_return_claims ?? 0,
                  ]),
                ])
              }
            >
              <Download size={14} /> Export scorecards
            </Button>
          </div>
          <p className="text-sm text-text-muted">
            Based on recorded purchase orders. On-time delivery uses actual
            versus expected delivery dates; no percentage is shown without
            recorded delivery samples. Spend stays separated by currency.
            Quality counts use PO-linked inbound receipts; unlinked supplier
            names are not matched or guessed.
          </p>
          {loading ? (
            <p role="status">Loading supplier performance…</p>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-border bg-white">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs text-text-muted">
                  <tr>
                    {[
                      "Supplier",
                      "Orders",
                      "Received",
                      "Cancelled / rejected",
                      "Committed value",
                      "Overdue",
                      "On-time delivery",
                      "Receipt quality",
                      "Returns (RMAs)",
                    ].map((h) => (
                      <th key={h} className="p-4 font-medium">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {scorecards.map((s) => (
                    <tr
                      key={`${s.supplier_id}:${s.currency}`}
                      className="border-t border-border"
                    >
                      <td className="p-4 font-medium">
                        {s.supplier_name || s.supplier_id}
                      </td>
                      <td className="p-4">{s.orders}</td>
                      <td className="p-4">{s.received}</td>
                      <td className="p-4">{s.cancelled}</td>
                      <td className="p-4">
                        {Number(s.committed_amount).toLocaleString(undefined, {
                          maximumFractionDigits: 2,
                        })}{" "}
                        {s.currency}
                      </td>
                      <td className="p-4">{s.overdue}</td>
                      <td className="p-4">
                        {s.on_time_percent === null
                          ? "No delivery samples"
                          : `${s.on_time_percent}% (${s.delivery_samples} samples)`}
                      </td>
                      <td className="p-4">
                        {s.receipt_samples
                          ? `${s.rejected_deliveries}/${s.receipt_samples} deliveries had rejections`
                          : "No linked receipts"}
                      </td>
                      <td className="p-4">
                        {s.return_count
                          ? `${s.return_count} return(s)${s.pending_return_claims ? ` · ${s.pending_return_claims} pending claim` : ""}`
                          : "None"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!scorecards.length && (
                <p className="p-8 text-center text-text-muted">
                  No supplier-linked purchase orders in this period.
                </p>
              )}
            </div>
          )}
        </div>
      )}
      <Modal
        isOpen={createOpen}
        onClose={() => {
          if (!saving) setCreateOpen(false);
        }}
        title="Create operations task"
        size="lg"
      >
        <TaskEditor
          key={String(createOpen)}
          task={null}
          members={members}
          saving={saving}
          onSave={(body) => void save(body)}
        />
      </Modal>
      <Modal
        isOpen={detailOpen}
        onClose={() => {
          if (!saving && !sending) {
            setDetailOpen(false);
            detailSequence.current++;
          }
        }}
        title={detail?.title || "Task details"}
        size="xl"
      >
        {detailLoading ? (
          <p role="status" className="p-6">
            Loading task…
          </p>
        ) : (
          detail && (
            <div className="grid gap-6 lg:grid-cols-2">
              <div>
                {detail.resource_type && (
                  <Link
                    className="mb-4 inline-flex text-sm text-primary-600 underline"
                    href={
                      detail.linked_href || (detail.resource_type === "compliance_checklist"
                        ? `/workspace/documents?checklist=${detail.resource_id}`
                        : detail.resource_type === "stocktake"
                        ? `/workspace/stock-control?count=${detail.resource_id}`
                        : detail.resource_type === "inbound_plan"
                          ? `/workspace/inbound?plan=${detail.resource_id}`
                          : detail.resource_type === "inbound_return"
                            ? `/workspace/inbound?tab=returns&return=${detail.resource_id}`
                            : resourceHref[detail.resource_type] || "/workspace")
                    }
                  >
                    Open linked {label(detail.resource_type)}
                  </Link>
                )}
                {detail.can_edit ? (
                  <TaskEditor
                    key={`${detail.id}:${detail.version}`}
                    task={detail}
                    members={members}
                    saving={saving}
                    onSave={(body) => void save(body)}
                  />
                ) : (
                  <div className="space-y-3">
                    <div className="flex gap-2">
                      <Pill value={detail.status} />
                      <Pill value={detail.priority} />
                    </div>
                    <p className="whitespace-pre-wrap text-sm">
                      {detail.description}
                    </p>
                    <p className="text-sm">
                      Assigned: {memberName(detail.assignee_id)}
                    </p>
                    <p className="text-sm">Deadline: {date(detail.due_at)}</p>
                    {detail.dependency && (
                      <button
                        className="text-sm text-primary-600 underline"
                        onClick={() => void openTask(detail.dependency!.id)}
                      >
                        Prerequisite: {detail.dependency.title} (
                        {label(detail.dependency.status)})
                      </button>
                    )}
                    <ul className="space-y-2">
                      {detail.checklist.map((i) => (
                        <li key={i.id} className="text-sm">
                          {i.done ? "✓" : "○"} {i.text}
                        </li>
                      ))}
                    </ul>
                    <p className="text-xs text-text-muted">
                      Only the creator, assignee or an operations manager can
                      edit this task.
                    </p>
                  </div>
                )}
              </div>
              <section className="space-y-4">
                <h2 className="font-semibold">Activity & discussion</h2>
                {writable && (
                  <div className="space-y-2">
                    <textarea
                      aria-label="Task comment"
                      className={inputClass}
                      maxLength={4000}
                      placeholder="Add context or a progress update…"
                      value={comment}
                      disabled={sending}
                      onChange={(e) => setComment(e.target.value)}
                    />
                    <Button
                      variant="outline"
                      disabled={!comment.trim() || sending}
                      onClick={() => void addComment()}
                    >
                      <Send size={14} /> {sending ? "Posting…" : "Post comment"}
                    </Button>
                  </div>
                )}
                <ol className="space-y-3">
                  {events.map((event) => (
                    <li
                      key={event.id}
                      className="rounded-lg border border-border p-3"
                    >
                      <div className="flex flex-wrap justify-between gap-1 text-xs text-text-muted">
                        <strong>{event.actor_name}</strong>
                        <time dateTime={event.created_at}>
                          {date(event.created_at)}
                        </time>
                      </div>
                      <p className="mt-2 whitespace-pre-wrap break-words text-sm">
                        {event.message}
                      </p>
                      {event.changes && (
                        <details className="mt-2 text-xs text-text-muted">
                          <summary className="cursor-pointer">
                            Change details
                          </summary>
                          <pre className="mt-2 max-h-52 overflow-auto whitespace-pre-wrap break-all">
                            {JSON.stringify(event.changes, null, 2)}
                          </pre>
                        </details>
                      )}
                    </li>
                  ))}
                </ol>
                {eventPage < eventPages && (
                  <Button
                    variant="outline"
                    disabled={eventLoading}
                    onClick={() => void moreEvents()}
                  >
                    {eventLoading ? "Loading…" : "Load earlier activity"}
                  </Button>
                )}
              </section>
            </div>
          )
        )}
      </Modal>
    </div>
  );
}
