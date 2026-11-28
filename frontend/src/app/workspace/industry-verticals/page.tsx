'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { DataTable, ColumnDef } from '@/components/ui/data-table';
import { Modal } from '@/components/ui/modal';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { format } from 'date-fns';
import { api } from '@/lib/api';
import { toast } from 'sonner';
import {
  Plus, Search, Filter, ChevronDown, ChevronUp,
  Factory, Building2, RefreshCw, Eye, Edit, Trash2,
  Download, Copy, CheckCircle, XCircle, Clock,
  FileText, Shield, BarChart, BookOpen, Zap,
  Globe, Heart, Truck, Pill, Cpu, Hammer,
  Wheat, FlaskConical as Flask, Microscope, Ship, Plane
} from 'lucide-react';

const API_BASE = '/private/industry-verticals';

interface Template {
  id: string;
  name: string;
  description: string;
  industry: string;
  version: string;
  parentTemplateId?: string;
  status: 'draft' | 'published' | 'deprecated' | 'archived';
  modules: Array<{ moduleId: string; enabled: boolean; priority: number; configOverrides: Record<string, unknown> }>;
  workflowTemplates: Array<{ name: string; definition: Record<string, unknown> }>;
  documentTemplates: Array<{ name: string; content: string; variables: string[] }>;
  complianceMappings: Array<{ frameworkId: string; frameworkName: string; requirements: string[] }>;
  bestPractices: Array<{ category: string; title: string; description: string; implementationSteps: string[]; benefits: string[]; risks: string[]; kpis: string[]; relatedModules: string[]; priority: number }>;
  kpiDefinitions: Array<{ name: string; formula: string; description: string; unit: string; target: number; threshold: number; frequency: string; dataSource: string; benchmark: number }>;
  deploymentCount: number;
  createdAt: string;
  updatedAt: string;
  publishedAt?: string;
}

interface Deployment {
  id: string;
  templateId: string;
  templateName: string;
  industry: string;
  organizationId: string;
  organizationName: string;
  status: 'pending' | 'deploying' | 'completed' | 'failed' | 'rolled_back';
  enabledModules: string[];
  configOverrides: Record<string, unknown>;
  deployedBy: string;
  deployedAt: string;
  completedAt?: string;
  rolledBackAt?: string;
  rollbackReason?: string;
  logs: Array<{ timestamp: string; level: string; message: string }>;
}

interface ComplianceFramework {
  id: string;
  name: string;
  description: string;
  version: string;
  industry: string;
  requirements: Array<{
    id: string;
    code: string;
    description: string;
    category: string;
    mandatory: boolean;
    evidenceRequired: string[];
    auditFrequency: string;
    implementationGuidance: string;
  }>;
  controls: Array<{
    id: string;
    requirementId: string;
    name: string;
    type: string;
    description: string;
    automated: boolean;
    testProcedure: string;
  }>;
  createdAt: string;
  updatedAt: string;
}

interface BestPractice {
  id: string;
  templateId: string;
  category: string;
  title: string;
  description: string;
  implementationSteps: string[];
  benefits: string[];
  risks: string[];
  kpis: string[];
  relatedModules: string[];
  priority: number;
  createdAt: string;
  updatedAt: string;
}

interface KPIDefinition {
  id: string;
  templateId: string;
  name: string;
  formula: string;
  description: string;
  unit: string;
  target: number;
  threshold: number;
  frequency: 'real_time' | 'hourly' | 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'annually';
  dataSource: string;
  benchmark: number;
  createdAt: string;
  updatedAt: string;
}

