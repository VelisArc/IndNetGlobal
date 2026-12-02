'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { aiModelRegistryApi, useModelTypes, useModelFrameworks, useModelVisibilities } from '@/lib/ai-model-registry';
import { CreateModelDto, ModelType, ModelFramework, ModelVisibility, ModelMetadata, ModelDocumentation, ModelGovernance } from '@/lib/ai-model-registry/types';
import { Button, Input, Textarea, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, Label, Card, CardContent, CardHeader, CardTitle, Tabs, TabsList, TabsTrigger, TabsContent, Alert, AlertDescription } from '@/components/ui';
import { ArrowLeft, Plus, Minus, Save, Loader2 } from '@/components/icons/lucide-fallback';

export default function CreateModelPage() {
  const router = useRouter();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const modelTypes = useModelTypes();
  const modelFrameworks = useModelFrameworks();
  const modelVisibilities = useModelVisibilities();

  const [formData, setFormData] = useState<CreateModelDto>({
    name: '',
    description: '',
    type: ModelType.CLASSIFICATION,
    framework: ModelFramework.PYTORCH,
    visibility: ModelVisibility.PRIVATE,
    tags: [],
    metadata: {},
    documentation: {},
    governance: { approval_required: true },
  });

  const [newTag, setNewTag] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setError(null);

    try {
      const model = await aiModelRegistryApi.createModel(formData);
      router.push(`/ai-model-registry/${model.id}`);
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to create model');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleChange = (field: keyof CreateModelDto, value: any) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  const addTag = () => {
    const currentTags = formData.tags ?? [];
    if (newTag.trim() && !currentTags.includes(newTag.trim())) {
      handleChange('tags', [...currentTags, newTag.trim()]);
      setNewTag('');
    }
  };

  const removeTag = (tag: string) => {
    handleChange('tags', (formData.tags ?? []).filter(t => t !== tag));
  };

  return (
    <div className="p-6 max-w-4xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex items-center gap-4">
        <Button variant="ghost" size="icon" onClick={() => router.back()}>
          <ArrowLeft className="w-4 h-4" />
        </Button>
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Create New Model</h1>
          <p className="text-gray-600 mt-1">Register a new AI model in the registry</p>
        </div>
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Basic Information */}
        <Card>
          <CardHeader>
            <CardTitle>Basic Information</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <Label htmlFor="name" className="block text-sm font-medium text-gray-700 mb-1">
                  Model Name <span className="text-red-500">*</span>
                </Label>
                <Input
                  id="name"
                  value={formData.name}
                  onChange={(e) => handleChange('name', e.target.value)}
                  placeholder="e.g., customer-churn-prediction"
                  required
                  className="mt-1"
                />
              </div>
              <div>
                <Label htmlFor="type" className="block text-sm font-medium text-gray-700 mb-1">
                  Model Type <span className="text-red-500">*</span>
                </Label>
                <Select value={formData.type} onValueChange={(v) => handleChange('type', v as ModelType)}>
                  <SelectTrigger className="mt-1">
                    <SelectValue placeholder="Select model type" />
                  </SelectTrigger>
                  <SelectContent>
                    {modelTypes.map(type => (
                      <SelectItem key={type.value} value={type.value}>{type.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label htmlFor="framework" className="block text-sm font-medium text-gray-700 mb-1">
                  Framework <span className="text-red-500">*</span>
                </Label>
                <Select value={formData.framework} onValueChange={(v) => handleChange('framework', v as ModelFramework)}>
                  <SelectTrigger className="mt-1">
                    <SelectValue placeholder="Select framework" />
                  </SelectTrigger>
                  <SelectContent>
                    {modelFrameworks.map(fw => (
                      <SelectItem key={fw.value} value={fw.value}>{fw.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label htmlFor="framework_version" className="block text-sm font-medium text-gray-700 mb-1">
                  Framework Version
                </Label>
                <Input
                  id="framework_version"
                  value={formData.framework_version || ''}
                  onChange={(e) => handleChange('framework_version', e.target.value || undefined)}
                  placeholder="e.g., 2.12.0"
                  className="mt-1"
                />
              </div>
              <div>
                <Label htmlFor="visibility" className="block text-sm font-medium text-gray-700 mb-1">
                  Visibility <span className="text-red-500">*</span>
                </Label>
                <Select value={formData.visibility} onValueChange={(v) => handleChange('visibility', v as ModelVisibility)}>
                  <SelectTrigger className="mt-1">
                    <SelectValue placeholder="Select visibility" />
                  </SelectTrigger>
                  <SelectContent>
                    {modelVisibilities.map(vis => (
                      <SelectItem key={vis.value} value={vis.value}>{vis.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div>
              <Label htmlFor="description" className="block text-sm font-medium text-gray-700 mb-1">
                Description
              </Label>
              <Textarea
                id="description"
                value={formData.description}
                onChange={(e) => handleChange('description', e.target.value)}
                placeholder="Describe what this model does, its purpose, and any important notes..."
                rows={4}
                className="mt-1"
              />
            </div>

            {/* Tags */}
            <div>
              <Label className="block text-sm font-medium text-gray-700 mb-1">
                Tags
              </Label>
              <div className="flex flex-wrap gap-2 mt-1">
                {(formData.tags ?? []).map(tag => (
                  <span key={tag} className="inline-flex items-center gap-1 px-2 py-1 bg-gray-100 rounded text-sm">
                    {tag}
                    <button type="button" onClick={() => removeTag(tag)} className="text-gray-500 hover:text-gray-700">
                      <span className="sr-only">Remove</span>
                      <Minus className="w-3 h-3" />
                    </button>
                  </span>
                ))}
                <div className="flex items-center gap-2">
                  <Input
                    value={newTag}
                    onChange={(e) => setNewTag(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addTag())}
                    placeholder="Add tag"
                    className="w-48"
                  />
                  <Button type="button" variant="outline" size="sm" onClick={addTag} disabled={!newTag.trim()}>
                    <Plus className="w-4 h-4" />
                  </Button>
                </div>
              </div>
              <p className="text-xs text-gray-500 mt-1">Press Enter to add tags</p>
            </div>
          </CardContent>
        </Card>

        {/* Advanced Configuration */}
        <Tabs defaultValue="metadata" className="space-y-4">
          <TabsList>
            <TabsTrigger value="metadata">Metadata</TabsTrigger>
            <TabsTrigger value="documentation">Documentation</TabsTrigger>
            <TabsTrigger value="governance">Governance</TabsTrigger>
          </TabsList>

          {/* Metadata Tab */}
          <TabsContent value="metadata">
            <Card>
              <CardHeader>
                <CardTitle>Model Metadata</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <Label className="block text-sm font-medium text-gray-700 mb-1">
                    Input Schema (JSON)
                  </Label>
                  <Textarea
                    value={JSON.stringify(formData.metadata?.input_schema || {}, null, 2)}
                    onChange={(e) => {
                      try {
                        const parsed = JSON.parse(e.target.value);
                        handleChange('metadata', { ...formData.metadata, input_schema: parsed });
                      } catch {}
                    }}
                    placeholder='{"type": "object", "properties": {"feature1": {"type": "number"}}}'
                    rows={6}
                    className="mt-1 font-mono text-sm"
                  />
                </div>
                <div>
                  <Label className="block text-sm font-medium text-gray-700 mb-1">
                    Output Schema (JSON)
                  </Label>
                  <Textarea
                    value={JSON.stringify(formData.metadata?.output_schema || {}, null, 2)}
                    onChange={(e) => {
                      try {
                        const parsed = JSON.parse(e.target.value);
                        handleChange('metadata', { ...formData.metadata, output_schema: parsed });
                      } catch {}
                    }}
                    placeholder='{"type": "object", "properties": {"prediction": {"type": "number"}}}'
                    rows={6}
                    className="mt-1 font-mono text-sm"
                  />
                </div>
                <div>
                  <Label className="block text-sm font-medium text-gray-700 mb-1">
                    Hyperparameters (JSON)
                  </Label>
                  <Textarea
                    value={JSON.stringify(formData.metadata?.hyperparameters || {}, null, 2)}
                    onChange={(e) => {
                      try {
                        const parsed = JSON.parse(e.target.value);
                        handleChange('metadata', { ...formData.metadata, hyperparameters: parsed });
                      } catch {}
                    }}
                    placeholder='{"learning_rate": 0.001, "batch_size": 32, "epochs": 100}'
                    rows={6}
                    className="mt-1 font-mono text-sm"
                  />
                </div>
                <div>
                  <Label className="block text-sm font-medium text-gray-700 mb-1">
                    Resource Requirements (JSON)
                  </Label>
                  <Textarea
                    value={JSON.stringify(formData.metadata?.resource_requirements || {}, null, 2)}
                    onChange={(e) => {
                      try {
                        const parsed = JSON.parse(e.target.value);
                        handleChange('metadata', { ...formData.metadata, resource_requirements: parsed });
                      } catch {}
                    }}
                    placeholder='{"cpu": "2", "memory": "4Gi", "gpu": "1", "storage": "10Gi"}'
                    rows={4}
                    className="mt-1 font-mono text-sm"
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label className="block text-sm font-medium text-gray-700 mb-1">
                      Explainability Supported
                    </Label>
                    <Select
                      value={String(formData.metadata?.explainability?.supported || false)}
                      onValueChange={(v) => handleChange('metadata', {
                        ...formData.metadata,
                        explainability: { ...formData.metadata?.explainability, supported: v === 'true' }
                      })}
                    >
                      <SelectTrigger className="mt-1">
                        <SelectValue placeholder="Select" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="true">Yes</SelectItem>
                        <SelectItem value="false">No</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label className="block text-sm font-medium text-gray-700 mb-1">
                      Fairness Assessed
                    </Label>
                    <Select
                      value={String(formData.metadata?.fairness?.assessed || false)}
                      onValueChange={(v) => handleChange('metadata', {
                        ...formData.metadata,
                        fairness: { ...formData.metadata?.fairness, assessed: v === 'true' }
                      })}
                    >
                      <SelectTrigger className="mt-1">
                        <SelectValue placeholder="Select" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="true">Yes</SelectItem>
                        <SelectItem value="false">No</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Documentation Tab */}
          <TabsContent value="documentation">
            <Card>
              <CardHeader>
                <CardTitle>Documentation</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <Label htmlFor="readme" className="block text-sm font-medium text-gray-700 mb-1">
                    README (Markdown)
                  </Label>
                  <Textarea
                    id="readme"
                    value={formData.documentation?.readme || ''}
                    onChange={(e) => handleChange('documentation', { ...formData.documentation, readme: e.target.value })}
                    placeholder="# Model Documentation\n\n## Overview\n...\n\n## Usage\n...\n\n## Limitations\n..."
                    rows={10}
                    className="mt-1 font-mono text-sm"
                  />
                </div>
                <div>
                  <Label htmlFor="api_docs" className="block text-sm font-medium text-gray-700 mb-1">
                    API Documentation (Markdown)
                  </Label>
                  <Textarea
                    id="api_docs"
                    value={formData.documentation?.api_docs || ''}
                    onChange={(e) => handleChange('documentation', { ...formData.documentation, api_docs: e.target.value })}
                    placeholder="## API Endpoints\n\n### POST /predict\n\n### GET /health\n..."
                    rows={6}
                    className="mt-1 font-mono text-sm"
                  />
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Governance Tab */}
          <TabsContent value="governance">
            <Card>
              <CardHeader>
                <CardTitle>Governance & Compliance</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex items-center gap-4">
                  <Label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formData.governance?.approval_required || false}
                      onChange={(e) => handleChange('governance', {
                        ...formData.governance,
                        approval_required: e.target.checked
                      })}
                      className="w-4 h-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                    />
                    <span className="text-sm font-medium">Approval required before deployment</span>
                  </Label>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label className="block text-sm font-medium text-gray-700 mb-1">
                      Risk Level
                    </Label>
                    <Select
                      value={formData.governance?.risk_level || ''}
                      onValueChange={(v) => handleChange('governance', { ...formData.governance, risk_level: v as any })}
                    >
                      <SelectTrigger className="mt-1">
                        <SelectValue placeholder="Select risk level" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="low">Low</SelectItem>
                        <SelectItem value="medium">Medium</SelectItem>
                        <SelectItem value="high">High</SelectItem>
                        <SelectItem value="critical">Critical</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label className="block text-sm font-medium text-gray-700 mb-1">
                      Data Classification
                    </Label>
                    <Select
                      value={formData.governance?.data_classification || ''}
                      onValueChange={(v) => handleChange('governance', { ...formData.governance, data_classification: v as any })}
                    >
                      <SelectTrigger className="mt-1">
                        <SelectValue placeholder="Select classification" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="public">Public</SelectItem>
                        <SelectItem value="internal">Internal</SelectItem>
                        <SelectItem value="confidential">Confidential</SelectItem>
                        <SelectItem value="restricted">Restricted</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div>
                  <Label className="block text-sm font-medium text-gray-700 mb-1">
                    Compliance Checks
                  </Label>
                  <div className="flex flex-wrap gap-2 mt-1">
                    {['gdpr', 'ai_act', 'ccpa', 'hipaa', 'sox', 'iso_42001'].map(check => (
                      <Label key={check} className="inline-flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={formData.governance?.compliance_checks?.[check] || false}
                          onChange={(e) => handleChange('governance', {
                            ...formData.governance,
                            compliance_checks: { ...formData.governance?.compliance_checks, [check]: e.target.checked }
                          })}
                          className="w-4 h-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                        />
                        <span className="text-sm capitalize">{check.replace('_', ' ').toUpperCase()}</span>
                      </Label>
                    ))}
                  </div>
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>

        {/* Actions */}
        <div className="flex justify-end gap-4 pt-4 border-t">
          <Button variant="outline" onClick={() => router.back()}>
            <ArrowLeft className="w-4 h-4 mr-2" />
            Cancel
          </Button>
          <Button type="submit" disabled={isSubmitting || !formData.name}>
            {isSubmitting ? (
              <>
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                Creating...
              </>
            ) : (
              <>
                <Save className="w-4 h-4 mr-2" />
                Create Model
              </>
            )}
          </Button>
        </div>
      </form>
    </div>
  );
}