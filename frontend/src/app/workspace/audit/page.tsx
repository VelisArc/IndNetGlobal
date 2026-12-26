"use client";

import React, { useEffect, useState } from "react";
import { Clock, Search, Filter } from "lucide-react";
import { apiGet } from "@/lib/api";
import { AuditEvidence } from "@/components/audit-evidence";
import { AuditInsightsPanel } from "@/components/audit-insights-panel";
import { Card } from "@/components/ui/card";
import { Badge, getStatusBadge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Pagination } from "@/components/ui/pagination";
import { Tabs } from "@/components/ui/tabs";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { Toaster, toast } from "sonner";

const tabs = [
  { id: "all", label: "All Activity" },
  { id: "create", label: "Created" },
  { id: "update", label: "Updates" },
  { id: "delete", label: "Deletions" },
  { id: "approve", label: "Approvals" },
];

export default function AuditLogPage() {
  const [logs, setLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState("all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  // Customizer state
  const [config, setConfig] = useState({
    severity: "all",
    refresh: true,
  });

  const loadConfig = () => {
    if (typeof window !== "undefined") {
      setConfig({
        severity: localStorage.getItem("indnet_audit_severity") || "all",
        refresh: localStorage.getItem("indnet_audit_refresh") !== "false",
      });
    }
  };

  const fetchLogs = async () => {
    setLoading(true);
    try {
      const params: any = { page, limit: 20 };
      if (activeTab !== "all") params.action_kind = activeTab;
      if (search) params.q = search;
      const data = await apiGet<{ logs: any[]; totalPages: number }>(
        "/private/audit/logs",
        params,
      );

      // Normalize display severity from audit actions.
      const mappedLogs = (data.logs ?? []).map((log) => {
        let severity = "info";
        if (log.action === "delete") severity = "critical";
        else if (log.action === "update" || log.action === "reject")
          severity = "warn";
        else if (log.action === "approve") severity = "info";
        return { ...log, severity };
      });

      const total = (data as any).total ?? (data.logs ?? []).length;
      setLogs(mappedLogs);
      setTotalPages((data.totalPages ?? Math.ceil(total / 20)) || 1);
    } catch {
      setLogs([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLogs();
    loadConfig();

    const handleUpdate = (e: Event) => {
      const customEvent = e as CustomEvent;
      if (
        customEvent.detail?.reset ||
        ["auditSeverity", "auditRefresh"].includes(customEvent.detail?.key)
      ) {
        loadConfig();
      }
    };
    window.addEventListener("indnet-ecosystem-update", handleUpdate);
    return () =>
      window.removeEventListener("indnet-ecosystem-update", handleUpdate);
  }, [activeTab, page]);

  useEffect(() => {
    setPage(1);
  }, [activeTab, search]);

  // Filter logs locally according to Sourcing Customizer severity choice
  const filteredLogs = logs.filter((log) => {
    if (config.severity === "all") return true;
    return log.severity === config.severity;
  });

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
      <Toaster position="top-right" />
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-text">Audit Log</h2>
          <p className="text-sm text-text-muted mt-1">
            Track all changes and activities in your workspace &mdash;{" "}
            <span className="font-semibold text-primary-600">
              Severity Mode: {config.severity.toUpperCase()}, Push Ticker:{" "}
              {config.refresh ? "STREAMING" : "OFF"}
            </span>
          </p>
        </div>
      </div>

      <AuditEvidence />

      <AuditInsightsPanel />

      <Tabs tabs={tabs} activeTab={activeTab} onChange={setActiveTab} />

      <Input
        placeholder="Search activity..."
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        leftIcon={<Search className="w-4 h-4" />}
        onKeyDown={(e) => e.key === "Enter" && fetchLogs()}
      />

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3, 4, 5].map((i) => (
            <Skeleton key={i} variant="card" />
          ))}
        </div>
      ) : filteredLogs.length === 0 ? (
        <EmptyState
          icon={<Clock className="w-8 h-8 text-text-light" />}
          title="No matching logs found"
          description="Try adjusting the severity filters in the Sourcing Customizer drawer."
        />
      ) : (
        <div className="space-y-2 animate-fade-in">
          {filteredLogs.map((log) => (
            <Card key={log.id}>
              <div className="flex items-center gap-3">
                <div
                  className={`w-2 h-2  shrink-0 ${
                    log.severity === "critical"
                      ? "bg-danger-500 animate-pulse"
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
                    <Badge
                      variant={
                        log.action === "create"
                          ? "success"
                          : log.action === "delete"
                            ? "danger"
                            : "info"
                      }
                    >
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
