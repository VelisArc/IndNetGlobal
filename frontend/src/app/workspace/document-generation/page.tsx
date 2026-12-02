'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  BadgeCheck,
  ClipboardCheck,
  Copy,
  Download,
  Edit3,
  FileText,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
} from '@/components/icons/lucide-fallback';
import { apiGet, apiPost, apiPatch, apiErrorMessage } from '@/lib/api';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Modal } from '@/components/ui/modal';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { Toaster, toast } from 'sonner';

type Tab = 'overview' | 'templates' | 'documents';

type Action =
  | 'template'
  | 'template_edit'
  | 'template_status'
  | 'generate'
  | 'finalize'
  | 'void';

const TEMPLATE_TYPES = ['contract', 'invoice', 'purchase_order', 'quote', 'agreement', 'custom'];
const TEMPLATE_STATUSES = ['draft', 'active', 'archived'];
const DOCUMENT_STATUSES = ['draft', 'final', 'void'];

const num = (value: unknown, fallback = 0) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const tone = (status: string): any => {
  if (['active', 'final'].includes(status)) return 'default';
  if (['draft', 'pending'].includes(status)) return 'secondary';
  if (['archived', 'void'].includes(status)) return 'destructive';
  return 'outline';
};

interface Form {
  [key: string]: string;
}

const emptyForm = (): Form => ({
  code: '',
  name: '',
  type: 'custom',
  content: '',
  description: '',
  status: 'active',
  template_id: '',
  title: '',
  payload: '{}',
  sequence: '',
  reason: '',
});

