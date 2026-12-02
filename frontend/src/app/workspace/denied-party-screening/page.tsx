"use client";

import React, { useEffect, useState } from "react";
import { Plus, Search, RefreshCw, ShieldAlert, Users, FileText, BarChart3 } from '@/components/icons/lucide-fallback';
import { deniedPartyScreeningApi } from "@/lib/new-modules-api";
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

const createListSchema = z.object({
  name: z.string().min(1, "List name is required"),
  description: z.string().min(1, "Description is required"),
  list_type: z.string().min(1, "List type is required"),
  source: z.string().min(1, "Source is required"),
});

type CreateListValues = z.infer<typeof createListSchema>;

const STATUS_BADGE: Record<string, string> = {
  active: "success",
  inactive: "secondary",
  draft: "secondary",
};

const LIST_TYPES = ["denied_party", "restricted_party", "watch_list", "sanctions_list", "pep_list", "adverse_media"];
const SOURCES = ["ofac", "un", "eu", "uk", "india", "interpol", "custom"];

export default function DeniedPartyScreeningPage() {
  const [lists, setLists] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState<any>(null);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const form = useForm<CreateListValues>({
    resolver: zodResolver(createListSchema),
    defaultValues: { name: "", description: "", list_type: "denied_party", source: "custom" },
  });

  const loadLists = async () => {
    setLoading(true);
    try {
      const res = await deniedPartyScreeningApi.listLists({ page: 1, limit: 20 });
      setLists(res.data.lists);
    } catch {
      setLists([]);
    } finally {
      setLoading(false);
    }
  };

  const loadStats = async () => {
    try {
      const res = await deniedPartyScreeningApi.getStats();
      setStats(res.data);
    } catch {}
  };

  useEffect(() => {
    loadLists();
    loadStats();
  }, []);

  const handleCreate = async (values: CreateListValues) => {
    setSaving(true);
    try {
      await deniedPartyScreeningApi.createList(values);
      toast.success("Denied party list created");
      setOpen(false);
      form.reset();
      loadLists();
      loadStats();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to create list");
    } finally {
      setSaving(false);
    }
  };

  const handleScreen = async () => {
    try {
      await deniedPartyScreeningApi.screenEntity({
        screening_type: "customer",
        entity_name: "Test Entity",
      });
      toast.success("Screening completed");
      loadStats();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to screen entity");
    }
  };

  if (loading) {
    return (
      <div className="p-6 space-y-6">
        <Toaster />
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <h2 className="text-2xl font-bold text-text">Denied Party Screening</h2>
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
          <h2 className="text-2xl font-bold text-text">Denied Party Screening</h2>
          <p className="text-sm text-text-muted mt-1">
            Screen customers, suppliers, and partners against global denied party and sanctions lists.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button onClick={() => setOpen(true)} size="sm" disabled={saving}>
            <Plus className="w-4 h-4 mr-2" /> New List
          </Button>
        </div>
      </div>

      {stats && (
        <div className="grid gap-4 md:grid-cols-4">
          <Card>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-text-muted">Total Lists</p>
                <h3 className="text-2xl font-bold text-text">{stats.total_lists}</h3>
              </div>
              <ShieldAlert className="w-8 h-8 text-primary-600" />
            </div>
          </Card>
          <Card>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-text-muted">Total Entries</p>
                <h3 className="text-2xl font-bold text-text">{stats.total_entries}</h3>
              </div>
              <Users className="w-8 h-8 text-info-600" />
            </div>
          </Card>
          <Card>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-text-muted">Total Screenings</p>
                <h3 className="text-2xl font-bold text-text">{stats.total_screenings}</h3>
              </div>
              <FileText className="w-8 h-8 text-info-600" />
            </div>
          </Card>
          <Card>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-text-muted">Pending Reviews</p>
                <h3 className="text-2xl font-bold text-warning">{stats.pending_reviews}</h3>
              </div>
              <BarChart3 className="w-8 h-8 text-warning-600" />
            </div>
          </Card>
        </div>
      )}

      <div className="flex items-center gap-4">
        <select className="border border-input bg-background px-3 py-2 text-sm rounded-md focus:ring-1 focus:ring-ring">
          <option value="all">All Status</option>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
        </select>
        <Button size="sm" variant="outline" onClick={loadLists}>
          <RefreshCw className="w-4 h-4 mr-2" /> Refresh
        </Button>
      </div>

      {lists.length === 0 ? (
        <EmptyState
          icon={<ShieldAlert className="w-8 h-8 text-text-light" />}
          title="No denied party lists found"
          description="Create your first list to begin screening entities against global compliance lists."
          actionLabel="Create List"
          onAction={() => setOpen(true)}
        />
      ) : (
        <div className="space-y-2">
          {lists.map((l) => (
            <Card key={l.id} className="hover:shadow-md transition-shadow">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="font-semibold text-text">{l.name}</h3>
                    <Badge variant={STATUS_BADGE[l.status] || "secondary"} size="sm">
                      {l.status}
                    </Badge>
                  </div>
                  <p className="text-sm text-text-muted truncate">{l.list_type} • {l.source}</p>
                  <div className="flex items-center gap-4 text-xs text-text-muted mt-2">
                    <span>{l.entry_count} entries</span>
                    <span>ID: {l.list_id}</span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Button size="sm" variant="outline" asChild>
                    <a href={`/workspace/denied-party-screening/lists/${l.id}`}>View</a>
                  </Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      <div className="mt-4">
        <Button size="sm" variant="outline" onClick={handleScreen}>
          <ShieldAlert className="w-4 h-4 mr-2" /> Quick Screen Entity
        </Button>
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create Denied Party List</DialogTitle>
            <DialogDescription>
              Create a denied party or sanctions list for screening entities.
            </DialogDescription>
          </DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(handleCreate)} className="space-y-4">
              <FormField
                control={form.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>List Name</FormLabel>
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
                name="list_type"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>List Type</FormLabel>
                    <FormControl as="select" {...field}>
                      {LIST_TYPES.map((t) => (
                        <option key={t} value={t}>{t.replace("_", " ").toUpperCase()}</option>
                      ))}
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="source"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Source</FormLabel>
                    <FormControl as="select" {...field}>
                      {SOURCES.map((s) => (
                        <option key={s} value={s}>{s.toUpperCase()}</option>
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
                  {saving ? "Creating..." : "Create List"}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
