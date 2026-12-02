"use client";

import React, { useEffect, useState } from "react";
import { Plus, Search, RefreshCw, AlertTriangle, BarChart3, TrendingUp, Zap } from '@/components/icons/lucide-fallback';
import { mlModelDriftApi } from "@/lib/new-modules-api";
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

const createModelSchema = z.object({
  name: z.string().min(1, "Model name is required"),
  description: z.string().min(1, "Description is required"),
  model_type: z.string().min(1, "Model type is required"),
});

type CreateModelValues = z.infer<typeof createModelSchema>;

const STATUS_BADGE: Record<string, string> = {
  draft: "secondary",
  training: "warning",
  trained: "secondary",
  deployed: "success",
  deprecated: "secondary",
  archived: "secondary",
  failed: "destructive",
};

const MODEL_TYPES = ["classification", "regression", "clustering", "forecasting", "nlp", "computer_vision", "recommendation", "anomaly_detection", "generative_ai"];

export default function MlModelDriftPage() {
  const [models, setModels] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState<any>(null);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const form = useForm<CreateModelValues>({
    resolver: zodResolver(createModelSchema),
    defaultValues: { name: "", description: "", model_type: "classification" },
  });

  const loadModels = async () => {
    setLoading(true);
    try {
      const res = await mlModelDriftApi.listModels({ page: 1, limit: 20 });
      setModels(res.data.models);
    } catch {
      setModels([]);
    } finally {
      setLoading(false);
    }
  };

  const loadStats = async () => {
    try {
      const res = await mlModelDriftApi.getStats();
      setStats(res.data);
    } catch {}
  };

  useEffect(() => {
    loadModels();
    loadStats();
  }, []);

  const handleCreate = async (values: CreateModelValues) => {
    setSaving(true);
    try {
      await mlModelDriftApi.createModel(values);
      toast.success("ML model created");
      setOpen(false);
      form.reset();
      loadModels();
      loadStats();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to create model");
    } finally {
      setSaving(false);
    }
  };

  const handleDeploy = async (id: string) => {
    try {
      await mlModelDriftApi.deployModel(id);
      toast.success("Model deployed");
      loadModels();
      loadStats();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to deploy model");
    }
  };

  const handleAnalyze = async (id: string) => {
    try {
      await mlModelDriftApi.analyzeDrift(id);
      toast.success("Drift analysis completed");
      loadModels();
      loadStats();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to analyze drift");
    }
  };

  if (loading) {
    return (
      <div className="p-6 space-y-6">
        <Toaster />
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <h2 className="text-2xl font-bold text-text">ML Model Drift</h2>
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
          <h2 className="text-2xl font-bold text-text">ML Model Drift Detection</h2>
          <p className="text-sm text-text-muted mt-1">
            Monitor ML models for data and concept drift, track performance baselines, and manage drift alerts.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button onClick={() => setOpen(true)} size="sm" disabled={saving}>
            <Plus className="w-4 h-4 mr-2" /> New Model
          </Button>
        </div>
      </div>

      {stats && (
        <div className="grid gap-4 md:grid-cols-4">
          <Card>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-text-muted">Total Models</p>
                <h3 className="text-2xl font-bold text-text">{stats.total_models}</h3>
              </div>
              <Zap className="w-8 h-8 text-primary-600" />
            </div>
          </Card>
          <Card>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-text-muted">Deployed Models</p>
                <h3 className="text-2xl font-bold text-success">{stats.deployed_models}</h3>
              </div>
              <TrendingUp className="w-8 h-8 text-success-600" />
            </div>
          </Card>
          <Card>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-text-muted">Models with Drift</p>
                <h3 className="text-2xl font-bold text-warning">{stats.models_with_drift}</h3>
              </div>
              <AlertTriangle className="w-8 h-8 text-warning-600" />
            </div>
          </Card>
          <Card>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-text-muted">Open Alerts</p>
                <h3 className="text-2xl font-bold text-text">{stats.open_alerts}</h3>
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
          <option value="training">Training</option>
          <option value="deployed">Deployed</option>
          <option value="deprecated">Deprecated</option>
        </select>
        <Button size="sm" variant="outline" onClick={loadModels}>
          <RefreshCw className="w-4 h-4 mr-2" /> Refresh
        </Button>
      </div>

      {models.length === 0 ? (
        <EmptyState
          icon={<Zap className="w-8 h-8 text-text-light" />}
          title="No ML models found"
          description="Register your first ML model to begin drift detection and performance monitoring."
          actionLabel="Create Model"
          onAction={() => setOpen(true)}
        />
      ) : (
        <div className="space-y-2">
          {models.map((m) => (
            <Card key={m.id} className="hover:shadow-md transition-shadow">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="font-semibold text-text">{m.name}</h3>
                    <Badge variant={STATUS_BADGE[m.status] || "secondary"} size="sm">
                      {m.status}
                    </Badge>
                  </div>
                  <p className="text-sm text-text-muted truncate">{m.model_type}</p>
                  <div className="flex items-center gap-4 text-xs text-text-muted mt-2">
                    <span>Accuracy: {m.accuracy_score?.toFixed(2)}%</span>
                    <span>Drift Score: {m.drift_score?.toFixed(4)}</span>
                    <span>{m.is_drift_detected ? "Drift Detected" : "No Drift"}</span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {m.status === "trained" && (
                    <Button size="sm" variant="outline" onClick={() => handleDeploy(m.id)}>
                      Deploy
                    </Button>
                  )}
                  <Button size="sm" variant="outline" onClick={() => handleAnalyze(m.id)}>
                    Analyze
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
            <DialogTitle>Create ML Model</DialogTitle>
            <DialogDescription>
              Register a new ML model for drift detection and monitoring.
            </DialogDescription>
          </DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(handleCreate)} className="space-y-4">
              <FormField
                control={form.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Model Name</FormLabel>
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
                name="model_type"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Model Type</FormLabel>
                    <FormControl as="select" {...field}>
                      {MODEL_TYPES.map((t) => (
                        <option key={t} value={t}>{t.replace("_", " ").toUpperCase()}</option>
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
                  {saving ? "Creating..." : "Create Model"}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
