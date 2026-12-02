"use client";

import React, { useEffect, useState } from "react";
import { Plus, Search, RefreshCw, Archive, Block, Link, Network } from '@/components/icons/lucide-fallback';
import { blockchainSmartContractsApi } from "@/lib/new-modules-api";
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

const createContractSchema = z.object({
  contract_id: z.string().min(1, "Contract ID is required"),
  contract_name: z.string().min(1, "Contract name is required"),
  contract_type: z.string(),
  blockchain_network: z.string().min(1, "Blockchain network is required"),
});

type CreateContractValues = z.infer<typeof createContractSchema>;

const STATUS_BADGE: Record<string, string> = {
  draft: "secondary",
  deployed: "warning",
  active: "success",
  completed: "secondary",
  paused: "warning",
  revoked: "destructive",
  failed: "destructive",
};

const TYPE_OPTIONS = ["escrow", "payment", "supply_chain", "quality_gate", "compliance", "sla", "royalty", "insurance"];
const NETWORK_OPTIONS = ["ethereum", "polygon", "binance_smart_chain", "solana", "hyperledger", "corda"];

export default function BlockchainSmartContractsPage() {
  const [contracts, setContracts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [summary, setSummary] = useState<any>(null);

  const form = useForm<CreateContractValues>({
    resolver: zodResolver(createContractSchema),
    defaultValues: { contract_id: "", contract_name: "", contract_type: "escrow", blockchain_network: "ethereum" },
  });

  const loadContracts = async () => {
    setLoading(true);
    try {
      const res = await blockchainSmartContractsApi.listContracts({
        status: statusFilter === "all" ? undefined : statusFilter,
        page,
        limit: 20,
      });
      setContracts(res.data.contracts);
      setTotalPages(res.data.totalPages);
      setTotal(res.data.total);
    } catch {
      setContracts([]);
    } finally {
      setLoading(false);
    }
  };

  const loadSummary = async () => {
    try {
      const res = await blockchainSmartContractsApi.getSummary();
      setSummary(res.data);
    } catch {}
  };

  useEffect(() => {
    loadContracts();
    loadSummary();
  }, [page, statusFilter]);

  const handleCreate = async (values: CreateContractValues) => {
    setSaving(true);
    try {
      await blockchainSmartContractsApi.createContract(values);
      toast.success("Smart contract created");
      setOpen(false);
      form.reset();
      loadContracts();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to create contract");
    } finally {
      setSaving(false);
    }
  };

  const handleDeploy = async (id: string) => {
    try {
      await blockchainSmartContractsApi.deployContract(id);
      toast.success("Contract deployed");
      loadContracts();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to deploy contract");
    }
  };

  const handleActivate = async (id: string) => {
    try {
      await blockchainSmartContractsApi.activateContract(id);
      toast.success("Contract activated");
      loadContracts();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to activate contract");
    }
  };

  const handleArchive = async (id: string) => {
    if (!window.confirm("Archive this contract?")) return;
    try {
      await blockchainSmartContractsApi.revokeContract(id);
      toast.success("Contract revoked");
      loadContracts();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to revoke");
    }
  };

  if (loading) {
    return (
      <div className="p-6 space-y-6">
        <Toaster />
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <h2 className="text-2xl font-bold text-text">Blockchain Smart Contracts</h2>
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
          <h2 className="text-2xl font-bold text-text">Blockchain Smart Contracts</h2>
          <p className="text-sm text-text-muted mt-1">
            Deploy and manage smart contracts across blockchain networks for automated business logic.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button onClick={() => setOpen(true)} size="sm" disabled={saving}>
            <Plus className="w-4 h-4 mr-2" /> New Contract
          </Button>
        </div>
      </div>

      {summary && (
        <div className="grid gap-4 md:grid-cols-3">
          <Card>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-text-muted">Total Contracts</p>
                <h3 className="text-2xl font-bold text-text">{summary.total_contracts}</h3>
              </div>
              <Block className="w-8 h-8 text-primary-600" />
            </div>
          </Card>
          <Card>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-text-muted">Active Contracts</p>
                <h3 className="text-2xl font-bold text-success">{summary.active_contracts}</h3>
              </div>
              <Link className="w-8 h-8 text-success-600" />
            </div>
          </Card>
          <Card>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-text-muted">Total Executions</p>
                <h3 className="text-2xl font-bold text-text">{summary.total_executions}</h3>
              </div>
              <Network className="w-8 h-8 text-info-600" />
            </div>
          </Card>
        </div>
      )}

      <div className="flex items-center gap-4">
        <select
          value={statusFilter}
          onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
          className="border border-input bg-background px-3 py-2 text-sm rounded-md focus:ring-1 focus:ring-ring"
        >
          <option value="all">All Status</option>
          <option value="draft">Draft</option>
          <option value="deployed">Deployed</option>
          <option value="active">Active</option>
          <option value="completed">Completed</option>
          <option value="paused">Paused</option>
          <option value="revoked">Revoked</option>
          <option value="failed">Failed</option>
        </select>
      </div>

      {contracts.length === 0 ? (
        <EmptyState
          icon={<Block className="w-8 h-8 text-text-light" />}
          title="No smart contracts found"
          description="Create your first smart contract to begin automating business logic on the blockchain."
          actionLabel="Create Contract"
          onAction={() => setOpen(true)}
        />
      ) : (
        <div className="space-y-2">
          {contracts.map((c) => (
            <Card key={c.id} className="hover:shadow-md transition-shadow cursor-pointer">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="font-semibold text-text">{c.contract_name}</h3>
                    <Badge variant={STATUS_BADGE[c.status] || "secondary"} size="sm">
                      {c.status}
                    </Badge>
                  </div>
                  <p className="text-sm text-text-muted truncate">{c.contract_type} • {c.blockchain_network}</p>
                  <div className="flex items-center gap-4 text-xs text-text-muted mt-2">
                    <span>ID: {c.contract_id}</span>
                    <span>Address: {c.contract_address ? c.contract_address.slice(0, 16) + "..." : "N/A"}</span>
                    <span>Executions: {c.executions?.length || 0}</span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {c.status === "draft" && (
                    <Button size="sm" variant="outline" onClick={(e) => { e.stopPropagation(); handleDeploy(c.id); }}>
                      Deploy
                    </Button>
                  )}
                  {c.status === "deployed" && (
                    <Button size="sm" variant="outline" onClick={(e) => { e.stopPropagation(); handleActivate(c.id); }}>
                      Activate
                    </Button>
                  )}
                  <Button size="sm" variant="outline" onClick={(e) => { e.stopPropagation(); handleArchive(c.id); }}>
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
            <DialogTitle>Create Smart Contract</DialogTitle>
            <DialogDescription>
              Create and deploy a new smart contract on a blockchain network.
            </DialogDescription>
          </DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(handleCreate)} className="space-y-4">
              <FormField
                control={form.control}
                name="contract_id"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Contract ID</FormLabel>
                    <FormControl {...field} />
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="contract_name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Contract Name</FormLabel>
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
                name="blockchain_network"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Blockchain Network</FormLabel>
                    <FormControl as="select" {...field}>
                      {NETWORK_OPTIONS.map((n) => (
                        <option key={n} value={n}>{n.charAt(0).toUpperCase() + n.slice(1).replace("_", " ")}</option>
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
                  {saving ? "Creating..." : "Create Contract"}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
