"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, ListChecks } from "lucide-react";
import { apiErrorMessage, apiGet } from "@/lib/api";
import { useAuthStore } from "@/stores/auth-store";

export function OperationsOverview() {
  const orgId = useAuthStore((s) => s.user?.organization_id);
  const [summary, setSummary] = useState<{
    mine: number;
    overdue: number;
    due_soon: number;
    critical: number;
  } | null>(null);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    setSummary(null);
    setError("");
    apiGet<{
      mine: number;
      overdue: number;
      due_soon: number;
      critical: number;
    }>("/private/operations/summary")
      .then((data) => {
        if (active) setSummary(data);
      })
      .catch((e) => {
        if (active)
          setError(apiErrorMessage(e, "Could not load operations summary"));
      });
    return () => {
      active = false;
    };
  }, [orgId, retry]);
  return (
    <section
      className="border border-slate-200 bg-white p-5"
      aria-label="Operations summary"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
          <ListChecks size={17} /> Operations follow-ups
        </h2>
        <Link
          href="/workspace/operations"
          className="flex items-center gap-1 text-xs font-semibold text-slate-700"
        >
          Open Operations Center <ArrowRight size={13} />
        </Link>
      </div>
      {error ? (
        <p role="alert" className="mt-3 text-sm text-red-600">
          {error}{" "}
          <button onClick={() => setRetry((n) => n + 1)} className="underline">
            Retry
          </button>
        </p>
      ) : !summary ? (
        <p role="status" className="mt-3 text-xs text-slate-500">
          Loading team follow-ups…
        </p>
      ) : (
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            {
              label: "Assigned to me",
              value: summary.mine,
              query: "?mine=true",
            },
            {
              label: "Overdue tasks",
              value: summary.overdue,
              query: "?overdue=true",
            },
            { label: "Due in 7 days", value: summary.due_soon, query: "" },
            {
              label: "Critical tasks",
              value: summary.critical,
              query: "?priority=critical",
            },
          ].map((item) => (
            <Link
              key={item.label}
              href={`/workspace/operations${item.query}`}
              className="border border-slate-100 p-3 hover:border-slate-400"
            >
              <p className="text-xs text-slate-500">{item.label}</p>
              <p className="mt-1 text-xl font-bold text-slate-900">
                {item.value}
              </p>
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}
