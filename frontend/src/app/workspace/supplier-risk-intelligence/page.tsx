"use client";

import React, { useEffect, useState } from "react";
import { Plus, Search, RefreshCw, Archive, AlertTriangle, ShieldAlert } from '@/components/icons/lucide-fallback';
import { supplierRiskIntelligenceApi } from "@/lib/new-modules-api";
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

const createAssessmentSchema = z.object({
  supplier_id: z.string().min(1, "Supplier ID is required"),
  supplier_name: z.string().min(1, "Supplier name is required"),
  assessment_date: z.string().optional(),
  next_review_date: z.string().optional(),
});

type CreateAssessmentValues = z.infer<typeof createAssessmentSchema>;

const RISK_LEVEL_BADGE: Record<string, string> = {
  critical: "destructive",
  high: "warning",
  medium: "warning",
  low: "secondary",
  minimal: "success",
};

export default function SupplierRiskIntelligencePage() {
  const [assessments, setAssessments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [riskFilter, setRiskFilter] = useState<string>("all");
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [summary, setSummary] = useState<any>(null);
  const [highRisk, setHighRisk] = useState<any>(null);

  const form = useForm<CreateAssessmentValues>({
    resolver: zodResolver(createAssessmentSchema),
    defaultValues: { supplier_id: "", supplier_name: "" },
  });

  const loadAssessments = async () => {
    setLoading(true);
    try {
      const res = await supplierRiskIntelligenceApi.listAssessments({
        risk_level: riskFilter === "all" ? undefined : riskFilter,
        page,
        limit: 20,
      });
      setAssessments(res.data.assessments);
      setTotalPages(res.data.totalPages);
      setTotal(res.data.total);
    } catch {
      setAssessments([]);
    } finally {
      setLoading(false);
    }
  };

  const loadSummary = async () => {
    try {
      const [s, h] = await Promise.all([
        supplierRiskIntelligenceApi.getSummary(),
        supplierRiskIntelligenceApi.getHighRiskSuppliers(),
      ]);
      setSummary(s.data);
      setHighRisk(h.data);
    } catch {}
  };

  useEffect(() => {
    loadAssessments();
    loadSummary();
  }, [page, riskFilter]);

  const handleCreate = async (values: CreateAssessmentValues) => {
    setSaving(true);
    try {
      await supplierRiskIntelligenceApi.createAssessment(values);
      toast.success("Supplier risk assessment created");
      setOpen(false);
      form.reset();
      loadAssessments();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to create assessment");
    } finally {
      setSaving(false);
    }
  };

  const handleCompute = async (id: string) => {
    try {
      await supplierRiskIntelligenceApi.computeRiskScore(id);
      toast.success("Risk score recomputed");
      loadAssessments();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to compute risk score");
    }
  };

  const handleArchive = async (id: string) => {
    if (!window.confirm("Archive this assessment?")) return;
    try {
      await supplierRiskIntelligenceApi.archiveAssessment(id);
      toast.success("Assessment archived");
      loadAssessments();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to archive");
    }
  };

  if (loading) {
    return (
      <div className="p-6 space-y-6">
        <Toaster />
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <h2 className="text-2xl font-bold text-text">Supplier Risk Intelligence</h2>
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
          <h2 className="text-2xl font-bold text-text">Supplier Risk Intelligence</h2>
          <p className="text-sm text-text-muted mt-1">
            Assess supplier risk across financial, operational, compliance, cybersecurity, and ESG dimensions.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button onClick={() => setOpen(true)} size="sm" disabled={saving}>
            <Plus className="w-4 h-4 mr-2" /> New Assessment
          </Button>
        </div>
      </div>

      {summary && (
        <div className="grid gap-4 md:grid-cols-3">
          <Card className="border-l-4 border-destructive">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-text-muted">Critical Risk Suppliers</p>
                <h3 className="text-2xl font-bold text-destructive">{summary.critical_count}</h3>
              </div>
              <ShieldAlert className="w-8 h-8 text-destructive" />
            </div>
          </Card>
          <Card>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-text-muted">High Risk Suppliers</p>
                <h3 className="text-2xl font-bold text-warning">{summary.high_count}</h3>
              </div>
              <AlertTriangle className="w-8 h-8 text-warning" />
            </div>
          </Card>
          <Card>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-text-muted">Average Risk Score</p>
                <h3 className="text-2xl font-bold text-text">{summary.average_risk_score?.toFixed(1) || "0"}</h3>
              </div>
              <RefreshCw className="w-8 h-8 text-info-600" />
            </div>
          </Card>
        </div>
      )}

      <div className="flex items-center gap-4">
        <select
          value={riskFilter}
          onChange={(e) => { setRiskFilter(e.target.value); setPage(1); }}
          className="border border-input bg-background px-3 py-2 text-sm rounded-md focus:ring-1 focus:ring-ring"
        >
          <option value="all">All Risk Levels</option>
          <option value="critical">Critical</option>
          <option value="high">High</option>
          <option value="medium">Medium</option>
          <option value="low">Low</option>
          <option value="minimal">Minimal</option>
        </select>
      </div>

      {assessments.length === 0 ? (
        <EmptyState
          icon={<ShieldAlert className="w-8 h-8 text-text-light" />}
          title="No supplier risk assessments found"
          description="Assess your first supplier to begin monitoring risk across your supply chain."
          actionLabel="Create Assessment"
          onAction={() => setOpen(true)}
        />
      ) : (
        <div className="space-y-2">
          {assessments.map((a) => (
            <Card key={a.id} className="hover:shadow-md transition-shadow cursor-pointer">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="font-semibold text-text">{a.supplier_name}</h3>
                    <Badge variant={RISK_LEVEL_BADGE[a.overall_risk_level] || "secondary"} size="sm">
                      {a.overall_risk_level}
                    </Badge>
                  </div>
                  <p className="text-sm text-text-muted truncate">Supplier ID: {a.supplier_id}</p>
                  <div className="flex items-center gap-4 text-xs text-text-muted mt-2">
                    <span>Score: {a.overall_risk_score?.toFixed(1) || "0"} / 100</span>
                    <span>Risk Factors: {a.risk_factors?.length || 0}</span>
                    <span>{new Date(a.created_at).toLocaleDateString()}</span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Button size="sm" variant="outline" onClick={(e) => { e.stopPropagation(); handleCompute(a.id); }}>
                    Recompute
                  </Button>
                  <Button size="sm" variant="outline" onClick={(e) => { e.stopPropagation(); handleArchive(a.id); }}>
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
            <DialogTitle>Create Supplier Risk Assessment</DialogTitle>
            <DialogDescription>
              Assess a supplier's risk profile across multiple risk dimensions.
            </DialogDescription>
          </DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(handleCreate)} className="space-y-4">
              <FormField
                control={form.control}
                name="supplier_id"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Supplier ID</FormLabel>
                    <FormControl {...field} />
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="supplier_name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Supplier Name</FormLabel>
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
                  {saving ? "Creating..." : "Create Assessment"}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
