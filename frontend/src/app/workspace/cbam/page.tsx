"use client";

import React, { useEffect, useState } from "react";
import { Plus, Search, RefreshCw, Archive, ShieldAlert, Leaf } from '@/components/icons/lucide-fallback';
import { cbamApi } from "@/lib/new-modules-api";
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

const createReportSchema = z.object({
  report_name: z.string().min(2, "Report name is required"),
  reporting_period: z.string().min(1, "Reporting period is required"),
});

type CreateReportValues = z.infer<typeof createReportSchema>;

const STATUS_BADGE: Record<string, string> = {
  draft: "secondary",
  submitted: "info",
  verified: "success",
  rejected: "destructive",
  archived: "destructive",
};

export default function CbamPage() {
  const [reports, setReports] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [summary, setSummary] = useState<any>(null);

  const form = useForm<CreateReportValues>({
    resolver: zodResolver(createReportSchema),
    defaultValues: {
      report_name: "",
      reporting_period: "",
    },
  });

  const loadReports = async () => {
    setLoading(true);
    try {
      const res = await cbamApi.listReports({
        status: statusFilter === "all" ? undefined : statusFilter,
        page,
        limit: 20,
      });
      setReports(res.data.reports);
      setTotalPages(res.data.total_pages);
      setTotal(res.data.total);
    } catch {
      setReports([]);
    } finally {
      setLoading(false);
    }
  };

  const loadSummary = async () => {
    try {
      const s = await cbamApi.getSummary();
      setSummary(s.data);
    } catch {}
  };

  useEffect(() => {
    loadReports();
    loadSummary();
  }, [page, statusFilter]);

  const handleCreate = async (values: CreateReportValues) => {
    setSaving(true);
    try {
      await cbamApi.createReport({
        report_name: values.report_name,
        reporting_period: values.reporting_period,
      });
      toast.success("CBAM report created");
      setOpen(false);
      form.reset();
      loadReports();
      loadSummary();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to create report");
    } finally {
      setSaving(false);
    }
  };

  const handleSubmit = async (id: string) => {
    if (!window.confirm("Submit this CBAM report?")) return;
    try {
      await cbamApi.submitReport(id);
      toast.success("CBAM report submitted");
      loadReports();
      loadSummary();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to submit report");
    }
  };

  const handleArchive = async (id: string) => {
    if (!window.confirm("Archive this report?")) return;
    try {
      await cbamApi.archiveReport(id);
      toast.success("Report archived");
      loadReports();
      loadSummary();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to archive report");
    }
  };

  if (loading) {
    return (
      <div className="p-6 space-y-6">
        <Toaster />
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <h2 className="text-2xl font-bold text-text">Carbon Border Adjustment Mechanism</h2>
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
          <h2 className="text-2xl font-bold text-text">Carbon Border Adjustment Mechanism</h2>
          <p className="text-sm text-text-muted mt-1">
            EU CBAM compliance reporting for embedded emissions on CBAM goods imports (cement, iron/steel, aluminium, fertilisers, hydrogen, electricity).
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button onClick={() => setOpen(true)} size="sm" disabled={saving}>
            <Plus className="w-4 h-4 mr-2" /> New Report
          </Button>
        </div>
      </div>

      {summary && (
        <div className="grid gap-4 md:grid-cols-3">
          <Card>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-text-muted">CBAM Reports</p>
                <h3 className="text-2xl font-bold text-text">{summary.total}</h3>
              </div>
              <Leaf className="w-8 h-8 text-info-600" />
            </div>
          </Card>
          <Card>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-text-muted">Submitted</p>
                <h3 className="text-2xl font-bold text-info-600">{summary.submitted}</h3>
              </div>
              <ShieldAlert className="w-8 h-8 text-info-600" />
            </div>
          </Card>
          <Card>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-text-muted">Total Embedded Emissions</p>
                <h3 className="text-2xl font-bold text-text">{summary.total_embedded_emissions_tonnes_co2e?.toFixed(2) || "0"} t CO2e</h3>
              </div>
              <Leaf className="w-8 h-8 text-success" />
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
          <option value="draft">Draft</option>
          <option value="submitted">Submitted</option>
          <option value="verified">Verified</option>
          <option value="rejected">Rejected</option>
          <option value="archived">Archived</option>
        </select>
        <Input
          placeholder="Search reports..."
          className="border border-input bg-background px-3 py-2 text-sm rounded-md focus:ring-1 focus:ring-ring"
        />
        <Button size="sm" onClick={() => { setPage(1); loadReports(); }}>
          <RefreshCw className="w-3 h-3 mr-2" /> Refresh
        </Button>
      </div>

      {reports.length === 0 ? (
        <EmptyState
          icon={<Leaf className="w-8 h-8 text-text-light" />}
          title="No CBAM reports found"
          description="Create your first CBAM report to track embedded emissions on imported goods."
          actionLabel="Create Report"
          onAction={() => setOpen(true)}
        />
      ) : (
        <div className="space-y-2">
          {reports.map((r) => (
            <Card key={r.id} className="hover:shadow-md transition-shadow cursor-pointer">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="font-semibold text-text">{r.report_name}</h3>
                    <Badge variant={STATUS_BADGE[r.status] || "secondary"} size="sm">
                      {r.status}
                    </Badge>
                  </div>
                  <p className="text-sm text-text-muted truncate">Period: {r.reporting_period}</p>
                  <div className="flex items-center gap-4 text-xs text-text-muted mt-2">
                    <span>Direct: {r.total_direct_emissions_tonnes_co2e?.toFixed(2) || "0"} t</span>
                    <span>Indirect: {r.total_indirect_emissions_tonnes_co2e?.toFixed(2) || "0"} t</span>
                    <span>{new Date(r.created_at).toLocaleDateString()}</span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {r.status === 'draft' && (
                    <Button size="sm" variant="outline" onClick={(e) => { e.stopPropagation(); handleSubmit(r.id); }}>
                      Submit
                    </Button>
                  )}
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
          Showing reports {((page - 1) * 20) + 1}-{Math.min(page * 20, total)} of {total}
        </div>
        <Pagination page={page} totalPages={totalPages} onPageChange={setPage} />
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create CBAM Report</DialogTitle>
            <DialogDescription>Register a new CBAM report to track embedded emissions on imported CBAM goods.</DialogDescription>
          </DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(handleCreate)} className="space-y-4">
              <FormField
                control={form.control}
                name="report_name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Report Name</FormLabel>
                    <FormControl {...field} />
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="reporting_period"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Reporting Period (e.g. Q1 2026)</FormLabel>
                    <FormControl {...field} />
                    <FormMessage />
                  </FormItem>
                )}
              />
              <DialogFooter>
                <Button type="button" onClick={() => { setOpen(false); form.reset(); }}>Cancel</Button>
                <Button type="submit" disabled={saving}>
                  Create Report
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
