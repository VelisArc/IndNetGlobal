'use client';

import { useEffect, useMemo, useState } from 'react';
import { BarChart3, CalendarClock, Download, Play, Plus, RefreshCw, Table2, Trash2 } from '@/components/icons/lucide-fallback';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { apiErrorMessage, apiGet, apiPost } from '@/lib/api';
import { Toaster, toast } from 'sonner';

const BASE = '/private/advanced-reporting';

type SourceColumn = { field: string; type: string };
type ReportSource = { entity: string; label: string; columns: SourceColumn[] };
type Report = {
  id: string;
  code: string;
  name: string;
  description?: string;
  category: string;
  report_type: string;
  status: string;
  columns: Array<{ field: string; label: string; visible: boolean }>;
  permissions?: { export_allowed?: boolean; schedule_allowed?: boolean };
};
type ReportFilter = { field: string; operator: string; value: string };
type ScheduledReport = { id: string; report_id: string; name: string; frequency: string; next_run?: string; run_count: number; failure_count: number; is_active: boolean };
type ReportExecution = {
  id: string;
  status: string;
  executed_at: string;
  result?: { row_count?: number; columns?: string[]; preview_data?: Record<string, unknown>[]; execution_time_ms?: number };
};

function columnType(type: string): 'string' | 'number' | 'date' | 'datetime' | 'boolean' {
  const normalized = type.toLowerCase();
  if (normalized.includes('bool')) return 'boolean';
  if (normalized.includes('timestamp') || (normalized.includes('date') && normalized.includes('time'))) return 'datetime';
  if (normalized.includes('date')) return 'date';
  if (/(int|numeric|decimal|float|double|real)/.test(normalized)) return 'number';
  return 'string';
}

