"use client";

import React, { useEffect, useState } from "react";
import { Plus, Search, RefreshCw, Users, User, Heart, BarChart3, TrendingUp } from '@/components/icons/lucide-fallback';
import { customer360Api } from "@/lib/new-modules-api";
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

const createProfileSchema = z.object({
  first_name: z.string().min(1, "First name is required"),
  last_name: z.string().min(1, "Last name is required"),
  email: z.string().email("Invalid email address"),
  company: z.string().optional(),
  tier: z.string().optional(),
});

type CreateProfileValues = z.infer<typeof createProfileSchema>;

const STATUS_BADGE: Record<string, string> = {
  active: "success",
  inactive: "secondary",
  prospect: "warning",
  churned: "destructive",
  blocked: "destructive",
};

const TIER_BADGE: Record<string, string> = {
  platinum: "success",
  gold: "warning",
  silver: "secondary",
  bronze: "outline",
};

const HEALTH_BADGE: Record<string, string> = {
  healthy: "success",
  at_risk: "warning",
  critical: "destructive",
  unknown: "secondary",
};

export default function Customer360Page() {
  const [profiles, setProfiles] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState<any>(null);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const form = useForm<CreateProfileValues>({
    resolver: zodResolver(createProfileSchema),
    defaultValues: { first_name: "", last_name: "", email: "", tier: "bronze" },
  });

  const loadProfiles = async () => {
    setLoading(true);
    try {
      const res = await customer360Api.listProfiles({ page: 1, limit: 20 });
      setProfiles(res.data.profiles);
    } catch {
      setProfiles([]);
    } finally {
      setLoading(false);
    }
  };

  const loadStats = async () => {
    try {
      const res = await customer360Api.getStats();
      setStats(res.data);
    } catch {}
  };

  useEffect(() => {
    loadProfiles();
    loadStats();
  }, []);

  const handleCreate = async (values: CreateProfileValues) => {
    setSaving(true);
    try {
      await customer360Api.createProfile(values);
      toast.success("Customer profile created");
      setOpen(false);
      form.reset();
      loadProfiles();
      loadStats();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to create profile");
    } finally {
      setSaving(false);
    }
  };

  const handleCalculateHealth = async (customerId: string) => {
    try {
      await customer360Api.calculateHealthScore(customerId);
      toast.success("Health score calculated");
      loadProfiles();
      loadStats();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to calculate health score");
    }
  };

  if (loading) {
    return (
      <div className="p-6 space-y-6">
        <Toaster />
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <h2 className="text-2xl font-bold text-text">Customer 360</h2>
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
          <h2 className="text-2xl font-bold text-text">Customer 360 View</h2>
          <p className="text-sm text-text-muted mt-1">
            Unified customer profiles with health scoring, interaction tracking, and segmentation.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button onClick={() => setOpen(true)} size="sm" disabled={saving}>
            <Plus className="w-4 h-4 mr-2" /> New Customer
          </Button>
        </div>
      </div>

      {stats && (
        <div className="grid gap-4 md:grid-cols-4">
          <Card>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-text-muted">Total Customers</p>
                <h3 className="text-2xl font-bold text-text">{stats.total_customers}</h3>
              </div>
              <Users className="w-8 h-8 text-primary-600" />
            </div>
          </Card>
          <Card>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-text-muted">Active Customers</p>
                <h3 className="text-2xl font-bold text-success">{stats.active_customers}</h3>
              </div>
              <User className="w-8 h-8 text-success-600" />
            </div>
          </Card>
          <Card>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-text-muted">Avg Health Score</p>
                <h3 className="text-2xl font-bold text-text">{stats.average_health_score}</h3>
              </div>
              <Heart className="w-8 h-8 text-info-600" />
            </div>
          </Card>
          <Card>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-text-muted">Total LTV (₹)</p>
                <h3 className="text-2xl font-bold text-text">{stats.total_lifetime_value?.toLocaleString()}</h3>
              </div>
              <BarChart3 className="w-8 h-8 text-success-600" />
            </div>
          </Card>
        </div>
      )}

      <div className="flex items-center gap-4">
        <select className="border border-input bg-background px-3 py-2 text-sm rounded-md focus:ring-1 focus:ring-ring">
          <option value="all">All Status</option>
          <option value="active">Active</option>
          <option value="prospect">Prospect</option>
          <option value="inactive">Inactive</option>
          <option value="churned">Churned</option>
        </select>
        <select className="border border-input bg-background px-3 py-2 text-sm rounded-md focus:ring-1 focus:ring-ring">
          <option value="all">All Tiers</option>
          <option value="platinum">Platinum</option>
          <option value="gold">Gold</option>
          <option value="silver">Silver</option>
          <option value="bronze">Bronze</option>
        </select>
        <Button size="sm" variant="outline" onClick={loadProfiles}>
          <RefreshCw className="w-4 h-4 mr-2" /> Refresh
        </Button>
      </div>

      {profiles.length === 0 ? (
        <EmptyState
          icon={<Users className="w-8 h-8 text-text-light" />}
          title="No customer profiles found"
          description="Create your first customer profile to begin unified customer management."
          actionLabel="Create Customer"
          onAction={() => setOpen(true)}
        />
      ) : (
        <div className="space-y-2">
          {profiles.map((p) => (
            <Card key={p.id} className="hover:shadow-md transition-shadow">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="font-semibold text-text">{p.first_name} {p.last_name}</h3>
                    <Badge variant={TIER_BADGE[p.tier] || "secondary"} size="sm">
                      {p.tier}
                    </Badge>
                  </div>
                  <p className="text-sm text-text-muted truncate">{p.email}</p>
                  <div className="flex items-center gap-4 text-xs text-text-muted mt-2">
                    <span>{p.company || "No company"}</span>
                    <span className={`text-xs ${HEALTH_BADGE[p.health_status] || "text-text-muted"}`}>
                      {p.health_status}
                    </span>
                    <span>Health: {p.health_score}</span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Button size="sm" variant="outline" onClick={() => handleCalculateHealth(p.customer_id)}>
                    Health
                  </Button>
                  <Button size="sm" variant="outline" asChild>
                    <a href={`/workspace/customer-360-view/profiles/${p.id}`}>View</a>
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
            <DialogTitle>Create Customer Profile</DialogTitle>
            <DialogDescription>
              Create a unified customer profile with contact details and segmentation.
            </DialogDescription>
          </DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(handleCreate)} className="space-y-4">
              <FormField
                control={form.control}
                name="first_name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>First Name</FormLabel>
                    <FormControl {...field} />
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="last_name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Last Name</FormLabel>
                    <FormControl {...field} />
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="email"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Email</FormLabel>
                    <FormControl type="email" {...field} />
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="company"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Company</FormLabel>
                    <FormControl {...field} />
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="tier"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Tier</FormLabel>
                    <FormControl as="select" {...field}>
                      <option value="bronze">Bronze</option>
                      <option value="silver">Silver</option>
                      <option value="gold">Gold</option>
                      <option value="platinum">Platinum</option>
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
                  {saving ? "Creating..." : "Create Customer"}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