const INDUSTRIES = [
  { id: 'healthcare', name: 'Healthcare', icon: <Heart className="w-4 h-4" />, frameworks: ['FDA', 'HIPAA', 'ISO 13485'] },
  { id: 'automotive', name: 'Automotive', icon: <Truck className="w-4 h-4" />, frameworks: ['IATF 16949', 'ISO 9001'] },
  { id: 'aerospace', name: 'Aerospace', icon: <Plane className="w-4 h-4" />, frameworks: ['AS9100', 'ISO 9001'] },
  { id: 'manufacturing', name: 'Manufacturing', icon: <Factory className="w-4 h-4" />, frameworks: ['ISO 9001', 'ISO 14001'] },
  { id: 'retail', name: 'Retail', icon: <Building2 className="w-4 h-4" />, frameworks: ['PCI-DSS', 'GDPR'] },
  { id: 'wholesale', name: 'Wholesale', icon: <Building2 className="w-4 h-4" />, frameworks: ['ISO 9001'] },
  { id: 'construction', name: 'Construction', icon: <Hammer className="w-4 h-4" />, frameworks: ['ISO 9001', 'ISO 45001'] },
  { id: 'energy', name: 'Energy', icon: <Zap className="w-4 h-4" />, frameworks: ['ISO 14001', 'NERC CIP'] },
  { id: 'chemicals', name: 'Chemicals', icon: <Flask className="w-4 h-4" />, frameworks: ['ISO 9001', 'ISO 14001', 'REACH'] },
  { id: 'food_beverage', name: 'Food & Beverage', icon: <Wheat className="w-4 h-4" />, frameworks: ['FSMA', 'HACCP', 'ISO 22000'] },
  { id: 'pharmaceuticals', name: 'Pharmaceuticals', icon: <Pill className="w-4 h-4" />, frameworks: ['FDA', 'GMP', 'ISO 13485'] },
  { id: 'electronics', name: 'Electronics', icon: <Cpu className="w-4 h-4" />, frameworks: ['ISO 9001', 'IEC 61508'] },
  { id: 'textiles', name: 'Textiles', icon: <Shield className="w-4 h-4" />, frameworks: ['ISO 9001', 'OEKO-TEX'] },
  { id: 'logistics', name: 'Logistics', icon: <Truck className="w-4 h-4" />, frameworks: ['ISO 9001', 'ISO 28000'] },
  { id: 'telecommunications', name: 'Telecommunications', icon: <Globe className="w-4 h-4" />, frameworks: ['ISO 9001', 'TL 9000'] },
  { id: 'financial_services', name: 'Financial Services', icon: <Building2 className="w-4 h-4" />, frameworks: ['SOX', 'PCI-DSS', 'GDPR', 'Basel III'] },
  { id: 'public_sector', name: 'Public Sector', icon: <Building2 className="w-4 h-4" />, frameworks: ['NIST', 'FISMA', 'FedRAMP'] },
  { id: 'education', name: 'Education', icon: <BookOpen className="w-4 h-4" />, frameworks: ['FERPA', 'ISO 21001'] },
  { id: 'agriculture', name: 'Agriculture', icon: <Wheat className="w-4 h-4" />, frameworks: ['GlobalG.A.P.', 'ISO 22000'] },
  { id: 'mining', name: 'Mining', icon: <Hammer className="w-4 h-4" />, frameworks: ['ISO 9001', 'ISO 14001', 'ISO 45001'] },
];

const TEMPLATE_STATUSES = ['draft', 'published', 'deprecated', 'archived'];
const DEPLOYMENT_STATUSES = ['pending', 'deploying', 'completed', 'failed', 'rolled_back'];
const FREQUENCIES = ['real_time', 'hourly', 'daily', 'weekly', 'monthly', 'quarterly', 'annually'];

function formatDate(dateStr: string) {
  return format(new Date(dateStr), 'MMM dd, yyyy HH:mm');
}

function StatusBadge({ status, type }: { status: string; type: 'template' | 'deployment' }) {
  const configs: Record<string, { bg: string; text: string; icon: React.ReactNode }> = {
    draft: { bg: 'bg-gray-100 text-gray-700', text: 'Draft', icon: <FileText className="w-3 h-3" /> },
    published: { bg: 'bg-green-100 text-green-700', text: 'Published', icon: <CheckCircle className="w-3 h-3" /> },
    deprecated: { bg: 'bg-orange-100 text-orange-700', text: 'Deprecated', icon: <Clock className="w-3 h-3" /> },
    archived: { bg: 'bg-gray-100 text-gray-500', text: 'Archived', icon: <XCircle className="w-3 h-3" /> },
    pending: { bg: 'bg-gray-100 text-gray-700', text: 'Pending', icon: <Clock className="w-3 h-3" /> },
    deploying: { bg: 'bg-blue-100 text-blue-700', text: 'Deploying', icon: <Zap className="w-3 h-3" /> },
    completed: { bg: 'bg-green-100 text-green-700', text: 'Completed', icon: <CheckCircle className="w-3 h-3" /> },
    failed: { bg: 'bg-red-100 text-red-700', text: 'Failed', icon: <XCircle className="w-3 h-3" /> },
    rolled_back: { bg: 'bg-yellow-100 text-yellow-700', text: 'Rolled Back', icon: <Clock className="w-3 h-3" /> },
  };
  const config = configs[status] || { bg: 'bg-gray-100 text-gray-700', text: status, icon: <FileText className="w-3 h-3" /> };
  return (
    <Badge className={`${config.bg} gap-1`} variant="outline">
      {config.icon} {config.text}
    </Badge>
  );
}

