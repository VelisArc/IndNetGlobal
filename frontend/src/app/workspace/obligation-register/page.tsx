"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
  FileText,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  XCircle,
} from "@/components/icons/lucide-fallback";
import { obligationApi, Obligation, ObligationDetail } from "@/lib/governance-intelligence-api";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { Toaster, toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import * as z from "zod";

const PRIORITIES = ["critical", "high", "medium", "low"] as const;
const SOURCES = ["contract", "regulatory", "policy", "grant", "internal", "customer", "supplier"] as const;
const STATUSES = ["draft", "active", "in_progress", "blocked", "completed", "waived", "breached", "archived"] as const;
const NEXT_STATUS: Record<string, string[]> = {
  draft: ["active", "archived"],
  active: ["in_progress", "blocked", "completed", "waived"],
  in_progress: ["blocked", "completed", "waived", "active"],
  blocked: ["in_progress", "active", "waived"],
  completed: ["active", "archived"],
  waived: ["active", "archived"],
  breached: ["in_progress", "completed", "waived"],
  archived: [],
};

const STATUS_BADGE: Record<string, string> = {
  draft: "secondary",
  active: "success",
  in_progress: "warning",
  blocked: "destructive",
  completed: "success",
  waived: "muted",
  breached: "destructive",
  archived: "muted",
};

const PRIORITY_BADGE: Record<string, string> = {
  critical: "destructive",
  high: "warning",
  medium: "secondary",
  low: "muted",
};

const createSchema = z.object({
  title: z.string().min(3, "Title must be at least 3 characters"),
  description: z.string().optional(),
  source_type: z.string().default("internal"),
  priority: z.string().default("medium"),
  owner_team: z.string().optional(),
  due_date: z.string().optional(),
  reminder_days: z.coerce.number().min(0).max(365).default(7),
  auto_escalate: z.boolean().default(true),
});

type CreateValues = z.infer<typeof createSchema>;

const formatDate = (value?: string | null) =>
  value ? new Date(value).toISOString().slice(0, 10) : "—";

const riskBand = (score: number) =>
  score >= 60 ? "destructive" : score >= 30 ? "warning" : "success";

export default function ObligationRegisterPage() {
  const [obligations, setObligations] = useState<Obligation[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState("all");
  const [priorityFilter, setPriorityFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [detail, setDetail] = useState<ObligationDetail | null>(null);
  const [screen, setScreen] = useState<"list" | "summary" | "aging">("list");
  const [summary, setSummary] = useState<Record<string, any> | null>(null);
  const [aging, setAging] = useState<Record<string, any> | null>(null);

  const form = useForm<CreateValues>({
    resolver: zodResolver(createSchema),
    defaultValues: {
      title: "",
      description: "",
      source_type: "internal",
      priority: "medium",
      owner_team: "",
      due_date: "",
      reminder_days: 7,
      auto_escalate: true,
    },
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await obligationApi.list({
        status: statusFilter === "all" ? undefined : statusFilter,
        priority: priorityFilter === "all" ? undefined : priorityFilter,
        overdue: statusFilter === "overdue" ? true : undefined,
        page,
        limit: 20,
      });
      const payload = res.data as any;
      setObligations(payload.obligations || payload.items || []);
      setTotal(payload.total || 0);
      setTotalPages(payload.totalPages || 1);
    } catch {
      setObligations([]);
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter, priorityFilter]);

  const loadPanels = useCallback(async () => {
    try {
      const [s, a] = await Promise.all([obligationApi.summary(), obligationApi.aging()]);
      setSummary(s.data);
      setAging(a.data);
    } catch {
      /* panels stay empty */
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    loadPanels();
  }, [loadPanels]);

  const handleCreate = async (values: CreateValues) => {
    setSaving(true);
    try {
      await obligationApi.create({
        title: values.title,
        description: values.description || undefined,
        source_type: values.source_type,
        priority: values.priority,
        owner_team: values.owner_team || undefined,
        due_date: values.due_date || undefined,
        reminder_days: values.reminder_days,
        auto_escalate: values.auto_escalate,
      });
      toast.success("Obligation created");
      setOpen(false);
      form.reset();
      load();
      loadPanels();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to create obligation");
    } finally {
      setSaving(false);
    }
  };

  const transition = async (o: Obligation, status: string) => {
    try {
      await obligationApi.changeStatus(o.id, status as any);
      toast.success(`Obligation moved to ${status}`);
      load();
      loadPanels();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Transition rejected");
    }
  };

  const runScan = async () => {
    try {
      const res = await obligationApi.scan();
      const payload = res.data as any;
      toast.success(
        `Scan complete: ${payload.breached} breached, ${payload.escalated} escalated, ${payload.advanced} advanced`,
      );
      load();
      loadPanels();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Scan failed");
    }
  };

  const atRisk = useMemo(
    () => obligations.filter((o) => o.risk_score >= 60).length,
    [obligations],
  );

  return (
    <div className="space-y-6">
      <Toaster position="top-right" />

      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Obligation Register</h1>
          <p className="text-sm text-muted-foreground">
            Track contractual and regulatory obligations through lifecycle, evidence, and escalation
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={runScan}>
            <RefreshCw className="mr-2 h-4 w-4" /> Scan overdue
          </Button>
          <Button size="sm" onClick={() => setOpen(true)}>
            <Plus className="mr-2 h-4 w-4" /> New obligation
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {(["list", "summary", "aging"] as const).map((key) => (
          <Button key={key} size="sm" variant={screen === key ? "default" : "outline"} onClick={() => setScreen(key)}>
            {key === "list" && <ClipboardList className="mr-2 h-4 w-4" />}
            {key === "summary" && <ShieldAlert className="mr-2 h-4 w-4" />}
            {key === "aging" && <AlertTriangle className="mr-2 h-4 w-4" />}
            {key === "list" ? "Register" : key === "summary" ? "Summary" : "Aging"}
          </Button>
        ))}
      </div>

      {screen === "summary" && summary && (
        <div className="grid gap-4 md:grid-cols-4">
          <Card className="p-4">
            <p className="text-xs text-muted-foreground">Total</p>
            <p className="text-2xl font-semibold">{summary.total}</p>
          </Card>
          <Card className="p-4">
            <p className="text-xs text-muted-foreground">Overdue</p>
            <p className="text-2xl font-semibold text-destructive">{summary.overdue}</p>
          </Card>
          <Card className="p-4">
            <p className="text-xs text-muted-foreground">Due within 7d</p>
            <p className="text-2xl font-semibold">{summary.due_soon}</p>
          </Card>
          <Card className="p-4">
            <p className="text-xs text-muted-foreground">Compliance</p>
            <p className="text-2xl font-semibold">{summary.compliance_rate}%</p>
          </Card>
          <Card className="p-4 md:col-span-2">
            <p className="text-xs text-muted-foreground">By status</p>
            <div className="mt-2 flex flex-wrap gap-1">
              {Object.entries(summary.by_status || {}).map(([status, count]) => (
                <Badge key={status} variant="outline">
                  {status}: {count as number}
                </Badge>
              ))}
            </div>
          </Card>
          <Card className="p-4 md:col-span-2">
            <p className="text-xs text-muted-foreground">By priority</p>
            <div className="mt-2 flex flex-wrap gap-1">
              {Object.entries(summary.by_priority || {}).map(([priority, count]) => (
                <Badge key={priority} variant="outline">
                  {priority}: {count as number}
                </Badge>
              ))}
            </div>
          </Card>
        </div>
      )}

      {screen === "aging" && aging && (
        <Card className="p-4">
          <p className="mb-3 text-sm text-muted-foreground">Overdue aging buckets</p>
          <div className="grid gap-2 md:grid-cols-6">
            {Object.entries(aging.buckets || {}).map(([bucket, count]) => (
              <div key={bucket} className="rounded border p-3">
                <p className="text-xs text-muted-foreground">{bucket.replace(/_/g, " ")}</p>
                <p className="text-xl font-semibold">{count as number}</p>
              </div>
            ))}
          </div>
          <ul className="mt-4 space-y-1 text-sm">
            {(aging.items || []).slice(0, 12).map((item: any) => (
              <li key={item.id} className="flex justify-between">
                <span className="truncate">{item.title}</span>
                <span className="text-destructive">{item.days_overdue}d late</span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {screen === "list" && (
        <>
          <Card className="flex gap-3 p-4">
            <div className="flex-1">
              <Input
                value={statusFilter}
                onChange={(e) => {
                  setPage(1);
                  setStatusFilter(e.target.value);
                }}
                placeholder={`Status (${STATUSES.join(", ")})`}
              />
            </div>
            <div className="w-48">
              <Input
                value={priorityFilter}
                onChange={(e) => {
                  setPage(1);
                  setPriorityFilter(e.target.value);
                }}
                placeholder="Priority"
              />
            </div>
            <Button size="icon" variant="outline" onClick={load}>
              <Search className="h-4 w-4" />
            </Button>
          </Card>

          {atRisk > 0 && (
            <Card className="flex items-center gap-2 border-destructive/40 p-4 text-sm">
              <ShieldAlert className="h-4 w-4 text-destructive" />
              {atRisk} obligation(s) have a risk score of 60 or above on this page.
            </Card>
          )}

          {loading ? (
            <div className="space-y-3">
              {[...Array(4)].map((_, i) => (
                <Skeleton key={i} className="h-16 w-full" />
              ))}
            </div>
          ) : obligations.length === 0 ? (
            <EmptyState
              title="No obligations"
              description="Create an obligation or adjust your filters."
              action={<Button onClick={() => setOpen(true)}>Create obligation</Button>}
            />
          ) : (
            <div className="space-y-3">
              {obligations.map((o) => (
                <Card key={o.id} className="p-4">
                  <div className="flex items-start justify-between gap-4">
                    <button
                      className="flex-1 text-left"
                      onClick={async () => {
                        try {
                          const res = await obligationApi.get(o.id);
                          setDetail(res.data);
                        } catch {}
                      }}
                    >
                      <p className="font-medium">{o.title}</p>
                      <p className="text-xs text-muted-foreground">
                        {o.source_type} · due {formatDate(o.next_due_date)} · owner {o.owner_team || "unassigned"}
                        {o.breach_count > 0 && <span className="text-destructive"> · {o.breach_count} breach(es)</span>}
                      </p>
                    </button>
                    <div className="flex flex-col items-end gap-2">
                      <div className="flex gap-1">
                        <Badge variant={(STATUS_BADGE[o.status] as any) || "secondary"}>{o.status}</Badge>
                        <Badge variant={(PRIORITY_BADGE[o.priority] as any) || "secondary"}>{o.priority}</Badge>
                        <Badge variant={(riskBand(o.risk_score) as any) || "success"}>risk {o.risk_score}</Badge>
                      </div>
                      <div className="flex flex-wrap justify-end gap-1">
                        {(NEXT_STATUS[o.status] || []).map((s) => (
                          <Button key={s} size="sm" variant="outline" onClick={() => transition(o, s)}>
                            {s}
                          </Button>
                        ))}
                      </div>
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          )}

          {totalPages > 1 && (
            <div className="flex items-center justify-between">
              <p className="text-sm text-muted-foreground">Page {page} of {totalPages} ({total} total)</p>
              <div className="flex gap-2">
                <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                  Previous
                </Button>
                <Button size="sm" variant="outline" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>
                  Next
                </Button>
              </div>
            </div>
          )}
        </>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>New obligation</DialogTitle>
            <DialogDescription>Track a commitment with evidence and escalation.</DialogDescription>
          </DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(handleCreate)} className="space-y-4">
              <FormField
                control={form.control}
                name="title"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Title</FormLabel>
                    <FormControl>
                      <Input {...field} placeholder="e.g. Publish quarterly ESG disclosure" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="description"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Description</FormLabel>
                    <FormControl>
                      <Input {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <div className="grid grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="source_type"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Source</FormLabel>
                      <FormControl>
                        <Input {...field} list="obligation-sources" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="priority"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Priority</FormLabel>
                      <FormControl>
                        <Input {...field} list="obligation-priorities" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="owner_team"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Owner team</FormLabel>
                      <FormControl>
                        <Input {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="due_date"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Due date</FormLabel>
                      <FormControl>
                        <Input type="date" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
              <FormField
                control={form.control}
                name="reminder_days"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Reminder lead (days)</FormLabel>
                    <FormControl>
                      <Input type="number" {...field} onChange={(e) => field.onChange(Number(e.target.value))} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="auto_escalate"
                render={({ field }) => (
                  <FormItem className="flex items-center gap-2">
                    <FormControl>
                      <input
                        type="checkbox"
                        checked={field.value}
                        onChange={(e) => field.onChange(e.target.checked)}
                      />
                    </FormControl>
                    <FormLabel className="!mt-0">Auto-escalate when overdue</FormLabel>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <DialogFooter>
                <Button type="submit" disabled={saving}>
                  {saving ? "Creating…" : "Create obligation"}
                </Button>
              </DialogFooter>
            </form>
          </Form>
          <datalist id="obligation-sources">
            {SOURCES.map((s) => (
              <option key={s} value={s} />
            ))}
          </datalist>
          <datalist id="obligation-priorities">
            {PRIORITIES.map((p) => (
              <option key={p} value={p} />
            ))}
          </datalist>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(detail)}
        onOpenChange={(next) => {
          if (!next) setDetail(null);
        }}
      >
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{detail?.title}</DialogTitle>
            <DialogDescription>{detail?.description}</DialogDescription>
          </DialogHeader>
          {detail && (
            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-4 text-sm">
                <div>
                  <p className="text-muted-foreground">Status</p>
                  <p>{detail.status}</p>
                </div>
                <div>
                  <p className="text-muted-foreground">Risk score</p>
                  <p>{detail.risk_score}</p>
                </div>
                <div>
                  <p className="text-muted-foreground">Days until due</p>
                  <p>{detail.days_until_due ?? "—"}</p>
                </div>
              </div>

              <div>
                <h3 className="mb-2 flex items-center gap-2 font-medium">
                  <FileText className="h-4 w-4" /> Evidence ({detail.evidence_records.length})
                </h3>
                {detail.evidence_records.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No evidence submitted yet.</p>
                ) : (
                  <ul className="space-y-1 text-sm">
                    {detail.evidence_records.map((ev) => (
                      <li key={ev.id} className="flex items-center justify-between">
                        <span>{ev.title}</span>
                        <Badge
                          variant={
                            ev.verification_status === "verified"
                              ? "success"
                              : ev.verification_status === "rejected"
                                ? "destructive"
                                : "secondary"
                          }
                        >
                          {ev.verification_status}
                        </Badge>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div>
                <h3 className="mb-2 font-medium">Escalations ({detail.escalation_records.length})</h3>
                {detail.escalation_records.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No escalations raised.</p>
                ) : (
                  <ul className="space-y-1 text-sm">
                    {detail.escalation_records.map((esc) => (
                      <li key={esc.id} className="flex items-center justify-between">
                        <span>
                          Level {esc.level} → {esc.escalated_to || "owner team"}
                        </span>
                        <Badge variant={esc.status === "resolved" ? "success" : "warning"}>{esc.status}</Badge>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div>
                <h3 className="mb-2 font-medium">Timeline</h3>
                <ol className="space-y-1 text-xs text-muted-foreground">
                  {detail.timeline.map((event) => (
                    <li key={event.id}>
                      {new Date(event.created_at).toLocaleString()} — {event.event_type}
                    </li>
                  ))}
                </ol>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}