'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { Toaster, toast } from 'sonner';
import { apiGet, apiPost, apiDelete, apiErrorMessage } from '@/lib/api';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { Modal, ModalContent, ModalDescription, ModalFooter, ModalHeader, ModalTitle } from '@/components/ui/modal';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { Separator } from '@/components/ui/separator';
import {
  Bot,
  FileText,
  Plus,
  RefreshCw,
  Trash2,
  Terminal,
} from 'lucide-react';

const TEMPLATE_TYPES = [
  { value: 'contract', label: 'Contract' },
  { value: 'rfp_response', label: 'RFP Response' },
  { value: 'proposal', label: 'Proposal' },
  { value: 'report', label: 'Report' },
  { value: 'email', label: 'Email' },
  { value: 'nda', label: 'NDA' },
  { value: 'msa', label: 'MSA' },
  { value: 'sla', label: 'SLA' },
  { value: 'purchase_order', label: 'Purchase Order' },
  { value: 'invoice', label: 'Invoice' },
  { value: 'quote', label: 'Quote' },
  { value: 'custom', label: 'Custom' },
];

const TEMPLATE_STATUSES = [
  { value: 'draft', label: 'Draft' },
  { value: 'active', label: 'Active' },
  { value: 'archived', label: 'Archived' },
];

