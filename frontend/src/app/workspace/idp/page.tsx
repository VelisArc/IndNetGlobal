'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Card, CardHeader, CardTitle, CardContent, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Modal } from '@/components/ui/modal';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Dropzone } from '@/components/ui/file-dropzone';
import { apiGet, apiPost, apiUpload } from '@/lib/api';
import {
  FileText, RefreshCw, Plus, Search, Filter, ChevronDown, ChevronUp,
  MoreHorizontal, Settings, Play, Pause, RotateCcw, Trash2, Edit, Eye,
  Download, Upload, Cloud, Server, Zap, Shield, Link, Unlink, Wrench,
  Monitor, Activity, Loader2, CheckCircle, AlertCircle, XCircle, Clock,
  FileCheck, FileX, FileQuestion, Search as SearchIcon, Zap as ZapIcon,
  Brain, Cpu, Layers, Box, Check, X, AlertTriangle, Info, BarChart,
  ChevronRight, ChevronLeft, Expand, Minimize, Copy, Clipboard, Database
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';

interface IDPDocument {
  id: string;
  source_document_id: string;
  document_type: 'invoice' | 'purchase_order' | 'quote' | 'contract' | 'delivery_note' | 'receipt' | 'certificate' | 'custom';
  status: 'pending' | 'processing' | 'completed' | 'failed' | 'validated' | 'rejected';
  extraction_method: 'ocr' | 'layoutlm' | 'form_recognizer' | 'textract' | 'document_ai' | 'custom';
  confidence_score?: number;
  validation_status: 'pending' | 'validated' | 'rejected' | 'requires_review';
  extracted_data: Record<string, any>;
  validation_results?: Record<string, any>;
  error_message?: string;
  processing_time_ms?: number;
  created_at: string;
  updated_at: string;
}

interface IDPModel {
  id: string;
  name: string;
  type: 'classification' | 'extraction' | 'validation' | 'custom';
  framework: 'pytorch' | 'tensorflow' | 'onnx' | 'custom';
  status: 'training' | 'ready' | 'failed' | 'deploying' | 'deployed' | 'archived';
  version: string;
  accuracy?: number;
  training_config: Record<string, any>;
  dataset_config: Record<string, any>;
  created_at: string;
  updated_at: string;
}

interface IDPDataset {
  id: string;
  name: string;
  type: 'training' | 'validation' | 'test' | 'production';
  status: 'uploading' | 'processing' | 'ready' | 'failed';
  document_count: number;
  total_size_bytes: number;
  schema: Record<string, any>;
  created_at: string;
  updated_at: string;
}

const docTypeLabels: Record<string, string> = {
  invoice: 'Invoice',
  purchase_order: 'Purchase Order',
  quote: 'Quote',
  contract: 'Contract',
  delivery_note: 'Delivery Note',
  receipt: 'Receipt',
  certificate: 'Certificate',
  custom: 'Custom',
};

const statusColors = {
  pending: 'bg-amber-100 text-amber-700',
  processing: 'bg-blue-100 text-blue-700',
  completed: 'bg-emerald-100 text-emerald-700',
  failed: 'bg-red-100 text-red-700',
  validated: 'bg-emerald-100 text-emerald-700',
  rejected: 'bg-red-100 text-red-700',
};

const validationColors = {
  pending: 'bg-amber-100 text-amber-700',
  validated: 'bg-emerald-100 text-emerald-700',
  rejected: 'bg-red-100 text-red-700',
  requires_review: 'bg-orange-100 text-orange-700',
};

const modelStatusColors = {
  training: 'bg-blue-100 text-blue-700',
  ready: 'bg-emerald-100 text-emerald-700',
  failed: 'bg-red-100 text-red-700',
  deploying: 'bg-amber-100 text-amber-700',
  deployed: 'bg-emerald-100 text-emerald-700',
  archived: 'bg-slate-100 text-slate-700',
};

const docTypeIcons: Record<string, React.ComponentType<{ className?: string }>> = {
  invoice: FileText,
  purchase_order: FileCheck,
  quote: FileQuestion,
  contract: Shield,
  delivery_note: Box,
  receipt: FileCheck,
  certificate: Award,
  custom: FileText,
};

import { Award } from 'lucide-react';

export default function IDPPage() {
  const [activeTab, setActiveTab] = useState<'documents' | 'models' | 'datasets' | 'process'>('documents');
  const [loading, setLoading] = useState(false);
  const [documents, setDocuments] = useState<IDPDocument[]>([]);
  const [models, setModels] = useState<IDPModel[]>([]);
  const [datasets, setDatasets] = useState<IDPDataset[]>([]);
  const [selectedDocument, setSelectedDocument] = useState<IDPDocument | null>(null);
  const [selectedModel, setSelectedModel] = useState<IDPModel | null>(null);
  const [selectedDataset, setSelectedDataset] = useState<IDPDataset | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [filters, setFilters] = useState({ document_type: '', status: '' });
  const [showProcessModal, setShowProcessModal] = useState(false);
  const [processingFile, setProcessingFile] = useState<File | null>(null);
  const [processingResult, setProcessingResult] = useState<any>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [documentsRes, modelsRes, datasetsRes] = await Promise.allSettled([
        apiGet('/private/idp/documents?organization_id=current&limit=100'),
        apiGet('/private/idp/models?organization_id=current&limit=100'),
        apiGet('/private/idp/datasets?organization_id=current&limit=100'),
      ]);

      if (documentsRes.status === 'fulfilled') setDocuments(documentsRes.value.items || []);
      if (modelsRes.status === 'fulfilled') setModels(modelsRes.value.items || []);
      if (datasetsRes.status === 'fulfilled') setDatasets(datasetsRes.value.items || []);
    } catch (error) {
      console.error('Failed to load IDP data:', error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleProcessDocument = async (file: File) => {
    setProcessingFile(file);
    setProcessingResult(null);
    try {
      // First upload the file to get a document ID
      const formData = new FormData();
      formData.append('file', file);
      const uploadData = await apiUpload<{ id: string }>(
        '/private/documents/upload',
        formData,
      );

      // Then process it
      const processRes = await apiPost<{ id: string }>('/private/idp/documents/process', {
        organization_id: 'current',
        source_document_id: uploadData.id,
        document_type: 'invoice', // Would be detected or selected
        extraction_method: 'layoutlm',
      });

      setProcessingResult({ ...uploadData, process_id: processRes.id });
      loadData();
    } catch (error) {
      console.error('Failed to process document:', error);
      setProcessingResult({ error: 'Failed to process document' });
    }
  };

  const handleBatchProcess = async (files: File[]) => {
    try {
      const uploads = await Promise.all(files.map(async file => {
        const formData = new FormData();
        formData.append('file', file);
        return apiUpload<{ id: string }>('/private/documents/upload', formData);
      }));
      const result = await apiPost('/private/idp/documents/batch', {
        organization_id: 'current',
        items: uploads.map(upload => ({
          source_document_id: upload.id,
          document_type: 'invoice',
          extraction_method: 'layoutlm',
        })),
      });
      setProcessingResult({ uploaded: uploads.length, result });
      loadData();
    } catch (error) {
      console.error('Failed to batch process:', error);
      setProcessingResult({ error: 'Failed to process batch' });
    }
  };

  const filteredDocuments = documents.filter(d =>
    d.source_document_id.toLowerCase().includes(searchQuery.toLowerCase()) ||
    docTypeLabels[d.document_type].toLowerCase().includes(searchQuery.toLowerCase())
  ).filter(d => {
    if (filters.document_type && d.document_type !== filters.document_type) return false;
    if (filters.status && d.status !== filters.status) return false;
    return true;
  });

  const documentTypes = [...new Set(documents.map(d => d.document_type))];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Intelligent Document Processing</h1>
          <p className="text-slate-500">AI-powered document extraction, classification & validation</p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={() => loadData()} disabled={loading}>
            <RefreshCw className={cn('h-4 w-4 mr-2', loading && 'animate-spin')} /> Refresh
          </Button>
          {activeTab === 'process' && (
            <Button onClick={() => setShowProcessModal(true)}>
              <Upload className="h-4 w-4 mr-2" /> Process Document
            </Button>
          )}
        </div>
      </div>

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <TabsList className="grid grid-cols-2 md:grid-cols-4">
          <TabsTrigger value="documents"><FileText className="h-4 w-4 mr-2" />Documents</TabsTrigger>
          <TabsTrigger value="models"><Brain className="h-4 w-4 mr-2" />Models</TabsTrigger>
          <TabsTrigger value="datasets"><Layers className="h-4 w-4 mr-2" />Datasets</TabsTrigger>
          <TabsTrigger value="process"><ZapIcon className="h-4 w-4 mr-2" />Process</TabsTrigger>
        </TabsList>

        {/* Documents Tab */}
        <TabsContent value="documents" className="space-y-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle>Processed Documents ({filteredDocuments.length})</CardTitle>
              <div className="flex items-center gap-2">
                <Select value={filters.document_type} onValueChange={v => setFilters({...filters, document_type: v})}>
                  <SelectTrigger className="w-44"><SelectValue placeholder="All Types" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="">All Types</SelectItem>
                    {documentTypes.map(t => <SelectItem key={t} value={t}>{docTypeLabels[t]}</SelectItem>)}
                  </SelectContent>
                </Select>
                <Select value={filters.status} onValueChange={v => setFilters({...filters, status: v})}>
                  <SelectTrigger className="w-44"><SelectValue placeholder="All Status" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="">All Status</SelectItem>
                    <SelectItem value="pending">Pending</SelectItem>
                    <SelectItem value="processing">Processing</SelectItem>
                    <SelectItem value="completed">Completed</SelectItem>
                    <SelectItem value="failed">Failed</SelectItem>
                    <SelectItem value="validated">Validated</SelectItem>
                    <SelectItem value="rejected">Rejected</SelectItem>
                  </SelectContent>
                </Select>
                <Input placeholder="Search documents..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)} className="w-64" />
              </div>
            </CardHeader>
            <CardContent>
              <ScrollArea className="h-[600px]">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Document</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Validation</TableHead>
                      <TableHead>Method</TableHead>
                      <TableHead>Confidence</TableHead>
                      <TableHead>Processing Time</TableHead>
                      <TableHead>Created</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredDocuments.map(doc => {
                      const DocIcon = docTypeIcons[doc.document_type] || FileText;
                      return (
                        <TableRow key={doc.id} onClick={() => setSelectedDocument(doc)} className="cursor-pointer hover:bg-slate-50">
                          <TableCell className="font-medium">
                            <div className="flex items-center gap-3">
                              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-violet-100">
                                <DocIcon className="h-4 w-4 text-violet-600" />
                              </div>
                              <div>
                                <p>{doc.source_document_id}</p>
                                <p className="text-xs text-slate-500">{doc.id.slice(0, 8)}...</p>
                              </div>
                            </div>
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline">{docTypeLabels[doc.document_type]}</Badge>
                          </TableCell>
                          <TableCell>
                            <Badge className={cn(statusColors[doc.status])}>
                              {doc.status === 'processing' && <Loader2 className="h-3 w-3 mr-1 animate-spin" />}
                              {doc.status === 'completed' && <CheckCircle className="h-3 w-3 mr-1" />}
                              {doc.status === 'failed' && <XCircle className="h-3 w-3 mr-1" />}
                              {doc.status}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            <Badge className={cn(validationColors[doc.validation_status])}>{doc.validation_status}</Badge>
                          </TableCell>
                          <TableCell><Badge variant="outline">{doc.extraction_method}</Badge></TableCell>
                          <TableCell>
                            {doc.confidence_score !== undefined && (
                              <div className="flex items-center gap-2">
                                <div className="w-24 h-2 bg-slate-200 rounded-full overflow-hidden">
                                  <div className="h-full bg-gradient-to-r from-red-500 via-amber-500 to-emerald-500" style={{ width: `${doc.confidence_score}%` }} />
                                </div>
                                <span className="text-sm font-mono">{doc.confidence_score.toFixed(1)}%</span>
                              </div>
                            )}
                          </TableCell>
                          <TableCell>{doc.processing_time_ms ? `${doc.processing_time_ms}ms` : '-'}</TableCell>
                          <TableCell>{format(new Date(doc.created_at), 'MMM dd, HH:mm')}</TableCell>
                          <TableCell>
                            <div className="flex items-center gap-1">
                              <Button variant="ghost" size="icon" onClick={e => { e.stopPropagation(); setSelectedDocument(doc); }}><Eye className="h-4 w-4" /></Button>
                              {doc.status === 'completed' && doc.validation_status === 'pending' && (
                                <Button variant="ghost" size="icon" onClick={e => { e.stopPropagation(); validateDocument(doc.id); }}><FileCheck className="h-4 w-4 text-emerald-600" /></Button>
                              )}
                              {doc.status === 'failed' && (
                                <Button variant="ghost" size="icon" onClick={e => { e.stopPropagation(); retryDocument(doc.id); }}><RotateCcw className="h-4 w-4" /></Button>
                              )}
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </ScrollArea>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Models Tab */}
        <TabsContent value="models" className="space-y-4">
          <Card>
            <CardHeader><CardTitle>Custom Models ({models.length})</CardTitle></CardHeader>
            <CardContent>
              <ScrollArea className="h-[600px]">
                <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                  {models.map(model => (
                    <ModelCard key={model.id} model={model} onClick={() => setSelectedModel(model)} />
                  ))}
                </div>
              </ScrollArea>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Datasets Tab */}
        <TabsContent value="datasets" className="space-y-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle>Datasets ({datasets.length})</CardTitle>
              <Button onClick={() => createDataset()}>
                <Plus className="h-4 w-4 mr-2" /> Create Dataset
              </Button>
            </CardHeader>
            <CardContent>
              <ScrollArea className="h-[600px]">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Dataset</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Documents</TableHead>
                      <TableHead>Size</TableHead>
                      <TableHead>Created</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {datasets.map(dataset => (
                      <TableRow key={dataset.id} onClick={() => setSelectedDataset(dataset)} className="cursor-pointer hover:bg-slate-50">
                        <TableCell className="font-medium">{dataset.name}</TableCell>
                        <TableCell><Badge variant="outline">{dataset.type}</Badge></TableCell>
                        <TableCell>
                          <Badge className={cn(
                            dataset.status === 'ready' ? 'bg-emerald-100 text-emerald-700' :
                            dataset.status === 'processing' ? 'bg-blue-100 text-blue-700' :
                            dataset.status === 'failed' ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-700'
                          )}>{dataset.status}</Badge>
                        </TableCell>
                        <TableCell>{dataset.document_count}</TableCell>
                        <TableCell>{formatBytes(dataset.total_size_bytes)}</TableCell>
                        <TableCell>{format(new Date(dataset.created_at), 'MMM dd, yyyy')}</TableCell>
                        <TableCell>
                          <Button variant="ghost" size="icon" onClick={e => { e.stopPropagation(); setSelectedDataset(dataset); }}><Eye className="h-4 w-4" /></Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </ScrollArea>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Process Tab */}
        <TabsContent value="process" className="space-y-4">
          <div className="grid gap-6 md:grid-cols-2">
            <Card>
              <CardHeader><CardTitle>Upload & Process Document</CardTitle></CardHeader>
              <CardContent className="space-y-4">
                <Dropzone
                  onFilesSelected={files => files[0] && handleProcessDocument(files[0])}
                  accept=".pdf,.png,.jpg,.jpeg,.tiff,.tif"
                  maxFiles={1}
                  maxSize={50 * 1024 * 1024}
                >
                  {({ isDragActive, getRootProps, getInputProps }) => (
                    <div
                      {...getRootProps()}
                      className={cn(
                        'border-2 border-dashed rounded-xl p-8 text-center transition-colors',
                        isDragActive ? 'border-violet-500 bg-violet-50' : 'border-slate-300 hover:border-violet-400'
                      )}
                    >
                      <input {...getInputProps()} />
                      <Upload className="h-12 w-12 mx-auto text-slate-400 mb-4" />
                      <p className="text-lg font-medium text-slate-900">
                        {isDragActive ? 'Drop the document here' : 'Drag & drop a document, or click to select'}
                      </p>
                      <p className="text-sm text-slate-500 mt-1">
                        Supports PDF, PNG, JPG, TIFF (max 50MB)
                      </p>
                    </div>
                  )}
                </Dropzone>

                {processingFile && !processingResult && (
                  <div className="p-4 bg-slate-50 rounded-lg">
                    <p className="font-medium">Processing: {processingFile.name}</p>
                    <div className="flex items-center gap-2 mt-2">
                      <Loader2 className="h-5 w-5 animate-spin text-violet-600" />
                      <span className="text-slate-600">Processing with AI...</span>
                    </div>
                  </div>
                )}

                {processingResult && (
                  <ProcessingResultDisplay result={processingResult} onNewProcess={() => { setProcessingFile(null); setProcessingResult(null); }} />
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader><CardTitle>Batch Processing</CardTitle></CardHeader>
              <CardContent className="space-y-4">
                <Dropzone
                  onFilesSelected={files => files.length > 0 && handleBatchProcess(files)}
                  accept=".pdf,.png,.jpg,.jpeg,.tiff,.tif"
                  maxFiles={10}
                  maxSize={50 * 1024 * 1024}
                >
                  {({ isDragActive, getRootProps, getInputProps }) => (
                    <div
                      {...getRootProps()}
                      className={cn(
                        'border-2 border-dashed rounded-xl p-8 text-center transition-colors',
                        isDragActive ? 'border-violet-500 bg-violet-50' : 'border-slate-300 hover:border-violet-400'
                      )}
                    >
                      <input {...getInputProps()} />
                      <Upload className="h-12 w-12 mx-auto text-slate-400 mb-4" />
                      <p className="text-lg font-medium text-slate-900">
                        {isDragActive ? 'Drop documents here' : 'Drag & drop multiple documents'}
                      </p>
                      <p className="text-sm text-slate-500 mt-1">
                        Up to 10 files, max 50MB each
                      </p>
                    </div>
                  )}
                </Dropzone>
              </CardContent>
            </Card>
          </div>

          {/* Processing Stats */}
          <Card>
            <CardHeader><CardTitle>Processing Statistics</CardTitle></CardHeader>
            <CardContent>
              <div className="grid gap-4 md:grid-cols-4">
                <StatCard label="Total Processed" value={documents.length} icon={<FileText className="h-5 w-5" />} />
                <StatCard label="Completed" value={documents.filter(d => d.status === 'completed').length} icon={<CheckCircle className="h-5 w-5" />} />
                <StatCard label="Failed" value={documents.filter(d => d.status === 'failed').length} icon={<XCircle className="h-5 w-5" />} />
                <StatCard label="Avg Confidence" value={
                  documents.filter(d => d.confidence_score).length > 0
                    ? (documents.filter(d => d.confidence_score).reduce((sum, d) => sum + (d.confidence_score || 0), 0) / documents.filter(d => d.confidence_score).length).toFixed(1) + '%'
                    : 'N/A'
                } icon={<Brain className="h-5 w-5" />} />
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Detail Modals */}
      {selectedDocument && (
        <DocumentDetailModal document={selectedDocument} onClose={() => setSelectedDocument(null)} onValidate={validateDocument} onRetry={retryDocument} />
      )}
      {selectedModel && (
        <ModelDetailModal model={selectedModel} onClose={() => setSelectedModel(null)} />
      )}
      {selectedDataset && (
        <DatasetDetailModal dataset={selectedDataset} onClose={() => setSelectedDataset(null)} />
      )}

      {/* Process Modal */}
      {showProcessModal && (
        <ProcessModal onClose={() => setShowProcessModal(false)} onProcess={handleProcessDocument} />
      )}
    </div>
  );
}

// Helper Components
function ModelCard({ model, onClick }: { model: IDPModel; onClick: () => void }) {
  return (
    <Card className="hover:shadow-lg transition-shadow cursor-pointer h-full" onClick={onClick}>
      <CardContent className="p-4">
        <div className="flex items-start justify-between mb-3">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-violet-100">
              <Cpu className="h-6 w-6 text-violet-600" />
            </div>
            <div>
              <h4 className="font-medium text-slate-900">{model.name}</h4>
              <p className="text-xs text-slate-500">v{model.version}</p>
            </div>
          </div>
          <Badge variant={model.status === 'ready' || model.status === 'deployed' ? 'default' : 'secondary'} className="text-xs">
            {model.status}
          </Badge>
        </div>

        <p className="text-sm text-slate-600 mb-3 line-clamp-2">Type: {model.type} • Framework: {model.framework}</p>

        <div className="flex items-center gap-2 mb-3">
          <Badge variant="outline">{model.type}</Badge>
          <Badge variant="outline">{model.framework}</Badge>
        </div>

        {model.accuracy !== undefined && (
          <div className="mb-3">
            <div className="flex items-center justify-between text-sm mb-1">
              <span>Accuracy</span>
              <span className="font-mono font-bold text-violet-600">{(model.accuracy * 100).toFixed(1)}%</span>
            </div>
            <div className="h-2 bg-slate-200 rounded-full overflow-hidden">
              <div className="h-full bg-violet-600" style={{ width: `${model.accuracy * 100}%` }} />
            </div>
          </div>
        )}

        <div className="flex items-center justify-between pt-3 border-t">
          <span className="text-xs text-slate-500">Created: {format(new Date(model.created_at), 'MMM dd, yyyy')}</span>
        </div>
      </CardContent>
    </Card>
  );
}

function ProcessingResultDisplay({ result, onNewProcess }: { result: any; onNewProcess: () => void }) {
  if (result.error) {
    return (
      <div className="p-4 bg-red-50 border border-red-200 rounded-lg">
        <div className="flex items-center gap-2 text-red-700 mb-2">
          <AlertCircle className="h-5 w-5" />
          <span className="font-medium">Processing Failed</span>
        </div>
        <p className="text-red-600">{result.error}</p>
        <Button variant="outline" className="mt-2 w-full" onClick={onNewProcess}>Try Again</Button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-lg">
        <div className="flex items-center gap-2 text-emerald-700 mb-2">
          <CheckCircle className="h-5 w-5" />
          <span className="font-medium">Processing Complete</span>
        </div>
        <p className="text-emerald-600">Document ID: {result.id}</p>
        <p className="text-emerald-600">Process ID: {result.process_id}</p>
      </div>

      {result.extracted_data && (
        <Card>
          <CardHeader><CardTitle>Extracted Data</CardTitle></CardHeader>
          <CardContent>
            <pre className="text-xs bg-slate-100 p-4 rounded overflow-auto max-h-64">{JSON.stringify(result.extracted_data, null, 2)}</pre>
          </CardContent>
        </Card>
      )}

      <Button variant="outline" className="w-full" onClick={onNewProcess}>Process Another Document</Button>
    </div>
  );
}

function DocumentDetailModal({ document, onClose, onValidate, onRetry }: { document: IDPDocument; onClose: () => void; onValidate: (id: string) => void; onRetry: (id: string) => void }) {
  const DocIcon = docTypeIcons[document.document_type] || FileText;
  return (
    <Modal isOpen={true} onClose={onClose} size="xl">
      <div className="space-y-6">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-violet-100">
              <DocIcon className="h-6 w-6 text-violet-600" />
            </div>
            <div>
              <h2 className="text-2xl font-bold">{document.source_document_id}</h2>
              <p className="text-slate-500">{docTypeLabels[document.document_type]}</p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 rounded hover:bg-slate-100"><X className="h-5 w-5" /></button>
        </div>

        <Tabs defaultValue="extracted" className="space-y-4">
          <TabsList>
            <TabsTrigger value="extracted">Extracted Data</TabsTrigger>
            <TabsTrigger value="validation">Validation</TabsTrigger>
            <TabsTrigger value="metadata">Metadata</TabsTrigger>
          </TabsList>

          <TabsContent value="extracted" className="space-y-6">
            <div className="grid gap-4 md:grid-cols-4">
              <StatCard label="Status" value={<Badge className={cn(statusColors[document.status])}>{document.status}</Badge>} icon={<Activity className="h-5 w-5" />} />
              <StatCard label="Validation" value={<Badge className={cn(validationColors[document.validation_status])}>{document.validation_status}</Badge>} icon={<Shield className="h-5 w-5" />} />
              <StatCard label="Confidence" value={document.confidence_score !== undefined ? `${document.confidence_score.toFixed(1)}%` : 'N/A'} icon={<Brain className="h-5 w-5" />} />
              <StatCard label="Processing Time" value={document.processing_time_ms ? `${document.processing_time_ms}ms` : 'N/A'} icon={<Clock className="h-5 w-5" />} />
            </div>

            <Card>
              <CardHeader className="flex items-center justify-between">
                <CardTitle>Extracted Data</CardTitle>
                <Button variant="outline" size="sm" onClick={() => navigator.clipboard.writeText(JSON.stringify(document.extracted_data, null, 2))}>
                  <Copy className="h-4 w-4 mr-1" /> Copy JSON
                </Button>
              </CardHeader>
              <CardContent>
                <pre className="text-xs bg-slate-100 p-4 rounded overflow-auto max-h-96">{JSON.stringify(document.extracted_data, null, 2)}</pre>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="validation" className="space-y-6">
            <Card>
              <CardHeader className="flex items-center justify-between">
                <CardTitle>Validation</CardTitle>
                {document.validation_status === 'pending' && (
                  <Button onClick={() => onValidate(document.id)}>
                    <Check className="h-4 w-4 mr-2" /> Validate
                  </Button>
                )}
              </CardHeader>
              <CardContent>
                {document.validation_results ? (
                  <pre className="text-xs bg-slate-100 p-4 rounded overflow-auto max-h-96">{JSON.stringify(document.validation_results, null, 2)}</pre>
                ) : (
                  <p className="text-slate-500 text-center py-8">No validation results yet</p>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="metadata" className="space-y-6">
            <div className="grid gap-4 md:grid-cols-2">
              <Card>
                <CardHeader><CardTitle>Processing Info</CardTitle></CardHeader>
                <CardContent className="space-y-2">
                  <p><strong>Method:</strong> {document.extraction_method}</p>
                  <p><strong>Status:</strong> <Badge className={cn(statusColors[document.status])}>{document.status}</Badge></p>
                  <p><strong>Validation:</strong> <Badge className={cn(validationColors[document.validation_status])}>{document.validation_status}</Badge></p>
                  <p><strong>Confidence:</strong> {document.confidence_score !== undefined ? `${document.confidence_score.toFixed(1)}%` : 'N/A'}</p>
                  <p><strong>Processing Time:</strong> {document.processing_time_ms ? `${document.processing_time_ms}ms` : 'N/A'}</p>
                  <p><strong>Created:</strong> {format(new Date(document.created_at), 'MMM dd, yyyy HH:mm')}</p>
                  <p><strong>Updated:</strong> {format(new Date(document.updated_at), 'MMM dd, yyyy HH:mm')}</p>
                </CardContent>
              </Card>
              {document.error_message && (
                <Card className="border-red-200">
                  <CardHeader><CardTitle className="text-red-700">Error</CardTitle></CardHeader>
                  <CardContent><p className="text-red-600">{document.error_message}</p></CardContent>
                </Card>
              )}
            </div>
          </TabsContent>
        </Tabs>
      </div>
    </Modal>
  );
}

function ModelDetailModal({ model, onClose }: { model: IDPModel; onClose: () => void }) {
  return (
    <Modal isOpen={true} onClose={onClose} size="xl">
      <div className="space-y-6">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-violet-100">
              <Cpu className="h-6 w-6 text-violet-600" />
            </div>
            <div>
              <h2 className="text-2xl font-bold">{model.name}</h2>
              <p className="text-slate-500">v{model.version} • {model.type} • {model.framework}</p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 rounded hover:bg-slate-100"><X className="h-5 w-5" /></button>
        </div>

        <Tabs defaultValue="overview" className="space-y-4">
          <TabsList>
            <TabsTrigger value="overview">Overview</TabsTrigger>
            <TabsTrigger value="training">Training Config</TabsTrigger>
            <TabsTrigger value="dataset">Dataset Config</TabsTrigger>
          </TabsList>

          <TabsContent value="overview" className="space-y-6">
            <div className="grid gap-4 md:grid-cols-4">
              <StatCard label="Status" value={<Badge className={cn(modelStatusColors[model.status])}>{model.status}</Badge>} icon={<Activity className="h-5 w-5" />} />
              <StatCard label="Type" value={model.type} icon={<Cpu className="h-5 w-5" />} />
              <StatCard label="Framework" value={model.framework} icon={<Layers className="h-5 w-5" />} />
              <StatCard label="Accuracy" value={model.accuracy !== undefined ? `${(model.accuracy * 100).toFixed(1)}%` : 'N/A'} icon={<Target className="h-5 w-5" />} />
            </div>

            <Card>
              <CardHeader><CardTitle>Training Configuration</CardTitle></CardHeader>
              <CardContent>
                <pre className="text-xs bg-slate-100 p-4 rounded overflow-auto max-h-64">{JSON.stringify(model.training_config, null, 2)}</pre>
              </CardContent>
            </Card>

            <Card>
              <CardHeader><CardTitle>Dataset Configuration</CardTitle></CardHeader>
              <CardContent>
                <pre className="text-xs bg-slate-100 p-4 rounded overflow-auto max-h-64">{JSON.stringify(model.dataset_config, null, 2)}</pre>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="training">
            <Card>
              <CardHeader><CardTitle>Full Training Config</CardTitle></CardHeader>
              <CardContent>
                <pre className="text-xs bg-slate-100 p-4 rounded overflow-auto max-h-96">{JSON.stringify(model.training_config, null, 2)}</pre>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="dataset">
            <Card>
              <CardHeader><CardTitle>Full Dataset Config</CardTitle></CardHeader>
              <CardContent>
                <pre className="text-xs bg-slate-100 p-4 rounded overflow-auto max-h-96">{JSON.stringify(model.dataset_config, null, 2)}</pre>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </Modal>
  );
}

function DatasetDetailModal({ dataset, onClose }: { dataset: IDPDataset; onClose: () => void }) {
  return (
    <Modal isOpen={true} onClose={onClose} size="xl">
      <div className="space-y-6">
        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-2xl font-bold">{dataset.name}</h2>
            <p className="text-slate-500">{dataset.type} • {dataset.document_count} documents</p>
          </div>
          <button onClick={onClose} className="p-2 rounded hover:bg-slate-100"><X className="h-5 w-5" /></button>
        </div>

        <div className="grid gap-4 md:grid-cols-4">
          <StatCard label="Status" value={<Badge className={cn(
            dataset.status === 'ready' ? 'bg-emerald-100 text-emerald-700' :
            dataset.status === 'processing' ? 'bg-blue-100 text-blue-700' :
            dataset.status === 'failed' ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-700'
          )}>{dataset.status}</Badge>} icon={<Activity className="h-5 w-5" />} />
          <StatCard label="Type" value={dataset.type} icon={<Layers className="h-5 w-5" />} />
          <StatCard label="Documents" value={dataset.document_count} icon={<FileText className="h-5 w-5" />} />
          <StatCard label="Total Size" value={formatBytes(dataset.total_size_bytes)} icon={<Database className="h-5 w-5" />} />
        </div>

        <Card>
          <CardHeader><CardTitle>Schema</CardTitle></CardHeader>
          <CardContent>
            <pre className="text-xs bg-slate-100 p-4 rounded overflow-auto max-h-96">{JSON.stringify(dataset.schema, null, 2)}</pre>
          </CardContent>
        </Card>
      </div>
    </Modal>
  );
}

function ProcessModal({ onClose, onProcess }: { onClose: () => void; onProcess: (file: File) => void }) {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);

  return (
    <Modal isOpen={true} onClose={onClose} size="lg">
      <div className="space-y-4">
        <h2 className="text-xl font-bold">Process Document</h2>

        <Dropzone
          onFilesSelected={files => files[0] && setSelectedFile(files[0])}
          accept=".pdf,.png,.jpg,.jpeg,.tiff,.tif"
          maxFiles={1}
          maxSize={50 * 1024 * 1024}
        >
          {({ isDragActive, getRootProps, getInputProps }) => (
            <div
              {...getRootProps()}
              className={cn(
                'border-2 border-dashed rounded-xl p-8 text-center transition-colors',
                isDragActive ? 'border-violet-500 bg-violet-50' : 'border-slate-300 hover:border-violet-400'
              )}
            >
              <input {...getInputProps()} />
              <Upload className="h-12 w-12 mx-auto text-slate-400 mb-4" />
              <p className="text-lg font-medium text-slate-900">
                {isDragActive ? 'Drop the document here' : 'Drag & drop a document, or click to select'}
              </p>
              <p className="text-sm text-slate-500 mt-1">
                Supports PDF, PNG, JPG, TIFF (max 50MB)
              </p>
            </div>
          )}
        </Dropzone>

        {selectedFile && (
          <div className="p-4 bg-slate-50 rounded-lg">
            <p className="font-medium">{selectedFile.name}</p>
            <p className="text-sm text-slate-500">{formatBytes(selectedFile.size)}</p>
          </div>
        )}

        <div className="flex justify-end gap-2 pt-4 border-t">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={() => { if (selectedFile) onProcess(selectedFile); onClose(); }} disabled={!selectedFile}>
            Process Document
          </Button>
        </div>
      </div>
    </Modal>
  );
}

function StatCard({ label, value, icon }: { label: string; value: string | number | React.ReactNode; icon: React.ReactNode }) {
  return (
    <Card>
      <CardContent className="p-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm text-slate-500">{label}</p>
            <p className="text-2xl font-bold text-slate-900">{typeof value === 'string' || typeof value === 'number' ? value : ''}</p>
            {typeof value === 'object' && value}
          </div>
          <div className="p-2 bg-violet-100 rounded-lg">{icon}</div>
        </div>
      </CardContent>
    </Card>
  );
}

async function validateDocument(id: string) {
  try {
    await apiPost(`/private/idp/documents/${id}/validate`, {
      document_id: id,
      validated_by: 'current_user',
      validation_results: { approved: true },
    });
    // Reload would happen via parent
  } catch (error) {
    console.error('Failed to validate:', error);
  }
}

async function retryDocument(id: string) {
  try {
    // Would need to re-process
    console.log('Retry document:', id);
  } catch (error) {
    console.error('Failed to retry:', error);
  }
}

async function createDataset() {
  // Would open a modal to create dataset
  console.log('Create dataset');
}

function formatBytes(bytes: number) {
  if (bytes === 0) return '0 Bytes';
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

import { Target } from 'lucide-react';
import { Textarea } from '@/components/ui/textarea';
