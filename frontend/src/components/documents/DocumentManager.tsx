'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useApiQuery, useApiMutation, useInfiniteApiQuery, queryKeys } from '@/lib/hooks/useQuery';
import { apiGet, apiPost, apiPut, apiDelete, apiUpload } from '@/lib/api';
import {
  Document,
  DocumentType,
  DocumentStatus,
  DocumentVersion,
  DocumentTemplate,
  DocumentQuery,
  DocumentSearchResult,
  SearchFacets,
  OCRResult,
  ExtractedData,
  DOCUMENT_TYPE_CONFIG,
  getDocumentTypeConfig,
  getDocumentStatusColor,
  getConfidentialityColor,
} from '@/lib/documents/management';
import { Card, CardHeader, CardTitle, CardContent, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, DropdownMenuSeparator, DropdownMenuLabel } from '@/components/ui/dropdown-menu';
import { Tooltip } from '@/components/ui/tooltip';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from '@/components/ui/dialog';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  Search,
  Filter,
  X,
  Plus,
  Download,
  Upload,
  Eye,
  Edit,
  Trash2,
  Copy,
  Share2,
  Lock,
  Unlock,
  Clock,
  FileText,
  FileSearch,
  History,
  Settings,
  Tag,
  Star,
  Flag,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ChevronDown,
  MoreHorizontal,
  CheckCircle,
  XCircle,
  AlertCircle,
  Loader2,
  RotateCw,
  Zap,
  Brain,
  LayoutList,
  LayoutGrid,
  Columns,
  Rows,
  Type,
  Image,
  Video,
  Volume2 as Audio,
  Archive,
  RefreshCw,
  FolderOpen,
  FilePlus,
  ScanText,
  Languages,
  Signature,
  Stamp,
  Highlighter,
  PenTool,
  Eraser,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Fullscreen,
  Minimize,
} from '@/components/icons/lucide-fallback';
import { Toaster, toast } from 'sonner';
import { format } from 'date-fns';

interface DocumentManagerProps {
  initialQuery?: DocumentQuery;
  onDocumentSelect?: (document: Document) => void;
  readOnly?: boolean;
}

const VIEW_MODES = ['list', 'grid', 'table'] as const;
type ViewMode = typeof VIEW_MODES[number];

