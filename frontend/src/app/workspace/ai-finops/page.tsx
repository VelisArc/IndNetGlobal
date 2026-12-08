"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  AlertOctagon,
  Coins,
  Cpu,
  DollarSign,
  Lightbulb,
  Plus,
  RefreshCw,
  TrendingUp,
  Wallet,
} from "@/components/icons/lucide-fallback";
import { aiFinopsApi } from "@/lib/governance-intelligence-api";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Toaster, toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const SEVERITY_BADGE: Record<string, string> = {
  info: "secondary",
  warning: "warning",
  critical: "destructive",
};

const STATUS_BADGE: Record<string, string> = {
  active: "success",
  breached: "destructive",
  paused: "warning",
  archived: "muted",
};

const ALERT_STATUS_BADGE: Record<string, string> = {
  open: "destructive",
  acknowledged: "warning",
  resolved: "success",
};

const money = (value?: number | string) =>
  `$${Number(value || 0).toLocaleString(undefined, { maximumFractionDigits: 2 })}`;

export default function AiFinopsPage() {
  const [dashboard, setDashboard] = useState<Record<string, any> | null>(null);
  const [forecast, setForecast] = useState<Record<string, any> | null>(null);
  const [anomalies, setAnomalies] = useState<Record<string, any> | null>(null);
  const [recommendations, setRecommendations] = useState<Record<string, any> | null>(null);
  const [budgets, setBudgets] = useState<Array<Record<string, any>>>([]);
  const [alerts, setAlerts] = useState<Array<Record<string, any>>>([]);
  const [pricing, setPricing] = useState<Record<string, any> | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [openBudget, setOpenBudget] = useState(false);
  const [form, setForm] = useState({
    name: "",
    limit_usd: 500,
    period: "monthly",
    scope_type: "organization",
    scope_value: "all",
    alert_threshold_pct: 80,
  });
  const [recordUsage, setRecordUsage] = useState({
    model: "gpt-4o",
    provider: "openai",
    prompt_tokens: 1200,
    completion_tokens: 400,
    feature: "",
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [dash, fc, an, rec, budgetsRes, alertsRes, pricingRes] = await Promise.all([
        aiFinopsApi.dashboard(),
        aiFinopsApi.forecast(),
        aiFinopsApi.anomalies(30),
        aiFinopsApi.recommendations(),
        aiFinopsApi.listBudgets(),
        aiFinopsApi.listAlerts(),
        aiFinopsApi.pricing(),
      ]);
      setDashboard(dash.data);
      setForecast(fc.data);
      setAnomalies(an.data);
      setRecommendations(rec.data);
      setBudgets(budgetsRes.data || []);
      setAlerts(alertsRes.data || []);
      setPricing(pricingRes.data);
    } catch {
      /* keep panels empty */
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const evaluateBudgets = async () => {
    setBusy(true);
    try {
      const res = await aiFinopsApi.evaluateBudgets();
      const payload = res.data as any;
      toast.success(
        `Evaluated ${payload.evaluated} budgets — ${payload.breached} breached, ${payload.raised} alert(s) raised`,
      );
      load();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Budget evaluation failed");
    } finally {
      setBusy(false);
    }
  };

  const createBudget = async () => {
    setBusy(true);
    try {
      await aiFinopsApi.createBudget({
        name: form.name,
        limit_usd: form.limit_usd,
        period: form.period as any,
        scope_type: form.scope_type as any,
        scope_value: form.scope_value,
        alert_threshold_pct: form.alert_threshold_pct,
      });
      toast.success("Budget created");
      setOpenBudget(false);
      setForm({ ...form, name: "" });
      load();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to create budget");
    } finally {
      setBusy(false);
    }
  };

  const submitUsage = async () => {
    setBusy(true);
    try {
      const res = await aiFinopsApi.recordUsage({
        model: recordUsage.model,
        provider: recordUsage.provider,
        prompt_tokens: recordUsage.prompt_tokens,
        completion_tokens: recordUsage.completion_tokens,
        feature: recordUsage.feature || undefined,
      });
      toast.success(`Usage metered — ${money((res.data as any).cost_usd)}`);
      load();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to record usage");
    } finally {
      setBusy(false);
    }
  };

  const resolveAlert = async (id: string) => {
    try {
      await aiFinopsApi.updateAlertStatus(id, "resolved");
      toast.success("Alert resolved");
      load();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Could not resolve alert");
    }
  };

  const summary = dashboard?.summary as Record<string, any> | undefined;
  const dailyRate = forecast?.daily_rate_usd || 0;

  if (loading) {
    return (
      <div className="space-y-6 p-6">
        <Toaster position="top-right" />
        <Skeleton className="h-10 w-64" />
        <div className="grid gap-4 md:grid-cols-4">
          {[...Array(4)].map((_, i) => (
            <Skeleton key={i} className="h-24" />
          ))}
        </div>
        <Skeleton className="h-64" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Toaster position="top-right" />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">AI FinOps & Metering</h1>
          <p className="text-sm text-muted-foreground">
            Meter AI inference cost, enforce budgets, detect anomalies and forecast spend
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={load} disabled={loading}>
            <RefreshCw className="mr-2 h-4 w-4" /> Refresh
          </Button>
          <Button size="sm" onClick={evaluateBudgets} disabled={busy}>
            {busy ? "Evaluating…" : "Evaluate budgets"}
          </Button>
          <Button size="sm" variant="outline" onClick={() => setOpenBudget(true)}>
            <Plus className="mr-2 h-4 w-4" /> New budget
          </Button>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-4">
        <Card className="space-y-2 p-4">
          <p className="flex items-center gap-2 text-xs text-muted-foreground">
            <DollarSign className="h-4 w-4" /> 30-day spend
          </p>
          <p className="text-2xl font-semibold">{money(summary?.total_cost_usd)}</p>
          <p className="text-xs text-muted-foreground">
            {summary?.cost_per_million_tokens_usd
              ? `${money(summary.cost_per_million_tokens_usd)} / 1M tokens`
              : "no usage yet"}
          </p>
        </Card>
        <Card className="space-y-2 p-4">
          <p className="flex items-center gap-2 text-xs text-muted-foreground">
            <TrendingUp className="h-4 w-4" /> Daily rate
          </p>
          <p className="text-2xl font-semibold">{money(dailyRate)}</p>
          <p className="text-xs text-muted-foreground">
            Projected month total {money(forecast?.projected_month_total_usd)}
          </p>
        </Card>
        <Card className="space-y-2 p-4">
          <p className="flex items-center gap-2 text-xs text-muted-foreground">
            <Wallet className="h-4 w-4" /> Budgets
          </p>
          <p className="text-2xl font-semibold">
            {dashboard?.budgets?.breached || 0}/{budgets.length} breached
          </p>
          <p className="text-xs text-muted-foreground">
            {dashboard?.budgets?.over_threshold || 0} over threshold
          </p>
        </Card>
        <Card className="space-y-2 p-4">
          <p className="flex items-center gap-2 text-xs text-muted-foreground">
            <AlertOctagon className="h-4 w-4" /> Alerts
          </p>
          <p className="text-2xl font-semibold text-destructive">{dashboard?.open_alerts || 0}</p>
          {Number(dashboard?.critical_alerts || 0) > 0 && (
            <p className="text-xs text-destructive">{dashboard?.critical_alerts} critical</p>
          )}
        </Card>
      </div>

      {summary && (
        <Card className="space-y-3 p-4">
          <h2 className="text-sm font-medium">Cost by model</h2>
          {(summary.by_model || []).length === 0 ? (
            <p className="text-sm text-muted-foreground">No metered usage yet.</p>
          ) : (
            <div className="space-y-2">
              {summary.by_model.map((model: any) => (
                <div key={model.name} className="flex items-center justify-between text-sm">
                  <span className="flex items-center gap-2">
                    <Cpu className="h-4 w-4 text-muted-foreground" />
                    <code>{model.name}</code>
                  </span>
                  <span className="flex gap-3 text-xs text-muted-foreground">
                    <span>{money(model.cost)}</span>
                    <span>{(model.tokens || 0).toLocaleString()} tokens</span>
                    <span>{model.calls} calls</span>
                  </span>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {anomalies && (anomalies.anomalies || []).length > 0 && (
        <Card className="border-destructive/40 p-4">
          <h2 className="mb-2 flex items-center gap-2 text-sm font-medium">
            <AlertOctagon className="h-4 w-4 text-destructive" /> Spend anomalies ({anomalies.days_analysed} days)
          </h2>
          <ul className="space-y-1 text-sm">
            {anomalies.anomalies.map((anomaly: any) => (
              <li key={anomaly.day} className="flex justify-between">
                <span>{anomaly.day}</span>
                <span className="flex gap-3">
                  <span className="text-destructive">{money(anomaly.spend_usd)}</span>
                  <span className="text-muted-foreground">z {anomaly.z_score}</span>
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {recommendations && (recommendations.recommendations || []).length > 0 && (
        <Card className="space-y-3 p-4">
          <h2 className="flex items-center gap-2 text-sm font-medium">
            <Lightbulb className="h-4 w-4" /> Optimisation recommendations
          </h2>
          <ul className="space-y-2 text-sm">
            {recommendations.recommendations.map((rec: any, index: number) => (
              <li key={index} className="rounded border p-2">
                <div className="flex items-center justify-between">
                  <span className="font-medium">{rec.action}</span>
                  <Badge variant="outline">
                    {money(rec.estimated_monthly_saving_usd)}/mo
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground">{rec.rationale}</p>
              </li>
            ))}
          </ul>
          <p className="text-xs text-muted-foreground">
            Total potential saving {money(recommendations.total_potential_saving_usd)} per month
          </p>
        </Card>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        <Card className="space-y-3 p-4">
          <h2 className="text-sm font-medium">Budgets</h2>
          {budgets.length === 0 ? (
            <p className="text-sm text-muted-foreground">No budgets configured.</p>
          ) : (
            <div className="space-y-2 text-sm">
              {budgets.map((budget) => (
                <div key={budget.id} className="flex items-center justify-between rounded border p-2">
                  <div>
                    <p className="font-medium">{budget.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {budget.scope_type}:{budget.scope_value} · {budget.period}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-muted-foreground">
                      {money(budget.current_spend_usd)} / {money(budget.limit_usd)}
                    </span>
                    <Badge variant={(STATUS_BADGE[budget.status] as any) || "secondary"}>
                      {budget.status}
                    </Badge>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="space-y-3 p-4">
          <h2 className="text-sm font-medium">Model pricing</h2>
          {pricing ? (
            <ul className="space-y-1 text-xs">
              {Object.entries(pricing.pricing || {}).map(([model, rate]: [string, any]) => (
                <li key={model} className="flex justify-between">
                  <code>{model}</code>
                  <span className="text-muted-foreground">
                    {money(rate.prompt)} in / {money(rate.completion)} out per 1M tokens
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">Pricing table unavailable.</p>
          )}
        </Card>
      </div>

      <Card className="space-y-3 p-4">
        <h2 className="flex items-center gap-2 text-sm font-medium">
          <AlertOctagon className="h-4 w-4" /> Cost alerts
        </h2>
        {alerts.length === 0 ? (
          <p className="text-sm text-muted-foreground">No alerts. Budgets are healthy.</p>
        ) : (
          <ul className="space-y-2 text-sm">
            {alerts.map((alert) => (
              <li key={alert.id} className="flex items-center justify-between rounded border p-2">
                <div>
                  <p className="flex items-center gap-2 font-medium">
                    <Badge variant={(SEVERITY_BADGE[alert.severity] as any) || "secondary"}>
                      {alert.severity}
                    </Badge>
                    {alert.alert_type.replace(/_/g, " ")}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {alert.message} — {money(alert.observed_spend_usd)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant={(ALERT_STATUS_BADGE[alert.status] as any) || "secondary"}>
                    {alert.status}
                  </Badge>
                  {alert.status === "open" && (
                    <Button size="sm" variant="outline" onClick={() => resolveAlert(alert.id)}>
                      Resolve
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        <Card className="space-y-3 p-4">
          <h2 className="flex items-center gap-2 text-sm font-medium">
            <Coins className="h-4 w-4" /> Meter an AI call
          </h2>
          <div className="grid gap-3 md:grid-cols-2">
            <Input
              value={recordUsage.model}
              onChange={(e) => setRecordUsage({ ...recordUsage, model: e.target.value })}
              placeholder="model"
            />
            <Input
              value={recordUsage.provider}
              onChange={(e) => setRecordUsage({ ...recordUsage, provider: e.target.value })}
              placeholder="provider"
            />
            <Input
              type="number"
              value={recordUsage.prompt_tokens}
              onChange={(e) =>
                setRecordUsage({ ...recordUsage, prompt_tokens: Number(e.target.value) })
              }
              placeholder="prompt tokens"
            />
            <Input
              type="number"
              value={recordUsage.completion_tokens}
              onChange={(e) =>
                setRecordUsage({ ...recordUsage, completion_tokens: Number(e.target.value) })
              }
              placeholder="completion tokens"
            />
            <Input
              value={recordUsage.feature}
              onChange={(e) => setRecordUsage({ ...recordUsage, feature: e.target.value })}
              placeholder="feature (e.g. search)"
              className="md:col-span-2"
            />
          </div>
          <Button onClick={submitUsage} disabled={busy}>
            {busy ? "Metering…" : "Record usage"}
          </Button>
        </Card>

        <Card className="space-y-2 p-4">
          <h2 className="text-sm font-medium">Success rate</h2>
          <p className="text-3xl font-semibold">{summary?.success_rate ?? 100}%</p>
          <p className="text-xs text-muted-foreground">
            {summary?.failed_calls || 0} failed of {summary?.total_calls || 0} calls
          </p>
          <p className="text-xs text-muted-foreground">
            Average latency {summary?.average_latency_ms || 0}ms
          </p>
        </Card>
      </div>

      <Dialog
        open={openBudget}
        onOpenChange={(next) => {
          if (!next) setOpenBudget(false);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>New budget</DialogTitle>
            <DialogDescription>Cap AI spend for a scope and period.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 md:grid-cols-2">
            <Input
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="Budget name"
            />
            <Input
              type="number"
              value={form.limit_usd}
              onChange={(e) => setForm({ ...form, limit_usd: Number(e.target.value) })}
              placeholder="Limit (USD)"
            />
            <Input
              value={form.period}
              onChange={(e) => setForm({ ...form, period: e.target.value })}
              list="budget-periods"
              placeholder="period"
            />
            <Input
              value={form.scope_type}
              onChange={(e) => setForm({ ...form, scope_type: e.target.value })}
              list="budget-scopes"
              placeholder="scope type"
            />
            <Input
              value={form.scope_value}
              onChange={(e) => setForm({ ...form, scope_value: e.target.value })}
              placeholder="scope value (team/feature/model)"
            />
            <Input
              type="number"
              value={form.alert_threshold_pct}
              onChange={(e) => setForm({ ...form, alert_threshold_pct: Number(e.target.value) })}
              placeholder="Alert threshold %"
            />
          </div>
          <DialogFooter>
            <Button onClick={createBudget} disabled={busy || !form.name}>
              {busy ? "Creating…" : "Create budget"}
            </Button>
          </DialogFooter>
          <datalist id="budget-periods">
            {["daily", "weekly", "monthly"].map((p) => (
              <option key={p} value={p} />
            ))}
          </datalist>
          <datalist id="budget-scopes">
            {["organization", "team", "project", "model"].map((s) => (
              <option key={s} value={s} />
            ))}
          </datalist>
        </DialogContent>
      </Dialog>
    </div>
  );
}