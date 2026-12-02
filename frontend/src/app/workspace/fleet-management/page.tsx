"use client";

import React, { useEffect, useState } from "react";
import { Plus, Search, RefreshCw, Archive, Truck, MapPin, Wrench } from "lucide-react";
import { fleetManagementApi } from "@/lib/new-modules-api";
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

const createVehicleSchema = z.object({
  vehicle_id: z.string().min(1, "Vehicle ID is required"),
  vehicle_name: z.string().min(1, "Vehicle name is required"),
  vehicle_type: z.string(),
  license_plate: z.string().optional(),
  vin: z.string().optional(),
  make: z.string().optional(),
  model: z.string().optional(),
  year: z.string().optional(),
  purchase_cost: z.string().optional(),
});

type CreateVehicleValues = z.infer<typeof createVehicleSchema>;

const STATUS_BADGE: Record<string, string> = {
  active: "success",
  maintenance: "warning",
  idle: "muted",
  in_transit: "info",
  retired: "muted",
};

const TYPE_OPTIONS = ["truck", "van", "car", "motorcycle", "trailer", "specialty"];

export default function FleetManagementPage() {
  const [vehicles, setVehicles] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [summary, setSummary] = useState<any>(null);

  const form = useForm<CreateVehicleValues>({
    resolver: zodResolver(createVehicleSchema),
    defaultValues: { vehicle_id: "", vehicle_name: "", vehicle_type: "truck", license_plate: "", vin: "", make: "", model: "", year: "", purchase_cost: "" },
  });

  const loadVehicles = async () => {
    setLoading(true);
    try {
      const res = await fleetManagementApi.listVehicles({
        status: statusFilter === "all" ? undefined : statusFilter,
        vehicle_type: typeFilter === "all" ? undefined : typeFilter,
        page,
        limit: 20,
      });
      setVehicles(res.data.vehicles);
      setTotalPages(res.data.totalPages);
      setTotal(res.data.total);
    } catch {
      setVehicles([]);
    } finally {
      setLoading(false);
    }
  };

  const loadSummary = async () => {
    try {
      const res = await fleetManagementApi.getSummary();
      setSummary(res.data);
    } catch {}
  };

  useEffect(() => {
    loadVehicles();
    loadSummary();
  }, [page, statusFilter, typeFilter]);

  const handleCreate = async (values: CreateVehicleValues) => {
    setSaving(true);
    try {
      await fleetManagementApi.createVehicle({
        vehicle_id: values.vehicle_id,
        vehicle_name: values.vehicle_name,
        vehicle_type: values.vehicle_type,
        license_plate: values.license_plate || null,
        vin: values.vin || null,
        make: values.make || null,
        model: values.model || null,
        year: values.year ? parseInt(values.year) : null,
        purchase_cost: values.purchase_cost ? parseFloat(values.purchase_cost) : undefined,
      });
      toast.success("Fleet vehicle created");
      setOpen(false);
      form.reset();
      loadVehicles();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to create vehicle");
    } finally {
      setSaving(false);
    }
  };

  const handleArchive = async (id: string) => {
    if (!window.confirm("Retire this vehicle?")) return;
    try {
      await fleetManagementApi.archiveVehicle(id);
      toast.success("Vehicle retired");
      loadVehicles();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to retire vehicle");
    }
  };

  if (loading) {
    return (
      <div className="p-6 space-y-6">
        <Toaster />
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <h2 className="text-2xl font-bold text-text">Fleet Management</h2>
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
          <h2 className="text-2xl font-bold text-text">Fleet Management</h2>
          <p className="text-sm text-text-muted mt-1">
            Track and manage your vehicle fleet with location, maintenance, and utilization data.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button onClick={() => setOpen(true)} size="sm" disabled={saving}>
            <Plus className="w-4 h-4 mr-2" /> New Vehicle
          </Button>
        </div>
      </div>

      {summary && (
        <div className="grid gap-4 md:grid-cols-3">
          <Card>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-text-muted">Total Vehicles</p>
                <h3 className="text-2xl font-bold text-text">{summary.total_vehicles}</h3>
              </div>
              <Truck className="w-8 h-8 text-primary-600" />
            </div>
          </Card>
          <Card>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-text-muted">Active Vehicles</p>
                <h3 className="text-2xl font-bold text-success">{summary.active_vehicles}</h3>
              </div>
              <MapPin className="w-8 h-8 text-success-600" />
            </div>
          </Card>
          <Card>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-text-muted">Total Purchase Cost</p>
                <h3 className="text-2xl font-bold text-text">${summary.total_purchase_cost?.toLocaleString() || "0"}</h3>
              </div>
              <Wrench className="w-8 h-8 text-info-600" />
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
            <option value="active">Active</option>
            <option value="maintenance">Maintenance</option>
            <option value="idle">Idle</option>
            <option value="in_transit">In Transit</option>
            <option value="retired">Retired</option>
          </select>
          <select
            value={typeFilter}
            onChange={(e) => { setTypeFilter(e.target.value); setPage(1); }}
            className="border border-input bg-background px-3 py-2 text-sm rounded-md focus:ring-1 focus:ring-ring"
          >
            <option value="all">All Types</option>
            {TYPE_OPTIONS.map((t) => (
              <option key={t} value={t}>{t.charAt(0).toUpperCase() + t.slice(1)}</option>
            ))}
          </select>
        </div>
      </div>

      {vehicles.length === 0 ? (
        <EmptyState
          icon={<Truck className="w-8 h-8 text-text-light" />}
          title="No fleet vehicles found"
          description="Register your first vehicle to begin tracking fleet operations and maintenance."
          actionLabel="Register Vehicle"
          onAction={() => setOpen(true)}
        />
      ) : (
        <div className="space-y-2">
          {vehicles.map((v) => (
            <Card key={v.id} className="hover:shadow-md transition-shadow cursor-pointer">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="font-semibold text-text">{v.vehicle_name}</h3>
                    <Badge variant={STATUS_BADGE[v.status] || "secondary"} size="sm">
                      {v.status}
                    </Badge>
                  </div>
                  <p className="text-sm text-text-muted truncate">{v.vehicle_type} • {v.license_plate || "No plate"}</p>
                  <div className="flex items-center gap-4 text-xs text-text-muted mt-2">
                    <span>ID: {v.vehicle_id}</span>
                    <span>{v.make} {v.model} {v.year || ""}</span>
                    <span>Odometer: {v.odometer_reading?.toLocaleString() || "0"} mi</span>
                    <span>Next service: {v.next_service_due || "Not scheduled"}</span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Button size="sm" variant="outline" onClick={(e) => { e.stopPropagation(); handleArchive(v.id); }}>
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
            <DialogTitle>Register Fleet Vehicle</DialogTitle>
            <DialogDescription>
              Register a new vehicle for fleet tracking and maintenance management.
            </DialogDescription>
          </DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(handleCreate)} className="space-y-4">
              <FormField
                control={form.control}
                name="vehicle_id"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Vehicle ID</FormLabel>
                    <FormControl {...field} />
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="vehicle_name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Vehicle Name</FormLabel>
                    <FormControl {...field} />
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="vehicle_type"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Vehicle Type</FormLabel>
                    <FormControl as="select" {...field}>
                      {TYPE_OPTIONS.map((t) => (
                        <option key={t} value={t}>{t.charAt(0).toUpperCase() + t.slice(1)}</option>
                      ))}
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="license_plate"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>License Plate</FormLabel>
                    <FormControl {...field} />
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="purchase_cost"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Purchase Cost</FormLabel>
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
                  {saving ? "Creating..." : "Register Vehicle"}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