export default function IndustryVerticalsPage() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState('templates');
  const [templates, setTemplates] = useState<Template[]>([]);
  const [deployments, setDeployments] = useState<Deployment[]>([]);
  const [frameworks, setFrameworks] = useState<ComplianceFramework[]>([]);
  const [bestPractices, setBestPractices] = useState<BestPractice[]>([]);
  const [kpis, setKpis] = useState<KPIDefinition[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [industryFilter, setIndustryFilter] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [modalType, setModalType] = useState<'template' | 'deployment' | 'framework' | 'best_practice' | 'kpi'>('template');
  const [editingItem, setEditingItem] = useState<any>(null);
  const [formData, setFormData] = useState<any>({});
  const [selectedTemplate, setSelectedTemplate] = useState<Template | null>(null);

  const fetchTemplates = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (searchQuery) params.append('search', searchQuery);
      if (statusFilter) params.append('status', statusFilter);
      if (industryFilter) params.append('industry', industryFilter);
      params.append('limit', '100');
      const response = await api.get(`${API_BASE}/templates?${params}`);
      setTemplates(response.data.data || response.data);
    } catch (error) {
      toast.error('Failed to fetch templates');
    }
  }, [searchQuery, statusFilter, industryFilter]);

  const fetchDeployments = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (searchQuery) params.append('search', searchQuery);
      if (statusFilter) params.append('status', statusFilter);
      params.append('limit', '100');
      const response = await api.get(`${API_BASE}/deployments?${params}`);
      setDeployments(response.data.data || response.data);
    } catch (error) {
      toast.error('Failed to fetch deployments');
    }
  }, [searchQuery, statusFilter]);

  const fetchFrameworks = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (searchQuery) params.append('search', searchQuery);
      if (industryFilter) params.append('industry', industryFilter);
      params.append('limit', '100');
      const response = await api.get(`${API_BASE}/compliance/frameworks?${params}`);
      setFrameworks(response.data.data || response.data);
    } catch (error) {
      toast.error('Failed to fetch compliance frameworks');
    }
  }, [searchQuery, industryFilter]);

  const fetchBestPractices = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (searchQuery) params.append('search', searchQuery);
      params.append('limit', '100');
      const response = await api.get(`${API_BASE}/best-practices?${params}`);
      setBestPractices(response.data.data || response.data);
    } catch (error) {
      toast.error('Failed to fetch best practices');
    }
  }, [searchQuery]);

  const fetchKPIs = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (searchQuery) params.append('search', searchQuery);
      params.append('limit', '100');
      const response = await api.get(`${API_BASE}/kpis?${params}`);
      setKpis(response.data.data || response.data);
    } catch (error) {
      toast.error('Failed to fetch KPIs');
    }
  }, [searchQuery]);

  useEffect(() => {
    const loadData = async () => {
      setLoading(true);
      await Promise.all([
        fetchTemplates(),
        fetchDeployments(),
        fetchFrameworks(),
        fetchBestPractices(),
        fetchKPIs(),
      ]);
      setLoading(false);
    };
    loadData();
  }, [fetchTemplates, fetchDeployments, fetchFrameworks, fetchBestPractices, fetchKPIs]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      let endpoint = '';
      let successMsg = '';
      if (modalType === 'template') {
        endpoint = editingItem ? `${API_BASE}/templates/${editingItem.id}` : `${API_BASE}/templates`;
        successMsg = editingItem ? 'Template updated' : 'Template created';
      } else if (modalType === 'deployment') {
        endpoint = editingItem ? `${API_BASE}/deployments/${editingItem.id}` : `${API_BASE}/deployments`;
        successMsg = editingItem ? 'Deployment updated' : 'Deployment created';
      } else if (modalType === 'framework') {
        endpoint = editingItem ? `${API_BASE}/compliance/frameworks/${editingItem.id}` : `${API_BASE}/compliance/frameworks`;
        successMsg = editingItem ? 'Framework updated' : 'Framework created';
      } else if (modalType === 'best_practice') {
        endpoint = editingItem ? `${API_BASE}/best-practices/${editingItem.id}` : `${API_BASE}/best-practices`;
        successMsg = editingItem ? 'Best practice updated' : 'Best practice created';
      } else if (modalType === 'kpi') {
        endpoint = editingItem ? `${API_BASE}/kpis/${editingItem.id}` : `${API_BASE}/kpis`;
        successMsg = editingItem ? 'KPI updated' : 'KPI created';
      }

      if (editingItem) {
        await api.patch(endpoint, formData);
      } else {
        await api.post(endpoint, formData);
      }
      toast.success(successMsg);
      setShowModal(false);
      setEditingItem(null);
      setFormData({});
      if (modalType === 'template') fetchTemplates();
      else if (modalType === 'deployment') fetchDeployments();
      else if (modalType === 'framework') fetchFrameworks();
      else if (modalType === 'best_practice') fetchBestPractices();
      else if (modalType === 'kpi') fetchKPIs();
    } catch (error) {
      toast.error('Failed to save');
    }
  };

  const handleAction = async (item: any, action: string) => {
    try {
      let endpoint = '';
      if (modalType === 'template') endpoint = `${API_BASE}/templates/${item.id}/${action}`;
      else if (modalType === 'deployment') endpoint = `${API_BASE}/deployments/${item.id}/${action}`;
      await api.post(endpoint);
      toast.success(`${action.charAt(0).toUpperCase() + action.slice(1)} successful`);
      if (modalType === 'template') fetchTemplates();
      else if (modalType === 'deployment') fetchDeployments();
    } catch (error) {
      toast.error(`Failed to ${action}`);
    }
  };

  const handleEdit = (item: any) => {
    setEditingItem(item);
    setFormData({ ...item });
    setShowModal(true);
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Are you sure you want to delete this item?')) return;
    try {
      let endpoint = '';
      if (modalType === 'template') endpoint = `${API_BASE}/templates/${id}`;
      else if (modalType === 'deployment') endpoint = `${API_BASE}/deployments/${id}`;
      else if (modalType === 'framework') endpoint = `${API_BASE}/compliance/frameworks/${id}`;
      else if (modalType === 'best_practice') endpoint = `${API_BASE}/best-practices/${id}`;
      else if (modalType === 'kpi') endpoint = `${API_BASE}/kpis/${id}`;
      await api.delete(endpoint);
      toast.success('Deleted successfully');
      if (modalType === 'template') fetchTemplates();
      else if (modalType === 'deployment') fetchDeployments();
      else if (modalType === 'framework') fetchFrameworks();
      else if (modalType === 'best_practice') fetchBestPractices();
      else if (modalType === 'kpi') fetchKPIs();
    } catch (error) {
      toast.error('Failed to delete');
    }
  };

  const templateColumns: ColumnDef<Template>[] = [
    { header: 'Name', accessorKey: 'name', cell: ({ row }) => (
      <div>
        <p className="font-medium">{row.getValue('name')}</p>
        <p className="text-sm text-gray-500">{row.getValue('description')?.substring(0, 60)}...</p>
      </div>
    )},
    { header: 'Industry', accessorKey: 'industry', cell: ({ row }) => {
      const ind = INDUSTRIES.find(i => i.id === row.getValue('industry'));
      return ind ? <span className="flex items-center gap-1">{ind.icon} {ind.name}</span> : row.getValue('industry');
    }},
    { header: 'Version', accessorKey: 'version' },
    { header: 'Status', accessorKey: 'status', cell: ({ row }) => <StatusBadge status={row.getValue('status')} type="template" /> },
    { header: 'Modules', accessorKey: 'modules', cell: ({ row }) => row.getValue('modules')?.filter((m: any) => m.enabled).length || 0 },
    { header: 'Compliance', accessorKey: 'complianceMappings', cell: ({ row }) => row.getValue('complianceMappings')?.length || 0 },
    { header: 'Deployments', accessorKey: 'deploymentCount' },
    { header: 'Created', accessorKey: 'createdAt', cell: ({ row }) => formatDate(row.getValue('createdAt')) },
    { header: 'Actions', accessorKey: 'actions', cell: ({ row }) => (
      <div className="flex gap-1">
        <Button variant="ghost" size="icon" onClick={() => handleEdit(row.original)}><Edit className="w-4 h-4" /></Button>
        <Button variant="ghost" size="icon" onClick={() => router.push(`/workspace/industry-verticals/templates/${row.original.id}`)}><Eye className="w-4 h-4" /></Button>
        {row.getValue('status') === 'draft' && (
          <Button variant="outline" size="sm" onClick={() => handleAction(row.original, 'publish')}>Publish</Button>
        )}
        {row.getValue('status') === 'published' && (
          <>
            <Button variant="outline" size="sm" onClick={() => handleAction(row.original, 'deprecate')}>Deprecate</Button>
            <Button variant="outline" size="sm" onClick={() => { setSelectedTemplate(row.original); setModalType('deployment'); setEditingItem(null); setFormData({ templateId: row.original.id }); setShowModal(true); }}>Deploy</Button>
          </>
        )}
        <Button variant="ghost" size="icon" onClick={() => handleAction(row.original, 'clone')}>
          <Copy className="w-4 h-4" />
        </Button>
        <Button variant="ghost" size="icon" className="text-red-600" onClick={() => handleDelete(row.original.id)}><Trash2 className="w-4 h-4" /></Button>
      </div>
    )},
  ];

  const deploymentColumns: ColumnDef<Deployment>[] = [
    { header: 'Template', accessorKey: 'templateName' },
    { header: 'Industry', accessorKey: 'industry' },
    { header: 'Organization', accessorKey: 'organizationName' },
    { header: 'Status', accessorKey: 'status', cell: ({ row }) => <StatusBadge status={row.getValue('status')} type="deployment" /> },
    { header: 'Modules', accessorKey: 'enabledModules', cell: ({ row }) => row.getValue('enabledModules')?.join(', ') || '-' },
    { header: 'Deployed By', accessorKey: 'deployedBy' },
    { header: 'Deployed', accessorKey: 'deployedAt', cell: ({ row }) => formatDate(row.getValue('deployedAt')) },
    { header: 'Completed', accessorKey: 'completedAt', cell: ({ row }) => row.getValue('completedAt') ? formatDate(row.getValue('completedAt')) : '-' },
    { header: 'Actions', accessorKey: 'actions', cell: ({ row }) => (
      <div className="flex gap-1">
        <Button variant="ghost" size="icon" onClick={() => router.push(`/workspace/industry-verticals/deployments/${row.original.id}`)}><Eye className="w-4 h-4" /></Button>
        {row.getValue('status') === 'completed' && (
          <Button variant="outline" size="sm" className="text-red-600" onClick={() => { if (confirm('Rollback this deployment?')) handleAction(row.original, 'rollback'); }}>Rollback</Button>
        )}
      </div>
    )},
  ];

  const frameworkColumns: ColumnDef<ComplianceFramework>[] = [
    { header: 'Name', accessorKey: 'name' },
    { header: 'Industry', accessorKey: 'industry' },
    { header: 'Version', accessorKey: 'version' },
    { header: 'Requirements', accessorKey: 'requirements', cell: ({ row }) => row.getValue('requirements')?.length || 0 },
    { header: 'Controls', accessorKey: 'controls', cell: ({ row }) => row.getValue('controls')?.length || 0 },
    { header: 'Created', accessorKey: 'createdAt', cell: ({ row }) => formatDate(row.getValue('createdAt')) },
    { header: 'Actions', accessorKey: 'actions', cell: ({ row }) => (
      <div className="flex gap-1">
        <Button variant="ghost" size="icon" onClick={() => handleEdit(row.original)}><Edit className="w-4 h-4" /></Button>
        <Button variant="ghost" size="icon" onClick={() => router.push(`/workspace/industry-verticals/frameworks/${row.original.id}`)}><Eye className="w-4 h-4" /></Button>
        <Button variant="ghost" size="icon" className="text-red-600" onClick={() => handleDelete(row.original.id)}><Trash2 className="w-4 h-4" /></Button>
      </div>
    )},
  ];

  const bestPracticeColumns: ColumnDef<BestPractice>[] = [
    { header: 'Category', accessorKey: 'category' },
    { header: 'Title', accessorKey: 'title' },
    { header: 'Description', accessorKey: 'description', cell: ({ row }) => row.getValue('description')?.substring(0, 80) + '...' },
    { header: 'Priority', accessorKey: 'priority' },
    { header: 'Modules', accessorKey: 'relatedModules', cell: ({ row }) => row.getValue('relatedModules')?.join(', ') || '-' },
    { header: 'Created', accessorKey: 'createdAt', cell: ({ row }) => formatDate(row.getValue('createdAt')) },
    { header: 'Actions', accessorKey: 'actions', cell: ({ row }) => (
      <div className="flex gap-1">
        <Button variant="ghost" size="icon" onClick={() => handleEdit(row.original)}><Edit className="w-4 h-4" /></Button>
        <Button variant="ghost" size="icon" className="text-red-600" onClick={() => handleDelete(row.original.id)}><Trash2 className="w-4 h-4" /></Button>
      </div>
    )},
  ];

  const kpiColumns: ColumnDef<KPIDefinition>[] = [
    { header: 'Name', accessorKey: 'name' },
    { header: 'Formula', accessorKey: 'formula' },
    { header: 'Unit', accessorKey: 'unit' },
    { header: 'Target', accessorKey: 'target' },
    { header: 'Threshold', accessorKey: 'threshold' },
    { header: 'Frequency', accessorKey: 'frequency' },
    { header: 'Data Source', accessorKey: 'dataSource' },
    { header: 'Benchmark', accessorKey: 'benchmark' },
    { header: 'Created', accessorKey: 'createdAt', cell: ({ row }) => formatDate(row.getValue('createdAt')) },
    { header: 'Actions', accessorKey: 'actions', cell: ({ row }) => (
      <div className="flex gap-1">
        <Button variant="ghost" size="icon" onClick={() => handleEdit(row.original)}><Edit className="w-4 h-4" /></Button>
        <Button variant="ghost" size="icon" className="text-red-600" onClick={() => handleDelete(row.original.id)}><Trash2 className="w-4 h-4" /></Button>
      </div>
    )},
  ];

  const renderFormFields = () => {
    switch (modalType) {
      case 'template':
        return (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div><Label>Name *</Label><Input value={formData.name || ''} onChange={(e) => setFormData({...formData, name: e.target.value})} required /></div>
              <div><Label>Industry *</Label><Select value={formData.industry || ''} onValueChange={(v) => setFormData({...formData, industry: v})} required><SelectTrigger><SelectValue placeholder="Select industry" /></SelectTrigger><SelectContent>{INDUSTRIES.map(i => <SelectItem key={i.id} value={i.id}>{i.name}</SelectItem>)}</SelectContent></Select></div>
              <div><Label>Version</Label><Input value={formData.version || '1.0.0'} onChange={(e) => setFormData({...formData, version: e.target.value})} /></div>
              <div><Label>Status *</Label><Select value={formData.status || 'draft'} onValueChange={(v) => setFormData({...formData, status: v})} required><SelectTrigger><SelectValue placeholder="Select status" /></SelectTrigger><SelectContent>{TEMPLATE_STATUSES.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent></Select></div>
            </div>
            <div><Label>Description</Label><Textarea value={formData.description || ''} onChange={(e) => setFormData({...formData, description: e.target.value})} rows={3} /></div>
            <div><Label>Parent Template ID (optional)</Label><Input value={formData.parentTemplateId || ''} onChange={(e) => setFormData({...formData, parentTemplateId: e.target.value})} placeholder="For template inheritance" /></div>
          </div>
        );
      case 'deployment':
        return (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div><Label>Template *</Label><Select value={formData.templateId || ''} onValueChange={(v) => setFormData({...formData, templateId: v})} required><SelectTrigger><SelectValue placeholder="Select template" /></SelectTrigger><SelectContent>{templates.map(t => <SelectItem key={t.id} value={t.id}>{t.name} (v{t.version})</SelectItem>)}</SelectContent></Select></div>
              <div><Label>Organization Name *</Label><Input value={formData.organizationName || ''} onChange={(e) => setFormData({...formData, organizationName: e.target.value})} required /></div>
            </div>
            <div><Label>Enabled Modules (comma-separated)</Label><Input value={(formData.enabledModules as string[])?.join(', ') || ''} onChange={(e) => setFormData({...formData, enabledModules: e.target.value.split(',').map(s => s.trim())})} placeholder="module1, module2" /></div>
            <div><Label>Config Overrides (JSON)</Label><Textarea value={JSON.stringify(formData.configOverrides || {}, null, 2)} onChange={(e) => { try { setFormData({...formData, configOverrides: JSON.parse(e.target.value)}); } catch {} }} rows={4} /></div>
          </div>
        );
      case 'framework':
        return (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div><Label>Name *</Label><Input value={formData.name || ''} onChange={(e) => setFormData({...formData, name: e.target.value})} required /></div>
              <div><Label>Industry *</Label><Select value={formData.industry || ''} onValueChange={(v) => setFormData({...formData, industry: v})} required><SelectTrigger><SelectValue placeholder="Select industry" /></SelectTrigger><SelectContent>{INDUSTRIES.map(i => <SelectItem key={i.id} value={i.id}>{i.name}</SelectItem>)}</SelectContent></Select></div>
              <div><Label>Version</Label><Input value={formData.version || '1.0.0'} onChange={(e) => setFormData({...formData, version: e.target.value})} /></div>
            </div>
            <div><Label>Description</Label><Textarea value={formData.description || ''} onChange={(e) => setFormData({...formData, description: e.target.value})} rows={3} /></div>
          </div>
        );
      case 'best_practice':
        return (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div><Label>Template *</Label><Select value={formData.templateId || ''} onValueChange={(v) => setFormData({...formData, templateId: v})} required><SelectTrigger><SelectValue placeholder="Select template" /></SelectTrigger><SelectContent>{templates.map(t => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}</SelectContent></Select></div>
              <div><Label>Category *</Label><Input value={formData.category || ''} onChange={(e) => setFormData({...formData, category: e.target.value})} required /></div>
              <div><Label>Title *</Label><Input value={formData.title || ''} onChange={(e) => setFormData({...formData, title: e.target.value})} required /></div>
              <div><Label>Priority</Label><Input type="number" value={formData.priority || 1} onChange={(e) => setFormData({...formData, priority: parseInt(e.target.value)})} /></div>
            </div>
            <div><Label>Description</Label><Textarea value={formData.description || ''} onChange={(e) => setFormData({...formData, description: e.target.value})} rows={3} /></div>
            <div><Label>Implementation Steps (one per line)</Label><Textarea value={(formData.implementationSteps as string[])?.join('\n') || ''} onChange={(e) => setFormData({...formData, implementationSteps: e.target.value.split('\n').filter(s => s.trim())})} rows={4} /></div>
            <div><Label>Benefits (one per line)</Label><Textarea value={(formData.benefits as string[])?.join('\n') || ''} onChange={(e) => setFormData({...formData, benefits: e.target.value.split('\n').filter(s => s.trim())})} rows={3} /></div>
            <div><Label>Risks (one per line)</Label><Textarea value={(formData.risks as string[])?.join('\n') || ''} onChange={(e) => setFormData({...formData, risks: e.target.value.split('\n').filter(s => s.trim())})} rows={3} /></div>
            <div><Label>KPIs (comma-separated)</Label><Input value={(formData.kpis as string[])?.join(', ') || ''} onChange={(e) => setFormData({...formData, kpis: e.target.value.split(',').map(s => s.trim())})} /></div>
            <div><Label>Related Modules (comma-separated)</Label><Input value={(formData.relatedModules as string[])?.join(', ') || ''} onChange={(e) => setFormData({...formData, relatedModules: e.target.value.split(',').map(s => s.trim())})} /></div>
          </div>
        );
      case 'kpi':
        return (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div><Label>Template *</Label><Select value={formData.templateId || ''} onValueChange={(v) => setFormData({...formData, templateId: v})} required><SelectTrigger><SelectValue placeholder="Select template" /></SelectTrigger><SelectContent>{templates.map(t => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}</SelectContent></Select></div>
              <div><Label>Name *</Label><Input value={formData.name || ''} onChange={(e) => setFormData({...formData, name: e.target.value})} required /></div>
              <div><Label>Formula *</Label><Input value={formData.formula || ''} onChange={(e) => setFormData({...formData, formula: e.target.value})} required placeholder="e.g., (revenue - cogs) / revenue" /></div>
              <div><Label>Unit *</Label><Input value={formData.unit || ''} onChange={(e) => setFormData({...formData, unit: e.target.value})} required placeholder="%, $, days, count" /></div>
              <div><Label>Target *</Label><Input type="number" step="0.01" value={formData.target || ''} onChange={(e) => setFormData({...formData, target: parseFloat(e.target.value)})} required /></div>
              <div><Label>Threshold *</Label><Input type="number" step="0.01" value={formData.threshold || ''} onChange={(e) => setFormData({...formData, threshold: parseFloat(e.target.value)})} required /></div>
              <div><Label>Frequency *</Label><Select value={formData.frequency || 'monthly'} onValueChange={(v) => setFormData({...formData, frequency: v})} required><SelectTrigger><SelectValue placeholder="Select frequency" /></SelectTrigger><SelectContent>{FREQUENCIES.map(f => <SelectItem key={f} value={f}>{f.replace('_', ' ')}</SelectItem>)}</SelectContent></Select></div>
              <div><Label>Data Source *</Label><Input value={formData.dataSource || ''} onChange={(e) => setFormData({...formData, dataSource: e.target.value})} required /></div>
              <div><Label>Benchmark</Label><Input type="number" step="0.01" value={formData.benchmark || 0} onChange={(e) => setFormData({...formData, benchmark: parseFloat(e.target.value)})} /></div>
            </div>
            <div><Label>Description</Label><Textarea value={formData.description || ''} onChange={(e) => setFormData({...formData, description: e.target.value})} rows={3} /></div>
          </div>
        );
    }
  };

  const getModalTitle = () => {
    const titles = {
      template: editingItem ? 'Edit Template' : 'Create Template',
      deployment: editingItem ? 'Edit Deployment' : 'Deploy Template',
      framework: editingItem ? 'Edit Compliance Framework' : 'Create Compliance Framework',
      best_practice: editingItem ? 'Edit Best Practice' : 'Create Best Practice',
      kpi: editingItem ? 'Edit KPI Definition' : 'Create KPI Definition',
    };
    return titles[modalType];
  };

  const getCreateButton = () => {
    const labels = {
      template: 'New Template',
      deployment: 'Deploy Template',
      framework: 'New Framework',
      best_practice: 'New Best Practice',
      kpi: 'New KPI',
    };
    return (
      <Button onClick={() => { setEditingItem(null); setFormData({}); setShowModal(true); }}>
        <Plus className="w-4 h-4 mr-2" /> {labels[modalType]}
      </Button>
    );
  };

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Industry Verticals</h1>
          <p className="text-gray-600">Pre-configured industry solutions with compliance, workflows, and best practices</p>
        </div>
        {getCreateButton()}
      </div>

      <Tabs value={activeTab} onValueChange={(v) => { setActiveTab(v); setModalType(v as any); setSearchQuery(''); setStatusFilter(''); setIndustryFilter(''); }} className="space-y-4">
        <TabsList className="grid w-full grid-cols-5">
          <TabsTrigger value="templates"><Factory className="w-4 h-4 mr-2" /> Templates</TabsTrigger>
          <TabsTrigger value="deployments"><Zap className="w-4 h-4 mr-2" /> Deployments</TabsTrigger>
          <TabsTrigger value="frameworks"><Shield className="w-4 h-4 mr-2" /> Compliance</TabsTrigger>
          <TabsTrigger value="best_practices"><BookOpen className="w-4 h-4 mr-2" /> Best Practices</TabsTrigger>
          <TabsTrigger value="kpis"><BarChart className="w-4 h-4 mr-2" /> KPIs</TabsTrigger>
        </TabsList>

        <TabsContent value="templates">
          <div className="space-y-4">
            <div className="flex gap-4 flex-wrap">
              <Input placeholder="Search templates..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="max-w-md" />
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-40"><SelectValue placeholder="Status" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="">All</SelectItem>
                  {TEMPLATE_STATUSES.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                </SelectContent>
              </Select>
              <Select value={industryFilter} onValueChange={setIndustryFilter}>
                <SelectTrigger className="w-48"><SelectValue placeholder="Industry" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="">All Industries</SelectItem>
                  {INDUSTRIES.map(i => <SelectItem key={i.id} value={i.id}>{i.name}</SelectItem>)}
                </SelectContent>
              </Select>
              <Button variant="outline" onClick={fetchTemplates}><RefreshCw className="w-4 h-4" /></Button>
            </div>
            {loading ? <div className="flex justify-center py-12">Loading...</div> : <DataTable columns={templateColumns} data={templates} />}
          </div>
        </TabsContent>

        <TabsContent value="deployments">
          <div className="space-y-4">
            <div className="flex gap-4 flex-wrap">
              <Input placeholder="Search deployments..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="max-w-md" />
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-40"><SelectValue placeholder="Status" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="">All</SelectItem>
                  {DEPLOYMENT_STATUSES.map(s => <SelectItem key={s} value={s}>{s.replace('_', ' ')}</SelectItem>)}
                </SelectContent>
              </Select>
              <Button variant="outline" onClick={fetchDeployments}><RefreshCw className="w-4 h-4" /></Button>
            </div>
            {loading ? <div className="flex justify-center py-12">Loading...</div> : <DataTable columns={deploymentColumns} data={deployments} />}
          </div>
        </TabsContent>

        <TabsContent value="frameworks">
          <div className="space-y-4">
            <div className="flex gap-4 flex-wrap">
              <Input placeholder="Search frameworks..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="max-w-md" />
              <Select value={industryFilter} onValueChange={setIndustryFilter}>
                <SelectTrigger className="w-48"><SelectValue placeholder="Industry" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="">All Industries</SelectItem>
                  {INDUSTRIES.map(i => <SelectItem key={i.id} value={i.id}>{i.name}</SelectItem>)}
                </SelectContent>
              </Select>
              <Button variant="outline" onClick={fetchFrameworks}><RefreshCw className="w-4 h-4" /></Button>
            </div>
            {loading ? <div className="flex justify-center py-12">Loading...</div> : <DataTable columns={frameworkColumns} data={frameworks} />}
          </div>
        </TabsContent>

        <TabsContent value="best_practices">
          <div className="space-y-4">
            <div className="flex gap-4 flex-wrap">
              <Input placeholder="Search best practices..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="max-w-md" />
              <Button variant="outline" onClick={fetchBestPractices}><RefreshCw className="w-4 h-4" /></Button>
            </div>
            {loading ? <div className="flex justify-center py-12">Loading...</div> : <DataTable columns={bestPracticeColumns} data={bestPractices} />}
          </div>
        </TabsContent>

        <TabsContent value="kpis">
          <div className="space-y-4">
            <div className="flex gap-4 flex-wrap">
              <Input placeholder="Search KPIs..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="max-w-md" />
              <Button variant="outline" onClick={fetchKPIs}><RefreshCw className="w-4 h-4" /></Button>
            </div>
            {loading ? <div className="flex justify-center py-12">Loading...</div> : <DataTable columns={kpiColumns} data={kpis} />}
          </div>
        </TabsContent>
      </Tabs>

      <Modal open={showModal} onOpenChange={setShowModal} title={getModalTitle()}>
        <form onSubmit={handleSubmit} className="space-y-4">
          {renderFormFields()}
          <div className="flex justify-end gap-2 pt-4">
            <Button type="button" variant="outline" onClick={() => setShowModal(false)}>Cancel</Button>
            <Button type="submit">{editingItem ? 'Update' : 'Create'}</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
