"use client";

import React, { useEffect, useState } from "react";
import { Plus, Search, RefreshCw, FileText, CheckCircle2, AlertCircle, Send } from '@/components/icons/lucide-fallback';
import { einvoicingComplianceApi } from "@/lib/new-modules-api";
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

const createDocumentSchema = z.object({
  invoice_number: z.string().min(1, "Invoice number is required"),
  invoice_type: z.string().min(1, "Invoice type is required"),
  invoice_format: z.string().min(1, "Invoice format is required"),
  invoice_date: z.string().min(1, "Invoice date is required"),
  total_amount: z.string().min(1, "Total amount is required"),
});

type CreateDocumentValues = z.infer<typeof createDocumentSchema>;

const STATUS_BADGE: Record<string, string> = {
  draft: "secondary",
  pending_validation: "warning",
  valid: "success",
  invalid: "destructive",
  warning: "warning",
  transmitted: "secondary",
  acknowledged: "secondary",
  rejected: "destructive",
  error: "destructive",
};

const INVOICE_TYPES = ["invoice", "credit_note", "debit_note", "proforma", "self_billed"];
const INVOICE_FORMATS = ["peppol_bis", "peppol_billing", "gst_inv_01", "gst_inv_02", "ubl_2_1", "edifact", "json"];

