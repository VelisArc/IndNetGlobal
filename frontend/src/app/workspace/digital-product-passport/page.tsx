"use client";

import React, { useEffect, useState } from "react";
import { Plus, Search, RefreshCw, Archive, FileText, ShieldAlert } from '@/components/icons/lucide-fallback';
import { digitalProductPassportApi } from "@/lib/new-modules-api";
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

const createPassportSchema = z.object({
  passport_number: z.string().min(4, "Passport number must be at least 4 characters"),
  product_name: z.string().min(2, "Product name is required"),
  product_category: z.string().min(1, "Product category is required"),
  gtin: z.string().optional(),
  model_number: z.string().optional(),
  serial_number: z.string().optional(),
  manufacturer_name: z.string().optional(),
  facility_location: z.string().optional(),
  country_of_origin: z.string().optional(),
  compliance_frameworks: z.string().optional(),
  recycled_content_pct: z.string().optional(),
  carbon_footprint_kgco2e: z.string().optional(),
  durability_score: z.string().optional(),
  repairability_score: z.string().optional(),
  recyclability_score: z.string().optional(),
  valid_until: z.string().optional(),
});

type CreatePassportValues = z.infer<typeof createPassportSchema>;

const CATEGORY_LABELS: Record<string, string> = {
  electronics: "Electronics",
  textiles: "Textiles & Apparel",
  battery: "Batteries",
  furniture: "Furniture",
  toys: "Toys",
  chemicals: "Chemicals",
  construction: "Construction",
  tyres: "Tyres",
  mattresses: "Mattresses",
  other: "Other",
};

const STATUS_BADGE: Record<string, string> = {
  draft: "secondary",
  active: "success",
  suspended: "warning",
  archived: "destructive",
};

