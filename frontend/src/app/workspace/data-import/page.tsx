'use client';

import React, {
  useCallback,
  useEffect,
  useState,
} from 'react';
import {
  Plus,
  RefreshCw,
  Upload,
  FileText,
  Trash2,
  Play,
  ClipboardList,
  X,
  Save,
} from 'lucide-react';
import {
  apiErrorMessage,
} from '@/lib/api';
import {
  diListJobs,
  diCreateJob,
  diGetJob,
  diDeleteJob,
  diParseAndPreview,
  diGetRows,
  diCommitJob,
  type DataImportJob,
  type DataImportRow,
  type DataImportPreview,
  type DataImportCommitResult,
} from '@/lib/api';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Modal } from '@/components/ui/modal';
import { Separator } from '@/components/ui/separator';
import { Toaster, toast } from 'sonner';

type View = 'jobs' | 'create' | 'review';

const ENTITY_TYPES = [
  { value: 'product', label: 'Products' },
  { value: 'supplier', label: 'Suppliers' },
  { value: 'cost_center', label: 'Cost Centers' },
  { value: 'budget', label: 'Budgets' },
];

const STATUS_BADGE: Record<string, string> = {
  pending: 'bg-slate-100 text-slate-600 border border-slate-200',
  parsing: 'bg-blue-100 text-blue-700 border border-blue-200',
  validating: 'bg-blue-100 text-blue-700 border border-blue-200',
  validated: 'bg-emerald-100 text-emerald-700 border border-emerald-200',
  committing: 'bg-amber-100 text-amber-700 border border-amber-200',
  committed: 'bg-emerald-100 text-emerald-700 border border-emerald-200',
  failed: 'bg-red-100 text-red-700 border border-red-200',
  cancelled: 'bg-slate-100 text-slate-500 border border-slate-200',
};

function statusClass(status: string) {
  return STATUS_BADGE[status] || STATUS_BADGE.pending;
}

function LabelCsv({ children }: { children: React.ReactNode }) {
  return <div className="text-xs font-semibold text-slate-600 mb-1">{children}</div>;
}

