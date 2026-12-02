"use client";

import React, { useEffect, useState } from "react";
import { Plus, Search, RefreshCw, Archive, CreditCard, CheckCircle2 } from '@/components/icons/lucide-fallback';
import { automatedReconciliationApi } from "@/lib/new-modules-api";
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

const createMatchSchema = z.object({
  statement_reference: z.string().min(1, "Statement reference is required"),
  bank_balance: z.string().optional(),
  erp_balance: z.string().optional(),
  statement_date: z.string().optional(),
  notes: z.string().optional(),
});

type CreateMatchValues = z.infer<typeof createMatchSchema>;

const STATUS_BADGE: Record<string, string> = {
  pending: "warning",
  matched: "secondary",
  unmatched: "muted",
  reviewed: "secondary",
  reconciled: "success",
  disputed: "destructive",
};

export default function AutomatedReconciliationPage() {
  const [matches, setMatches] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [summary, setSummary] = useState<any>(null);
  const [unmatched, setUnmatched] = useState<any>(null);

  const form = useForm<CreateMatchValues>({
    resolver: zodResolver(createMatchSchema),
    defaultValues: { statement_reference: "", bank_balance: "", erp_balance: "", statement_date: "", notes: "" },
  });

  const loadMatches = async () => {
    setLoading(true);
    try {
      const res = await automatedReconciliationApi.listMatches({
        status: statusFilter === "all" ? undefined : statusFilter,
        page,
        limit: 20,
      });
      setMatches(res.data.matches);
      setTotalPages(res.data.totalPages);
      setTotal(res.data.total);
    } catch {
      setMatches([]);
    } finally {
      setLoading(false);
    }
  };

  const loadSummary = async () => {
    try {
      const [s, u] = await Promise.all([
        automatedReconciliationApi.getSummary(),
        automatedReconciliationApi.getUnmatched(),
      ]);
      setSummary(s.data);
      setUnmatched(u.data);
    } catch {}
  };

  useEffect(() => {
    loadMatches();
    loadSummary();
  }, [page, statusFilter]);

  const handleCreate = async (values: CreateMatchValues) => {
    setSaving(true);
    try {
      await automatedReconciliationApi.createMatch({
        statement_reference: values.statement_reference,
        bank_balance: values.bank_balance ? parseFloat(values.bank_balance) : undefined,
        erp_balance: values.erp_balance ? parseFloat(values.erp_balance) : undefined,
        statement_date: values.statement_date || null,
        notes: values.notes || null,
      });
      toast.success("Reconciliation created");
      setOpen(false);
      form.reset();
      loadMatches();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to create reconciliation");
    } finally {
      setSaving(false);
    }
  };

  const handleReconcile = async (id: string) => {
    try {
      await automatedReconciliationApi.reconcile(id, { auto_match: true, confidence_threshold: 80 });
      toast.success("Auto-reconciliation completed");
      loadMatches();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to reconcile");
    }
  };

  const handleArchive = async (id: string) => {
    if (!window.confirm("Archive this reconciliation?")) return;
    try {
      await automatedReconciliationApi.archiveMatch(id);
      toast.success("Reconciliation archived");
      loadMatches();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to archive");
    }
  };

  if (loading) {
    return (
      <div className="p-6 space-y-6">
        <Toaster />
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <h2 className="text-2xl font-bold text-text">Automated Reconciliation</h2>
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
          <h2 className="text-2xl font-bold text-text">Automated Reconciliation</h2>
          <p className="text-sm text-text-muted mt-1">
            Automatically match bank statements with ERP records and identify discrepancies.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button onClick={() => setOpen(true)} size="sm" disabled={saving}>
            <Plus className="w-4 h-4 mr-2" /> New Reconciliation
          </Button>
        </div>
      </div>

      {summary && (
        <div className="grid gap-4 md:grid-cols-3">
          <Card>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-text-muted">Total Reconciliations</p>
                <h3 className="text-2xl font-bold text-text">{summary.total_matches}</h3>
              </div>
              <CreditCard className="w-8 h-8 text-primary-600" />
            </div>
          </Card>
          <Card>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-text-muted">Reconciled</p>
                <h3 className="text-2xl font-bold text-success">{summary.reconciled_count}</h3>
              </div>
              <CheckCircle2 className="w-8 h-8 text-success-600" />
            </div>
          </Card>
          <Card>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-text-muted">Total Difference</p>
                <h3 className="text-2xl font-bold text-text">${summary.total_difference?.toLocaleString() || "0"}</h3>
              </div>
              <RefreshCw className="w-8 h-8 text-info-600" />
            </div>
          </Card>
        </div>
      )}

      <div className="flex items-center gap-4">
        <select
          value={statusFilter}
          onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
          className="border border-input bg-background px-3 py-2 text-sm rounded-md focus:ring-1 focus:ring-ring"
        >
          <option value="all">All Status</option>
          <option value="pending">Pending</option>
          <option value="matched">Matched</option>
          <option value="unmatched">Unmatched</option>
          <option value="reviewed">Reviewed</option>
          <option value="reconciled">Reconciled</option>
          <option value="disputed">Disputed</option>
        </select>
      </div>

      {matches.length === 0 ? (
        <EmptyState
          icon={<CreditCard className="w-8 h-8 text-text-light" />}
          title="No reconciliations found"
          description="Create your first reconciliation to begin matching bank statements with ERP records."
          actionLabel="Create Reconciliation"
          onAction={() => setOpen(true)}
        />
      ) : (
        <div className="space-y-2">
          {matches.map((m) => (
            <Card key={m.id} className="hover:shadow-md transition-shadow cursor-pointer">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="font-semibold text-text">{m.statement_reference}</h3>
                    <Badge variant={STATUS_BADGE[m.status] || "secondary"} size="sm">
                      {m.status}
                    </Badge>
                  </div>
                  <p className="text-sm text-text-muted truncate">Match type: {m.match_type}</p>
                  <div className="flex items-center gap-4 text-xs text-text-muted mt-2">
                    <span>Bank: ${m.bank_balance?.toLocaleString() || "0"}</span>
                    <span>ERP: ${m.erp_balance?.toLocaleString() || "0"}</span>
                    <span>Diff: ${m.difference?.toLocaleString() || "0"}</span>
                    <span>Confidence: {m.confidence_score?.toFixed(0) || "0"}%</span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Button size="sm" variant="outline" onClick={(e) => { e.stopPropagation(); handleReconcile(m.id); }} disabled={m.status === "reconciled"}>
                    {m.status === "reconciled" ? "Reconciled" : "Reconcile"}
                  </Button>
                  <Button size="sm" variant="outline" onClick={(e) => { e.stopPropagation(); handleArchive(m.id); }}>
                    <Archive className="w-3 h-3" />
                  </Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {totalPages > 1 && (
        <div className="mt-4 flex justify-end">
          <Pagination currentPage={page} totalPages={totalPages} onPageChange={setPage} />
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create Reconciliation</DialogTitle>
            <DialogDescription>
              Reconcile a bank statement against your ERP records to identify and resolve discrepancies.
            </DialogDescription>
          </DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(handleCreate)} className="space-y-4">
              <FormField
                control={form.control}
                name="statement_reference"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Statement Reference</FormLabel>
                    <FormControl {...field} />
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="bank_balance"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Bank Balance</FormLabel>
                    <FormControl {...field} type="number" step="0.01" />
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="erp_balance"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>ERP Balance</FormLabel>
                    <FormControl {...field} type="number" step="0.01" />
                    <FormMessage />
                  </FormItem>
                )}
              />
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={saving}>
                  Cancel
                </Button>
                <Button type="submit" disabled={saving}>
                  {saving ? "Creating..." : "Create Reconciliation"}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