export default function AdvancedReportingPage() {
  const [sources, setSources] = useState<ReportSource[]>([]);
  const [reports, setReports] = useState<Report[]>([]);
  const [selectedSourceName, setSelectedSourceName] = useState('');
  const [selectedFields, setSelectedFields] = useState<string[]>([]);
  const [filters, setFilters] = useState<ReportFilter[]>([]);
  const [reportName, setReportName] = useState('');
  const [scheduleAllowed, setScheduleAllowed] = useState(true);
  const [scheduleFrequency, setScheduleFrequency] = useState<'daily' | 'weekly' | 'monthly' | 'quarterly'>('weekly');
  const [schedules, setSchedules] = useState<ScheduledReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [runningId, setRunningId] = useState('');
  const [exportingId, setExportingId] = useState('');
  const [execution, setExecution] = useState<ReportExecution | null>(null);
  const [activeReport, setActiveReport] = useState<Report | null>(null);

  const selectedSource = useMemo(
    () => sources.find((source) => source.entity === selectedSourceName) || null,
    [sources, selectedSourceName],
  );

  const load = async () => {
    setLoading(true);
    try {
      const [sourceRows, reportResult, scheduleRows] = await Promise.all([
        apiGet<ReportSource[]>(`${BASE}/sources`),
        apiGet<{ items: Report[]; total: number }>(`${BASE}/reports`, { limit: 100 }),
        apiGet<ScheduledReport[]>(`${BASE}/scheduled-reports`),
      ]);
      setSources(Array.isArray(sourceRows) ? sourceRows : []);
      setReports(Array.isArray(reportResult?.items) ? reportResult.items : []);
      setSchedules(Array.isArray(scheduleRows) ? scheduleRows : []);
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Could not load reporting workspace'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void load(); }, []);

  const toggleField = (field: string) => {
    setSelectedFields((current) => current.includes(field)
      ? current.filter((value) => value !== field)
      : [...current, field]);
  };

  const addFilter = () => {
    if (!selectedSource?.columns.length) return;
    setFilters((current) => [...current, { field: selectedSource.columns[0].field, operator: 'equals', value: '' }]);
  };

  const updateFilter = (index: number, update: Partial<ReportFilter>) => {
    setFilters((current) => current.map((filter, filterIndex) => filterIndex === index ? { ...filter, ...update } : filter));
  };

  const createReport = async () => {
    if (!selectedSource || !reportName.trim() || selectedFields.length === 0) {
      toast.error('Choose a report name, data source, and at least one column');
      return;
    }
    if (filters.some((filter) => !filter.field || (!['is_null', 'is_not_null'].includes(filter.operator) && !filter.value.trim()))) {
      toast.error('Complete each report filter or remove it before saving');
      return;
    }
    setSaving(true);
    try {
      const code = reportName.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50);
      for (const filter of filters) {
        if (filter.operator === 'between' && filter.value.split(',').length !== 2) {
          throw new Error('Between filters need exactly two comma separated values');
        }
        const type = selectedSource.columns.find((column) => column.field === filter.field)?.type.toLowerCase() || '';
        if (/(int|numeric|decimal|float|double|real)/.test(type)) {
          const parts = ['between', 'in', 'not_in'].includes(filter.operator) ? filter.value.split(',') : [filter.value];
          if (parts.some((part) => part.trim() === '' || !Number.isFinite(Number(part)))) throw new Error(`Filter for ${filter.field} needs valid numbers`);
        }
      }
      const reportFilters = filters.map((filter) => {
        if (['is_null', 'is_not_null'].includes(filter.operator)) {
          return { field: filter.field, operator: filter.operator, value: null, is_parameter: false };
        }
        const type = selectedSource.columns.find((column) => column.field === filter.field)?.type.toLowerCase() || '';
        const parseValue = (part: string) => /(int|numeric|decimal|float|double|real)/.test(type) ? Number(part.trim()) : part.trim();
        const value = ['between', 'in', 'not_in'].includes(filter.operator)
          ? filter.value.split(',').map(parseValue)
          : parseValue(filter.value);
        return { field: filter.field, operator: filter.operator, value, is_parameter: false };
      });
      const created = await apiPost<Report>(`${BASE}/reports`, {
        code: code || `report-${Date.now()}`,
        name: reportName.trim(),
        category: 'custom',
        report_type: 'tabular',
        data_source: {
          primary_entity: selectedSource.entity,
          joins: [],
          filters: reportFilters,
          group_by: [],
          order_by: [],
          limit: 1000,
        },
        columns: selectedFields.map((field) => ({
          field,
          label: field.replace(/_/g, ' '),
          data_type: columnType(selectedSource.columns.find((column) => column.field === field)?.type || ''),
          sortable: true,
          filterable: true,
          visible: true,
        })),
        visualizations: [],
        parameters: [],
        permissions: {
          is_public: false,
          roles: [],
          users: [],
          teams: [],
          export_allowed: true,
          schedule_allowed: scheduleAllowed,
          modify_allowed: true,
        },
      });
      setReportName('');
      setSelectedFields([]);
      setFilters([]);
      setReports((current) => [created, ...current]);
      toast.success('Report saved to your workspace');
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Could not create report'));
    } finally {
      setSaving(false);
    }
  };

  const runReport = async (report: Report) => {
    setRunningId(report.id);
    setActiveReport(report);
    setExecution(null);
    try {
      const result = await apiPost<ReportExecution>(`${BASE}/reports/${report.id}/execute`, { parameters: {} });
      setExecution(result);
      toast.success(`Report completed with ${result.result?.row_count ?? 0} rows`);
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Report execution failed'));
    } finally {
      setRunningId('');
    }
  };

  const exportReport = async (report: Report) => {
    setExportingId(report.id);
    try {
      const result = await apiPost<{ file_name: string; content_type: string; content: string }>(
        `${BASE}/reports/${report.id}/export`,
        { parameters: {}, format: 'csv' },
      );
      const blob = new Blob([result.content], { type: result.content_type });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = result.file_name;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      toast.success('CSV download prepared');
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Could not export report'));
    } finally {
      setExportingId('');
    }
  };

  const scheduleReport = async (report: Report) => {
    try {
      const scheduled = await apiPost<ScheduledReport>(`${BASE}/scheduled-reports`, {
        reportId: report.id,
        name: `${report.name} · ${scheduleFrequency}`,
        parameters: {},
        frequency: scheduleFrequency,
        delivery: { methods: ['portal'], formats: ['json'] },
      });
      setSchedules((current) => [scheduled, ...current]);
      toast.success(`Report scheduled ${scheduleFrequency}`);
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Could not schedule report'));
    }
  };

  return (
    <main className="space-y-6 p-4 md:p-6">
      <Toaster position="top-right" />
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900"><BarChart3 className="h-6 w-6" /> Advanced Reporting</h1>
          <p className="mt-1 text-sm text-slate-600">Build tenant-scoped reports, review live results, and export bounded CSV files.</p>
        </div>
        <Button variant="outline" onClick={() => void load()} disabled={loading} leftIcon={<RefreshCw className="h-4 w-4" />}>Refresh</Button>
      </header>

      <div className="grid gap-5 xl:grid-cols-[minmax(300px,0.8fr)_minmax(0,1.2fr)]">
        <Card>
          <CardHeader>
            <CardTitle>Build a report</CardTitle>
            <CardDescription>Only organization-scoped sources and approved columns are available.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <label className="block text-sm font-medium text-slate-700">
              Report name
              <input value={reportName} onChange={(event) => setReportName(event.target.value)} maxLength={200} className="mt-1 h-10 w-full rounded-md border border-slate-300 px-3 text-sm" placeholder="Monthly purchase orders" />
            </label>
            <label className="block text-sm font-medium text-slate-700">
              Data source
              <select value={selectedSourceName} onChange={(event) => { setSelectedSourceName(event.target.value); setSelectedFields([]); setFilters([]); }} className="mt-1 h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm">
                <option value="">Choose a source</option>
                {sources.map((source) => <option key={source.entity} value={source.entity}>{source.label}</option>)}
              </select>
            </label>
            {selectedSource && (
              <fieldset className="max-h-64 space-y-2 overflow-y-auto rounded-md border border-slate-200 p-3">
                <legend className="px-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Visible columns</legend>
                {selectedSource.columns.map((column) => (
                  <label key={column.field} className="flex items-center gap-2 text-sm text-slate-700">
                    <input type="checkbox" checked={selectedFields.includes(column.field)} onChange={() => toggleField(column.field)} />
                    <span className="capitalize">{column.field.replace(/_/g, ' ')}</span>
                    <span className="ml-auto text-xs text-slate-400">{column.type}</span>
                  </label>
                ))}
                {selectedSource.columns.length === 0 && <p className="text-sm text-slate-500">No reportable columns are available.</p>}
              </fieldset>
            )}
            {selectedSource && (
              <section className="space-y-2 rounded-md border border-slate-200 p-3">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Row filters</p>
                  <Button type="button" size="sm" variant="outline" onClick={addFilter} leftIcon={<Plus className="h-3.5 w-3.5" />}>Add filter</Button>
                </div>
                {filters.map((filter, index) => (
                  <div key={`${index}-${filter.field}`} className="grid gap-2 sm:grid-cols-[1fr_1fr_1.2fr_auto]">
                    <select aria-label="Filter column" value={filter.field} onChange={(event) => updateFilter(index, { field: event.target.value })} className="h-9 rounded-md border border-slate-300 bg-white px-2 text-xs">
                      {selectedSource.columns.map((column) => <option key={column.field} value={column.field}>{column.field.replace(/_/g, ' ')}</option>)}
                    </select>
                    <select aria-label="Filter operation" value={filter.operator} onChange={(event) => updateFilter(index, { operator: event.target.value, value: '' })} className="h-9 rounded-md border border-slate-300 bg-white px-2 text-xs">
                      <option value="equals">equals</option><option value="not_equals">does not equal</option>
                      <option value="greater_than">greater than</option><option value="less_than">less than</option>
                      <option value="between">between</option><option value="in">in list</option><option value="not_in">not in list</option>
                      <option value="like">contains</option><option value="is_null">is empty</option><option value="is_not_null">is not empty</option>
                    </select>
                    {['is_null', 'is_not_null'].includes(filter.operator)
                      ? <div className="h-9 rounded-md bg-slate-50" aria-hidden="true" />
                      : <input aria-label="Filter value" value={filter.value} onChange={(event) => updateFilter(index, { value: event.target.value })} maxLength={500} className="h-9 rounded-md border border-slate-300 px-2 text-xs" placeholder={['between', 'in', 'not_in'].includes(filter.operator) ? 'Comma separated values' : 'Value'} />}
                    <Button type="button" size="sm" variant="ghost" aria-label="Remove filter" onClick={() => setFilters((current) => current.filter((_, filterIndex) => filterIndex !== index))}><Trash2 className="h-4 w-4" /></Button>
                  </div>
                ))}
              </section>
            )}
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input type="checkbox" checked={scheduleAllowed} onChange={(event) => setScheduleAllowed(event.target.checked)} />
              Allow portal scheduling
            </label>
            {scheduleAllowed && (
              <label className="flex items-center gap-2 text-xs text-slate-600">
                Schedule cadence
                <select value={scheduleFrequency} onChange={(event) => setScheduleFrequency(event.target.value as typeof scheduleFrequency)} className="h-8 rounded border border-slate-300 bg-white px-2">
                  <option value="daily">daily</option><option value="weekly">weekly</option><option value="monthly">monthly</option><option value="quarterly">quarterly</option>
                </select>
              </label>
            )}
            <Button onClick={() => void createReport()} disabled={saving || loading} isLoading={saving} leftIcon={<Plus className="h-4 w-4" />}>Save report</Button>
            {sources.length === 0 && !loading && <p className="text-xs text-amber-700">No tenant-scoped report sources are registered for this environment.</p>}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-3">
            <div><CardTitle>Saved reports</CardTitle><CardDescription>{reports.length} reports in this organization</CardDescription></div>
            <Table2 className="h-5 w-5 text-slate-400" />
          </CardHeader>
          <CardContent>
            {loading ? <p className="py-8 text-center text-sm text-slate-500">Loading reports…</p> : reports.length === 0 ? (
              <EmptyState title="No saved reports" description="Create a report from one of the organization-scoped data sources." />
            ) : (
              <div className="divide-y divide-slate-100">
                {reports.map((report) => (
                  <div key={report.id} className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-slate-900">{report.name}</p>
                      <p className="mt-1 text-xs text-slate-500">{report.category} · {report.status} · {report.columns?.filter((column) => column.visible).length ?? 0} columns</p>
                    </div>
                    <div className="flex shrink-0 gap-2">
                      <Button size="sm" onClick={() => void runReport(report)} disabled={Boolean(runningId)} isLoading={runningId === report.id} leftIcon={<Play className="h-3.5 w-3.5" />}>Run</Button>
                      {report.permissions?.export_allowed && <Button size="sm" variant="outline" onClick={() => void exportReport(report)} disabled={Boolean(exportingId)} isLoading={exportingId === report.id} leftIcon={<Download className="h-3.5 w-3.5" />}>CSV</Button>}
                      {report.permissions?.schedule_allowed && <Button size="sm" variant="outline" onClick={() => void scheduleReport(report)} leftIcon={<CalendarClock className="h-3.5 w-3.5" />}>Schedule</Button>}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {schedules.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Scheduled reports</CardTitle>
            <CardDescription>Portal snapshots run in UTC. Failed runs can be reviewed from report execution history.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="divide-y divide-slate-100">
              {schedules.map((schedule) => (
                <div key={schedule.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                  <div><p className="font-medium text-slate-900">{schedule.name}</p><p className="text-xs text-slate-500">{schedule.frequency} · {schedule.is_active ? 'active' : 'paused'} · {schedule.run_count} runs · {schedule.failure_count} failures</p></div>
                  <span className="text-xs text-slate-500">Next: {schedule.next_run ? new Date(schedule.next_run).toLocaleString() : 'not scheduled'}</span>
                </div>
              ))}
            </div>
            <label className="mt-3 flex items-center gap-2 text-xs text-slate-600">
              New schedules use
              <select value={scheduleFrequency} onChange={(event) => setScheduleFrequency(event.target.value as typeof scheduleFrequency)} className="h-8 rounded border border-slate-300 bg-white px-2">
                <option value="daily">daily</option><option value="weekly">weekly</option><option value="monthly">monthly</option><option value="quarterly">quarterly</option>
              </select>
              cadence
            </label>
          </CardContent>
        </Card>
      )}

      {execution && activeReport && (
        <Card>
          <CardHeader>
            <CardTitle>{activeReport.name} results</CardTitle>
            <CardDescription>
              {execution.result?.row_count ?? 0} rows · {execution.result?.execution_time_ms ?? 0} ms · {new Date(execution.executed_at).toLocaleString()}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {execution.result?.preview_data?.length ? (
              <div className="max-h-[32rem] overflow-auto rounded border border-slate-200">
                <table className="min-w-full border-collapse text-left text-xs">
                  <thead className="sticky top-0 bg-slate-50 text-slate-600">
                    <tr>{execution.result.columns?.map((column) => <th key={column} className="whitespace-nowrap border-b px-3 py-2 font-semibold">{column.replace(/_/g, ' ')}</th>)}</tr>
                  </thead>
                  <tbody>
                    {execution.result.preview_data.map((row, index) => <tr key={index} className="odd:bg-white even:bg-slate-50/60">{execution.result?.columns?.map((column) => <td key={column} className="max-w-xs truncate border-b border-slate-100 px-3 py-2">{row[column] == null ? '—' : String(row[column])}</td>)}</tr>)}
                  </tbody>
                </table>
              </div>
            ) : <p className="text-sm text-slate-500">The report completed with no rows.</p>}
          </CardContent>
        </Card>
      )}
    </main>
  );
}
