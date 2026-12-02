'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Download, RefreshCw, Plus, Clock, FileText, Terminal, Code } from 'lucide-react';
import { apiGet, apiPost, apiErrorMessage } from '@/lib/api';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Modal } from '@/components/ui/modal';
import { Toaster, toast } from 'sonner';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/ui/empty-state';

interface SdkJob {
  id: string;
  status: 'queued' | 'generating' | 'completed' | 'failed';
  format: string;
  spec_url: string;
  download_url: string | null;
  files: Record<string, string>;
  error: string;
  completed_at: string | null;
  created_at: string;
}

export default function SdkGenerationPage() {
  const [jobs, setJobs] = useState<SdkJob[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ spec_url: '', format: 'typescript' as string });
  const [viewing, setViewing] = useState<SdkJob | null>(null);

  useEffect(() => { load(); }, []);

  async function load() {
    setLoading(true);
    try {
      const data = await apiGet<SdkJob[]>('/private/sdk-generation/jobs');
      setJobs(data);
    } catch (err) {
      toast.error(apiErrorMessage(err) || 'Failed to load SDK jobs');
    } finally {
      setLoading(false);
    }
  }

  async function generate() {
    try {
      await apiPost('/private/sdk-generation/jobs', { spec_url: form.spec_url, format: form.format });
      toast.success('SDK generation started');
      setOpen(false);
      setForm({ spec_url: '', format: 'typescript' });
      load();
    } catch (err) {
      toast.error(apiErrorMessage(err) || 'Failed to start generation');
    }
  }

  async function download(job: SdkJob) {
    try {
      const res = await apiGet<{ fileName: string; content: string; download_url: string }>(
        `/private/sdk-generation/jobs/${job.id}/download`
      );
      const blob = new Blob([res.content], { type: 'text/plain' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = res.fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast.success(`Downloaded ${res.fileName}`);
    } catch (err) {
      toast.error(apiErrorMessage(err) || 'Download failed');
    }
  }

  const statusBadge = (status: string) => {
    const map: Record<string, string> = {
      queued: 'secondary',
      generating: 'outline',
      completed: 'default',
      failed: 'destructive',
    };
    return map[status] ?? 'secondary';
  };

  if (loading) {
    return (
      <div className="p-6">
        <Toaster position="top-right" />
        <div className="flex gap-2">
          {[1, 2, 3].map((i) => <Skeleton key={i} className="h-10 w-32" />)}
        </div>
      </div>
    );
  }

  return (
    <div className="p-6">
      <Toaster position="top-right" />
      <div className="flex items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">SDK Generation</h1>
          <p className="text-slate-500">Generate typed client SDKs from your OpenAPI specs.</p>
        </div>
        <Button onClick={() => setOpen(true)}><Plus size={18} /> Generate SDK</Button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2">
          <h2 className="font-semibold mb-4">Generation Jobs</h2>
          {jobs.length === 0 ? (
            <EmptyState title="No SDK jobs yet" description="Generate your first client SDK from an OpenAPI spec." />
          ) : (
            <div className="space-y-3">
              {jobs.map((job) => (
                <div key={job.id} className="border border-slate-200 rounded-lg p-4">
                  <div className="flex items-center justify-between mb-2">
                    <div>
                      <div className="font-mono text-sm">{job.spec_url}</div>
                      <div className="text-xs text-slate-500">{job.format} SDK • {job.created_at}</div>
                    </div>
                    <Badge variant={statusBadge(job.status)} className="capitalize">{job.status}</Badge>
                  </div>
                  {job.error && (
                    <div className="mb-3 text-xs text-destructive bg-destructive/10 p-2 rounded border border-destructive/20">{job.error}</div>
                  )}
                  <div className="flex gap-2">
                    {job.status === 'completed' && (
                      <Button size="sm" onClick={() => download(job)}><Download size={16} /> Download</Button>
                    )}
                    <Button size="sm" variant="outline" onClick={() => setViewing(job)}>View Code</Button>
                    <Button size="sm" variant="outline" onClick={load} disabled={job.status === 'generating'}><RefreshCw size={16} /></Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card>
          <h2 className="font-semibold mb-4">Supported Formats</h2>
          <ul className="space-y-2 text-sm text-slate-600">
            <li>TypeScript (axios)</li>
            <li>JavaScript</li>
            <li>Python</li>
            <li>Go</li>
            <li>Java</li>
            <li>C#</li>
          </ul>
          <div className="mt-6 border-t pt-4">
            <h3 className="font-semibold text-slate-700 mb-2">How it works</h3>
            <p className="text-sm text-slate-500">
              Provide a public URL to an OpenAPI/Swagger spec. The platform fetches the spec,
              generates a typed client in your chosen language, and makes the file available for
              download. Generation runs asynchronously—poll the job status until completed.
            </p>
          </div>
        </Card>
      </div>

      {/* Generate modal */}
      <Modal isOpen={open} onClose={() => setOpen(false)} title="Generate SDK" size="lg">
        <form onSubmit={(e) => { e.preventDefault(); generate(); }} className="space-y-4">
          <Input label="OpenAPI Spec URL" value={form.spec_url} onChange={(e) => setForm({ ...form, spec_url: e.target.value })} placeholder="https://api.indnet.in/api/docs/swagger.json" required />
          <Select label="Language" value={form.format} onChange={(e) => setForm({ ...form, format: e.target.value })}>
            <option value="typescript">TypeScript</option>
            <option value="javascript">JavaScript</option>
            <option value="python">Python</option>
            <option value="go">Go</option>
            <option value="java">Java</option>
            <option value="csharp">C#</option>
          </Select>
          <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary">Generate</Button>
          </div>
        </form>
      </Modal>

      {/* View code modal */}
      <Modal isOpen={viewing !== null} onClose={() => setViewing(null)} title={`SDK - ${viewing?.format ?? ''}`} size="xl">
        {viewing && (
          <div className="max-h-[70vh] overflow-auto">
            <Textarea label="Generated Code" value={Object.values(viewing.files).join('\n\n') || '// No code generated yet'} readOnly className="font-mono text-sm h-96" />
          </div>
        )}
      </Modal>
    </div>
  );
}
