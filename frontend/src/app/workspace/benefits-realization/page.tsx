"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  BarChart3,
  Coins,
  Plus,
  RefreshCw,
  Target,
  TrendingUp,
} from "@/components/icons/lucide-fallback";
import { benefitsApi, BenefitInitiative } from "@/lib/governance-intelligence-api";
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

const CATEGORIES = ["cost_reduction", "revenue_growth", "risk_avoidance", "efficiency", "working_capital", "strategic"];
const STATUSES = ["planned", "active", "on_hold", "realized", "at_risk", "cancelled", "archived"];

const STATUS_BADGE: Record<string, string> = {
  planned: "secondary",
  active: "success",
  on_hold: "warning",
  realized: "success",
  at_risk: "destructive",
  cancelled: "muted",
  archived: "muted",
};

const money = (value?: number | string) =>
  `$${Number(value || 0).toLocaleString(undefined, { maximumFractionDigits: 0 })}`;

const createSchema = z.object({
  name: z.string().min(3, "Name must be at least 3 characters"),
  description: z.string().optional(),
  category: z.string().default("cost_reduction"),
  portfolio: z.string().optional(),
  baseline_value: z.coerce.number().default(0),
  target_value: z.coerce.number().default(0),
  target_date: z.string().optional(),
});

type CreateValues = z.infer<typeof createSchema>;

const measureSchema = z.object({
  period: z.string().min(4, "Period is required (e.g. 2026-Q4)"),
  period_value: z.coerce.number(),
  avoided_cost: z.coerce.number().default(0),
  investment: z.coerce.number().default(0),
  confidence: z.string().default("medium"),
  evidence_reference: z.string().optional(),
});

type MeasureValues = z.infer<typeof measureSchema>;

