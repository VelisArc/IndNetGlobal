"use client";

import React, { useEffect, useState } from "react";
import { Plus, Search, RefreshCw, Archive, ShieldAlert, FileText } from '@/components/icons/lucide-fallback';
import { conflictMineralDueDiligenceApi } from "@/lib/new-modules-api";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Pagination } from "@/components/ui/pagination";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { Toaster, toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import * as z from "zod";

const createRecordSchema = z.object({
  supply_chain_name: z.string().min(2, "Supply chain name is required"),
  mineral_type: z.string().min(1, "Mineral type is required"),
  product_description: z.string().optional(),
  risk_determination: z.string().optional(),
  due_diligence_status: z.string().optional(),
  mitigation_plan: z.string().optional(),
  conflict_free_declaration: z.boolean().optional(),
  next_review_date: z.string().optional(),
});

type CreateRecordValues = z.infer<typeof createRecordSchema>;

const STATUS_BADGE: Record<string, string> = {
  not_started: "secondary",
  in_progress: "info",
  completed: "success",
  requires_action: "warning",
  blocked: "destructive",
};

const RISK_BADGE: Record<string, string> = {
  negligible: "success",
  low: "secondary",
  medium: "warning",
  high: "warning",
  critical: "destructive",
};

export default function ConflictMineralDueDiligencePage() {
  const [records, setRecords] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [mineralFilter, setMineralFilter] = useState<string>("all");
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [summary, setSummary] = useState<any>(null);

  const form = useForm<CreateRecordValues>({
    resolver: zodResolver(createRecordSchema),
    defaultValues: {
      supply_chain_name: "",
      mineral_type: "tin",
      product_description: "",
      risk_determination: "low",
      due_diligence_status: "not_started",
      mitigation_plan: "",
      conflict_free_declaration: false,
      next_review_date: "",
    },
  });

  const loadRecords = async () => {
    setLoading(true);
    try {
      const res = await conflictMineralDueDiligenceApi.listRecords({
        status: statusFilter === "all" ? undefined : statusFilter,
        mineral_type: mineralFilter === "all" ? undefined : mineralFilter,
        page,
        limit: 20,
      });
      setRecords(res.data.items);
      setTotalPages(res.data.total_pages);
      setTotal(res.data.total);
    } catch {
      setRecords([]);
    } finally {
      setLoading(false);
    }
  };

  const loadSummary = async () => {
    try {
      const s = await conflictMineralDueDiligenceApi.getSummary();
      setSummary(s.data);
    } catch {}
  };

  useEffect(() => {
    loadRecords();
    loadSummary();
  }, [page, statusFilter, mineralFilter]);

  const handleCreate = async (values: CreateRecordValues) => {
    setSaving(true);
    try {
      await conflictMineralDueDiligenceApi.createRecord({
        supply_chain_name: values.supply_chain_name,
        mineral_type: values.mineral_type,
        product_description: values.product_description || undefined,
        risk_determination: values.risk_determination,
        due_diligence_status: values.due_diligence_status,
        mitigation_plan: values.mitigation_plan || undefined,
        conflict_free_declaration: values.conflict_free_declaration === true,
        next_review_date: values.next_review_date || undefined,
      });
      toast.success("Conflict mineral due diligence record created");
      setOpen(false);
      form.reset();
      loadRecords();
      loadSummary();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to create record");
    } finally {
      setSaving(false);
    }
  };

  const handleComputeRisk = async (id: string) => {
    try {
      await conflictMineralDueDiligenceApi.computeRiskScore(id);
      toast.success("Risk score recomputed");
      loadRecords();
      loadSummary();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to compute risk score");
    }
  };

  const handleArchive = async (id: string) => {
    if (!window.confirm("Archive this record?")) return;
    try {
      await conflictMineralDueDiligenceApi.archiveRecord(id);
      toast.success("Record archived");
      loadRecords();
      loadSummary();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to archive record");
    }
  };

  if (loading) {
    return (
      <div className="p-6 space-y-6">
        <Toaster />
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <h2 className="text-2xl font-bold text-text">Conflict Mineral Due Diligence</h2>
          <Skeleton className="w-48 h-10" />
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          {[1, 2, 3].map((i) => <Skeleton key={i} variant="card" />)}
        </div>
        <div className="space-y-3">
          {[1, 2, 3].map((i) => <Skeleton key={i} variant="card" />)}
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6">
      <Toaster />
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-text">Conflict Mineral Due Diligence</h2>
          <p className="text-sm text-text-muted mt-1">
            EU Conflict Minerals Regulation compliance with smelter/refiner tracking, risk scoring, and conflict-free declarations.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button onClick={() => setOpen(true)} size="sm" disabled={saving}>
            <Plus className="w-4 h-4 mr-2" /> New Record
          </Button>
        </div>
      </div>

      {summary && (
        <div className="grid gap-4 md:grid-cols-3">
          <Card>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-text-muted">Supply Chains Tracked</p>
                <h3 className="text-2xl font-bold text-text">{summary.total}</h3>
              </div>
              <FileText className="w-8 h-8 text-info-600" />
            </div>
          </Card>
          <Card>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-text-muted">Critical Risk</p>
                <h3 className="text-2xl font-bold text-destructive">{summary.critical}</h3>
              </div>
              <ShieldAlert className="w-8 h-8 text-destructive" />
            </div>
          </Card>
          <Card>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-text-muted">Conflict-Free Declarations</p>
                <h3 className="text-2xl font-bold text-success">{summary.conflict_free_declarations}</h3>
              </div>
              <ShieldAlert className="w-8 h-8 text-success" />
            </div>
          </Card>
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <select
          value={statusFilter}
          onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
          className="border border-input bg-background px-3 py-2 text-sm rounded-md focus:ring-1 focus:ring-ring"
        >
          <option value="all">All Statuses</option>
          <option value="not_started">Not Started</option>
          <option value="in_progress">In Progress</option>
          <option value="completed">Completed</option>
          <option value="requires_action">Requires Action</option>
          <option value="blocked">Blocked</option>
        </select>
        <select
          value={mineralFilter}
          onChange={(e) => { setMineralFilter(e.target.value); setPage(1); }}
          className="border border-input bg-background px-3 py-2 text-sm rounded-md focus:ring-1 focus:ring-ring"
        >
          <option value="all">All Minerals</option>
          <option value="tin">Tin</option>
          <option value="tantalum">Tantalum</option>
          <option value="tungsten">Tungsten</option>
          <option value="gold">Gold</option>
          <option value="cobalt">Cobalt</option>
          <option value="mica">Mica</option>
          <option value="copper">Copper</option>
          <option value="lithium">Lithium</option>
          <option value="nickel">Nickel</option>
        </select>
        <Input
          placeholder="Search records..."
          className="border border-input bg-background px-3 py-2 text-sm rounded-md focus:ring-1 focus:ring-ring"
        />
        <Button size="sm" onClick={() => { setPage(1); loadRecords(); }}>
          <RefreshCw className="w-3 h-3 mr-2" /> Refresh
        </Button>
      </div>

      {records.length === 0 ? (
        <EmptyState
          icon={<FileText className="w-8 h-8 text-text-light" />}
          title="No conflict mineral records found"
          description="Register your first supply chain to begin EU Conflict Minerals Regulation tracking."
          actionLabel="Create Record"
          onAction={() => setOpen(true)}
        />
      ) : (
        <div className="space-y-2">
          {records.map((r) => (
            <Card key={r.id} className="hover:shadow-md transition-shadow cursor-pointer">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="font-semibold text-text">{r.supply_chain_name}</h3>
                    <Badge variant={STATUS_BADGE[r.due_diligence_status] || "secondary"} size="sm">
                      {r.due_diligence_status}
                    </Badge>
                  </div>
                  <p className="text-sm text-text-muted truncate">Mineral: {r.mineral_type}</p>
                  <div className="flex items-center gap-4 text-xs text-text-muted mt-2">
                    <span>Risk: {r.risk_determination}</span>
                    <span>Score: {r.overall_risk_score?.toFixed(1) || "0"} / 100</span>
                    <span>{new Date(r.created_at).toLocaleDateString()}</span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Button size="sm" variant="outline" onClick={(e) => { e.stopPropagation(); handleComputeRisk(r.id); }}>
                    Compute Risk
                  </Button>
                  <Button size="sm" variant="outline" onClick={(e) => { e.stopPropagation(); handleArchive(r.id); }}>
                    <Archive className="w-3 h-3" />
                  </Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      <div className="flex justify-between items-center">
        <div className="text-xs text-text-muted">
          Showing records {((page - 1) * 20) + 1}-{Math.min(page * 20, total)} of {total}
        </div>
        <Pagination page={page} totalPages={totalPages} onPageChange={setPage} />
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create Conflict Mineral Record</DialogTitle>
            <DialogDescription>Register a supply chain for EU Conflict Minerals Regulation due diligence tracking.</DialogDescription>
          </DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(handleCreate)} className="space-y-4">
              <FormField
                control={form.control}
                name="supply_chain_name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Supply Chain Name</FormLabel>
                    <FormControl {...field} />
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="mineral_type"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Primary Mineral Type</FormLabel>
                    <FormControl {...field} />
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="product_description"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Product Description</FormLabel>
                    <FormControl {...field} />
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="risk_determination"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Risk Determination</FormLabel>
                    <FormControl {...field} />
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="due_diligence_status"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Due Diligence Status</FormLabel>
                    <FormControl {...field} />
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="mitigation_plan"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Mitigation Plan</FormLabel>
                    <FormControl {...field} />
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="conflict_free_declaration"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Conflict-Free Declaration</FormLabel>
                    <FormControl {...field} type="checkbox" />
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="next_review_date"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Next Review Date</FormLabel>
                    <FormControl {...field} type="date" />
                    <FormMessage />
                  </FormItem>
                )}
              />
              <DialogFooter>
                <Button type="button" onClick={() => { setOpen(false); form.reset(); }}>Cancel</Button>
                <Button type="submit" disabled={saving}>
                  Create Record
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
