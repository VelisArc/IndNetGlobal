"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  AlertOctagon,
  FileJson,
  GitCompare,
  Plus,
  RefreshCw,
  ShieldCheck,
  Users,
} from "@/components/icons/lucide-fallback";
import { dataContractsApi, DataContract } from "@/lib/governance-intelligence-api";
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
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ZodIssue } from "zod";
import * as z from "zod";

const STATUS_BADGE: Record<string, string> = {
  draft: "secondary",
  published: "success",
  deprecated: "warning",
  archived: "muted",
};

const HEALTH_BADGE: Record<string, string> = {
  healthy: "success",
  degraded: "warning",
  failing: "destructive",
};

const SEVERITY_BADGE: Record<string, string> = {
  info: "secondary",
  warning: "warning",
  critical: "destructive",
};

const createSchema = z.object({
  name: z.string().min(3, "Name must be at least 3 characters"),
  domain: z.string().min(2, "Domain is required"),
  owner_team: z.string().min(2, "Owner team is required"),
  description: z.string().optional(),
  compatibility_mode: z.string().default("backward"),
  partition_key: z.string().optional(),
  freshness_sla_minutes: z.coerce.number().min(1).optional(),
});

type CreateValues = z.infer<typeof createSchema>;

const DEFAULT_SCHEMA = JSON.stringify(
  {
    type: "object",
    required: ["order_id", "status"],
    properties: {
      order_id: { type: "string", format: "uuid" },
      status: { type: "string", enum: ["pending", "paid", "shipped", "delivered"] },
      total: { type: "number", nullable: true },
      currency: { type: "string", enum: ["USD", "EUR", "GBP"] },
      created_at: { type: "string", format: "date-time" },
    },
  },
  null,
  2,
);

