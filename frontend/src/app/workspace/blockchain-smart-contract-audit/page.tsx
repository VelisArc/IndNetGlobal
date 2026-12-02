"use client";

import React, { useEffect, useState } from "react";
import { Plus, Search, RefreshCw, Shield, AlertTriangle, BarChart3 } from '@/components/icons/lucide-fallback';
import { blockchainSmartContractAuditApi } from "@/lib/new-modules-api";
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

const createAuditSchema = z.object({
  name: z.string().min(1, "Audit name is required"),
  description: z.string().min(1, "Description is required"),
  contract_address: z.string().min(1, "Contract address is required"),
  contract_type: z.string().min(1, "Contract type is required"),
});

type CreateAuditValues = z.infer<typeof createAuditSchema>;

const STATUS_BADGE: Record<string, string> = {
  pending: "secondary",
  in_progress: "warning",
  completed: "success",
  failed: "destructive",
  cancelled: "secondary",
};

const SEVERITY_BADGE: Record<string, string> = {
  critical: "destructive",
  high: "warning",
  medium: "secondary",
  low: "outline",
  info: "secondary",
};

const CONTRACT_TYPES = ["solidity", "vyper", "rust", "move", "cairo"];

export default function BlockchainSmartContractAuditPage() {
  const [audits, setAudits] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState<any>(null);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const form = useForm<CreateAuditValues>({
    resolver: zodResolver(createAuditSchema),
    defaultValues: { name: "", description: "", contract_address: "", contract_type: "solidity" },
  });

  const loadAudits = async () => {
    setLoading(true);
    try {
      const res = await blockchainSmartContractAuditApi.listAudits({ page: 1, limit: 20 });
      setAudits(res.data.audits);
    } catch {
      setAudits([]);
    } finally {
      setLoading(false);
    }
  };

  const loadStats = async () => {
    try {
      const res = await blockchainSmartContractAuditApi.getStats();
      setStats(res.data);
    } catch {}
  };

  useEffect(() => {
    loadAudits();
    loadStats();
  }, []);

  const handleCreate = async (values: CreateAuditValues) => {
    setSaving(true);
    try {
      await blockchainSmartContractAuditApi.createAudit(values);
      toast.success("Smart contract audit created");
      setOpen(false);
      form.reset();
      loadAudits();
      loadStats();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to create audit");
    } finally {
      setSaving(false);
    }
  };

  const handleStart = async (id: string) => {
    try {
      await blockchainSmartContractAuditApi.startAudit(id);
      toast.success("Audit started");
      loadAudits();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to start audit");
    }
  };

  const handleRun = async (id: string) => {
    try {
      await blockchainSmartContractAuditApi.runAudit(id);
      toast.success("Automated audit completed");
      loadAudits();
      loadStats();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to run audit");
    }
  };

  if (loading) {
    return (
      <div className="p-6 space-y-6">
        <Toaster />
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <h2 className="text-2xl font-bold text-text">Smart Contract Audit</h2>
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
          <h2 className="text-2xl font-bold text-text">Smart Contract Audit</h2>
          <p className="text-sm text-text-muted mt-1">
            Audit smart contracts for vulnerabilities, track findings, and manage remediation across blockchain networks.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button onClick={() => setOpen(true)} size="sm" disabled={saving}>
            <Plus className="w-4 h-4 mr-2" /> New Audit
          </Button>
        </div>
      </div>

      {stats && (
        <div className="grid gap-4 md:grid-cols-4">
          <Card>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-text-muted">Total Audits</p>
                <h3 className="text-2xl font-bold text-text">{stats.total_audits}</h3>
              </div>
              <Shield className="w-8 h-8 text-primary-600" />
            </div>
          </Card>
          <Card>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-text-muted">Critical Findings</p>
                <h3 className="text-2xl font-bold text-destructive">{stats.critical_findings}</h3>
              </div>
              <AlertTriangle className="w-8 h-8 text-destructive-600" />
            </div>
          </Card>
          <Card>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-text-muted">Avg Security Score</p>
                <h3 className="text-2xl font-bold text-text">{stats.average_security_score}</h3>
              </div>
              <BarChart3 className="w-8 h-8 text-info-600" />
            </div>
          </Card>
          <Card>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-text-muted">Completed</p>
                <h3 className="text-2xl font-bold text-success">{stats.completed_audits}</h3>
              </div>
              <BarChart3 className="w-8 h-8 text-success-600" />
            </div>
          </Card>
        </div>
      )}

      <div className="flex items-center gap-4">
        <select
          className="border border-input bg-background px-3 py-2 text-sm rounded-md focus:ring-1 focus:ring-ring"
        >
          <option value="all">All Status</option>
          <option value="pending">Pending</option>
          <option value="in_progress">In Progress</option>
          <option value="completed">Completed</option>
          <option value="failed">Failed</option>
        </select>
        <Button size="sm" variant="outline" onClick={loadAudits}>
          <RefreshCw className="w-4 h-4 mr-2" /> Refresh
        </Button>
      </div>

      {audits.length === 0 ? (
        <EmptyState
          icon={<Shield className="w-8 h-8 text-text-light" />}
          title="No smart contract audits found"
          description="Create your first audit to begin analyzing smart contracts for security vulnerabilities."
          actionLabel="Create Audit"
          onAction={() => setOpen(true)}
        />
      ) : (
        <div className="space-y-2">
          {audits.map((a) => (
            <Card key={a.id} className="hover:shadow-md transition-shadow">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="font-semibold text-text">{a.name}</h3>
                    <Badge variant={STATUS_BADGE[a.status] || "secondary"} size="sm">
                      {a.status}
                    </Badge>
                  </div>
                  <p className="text-sm text-text-muted truncate">{a.contract_address}</p>
                  <div className="flex items-center gap-4 text-xs text-text-muted mt-2">
                    <span>Type: {a.contract_type}</span>
                    <span>Score: {a.security_score}</span>
                    <span>Findings: {a.total_findings}</span>
                    <span>Critical: {a.critical_findings}</span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {a.status === "pending" && (
                    <Button size="sm" variant="outline" onClick={() => handleStart(a.audit_id)}>
                      Start
                    </Button>
                  )}
                  {a.status === "completed" && (
                    <Button size="sm" variant="outline" onClick={() => handleRun(a.audit_id)}>
                      Re-run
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
            <DialogTitle>Create Smart Contract Audit</DialogTitle>
            <DialogDescription>
              Submit a smart contract for security audit and vulnerability analysis.
            </DialogDescription>
          </DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(handleCreate)} className="space-y-4">
              <FormField
                control={form.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Audit Name</FormLabel>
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
                name="contract_address"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Contract Address</FormLabel>
                    <FormControl {...field} />
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="contract_type"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Contract Type</FormLabel>
                    <FormControl as="select" {...field}>
                      {CONTRACT_TYPES.map((t) => (
                        <option key={t} value={t}>{t.toUpperCase()}</option>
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
                  {saving ? "Creating..." : "Create Audit"}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
