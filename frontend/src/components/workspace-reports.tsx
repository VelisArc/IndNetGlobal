'use client';

import { useCallback, useEffect, useState } from 'react';
import { Download, Eye, FileSpreadsheet, History, Play, Plus, Trash2, X } from 'lucide-react';
import api, { apiDelete, apiGet, apiPost } from '@/lib/api';
import { useAuthStore } from '@/stores/auth-store';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ReportSchedulePanel } from '@/components/report-schedule-panel';

const TYPES = [
  ['procurement', 'Procurement'],
  ['supplier_performance', 'Supplier performance'],
  ['inventory', 'Inventory'],
  ['financial', 'Financial'],
] as const;

type ReportType = (typeof TYPES)[number][0];

interface Report {
  id: string;
  name: string;
  type: ReportType;
  status: 'saved' | 'generated';
  parameters: { range?: string; currency?: string };
  created_at: string;
  data?: unknown;
}

export function WorkspaceReports({ range, currency }: { range: string; currency: string }) {
  const role = useAuthStore((state) => state.user?.role);
  const canManage = [
    'owner',
    'super_admin',
    'workspace_owner',
    'org_admin',
    'procurement_manager',
  ].includes(role || '');
  const [type, setType] = useState<ReportType>('procurement');
  const [reports, setReports] = useState<Report[]>([]);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [preview, setPreview] = useState<Report | null>(null);
  const [history, setHistory] = useState<{
    definition: Report; items: Report[]; page: number; total_pages: number; total: number;
  } | null>(null);

  const reload = useCallback(async () => {
    const rows = await apiGet<Report[]>('/private/analytics/reports', { type, summary: true });
    setReports(Array.isArray(rows) ? rows : []);
  }, [type]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setReports([]);
    setPreview(null);
    setHistory(null);
    setError('');
    apiGet<Report[]>('/private/analytics/reports', { type, summary: true })
      .then((rows) => {
        if (active) setReports(Array.isArray(rows) ? rows : []);
      })
      .catch(() => {
        if (active) setError('Unable to load reports.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [type]);

  const run = async (action: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (err: any) {
      setError(
        typeof err?.response?.data?.message === 'string'
          ? err.response.data.message
          : 'Unable to complete the report action.',
      );
    } finally {
      setBusy(false);
    }
  };

  const save = () =>
    run(async () => {
      await apiPost('/private/analytics/reports', {
        name: name.trim(),
        type,
        parameters: type === 'procurement' ? { range, currency } : {},
      });
      setName('');
      await reload();
    });

  const generate = (id: string) =>
    run(async () => {
      await apiPost(`/private/analytics/reports/${id}/generate`);
      await reload();
    });

  const loadHistory = (definition: Report, page = 1) =>
    run(async () => {
      const result = await apiGet<{ items: Report[]; page: number; total_pages: number; total: number }>(
        '/private/analytics/reports/' + definition.id + '/history', { page, limit: 25 },
      );
      setHistory({ definition, ...result });
    });

  const remove = (id: string) => {
    if (!window.confirm('Delete this report? This cannot be undone.')) return;
    void run(async () => {
      await apiDelete(`/private/analytics/reports/${id}`);
      setPreview(null);
      setHistory(null);
      await reload();
    });
  };

  const download = (report: Report) =>
    run(async () => {
      const response = await api.get(`/private/analytics/reports/${report.id}/export`, {
        responseType: 'blob',
      });
      const url = URL.createObjectURL(response.data);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${report.type}-${report.id}.csv`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    });

  return (
    <Card className="overflow-hidden rounded-xl border-slate-200 bg-white p-0">
      <div className="flex flex-col gap-3 border-b border-slate-100 px-5 py-4 md:flex-row md:items-center md:justify-between">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-emerald-100 bg-emerald-50 text-emerald-700">
            <FileSpreadsheet className="h-4.5 w-4.5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900">Workspace Reports</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Save report definitions and generate immutable CSV snapshots of workspace data.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1">
          {TYPES.map(([value, label]) => (
            <button
              key={value}
              type="button"
              disabled={busy}
              onClick={() => setType(value)}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                type === value
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {canManage && (
        <form
          className="flex flex-col gap-2.5 border-b border-slate-100 bg-slate-50/60 px-5 py-3.5 sm:flex-row sm:items-center"
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          <input
            aria-label="Report name"
            className="h-9 flex-1 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-800 placeholder:text-slate-400 outline-none transition focus:border-slate-400 focus:ring-2 focus:ring-slate-900/10"
            value={name}
            maxLength={200}
            onChange={(event) => setName(event.target.value)}
            placeholder={`Name this ${type.replaceAll('_', ' ')} report…`}
            required
          />
          {type === 'procurement' && (
            <span className="inline-flex h-9 items-center rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] font-semibold text-slate-600">
              {range} · {currency}
            </span>
          )}
          <Button
            type="submit"
            size="sm"
            disabled={busy || !name.trim()}
            leftIcon={<Plus className="h-3.5 w-3.5" />}
            className="h-9 rounded-lg bg-slate-900 px-4 text-xs font-semibold text-white hover:bg-slate-800"
          >
            Save definition
          </Button>
        </form>
      )}

      <div className="p-5">
        {error && (
          <p
            role="alert"
            className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800"
          >
            {error}
          </p>
        )}

        {loading ? (
          <div className="space-y-2 py-1">
            <div className="h-12 animate-pulse rounded-lg bg-slate-100" />
            <div className="h-12 animate-pulse rounded-lg bg-slate-50" />
          </div>
        ) : reports.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/50 px-6 py-8 text-center">
            <FileSpreadsheet className="mb-2 h-6 w-6 text-slate-400" />
            <p className="text-sm font-semibold text-slate-800">No saved reports yet</p>
            <p className="mt-1 text-xs text-slate-500">
              Save a definition above to capture reusable snapshots for this workspace.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
            {reports.map((report) => (
              <li
                key={report.id}
                className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate text-sm font-semibold text-slate-900">{report.name}</p>
                    <span
                      className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                        report.status === 'generated'
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-amber-50 text-amber-700 border border-amber-200'
                      }`}
                    >
                      {report.status}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    {new Date(report.created_at).toLocaleString()}
                    {report.type === 'procurement' &&
                      ` · ${report.parameters?.range || 'all'} · ${report.parameters?.currency || 'INR'}`}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {report.status === 'saved' && canManage && (
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={busy}
                      onClick={() => void generate(report.id)}
                      leftIcon={<Play className="h-3 w-3" />}
                      className="h-8 rounded-lg border-slate-200 text-xs font-semibold"
                    >
                      Generate
                    </Button>
                  )}
                  {report.status === 'saved' && (
                    <Button variant="outline" size="sm" disabled={busy}
                      onClick={() => void loadHistory(report)}
                      leftIcon={<History className="h-3 w-3" />}
                      className="h-8 rounded-lg border-slate-200 text-xs font-semibold">
                      History
                    </Button>
                  )}
                  {report.status === 'generated' && (
                    <>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={busy}
                        onClick={() =>
                          void run(async () => {
                            setPreview(await apiGet<Report>(`/private/analytics/reports/${report.id}`));
                          })
                        }
                        leftIcon={<Eye className="h-3 w-3" />}
                        className="h-8 rounded-lg border-slate-200 text-xs font-semibold"
                      >
                        Preview
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={busy}
                        onClick={() => void download(report)}
                        leftIcon={<Download className="h-3 w-3" />}
                        className="h-8 rounded-lg border-slate-200 text-xs font-semibold"
                      >
                        CSV
                      </Button>
                    </>
                  )}
                  {canManage && (
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={busy}
                      onClick={() => remove(report.id)}
                      leftIcon={<Trash2 className="h-3 w-3 text-rose-500" />}
                      className="h-8 rounded-lg border-slate-200 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                    >
                      Delete
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}

        {history && (
          <section className="mt-4 rounded-xl border border-slate-200 p-4" aria-label="Report snapshot history">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900">{history.definition.name} history</h3>
              <button type="button" onClick={() => setHistory(null)} className="text-xs text-slate-600">Close</button>
            </div>
            <p className="mt-1 text-xs text-slate-500">{history.total} snapshots</p>
            {history.items.length === 0 ? (
              <p className="mt-3 text-xs text-slate-600">Generate a snapshot to start this history.</p>
            ) : (
              <ul className="mt-3 divide-y divide-slate-100">
                {history.items.map(item => (
                  <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <span className="text-xs text-slate-700">{new Date(item.created_at).toLocaleString()}</span>
                    <div className="flex gap-3">
                      <button type="button" disabled={busy} className="text-xs font-semibold text-slate-700"
                        onClick={() => void run(async () => setPreview(await apiGet<Report>('/private/analytics/reports/' + item.id)))}>
                        Preview
                      </button>
                      <button type="button" disabled={busy} className="text-xs font-semibold text-slate-700"
                        onClick={() => void download(item)}>CSV</button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
            {history.total_pages > 1 && (
              <div className="mt-3 flex items-center gap-3 text-xs">
                <button type="button" disabled={busy || history.page <= 1}
                  onClick={() => void loadHistory(history.definition, history.page - 1)}>Previous</button>
                <span>Page {history.page} of {history.total_pages}</span>
                <button type="button" disabled={busy || history.page >= history.total_pages}
                  onClick={() => void loadHistory(history.definition, history.page + 1)}>Next</button>
              </div>
            )}
          </section>
        )}
        {preview && (
          <section className="mt-4 overflow-hidden rounded-xl border border-slate-200 bg-slate-950">
            <div className="flex items-center justify-between border-b border-slate-800 px-4 py-2.5">
              <h4 className="text-xs font-semibold text-slate-200">{preview.name} snapshot</h4>
              <button
                type="button"
                onClick={() => setPreview(null)}
                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
                Close
              </button>
            </div>
            <pre className="max-h-96 overflow-auto p-4 text-xs leading-relaxed text-emerald-300">
              {JSON.stringify(preview.data, null, 2)}
            </pre>
          </section>
        )}
      </div>
      {canManage && <ReportSchedulePanel definitions={reports.filter(report => report.status === 'saved')}
        openSnapshot={id => void run(async () => {
          const snapshot = await apiGet<Report>('/private/analytics/reports/' + id);
          setPreview(snapshot);
        })} />}
    </Card>
  );
}
