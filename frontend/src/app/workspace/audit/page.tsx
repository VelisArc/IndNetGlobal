"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Clock, Search, AlertCircle } from "lucide-react";
import { apiGet } from "@/lib/api";
import { AuditEvidence } from "@/components/audit-evidence";
import { AuditInsightsPanel } from "@/components/audit-insights-panel";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Pagination } from "@/components/ui/pagination";
import { Tabs } from "@/components/ui/tabs";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { toast } from "sonner";

const tabs = [
  { id: "all", label: "All Activity" },
  { id: "create", label: "Created" },
  { id: "update", label: "Updates" },
  { id: "delete", label: "Deletions" },
  { id: "approve", label: "Approvals" },
];

function classifySeverity(action?: string): "critical" | "warn" | "info" {
  const value = String(action || "").toLowerCase();
  if (/(^|[._-])(delete|deleted|remove|removed|purge|purged|revoke|revoked|suspend|suspended|block|blocked|ban|banned)([._-]|$)/.test(value)) {
    return "critical";
  }
  if (/(^|[._-])(update|updated|edit|edited|reject|rejected|fail|failed|cancel|cancelled|quarantine|quarantined|warn)([._-]|$)/.test(value)) {
    return "warn";
  }
  return "info";
}

function actionBadgeVariant(action?: string): "success" | "danger" | "warning" | "info" {
  const value = String(action || "").toLowerCase();
  if (/(^|[._-])(create|created|grant|granted|approve|approved|verify|verified)([._-]|$)/.test(value)) {
    return "success";
  }
  if (/(^|[._-])(delete|deleted|remove|removed|purge|purged|revoke|revoked|reject|rejected|suspend|suspended)([._-]|$)/.test(value)) {
    return "danger";
  }
  if (/(^|[._-])(update|updated|edit|edited|cancel|cancelled|retry|failed)([._-]|$)/.test(value)) {
    return "warning";
  }
  return "info";
}

export default function AuditLogPage() {
  const [logs, setLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [activeTab, setActiveTab] = useState("all");
  const [searchInput, setSearchInput] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [severityFilter, setSeverityFilter] = useState<"all" | "critical" | "warn" | "info">("all");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const requestSeq = useRef(0);

  const fetchLogs = useCallback(async () => {
    const seq = ++requestSeq.current;
    setLoading(true);
    setLoadError("");
    try {
      const params: Record<string, string | number> = { page, limit: 20 };
      if (activeTab !== "all") params.action_kind = activeTab;
      if (appliedSearch) params.q = appliedSearch;
      const data = await apiGet<{ logs: any[]; totalPages?: number; total?: number }>(
        "/private/audit/logs",
        params,
      );
      if (seq !== requestSeq.current) return;

      const mappedLogs = (data.logs ?? []).map((log) => ({
        ...log,
        severity: classifySeverity(log.action),
      }));

      const total = data.total ?? (data.logs ?? []).length;
      setLogs(mappedLogs);
      setTotalPages((data.totalPages ?? Math.ceil(total / 20)) || 1);
    } catch {
      if (seq !== requestSeq.current) return;
      setLogs([]);
      setLoadError("Could not load audit logs right now.");
      toast.error("Failed to load audit logs");
    } finally {
      if (seq === requestSeq.current) setLoading(false);
    }
  }, [activeTab, page, appliedSearch]);

  useEffect(() => {
    void fetchLogs();
  }, [fetchLogs]);

  const handleTabChange = (nextTab: string) => {
    setActiveTab(nextTab);
    setPage(1);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setAppliedSearch(searchInput.trim());
    setPage(1);
  };

  const filteredLogs = logs.filter((log) =>
    severityFilter === "all" ? true : log.severity === severityFilter,
  );

  const getSeverityBadge = (sev: string) => {
    if (sev === "critical")
      return (
        <Badge variant="danger" size="sm">
          CRITICAL
        </Badge>
      );
    if (sev === "warn")
      return (
        <Badge variant="warning" size="sm">
          WARN
        </Badge>
      );
    return (
      <Badge variant="info" size="sm">
        INFO
      </Badge>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-text">Audit Log</h2>
          <p className="text-sm text-text-muted mt-1">
            Track all changes and activities in your workspace
          </p>
        </div>
        <div className="flex items-center gap-1.5 flex-wrap">
          {(["all", "critical", "warn", "info"] as const).map((level) => (
            <button
              key={level}
              type="button"
              onClick={() => setSeverityFilter(level)}
              className={`px-2.5 py-1 text-xs font-semibold uppercase rounded border transition-colors ${
                severityFilter === level
                  ? "bg-primary-600 text-white border-primary-600"
                  : "bg-white text-text-muted border-border hover:bg-surface-muted"
              }`}
            >
              {level}
            </button>
          ))}
        </div>
      </div>

      <AuditEvidence />

      <AuditInsightsPanel />

      <Tabs tabs={tabs} activeTab={activeTab} onChange={handleTabChange} />

      <form onSubmit={handleSearchSubmit}>
        <Input
          placeholder="Search activity and press Enter..."
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          leftIcon={<Search className="w-4 h-4" />}
        />
      </form>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3, 4, 5].map((i) => (
            <Skeleton key={i} variant="card" />
          ))}
        </div>
      ) : loadError ? (
        <EmptyState
          icon={<AlertCircle className="w-8 h-8 text-danger-500" />}
          title="Unable to load audit logs"
          description={loadError}
        />
      ) : filteredLogs.length === 0 ? (
        <EmptyState
          icon={<Clock className="w-8 h-8 text-text-light" />}
          title="No matching logs found"
          description="Try clearing your search query or switching the severity filter."
        />
      ) : (
        <div className="space-y-2 animate-fade-in">
          {filteredLogs.map((log) => (
            <Card key={log.id}>
              <div className="flex items-center gap-3">
                <div
                  className={`w-2 h-2  shrink-0 ${
                    log.severity === "critical"
                      ? "bg-danger-500"
                      : log.severity === "warn"
                        ? "bg-warning-500"
                        : "bg-success-500"
                  }`}
                />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-medium text-text text-sm capitalize">
                      {log.action || "action"} {log.resource_type || "item"}
                    </span>
                    <Badge variant={actionBadgeVariant(log.action)}>
                      {log.action}
                    </Badge>
                    {getSeverityBadge(log.severity)}
                  </div>
                  <p className="text-xs text-text-muted mt-0.5">
                    {log.resource_id && (
                      <span className="font-mono">
                        {log.resource_id.slice(0, 8)} •{" "}
                      </span>
                    )}
                    {new Date(log.created_at).toLocaleDateString()}{" "}
                    {new Date(log.created_at).toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                    {log.actor_user_id && (
                      <span> • by {log.actor_user_id.slice(0, 8)}</span>
                    )}
                  </p>
                </div>
                {log.metadata && (
                  <div className="text-xs text-text-muted bg-surface-muted rounded-lg px-3 py-1.5 max-w-[250px] truncate hidden sm:block">
                    {typeof log.metadata === "object"
                      ? JSON.stringify(log.metadata).slice(0, 70)
                      : String(log.metadata).slice(0, 70)}
                  </div>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}

      {totalPages > 1 && (
        <div className="mt-4">
          <Pagination
            currentPage={page}
            totalPages={totalPages}
            onPageChange={setPage}
          />
        </div>
      )}
    </div>
  );
}
