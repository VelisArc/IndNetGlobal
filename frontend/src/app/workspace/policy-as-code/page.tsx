"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Play,
  Plus,
  RefreshCw,
  Shield,
  XCircle,
} from "@/components/icons/lucide-fallback";
import { policyApi, PolicyDefinition, PolicyDetail } from "@/lib/governance-intelligence-api";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { Toaster, toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const OPERATORS = [
  "eq", "ne", "gt", "gte", "lt", "lte", "in", "not_in", "contains", "not_contains",
  "starts_with", "regex", "exists", "not_exists", "between",
];

const ENFORCEMENTS = ["enforce", "audit", "warn"];

const ENFORCEMENT_BADGE: Record<string, string> = {
  enforce: "destructive",
  audit: "warning",
  warn: "secondary",
};

const STATUS_BADGE: Record<string, string> = {
  draft: "secondary",
  active: "success",
  deprecated: "warning",
  archived: "muted",
};

const DECISION_BADGE: Record<string, string> = {
  allow: "success",
  deny: "destructive",
  warn: "warning",
};

const DEFAULT_CONTEXT = JSON.stringify(
  {
    amount: 9500,
    currency: "USD",
    supplier: { country: "US", tier: "strategic", on_hold: false },
    contract: { risk_score: 42, region: "NA" },
    lines: [{ item: "steel-plate", qty: 3 }],
  },
  null,
  2,
);

const DEFAULT_RULE: {
  name: string;
  field: string;
  operator: string;
  value: string | number;
  effect: string;
  explanation: string;
} = {
  name: "Amount ceiling",
  field: "amount",
  operator: "gt",
  value: "5000",
  effect: "deny",
  explanation: "Spend above 5,000 requires board approval",
};

export default function PolicyAsCodePage() {
  const [policies, setPolicies] = useState<PolicyDefinition[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [page, setPage] = useState(1);
  const [subjectFilter, setSubjectFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [detail, setDetail] = useState<PolicyDetail | null>(null);
  const [summary, setSummary] = useState<Record<string, any> | null>(null);
  const [newKey, setNewKey] = useState("");
  const [newName, setNewName] = useState("");
  const [newSubject, setNewSubject] = useState("requisition");
  const [newEnforcement, setNewEnforcement] = useState("enforce");
  const [ruleForm, setRuleForm] = useState(DEFAULT_RULE);
  const [contextText, setContextText] = useState(DEFAULT_CONTEXT);
  const [simulation, setSimulation] = useState<Record<string, any> | null>(null);
  const [activePolicyId, setActivePolicyId] = useState<string | null>(null);
  const [evaluations, setEvaluations] = useState<Array<Record<string, any>>>([]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await policyApi.list({
        subject_type: subjectFilter || undefined,
        page,
        limit: 20,
      });
      const payload = res.data as any;
      setPolicies(payload.policies || payload.items || []);
      setTotal(payload.total || 0);
      setTotalPages(payload.totalPages || 1);
    } catch {
      setPolicies([]);
    } finally {
      setLoading(false);
    }
  }, [page, subjectFilter]);

  const loadPanels = useCallback(async () => {
    try {
      const [summaryRes, evalRes] = await Promise.all([
        policyApi.summary(),
        policyApi.listEvaluations({ limit: 10 }),
      ]);
      setSummary(summaryRes.data);
      setEvaluations((evalRes.data as any)?.evaluations || []);
    } catch {}
  }, []);

  useEffect(() => {
    load();
  }, [load]);
  useEffect(() => {
    loadPanels();
  }, [loadPanels]);

  const openDetail = async (id: string) => {
    try {
      const res = await policyApi.get(id);
      setDetail(res.data);
      setActivePolicyId(id);
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Could not load policy");
    }
  };

  const createPolicy = async () => {
    setSaving(true);
    try {
      await policyApi.create({
        key: newKey,
        name: newName,
        subject_type: newSubject,
        enforcement: newEnforcement as any,
      });
      toast.success("Policy created as draft");
      setNewKey("");
      setNewName("");
      load();
      loadPanels();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to create policy");
    } finally {
      setSaving(false);
    }
  };

  const addRule = async () => {
    if (!detail) return;
    setSaving(true);
    try {
      const numeric = ["gt", "lt", "gte", "lte", "ne", "eq"];
      let value: unknown = ruleForm.value;
      if (ruleForm.operator === "in" || ruleForm.operator === "not_in" || ruleForm.operator === "between") {
        try {
          value = JSON.parse(String(ruleForm.value));
        } catch {
          toast.error("This operator requires a JSON array value");
          setSaving(false);
          return;
        }
      } else if (numeric.includes(ruleForm.operator) && !Number.isNaN(Number(ruleForm.value))) {
        value = Number(ruleForm.value);
      }
      await policyApi.addRule(detail.id, {
        name: ruleForm.name,
        field: ruleForm.field,
        operator: ruleForm.operator,
        value,
        effect: ruleForm.effect,
        explanation: ruleForm.explanation,
      });
      toast.success("Rule added");
      openDetail(detail.id);
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to add rule");
    } finally {
      setSaving(false);
    }
  };

  const publish = async (id: string) => {
    setSaving(true);
    try {
      await policyApi.publish(id);
      toast.success("Policy published and active");
      setDetail(null);
      load();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Publish rejected");
    } finally {
      setSaving(false);
    }
  };

  const simulate = async () => {
    setSaving(true);
    try {
      const context = JSON.parse(contextText);
      const res = await policyApi.simulate({ policy_id: activePolicyId, context });
      setSimulation(res.data);
      toast.success(`Simulated decision: ${(res.data as any).decision}`);
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Simulation failed");
    } finally {
      setSaving(false);
    }
  };

  const evaluate = async () => {
    setSaving(true);
    try {
      const context = JSON.parse(contextText);
      const res = await policyApi.evaluate({ policy_id: activePolicyId, context });
      setSimulation(res.data);
      toast.success(`Evaluated decision: ${(res.data as any).decision}`);
      loadPanels();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Evaluation failed");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <Toaster position="top-right" />

      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Policy as Code</h1>
          <p className="text-sm text-muted-foreground">
            Rule-based policy engine with deny-overrides precedence, simulation mode and expiring exceptions
          </p>
        </div>
      </div>

      {summary && (
        <div className="grid gap-4 md:grid-cols-4">
          <Card className="p-4">
            <p className="text-xs text-muted-foreground">Policies</p>
            <p className="text-2xl font-semibold">{summary.total_policies}</p>
          </Card>
          <Card className="p-4">
            <p className="text-xs text-muted-foreground">Active</p>
            <p className="text-2xl font-semibold text-success">{summary.active_policies}</p>
          </Card>
          <Card className="p-4">
            <p className="text-xs text-muted-foreground">Evaluations</p>
            <p className="text-2xl font-semibold">{summary.total_evaluations}</p>
          </Card>
          <Card className="p-4">
            <p className="text-xs text-muted-foreground">Active exceptions</p>
            <p className="text-2xl font-semibold text-warning">{summary.active_exceptions}</p>
          </Card>
        </div>
      )}

      <Card className="space-y-3 p-4">
        <h2 className="text-sm font-medium">New policy</h2>
        <div className="grid gap-3 md:grid-cols-4">
          <Input value={newKey} onChange={(e) => setNewKey(e.target.value)} placeholder="policy.key" />
          <Input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Display name" />
          <Input value={newSubject} onChange={(e) => setNewSubject(e.target.value)} placeholder="subject_type" />
          <Input
            value={newEnforcement}
            onChange={(e) => setNewEnforcement(e.target.value)}
            list="enforcement-modes"
            placeholder="enforcement"
          />
        </div>
        <Button onClick={createPolicy} disabled={saving || !newKey || !newName || !newSubject}>
          <Plus className="mr-2 h-4 w-4" /> Create draft policy
        </Button>
        <datalist id="enforcement-modes">
          {ENFORCEMENTS.map((mode) => (
            <option key={mode} value={mode} />
          ))}
        </datalist>
      </Card>

      <Card className="flex gap-3 p-4">
        <div className="flex-1">
          <Input
            value={subjectFilter}
            onChange={(e) => {
              setPage(1);
              setSubjectFilter(e.target.value);
            }}
            placeholder="Filter by subject type"
          />
        </div>
        <Button size="icon" variant="outline" onClick={load}>
          <RefreshCw className="h-4 w-4" />
        </Button>
      </Card>

      {loading ? (
        <div className="space-y-3">
          {[...Array(4)].map((_, i) => (
            <Skeleton key={i} className="h-16 w-full" />
          ))}
        </div>
      ) : policies.length === 0 ? (
        <EmptyState
          title="No policies"
          description="Create a draft policy, add rules, then publish it."
          action={<Button size="sm" onClick={load}>Reload</Button>}
        />
      ) : (
        <div className="space-y-3">
          {policies.map((policy) => (
            <Card key={policy.id} className="p-4">
              <div className="flex items-start justify-between gap-4">
                <div className="flex-1">
                  <p className="font-medium">{policy.name}</p>
                  <p className="text-xs text-muted-foreground">
                    <code>{policy.key}</code> · subject {policy.subject_type} · default{" "}
                    {policy.default_decision} · priority {policy.priority}
                  </p>
                </div>
                <div className="flex flex-col items-end gap-2">
                  <div className="flex gap-1">
                    <Badge variant={(STATUS_BADGE[policy.status] as any) || "secondary"}>{policy.status}</Badge>
                    <Badge variant={(ENFORCEMENT_BADGE[policy.enforcement] as any) || "secondary"}>
                      {policy.enforcement}
                    </Badge>
                  </div>
                  <div className="flex gap-1">
                    <Button size="sm" variant="outline" onClick={() => openDetail(policy.id)}>
                      Open
                    </Button>
                    {policy.status === "draft" && (
                      <Button size="sm" onClick={() => publish(policy.id)} disabled={saving}>
                        Publish
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {totalPages > 1 && (
        <div className="flex items-center justify-between">
          <p className="text-sm text-muted-foreground">Page {page} of {totalPages}</p>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
              Previous
            </Button>
            <Button size="sm" variant="outline" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>
              Next
            </Button>
          </div>
        </div>
      )}

      <Dialog open={Boolean(detail)} onOpenChange={(next) => !next && setDetail(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{detail?.name}</DialogTitle>
            <DialogDescription>{detail?.description || detail?.key}</DialogDescription>
          </DialogHeader>

          {detail && (
            <div className="space-y-5">
              <div className="flex flex-wrap gap-2">
                <Badge variant={(STATUS_BADGE[detail.status] as any) || "secondary"}>{detail.status}</Badge>
                <Badge variant="outline">{detail.active_rules ?? 0} active rule(s)</Badge>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setActivePolicyId(detail.id);
                    simulate();
                  }}
                >
                  <Play className="mr-2 h-4 w-4" /> Simulate
                </Button>
              </div>

              <div>
                <h3 className="mb-2 text-sm font-medium">Rules</h3>
                {(detail.rule_records || []).length === 0 ? (
                  <p className="text-sm text-muted-foreground">No rules yet.</p>
                ) : (
                  <ul className="space-y-2">
                    {detail.rule_records.map((rule) => (
                      <li key={rule.id} className="rounded border p-2 text-sm">
                        <div className="flex items-center justify-between">
                          <span className="font-medium">{rule.name}</span>
                          <Badge variant={rule.effect === "deny" ? "destructive" : rule.effect === "allow" ? "success" : "warning"}>
                            {rule.effect}
                          </Badge>
                        </div>
                        <p className="font-mono text-xs text-muted-foreground">
                          {rule.field} {rule.operator} {JSON.stringify(rule.value)}
                        </p>
                        {rule.explanation && (
                          <p className="text-xs text-muted-foreground">{rule.explanation}</p>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <form
                className="grid gap-2 md:grid-cols-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  addRule();
                }}
              >
                <Input
                  value={ruleForm.name}
                  onChange={(e) => setRuleForm({ ...ruleForm, name: e.target.value })}
                  placeholder="Rule name"
                />
                <Input
                  value={ruleForm.field}
                  onChange={(e) => setRuleForm({ ...ruleForm, field: e.target.value })}
                  placeholder="field (dotted path)"
                />
                <Input
                  value={ruleForm.operator}
                  onChange={(e) => setRuleForm({ ...ruleForm, operator: e.target.value })}
                  list="policy-operators"
                  placeholder="operator"
                />
                <Input
                  value={String(ruleForm.value)}
                  onChange={(e) => setRuleForm({ ...ruleForm, value: e.target.value })}
                  placeholder="value"
                />
                <Input
                  value={ruleForm.effect}
                  onChange={(e) => setRuleForm({ ...ruleForm, effect: e.target.value })}
                  list="rule-effects"
                  placeholder="effect"
                />
                <Input
                  value={ruleForm.explanation}
                  onChange={(e) => setRuleForm({ ...ruleForm, explanation: e.target.value })}
                  placeholder="explanation"
                />
                <Button type="submit" className="md:col-span-2" disabled={saving}>
                  {saving ? "Saving…" : "Add rule"}
                </Button>
              </form>

              <datalist id="policy-operators">
                {OPERATORS.map((op) => (
                  <option key={op} value={op} />
                ))}
              </datalist>
              <datalist id="rule-effects">
                {["allow", "deny", "warn"].map((effect) => (
                  <option key={effect} value={effect} />
                ))}
              </datalist>

              <div>
                <h3 className="mb-2 text-sm font-medium">Evaluation context</h3>
                <Textarea
                  rows={10}
                  className="font-mono text-xs"
                  value={contextText}
                  onChange={(e) => setContextText(e.target.value)}
                />
                <div className="mt-2 flex gap-2">
                  <Button variant="outline" onClick={simulate} disabled={saving}>
                    Simulate (no persist)
                  </Button>
                  <Button onClick={evaluate} disabled={saving}>
                    Evaluate & persist
                  </Button>
                </div>
                {simulation && (
                  <div className="mt-3 space-y-2">
                    <Badge variant={(DECISION_BADGE[simulation.decision] as any) || "secondary"}>
                      {simulation.decision}
                    </Badge>
                    {simulation.exception_id && (
                      <p className="text-xs text-warning">
                        An active exception relaxed this evaluation.
                      </p>
                    )}
                    <ul className="space-y-1 text-xs">
                      {(simulation.rule_results || []).map((result: any, index: number) => (
                        <li key={index} className="flex items-center gap-2">
                          {result.matched ? (
                            <CheckCircle2 className="h-3 w-3 text-success" />
                          ) : (
                            <XCircle className="h-3 w-3 text-muted-foreground" />
                          )}
                          <span>
                            {result.rule} ({result.field} {result.operator}) → {result.effect}
                          </span>
                        </li>
                      ))}
                    </ul>
                    <p className="text-xs text-muted-foreground">
                      Evaluated in {simulation.evaluation_ms}ms against{" "}
                      {(simulation.rule_results || []).length} rule(s)
                    </p>
                  </div>
                )}
              </div>

              {(detail.exception_records || []).length > 0 && (
                <div>
                  <h3 className="mb-2 text-sm font-medium">Exceptions</h3>
                  <ul className="space-y-1 text-xs">
                    {detail.exception_records.map((exception) => (
                      <li key={exception.id} className="flex items-center justify-between">
                        <span>
                          {exception.subject_type}:{exception.subject_id || "any"} — {exception.reason}
                        </span>
                        <Badge variant={exception.status === "active" ? "warning" : "secondary"}>
                          {exception.status}
                        </Badge>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      {evaluations.length > 0 && (
        <Card className="space-y-2 p-4">
          <h2 className="flex items-center gap-2 text-sm font-medium">
            <Shield className="h-4 w-4" /> Recent evaluations
          </h2>
          <ul className="space-y-1 text-xs">
            {evaluations.map((evaluation) => (
              <li key={evaluation.id} className="flex items-center gap-2">
                <Badge variant={(DECISION_BADGE[evaluation.decision] as any) || "secondary"}>
                  {evaluation.decision}
                </Badge>
                <span className="text-muted-foreground">
                  {evaluation.subject_type}
                  {evaluation.subject_id ? `:${evaluation.subject_id}` : ""} ·{" "}
                  {evaluation.matched_rules?.length || 0} rule(s) matched
                  {evaluation.simulated && " · simulated"}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <div className="grid gap-4 md:grid-cols-3">
        <Card className="flex items-center gap-3 p-4">
          <AlertTriangle className="h-5 w-5 text-warning" />
          <div>
            <p className="text-sm font-medium">Deny overrides</p>
            <p className="text-xs text-muted-foreground">The first deny rule wins</p>
          </div>
        </Card>
        <Card className="flex items-center gap-3 p-4">
          <Play className="h-5 w-5 text-muted-foreground" />
          <div>
            <p className="text-sm font-medium">Simulation mode</p>
            <p className="text-xs text-muted-foreground">Dry-run rules without enforcing</p>
          </div>
        </Card>
        <Card className="flex items-center gap-3 p-4">
          <Shield className="h-5 w-5 text-muted-foreground" />
          <div>
            <p className="text-sm font-medium">Expiring exceptions</p>
            <p className="text-xs text-muted-foreground">Granted with a hard expiry date</p>
          </div>
        </Card>
      </div>
    </div>
  );
}