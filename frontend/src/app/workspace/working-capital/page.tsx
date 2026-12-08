"use client";

import React, { useEffect, useState } from "react";
import { Plus, Search, RefreshCw, Archive, CreditCard, TrendingUp } from '@/components/icons/lucide-fallback';
import { workingCapitalApi } from "@/lib/new-modules-api";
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

const createProgramSchema = z.object({
  program_name: z.string().min(2, "Program name is required"),
  product_type: z.string().min(1, "Product type is required"),
  total_facility_amount: z.string().optional(),
  terms_and_conditions: z.string().optional(),
  start_date: z.string().optional(),
  maturity_date: z.string().optional(),
});

type CreateProgramValues = z.infer<typeof createProgramSchema>;

const STATUS_BADGE: Record<string, string> = {
  draft: "secondary",
  proposed: "info",
  approved: "success",
  active: "success",
  repaid: "secondary",
  defaulted: "destructive",
  archived: "destructive",
};

export default function WorkingCapitalPage() {
  const [programs, setPrograms] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [productFilter, setProductFilter] = useState<string>("all");
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [summary, setSummary] = useState<any>(null);

  const form = useForm<CreateProgramValues>({
    resolver: zodResolver(createProgramSchema),
    defaultValues: {
      program_name: "",
      product_type: "supply_chain_finance",
      total_facility_amount: "",
      terms_and_conditions: "",
      start_date: "",
      maturity_date: "",
    },
  });

  const loadPrograms = async () => {
    setLoading(true);
    try {
      const res = await workingCapitalApi.listPrograms({
        status: statusFilter === "all" ? undefined : statusFilter,
        product_type: productFilter === "all" ? undefined : productFilter,
        page,
        limit: 20,
      });
      setPrograms(res.data.programs);
      setTotalPages(res.data.total_pages);
      setTotal(res.data.total);
    } catch {
      setPrograms([]);
    } finally {
      setLoading(false);
    }
  };

  const loadSummary = async () => {
    try {
      const s = await workingCapitalApi.getSummary();
      setSummary(s.data);
    } catch {}
  };

  useEffect(() => {
    loadPrograms();
    loadSummary();
  }, [page, statusFilter, productFilter]);

  const handleCreate = async (values: CreateProgramValues) => {
    setSaving(true);
    try {
      await workingCapitalApi.createProgram({
        program_name: values.program_name,
        product_type: values.product_type,
        total_facility_amount: values.total_facility_amount ? Number(values.total_facility_amount) : undefined,
        terms_and_conditions: values.terms_and_conditions || undefined,
        start_date: values.start_date || undefined,
        maturity_date: values.maturity_date || undefined,
      });
      toast.success("Working capital program created");
      setOpen(false);
      form.reset();
      loadPrograms();
      loadSummary();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to create program");
    } finally {
      setSaving(false);
    }
  };

  const handleArchive = async (id: string) => {
    if (!window.confirm("Archive this program?")) return;
    try {
      await workingCapitalApi.archiveProgram(id);
      toast.success("Program archived");
      loadPrograms();
      loadSummary();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to archive program");
    }
  };

  if (loading) {
    return (
      <div className="p-6 space-y-6">
        <Toaster />
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <h2 className="text-2xl font-bold text-text">Working Capital & Reverse Factoring</h2>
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
          <h2 className="text-2xl font-bold text-text">Working Capital & Reverse Factoring</h2>
          <p className="text-sm text-text-muted mt-1">
            Supply chain finance, reverse factoring, early payment and inventory financing programs with tranche tracking.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button onClick={() => setOpen(true)} size="sm" disabled={saving}>
            <Plus className="w-4 h-4 mr-2" /> New Program
          </Button>
        </div>
      </div>

      {summary && (
        <div className="grid gap-4 md:grid-cols-3">
          <Card>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-text-muted">Programs</p>
                <h3 className="text-2xl font-bold text-text">{summary.total}</h3>
              </div>
              <CreditCard className="w-8 h-8 text-info-600" />
            </div>
          </Card>
          <Card>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-text-muted">Total Facility</p>
                <h3 className="text-2xl font-bold text-text">{summary.total_facility_amount?.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) || "0"}</h3>
              </div>
              <TrendingUp className="w-8 h-8 text-info-600" />
            </div>
          </Card>
          <Card>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-text-muted">Total Utilized</p>
                <h3 className="text-2xl font-bold text-success">{summary.total_utilized_amount?.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) || "0"}</h3>
              </div>
              <TrendingUp className="w-8 h-8 text-success" />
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
          <option value="proposed">Proposed</option>
          <option value="approved">Approved</option>
          <option value="active">Active</option>
          <option value="repaid">Repaid</option>
          <option value="defaulted">Defaulted</option>
          <option value="archived">Archived</option>
        </select>
        <select
          value={productFilter}
          onChange={(e) => { setProductFilter(e.target.value); setPage(1); }}
          className="border border-input bg-background px-3 py-2 text-sm rounded-md focus:ring-1 focus:ring-ring"
        >
          <option value="all">All Product Types</option>
          <option value="reverse_factoring">Reverse Factoring</option>
          <option value="supply_chain_finance">Supply Chain Finance</option>
          <option value="early_payment">Early Payment</option>
          <option value="inventory_financing">Inventory Financing</option>
          <option value="receivables_financing">Receivables Financing</option>
        </select>
        <Input
          placeholder="Search programs..."
          className="border border-input bg-background px-3 py-2 text-sm rounded-md focus:ring-1 focus:ring-ring"
        />
        <Button size="sm" onClick={() => { setPage(1); loadPrograms(); }}>
          <RefreshCw className="w-3 h-3 mr-2" /> Refresh
        </Button>
      </div>

      {programs.length === 0 ? (
        <EmptyState
          icon={<CreditCard className="w-8 h-8 text-text-light" />}
          title="No working capital programs found"
          description="Create your first supply chain finance or reverse factoring program to optimize working capital."
          actionLabel="Create Program"
          onAction={() => setOpen(true)}
        />
      ) : (
        <div className="space-y-2">
          {programs.map((p) => (
            <Card key={p.id} className="hover:shadow-md transition-shadow cursor-pointer">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="font-semibold text-text">{p.program_name}</h3>
                    <Badge variant={STATUS_BADGE[p.status] || "secondary"} size="sm">
                      {p.status}
                    </Badge>
                  </div>
                  <p className="text-sm text-text-muted truncate">Type: {p.product_type}</p>
                  <div className="flex items-center gap-4 text-xs text-text-muted mt-2">
                    <span>Facility: {p.total_facility_amount?.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) || "0"}</span>
                    <span>Utilized: {p.total_utilized_amount?.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) || "0"}</span>
                    <span>Discount: {p.average_discount_rate_pct?.toFixed(2) || "0"}%</span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Button size="sm" variant="outline" onClick={(e) => { e.stopPropagation(); handleArchive(p.id); }}>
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
          Showing programs {((page - 1) * 20) + 1}-{Math.min(page * 20, total)} of {total}
        </div>
        <Pagination page={page} totalPages={totalPages} onPageChange={setPage} />
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create Working Capital Program</DialogTitle>
            <DialogDescription>Register a new supply chain finance or reverse factoring program.</DialogDescription>
          </DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(handleCreate)} className="space-y-4">
              <FormField
                control={form.control}
                name="program_name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Program Name</FormLabel>
                    <FormControl {...field} />
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="product_type"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Product Type</FormLabel>
                    <FormControl {...field} />
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="total_facility_amount"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Total Facility Amount</FormLabel>
                    <FormControl {...field} type="number" />
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="terms_and_conditions"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Terms & Conditions</FormLabel>
                    <FormControl {...field} />
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="start_date"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Start Date</FormLabel>
                    <FormControl {...field} type="date" />
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="maturity_date"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Maturity Date</FormLabel>
                    <FormControl {...field} type="date" />
                    <FormMessage />
                  </FormItem>
                )}
              />
              <DialogFooter>
                <Button type="button" onClick={() => { setOpen(false); form.reset(); }}>Cancel</Button>
                <Button type="submit" disabled={saving}>
                  Create Program
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
