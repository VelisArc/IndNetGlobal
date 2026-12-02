"use client";

import React, { useEffect, useState } from "react";
import { Plus, Search, RefreshCw, Archive, Wifi, Smartphone, Network } from "lucide-react";
import { iotEdgeApi } from "@/lib/new-modules-api";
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

const createDeviceSchema = z.object({
  device_id: z.string().min(1, "Device ID is required"),
  device_name: z.string().min(1, "Device name is required"),
  device_type: z.string(),
  facility_id: z.string().optional(),
  facility_name: z.string().optional(),
});

type CreateDeviceValues = z.infer<typeof createDeviceSchema>;

const STATUS_BADGE: Record<string, string> = {
  online: "success",
  offline: "muted",
  maintenance: "warning",
  error: "destructive",
  decommissioned: "muted",
};

const TYPE_OPTIONS = ["sensor", "actuator", "gateway", "controller", "camera", "rfid_reader", "weigh_scale", "thermostat", "meter", "plc"];

export default function IoTEdgePage() {
  const [devices, setDevices] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [summary, setSummary] = useState<any>(null);

  const form = useForm<CreateDeviceValues>({
    resolver: zodResolver(createDeviceSchema),
    defaultValues: { device_id: "", device_name: "", device_type: "sensor", facility_id: "", facility_name: "" },
  });

  const loadDevices = async () => {
    setLoading(true);
    try {
      const res = await iotEdgeApi.listDevices({
        status: statusFilter === "all" ? undefined : statusFilter,
        device_type: typeFilter === "all" ? undefined : typeFilter,
        page,
        limit: 20,
      });
      setDevices(res.data.devices);
      setTotalPages(res.data.totalPages);
      setTotal(res.data.total);
    } catch {
      setDevices([]);
    } finally {
      setLoading(false);
    }
  };

  const loadSummary = async () => {
    try {
      const res = await iotEdgeApi.getSummary();
      setSummary(res.data);
    } catch {}
  };

  useEffect(() => {
    loadDevices();
    loadSummary();
  }, [page, statusFilter, typeFilter]);

  const handleCreate = async (values: CreateDeviceValues) => {
    setSaving(true);
    try {
      await iotEdgeApi.createDevice(values);
      toast.success("IoT device created");
      setOpen(false);
      form.reset();
      loadDevices();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to create device");
    } finally {
      setSaving(false);
    }
  };

  const handleArchive = async (id: string) => {
    if (!window.confirm("Archive this device?")) return;
    try {
      await iotEdgeApi.archiveDevice(id);
      toast.success("Device archived");
      loadDevices();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to archive");
    }
  };

  const handleMaintenance = async (id: string, maintenance: boolean) => {
    try {
      await iotEdgeApi.setMaintenance(id, { maintenance });
      toast.success(`Device ${maintenance ? "set to maintenance" : "returned to service"}`);
      loadDevices();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to update maintenance");
    }
  };

  if (loading) {
    return (
      <div className="p-6 space-y-6">
        <Toaster />
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <h2 className="text-2xl font-bold text-text">IoT Edge</h2>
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
          <h2 className="text-2xl font-bold text-text">IoT Edge</h2>
          <p className="text-sm text-text-muted mt-1">
            Monitor and manage IoT devices across facilities with real-time telemetry and edge computing.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button onClick={() => setOpen(true)} size="sm" disabled={saving}>
            <Plus className="w-4 h-4 mr-2" /> New Device
          </Button>
        </div>
      </div>

      {summary && (
        <div className="grid gap-4 md:grid-cols-3">
          <Card>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-text-muted">Total Devices</p>
                <h3 className="text-2xl font-bold text-text">{summary.total_devices}</h3>
              </div>
              <Network className="w-8 h-8 text-primary-600" />
            </div>
          </Card>
          <Card>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-text-muted">Online Devices</p>
                <h3 className="text-2xl font-bold text-success">{summary.online_devices}</h3>
              </div>
              <Wifi className="w-8 h-8 text-success-600" />
            </div>
          </Card>
          <Card>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-text-muted">Connectivity Rate</p>
                <h3 className="text-2xl font-bold text-text">{summary.connectivity_rate?.toFixed(0) || "0"}%</h3>
              </div>
              <Smartphone className="w-8 h-8 text-info-600" />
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
            <option value="online">Online</option>
            <option value="offline">Offline</option>
            <option value="maintenance">Maintenance</option>
            <option value="error">Error</option>
            <option value="decommissioned">Decommissioned</option>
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

      {devices.length === 0 ? (
        <EmptyState
          icon={<Network className="w-8 h-8 text-text-light" />}
          title="No IoT devices found"
          description="Register your first IoT device to begin monitoring telemetry and edge data."
          actionLabel="Register Device"
          onAction={() => setOpen(true)}
        />
      ) : (
        <div className="space-y-2">
          {devices.map((d) => (
            <Card key={d.id} className="hover:shadow-md transition-shadow cursor-pointer">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="font-semibold text-text">{d.device_name}</h3>
                    <Badge variant={STATUS_BADGE[d.status] || "secondary"} size="sm">
                      {d.status}
                    </Badge>
                  </div>
                  <p className="text-sm text-text-muted truncate">{d.device_type} • {d.facility_name || "No facility"}</p>
                  <div className="flex items-center gap-4 text-xs text-text-muted mt-2">
                    <span>ID: {d.device_id}</span>
                    <span>IP: {d.ip_address || "N/A"}</span>
                    <span>Last seen: {d.last_seen_at ? new Date(d.last_seen_at).toLocaleDateString() : "Never"}</span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => handleMaintenance(d.id, d.status !== "maintenance")}
                  >
                    {d.status === "maintenance" ? "Return to Service" : "Set Maintenance"}
                  </Button>
                  <Button size="sm" variant="outline" onClick={(e) => { e.stopPropagation(); handleArchive(d.id); }}>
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
            <DialogTitle>Register IoT Device</DialogTitle>
            <DialogDescription>
              Register a new IoT device for monitoring and telemetry ingestion.
            </DialogDescription>
          </DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(handleCreate)} className="space-y-4">
              <FormField
                control={form.control}
                name="device_id"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Device ID</FormLabel>
                    <FormControl {...field} />
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="device_name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Device Name</FormLabel>
                    <FormControl {...field} />
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="device_type"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Device Type</FormLabel>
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
                name="facility_id"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Facility ID</FormLabel>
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
                  {saving ? "Creating..." : "Register Device"}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