export default function DataContractsPage() {
  const [contracts, setContracts] = useState<DataContract[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [openCreate, setOpenCreate] = useState(false);
  const [publishTarget, setPublishTarget] = useState<DataContract | null>(null);
  const [validateTarget, setValidateTarget] = useState<DataContract | null>(null);
  const [saving, setSaving] = useState(false);
  const [summary, setSummary] = useState<Record<string, any> | null>(null);
  const [detail, setDetail] = useState<Record<string, any> | null>(null);
  const [schemaText, setSchemaText] = useState(DEFAULT_SCHEMA);
  const [versionText, setVersionText] = useState("1.1.0");
  const [payloadText, setPayloadText] = useState(
    JSON.stringify({ order_id: "not-a-uuid", status: "unknown" }, null, 2),
  );
  const [validation, setValidation] = useState<Record<string, any> | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await dataContractsApi.list({
        status: statusFilter === "all" ? undefined : statusFilter,
        page,
        limit: 20,
      });
      const payload = res.data as any;
      setContracts(payload.contracts || payload.items || []);
      setTotal(payload.total || 0);
      setTotalPages(payload.totalPages || 1);
    } catch {
      setContracts([]);
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter]);

  const loadSummary = useCallback(async () => {
    try {
      const res = await dataContractsApi.summary();
      setSummary(res.data);
    } catch {}
  }, []);

  useEffect(() => {
    load();
  }, [load]);
  useEffect(() => {
    loadSummary();
  }, [loadSummary]);

  const parseSchema = (): Record<string, unknown> | null => {
    try {
      return JSON.parse(schemaText);
    } catch {
      toast.error("Schema is not valid JSON");
      return null;
    }
  };

  const handleCreate = async (values: CreateValues) => {
    setSaving(true);
    try {
      await dataContractsApi.create({
        name: values.name,
        domain: values.domain,
        owner_team: values.owner_team,
        description: values.description || undefined,
        compatibility_mode: values.compatibility_mode as any,
        partition_key: values.partition_key || undefined,
        freshness_sla_minutes: values.freshness_sla_minutes || undefined,
      });
      toast.success("Contract created");
      setOpenCreate(false);
      load();
      loadSummary();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to create contract");
    } finally {
      setSaving(false);
    }
  };

  const publish = async () => {
    if (!publishTarget) return;
    const schema = parseSchema();
    if (!schema) return;
    setSaving(true);
    try {
      await dataContractsApi.publishVersion(publishTarget.id, {
        schema_definition: schema,
        version: versionText,
      });
      toast.success(`Version ${versionText} published`);
      setPublishTarget(null);
      load();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Publish rejected");
    } finally {
      setSaving(false);
    }
  };

  const validate = async () => {
    if (!validateTarget) return;
    let payload: Record<string, unknown>;
    try {
      payload = JSON.parse(payloadText);
    } catch {
      toast.error("Payload is not valid JSON");
      return;
    }
    setSaving(true);
    try {
      const res = await dataContractsApi.validate(validateTarget.id, { payload });
      setValidation(res.data);
      const result = res.data as any;
      if (result.valid) {
        toast.success("Payload conforms to the contract");
      } else {
        toast.error(`${result.errors.length} validation error(s)`);
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Validation failed");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <Toaster position="top-right" />

      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Data Contracts</h1>
          <p className="text-sm text-muted-foreground">
            Schema registry, version compatibility, payload validation and consumer subscriptions
          </p>
        </div>
        <Button
          size="sm"
          onClick={() => setOpenCreate(true)}
        >
          <Plus className="mr-2 h-4 w-4" /> New contract
        </Button>
      </div>

      {summary && (
        <div className="grid gap-4 md:grid-cols-4">
          <Card className="p-4">
            <p className="text-xs text-muted-foreground">Contracts</p>
            <p className="text-2xl font-semibold">{summary.total_contracts}</p>
          </Card>
          <Card className="p-4">
            <p className="text-xs text-muted-foreground">Active subscribers</p>
            <p className="text-2xl font-semibold">{summary.active_subscribers}</p>
          </Card>
          <Card className="p-4">
            <p className="text-xs text-muted-foreground">Open violations</p>
            <p className="text-2xl font-semibold text-destructive">{summary.open_violations}</p>
          </Card>
          <Card className="p-4">
            <p className="text-xs text-muted-foreground">Critical</p>
            <p className="text-2xl font-semibold">
              {summary.open_by_severity?.critical || 0}
            </p>
          </Card>
        </div>
      )}

      <Card className="flex gap-3 p-4">
        <div className="flex-1">
          <Input
            value={statusFilter}
            onChange={(e) => {
              setPage(1);
              setStatusFilter(e.target.value);
            }}
            placeholder="Status (draft, published, deprecated, archived)"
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
      ) : contracts.length === 0 ? (
        <EmptyState
          title="No data contracts"
          description="Register a dataset contract to start governing schema changes."
          action={<Button onClick={() => setOpenCreate(true)}>Create contract</Button>}
        />
      ) : (
        <div className="space-y-3">
          {contracts.map((contract) => (
            <Card key={contract.id} className="p-4">
              <div className="flex items-start justify-between gap-4">
                <div className="flex-1">
                  <p className="font-medium">{contract.name}</p>
                  <p className="text-xs text-muted-foreground">
                    domain {contract.domain} · owner {contract.owner_team} · version{" "}
                    <code>{contract.current_version}</code> · compatibility {contract.compatibility_mode}
                  </p>
                </div>
                <div className="flex flex-col items-end gap-2">
                  <div className="flex gap-1">
                    <Badge variant={(STATUS_BADGE[contract.status] as any) || "secondary"}>
                      {contract.status}
                    </Badge>
                    {contract.freshness_sla_minutes && (
                      <Badge variant="outline">SLA {contract.freshness_sla_minutes}m</Badge>
                    )}
                  </div>
                  <div className="flex gap-1">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={async () => {
                        try {
                          const res = await dataContractsApi.get(contract.id);
                          setDetail(res.data);
                        } catch {}
                      }}
                    >
                      <ShieldCheck className="mr-2 h-4 w-4" /> Detail
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setPublishTarget(contract);
                        setSchemaText(DEFAULT_SCHEMA);
                        setVersionText("1.1.0");
                      }}
                    >
                      <GitCompare className="mr-2 h-4 w-4" /> Publish version
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setValidateTarget(contract);
                        setValidation(null);
                        setPayloadText(
                          JSON.stringify({ order_id: "not-a-uuid", status: "unknown" }, null, 2),
                        );
                      }}
                    >
                      <FileJson className="mr-2 h-4 w-4" /> Validate
                    </Button>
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

      <Dialog open={openCreate} onOpenChange={setOpenCreate}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>New data contract</DialogTitle>
            <DialogDescription>Register a dataset with an owner, domain and compatibility mode.</DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const formData = new FormData(e.currentTarget);
              const parsed = createSchema.safeParse({
                name: formData.get("name"),
                domain: formData.get("domain"),
                owner_team: formData.get("owner_team"),
                description: formData.get("description"),
                compatibility_mode: formData.get("compatibility_mode") || "backward",
                partition_key: formData.get("partition_key"),
                freshness_sla_minutes: formData.get("freshness_sla_minutes") || undefined,
              });
              if (!parsed.success) {
                toast.error(
                  parsed.error.issues.map((i: ZodIssue) => `${i.path.join(".")}: ${i.message}`).join(", "),
                );
                return;
              }
              handleCreate(parsed.data);
            }}
            className="space-y-4"
          >
            <div>
              <label className="text-sm font-medium">Name</label>
              <Input name="name" placeholder="orders.core" />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="text-sm font-medium">Domain</label>
                <Input name="domain" placeholder="orders" />
              </div>
              <div>
                <label className="text-sm font-medium">Owner team</label>
                <Input name="owner_team" placeholder="commerce-platform" />
              </div>
            </div>
            <div>
              <label className="text-sm font-medium">Description</label>
              <Input name="description" />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="text-sm font-medium">Compatibility mode</label>
                <Input name="compatibility_mode" defaultValue="backward" list="compat-modes" />
              </div>
              <div>
                <label className="text-sm font-medium">Partition key</label>
                <Input name="partition_key" placeholder="created_at" />
              </div>
            </div>
            <div>
              <label className="text-sm font-medium">Freshness SLA (minutes)</label>
              <Input name="freshness_sla_minutes" type="number" min={1} placeholder="60" />
            </div>
            <DialogFooter>
              <Button type="submit" disabled={saving}>
                {saving ? "Creating…" : "Create contract"}
              </Button>
            </DialogFooter>
          </form>
          <datalist id="compat-modes">
            {["none", "backward", "forward", "full"].map((m) => (
              <option key={m} value={m} />
            ))}
          </datalist>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(publishTarget)}
        onOpenChange={(next) => {
          if (!next) setPublishTarget(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Publish — {publishTarget?.name}</DialogTitle>
            <DialogDescription>
              The version number is derived automatically from the compatibility analysis unless you set it.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <label className="text-sm font-medium">Version</label>
              <Input value={versionText} onChange={(e) => setVersionText(e.target.value)} />
            </div>
            <div>
              <label className="text-sm font-medium">JSON Schema</label>
              <Textarea
                rows={14}
                className="font-mono text-xs"
                value={schemaText}
                onChange={(e) => setSchemaText(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button onClick={publish} disabled={saving}>
              {saving ? "Publishing…" : "Publish version"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(validateTarget)}
        onOpenChange={(next) => {
          if (!next) setValidateTarget(null);
        }}
      >
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>Validate payload — {validateTarget?.name}</DialogTitle>
            <DialogDescription>
              Validates against the contract's current version. Violations are recorded for active subscribers.
            </DialogDescription>
          </DialogHeader>
          <Textarea
            rows={12}
            className="font-mono text-xs"
            value={payloadText}
            onChange={(e) => setPayloadText(e.target.value)}
          />
          {validation && (
            <div className="space-y-2">
              <Badge variant={validation.valid ? "success" : "destructive"}>
                {validation.valid ? "Valid" : `${validation.errors?.length || 0} error(s)`}
              </Badge>
              <ul className="space-y-1 text-xs">
                {(validation.errors || []).map((error: any, index: number) => (
                  <li key={index} className="flex gap-2">
                    <AlertOctagon className="h-3 w-3 text-destructive" />
                    <span>
                      <code>{error.field}</code> — {error.message}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <DialogFooter>
            <Button onClick={validate} disabled={saving}>
              {saving ? "Validating…" : "Validate payload"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(detail)}
        onOpenChange={(next) => {
          if (!next) setDetail(null);
        }}
      >
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{detail?.name}</DialogTitle>
            <DialogDescription>{detail?.description}</DialogDescription>
          </DialogHeader>
          {detail && (
            <div className="space-y-4 text-sm">
              <div className="flex gap-2">
                <Badge variant={(STATUS_BADGE[detail.status] as any) || "secondary"}>{detail.status}</Badge>
                <Badge variant={(HEALTH_BADGE[detail.health] as any) || "success"}>{detail.health}</Badge>
                <Badge variant="outline">{detail.active_subscribers} subscribers</Badge>
                <Badge variant="outline">{detail.open_violations} open violations</Badge>
              </div>

              <div>
                <h3 className="mb-1 flex items-center gap-2 font-medium">
                  <Users className="h-4 w-4" /> Subscribers
                </h3>
                {(detail.subscription_records || []).length === 0 ? (
                  <p className="text-muted-foreground">No consumers registered.</p>
                ) : (
                  <ul className="space-y-1">
                    {detail.subscription_records.map((sub: any) => (
                      <li key={sub.id} className="flex justify-between">
                        <span>
                          {sub.consumer} (min {sub.min_version})
                        </span>
                        <Badge variant="outline">{sub.status}</Badge>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div>
                <h3 className="mb-1 font-medium">Versions</h3>
                <ul className="space-y-1">
                  {(detail.version_records || []).map((version: any) => (
                    <li key={version.id} className="flex justify-between">
                      <span>
                        <code>{version.version}</code>
                      </span>
                      <span className="text-muted-foreground">
                        {version.breaking_changes?.length || 0} breaking change(s)
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              <div>
                <h3 className="mb-1 font-medium">Violations</h3>
                {(detail.violation_records || []).length === 0 ? (
                  <p className="text-muted-foreground">None.</p>
                ) : (
                  <ul className="space-y-1">
                    {detail.violation_records.map((violation: any) => (
                      <li key={violation.id} className="flex items-center justify-between gap-2">
                        <span className="truncate">{violation.details}</span>
                        <Badge variant={(SEVERITY_BADGE[violation.severity] as any) || "secondary"}>
                          {violation.severity}
                        </Badge>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}