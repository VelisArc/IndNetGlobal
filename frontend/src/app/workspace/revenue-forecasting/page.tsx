"use client";

import React, { useEffect, useState } from "react";
import { Plus, Search, RefreshCw, Archive, TrendingUp, BarChart3 } from '@/components/icons/lucide-fallback';
import { revenueForecastingApi } from "@/lib/new-modules-api";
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
  model_type: z.string().default("ensemble"),
  forecast_start_date: z.string().optional(),
  forecast_end_date: z.string().optional(),
});

type CreateForecastValues = z.infer<typeof createForecastSchema>;

const MODEL_TYPES = [
  { value: "ensemble", label: "Ensemble" },
  { value: "linear_regression", label: "Linear Regression" },
  { value: "arima", label: "ARIMA" },
  { value: "prophet", label: "Prophet" },
  { value: "lstm", label: "LSTM" },
  { value: "naive", label: "Naive" },
  { value: "seasonal_naive", label: "Seasonal Naive" },
];

const STATUS_BADGE: Record<string, string> = {
  draft: "secondary",
  computing: "warning",
  completed: "success",
  failed: "destructive",
  archived: "muted",
};

export default function RevenueForecastingPage() {
  const [forecasts, setForecasts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [modelFilter, setModelFilter] = useState<string>("all");
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [summary, setSummary] = useState<any>(null);

  const form = useForm<CreateForecastValues>({
    resolver: zodResolver(createForecastSchema),
    defaultValues: { name: "", description: "", model_type: "ensemble" },
  });

  const loadForecasts = async () => {
    setLoading(true);
    try {
      const res = await revenueForecastingApi.listForecasts({
        status: statusFilter === "all" ? undefined : statusFilter,
        model_type: modelFilter === "all" ? undefined : modelFilter,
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
      const res = await revenueForecastingApi.getSummary();
      setSummary(res.data);
    } catch {}
  };

  useEffect(() => {
    loadForecasts();
    loadSummary();
  }, [page, statusFilter, modelFilter]);

  const handleCreate = async (values: CreateForecastValues) => {
    setSaving(true);
    try {
      await revenueForecastingApi.createForecast(values);
      toast.success("Revenue forecast created");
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
      await revenueForecastingApi.computeForecast(id);
      toast.success("Forecast computation started");
      loadForecasts();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to compute forecast");
    }
  };

  const handleArchive = async (id: string) => {
    if (!window.confirm("Archive this forecast?")) return;
    try {
      await revenueForecastingApi.archiveForecast(id);
      toast.success("Forecast archived");
      loadForecasts();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to archive");
    }
  };

  const statusOptions = ["draft", "computing", "completed", "failed", "archived"];

  if (loading) {
    return (
      <div className="p-6 space-y-6">
        <Toaster />
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <h2 className="text-2xl font-bold text-text">Revenue Forecasting</h2>
          <Skeleton className="w-48 h-10" />
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          {[1, 2, 3, 4].map((i) => <Skeleton key={i} variant="card" />)}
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
          <h2 className="text-2xl font-bold text-text">Revenue Forecasting</h2>
          <p className="text-sm text-text-muted mt-1">
            AI-powered revenue forecasting with scenario planning and model comparison.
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
          <Card>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-text-muted">Total Forecasts</p>
                <h3 className="text-2xl font-bold text-text">{summary.total_forecasts}</h3>
              </div>
              <BarChart3 className="w-8 h-8 text-primary-600" />
            </div>
          </Card>
          <Card>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-text-muted">Active Forecasts</p>
                <h3 className="text-2xl font-bold text-text">{summary.active_forecasts}</h3>
              </div>
              <TrendingUp className="w-8 h-8 text-success-600" />
            </div>
          </Card>
          <Card>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-text-muted">Total Predicted Revenue</p>
                <h3 className="text-2xl font-bold text-text">${summary.total_predicted_revenue?.toLocaleString() || "0"}</h3>
              </div>
              <RefreshCw className="w-8 h-8 text-info-600" />
            </div>
          </Card>
        </div>
      )}

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <Select
            value={statusFilter}
            onChange={(v) => { setStatusFilter(v); setPage(1); }}
            options={[{ value: "all", label: "All Status" }, ...statusOptions.map(s => ({ value: s, label: s.charAt(0).toUpperCase() + s.slice(1) }))]}
          />
          <Select
            value={modelFilter}
            onChange={(v) => { setModelFilter(v); setPage(1); }}
            options={[{ value: "all", label: "All Models" }, ...MODEL_TYPES.map(m => ({ value: m.value, label: m.label }))]}
          />
          <Input
            placeholder="Search forecasts..."
            value=""
            onChange={() => {}}
            leftIcon={<Search className="w-4 h-4" />}
          />
        </div>
      </div>

      {forecasts.length === 0 ? (
        <EmptyState
          icon={<BarChart3 className="w-8 h-8 text-text-light" />}
          title="No revenue forecasts found"
          description="Create your first forecast to begin predicting future revenue."
          actionLabel="Create Forecast"
          onAction={() => setOpen(true)}
        />
      ) : (
        <div className="space-y-2">
          {forecasts.map((f) => (
            <Card key={f.id} className="hover:shadow-md transition-shadow cursor-pointer" onClick={() => {
              // Navigate to detail view
            }}>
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
                    <span>{f.model_type}</span>
                    <span>${f.total_predicted_revenue?.toLocaleString() || "0"} predicted</span>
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
            <DialogTitle>Create Revenue Forecast</DialogTitle>
            <DialogDescription>
              Configure a new AI-powered revenue forecast for your organization.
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
              <FormField
                control={form.control}
                name="model_type"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Model Type</FormLabel>
                    <FormControl
                      as="select"
                      {...field}
                      className="min-w-[200px]"
                    >
                      {MODEL_TYPES.map((m) => (
                        <option key={m.value} value={m.value}>{m.label}</option>
                      ))}
                    </FormControl>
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

// Minimal inline Select component to avoid missing dependency
function Select({ value, onChange, options }: { value: string; onChange: (v: string) => void; options: { value: string; label: string }[] }) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="border border-input bg-background px-3 py-2 text-sm rounded-md focus:ring-1 focus:ring-ring"
    >
      {options.map((o) => (
        <option key={o.value} value={o.value}>{o.label}</option>
      ))}
    </select>
  );
}
