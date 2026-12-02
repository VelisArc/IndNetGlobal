"use client";

import React, { useEffect, useState } from "react";
import { Plus, Search, RefreshCw, Archive, Cube, Monitor, Smartphone } from '@/components/icons/lucide-fallback';
import { digitalTwinApi } from "@/lib/new-modules-api";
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

const createTwinSchema = z.object({
  twin_id: z.string().min(1, "Twin ID is required"),
  twin_name: z.string().min(1, "Twin name is required"),
  twin_type: z.string(),
  physical_entity_id: z.string().optional(),
  physical_entity_name: z.string().optional(),
});

type CreateTwinValues = z.infer<typeof createTwinSchema>;

const STATUS_BADGE: Record<string, string> = {
  draft: "secondary",
  active: "success",
  syncing: "warning",
  error: "destructive",
  archived: "muted",
};

const TYPE_OPTIONS = ["warehouse", "production_line", "fleet_vehicle", "equipment", "facility", "supply_chain"];

export default function DigitalTwinPage() {
  const [twins, setTwins] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [summary, setSummary] = useState<any>(null);

  const form = useForm<CreateTwinValues>({
    resolver: zodResolver(createTwinSchema),
    defaultValues: { twin_id: "", twin_name: "", twin_type: "warehouse", physical_entity_id: "", physical_entity_name: "" },
  });

  const loadTwins = async () => {
    setLoading(true);
    try {
      const res = await digitalTwinApi.listTwins({
        twin_type: typeFilter === "all" ? undefined : typeFilter,
        status: statusFilter === "all" ? undefined : statusFilter,
        page,
        limit: 20,
      });
      setTwins(res.data.twins);
      setTotalPages(res.data.totalPages);
      setTotal(res.data.total);
    } catch {
      setTwins([]);
    } finally {
      setLoading(false);
    }
  };

  const loadSummary = async () => {
    try {
      const res = await digitalTwinApi.getSummary();
      setSummary(res.data);
    } catch {}
  };

  useEffect(() => {
    loadTwins();
    loadSummary();
  }, [page, typeFilter, statusFilter]);

  const handleCreate = async (values: CreateTwinValues) => {
    setSaving(true);
    try {
      await digitalTwinApi.createTwin(values);
      toast.success("Digital twin created");
      setOpen(false);
      form.reset();
      loadTwins();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to create twin");
    } finally {
      setSaving(false);
    }
  };

  const handleSync = async (id: string) => {
    try {
      await digitalTwinApi.syncTwin(id);
      toast.success("Twin synchronization started");
      loadTwins();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to sync twin");
    }
  };

  const handleArchive = async (id: string) => {
    if (!window.confirm("Archive this twin?")) return;
    try {
      await digitalTwinApi.archiveTwin(id);
      toast.success("Twin archived");
      loadTwins();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to archive");
    }
  };

  if (loading) {
    return (
      <div className="p-6 space-y-6">
        <Toaster />
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <h2 className="text-2xl font-bold text-text">Digital Twin</h2>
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
          <h2 className="text-2xl font-bold text-text">Digital Twin</h2>
          <p className="text-sm text-text-muted mt-1">
            Create digital replicas of physical assets with real-time synchronization and simulation.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button onClick={() => setOpen(true)} size="sm" disabled={saving}>
            <Plus className="w-4 h-4 mr-2" /> New Twin
          </Button>
        </div>
      </div>

      {summary && (
        <div className="grid gap-4 md:grid-cols-3">
          <Card>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-text-muted">Total Twins</p>
                <h3 className="text-2xl font-bold text-text">{summary.total_twins}</h3>
              </div>
              <Cube className="w-8 h-8 text-primary-600" />
            </div>
          </Card>
          <Card>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-text-muted">Active Twins</p>
                <h3 className="text-2xl font-bold text-success">{summary.active_twins}</h3>
              </div>
              <Monitor className="w-8 h-8 text-success-600" />
            </div>
          </Card>
          <Card>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-text-muted">Total Simulations</p>
                <h3 className="text-2xl font-bold text-text">{summary.total_simulations}</h3>
              </div>
              <Smartphone className="w-8 h-8 text-info-600" />
            </div>
          </Card>
        </div>
      )}

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <select
            value={typeFilter}
            onChange={(e) => { setTypeFilter(e.target.value); setPage(1); }}
            className="border border-input bg-background px-3 py-2 text-sm rounded-md focus:ring-1 focus:ring-ring"
          >
            <option value="all">All Types</option>
            {TYPE_OPTIONS.map((t) => (
              <option key={t} value={t}>{t.charAt(0).toUpperCase() + t.slice(1).replace("_", " ")}</option>
            ))}
          </select>
          <select
            value={statusFilter}
            onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
            className="border border-input bg-background px-3 py-2 text-sm rounded-md focus:ring-1 focus:ring-ring"
          >
            <option value="all">All Status</option>
            <option value="draft">Draft</option>
            <option value="active">Active</option>
            <option value="syncing">Syncing</option>
            <option value="error">Error</option>
            <option value="archived">Archived</option>
          </select>
        </div>
      </div>

      {twins.length === 0 ? (
        <EmptyState
          icon={<Cube className="w-8 h-8 text-text-light" />}
          title="No digital twins found"
          description="Create your first digital twin to begin mirroring physical assets in the digital world."
          actionLabel="Create Twin"
          onAction={() => setOpen(true)}
        />
      ) : (
        <div className="space-y-2">
          {twins.map((t) => (
            <Card key={t.id} className="hover:shadow-md transition-shadow cursor-pointer">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="font-semibold text-text">{t.twin_name}</h3>
                    <Badge variant={STATUS_BADGE[t.status] || "secondary"} size="sm">
                      {t.status}
                    </Badge>
                  </div>
                  <p className="text-sm text-text-muted truncate">{t.twin_type} • {t.physical_entity_name || "No physical entity"}</p>
                  <div className="flex items-center gap-4 text-xs text-text-muted mt-2">
                    <span>ID: {t.twin_id}</span>
                    <span>Sensors: {t.sensors?.length || 0}</span>
                    <span>Sync: {t.sync_confidence_score?.toFixed(0) || "0"}%</span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Button size="sm" variant="outline" onClick={(e) => { e.stopPropagation(); handleSync(t.id); }}>
                    Sync
                  </Button>
                  <Button size="sm" variant="outline" onClick={(e) => { e.stopPropagation(); handleArchive(t.id); }}>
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
            <DialogTitle>Create Digital Twin</DialogTitle>
            <DialogDescription>
              Create a digital replica of a physical asset for real-time monitoring and simulation.
            </DialogDescription>
          </DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(handleCreate)} className="space-y-4">
              <FormField
                control={form.control}
                name="twin_id"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Twin ID</FormLabel>
                    <FormControl {...field} />
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="twin_name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Twin Name</FormLabel>
                    <FormControl {...field} />
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="twin_type"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Twin Type</FormLabel>
                    <FormControl as="select" {...field}>
                      {TYPE_OPTIONS.map((t) => (
                        <option key={t} value={t}>{t.charAt(0).toUpperCase() + t.slice(1).replace("_", " ")}</option>
                      ))}
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="physical_entity_id"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Physical Entity ID</FormLabel>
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
                  {saving ? "Creating..." : "Create Twin"}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
