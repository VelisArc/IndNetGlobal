'use client';

import React, { useEffect, useState } from 'react';
import { Download, FileText, Globe, Image as ImageIcon, Lock, Search, Trash2, Upload, Shield, Eye, History } from 'lucide-react';
import api, { apiDelete, apiErrorMessage, apiGet } from '@/lib/api';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Tabs } from '@/components/ui/tabs';
import { FileDropzone } from '@/components/ui/file-dropzone';
import { Modal } from '@/components/ui/modal';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/ui/empty-state';
import { Toaster, toast } from 'sonner';
import { useAuthStore } from '@/stores/auth-store';
import { DocumentHoldManager, HoldDocument } from '@/components/document-hold-manager';
import { DocumentVersionManager } from '@/components/document-version-manager';
import { ComplianceChecklists } from '@/components/compliance-checklists';

const tabs = [
  { id: 'all', label: 'All Documents' },
  { id: 'compliance', label: 'Compliance' },
  { id: 'certificates', label: 'Certificates' },
  { id: 'contracts', label: 'Contracts' },
];

interface Document {
  id: string;
  name: string;
  type: string;
  file_size_mb?: number;
  visibility: 'private' | 'public';
  created_at: string;
  uploaded_at?: string;
  status?: string;
}

export default function DocumentsPage() {
  const role = useAuthStore(state => state.user?.role);
  const canManageHolds = ['owner', 'workspace_owner', 'org_admin'].includes(role || '');
  const canManageVersions = ['owner', 'workspace_owner', 'org_admin', 'procurement_manager'].includes(role || '');
  const [holdDocument, setHoldDocument] = useState<HoldDocument | null>(null);
  const [versionDocument, setVersionDocument] = useState<HoldDocument | null>(null);
  const [docs, setDocs] = useState<Document[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('all');
  const [search, setSearch] = useState('');
  const [showUpload, setShowUpload] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [previewDoc, setPreviewDoc] = useState<Document | null>(null);

  // Secure upload state
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [docName, setDocName] = useState('');
  const [docCategory, setDocCategory] = useState('compliance');
  const [docDescription, setDocDescription] = useState('');

  // OCR state
  const [ocrText, setOcrText] = useState('');
  const [showOcr, setShowOcr] = useState(false);
  const [ocrLoading, setOcrLoading] = useState(false);

  // Customizer state
  const [config, setConfig] = useState({
    watermark: 'CONFIDENTIAL',
    encryption: 'aes256'
  });

  const loadConfig = () => {
    if (typeof window !== 'undefined') {
      setConfig({
        watermark: localStorage.getItem('indnet_documents_watermark') || 'CONFIDENTIAL',
        encryption: localStorage.getItem('indnet_documents_encryption') || 'aes256'
      });
    }
  };

  const fetchDocs = async () => {
    setLoading(true);
    try {
      const data = await apiGet<Document[]>('/private/documents');
      setDocs(Array.isArray(data) ? data : []);
    } catch {
      setDocs([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDocs();
    loadConfig();

    const handleUpdate = (e: Event) => {
      const customEvent = e as CustomEvent;
      if (customEvent.detail?.reset || ['documentsWatermark', 'documentsEncryption'].includes(customEvent.detail?.key)) {
        loadConfig();
      }
    };
    window.addEventListener('indnet-ecosystem-update', handleUpdate);
    return () => window.removeEventListener('indnet-ecosystem-update', handleUpdate);
  }, []);

  const filtered = docs.filter((doc) => {
    const matchesSearch = doc.name.toLowerCase().includes(search.toLowerCase());
    if (activeTab === 'all') return matchesSearch;
    return matchesSearch && doc.type === activeTab;
  });

  const getFileIcon = (name: string) => {
    const lowerName = name.toLowerCase();
    if (lowerName.endsWith('.pdf')) return <FileText className="w-5 h-5 text-danger-500" />;
    if (lowerName.endsWith('.xlsx') || lowerName.endsWith('.xls') || lowerName.endsWith('.csv')) {
      return <FileText className="w-5 h-5 text-success-600" />;
    }
    if (lowerName.endsWith('.png') || lowerName.endsWith('.jpg') || lowerName.endsWith('.jpeg') || lowerName.endsWith('.gif')) {
      return <ImageIcon className="w-5 h-5 text-primary-600" />;
    }
    return <FileText className="w-5 h-5 text-text-light" />;
  };

  const getFileExtension = (name: string) => {
    const ext = name.split('.').pop()?.toUpperCase();
    return ext ? `${ext} Document` : 'Document';
  };

  const formatSize = (bytes?: number) => {
    if (!bytes) return '-';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const formatSizeMb = (mb?: number) => {
    if (mb === undefined || mb === null) return '-';
    if (mb < 0.1) return `${(mb * 1024).toFixed(0)} KB`;
    return `${mb.toFixed(1)} MB`;
  };

  const handleFileSelect = (files: File[]) => {
    if (files.length > 0) {
      const file = files[0];
      setSelectedFile(file);
      const dotIndex = file.name.lastIndexOf('.');
      setDocName(dotIndex > -1 ? file.name.substring(0, dotIndex) : file.name);
    }
  };

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile || uploading) return;
    setUploading(true);
    try {
      const fd = new FormData();
      const ext = selectedFile.name.split('.').pop();
      const finalName = docName.toLowerCase().endsWith(`.${ext?.toLowerCase()}`) ? docName : `${docName}.${ext}`;
      
      fd.append('file', selectedFile);
      fd.append('name', finalName);
      fd.append('type', docCategory);
      fd.append('description', docDescription);
      await api.post('/private/documents/upload', fd);
      toast.success('Document uploaded successfully');
      setShowUpload(false);
      setSelectedFile(null);
      setDocName('');
      setDocDescription('');
      fetchDocs();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Upload failed'));
    } finally {
      setUploading(false);
    }
  };

  const handleDownload = async (doc: Document) => {
    try {
      const response = await api.get(`/private/documents/${doc.id}/download`, {
        responseType: 'blob',
      });
      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', doc.name);
      document.body.appendChild(link);
      link.click();
      link.parentNode?.removeChild(link);
    } catch {
      toast.error('Download failed');
    }
  };

  const handleOCR = async (doc: Document) => {
    setOcrLoading(true);
    setShowOcr(true);
    setOcrText('Running OCR engine, extracting text contents...');
    try {
      const res = await api.post(`/private/documents/${doc.id}/ocr`);
      setOcrText(res.data?.text || 'No text extracted.');
    } catch (err: any) {
      const message =
        err?.response?.data?.message ||
        'OCR extraction failed. Configure OCR_SERVICE_URL on the backend.';
      setOcrText(Array.isArray(message) ? message.join(', ') : message);
    } finally {
      setOcrLoading(false);
    }
  };

  const getEncryptionLabel = () => {
    if (config.encryption === 'aes256') return 'AES-256 Bit SCM Vault Secure';
    if (config.encryption === 'rsa4096') return 'RSA-4096 Dual-Key Sign';
    return 'SSL Encrypted Storage';
  };

  return (
    <div className="space-y-5">
      <Toaster position="top-right" />
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="eyebrow">Compliance Vault</p>
          <h2 className="text-2xl font-bold text-text">Documents & Compliance</h2>
          <p className="text-sm text-text-muted mt-1">
            Upload and organize business documents &mdash;{' '}
            <span className="font-semibold text-primary-600">
              Security: {getEncryptionLabel()}
            </span>
          </p>
        </div>
        <Button onClick={() => setShowUpload(true)} leftIcon={<Upload className="w-4 h-4" />}>Upload Document</Button>
      </div>

      <ComplianceChecklists />

      {canManageHolds && <DocumentHoldManager selected={holdDocument} onSelect={setHoldDocument} />}
      <Card variant="premium" className="space-y-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <Tabs tabs={tabs} activeTab={activeTab} onChange={setActiveTab} />
          <Input
            placeholder="Search documents..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            leftIcon={<Search className="w-4 h-4" />}
            className="lg:max-w-xs"
          />
        </div>

        {loading ? (
          <div className="space-y-3">{[1, 2, 3].map((i) => (<Skeleton key={i} variant="card" />))}</div>
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={<FileText className="w-8 h-8 text-text-light" />}
            title="No documents"
            description="Upload your first document to keep compliance files ready."
            action={{ label: 'Upload Document', onClick: () => setShowUpload(true) }}
          />
        ) : (
          <div className="space-y-3">
            {filtered.map((doc) => (
              <div key={doc.id} className="flex flex-col gap-3 rounded-xl border border-border bg-white p-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-surface-muted">
                    {getFileIcon(doc.name)}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="truncate font-medium text-text">{doc.name}</h3>
                      {doc.visibility === 'public'
                        ? <Globe className="w-3.5 h-3.5 text-text-light" />
                        : <Lock className="w-3.5 h-3.5 text-text-light" />}
                      <Badge variant="info" size="sm" className="text-[9px] py-0">
                        {config.encryption.toUpperCase()}
                      </Badge>
                      {doc.status && (
                        <Badge variant={doc.status === 'quarantined' ? 'danger' : 'success'} size="sm" className="text-[9px] py-0 capitalize">
                          {doc.status}
                        </Badge>
                      )}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-3 text-xs text-text-muted">
                      <span>{formatSizeMb(doc.file_size_mb)}</span>
                      <span>{new Date(doc.created_at).toLocaleDateString()}</span>
                      <span>{getFileExtension(doc.name)}</span>
                      <span className="capitalize px-1.5 py-0.2 bg-slate-100 text-slate-600 rounded text-[9.5px] border border-slate-200">{doc.type}</span>
                    </div>
                  </div>
                </div>
                <div className="flex shrink-0 items-center justify-end gap-2">
                  <Button variant="ghost" size="sm" title="Version history"
                    onClick={() => setVersionDocument({ id: doc.id, name: doc.name })}>
                    <History className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    title="Virus Scan"
                    onClick={async () => {
                      try {
                        const res = await api.post(`/private/documents/${doc.id}/scan`);
                        if (res.data?.is_clean) {
                          if (res.data?.scanned === false) {
                            toast.warning('Filename heuristic passed. No antivirus provider is configured, so the file was not actually scanned.');
                          } else {
                            toast.success('Virus scan complete: File is clean and secure.');
                          }
                        } else {
                          toast.error('Threat detected! Document has been quarantined.');
                        }
                        fetchDocs();
                      } catch {
                        toast.error('Virus scan failed');
                      }
                    }}
                  >
                    <Shield className="w-4 h-4 text-success-600" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    title="OCR Text Extract"
                    onClick={() => handleOCR(doc)}
                  >
                    <Eye className="w-4 h-4 text-warning-600" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    title="Preview Secure"
                    onClick={() => setPreviewDoc(doc)}
                  >
                    <Lock className="w-4 h-4 text-primary-500" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    title="Download"
                    onClick={() => handleDownload(doc)}
                  >
                    <Download className="w-4 h-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    title="Legal holds"
                    onClick={() => setHoldDocument({ id: doc.id, name: doc.name })}
                    className={canManageHolds ? '' : 'hidden'}
                  >
                    <Shield className="w-4 h-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    title="Delete"
                    onClick={async () => {
                      try {
                        await apiDelete(`/private/documents/${doc.id}`);
                        toast.success('Deleted');
                        fetchDocs();
                      } catch (error) {
                        toast.error(apiErrorMessage(error, 'Failed to delete document'));
                      }
                    }}
                  >
                    <Trash2 className="w-4 h-4 text-danger-500" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Modal isOpen={showUpload} onClose={() => { setShowUpload(false); setSelectedFile(null); }} title="Upload Document">
        {!selectedFile ? (
          <div className="space-y-4">
            <FileDropzone
              onFilesSelected={handleFileSelect}
              accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.jpg,.jpeg,.png,.gif,.webp"
              multiple={false}
              maxFiles={1}
            />
            <p className="text-center text-xs text-text-muted">
              Supported: PDF, Word, Excel, PowerPoint, text, CSV and images.
            </p>
          </div>
        ) : (
          <form onSubmit={handleUpload} className="space-y-4">
            <div className="p-3 bg-slate-50 border border-slate-200 text-xs text-slate-600 rounded flex items-center justify-between">
              <span className="font-semibold truncate max-w-[200px]">{selectedFile.name}</span>
              <span>{formatSize(selectedFile.size)}</span>
            </div>
            <div>
              <label className="block text-sm font-semibold text-text mb-1">Document Name</label>
              <input type="text" value={docName} onChange={(e) => setDocName(e.target.value)} required
                className="w-full px-3 py-2 rounded-lg border border-border bg-white text-text text-sm outline-none focus:ring-2 focus:ring-primary-500" />
            </div>
            <div>
              <label className="block text-sm font-semibold text-text mb-1">Category</label>
              <select value={docCategory} onChange={(e) => setDocCategory(e.target.value)} required
                className="w-full px-3 py-2 rounded-lg border border-border bg-white text-text text-sm outline-none focus:ring-2 focus:ring-primary-500">
                <option value="compliance">Compliance</option>
                <option value="certificates">Certificates</option>
                <option value="contracts">Contracts</option>
                <option value="other">Other</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-semibold text-text mb-1">Description (Optional)</label>
              <textarea value={docDescription} onChange={(e) => setDocDescription(e.target.value)} rows={3}
                placeholder="Brief description of the document..."
                className="w-full px-3 py-2 rounded-lg border border-border bg-white text-text text-sm outline-none focus:ring-2 focus:ring-primary-500" />
            </div>
            <div className="flex justify-end gap-3 pt-2">
              <Button type="button" variant="outline" onClick={() => setSelectedFile(null)}>Change File</Button>
              <Button type="submit" isLoading={uploading}>Upload Secure</Button>
            </div>
          </form>
        )}
      </Modal>

      {/* Secure Document Preview Modal with Watermarking */}
      <Modal isOpen={!!previewDoc} onClose={() => setPreviewDoc(null)} title={`Secure Preview: ${previewDoc?.name}`} size="lg">
        {previewDoc && (
          <div className="space-y-4">
            <div className="p-3 bg-indigo-50 border border-indigo-200 rounded text-xs text-indigo-800 flex items-center justify-between">
              <span>🔒 Encrypted using: <strong>{getEncryptionLabel()}</strong></span>
              <span className="font-bold">Watermarked Preview Active</span>
            </div>
            
            {/* Visual sheet container with diagonal text overlay */}
            <div className="relative border border-slate-300 bg-white rounded-lg p-8 h-80 overflow-hidden flex flex-col justify-between shadow-inner">
              {/* Watermark layer */}
              <div className="absolute inset-0 pointer-events-none flex items-center justify-center overflow-hidden opacity-8 select-none">
                <span className="text-5xl font-black uppercase tracking-widest text-slate-800 -rotate-30">
                  {config.watermark || 'CONFIDENTIAL'}
                </span>
              </div>

              {/* Simulated document layout */}
              <div className="space-y-4 relative z-10">
                <div className="h-6 w-1/3 bg-slate-200 rounded"></div>
                <div className="h-4 w-3/4 bg-slate-100 rounded"></div>
                <div className="h-4 w-5/6 bg-slate-100 rounded flex items-center px-2 text-[10px] text-slate-400">
                  Sourcing Contract reference file structure...
                </div>
                <div className="space-y-2 pt-4">
                  <div className="h-3 w-full bg-slate-50 rounded"></div>
                  <div className="h-3 w-11/12 bg-slate-50 rounded"></div>
                  <div className="h-3 w-5/6 bg-slate-50 rounded"></div>
                </div>
              </div>
              <div className="border-t border-slate-100 pt-3 flex justify-between items-center text-[10px] text-slate-400 relative z-10">
                <span>File ID: {previewDoc.id}</span>
                <span>Uploaded: {new Date(previewDoc.created_at).toLocaleDateString()}</span>
              </div>
            </div>
            <div className="flex justify-end gap-3 pt-2">
              <Button variant="outline" onClick={() => setPreviewDoc(null)}>Close Preview</Button>
              <Button onClick={() => handleDownload(previewDoc)}>Download Original</Button>
            </div>
          </div>
        )}
      </Modal>

      <DocumentVersionManager selected={versionDocument} canManage={canManageVersions}
        onClose={() => setVersionDocument(null)} onChange={() => void fetchDocs()} />

      {/* OCR Preview Modal */}
      <Modal isOpen={showOcr} onClose={() => setShowOcr(false)} title="OCR Extracted Text" size="lg">
        <div className="space-y-4">
          <div className="p-3 bg-slate-50 border border-slate-200 rounded font-mono text-xs max-h-60 overflow-y-auto whitespace-pre-wrap text-slate-700">
            {ocrLoading ? (
              <div className="space-y-2">
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-5/6" />
                <Skeleton className="h-4 w-2/3" />
              </div>
            ) : ocrText}
          </div>
          <div className="flex justify-end pt-2">
            <Button onClick={() => setShowOcr(false)}>Close</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