function formatDate(date: string | null | undefined): string {
  if (!date) return '—';
  return new Date(date).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export default function GenerativeAiPage() {
  const [templates, setTemplates] = useState<any[]>([]);
  const [generations, setGenerations] = useState<any[]>([]);
  const [models, setModels] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [templateLoading, setTemplateLoading] = useState(false);
  const [generationLoading, setGenerationLoading] = useState(false);

  const [createTemplateOpen, setCreateTemplateOpen] = useState(false);
  const [templateForm, setTemplateForm] = useState({
    template_type: 'custom' as string,
    name: '',
    description: '',
    prompt_template: '',
    system_prompt: '',
    status: 'draft' as string,
    is_public: false,
    tags: '' as string,
  });

  const [generateOpen, setGenerateOpen] = useState(false);
  const [selectedTemplate, setSelectedTemplate] = useState<any>(null);
  const [genForm, setGenForm] = useState({
    template_id: '' as string,
    prompt: '',
    system_prompt: '',
    generation_type: 'sync' as string,
    output_format: 'text' as string,
  });

  const fetchTemplates = useCallback(async () => {
    setTemplateLoading(true);
    try {
      const res = await apiGet<{ data: any[]; total: number }>(
        '/api/v1/private/generative-ai/templates',
        { page: 1, page_size: 50 }
      );
      setTemplates(res.data || []);
    } catch (err: any) {
      toast.error(apiErrorMessage(err, 'Failed to load templates'));
    } finally {
      setTemplateLoading(false);
    }
  }, []);

  const fetchGenerations = useCallback(async () => {
    setGenerationLoading(true);
    try {
      const res = await apiGet<{ data: any[]; total: number }>(
        '/api/v1/private/generative-ai/generations',
        { page: 1, page_size: 50 }
      );
      setGenerations(res.data || []);
    } catch (err: any) {
      toast.error(apiErrorMessage(err, 'Failed to load generations'));
    } finally {
      setGenerationLoading(false);
    }
  }, []);

  const fetchModels = useCallback(async () => {
    try {
      const res = await apiGet<any[]>('/private/generative-ai/models');
      setModels(res || []);
    } catch {
      /* models optional */
    }
  }, []);

  useEffect(() => {
    fetchTemplates();
    fetchGenerations();
    fetchModels();
  }, [fetchTemplates, fetchGenerations, fetchModels]);

  const handleCreateTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    setTemplateLoading(true);
    try {
      await apiPost('/private/generative-ai/templates', {
        organization_id: localStorage.getItem('organization_id') || '',
        ...templateForm,
        tags: templateForm.tags.split(',').map((t) => t.trim()).filter(Boolean),
      });
      setCreateTemplateOpen(false);
      setTemplateForm({
        template_type: 'custom',
        name: '',
        description: '',
        prompt_template: '',
        system_prompt: '',
        status: 'draft',
        is_public: false,
        tags: '',
      });
      await fetchTemplates();
      toast.success('Template created');
    } catch (err: any) {
      toast.error(apiErrorMessage(err, 'Failed to create template'));
    } finally {
      setTemplateLoading(false);
    }
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setGenerationLoading(true);
    try {
      await apiPost(
        '/api/v1/private/generative-ai/generate',
        {
          ...genForm,
          input_variables: {},
        }
      );
      setGenerateOpen(false);
      setGenForm({
        template_id: '',
        prompt: '',
        system_prompt: '',
        generation_type: 'sync',
        output_format: 'text',
      });
      await fetchGenerations();
      toast.success('Content generated');
    } catch (err: any) {
      toast.error(apiErrorMessage(err, 'Generation failed'));
    } finally {
      setGenerationLoading(false);
    }
  };

  const handleDeleteTemplate = async (id: string) => {
    if (!window.confirm('Delete this template?')) return;
    try {
      await apiDelete(`/private/generative-ai/templates/${id}`);
      await fetchTemplates();
      toast.success('Template deleted');
    } catch (err: any) {
      toast.error(apiErrorMessage(err, 'Delete failed'));
    }
  };

  const typeBadge = (type: string) => {
    const t = TEMPLATE_TYPES.find((x) => x.value === type);
    return <Badge variant="outline">{t ? t.label : type}</Badge>;
  };

  const statusBadge = (status: string) => {
    const variants: Record<string, string> = {
      draft: 'default',
      active: 'success',
      archived: 'secondary',
    };
    return <Badge variant={(variants[status] || 'default') as any}>{status}</Badge>;
  };

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center">
        <Skeleton className="h-8 w-32" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Toaster />
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Generative AI</h1>
          <p className="text-muted-foreground">
            AI templates, content generation, and prompt chains for procurement
            and business workflows.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button onClick={() => setCreateTemplateOpen(true)}>
            <Plus className="mr-2 h-4 w-4" /> Create Template
          </Button>
          <Button variant="outline" onClick={fetchTemplates}>
            <RefreshCw className="mr-2 h-4 w-4" /> Refresh
          </Button>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-4">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-medium">Templates</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{templates.length}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-medium">Generations</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{generations.length}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-medium">AI Models</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{models.length}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-medium">Active Templates</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {templates.filter((t) => t.status === 'active').length}
            </div>
          </CardContent>
        </Card>
      </div>

      <Separator />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle>AI Templates</CardTitle>
              <CardDescription>
                Reusable prompt templates for content generation.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {templateLoading ? (
                <div className="flex items-center gap-2 py-8">
                  <Skeleton className="h-4 w-24" />
                  <span className="text-sm text-muted-foreground">Loading…</span>
                </div>
              ) : templates.length === 0 ? (
                <EmptyState
                  title="No templates yet"
                  description="Create your first AI template to generate content."
                  action={
                    <Button onClick={() => setCreateTemplateOpen(true)}>
                      Create Template
                    </Button>
                  }
                />
              ) : (
                <div className="space-y-2">
                  {templates.map((t) => (
                    <Card key={t.id} className="hover:shadow-sm transition-shadow border-b border-border/50 last:border-0">
                      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Bot className="h-4 w-4 text-muted-foreground" />
                          <h3 className="font-semibold">{t.name}</h3>
                          <span className="ml-auto text-xs font-medium">
                            {formatDate(t.created_at)}
                          </span>
                        </div>
                        <div className="flex gap-1">
                          {typeBadge(t.template_type)}{' '}
                          {statusBadge(t.status)}
                        </div>
                      </div>
                      {t.description && (
                        <p className="text-sm text-muted-foreground mt-1">
                          {t.description}
                        </p>
                      )}
                      <div className="mt-3 flex items-center justify-between">
                        <div className="text-xs font-mono text-muted-foreground truncate max-w-[60%]">
                          {t.prompt_template?.slice(0, 80)}…
                        </div>
                        <div className="flex gap-1">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setSelectedTemplate(t);
                              setGenForm({
                                template_id: t.id,
                                prompt: '',
                                system_prompt: t.system_prompt || '',
                                generation_type: 'sync',
                                output_format: 'text',
                              });
                              setGenerateOpen(true);
                            }}
                          >
                            Generate
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleDeleteTemplate(t.id)}
                          >
                            <Trash2 className="h-3 w-3" />
                          </Button>
                        </div>
                      </div>
                    </Card>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="lg:col-span-1">
          <Card>
            <CardHeader>
              <CardTitle>Generate Content</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <Button
                onClick={() => {
                  setSelectedTemplate(null);
                  setGenForm({
                    template_id: '',
                    prompt: '',
                    system_prompt: '',
                    generation_type: 'sync',
                    output_format: 'text',
                  });
                  setGenerateOpen(true);
                }}
                className="w-full"
              >
                <Plus className="mr-2 h-4 w-4" /> New Generation
              </Button>
              <Separator />
              <h4 className="text-sm font-semibold">Recent Generations</h4>
              {generationLoading ? (
                <div className="py-4 flex items-center gap-2">
                  <Skeleton className="h-4 w-24" />
                  <span className="text-sm text-muted-foreground">Loading…</span>
                </div>
              ) : generations.length === 0 ? (
                <EmptyState
                  title="No generations"
                  description="Generate content from a template or custom prompt."
                  action={null}
                />
              ) : (
                <div className="space-y-2">
                  {generations.slice(0, 6).map((g) => (
                    <Card key={g.id} className="border-b border-border/50 last:border-0 p-2">
                      <div className="flex justify-between items-start gap-2">
                        <div className="flex-1">
                          <p className="text-xs text-muted-foreground truncate">
                            {g.template_name || 'Custom Prompt'}
                          </p>
                          <p className="text-xs font-medium truncate">
                            {g.rendered_prompt?.slice(0, 60)}…
                          </p>
                        </div>
                        <Badge variant={g.status === 'completed' ? 'success' : 'default'}>
                          {g.status}
                        </Badge>
                      </div>
                      {g.output && (
                        <p className="text-xs text-muted-foreground mt-1 truncate">
                          {g.output.slice(0, 80)}…
                        </p>
                      )}
                    </Card>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      <Modal open={createTemplateOpen} onOpenChange={setCreateTemplateOpen}>
        <ModalContent>
          <ModalHeader>
            <ModalTitle>Create AI Template</ModalTitle>
            <ModalDescription>
              Create a reusable prompt template for AI content generation.
            </ModalDescription>
          </ModalHeader>
          <form onSubmit={handleCreateTemplate} className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-sm font-medium">Template Type</label>
                <Select
                  value={templateForm.template_type}
                  onValueChange={(v) =>
                    setTemplateForm({ ...templateForm, template_type: v })
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {TEMPLATE_TYPES.map((t) => (
                      <SelectItem key={t.value} value={t.value}>
                        {t.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">Status</label>
                <Select
                  value={templateForm.status}
                  onValueChange={(v) =>
                    setTemplateForm({ ...templateForm, status: v })
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {TEMPLATE_STATUSES.map((s) => (
                      <SelectItem key={s.value} value={s.value}>
                        {s.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Name</label>
              <Input
                value={templateForm.name}
                onChange={(e) =>
                  setTemplateForm({ ...templateForm, name: e.target.value })
                }
                placeholder="e.g. Supplier RFP Response"
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Description</label>
              <Input
                value={templateForm.description}
                onChange={(e) =>
                  setTemplateForm({ ...templateForm, description: e.target.value })
                }
                placeholder="Optional description"
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Prompt Template</label>
              <Textarea
                value={templateForm.prompt_template}
                onChange={(e) =>
                  setTemplateForm({ ...templateForm, prompt_template: e.target.value })
                }
                placeholder="Use {{variable_name}} for dynamic variables"
                className="min-h-[200px] font-mono text-sm"
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">System Prompt (optional)</label>
              <Textarea
                value={templateForm.system_prompt}
                onChange={(e) =>
                  setTemplateForm({ ...templateForm, system_prompt: e.target.value })
                }
                placeholder="System instructions for the AI model"
                className="min-h-[100px] font-mono text-sm"
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Tags (comma-separated)</label>
              <Input
                value={templateForm.tags}
                onChange={(e) =>
                  setTemplateForm({ ...templateForm, tags: e.target.value })
                }
                placeholder="procurement, sourcing, contract"
              />
            </div>
            <div className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={templateForm.is_public}
                onChange={(e) =>
                  setTemplateForm({ ...templateForm, is_public: e.target.checked })
                }
              />
              <label className="text-sm">Public template</label>
            </div>
            <ModalFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setCreateTemplateOpen(false)}
                disabled={templateLoading}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={templateLoading}>
                {templateLoading ? 'Creating…' : 'Create Template'}
              </Button>
            </ModalFooter>
          </form>
        </ModalContent>
      </Modal>

      <Modal open={generateOpen} onOpenChange={setGenerateOpen}>
        <ModalContent>
          <ModalHeader>
            <ModalTitle>
              {selectedTemplate
                ? `Generate from "${selectedTemplate.name}"`
                : 'Custom Generation'}
            </ModalTitle>
          </ModalHeader>
          <form onSubmit={handleGenerate} className="space-y-4">
            <div className="space-y-2">
              <label className="text-sm font-medium">Prompt</label>
              <Textarea
                value={genForm.prompt}
                onChange={(e) =>
                  setGenForm({ ...genForm, prompt: e.target.value })
                }
                placeholder="Describe what you want to generate…"
                className="min-h-[150px] font-mono text-sm"
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">System Prompt</label>
              <Textarea
                value={genForm.system_prompt}
                onChange={(e) =>
                  setGenForm({ ...genForm, system_prompt: e.target.value })
                }
                placeholder="Optional system instructions"
                className="min-h-[100px] font-mono text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-sm font-medium">Generation Type</label>
                <Select
                  value={genForm.generation_type}
                  onValueChange={(v) =>
                    setGenForm({ ...genForm, generation_type: v })
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="sync">Synchronous</SelectItem>
                    <SelectItem value="async">Asynchronous</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">Output Format</label>
                <Select
                  value={genForm.output_format}
                  onValueChange={(v) =>
                    setGenForm({ ...genForm, output_format: v })
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="text">Text</SelectItem>
                    <SelectItem value="markdown">Markdown</SelectItem>
                    <SelectItem value="html">HTML</SelectItem>
                    <SelectItem value="json">JSON</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <ModalFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setGenerateOpen(false)}
                disabled={generationLoading}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={generationLoading}>
                {generationLoading ? 'Generating…' : 'Generate Content'}
              </Button>
            </ModalFooter>
          </form>
        </ModalContent>
      </Modal>
    </div>
  );
}
