"use client";

import React, { useEffect, useState } from "react";
import { Plus, Search, RefreshCw, Archive, TrendingUp, AlertTriangle } from '@/components/icons/lucide-fallback';
import { cashFlowForecastingApi } from "@/lib/new-modules-api";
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

const createForecastSchema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters"),
  description: z.string().optional(),
  forecast_start_date: z.string().optional(),
  forecast_end_date: z.string().optional(),
});

type CreateForecastValues = z.infer<typeof createForecastSchema>;

const STATUS_BADGE: Record<string, string> = {
  draft: "secondary",
  computing: "warning",
  completed: "success",
  failed: "destructive",
  archived: "muted",
};

export default function CashFlowForecastingPage() {
  const [forecasts, setForecasts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [summary, setSummary] = useState<any>(null);
  const [alerts, setAlerts] = useState<any>(null);

  const form = useForm<CreateForecastValues>({
    resolver: zodResolver(createForecastSchema),
    defaultValues: { name: "", description: "" },
  });

  const loadForecasts = async () => {
    setLoading(true);
    try {
      const res = await cashFlowForecastingApi.listForecasts({
        status: statusFilter === "all" ? undefined : statusFilter,
        page,
        limit: 20,
      });
      setForecasts(res.data.forecasts);
      setTotalPages(res.data.totalPages);
      setTotal(res.data.total);
    } catch {
      setForecasts([]);
    } finally {
      setLoading(false);
    }
  };

  const loadSummary = async () => {
    try {
      const [s, a] = await Promise.all([
        cashFlowForecastingApi.getSummary(),
        cashFlowForecastingApi.getLiquidityAlerts(),
      ]);
      setSummary(s.data);
      setAlerts(a.data);
    } catch {}
  };

  useEffect(() => {
    loadForecasts();
    loadSummary();
  }, [page, statusFilter]);

  const handleCreate = async (values: CreateForecastValues) => {
    setSaving(true);
    try {
      await cashFlowForecastingApi.createForecast(values);
      toast.success("Cash flow forecast created");
      setOpen(false);
      form.reset();
      loadForecasts();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to create forecast");
    } finally {
      setSaving(false);
    }
  };

  const handleCompute = async (id: string) => {
    try {
      await cashFlowForecastingApi.computeForecast(id);
      toast.success("Forecast computation started");
      loadForecasts();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to compute forecast");
    }
  };

  const handleArchive = async (id: string) => {
    if (!window.confirm("Archive this forecast?")) return;
    try {
      await cashFlowForecastingApi.archiveForecast(id);
      toast.success("Forecast archived");
      loadForecasts();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to archive");
    }
  };

  if (loading) {
    return (
      <div className="p-6 space-y-6">
        <Toaster />
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <h2 className="text-2xl font-bold text-text">Cash Flow Forecasting</h2>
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

  const criticalAlerts = alerts?.critical_alerts || 0;

  return (
    <div className="p-6 space-y-6">
      <Toaster />
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-text">Cash Flow Forecasting</h2>
          <p className="text-sm text-text-muted mt-1">
            Predict cash inflows and outflows with scenario-based liquidity planning.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button onClick={() => setOpen(true)} size="sm" disabled={saving}>
            <Plus className="w-4 h-4 mr-2" /> New Forecast
          </Button>
        </div>
      </div>

      {summary && (
        <div className="grid gap-4 md:grid-cols-3">
          <Card className={criticalAlerts > 0 ? "border-l-4 border-destructive" : ""}>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-text-muted">Net Predicted Cash Flow</p>
                <h3 className="text-2xl font-bold text-text">${summary.net_predicted_cash_flow?.toLocaleString() || "0"}</h3>
              </div>
              <TrendingUp className="w-8 h-8 text-success-600" />
            </div>
          </Card>
          <Card>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-text-muted">Total Predicted Inflow</p>
                <h3 className="text-2xl font-bold text-text">${summary.total_predicted_inflow?.toLocaleString() || "0"}</h3>
              </div>
              <Plus className="w-8 h-8 text-success-600" />
            </div>
          </Card>
          <Card>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-text-muted">Liquidity Alerts</p>
                <h3 className={`text-2xl font-bold ${criticalAlerts > 0 ? "text-destructive" : "text-text"}`}>
                  {criticalAlerts}
                </h3>
              </div>
              <AlertTriangle className={`w-8 h-8 ${criticalAlerts > 0 ? "text-destructive animate-pulse" : "text-success-600"}`} />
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
          <option value="draft">Draft</option>
          <option value="computing">Computing</option>
          <option value="completed">Completed</option>
          <option value="failed">Failed</option>
          <option value="archived">Archived</option>
        </select>
      </div>

      {forecasts.length === 0 ? (
        <EmptyState
          icon={<AlertTriangle className="w-8 h-8 text-text-light" />}
          title="No cash flow forecasts found"
          description="Create your first forecast to begin predicting cash flow and liquidity."
          actionLabel="Create Forecast"
          onAction={() => setOpen(true)}
        />
      ) : (
        <div className="space-y-2">
          {forecasts.map((f) => (
            <Card key={f.id} className="hover:shadow-md transition-shadow cursor-pointer">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="font-semibold text-text">{f.name}</h3>
                    <Badge variant={STATUS_BADGE[f.status] || "secondary"} size="sm">
                      {f.status}
                    </Badge>
                  </div>
                  <p className="text-sm text-text-muted truncate">{f.description || "No description"}</p>
                  <div className="flex items-center gap-4 text-xs text-text-muted mt-2">
                    <span>Inflow: ${f.total_predicted_inflow?.toLocaleString() || "0"}</span>
                    <span>Outflow: ${f.total_predicted_outflow?.toLocaleString() || "0"}</span>
                    <span>Net: ${f.net_predicted_cash_flow?.toLocaleString() || "0"}</span>
                    <span>{new Date(f.created_at).toLocaleDateString()}</span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Button size="sm" variant="outline" onClick={(e) => { e.stopPropagation(); handleCompute(f.id); }} disabled={f.status === "computing"}>
                    {f.status === "computing" ? "Computing..." : "Compute"}
                  </Button>
                  <Button size="sm" variant="outline" onClick={(e) => { e.stopPropagation(); handleArchive(f.id); }}>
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
            <DialogTitle>Create Cash Flow Forecast</DialogTitle>
            <DialogDescription>
              Configure a new cash flow forecast to predict inflows, outflows, and liquidity position.
            </DialogDescription>
          </DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(handleCreate)} className="space-y-4">
              <FormField
                control={form.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Forecast Name</FormLabel>
                    <FormControl {...field} />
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
                    <FormControl {...field} />
                    <FormMessage />
                  </FormItem>
                )}
              />
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={saving}>
                  Cancel
                </Button>
                <Button type="submit" disabled={saving}>
                  {saving ? "Creating..." : "Create Forecast"}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
