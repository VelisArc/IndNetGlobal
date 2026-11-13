"use client";
import { Button } from "@/components/ui/button";
import type { WorkflowEntry } from "@/lib/workflow";
export function WorkflowTimeline({
  entries,
  hasMore,
  loading,
  onMore,
}: {
  entries: WorkflowEntry[];
  hasMore: boolean;
  loading: boolean;
  onMore: () => void;
}) {
  return (
    <section className="space-y-3">
      <h2 className="font-semibold">Activity history</h2>
      <ol className="space-y-2">
        {entries.map((entry) => (
          <li
            key={entry.id}
            className="rounded-lg border border-border bg-white p-3"
          >
            <div className="flex flex-wrap justify-between gap-2 text-xs text-text-muted">
              <strong>{entry.actor_name}</strong>
              <time dateTime={entry.created_at}>
                {new Date(entry.created_at).toLocaleString()}
              </time>
            </div>
            <p className="mt-2 whitespace-pre-wrap text-sm">{entry.message}</p>
            {entry.metadata && (
              <details className="mt-2 text-xs text-text-muted">
                <summary className="cursor-pointer">Details</summary>
                <pre className="mt-2 max-h-44 overflow-auto whitespace-pre-wrap break-all">
                  {JSON.stringify(entry.metadata, null, 2)}
                </pre>
              </details>
            )}
          </li>
        ))}
      </ol>
      {hasMore && (
        <Button variant="outline" disabled={loading} onClick={onMore}>
          {loading ? "Loading…" : "Earlier activity"}
        </Button>
      )}
    </section>
  );
}
