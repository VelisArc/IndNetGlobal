"use client";

import React, { useEffect, useState } from "react";
import { Plus, Search, RefreshCw, Code, Terminal, Key, BarChart3 } from '@/components/icons/lucide-fallback';
import { apiDeveloperPortalApi } from "@/lib/new-modules-api";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { Toaster, toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import * as z from "zod";

const createSpecSchema = z.object({
  name: z.string().min(1, "Specification name is required"),
  description: z.string().min(1, "Description is required"),
  version: z.string().optional(),
});

type CreateSpecValues = z.infer<typeof createSpecSchema>;

const STATUS_BADGE: Record<string, string> = {
  draft: "secondary",
  published: "success",
  deprecated: "warning",
  archived: "secondary",
};

export default function ApiDeveloperPortalPage() {
  const [specs, setSpecs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState<any>(null);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const form = useForm<CreateSpecValues>({
    resolver: zodResolver(createSpecSchema),
    defaultValues: { name: "", description: "", version: "1.0.0" },
  });

  const loadSpecs = async () => {
    setLoading(true);
    try {
      const res = await apiDeveloperPortalApi.listSpecifications({ page: 1, limit: 20 });
      setSpecs(res.data.specifications);
    } catch {
      setSpecs([]);
    } finally {
      setLoading(false);
    }
  };

  const loadStats = async () => {
    try {
      const res = await apiDeveloperPortalApi.getStats();
      setStats(res.data);
    } catch {}
  };

  useEffect(() => {
    loadSpecs();
    loadStats();
  }, []);

  const handleCreate = async (values: CreateSpecValues) => {
    setSaving(true);
    try {
      await apiDeveloperPortalApi.createSpecification({
        ...values,
        open_api_spec: { openapi: "3.0.0", info: { title: values.name, version: values.version }, paths: {} },
      });
      toast.success("API specification created");
      setOpen(false);
      form.reset();
      loadSpecs();
      loadStats();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to create specification");
    } finally {
      setSaving(false);
    }
  };

  const handlePublish = async (id: string) => {
    try {
      await apiDeveloperPortalApi.updateSpecification(id, { status: "published" });
      toast.success("Specification published");
      loadSpecs();
      loadStats();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to publish specification");
    }
  };

  if (loading) {
    return (
      <div className="p-6 space-y-6">
        <Toaster />
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <h2 className="text-2xl font-bold text-text">API Developer Portal</h2>
          <Skeleton className="w-48 h-10" />
        </div>
        <div className="grid gap-4 md:grid-cols-4">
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
          <h2 className="text-2xl font-bold text-text">API Developer Portal</h2>
          <p className="text-sm text-text-muted mt-1">
            Publish API specifications, manage developer keys, and test endpoints with the interactive console.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button onClick={() => setOpen(true)} size="sm" disabled={saving}>
            <Plus className="w-4 h-4 mr-2" /> New Specification
          </Button>
        </div>
      </div>

      {stats && (
        <div className="grid gap-4 md:grid-cols-4">
          <Card>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-text-muted">Total Specifications</p>
                <h3 className="text-2xl font-bold text-text">{stats.total_specifications}</h3>
              </div>
              <Code className="w-8 h-8 text-primary-600" />
            </div>
          </Card>
          <Card>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-text-muted">Published Specs</p>
                <h3 className="text-2xl font-bold text-success">{stats.published_specifications}</h3>
              </div>
              <Code className="w-8 h-8 text-success-600" />
            </div>
          </Card>
          <Card>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-text-muted">Developer Keys</p>
                <h3 className="text-2xl font-bold text-text">{stats.total_developer_keys}</h3>
              </div>
              <Key className="w-8 h-8 text-info-600" />
            </div>
          </Card>
          <Card>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-text-muted">Total Requests</p>
                <h3 className="text-2xl font-bold text-text">{stats.total_requests}</h3>
              </div>
              <BarChart3 className="w-8 h-8 text-info-600" />
            </div>
          </Card>
        </div>
      )}

      <div className="flex items-center gap-4">
        <select className="border border-input bg-background px-3 py-2 text-sm rounded-md focus:ring-1 focus:ring-ring">
          <option value="all">All Status</option>
          <option value="draft">Draft</option>
          <option value="published">Published</option>
          <option value="deprecated">Deprecated</option>
        </select>
        <Button size="sm" variant="outline" onClick={loadSpecs}>
          <RefreshCw className="w-4 h-4 mr-2" /> Refresh
        </Button>
      </div>

      {specs.length === 0 ? (
        <EmptyState
          icon={<Code className="w-8 h-8 text-text-light" />}
          title="No API specifications found"
          description="Publish your first API specification to begin managing developer integrations."
          actionLabel="Create Specification"
          onAction={() => setOpen(true)}
        />
      ) : (
        <div className="space-y-2">
          {specs.map((s) => (
            <Card key={s.id} className="hover:shadow-md transition-shadow">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="font-semibold text-text">{s.name}</h3>
                    <Badge variant={STATUS_BADGE[s.status] || "secondary"} size="sm">
                      {s.status}
                    </Badge>
                  </div>
                  <p className="text-sm text-text-muted truncate">v{s.version || "1.0.0"} • {s.total_endpoints} endpoints</p>
                  <div className="flex items-center gap-4 text-xs text-text-muted mt-2">
                    <span>ID: {s.spec_id}</span>
                    <span>{s.total_operations} operations</span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {s.status === "draft" && (
                    <Button size="sm" variant="outline" onClick={() => handlePublish(s.id)}>
                      Publish
                    </Button>
                  )}
                  <Button size="sm" variant="outline" asChild>
                    <a href={`/workspace/api-developer-portal/specs/${s.id}`}>View</a>
                  </Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create API Specification</DialogTitle>
            <DialogDescription>
              Define and publish a new OpenAPI specification for developer consumption.
            </DialogDescription>
          </DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(handleCreate)} className="space-y-4">
              <FormField
                control={form.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Specification Name</FormLabel>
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
                name="version"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Version</FormLabel>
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
                  {saving ? "Creating..." : "Create Specification"}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
