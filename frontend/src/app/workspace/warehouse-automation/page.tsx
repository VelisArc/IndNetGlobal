"use client";

import React, { useEffect, useState } from "react";
import { Plus, Search, RefreshCw, Archive, Package, Robot, Cpu } from '@/components/icons/lucide-fallback';
import { warehouseAutomationApi } from "@/lib/new-modules-api";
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

const createRobotSchema = z.object({
  robot_id: z.string().min(1, "Robot ID is required"),
  robot_name: z.string().min(1, "Robot name is required"),
  robot_type: z.string(),
  warehouse_id: z.string().optional(),
  warehouse_name: z.string().optional(),
});

type CreateRobotValues = z.infer<typeof createRobotSchema>;

const STATUS_BADGE: Record<string, string> = {
  idle: "secondary",
  active: "success",
  charging: "warning",
  maintenance: "warning",
  error: "destructive",
  offline: "muted",
};

const TYPE_OPTIONS = ["agv", "amr", "picking_arm", "pallet_mover", "sorting_robot", "inspection_drone"];

export default function WarehouseAutomationPage() {
  const [robots, setRobots] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [summary, setSummary] = useState<any>(null);

  const form = useForm<CreateRobotValues>({
    resolver: zodResolver(createRobotSchema),
    defaultValues: { robot_id: "", robot_name: "", robot_type: "agv", warehouse_id: "", warehouse_name: "" },
  });

  const loadRobots = async () => {
    setLoading(true);
    try {
      const res = await warehouseAutomationApi.listRobots({
        status: statusFilter === "all" ? undefined : statusFilter,
        robot_type: typeFilter === "all" ? undefined : typeFilter,
        page,
        limit: 20,
      });
      setRobots(res.data.robots);
      setTotalPages(res.data.totalPages);
      setTotal(res.data.total);
    } catch {
      setRobots([]);
    } finally {
      setLoading(false);
    }
  };

  const loadSummary = async () => {
    try {
      const res = await warehouseAutomationApi.getSummary();
      setSummary(res.data);
    } catch {}
  };

  useEffect(() => {
    loadRobots();
    loadSummary();
  }, [page, statusFilter, typeFilter]);

  const handleCreate = async (values: CreateRobotValues) => {
    setSaving(true);
    try {
      await warehouseAutomationApi.createRobot(values);
      toast.success("Warehouse robot created");
      setOpen(false);
      form.reset();
      loadRobots();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to create robot");
    } finally {
      setSaving(false);
    }
  };

  const handleAssignTask = async (id: string) => {
    const taskType = window.prompt("Enter task type (pick, place, transport, sort, inspect, charge):", "transport");
    if (!taskType) return;
    try {
      await warehouseAutomationApi.assignTask(id, { task_type: taskType });
      toast.success("Task assigned");
      loadRobots();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to assign task");
    }
  };

  const handleArchive = async (id: string) => {
    if (!window.confirm("Archive this robot?")) return;
    try {
      await warehouseAutomationApi.archiveRobot(id);
      toast.success("Robot archived");
      loadRobots();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to archive");
    }
  };

  if (loading) {
    return (
      <div className="p-6 space-y-6">
        <Toaster />
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <h2 className="text-2xl font-bold text-text">Warehouse Automation</h2>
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
          <h2 className="text-2xl font-bold text-text">Warehouse Automation</h2>
          <p className="text-sm text-text-muted mt-1">
            Manage warehouse robots and automation tasks for efficient fulfillment operations.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button onClick={() => setOpen(true)} size="sm" disabled={saving}>
            <Plus className="w-4 h-4 mr-2" /> New Robot
          </Button>
        </div>
      </div>

      {summary && (
        <div className="grid gap-4 md:grid-cols-3">
          <Card>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-text-muted">Total Robots</p>
                <h3 className="text-2xl font-bold text-text">{summary.total_robots}</h3>
              </div>
              <Robot className="w-8 h-8 text-primary-600" />
            </div>
          </Card>
          <Card>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-text-muted">Active Robots</p>
                <h3 className="text-2xl font-bold text-success">{summary.active_robots}</h3>
              </div>
              <Cpu className="w-8 h-8 text-success-600" />
            </div>
          </Card>
          <Card>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-text-muted">Tasks Completed</p>
                <h3 className="text-2xl font-bold text-text">{summary.total_tasks_completed}</h3>
              </div>
              <Package className="w-8 h-8 text-info-600" />
            </div>
          </Card>
        </div>
      )}

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
            className="border border-input bg-background px-3 py-2 text-sm rounded-md focus:ring-1 focus:ring-ring"
          >
            <option value="all">All Status</option>
            <option value="idle">Idle</option>
            <option value="active">Active</option>
            <option value="charging">Charging</option>
            <option value="maintenance">Maintenance</option>
            <option value="error">Error</option>
            <option value="offline">Offline</option>
          </select>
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
        </div>
      </div>

      {robots.length === 0 ? (
        <EmptyState
          icon={<Robot className="w-8 h-8 text-text-light" />}
          title="No warehouse robots found"
          description="Register your first warehouse robot to begin automating fulfillment tasks."
          actionLabel="Register Robot"
          onAction={() => setOpen(true)}
        />
      ) : (
        <div className="space-y-2">
          {robots.map((r) => (
            <Card key={r.id} className="hover:shadow-md transition-shadow cursor-pointer">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="font-semibold text-text">{r.robot_name}</h3>
                    <Badge variant={STATUS_BADGE[r.status] || "secondary"} size="sm">
                      {r.status}
                    </Badge>
                  </div>
                  <p className="text-sm text-text-muted truncate">{r.robot_type} • {r.warehouse_name || "No warehouse"}</p>
                  <div className="flex items-center gap-4 text-xs text-text-muted mt-2">
                    <span>ID: {r.robot_id}</span>
                    <span>Battery: {r.battery_level?.toFixed(0) || "0"}%</span>
                    <span>Tasks: {r.total_tasks_completed} done</span>
                    <span>Distance: {r.total_distance_traveled?.toFixed(0) || "0"} m</span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Button size="sm" variant="outline" onClick={(e) => { e.stopPropagation(); handleAssignTask(r.id); }}>
                    Assign Task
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

      {totalPages > 1 && (
        <div className="mt-4 flex justify-end">
          <Pagination currentPage={page} totalPages={totalPages} onPageChange={setPage} />
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Register Warehouse Robot</DialogTitle>
            <DialogDescription>
              Register a new warehouse robot for automated fulfillment and task execution.
            </DialogDescription>
          </DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(handleCreate)} className="space-y-4">
              <FormField
                control={form.control}
                name="robot_id"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Robot ID</FormLabel>
                    <FormControl {...field} />
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="robot_name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Robot Name</FormLabel>
                    <FormControl {...field} />
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="robot_type"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Robot Type</FormLabel>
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
                name="warehouse_id"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Warehouse ID</FormLabel>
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
                  {saving ? "Creating..." : "Register Robot"}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