export function DocumentManager({ initialQuery, onDocumentSelect, readOnly = false }: DocumentManagerProps) {
  const [query, setQuery] = useState<DocumentQuery>(initialQuery || {});
  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const [selectedDocument, setSelectedDocument] = useState<Document | null>(null);
  const [showFilters, setShowFilters] = useState(false);
  const [sortField, setSortField] = useState<'title' | 'type' | 'status' | 'updatedAt' | 'createdAt'>('updatedAt');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('desc');
  const [uploadDialogOpen, setUploadDialogOpen] = useState(false);
  const [ocrDialogOpen, setOcrDialogOpen] = useState<{ document: Document; version: DocumentVersion } | null>(null);
  const [previewDialogOpen, setPreviewDialogOpen] = useState<{ document: Document; version: DocumentVersion } | null>(null);

  const { data: searchResult, isLoading, refetch } = useApiQuery<DocumentSearchResult>(
    queryKeys.documents.list(query),
    '/private/documents/search',
    { ...query, sort: sortField, order: sortDirection },
    { enabled: true }
  );

  const { data: templates } = useApiQuery<DocumentTemplate[]>(
    queryKeys.documents.templates(),
    '/private/documents/templates',
    { active: true },
    { enabled: true }
  );

  const uploadMutation = useApiMutation(
    '/private/documents/upload',
    'post',
    {
      onSuccess: () => {
        toast.success('Document uploaded');
        refetch();
        setUploadDialogOpen(false);
      },
      onError: () => toast.error('Upload failed'),
    }
  );

  const ocrMutation = useApiMutation(
    '/private/documents/ocr',
    'post',
    {
      onSuccess: (result: OCRResult) => {
        toast.success('OCR completed');
        setOcrDialogOpen({ document: ocrDialogOpen!.document, version: { ...ocrDialogOpen!.version, ocrResult: result } });
      },
      onError: () => toast.error('OCR failed'),
    }
  );

  const deleteMutation = useApiMutation(
    '/private/documents',
    'delete',
    {
      onSuccess: () => {
        toast.success('Document deleted');
        refetch();
        setSelectedDocument(null);
      },
      onError: () => toast.error('Delete failed'),
    }
  );

  const handleFileUpload = async (files: FileList, metadata: Partial<Document>) => {
    const formData = new FormData();
    Array.from(files).forEach((file) => formData.append('files', file));
    formData.append('metadata', JSON.stringify(metadata));
    await uploadMutation.mutateAsync(formData as any);
  };

  const handleOcr = (document: Document, version: DocumentVersion) => {
    setOcrDialogOpen({ document, version });
    ocrMutation.mutate({ versionId: version.id, language: 'eng', engine: 'aws_textract' });
  };

  const handlePreview = (document: Document, version: DocumentVersion) => {
    setPreviewDialogOpen({ document, version });
  };

  const handleDelete = (document: Document) => {
    if (window.confirm(`Delete "${document.title}"? This cannot be undone.`)) {
      deleteMutation.mutate({ id: document.id });
    }
  };

  const facets = searchResult?.facets || {
    types: [], categories: [], statuses: [], tags: [], owners: [], departments: [], dateHistogram: []
  };

  return (
    <div className="h-full flex flex-col bg-white">
      <Toaster position="top-right" />

      <div className="border-b border-slate-200 bg-slate-50 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h2 className="text-xl font-bold text-slate-900">Document Management</h2>
          <Badge variant="outline" className="text-sm">
            {searchResult?.total || 0} documents
          </Badge>
        </div>
        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <Input
              placeholder="Search documents..."
              value={query.fullTextSearch || ''}
              onChange={(e) => setQuery({ ...query, fullTextSearch: e.target.value || undefined })}
              className="w-72 pl-10 text-sm"
            />
          </div>
          <Button variant="outline" size="sm" onClick={() => setShowFilters(!showFilters)} leftIcon={<Filter className="h-4 w-4" />}>
            Filters
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" leftIcon={<Plus className="h-4 w-4" />}>
                New
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuLabel>Upload Document</DropdownMenuLabel>
              <DropdownMenuItem onClick={() => setUploadDialogOpen(true)}>
                <Upload className="h-4 w-4 mr-2" /> Upload Files
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuLabel>Create from Template</DropdownMenuLabel>
              {templates?.slice(0, 10).map((t) => (
                <DropdownMenuItem key={t.id} onClick={() => { /* create from template */ }}>
                  {t.name}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
          <div className="flex border border-slate-200 rounded-lg overflow-hidden">
            {VIEW_MODES.map((mode) => (
              <Button
                key={mode}
                variant={viewMode === mode ? 'default' : 'ghost'}
                size="icon"
                className="h-8 w-8 rounded-none"
                onClick={() => setViewMode(mode)}
              >
                {mode === 'list' && <LayoutList className="h-4 w-4" />}
                {mode === 'grid' && <LayoutGrid className="h-4 w-4" />}
                {mode === 'table' && <Columns className="h-4 w-4" />}
              </Button>
            ))}
          </div>
        </div>
      </div>

      {showFilters && (
        <FilterPanel
          query={query}
          facets={facets}
          onChange={setQuery}
          onClear={() => setQuery({})}
        />
      )}

      <div className="flex-1 flex overflow-hidden">
        <div className={`flex-1 overflow-y-auto ${viewMode === 'table' ? 'overflow-x-auto' : ''}`}>
          {isLoading ? (
            <DocumentSkeleton viewMode={viewMode} />
          ) : !searchResult || searchResult.documents.length === 0 ? (
            <EmptyState onUpload={() => setUploadDialogOpen(true)} />
          ) : (
            <DocumentList
              documents={searchResult.documents}
              viewMode={viewMode}
              sortField={sortField}
              sortDirection={sortDirection}
              onSort={(f: any) => setSortField(f)}
              onSortDirection={setSortDirection}
              onSelect={setSelectedDocument}
              onPreview={handlePreview}
              onOcr={handleOcr}
              onDelete={handleDelete}
              onDownload={(doc, ver) => window.open(ver.fileUrl, '_blank')}
              readOnly={readOnly}
            />
          )}
        </div>

        {selectedDocument && (
          <DocumentDetailPanel
            document={selectedDocument}
            onClose={() => setSelectedDocument(null)}
            onPreview={handlePreview}
            onOcr={handleOcr}
            onDownload={(ver) => window.open(ver.fileUrl, '_blank')}
            readOnly={readOnly}
          />
        )}
      </div>

      <UploadDialog open={uploadDialogOpen} onClose={() => setUploadDialogOpen(false)} templates={templates || []} />
      <OcrDialog open={ocrDialogOpen} onClose={() => setOcrDialogOpen(null)} />
      <PreviewDialog open={previewDialogOpen} onClose={() => setPreviewDialogOpen(null)} />
    </div>
  );
}

function FilterPanel({
  query,
  facets,
  onChange,
  onClear,
}: {
  query: DocumentQuery;
  facets: SearchFacets;
  onChange: (q: DocumentQuery) => void;
  onClear: () => void;
}) {
  return (
    <div className="border-b border-slate-200 bg-slate-50 p-4 space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold text-slate-900">Filters</h3>
        <Button variant="ghost" size="sm" onClick={onClear}>Clear all</Button>
      </div>
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-5">
        <FilterSelect
          label="Type"
          options={facets.types.map(f => ({ value: f.value, label: `${getDocumentTypeConfig(f.value).icon} ${f.value} (${f.count})` }))}
          value={query.types?.[0]}
          onChange={(v) => onChange({ ...query, types: v ? [v as any] : undefined })}
          placeholder="All types"
        />
        <FilterSelect
          label="Category"
          options={facets.categories.map(f => ({ value: f.value, label: `${f.value} (${f.count})` }))}
          value={query.categories?.[0]}
          onChange={(v) => onChange({ ...query, categories: v ? [v] : undefined })}
          placeholder="All categories"
        />
        <FilterSelect
          label="Status"
          options={facets.statuses.map(f => ({ value: f.value, label: `${f.value} (${f.count})` }))}
          value={query.statuses?.[0]}
          onChange={(v) => onChange({ ...query, statuses: v ? [v as any] : undefined })}
          placeholder="All statuses"
        />
        <FilterSelect
          label="Tags"
          options={facets.tags.map(f => ({ value: f.value, label: `${f.value} (${f.count})` }))}
          value={query.tags?.[0]}
          onChange={(v) => onChange({ ...query, tags: v ? [v] : undefined })}
          placeholder="All tags"
        />
        <FilterSelect
          label="Owner"
          options={facets.owners.map(f => ({ value: f.value, label: `${f.value} (${f.count})` }))}
          value={query.owners?.[0]}
          onChange={(v) => onChange({ ...query, owners: v ? [v] : undefined })}
          placeholder="All owners"
        />
      </div>
    </div>
  );
}

function FilterSelect({
  label,
  options,
  value,
  onChange,
  placeholder,
}: {
  label: string;
  options: { value: string; label: string }[];
  value?: string;
  onChange: (v: string | undefined) => void;
  placeholder: string;
}) {
  return (
    <div>
      <label className="text-xs font-medium text-slate-500 mb-1 block">{label}</label>
      <Select value={value || ''} onValueChange={onChange}>
        <SelectTrigger className="h-8 text-sm"><SelectValue placeholder={placeholder} /></SelectTrigger>
        <SelectContent>
          <SelectItem value="">All</SelectItem>
          {options.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
        </SelectContent>
      </Select>
    </div>
  );
}

function DocumentList({
  documents,
  viewMode,
  sortField,
  sortDirection,
  onSort,
  onSortDirection,
  onSelect,
  onPreview,
  onOcr,
  onDelete,
  onDownload,
  readOnly,
}: {
  documents: Document[];
  viewMode: ViewMode;
  sortField: string;
  sortDirection: 'asc' | 'desc';
  onSort: (field: string) => void;
  onSortDirection: (dir: 'asc' | 'desc') => void;
  onSelect: (doc: Document) => void;
  onPreview: (doc: Document, ver: DocumentVersion) => void;
  onOcr: (doc: Document, ver: DocumentVersion) => void;
  onDelete: (doc: Document) => void;
  onDownload: (doc: Document, ver: DocumentVersion) => void;
  readOnly: boolean;
}) {
  const currentVersion = (doc: Document) => doc.versions.find(v => v.id === doc.currentVersionId) || doc.versions[0];

  const SortableHeader = ({ label, field }: { label: string; field: string }) => (
    <th className="px-3 py-2 text-left text-xs font-semibold uppercase tracking-wider text-slate-500 cursor-pointer hover:text-slate-900 select-none"
      onClick={() => {
        if (sortField === field) onSortDirection(sortDirection === 'asc' ? 'desc' : 'asc');
        else { onSort(field); onSortDirection('asc'); }
      }}
    >
      <div className="flex items-center gap-1">
        {label}
        {sortField === field && (sortDirection === 'asc' ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />)}
      </div>
    </th>
  );

  if (viewMode === 'table') {
    return (
      <table className="w-full">
        <thead>
          <tr className="border-b border-slate-200 bg-slate-50">
            <SortableHeader label="Document" field="title" />
            <SortableHeader label="Type" field="type" />
            <SortableHeader label="Category" field="category" />
            <SortableHeader label="Status" field="status" />
            <SortableHeader label="Version" field="version" />
            <SortableHeader label="Owner" field="ownerName" />
            <SortableHeader label="Updated" field="updatedAt" />
            <th className="px-3 py-2 text-right">Actions</th>
          </tr>
        </thead>
        <tbody>
          {documents.map((doc) => {
            const ver = currentVersion(doc);
            const typeConfig = getDocumentTypeConfig(doc.type);
            return (
              <tr key={doc.id} className="border-b border-slate-100 hover:bg-slate-50 cursor-pointer" onClick={() => onSelect(doc)}>
                <td className="px-3 py-3">
                  <div className="flex items-center gap-3">
                    <span className="text-2xl">{typeConfig.icon}</span>
                    <div>
                      <p className="font-medium text-slate-900 truncate max-w-xs">{doc.title}</p>
                      <p className="text-xs text-slate-500">{doc.description || 'No description'}</p>
                    </div>
                  </div>
                </td>
                <td className="px-3 py-3 text-sm">
                  <Badge variant="outline" className={typeConfig.color + ' text-white bg-' + typeConfig.color.replace('bg-', '')}>
                    {typeConfig.icon} {doc.type}
                  </Badge>
                </td>
                <td className="px-3 py-3 text-sm text-slate-600">{doc.category}</td>
                <td className="px-3 py-3">
                  <Badge className={getDocumentStatusColor(doc.status) + ' text-xs'}>{doc.status}</Badge>
                </td>
                <td className="px-3 py-3 text-sm text-slate-600 font-mono">{doc.version}</td>
                <td className="px-3 py-3 text-sm text-slate-600">{doc.ownerName}</td>
                <td className="px-3 py-3 text-sm text-slate-500">{format(new Date(doc.updatedAt), 'MMM d, yyyy')}</td>
                <td className="px-3 py-3 text-right">
                  <div className="flex items-center justify-end gap-1">
                    <Tooltip content="Preview"><Button variant="ghost" size="icon" className="h-7 w-7" onClick={(e) => { e.stopPropagation(); onPreview(doc, ver); }}><Eye className="h-3.5 w-3.5" /></Button></Tooltip>
                    <Tooltip content="OCR"><Button variant="ghost" size="icon" className="h-7 w-7" onClick={(e) => { e.stopPropagation(); onOcr(doc, ver); }}><ScanText className="h-3.5 w-3.5" /></Button></Tooltip>
                    <Tooltip content="Download"><Button variant="ghost" size="icon" className="h-7 w-7" onClick={(e) => { e.stopPropagation(); onDownload(doc, ver); }}><Download className="h-3.5 w-3.5" /></Button></Tooltip>
                    {!readOnly && <Tooltip content="Delete"><Button variant="ghost" size="icon" className="h-7 w-7 text-red-500" onClick={(e) => { e.stopPropagation(); onDelete(doc); }}><Trash2 className="h-3.5 w-3.5" /></Button></Tooltip>}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    );
  }

  if (viewMode === 'grid') {
    return (
      <div className="grid gap-4 p-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {documents.map((doc) => {
          const ver = currentVersion(doc);
          const typeConfig = getDocumentTypeConfig(doc.type);
          return (
            <Card key={doc.id} className="p-4 hover:border-slate-400 transition-colors cursor-pointer" onClick={() => onSelect(doc)}>
              <div className="flex items-start justify-between mb-3">
                <span className="text-3xl">{typeConfig.icon}</span>
                <Badge className={getDocumentStatusColor(doc.status) + ' text-xs'}>{doc.status}</Badge>
              </div>
              <h4 className="font-semibold text-slate-900 mb-1 truncate">{doc.title}</h4>
              <p className="text-sm text-slate-500 mb-2 truncate">{doc.description || 'No description'}</p>
              <div className="flex items-center gap-2 text-xs text-slate-500 mb-2">
                <Badge variant="outline" className={typeConfig.color + ' text-white'}>{doc.type}</Badge>
                <span>{doc.category}</span>
              </div>
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>v{doc.version}</span>
                <span>{format(new Date(doc.updatedAt), 'MMM d')}</span>
              </div>
            </Card>
          );
        })}
      </div>
    );
  }

  return (
    <div className="p-4 space-y-3">
      {documents.map((doc) => {
        const ver = currentVersion(doc);
        const typeConfig = getDocumentTypeConfig(doc.type);
        return (
          <Card key={doc.id} className="p-4 hover:border-slate-400 transition-colors cursor-pointer" onClick={() => onSelect(doc)}>
            <div className="flex items-start gap-4">
              <div className="flex-shrink-0 h-16 w-16 rounded-lg bg-slate-100 flex items-center justify-center text-3xl">
                {typeConfig.icon}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between">
                  <h4 className="font-semibold text-slate-900 truncate">{doc.title}</h4>
                  <Badge className={getDocumentStatusColor(doc.status) + ' text-xs shrink-0'}>{doc.status}</Badge>
                </div>
                <p className="text-sm text-slate-500 mt-1 truncate">{doc.description || 'No description'}</p>
                <div className="flex flex-wrap items-center gap-2 mt-2 text-xs text-slate-500">
                  <Badge variant="outline" className={typeConfig.color + ' text-white'}>{typeConfig.icon} {doc.type}</Badge>
                  <span>{doc.category}</span>
                  <span>v{doc.version}</span>
                  <span>{doc.ownerName}</span>
                  <span>{format(new Date(doc.updatedAt), 'MMM d, yyyy')}</span>
                  {doc.tags.length > 0 && (
                    <span className="flex items-center gap-1">
                      <Tag className="h-3 w-3" />
                      {doc.tags.slice(0, 3).join(', ')}{doc.tags.length > 3 ? ` +${doc.tags.length - 3}` : ''}
                    </span>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <Tooltip content="Preview"><Button variant="ghost" size="icon" className="h-8 w-8" onClick={(e) => { e.stopPropagation(); onPreview(doc, ver); }}><Eye className="h-4 w-4" /></Button></Tooltip>
                <Tooltip content="OCR"><Button variant="ghost" size="icon" className="h-8 w-8" onClick={(e) => { e.stopPropagation(); onOcr(doc, ver); }}><ScanText className="h-4 w-4" /></Button></Tooltip>
                <Tooltip content="Download"><Button variant="ghost" size="icon" className="h-8 w-8" onClick={(e) => { e.stopPropagation(); onDownload(doc, ver); }}><Download className="h-4 w-4" /></Button></Tooltip>
                {!readOnly && <Tooltip content="Delete"><Button variant="ghost" size="icon" className="h-8 w-8 text-red-500" onClick={(e) => { e.stopPropagation(); onDelete(doc); }}><Trash2 className="h-4 w-4" /></Button></Tooltip>}
              </div>
            </div>
          </Card>
        );
      })}
    </div>
  );
}

function DocumentDetailPanel({
  document,
  onClose,
  onPreview,
  onOcr,
  onDownload,
  readOnly,
}: {
  document: Document;
  onClose: () => void;
  onPreview: (doc: Document, ver: DocumentVersion) => void;
  onOcr: (doc: Document, ver: DocumentVersion) => void;
  onDownload: (ver: DocumentVersion) => void;
  readOnly: boolean;
}) {
  const currentVersion = document.versions.find(v => v.id === document.currentVersionId) || document.versions[0];
  const typeConfig = getDocumentTypeConfig(document.type);

  return (
    <div className="w-96 border-l border-slate-200 bg-slate-50 flex flex-col overflow-hidden">
      <div className="p-4 border-b border-slate-200 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <span className="text-3xl">{typeConfig.icon}</span>
          <div>
            <h3 className="font-semibold text-slate-900 truncate">{document.title}</h3>
            <p className="text-sm text-slate-500">v{document.version} · {document.status}</p>
          </div>
        </div>
        <Button variant="ghost" size="icon" onClick={onClose}><X className="h-4 w-4" /></Button>
      </div>

      <ScrollArea className="flex-1 p-4 space-y-4">
        <div className="grid grid-cols-2 gap-3 text-sm">
          <div><span className="text-slate-500">Type</span><p className="font-medium">{typeConfig.icon} {document.type}</p></div>
          <div><span className="text-slate-500">Category</span><p className="font-medium">{document.category}</p></div>
          <div><span className="text-slate-500">Status</span><p className="font-medium"><Badge className={getDocumentStatusColor(document.status) + ' text-xs'}>{document.status}</Badge></p></div>
          <div><span className="text-slate-500">Confidentiality</span><p className="font-medium"><Badge className={getConfidentialityColor(document.confidentiality) + ' text-xs'}>{document.confidentiality}</Badge></p></div>
          <div><span className="text-slate-500">Owner</span><p className="font-medium">{document.ownerName}</p></div>
          <div><span className="text-slate-500">Department</span><p className="font-medium">{document.department || '-'}</p></div>
          <div><span className="text-slate-500">Language</span><p className="font-medium">{document.language}</p></div>
          <div><span className="text-slate-500">Updated</span><p className="font-medium">{format(new Date(document.updatedAt), 'PPpp')}</p></div>
        </div>

        {document.tags.length > 0 && (
          <div>
            <p className="text-sm font-medium text-slate-500 mb-2">Tags</p>
            <div className="flex flex-wrap gap-1">
              {document.tags.map((tag) => <Badge key={tag} variant="outline" className="text-xs">{tag}</Badge>)}
            </div>
          </div>
        )}

        {document.relatedEntities.length > 0 && (
          <div>
            <p className="text-sm font-medium text-slate-500 mb-2">Related Entities</p>
            <div className="space-y-1">
              {document.relatedEntities.map((ent) => (
                <div key={`${ent.type}-${ent.id}`} className="flex items-center gap-2 text-sm p-2 bg-white rounded border border-slate-200">
                  <span className="text-slate-500 capitalize">{ent.type}</span>
                  <span className="font-medium">{ent.name}</span>
                  <span className="text-[10px] text-slate-400">({ent.relationship})</span>
                </div>
              ))}
            </div>
          </div>
        )}

        <div>
          <p className="text-sm font-medium text-slate-500 mb-2">Versions</p>
          <div className="space-y-2">
            {document.versions.slice().reverse().map((ver) => (
              <div key={ver.id} className={`flex items-center justify-between p-2 rounded border ${ver.id === currentVersion.id ? 'bg-blue-50 border-blue-200' : 'bg-white border-slate-200'}`}>
                <div className="flex items-center gap-2">
                  <Badge variant="outline" className="text-xs font-mono">v{ver.versionNumber}</Badge>
                  <Badge className={getDocumentStatusColor(ver.status) + ' text-xs'}>{ver.status}</Badge>
                  {ver.ocrResult && <Badge variant="outline" className="text-xs"><Zap className="h-3 w-3 mr-1" />OCR Done</Badge>}
                </div>
                <div className="flex items-center gap-1">
                  <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => onPreview(document, ver)}><Eye className="h-3.5 w-3.5" /></Button>
                  <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => onOcr(document, ver)}><ScanText className="h-3.5 w-3.5" /></Button>
                  <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => onDownload(ver)}><Download className="h-3.5 w-3.5" /></Button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </ScrollArea>

      <div className="p-4 border-t border-slate-200 flex gap-2">
        <Button variant="outline" size="sm" className="flex-1" onClick={() => onPreview(document, currentVersion)} leftIcon={<Eye className="h-4 w-4" />}>Preview</Button>
        <Button variant="outline" size="sm" className="flex-1" onClick={() => onOcr(document, currentVersion)} leftIcon={<ScanText className="h-4 w-4" />}>OCR</Button>
        <Button variant="default" size="sm" className="flex-1" onClick={() => onDownload(currentVersion)} leftIcon={<Download className="h-4 w-4" />}>Download</Button>
      </div>
    </div>
  );
}

function DocumentSkeleton({ viewMode }: { viewMode: ViewMode }) {
  if (viewMode === 'table') {
    return (
      <table className="w-full">
        <thead><tr className="border-b border-slate-200 bg-slate-50"><th className="px-3 py-2">Document</th><th className="px-3 py-2">Type</th><th className="px-3 py-2">Status</th><th className="px-3 py-2">Version</th><th className="px-3 py-2">Owner</th><th className="px-3 py-2">Updated</th></tr></thead>
        <tbody>{[1,2,3,4,5].map(i => <tr key={i} className="border-b border-slate-100 animate-pulse"><td className="px-3 py-3 h-10"><div className="h-4 w-3/4 bg-slate-200 rounded"></div></td><td className="px-3 py-3"><div className="h-4 w-20 bg-slate-200 rounded"></div></td><td className="px-3 py-3"><div className="h-4 w-16 bg-slate-200 rounded"></div></td><td className="px-3 py-3"><div className="h-4 w-12 bg-slate-200 rounded"></div></td><td className="px-3 py-3"><div className="h-4 w-24 bg-slate-200 rounded"></div></td><td className="px-3 py-3"><div className="h-4 w-28 bg-slate-200 rounded"></div></td></tr>)}</tbody>
      </table>
    );
  }
  return (
    <div className={viewMode === 'grid' ? 'grid gap-4 p-4 sm:grid-cols-2 lg:grid-cols-3' : 'p-4 space-y-3'}>
      {[1,2,3,4,5,6].map(i => <Card key={i} className={viewMode === 'grid' ? 'h-48' : 'h-28'} animate-pulse />)}
    </div>
  );
}

function EmptyState({ onUpload }: { onUpload: () => void }) {
  return (
    <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
      <FileSearch className="h-16 w-16 text-slate-300 mb-4" />
      <h3 className="text-lg font-semibold text-slate-900">No documents found</h3>
      <p className="text-slate-500 mt-1">Upload your first document or adjust filters</p>
      <Button className="mt-4" onClick={onUpload} leftIcon={<Upload className="h-4 w-4" />}>Upload Document</Button>
    </div>
  );
}

function UploadDialog({ open, onClose, templates }: { open: boolean; onClose: () => void; templates: DocumentTemplate[] }) {
  const [files, setFiles] = useState<File[]>([]);
  const [metadata, setMetadata] = useState({ title: '', description: '', type: 'other' as DocumentType, category: '', tags: '', confidentiality: 'internal' as Document['confidentiality'] });
  const [uploading, setUploading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!files.length) return;
    setUploading(true);
    try {
      const formData = new FormData();
      files.forEach(f => formData.append('files', f));
      formData.append('metadata', JSON.stringify({ ...metadata, tags: metadata.tags.split(',').map(t => t.trim()).filter(Boolean) }));
      await apiPost('/private/documents/upload', formData);
      toast.success('Documents uploaded');
      onClose();
      setFiles([]);
      setMetadata({ title: '', description: '', type: 'other', category: '', tags: '', confidentiality: 'internal' });
    } catch { toast.error('Upload failed'); } finally { setUploading(false); }
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-2xl max-h-[90vh]">
        <DialogHeader>
          <DialogTitle>Upload Documents</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4 p-4">
          <div className="border-2 border-dashed border-slate-300 rounded-lg p-8 text-center hover:border-slate-400 transition-colors">
            <input
              type="file"
              multiple
              onChange={(e) => setFiles(Array.from(e.target.files || []))}
              className="hidden"
              id="file-upload"
              accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.jpg,.jpeg,.png,.tiff,.bmp,.dwg,.dxf"
            />
            <label htmlFor="file-upload" className="cursor-pointer">
              <Upload className="h-12 w-12 mx-auto text-slate-400 mb-3" />
              <p className="text-slate-600">Drag & drop files or click to browse</p>
              <p className="text-sm text-slate-400 mt-1">PDF, Office, Images, CAD, Text (max 50MB each)</p>
            </label>
            {files.length > 0 && (
              <div className="mt-4 space-y-2 text-left max-h-40 overflow-y-auto">
                {files.map((f, i) => (
                  <div key={i} className="flex items-center justify-between text-sm p-2 bg-slate-50 rounded">
                    <span className="truncate max-w-xs">{f.name}</span>
                    <span className="text-slate-500 ml-2">{(f.size / 1024 / 1024).toFixed(1)} MB</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label className="text-sm font-medium text-slate-500">Title</label>
              <Input value={metadata.title} onChange={(e) => setMetadata({ ...metadata, title: e.target.value })} placeholder="Document title" className="mt-1" required />
            </div>
            <div>
              <label className="text-sm font-medium text-slate-500">Type</label>
              <Select value={metadata.type} onValueChange={(v) => setMetadata({ ...metadata, type: v as DocumentType })} className="mt-1">
                <SelectTrigger><SelectValue placeholder="Select type" /></SelectTrigger>
                <SelectContent>
                  {Object.entries(DOCUMENT_TYPE_CONFIG).map(([key, config]) => (
                    <SelectItem key={key} value={key as DocumentType}>{config.icon} {key}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="text-sm font-medium text-slate-500">Category</label>
              <Input value={metadata.category} onChange={(e) => setMetadata({ ...metadata, category: e.target.value })} placeholder="Category" className="mt-1" />
            </div>
            <div>
              <label className="text-sm font-medium text-slate-500">Confidentiality</label>
              <Select value={metadata.confidentiality} onValueChange={(v) => setMetadata({ ...metadata, confidentiality: v as Document['confidentiality'] })} className="mt-1">
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="public">Public</SelectItem>
                  <SelectItem value="internal">Internal</SelectItem>
                  <SelectItem value="confidential">Confidential</SelectItem>
                  <SelectItem value="restricted">Restricted</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="md:col-span-2">
              <label className="text-sm font-medium text-slate-500">Tags (comma separated)</label>
              <Input value={metadata.tags} onChange={(e) => setMetadata({ ...metadata, tags: e.target.value })} placeholder="tag1, tag2, tag3" className="mt-1" />
            </div>
            <div className="md:col-span-2">
              <label className="text-sm font-medium text-slate-500">Description</label>
              <Textarea value={metadata.description} onChange={(e) => setMetadata({ ...metadata, description: e.target.value })} placeholder="Optional description" className="mt-1" rows={3} />
            </div>
          </div>

          {templates.length > 0 && (
            <div className="pt-4 border-t border-slate-200">
              <label className="text-sm font-medium text-slate-500">Or use a template</label>
              <Select className="mt-1 w-full" placeholder="Select template">
                <SelectTrigger><SelectValue placeholder="Select template" /></SelectTrigger>
                <SelectContent>
                  {templates.map(t => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          )}

          <DialogFooter>
            <Button variant="ghost" onClick={onClose} disabled={uploading}>Cancel</Button>
            <Button type="submit" disabled={!files.length || uploading} isLoading={uploading}>
              {uploading ? 'Uploading...' : `Upload ${files.length} file${files.length > 1 ? 's' : ''}`}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function OcrDialog({ open, onClose }: { open: { document: Document; version: DocumentVersion } | null; onClose: () => void }) {
  if (!open) return null;
  return (
    <Dialog open={true} onOpenChange={onClose}>
      <DialogContent className="max-w-4xl max-h-[90vh]">
        <DialogHeader>
          <DialogTitle>OCR Results: {open.document.title} v{open.version.versionNumber}</DialogTitle>
        </DialogHeader>
        <div className="p-4 space-y-4">
          <div className="flex items-center gap-4 text-sm text-slate-500">
            <Badge variant="outline">Status: {open.version.ocrResult?.status || 'Not processed'}</Badge>
            <Badge variant="outline">Engine: {open.version.ocrResult?.engine || 'N/A'}</Badge>
            <Badge variant="outline">Confidence: {((open.version.ocrResult?.confidence ?? 0) * 100).toFixed(1)}%</Badge>
            <Badge variant="outline">Pages: {open.version.ocrResult?.pagesProcessed || 0}/{open.version.ocrResult?.totalPages || 0}</Badge>
          </div>
          <Tabs defaultValue="text">
            <TabsList>
              <TabsTrigger value="text">Full Text</TabsTrigger>
              <TabsTrigger value="tables">Tables</TabsTrigger>
              <TabsTrigger value="entities">Entities</TabsTrigger>
              <TabsTrigger value="fields">Fields</TabsTrigger>
              <TabsTrigger value="lineitems">Line Items</TabsTrigger>
            </TabsList>
            <TabsContent value="text">
              <pre className="bg-slate-50 p-4 rounded max-h-96 overflow-auto text-sm whitespace-pre-wrap font-mono">
                {open.version.ocrResult?.fullText || 'No text extracted'}
              </pre>
            </TabsContent>
            <TabsContent value="tables">
              {open.version.ocrResult?.tables?.length ? (
                open.version.ocrResult.tables.map((table, i) => (
                  <div key={i} className="border border-slate-200 rounded overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead><tr className="bg-slate-50">{table.headers.map(h => <th key={h} className="p-2 border border-slate-200 font-medium">{h}</th>)}</tr></thead>
                      <tbody>{table.data.map((row, ri) => <tr key={ri}>{row.map((cell, ci) => <td key={ci} className="p-2 border border-slate-200">{cell}</td>)}</tr>)}</tbody>
                    </table>
                    <div className="p-2 text-xs text-slate-500 bg-slate-50">Page {table.page} · Confidence: {(table.confidence * 100).toFixed(1)}%</div>
                  </div>
                ))
              ) : <p className="text-slate-500 text-center py-8">No tables detected</p>}
            </TabsContent>
            <TabsContent value="entities">
              {open.version.extractedData?.entities?.length ? (
                <div className="space-y-2">
                  {open.version.extractedData.entities.map((e, i) => (
                    <div key={i} className="p-3 border border-slate-200 rounded bg-white">
                      <div className="flex justify-between">
                        <span className="font-medium">{e.type}</span>
                        <Badge variant="outline" className="text-xs">{(e.confidence * 100).toFixed(0)}%</Badge>
                      </div>
                      <p className="text-sm text-slate-600 mt-1">{e.value}</p>
                      {e.normalizedValue && <p className="text-xs text-slate-500 mt-1">Normalized: {e.normalizedValue}</p>}
                    </div>
                  ))}
                </div>
              ) : <p className="text-slate-500 text-center py-8">No entities extracted</p>}
            </TabsContent>
            <TabsContent value="fields">
              {open.version.extractedData?.fields?.length ? (
                <div className="space-y-2">
                  {open.version.extractedData.fields.map((f, i) => (
                    <div key={i} className="p-3 border border-slate-200 rounded bg-white">
                      <div className="flex items-center justify-between">
                        <span className="font-medium">{f.name}</span>
                        <Badge variant={f.validated ? 'success' : 'warning'} className="text-xs">{(f.confidence * 100).toFixed(0)}%</Badge>
                      </div>
                      <p className="text-sm text-slate-600 mt-1">{f.value}</p>
                      {f.validationError && <p className="text-xs text-red-600 mt-1">⚠ {f.validationError}</p>}
                    </div>
                  ))}
                </div>
              ) : <p className="text-slate-500 text-center py-8">No fields extracted</p>}
            </TabsContent>
            <TabsContent value="lineitems">
              {open.version.extractedData?.lineItems?.length ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead><tr className="bg-slate-50"><th className="p-2 border border-slate-200">Description</th><th className="p-2 border border-slate-200">Qty</th><th className="p-2 border border-slate-200">Unit</th><th className="p-2 border border-slate-200">Unit Price</th><th className="p-2 border border-slate-200">Total</th><th className="p-2 border border-slate-200">Confidence</th></tr></thead>
                    <tbody>
                      {open.version.extractedData.lineItems.map((item, i) => (
                        <tr key={i}><td className="p-2 border border-slate-200">{item.description}</td><td className="p-2 border border-slate-200">{item.quantity || ''}</td><td className="p-2 border border-slate-200">{item.unit || ''}</td><td className="p-2 border border-slate-200">{item.unitPrice ? item.unitPrice.toLocaleString() : ''}</td><td className="p-2 border border-slate-200">{item.totalPrice ? item.totalPrice.toLocaleString() : ''}</td><td className="p-2 border border-slate-200">{(item.confidence * 100).toFixed(0)}%</td></tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : <p className="text-slate-500 text-center py-8">No line items extracted</p>}
            </TabsContent>
          </Tabs>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function PreviewDialog({ open, onClose }: { open: { document: Document; version: DocumentVersion } | null; onClose: () => void }) {
  if (!open) return null;
  return (
    <Dialog open={true} onOpenChange={onClose}>
      <DialogContent className="max-w-6xl max-h-[95vh]">
        <DialogHeader className="flex flex-row items-center justify-between">
          <DialogTitle>{open.document.title} v{open.version.versionNumber}</DialogTitle>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="icon" className="h-8 w-8"><ZoomOut className="h-4 w-4" /></Button>
            <Button variant="outline" size="icon" className="h-8 w-8"><ZoomIn className="h-4 w-4" /></Button>
            <Button variant="outline" size="icon" className="h-8 w-8"><RotateCcw className="h-4 w-4" /></Button>
            <Button variant="outline" size="icon" className="h-8 w-8"><Fullscreen className="h-4 w-4" /></Button>
            <a href={open.version.fileUrl} target="_blank" rel="noopener noreferrer"><Button variant="default" size="sm" leftIcon={<Download className="h-4 w-4" />}>Download</Button></a>
          </div>
        </DialogHeader>
        <div className="h-[70vh] flex items-center justify-center bg-slate-100">
          {open.version.mimeType?.startsWith('image/') ? (
            <img src={open.version.fileUrl} alt={open.document.title} className="max-w-full max-h-full object-contain" />
          ) : open.version.mimeType === 'application/pdf' ? (
            <iframe src={`${open.version.fileUrl}#toolbar=0`} className="w-full h-full border-0" title={open.document.title} />
          ) : (
            <div className="text-center">
              <FileText className="h-16 w-16 text-slate-400 mx-auto mb-4" />
              <p className="text-slate-500">Preview not available for this file type</p>
              <a href={open.version.fileUrl} target="_blank" rel="noopener noreferrer" className="mt-4 inline-block">
                <Button variant="default" leftIcon={<Download className="h-4 w-4" />}>Download to View</Button>
              </a>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}