export default function DataImportPage() {
  const [view, setView] = useState<View>('jobs');
  const [jobs, setJobs] = useState<DataImportJob[]>([]);
  const [jobsTotal, setJobsTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [selectedJob, setSelectedJob] = useState<DataImportJob | null>(null);
  const [preview, setPreview] = useState<DataImportPreview | null>(null);
  const [rows, setRows] = useState<DataImportRow[]>([]);
  const [rowsTotal, setRowsTotal] = useState(0);
  const [rowFilter, setRowFilter] = useState<string>('all');
  const [rowPage, setRowPage] = useState(1);
  const [commitModal, setCommitModal] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [csvText, setCsvText] = useState('');
  const [createEntityType, setCreateEntityType] = useState<{ value: string; label: string }>(ENTITY_TYPES[0]);
  const [createFileName, setCreateFileName] = useState('');

  const orgId = (typeof localStorage !== 'undefined' ? localStorage.getItem('organization_id') : '') || '';

  const loadJobs = useCallback(async () => {
    if (!orgId) return;
    setLoading(true);
    try {
      const data = await diListJobs(orgId, { page: 1, limit: 50 });
      setJobs(data.jobs);
      setJobsTotal(data.total);
    } catch (error: any) {
      toast.error(apiErrorMessage(error, 'Failed to load import jobs'));
    } finally {
      setLoading(false);
    }
  }, [orgId]);

  useEffect(() => {
    loadJobs();
  }, [loadJobs]);

  const handleCreateJob = async () => {
    if (!createFileName.trim()) {
      toast.error('File name is required');
      return;
    }
    setCreating(true);
    try {
      const job = await diCreateJob(orgId, {
        fileName: createFileName.trim(),
        fileSize: 0,
        entityType: createEntityType.value as any,
      });
      setSelectedJob(job);
      setView('create');
      setCreating(false);
      toast.success('Import job created');
      loadJobs();
    } catch (error: any) {
      setCreating(false);
      toast.error(apiErrorMessage(error, 'Failed to create import job'));
    }
  };

  const handleParse = async (text: string) => {
    if (!selectedJob) return;
    setLoading(true);
    try {
      const data = await diParseAndPreview(orgId, selectedJob.id, text);
      setPreview(data);
      setCsvText(text);
      setRows([]);
      setRowPage(1);
      const rowsData = await diGetRows(orgId, selectedJob.id, {
        page: 1,
        limit: 50,
      });
      setRows(rowsData.rows);
      setRowsTotal(rowsData.total);
      setView('review');
      toast.success(`Parsed ${data.totalRows} rows (${data.validRows} valid, ${data.errorRows} errors)`);
    } catch (error: any) {
      toast.error(apiErrorMessage(error, 'Failed to parse CSV'));
    } finally {
      setLoading(false);
    }
  };

  const handleCommit = async (dryRun = false) => {
    if (!selectedJob) return;
    setCommitting(true);
    try {
      const result = await diCommitJob(orgId, selectedJob.id, { dryRun });
      if (dryRun) {
        toast.success(
          `Dry run: ${result.committed} would commit, ${result.failed} would fail`,
        );
      } else {
        toast.success(
          `Committed ${result.committed} rows${result.failed ? `, ${result.failed} failed` : ''}`,
        );
        loadJobs();
        setCommitModal(false);
      }
    } catch (error: any) {
      toast.error(apiErrorMessage(error, 'Commit failed'));
    } finally {
      setCommitting(false);
    }
  };

  const handleDeleteJob = async (job: DataImportJob) => {
    if (!window.confirm(`Delete import job "${job.file_name}"?`)) return;
    try {
      await diDeleteJob(orgId, job.id);
      toast.success('Job deleted');
      loadJobs();
    } catch (error: any) {
      toast.error(apiErrorMessage(error, 'Failed to delete job'));
    }
  };

  const validCount = rows.filter((r) => r.status === 'valid').length;
  const errorCount = rows.filter((r) => r.status === 'error').length;

  // ---------- Jobs view ----------
  const jobsContent = (
    <Card>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-200">
              <th className="text-left p-3 text-muted-foreground font-medium">File</th>
              <th className="text-left p-3 text-muted-foreground font-medium">Type</th>
              <th className="text-left p-3 text-muted-foreground font-medium">Status</th>
              <th className="text-right p-3 text-muted-foreground font-medium">Rows</th>
              <th className="text-right p-3 text-muted-foreground font-medium">Committed</th>
              <th className="text-left p-3 text-muted-foreground font-medium">Created</th>
              <th className="text-right p-3 text-muted-foreground font-medium">Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={7} className="p-4 text-slate-500 text-center">
                  Loading jobs…
                </td>
              </tr>
            ) : jobs.length === 0 ? (
              <tr>
                <td colSpan={7} className="p-8 text-slate-400 text-center">
                  No import jobs yet. Create one to get started.
                </td>
              </tr>
            ) : (
              jobs.map((job) => (
                <tr key={job.id} className="border-b border-slate-100">
                  <td className="p-3">{job.file_name}</td>
                  <td className="p-3">
                    <Badge variant="secondary">{job.entity_type}</Badge>
                  </td>
                  <td className="p-3">
                    <Badge className={statusClass(job.status)}>{job.status}</Badge>
                  </td>
                  <td className="text-right p-3">{job.total_rows}</td>
                  <td className="text-right p-3">{job.committed_rows}</td>
                  <td className="p-3 text-slate-500 text-xs">
                    {new Date(job.created_at).toLocaleDateString()}
                  </td>
                  <td className="text-right p-3">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setSelectedJob(job);
                        setView('create');
                      }}
                    >
                      <FileText className="h-4 w-4 mr-1" /> Review
                    </Button>
                    <Button
                      size="sm"
                      variant="destructive"
                      onClick={() => handleDeleteJob(job)}
                    >
                      <Trash2 className="h-4 w-4 mr-1" />
                    </Button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </Card>
  );

  // ---------- Create view ----------
  const createContent = selectedJob ? (
    <Card className="max-w-3xl">
      <div className="flex items-center gap-2 mb-4">
        <Button
          size="sm"
          variant="outline"
          onClick={() => setView('jobs')}
        >
          <X className="h-4 w-4 mr-2" /> Back to jobs
        </Button>
        <span className="text-xs text-slate-500">·</span>
        <span className="text-sm font-medium text-slate-900">
          {selectedJob.file_name}
        </span>
        <Badge className={statusClass(selectedJob.status)}>
          {selectedJob.status}
        </Badge>
      </div>
      <Separator />

      <div className="grid gap-4 mb-6">
        <div className="lg:col-span-2">
          <LabelCsv>Paste CSV content (header row required)</LabelCsv>
          <textarea
            className="w-full h-64 rounded-lg border border-slate-300 bg-slate-50 p-4 font-mono text-sm resize-y focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            placeholder="name,sku,description,base_price,currency&#10;Widget A,WID-001,A standard widget,299.00,INR&#10;Widget B,WID-002,Another widget,499.00,INR"
          />
        </div>
        <div>
          <Button
            onClick={() => handleParse(csvText)}
            disabled={!csvText.trim() || loading}
            className="w-full"
          >
            {loading ? (
              <span>
                <RefreshCw className="h-4 w-4 animate-spin mr-2" /> Parsing…
              </span>
            ) : (
              <span>
                <Upload className="h-4 w-4 mr-2" /> Parse &amp; Preview
              </span>
            )}
          </Button>
        </div>
      </div>

      {preview ? (
        <>
          <div className="grid grid-cols-4 gap-4 mb-6 text-xs">
            <div className="p-3 rounded-lg border border-slate-200 bg-slate-50">
              <div className="text-slate-500 uppercase tracking-wider text-[10px] mb-1">Total rows</div>
              <div className="font-semibold text-slate-900">{preview.totalRows}</div>
            </div>
            <div className="p-3 rounded-lg border border-emerald-200 bg-emerald-50">
              <div className="text-emerald-500 uppercase tracking-wider text-[10px] mb-1">Valid</div>
              <div className="font-semibold text-emerald-700">{preview.validRows}</div>
            </div>
            <div className="p-3 rounded-lg border border-red-200 bg-red-50">
              <div className="text-red-500 uppercase tracking-wider text-[10px] mb-1">Errors</div>
              <div className="font-semibold text-red-700">{preview.errorRows}</div>
            </div>
            <div className="p-3 rounded-lg border border-slate-200 bg-slate-50">
              <div className="text-slate-500 uppercase tracking-wider text-[10px] mb-1">Columns</div>
              <div className="font-semibold text-slate-900">{preview.headers.length}</div>
            </div>
          </div>

          <div className="mb-4">
            <h3 className="text-sm font-semibold text-slate-700 mb-2">Column suggestions</h3>
            <div className="flex flex-wrap gap-2">
              {Object.entries(preview.columnSuggestions).slice(0, 8).map(([header, suggestions]) => (
                <div key={header} className="text-xs p-2 rounded border border-slate-200 bg-slate-50">
                  <div className="text-slate-500 truncate max-w-[120px]">{header}</div>
                  <div className="text-emerald-600 font-medium">{suggestions.join(', ') || '—'}</div>
                </div>
              ))}
            </div>
          </div>

          <h3 className="text-sm font-semibold text-slate-700 mb-2">Row preview (first 10)</h3>
          <div className="overflow-x-auto mb-6">
            <table className="w-full text-xs border border-slate-200">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50">
                  <th className="p-2 text-left text-muted-foreground">#</th>
                  {preview.headers.map((h) => (
                    <th key={h} className="p-2 text-left text-muted-foreground truncate max-w-[150px]">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {preview.sampleRows.map((sample) => (
                  <tr key={sample.rowNumber} className="border-b border-slate-100">
                    <td className="p-2 text-slate-500">{sample.rowNumber}</td>
                    {preview.headers.map((h) => (
                      <td key={h} className="p-2 text-slate-700 truncate max-w-[150px]">
                        {sample.mapped[h] ?? ''}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex gap-3">
            <Button
              onClick={() => handleCommit(true)}
              disabled={commitModal || committing}
              variant="outline"
            >
              <Play className="h-4 w-4 mr-2" /> Dry Run Commit
            </Button>
            <Button
              onClick={() => setCommitModal(true)}
              disabled={preview.errorRows > 0 || committing}
              className="bg-blue-600 hover:bg-blue-700"
            >
              <Save className="h-4 w-4 mr-2" /> Commit Valid Rows
            </Button>
          </div>

          <Modal
            open={commitModal}
            onOpenChange={setCommitModal}
            title="Confirm Commit"
            description="Commit valid rows to the system. This writes records transactionally and cannot be undone."
          >
            <div className="pt-6">
              <p className="text-sm text-slate-600 mb-4">
                This will create {preview.validRows} new record(s). Rows with validation errors will be skipped.
              </p>
              <div className="flex gap-3">
                <Button onClick={() => setCommitModal(false)}>Cancel</Button>
                <Button
                  onClick={() => handleCommit(false)}
                  disabled={committing}
                  className="bg-blue-600 hover:bg-blue-700"
                >
                  {committing ? 'Committing…' : 'Commit Now'}
                </Button>
              </div>
            </div>
          </Modal>
        </>
      ) : null}
    </Card>
  ) : (
    <Card className="max-w-3xl">
      <div className="p-12 text-center text-slate-500">
        <Upload className="h-12 w-12 mx-auto mb-3 opacity-20" />
        <p>Select or create an import job to begin.</p>
      </div>
    </Card>
  );

  // ---------- Review view ----------
  const reviewContent = (
    <Card>
      <div className="flex items-center justify-between mb-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            Review Rows — {selectedJob?.file_name}
          </h2>
          <p className="text-slate-500 text-sm">
            {validCount} valid · {errorCount} errors · {rowsTotal} total
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() => setView('jobs')}
          >
            <X className="h-4 w-4 mr-2" /> Back to jobs
          </Button>
          <Button
            onClick={() => setCommitModal(true)}
            disabled={validCount === 0 || committing}
          >
            <Save className="h-4 w-4 mr-2" /> Commit {validCount} Valid
          </Button>
        </div>
      </div>
      <Separator />

      <div className="flex gap-2 mb-4">
        <Select
          value={rowFilter}
          onValueChange={(v) => {
            setRowFilter(v as string);
            setRowPage(1);
          }}
        >
          <Select.Trigger className="w-48">
            <Select.Value placeholder="All rows" />
          </Select.Trigger>
          <Select.Content>
            <Select.Item value="all">All rows</Select.Item>
            <Select.Item value="valid">Valid only</Select.Item>
            <Select.Item value="error">Errors only</Select.Item>
          </Select.Content>
        </Select>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-sm border border-slate-200">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50">
              <th className="p-3 text-left text-muted-foreground font-medium">#</th>
              <th className="p-3 text-left text-muted-foreground font-medium">Status</th>
              <th className="p-3 text-left text-muted-foreground font-medium">Mapped data</th>
              <th className="p-3 text-left text-muted-foreground font-medium">Errors</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const show =
                rowFilter === 'all' ||
                (rowFilter === 'valid' && row.status === 'valid') ||
                (rowFilter === 'error' && row.status === 'error');
              if (!show) return null;
              const errorEntries = row.errors
                ? Object.entries(row.errors)
                : [];
              return (
                <tr
                  key={row.id}
                  className={`border-b border-slate-100 ${
                    row.status === 'error' ? 'bg-red-50' : ''
                  }`}
                >
                  <td className="p-3 text-slate-500">{row.row_number}</td>
                  <td className="p-3">
                    <Badge
                      className={
                        row.status === 'valid'
                          ? 'bg-emerald-100 text-emerald-700 border border-emerald-200'
                          : 'bg-red-100 text-red-700 border border-red-200'
                      }
                    >
                      {row.status}
                    </Badge>
                  </td>
                  <td className="p-3">
                    <pre className="text-xs text-slate-600 break-all font-mono">
                      {JSON.stringify(row.mapped_row, null, 2) || '—'}
                    </pre>
                  </td>
                  <td className="p-3">
                    {errorEntries.length > 0 ? (
                      <ul className="text-xs text-red-600 space-y-1">
                        {errorEntries.map(([field, messages]) => (
                          <li key={field}>
                            <span className="font-medium">{field}:</span>{' '}
                            {messages.join(', ')}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <span className="text-slate-400">—</span>
                    )}
                  </td>
                </tr>
              );
            })}
            {rows.length === 0 && (
              <tr>
                <td colSpan={4} className="p-8 text-slate-400 text-center">
                  No rows to display.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <Modal
        open={commitModal}
        onOpenChange={setCommitModal}
        title="Confirm Commit"
        description="Commit valid rows to the system transactionally."
      >
        <div className="pt-6">
          <p className="text-sm text-slate-600 mb-4">
            {validCount} valid row(s) will be committed. {errorCount} row(s) with errors will be skipped.
          </p>
          <div className="flex gap-3">
            <Button onClick={() => setCommitModal(false)}>Cancel</Button>
            <Button
              onClick={() => handleCommit(false)}
              disabled={committing}
              className="bg-blue-600 hover:bg-blue-700"
            >
              {committing ? 'Committing…' : 'Commit Now'}
            </Button>
          </div>
        </div>
      </Modal>
    </Card>
  );

  // ---------- Select active view ----------
  let activeContent: React.ReactNode;
  if (view === 'jobs') {
    activeContent = jobsContent;
  } else if (view === 'create') {
    activeContent = createContent;
  } else {
    activeContent = reviewContent;
  }

  return (
    <div className="space-y-6">
      <Toaster position="top-right" richColors />

      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Data Import &amp; Validation</h1>
          <p className="text-slate-500 text-sm">
            Bulk import products, suppliers, cost centers and budgets from CSV with field mapping, validation and transactional commit.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            onClick={() => setView('jobs')}
            variant={view === 'jobs' ? 'default' : 'outline'}
            size="sm"
          >
            <ClipboardList className="h-4 w-4 mr-2" /> Jobs
          </Button>
          <Button
            onClick={() => setView('create')}
            variant={view === 'create' ? 'default' : 'outline'}
            size="sm"
          >
            <Plus className="h-4 w-4 mr-2" /> Create Import
          </Button>
        </div>
      </div>

      {activeContent}
    </div>
  );
}