export default function DigitalProductPassportPage() {
  const [passports, setPassports] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [summary, setSummary] = useState<any>(null);

  const form = useForm<CreatePassportValues>({
    resolver: zodResolver(createPassportSchema),
    defaultValues: {
      passport_number: "",
      product_name: "",
      product_category: "",
      gtin: "",
      model_number: "",
      serial_number: "",
      manufacturer_name: "",
      facility_location: "",
      country_of_origin: "",
      compliance_frameworks: "",
      recycled_content_pct: "",
      carbon_footprint_kgco2e: "",
      durability_score: "",
      repairability_score: "",
      recyclability_score: "",
      valid_until: "",
    },
  });

  const loadPassports = async () => {
    setLoading(true);
    try {
      const res = await digitalProductPassportApi.listPassports({
        status: statusFilter === "all" ? undefined : statusFilter,
        category: categoryFilter === "all" ? undefined : categoryFilter,
        page,
        limit: 20,
      });
      setPassports(res.data.passports);
      setTotalPages(res.data.total_pages);
      setTotal(res.data.total);
    } catch {
      setPassports([]);
    } finally {
      setLoading(false);
    }
  };

  const loadSummary = async () => {
    try {
      const s = await digitalProductPassportApi.getSummary();
      setSummary(s.data);
    } catch {}
  };

  useEffect(() => {
    loadPassports();
    loadSummary();
  }, [page, statusFilter, categoryFilter]);

  const handleCreate = async (values: CreatePassportValues) => {
    setSaving(true);
    try {
      const frameworks = values.compliance_frameworks
        ? values.compliance_frameworks.split(",").map((s) => s.trim()).filter(Boolean)
        : [];
      await digitalProductPassportApi.createPassport({
        passport_number: values.passport_number,
        product_name: values.product_name,
        product_category: values.product_category,
        gtin: values.gtin || undefined,
        model_number: values.model_number || undefined,
        serial_number: values.serial_number || undefined,
        manufacturer_name: values.manufacturer_name || undefined,
        facility_location: values.facility_location || undefined,
        country_of_origin: values.country_of_origin || undefined,
        compliance_frameworks: frameworks,
        recycled_content_pct: values.recycled_content_pct ? Number(values.recycled_content_pct) : undefined,
        carbon_footprint_kgco2e: values.carbon_footprint_kgco2e ? Number(values.carbon_footprint_kgco2e) : undefined,
        durability_score: values.durability_score ? Number(values.durability_score) : undefined,
        repairability_score: values.repairability_score ? Number(values.repairability_score) : undefined,
        recyclability_score: values.recyclability_score ? Number(values.recyclability_score) : undefined,
        valid_until: values.valid_until || undefined,
      });
      toast.success("Digital Product Passport created");
      setOpen(false);
      form.reset();
      loadPassports();
      loadSummary();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to create passport");
    } finally {
      setSaving(false);
    }
  };

  const handleActivate = async (id: string) => {
    try {
      await digitalProductPassportApi.activatePassport(id);
      toast.success("Passport activated");
      loadPassports();
      loadSummary();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to activate passport");
    }
  };

  const handleArchive = async (id: string) => {
    if (!window.confirm("Archive this passport?")) return;
    try {
      await digitalProductPassportApi.archivePassport(id);
      toast.success("Passport archived");
      loadPassports();
      loadSummary();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to archive passport");
    }
  };

  const handleGenerateUrl = async (id: string) => {
    try {
      const res = await digitalProductPassportApi.generateDppUrl(id);
      toast.success("DPP URL generated");
      window.open(res.data.passport_url, "_blank");
      loadPassports();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to generate DPP URL");
    }
  };

  if (loading) {
    return (
      <div className="p-6 space-y-6">
        <Toaster />
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <h2 className="text-2xl font-bold text-text">Digital Product Passport</h2>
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
          <h2 className="text-2xl font-bold text-text">Digital Product Passport</h2>
          <p className="text-sm text-text-muted mt-1">
            EU ESPR / Battery Regulation compliant product passports with lifecycle tracking and DPP URL generation.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button onClick={() => setOpen(true)} size="sm" disabled={saving}>
            <Plus className="w-4 h-4 mr-2" /> New Passport
          </Button>
        </div>
      </div>

      {summary && (
        <div className="grid gap-4 md:grid-cols-3">
          <Card>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-text-muted">Total Passports</p>
                <h3 className="text-2xl font-bold text-text">{summary.total}</h3>
              </div>
              <FileText className="w-8 h-8 text-info-600" />
            </div>
          </Card>
          <Card>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-text-muted">Active Passports</p>
                <h3 className="text-2xl font-bold text-success">{summary.active}</h3>
              </div>
              <ShieldAlert className="w-8 h-8 text-success" />
            </div>
          </Card>
          <Card>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-text-muted">Draft Passports</p>
                <h3 className="text-2xl font-bold text-warning">{summary.drafts}</h3>
              </div>
              <RefreshCw className="w-8 h-8 text-warning" />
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
          <option value="active">Active</option>
          <option value="suspended">Suspended</option>
          <option value="archived">Archived</option>
        </select>
        <select
          value={categoryFilter}
          onChange={(e) => { setCategoryFilter(e.target.value); setPage(1); }}
          className="border border-input bg-background px-3 py-2 text-sm rounded-md focus:ring-1 focus:ring-ring"
        >
          <option value="all">All Categories</option>
          <option value="electronics">Electronics</option>
          <option value="textiles">Textiles</option>
          <option value="battery">Battery</option>
          <option value="furniture">Furniture</option>
          <option value="toys">Toys</option>
          <option value="chemicals">Chemicals</option>
          <option value="construction">Construction</option>
          <option value="tyres">Tyres</option>
          <option value="mattresses">Mattresses</option>
          <option value="other">Other</option>
        </select>
        <Input
          placeholder="Search passports..."
          className="border border-input bg-background px-3 py-2 text-sm rounded-md focus:ring-1 focus:ring-ring"
        />
        <Button size="sm" onClick={() => { setPage(1); loadPassports(); }}>
          <RefreshCw className="w-3 h-3 mr-2" /> Refresh
        </Button>
      </div>

      {passports.length === 0 ? (
        <EmptyState
          icon={<FileText className="w-8 h-8 text-text-light" />}
          title="No digital product passports found"
          description="Create your first product passport to begin EU ESPR compliance tracking."
          actionLabel="Create Passport"
          onAction={() => setOpen(true)}
        />
      ) : (
        <div className="space-y-2">
          {passports.map((p) => (
            <Card key={p.id} className="hover:shadow-md transition-shadow cursor-pointer">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="font-semibold text-text">{p.product_name}</h3>
                    <Badge variant={STATUS_BADGE[p.status] || "secondary"} size="sm">
                      {p.status}
                    </Badge>
                  </div>
                  <p className="text-sm text-text-muted truncate">Passport: {p.passport_number}</p>
                  <div className="flex items-center gap-4 text-xs text-text-muted mt-2">
                    <span>{CATEGORY_LABELS[p.product_category] || p.product_category}</span>
                    <span>{p.carbon_footprint_kgco2e?.toFixed(1) || "0"} kg CO2e</span>
                    <span>{new Date(p.created_at).toLocaleDateString()}</span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Button size="sm" variant="outline" onClick={(e) => { e.stopPropagation(); handleGenerateUrl(p.id); }}>
                    <FileText className="w-3 h-3 mr-1" /> URL
                  </Button>
                  <Button size="sm" variant="outline" onClick={(e) => { e.stopPropagation(); handleActivate(p.id); }}>
                    Activate
                  </Button>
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
          Showing passports {((page - 1) * 20) + 1}-{Math.min(page * 20, total)} of {total}
        </div>
        <Pagination page={page} totalPages={totalPages} onPageChange={setPage} />
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create Digital Product Passport</DialogTitle>
            <DialogDescription>Register a new product passport for EU ESPR / Battery Regulation compliance.</DialogDescription>
          </DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(handleCreate)} className="space-y-4">
              <FormField
                control={form.control}
                name="passport_number"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Passport Number</FormLabel>
                    <FormControl {...field} />
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="product_name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Product Name</FormLabel>
                    <FormControl {...field} />
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="product_category"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Product Category</FormLabel>
                    <FormControl {...field} />
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="gtin"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>GTIN</FormLabel>
                    <FormControl {...field} />
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="manufacturer_name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Manufacturer</FormLabel>
                    <FormControl {...field} />
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="country_of_origin"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Country of Origin (ISO-2)</FormLabel>
                    <FormControl {...field} />
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="compliance_frameworks"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Compliance Frameworks (comma-separated)</FormLabel>
                    <FormControl {...field} placeholder="ESPR, Battery-Reg, REACH, RoHS" />
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="carbon_footprint_kgco2e"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Carbon Footprint (kg CO2e)</FormLabel>
                    <FormControl {...field} type="number" />
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="recycled_content_pct"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Recycled Content (%)</FormLabel>
                    <FormControl {...field} type="number" />
                    <FormMessage />
                  </FormItem>
                )}
              />
              <DialogFooter>
                <Button type="button" onClick={() => { setOpen(false); form.reset(); }}>Cancel</Button>
                <Button type="submit" disabled={saving}>
                  Create Passport
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