export default function EinvoicingCompliancePage() {
  const [documents, setDocuments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState<any>(null);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const form = useForm<CreateDocumentValues>({
    resolver: zodResolver(createDocumentSchema),
    defaultValues: { invoice_number: "", invoice_type: "invoice", invoice_format: "gst_inv_01", invoice_date: new Date().toISOString().split("T")[0], total_amount: "0" },
  });

  const loadDocuments = async () => {
    setLoading(true);
    try {
      const res = await einvoicingComplianceApi.listDocuments({ page: 1, limit: 20 });
      setDocuments(res.data.documents);
    } catch {
      setDocuments([]);
    } finally {
      setLoading(false);
    }
  };

  const loadStats = async () => {
    try {
      const res = await einvoicingComplianceApi.getStats();
      setStats(res.data);
    } catch {}
  };

  useEffect(() => {
    loadDocuments();
    loadStats();
  }, []);

  const handleCreate = async (values: CreateDocumentValues) => {
    setSaving(true);
    try {
      await einvoicingComplianceApi.createDocument({
        ...values,
        total_amount: parseFloat(values.total_amount),
        subtotal: parseFloat(values.total_amount),
        items: [],
        supplier: {},
        customer: {},
        invoice_date: new Date(values.invoice_date),
      });
      toast.success("E-invoice document created");
      setOpen(false);
      form.reset();
      loadDocuments();
      loadStats();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to create document");
    } finally {
      setSaving(false);
    }
  };

  const handleValidate = async (id: string) => {
    try {
      await einvoicingComplianceApi.validateDocument(id);
      toast.success("Document validated");
      loadDocuments();
      loadStats();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to validate document");
    }
  };

  const handleTransmit = async (id: string) => {
    try {
      await einvoicingComplianceApi.transmitDocument(id, { channel: "peppol" });
      toast.success("Document transmitted");
      loadDocuments();
      loadStats();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to transmit document");
    }
  };

  if (loading) {
    return (
      <div className="p-6 space-y-6">
        <Toaster />
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <h2 className="text-2xl font-bold text-text">E-Invoicing Compliance</h2>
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
          <h2 className="text-2xl font-bold text-text">E-Invoicing Compliance</h2>
          <p className="text-sm text-text-muted mt-1">
            Create, validate, and transmit GST-compliant e-invoices with IRN generation and Peppol integration.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button onClick={() => setOpen(true)} size="sm" disabled={saving}>
            <Plus className="w-4 h-4 mr-2" /> New Document
          </Button>
        </div>
      </div>

      {stats && (
        <div className="grid gap-4 md:grid-cols-4">
          <Card>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-text-muted">Total Documents</p>
                <h3 className="text-2xl font-bold text-text">{stats.total_documents}</h3>
              </div>
              <FileText className="w-8 h-8 text-primary-600" />
            </div>
          </Card>
          <Card>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-text-muted">Valid Documents</p>
                <h3 className="text-2xl font-bold text-success">{stats.valid_documents}</h3>
              </div>
              <CheckCircle2 className="w-8 h-8 text-success-600" />
            </div>
          </Card>
          <Card>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-text-muted">IRN Generated</p>
                <h3 className="text-2xl font-bold text-text">{stats.total_irn_generated}</h3>
              </div>
              <Send className="w-8 h-8 text-info-600" />
            </div>
          </Card>
          <Card>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-text-muted">Invalid Documents</p>
                <h3 className="text-2xl font-bold text-destructive">{stats.invalid_documents}</h3>
              </div>
              <AlertCircle className="w-8 h-8 text-destructive-600" />
            </div>
          </Card>
        </div>
      )}

      <div className="flex items-center gap-4">
        <select className="border border-input bg-background px-3 py-2 text-sm rounded-md focus:ring-1 focus:ring-ring">
          <option value="all">All Status</option>
          <option value="draft">Draft</option>
          <option value="valid">Valid</option>
          <option value="invalid">Invalid</option>
          <option value="transmitted">Transmitted</option>
        </select>
        <Button size="sm" variant="outline" onClick={loadDocuments}>
          <RefreshCw className="w-4 h-4 mr-2" /> Refresh
        </Button>
      </div>

      {documents.length === 0 ? (
        <EmptyState
          icon={<FileText className="w-8 h-8 text-text-light" />}
          title="No e-invoice documents found"
          description="Create your first e-invoice document to begin GST-compliant invoicing."
          actionLabel="Create Document"
          onAction={() => setOpen(true)}
        />
      ) : (
        <div className="space-y-2">
          {documents.map((d) => (
            <Card key={d.id} className="hover:shadow-md transition-shadow">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="font-semibold text-text">{d.invoice_number}</h3>
                    <Badge variant={STATUS_BADGE[d.compliance_status] || "secondary"} size="sm">
                      {d.compliance_status}
                    </Badge>
                  </div>
                  <p className="text-sm text-text-muted truncate">{d.invoice_type} • {d.invoice_format}</p>
                  <div className="flex items-center gap-4 text-xs text-text-muted mt-2">
                    <span>₹{Number(d.total_amount).toLocaleString()}</span>
                    <span>{d.currency}</span>
                    <span>{d.irn ? "IRN Generated" : "No IRN"}</span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {d.compliance_status === "draft" && (
                    <Button size="sm" variant="outline" onClick={() => handleValidate(d.id)}>
                      Validate
                    </Button>
                  )}
                  {d.compliance_status === "valid" && (
                    <Button size="sm" variant="outline" onClick={() => handleTransmit(d.id)}>
                      Transmit
                    </Button>
                  )}
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create E-Invoice Document</DialogTitle>
            <DialogDescription>
              Create a GST-compliant e-invoice document for validation and transmission.
            </DialogDescription>
          </DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(handleCreate)} className="space-y-4">
              <FormField
                control={form.control}
                name="invoice_number"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Invoice Number</FormLabel>
                    <FormControl {...field} />
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="invoice_type"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Invoice Type</FormLabel>
                    <FormControl as="select" {...field}>
                      {INVOICE_TYPES.map((t) => (
                        <option key={t} value={t}>{t.replace("_", " ").toUpperCase()}</option>
                      ))}
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="invoice_format"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Invoice Format</FormLabel>
                    <FormControl as="select" {...field}>
                      {INVOICE_FORMATS.map((f) => (
                        <option key={f} value={f}>{f.toUpperCase()}</option>
                      ))}
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="invoice_date"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Invoice Date</FormLabel>
                    <FormControl type="date" {...field} />
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="total_amount"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Total Amount (₹)</FormLabel>
                    <FormControl type="number" {...field} />
                    <FormMessage />
                  </FormItem>
                )}
              />
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={saving}>
                  Cancel
                </Button>
                <Button type="submit" disabled={saving}>
                  {saving ? "Creating..." : "Create Document"}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
