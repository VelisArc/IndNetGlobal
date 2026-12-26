"use client";

import { useRef, useState } from "react";
import { AlertCircle, CheckCircle2, Download, Upload } from "lucide-react";
import { toast } from "sonner";
import { apiErrorMessage, apiPost } from "@/lib/api";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

type PreviewRow = {
  row: number;
  sku?: string;
  action?: string;
  valid: boolean;
  errors: string[];
  warnings?: string[];
};

type ValidationPreview = {
  total: number;
  valid_count: number;
  invalid_count: number;
  create_count?: number;
  update_count?: number;
  skip_count?: number;
  rows: PreviewRow[];
};

export function BulkImportModal({
  isOpen,
  onClose,
  title,
  description,
  templateFilename,
  templateCsv,
  validateUrl,
  commitUrl,
  extraPayload,
  idempotent = false,
  onCommitted,
}: {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  description: string;
  templateFilename: string;
  templateCsv: string;
  validateUrl: string;
  commitUrl: string;
  extraPayload?: Record<string, unknown>;
  idempotent?: boolean;
  onCommitted: () => void;
}) {
  const [csvText, setCsvText] = useState("");
  const [atomic, setAtomic] = useState(true);
  const [preview, setPreview] = useState<ValidationPreview | null>(null);
  const [busy, setBusy] = useState<"" | "validate" | "commit">("");
  const request = useRef<{ key: string; id: string; storageKey?: string } | null>(null);
  const [failures, setFailures] = useState<Array<{ row: number; errors: string[] }>>([]);

  const downloadTemplate = () => {
    const blob = new Blob([`\uFEFF${templateCsv}`], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = templateFilename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      toast.error("CSV file must be 5 MB or smaller");
      return;
    }
    const text = await file.text();
    setCsvText(text);
    setPreview(null);
  };

  const validate = async () => {
    if (!csvText.trim()) {
      toast.error("Paste CSV content or upload a CSV file first");
      return;
    }
    setBusy("validate");
    try {
      const result = await apiPost<ValidationPreview>(validateUrl, {
        ...(extraPayload || {}),
        csv: csvText,
      });
      setPreview(result);
    } catch (err) {
      toast.error(apiErrorMessage(err, "Validation failed"));
    } finally {
      setBusy("");
    }
  };

  const commit = async () => {
    if (!csvText.trim()) return;
    setBusy("commit");
    try {
      const payload = { ...(extraPayload || {}), csv: csvText, atomic };
      if (idempotent) {
        const key = JSON.stringify(payload);
        if (!request.current || request.current.key !== key) {
          const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key));
          const hash = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
          const storageKey = "bulk-import:" + commitUrl + ":" + hash;
          let id = crypto.randomUUID();
          try {
            id = sessionStorage.getItem(storageKey) || id;
            sessionStorage.setItem(storageKey, id);
          } catch { /* Storage may be disabled. The in-memory retry key still works. */ }
          request.current = { key, id, storageKey };
        }
      }
      const res = await apiPost<Record<string, unknown>>(commitUrl, {
        ...payload, ...(idempotent ? { client_request_id: request.current!.id } : {}),
      });
      const count = (value: unknown) => typeof value === "number" ? value : Array.isArray(value) ? value.length : 0;
      const created = count(res.created_count ?? res.created);
      const updated = count(res.updated);
      const skipped = count(res.skipped);
      const failed = count(res.failed_count ?? res.failed);
      const summary = [created ? created + " created" : "", updated ? updated + " updated" : "",
        skipped ? skipped + " skipped" : "", failed ? failed + " failed" : ""].filter(Boolean).join(", ");
      if (request.current?.storageKey) {
        try { sessionStorage.removeItem(request.current.storageKey); } catch { /* Storage may be disabled. */ }
      }
      request.current = null;
      setCsvText("");
      setPreview(null);
      onCommitted();
      if (failed) {
        const rows = Array.isArray(res.failed) ? res.failed.filter((row): row is { row: number; errors: string[] } =>
          !!row && typeof row.row === "number" && Array.isArray(row.errors) && row.errors.every((e: unknown) => typeof e === "string")) : [];
        setFailures(rows);
        toast.warning("Import finished: " + summary);
        return;
      }
      setFailures([]);
      toast.success("Import complete" + (summary ? ": " + summary : ""));
      onClose();
    } catch (err) {
      toast.error(apiErrorMessage(err, "Import failed"));
    } finally {
      setBusy("");
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={() => { if (!busy) { setFailures([]); onClose(); } }} title={title} size="xl">
      <div className="space-y-4">
        {failures.length > 0 && <div role="status" className="rounded-lg border border-amber-300 p-3 text-sm">
          <p>Some rows failed. Import only the failed rows to retry.</p>
          {failures.map(f => <p key={f.row}>Row {f.row}: {f.errors.join("; ")}</p>)}
        </div>}
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-text-muted">
          <p>{description}</p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={downloadTemplate}
            leftIcon={<Download className="h-3.5 w-3.5" />}
          >
            Template CSV
          </Button>
        </div>

        <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-border bg-slate-50 p-3 text-sm text-text-muted hover:border-primary-400">
          <Upload className="h-4 w-4 text-primary-600" />
          <span>Choose a CSV file (max 500 rows, 5 MB)</span>
          <input
            type="file"
            accept=".csv,text/csv"
            className="hidden"
            onChange={(e) => void handleFile(e)}
          />
        </label>

        <Textarea
          label="CSV data"
          rows={6}
          value={csvText}
          onChange={(e) => {
            setCsvText(e.target.value);
            setPreview(null);
          }}
          placeholder={templateCsv}
        />

        <label className="flex items-center gap-2 text-sm text-text">
          <input
            type="checkbox"
            checked={atomic}
            onChange={(e) => setAtomic(e.target.checked)}
          />
          All-or-nothing (abort entire import if any row has validation errors)
        </label>

        {preview && (
          <div className="space-y-3 rounded-lg border border-border p-3">
            <div className="flex flex-wrap items-center gap-4 text-sm">
              <span className="font-semibold text-text">
                {preview.total} rows scanned
              </span>
              <span className="flex items-center gap-1 text-green-700">
                <CheckCircle2 className="h-4 w-4" />
                {preview.valid_count} valid
              </span>
              {preview.invalid_count > 0 && (
                <span className="flex items-center gap-1 text-red-600">
                  <AlertCircle className="h-4 w-4" />
                  {preview.invalid_count} invalid
                </span>
              )}
              {preview.create_count !== undefined && (
                <span className="text-text-muted">
                  Create: {preview.create_count} · Update: {preview.update_count ?? 0}
                  {preview.skip_count ? ` · Skip: ${preview.skip_count}` : ""}
                </span>
              )}
            </div>
            <div className="max-h-56 overflow-auto rounded border border-border">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-text-muted">
                  <tr>
                    <th className="p-2">Row</th>
                    <th className="p-2">SKU</th>
                    <th className="p-2">Action</th>
                    <th className="p-2">Status / Issues</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.rows.slice(0, 100).map((row) => (
                    <tr key={row.row} className="border-t border-border">
                      <td className="p-2 font-mono">{row.row}</td>
                      <td className="p-2 font-medium">{row.sku || "—"}</td>
                      <td className="p-2 capitalize">{row.action || "create"}</td>
                      <td className="p-2">
                        {row.valid ? (
                          <span className="text-green-700">
                            Ready
                            {row.warnings?.length
                              ? ` · ${row.warnings.join("; ")}`
                              : ""}
                          </span>
                        ) : (
                          <span className="text-red-600">
                            {row.errors.join("; ")}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" disabled={!!busy} onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="outline"
            isLoading={busy === "validate"}
            disabled={!csvText.trim() || busy === "commit"}
            onClick={() => void validate()}
          >
            Validate dry-run
          </Button>
          <Button
            isLoading={busy === "commit"}
            disabled={
              !preview ||
              preview.valid_count === 0 ||
              (atomic && preview.invalid_count > 0) ||
              busy === "validate"
            }
            onClick={() => void commit()}
          >
            Commit import
          </Button>
        </div>
      </div>
    </Modal>
  );
}
