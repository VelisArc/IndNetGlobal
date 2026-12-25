"use client";
import { useEffect, useState } from "react";
import { apiGet, apiErrorMessage } from "@/lib/api";
import { Button } from "@/components/ui/button";

type Report = {
  id: string;
  title: string;
  category: string;
  description: string;
  status: string;
  created_at: string;
};
type Event = {
  kind: string;
  status: string;
  public_message: string | null;
  created_at: string;
};
type Detail = Report & { events: Event[] };
type Page = { items: Report[]; page: number; totalPages: number };

export function FeedbackHistory() {
  const [page, setPage] = useState(1);
  const [reports, setReports] = useState<Page | null>(null);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    apiGet<Page>("/private/feedback/mine", { page })
      .then((result) => {
        if (active) setReports(result);
      })
      .catch((caught) => {
        if (active)
          setError(apiErrorMessage(caught, "Could not load your reports"));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [page]);
  const open = async (id: string) => {
    setLoading(true);
    setError("");
    try {
      setDetail(await apiGet<Detail>(`/private/feedback/mine/${id}`));
    } catch (caught) {
      setError(apiErrorMessage(caught, "Could not load report"));
    } finally {
      setLoading(false);
    }
  };
  return (
    <div className="space-y-3 text-sm">
      {error && (
        <p role="alert" className="text-red-700">
          {error}
        </p>
      )}
      {loading && <p role="status">Loading reports…</p>}
      {detail ? (
        <>
          <Button variant="outline" size="sm" onClick={() => setDetail(null)}>
            Back to reports
          </Button>
          <h3 className="font-semibold">{detail.title}</h3>
          <p className="whitespace-pre-wrap">{detail.description}</p>
          <p>Status · {detail.status.replace(/_/g, " ")}</p>
          <ul className="space-y-2">
            {detail.events.map((event, index) => (
              <li key={index} className="rounded border border-border p-2">
                <p className="text-xs text-text-muted">
                  {new Date(event.created_at).toLocaleString()} ·{" "}
                  {event.kind === "reply"
                    ? "Support reply"
                    : event.status.replace(/_/g, " ")}
                </p>
                {event.public_message && (
                  <p className="mt-1 whitespace-pre-wrap">
                    {event.public_message}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </>
      ) : (
        <>
          {!loading && reports?.items.length === 0 && (
            <p>No reports linked to this account yet.</p>
          )}
          {reports?.items.map((report) => (
            <button
              key={report.id}
              type="button"
              disabled={loading}
              onClick={() => void open(report.id)}
              className="flex w-full justify-between gap-3 rounded border border-border p-3 text-left"
            >
              <span>{report.title}</span>
              <span className="text-xs capitalize text-text-muted">
                {report.status.replace(/_/g, " ")}
              </span>
            </button>
          ))}
          {reports && reports.totalPages > 1 && (
            <div className="flex items-center justify-between">
              <Button
                size="sm"
                variant="outline"
                disabled={page <= 1 || loading}
                onClick={() => setPage(page - 1)}
              >
                Previous
              </Button>
              <span>
                {page} / {reports.totalPages}
              </span>
              <Button
                size="sm"
                variant="outline"
                disabled={page >= reports.totalPages || loading}
                onClick={() => setPage(page + 1)}
              >
                Next
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