export default function DocumentGenerationPage() {
  const [dashboard, setDashboard] = useState<any>(null);
  const [templates, setTemplates] = useState<any[]>([]);
  const [documents, setDocuments] = useState<any[]>([]);
  const [selectedTemplate, setSelectedTemplate] = useState<any>(null);
  const [preview, setPreview] = useState<any>(null);
  const [tab, setTab] = useState<Tab>('overview');
  const [loading, setLoading] = useState(true);
  const [action, setAction] = useState<Action | null>(null);
  const [targetId, setTargetId] = useState('');
  const [form, setForm] = useState<Form>(emptyForm());
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [d, tpl, doc] = await Promise.all([
        apiGet<any>('/private/document-generation/dashboard'),
        apiGet<any[]>('/private/document-generation/templates'),
        apiGet<any>('/private/document-generation/documents?limit=200'),
      ]);
      setDashboard(d);
      setTemplates(tpl || []);
      setDocuments(doc?.items || []);
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Unable to load document generation data'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const open = async (next: Action, id = '') => {
    setAction(next);
    setTargetId(id);
    setForm(emptyForm());
    setSaving(false);
    setPreview(null);
    if (next === 'template_edit' || next === 'template_status') {
      const tpl = templates.find((row) => row.id === id);
      if (tpl) {
        setForm({
          ...emptyForm(),
          code: tpl.code || '',
          name: tpl.name || '',
          type: tpl.type || 'custom',
          content: tpl.content || '',
          description: tpl.description || '',
          status: tpl.status || 'draft',
        });
      }
    }
    if (next === 'generate') {
      const tpl = templates.find((row) => row.id === id);
      if (tpl) {
        setSelectedTemplate(tpl);
        setForm((current) => ({
          ...current,
          template_id: tpl.id,
          title: tpl.name,
          payload: JSON.stringify(tpl.placeholders?.reduce((acc: Record<string, string>, p: string) => ({ ...acc, [p]: '' }), {}) || {}, null, 2),
        }));
      }
    }
    if (next === 'finalize' || next === 'void') {
      const doc = documents.find((row) => row.id === id);
      if (doc) {
        setSelectedTemplate(doc);
        setForm((current) => ({
          ...current,
          reason: current.reason || '',
        }));
      }
    }
  };

  const runPreview = async () => {
    if (!form.template_id) return;
    const tpl = templates.find((row) => row.id === form.template_id);
    if (!tpl) return;
    try {
      let payload: Record<string, unknown> = {};
      try {
        payload = JSON.parse(form.payload || '{}');
      } catch {
        payload = {};
      }
      const result = await apiPost<any>('/private/document-generation/preview', {
        content: tpl.content,
        payload,
      });
      setPreview(result);
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Preview failed'));
    }
  };

  const submit = async () => {
    if (!action) return;
    setSaving(true);
    try {
      switch (action) {
        case 'template':
          await apiPost('/private/document-generation/templates', {
            code: form.code.toUpperCase(),
            name: form.name,
            type: form.type,
            content: form.content,
            description: form.description || undefined,
          });
          break;
        case 'template_edit':
          await apiPatch(`/private/document-generation/templates/${targetId}`, {
            name: form.name,
            type: form.type,
            content: form.content,
            description: form.description || undefined,
          });
          break;
        case 'template_status':
          await apiPost(`/private/document-generation/templates/${targetId}/status`, {
            status: form.status,
          });
          break;
        case 'generate': {
          let payload: Record<string, unknown> = {};
          try {
            payload = JSON.parse(form.payload || '{}');
          } catch {
            toast.error('Invalid JSON in payload');
            setSaving(false);
            return;
          }
          await apiPost('/private/document-generation/documents', {
            template_id: form.template_id,
            title: form.title,
            payload,
            sequence: form.sequence ? Number(form.sequence) : undefined,
          });
          break;
        }
        case 'finalize':
          await apiPost(`/private/document-generation/documents/${targetId}/finalize`);
          break;
        case 'void':
          if (!form.reason.trim()) {
            toast.error('A void reason is required');
            setSaving(false);
            return;
          }
          await apiPost(`/private/document-generation/documents/${targetId}/void`, {
            reason: form.reason,
          });
          break;
      }
      toast.success('Action completed');
      setAction(null);
      await load();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Action failed'));
    } finally {
      setSaving(false);
    }
  };

  const exportDoc = async (id: string) => {
    try {
      const result = await apiGet<any>(`/private/document-generation/documents/${id}/export`);
      const blob = new Blob([result?.content || ''], { type: result?.mime_type || 'text/plain' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = result?.filename || 'document.txt';
      anchor.click();
      URL.revokeObjectURL(url);
      toast.success('Document exported');
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Export failed'));
    }
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    toast.success('Copied to clipboard');
  };

  const field = (
    key: string,
    label: string,
    type: 'text' | 'textarea' = 'text',
  ) => (
    <label className="flex flex-col gap-1 text-sm" key={key}>
      <span className="text-muted-foreground">{label}</span>
      {type === 'textarea' ? (
        <Textarea
          value={form[key]}
          onChange={(event) => setForm({ ...form, [key]: event.target.value })}
          rows={type === 'textarea' ? 8 : undefined}
        />
      ) : (
        <Input
          type={type}
          value={form[key]}
          onChange={(event) => setForm({ ...form, [key]: event.target.value })}
        />
      )}
    </label>
  );

  const templatePicker = (
    <label className="flex flex-col gap-1 text-sm md:col-span-2">
      <span className="text-muted-foreground">Template</span>
      <Select
        value={form.template_id}
        onValueChange={(value) => {
          setForm({ ...form, template_id: value });
          if (value) {
            const tpl = templates.find((row) => row.id === value);
            if (tpl) {
              setForm((current) => ({
                ...current,
                title: tpl.name,
                payload: JSON.stringify(
                  tpl.placeholders?.reduce(
                    (acc: Record<string, string>, p: string) => ({ ...acc, [p]: '' }),
                    {}
                  ) || {},
                  null,
                  2
                ),
              }));
            }
          }
        }}
      >
        <option value="">— select a template —</option>
        {templates.map((tpl) => (
          <option key={tpl.id} value={tpl.id}>
            {tpl.code} · {tpl.name}
          </option>
        ))}
      </Select>
    </label>
  );

  const modalFields = (): React.ReactNode => {
    switch (action) {
      case 'template':
      case 'template_edit':
        return (
          <>
            {field('name', 'Name')}
            {field('code', 'Code (uppercase, unique)')}
            {field('type', 'Type', 'text')}
            {field('description', 'Description', 'textarea')}
            {field('content', 'Template Content (use {{placeholder}} for merge fields)', 'textarea')}
            {action === 'template_edit' && field('status', 'Status', 'text')}
          </>
        );
      case 'template_status':
        return field('status', 'New Status', 'text');
      case 'generate':
        return (
          <>
            {templatePicker}
            {field('title', 'Document Title')}
            <label className="flex flex-col gap-1 text-sm md:col-span-2" key="payload">
              <span className="text-muted-foreground">
                Payload (JSON)
                {selectedTemplate?.placeholders?.length && (
                  <span className="text-xs text-muted-foreground">
                    Required: {selectedTemplate.placeholders.join(', ')}
                  </span>
                )}
              </span>
              <Textarea
                value={form.payload}
                onChange={(event) => setForm({ ...form, payload: event.target.value })}
                rows={10}
                className="font-mono text-xs"
              />
            </label>
            {field('sequence', 'Sequence Number (optional)', 'text')}
          </>
        );
      case 'finalize':
        return (
          <p className="text-sm text-muted-foreground md:col-span-2">
            Finalize document <strong>{selectedTemplate?.number}</strong> —
            <strong>{selectedTemplate?.title}</strong>?
          </p>
        );
      case 'void':
        return (
          <>
            <p className="text-sm text-muted-foreground md:col-span-2">
              Void document <strong>{selectedTemplate?.number}</strong> —
              <strong>{selectedTemplate?.title}</strong>?
            </p>
            {field('reason', 'Void Reason (required)', 'textarea')}
          </>
        );
      default:
        return null;
    }
  };

  const modalTitle: Record<Action, string> = {
    template: 'Create Document Template',
    template_edit: 'Edit Template',
    template_status: 'Change Template Status',
    generate: 'Generate Document',
    finalize: 'Finalize Document',
    void: 'Void Document',
  };

  const tabs: { id: Tab; label: string; icon: React.ReactNode }[] = [
    { id: 'overview', label: 'Overview', icon: <ClipboardCheck className="h-4 w-4" /> },
    { id: 'templates', label: 'Templates', icon: <FileText className="h-4 w-4" /> },
    { id: 'documents', label: 'Documents', icon: <BadgeCheck className="h-4 w-4" /> },
  ];

  const table = (headers: string[], rows: React.ReactNode[]) => (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b text-muted-foreground">
            {headers.map((header) => (
              <th className="p-2 text-left font-medium" key={header}>
                {header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={headers.length}>
                <EmptyState
                  title="No records yet"
                  description="Create a record to get started."
                />
              </td>
            </tr>
          ) : (
            rows.map((row, index) => (
              <tr className="border-b last:border-0" key={index}>
                {row}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );

  if (loading) {
    return (
      <div className="p-6">
        <Toaster />
        <div className="flex items-center gap-2 text-muted-foreground">
          <Skeleton className="h-4 w-32" /> <Skeleton className="h-4 w-64" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 p-6">
      <Toaster />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Document Generation</h1>
          <p className="text-sm text-muted-foreground">
            Template-driven document assembly with placeholder merge fields,
            versioned templates, and immutable output registry.
          </p>
        </div>
        <Button variant="outline" onClick={() => void load()}>
          <RefreshCw className="mr-2 h-4 w-4" /> Refresh
        </Button>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <Card className="p-4">
          <p className="text-xs text-muted-foreground">Templates</p>
          <p className="text-xl font-semibold">{num(dashboard?.templates?.total)}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-muted-foreground">Active Templates</p>
          <p className="text-xl font-semibold">{num(dashboard?.templates?.active)}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-muted-foreground">Documents Generated</p>
          <p className="text-xl font-semibold">{num(dashboard?.documents?.total)}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-muted-foreground">Finalized</p>
          <p className="text-xl font-semibold">{num(dashboard?.documents?.final)}</p>
        </Card>
      </div>

      <div className="flex flex-wrap gap-2">
        {tabs.map((item) => (
          <Button
            key={item.id}
            size="sm"
            variant={tab === item.id ? 'default' : 'outline'}
            onClick={() => setTab(item.id)}
          >
            {item.icon}
            <span className="ml-2">{item.label}</span>
          </Button>
        ))}
      </div>

      <Card className="p-4">
        {tab === 'overview' && (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            <Card className="p-3">
              <p className="mb-2 text-xs text-muted-foreground">Template Status</p>
              <ul className="space-y-1 text-sm">
                {Object.entries(dashboard?.templates?.by_status || {}).map(([key, value]) => (
                  <li key={key}>
                    {key}: {String(value)}
                  </li>
                ))}
                {!Object.keys(dashboard?.templates?.by_status || {}).length && (
                  <li>No templates</li>
                )}
              </ul>
            </Card>
            <Card className="p-3">
              <p className="mb-2 text-xs text-muted-foreground">Document Status</p>
              <ul className="space-y-1 text-sm">
                <li>Draft: {num(dashboard?.documents?.draft)}</li>
                <li>Final: {num(dashboard?.documents?.final)}</li>
                <li>Void: {num(dashboard?.documents?.void)}</li>
              </ul>
            </Card>
            <Card className="p-3">
              <p className="mb-2 text-xs text-muted-foreground">Template Types</p>
              <ul className="space-y-1 text-sm">
                {templates.map((tpl) => (
                  <li key={tpl.id}>
                    {tpl.type}: {tpl.name}
                  </li>
                ))}
                {!templates.length && <li>No templates</li>}
              </ul>
            </Card>
            <Card className="p-3">
              <p className="mb-2 text-xs text-muted-foreground">Recent Activity</p>
              <ul className="space-y-1 text-sm">
                {documents.slice(0, 5).map((doc) => (
                  <li key={doc.id}>
                    {doc.number} · {doc.title} ({doc.status})
                  </li>
                ))}
                {!documents.length && <li>No documents generated</li>}
              </ul>
            </Card>
          </div>
        )}

        {tab === 'templates' && (
          <div className="space-y-4">
            <div className="flex justify-end">
              <Button size="sm" onClick={() => void open('template')}>
                <Plus className="mr-2 h-3 w-3" /> New Template
              </Button>
            </div>
            {table(
              ['Code', 'Name', 'Type', 'Version', 'Status', 'Placeholders', 'Actions'],
              templates.map((row) => [
                <td className="p-2 font-mono" key="code">{row.code}</td>,
                <td className="p-2" key="name">{row.name}</td>,
                <td className="p-2" key="type">{row.type}</td>,
                <td className="p-2" key="version">v{num(row.version)}</td>,
                <td className="p-2" key="status">
                  <Badge variant={tone(row.status)}>{row.status}</Badge>
                </td>,
                <td className="p-2" key="placeholders">
                  {row.placeholders?.length ? (
                    <span className="text-xs font-mono">
                      {row.placeholders.slice(0, 5).join(', ')}
                      {row.placeholders.length > 5 && ' …'}
                    </span>
                  ) : (
                    '—'
                  )}
                </td>,
                <td className="p-2" key="actions">
                  <div className="flex gap-1">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => void open('template_edit', row.id)}
                    >
                      Edit
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => void open('template_status', row.id)}
                    >
                      Status
                    </Button>
                  </div>
                </td>,
              ]),
            )}
          </div>
        )}

        {tab === 'documents' && (
          <div className="space-y-4">
            <div className="flex justify-end">
              <Button size="sm" onClick={() => void open('generate')}>
                <Plus className="mr-2 h-3 w-3" /> Generate Document
              </Button>
            </div>
            {table(
              ['Number', 'Template', 'Title', 'Status', 'Created', 'Actions'],
              documents.map((row) => [
                <td className="p-2 font-mono" key="number">{row.number}</td>,
                <td className="p-2" key="template">
                  {row.template?.code || row.templateId?.slice(0, 8) || '—'}
                </td>,
                <td className="p-2" key="title">{row.title}</td>,
                <td className="p-2" key="status">
                  <Badge variant={tone(row.status)}>{row.status}</Badge>
                </td>,
                <td className="p-2" key="created">
                  {row.createdAt ? new Date(row.createdAt).toLocaleString() : '—'}
                </td>,
                <td className="p-2" key="actions">
                  <div className="flex gap-1">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => void exportDoc(row.id)}
                    >
                      <Download className="mr-1 h-3 w-3" /> Export
                    </Button>
                    {row.status === 'draft' && (
                      <>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => void open('finalize', row.id)}
                        >
                          <BadgeCheck className="mr-1 h-3 w-3" /> Finalize
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => void open('void', row.id)}
                        >
                          <Trash2 className="mr-1 h-3 w-3" /> Void
                        </Button>
                      </>
                    )}
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => copyToClipboard(row.renderedContent)}
                    >
                      <Copy className="h-3 w-3" />
                    </Button>
                  </div>
                </td>,
              ]),
            )}
          </div>
        )}
      </Card>

      {preview && (
        <Card className="p-4 border-amber-300 bg-amber-50">
          <div className="flex items-center justify-between mb-3">
            <p className="font-medium">Preview</p>
            <Button variant="ghost" size="sm" onClick={() => setPreview(null)}>
              <X className="h-4 w-4" />
            </Button>
          </div>
          <div className="space-y-2">
            <p className="text-sm font-medium">Validation</p>
            <div className="flex gap-2 text-sm">
              <Badge variant={preview.validation?.complete ? 'default' : 'destructive'}>
                {preview.validation?.complete ? 'Complete' : 'Missing Fields'}
              </Badge>
              {preview.validation?.missing?.length && (
                <Badge variant="outline">
                  Missing: {preview.validation.missing.join(', ')}
                </Badge>
              )}
            </div>
            <p className="text-sm font-medium">Rendered HTML</p>
            <div
              className="p-3 bg-white border rounded max-h-64 overflow-auto text-sm font-mono"
              dangerouslySetInnerHTML={{ __html: preview.rendered_html }}
            />
          </div>
        </Card>
      )}

      <Modal
        isOpen={action !== null}
        onClose={() => setAction(null)}
        title={action ? modalTitle[action] : ''}
      >
        <div className="space-y-4">
          <div className="grid gap-3 md:grid-cols-2">{modalFields()}</div>
          {action === 'generate' && (
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => void runPreview()}>
                <Search className="mr-2 h-3 w-3" /> Preview
              </Button>
            </div>
          )}
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setAction(null)}>
              Cancel
            </Button>
            <Button onClick={() => void submit()} disabled={saving}>
              {saving ? 'Saving…' : 'Submit'}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}