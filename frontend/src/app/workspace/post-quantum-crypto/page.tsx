"use client";

import React, { useEffect, useState } from "react";
import { Plus, Search, RefreshCw, Shield, Lock, Key, ShieldAlert } from '@/components/icons/lucide-fallback';
import { pqcApi } from "@/lib/new-modules-api";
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

const createKeySchema = z.object({
  key_label: z.string().min(2, "Key label is required"),
  algorithm: z.string().min(1, "Algorithm is required"),
  is_primary: z.boolean().optional(),
  expires_at: z.string().optional(),
});

type CreateKeyValues = z.infer<typeof createKeySchema>;

const STATUS_BADGE: Record<string, string> = {
  generated: "secondary",
  active: "success",
  rotated: "warning",
  revoked: "destructive",
  expired: "destructive",
};

export default function PostQuantumCryptoPage() {
  const [keys, setKeys] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [algorithmFilter, setAlgorithmFilter] = useState<string>("all");
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [summary, setSummary] = useState<any>(null);

  const form = useForm<CreateKeyValues>({
    resolver: zodResolver(createKeySchema),
    defaultValues: {
      key_label: "",
      algorithm: "ml-kem-768",
      is_primary: false,
      expires_at: "",
    },
  });

  const loadKeys = async () => {
    setLoading(true);
    try {
      const res = await pqcApi.listKeys({
        status: statusFilter === "all" ? undefined : statusFilter,
        algorithm: algorithmFilter === "all" ? undefined : algorithmFilter,
        page,
        limit: 20,
      });
      setKeys(res.data.keys);
      setTotalPages(res.data.total_pages);
      setTotal(res.data.total);
    } catch {
      setKeys([]);
    } finally {
      setLoading(false);
    }
  };

  const loadSummary = async () => {
    try {
      const s = await pqcApi.getSummary();
      setSummary(s.data);
    } catch {}
  };

  useEffect(() => {
    loadKeys();
    loadSummary();
  }, [page, statusFilter, algorithmFilter]);

  const handleCreate = async (values: CreateKeyValues) => {
    setSaving(true);
    try {
      await pqcApi.generateKey({
        key_label: values.key_label,
        algorithm: values.algorithm,
        is_primary: values.is_primary === true,
        expires_at: values.expires_at || undefined,
      });
      toast.success("Post-quantum key generated");
      setOpen(false);
      form.reset();
      loadKeys();
      loadSummary();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to generate key");
    } finally {
      setSaving(false);
    }
  };

  const handleRotate = async (id: string) => {
    if (!window.confirm("Rotate this key?")) return;
    try {
      await pqcApi.rotateKey(id);
      toast.success("Key rotated");
      loadKeys();
      loadSummary();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to rotate key");
    }
  };

  const handleRevoke = async (id: string) => {
    if (!window.confirm("Revoke this key?")) return;
    try {
      await pqcApi.revokeKey(id);
      toast.success("Key revoked");
      loadKeys();
      loadSummary();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to revoke key");
    }
  };

  if (loading) {
    return (
      <div className="p-6 space-y-6">
        <Toaster />
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <h2 className="text-2xl font-bold text-text">Post-Quantum Cryptography</h2>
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
          <h2 className="text-2xl font-bold text-text">Post-Quantum Cryptography</h2>
          <p className="text-sm text-text-muted mt-1">
            Quantum-resistant key management with ML-KEM, ML-DSA, SPHINCS+, and Falcon algorithms for harvest-now-decrypt-later protection.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button onClick={() => setOpen(true)} size="sm" disabled={saving}>
            <Plus className="w-4 h-4 mr-2" /> Generate Key
          </Button>
        </div>
      </div>

      {summary && (
        <div className="grid gap-4 md:grid-cols-3">
          <Card>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-text-muted">PQC Keys</p>
                <h3 className="text-2xl font-bold text-text">{summary.total}</h3>
              </div>
              <Key className="w-8 h-8 text-info-600" />
            </div>
          </Card>
          <Card>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-text-muted">Active Keys</p>
                <h3 className="text-2xl font-bold text-success">{summary.active}</h3>
              </div>
              <Shield className="w-8 h-8 text-success" />
            </div>
          </Card>
          <Card>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-text-muted">Revoked Keys</p>
                <h3 className="text-2xl font-bold text-destructive">{summary.revoked}</h3>
              </div>
              <ShieldAlert className="w-8 h-8 text-destructive" />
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
          <option value="generated">Generated</option>
          <option value="active">Active</option>
          <option value="rotated">Rotated</option>
          <option value="revoked">Revoked</option>
          <option value="expired">Expired</option>
        </select>
        <select
          value={algorithmFilter}
          onChange={(e) => { setAlgorithmFilter(e.target.value); setPage(1); }}
          className="border border-input bg-background px-3 py-2 text-sm rounded-md focus:ring-1 focus:ring-ring"
        >
          <option value="all">All Algorithms</option>
          <option value="ml-kem-512">ML-KEM-512</option>
          <option value="ml-kem-768">ML-KEM-768</option>
          <option value="ml-kem-1024">ML-KEM-1024</option>
          <option value="ml-dsa-44">ML-DSA-44</option>
          <option value="ml-dsa-65">ML-DSA-65</option>
          <option value="ml-dsa-87">ML-DSA-87</option>
          <option value="sphincs-plus-sha256-128f">SPHINCS+ SHA2-128f</option>
          <option value="sphincs-plus-shake-128f">SPHINCS+ SHAKE-128f</option>
          <option value="falcon-512">Falcon-512</option>
          <option value="falcon-1024">Falcon-1024</option>
        </select>
        <Input
          placeholder="Search keys..."
          className="border border-input bg-background px-3 py-2 text-sm rounded-md focus:ring-1 focus:ring-ring"
        />
        <Button size="sm" onClick={() => { setPage(1); loadKeys(); }}>
          <RefreshCw className="w-3 h-3 mr-2" /> Refresh
        </Button>
      </div>

      {keys.length === 0 ? (
        <EmptyState
          icon={<Key className="w-8 h-8 text-text-light" />}
          title="No post-quantum keys found"
          description="Generate your first quantum-resistant key to protect against harvest-now-decrypt-later attacks."
          actionLabel="Generate Key"
          onAction={() => setOpen(true)}
        />
      ) : (
        <div className="space-y-2">
          {keys.map((k) => (
            <Card key={k.id} className="hover:shadow-md transition-shadow cursor-pointer">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="font-semibold text-text">{k.key_label}</h3>
                    <Badge variant={STATUS_BADGE[k.status] || "secondary"} size="sm">
                      {k.status}
                    </Badge>
                  </div>
                  <p className="text-sm text-text-muted truncate">Algorithm: {k.algorithm}</p>
                  <div className="flex items-center gap-4 text-xs text-text-muted mt-2">
                    <span>Security: {k.security_strength_bits} bits</span>
                    <span>Key Size: {k.key_material?.key_size_bits} bits</span>
                    <span>{k.is_primary ? "Primary" : "Secondary"}</span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Button size="sm" variant="outline" onClick={(e) => { e.stopPropagation(); handleRotate(k.id); }}>
                    <Lock className="w-3 h-3 mr-1" /> Rotate
                  </Button>
                  <Button size="sm" variant="outline" onClick={(e) => { e.stopPropagation(); handleRevoke(k.id); }}>
                    <ShieldAlert className="w-3 h-3" />
                  </Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      <div className="flex justify-between items-center">
        <div className="text-xs text-text-muted">
          Showing keys {((page - 1) * 20) + 1}-{Math.min(page * 20, total)} of {total}
        </div>
        <Pagination page={page} totalPages={totalPages} onPageChange={setPage} />
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Generate PQC Key</DialogTitle>
            <DialogDescription>Create a new quantum-resistant cryptographic key.</DialogDescription>
          </DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(handleCreate)} className="space-y-4">
              <FormField
                control={form.control}
                name="key_label"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Key Label</FormLabel>
                    <FormControl {...field} />
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="algorithm"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Algorithm</FormLabel>
                    <FormControl {...field} />
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="is_primary"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Primary Key</FormLabel>
                    <FormControl {...field} type="checkbox" />
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="expires_at"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Expiration Date</FormLabel>
                    <FormControl {...field} type="date" />
                    <FormMessage />
                  </FormItem>
                )}
              />
              <DialogFooter>
                <Button type="button" onClick={() => { setOpen(false); form.reset(); }}>Cancel</Button>
                <Button type="submit" disabled={saving}>
                  Generate Key
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
