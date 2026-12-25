"use client";

import { useState } from "react";
import { apiErrorMessage, apiGet } from "@/lib/api";

type Result = {
  items: { id: string; sku: string; name: string; warehouse_name: string; unit: string | null;
    on_hand: number; reserved: number; available: number; on_order: number;
    tracked_incoming: number; incoming_gap: number; issues: string[] }[];
  total: number; page: number; pages: number; evaluated_at: string;
};
const labels: Record<string, string> = {
  available_mismatch: "Available balance differs from on-hand minus reserved",
  over_reserved: "Reserved quantity exceeds on-hand",
  incoming_underfunded: "Open receiving plans exceed recorded on-order balance",
};

export function StockBalanceDiagnostics() {
  const [result, setResult] = useState<Result | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  async function load(page: number) {
    setLoading(true);
    setError("");
    try {
      setResult(await apiGet<Result>("/private/inventory-control/balance-diagnostics", { page }));
    } catch (e) {
      setError(apiErrorMessage(e, "Could not load balance diagnostics"));
    } finally { setLoading(false); }
  }
  return <section className="space-y-3 rounded-xl border border-border bg-white p-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h2 className="font-semibold">Balance diagnostics</h2>
        <p className="text-sm text-text-muted">Review stock and incoming commitment discrepancies. This check makes no changes.</p></div>
      <button className="rounded-lg border border-border px-3 py-2 text-sm" disabled={loading}
        onClick={() => void load(1)}>{loading ? "Checking…" : result ? "Refresh check" : "Run check"}</button>
    </div>
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    {result && <div className="space-y-3">
      <p className="text-sm">{result.total} items with discrepancies · {new Date(result.evaluated_at).toLocaleString()}</p>
      {result.items.map(row => <div key={row.id} className="rounded-lg border border-border p-3 text-sm">
        <p className="font-medium">{row.sku} · {row.name} · {row.warehouse_name}</p>
        <ul className="list-disc pl-5 text-red-700">{row.issues.map(issue => <li key={issue}>{labels[issue] || issue}</li>)}</ul>
        <p>On hand {row.on_hand} · Reserved {row.reserved} · Available {row.available}</p>
        <p>On order {row.on_order} · Tracked incoming {row.tracked_incoming} {row.unit || ""}</p>
      </div>)}
      {result.pages > 1 && <div className="flex items-center gap-3 text-sm">
        <button disabled={loading || result.page <= 1} onClick={() => void load(result.page - 1)}>Previous</button>
        <span>Page {result.page} of {result.pages}</span>
        <button disabled={loading || result.page >= result.pages} onClick={() => void load(result.page + 1)}>Next</button>
      </div>}
    </div>}
  </section>;
}