export default function BenefitsRealizationPage() {
  const [initiatives, setInitiatives] = useState<BenefitInitiative[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [openCreate, setOpenCreate] = useState(false);
  const [measureTarget, setMeasureTarget] = useState<BenefitInitiative | null>(null);
  const [saving, setSaving] = useState(false);
  const [summary, setSummary] = useState<Record<string, any> | null>(null);

  const createForm = useForm<CreateValues>({
    resolver: zodResolver(createSchema),
    defaultValues: {
      name: "",
      description: "",
      category: "cost_reduction",
      portfolio: "",
      baseline_value: 0,
      target_value: 0,
      target_date: "",
    },
  });

  const measureForm = useForm<MeasureValues>({
    resolver: zodResolver(measureSchema),
    defaultValues: {
      period: "",
      period_value: 0,
      avoided_cost: 0,
      investment: 0,
      confidence: "medium",
      evidence_reference: "",
    },
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await benefitsApi.list({
        status: statusFilter === "all" ? undefined : statusFilter,
        page,
        limit: 20,
      });
      const payload = res.data as any;
      setInitiatives(payload.initiatives || payload.items || []);
      setTotal(payload.total || 0);
      setTotalPages(payload.totalPages || 1);
    } catch {
      setInitiatives([]);
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter]);

  const loadSummary = useCallback(async () => {
    try {
      const res = await benefitsApi.summary();
      setSummary(res.data);
    } catch {}
  }, []);

  useEffect(() => {
    load();
  }, [load]);
  useEffect(() => {
    loadSummary();
  }, [loadSummary]);

  const handleCreate = async (values: CreateValues) => {
    setSaving(true);
    try {
      await benefitsApi.create({
        name: values.name,
        description: values.description || undefined,
        category: values.category as any,
        portfolio: values.portfolio || undefined,
        baseline_value: values.baseline_value,
        target_value: values.target_value,
        target_date: values.target_date || undefined,
      });
      toast.success("Initiative created");
      setOpenCreate(false);
      createForm.reset();
      load();
      loadSummary();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to create initiative");
    } finally {
      setSaving(false);
    }
  };

  const recordMeasurement = async (values: MeasureValues) => {
    if (!measureTarget) return;
    setSaving(true);
    try {
      await benefitsApi.recordMeasurement(measureTarget.id, {
        period: values.period,
        period_value: values.period_value,
        avoided_cost: values.avoided_cost,
        investment: values.investment,
        confidence: values.confidence,
        evidence_reference: values.evidence_reference || undefined,
      });
      toast.success("Measurement recorded");
      setMeasureTarget(null);
      measureForm.reset();
      load();
      loadSummary();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to record measurement");
    } finally {
      setSaving(false);
    }
  };

  const realization = Number(summary?.portfolio_realization_rate || 0);

  return (
    <div className="space-y-6">
      <Toaster position="top-right" />

      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Benefits Realization</h1>
          <p className="text-sm text-muted-foreground">
            Track initiative benefits against baselines, targets and forecast
          </p>
        </div>
        <Button
          size="sm"
          onClick={() => setOpenCreate(true)}
        >
          <Plus className="mr-2 h-4 w-4" /> New initiative
        </Button>
      </div>

      {summary && (
        <div className="grid gap-4 md:grid-cols-4">
          <Card className="p-4">
            <p className="text-xs text-muted-foreground">Initiatives</p>
            <p className="text-2xl font-semibold">{summary.total}</p>
          </Card>
          <Card className="p-4">
            <p className="text-xs text-muted-foreground">Target value</p>
            <p className="text-2xl font-semibold">{money(summary.target_value)}</p>
          </Card>
          <Card className="p-4">
            <p className="text-xs text-muted-foreground">Realised</p>
            <p className="text-2xl font-semibold text-success">{money(summary.realized_value)}</p>
          </Card>
          <Card className="p-4">
            <p className="text-xs text-muted-foreground">Portfolio realisation</p>
            <p className="text-2xl font-semibold">{realization}%</p>
          </Card>
          <Card className="p-4 md:col-span-2">
            <p className="text-xs text-muted-foreground">Avoided cost / investment</p>
            <div className="mt-2 flex gap-2">
              <Badge variant="outline">{money(summary.avoided_cost)} avoided</Badge>
              <Badge variant="outline">{money(summary.investment_to_date)} invested</Badge>
            </div>
          </Card>
          <Card className="p-4 md:col-span-2">
            <p className="text-xs text-muted-foreground">At risk / by status</p>
            <div className="mt-2 flex flex-wrap gap-1">
              <Badge variant={summary.at_risk ? "destructive" : "success"}>
                {summary.at_risk || 0} at risk
              </Badge>
              {Object.entries(summary.by_status || {}).map(([s, c]) => (
                <Badge key={s} variant="outline">
                  {s}: {c as number}
                </Badge>
              ))}
            </div>
          </Card>
        </div>
      )}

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
        <Button size="icon" variant="outline" onClick={load}>
          <RefreshCw className="h-4 w-4" />
        </Button>
      </Card>

      {loading ? (
        <div className="space-y-3">
          {[...Array(4)].map((_, i) => (
            <Skeleton key={i} className="h-16 w-full" />
          ))}
        </div>
      ) : initiatives.length === 0 ? (
        <EmptyState
          title="No initiatives"
          description="Create an initiative to start tracking benefit realisation."
          action={<Button onClick={() => setOpenCreate(true)}>Create initiative</Button>}
        />
      ) : (
        <div className="space-y-3">
          {initiatives.map((initiative) => (
            <Card key={initiative.id} className="p-4">
              <div className="flex items-start justify-between gap-4">
                <div className="flex-1">
                  <p className="font-medium">{initiative.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {initiative.category} · owner {initiative.owner_user_id || "unassigned"} · target{" "}
                    {initiative.target_date ? initiative.target_date.slice(0, 10) : "—"}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Target {money(initiative.target_value)} · realised {money(initiative.realized_value)}
                  </p>
                </div>
                <div className="flex flex-col items-end gap-2">
                  <div className="flex gap-1">
                    <Badge variant={(STATUS_BADGE[initiative.status] as any) || "secondary"}>
                      {initiative.status}
                    </Badge>
                    <Badge variant="outline">
                      {initiative.realization_percentage}% realised
                    </Badge>
                  </div>
                  <Button size="sm" variant="outline" onClick={() => setMeasureTarget(initiative)}>
                    <BarChart3 className="mr-2 h-4 w-4" /> Record measurement
                  </Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {totalPages > 1 && (
        <div className="flex items-center justify-between">
          <p className="text-sm text-muted-foreground">Page {page} of {totalPages}</p>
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

      <Dialog open={openCreate} onOpenChange={setOpenCreate}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>New initiative</DialogTitle>
            <DialogDescription>Define a benefit initiative with its target value.</DialogDescription>
          </DialogHeader>
          <Form {...createForm}>
            <form onSubmit={createForm.handleSubmit(handleCreate)} className="space-y-4">
              <FormField
                control={createForm.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Name</FormLabel>
                    <FormControl>
                      <Input {...field} placeholder="e.g. Consolidate EU warehousing" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={createForm.control}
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
                  control={createForm.control}
                  name="category"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Category</FormLabel>
                      <FormControl>
                        <Input {...field} list="benefit-categories" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={createForm.control}
                  name="portfolio"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Portfolio</FormLabel>
                      <FormControl>
                        <Input {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <FormField
                  control={createForm.control}
                  name="baseline_value"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Baseline value</FormLabel>
                      <FormControl>
                        <Input
                          type="number"
                          {...field}
                          onChange={(e) => field.onChange(Number(e.target.value))}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={createForm.control}
                  name="target_value"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Target value</FormLabel>
                      <FormControl>
                        <Input
                          type="number"
                          {...field}
                          onChange={(e) => field.onChange(Number(e.target.value))}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
              <FormField
                control={createForm.control}
                name="target_date"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Target date</FormLabel>
                    <FormControl>
                      <Input type="date" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <DialogFooter>
                <Button type="submit" disabled={saving}>
                  {saving ? "Creating…" : "Create initiative"}
                </Button>
              </DialogFooter>
            </form>
          </Form>
          <datalist id="benefit-categories">
            {CATEGORIES.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(measureTarget)}
        onOpenChange={(next) => {
          if (!next) setMeasureTarget(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Record measurement — {measureTarget?.name}</DialogTitle>
            <DialogDescription>
              Values feed cumulative realisation and the forecast model.
            </DialogDescription>
          </DialogHeader>
          <Form {...measureForm}>
            <form onSubmit={measureForm.handleSubmit(recordMeasurement)} className="space-y-4">
              <FormField
                control={measureForm.control}
                name="period"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Period</FormLabel>
                    <FormControl>
                      <Input {...field} placeholder="2026-Q4" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={measureForm.control}
                name="period_value"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Period value</FormLabel>
                    <FormControl>
                      <Input type="number" {...field} onChange={(e) => field.onChange(Number(e.target.value))} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <div className="grid grid-cols-2 gap-4">
                <FormField
                  control={measureForm.control}
                  name="avoided_cost"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Avoided cost</FormLabel>
                      <FormControl>
                        <Input
                          type="number"
                          {...field}
                          onChange={(e) => field.onChange(Number(e.target.value))}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={measureForm.control}
                  name="investment"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Investment</FormLabel>
                      <FormControl>
                        <Input
                          type="number"
                          {...field}
                          onChange={(e) => field.onChange(Number(e.target.value))}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
              <FormField
                control={measureForm.control}
                name="confidence"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Confidence</FormLabel>
                    <FormControl>
                      <Input {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={measureForm.control}
                name="evidence_reference"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Evidence reference</FormLabel>
                    <FormControl>
                      <Input {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <DialogFooter>
                <Button type="submit" disabled={saving}>
                  {saving ? "Saving…" : "Record measurement"}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      <div className="grid gap-4 md:grid-cols-3">
        <Card className="flex items-center gap-3 p-4">
          <TrendingUp className="h-5 w-5 text-muted-foreground" />
          <div>
            <p className="text-sm font-medium">Forecast</p>
            <p className="text-xs text-muted-foreground">Linear extrapolation per initiative</p>
          </div>
        </Card>
        <Card className="flex items-center gap-3 p-4">
          <Target className="h-5 w-5 text-muted-foreground" />
          <div>
            <p className="text-sm font-medium">Realisation gates</p>
            <p className="text-xs text-muted-foreground">Status flips to at_risk on slip</p>
          </div>
        </Card>
        <Card className="flex items-center gap-3 p-4">
          <AlertTriangle className="h-5 w-5 text-muted-foreground" />
          <div>
            <p className="text-sm font-medium">At-risk detection</p>
            <p className="text-xs text-muted-foreground">Slipped or breached milestones</p>
          </div>
        </Card>
      </div>
    </div>
  );
}